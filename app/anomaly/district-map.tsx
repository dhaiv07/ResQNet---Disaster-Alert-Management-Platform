"use client";
import {useEffect,useRef} from "react";
import type {Model} from "./inference";
import {status,colors,type RegionalResults} from "./regional";
export default function DistrictMap({model,selected,onSelect,results,now}:{model:Model;selected:string;onSelect:(name:string)=>void;results:RegionalResults;now:number}){
 const root=useRef<HTMLDivElement>(null);
 const selectRef=useRef(onSelect);
 useEffect(()=>{selectRef.current=onSelect},[onSelect]);
 const stateKey=Object.keys(model.districts).map(name=>status(results[name],now)).join("|");
 useEffect(()=>{
 let cancelled=false;let cleanup:(()=>void)|undefined;
 import("leaflet").then(L=>{
 if(cancelled||!root.current)return;
 const map=L.map(root.current,{scrollWheelZoom:false});
 cleanup=()=>map.remove();
 L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"&copy; OpenStreetMap contributors",maxZoom:18}).addTo(map);
 const points:L.LatLngTuple[]=[];
 for(const [name,d] of Object.entries(model.districts)){
 const p:[number,number]=[d.lat,d.lon];points.push(p);
 const entry=results[name];const result=entry?.assessment;const state=status(entry,now);const color=colors[state];
 const marker=L.circleMarker(p,{radius:name===selected?10:7,color:"#fff",weight:2,fillColor:color,fillOpacity:.95}).addTo(map);
 const label=document.createElement("span");label.textContent=name+" · "+state+(result?" · "+result.date+" · score "+result.score.toFixed(4):"");
 marker.bindTooltip(label);const details=document.createElement("div");details.style.whiteSpace="pre-line";details.textContent=label.textContent+(result?"\nDaily precipitation: "+result.inputs[0]+" mm\n3-day: "+result.inputs[1]+" mm · 7-day: "+result.inputs[2]+" mm\nMean temperature: "+result.inputs[3]+" °C\nChecked: "+new Date(result.assessedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":"");marker.bindPopup(details);marker.on("click",()=>selectRef.current(name));
 if(name===selected&&result)marker.openPopup();
 }
 map.fitBounds(points,{padding:[22,22],maxZoom:8});
 }).catch(()=>{if(root.current&&!cancelled)root.current.textContent="Map unavailable. Use the district list below."});
 return()=>{cancelled=true;cleanup?.()};
 },[model,selected,results,stateKey,now]);
 return <div ref={root} style={{height:350,width:"100%",borderRadius:10,zIndex:0,background:"#e7edf3"}} aria-label="Map of representative district headquarters"/>;
}
