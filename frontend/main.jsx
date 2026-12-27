import React, {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity, MapPinned, ExternalLink, BarChart3, BriefcaseBusiness, CarFront,
  ChartNoAxesCombined, ChevronDown, Info, Clock3, Download, FastForward,
  Footprints, Fuel, GraduationCap, LayoutDashboard, Leaf, LoaderCircle, Pause,
  Play, RadioTower, RotateCcw, Route, Settings2, ShoppingBasket, Shuffle,
  Siren, Timer, Trees, X, Database, Waypoints} from 'lucide-react'
import { enrichFrames, loadRun, viewSumo, saveSumo } from './replay'
import TurnDetails from './TurnDetails'
import {emergencyEvents,exitInfo,phaseSummary,priorityEvents} from './turns'
import MapStudio,{readMaps} from './MapStudio'
import CustomSignals from './CustomSignals'
import {templates} from './roads'
import {network,simulate} from './network'
import {useExpansion,useMotion} from './motion'
import Backdrop from './Backdrop'
import MapView from './Map'

import './edition.css'
import './style.css'
import './studio.css'

const profiles = {
  office:['Office rush',BriefcaseBusiness],school:['School rush',GraduationCap],
  market:['Market hours',ShoppingBasket],weekend:['Weekend',Trees]
}
const mixes = {
  balanced:'Balanced Indian mix',
  two_wheeler:'Two-wheeler surge',
  freight:'Heavy & bus corridor'
}
const allMetrics = [
  ['Avg. vehicle wait','s',Clock3],
  ['Avg. queue length','veh',CarFront],
  ['Pedestrian wait','s',Footprints],
  ['Throughput','veh/h',ChartNoAxesCombined],
  ['Est. fuel used','L',Fuel],
  ['CO₂ emissions','kg',Leaf],
  ['Emergency wait','s',Siren]
]
const time = t=>[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':')
const pretty=(val,i)=>{
  if(val===undefined||val===null) return '—'
  const digits=i===3?0:(i===4||i===5)?2:1
  return val.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits})
}

function Settings({net,layouts,choose,ways,lanes,setLanes,profile,setProfile,mix,setMix,
  intensity,setIntensity,seed,setSeed,mode,setMode,outage,setOutage,
  emergency,setEmergency,corridor,setCorridor}) {
  const Icon = profiles[profile][1]
  const offline = !!window.tvaReplays || !!net
  return <section className="settings">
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
    {!offline && <>
      <label>Vehicle mix
        <span className="select"><CarFront/><select value={mix} onChange={e=>setMix(e.target.value)}>
          {Object.entries(mixes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select><ChevronDown/></span>
      </label>
      <div className="tuneRow">
        <label className="rangeField">
          <span>Demand intensity <strong>{intensity}%</strong></span>
          <input type="range" min="50" max="150" step="10" value={intensity}
            onChange={e=>setIntensity(Number(e.target.value))}/>
        </label>
        <label className="seedField">
          <span>Seed</span>
          <div className="seedBox">
            <input type="number" min="0" max="999999" value={seed}
              onChange={e=>setSeed(Math.max(0,Math.min(999999,Number(e.target.value)||0)))}/>
            <button type="button" title="Randomize seed" onClick={()=>setSeed(Math.floor(1+Math.random()*9999))}>
              <Shuffle/>
            </button>
          </div>
        </label>
      </div>
    </>}
    <div>Signal control
      <div className="segment">
        <button aria-pressed={!mode} onClick={()=>setMode(0)}><Activity/> Adaptive</button>
        <button aria-pressed={!!mode} onClick={()=>setMode(1)}><Timer/> Fixed-time</button>
      </div>
    </div>
    {!offline && <>
      <button role="switch" aria-checked={emergency} className="switch" onClick={()=>setEmergency(!emergency)}>
        <Siren/>Emergency priority <small>Ambulance &amp; fire</small><span/>
      </button>
      <button role="switch" aria-checked={corridor} className="switch" onClick={()=>setCorridor(!corridor)}>
        <Route/>Corridor green wave <small>Platoon sync</small><span/>
      </button>
    </>}
    {net?<span className="networkInfo">{net.map.roads.length} segments · {net.sites.length} signalized {net.sites.length===1?'junction':'junctions'}</span>:<button role="switch" aria-checked={outage} className="switch" onClick={()=>setOutage(!outage)}>
      <RadioTower/>Sensor outage <small>02:00–04:00</small><span/>
    </button>}
  </section>
}

function Phases({frame,ways,data,mode,tick,watch,showTurns,emergency,emgEvents}) {
  const [size,setSize]=useState(4)
  const crossings=React.useMemo(()=>{
    const groups=[[],[],[],[],[]]
    data?.forEach((pair,t)=>pair[mode].groups.forEach(g=>{
      if(g[4]===t && t<=596)groups[g[2]].push({t,arm:g[1]})
    }))
    return groups
  },[data,mode])
  const match=crossings[size].find(g=>g.t>tick) || crossings[size][0]
  const nextEmg=emgEvents.find(g=>g.t>tick) || emgEvents[0]
  const cross=frame?.phase==='walk',clear=frame?.phase==='clearance'
  const moving=frame?.groups.filter(g=>g[4]>=0).reduce((n,g)=>n+g[2],0)||0
  const fleet=frame?.fleet||{}
  const emgCount=(fleet.ambulance||0)+(fleet.fire||0)
  return <section className="status">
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
    <button className={'turnStatus'+(frame?.decision?.emergency?' emg':frame?.decision?.jump?' rush':frame?.decision?.corridor?' wave':'')}
      disabled={!frame} onClick={showTurns}>
      <span>{phaseSummary(frame)}</span><strong>Turn details ›</strong>
    </button>
    {frame && <div className="fleetBar" aria-label="Active vehicle mix">
      <span title="Two-wheelers"><b>{fleet.motorcycle||0}</b> 2W</span>
      <span title="Auto-rickshaws"><b>{fleet.auto||0}</b> Auto</span>
      <span title="Cars"><b>{fleet.car||0}</b> Car</span>
      <span title="Buses"><b>{fleet.bus||0}</b> Bus</span>
      {(emergency || emgCount>0) && <span className="emgPill" title="Emergency vehicles"><b>{emgCount}</b> Emg</span>}
    </div>}
    <div className="signal"><Footprints/>Pedestrians <small>{frame?.pedestrians??0} waiting{moving?' · '+moving+' crossing':''}</small>
      <span className={'lamp '+(cross?'Walk':clear?'Amber':'Wait')}>{cross?'Walk':clear?'Clear':'Wait'}</span>
    </div>
    <div className="watch">
      <span className="select"><select aria-label="Walking group" value={size} onChange={e=>setSize(Number(e.target.value))}>
        {['Solo walker','Pair','Trio','Family of 4'].map((label,i)=><option key={i} value={i+1}>{label}</option>)}
      </select><ChevronDown/></span>
      <button disabled={!match} onClick={()=>watch(match)}><Play/>{match||!data?'Watch crossing':'No crossing'}</button>
    </div>
    {emergency && <button className="emgWatch" disabled={!nextEmg} onClick={()=>watch(nextEmg, 0)}>
      <Siren/>{nextEmg?'Watch emergency ('+nextEmg.kind+' @ '+time(nextEmg.t)+')':'No emergency in run'}
    </button>}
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

function Clock(){
  const [now,setNow]=useState(new Date())
  useEffect(()=>{
    const id=setInterval(()=>setNow(new Date()),1000)
    return ()=>clearInterval(id)
  },[])
  return <time className="clock" dateTime={now.toISOString()}>{now.toISOString().slice(11,19)} <span>UTC</span></time>
}

function History({values}){
  const bars=Array.from({length:16},(_,i)=>{
    const slice=values.slice(Math.floor(i*values.length/16),Math.floor((i+1)*values.length/16))
    return slice.reduce((sum,v)=>sum+v,0)/Math.max(1,slice.length)
  })
  const floor=Math.min(...bars)*.92,span=Math.max(...bars)-floor||1
  return <svg className="history" viewBox="0 0 80 30" aria-hidden="true" preserveAspectRatio="none">
    {bars.map((v,i)=>{
      const h=2+27*(v-floor)/span
      return <rect key={i} x={5*i} y={30-h} width="3.25" height={h}/>
    })}
  </svg>
}

function indicators(net,emergency){
  if(!net)return emergency?allMetrics:allMetrics.slice(0,6)
  return allMetrics.slice(0,6).map((m,i)=>i===2?['Active vehicles','veh',CarFront]:m)
}

function Metrics({data,mode,tick,emergency,net,inspect}){
  const activeMetrics=indicators(net,emergency)
  const frames=data?.slice(Math.max(0,tick-90),tick+1)
  return <div className={'metrics'+(!net&&emergency?' seven':'')}>{activeMetrics.map(([label,unit,Icon],i)=>
    <button className="metric" key={label} onClick={()=>inspect(i)} disabled={!data} title={'Compare '+label.toLowerCase()}>
      <div className="metricLabel"><Icon/>{label}</div>
      <div className="value">{data?pretty(data[tick][mode].metrics[i],i):'—'}<small>{unit}</small>
        {frames && <History values={frames.map(pair=>pair[mode].metrics[i]??0)}/>}
      </div>
    </button>)}</div>
}

function save(data,settings,net){
  if(net){
    const rows=['scenario,second,plan,signals,avg_wait_s,avg_queue,vehicles,throughput_per_hour,est_fuel_l,co2_kg,arrived,left,through,right,'+net.lights.map(e=>'queue_'+e.tag).join(',')]
    data.forEach((pair,t)=>pair.forEach((f,m)=>rows.push([settings.profile,t,m?'fixed':'adaptive',f.signals.join(' '),...f.metrics.slice(0,6),f.passed,...f.turns,...Object.values(f.queues)].join(','))))
    return csv(rows,'tva-custom-'+settings.profile+'.csv')
  }
  const {profile,outage,ways,lanes,intensity,seed,mix,emergency,corridor}=settings
  const rows=['scenario,mix,intensity_pct,corridor,emergency,outage,seed,second,plan,phase,lead,permitted_routes,priority_jump,emergency_active,scheduled,link_states,avg_vehicle_wait_s,avg_queue_vehicles,avg_pedestrian_wait_s,throughput_veh_h,est_fuel_l,co2_kg,emergency_wait_s,passed,ways,lanes_per_direction,left,through,right,'+Object.keys(data[0][0].queues).map(k=>'queue_'+k).join(',')]
  data.forEach((pair,t)=>pair.forEach((r,i)=>rows.push([profile,mix,intensity,corridor,emergency,outage,seed,t,i?'fixed':'adaptive',r.phase,r.decision?r.axis:'',r.routes.join(' '),!!r.decision?.jump,r.decision?.emergency||'',r.decision?.scheduled||'',r.signals,r.metrics[0],r.metrics[1],r.metrics[2],r.metrics[3],r.metrics[4]??0,r.metrics[5]??0,r.metrics[6]??0,r.passed,ways,lanes,...r.turns,...Object.values(r.queues)].join(','))))
  csv(rows,'tva-'+ways+'x'+lanes+'-'+profile+(outage?'-outage':'')+(emergency?'-emg':'')+'.csv')
}
function csv(rows,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function Comparison({data,settings,net,initialMetric}){
  const {profile,outage,ways,lanes,intensity,seed,mix,emergency,corridor}=settings
  const [index,setIndex]=useState(initialMetric)
  const activeMetrics=indicators(net,emergency)
  const [a,b]=data.at(-1)
  const max=Math.max(1,...data.flatMap(pair=>pair.map(f=>f.metrics[index]??0)))
  return <>
    <div className="heading">
      <div><h1>Run <em>comparison</em></h1><p>{net?net.map.name+" · "+profiles[profile][0]+" · Browser model":<>{profiles[profile][0]} · {mixes[mix]} · {intensity}% demand · {ways}-way · {lanes} {lanes===1?'lane':'lanes'}/dir · Seed {seed}{corridor?' · Corridor wave':''}{emergency?' · Emergency priority':''}{outage?' · Sensor outage 02:00–04:00':''}</>}</p></div>
      <button className="primary" onClick={()=>save(data,settings,net)}><Download/>Export CSV</button>
    </div>
    <section className="table">
      <table><thead><tr><th>Performance</th><th>Adaptive</th><th>Fixed-time</th><th>Adaptive vs. fixed</th></tr></thead>
        <tbody>{activeMetrics.map(([name,unit,Icon],i)=>{
          const av=a.metrics[i]??0, bv=b.metrics[i]??0
          const diff=av-bv
          const percent=bv?diff/bv*100:null
          return <tr key={name}><td><Icon/>{name} <small>({unit})</small></td>
            <td>{pretty(av,i)}</td><td>{pretty(bv,i)}</td>
            <td className={!diff?'':(diff>0)===(i===3)?'better':'worse'}>{percent===null?'—':(percent>0?'+':'')+percent.toFixed(1)+'%'}</td></tr>
        })}</tbody>
      </table>
    </section>
    <section className="chart">
      <div className="chartHeader"><span className="select"><select aria-label="Metric" value={index} onChange={e=>setIndex(Number(e.target.value))}>
        {activeMetrics.map(([name,unit],i)=><option key={name} value={i}>{name} ({unit})</option>)}</select><ChevronDown/></span>
        <div><i/>Adaptive<i/>Fixed-time</div></div>
      <div className="chartBody">
        {[1,.75,.5,.25,0].map(v=><div className="gridline" style={{bottom:v*100+'%'}} key={v}><span>{(max*v).toFixed(index===3?0:(index===4||index===5)?2:1)}</span></div>)}
        <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-label={activeMetrics[index][0]+' over 10 minutes'}>
          {[1,0].map(m=><polyline key={m} points={data.map((pair,t)=>t+','+(200-200*(pair[m].metrics[index]??0)/max)).join(' ')}
            stroke={m?'#ae8019':'#2d2d2d'} strokeWidth="2.5" fill="none" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>)}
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
    <p>Pick 4–8 roads and 1–4 lanes per direction. Live SUMO runs also support vehicle mix, demand, emergency vehicles and coordinated signals. Roads are lettered clockwise from north. SUMO models non-lane-based mixed Indian traffic (two-wheelers, auto-rickshaws, cars, buses, and optional ambulances/fire trucks) using the sublane model.</p>
    <h3>Map Studio</h3>
    <p>Start from a layout or a blank map. Use Draw road to connect two points. In Select mode, click a road to change lanes or add a bend. Click a crossing to change the junction type. Save keeps a named copy in your browser. Export JSON for a portable copy. Choose Run in 3D to simulate the map here. Two roads make a continuous bend unless you add a light. Three or more arms get signals by default. Only explicit roundabouts use a circular route.</p>
    <p>Custom maps use a browser traffic model. Each junction admits one approach at a time, with a two-second amber and at least two seconds of all-red. Adaptive timing skips empty approaches and adjusts to queues. Fixed greens last 19 seconds after startup. Vehicle wait counts stopped time per admitted vehicle. Throughput counts completed trips. Standard layouts use SUMO and include walking groups.</p>
    <h3>Explore a run</h3>
    <p>Each scenario runs twice with the same arrivals. Playback begins at 01:55. Drag to orbit, scroll to zoom or select 3D view for an overhead plan. Use Watch crossing or Watch emergency to zoom to the next event.</p>
    <p>The adaptive controller checks vehicle order in each lane and scores compatible movements by the number and size of vehicles that can get through, their waiting time, and position. Emergency vehicles trigger rapid safe preemption after a 6 s minimum green and full amber/all-red clearance. Corridor green wave synchronizes arterial approaches with upstream 60 s signal platoons.</p>
    <p>Only a queue above 10 vehicles and at least 1.75 times the second-largest queue can take normal priority. Amber, all-red, occupied junctions and pedestrian clearance always come first.</p>
    <p>The outage removes the north sensor for two minutes (02:00–04:00). Adaptive control switches to preset timings at the next phase decision until sensor data recovers.</p>
    <h3>Reading the metrics</h3>
    <p>Wait is cumulative stopped time per vehicle admitted, pedestrian request, or emergency vehicle. Fuel (L) and CO₂ (kg) are estimated second-by-second from vehicle classes and idling vs. moving states. Trends show up to the last 90 seconds.</p>
  </dialog>
}

function App(){
  const [route,setRoute]=useState(location.hash)
  const [metric,setMetric]=useState(0)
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
  const [profile,setProfile]=useState('office'), [mix,setMix]=useState('balanced')
  const [intensity,setIntensity]=useState(100), [seed,setSeed]=useState(27)
  const [mode,setMode]=useState(0)
  const [outage,setOutage]=useState(false), [emergency,setEmergency]=useState(false), [corridor,setCorridor]=useState(false)
  const compare=route==='#comparison'
  const [playing,setPlaying]=useState(true), [speed,setSpeed]=useState(1)
  const [tick,setTick]=useState(115), clock=useRef(115)
  const [data,setData]=useState(null), [error,setError]=useState(''), [retry,setRetry]=useState(0)
  const [help,setHelp]=useState(false), [expanded,setExpanded]=useState(false)
  const runSettings={profile,outage,ways,lanes,intensity,seed,mix,emergency,corridor}
  const slot=useExpansion(expanded)
  function seek(t){clock.current=t;setTick(t)}
  useEffect(()=>{
    if(studio)return
    const controller=new AbortController()
    setError('');setData(null);setFocus(null);seek(115)
    const start=setTimeout(()=>Promise.resolve().then(()=>net?enrichFrames(simulate(net,profile)):loadRun(runSettings,controller.signal))
      .then(frames=>{if(!controller.signal.aborted)setData(frames)})
      .catch(e=>{if(e.name!=='AbortError' && !controller.signal.aborted)setError(e.message||'SUMO run failed.')}),200)
    return ()=>{clearTimeout(start);controller.abort()}
  },[profile,outage,retry,ways,lanes,intensity,seed,mix,emergency,corridor,studio,net])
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
  const emgEvents=React.useMemo(()=>emergencyEvents(data,mode),[data,mode])
  const frame=data?.[tick][mode]
  const nextJump=events.find(t=>t>tick)??events[0]
  return <>
    <Backdrop/>
    <header><div className="wrap">
      <div className="brand"><img width="106" height="30" src="/logo.svg" alt="TVA"/><span>Junction Lab</span></div>
      <nav>
        <button aria-current={!studio&&!compare?'page':undefined} onClick={()=>location.hash='simulation'}><LayoutDashboard/>Simulation</button>
        <button aria-current={compare?'page':undefined} disabled={!studio&&!data} onClick={()=>{setMetric(0);location.hash='comparison'}}><BarChart3/>Comparison</button>
        <button aria-current={studio?'page':undefined} onClick={()=>location.hash='maps'}><MapPinned/>Map Studio</button>
      </nav>
      {studio?<span className="connection">Local draft</span>:<span className={'connection '+(data?'ready':'')}>{net?'Browser model':data?(window.tvaReplays?'SUMO replay':'SUMO ready'):error?'Unavailable':window.tvaRanges?'Loading replay':'Computing runs'}</span>}
      <Clock/>
      <button title="About the simulation" className="help" onClick={()=>setHelp(true)}><Info/></button>
    </div></header>
    {studio?<MapStudio run={run} draftRef={draftRef}/>:<main className={compare&&data?'wrap comparison':'wrap dashboard'}>
      {compare && data?<Comparison initialMetric={Math.min(metric,indicators(net,emergency).length-1)} net={net} data={data} settings={runSettings}/>:<>
        <Metrics {...{data,mode,tick,emergency,net}} inspect={i=>{setMetric(i);location.hash='comparison'}}/>
        <div className="workspace">
        <section className="mapPanel">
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
          <div className="playerSlot" ref={slot}><section className="player">
            <MapView {...{net,ways,lanes,frame,clock,expanded,focus}} next={data?.[tick+1]?.[mode]} expand={()=>setExpanded(!expanded)}/>
            {frame?.decision?.emergency && <div className="alert emgAlert"><Siren/>Emergency preemption · Road {frame.decision.emergency}</div>}
            {!frame?.decision?.emergency && frame?.decision?.corridor && <div className="alert waveAlert"><Route/>Corridor green wave active</div>}
            {frame?.fallback && <div className="alert">Sensor fallback · Fixed timing</div>}
            {!data && <div className="loading"><div>{error?
              <>{error} <button onClick={()=>setRetry(retry+1)}>Retry</button></>:
              <><LoaderCircle/>{net?'Building the network…':window.tvaRanges?'Loading SUMO replay…':'Simulating both signal plans…'}</>}</div></div>}
            <div className="timeline">
              <button onClick={()=>{if(tick===600)seek(0);setPlaying(!playing)}} disabled={!data} title={playing?'Pause playback':'Play simulation'}>
                {playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
              <strong>{data?time(tick):'00:00'}</strong>
              <input type="range" min="0" max="600" aria-label="Simulation time" disabled={!data} value={data?tick:0}
                style={{'--seek':(data?tick/6:0)+'%'}} onChange={e=>{seek(Number(e.target.value));setPlaying(false)}}/>
              10:00
            </div>
            {!net && data && (events.length>0 || outage || emgEvents.length>0) && <div className="eventBar">
              <span>Jump to</span>
              {events.length>0 && <button onClick={()=>{seek(nextJump);setPlaying(true)}}><FastForward/>Priority jump · {time(nextJump)}</button>}
              {emgEvents.length>0 && <button className="emgJump" onClick={()=>{const ev=emgEvents.find(g=>g.t>tick)||emgEvents[0];seek(ev.t+1);setSpeed(1);setPlaying(true);setFocus({...ev})}}><Siren/>Emergency · {time((emgEvents.find(g=>g.t>tick)||emgEvents[0]).t)}</button>}
              {outage && <button onClick={()=>{seek(120);setPlaying(true)}}><RadioTower/>Outage · 02:00</button>}
            </div>}
          </section></div>
        </section>
          <aside>
            <Settings {...{net,layouts,choose,ways,lanes,setLanes,profile,setProfile,mix,setMix,intensity,setIntensity,seed,setSeed,mode,setMode,outage,setOutage,emergency,setEmergency,corridor,setCorridor}}/>
            {net?<CustomSignals net={net} frame={frame} focus={setFocus}/>:<Phases {...{frame,ways,data,mode,tick,emergency,emgEvents}} showTurns={()=>setDetails(true)} watch={(event,offset=2)=>{
              seek(event.t+offset);setSpeed(1);setPlaying(true);setFocus({...event})
              if(window.innerWidth<880)document.querySelector('.player')?.scrollIntoView({block:'center'})
            }}/>}
          </aside>
        </div>
        <footer>
          <span><Database/>{net?'Browser model':window.tvaReplays?'SUMO replay':'SUMO'} · {net?net.map.name:ways+'-way / '+lanes+' lanes per direction'}</span>
          <span><Waypoints/>Left-hand traffic</span>
          <span>{profiles[profile][0]} / {mode?'Fixed-time':'Adaptive'}{!net&&corridor?' · Green wave':''}</span>
        </footer>
      </>}
    </main>}
    {details && frame && <TurnDetails {...{frame,mode,ways,events,tick,seek,time}} close={()=>setDetails(false)}/>}
    {viewer && <Viewer settings={runSettings} mode={mode} close={()=>setViewer(false)}/>}
    {help && <Help close={()=>setHelp(false)}/>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
