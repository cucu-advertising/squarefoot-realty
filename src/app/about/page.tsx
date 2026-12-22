import Image from "next/image";
import type { Metadata } from "next";
import Canonical from "@/components/Canonical";
import Hero from "@/components/Hero";
import Closing from "@/components/Closing";
import Link from "next/link";
import { EnquireButton } from "@/components/Enquiry";
import { Mark } from "@/components/Logo";
import { TLink } from "@/components/ui";

export const metadata: Metadata = {
  title: "Villa Projects | Trusted Real Estate Developers in Hyderabad - About Us",
  description:
    "Discover Villa Projects by trusted Real Estate Developers in Hyderabad. Learn about Squarefoot Realty's experience in creating quality residential spaces.",
  keywords: "real estate developers in hyderabad, residential projects in hyderabad, residential villas, villa ventures in hyderabad, luxury homes in hyderabad",
};

const builds: { t: string; d: string; img?: string }[] = [
  { t: "Apartments", d: "Thoughtfully planned homes close to where Hyderabad works and grows.", img: "/images/challa-elite/elevation-corner.jpg" },
  { t: "Villas & gated communities", d: "Boutique communities planned around how a modern family lives.", img: "/images/the-square/east-villa.jpg" },
  { t: "Commercial addresses", d: "Functional, well-located spaces for businesses.", img: "/images/trans-arcade/exterior.jpg" },
  { t: "Layouts & plotting", d: "Master-planned layouts with clear planning and good access." },
  { t: "Customer care", d: "Clear communication, transparent paperwork and support after move-in." },
];
const steps = [
  ["Listen", "We start with what you need, not what we have to sell."],
  ["Plan", "Options, numbers and paperwork in plain language."],
  ["Build", "Quality delivered, and you kept informed along the way."],
  ["Stay", "Available long after the keys change hands."],
];


// The co-founders, as supplied by the client.
const founders = [
  {
    name: "Ashok Reddy Alugonda",
    role: "Co-Founder",
    bio: [
      "A first-generation entrepreneur and civil engineer from CBIT, Hyderabad (1985), Ashok Reddy Alugonda has spent three decades turning lands into landmarks. Across multiple projects in South Hyderabad, his plotted layouts, apartments, commercial spaces and villas reflect an engineer's rigour and a builder's eye for detail, and have grown into neighbourhoods designed with care.",
      "Over the years, many families and investors have placed their trust in him, and he has honoured it by delivering on the promises made. That quiet consistency remains the foundation on which Squarefoot Realty is built. Today, he continues to guide every project with the same integrity and commitment that have defined his journey from the very first layout. ",
    ],
  },
  {
    name: "Vishwateja Reddy Alugonda",
    role: "Co-Founder",
    bio: [
      "With a B.Tech and M.Tech in Materials Science & Technology from IIT (BHU), Varanasi, and an MBA from the Indian School of Business, Hyderabad, Vishwateja Reddy Alugonda combines analytical depth with a strategist's eye. Five years in growth strategy and marketing, at Novartis and Swiggy, gave him a disciplined approach to building brands and leading teams, which he now brings to real estate.",
      "Over the past five years, he has conceptualised new age living experiences and been closely involved from inception in shaping The Square, The Urban Ranch and Squarefoot Origin, all of which are now progressing steadily towards completion. He is the force behind the Squarefoot Realty brand, envisioning it as the most trusted name in crafting everything a home can be, and beyond.",
    ],
  },
];

export default function About() {
  return (
    <>
      <Canonical path="/about" />
      <Hero
        image={{ src: "/images/the-square/terrace-view.jpg", width: 3840, height: 2160, alt: "Villa with terrace garden at The Square" }}
        position="50% 45%"
        mobilePosition="45% 50%"
        label="About Squarefoot Realty"
        title="The people behind the places."
        links={
          <>
            <TLink href="/projects">Our projects</TLink>
            <EnquireButton className="tlink" source="about-hero" icon="">
              <span className="tlink__t">Enquire now</span>
              <span className="tlink__a" aria-hidden>
                →
              </span>
            </EnquireButton>
          </>
        }
        meta={["Formerly Sai Teja Developers", "Three decades · Hyderabad"]}
      />

      <section id="who" className="section s-sand curtain" data-head="light" aria-labelledby="who-title">
        <div className="container statement">
          <span className="label label--dot statement__label" data-reveal="fade">
            Who we are
          </span>
          <div className="statement__body">
            <h2 id="who-title" className="t-statement" data-scrub>
              <span className="inline-img" aria-hidden>
                <Image src="/images/the-square/terrace-view.jpg" alt="" width={160} height={70} sizes="160px" />
              </span>
              A Hyderabad developer shaped by partners who have spent a generation turning lands into landmarks.
            </h2>
            <div className="statement__foot" data-reveal="fade">
              <div className="evo" style={{ border: 0, padding: 0 }}>
                <span>
                  <small>We began as</small>Sai Teja Developers
                </span>
                <i aria-hidden />
                <span>
                  <small>Today we are</small>Squarefoot Realty
                </span>
              </div>
              <p className="t-small muted measure">The same discipline, the same standards and a long record of promises kept.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section s-ink" data-head="dark" aria-labelledby="minds-title">
        <div className="container brand">
          <div className="brand__mark">
            <Mark title="The Squarefoot square and sun" anim />
          </div>
          <div className="brand__text">
            <span className="label label--dot" data-reveal="fade">
              The minds behind it
            </span>
            <h2 id="minds-title" className="t-display" data-split>
              Engineering precision. Business sense.
            </h2>
            <p className="t-lead muted measure" data-reveal="fade">
                            Alumni of IIT, ISB, CBIT and other leading institutions, with experience across IT, government service and consulting.
            </p>
          </div>
        </div>
        <div className="container founders">
          {founders.map((f) => (
            <article key={f.name} className="founder" data-reveal="fade">
              <h3 className="founder__name">{f.name}</h3>
              <p className="founder__role">{f.role}</p>
              <div className="founder__bio">
                {f.bio.map((para, k) => (
                  <p key={k}>{para}</p>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section s-sand" data-head="light" aria-labelledby="build-title">
        <div className="container">
          <div className="head-row">
            <div className="stack">
              <span className="label label--dot" data-reveal="fade">
                What we build
              </span>
              <h2 id="build-title" className="t-display" data-split>
                From the first plan to the last handover.
              </h2>
            </div>
            <p className="head-row__side muted" data-reveal="fade">
              Our team looks after every stage, so buyers and landowners deal with people they can trust.
            </p>
          </div>
          <ol role="list" className="builds">
            {builds.map((b, i) => (
              <li key={b.t} className={`builds__row ${b.img ? "has-img" : ""}`} data-reveal="fade">
                <span className="builds__n">0{i + 1}</span>
                <h3 className="builds__t">{b.t}</h3>
                <p className="builds__d">{b.d}</p>
                {b.img && (
                  <span className="builds__img" aria-hidden>
                    <Image src={b.img} alt="" fill sizes="260px" />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section s-sand" data-head="light" aria-labelledby="approach-title" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="head-row">
            <div className="stack">
              <span className="label label--dot" data-reveal="fade">
                Our approach
              </span>
              <h2 id="approach-title" className="t-display" data-split>
                Four steps. No surprises.
              </h2>
            </div>
          </div>
          <ol role="list" className="steps">
            {steps.map(([t, d], i) => (
              <li key={t} data-reveal="fade" data-delay={i * 0.08}>
                <span className="label muted">0{i + 1}</span>
                <h3>{t}</h3>
                <p className="muted t-small">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <Closing image={{ src: "/images/the-square/square2.jpg", width: 3840, height: 2160, alt: "Tree-lined avenue at The Square" }}>
        <span className="label">Talk to us</span>
        <div className="closing__row" style={{ marginTop: "var(--sp-2)" }}>
          <div>
            <h2 className="t-hero">Everything and Beyond.</h2>
            <p className="t-lead" style={{ marginTop: "var(--sp-2)", maxWidth: "40ch", opacity: 0.88 }}>
              Some buildings you live in. Some you call home.
            </p>
          </div>
          <div className="btn-row">
            <EnquireButton className="pill pill--red" source="about-closing">
              Enquire now
            </EnquireButton>
            <Link href="/projects" className="pill pill--ghost">
              Explore projects <span className="arr" aria-hidden>↗</span>
            </Link>
          </div>
        </div>
      </Closing>
    </>
  );
}
