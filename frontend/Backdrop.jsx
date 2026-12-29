import React from 'react'

// A print of four interchange ramps. Keep it as text so it uses the UI's typeface.
function interchange(){
  const rows=[]
  const ink=' .:!+*%#@'
  for(let j=-47;j<48;j++){
    let row=''
    for(let i=-98;i<99;i++){
      const x=i*.61,y=j
      const u=Math.abs(.94*x+.34*y),v=Math.abs(.94*y-.34*x)
      const loop=Math.abs(Math.hypot(u-17,v-17)-13)
      const arc=Math.abs(Math.hypot(u-41,v-41)-34)
      const d=Math.min(Math.abs(u-2.7),Math.abs(v-2.7),loop,arc)
      const density=Math.max(0,1-d/2.45)
      const hash=Math.sin(i*71+j*143)*.5+.5
      row+=ink[Math.round(density*(5+hash*3))]
    }
    rows.push(row)
  }
  return rows.join('\n')
}

const print=interchange()
export default React.memo(function Backdrop(){
  return <div className="backdrop" aria-hidden="true"><pre>{print}</pre><pre>{print}</pre></div>
})
