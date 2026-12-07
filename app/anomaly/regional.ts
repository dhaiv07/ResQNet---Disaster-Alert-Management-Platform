import {score,type District} from "./inference";
export type Assessment={district:string;flag:boolean;score:number;date:string;inputs:number[];assessedAt:number};
export type RegionalEntry={assessment?:Assessment;error?:string};
export type RegionalResults=Record<string,RegionalEntry>;
export function completedDay(now=Date.now()){
 const today=new Date(now+19800000).toISOString().slice(0,10);
 return new Date(Date.parse(today+"T00:00:00Z")-86400000).toISOString().slice(0,10);
}
export type RegionalStatus="Unavailable"|"Not assessed"|"Stale"|"Unusual"|"Within pattern";
export function status(entry:RegionalEntry|undefined,now:number):RegionalStatus{
 if(entry?.error)return "Unavailable";
 if(!entry?.assessment)return "Not assessed";
 if(entry.assessment.date!==completedDay(now)||now-entry.assessment.assessedAt>2*3600000)return "Stale";
 return entry.assessment.flag?"Unusual":"Within pattern";
}
export const colors:Record<RegionalStatus,string>={"Unavailable":"#9333a8","Not assessed":"#64748b","Stale":"#b77918","Unusual":"#b91c1c","Within pattern":"#167766"};
export async function assessDistrict(name:string,d:District):Promise<Assessment>{
 const expected=completedDay();
 const q=new URLSearchParams({latitude:String(d.lat),longitude:String(d.lon),daily:"precipitation_sum,temperature_2m_mean",past_days:"7",forecast_days:"1",timezone:"Asia/Kolkata"});
 const r=await fetch("https://api.open-meteo.com/v1/forecast?"+q,{signal:AbortSignal.timeout(20000),cache:"no-store"});
 if(!r.ok)throw Error("Weather service returned "+r.status);
 const {daily}=await r.json();
 const end=daily?.time?.indexOf(expected);
 if(!Number.isInteger(end)||end<6)throw Error("Latest completed day missing");
 const dates=daily.time.slice(end-6,end+1);
 if(dates.length!==7||dates.some((v:string,i:number)=>v!==new Date(Date.parse(expected+"T00:00:00Z")-(6-i)*86400000).toISOString().slice(0,10)))throw Error("Weather dates incomplete");
 const rain=daily.precipitation_sum.slice(end-6,end+1) as number[];
 const temp=daily.temperature_2m_mean[end];
 if(rain.length!==7||rain.some(v=>typeof v!=="number"||!Number.isFinite(v)||v<0)||typeof temp!=="number"||!Number.isFinite(temp))throw Error("Weather values incomplete");
 const inputs=[rain[6],rain.slice(-3).reduce((a,b)=>a+b,0),rain.reduce((a,b)=>a+b,0),temp];
 const s=score(d,inputs);
 if(!Number.isFinite(s))throw Error("Model inference unavailable");
 return {district:name,score:s,flag:s> -d.offset,date:expected,inputs,assessedAt:Date.now()};
}
