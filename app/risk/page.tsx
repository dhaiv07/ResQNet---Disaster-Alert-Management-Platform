import Link from "next/link";
const districts = ["Anantnag","Bandipora","Baramulla","Budgam","Doda","Ganderbal","Jammu","Kathua","Kishtwar","Kulgam","Kupwara","Poonch","Pulwama","Rajouri","Ramban","Reasi","Samba","Shopian","Srinagar","Udhampur"];
export default function RiskPage() {
 return <main style={{maxWidth:1100,margin:"auto",padding:24,color:"#222",background:"#fff",minHeight:"100vh"}}>
 <Link href="/console" style={{color:"#b91c1c"}}>← ResQNet console</Link>
 <h1 style={{fontSize:30,fontWeight:700,marginTop:24}}>Predictive flood risk intelligence</h1>
 <p style={{background:"#fff7ed",padding:16,margin:"16px 0",color:"#78350f"}}>Research preview. No validated model is available. This is not an official warning or evacuation recommendation. Follow official authorities.</p>
 <p>Target: district-level flood occurrence within the next 24 hours. Model training and independent evaluation are pending.</p>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12,margin:"24px 0"}}>
 {["20 districts in scope","Model: not trained","Forecasts: unavailable"].map(t=><div key={t} style={{border:"1px solid #ddd",padding:16,fontWeight:600}}>{t}</div>)}</div>
 <h2 style={{fontSize:20,fontWeight:600}}>District assessment status</h2>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:8,marginTop:12}}>{districts.map(d=><div key={d} style={{border:"1px solid #ddd",padding:12,display:"flex",justifyContent:"space-between",gap:8}}><strong>{d}</strong><span style={{color:"#666"}}>Unavailable</span></div>)}</div>
 <h2 style={{fontSize:20,fontWeight:600,marginTop:24}}>Required environmental inputs</h2><p>24-hour, 72-hour and 7-day rainfall; soil moisture; river discharge; verified historical flood outcomes.</p>
 </main>
}
