// Exact geometry for both rendering and the browser traffic model.
// Distances in metres. Positive z points south, as in the map editor.
import {dispatchTrips, lengths, responder, vehicleClass, walkingRequests} from './dispatch.js'
import {junction} from './roads.js'
import {pathClear,exitClear} from './clearance.js'

const tau=2*Math.PI
export const laneWidth=3.5
export const heading=(dx,dz)=>Math.atan2(dx,-dz)
export const offset=(p,dx,dz,along,side=0)=>[p[0]+dx*along+dz*side,p[1]+dz*along-dx*side]
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function network(map){
  const xs=map.nodes.map(n=>n[0]),zs=map.nodes.map(n=>n[1])
  const cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2
  const nodes=map.nodes.map(([x,z],i)=>({
    i,p:[(x-cx)*.4,(z-cz)*.4],kind:junction(map,i),arms:[],edges:[],cut:0
  }))
  const edges=[],lights=[],sites=[]
  for(const [u,v,lanes] of map.roads){
    for(const [a,b] of [[nodes[u],nodes[v]],[nodes[v],nodes[u]]]){
      const len=dist(a.p,b.p),dx=(b.p[0]-a.p[0])/len,dz=(b.p[1]-a.p[1])/len
      const edge={a,b,len,dx,dz,lanes,id:edges.length,w:lanes*laneWidth,angle:heading(dx,dz)}
      a.edges.push(edge);b.arms.push(edge);edges.push(edge)
    }
  }
  for(const n of nodes){
    if(n.arms.length<2)continue
    const width=Math.max(...n.arms.map(e=>e.w))
    n.ring=n.kind==='roundabout'
    n.cut=n.ring?width+14:n.kind==='point'?width+1:width+5
    n.arms.sort((a,b)=>(a.angle+3*Math.PI)%tau-(b.angle+3*Math.PI)%tau)
    for(const e of n.arms){
      // Keep the stop line beyond the neighbouring road at a skew crossing.
      let cut=n.cut
      if(!n.ring&&n.kind!=='point')for(const other of n.arms){
        const dot=e.dx*other.dx+e.dz*other.dz
        if(e===other||dot<0)continue
        cut=Math.max(cut,Math.min(42,(other.w+dot*e.w)/Math.sqrt(Math.max(.01,1-dot*dot))+4))
      }
      e.end=Math.min(cut,e.len*(e.a.arms.length===1?.72:.39))
    }
    if(n.ring)n.cut=Math.min(n.cut,...n.arms.map(e=>e.end))
    if(n.kind!=='signal')continue
    n.site=sites.length
    sites.push(n)
    n.arms.forEach((e,i)=>{
      e.tag=(n.site+1)+String.fromCharCode(65+i)
      e.light=lights.length
      e.pos=offset(n.p,e.dx,e.dz,-e.end,e.w*.65)
      lights.push(e)
    })
  }
  for(const e of edges){
    e.end??=0
    e.start=e.a.arms.find(r=>r.a===e.b)?.end||0
    e.length=e.len-e.start-e.end
    e.at=(s,lane)=>offset(e.a.p,e.dx,e.dz,s+e.start,(lane+.5)*laneWidth)
  }
  const halfX=Math.max(...nodes.map(n=>Math.abs(n.p[0])))+15
  const halfZ=Math.max(...nodes.map(n=>Math.abs(n.p[1])))+15
  return {map,nodes,edges,sites,lights,halfX,halfZ,extent:Math.max(180,Math.hypot(halfX,halfZ)*2.65)}
}

// A turn connects two lane centres. Only an explicitly marked island gets a circular path.
function connector(e,lane,next,outLane){
  const a=e.at(e.length,lane),b=next.at(0,outLane),n=e.b
  const points=[a]
  if(n.ring){
    const from=Math.atan2(-e.dz,-e.dx),to=Math.atan2(next.dz,next.dx)
    const sweep=(to-from+tau)%tau
    const count=Math.max(4,Math.ceil(sweep*9))
    for(let i=0;i<=count;i++){
      const angle=from+sweep*i/count
      points.push(offset(n.p,Math.cos(angle),Math.sin(angle),Math.max(2,n.cut-5)))
    }
  }else{
    const lead=Math.min(e.end,next.start)*.66
    const c=offset(a,e.dx,e.dz,lead),d=offset(b,next.dx,next.dz,-lead)
    for(let i=1;i<12;i++){
      const t=i/12,s=1-t
      points.push([0,1].map(k=>a[k]*s**3+3*c[k]*s*s*t+3*d[k]*s*t*t+b[k]*t**3))
    }
  }
  points.push(b)
  const lengths=points.slice(1).map((p,i)=>dist(p,points[i]))
  const length=lengths.reduce((a,b)=>a+b,0)
  return {length,pose(distance){
    if(distance>=length)return [...next.at(distance-length,outLane),next.angle]
    for(let i=0;i<lengths.length;i++){
      const len=lengths[i]
      if(distance>len||len<.0001){distance-=len;continue}
      const [x,z]=points[i],dx=points[i+1][0]-x,dz=points[i+1][1]-z
      return [x+distance*dx/len,z+distance*dz/len,heading(dx,dz)]
    }
    return [...b,next.angle]
  }}
}

function random(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
// Use the standard street renderer for advanced settings without a cached SUMO run.
export function radialNetwork(ways,lanes){
  const map={nodes:[[0,0]],roads:[]}
  const stop=lanes*laneWidth/Math.tan(Math.PI/ways)+4
  for(let i=0;i<ways;i++){
    const a=tau*i/ways
    map.nodes.push([200*Math.sin(a),-200*Math.cos(a)])
    map.roads.push([0,i+1,lanes])
  }
  const net=network(map)
  net.radial=true
  net.clearance=Math.max(14,lanes*7)
  const center=net.nodes[0]
  const [ox,oz]=center.p
  for(const n of net.nodes){n.p[0]-=ox;n.p[1]-=oz}
  center.arms.sort((a,b)=>a.a.i-b.a.i)
  net.lights=center.arms
  center.arms.forEach((e,i)=>{
    e.light=i;e.tag=String.fromCharCode(65+i);e.end=stop
    e.length=e.len-stop
    const reverse=center.edges.find(x=>x.b===e.a)
    reverse.start=stop;reverse.length=e.length
  })
  return net
}

function arrivals(net,profile,{seed=27,intensity=100,mix='balanced',emergency,corridor}){
  const rand=random(seed),sources=[]
  // Handle disconnected drawings independently. A closed loop needs an internal source.
  const seen=new Set()
  for(const node of net.nodes){
    if(seen.has(node)||!node.edges.length)continue
    const group=[],todo=[node]
    while(todo.length){
      const n=todo.pop()
      if(seen.has(n))continue
      group.push(n);seen.add(n)
      for(const e of n.edges)todo.push(e.b)
    }
    const ends=group.filter(n=>n.edges.length===1)
    sources.push(...(ends.length?ends.flatMap(n=>n.edges):group[0].edges))
  }
  if(net.radial)sources.sort((a,b)=>a.light-b.light)
  const trips=[],rate={office:.105,school:.09,market:.13,weekend:.05}[profile]
  for(let t=0;t<600;t++){
    sources.forEach((start,k)=>{
      const weight=profile==='office'&&k===0?1.85:profile==='school'&&t<180?1.6:1
      const arterial=k===0||k===(sources.length%2?1:sources.length/2)
      const wave=corridor&&arterial?(t%60<24?1.65:.56):1
      if(rand()>rate*weight*wave*(intensity/100)*Math.min(1,10/sources.length))return
      const path=[start],visited=new Set([start.a])
      for(let j=0;j<32;j++){
        const e=path.at(-1)
        if(visited.has(e.b))break
        visited.add(e.b)
        const exits=e.b.edges.filter(x=>x.b!==e.a)
        if(!exits.length)break
        const through=exits.find(x=>e.dx*x.dx+e.dz*x.dz>.92)
        path.push(through&&rand()<.48?through:exits[Math.floor(rand()*exits.length)])
      }
      const lanes=path.map((e,i)=>{
        const to=path[i+1]
        const cross=to?e.dx*to.dz-e.dz*to.dx:0
        return Math.abs(cross)<.3?Math.floor(rand()*e.lanes):cross<0?e.lanes-1:0
      })
      // Align lanes after the draws so the seed still produces the same trips.
      // On a corridor, line up early for the next turn. At the last crossing
      // continue into the matching exit lane instead of weaving across traffic.
      for(let i=path.length-3;i>=0;i--){
        const e=path[i],to=path[i+1]
        if(e.dx*to.dx+e.dz*to.dz>.95)lanes[i]=Math.min(lanes[i+1],e.lanes-1)
      }
      if(path.length>1)lanes[lanes.length-1]=Math.min(lanes.at(-2),path.at(-1).lanes-1)
      const kind=vehicleClass(mix,rand()*100)
      trips.push({id:trips.length+1,t,path,lanes,kind})
    })
  }
  if(emergency){
    trips.push(...dispatchTrips(sources))
    trips.sort((a,b)=>a.t-b.t||a.id-b.id)
  }
  return trips
}

function run(net,trips,fixed,options,walkers){
  const states=net.sites.map((n,i)=>({index:i%n.arms.length,until:10+i%5,phase:'green',started:0,jump:false}))
  const queues=net.edges.map(()=>0)
  const lanes=net.edges.map(e=>Array.from({length:e.lanes},()=>[]))
  const frames=[],turns=[0,0,0],routes=new Map(),inside=new Map()
  let next=0,passed=0,wait=0,queueSum=0,admitted=0
  const cars=[],pending=[]
  let emgWait=0,emgCount=0,walkDelay=0,walkCount=0,sinceWalk=0
  let groups=[],waiting=0
  const fault=t=>!fixed&&options.outage&&t>=120&&t<240
  function light(e){
    if(e.light==null)return 'free'
    const s=states[e.b.site]
    return (s.phase==='green'||s.phase==='amber')&&e.b.arms[s.index]===e?s.phase:'red'
  }
  function switchPhase(n,t){
    const s=states[n.site],arms=n.arms
    const preset=fixed||fault(t)
    const response=!preset&&cars.find(c=>responder(c.trip.kind)&&!c.arc&&c.e.b===n&&c.trip.path[c.i+1])
    const urgent=response?arms.indexOf(response.e):-1
    const clearance=net.radial||options.emergency?3:2
    if(s.phase==='green'){
      if(urgent===s.index){
        s.emergency=arms[urgent].tag
        // A short extension lets a responder already on green clear the stop line.
        s.until=Math.max(s.until,Math.min(s.started+42,t+3))
      }
      const interrupt=urgent>=0&&urgent!==s.index&&t-s.started>=6
      if(!interrupt&&t<s.until)return
      s.phase='amber';s.until=t+clearance;s.emergency=null;s.wave=false
      return
    }
    if(t<s.until)return
    if(s.phase==='amber'){s.phase='red';s.until=t+clearance;return}
    if(s.phase==='walk'){s.phase='clearance';s.until=t+net.clearance;return}
    if(inside.has(n)){s.until=t+1;return}
    // A dispatch cannot interrupt a walk or its clearance interval.
    if(net.radial&&s.phase==='red'&&waiting&&
      (t-groups[0][0]>=75||(urgent<0&&(sinceWalk>=3||waiting>=10)))){
      s.phase='walk';s.until=t+5;sinceWalk=0
      return
    }
    const demand=arms.map(e=>queues[e.id])
    const order=demand.map((_,i)=>i).sort((a,b)=>demand[b]-demand[a])
    const lead=order[0],regular=s.resume??((s.index+1)%arms.length)
    s.scheduled=arms[regular].tag
    s.jump=!preset&&urgent<0&&!s.jump&&lead!==s.index&&lead!==regular&&demand[lead]>10&&demand[lead]>=1.75*demand[order[1]]
    s.index=urgent>=0?urgent:s.jump?lead:regular
    s.resume=s.index!==regular?regular:null
    if(!preset&&urgent<0&&!s.jump&&demand.some(Boolean)){
      while(!demand[s.index])s.index=(s.index+1)%arms.length
    }
    s.emergency=urgent>=0?arms[urgent].tag:null
    s.wave=!!options.corridor&&!preset&&t%60<28&&(s.index===0||s.index===(arms.length%2?1:arms.length/2))
    s.phase='green';s.started=t;sinceWalk++
    const green=Math.min(28,8+2*demand[s.index])
    s.until=t+(preset?19:urgent>=0?Math.min(42,green+8):green+(s.wave?6:0))
  }
  const clear=(e,lane,approach,arc)=>exitClear(e,lane,lanes[e.id][lane].at(-1),inside.get(e.a),approach,arc)
  const maxSpeed=10
  for(let step=0;step<=1200;step++){
    const t=step/2
    queues.fill(0)
    for(const c of cars)if(!c.arc&&c.speed<.5)queues[c.e.id]++
    if(Number.isInteger(t)){
      if(walkers.has(t)){
        const request=walkers.get(t)
        groups.push([...request]);walkCount+=request[2];waiting+=request[2]
      }
      for(const n of net.sites)switchPhase(n,t)
      if(net.radial){
        if(states[0].phase==='walk'){
          for(const g of groups)if(g[4]<0)g[4]=t
          waiting=0
        }
        groups=groups.filter(g=>g[4]<0||t-g[4]<net.clearance)
        walkDelay+=waiting
      }
      while(next<trips.length&&trips[next].t<=t)pending.push(trips[next++])
      // Reserve the next available space for delayed dispatches, even at peak demand.
      for(let i=0;i<pending.length;){
        const trip=pending[i],e=trip.path[0]
        const priority=responder(trip.kind)
        let lane=trip.lanes[0]
        // Use the shortest available lane without changing the shared trip plan.
        if(priority){
          lane=lanes[e.id].reduce((best,line,k)=>
            clear(e,k)&&(!clear(e,best)||line.length<lanes[e.id][best].length)?k:best,0)
        }
        if(cars.length>=(priority?243:240)||!clear(e,lane)){
          if(priority){i++;continue}
          pending.splice(i,1);continue
        }
        pending.splice(i,1)
        const car={trip,i:0,e,lane,s:0,speed:5}
        cars.push(car);lanes[e.id][lane].push(car);admitted++
        if(priority)emgCount++
      }
      const vehicles=cars.map(c=>{
        const [x,z,angle]=c.arc?c.arc.pose(c.s):[...c.e.at(c.s,c.lane),c.e.angle]
        return [c.trip.id,c.trip.path[0].tag||'',c.trip.kind,x,-z,angle*180/Math.PI]
      })
      const queued=queues.reduce((a,b)=>a+b,0)
      queueSum+=queued
      const signals=net.lights.map(light)
      const counts=Object.fromEntries(net.lights.map(e=>[e.tag,queues[e.id]]))
      const active=states.find(s=>s.emergency)
      const frame={vehicles,signals,stopped:queued,turns:[...turns],passed,phase:'network',routes:[],
        groups:[],queues:counts,emergencyWait:emgWait/Math.max(1,emgCount),fallback:fault(t),
        sites:states.map(s=>({phase:s.phase,left:s.until-t,index:s.index,jump:s.jump,emergency:s.emergency})),
        decision:active?{emergency:active.emergency}:null,
        metrics:[wait/Math.max(1,admitted),queueSum/(t+1),cars.length,passed*3600/Math.max(1,t)]}
      if(net.radial){
        const s=states[0],axis=net.lights[s.index].tag
        const open=s.phase==='green'||s.phase==='amber'
        Object.assign(frame,{phase:s.phase==='red'?'all-red':s.phase,axis,left:s.until-t,
          routes:open?net.lights.filter(e=>e.tag!==axis).map(e=>axis+e.tag):[],
          signals:signals.map(color=>color[0]).join(''),pedestrians:waiting,groups:groups.map(g=>[...g]),
          decision:open?{emergency:s.emergency,corridor:s.wave,jump:s.jump,scheduled:s.scheduled,queues:counts}:null})
        frame.metrics[2]=walkDelay/Math.max(1,walkCount)
      }
      frames.push(frame)
    }
    // Advance existing turns first, so admission checks see every vehicle
    // at the same instant regardless of its position in the cars array.
    for(const c of cars){
      if(!c.arc)continue
      c.s+=3.5
      if(c.s<c.arc.length)continue
      const e=c.e,n=e.b,dest=c.trip.path[c.i+1],out=c.trip.lanes[c.i+1]
      const active=inside.get(n)
      active.delete(c)
      if(!active.size)inside.delete(n)
      if(n.arms.length>2){
        const cross=e.dx*dest.dz-e.dz*dest.dx
        turns[Math.abs(cross)<.35?1:cross<0?0:2]++
      }
      c.i++;c.s=0;c.e=dest;c.lane=out;c.arc=null;c.speed=6;c.exited=step
      lanes[dest.id][out].push(c)
    }
    for(let k=cars.length-1;k>=0;k--){
      const c=cars[k]
      if(c.arc||c.exited===step)continue
      const {trip,e,lane}=c,n=e.b
      const dest=trip.path[c.i+1],out=trip.lanes[c.i+1]
      const line=lanes[e.id][lane],leader=line[line.indexOf(c)-1]
      let go=!dest||e.light==null||light(e)==='green'
      let arc
      if(!leader&&dest&&go&&e.length-c.s<=maxSpeed*.5+.001){
        const key=[e.id,lane,dest.id,out].join('.')
        if(!routes.has(key))routes.set(key,connector(e,lane,dest,out))
        arc=routes.get(key)
        go=clear(dest,out,c,arc)
        for(const other of inside.get(n)||[]){
          if(!pathClear(arc,trip.kind,other)){go=false;break}
        }
      }
      const room=Math.max(0,leader?leader.s-c.s-lengths[leader.trip.kind]-1.5:go?Infinity:e.length-c.s)
      c.speed=Math.min(maxSpeed,c.speed+1.5,room*2,Math.sqrt(6*room))
      c.s+=c.speed*.5
      if(c.speed<.5){wait+=.5;if(responder(trip.kind))emgWait+=.5}
      if(leader||!go||c.s<e.length-.001)continue
      line.shift()
      if(!dest){cars.splice(k,1);passed++;continue}
      c.arc=arc;c.s=0
      if(!inside.has(n))inside.set(n,new Set())
      inside.get(n).add(c)
    }
  }
  return frames
}

export function simulate(net,profile,options={}){
  const trips=arrivals(net,profile,options)
  const walkers=net.radial?walkingRequests(net.lights.length,profile,random((options.seed??27)+7001)):new Map()
  const a=run(net,trips,false,options,walkers),b=run(net,trips,true,options,walkers)
  return a.map((frame,i)=>[frame,b[i]])
}
