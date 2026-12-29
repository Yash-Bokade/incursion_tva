import React,{useState} from 'react'

// Draw the actual bearings of the incoming roads. The right side of a north
// approach on the plan is the incoming lane in left-hand traffic.
function JunctionPlan({rows,selected}){
  const count=rows.length
  const arms=rows.map((row,i)=>({...row,angle:row.angle??360*i/count}))
  const w=count<=5?12:9
  const cut=count<=4?15:count===5?19:23
  const point=(deg,along,side=0)=>{
    const angle=deg*Math.PI/180
    return [along*Math.sin(angle)+side*Math.cos(angle),-along*Math.cos(angle)+side*Math.sin(angle)]
  }
  const from=arms.find(a=>a.tag===selected)
  return <svg viewBox="-72 -72 144 144" className="junctionPlan" aria-hidden="true">
    <circle r="49" stroke="#35434e" strokeDasharray="1 4" fill="none"/>
    {['#556571','#26313b'].map((color,i)=><g key={color} stroke={color} strokeWidth={2*w+(i?0:2)}>
      {arms.map(a=><path key={a.tag} d={'M0 0L'+point(a.angle,50)}/>)}
    </g>)}
    {arms.map(({angle,light,tag})=>{
      const [x,y]=point(angle,62)
      const focus=tag===selected
      return <g key={tag} data-light={light} className={focus?'highlight':''}>
        <g transform={'rotate('+angle+')'}>
          <path d={'M0 -50V-'+(cut+5)} stroke="#8b9da9" strokeWidth="1.4" strokeDasharray="4 3"/>
          <path d={'M'+(1-w)+' -'+cut+'H'+(w-1)} stroke="#8596a1" strokeWidth="3.5" strokeDasharray="1.5 1.4"/>
          <path d={'M2 -'+(cut+4)+'H'+(w-1)} stroke="var(--signal)" strokeWidth="2.5"/>
          <path d={'M'+(w/2)+' -49V-'+(cut+4)} stroke="var(--signal)" opacity={focus ? .45 : .12} strokeWidth={w-2}/>
          <circle cx={w/2} cy={-cut-10} r="3" fill="var(--signal)"/>
        </g>
        <text x={x} y={y+4} textAnchor="middle">{tag.replace(/^\d+/,'')}</text>
      </g>
    })}
    {from?.allowed?.map(tag=>{
      const to=arms.find(a=>a.tag===tag)
      if(!to)return null
      return <path key={tag} fill="none" d={'M'+point(from.angle,cut+2,w/2)+' Q0 0 '+point(to.angle,cut+7,-w/2)}
        stroke={from.light==='amber'?'var(--amber)':'var(--go)'} strokeWidth="2.4" strokeLinecap="round"/>
    })}
  </svg>
}

export default function Queues({rows}){
  const [selected,select]=useState(null)
  return <div className="queues">
    <JunctionPlan rows={rows} selected={selected}/>
    <div className="queueTable" onPointerLeave={()=>select(null)}>
      <div className="queueHead"><span>Road</span><span>Light</span><span>Queued</span></div>
      {rows.map(({tag,light,value,label})=><div key={tag} data-light={light}
        onPointerEnter={()=>select(tag)} onPointerDown={()=>select(tag)}
        title={'Road '+tag+' · '+light+(label?' to '+label:'')+' · '+(value??0)+' waiting'}>
        <b>{tag}</b><span>{value==null?'—':light}</span><strong>{value??'–'}</strong>
      </div>)}
    </div>
  </div>
}
