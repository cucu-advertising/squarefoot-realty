import type { Metadata } from "next";
import Canonical from "@/components/Canonical";
import Hero from "@/components/Hero";
import OurProjects from "@/components/OurProjects";
import DeliveredReel from "@/components/DeliveredReel";
import Closing from "@/components/Closing";
import { EnquireButton } from "@/components/Enquiry";
import { TLink } from "@/components/ui";

export const metadata: Metadata = {
  title: "Premium Villas | Residential Projects in Hyderabad | Squarefoot Realty",
  description:
    "Explore Premium Villas and Residential Projects in Hyderabad by Squarefoot Realty. Discover thoughtfully planned homes in promising locations.",
  keywords: "residential projects in hyderabad, villa projects in hyderabad, upcoming villa projects in hyderabad, luxury villa projects, apartments in hyderabad, villa communities in hyderabad",
};

/** Same structure as the home page: hero → ongoing projects (sideways row) → completed (reel) → closing. */
export default function ProjectsPage() {
  return (
    <>
      <Canonical path="/projects" />
      <Hero
        image={{ src: "/images/the-square/masterplan-aerial.jpg", width: 3840, height: 2160, alt: "Aerial view of The Square beside the Outer Ring Road" }}
        position="50% 55%"
        mobilePosition="40% 55%"
        label="Projects · Hyderabad"
        title="Places designed to be lived in."
        links={
          <>
            <TLink href="#list">Ongoing</TLink>
            <EnquireButton className="tlink" source="projects-hero" icon="">
              <span className="tlink__t">Enquire now</span>
              <span className="tlink__a" aria-hidden>
                →
              </span>
            </EnquireButton>
          </>
        }
        meta={["03 ongoing", "04 completed with OC"]}
      />

      {/* 02 — Ongoing, side by side */}
      <OurProjects id="list" curtain label="Ongoing" title="Three communities, one corridor." />

      {/* 03 — Completed */}
      <DeliveredReel
        id="delivered"
        intro={
          <>
            <span className="label label--dot">Completed · OC received</span>
            <h2 className="t-display" data-split>
              Finished, not just promised.
            </h2>
            <p className="t-lead muted measure">Families live in these homes today. A series of layout and plotting ventures completes the record.</p>
            <TLink href="/about">Our story</TLink>
          </>
        }
      />

      {/* 04 — Closing */}
      <Closing image={{ src: "/images/the-urban-ranch/aerial-dusk.jpg", width: 3840, height: 2143, alt: "The Urban Ranch at dusk" }}>
        <span className="label">Get in touch</span>
        <div className="closing__row" style={{ marginTop: "var(--sp-2)" }}>
          <div>
            <h2 className="t-hero">Find the one that fits.</h2>
            <p className="t-lead" style={{ marginTop: "var(--sp-2)", maxWidth: "40ch", opacity: 0.88 }}>
              Tell us what you are looking for and our team will walk you through the options.
            </p>
          </div>
          <div className="btn-row">
            <EnquireButton className="pill pill--red" source="projects-closing">
              Enquire now
            </EnquireButton>
          </div>
        </div>
      </Closing>
    </>
  );
}
