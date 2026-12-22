import type { Metadata } from "next";
import Canonical from "@/components/Canonical";
import ContactForm from "@/components/ContactForm";
import MapEmbed from "@/components/MapEmbed";
import { officePin } from "@/lib/sites";
import { site, telHref, waHref } from "@/lib/site";
import Link from "next/link";
import { availableBrochures } from "@/lib/brochures";

export const metadata: Metadata = {
  title: "Hyderabad Real Estate | Premium duplex villas in Hyderabad - Contact",
  description:
    "Connect with Squarefoot Realty for Hyderabad Real Estate enquiries. Explore Premium duplex villas in Hyderabad and find your ideal residential property.",
  keywords: "squarefoot realty contact, real estate in hyderabad, villas in hyderabad, residential apartments, luxury villa projects, property developers in hyderabad",
};

// Static page: the project in ?project=… is picked up in the browser by ContactForm, so the page
// also works as a plain file on ordinary hosting.
export default function Contact() {
  const c = site.contact;
  return (
    <>
      <Canonical path="/contact" />
      <section id="form" className="section s-sand contact-page" data-head="light" aria-labelledby="contact-title">
        <div className="container contact__head">
          <span className="label label--dot">Contact us</span>
          <h1 id="contact-title" className="t-display" style={{ marginTop: "var(--sp-2)" }}>
            Let&apos;s talk.
          </h1>
          <p className="t-lead muted measure" style={{ marginTop: "var(--sp-2)" }}>
            Share a few details and our team will get back to you shortly.
          </p>
        </div>
        <div className="container contact">
          <div className="contact__form" data-reveal="fade">
            <ContactForm />
          </div>
          <aside className="contact__aside" aria-label="Contact details" data-reveal="fade" data-delay="0.1">
            <dl>
              <div>
                <dt>Corporate office</dt>
                <dd>
                  <p style={{ whiteSpace: "pre-line" }}>{c.office ?? "Hyderabad, Telangana"}</p>
                  <div className="contact__map">
                    <MapEmbed point={officePin} label="Squarefoot Realty corporate office" note="Pinned on our corporate office." />
                  </div>
                </dd>
              </div>
              {c.siteOffice && (
                <div>
                  <dt>Site office · Squarefoot Origin</dt>
                  <dd style={{ whiteSpace: "pre-line" }}>{c.siteOffice}</dd>
                </div>
              )}
              {c.phone && (
                <div>
                  <dt>Phone</dt>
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
              {availableBrochures().length > 0 && (
                <div>
                  <dt>Brochures</dt>
                  <dd>
                    <Link href="/brochures">Download project brochures</Link>
                  </dd>
                </div>
              )}
              {c.hours && (
                <div>
                  <dt>Hours</dt>
                  <dd>{c.hours}</dd>
                </div>
              )}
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
