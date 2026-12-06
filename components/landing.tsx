"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  CheckCircle2,
  CloudLightning,
  MapPin,
  RadioTower,
  ScanLine,
  Users,
  Waves,
} from "lucide-react";
import { paths, Wordmark } from "./site-header";
const slides = [
  {
    title:
      "Coordinate disaster response across Jammu & Kashmir, from first report to relief",
    text: "Citizen reports, official warnings and relief inventory in one situation map.",
    button: "Open situation map",
    url: paths.map,
  },
  {
    title: "Earthquake response starts with reports from the ground",
    text: "Review seismic observations and register local damage for rescue teams.",
    button: "Explore earthquakes",
    url: paths.quakes,
  },
  {
    title: "Direct relief supplies to the districts that need them most",
    text: "Compare district demand, review surplus stock and confirm a transfer.",
    button: "Review relief inventory",
    url: paths.stock,
  },
];
const tools = [
  {
    name: "Situation map",
    subtitle: "District intelligence",
    title: "Situation",
    bold: "Map",
    checks: [
      "Citizen reports, weather warnings and relief inventory across 20 districts",
      "Location lookup, district filtering and selectable map layers",
    ],
    url: paths.map,
    button: "Explore the map",
    I: MapPin,
  },
  {
    name: "Rescue allocation",
    subtitle: "Team coordination",
    title: "Rescue",
    bold: "Allocation",
    checks: [
      "Four visible factors determine incident priority",
      "Team specialty, proximity and crew size inform each proposed assignment",
    ],
    url: paths.rescue,
    button: "Review allocations",
    I: Users,
  },
  {
    name: "Relief inventory",
    subtitle: "Resource coordination",
    title: "Relief",
    bold: "Redistribution",
    checks: [
      "Compare district stock against recorded need",
      "Review donor and recipient balances before moving supplies",
    ],
    url: paths.stock,
    button: "Review inventory",
    I: Boxes,
  },
  {
    name: "Earthquake monitor",
    subtitle: "Seismic observations",
    title: "Earthquake",
    bold: "Monitor",
    checks: [
      "View recorded epicentres within the mapped districts",
      "Report local impact and request a structural rescue team",
    ],
    url: paths.quakes,
    button: "View earthquakes",
    I: Activity,
  },
];
function LinkButton({
  href,
  children,
  outline = false,
}: {
  href: string;
  children: React.ReactNode;
  outline?: boolean;
}) {
  return (
    <a className={outline ? "outline-action" : "red-action"} href={href}>
      {children}
      <ArrowRight size={17} />
    </a>
  );
}
export default function Landing() {
  const [slide, setSlide] = useState(0),
    [feature, select] = useState(0);
  const hero = slides[slide],
    f = tools[feature];
  return (
    <main className="portal-main">
      <section
        className={"hero hero-" + slide}
        aria-label="District response highlights"
      >
        <div className="hero-ribs" aria-hidden="true">
          {Array.from({ length: 13 }, (_, i) => (
            <i key={i} style={{ left: i * 8 - 9 + "%" }} />
          ))}
        </div>
        <div className="hero-content">
          <div className="hero-lockup">
            <Wordmark />
            <i />
            <span>Jammu &amp; Kashmir</span>
          </div>
          <h1 key={hero.title}>{hero.title}</h1>
          <p>{hero.text}</p>
          <LinkButton href={hero.url}>{hero.button}</LinkButton>
        </div>
        <div className="slide-dots">
          {slides.map((v, i) => (
            <button
              className={slide === i ? "selected" : ""}
              aria-label={"Show slide " + (i + 1) + ": " + v.title}
              aria-pressed={slide === i}
              key={v.title}
              onClick={() => setSlide(i)}
            />
          ))}
        </div>
      </section>
      <section className="unified-section">
        <div className="night-texture" />
        <div>
          <h2>
            RESQNET response platform
            <br />
            One situation picture for all 20 districts
          </h2>
          <p>
            Bring citizen reports, official warnings and district inventory into
            a shared response workspace.
          </p>
          <p>
            See which incident needs attention first and why each rescue team
            has been recommended.
          </p>
          <LinkButton href={paths.overview}>Explore the platform</LinkButton>
        </div>
      </section>
      <section className="portal-section tools-section">
        <h2>District response tools</h2>
        <div className="feature-select">
          {tools.map((tool, i) => (
            <button
              key={tool.name}
              className={i === feature ? "chosen" : ""}
              aria-pressed={i === feature}
              onClick={() => select(i)}
            >
              <tool.I size={27} />
              {tool.name}
            </button>
          ))}
        </div>
        <div className="feature-split">
          <div className="feature-copy">
            <span className="red-kicker">{f.subtitle}</span>
            <h3>
              {f.title}
              <br />
              <strong>{f.bold}</strong>
            </h3>
            <ul>
              {f.checks.map((c) => (
                <li key={c}>
                  <CheckCircle2 size={21} />
                  {c}
                </li>
              ))}
            </ul>
            <div className="action-row">
              <LinkButton href={f.url}>{f.button}</LinkButton>
              <LinkButton outline href={paths.report}>
                Report an incident
              </LinkButton>
            </div>
          </div>
          <div className="feature-preview">
            <div className="mini-dashboard">
              <div className="mini-bar">
                <Wordmark />
                <span>District operations</span>
                <RadioTower size={13} />
              </div>
              <div className="mini-heading">
                {f.name}
                <small>Exercise view</small>
              </div>
              <div className="mini-stats">
                <span>
                  Districts<b>20</b>
                </span>
                <span>
                  Resource types<b>3</b>
                </span>
                <span>
                  Priority factors<b>4</b>
                </span>
              </div>
              <div className="mini-map">
                <span>Srinagar</span>
                <span>Ramban</span>
                <span>Jammu</span>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="portal-section story-section">
        <h2>
          Match district relief supplies
          <br />
          to the need on the ground
        </h2>
        <div className="story-split">
          <div
            className="story-photo"
            role="img"
            aria-label="A shikara on Dal Lake at sunset in Srinagar"
          />
          <div className="story-copy">
            <h3>
              Baramulla can send 90 food kits to Srinagar and still cover its
              own district’s needs.
            </h3>
            <p>
              <strong>Relief transfer exercise</strong>
              <br />
              Jammu &amp; Kashmir district inventory
            </p>
            <div className="action-row">
              <LinkButton href={paths.stock}>Review transfers</LinkButton>
              <LinkButton outline href={paths.rules}>
                See the method
              </LinkButton>
            </div>
          </div>
        </div>
      </section>
      <section className="portal-section">
        <h2>Explore response capabilities</h2>
        <div className="resource-cards">
          {[
            {
              k: "Weather intelligence",
              h: "Monitor district warnings",
              p: "Read source bulletins, severity and expiry times from NDMA SACHET.",
              url: paths.weather,
              art: "storm",
            },
            {
              k: "Earthquake response",
              h: "Review recorded earthquakes",
              p: "Explore seismic observations and report affected people and local damage.",
              url: paths.quakes,
              art: "quake",
            },
            {
              k: "Relief coordination",
              h: "Redirect surplus supplies",
              p: "Find district shortfalls and move the right type of relief where it is needed.",
              url: paths.stock,
              art: "relief",
            },
          ].map((v) => (
            <article key={v.art}>
              <div className={"resource-art " + v.art} aria-hidden="true">
                {v.art === "storm" ? (
                  <>
                    <CloudLightning />
                    <Waves />
                  </>
                ) : v.art === "quake" ? (
                  <>
                    <ScanLine />
                    <Activity />
                  </>
                ) : (
                  <>
                    <div className="dot-map" />
                    <Boxes />
                  </>
                )}
              </div>
              <div className="resource-copy">
                <span className="red-kicker">{v.k}</span>
                <h3>{v.h}</h3>
                <i />
                <p>{v.p}</p>
                <LinkButton href={v.url}>Explore</LinkButton>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="bottom-cta">
        <h2>Open the district response workspace</h2>
        <div className="action-row">
          <LinkButton href={paths.overview}>Open console</LinkButton>
          <LinkButton outline href={paths.report}>
            Report incident
          </LinkButton>
          <a href={paths.location}>
            Use my location <ArrowRight size={16} />
          </a>
        </div>
      </section>
      <footer className="portal-footer">
        <div className="footer-brand">
          <Link href="/" aria-label="RESQNET home">
            <Wordmark />
          </Link>
          <div>
            <a aria-label="Situation map" href={paths.map}>
              <MapPin />
            </a>
            <a aria-label="Earthquake monitor" href={paths.quakes}>
              <Activity />
            </a>
            <a aria-label="Alert center" href={paths.alerts}>
              <Bell />
            </a>
          </div>
        </div>
        <div className="footer-grid">
          {[
            [
              "Get started",
              ["Operations overview", paths.overview],
              ["Report an incident", paths.report],
              ["Find my district", paths.location],
            ],
            [
              "Operations",
              ["Situation map", paths.map],
              ["Incident reports", paths.reports],
              ["Rescue allocation", paths.rescue],
            ],
            [
              "Hazards",
              ["Earthquake monitor", paths.quakes],
              ["Weather warnings", paths.weather],
              ["Report shaking", paths.quakeReport],
            ],
            [
              "Relief",
              ["District inventory", paths.stock],
              ["Redistribution", paths.stock],
              ["Allocation method", paths.rules],
            ],
            [
              "Sources",
              ["NDMA SACHET", "https://sachet.ndma.gov.in/CapFeed"],
              [
                "USGS Earthquake Catalog",
                "https://earthquake.usgs.gov/earthquakes/search/",
              ],
              ["Map and photo credits", "/credits"],
            ],
          ].map(([name, ...items]) => (
            <div key={name as string}>
              <h3>{name}</h3>
              {(items as string[][]).map(([label, url]) => (
                <a href={url} key={label}>
                  {label}
                  {url.startsWith("https:") && <ArrowUpRight size={13} />}
                </a>
              ))}
            </div>
          ))}
        </div>
      </footer>
    </main>
  );
}
