import {lengths} from './dispatch.js'

// Positions in the browser simulation are front bumpers, in metres.
const space=car=>lengths[car.trip.kind]+1.5
const widths={motorcycle:.8,auto:1.5,car:1.85,bus:2.6,ambulance:2.2,fire:2.55}

// When entering a link with a downstream junction, leave enough space to
// clear this one even if the receiving queue stops. Terminal roads drain freely.
export function exitClear(edge,lane,tail,inside,approach,arc){
  if(!approach){
    if(tail&&tail.s<space(tail))return false
  }else if(edge.b.edges.length===1){
    // A moving leader on a free exit keeps travelling during this turn.
    return !tail||tail.s+tail.speed*(arc.length/7)>=space(tail)
  }
  let free=tail?tail.s-space(tail):edge.length
  for(const car of inside||[]){
    if(car.trip.path[car.i+1]!==edge||car.trip.lanes[car.i+1]!==lane)continue
    if(!approach)return false
    free-=space(car)
  }
  return !approach||free>=Math.min(space(approach),edge.length)
}

function footprint(path,s,kind){
  const [x,z,angle]=path.pose(s)
  const dx=Math.sin(angle),dz=-Math.cos(angle),half=lengths[kind]/2
  return {x:x-dx*half,z:z-dz*half,dx,dz,half:half+.4,side:widths[kind]/2+.3}
}

// Project the two vehicle bodies onto each vehicle's forward and lateral axes.
function separated(a,b){
  const x=b.x-a.x,z=b.z-a.z
  const cos=Math.abs(a.dx*b.dx+a.dz*b.dz),sin=Math.abs(a.dx*b.dz-a.dz*b.dx)
  return Math.abs(x*a.dx+z*a.dz)>a.half+cos*b.half+sin*b.side||
    Math.abs(x*a.dz-z*a.dx)>a.side+cos*b.side+sin*b.half
}

export function pathClear(arc,kind,other){
  const lead=other.arc
  if(lead===arc)return other.s>=space(other)
  // All connectors advance at 7 m/s. Compare simultaneous positions, not
  // every point of one path against every point of the other. Sample between
  // half-second ticks and include the rear as each vehicle enters its exit.
  const until=Math.min(arc.length+lengths[kind],lead.length-other.s+lengths[other.trip.kind])
  for(let d=0;d<=until;d+=.5){
    const a=footprint(arc,d,kind),b=footprint(lead,other.s+d,other.trip.kind)
    if(!separated(a,b)&&!separated(b,a))return false
  }
  return true
}
