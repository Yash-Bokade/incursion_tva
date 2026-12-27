const key=({profile,outage,ways,lanes})=>[profile,Number(outage),ways,lanes].join('-')
const blob=(packed,type)=>new Blob([Uint8Array.from(atob(packed), c => c.charCodeAt(0))],{type})

// Priority can shorten a phase. Count down to the actual switch in the replay.
export async function loadRun(settings,signal){
  const frames=await readFrames(settings,signal)
  for(let t=frames.length-2;t>=0;t--){
    for(let mode=0;mode<2;mode++){
      const current=frames[t][mode], next=frames[t+1][mode]
      current.left=current.phase===next.phase ? next.left+1 : 1
    }
  }
  return frames
}
async function readFrames(settings, signal) {
  if (window.tvaReplays) {
    const id=key(settings)
    if(window.tvaRanges&&!window.tvaReplays[id]){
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
    const stream=blob(window.tvaReplays[key(settings)][0],'application/gzip').stream()
    return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).json()
  }
  const response = await fetch('/api/run?' + new URLSearchParams(settings), {signal})
  if (!response.ok) throw Error('Simulation failed')
  return response.json()
}
export function saveSumo(settings,mode){
  const a=document.createElement('a')
  a.href=window.tvaReplays?URL.createObjectURL(blob(window.tvaReplays[key(settings)][mode+1],'application/zip')):
    '/api/sumo.zip?'+new URLSearchParams({...settings,mode})
  a.download='TVA-'+key(settings)+'-'+(mode?'fixed':'adaptive')+'.zip'
  a.click()
  if(window.tvaReplays)setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
export async function viewSumo(settings,mode){
  const response=await fetch('/api/view?'+new URLSearchParams({...settings,mode}),{
    method:'POST', headers:{'X-TVA-View':'open'}
  })
  if(!response.ok)throw Error((await response.json()).detail||'Cannot open SUMO GUI.')
}
