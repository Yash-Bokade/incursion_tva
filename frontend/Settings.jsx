import React from 'react'
import ScenarioArt from './ScenarioArt'
import {Activity,CarFront,ChevronDown,RadioTower,RotateCcw,Route,Shuffle,Siren,SlidersHorizontal,Timer} from 'lucide-react'

function Switch({icon:Icon,label,note,checked,change}){
  return <button className="switch" role="switch" aria-label={label} aria-checked={checked} onClick={()=>change(!checked)}>
    <Icon/><span>{label}</span>{note&&<small>{note}</small>}<i/>
  </button>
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
      <label>Junction
        <span className="select"><select aria-label="Junction" value={net?'m'+layouts.indexOf(net.map):ways}
          onChange={e=>e.target.value.startsWith('m')?choose(layouts[+e.target.value.slice(1)]):choose(null,+e.target.value)}>
          <optgroup label="Standard junctions">
            {[4,5,6,7,8].map(n=><option key={n} value={n}>{n}-way</option>)}
          </optgroup>
          <optgroup label="Map Studio">
            {layouts.map((m,i)=><option key={i} value={'m'+i}>{m.name||'Untitled map'}</option>)}
          </optgroup>
        </select><ChevronDown/></span>
      </label>
      {!net&&<div className="laneField">Lanes per direction
        <div className="lanePicker" role="group" aria-label="Lanes per direction">
          {[1,2,3,4].map(n=><button key={n} aria-pressed={lanes===n} onClick={()=>setLanes(n)}>{n}</button>)}
        </div>
      </div>}
    </div>
    <details className="demand">
      <summary><SlidersHorizontal/>Demand &amp; vehicle mix <small>{intensity}%</small><ChevronDown/></summary>
      <label>Vehicle mix
        <span className="select"><CarFront/><select aria-label="Vehicle mix" value={mix} onChange={e=>setMix(e.target.value)}>
          {Object.entries(mixes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select><ChevronDown/></span>
      </label>
      <div className="tuneRow">
        <label className="rangeField">
          <span>Demand <strong>{intensity}%</strong></span>
          <input type="range" aria-label="Demand intensity" min="50" max="150" step="10" value={intensity}
            onChange={e=>setIntensity(Number(e.target.value))}/>
        </label>
        <label className="seedField">
          <span>Seed</span>
          <div className="seedBox">
            <input type="number" min="0" max="999999" value={seed}
              onChange={e=>setSeed(Math.max(0,Math.min(999999,Math.trunc(Number(e.target.value)||0))))}/>
            <button type="button" title="Randomize seed" onClick={()=>setSeed(Math.floor(1+Math.random()*9999))}>
              <Shuffle/>
            </button>
          </div>
        </label>
      </div>
      {!defaults&&<button className="resetDemand" onClick={reset}><RotateCcw/>Restore default demand</button>}
    </details>
    <h2>Signal control</h2>
    <div className="segment" role="group" aria-label="Signal control">
      <button aria-pressed={!mode} onClick={()=>setMode(0)}><Activity/>Adaptive</button>
      <button aria-pressed={!!mode} onClick={()=>setMode(1)}><Timer/>Fixed-time</button>
    </div>
    <div className="switches">
      <Switch icon={Siren} label="Emergency priority" checked={emergency} change={setEmergency}/>
      {emergency&&(!hasSignals||!!mode)&&<small className="modeNote">{!hasSignals?'Dispatches run without lights on this map.':'Fixed-time uses the same vehicles without preemption.'}</small>}
      <Switch icon={Route} label="Corridor green wave" note="60 s cycle" checked={corridor} change={setCorridor}/>
      {!net?<Switch icon={RadioTower} label="Sensor outage" note="02:00–04:00" checked={outage} change={setOutage}/>:
        <span className="networkInfo">{net.map.roads.length} segments · {net.sites.length} signalized {net.sites.length===1?'junction':'junctions'}</span>}
    </div>
  </section>
}
