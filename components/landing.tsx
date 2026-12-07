"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { locations, districts, goods, type State } from "../lib/response";
import {
  Activity,
  ClipboardList,
  ShieldCheck,
  Network,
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
type DistrictShape = {properties:{name:string};geometry:{type:"Polygon";coordinates:number[][][]}|{type:"MultiPolygon";coordinates:number[][][][]}};
function Radar({compact=false}:{compact?:boolean}) {
 const [shapes,setShapes]=useState<DistrictShape[]>([]);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{const controller=new AbortController();fetch("/map/districts.json",{signal:controller.signal}).then(r=>{if(!r.ok)throw Error("Map unavailable");return r.json()}).then(data=>{if(!Array.isArray(data.features)||data.features.length!==districts.length)throw Error("Incomplete geography");setShapes(data.features)}).catch(()=>{if(!controller.signal.aborted)setFailed(true)});return()=>controller.abort()},[]);
 const rings=shapes.flatMap(f=>f.geometry.type==="Polygon"?f.geometry.coordinates:f.geometry.coordinates.flat());
 const points=rings.flat();
 if(!points.length)return <div className="rq-geography-placeholder" role="status">{failed?"District geography unavailable":"Loading district geography…"}</div>;
 const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
 const aspect=Math.cos((minY+maxY)/2*Math.PI/180);
 const scale=Math.min(476/((maxX-minX)*aspect),420/(maxY-minY));
 const project=(lon:number,lat:number)=>[280+(lon-(minX+maxX)/2)*aspect*scale,245+((minY+maxY)/2-lat)*scale];
 const path=(ring:number[][])=>ring.map(([lon,lat],i)=>{const [x,y]=project(lon,lat);return (i?"L":"M")+x.toFixed(1)+","+y.toFixed(1)}).join(" ")+"Z";
 const names=compact?["Jammu","Srinagar","Kishtwar","Kupwara"]:["Jammu","Srinagar","Kishtwar","Kupwara","Poonch","Kathua"];
 return <svg className="rq-radar rq-geography" viewBox="0 0 560 500" role="img" aria-label="District boundaries and headquarters of Jammu and Kashmir. Coverage map, not current hazard status.">
 <g>{shapes.map(f=><path key={f.properties.name} d={(f.geometry.type==="Polygon"?f.geometry.coordinates:f.geometry.coordinates.flat()).map(path).join(" ")} fillRule="evenodd" className="rq-district-shape"><title>{f.properties.name}</title></path>)}</g>
 {Object.entries(locations).map(([name,[lat,lon]])=>{const [x,y]=project(lon,lat);return <g key={name}><circle cx={x} cy={y} r={name==="Jammu"||name==="Srinagar"?4:2.7} className="rq-hq-dot"><title>{name} headquarters</title></circle>{names.includes(name)&&<text x={x+8} y={y-7} className="rq-hq-label">{name}</text>}</g>})}
 <g transform="translate(510 32)" className="rq-north"><text textAnchor="middle" y="0">N</text><path d="M0 7 L-5 21 L0 17 L5 21 Z"/></g>
 </svg>
}
function Count({value}:{value:number}) {
 const ref=useRef<HTMLSpanElement>(null);
 const [shown,setShown]=useState(value);
 useEffect(()=>{if(window.matchMedia("(prefers-reduced-motion: reduce)").matches||!ref.current||!("IntersectionObserver" in window))return;
 let frame=0;const observer=new IntersectionObserver(entries=>{if(!entries.some(e=>e.isIntersecting))return;observer.disconnect();const start=performance.now();const tick=(t:number)=>{const p=Math.min(1,(t-start)/650);setShown(Math.round(value*p));if(p<1)frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick)},{threshold:.2});observer.observe(ref.current);return()=>{observer.disconnect();cancelAnimationFrame(frame)}},[value]);
 return <span ref={ref} aria-label={String(value)}>{shown}</span>
}
function LiveStats(){
 const [counts,setCounts]=useState<{reports:number;warnings:number|null;checked:number}|null>(null);
 useEffect(()=>{const controller=new AbortController();let active=true;async function load(){try{const r=await fetch("/api/workspace?mode=live",{cache:"no-store",signal:controller.signal});if(!r.ok)throw Error();const data=await r.json() as {storage:string;state:State};if(data.storage!=="supabase"||!Array.isArray(data.state?.incidents)||!Array.isArray(data.state?.warnings))throw Error();const now=Date.now();if(active)setCounts({reports:data.state.incidents.filter(i=>i.status==="Open").length,warnings:data.state.weatherAt>0&&now-data.state.weatherAt<15*60000&&data.state.weatherStatus.startsWith("Connected")?data.state.warnings.filter(w=>w.issued<=now&&w.expires>now).length:null,checked:now})}catch{if(active)setCounts(null)}}void load();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load()},60000);return()=>{active=false;controller.abort();window.clearInterval(timer)}},[]);
 return <section className="rq-stats rq-wrap" aria-label="Platform coverage and live workspace counts"><div><strong><Count value={districts.length}/></strong><span>Districts</span></div><div><strong><Count value={goods.length}/></strong><span>Resource types</span></div><div><strong><Count value={4}/></strong><span>Priority factors</span></div><div><strong>{counts?.warnings??"—"}</strong><span>Active official warnings</span><small>{counts?.warnings==null?"Feed not recently checked":"Live workspace"}</small></div><div><strong>{counts?.reports??"—"}</strong><span>Open reports</span><small>{counts?"Live workspace · "+new Date(counts.checked).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"})+" IST":"Live counts unavailable"}</small></div></section>
}
export default function Landing() {
  const [slide, setSlide] = useState(0), [feature, select] = useState(0);
  const hero = slides[slide], f = tools[feature];
  const tabRefs=useRef<(HTMLButtonElement|null)[]>([]);
  return (
    <main className="portal-main rq-enterprise" id="main-content">
      <section
        className={"hero hero-" + slide}
        aria-label="District response highlights"
      >
        <div className="hero-content">
          <div className="hero-lockup">
            <Wordmark />
            <i />
            <span>Jammu &amp; Kashmir</span>
          </div>
          <h1 key={hero.title}>{hero.title}</h1>
          <p>{hero.text}</p>
          <div className="action-row"><LinkButton href={hero.url}>{hero.button}</LinkButton><LinkButton outline href={paths.report}>Report an incident</LinkButton></div>
        </div>
        <div className="rq-hero-visual"><div className="rq-visual-label"><Network size={18}/> DISTRICT COVERAGE</div><Radar/><div className="rq-visual-label">20 DISTRICTS · HEADQUARTERS</div></div><div className="slide-dots">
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
      <section className="rq-source" aria-label="Data sources"><span>Data from</span><a href="https://sachet.ndma.gov.in/CapFeed">NDMA SACHET <ArrowUpRight size={14}/></a><span aria-hidden="true">·</span><a href="https://earthquake.usgs.gov/earthquakes/search/">USGS <ArrowUpRight size={14}/></a></section><LiveStats/><section className="unified-section">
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
        <div className="feature-select" role="tablist" aria-label="District response tools">
          {tools.map((tool, i) => (
            <button
              key={tool.name}
              className={i === feature ? "chosen" : ""}
              role="tab" id={"rq-tab-"+i} aria-controls="rq-feature-panel" aria-selected={i===feature} tabIndex={i===feature?0:-1} ref={el=>{tabRefs.current[i]=el}} onKeyDown={e=>{let next=i;if(e.key==="ArrowRight")next=(i+1)%tools.length;else if(e.key==="ArrowLeft")next=(i+tools.length-1)%tools.length;else if(e.key==="Home")next=0;else if(e.key==="End")next=tools.length-1;else return;e.preventDefault();select(next);tabRefs.current[next]?.focus()}}
              onClick={() => select(i)}
            >
              <tool.I size={27} />
              {tool.name}
            </button>
          ))}
        </div>
        <div className="feature-split" role="tabpanel" id="rq-feature-panel" aria-labelledby={"rq-tab-"+feature} tabIndex={0}>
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
              <div className="rq-preview-body">{feature===0?<Radar compact/>:<div className="rq-preview-list">{(feature===1?["Severity","Exposure","Shortages","Official warnings"]:feature===2?["Food kits","Medical kits","Shelter kits"]:["Recorded epicentres","Magnitude and depth","Local impact reports"]).map(label=><div key={label}><f.I size={20}/>{label}</div>)}</div>}<small>Coverage and interface preview · not live incident data</small></div>
            </div>
          </div>
        </div>
      </section>
      <section className="portal-section rq-workflow"><h2>How it works</h2><div className="rq-steps">{[{I:ClipboardList,t:"Report",p:"Record location, severity and people affected."},{I:ShieldCheck,t:"Verify",p:"Review reports and official bulletins."},{I:Users,t:"Allocate",p:"Review priority scores and proposed rescue teams."},{I:Boxes,t:"Relieve",p:"Compare stock and confirm relief transfers."}].map(({I,t,p},i)=><article key={t}><span className="rq-step-index">0{i+1}</span><I size={30}/><h3>{t}</h3><p>{p}</p></article>)}</div></section><section className="portal-section rq-ml"><span className="red-kicker">Machine learning · decision support</span><h2>Environmental anomaly intelligence</h2><p>Explore trained district ML models and recent weather assessments.</p><LinkButton href="/anomaly">Explore ML dashboard</LinkButton></section><section className="portal-section story-section">
        <h2>
          Match district relief supplies
          <br />
          to the need on the ground
        </h2>
        <div className="story-split">
          <div className="rq-transfer-visual" role="img" aria-label="Exercise illustration: 90 food kits from Baramulla to Srinagar"><Boxes size={42}/><strong>90 food kits</strong><span>Baramulla <ArrowRight size={20}/> Srinagar</span><small>Relief transfer exercise</small></div>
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
