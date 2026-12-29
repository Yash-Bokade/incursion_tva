// The arrival times and vehicle weights mirror backend/demand.py.
export const dispatches=[[132,1,'ambulance'],[278,2,'fire'],[438,0,'ambulance']]
export const responder=kind=>kind==='ambulance'||kind==='fire'
export const description=kind=>kind==='fire'?'Fire engine':'Ambulance'
export const lengths={car:4.3,motorcycle:2.1,auto:2.9,bus:10.5,ambulance:5.6,fire:8.8}

const mixWeights={balanced:[34,52,94],two_wheeler:[55,77,96],freight:[22,38,80]}
export function vehicleClass(mix,r){
  const [bike,auto,car]=mixWeights[mix]
  return r<bike?'motorcycle':r<auto?'auto':r<car?'car':'bus'
}

// Prefer an approach that leads to a light. Go as straight as possible through it.
export function dispatchTrips(sources){
  const signalRoads=sources.filter(e=>e.b.kind==='signal')
  const pool=signalRoads.length?signalRoads:sources
  if(!pool.length)return []
  return dispatches.map(([t,arm,kind],index)=>{
    const path=[pool[arm%pool.length]]
    const visited=new Set([path[0].a])
    while(!visited.has(path.at(-1).b)){
      const e=path.at(-1)
      visited.add(e.b)
      const options=e.b.edges.filter(x=>x.b!==e.a)
      if(!options.length)break
      options.sort((a,b)=>e.dx*(b.dx-a.dx)+e.dz*(b.dz-a.dz))
      path.push(options[0])
    }
    return {id:-index-1,t,path,lanes:path.map(()=>0),kind}
  })
}

// Generate walking requests once per seed so both controllers see identical groups.
export function walkingRequests(ways,profile,rng){
  const rate={office:160,school:520,market:300,weekend:200}[profile]
  const groups=new Map()
  for(let t=0;t<600;t++){
    if(rng()<rate/3600){
      const r=rng()
      groups.set(t,[t,Math.floor(rng()*ways),r<.45?1:r<.71?2:r<.87?3:4,rng()<.5?1:-1,-1])
    }
  }
  return groups
}
