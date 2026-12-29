import test from 'node:test'
import assert from 'node:assert/strict'
import {connect,junction,templates} from '../frontend/roads.js'
import {network,simulate} from '../frontend/network.js'

const blank={name:'New map',nodes:[],roads:[]}
test('A pair of connected roads stays open, with optional lights and no island',()=>{
  const first=connect(blank,[30,120],[310,120],1)
  const bend=connect(first,[310,120],[490,390],2)
  assert.equal(junction(bend,1),'point')
  assert.equal(network(bend).lights.length,0)
  bend.nodes[1].push('signal')
  const net=network(bend)
  assert.equal(net.lights.length,2)
  assert.equal(net.nodes[1].ring,false)
  assert.ok(simulate(net,'weekend').at(-1)[0].passed>0)
})

test('Crossing two segments creates one four-arm signalized junction',()=>{
  const crossed=connect(connect(blank,[25,300],[920,300],3),[480,25],[480,570],2)
  const net=network(crossed)
  assert.equal(net.sites.length,1)
  assert.equal(net.lights.length,4)
  assert.deepEqual(net.lights.map(e=>e.lanes).sort(),[2,2,3,3])
})

test('Only an explicit roundabout creates an island',()=>{
  const ring=network(templates[1])
  assert.equal(ring.nodes.filter(n=>n.ring).length,1)
  assert.equal(ring.lights.length,0)
  assert.equal(network(templates[0]).nodes.filter(n=>n.ring).length,0)
})

test('Corridor uses independent signals, moving traffic, queues and amber clearance',()=>{
  const net=network(templates[2])
  assert.equal(net.sites.length,3)
  const frames=simulate(net,'office')
  assert.equal(frames.length,601)
  for(const mode of [0,1]){
    const run=frames.map(pair=>pair[mode])
    assert.ok(run.at(-1).passed>0)
    assert.ok(run.some(f=>Object.values(f.queues).some(q=>q>0)))
    for(const edge of net.lights){
      const phases=run.map(f=>f.signals[edge.light])
      assert.ok(phases.includes('green')&&phases.includes('red')&&phases.includes('amber'))
      assert.ok(!phases.some((s,t)=>s==='red'&&phases[t-1]==='green'))
    }
    for(const f of run){
      for(const n of net.sites)assert.ok(n.arms.filter(e=>f.signals[e.light]==='green').length<=1)
      assert.ok(f.vehicles.every(v=>v.slice(3).every(Number.isFinite)))
    }
  }
})
