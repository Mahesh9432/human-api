"use client";
import L from "leaflet";
import Link from "next/link";
import { Bookmark, List, Map as MapIcon, MapPin, Radio } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Place, type Snapshot } from "@/lib/domain";
import { CategorySelect } from "./workspace";
import { QuestionCard, type Action } from "./questions";

const attribution="Map data © "+(process.env.NEXT_PUBLIC_MAP_ATTRIBUTION??"OpenStreetMap contributors");
const tiles=process.env.NEXT_PUBLIC_MAP_TILE_URL??"https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export default function IntelligenceMap({state,action,initial}:{state:Snapshot;action:Action;initial:string}) {
  const [category,setCategory]=useState("all"),[shown,setShown]=useState<"map"|"list">("map");
  const [selected,setSelected]=useState(initial),[tileError,setTileError]=useState(false);
  const host=useRef<HTMLDivElement>(null),map=useRef<L.Map|undefined>(undefined),layer=useRef<L.LayerGroup|undefined>(undefined);
  const places=state.locations.filter(place=>category==="all"||place.category===category);
  const selectedPlace=places.find(p=>p.id===selected);
  const selection=selectedPlace??places[0];
  const visible=useRef(places);
  const counts=useRef(new Map<string,number>());
  useEffect(()=>{
    visible.current=state.locations.filter(place=>category==="all"||place.category===category);
    counts.current=new Map(visible.current.map(p=>[p.id,state.questions.filter(q=>q.location_id===p.id && Date.parse(q.expires_at)>state.serverTime).length]));
  },[state,category]);
  const render=useRef<()=>void>(()=>{});
  useEffect(()=>{
    if(!host.current||shown!=="map") return;
    const instance=L.map(host.current,{zoomControl:true,scrollWheelZoom:false,maxZoom:19,minZoom:4}).setView([18.553,73.841],11);
    map.current=instance;
    const safeAttribution=document.createElement("a");safeAttribution.textContent=attribution;safeAttribution.href="https://www.openstreetmap.org/copyright";
    const tileLayer=L.tileLayer(tiles,{attribution:safeAttribution.outerHTML, maxZoom:19,crossOrigin:false});
    tileLayer.on("tileerror",()=>setTileError(true));tileLayer.on("tileload",()=>setTileError(false));tileLayer.addTo(instance);
    layer.current=L.layerGroup().addTo(instance);
    render.current=()=>{
      layer.current?.clearLayers();
      const bins=new Map<string,Place[]>();
      for (const p of visible.current) {
        const pixel=instance.project([p.lat,p.lng]);
        const size=instance.getZoom()>=16?13:50;
        const key=`${Math.floor(pixel.x/size)}:${Math.floor(pixel.y/size)}`;
        bins.set(key,[...(bins.get(key)??[]),p]);
      }
      for (const group of bins.values()) {
        const p=group[0],cluster=group.length>1;
        const badge=document.createElement("span");
        const count=counts.current.get(p.id);
        badge.textContent=cluster?String(group.length):count?String(count):"";
        const icon=L.divIcon({className:`leaflet-public-pin ${cluster?"cluster":""}`,html:badge,iconSize:[36,36]});
        const marker=L.marker([group.reduce((a,v)=>a+v.lat,0)/group.length,group.reduce((a,v)=>a+v.lng,0)/group.length],{icon,alt:cluster?`${group.length} public locations`:p.name,title:cluster?`${group.length} public locations`:p.name});
        marker.on("click",()=>{if(cluster&&instance.getZoom()<17)instance.setZoomAround(marker.getLatLng(),instance.getZoom()+2);else setSelected(p.id);});
        layer.current?.addLayer(marker);
      }
    };
    if(visible.current.length>1)instance.fitBounds(L.latLngBounds(visible.current.map(p=>[p.lat,p.lng])),{padding:[45,45],maxZoom:14});
    if(initial){const place=visible.current.find(p=>p.id===initial);if(place)instance.setView([place.lat,place.lng],16);}
    instance.on("zoomend",render.current);render.current();
    const resize=new ResizeObserver(()=>instance.invalidateSize());resize.observe(host.current);
    return ()=>{resize.disconnect();instance.remove();map.current=undefined;layer.current=undefined;render.current=()=>{};};
  },[initial,shown]);
  useEffect(()=>{render.current();},[state,category,shown]);
  return <div className="map-page"><div className="filterbar"><CategorySelect value={category} onChange={setCategory}/><div className="segmented"><button className={shown==="map"?"active":""} onClick={()=>setShown("map")}><MapIcon size={16}/> Map</button><button className={shown==="list"?"active":""} onClick={()=>setShown("list")}><List size={16}/> List</button></div></div>
    <div className="two-column map-columns"><div className="panel map-panel">{shown==="map"?<div className="leaflet-container-wrap" ref={host} aria-label="Interactive public location map"/>:
      <div className="place-list">{places.map(p=><button className={p.id===selection?.id?"selected":""} key={p.id} onClick={()=>setSelected(p.id)}><MapPin size={17}/><span><strong>{p.name}</strong><small>{p.address}</small></span></button>)}</div>}
      {shown==="map"&&tileError&&<div className="tile-notice">Base map temporarily unavailable. Public location pins are still shown.</div>}
    </div><aside className="stack">{selection?<><section className="panel padded"><div className="panel-heading"><span className="tile-icon violet"><MapPin size={18}/></span><div><h2>{selection.name}</h2><p>{selection.address}</p></div></div>
      <div className="inline-actions"><Link className="button button-primary" href={`/app/ask?place=${selection.id}`}><Radio size={15}/> Ask here</Link><button className="button button-neutral" onClick={()=>void action(`/locations/${selection.id}/save`,"POST",{})}><Bookmark size={15}/>{state.savedLocations.includes(selection.id)?"Following":"Follow place"}</button></div></section>
      {state.questions.filter(q=>q.location_id===selection.id).slice(0,4).map(q=><QuestionCard q={q} place={selection} key={q.id} action={action}/>)}</>:<section className="panel padded"><h2>No public locations</h2><p>Choose another category or join a community with mapped places.</p></section>}</aside></div>
  </div>;
}
