"use client";
import { Activity, Check, CircleHelp, GitBranch, MapPin, MessageSquare, Radio, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { statusLabels, type NetworkEvent, type Question, type Stage } from "@/lib/domain";

const stops=[
  {x:50,y:42,color:"#a78bfa",label:"Central Library",primary:true}, {x:22,y:28,color:"#48d5df",label:"Reading Room"},
  {x:73,y:26,color:"#a78bfa",label:"Computer Lab"}, {x:29,y:65,color:"#a78bfa",label:"Campus Canteen"},
  {x:75,y:67,color:"#48d5df",label:"Main Gate"}, {x:47,y:76,color:"#7173e5",label:"Student Parking"}
];
function streets(canvas:HTMLCanvasElement,light:boolean) {
  const bounds=canvas.getBoundingClientRect();
  const dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(bounds.width*dpr);canvas.height=Math.round(bounds.height*dpr);
  const ctx=canvas.getContext("2d");
  if(!ctx||!bounds.width) return;
  ctx.scale(canvas.width/680,canvas.height/565);
  ctx.clearRect(0,0,680,565);
  const r=(i:number)=>((Math.sin(i*78.233+32.15)*43758.5453)%1+1)%1;
  ctx.fillStyle=light?"#e1e1f5":"#101124";ctx.fillRect(0,0,680,565);
  for(let i=0;i<210;i++){
    const x=r(i*3)*680,y=r(i*3+1)*565;
    ctx.save();ctx.translate(x,y);ctx.rotate(-.39+r(i+67)*.8);
    ctx.fillStyle=i%9===0?(light?"#c9cfe9":"#181c32"):(light?"#d8d8ee":"#15172e");
    ctx.fillRect(0,0,7+r(i*3+2)*46,4+r(i*3+5)*24);ctx.restore();
  }
  ctx.lineCap="round";ctx.lineJoin="round";
  const stroke=(points:[number,number][],width:number,color:string)=>{
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  };
  for(let i=0;i<26;i++){
    const y=i*23-40;
    const pts=Array.from({length:12},(_,j)=>[j*68-65,y+Math.sin(j*.8+i*.27)*23+(j-4)*12] as [number,number]);
    stroke(pts,i%5===0?2.5:1,light?"#bcbfdf":i%5===0?"#2c304c":"#222640");
  }
  for(let i=0;i<28;i++){
    const x=i*28-65;
    const pts=Array.from({length:12},(_,j)=>[x+Math.sin(j*.87+i*.17)*23-(j-4)*9,j*57-60] as [number,number]);
    stroke(pts,i%5===0?2.7:1,light?"#babddd":i%5===0?"#2b2e4c":"#222640");
  }
  stroke([[-25,367],[61,340],[124,330],[190,291],[238,280],[294,259],[362,202],[429,184],[523,161],[608,128],[712,105]],19,light?"#c0d8ee":"#151e39");
  stroke([[-25,367],[61,340],[124,330],[190,291],[238,280],[294,259],[362,202],[429,184],[523,161],[608,128],[712,105]],6,light?"#acd0ec":"#1d2b4b");
  stroke([[-18,495],[102,458],[176,433],[289,363],[391,357],[459,305],[505,282],[580,200],[688,186]],3,light?"#a2a5cc":"#343859");
  stroke([[56,-50],[130,68],[224,146],[240,214],[287,297],[377,376],[438,495],[495,580]],3,light?"#a2a5cc":"#353856");
  stroke([[464,-5],[437,81],[466,145],[520,207],[526,271],[567,328],[576,402],[648,542]],2.5,light?"#a5a8ca":"#36395b");
  for(let i=0;i<7;i++){ctx.beginPath();ctx.arc(340,237,44+i*43,0,2*Math.PI);ctx.strokeStyle=light?"#8987b32d":"#9691ff20";ctx.lineWidth=1;ctx.setLineDash([3,6]);ctx.stroke();}
  ctx.setLineDash([]);
  for(const point of stops.slice(1)) {
    ctx.beginPath();ctx.moveTo(340,565*.42);ctx.quadraticCurveTo(point.x*6.8,240,point.x*6.8,point.y*5.65);
    ctx.strokeStyle=point.color+"8c";ctx.lineWidth=1.55;ctx.stroke();
  }
}
export function NetworkMap({compact=false,animated=true}:{compact?:boolean;animated?:boolean}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const reduced=useReducedMotion();
  useEffect(()=>{
    const node=canvas.current;if(!node)return;
    const draw=()=>streets(node,document.documentElement.dataset.theme==="light");
    const resize=new ResizeObserver(draw);resize.observe(node);
    const theme=new MutationObserver(draw);theme.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
    draw();
    return ()=>{resize.disconnect();theme.disconnect();};
  },[]);
  return <div className={`network-map ${compact?"compact":""}`} aria-label="Illustration of requests moving between public locations in a fictional Pune campus">
    <canvas ref={canvas} aria-hidden="true"/>
    <div className="map-vignette"/>
    <div className="map-top"><span><Radio size={16}/> Live intelligence network</span><span className="map-signal"><i/> Simulation</span></div>
    <div className="map-coordinates">PUNE, IN <span>18.5204° N · 73.8567° E</span></div>
    {stops.map((s,i)=><div className={`map-node ${s.primary?"map-node-primary":""}`} key={s.label} style={{left:s.x+"%",top:s.y+"%","--pin":s.color} as React.CSSProperties}>
      {animated&&!reduced&&<motion.span className="node-pulse" animate={{scale:[.85,1.6],opacity:[.65,0]}} transition={{duration:2.7,delay:i*.28,repeat:Infinity}}/>}
      <span className="node-dot">{s.primary?<MapPin size={17}/>:null}</span>
      {s.primary&&<span className="node-caption"><small>PUBLIC LOCATION</small>{s.label}</span>}
    </div>)}
    <span className="map-compass">N<i/></span>
    <div className="map-footer"><span><i/> Public locations <i/> Observation routes</span><span>Illustrative map</span></div>
  </div>;
}
const flow: {stage:Stage;name:string;icon:typeof Radio;description:string}[]=[
  {stage:"received",name:"Question received",icon:CircleHelp,description:"A public question enters the network."},
  {stage:"classified",name:"Intent understood",icon:Sparkles,description:"Category and freshness window established."},
  {stage:"located",name:"Location confirmed",icon:MapPin,description:"The request is linked to a public place."},
  {stage:"matched",name:"Responders matched",icon:GitBranch,description:"Eligible responders receive an invitation."},
  {stage:"observation",name:"Observations received",icon:MessageSquare,description:"Independent observations arrive."},
  {stage:"synthesized",name:"Answer synthesized",icon:Check,description:"The answer is linked to its observations."}
];
export function NetworkTimeline({question,demo=false}:{question:Question;demo?:boolean}) {
  const events=question.events;
  const reduced=useReducedMotion();
  const completed=new Set(events.map((event:NetworkEvent)=>event.stage));
  const observed=question.observations.length;
  const final=["expired","cancelled","moderated"].includes(question.status);
  return <section className="network-panel panel">
    <div className="panel-heading"><div className="section-icon"><Activity size={18}/></div><div><h2>Live intelligence network</h2><p>{demo?"Simulated events":"Question lifecycle"}</p></div><span className="status-tag"><i/>{statusLabels[question.status]}</span></div>
    <RoutingGraph events={events} responses={observed}/>
    <ol className="timeline">
      {flow.map(({stage,name,icon:Icon,description},i)=>{
        const done=completed.has(stage);
        const active=!done&&!final&&i===flow.findIndex(item=>!completed.has(item.stage));
        const stamp=events.find(e=>e.stage===stage)?.at;
        return <motion.li initial={false} animate={{opacity:done||active?1:.65}} transition={{duration:reduced?0:.3}} key={stage} className={`timeline-step ${done?"done":""} ${active?"active":""}`}>
          <span className="timeline-icon"><Icon size={16}/></span><span><strong>{name}{stage==="observation"&&observed>0?` · ${observed}`:""}</strong><small>{description}</small></span>
          {stamp&&<time dateTime={stamp}>{new Date(stamp).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",second:"2-digit"})}</time>}
        </motion.li>;
      })}
    </ol>
  </section>;
}

function RoutingGraph({events,responses}:{events:NetworkEvent[];responses:number}) {
  const matched=events.filter(event=>event.stage==="matched").reduce((sum,event)=>sum+(event.count??0),0);
  const slots=Math.min(5,Math.max(matched,responses));
  const located=events.some(e=>e.stage==="located"), allDone=events.some(e=>e.stage==="synthesized");
  const headline=allDone?"Answer ready":responses?`${responses} ${responses===1?"observation":"observations"} received`:matched?`${matched} anonymous ${matched===1?"responder":"responders"} invited`:located?"Public location confirmed":"Question received";
  return <div className="routing-graph" aria-label={headline}>
    <div className="routing-core"><MapPin size={18}/></div>
    {Array.from({length:slots},(_,i)=>{
      const x=118+(i-(slots-1)/2)*45;
      const delta=x-118;
      const length=Math.hypot(delta,46);
      const degrees=Math.atan2(delta,46)*180/Math.PI;
      return <div key={i} className={`routing-branch ${i<responses?"signal-returned":""}`} style={{"--route-x":`${x/236*100}%`,"--route-length":`${length}px`,"--route-rotation":`${degrees}deg`,"--route-delay":`${i*.16}s`} as React.CSSProperties}>
        <i/><span>{i<responses?<Check size={12}/>:<Radio size={11}/>}</span>
      </div>;
    })}
    <span className="routing-caption">{headline}</span>
  </div>;
}
