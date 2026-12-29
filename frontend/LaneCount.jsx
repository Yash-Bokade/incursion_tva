import React from 'react'
import {Minus,Plus} from 'lucide-react'

export default function LaneCount({lanes,setLanes,label="Lanes per direction"}){
  return <div className="geometryField">
    {label}
    <div className="laneCount" role="group" aria-label="Lanes per direction">
      <button aria-label="Remove lane" disabled={lanes===1} onClick={()=>setLanes(lanes-1)}><Minus/></button>
      <output aria-live="polite" aria-label="Lane count">{lanes}</output>
      <button aria-label="Add lane" disabled={lanes===4} onClick={()=>setLanes(lanes+1)}><Plus/></button>
    </div>
  </div>
}
