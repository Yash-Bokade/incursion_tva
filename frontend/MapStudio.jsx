import React,{useEffect,useRef,useState} from 'react'
import {ChevronDown,Download, Upload,Save,Plus,Trash2,Undo2,Redo2,Route,MousePointer2,
  Box,Layers,SlidersHorizontal,MapPin,Split,Check,FolderOpen} from 'lucide-react'
import LaneCount from './LaneCount'
import {templates,planarize,snap,connect,remove,projection,neighbors,junction,radius} from './roads'

const key='tva.maps.v1'
export function readMaps(){
  try{
    const {draft,saved}=JSON.parse(localStorage.getItem(key))
    return {draft:planarize(draft),saved:saved.map(planarize)}
  }catch{return {draft:templates[0],saved:[]}}
}
function Thumbnail({map}){
  const xs=map.nodes.map(p=>p[0]),ys=map.nodes.map(p=>p[1])
  const view=[Math.min(...xs)-70,Math.min(...ys)-70,Math.max(...xs)-Math.min(...xs)+140,Math.max(...ys)-Math.min(...ys)+140]
  return <svg viewBox={view.join(' ')} width="59" height="42" aria-hidden="true">
    {map.roads.map(([i,j],k)=><path key={k} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
      vectorEffect="non-scaling-stroke" d={'M'+map.nodes[i].slice(0,2)+'L'+map.nodes[j].slice(0,2)}/>)}
    {map.nodes.map(([x,y,t],k)=>junction(map,k)==='roundabout'&&<circle key={k} cx={x} cy={y} r="67" stroke="currentColor" strokeWidth="35" fill="var(--bg)"/>)}
  </svg>
}
function Surface({map,selected}){
  const asphalt='#253642'
  const roads=map.roads.map(([i,j,l])=>{
    const a=map.nodes[i],b=map.nodes[j]
    return {i,j,l,a,b,w:l*10+3,d:'M'+a.slice(0,2)+'L'+b.slice(0,2)}
  })
  return <g pointerEvents="none">
    {[14,9,0].map(extra=><g key={extra} strokeLinecap="butt" stroke={extra===14?'#465865':extra?'#778793':asphalt}>
      {roads.map(({d,w},k)=><path key={k} d={d} strokeWidth={w*2+extra}/>)}
      {map.nodes.map(([x,y],i)=>{
        const links=neighbors(map,i)
        if(links.length<2)return null
        const points=links.flatMap(([j,l])=>{
          const [u,v]=map.nodes[j],angle=Math.atan2(v-y,u-x)
          return [-1,1].map(sign=>[sign*(l*10+3+extra/2)*Math.sin(angle),-sign*(l*10+3+extra/2)*Math.cos(angle)])
        }).sort(([a,b],[c,d])=>Math.atan2(b,a)-Math.atan2(d,c))
        return <polygon key={i} points={points.map(([u,v])=>[x+u,y+v]).join(' ')} stroke="none" fill={extra===14?'#465865':extra?'#778793':asphalt}/>
      })}
    </g>)}
    {roads.map(({w,a,b,l},k)=>{
      const len=Math.hypot(b[0]-a[0],b[1]-a[1])
      return <g key={k} transform={'translate('+a.slice(0,2)+') rotate('+Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI+')'}>
        {[-1,1].map(side=><g key={side} stroke="#f6f6f3">
          <path d={'M0 '+(side*(w-2))+'h'+len} strokeWidth="1.4"/>
          {Array.from({length:l-1},(_,n)=><path key={n} d={'M0 '+(side*10*(n+1))+'h'+len} strokeDasharray="8 7" strokeOpacity=".8"/>)}
        </g>)}
        <path stroke="#f9cb72" strokeWidth="2" d={'M0 0h'+len}/>
      </g>
    })}
    {map.nodes.map(([x,y],i)=>{
      const kind=junction(map,i),links=neighbors(map,i)
      const width=Math.max(...links.map(([,l])=>l*10+3),5)
      const r=kind==='roundabout'?radius(map,i):width+(links.length>=3?9:0)
      return <g key={i} transform={'translate('+x+' '+y+')'}>
        {kind==='roundabout'&&<circle r={r} fill={asphalt}/>}
        {kind!=='roundabout'&&kind!=='point'&&<polygon points={links.flatMap(([j,l])=>{
          const [u,v]=map.nodes[j],a=Math.atan2(v-y,u-x)
          return [-1,1].map(side=>[r*Math.cos(a)+side*(l*10+3)*Math.sin(a),r*Math.sin(a)-side*(l*10+3)*Math.cos(a)])
        }).sort(([x,y],[u,v])=>Math.atan2(y,x)-Math.atan2(v,u)).join(' ')} fill={asphalt}/>}
        {kind==='roundabout'&&<>
          <circle r={r-11} fill="none" stroke="#fafafa" strokeDasharray="8 7"/>
          <circle r={r-22} fill="#78995e" stroke="#f5f2e6" strokeWidth="5"/>
          <circle r={r-29} fill="#465d3f"/>
        </>}
        {kind==='signal'&&links.map(([j,l])=>{
          const [u,v]=map.nodes[j]
          // Move zebra crossings beyond the overlap of two oblique roads.
          const heading=Math.atan2(v-y,u-x)
          let setback=r
          for(const [other,lanes] of links){
            if(other===j)continue
            const [a,b]=map.nodes[other]
            const angle=Math.acos(Math.min(1,Math.cos(Math.atan2(b-y,a-x)-heading)))
            if(angle<Math.PI/2)setback=Math.max(setback,Math.min(95,(lanes*10+5+l*10*Math.cos(angle))/Math.sin(angle)))
          }
          if(setback+12>=Math.hypot(v-y,u-x))return null
          return <g key={j} transform={'rotate('+heading*180/Math.PI+') translate('+(setback-r)+' 0)'}>
            <path d={'M'+(r+4)+' '+(-10*l)+'v'+20*l} stroke="#f4f6f9" strokeWidth="7" strokeDasharray="2.5 2.5"/>
            <rect x={r+8} y={l*10+3} width="19" height="9" rx="1.5" fill="#16252c"/>
            {['#ed655a','#fdbe4a','#64dc9d'].map((c,k)=><circle key={k} cx={r+12+k*5.6} cy={l*10+7.5} r="2" fill={c}/>)}
            <path d={'M'+(r+12)+' 1v'+(l*10-1)} stroke="#fff" strokeWidth="2"/>
          </g>
        })}
      </g>
    })}
    {selected.road!=null&&<path d={roads[selected.road]?.d} stroke="var(--accent)" strokeOpacity=".45"
      strokeWidth={roads[selected.road]?.w*2} strokeLinecap="round"/>}
  </g>
}
export default function MapStudio({run,draftRef}){
  const [initial]=useState(readMaps)
  const [map,setMap]=useState(draftRef.current||initial.draft),[saved,setSaved]=useState(initial.saved)
  const [before,setBefore]=useState([]),[after,setAfter]=useState([])
  const [selected,select]=useState({}),[lanes,setLanes]=useState(2)
  const [tool,setTool]=useState('move'),[start,setStart]=useState(null),[hover,setHover]=useState(null)
  const [drag,setDrag]=useState(null),[message,say]=useState('')
  const canvas=useRef(),input=useRef()
  const {node,road}=selected
  const current=drag?{...map,nodes:map.nodes.map((n,i)=>i===node?[...drag.p,...n.slice(2)]:n)}:map
  draftRef.current=map
  const degree=node==null?0:neighbors(map,node).length
  const drawing=tool==='draw'
  const count=map.nodes.filter((_,i)=>neighbors(map,i).length>=3||junction(map,i)==='signal').length
  useEffect(()=>{
    try{localStorage.setItem(key,JSON.stringify({draft:map,saved}))}
    catch{say('Browser storage unavailable. Export a JSON copy.')}
  },[map,saved])
  function reset(){
    setStart(null);select({});setDrag(null);say('');
  }
  function change(next,focus={}){
    try{
      const clean=planarize(next)
      reset();setBefore([...before.slice(-39),map]);setAfter([]);setMap(clean);select(focus)
    }catch(error){setDrag(null);say(error.message)}
  }
  function open(next){change(next);setLanes(2);setTool(next.roads.length?'move':'draw')}
  function undo(){
    if(!before.length)return
    reset();setAfter([map,...after]);setMap(before.at(-1));setBefore(before.slice(0,-1))
  }
  function redo(){
    if(!after.length)return
    reset();setBefore([...before,map]);setMap(after[0]);setAfter(after.slice(1))
  }
  function erase(){if(node!=null||road!=null)change(remove(map,selected))}
  useEffect(()=>{
    function keydown(e){
      if(e.target.matches('input, select'))return
      if(e.key==='Escape'){reset();setTool('move')}
      if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();erase()}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  })
  function locate(e){
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(canvas.current.getScreenCTM().inverse())
    return [Math.min(943,Math.max(17,Math.round(p.x))),Math.min(583,Math.max(17,Math.round(p.y)))]
  }
  function down(e){
    if(!e.isPrimary||e.button!==0)return
    say('')
    const pos=locate(e),{vertex,edge}=e.target.dataset
    if(drawing){
      const p=vertex!=null?map.nodes[+vertex]:snap(map,pos)
      if(!start){setStart(p);setHover(p);return}
      try{change(connect(map,start,p,lanes))}catch(error){say(error.message)}
    }else if(vertex!=null){
      select({node:+vertex})
      canvas.current.setPointerCapture(e.pointerId)
      setDrag({p:map.nodes[+vertex].slice(0,2),origin:pos})
    }else if(edge!=null){
      const [a,b,l]=map.roads[+edge]
      select({road:+edge,at:projection(pos,map.nodes[a],map.nodes[b])});setLanes(l)
    }else select({})
  }
  function move(e){
    if(!e.isPrimary)return
    const p=locate(e)
    if(drag)setDrag({...drag,p:p.map((v,k)=>Math.max(16,Math.min(k?584:944,map.nodes[node][k]+v-drag.origin[k])))})
    else if(drawing)setHover(snap(map,p))
  }
  function release(e){
    if(!drag||!e.isPrimary)return
    setDrag(null)
    if(drag.p.some((v,k)=>v!==map.nodes[node][k]))change(current,{node})
  }
  function save(){
    if(!map.name.trim()){say('Name this map first.');return}
    setSaved([map,...saved.filter(m=>m.name!==map.name)]);say('Saved in this browser.')
  }
  function download(){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(map,null,2)],{type:'application/json'}))
    a.download=(map.name.trim()||'RASTA map')+'.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  async function upload(e){
    const file=e.target.files[0];e.target.value=''
    if(!file)return
    try{
      if(file.size>100000)throw Error()
      open(planarize(JSON.parse(await file.text())))
    }catch{say('Choose a valid RASTA map JSON file.')}
  }
  const hint=
    drawing?start?'Tap the end of the road. Escape cancels.':'Tap two points to connect them. Crossings join automatically.':
    'Drag a point to reshape roads. Select a road to edit its lanes.'
  return <main className="wrap studio">
    <div className="heading"><h1>Map <em>Studio</em></h1>
      <div className="actions">
        <input type="file" hidden ref={input} accept=".json" onChange={upload}/>
        <button className="secondary" onClick={()=>input.current.click()}><Upload/>Import</button>
        <button className="secondary" onClick={download}><Download/>Export JSON</button>
        <button className="primary" disabled={!map.roads.length} onClick={()=>run(map)}>
          <Box/>Run in 3D</button>
      </div>
    </div>
    <div className="workspace">
      <section className="plan">
        <div className="tools">
            <button aria-pressed={!drawing} onClick={()=>{reset();setTool('move')}}><MousePointer2/>Select</button>
            <button aria-pressed={drawing} onClick={()=>{reset();setTool('draw')}}><Route/>Draw road</button>
            <button title="Undo" disabled={!before.length} onClick={undo}><Undo2/></button>
            <button title="Redo" disabled={!after.length} onClick={redo}><Redo2/></button>
            <button title="Delete selection" disabled={node==null&&road==null} onClick={erase}><Trash2/></button>
          <small><b>{map.roads.length}</b> roads <b>{count}</b> {count===1?'junction':'junctions'}</small>
        </div>
        <div className="board">
          <svg ref={canvas} className={drawing?'drawing':''} viewBox="0 0 960 600" aria-label="Road editor"
            onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={()=>setDrag(null)}>
            <Surface map={current} selected={selected}/>
            {current.roads.map(([i,j,l],k)=><path key={k} data-edge={k} stroke="transparent" strokeWidth={l*20+10}
              d={'M'+current.nodes[i].slice(0,2)+'L'+current.nodes[j].slice(0,2)}/>)}
            {current.nodes.map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
              <circle r={node===i?14:9} fill={node===i?'#ff836f':'var(--accent)'} stroke={node===i?'white':'#493711'} strokeWidth="3"/>
              <circle data-vertex={i} r="20" fill="transparent"/>
            </g>)}
            {drawing&&start&&hover&&<path pointerEvents="none" d={'M'+start.slice(0,2)+'L'+hover.slice(0,2)}
              stroke="var(--accent)" strokeWidth={lanes*20+6} opacity=".6" strokeLinecap="round"/>}
          </svg>
        </div>
        <div className="planHint" role="status"><MapPin/>{message||hint}</div>
      </section>
      <aside>
        <section className="inspector">
          <h2><SlidersHorizontal/>Map properties</h2>
          <label htmlFor="mapName">Map name</label>
          <div className="mapName"><input id="mapName" aria-label="Map name" maxLength={60} value={map.name}
            onChange={e=>{setMap({...map,name:e.target.value});say('')}}/>
            <button title="Save map in browser" onClick={save}><Save/>Save</button></div>
          {(node==null?<>
            <LaneCount lanes={lanes} label={(road==null?'New roads':'Road '+(road+1))+' · Lanes per direction'} setLanes={n=>{
              setLanes(n)
              if(road!=null)change({...map,roads:map.roads.map(([i,j,l],k)=>[i,j,k===road?n:l])},selected)
            }}/>
            {road!=null&&<button onClick={()=>change({...map,nodes:[...map.nodes,selected.at]},{node:map.nodes.length})}>
              <Split/>Add bend at selection</button>}
          </>:degree<2?<p>Point {node+1} · Drag to move it or draw another road from here.</p>:<>
            <label htmlFor="kind">{degree}-way junction</label>
            <span className="select"><select id="kind" value={junction(map,node)} onChange={e=>change({...map,nodes:map.nodes.map((p,i)=>
              i===node?(e.target.value==="point"?p.slice(0,2):[p[0],p[1],e.target.value]):p)},selected)}>
              {degree===2&&<option value="point">Continuous road</option>}
              <option value="signal">Traffic lights</option>
              {degree>=3&&<option value="priority">Priority road</option>}
              {degree>=3&&<option value="roundabout">Roundabout</option>}
            </select><ChevronDown/></span></>)}
          <p className="studioNote">Crossings get lights automatically. Select a point to change its signals.</p>
        </section>
        <section className="presets">
          <h2><Layers/>Layouts<button onClick={()=>open({name:'Untitled map',nodes:[],roads:[]})}><Plus/>New map</button></h2>
          {templates.map((m,i)=><button key={i} aria-pressed={JSON.stringify(map)===JSON.stringify(m)} onClick={()=>open(m)}>
            <Thumbnail map={m}/><span>{m.name}<small>{['Offset northeast arm','Clockwise circulation','Three linked crossings'][i]}</small></span>
            {JSON.stringify(map)===JSON.stringify(m)&&<Check/>}</button>)}
          {saved.length>0&&<><h2><FolderOpen/>Saved maps</h2>{saved.map((m,i)=><div key={i} className="savedMap">
            <button onClick={()=>open(m)}>{m.name}</button>
            <button title={'Remove saved '+m.name} onClick={()=>setSaved(saved.filter(s=>s!==m))}><Trash2/></button></div>)}</>}
        </section>
      </aside>
    </div>
  </main>
}
