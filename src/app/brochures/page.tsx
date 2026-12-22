import type { Metadata } from "next";
import Canonical from "@/components/Canonical";
import Link from "next/link";
import BrochureForm from "@/components/BrochureForm";
import { availableBrochures } from "@/lib/brochures";
import { site, telHref, waHref } from "@/lib/site";

const brochures = availableBrochures();
const names = brochures.map((b) => b.project);
const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];

export const metadata: Metadata = {
  title: "Download brochures | Squarefoot Realty",
  description: list
    ? `Share a few details to download the brochures for ${list}.`
    : "Project brochures from Squarefoot Realty, Hyderabad.",
};

// Static page: the list is read from /private/brochures when the site is built. The project in
// ?project=… is ticked in the browser by BrochureForm, so this also works as a plain file.
export default function Brochures() {
  const c = site.contact;
  return (
    <>
      <Canonical path="/brochures" />
      <section className="section s-sand contact-page" data-head="light" aria-labelledby="brochures-title">
        <div className="container contact__head">
          <span className="label label--dot">Brochures</span>
          <h1 id="brochures-title" className="t-display" style={{ marginTop: "var(--sp-2)" }}>
            Download brochures.
          </h1>
          <p className="t-lead muted measure" style={{ marginTop: "var(--sp-2)" }}>
            {brochures.length
              ? "Tick the brochures you would like and share a few details. Your downloads appear as soon as you send the form."
              : "Brochures will be available here soon. Until then, our team will be glad to send you the details."}
          </p>
        </div>
        <div className="container contact">
          <div className="contact__form" data-reveal="fade">
            {brochures.length ? (
              <BrochureForm choices={brochures} />
            ) : (
              <div className="success">
                <h2 className="modal__title">Ask our team.</h2>
                <p className="t-lead muted">Send us an enquiry and we will share the project details with you.</p>
                <Link className="pill" href="/contact">
                  Send an enquiry <span className="arr" aria-hidden>↗</span>
                </Link>
              </div>
            )}
          </div>
          <aside className="contact__aside" aria-label="Contact details" data-reveal="fade" data-delay="0.1">
            <dl>
              {c.phone && (
                <div>
                  <dt>Prefer to talk?</dt>
                  <dd>
                    <a href={telHref(c.phone)}>{c.phone}</a>
                  </dd>
                </div>
              )}
              {c.email && (
                <div>
                  <dt>Email</dt>
                  <dd>
                    <a href={`mailto:${c.email}`}>{c.email}</a>
                  </dd>
                </div>
              )}
              <div>
                <dt>Questions or a site visit</dt>
                <dd>
                  <Link href="/contact">Send an enquiry</Link>
                </dd>
              </div>
            </dl>
            {c.whatsapp && (
              <a className="pill pill--ghost" href={waHref(c.whatsapp)} target="_blank" rel="noopener noreferrer">
                Chat on WhatsApp <span className="arr" aria-hidden>↗</span>
              </a>
            )}
          </aside>
        </div>
      </section>
    </>
  );
}
