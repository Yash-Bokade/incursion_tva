import React, {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity, MapPinned, ExternalLink, BarChart3, BriefcaseBusiness, CarFront,
  ChartNoAxesCombined, ChevronDown, CircleHelp, Clock3, Download, Footprints,
  GraduationCap, LayoutDashboard, Pause, Play, RotateCcw, Settings2, ShoppingBasket,
  Trees, X, LoaderCircle, Timer, RadioTower} from 'lucide-react'
import { loadRun, viewSumo, saveSumo } from './replay'
import TurnDetails from './TurnDetails'
import {exitInfo,phaseSummary,priorityEvents} from './turns'
import MapStudio,{readMaps} from './MapStudio'
import CustomSignals from './CustomSignals'
import {templates} from './roads'
import {network,simulate} from './network'
import {useExpansion,useMotion} from './motion'
import MapView from './Map'

import './style.css'
import './studio.css'
import './edition.css'

const profiles = {
  office:['Office rush',BriefcaseBusiness],school:['School rush',GraduationCap],
  market:['Market hours',ShoppingBasket],weekend:['Weekend',Trees]
}
const metrics = [
  ['Avg. vehicle wait','s',Clock3,'#2b525d'],
  ['Avg. queue length','veh',CarFront,'#537989'],
  ['Pedestrian wait','s',Footprints,'#b47d32'],
  ['Throughput','veh/h',ChartNoAxesCombined,'#37745d']
]
const time = t=>[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':')
const pretty=(val,i)=>val.toLocaleString('en-US',{minimumFractionDigits:i===3?0:1})

function Settings({net,layouts,choose,ways,setWays,lanes,setLanes,profile,setProfile,mode,setMode,outage,setOutage}) {
  const Icon = profiles[profile][1]
  return <section className="card settings">
    <h2><Settings2/> Simulation settings</h2>
    <div className={net?'customLayout':'layoutRow'}>
      <label>Junction
        <span className="select"><select aria-label="Junction" value={net?'m'+layouts.indexOf(net.map):ways}
          onChange={e=>e.target.value.startsWith('m')?choose(layouts[+e.target.value.slice(1)]):choose(null,+e.target.value)}>
          <optgroup label="Standard · SUMO">
            {[4,5,6,7,8].map(n=><option key={n} value={n}>{n}-way</option>)}
          </optgroup>
          <optgroup label="Map Studio · Browser model">
            {layouts.map((m,i)=><option key={i} value={'m'+i}>{m.name||'Untitled map'}</option>)}
          </optgroup>
        </select><ChevronDown/></span>
      </label>
      {!net&&<label>Lanes per direction
        <span className="select"><select value={lanes} onChange={e=>setLanes(Number(e.target.value))}>
          {[1,2,3,4].map(n=><option key={n} value={n}>{n} {n===1?'lane':'lanes'}</option>)}
        </select><ChevronDown/></span>
      </label>}
    </div>
    <label>Traffic scenario
      <span className="select"><Icon/><select value={profile} onChange={e=>setProfile(e.target.value)}>
        {Object.entries(profiles).map(([key,[label]])=><option key={key} value={key}>{label}</option>)}
      </select><ChevronDown/></span>
    </label>
    <div>Signal control
      <div className="segment">
        <button aria-pressed={!mode} onClick={()=>setMode(0)}><Activity/> Adaptive</button>
        <button aria-pressed={!!mode} onClick={()=>setMode(1)}><Timer/> Fixed-time</button>
      </div>
    </div>
    {net?<span className="networkInfo">{net.map.roads.length} segments · {net.sites.length} signalized junctions</span>:<button role="switch" aria-checked={outage} className="switch" onClick={()=>setOutage(!outage)}>
      <RadioTower/>Sensor outage <small>02:00–04:00</small><span/>
    </button>}
  </section>
}

function Phases({frame,ways,data,mode,tick,watch,showTurns}) {
  const [size,setSize]=useState(4)
  const crossings=React.useMemo(()=>{
    const groups=[[],[],[],[],[]]
    data?.forEach((pair,t)=>pair[mode].groups.forEach(g=>{
      if(g[4]===t && t<=596)groups[g[2]].push({t,arm:g[1]})
    }))
    return groups
  },[data,mode])
  const match=crossings[size].find(g=>g.t>tick) || crossings[size][0]
  const cross=frame?.phase==='walk',clear=frame?.phase==='clearance'
  const moving=frame?.groups.filter(g=>g[4]>=0).reduce((n,g)=>n+g[2],0)||0
  return <section className="card status">
    <h2><Activity/>Signal status
      {frame && <span className="countdown"><Clock3/>{frame.left}s</span>}
    </h2>
    <div className="lights" aria-label="Queues by road">
      {Array.from({length:ways},(_,i)=>{
        const arm=String.fromCharCode(65+i)
        const {light:state,label}=exitInfo(frame,arm,ways)
        return <div key={arm} title={'Road '+arm+' · '+state+(label?' to '+label:'')+' · '+(frame?.queues[arm]??0)+' waiting'}>
          <b data-light={state}>{arm}</b><span>{frame?.queues[arm]??'–'}</span>
        </div>
      })}
    </div>
    <button className={'turnStatus'+(frame?.decision?.jump?' rush':'')} disabled={!frame} onClick={showTurns}>
      <span>{phaseSummary(frame)}</span><strong>Turn details ›</strong>
    </button>
    <div className="signal"><Footprints/>Pedestrians <small>{frame?.pedestrians??0} waiting{moving?' · '+moving+' crossing':''}</small>
      <span className={'lamp '+(cross?'Walk':clear?'Amber':'Wait')}>{cross?'Walk':clear?'Clear':'Wait'}</span>
    </div>
    <div className="watch">
      <span className="select"><select aria-label="Walking group" value={size} onChange={e=>setSize(Number(e.target.value))}>
        {['Solo walker','Pair','Trio','Family of 4'].map((label,i)=><option key={i} value={i+1}>{label}</option>)}
      </select><ChevronDown/></span>
      <button disabled={!match} onClick={()=>watch(match)}><Play/>{match||!data?'Watch crossing':'No crossing'}</button>
    </div>
  </section>
}

function Viewer({settings,mode,close}){
  const ref=useRef()
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  useEffect(()=>{ref.current.showModal()},[])
  async function open(){
    setBusy(true);setMessage('Opening SUMO…')
    try{await viewSumo(settings,mode);setMessage('Opened SUMO on the server desktop.')}
    catch(error){setMessage(error.message)}
    finally{setBusy(false)}
  }
  return <dialog className="viewer" ref={ref} onClose={close}>
    <h2>View in SUMO<button onClick={close} aria-label="Close"><X/></button></h2>
    <p>{settings.ways}-way · {settings.lanes} {settings.lanes===1?'lane':'lanes'} per direction · {mode?'Fixed-time':'Adaptive'} · {profiles[settings.profile][0]}</p>
    <p>The native viewer replays the vehicle routes and recorded signals from 00:00. Walking groups appear in the dashboard only.</p>
    {!window.tvaReplays&&<button className="primary" disabled={busy} onClick={open}><ExternalLink/>Launch SUMO GUI</button>}
    {message&&<p role="status">{message}</p>}
    <p>To run on another desktop, extract the ZIP, open <strong>TVA.sumocfg</strong> in SUMO GUI and press Play.</p>
    <button className="download" onClick={()=>saveSumo(settings,mode)}><Download/>Download SUMO files</button>
  </dialog>
}

function Sparkline({values,color,index}){
  const min=Math.min(...values), span=Math.max(...values)-min || 1
  const points=values.map((v,i)=>[(100*i/Math.max(1,values.length-1)).toFixed(1),32-29*(v-min)/span].join(',')).join(' ')
  return <svg className="sparkline" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id={'area'+index} x1="0" x2="0" y1="0" y2="1">
      <stop stopColor={color} stopOpacity=".22"/><stop offset="1" stopColor={color} stopOpacity="0"/>
    </linearGradient></defs>
    <polygon points={'0,40 '+points+' 100,40'} fill={`url(#area${index})`}/>
    <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
  </svg>
}

function indicators(net){
  return net?metrics.map((m,i)=>i===2?['Active vehicles','veh',CarFront,'#b48137']:m):metrics
}

function Metrics({data,mode,tick,net}){
  const frames=data?.slice(Math.max(0,tick-90),tick+1)
  return <div className="metrics">{indicators(net).map(([label,unit,Icon,color],i)=>
    <section className="card metric" key={label} style={{'--tone':color}}>
      <div><span><Icon/></span>{label}</div>
      <div className="value">{data?pretty(data[tick][mode].metrics[i],i):'—'}<small>{unit}</small>
        {frames && <Sparkline index={i} color={color} values={frames.map(pair=>pair[mode].metrics[i])}/>}
      </div>
    </section>)}</div>
}

function save(data,profile,outage,ways,lanes,net){
  if(net){
    const rows=['scenario,second,plan,signals,avg_wait_s,avg_queue,vehicles,throughput_per_hour,arrived,left,through,right,'+net.lights.map(e=>'queue_'+e.tag).join(',')]
    data.forEach((pair,t)=>pair.forEach((f,m)=>rows.push([profile,t,m?'fixed':'adaptive',f.signals.join(' '),...f.metrics,f.passed,...f.turns,...Object.values(f.queues)].join(','))))
    return csv(rows,'tva-custom-'+profile+'.csv')
  }
  const rows=['scenario,outage,seed,second,plan,phase,lead,permitted_routes,priority_jump,scheduled,link_states,avg_vehicle_wait_s,avg_queue_vehicles,avg_pedestrian_wait_s,throughput_veh_h,passed,ways,lanes_per_direction,left,through,right,'+Object.keys(data[0][0].queues).map(k=>'queue_'+k).join(',')]
  data.forEach((pair,t)=>pair.forEach((r,i)=>rows.push([profile,outage,27,t,i?'fixed':'adaptive',r.phase,r.decision?r.axis:'',r.routes.join(' '),!!r.decision?.jump,r.decision?.scheduled||'',r.signals,...r.metrics,r.passed,ways,lanes,...r.turns,...Object.values(r.queues)].join(','))))
  csv(rows,'tva-'+ways+'x'+lanes+'-'+profile+(outage?'-outage':'')+'.csv')
}
function csv(rows,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function Comparison({data,profile,outage,ways,lanes,net}){
  const [index,setIndex]=useState(0)
  const [a,b]=data.at(-1)
  const max=Math.max(1,...data.flatMap(pair=>pair.map(f=>f.metrics[index])))
  return <>
    <div className="heading">
      <div><h1>Run <em>comparison</em></h1><p>{profiles[profile][0]} · {net?net.map.name+' · Browser model':ways+'-way · '+lanes+' lanes per direction'} · 10 minutes · Seed 27{!net&&outage?' · Sensor outage from 02:00 to 04:00':''}</p></div>
      <button className="primary" onClick={()=>save(data,profile,outage,ways,lanes,net)}><Download/>Export CSV</button>
    </div>
    <section className="card table">
      <table><thead><tr><th>Performance</th><th>Adaptive</th><th>Fixed-time</th><th>Adaptive vs. fixed</th></tr></thead>
        <tbody>{indicators(net).map(([name,unit,Icon],i)=>{
          const diff=a.metrics[i]-b.metrics[i]
          const percent=b.metrics[i]?diff/b.metrics[i]*100:null
          return <tr key={name}><td><Icon/>{name} <small>({unit})</small></td>
            <td>{pretty(a.metrics[i],i)}</td><td>{pretty(b.metrics[i],i)}</td>
            <td className={!diff?'':(diff>0)===(i===3)?'better':'worse'}>{percent===null?'—':(percent>0?'+':'')+percent.toFixed(1)+'%'}</td></tr>
        })}</tbody>
      </table>
    </section>
    <section className="card chart">
      <div className="chartHeader"><span className="select"><select aria-label="Metric" value={index} onChange={e=>setIndex(Number(e.target.value))}>
        {indicators(net).map(([name,unit],i)=><option key={name} value={i}>{name} ({unit})</option>)}</select><ChevronDown/></span>
        <div><i/>Adaptive<i/>Fixed-time</div></div>
      <div className="chartBody">
        {[1,.75,.5,.25,0].map(v=><div className="gridline" style={{bottom:v*100+'%'}} key={v}><span>{(max*v).toFixed(index===3?0:1)}</span></div>)}
        <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-label={metrics[index][0]+' over 10 minutes'}>
          {[1,0].map(m=><polyline key={m} points={data.map((pair,t)=>t+','+(200-200*pair[m].metrics[index]/max)).join(' ')}
            stroke={m?'#b0782f':'#244957'} strokeWidth="2.5" fill="none" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>)}
        </svg>
        <div className="axis">{[0,2,4,6,8,10].map(m=><span key={m}>{time(m*60)}</span>)}</div>
      </div>
    </section>
    <p>Both plans use the same scheduled arrivals. Results include the initial empty junction and apply to this synthetic run only.</p>
  </>
}

function Help({close}){
  const dialog=useRef()
  useEffect(()=>{dialog.current.showModal()},[])
  return <dialog ref={dialog} onClose={close}>
    <h2>About Junction Lab <button onClick={close} aria-label="Close"><X/></button></h2>
    <p>Pick 4–8 roads and 1–4 lanes per direction. Roads are lettered clockwise from north. SUMO vehicles turn left and right. Even layouts also have straight routes. Adaptive control selects compatible routes on several roads at once. Only exits shown on the green labels may move. Turn details shows the left, through and right permissions.</p>
    <h3>Map Studio</h3>
    <p>Start from a layout or a blank map. Use Draw road to connect two points. In Select mode, click a road to change lanes or add a bend. Click a crossing to change the junction type. Save keeps a named copy in your browser. Export JSON for a portable copy. Choose Run in 3D to simulate the map here. Two roads make a continuous bend unless you add a light. Three or more arms get signals by default. Only explicit roundabouts use a circular route.</p>
    <p>Custom maps use a browser traffic model. Each junction admits one approach at a time, with a two-second amber and at least two seconds of all-red. Adaptive timing skips empty approaches and adjusts to queues. Fixed greens last 19 seconds after startup. Vehicle wait counts stopped time per admitted vehicle. Throughput counts completed trips. Standard layouts use SUMO and include walking groups.</p>
    <h3>Explore a run</h3>
    <p>Each scenario runs twice with the same arrivals. Playback begins at 01:55. Drag to orbit, scroll to zoom or select 3D view for an overhead plan. Use Watch crossing to zoom to the next matching group at normal speed. Reset camera restores the whole junction. The road letters show signal colours. The numbers below them are queued vehicles. The arrows count completed movements. Scrub to any second or switch controllers to compare the two runs. The clock beside Signal status counts down the current phase.</p>
    <p>The controller checks vehicle order in each lane and scores compatible movements by the number and size of vehicles that can get through, their waiting time and position. A stopped vehicle cannot pass the one ahead of it on red.</p>
    <p>Only a queue above 10 vehicles and at least 1.75 times the second-largest queue can take priority. A surge can end an adaptive green after 12 seconds. Amber, all-red, occupied junctions and pedestrian clearance always come first.</p>
    <p>Adaptive greens last 12–42 seconds. Fixed greens last 26 seconds. Amber and all-red each last at least 3 seconds. Solo walkers, pairs, trios and families get 5 seconds to start, then 14–28 seconds to clear, depending on road width.</p>
    <p>The outage removes the north sensor for two minutes. Adaptive control switches to preset timings at the next phase decision. Current phases finish first.</p>
    <h3>Reading the metrics</h3>
    <p>Wait is cumulative stopped time per vehicle admitted, or time waiting per pedestrian request, including those still waiting. Queue length averages stopped vehicles across the whole junction over time. Throughput converts crossings so far to an hourly rate. Trends show up to the last 90 seconds.</p>
    <p>For simulation only. The geometry, demand and timings are illustrative.</p>
  </dialog>
}

function App(){
  const [route,setRoute]=useState(location.hash)
  const studio=route==='#maps'
  const [custom,setCustom]=useState(null)
  const draftRef=useRef(null)
  const net=React.useMemo(()=>custom?network(custom):null,[custom])
  const layouts=React.useMemo(()=>{
    const {draft,saved}=readMaps()
    const choices=[custom,draftRef.current||draft,...saved,...templates].filter(m=>m?.roads.length)
    return choices.filter((m,i)=>choices.findIndex(n=>JSON.stringify(n)===JSON.stringify(m))===i)
  },[route,custom])
  function choose(map,count){
    setData(null);setFocus(null);setCustom(map)
    if(map)draftRef.current=map
    if(count)setWays(count)
  }
  function run(map){
    choose(map);setPlaying(true);location.hash='simulation'
  }
  useMotion(route)
  useEffect(()=>{
    const navigate=()=>{
      if(studio&&draftRef.current?.roads.length)setCustom(draftRef.current)
      setRoute(location.hash);setExpanded(false)
    }
    window.addEventListener('hashchange',navigate)
    return ()=>window.removeEventListener('hashchange',navigate)
  },[studio])
  const [details,setDetails]=useState(false)
  const [focus,setFocus]=useState(null)
  const [ways,setWays]=useState(4), [lanes,setLanes]=useState(3), [viewer,setViewer]=useState(false)
  const [profile,setProfile]=useState('office'), [mode,setMode]=useState(0)
  const [outage,setOutage]=useState(false)
  const compare=route==='#comparison'
  const [playing,setPlaying]=useState(true), [speed,setSpeed]=useState(1)
  const [tick,setTick]=useState(115), clock=useRef(115)
  const [data,setData]=useState(null), [error,setError]=useState(false), [retry,setRetry]=useState(0)
  const [help,setHelp]=useState(false), [expanded,setExpanded]=useState(false)
  const slot=useExpansion(expanded)
  function seek(t){clock.current=t;setTick(t)}
  useEffect(()=>{
    if(studio)return
    const controller=new AbortController()
    setError(false);setData(null);setFocus(null);seek(115)
    const start=setTimeout(()=>Promise.resolve().then(()=>net?simulate(net,profile):loadRun({profile,outage,ways,lanes},controller.signal))
      .then(frames=>{if(!controller.signal.aborted)setData(frames)})
      .catch(e=>{if(e.name!=='AbortError' && !controller.signal.aborted)setError(true)}),200)
    return ()=>{clearTimeout(start);controller.abort()}
  },[profile,outage,retry,ways,lanes,studio,net])
  useEffect(()=>{
    function key(e){if(e.key==='Escape')setExpanded(false)}
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[])
  useEffect(()=>{
    if(studio || !playing || !data || compare || help || viewer || details) return
    let id, last=performance.now()
    function update(now){
      clock.current=Math.min(600,clock.current+Math.max(0,Math.min(100,now-last))*speed/1000)
      last=now
      setTick(Math.floor(clock.current))
      if(clock.current>=600) setPlaying(false)
      else id=requestAnimationFrame(update)
    }
    id=requestAnimationFrame(update)
    return ()=>cancelAnimationFrame(id)
  },[playing,data,speed,compare,help,viewer,details,studio])
  const events=React.useMemo(()=>priorityEvents(data),[data])
  const frame=data?.[tick]?.[mode]
  return <>
    <header><div className="wrap">
      <div className="brand"><img width="35" src="/logo.svg" alt=""/>TVA<span>Junction Lab</span></div>
      <nav>
        <button aria-current={!studio&&!compare?'page':undefined} onClick={()=>location.hash='simulation'}><LayoutDashboard/>Simulation</button>
        <button aria-current={compare?'page':undefined} disabled={!studio&&!data} onClick={()=>location.hash='comparison'}><BarChart3/>Comparison</button>
        <button aria-current={studio?'page':undefined} onClick={()=>location.hash='maps'}><MapPinned/>Map Studio</button>
      </nav>
      {studio?<span className="connection">Local draft</span>:<span className={'connection '+(data?'ready':'')}>{net?'Browser model':data?(window.tvaReplays?'SUMO replay':'SUMO ready'):error?'Unavailable':window.tvaRanges?'Loading replay':'Computing runs'}</span>}
      <button title="About the simulation" className="help" onClick={()=>setHelp(true)}><CircleHelp/></button>
    </div></header>
    {studio?<MapStudio run={run} draftRef={draftRef} key={route}/>:<main className="wrap">
      {compare && data?<Comparison {...{data,profile,outage,ways,lanes,net}}/>:<>
        <div className="heading">
          <h1>Junction <em>simulation</em></h1>
          <div className="actions">
            {net?<button className="sumoBtn" onClick={()=>location.hash='maps'}><MapPinned/>Map Studio</button>:<button className="sumoBtn" disabled={!data} onClick={()=>setViewer(true)}><ExternalLink/>View in SUMO</button>}
            <button title="Reset to start" disabled={!data} onClick={()=>{seek(0);setPlaying(false)}}><RotateCcw/></button>
            <span className="select speed"><select aria-label="Playback speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
              {[.5,1,2,5,10].map(n=><option key={n} value={n}>{n}×</option>)}</select><ChevronDown/></span>
            <button className="primary" disabled={!data} onClick={()=>{if(tick===600)seek(0);setPlaying(!playing)}}>
              {playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}{playing?'Pause':tick===600?'Replay':'Play'}
            </button>
          </div>
        </div>
        <div className="workspace">
          <div className="playerSlot" ref={slot}><section className="card player">
            <MapView {...{net,ways,lanes,frame,clock,expanded,focus}} next={data?.[tick+1]?.[mode]} expand={()=>setExpanded(!expanded)}/>
            {frame?.fallback && <div className="alert">Sensor fallback · Fixed timing</div>}
            {!data && <div className="loading"><div>{error?
              <>{net?'Map run failed.':'SUMO run failed.'} <button onClick={()=>setRetry(retry+1)}>Retry</button></>:
              <><LoaderCircle/>{net?'Building the network…':window.tvaRanges?'Loading SUMO replay…':'Simulating both signal plans…'}</>}</div></div>}
            <div className="timeline">
              <button onClick={()=>{if(tick===600)seek(0);setPlaying(!playing)}} disabled={!data} title={playing?'Pause playback':'Play simulation'}>
                {playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
              <strong>{data?time(tick):'00:00'}</strong>
              <input type="range" min="0" max="600" aria-label="Simulation time" disabled={!data} value={data?tick:0}
                style={{'--seek':(data?tick/6:0)+'%'}} onChange={e=>{seek(Number(e.target.value));setPlaying(false)}}/>
              10:00
            </div>
          </section></div>
          <aside>
            <Settings {...{net,layouts,choose,ways,setWays,lanes,setLanes,profile,setProfile,mode,setMode,outage,setOutage}}/>
            {net?<CustomSignals net={net} frame={frame} focus={setFocus}/>:<Phases {...{frame,ways,data,mode,tick}} showTurns={()=>setDetails(true)} watch={event=>{
              seek(event.t+2);setSpeed(1);setPlaying(true);setFocus({...event})
              if(window.innerWidth<880)document.querySelector('.player')?.scrollIntoView({block:'center'})
            }}/>}
          </aside>
        </div>
        <div className="sectionTitle"><h2>Performance metrics</h2><span>{mode?'Fixed-time':'Adaptive'} control</span></div>
        <Metrics {...{data,mode,tick,net}}/>
      </>}
    </main>}
    {details && frame && <TurnDetails {...{frame,mode,ways,events,tick,seek,time}} close={()=>setDetails(false)}/>}
    {viewer && <Viewer settings={{ways,lanes,profile,outage}} mode={mode} close={()=>setViewer(false)}/>}
    {help && <Help close={()=>setHelp(false)}/>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
