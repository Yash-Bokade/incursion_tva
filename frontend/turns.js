export const arms = ways => 'ABCDEFGH'.slice(0,ways).split('')

export function exitInfo(frame, arm, ways) {
  const exits = [[],[],[]]
  const allowed = []
  for (let offset=1;offset<ways;offset++) {
    const dest = String.fromCharCode(65 + (arm.charCodeAt(0)-65+offset) % ways)
    if (!frame?.routes?.includes(arm+dest)) continue
    const group = 2*offset < ways ? 0 : 2*offset === ways ? 1 : 2
    exits[group].push(dest)
    allowed.push(dest)
  }
  const light = allowed.length ? frame.phase : 'red'
  const label = allowed.length === ways-1 ? 'All' : allowed.join(' ')
  return {exits, allowed, light, label}
}

export function priorityEvents(data) {
  if (!data) return []
  return data.flatMap(([f],t)=> f.phase==='green' && f.decision?.jump &&
    data[t-1]?.[0].phase!=='green' ? [t] : [])
}

export function phaseSummary(frame) {
  if (!frame) return 'Loading signal plan'
  if (frame.phase==='walk') return 'Pedestrian crossing'
  if (frame.phase==='clearance') return 'Pedestrian clearance'
  if (frame.phase==='all-red') return 'All roads stopped'
  if (frame.phase==='amber') return 'Clearing junction'
  if (frame.decision?.jump) return frame.axis+' gets priority over '+frame.decision.scheduled
  const n = new Set(frame.routes.map(r=>r[0])).size
  return n===1 ? 'Road '+frame.axis+' only' : n+' roads with green'
}


