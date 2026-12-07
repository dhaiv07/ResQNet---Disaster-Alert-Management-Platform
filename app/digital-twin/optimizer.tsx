"use client";
import {useEffect,useRef,useState} from "react";
import {strategyDefaults,strategyCandidates,evaluateStrategy,rankStrategies,strategyCost,type Config,type Strategy,type StrategyLimits} from "@/lib/digital-twin";
import styles from "./twin.module.css";

export default function Optimizer({config,onApply}:{config:Config;onApply:(c:Config)=>void}){
 const [limits,setLimits]=useState<StrategyLimits>(strategyDefaults),[results,setResults]=useState<Strategy[]>([]),[busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[error,setError]=useState(""),[showPareto,setShowPareto]=useState(false),[runKey,setRunKey]=useState("");
 const token=useRef(0);
 const hazardKey=JSON.stringify([config.district,config.hazard,config.intensity,config.reach]);
 const key=JSON.stringify([hazardKey,limits]);
 const stale=runKey!==key;
 useEffect(()=>()=>{token.current++},[]);
 function change(k:keyof StrategyLimits,v:number){token.current++;setBusy(false);setLimits(p=>{const next={...p,[k]:v};if(k==="minDelay")next.maxDelay=Math.max(next.maxDelay,v);if(k==="maxDelay")next.minDelay=Math.min(next.minDelay,v);return next;});setProgress("");setError("");}
 async function run(){
  const id=++token.current;setBusy(true);setError("");setResults([]);setRunKey(key);setProgress("Preparing candidate strategies…");
  try{
   const candidates=strategyCandidates(config,limits);if(!candidates.length)throw Error("No candidate fits these limits. Increase the budget or relax the constraints.");
   const evaluated:Strategy[]=[];
   for(let i=0;i<candidates.length;i++){
    if(id!==token.current)return;
    evaluated.push(evaluateStrategy(candidates[i]));
    if(i%3===2||i===candidates.length-1){setProgress("Evaluated "+(i+1)+" / "+candidates.length+" strategies");await new Promise<void>(resolve=>window.setTimeout(resolve,0));}
   }
   if(id!==token.current)return;
   setResults(rankStrategies(evaluated));setProgress(candidates.length+" feasible strategies evaluated.");
  }catch(e){if(id===token.current){setError(e instanceof Error?e.message:"Simulation failed.");setProgress("");}}
  finally{if(id===token.current)setBusy(false);}
 }
 const fields=[["maxTeams","Maximum rescue teams",1,20,1],["maxStock","Maximum starting stock (%)",25,200,25],["minDelay","Earliest response (hours)",0,12,1],["maxDelay","Latest response (hours)",0,12,1],["budget","Abstract budget (points)",1,40,1]] as const;
 const best=results[0],visible=showPareto?results.filter(x=>x.pareto):results;
 return <section className={styles.panel} id="strategy-optimizer">
 <div className={styles.split}><div><span className={styles.kicker}>SIMULATION / OPTIMIZATION</span><h2>Disaster strategy optimizer</h2></div><span className={styles.optimizerTag}>Grid search</span></div>
 <p>Compare response plans for the applied hazard: <strong>{config.hazard} · {config.district} · intensity {config.intensity} · reach {config.reach} km.</strong> Apply scenario changes above before searching.</p>
 <div className={styles.optimizerInputs}>{fields.map(([k,label,min,max,step])=><label key={k}><span>{label}<b>{limits[k]}</b></span><input type="range" min={min} max={max} step={step} value={limits[k]} onChange={e=>change(k,Number(e.target.value))}/></label>)}</div>
 <small>Response time sliders stay linked: moving either endpoint past the other adjusts the other endpoint automatically.</small>
 <details><summary>How budget and ranking work</summary><p>Budget points = rescue teams + starting stock percentage / 25 + (12 − response delay in hours). This is an illustrative resource trade-off, not money or actual procurement cost. The search samples team counts in steps of four starting at one, stock in steps of 50 percentage points starting at 25%, and delay in three-hour steps starting at the earliest response, including each upper bound. It filters out candidates above the budget and ranks by most people in completed exercise cohorts at hour 24, then fewest unmet kits, then lowest budget points. A Pareto-efficient strategy is not beaten on all three objectives (with at least one strict improvement) by another sampled strategy. Results are optimal only within this sampled grid.</p></details>
 <div className={styles.actions}><button className={styles.primary} disabled={busy} onClick={()=>void run()}>{busy?"Evaluating strategies…":"Optimize response strategy"}</button>{busy&&<button className={styles.secondary} onClick={()=>{token.current++;setBusy(false);setProgress("Search cancelled.");}}>Cancel</button>}</div>
 {progress&&<p role="status">{progress}</p>}{error&&<p role="alert" className={styles.optimizerError}>{error}</p>}
 {stale&&results.length>0&&<p role="status">Scenario or constraints changed. Run the optimizer again before applying a strategy.</p>}
 {best&&!stale&&<><div className={styles.optimizerBest}><span className={styles.kicker}>HIGHEST RANKED SAMPLED STRATEGY</span><h3>{best.config.teams} teams · {best.config.stock}% stock · H+{best.config.delay} response</h3><div className={styles.metrics}>{[["Completed people in exercise cohorts",best.completed+" / "+best.reported],["Completion rate",best.completion.toFixed(1)+"%"],["Unmet kits",best.unmet],["Budget points",best.cost]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div><button className={styles.primary} onClick={()=>onApply(best.config)}>Apply top strategy to timeline</button></div>
 <div className={styles.split}><h3>Ranked strategies</h3><label className={styles.check}><input type="checkbox" checked={showPareto} onChange={e=>setShowPareto(e.target.checked)}/> Pareto only</label></div>
 <div className={styles.table}><table><thead><tr>{["Rank","Teams","Stock","Delay","Completed","Unmet kits","Cost points","Pareto","Inspect"].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>{visible.map(s=><tr key={[s.config.teams,s.config.stock,s.config.delay].join("-")}><td>{results.indexOf(s)+1}</td><td>{s.config.teams}</td><td>{s.config.stock}%</td><td>{s.config.delay} h</td><td>{s.completed} ({s.completion.toFixed(1)}%)</td><td>{s.unmet}</td><td>{s.cost}</td><td>{s.pareto?"Efficient":"—"}</td><td><button className={styles.secondary} onClick={()=>onApply(s.config)}>Apply</button></td></tr>)}</tbody></table></div>
 <small>Current timeline plan uses {strategyCost(config).toFixed(1)} abstract budget points. Applying a strategy updates only the local exercise, not real resources. Stock transfers are instantaneous in this model. No actual lives saved, cost savings or operational recommendations are implied.</small></>}
 </section>;
}
