"use client";
import { useState, useEffect, useRef } from "react";
import { MessageSquare, X } from "lucide-react";
import { browserAuth } from "../lib/browser-auth";
import type { Mode } from "../lib/response";
function Report({value}:{value:string}) {
 return <div style={{overflowWrap:"anywhere"}}>{value.split("\n").map((line,i)=>{if(/^\s*[-*_]{3,}\s*$/.test(line))return <hr key={i} style={{border:0,borderTop:"1px solid var(--rq-line)",margin:"10px 0"}}/>;const heading=/^#{1,6}\s+/.test(line);const bullet=/^\s*[-*]\s+/.test(line);const content=line.replace(/^#{1,6}\s+|^\s*[-*]\s+/,"");const parts=content.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).map((p,j)=>p.startsWith("**")&&p.endsWith("**")?<strong key={j}>{p.slice(2,-2)}</strong>:p.startsWith("`")&&p.endsWith("`")?<code key={j}>{p.slice(1,-1)}</code>:p.startsWith("*")&&p.endsWith("*")?<em key={j}>{p.slice(1,-1)}</em>:p);return <div key={i} style={{fontWeight:heading?700:400,paddingLeft:bullet?12:0,marginTop:heading?10:3,minHeight:line?0:8}}>{bullet?"• ":null}{parts}</div>})}</div>;
}
export function AiCopilot({mode}:{mode:Mode}) {
 const [open,setOpen]=useState(false),[question,setQuestion]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[messages,setMessages]=useState<{question:string;answer:string;at:string}[]>([]);
 const scroll=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;},[messages,busy,open]);
 async function ask(q:string) {
  if(busy||!q.trim())return;
  setBusy(true);setError("");
  try {
   const auth=await browserAuth();
   const session=auth ? (await auth.auth.getSession()).data.session : null;
   if(!session)throw Error("Sign in with Google to use the AI Copilot.");
   const r=await fetch("/api/copilot",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({mode,question:q,history:messages.slice(-3).map(m=>({question:m.question.slice(0,1000),answer:m.answer.slice(0,1500)}))})});
   const data=await r.json();
   if(!r.ok)throw Error(data.error||"Copilot unavailable.");
   setMessages(m=>[...m,{question:q,answer:data.answer,at:data.snapshotAt}].slice(-10));setQuestion("");
  }catch(e){setError(e instanceof Error?e.message:"Copilot unavailable.");}finally{setBusy(false);}
 }
 return <div style={{position:"fixed",bottom:"max(12px, env(safe-area-inset-bottom))",right:12,zIndex:1000,maxWidth:"calc(100vw - 24px)"}}>
 {open&&<section aria-label="AI disaster response copilot" style={{width:"min(440px, calc(100vw - 24px))",maxWidth:"100%",maxHeight:"calc(100dvh - 100px)",display:"flex",flexDirection:"column",background:"var(--rq-panel)",color:"var(--rq-ink)",border:"1px solid var(--rq-line)",borderRadius:12,overflow:"hidden",boxShadow:"0 12px 40px #0003",marginBottom:8}}>
 <div style={{flexShrink:0,background:"var(--rq-accent)",color:"var(--rq-accent-ink)",padding:12,display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><strong>ResQNet AI Copilot</strong><button aria-label="Close copilot" onClick={()=>setOpen(false)} style={{background:"transparent",color:"var(--rq-accent-ink)",border:0,cursor:"pointer"}}><X size={20}/></button></div>
 <div style={{flexShrink:0,padding:"8px 12px",background:"var(--rq-raised)",fontSize:11,color:"#93620e"}}><strong>{mode==="demo"?"EXERCISE · SIMULATED":"LIVE · RECORDED DATA"}</strong> · AI advisory only. Verify with authorities. Questions and selected workspace data go to Gemini. Do not enter personal information.</div>
 <div style={{flexShrink:0,display:"flex",justifyContent:"space-between",padding:"6px 12px",borderBottom:"1px solid var(--rq-line)",fontSize:12}}><span>Situation intelligence</span><button disabled={busy} onClick={()=>{setMessages([]);setError("");setQuestion("");}} style={{color:"var(--rq-accent-text)",background:"var(--rq-panel)",border:0,cursor:"pointer"}}>Clear chat</button></div>
 <div ref={scroll} aria-live="polite" style={{flex:1,minHeight:0,overflowY:"auto",fontSize:13,lineHeight:1.5,padding:12}}>
 {!messages.length&&!busy&&<p>Ask about incidents, district risks, rescue priorities or relief supplies.</p>}
 {messages.map((m,i)=><div key={i} style={{marginBottom:16}}><div style={{background:"var(--rq-raised)",padding:10,borderRadius:8,fontWeight:600,marginBottom:8}}>{m.question}</div><Report value={m.answer}/><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginTop:8}}><small style={{color:"var(--rq-muted)"}}>Snapshot: {new Date(m.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small><button onClick={()=>{void navigator.clipboard.writeText(m.answer).catch(()=>setError("Unable to copy response."));}} style={{background:"var(--rq-panel)",color:"var(--rq-accent-text)",border:"1px solid var(--rq-line)",borderRadius:4,padding:4}}>Copy</button></div></div>)}
 {busy&&<p role="status" style={{color:"var(--rq-accent-text)"}}>Analysing workspace…</p>}{error&&<p role="alert" style={{color:"#b91c1c"}}>{error}</p>}</div>
 <div style={{display:"flex",flexShrink:0,minHeight:48,alignItems:"center",gap:6,overflowX:"auto",padding:"8px 12px",borderTop:"1px solid var(--rq-line)"}}>{["Generate situation report","Explain rescue priorities","Identify relief shortages","Assess district risk"].map(q=><button key={q} disabled={busy} onClick={()=>void ask(q)} style={{flexShrink:0,background:"var(--rq-panel)",color:"var(--rq-accent-text)",border:"1px solid var(--rq-line)",borderRadius:6,padding:"6px 8px",fontSize:11,cursor:"pointer"}}>{q}</button>)}</div>
 <form style={{padding:12,flexShrink:0,display:"flex",alignItems:"end",gap:8}} onSubmit={e=>{e.preventDefault();void ask(question);}}><textarea aria-label="Ask ResQNet AI" placeholder="Ask about the workspace…" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={1500} rows={2} style={{flex:1,minWidth:0,background:"var(--rq-panel)",color:"var(--rq-ink)",padding:8,border:"1px solid var(--rq-line)",borderRadius:6,fontSize:14}}/><button disabled={busy||!question.trim()} type="submit" style={{background:"var(--rq-accent)",color:"var(--rq-accent-ink)",border:0,borderRadius:6,padding:10,opacity:busy||!question.trim()?0.5:1}}>Send</button></form>
 </section>}
 <button className="btn primary" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><MessageSquare size={16}/> AI Copilot</button></div>;
}
