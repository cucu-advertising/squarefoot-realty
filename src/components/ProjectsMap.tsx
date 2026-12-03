"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Footer map: every project plus the airport, on colourful OpenStreetMap tiles. Drag to move, + / − or
 * Ctrl + scroll (⌘ on a Mac) or a pinch to zoom. Each pin opens that place in Google Maps.
 * No map library: tiles and pins are placed here, so nothing extra has to be installed.
 */
type Place = { name: string; kind: "Ongoing" | "Completed" | "Airport"; lat: number; lng: number; link: string; label: "left" | "right" };

// Exact points from the client's Google Maps links. `label` is the side of the pin the name sits on,
// so places that are close together (The Square and The Urban Ranch, Trans Elite and Trans Arcade) never overlap.
const places: Place[] = [
  { name: "Squarefoot Origin", kind: "Ongoing", lat: 17.246768, lng: 78.590807, link: "https://maps.app.goo.gl/m1PAG8Pb8ELZBafp6", label: "left" },
  { name: "The Urban Ranch", kind: "Ongoing", lat: 17.212122, lng: 78.551677, link: "https://maps.app.goo.gl/ekSUp67ANyjE3vSH7", label: "right" },
  { name: "The Square", kind: "Ongoing", lat: 17.214721, lng: 78.548666, link: "https://maps.app.goo.gl/RpviW3FwaGpFM2vx7", label: "left" },
  { name: "Challa Elite", kind: "Completed", lat: 17.210424, lng: 78.473306, link: "https://maps.app.goo.gl/QimbrJW75XLZzyC68", label: "right" },
  { name: "Trans Elite", kind: "Completed", lat: 17.234102, lng: 78.561281, link: "https://maps.app.goo.gl/WFqNnT8fsFJ2R4558", label: "right" },
  { name: "Trans Arcade", kind: "Completed", lat: 17.234653, lng: 78.560603, link: "https://maps.app.goo.gl/5dHmMJH7cLHuy7zFA", label: "left" },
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
  const pad = 52;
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
  // Phones: too narrow for the names on the map, so the pins show as dots and the names follow in a list.
  const compact = w > 0 && w < 460;
  const zt = view ? clampZ(Math.round(view.z)) : 0;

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
            {places.map((p) => (
              <a
                key={p.name}
                className={`fmap__pin fmap__pin--${p.label} ${p.kind === "Ongoing" ? "is-live" : ""} ${p.kind === "Airport" ? "fmap__pin--airport" : ""}`}
                style={{ left: (wx(p.lng) - view.x) * 2 ** view.z + w / 2, top: (wy(p.lat) - view.y) * 2 ** view.z + h / 2 }}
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
                <span>{p.name}</span>
              </a>
            ))}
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
      {compact && (
        <ul role="list" className="fmap__list">
          {places.map((p) => (
            <li key={p.name}>
              <a href={p.link} target="_blank" rel="noopener noreferrer" className={p.kind === "Ongoing" ? "is-live" : p.kind === "Airport" ? "is-airport" : ""}>
                <i aria-hidden />
                {p.name}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}