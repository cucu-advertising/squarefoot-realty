import Link from "next/link";
import { LogoHorizontal } from "./Logo";
import ProjectsMap from "./ProjectsMap";
import { site, telHref } from "@/lib/site";
import { pageProjects, getProject } from "@/lib/projects";
import { availableBrochures } from "@/lib/brochures";

/** Footer as a bordered card on sand (reference pattern), with Squarefoot's own content and legal lines. */
export default function Footer() {
  const c = site.contact;
  const arcade = getProject("trans-arcade");
  const hasContact = c.phone || c.email || c.office;
  const hasBrochures = availableBrochures().length > 0;
  return (
    <footer className="footer" data-head="light">
      <div className="footer__card">
        <div className="footer__top">
          <LogoHorizontal />
        </div>
                <div className="footer__map">
          
          <ProjectsMap />
        </div>
        <div className="footer__mid">
          <div>
            <p className="t-display footer__tag">Come home to more.</p>
            <p className="muted t-small" style={{ marginTop: "var(--sp-2)", maxWidth: "36ch" }}>
              Squarefoot Realty, formerly Sai Teja Developers. Three decades of building in Hyderabad.
            </p>
          </div>
          <div>
            <h2>Explore</h2>
            <ul role="list" className="footer__list">
              {site.nav.map((n) => (
                <li key={n.href}>
                  <Link href={n.href}>{n.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Projects</h2>
            <ul role="list" className="footer__list">
              {pageProjects.map((p) => (
                <li key={p.slug}>
                  <Link href={`/projects/${p.slug}`}>{p.name}</Link>
                </li>
              ))}
              {arcade && (
                <li>
                  <Link href="/projects#delivered">{arcade.name}</Link>
                </li>
              )}
            </ul>
          </div>
          <div>
            <h2>Contact</h2>
            <ul role="list" className="footer__list">
              
              {c.phone && (
                <li>
                  <a href={telHref(c.phone)}>{c.phone}</a>
                </li>
              )}
              {c.email && (
                <li>
                  <a href={`mailto:${c.email}`}>{c.email}</a>
                </li>
              )}
              {!hasContact && <li className="muted">Hyderabad, Telangana</li>}
              <li>
                <Link href="/contact">Send an enquiry</Link>
              </li>
              {hasBrochures && (
                <li>
                  <Link href="/brochures">Download brochures</Link>
                </li>
              )}
              {site.social.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
                    {c.office && (
            <div className="footer__office">
              <h2>Corporate office</h2>
              <p>{c.office}</p>
            </div>
          )}
        </div>
        <div className="footer__legal">
          <p>
            Images are artist&apos;s impressions, not a legal offering. Specifications, plans and elevations may change at the promoters&apos;
            discretion. Please verify details with our team and the relevant RERA registration.
          </p>
          <div className="footer__legal-row">
            <span className="footer__copy">
              <span>© {new Date().getFullYear()} Squarefoot Realty. All rights reserved.</span>
              <span className="footer__credit">Designed and developed by Cucu Advertising</span>
            </span>
            <span style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
              <Link href="/privacy">Privacy Policy</Link>
              <a href="#main" className="footer__totop">
                Back to top <span aria-hidden>↑</span>
              </a>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
