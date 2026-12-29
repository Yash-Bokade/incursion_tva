import React, {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {MapPinned, ArrowUpRight, ArrowRight, BarChart3, CarFront,
  ChartNoAxesCombined, ChevronDown, CircleHelp, Contrast, Clock3, Download, ExternalLink,
  Footprints, Fuel, Leaf, LoaderCircle, Play, Route, Siren, X, Database, Box,
  PanelLeftClose, PanelLeftOpen, SlidersHorizontal} from 'lucide-react'
import Playback,{time} from './Playback'
import Trends from './Trends'
import Queues from './Queues'
import Fleet,{Walkers} from './Fleet'
import Settings from './Settings'
import { browserRun, enrichFrames, loadRun, viewSumo, saveSumo } from './replay'
import TurnDetails from './TurnDetails'
import {emergencyEvents,exitInfo,phaseSummary,priorityEvents} from './turns'
import MapStudio,{readMaps} from './MapStudio'
import CustomSignals from './CustomSignals'
import {templates} from './roads'
import {network,radialNetwork,simulate} from './network'
import {useExpansion,useMotion} from './motion'
import Backdrop from './Backdrop'
import MapView from './Map'

import './edition.css'
import './style.css'
import './studio.css'
import './light.css'

const profiles={office:'Office rush',school:'School rush',market:'Market hours',weekend:'Weekend'}
const mixes = {
  balanced:'Balanced Indian mix',
  two_wheeler:'Two-wheeler surge',
  freight:'Heavy & bus corridor'
}
const allMetrics = [
  ['Avg. vehicle wait','s',Clock3],
  ['Avg. queue','veh',CarFront],
  ['Pedestrian wait','s',Footprints],
  ['Throughput','veh/h',ChartNoAxesCombined],
  ['Est. fuel used','L',Fuel],
  ['CO₂ emissions','kg',Leaf],
  ['Emergency wait','s',Siren]
]
const pretty=(val,i)=>{
  if(val===undefined||val===null) return '—'
  const digits=i===3?0:(i===4||i===5)?2:1
  return val.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits})
}

function Phases({frame,ways,data,mode,tick,watch,showTurns,emergency}) {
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
  const fleet=frame?.fleet||{}
  return <section className="status">
    <h2>Signal status
      {frame && <span className="countdown"><Clock3/>{frame.left}s</span>}
    </h2>
    <Queues rows={Array.from({length:ways},(_,i)=>{
      const tag=String.fromCharCode(65+i)
      const {light,label,allowed}=exitInfo(frame,tag,ways)
      return {tag,light,label,allowed,value:frame?.queues[tag]}
    })}/>
    <button className={'turnStatus'+(frame?.decision?.emergency?' emg':frame?.decision?.jump?' rush':frame?.decision?.corridor?' wave':'')}
      disabled={!frame} onClick={showTurns}>
      <span>{phaseSummary(frame)}</span><strong>Turn details <ArrowUpRight/></strong>
    </button>
    <Fleet fleet={fleet} emergency={emergency}/>
    <div className="pedestrian">
      <h2>Pedestrians
        <span className={'lamp '+(cross?'Walk':clear?'Amber':'Wait')}><Footprints/>{cross?'Walk':clear?'Clear':'Wait'}</span>
      </h2>
      <small>{frame?.pedestrians??0} waiting{moving?' · '+moving+' crossing':''}</small>
      <div className="watch">
        <label>
          <Walkers size={size}/>
          <select aria-label="Walking group" value={size} onChange={e=>setSize(Number(e.target.value))}>
            {['Solo walker','Pair','Trio','Family of 4'].map((label,i)=><option key={i} value={i+1}>{label}</option>)}
          </select>
          <ChevronDown/>
        </label>
        <button disabled={!match} onClick={()=>watch(match)}><Play fill="currentColor"/>{match||!data?'Watch crossing':'No crossing'}</button>
      </div>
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
    <dl className="runInfo">
      <div><dt>Junction</dt><dd>{settings.ways}-way</dd></div>
      <div><dt>Lanes / direction</dt><dd>{settings.lanes}</dd></div>
      <div><dt>Control</dt><dd>{mode?'Fixed-time':'Adaptive'}</dd></div>
      <div><dt>Scenario</dt><dd>{profiles[settings.profile]}</dd></div>
    </dl>
    <p>The native viewer replays the vehicle routes and recorded signals from 00:00. Walking groups appear in the dashboard only.</p>
    {!window.tvaReplays&&<button className="primary" disabled={busy} onClick={open}><ExternalLink/>Launch SUMO GUI</button>}
    {message&&<p role="status">{message}</p>}
    <p>To run on another desktop, extract the ZIP, open <strong>TVA.sumocfg</strong> in SUMO GUI and press Play.</p>
    <button className="primary download" onClick={()=>saveSumo(settings,mode)}><Download/>Download SUMO files</button>
  </dialog>
}

function History({values}){
  const id=React.useId()
  const step=Math.max(1,Math.ceil(values.length/46))
  const bars=[]
  for(let i=0;i<values.length;i+=step){
    const group=values.slice(i,i+step)
    bars.push(group.reduce((sum,v)=>sum+v,0)/group.length)
  }
  const floor=Math.min(...bars)*.95,span=Math.max(...bars)-floor||1
  const line=bars.map((v,i)=>[i*160/Math.max(1,bars.length-1),28-25*(v-floor)/span].join(',')).join(' ')
  return <svg className="history" viewBox="0 0 160 30" aria-hidden="true" preserveAspectRatio="none">
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="currentColor" stopOpacity=".26"/>
      <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
    </linearGradient></defs>
    {bars.length>1&&<polygon points={'0,30 '+line+' 160,30'} fill={'url(#'+id+')'}/>}
    <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
  </svg>
}

function indicators(net,emergency){
  if(!net)return emergency?allMetrics:allMetrics.slice(0,6)
  return allMetrics.slice(0,emergency?7:6).map((m,i)=>i===2?['Active vehicles','veh',CarFront]:m)
}

function Metrics({data,mode,tick,emergency,net,inspect}){
  const activeMetrics=indicators(net,emergency)
  const frames=data?.slice(Math.max(0,tick-90),tick+1)
  return <div className="metrics" aria-label="Live measurements">
    {activeMetrics.map(([label,unit,Icon],i)=>{
      const series=frames?.map(pair=>pair[mode].metrics[i]??0)
      const delta=series?series.at(-1)-series[0]:0
      return <button className="metric" key={label} onClick={()=>inspect(i)} disabled={!data} title={'Compare '+label.toLowerCase()}>
        <span className="metricLabel"><Icon/>{label}</span>
        <span className="value">{data?pretty(data[tick][mode].metrics[i],i):'—'}<small>{unit}</small></span>
        {i===0&&data&&tick>0&&<span className="change">{delta>0?'+':''}{delta.toFixed(1)} s in {Math.min(tick,90)} s</span>}
        {series&&<History values={series}/>}
      </button>
    })}
    {!emergency&&<button className="compareRun" disabled={!data} onClick={()=>inspect(0)}>Compare runs <ArrowUpRight/></button>}
  </div>
}

function save(data,settings,net){
  if(net){
    const rows=['scenario,mix,intensity_pct,corridor,emergency,seed,second,plan,signals,avg_wait_s,avg_queue,vehicles,throughput_per_hour,est_fuel_l,co2_kg,emergency_wait_s,arrived,left,through,right,'+net.lights.map(e=>'queue_'+e.tag).join(',')]
    data.forEach((pair,t)=>pair.forEach((f,m)=>rows.push([settings.profile,settings.mix,settings.intensity,settings.corridor,settings.emergency,settings.seed,t,m?'fixed':'adaptive',f.signals.join(' '),...f.metrics,f.passed,...f.turns,...Object.values(f.queues)].join(','))))
    return csv(rows,'rasta-custom-'+settings.profile+'.csv')
  }
  const {profile,outage,ways,lanes,intensity,seed,mix,emergency,corridor}=settings
  const rows=['scenario,mix,intensity_pct,corridor,emergency,outage,seed,second,plan,phase,lead,permitted_routes,priority_jump,emergency_active,scheduled,link_states,avg_vehicle_wait_s,avg_queue_vehicles,avg_pedestrian_wait_s,throughput_veh_h,est_fuel_l,co2_kg,emergency_wait_s,passed,ways,lanes_per_direction,left,through,right,'+Object.keys(data[0][0].queues).map(k=>'queue_'+k).join(',')]
  data.forEach((pair,t)=>pair.forEach((r,i)=>rows.push([profile,mix,intensity,corridor,emergency,outage,seed,t,i?'fixed':'adaptive',r.phase,r.decision?r.axis:'',r.routes.join(' '),!!r.decision?.jump,r.decision?.emergency||'',r.decision?.scheduled||'',r.signals,r.metrics[0],r.metrics[1],r.metrics[2],r.metrics[3],r.metrics[4]??0,r.metrics[5]??0,r.metrics[6]??0,r.passed,ways,lanes,...r.turns,...Object.values(r.queues)].join(','))))
  csv(rows,'rasta-'+ways+'x'+lanes+'-'+profile+(outage?'-outage':'')+(emergency?'-emg':'')+'.csv')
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
  return <>
    <div className="heading">
      <div>
        <div className="kicker">{net||browserRun(settings)?'Browser model':'SUMO'} / {net?net.map.name:ways+'-way · '+lanes+' lanes per direction'}</div>
        <h1>Run <em>comparison</em></h1>
        <p>{profiles[profile]} · {mixes[mix]} · {intensity}% demand · Seed {seed}{corridor?' · Green wave':''}{emergency?' · Emergency priority':''}{outage?' · Sensor outage 02:00–04:00':''}</p>
      </div>
      <button className="primary" onClick={()=>save(data,settings,net)}><Download/>Export CSV</button>
    </div>
    <div className="results">
      <Trends data={data} metrics={activeMetrics} index={index} select={setIndex} pretty={pretty}/>
      <section className="table">
        <h2>After 10 minutes</h2>
        <table aria-label="End of run comparison">
          <thead><tr><th>Metric</th><th>Adaptive</th><th>Fixed-time</th><th>Change</th></tr></thead>
          <tbody>{activeMetrics.map(([name,unit,Icon],i)=>{
            const av=a.metrics[i]??0,bv=b.metrics[i]??0
            const diff=av-bv,percent=bv?diff/bv*100:null
            const neutral=!diff||(net&&i===2)
            return <tr key={name} className={index===i?'selected':''}>
              <td><button onClick={()=>setIndex(i)} aria-pressed={index===i}><Icon/>{name}<small>{unit}</small></button></td>
              {[av,bv].map((val,plan)=><td key={plan} className="reading"
                style={{'--fraction':val/(Math.max(av,bv)||1)}}>{pretty(val,i)}</td>)}
              <td className={neutral?'':(diff>0)===(i===3)?'better':'worse'}>
                {percent===null?'—':(percent>0?'+':'')+percent.toFixed(1)+'%'}
              </td>
            </tr>
          })}</tbody>
        </table>
      </section>
    </div>
    <p className="reportNote">Change compares adaptive control with fixed timing. Both plans use the same scheduled arrivals. Results apply to this simulation only.</p>
  </>
}

function Help({close}){
  const dialog=useRef()
  useEffect(()=>{dialog.current.showModal()},[])
  return <dialog ref={dialog} onClose={close}>
    <h2>About RASTA <button onClick={close} aria-label="Close"><X/></button></h2>
    <p>Pick a traffic scenario by clicking the scenario name. Choose 4–8 roads and 1–4 lanes per direction. Use − and + to change lanes. Turn on Emergency priority under Simulation settings. Choose a time below the map to follow a responder. Switch to Fixed-time to see the same dispatches without priority. Roads are lettered clockwise from north. SUMO models non-lane-based mixed Indian traffic (two-wheelers, auto-rickshaws, cars, buses, and optional ambulances/fire trucks) using the sublane model.</p>
    <h3>Map Studio</h3>
    <p>Start from a layout or a blank map. Use Draw road to connect two points. In Select mode, click a road to change lanes or add a bend. Click a crossing to change the junction type. Save keeps a named copy in your browser. Export JSON for a portable copy. Choose Run in 3D to simulate the map here. Two roads make a continuous bend unless you add a light. Three or more arms get signals by default. Only explicit roundabouts use a circular route.</p>
    <p>Custom maps and settings without a matching recording use the browser model. It serves one approach per junction at a time, with amber and all-red clearance. Use the live backend for SUMO with any standard junction settings. Adaptive timing skips empty approaches and adjusts to queues. Fixed greens last 19 seconds after startup. Vehicle wait counts stopped time per admitted vehicle. Throughput counts completed trips. Standard layouts include walking groups.</p>
    <h3>Explore a run</h3>
    <p>Each scenario runs twice with the same arrivals. Standard playback begins at 01:55. Emergency priority opens at the first dispatch. Drag to orbit, scroll to zoom or select Top view for an overhead plan. Use the half-shaded circle in the header for the app theme. The moon or sun on the map changes street lighting separately. Space pauses playback and the arrow keys jump five seconds when the page has focus. Use Watch crossing for a close-up of a walking group.</p>
    <p>The adaptive controller checks vehicle order in each lane and scores compatible movements by the number and size of vehicles that can get through, their waiting time, and position. Emergency vehicles trigger rapid safe preemption after a 6 s minimum green and full amber/all-red clearance. Corridor green wave synchronizes arterial approaches with upstream 60 s signal platoons.</p>
    <p>Only a queue above 10 vehicles and at least 1.75 times the second-largest queue can take normal priority. Amber, all-red, occupied junctions and pedestrian clearance always come first.</p>
    <p>The outage removes the north sensor for two minutes (02:00–04:00). Adaptive control switches to preset timings at the next phase decision until sensor data recovers.</p>
    <h3>Reading the metrics</h3>
    <p>Wait is cumulative stopped time per vehicle admitted, pedestrian request, or emergency vehicle. Fuel (L) and CO₂ (kg) are estimated second-by-second from vehicle classes and idling vs. moving states. Trends show up to the last 90 seconds. Select a reading to compare both plans. The bars under each pair of values show their sizes relative to each other.</p>
  </dialog>
}

// A shared emergency link opens at the first visible dispatch, paused for inspection.
const emergencyDemo=new URLSearchParams(location.search).get('emergency')==='1'
function App(){
  const preview=useRef(emergencyDemo)
  const [collapsed,setCollapsed]=useState(false)
  const [night,setNight]=useState(false)
  const [theme,setTheme]=useState(document.documentElement.dataset.theme)
  const switchLabel=theme==='light'?'Switch to dark theme':'Switch to light theme'
  React.useLayoutEffect(()=>{
    document.documentElement.dataset.theme=theme
    document.querySelector('meta[name="theme-color"]').content=theme==='light'?'#faf8f1':'#101115'
  },[theme])
  function switchTheme(){
    const next=theme==='light'?'dark':'light'
    setTheme(next)
    try{localStorage.setItem('rasta.theme',next)}catch{/* Storage can be disabled for local files. */}
  }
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
      window.scrollTo(0,0)
    }
    window.addEventListener('hashchange',navigate)
    return ()=>window.removeEventListener('hashchange',navigate)
  },[studio])
  const [details,setDetails]=useState(false)
  const [focus,setFocus]=useState(null)
  const [ways,setWays]=useState(4), [lanes,setLanes]=useState(3), [viewer,setViewer]=useState(false)
  const [profile,setProfile]=useState('office'), [mix,setMix]=useState('balanced')
  const [intensity,setIntensity]=useState(100), [seed,setSeed]=useState(()=>{
    const value=new URLSearchParams(location.search).get('seed')
    return /^[0-9]{1,6}$/.test(value)?Number(value):27
  })
  useEffect(()=>{
    const url=new URL(location.href)
    if(seed===27)url.searchParams.delete('seed')
    else url.searchParams.set('seed',String(seed))
    if(location.protocol!=='file:'&&url.href!==location.href)history.replaceState(history.state,'',url)
  },[seed])
  const [mode,setMode]=useState(0)
  const [outage,setOutage]=useState(false), [emergency,setEmergency]=useState(emergencyDemo), [corridor,setCorridor]=useState(false)
  const compare=route==='#comparison'
  const [playing,setPlaying]=useState(!emergencyDemo), [speed,setSpeed]=useState(1)
  const [tick,setTick]=useState(115), clock=useRef(115)
  const [data,setData]=useState(null), [error,setError]=useState(''), [retry,setRetry]=useState(0)
  const [help,setHelp]=useState(false), [expanded,setExpanded]=useState(false)
  const runSettings={profile,outage:!net&&outage,ways,lanes,intensity,seed,mix,emergency,corridor}
  const modeled=!!net||browserRun(runSettings)
  const engine=modeled?'Browser model':window.tvaReplays?'SUMO replay':'Live SUMO'
  const slot=useExpansion(expanded)
  function toggleEmergency(enabled){
    preview.current=enabled
    if(enabled)setSpeed(1)
    setEmergency(enabled)
  }
  function seek(t){clock.current=t;setTick(t)}
  useEffect(()=>{
    if(studio)return
    const controller=new AbortController()
    setError('');setData(null);setFocus(null);seek(115)
    const start=setTimeout(()=>Promise.resolve().then(()=>modeled?enrichFrames(simulate(net||radialNetwork(ways,lanes),profile,runSettings)):loadRun(runSettings,controller.signal))
      .then(frames=>{
        if(controller.signal.aborted)return
        setData(frames)
        if(preview.current){
          preview.current=false
          const first=emergencyEvents(frames,mode)[0]
          if(first){
            seek(first.t);setFocus(first)
            if(window.innerWidth<=900)slot.current?.scrollIntoView({block:'center'})
          }
        }
      })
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
  const inspecting=compare&&!!data
  const mobileSettings=()=>document.getElementById('controls')?.scrollIntoView({block:'start'})
  return <>
    <Backdrop/>
    <header>
      <div className="brand"><img width="79" height="24" src="/logo.svg" alt="RASTA"/></div>
      <nav aria-label="Workspace">
        <button aria-current={!studio&&!compare?'page':undefined} onClick={()=>location.hash='simulation'}><Box/>Simulation</button>
        <button aria-current={compare?'page':undefined} disabled={!studio&&!data} onClick={()=>{setMetric(0);location.hash='comparison'}}><BarChart3/>Comparison</button>
        <button aria-current={studio?'page':undefined} onClick={()=>location.hash='maps'}><MapPinned/>Map Studio</button>
      </nav>
      <div className="utilities">
        {studio?<span className="connection"><MapPinned/>Local draft</span>:<>
          <span className={'connection '+(data?'ready':'')}><Database/>{data?engine:error?'Unavailable':modeled?'Simulating':window.tvaRanges?'Loading replay':'Computing runs'}</span>
          {!modeled&&<button className="sumoBtn secondary" disabled={!data} onClick={()=>setViewer(true)}>View in SUMO<ArrowUpRight/></button>}
        </>}
        <button className="help themeSwitch" title={switchLabel} aria-label={switchLabel}
          onClick={switchTheme}><Contrast/></button>
        <button aria-label="About the simulation" title="About the simulation" className="help" onClick={()=>setHelp(true)}><CircleHelp/></button>
      </div>
    </header>
    {studio?<MapStudio run={run} draftRef={draftRef}/>:<main className={inspecting?'comparison wrap':'dashboard'+(collapsed?' collapsed':'')}>
      {inspecting?<Comparison initialMetric={Math.min(metric,indicators(net,emergency).length-1)} net={net} data={data} settings={runSettings}/>:<>
        <aside id="controls">
          <button className="collapse" onClick={()=>setCollapsed(true)} title="Hide controls" aria-label="Hide controls"><PanelLeftClose/></button>
          <Settings {...{profiles,mixes,net,layouts,choose,ways,lanes,setLanes,profile,setProfile,mix,setMix,intensity,setIntensity,seed,setSeed,mode,setMode,outage,setOutage,emergency,setEmergency:toggleEmergency,corridor,setCorridor}}/>
          {net?<CustomSignals net={net} frame={frame} focus={setFocus}/>:<Phases {...{frame,ways,data,mode,tick,emergency}} showTurns={()=>setDetails(true)} watch={event=>{
            seek(event.t+2);setSpeed(1);setPlaying(true);setFocus({...event})
            if(window.innerWidth<900)document.querySelector('.player')?.scrollIntoView({block:'center'})
          }}/>}
          <button className="backToMap" onClick={()=>document.querySelector('.player')?.scrollIntoView({block:'start'})}>Back to simulation <ArrowRight/></button>
        </aside>
        <section className="playerSlot" ref={slot} aria-label="Junction simulation"><div className="player">
          <MapView {...{net,ways,lanes,frame,clock,expanded,focus,night,setNight}} next={data?.[tick+1]?.[mode]} expand={()=>setExpanded(!expanded)}>
            {collapsed&&!expanded&&<button className="openRail" aria-label="Show controls" title="Show controls" onClick={()=>setCollapsed(false)}><PanelLeftOpen/></button>}
            {!expanded&&<button className="mobileSettings" onClick={mobileSettings}><SlidersHorizontal/>Settings</button>}
            {frame?.decision?.emergency && <div className="alert emgAlert"><Siren/>Emergency priority · Road {frame.decision.emergency}</div>}
            {!frame?.decision?.emergency && frame?.decision?.corridor && <div className="alert waveAlert"><Route/>Corridor green wave active</div>}
            {frame?.fallback && !frame?.decision?.emergency && <div className="alert">Sensor fallback · Fixed timing</div>}
          </MapView>
          {!data && <div className="loading"><div>{error?
            <>{error} <button onClick={()=>setRetry(retry+1)}>Retry</button></>:
            <><LoaderCircle/>{modeled?'Building the network…':window.tvaRanges?'Loading SUMO replay…':'Simulating both signal plans…'}</>}</div></div>}
          <Playback {...{frame,tick,playing,setPlaying,speed,setSpeed,seek,setFocus,emergency}}
            showThrough={!!net||ways%2===0} events={mode||net?[]:events} outage={runSettings.outage} dispatches={emgEvents}/>
        </div></section>
        <Metrics {...{data,mode,tick,emergency,net}} inspect={i=>{setMetric(i);location.hash='comparison'}}/>
      </>}
    </main>}
    {details && frame && <TurnDetails {...{frame,mode,ways,events,tick,seek,time}} close={()=>setDetails(false)}/>}
    {viewer && <Viewer settings={runSettings} mode={mode} close={()=>setViewer(false)}/>}
    {help && <Help close={()=>setHelp(false)}/>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
