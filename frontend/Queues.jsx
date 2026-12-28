import React from 'react'

export default function Queues({rows}){
  const max=Math.max(12,...rows.map(r=>r.value||0))
  return <div className="queues" aria-label="Vehicles waiting by road">
    {rows.map(({tag,light,value,label})=><div key={tag} data-light={light}
      title={'Road '+tag+' · '+light+(label?' to '+label:'')+' · '+(value??0)+' waiting'}>
      <b>{tag}</b>
      <div className="queueTrack"><div style={{width:100*(value||0)/max+'%'}}/></div>
      <span>{value??'–'}</span>
    </div>)}
  </div>
}
