const key=({profile,outage,ways,lanes})=>[profile,Number(outage),ways,lanes].join('-')
// A replay is valid only when every demand parameter matches its recording.
export function browserRun(settings){
  if(!window.tvaReplays)return false
  const {mix,intensity,seed,corridor,emergency}=settings
  // A directly opened Pages entry cannot fetch byte ranges from a sibling file.
  if(location.protocol==='file:'&&window.tvaRanges&&!emergency)return true
  return mix!=='balanced'||intensity!==100||seed!==27||corridor||
    (emergency&&(!window.tvaEmergency||key(settings)!=='office-0-4-3'))
}
function recording(settings){
  return settings.emergency?window.tvaEmergency:window.tvaReplays[key(settings)]
}
const blob=(packed,type)=>new Blob([Uint8Array.from(atob(packed), c => c.charCodeAt(0))],{type})

const EMISSION_RATE={motorcycle:[.14,.38,.32,.88],auto:[.24,.62,.56,1.45],car:[.35,1.15,.82,2.68],bus:[.95,3.4,2.5,8.9],ambulance:[.45,1.45,1.08,3.48],fire:[1.05,3.6,2.75,9.45]}

export function enrichFrames(frames){
  for(let mode=0;mode<2;mode++){
    // Only a backwards pass knows the next frame's corrected remaining time.
    for(let t=frames.length-2;t>=0;t--){
      const cur=frames[t][mode],next=frames[t+1][mode]
      if(cur.phase!=='network')cur.left=cur.phase===next.phase?next.left+1:1
    }
    let fuelMl=0, co2G=0
    for(let t=0;t<frames.length;t++){
      const current=frames[t][mode]

      if(!current.fleet){
        const fleet={motorcycle:0,auto:0,car:0,bus:0,ambulance:0,fire:0}
        for(const v of current.vehicles||[]) fleet[v[2]]=(fleet[v[2]]||0)+1
        current.fleet=fleet
      }
      if(current.metrics.length<6){
        const queued=current.stopped??Object.values(current.queues||{}).reduce((a,b)=>a+b,0)
        const totalVis=current.vehicles?.length||0
        const stoppedRatio=totalVis?Math.min(1,queued/totalVis):1
        for(const [kind,n] of Object.entries(current.fleet)){
          const [im,mm,ig,mg]=EMISSION_RATE[kind]||EMISSION_RATE.car
          fuelMl+=n*(im*stoppedRatio+mm*(1-stoppedRatio))
          co2G+=n*(ig*stoppedRatio+mg*(1-stoppedRatio))
        }
        current.metrics=[...current.metrics, Number((fuelMl/1000).toFixed(2)), Number((co2G/1000).toFixed(2)), current.emergencyWait??0]
      }
    }
  }
  return frames
}

// Priority can shorten a phase. Count down to the actual switch in the replay.
export async function loadRun(settings,signal){
  const frames=await readFrames(settings,signal)
  return enrichFrames(frames)
}
async function readFrames(settings, signal) {
  if (window.tvaReplays) {
    const id=key(settings)
    if(window.tvaRanges&&!recording(settings)){
      // The existing offline demo is also our static archive on GitHub Pages.
      const [first,last]=window.tvaRanges[id]
      const response=await fetch('./TVA%20Demo.html',{
        headers:{Range:'bytes='+first+'-'+last},signal
      })
      if(response.status===206)window.tvaReplays[id]=await response.json()
      else if(response.status===200){
        // Plain local servers may ignore Range, and Windows checkouts may use CRLF.
        const html=await response.text()
        const marker='<script>window.tvaReplays='
        const start=html.indexOf(marker)+marker.length
        window.tvaReplays=JSON.parse(html.slice(start,html.indexOf('</script>',start)))
      }else throw Error('Missing static replay')
    }
    const entry=recording(settings)
    if(!entry) throw Error('Scenario not bundled offline')
    const stream=blob(entry[0],'application/gzip').stream()
    return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).json()
  }
  const response = await fetch('/api/run?' + new URLSearchParams(settings), {signal})
  if (!response.ok) {
    let detail = ''
    try { detail = (await response.json()).detail || '' } catch {}
    if (!detail && response.status >= 500) detail = 'Backend server unreachable or failed on port 8027.'
    throw Error(detail || 'Simulation failed (' + response.status + ')')
  }
  return response.json()
}
export function saveSumo(settings,mode){
  const a=document.createElement('a')
  a.href=window.tvaReplays?URL.createObjectURL(blob(recording(settings)[mode+1],'application/zip')):
    '/api/sumo.zip?'+new URLSearchParams({...settings,mode})
  a.download='RASTA-'+key(settings)+(settings.emergency?'-emergency':'')+'-'+(mode?'fixed':'adaptive')+'.zip'
  a.click()
  if(window.tvaReplays)setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
export async function viewSumo(settings,mode){
  const response=await fetch('/api/view?'+new URLSearchParams({...settings,mode}),{
    method:'POST', headers:{'X-TVA-View':'open'}
  })
  if(!response.ok)throw Error((await response.json()).detail||'Cannot open SUMO GUI.')
}
