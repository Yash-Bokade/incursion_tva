import React from 'react'
import LaneCount from './LaneCount'
import ScenarioArt from './ScenarioArt'
import {CarFront,Check,ChevronDown,RadioTower,RotateCcw,Route,Shuffle,Siren} from 'lucide-react'

function Option({icon:Icon,label,note,checked,change}){
  return <button className="option" role="switch" aria-label={label} aria-checked={checked} onClick={()=>change(!checked)}>
    <Icon/><span>{label}</span>{note&&<small>{note}</small>}<i><Check/></i>
  </button>
}

function RoadMark({ways,net}){
  if(net){
    const {nodes,roads}=net.map
    return <svg viewBox="-12 -12 984 624" className="roadMark" aria-hidden="true">
      {roads.map(([a,b],i)=><path key={i} d={'M'+nodes[a].slice(0,2)+'L'+nodes[b].slice(0,2)} strokeWidth="58"/>)}
    </svg>
  }
  return <svg viewBox="-15 -15 30 30" className="roadMark" aria-hidden="true">
    {Array.from({length:ways},(_,i)=><g key={i} transform={'rotate('+360*i/ways+')'}>
      <path d="M0 0V-13" strokeWidth="3.5"/>
    </g>)}
    <circle r="3.6" stroke="var(--rail)" strokeWidth="1.75" fill="var(--accent)"/>
  </svg>
}

function Timing({mode,setMode}){
  return <div className="timing" role="group" aria-label="Signal control" data-mode={mode}>
    {['Adaptive','Fixed-time'].map((name,i)=><button key={name} aria-pressed={mode===i} onClick={()=>setMode(i)}>
      <svg viewBox="0 0 28 18" aria-hidden="true">
        <path d={i?'M1 15V3h6v12h7V3h6v12h7':'M1 10h4l3-6 4 12 4-14 4 11 3-6 2 3h2'}/>
      </svg>
      {name}
    </button>)}
  </div>
}

export default function Settings({net,layouts,choose,ways,lanes,setLanes,profiles,profile,setProfile,mixes,mix,setMix,
  intensity,setIntensity,seed,setSeed,mode,setMode,outage,setOutage,emergency,setEmergency,corridor,setCorridor}){
  const defaults=intensity===100&&mix==='balanced'&&seed===27
  const reset=()=>{setIntensity(100);setMix('balanced');setSeed(27)}
  const hasSignals=!net||net.sites.length>0
  return <section className="settings">
    <div className="scenario">
      <ScenarioArt profile={profile}/>
      <h1>Simulation settings</h1>
      <label className="select">
        <select aria-label="Traffic scenario" value={profile} onChange={e=>setProfile(e.target.value)}>
          {Object.entries(profiles).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <span aria-hidden="true">{profiles[profile]}<ChevronDown/></span>
      </label>
    </div>
    <div className={net?'customLayout':'layoutRow'}>
      <label className="geometryField">Junction
        <span className="roadChoice">
          <RoadMark ways={ways} net={net}/>
          <select aria-label="Junction" value={net?'m'+layouts.indexOf(net.map):ways}
            onChange={e=>e.target.value.startsWith('m')?choose(layouts[+e.target.value.slice(1)]):choose(null,+e.target.value)}>
            <optgroup label="Standard junctions">
              {[4,5,6,7,8].map(n=><option key={n} value={n}>{n}-way</option>)}
            </optgroup>
            <optgroup label="Map Studio">
              {layouts.map((m,i)=><option key={i} value={'m'+i}>{m.name||'Untitled map'}</option>)}
            </optgroup>
          </select>
          <ChevronDown/>
        </span>
      </label>
      {!net&&<LaneCount {...{lanes,setLanes}}/>}
    </div>
    <div className="seedBox">
      <label htmlFor="seed" title="Reuse this number with the same settings to repeat vehicle arrivals">Vehicle seed</label>
      <input id="seed" type="number" min="0" max="999999" step="1" value={seed}
        onChange={e=>setSeed(Math.max(0,Math.min(999999,Math.trunc(Number(e.target.value)||0))))}/>
      <button type="button" title="Randomize seed" onClick={()=>setSeed((seed+1+Math.floor(Math.random()*999999))%1000000)}>
        <Shuffle/>Shuffle
      </button>
    </div>
    <details className="demand">
      <summary>
        <span className="demandGlyph" aria-hidden="true">
          {[50,80,100,120,150].map(n=><i key={n} data-active={intensity>=n}/>)}
        </span>
        Demand &amp; vehicle mix <small>{intensity}%</small><ChevronDown/>
      </summary>
      <label>Vehicle mix
        <span className="select"><CarFront/><select aria-label="Vehicle mix" value={mix} onChange={e=>setMix(e.target.value)}>
          {Object.entries(mixes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select><ChevronDown/></span>
      </label>
      <div className="tuneRow">
        <label className="rangeField"><span>Demand <output>{intensity}%</output></span>
          <input type="range" style={{'--percent':(intensity-50)+'%'}} aria-label="Demand intensity" aria-valuetext={intensity+'%'} min="50" max="150" step="10" value={intensity}
            onChange={e=>setIntensity(Number(e.target.value))}/>
        </label>
      </div>
      {!defaults&&<button className="resetDemand" onClick={reset}><RotateCcw/>Restore default demand</button>}
    </details>
    <h2>Signal control</h2>
    <Timing mode={mode} setMode={setMode}/>
    <div className="options">
      <Option icon={Siren} label="Emergency priority" checked={emergency} change={setEmergency}/>
      {emergency&&(!hasSignals||!!mode)&&<small className="modeNote">{!hasSignals?'Dispatches run without lights on this map.':'Fixed-time uses the same vehicles without preemption.'}</small>}
      <Option icon={Route} label="Corridor green wave" note="60 s cycle" checked={corridor} change={setCorridor}/>
      {!net?<Option icon={RadioTower} label="Sensor outage" note="02:00–04:00" checked={outage} change={setOutage}/>:
        <span className="networkInfo">{net.map.roads.length} segments · {net.sites.length} signalized {net.sites.length===1?'junction':'junctions'}</span>}
    </div>
  </section>
}
