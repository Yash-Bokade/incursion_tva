import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {network,radialNetwork,simulate} from '../frontend/network.js'
import {templates} from '../frontend/roads.js'
import {emergencyEvents} from '../frontend/turns.js'
import {browserRun,enrichFrames,loadRun} from '../frontend/replay.js'
import {vehicleClass} from '../frontend/dispatch.js'

const defaults={profile:'office',ways:4,lanes:3,seed:27,intensity:100,mix:'balanced',outage:false,emergency:true}
const types=['ambulance','fire','ambulance']

test('Pages selects the matching SUMO emergency replay and rejects stale settings',async t=>{
  const recording=JSON.parse(readFileSync(new URL('../scripts/emergency.json',import.meta.url)))
  t.after(()=>{delete global.window;delete global.location})
  global.window={tvaReplays:{},tvaRanges:{},tvaEmergency:recording}
  global.location={protocol:'https:'}
  assert.equal(browserRun(defaults),false)
  assert.equal(browserRun({...defaults,emergency:false,outage:true}),false)
  for(const variant of [{ways:5},{lanes:2},{profile:'school'},{outage:true},{seed:31},{intensity:110},{mix:'freight'},{corridor:true}]){
    assert.equal(browserRun({...defaults,...variant}),true)
  }
  const frames=await loadRun(defaults)
  assert.equal(frames.length,601)
  for(const m of [0,1]){
    assert.deepEqual(emergencyEvents(frames,m).map(e=>e.kind),types)
    assert.equal(frames.some(pair=>pair[m].decision?.emergency),!m)
    assert.ok(recording[m+1].startsWith('UEsD'))
  }
  assert.ok(frames.at(-1)[0].metrics[6]<frames.at(-1)[1].metrics[6])
  global.window={}
  assert.equal(browserRun({...defaults,ways:7,corridor:true}),false)
})

test('Browser responders get priority in adaptive mode only, including on custom maps',()=>{
  for(const net of [radialNetwork(5,3),network(templates[0]),network(templates[2])]){
    const frames=enrichFrames(simulate(net,'office',{emergency:true,corridor:true}))
    for(const m of [0,1]){
      const events=emergencyEvents(frames,m)
      assert.deepEqual(events.map(e=>e.kind),types)
      assert.ok(events.every(e=>Number.isFinite(e.x)&&Number.isFinite(e.z)))
      assert.equal(frames.some(pair=>pair[m].decision?.emergency),!m)
      assert.equal(frames.at(-1)[m].metrics[6],frames.at(-1)[m].emergencyWait)
      for(const n of net.sites){
        const phases=frames.map(pair=>pair[m].sites[n.site].phase)
        for(let i=1;i<phases.length-5;i++)if(phases[i]==='amber'&&phases[i-1]==='green'){
          assert.deepEqual(phases.slice(i,i+6),['amber','amber','amber','red','red','red'])
        }
      }
      if(net.radial)for(const pair of frames){
        if(['walk','clearance'].includes(pair[m].phase))assert.deepEqual(pair[m].routes,[])
      }
    }
  }
})

test('Unsignalized maps admit dispatches without reporting a green phase',()=>{
  const frames=simulate(network(templates[1]),'office',{emergency:true})
  assert.deepEqual(emergencyEvents(frames).map(e=>e.kind),types)
  assert.ok(frames.every(([frame])=>!frame.decision))
})

test('Fleet percentages, seed, demand and green wave affect the browser model',()=>{
  const expected={balanced:[34,18,42,6],two_wheeler:[55,22,19,4],freight:[22,16,42,20]}
  for(const [mix,weights] of Object.entries(expected)){
    const fleet=Array.from({length:100},(_,i)=>vehicleClass(mix,i))
    assert.deepEqual(['motorcycle','auto','car','bus'].map(kind=>fleet.filter(k=>k===kind).length),weights)
  }
  const run=options=>simulate(radialNetwork(4,2),'weekend',options)
  const base=run({seed:8})
  assert.equal(emergencyEvents(base).length,0)
  assert.deepEqual(base[100],run({seed:8})[100])
  assert.notDeepEqual(base[100],run({seed:19})[100])
  assert.ok(run({intensity:150})[60][0].vehicles.length>run({intensity:50})[60][0].vehicles.length)
  assert.ok(run({corridor:true}).some(([frame])=>frame.decision?.corridor))
})
