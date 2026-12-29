import test from 'node:test'
import assert from 'node:assert/strict'
import {exitClear,pathClear} from '../frontend/clearance.js'
import {radialNetwork,simulate} from '../frontend/network.js'

const east={length:40,pose:s=>[s,0,Math.PI/2]}
const south=x=>({length:40,pose:s=>[x,s-20,Math.PI]})
const vehicle=(arc,s,kind='car')=>({arc,s,trip:{kind}})

test('A turn yields only when the two vehicles occupy the crossing together',()=>{
  const cross=south(20)
  assert.equal(pathClear(cross,'car',vehicle(east,0)),false)
  // Both vehicles have yet to reach the crossing, but the first will be gone.
  assert.equal(pathClear(cross,'car',vehicle(east,12)),true)
  assert.equal(pathClear(cross,'car',vehicle(east,32)),true)
  assert.equal(pathClear(cross,'car',vehicle(east,10,'bus')),false)
})

test('Parallel traffic flows and following traffic respects vehicle length',()=>{
  const adjacent={length:40,pose:s=>[s,3.5,Math.PI/2]}
  assert.equal(pathClear(adjacent,'bus',vehicle(east,0,'bus')),true)
  assert.equal(pathClear(east,'car',vehicle(east,7)),true)
  assert.equal(pathClear(east,'car',vehicle(east,7,'bus')),false)
})

test('A blocked receiving lane or a committed vehicle can stop entry',()=>{
  const road={length:40,b:{edges:[{},{}]}}
  const lead=vehicle(null,8)
  const incoming=vehicle(null,0)
  assert.equal(exitClear(road,0,lead,[],incoming),false)
  const exit={length:40,b:{edges:[{}]}}
  assert.equal(exitClear(exit,0,{...lead,s:1,speed:0},[],incoming,east),false)
  assert.equal(exitClear(exit,0,{...lead,s:1,speed:7},[],incoming,east),true)
  lead.s=15
  assert.equal(exitClear(road,0,lead,[],incoming),true)
  const turning={i:0,trip:{path:[null,road],lanes:[0,0],kind:'bus'}}
  assert.equal(exitClear(road,0,lead,[turning],incoming),false)
  assert.equal(exitClear(road,1,lead,[turning],incoming),true)
})

test('Seeded straight traffic keeps its lane and clears green stop lines',()=>{
  for(const seed of [0,42,123,999999]){
    const net=radialNetwork(4,3)
    const frames=simulate(net,'office',{seed})
    for(const mode of [0,1]){
      const startingLane=new Map()
      let held=0,near=0,straight=0
      for(let t=0;t<600;t++){
        const frame=frames[t][mode],next=frames[t+1][mode]
        const after=new Map(next.vehicles.map(v=>[v[0],v]))
        for(const [id,arm,,x,y] of frame.vehicles){
          const e=net.lights[arm.charCodeAt(0)-65]
          const lane=x*e.dz+y*e.dx,progress=x*e.dx-y*e.dz
          if(progress< -e.end-1)startingLane.set(id,lane)
          if(progress>e.end+1&&startingLane.has(id)&&Math.abs(lane)<e.w){
            assert.ok(Math.abs(startingLane.get(id)-lane)<.001)
            startingLane.delete(id)
            straight++
          }
          if(frame.phase!=='green'||frame.axis!==arm||Math.abs(progress+e.end+2.5)>2.501)continue
          const v=after.get(id)
          if(!v)continue
          near++
          if(Math.hypot(x-v[3],y-v[4])<.01)held++
        }
      }
      assert.ok(straight>30)
      // Allow genuine queues and turn conflicts. Previously most samples were stationary.
      assert.ok(held<near*.2, `seed ${seed}, plan ${mode}: ${held}/${near} stopped on green`)
    }
  }
})
