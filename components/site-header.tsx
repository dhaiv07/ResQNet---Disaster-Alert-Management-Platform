"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  ChevronDown,
  LocateFixed,
  Menu,
  Search,
  X,
} from "lucide-react";
import { districts } from "../lib/response";
import { ProfileMenu } from "./google-sign-in";

export function Wordmark() {
  return (
    <span className="relay-wordmark">
      <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" className="resq-symbol">
        <path d="M16 4 27 10.5v11L16 28 5 21.5v-11L16 4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
        <path d="M16 8v16M9 12l14 8M23 12 9 20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
        <circle cx="16" cy="16" r="4.2" fill="currentColor"/>
        <path d="M16 14v4m-2-2h4" stroke="var(--mark-cut, #fff)" strokeWidth="1.2" strokeLinecap="round"/>
      </svg>
      <span>ResQNet</span>
    </span>
  );
}
export const paths = {
  overview: "/console#overview",
  map: "/console#situation-map",
  reports: "/console#incident-reports",
  weather: "/console#weather-warnings",
  quakes: "/console#earthquake-monitor",
  rescue: "/console#rescue-allocation",
  stock: "/console#relief-inventory",
  alerts: "/console#alert-center",
  report: "/console?action=report#incident-reports",
  location: "/console?action=locate#situation-map",
  rules: "/console?action=rules#rescue-allocation",
  workspace: "/console?action=workspace#overview",
  quakeReport: "/console?action=report&kind=Earthquake#incident-reports",
};
const topics = [
  {
    group: "Platform",
    items: [
      [
        "Operations overview",
        "See district incidents, available teams and relief stock.",
        paths.overview,
      ],
      [
        "Situation map",
        "Explore incident markers, weather bulletins and district inventory.",
        paths.map,
      ],
      [
        "Decision method",
        "Inspect the four factors behind every rescue priority.",
        paths.rules,
      ],
    ],
  },
  {
    group: "Response",
    items: [
      [
        "Rescue allocation",
        "Review a proposed team and approve a dispatch.",
        paths.rescue,
      ],
      [
        "Relief redistribution",
        "Move food, medical and shelter kits between districts.",
        paths.stock,
      ],
      [
        "District alerts",
        "Send an update and enable browser notifications.",
        paths.alerts,
      ],
    ],
  },
  {
    group: "Hazards",
    items: [
      [
        "Earthquakes",
        "Explore recorded seismic events and report local damage.",
        paths.quakes,
      ],
      [
        "Weather warnings",
        "Read current NDMA SACHET district bulletins.",
        paths.weather,
      ],
      [
        "Incident reports",
        "Review flooding, landslides, snow and medical needs.",
        paths.reports,
      ],
    ],
  },
  {
    group: "Districts",
    items: districts.map((d) => [
      d,
      "",
      "/console?district=" + encodeURIComponent(d) + "#situation-map",
    ]),
  },
  {
    group: "Decision support",
    items: [
      ["Landslide research intelligence", "Compare Himalayan ML benchmarks and SHAP explanations.", "/landslide-research"],
      ["Disaster digital twin", "Run isolated 24-hour disaster response exercises.", "/digital-twin"],
      ["Environmental anomaly intelligence", "Explore trained district ML models and recent weather assessments.", "/anomaly"],
      [
        "Priority scoring",
        "Compare severity, exposure, shortages and official warnings.",
        paths.rules,
      ],
      [
        "Recommended dispatch",
        "See which compatible rescue team should respond first.",
        paths.rescue,
      ],
      [
        "Transfer review",
        "Compare district balances before confirming an allocation.",
        paths.stock,
      ],
    ],
  },
  {
    group: "Resources",
    items: [
      [
        "Submit a report",
        "Record the location, severity and number of people affected.",
        paths.report,
      ],
      [
        "Use my location",
        "Find your district using your device location.",
        paths.location,
      ],
      [
        "Choose a workspace",
        "Switch between live operations and an exercise.",
        paths.workspace,
      ],
    ],
  },
];
export function SiteHeader() {
  const [banner, b] = useState(true),
    [menu, m] = useState(""),
    [mobile, mm] = useState(false),
    [query, q] = useState("");
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        m("");
        mm(false);
      }
    };
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        m("");
        mm(false);
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", outside);
    };
  }, []);
  const close = () => {
    m("");
    mm(false);
  };
  const selected = topics.find((t) => t.group === menu);
  return (
    <>
      <div className="mast-top rq-enterprise-mast">
        {banner && (
          <div className="newsbar">
            <span><i className="rq-announcement-dot" aria-hidden="true"/>Disaster response across Jammu &amp; Kashmir.</span>
            <a href={paths.map}>Explore the situation map <ArrowRight size={13}/></a>
            <button aria-label="Dismiss announcement" onClick={() => b(false)}>
              <X />
            </button>
          </div>
        )}
        <div className="utility-links">
          <a href={paths.report}>Need to report an incident?</a>
          <i />
          <a href={paths.weather}>Weather bulletins</a>
          <i />
          <a href={paths.stock}>Relief inventory</a>
          <i />
          <a href={paths.alerts}>Alert center</a>
        </div>
      </div>
      <header className="site-nav rq-enterprise-nav" ref={ref}>
        <Link href="/" aria-label="RESQNET home" className="home-logo">
          <Wordmark />
        </Link>
        <button
          className="compact-menu"
          onClick={() => {
            mm(!mobile);
            m("");
          }}
          aria-label="Toggle navigation"
          aria-expanded={mobile}
        >
          {mobile ? <X /> : <Menu />}
        </button>
        <nav
          aria-label="Platform navigation"
          className={mobile ? "visible" : ""}
        >
          {topics.map((t) => (
            <button
              className={menu === t.group ? "active" : ""}
              key={t.group}
              onClick={() => m(menu === t.group ? "" : t.group)}
              aria-expanded={menu === t.group}
            >
              {t.group}
              <ChevronDown size={16} />
            </button>
          ))}
        </nav>
        <div className="header-tools">
          <button
            aria-label="Search the platform"
            onClick={() => {
              m(menu === "Search" ? "" : "Search");
              mm(false);
              q("");
            }}
          >
            <Search />
          </button>
          <a href={paths.alerts} aria-label="District alerts">
            <Bell />
          </a>
          <a href={paths.location} aria-label="Find my district">
            <LocateFixed />
          </a>
          <ProfileMenu variant="header" workspaceHref={paths.workspace} />
        </div>
        <a className="red-action nav-cta" href={paths.overview}>
          Open console <ArrowRight size={17} />
        </a>
        {selected && (
          <div
            className={
              "mega-menu " + (menu === "Districts" ? "district-mega" : "")
            }
          >
            <div className="mega-inner">
              <div className="mega-title">
                {selected.group} <ArrowRight size={17} />
                <button onClick={close} aria-label="Close menu">
                  <X size={18} />
                </button>
              </div>
              <div className="mega-grid">
                {selected.items.map(([label, body, url]) => (
                  <a href={url} onClick={close} key={label}>
                    <strong>{label}</strong>
                    {body && <p>{body}</p>}
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
        {menu === "Search" && (
          <div className="mega-menu">
            <div className="mega-inner">
              <label className="portal-search">
                <Search size={20} />
                <input
                  autoFocus
                  placeholder="Search districts, hazards and response tools"
                  value={query}
                  onChange={(e) => q(e.target.value)}
                />
                <button aria-label="Close search" onClick={close}>
                  <X size={18} />
                </button>
              </label>
              <div className="result-links">
                {topics
                  .flatMap((t) => t.items)
                  .filter(([name, body]) =>
                    (name + " " + body)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .slice(0, 12)
                  .map(([name, , url]) => (
                    <a href={url} onClick={close} key={name}>
                      {name}
                      <ArrowRight size={14} />
                    </a>
                  ))}
                {!topics
                  .flatMap((t) => t.items)
                  .some(([name, body]) =>
                    (name + " " + body)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  ) && <p>No matching district or tool.</p>}
              </div>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
