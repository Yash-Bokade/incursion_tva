import React,{useState} from 'react'
import {Activity,Focus,MapPinned} from 'lucide-react'

export default function CustomSignals({net,frame,focus}){
  const [index,setIndex]=useState(0)
  const node=net.sites[index]||net.sites[0]
  const site=frame?.sites?.[node?.site]
  return <section className="status customStatus">
    <h2><Activity/>Signal status
      {site&&<span className="countdown">{site.left}s</span>}
    </h2>
    {node?<><div className="siteRow">
      <select aria-label="Signalized junction" value={node.site} onChange={e=>{
        const n=+e.target.value
        setIndex(n);focus({node:net.sites[n]})
      }}>
        {net.sites.map(n=><option key={n.i} value={n.site}>Junction {n.site+1} · {n.arms.length} arms</option>)}
      </select>
      <button title="Zoom to junction" onClick={()=>focus({node})}><Focus/>Focus</button>
    </div>
    <div className="lights" aria-label="Waiting by approach">
      {node.arms.map(e=><div key={e.tag}>
        <b data-light={frame?.signals?.[e.light]||'red'}>{e.tag}</b>
        <span>{frame?.queues[e.tag]??'–'}</span>
      </div>)}
    </div>
    <div className="siteCaption">{site?.phase==='red'?'All red · clearing intersection':
      site?node.arms[site.index].tag+' · '+site.phase+(site.emergency?' · Emergency priority':site.jump?' · priority':''):'Preparing signals'}
      <small>Vehicles waiting</small>
    </div></>:<p>Free flow. Select a bend or crossing in Map Studio and choose Traffic lights to add a signal.</p>}
    <button className="editMap" onClick={()=>location.hash='maps'}><MapPinned/>Edit in Map Studio</button>
  </section>
}
