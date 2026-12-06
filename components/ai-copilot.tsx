"use client";
import { useState } from "react";
import { MessageSquare, X } from "lucide-react";
import { browserAuth } from "../lib/browser-auth";
import type { Mode } from "../lib/response";
export function AiCopilot({mode}:{mode:Mode}) {
 const [open,setOpen]=useState(false),[question,setQuestion]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[messages,setMessages]=useState<{question:string;answer:string;at:string}[]>([]);
 async function ask(q:string) {
  if(busy||!q.trim())return;
  setBusy(true);setError("");
  try {
   const auth=await browserAuth();
   const session=auth ? (await auth.auth.getSession()).data.session : null;
   if(!session)throw Error("Sign in with Google to use the AI Copilot.");
   const r=await fetch("/api/copilot",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({mode,question:q})});
   const data=await r.json();
   if(!r.ok)throw Error(data.error||"Copilot unavailable.");
   setMessages(m=>[...m,{question:q,answer:data.answer,at:data.snapshotAt}].slice(-10));setQuestion("");
  }catch(e){setError(e instanceof Error?e.message:"Copilot unavailable.");}finally{setBusy(false);}
 }
 return <div style={{position:"fixed",bottom:20,right:20,zIndex:1000,maxWidth:"calc(100vw - 40px)"}}>
 {open&&<section aria-label="AI disaster response copilot" style={{width:390,maxWidth:"100%",background:"#111827",color:"#f3f4f6",border:"1px solid #475569",borderRadius:12,padding:16,boxShadow:"0 12px 40px #0006",marginBottom:10}}>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><strong>ResQNet AI Copilot</strong><button className="icon-btn" aria-label="Close copilot" onClick={()=>setOpen(false)}><X size={18}/></button></div>
 <p style={{fontSize:12,color:"#cbd5e1"}}>{mode==="demo"?"Exercise — simulated data":"Live workspace — recorded data"} · AI advisory only. Verify with authorities. Do not enter personal information; questions and selected workspace data are sent to Gemini.</p>
 <div aria-live="polite" style={{maxHeight:"35vh",overflowY:"auto",whiteSpace:"pre-wrap",fontSize:13}}>
 {messages.map((m,i)=><div key={i} style={{borderTop:"1px solid #475569",padding:"10px 0"}}><strong>{m.question}</strong><p>{m.answer}</p><small>Snapshot: {m.at}</small></div>)}
 {busy&&<p>Analysing workspace…</p>}{error&&<p role="alert">{error}</p>}</div>
 <div style={{display:"flex",flexWrap:"wrap",gap:6,margin:"8px 0"}}>{["Summarize active incidents","Explain rescue priorities","Identify relief shortages"].map(q=><button key={q} className="btn" disabled={busy} onClick={()=>void ask(q)}>{q}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();void ask(question);}}><textarea aria-label="Ask ResQNet AI" placeholder="Ask about the workspace…" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={1500} rows={2} style={{width:"100%",background:"#1e293b",color:"white",padding:8,border:"1px solid #64748b",borderRadius:6}}/><button className="btn primary" disabled={busy||!question.trim()} type="submit">Send</button></form>
 </section>}
 <button className="btn primary" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><MessageSquare size={16}/> AI Copilot</button></div>;
}
