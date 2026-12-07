import {districts,locations,distance,goods,initial,redistribution,recommendations,type State,type Category,type Level} from "./response";

export type Hazard="Flood"|"Earthquake"|"Landslide"|"Snow";
export type Config={district:string;hazard:Hazard;intensity:number;reach:number;delay:number;teams:number;stock:number};
export const defaults:Config={district:"Srinagar",hazard:"Flood",intensity:70,reach:60,delay:2,teams:8,stock:100};
export const HOURS=24;
export type Frame={hour:number;districts:{name:string;impact:number;people:number;waiting:number;assigned:number;resolved:number;shortfall:number}[];reported:number;waiting:number;resolved:number;assigned:number;shortfall:number;delivered:number;events:string[];transfers:{from:string;to:string;good:string;qty:number}[]};
export function simulate(input:Config,respond=true):Frame[]{
 const c={...input};
 if(!districts.includes(c.district)||!["Flood","Earthquake","Landslide","Snow"].includes(c.hazard))throw Error("Invalid scenario");
 for(const [k,min,max] of [["intensity",10,100],["reach",10,120],["delay",0,12],["teams",1,20],["stock",25,200]] as const){if(!Number.isFinite(c[k])||c[k]<min||c[k]>max)throw Error("Invalid "+k);}
 const s:State=initial("live",0);
 const impacts=districts.map(name=>({name,impact:Math.max(0,c.intensity*(1-distance(locations[c.district],locations[name])/c.reach))}));
 const potential=impacts.map(({name,impact})=>({name,impact,people:impact>=8?Math.round(impact*({Flood:4,Earthquake:5,Landslide:2,Snow:3}[c.hazard])):0}));
 const hubs=[c.district,...districts.filter(d=>d!==c.district).sort((a,b)=>distance(locations[c.district],locations[a])-distance(locations[c.district],locations[b]))];
 s.teams=Array.from({length:Math.floor(c.teams)},(_,i)=>({id:"SIM-T"+i,name:"Exercise unit "+(i+1),district:hubs[i%hubs.length],skill:i%3===0?c.hazard as Category:"General",size:8}));
 for(const row of s.stock){row.onHand=Math.round((row.good==="Food kits"?140:row.good==="Medical kits"?65:55)*c.stock/100);row.demand=Math.round(row.onHand*.35);}
 const active=new Map<string,number>(); const reported=new Map<string,number>(); const frames:Frame[]=[];let delivered=0;
 for(let hour=0;hour<=HOURS;hour++){
 const events:string[]=[];const transfers:Frame["transfers"]=[];
 // Synthetic incident cohorts: fixed exposure curve, no physical hazard model.
 for(const p of potential){
 const fraction=c.hazard==="Earthquake"?1:Math.min(1,(hour+1)/8);
 const target=Math.round(p.people*fraction),newPeople=target-(reported.get(p.name)||0);
 if(newPeople<=0)continue;
 reported.set(p.name,target);
 const severity:Level=p.impact>=65?"Critical":p.impact>=35?"High":"Moderate";
 s.incidents.push({id:p.name+"-"+hour,title:"Simulated "+c.hazard,district:p.name,kind:c.hazard,severity,people:newPeople,source:"Synthetic exercise",details:"Not a real incident",at:hour*3600000,status:"Open"});
 for(const row of s.stock.filter(x=>x.district===p.name))row.demand+=Math.ceil(newPeople*(row.good==="Food kits"?1:row.good==="Medical kits"?.25:.4));
 }
 if(respond&&hour>=c.delay){
 for(const i of s.incidents){const due=active.get(i.id);if(i.status==="Assigned"&&due!==undefined&&due<=hour){i.status="Resolved";active.delete(i.id);events.push(i.district+": exercise cohort completed ("+i.people+")");}}
 for(const r of recommendations(s)){if(!r.choice)continue;const i=r.incident;i.status="Assigned";i.team=r.choice.team.id;
 // Assumed transit at 30 km/h + one hour per 30 people. Minimum one hour each.
 const duration=Math.max(1,Math.ceil(r.choice.km/30))+Math.max(1,Math.ceil(i.people/30));
 active.set(i.id,hour+duration);events.push(i.district+": "+r.choice.team.name+" assigned");}
 // Instant simulated inventory redistribution; not physical delivery time.
 for(const m of redistribution(s)){const donor=s.stock.find(x=>x.district===m.from&&x.good===m.good)!;const receiver=s.stock.find(x=>x.district===m.to&&x.good===m.good)!;donor.onHand-=m.qty;receiver.onHand+=m.qty;delivered+=m.qty;transfers.push({from:m.from,to:m.to,good:m.good,qty:m.qty});}
 if(transfers.length)events.push(transfers.length+" simulated stock transfers");
 }
 const rows=potential.map(p=>{const incidents=s.incidents.filter(i=>i.district===p.name);const sum=(status:string)=>incidents.filter(i=>i.status===status).reduce((n,i)=>n+i.people,0);return {name:p.name,impact:p.impact,people:reported.get(p.name)||0,waiting:sum("Open"),assigned:sum("Assigned"),resolved:sum("Resolved"),shortfall:s.stock.filter(x=>x.district===p.name).reduce((n,x)=>n+Math.max(0,x.demand-x.onHand),0)};});
 const sum=(k:"people"|"waiting"|"resolved"|"assigned"|"shortfall")=>rows.reduce((n,d)=>n+d[k],0);
 frames.push({hour,districts:rows,reported:sum("people"),waiting:sum("waiting"),resolved:sum("resolved"),assigned:sum("assigned"),shortfall:sum("shortfall"),delivered,events,transfers});
 }
 return frames;
}

export type StrategyLimits={maxTeams:number;maxStock:number;minDelay:number;maxDelay:number;budget:number};
export type Strategy={config:Config;cost:number;completed:number;reported:number;unmet:number;pending:number;completion:number;pareto:boolean};
export const strategyDefaults:StrategyLimits={maxTeams:12,maxStock:150,minDelay:0,maxDelay:6,budget:24};
// Abstract exercise cost, not currency: team=1, each 25% stock=1, each hour of readiness improvement below 12h=1.
export function strategyCost(c:Config){return c.teams+c.stock/25+12-c.delay;}
function samples(lo:number,hi:number,step:number){return [...new Set([lo,...Array.from({length:Math.floor((hi-lo)/step)+1},(_,i)=>lo+i*step),hi])].sort((a,b)=>a-b);}
export function strategyCandidates(base:Config,l:StrategyLimits):Config[]{
 for(const [key,min,max] of [["maxTeams",1,20],["maxStock",25,200],["minDelay",0,12],["maxDelay",0,12],["budget",1,40]] as const){if(!Number.isInteger(l[key])||l[key]<min||l[key]>max)throw Error("Invalid "+key);}
 if(l.minDelay>l.maxDelay)throw Error("Earliest response must not exceed latest response.");
 const out:Config[]=[];
 for(const teams of samples(1,l.maxTeams,4))for(const stock of samples(25,l.maxStock,50))for(const delay of samples(l.minDelay,l.maxDelay,3)){
 const c={...base,teams,stock,delay};if(strategyCost(c)<=l.budget)out.push(c);
 }
 return out;
}
export function evaluateStrategy(c:Config):Strategy{
 const f=simulate(c)[HOURS];return {config:c,cost:strategyCost(c),completed:f.resolved,reported:f.reported,unmet:f.shortfall,pending:f.waiting+f.assigned,completion:f.reported?100*f.resolved/f.reported:0,pareto:false};
}
// Lexicographic preference: more completed people, fewer unmet kits, lower abstract cost.
export function rankStrategies(input:Strategy[]):Strategy[]{
 const dominates=(a:Strategy,b:Strategy)=>a.completed>=b.completed&&a.unmet<=b.unmet&&a.cost<=b.cost&&(a.completed>b.completed||a.unmet<b.unmet||a.cost<b.cost);
 return input.map(b=>({...b,pareto:!input.some(a=>dominates(a,b))})).sort((a,b)=>b.completed-a.completed||a.unmet-b.unmet||a.cost-b.cost||a.config.teams-b.config.teams||a.config.stock-b.config.stock||a.config.delay-b.config.delay);
}
