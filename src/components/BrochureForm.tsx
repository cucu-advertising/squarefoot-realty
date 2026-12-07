"use client";

import { useEffect, useRef, useState } from "react";
import { sizeLabel, type AvailableBrochure } from "@/lib/brochureCatalog";
import EnquiryForm, { type EnquirySuccess } from "./EnquiryForm";
import { Mark } from "./Logo";

/**
 * Brochure request: the visitor ticks the brochures they want and shares their details.
 * Only after the server has accepted the enquiry does it return one short-lived, signed
 * download link per brochure; there is no other way to the files.
 */
export default function BrochureForm({ choices }: { choices: AvailableBrochure[] }) {
  // "Download brochure" on a project page links to /brochures?project=<slug>: tick that one.
  const [initial, setInitial] = useState<string[]>(() => (choices.length === 1 ? [choices[0].slug] : []));
  const [result, setResult] = useState<EnquirySuccess | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("project");
    if (q && choices.some((c) => c.slug === q)) setInitial([q]);
  }, [choices]);

  // Bring the downloads into view below the fixed header, and move focus to them.
  useEffect(() => {
    if (!result || !boxRef.current) return;
    titleRef.current?.focus({ preventScroll: true });
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 72;
    const top = boxRef.current.getBoundingClientRect().top;
    if (top < header + 16 || top > window.innerHeight * 0.6) {
      const y = Math.max(0, window.scrollY + top - header - 24);
      if (window.__lenis) window.__lenis.scrollTo(y, { duration: 0.8 });
      else window.scrollTo({ top: y, behavior: "smooth" });
    }
  }, [result]);

  const downloads = result?.downloads ?? [];

  return (
    <>
      {result && (
        <div className="success" role="status" ref={boxRef}>
          <Mark className="success__mark" />
          {downloads.length > 0 ? (
            <>
              <h2 className="modal__title" ref={titleRef} tabIndex={-1}>
                {downloads.length > 1 ? "Your brochures are ready." : "Your brochure is ready."}
              </h2>
              <p className="t-lead muted">Thank you. Our team will be in touch soon.</p>
              <ul role="list" className="bro-dl">
                {downloads.map((d) => (
                  <li key={d.slug}>
                    <a className="bro-dl__a" href={d.url} download={d.downloadName}>
                      <span className="bro-dl__text">
                        <span className="bro-dl__t">{d.title}</span>
                        <span className="bro-dl__m">
                          PDF · {d.pages} pages · {sizeLabel(d.bytes)}
                        </span>
                      </span>
                      <span className="bro-dl__go">
                        Download <span aria-hidden>↓</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              {/* The enquiry was received, but the server returned no download (e.g. an older handler). */}
              <h2 className="modal__title" ref={titleRef} tabIndex={-1}>
                Thank you.
              </h2>
              <p className="t-lead muted">We have received your details. The download could not be prepared just now, so our team will send the brochure to you.</p>
            </>
          )}
          <button type="button" className="pill pill--ghost" onClick={() => setResult(null)}>
            Get another brochure
          </button>
        </div>
      )}
      {/* Stays mounted while the downloads show, so "Get another brochure" keeps the details filled in. */}
      <div hidden={result !== null}>
        <EnquiryForm
          kind="brochure"
          lockProject
          brochureChoices={choices}
          initialBrochures={initial}
          source="brochure-page"
          submitLabel="Get the brochure"
          onSuccess={setResult}
        />
      </div>
    </>
  );
}
