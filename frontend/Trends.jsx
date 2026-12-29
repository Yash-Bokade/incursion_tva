import React,{useMemo,useState} from 'react'
import {ChevronDown,Clock3} from 'lucide-react'
import {time} from './Playback'

// The table reports the final values. This cursor inspects the two plans at
// the same simulation second without changing playback in the main view.
export default function Trends({data,metrics,index,select,pretty}){
  const [second,setSecond]=useState(null)
  const {max,series}=useMemo(()=>{
    const max=Math.max(1,...data.flatMap(pair=>pair.map(f=>f.metrics[index]??0)))
    const series=[0,1].map(m=>data.map(([adaptive,fixed],t)=>{
      const value=(m?fixed:adaptive).metrics[index]??0
      return t+','+(200-200*value/max)
    }).join(' '))
    return {max,series}
  },[index,data])
  const [label,unit]=metrics[index]
  const at=second??600
  return <section className="chart">
    <div className="chartHeader">
      <span className="select"><select aria-label="Metric" value={index} onChange={e=>select(Number(e.target.value))}>
        {metrics.map(([name],i)=><option key={name} value={i}>{name}</option>)}
      </select><ChevronDown/></span>
      <time><Clock3/>{time(at)}</time>
    </div>
    <div className="legend">
      {['Adaptive','Fixed-time'].map((plan,i)=><div key={plan}>
        <span>{plan}</span>
        <strong>{pretty(data[at][i].metrics[index],index)} <small>{unit}</small></strong>
      </div>)}
    </div>
    <div className="chartBody" onPointerLeave={()=>setSecond(null)}>
      {[1,.75,.5,.25,0].map(v=><div className="gridline" style={{bottom:v*100+'%'}} key={v}>
        <span>{(max*v).toFixed(index===3?0:(index===4||index===5)?2:1)}</span></div>)}
      <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-label={label+' over 10 minutes'}>
        <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity=".19"/>
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0"/>
        </linearGradient></defs>
        <polygon fill="url(#chartFill)" points={'0,200 '+series[0]+' 600,200'}/>
        {[1,0].map(m=><polyline key={m} points={series[m]} stroke={m?'var(--coral)':'var(--accent)'}
          strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>)}
      </svg>
      <div className="cursor" style={{left:at/6+'%'}}>
        {data[at].map((f,i)=><i key={i} style={{bottom:(f.metrics[index]??0)/max*100+'%'}}/>)}
      </div>
      <input type="range" min="0" max="600" value={at} aria-label="Inspect comparison time" aria-valuetext={time(at)}
        onChange={e=>setSecond(Number(e.target.value))}
        onPointerMove={e=>{
          const rect=e.currentTarget.getBoundingClientRect()
          setSecond(Math.max(0,Math.min(600,Math.round((e.clientX-rect.left)/rect.width*600))))
        }} onBlur={()=>setSecond(null)} onKeyDown={e=>{if(e.key==='Escape')setSecond(null)}}/>
      <div className="axis">{[0,2,4,6,8,10].map(m=><span key={m}>{time(m*60)}</span>)}</div>
    </div>
  </section>
}
