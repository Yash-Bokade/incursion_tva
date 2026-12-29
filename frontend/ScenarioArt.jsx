import React from 'react'

// Small line drawings for the four scenarios. Each sits behind its own selector.
const tower=(x,w,h,i)=>(
  <g transform={'translate('+x+' '+(72-h)+')'} key={x}>
    <path d={'M0 '+h+'V0 H'+w+' V'+h} fill="var(--rail)"/>
    {Array.from({length:Math.floor((h-4)/5)},(_,y)=>
      <path key={y} d={'M3 '+(4+y*5)+'h'+(w-6)} strokeDasharray={i%2?'2 2':'4 2'} opacity={y%3===1?.25:.75}/>)}
  </g>
)
function tree(x,y,k){
  return <g key={x} transform={'translate('+x+' '+y+') scale('+k+')'} fill="var(--rail)">
    <path d="M0 0v-12 M-8 -11 Q-9 -29 0 -33 Q9 -29 8 -11 Q7 -6 0 -6 Q-7 -6 -8 -11 Z M0 -6v-15m0 9l4 -5m-4 2l-4 -5"/>
  </g>
}
export default function ScenarioArt({profile}){
  return <svg className="scenarioArt" width="127" height="82" viewBox="0 0 127 82" stroke="currentColor" strokeLinejoin="round" fill="none" aria-hidden="true">
    <defs>
      <pattern id="print" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
        <path d="M0 0V3" strokeWidth="1.4"/>
      </pattern>
    </defs>
    <circle cx="89" cy="39" r="28" stroke="none" fill="url(#print)" opacity=".44"/>
    <path d="M7 72h119m-82 4h53m8 0h9M19 34h17m-8 -4h12m55 11h20m-12 -5h20" opacity=".55"/>
    {profile==='office'&&<>
      <path d="M58 18v-10m10 10v-5m-13 5v-3h17v3"/>
      {[[24,22,21],[50,24,54],[84,17,26],[37,19,30],[67,18,41],[95,16,18],[15,18,12]].map(([x,w,h],i)=>tower(x,w,h,i))}
      {tree(89,72,.54)}{tree(116,72,.91)}
    </>}
    {profile==='school'&&<>
      <path fill="var(--rail)" d="M29 72V41h78v31M53 72V35l15-11 15 11v37M61 72V57h14v15M68 24V11l12 3-12 3"/>
      <path d="M34 49h15m-15 7h15m-15 7h15m38-14h15m-15 7h15m-15 7h15" strokeDasharray="3 2"/>
      <circle cx="68" cy="42" r="6"/><path d="M68 38v4h4"/>{tree(25,72,.85)}{tree(111,72,1.25)}
    </>}
    {profile==='market'&&<>
      {tower(72,20,48,1)}{tower(43,18,37,2)}
      {[24,65].map(x=><g key={x} transform={'translate('+x+' 0)'} fill="var(--rail)">
        <path d="M3 72V49h35v23M0 52l5-10h31l5 10Z M10 72V59h11v13m3-14h10v8H24Z"/>
        <path d="M7 52l3-10m4 10 2-10m5 10V42m7 10-2-10m8 10-3-10"/>
      </g>)}{tree(112,72,.86)}
    </>}
    {profile==='weekend'&&<>
      <path d="M8 64l35-27 9 8 21-22 41 43M30 64l38-17 9 6 9-6 35 23"/>
      {[29,47,81,101,113].map((x,i)=>tree(x,72,[.62,1,.65,1.35,.85][i]))}
      <path d="M47 24l3-1 2 2 2-2 3 1m30-3 3-1 2 2 2-2 3 1"/>
    </>}
  </svg>
}
