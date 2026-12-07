"use client";
import {useEffect,useRef} from "react";
import type {Model} from "./inference";
export default function DistrictMap({model,selected,onSelect,results}:{model:Model;selected:string;onSelect:(name:string)=>void;results:Record<string,{flag:boolean;score:number;date:string}>}){
 const root=useRef<HTMLDivElement>(null);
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
 const result=results[name];const color=result?(result.flag?"#b91c1c":"#167766"):"#64748b";
 const marker=L.circleMarker(p,{radius:name===selected?10:7,color:"#fff",weight:2,fillColor:color,fillOpacity:.95}).addTo(map);
 const label=document.createElement("span");label.textContent=name+(result?" · "+(result.flag?"Unusual":"Within pattern")+" · "+result.date:" · Not assessed");
 marker.bindTooltip(label);marker.on("click",()=>onSelect(name));
 }
 map.fitBounds(points,{padding:[22,22],maxZoom:8});
 }).catch(()=>{if(root.current&&!cancelled)root.current.textContent="Map unavailable. Use the district list below."});
 return()=>{cancelled=true;cleanup?.()};
 },[model,selected,onSelect,results]);
 return <div ref={root} style={{height:350,width:"100%",borderRadius:10,zIndex:0,background:"#e7edf3"}} aria-label="Map of representative district headquarters"/>;
}
