"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sitePins } from "@/lib/sites";

/**
 * Footer map: every project plus the airport, on colourful OpenStreetMap tiles. Drag to move, + / − or
 * Ctrl + scroll (⌘ on a Mac) or a pinch to zoom. Each pin opens that place in Google Maps.
 * No map library: tiles and pins are placed here, so nothing extra has to be installed.
 */
type Place = { name: string; kind: "Ongoing" | "Completed" | "Airport"; lat: number; lng: number; link: string; label: "left" | "right" };

// Exact points from the client's Google Maps links (src/lib/sites.ts). `label` is the side of the pin the name sits on,
// so places that are close together (The Square and The Urban Ranch, Trans Elite and Trans Arcade) never overlap.
const site = (slug: string, name: string, kind: Place["kind"], label: Place["label"]): Place => ({ name, kind, label, ...sitePins[slug] });
const places: Place[] = [
  site("squarefoot-origin", "Squarefoot Origin", "Ongoing", "left"),
  site("the-urban-ranch", "The Urban Ranch", "Ongoing", "right"),
  site("the-square", "The Square", "Ongoing", "left"),
  site("challa-elite", "Challa Elite", "Completed", "right"),
  site("trans-elite", "Trans Elite", "Completed", "right"),
  site("trans-arcade", "Trans Arcade", "Completed", "left"),
  { name: "RGI Airport", kind: "Airport", lat: 17.2403, lng: 78.4294, link: "https://www.google.com/maps/search/?api=1&query=Rajiv%20Gandhi%20International%20Airport%20Hyderabad", label: "right" },
];

const T = 256; // map tile size in pixels
const MIN_Z = 9;
const MAX_Z = 18;
// Web Mercator: where a point sits, in pixels, on the world map at zoom 0.
const wx = (lng: number) => ((lng + 180) / 360) * T;
const wy = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * T;
};
const clampZ = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z));

/** x / y: the centre of the view in zoom-0 pixels; z: zoom, in-between levels allowed. */
type View = { x: number; y: number; z: number };

/** The view that shows every place with room around it. */
function fitAll(w: number, h: number): View {
  const xs = places.map((p) => wx(p.lng));
  const ys = places.map((p) => wy(p.lat));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = w < 460 ? 26 : 52; // phones: a little closer in, so the names have room
  const z = clampZ(Math.min(14, Math.log2((w - 2 * pad) / (x1 - x0)), Math.log2((h - 2 * pad) / (y1 - y0))));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z };
}

/** Zoom to z1 while keeping the point under (px, py) in place. */
function zoomAt(v: View, z1: number, px: number, py: number, w: number, h: number): View {
  const z = clampZ(z1);
  const mx = v.x + (px - w / 2) / 2 ** v.z;
  const my = v.y + (py - h / 2) / 2 ** v.z;
  return { x: mx - (px - w / 2) / 2 ** z, y: my - (py - h / 2) / 2 ** z, z };
}

/** The tiles of zoom level zt that cover the view, placed in screen pixels without seams. */
function tilesFor(zt: number, v: View, w: number, h: number) {
  const s = 2 ** (v.z - zt);
  const ox = v.x * 2 ** zt - w / (2 * s);
  const oy = v.y * 2 ** zt - h / (2 * s);
  const n = 2 ** zt;
  const out: { key: string; src: string; left: number; top: number; size: number; height: number }[] = [];
  for (let x = Math.floor(ox / T); x <= Math.floor((ox + w / s) / T); x++)
    for (let y = Math.floor(oy / T); y <= Math.floor((oy + h / s) / T); y++) {
      if (y < 0 || y >= n) continue;
      const left = Math.round((x * T - ox) * s);
      const top = Math.round((y * T - oy) * s);
      out.push({
        key: `${zt}/${x}/${y}`,
        src: `https://tile.openstreetmap.org/${zt}/${((x % n) + n) % n}/${y}.png`,
        left,
        top,
        size: Math.round(((x + 1) * T - ox) * s) - left,
        height: Math.round(((y + 1) * T - oy) * s) - top,
      });
    }
  return out;
}

/* ---------- Name labels that never sit on top of each other ---------- */
type Box = { x: number; y: number; w: number; h: number };
type Pin = { x: number; y: number; r: number };
/** One label: a single place, or two places whose pins almost touch at this zoom (one name per line). */
type Group = { members: number[]; x: number; y: number; r: number; side: "left" | "right" };
type Label = Box & { lead: boolean };
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const distToBox = (x: number, y: number, b: Box) => Math.hypot(x - Math.min(Math.max(x, b.x), b.x + b.w), y - Math.min(Math.max(y, b.y), b.y + b.h));
/** Shortest distance from point p to the segment a–b. */
function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
/** Does the segment a–b pass through box `b` (shrunk by 2px)? Checked at a few points along it. */
function segHitsBox(ax: number, ay: number, bx: number, by: number, b: Box) {
  for (let t = 0.04; t <= 0.96; t += 0.04) {
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    if (x > b.x + 2 && x < b.x + b.w - 2 && y > b.y + 2 && y < b.y + b.h - 2) return true;
  }
  return false;
}
/** Do segments a–b and c–d cross? */
function segsCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) {
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return o(ax, ay, bx, by, cx, cy) * o(ax, ay, bx, by, dx, dy) < 0 && o(cx, cy, dx, dy, ax, ay) * o(cx, cy, dx, dy, bx, by) < 0;
}
let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string, font: string) {
  if (typeof document === "undefined") return text.length * 7;
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 7;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

/** Pins closer than `near` pixels share one label. */
function groupPins(pins: (Pin & { side: "left" | "right" })[], near: number): Group[] {
  const groups: Group[] = [];
  pins.forEach((p, i) => {
    const g = groups.find((gr) => gr.members.length < 2 && Math.hypot(gr.x - p.x, gr.y - p.y) < near);
    if (g) {
      g.members.push(i);
      g.x = (g.x + p.x) / 2;
      g.y = (g.y + p.y) / 2;
      g.r = Math.max(g.r, p.r) + 4;
    } else groups.push({ members: [i], x: p.x, y: p.y, r: p.r, side: p.side });
  });
  return groups;
}

/**
 * Puts each name beside its pin (preferred side first), or above, below or further out with a thin
 * line to the pin. Each spot is scored: no covering other names, pins or the zoom buttons, staying
 * inside the map, staying close to its own pin, never closer to another pin than to its own, and
 * lines that do not cross other pins. The lowest score wins.
 */
function placeLabels(groups: Group[], pins: Pin[], names: string[], w: number, h: number, compact: boolean, family: string): Label[] {
  const one = compact ? 22 : 28;
  const lineH = compact ? 15 : 17;
  const pad = compact ? 8 : 11;
  const font = `600 ${compact ? 10.5 : 12}px ${family}`;
  const blocked: Box[] = [
    { x: w - 52, y: h - 156, w: 52, h: 156 }, // zoom buttons and credit
    ...pins.map((p) => ({ x: p.x - p.r - 2, y: p.y - p.r - 2, w: 2 * p.r + 4, h: 2 * p.r + 4 })),
  ];
  // Every spot each name could take, with the part of its score that does not depend on the other names.
  type Cand = Box & { lead: boolean; base: number; ex: number; ey: number };
  const options: Cand[][] = groups.map((g) => {
    const lw = Math.ceil(Math.max(...g.members.map((m) => textWidth(names[m], font)))) + 2 * pad + 2;
    const lh = g.members.length === 1 ? one : g.members.length * lineH + 10;
    const gap = 5;
    const right = { x: g.x + g.r + gap, y: g.y - lh / 2 };
    const left = { x: g.x - g.r - gap - lw, y: g.y - lh / 2 };
    const spots = [
      g.side === "right" ? right : left,
      g.side === "right" ? left : right,
      { x: g.x - lw / 2, y: g.y - g.r - gap - lh },
      { x: g.x - lw / 2, y: g.y + g.r + gap },
      { x: g.x - g.r, y: g.y - g.r - gap - lh },
      { x: g.x + g.r - lw, y: g.y - g.r - gap - lh },
      { x: g.x - g.r, y: g.y + g.r + gap },
      { x: g.x + g.r - lw, y: g.y + g.r + gap },
    ].map((c) => ({ ...c, lead: false }));
    // Further out, joined to the pin by a thin line.
    for (let oy = -lh - 110; oy <= 110; oy += 10)
      for (let ox = -lw - 70; ox <= 70; ox += 14) {
        const b = { x: g.x + ox, y: g.y + oy, w: lw, h: lh };
        if (distToBox(g.x, g.y, b) > g.r + gap + 8) spots.push({ x: b.x, y: b.y, lead: true });
      }
    const cands = spots.map((c) => {
      const b = { x: c.x, y: c.y, w: lw, h: lh };
      const own = distToBox(g.x, g.y, b);
      const ex = Math.min(Math.max(g.x, b.x), b.x + b.w);
      const ey = Math.min(Math.max(g.y, b.y), b.y + b.h);
      let base = own * 0.6;
      if (b.x < 4 || b.y < 4 || b.x + b.w > w - 4 || b.y + b.h > h - 4) base += 5000;
      for (const o of blocked) base += overlap(b, o) * 3;
      if (c.lead) base += 20; // a name right beside its pin reads best
      pins.forEach((p, i) => {
        if (g.members.includes(i)) return;
        if (distToBox(p.x, p.y, b) < own + 4) base += 400; // would read as another pin's name
        if (c.lead && distToSeg(p.x, p.y, g.x, g.y, ex, ey) < p.r + 3) base += 800; // line through another pin
      });
      return { ...b, lead: c.lead, base, ex, ey };
    });
    return cands.sort((a, b) => a.base - b.base).slice(0, 70);
  });
  // How much worse spot c of group gi gets because of names already placed.
  const extra = (gi: number, c: Cand, placed: { gi: number; c: Cand }[], limit: number) => {
    const g = groups[gi];
    let cost = 0;
    for (const { gi: oi, c: o } of placed) {
      // Names must not touch: keep a few pixels between them.
      const near = overlap({ x: c.x - 3, y: c.y - 3, w: c.w + 6, h: c.h + 6 }, o);
      if (near > 0) cost += 1000 + near * 3;
      if (o.lead && segHitsBox(groups[oi].x, groups[oi].y, o.ex, o.ey, c)) cost += 2000; // covers another name's line
      if (c.lead) {
        if (segHitsBox(g.x, g.y, c.ex, c.ey, o)) cost += 2000; // line through another name
        if (o.lead && segsCross(g.x, g.y, c.ex, c.ey, groups[oi].x, groups[oi].y, o.ex, o.ey)) cost += 800; // lines crossing
      }
      if (cost > limit) break;
    }
    return cost;
  };
  // Place the names one at a time, trying every order (there are only a handful), and keep the best layout.
  const order = groups.map((_, i) => i);
  const orders: number[][] = [];
  const permute = (a: number[], k: number) => {
    if (k === a.length) return void orders.push([...a]);
    for (let i = k; i < a.length; i++) {
      [a[k], a[i]] = [a[i], a[k]];
      permute(a, k + 1);
      [a[k], a[i]] = [a[i], a[k]];
    }
  };
  if (groups.length <= 6) permute(order, 0);
  else orders.push(order);
  let best: Cand[] | null = null;
  let bestTotal = Infinity;
  for (const ord of orders) {
    const placed: { gi: number; c: Cand }[] = [];
    let total = 0;
    for (const gi of ord) {
      let pick: Cand | null = null;
      let pickCost = Infinity;
      for (const c of options[gi]) {
        if (c.base >= pickCost) break; // sorted by base: nothing further on can win
        const cost = c.base + extra(gi, c, placed, pickCost - c.base);
        if (cost < pickCost) {
          pickCost = cost;
          pick = c;
        }
      }
      total += pickCost;
      placed.push({ gi, c: pick! });
      if (total >= bestTotal) break;
    }
    if (total < bestTotal && placed.length === groups.length) {
      bestTotal = total;
      best = groups.map((_, gi) => placed.find((p) => p.gi === gi)!.c);
    }
  }
  return best!.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h, lead: c.lead }));
}

const plane = "M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z";

export default function ProjectsMap() {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const sizeRef = useRef(size);
  const [view, setViewState] = useState<View | null>(null);
  const viewRef = useRef<View | null>(null);
  const touched = useRef(false); // the visitor has moved or zoomed the map
  const [dragging, setDragging] = useState(false);
  const [hint, setHint] = useState(false);
  const [isMac, setIsMac] = useState(false);
  const [family, setFamily] = useState("sans-serif");
  const [, setFontsLoaded] = useState(false); // a re-render once the site font is in, so names are measured with it
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef({ x: 0, y: 0 });
  const moved = useRef(false);
  const swallowClick = useRef(false);
  const frame = useRef(0);

  const setView = useCallback((v: View) => {
    viewRef.current = v;
    setViewState(v);
  }, []);

  /** Glide to a view (buttons, double-click). */
  const glide = useCallback(
    (to: (t: number) => View) => {
      cancelAnimationFrame(frame.current);
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / 280);
        setView(to(1 - (1 - t) ** 3));
        if (t < 1) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [setView],
  );

  const zoomBy = useCallback(
    (dz: number, px?: number, py?: number) => {
      const v = viewRef.current;
      if (!v) return;
      touched.current = true;
      const { w, h } = sizeRef.current;
      const [x, y] = [px ?? w / 2, py ?? h / 2];
      const z1 = clampZ(v.z + dz);
      glide((t) => zoomAt(v, v.z + (z1 - v.z) * t, x, y, w, h));
    },
    [glide],
  );

  const reset = useCallback(() => {
    const v = viewRef.current;
    if (!v) return;
    touched.current = false;
    const to = fitAll(sizeRef.current.w, sizeRef.current.h);
    glide((t) => ({ x: v.x + (to.x - v.x) * t, y: v.y + (to.y - v.y) * t, z: v.z + (to.z - v.z) * t }));
  }, [glide]);

  // Measure the map; until the visitor moves it, keep every place in view when the size changes.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const s = { w: el.clientWidth, h: el.clientHeight };
      sizeRef.current = s;
      setSize(s);
      if (s.w > 0 && s.h > 0 && (!viewRef.current || !touched.current)) setView(fitAll(s.w, s.h));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [setView]);

  // Ctrl / ⌘ + scroll (and trackpad pinch) zooms the map; plain scrolling keeps scrolling the page.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setIsMac(/Mac|iPhone|iPad/.test(navigator.userAgent));
    const fam = getComputedStyle(el).fontFamily || "sans-serif";
    setFamily(fam);
    // Names are measured with the site font: once it has loaded, measure again.
    document.fonts?.ready.then(() => setFontsLoaded(true));
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      const v = viewRef.current;
      if (!v) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        touched.current = true;
        cancelAnimationFrame(frame.current);
        const r = el.getBoundingClientRect();
        const dz = Math.max(-1, Math.min(1, -e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.004)));
        setView(zoomAt(v, v.z + dz, e.clientX - r.left, e.clientY - r.top, r.width, r.height));
      } else {
        setHint(true);
        clearTimeout(timer);
        timer = window.setTimeout(() => setHint(false), 1300);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(timer);
    };
  }, [setView]);

  const local = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".fmap__ctrl")) return;
    cancelAnimationFrame(frame.current);
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size === 1) {
      moved.current = false;
      start.current = { x: e.clientX, y: e.clientY };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    const v = viewRef.current;
    if (!prev || !v) return;
    const next = local(e);
    const { w, h } = sizeRef.current;
    if (pointers.current.size === 1) {
      if (!moved.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < 5) return;
      if (!moved.current) {
        moved.current = true;
        touched.current = true;
        setDragging(true);
        try {
          box.current!.setPointerCapture(e.pointerId);
        } catch {
          /* the pointer is already gone */
        }
      }
      const k = 2 ** v.z;
      setView({ ...v, x: v.x - (next.x - prev.x) / k, y: v.y - (next.y - prev.y) / k });
    } else if (pointers.current.size === 2) {
      // Pinch: zoom around the middle of the two fingers and follow it.
      moved.current = true;
      touched.current = true;
      const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(next.x - other.x, next.y - other.y);
      const m0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
      const m1 = { x: (next.x + other.x) / 2, y: (next.y + other.y) / 2 };
      const z = d0 > 0 && d1 > 0 ? zoomAt(v, v.z + Math.log2(d1 / d0), m0.x, m0.y, w, h) : v;
      const k = 2 ** z.z;
      setView({ ...z, x: z.x - (m1.x - m0.x) / k, y: z.y - (m1.y - m0.y) / k });
    }
    pointers.current.set(e.pointerId, next);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size === 0) {
      setDragging(false);
      if (moved.current) {
        // A drag that ends on a pin must not open it.
        moved.current = false;
        swallowClick.current = true;
        window.setTimeout(() => (swallowClick.current = false), 0);
      }
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = viewRef.current;
    if (!v || e.target !== box.current) return;
    const step = 80 / 2 ** v.z;
    const pan: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (pan[e.key]) {
      e.preventDefault();
      touched.current = true;
      setView({ ...v, x: v.x + pan[e.key][0], y: v.y + pan[e.key][1] });
    } else if (e.key === "+" || e.key === "=") zoomBy(1);
    else if (e.key === "-" || e.key === "_") zoomBy(-1);
  };

  const { w, h } = size;
  // Phones: smaller names, placed so they never cover each other.
  const compact = w > 0 && w < 460;
  const zt = view ? clampZ(Math.round(view.z)) : 0;
  const pins = view
    ? places.map((p) => ({
        x: (wx(p.lng) - view.x) * 2 ** view.z + w / 2,
        y: (wy(p.lat) - view.y) * 2 ** view.z + h / 2,
        r: p.kind === "Airport" ? (compact ? 11 : 13) : compact ? 6 : 7,
        side: p.label,
      }))
    : [];
  const groups = view && w > 0 ? groupPins(pins, compact ? 18 : 14) : [];
  const labels = groups.length ? placeLabels(groups, pins, places.map((p) => p.name), w, h, compact, family) : [];

  return (
    <div className={`fmap-wrap ${compact ? "is-compact" : ""}`}>
      <div className="fmap-head">
        <h2>Our locations</h2>
        <div className="fmap__key" aria-hidden>
          <span className="is-live">
            <i />
            Ongoing
          </span>
          <span>
            <i />
            Completed
          </span>
        </div>
      </div>
      <div
        className={`fmap ${dragging ? "is-dragging" : ""}`}
        ref={box}
        role="group"
        tabIndex={0}
        aria-label="Map of our project locations and the airport. Drag or use the arrow keys to move; use + and − to zoom."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          const r = box.current!.getBoundingClientRect();
          zoomBy(1, e.clientX - r.left, e.clientY - r.top);
        }}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onKeyDown={onKeyDown}
      >
        {view && (
          <>
            <div className="fmap__tiles" aria-hidden>
              {/* The level below sits underneath, so the map never shows gaps while new tiles load. */}
              {touched.current &&
                tilesFor(Math.max(MIN_Z - 1, zt - 1), view, w, h).map((t) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={t.key} src={t.src} alt="" draggable={false} style={{ left: t.left, top: t.top, width: t.size, height: t.height }} />
                ))}
              {tilesFor(zt, view, w, h).map((t) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={t.key} src={t.src} alt="" loading="lazy" decoding="async" draggable={false} style={{ left: t.left, top: t.top, width: t.size, height: t.height }} />
              ))}
            </div>
            {groups.map((g, k) => {
              const lb = labels[k];
              if (!lb?.lead) return null;
              // Thin line from the pin to a name that had to move further out.
              const lx = Math.min(Math.max(g.x, lb.x), lb.x + lb.w) - g.x;
              const ly = Math.min(Math.max(g.y, lb.y), lb.y + lb.h) - g.y;
              return <b key={`l${k}`} className="fmap__lead" aria-hidden style={{ left: g.x, top: g.y, width: Math.hypot(lx, ly), transform: `rotate(${Math.atan2(ly, lx)}rad)` }} />;
            })}
            {places.map((p, k) => (
              <a
                key={p.name}
                className={`fmap__pin ${p.kind === "Ongoing" ? "is-live" : ""} ${p.kind === "Airport" ? "fmap__pin--airport" : ""}`}
                style={{ left: pins[k].x, top: pins[k].y }}
                href={p.link}
                target="_blank"
                rel="noopener noreferrer"
                draggable={false}
                aria-label={`${p.name}${p.kind === "Airport" ? "" : `, ${p.kind.toLowerCase()}`}: open in Google Maps`}
              >
                <i aria-hidden>
                  {p.kind === "Airport" && (
                    <svg viewBox="0 0 24 24">
                      <path d={plane} fill="currentColor" />
                    </svg>
                  )}
                </i>
              </a>
            ))}
            {groups.map((g, k) =>
              labels[k] ? (
                <span key={`n${k}`} className={`fmap__name ${g.members.length > 1 ? "fmap__name--two" : ""}`} style={{ left: labels[k].x, top: labels[k].y, width: labels[k].w, height: labels[k].h }}>
                  {g.members.map((m) => (
                    <a key={places[m].name} href={places[m].link} target="_blank" rel="noopener noreferrer" draggable={false} tabIndex={-1} aria-hidden="true">
                      {places[m].name}
                    </a>
                  ))}
                </span>
              ) : null,
            )}
          </>
        )}
        <div className={`fmap__hint ${hint ? "is-on" : ""}`} aria-hidden>
          <span>{isMac ? "Use ⌘ + scroll to zoom the map" : "Use Ctrl + scroll to zoom the map"}</span>
        </div>
        <div className="fmap__ctrl">
          <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in">
            +
          </button>
          <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out">
            −
          </button>
          <button type="button" onClick={reset} aria-label="Show all locations">
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        </div>
        <a className="fmap__credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap
        </a>
      </div>
    </div>
  );
}