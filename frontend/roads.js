// Screen coordinates in a 960 × 600 plan. Roads are bidirectional [from, to, lanes per side].
export const templates = [
  {name:'Diagonal five-way', nodes:[[430,300],[115,300],[430,64],[810,48],[838,300],[430,550]],
    roads:[[0,1,2],[0,2,2],[0,3,1],[0,4,2],[0,5,2]]},
  {name:'Four-arm roundabout', nodes:[[480,260,'roundabout'],[260,260],[480,40],[740,260],[480,560]],
    roads:[[0,1,2],[0,2,2],[0,3,2],[0,4,2]]},
  {name:'Skewed corridor',nodes:[[432,30],[444,110],[476,323],[505,515],[512,561],
    [318,166],[570,54],[385,351],[638,273],[402,534],[692,480]],
    roads:[[0,1,2],[1,2,2],[2,3,2],[3,4,2],[5,1,1],[1,6,1],[7,2,1],[2,8,1],[9,3,1],[3,10,1]]}
]
export const distance = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export const point = (a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
export function projection(p,a,b){
  const t=((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/distance(a,b)**2
  return point(a,b,Math.max(0,Math.min(1,t)))
}
export function snap(map,p){
  const node=map.nodes.find(a=>distance(a,p)<18)
  if(node)return node
  let best=p,limit=14
  for(const [i,j] of map.roads){
    const q=projection(p,map.nodes[i],map.nodes[j])
    if(distance(p,q)<limit){best=q;limit=distance(p,q)}
  }
  return best
}
export function validate({name,nodes,roads}){
  if(typeof name!=='string'||name.length>60||!Array.isArray(nodes)||nodes.length>160||
    !Array.isArray(roads)||roads.length>250)throw Error('Use a RASTA map with up to 160 points and 250 roads.')
  const valid=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max
  for(const n of nodes){
    if(!Array.isArray(n)||n.length>3||!valid(n[0],960)||!valid(n[1],600)||
       ![undefined,'signal','priority','roundabout'].includes(n[2]))throw Error('Invalid point.')
  }
  const seen=new Set()
  for(const r of roads){
    if(!Array.isArray(r)||r.length!==3||!r.every(Number.isInteger)||!nodes[r[0]]||!nodes[r[1]]||
      r[0]===r[1]||![1,2,3,4].includes(r[2]))throw Error('Invalid road.')
    const id=[r[0],r[1]].sort().join('-')
    if(seen.has(id))throw Error('Roads cannot overlap.')
    seen.add(id)
  }
  for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++)
    if(distance(nodes[i],nodes[j])<22)throw Error('Leave more space between points.')
  return {name,nodes,roads}
}

// Insert shared junctions wherever two segments cross or an endpoint lands on a road.
export function planarize(map){
  const {name,roads}=map,nodes=map.nodes.slice()
  validate(map)
  for(let i=0;i<roads.length;i++){
    const [u,v]=roads[i],a=nodes[u],b=nodes[v],dx=b[0]-a[0],dy=b[1]-a[1]
    for(const [x,y] of roads.slice(i+1)){
      const c=nodes[x],d=nodes[y],ex=d[0]-c[0],ey=d[1]-c[1]
      const det=dx*ey-dy*ex
      if(Math.abs(det)<1e-7)continue
      const t=((c[0]-a[0])*ey-(c[1]-a[1])*ex)/det
      const s=((c[0]-a[0])*dy-(c[1]-a[1])*dx)/det
      if(t<=0||t>=1||s<=0||s>=1)continue
      const p=point(a,b,t)
      if(!nodes.some(n=>distance(n,p)<.001))nodes.push(p)
      if(nodes.length>160)throw Error('Too many crossings.')
    }
  }
  const split=[]
  for(const [i,j,lanes] of roads){
    const a=nodes[i],b=nodes[j]
    const path=nodes.map((_,k)=>k).filter(k=>distance(nodes[k],projection(nodes[k],a,b))<.001)
      .sort((l,r)=>distance(nodes[l],a)-distance(nodes[r],a))
    for(let k=1;k<path.length;k++)split.push([path[k-1],path[k],lanes])
  }
  return validate({name,nodes,roads:split})
}

export function connect(map,a,b,lanes){
  const nodes=map.nodes.slice()
  function index(p){
    const k=nodes.findIndex(n=>distance(n,p)<.001)
    return k<0?nodes.push(p.slice(0,2))-1:k
  }
  const road=[index(a),index(b),lanes]
  return planarize({...map,nodes,roads:[...map.roads,road]})
}

export function remove(map,{node,road}){
  const roads=map.roads.filter(([a,b],k)=>k!==road&&a!==node&&b!==node)
  const used=new Set(roads.flatMap(([a,b])=>[a,b]))
  const nodes=map.nodes.filter((_,i)=>used.has(i))
  const id=i=>nodes.indexOf(map.nodes[i])
  return {...map,nodes,roads:roads.map(([a,b,l])=>[id(a),id(b),l])}
}
export const neighbors=(map,i)=>map.roads.filter(([a,b])=>a===i||b===i)
  .map(([a,b,l])=>[a===i?b:a,l])
export const radius=(map,i)=>Math.max(44,...neighbors(map,i).map(([,l])=>l*10+28))
export function junction(map,i){
  const degree=neighbors(map,i).length
  if(degree<2)return 'point'
  if(degree===2)return map.nodes[i][2]==='signal'?'signal':'point'
  return map.nodes[i][2]||'signal'
}

