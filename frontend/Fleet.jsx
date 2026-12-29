import React from 'react'

// Consistent side profiles keep all five counts legible in a narrow sidebar.
const wheel=(x,y=18,r=3)=><circle cx={x} cy={y} r={r}/>
const icons={
  motorcycle:<>{wheel(7,17,4)}{wheel(25,17,4)}
    <path d="M7 17l7-7 4 7H7m10 0 5-8H12L9 7H4m21 10L20 4h-4m6 4h4l-1-2h-4"/>
  </>,
  auto:<>{wheel(7)}{wheel(24)}
    <path d="M3 18H2V8l2-4h15l6 10h3l2 4h-3M10 18h11M3 8h17M12 4v14M2 13h10m6 0h5"/>
  </>,
  car:<>{wheel(7)}{wheel(25)}
    <path d="M4 18H2v-7l4-1 5-5h9l5 6 5 2v5h-2m-18 0h12M7 11h18M16 5v6"/>
  </>,
  bus:<>{wheel(7)}{wheel(25)}
    <path d="M4 18H2V4h26l2 9v5h-2m-18 0h12M2 12h27M8 4v8M15 4v8m7-8v14"/>
  </>,
  responder:<>{wheel(7)}{wheel(25)}
    <path d="M4 18H2V5h17v13h-9m9-10h6l5 6v4h-2m-9 0h3m-3-5h10M10 8v6m-3-3h6m2-9h3"/>
  </>
}
export default function Fleet({fleet,emergency}){
  const classes=[['motorcycle','Two-wheelers'],['auto','Auto-rickshaws'],['car','Cars'],['bus','Buses']]
  const responders=(fleet.ambulance||0)+(fleet.fire||0)
  if(emergency||responders)classes.push(['responder','Emergency vehicles'])
  return <div className="fleet" role="group" aria-label="Vehicles on the road">
    {classes.map(([kind,name])=>{
      const n=kind==='responder'?responders:fleet[kind]||0
      return <span key={kind} title={name+' · '+n} aria-label={n+' '+name.toLowerCase()}>
        <svg viewBox="0 0 32 24" aria-hidden="true">{icons[kind]}</svg>{n}
      </span>
    })}
  </div>
}

export function Walkers({size}){
  return <svg className="walkers" viewBox={'0 0 '+(size*10+2)+' 24'} width={size*10+2} height="24" aria-hidden="true">
    {Array.from({length:size},(_,i)=>{
      const child=size===4&&(i===1||i===2)
      return <g key={i} transform={'translate('+(6+i*10)+' 22) scale('+(child ? .7 : 1)+')'}>
        <circle cx="0" cy="-18" r="2.5"/>
        <path d="M-3 -10Q-3 -14 0 -14T3 -10V-7H-3Z"/>
        <path d="M-2 -9L-2 -1M2 -9L2 -1M-2 -12L-4 -6M2 -12L4 -6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
      </g>
    })}
  </svg>
}
