import React,{useRef,useEffect} from 'react'
import {X,FastForward,CornerUpLeft,CornerUpRight,ArrowUp} from 'lucide-react'
import {arms,exitInfo,phaseSummary} from './turns'

function reason(frame,mode){
  if(!frame.decision) return 'All vehicle signals are red. The controller will check demand again before releasing traffic.'
  if(mode) return 'Fixed timing serves each road in order. Switching to Adaptive enables shared greens and emergency preemption.'
  const {jump,scheduled,queues,emergency,corridor}=frame.decision
  if(!Object.keys(queues).length) return 'A sensor reading was missing or inconsistent. This phase follows the fixed plan.'
  if(emergency) return 'An emergency vehicle was detected on Road '+emergency+'. Adaptive control safely clears the junction and grants immediate priority to Road '+emergency+'.'
  const [a,b]=Object.values(queues).sort((a,b)=>b-a)
  if(jump) return 'Road '+frame.axis+' had '+a+' waiting versus '+b+' on the next busiest road. It moved ahead of '+scheduled+'. The normal order resumes after this priority phase.'
  if(corridor) return 'Road '+frame.axis+' is synchronized with the upstream corridor green wave, extending arterial green time within safe bounds while sharing compatible exits.'
  return 'Road '+frame.axis+' leads this phase in the normal rotation. Other roads can use the listed exits at the same time if their routes are compatible.'
}

export default function TurnDetails({frame,mode,ways,events,tick,seek,close,time}){
  const dialog=useRef()
  useEffect(()=>{dialog.current.showModal()},[])
  const next=events.find(t=>t>tick)??events[0]
  const decision=frame.decision
  const color=frame.phase==='amber'?'amber':'green'
  return <dialog className="routesDialog" ref={dialog} onClose={close}>
    <h2>Turn permissions · {time(tick)} <button onClick={close} aria-label="Close turn permissions"><X/></button></h2>
    <h3>{phaseSummary(frame)}</h3>
    <p>{reason(frame,mode)}</p>
    <div className="turnGrid">
      <table>
        <thead><tr><th>Road</th><th>Waiting</th><th><CornerUpLeft/>Left</th>
          {ways%2===0 && <th><ArrowUp/>Ahead</th>}<th><CornerUpRight/>Right</th></tr></thead>
        <tbody>{arms(ways).map(arm=>{
          const {exits,light}=exitInfo(frame,arm,ways)
          return <tr key={arm}>
            <td><b data-light={light}>{arm}</b></td>
            <td>{decision?.queues[arm]??frame.queues[arm]}</td>
            {exits.map((dests,i)=>i===1 && ways%2 ? null :
              <td key={i}>{dests.length ? <span className={color}>{dests.join(' · ')}</span> : '—'}</td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
    <small>{decision && Object.keys(decision.queues).length?'Counts at phase selection. ':'Current queues. '}
      {frame.phase==='amber'?'Amber routes are clearing. ':''}Letters are exits. A dash means no permission.</small>
    {!mode&&<>
      <p>A road can jump the queue with more than 10 stopped vehicles and at least 1.75 times the second-largest queue. No consecutive jumps.</p>
      {events.length ? <button className="primary jump" onClick={()=>next===tick?close():seek(next)}>
        <FastForward/> {next===tick?'View on map':next<tick?'First priority':'Next priority'} · {time(next)}
      </button> : <p className="noJumps">No priority jumps in this run.</p>}
    </>}
  </dialog>
}

