"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import EnquiryForm from "./EnquiryForm";
import { Mark } from "./Logo";
import { enquiryOptionValues, getProject } from "@/lib/projects";
import { markPopupClosed, popupDue } from "@/lib/enquiryPrompt";

/** Pages that already are a form (or that the form links to) never get the pop-up. */
const SKIP = ["/contact", "/brochures", "/privacy"];
/** Shown this long after the page is ready (after the preloader, once the hero has come in). */
const DELAY = 1800;

/**
 * Enquiry pop-up shortly after the site opens. A visitor who is only browsing closes it with ×,
 * "No thanks", Esc or a click outside; it then stays away for a day, and for good once an
 * enquiry has been sent from any form. The form is the site's real enquiry form: the thank-you
 * only shows after the server has accepted the enquiry.
 */
export default function EnquiryPopup() {
  const raw = usePathname();
  const path = raw.replace(/\/+$/, "") || "/";
  const [state, setState] = useState<"closed" | "open" | "closing">("closed");
  const [sent, setSent] = useState(false);
  const shown = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const sentRef = useRef(false);

  // On a project page the form starts with that project chosen.
  const slug = path.startsWith("/projects/") ? path.split("/")[2] ?? "" : "";
  const asked = getProject(slug)?.enquiryProject ?? slug;
  const project = enquiryOptionValues.has(asked) ? asked : "";

  useEffect(() => {
    if (shown.current || SKIP.includes(path) || !popupDue()) return;
    let timer = 0;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (shown.current || !popupDue()) return;
        // Wait while the menu or a photo viewer is open.
        if (document.querySelector(".mobile-menu.is-open, .lightbox")) return arm();
        shown.current = true;
        lastFocus.current = document.activeElement as HTMLElement | null;
        setState("open");
      }, DELAY);
    };
    if (window.__sfReady) arm();
    else window.addEventListener("sf:ready", arm, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("sf:ready", arm);
    };
  }, [path]);

  const close = useCallback(() => {
    if (!sentRef.current) markPopupClosed();
    setState((s) => (s === "open" ? "closing" : s));
  }, []);

  // Finish the closing animation, then hand focus back to where it was.
  useEffect(() => {
    if (state !== "closing") return;
    const t = window.setTimeout(() => {
      setState("closed");
      lastFocus.current?.focus?.({ preventScroll: true });
    }, 320);
    return () => window.clearTimeout(t);
  }, [state]);

  // While open: the page behind does not scroll, Esc closes, Tab stays inside the pop-up.
  const isOpen = state === "open";
  useEffect(() => {
    if (!isOpen) return;
    const html = document.documentElement;
    const before = html.style.overflow;
    window.__lenis?.stop();
    html.style.overflow = "hidden";
    cardRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !cardRef.current) return;
      const items = [...cardRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([tabindex='-1']), select, textarea")].filter(
        (el) => el.offsetParent !== null,
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === cardRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = before;
      window.__lenis?.start();
    };
  }, [isOpen, close]);

  useEffect(() => {
    if (sent) cardRef.current?.focus({ preventScroll: true });
  }, [sent]);

  if (state === "closed") return null;

  return (
    <div className={`epop ${state === "closing" ? "is-closing" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={cardRef} className="epop__card" role="dialog" aria-modal="true" aria-labelledby="epop-title" tabIndex={-1}>
        <button type="button" className="epop__x" aria-label="Close" onClick={close}>
          <svg viewBox="0 0 14 14" aria-hidden>
            <path d="M1 1l12 12M13 1L1 13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <div className="epop__inner" data-lenis-prevent>
        <div className="epop__media" aria-hidden>
          <Image src="/images/the-square/east-villa.jpg" alt="" fill sizes="(max-width: 899px) 1px, 380px" />
          <div className="epop__brand">
            <Mark />
            <p>Everything and beyond.</p>
          </div>
        </div>
        <div className="epop__body">
          {sent ? (
            <div className="success" role="status">
              <Mark className="success__mark" />
              <h2 id="epop-title" className="modal__title">
                Thank you.
              </h2>
              <p className="t-lead muted">We have received your enquiry and will be in touch soon.</p>
              <button type="button" className="pill" onClick={close}>
                Continue to the website <span className="arr" aria-hidden>→</span>
              </button>
            </div>
          ) : (
            <>
              <p className="label label--dot">Enquire now</p>
              <h2 id="epop-title" className="modal__title epop__title">
                Let&apos;s find your new home.
              </h2>
              <p className="muted t-small epop__lead">Tell us what you are looking for, and our team will get in touch with you.</p>
              <EnquiryForm
                kind="contact"
                project={project}
                source="popup"
                submitLabel="Send enquiry"
                onSuccess={() => {
                  sentRef.current = true;
                  setSent(true);
                }}
              />
              <button type="button" className="epop__skip" onClick={close}>
                No thanks, I&apos;m just browsing
              </button>
            </>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
