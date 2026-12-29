import React,{useEffect,useState} from 'react'
import {ArrowUp,ChevronDown,CornerUpLeft,CornerUpRight,FastForward,Pause,Play,RadioTower,RotateCcw,Siren} from 'lucide-react'
import {description} from './dispatch'

export const time=t=>[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':')

export default function Playback({frame,tick,playing,setPlaying,speed,setSpeed,seek,setFocus,showThrough,events,outage,emergency,dispatches}){
  const [preview,setPreview]=useState(null)
  const next=events.find(t=>t>tick)??events[0]
  const duration=600
  const label=playing?'Pause':tick===duration?'Replay':'Play'
  function toggle(){
    if(tick===duration)seek(0)
    setPlaying(!playing)
  }
  function scrub(t){
    seek(Math.max(0,Math.min(duration,t)))
    setPlaying(false)
  }
  useEffect(()=>{
    function handle(e){
      if(!frame||e.target!==document.body||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return
      if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();scrub(tick+(e.key==='ArrowLeft'?-5:5))}
    }
    window.addEventListener('keydown',handle)
    return ()=>window.removeEventListener('keydown',handle)
  },[tick,playing,frame])
  function previewSeek(e){
    if(e.pointerType==='touch'||!frame)return
    const {left,width}=e.currentTarget.getBoundingClientRect()
    setPreview(Math.round(Math.min(1,Math.max(0,(e.clientX-left)/width))*duration))
  }
  const marks=emergency?dispatches.map(d=>d.t):events
  return <div className="playback">
    {frame&&<div className="cueLine">
      {emergency&&<div className="dispatchBar" role="group" aria-label="Watch emergency">
        <Siren/>{!dispatches.length&&'No dispatches'}
        {dispatches.map(ev=><button key={ev.id} title={'Follow '+description(ev.kind)+(ev.road?' on road '+ev.road:'')}
          className={frame.vehicles.some(v=>v[0]===ev.id)?'active':''}
          onClick={()=>{seek(ev.t);setSpeed(1);setPlaying(true);setFocus({...ev})}}>
          <strong>{time(ev.t)}</strong>{description(ev.kind)}
        </button>)}
      </div>}
      {!emergency&&next!=null&&<button className="priority" onClick={()=>{seek(next);setPlaying(true)}}>
        <FastForward/>Priority jump <strong>{time(next)}</strong></button>}
      {outage&&<button className="outage" onClick={()=>{seek(120);setPlaying(true)}}><RadioTower/>Outage <strong>02:00</strong></button>}
      <div className="turns" title="Completed turns and through traffic">
        <span title="Left turns"><CornerUpLeft/>{frame.turns[0]}</span>
        {showThrough&&<span title="Straight through"><ArrowUp/>{frame.turns[1]}</span>}
        <span title="Right turns"><CornerUpRight/>{frame.turns[2]}</span>
      </div>
    </div>}
    <div className="timeline">
      <button className="primary play" disabled={!frame} onClick={toggle} title={label+' (Space)'} aria-label={label}>
        {playing?<Pause fill="currentColor"/>:tick===duration?<RotateCcw/>:<Play fill="currentColor"/>}
        <span>{label}</span>
      </button>
      <button className="restart secondary" title="Reset to start" disabled={!frame} onClick={()=>scrub(0)}><RotateCcw/></button>
      <strong>{frame?time(tick):'00:00'}</strong>
      <div className="scrubber" style={{'--seek':(frame?tick/6:0)+'%'}}>
        <div className="ticks"/>
        {preview!=null&&frame&&<span className="seekTime" style={{left:preview/6+'%'}}>{time(preview)}</span>}
        {marks.map(t=><i key={t} style={{left:t/6+'%'}} className={emergency?'dispatchMark':''}/>)}
        {outage&&<i className="faultMark" style={{left:'20%'}}/>}
        <input type="range" min="0" max={duration} aria-label="Simulation time"
          onPointerMove={previewSeek} onPointerLeave={()=>setPreview(null)} aria-valuetext={time(tick)}
          disabled={!frame} value={frame?tick:0} onChange={e=>scrub(Number(e.target.value))}/>
      </div>
      <span className="duration">10:00</span>
      <span className="select speed"><select aria-label="Playback speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
        {[.5,1,2,5,10].map(n=><option key={n} value={n}>{n}×</option>)}</select><ChevronDown/></span>
    </div>
  </div>
}
