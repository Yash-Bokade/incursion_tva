import * as T from 'three'
import {Parts,tree,building,tau} from './scene'
import {offset} from './network'
import {projection,distance} from './roads'

const asphalt='#384352',ivory='#faf3db'
const physical=net=>net.edges.filter(e=>e.id%2===0)
function hull(points){
  const sorted=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  function side(list){
    const chain=[]
    for(const p of list){
      while(chain.length>1){
        const a=chain.at(-2),b=chain.at(-1)
        if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break
        chain.pop()
      }
      chain.push(p)
    }
    return chain.slice(0,-1)
  }
  return side(sorted).concat(side(sorted.reverse()))
}

// A single material keeps all the asphalt, kerb lines and markings in one draw call.
export function planTexture(net){
  const canvas=document.createElement('canvas')
  const size=canvas.width=canvas.height=3072
  const ctx=canvas.getContext('2d'),k=size/net.extent
  ctx.fillStyle='#9fab88';ctx.fillRect(0,0,size,size)
  ctx.translate(size/2,size/2);ctx.scale(k,k)
  function line(a,b,w,color,dash=[]){
    ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash)
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()
  }
  function circle(p,r,color){
    ctx.beginPath();ctx.arc(...p,r,0,tau);ctx.fillStyle=color;ctx.fill()
  }
  for(const [extra,color] of [[3.1,'#aa9e85'],[2.8,'#d4c9b5'],[.3,'#f3ead7'],[0,asphalt]]){
    for(const e of physical(net))line(e.a.p,e.b.p,2*(e.w+extra),color)
    for(const n of net.nodes){
      if(n.arms.length<2)continue
      if(n.ring){circle(n.p,n.cut+extra,color);continue}
      const points=hull(n.arms.flatMap(e=>[-1,1].map(s=>offset(n.p,e.dx,e.dz,-Math.min(e.end,4),s*(e.w+extra)))))
      ctx.beginPath();points.forEach(p=>ctx.lineTo(...p));ctx.closePath();ctx.fillStyle=color;ctx.fill()
    }
  }
  for(const e of physical(net)){
    const at=(u,v)=>offset(e.a.p,e.dx,e.dz,u,v)
    const a=e.start,b=e.len-e.end
    for(const s of [-1,1]){
      line(at(a,s*.15),at(b,s*.15),.16,'#ffc872')
      line(at(a,s*(e.w-.28)),at(b,s*(e.w-.28)),.18,ivory)
      line(at(a,s*(e.w+.1)),at(b,s*(e.w+.1)),.42,'#26313b',[1.3,1.3])
      for(let l=1;l<e.lanes;l++)line(at(a,3.5*l*s),at(b,3.5*l*s),.16,ivory,[3,3])
    }
  }
  for(const n of net.nodes){
    if(n.ring){
      circle(n.p,Math.max(1,n.cut-8),'#e6dfcd')
      circle(n.p,Math.max(.6,n.cut-8.7),'#61865d')
      ctx.setLineDash([2,2]);ctx.strokeStyle=ivory;ctx.lineWidth=.18
      ctx.beginPath();ctx.arc(...n.p,Math.max(2,n.cut-3.4),0,tau);ctx.stroke()
    }
    if(n.kind==='point'&&n.arms.length===2){
      // The centre stripe meets directly at the bend.
      for(const e of n.arms)line(offset(n.p,e.dx,e.dz,-e.end),n.p,.22,'#ffc872')
    }
  }
  for(const e of net.lights){
    const at=(s,v)=>offset(e.b.p,e.dx,e.dz,-e.end+s,v)
    line(at(0,.2),at(0,e.w-.2),.44,ivory)
    for(let v=-e.w+.45;v<e.w;v+=.85)line(at(.65,v),at(3,v),.48,ivory)
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  return tex
}

export function buildCity(scene,net,texture){
  const floor=new T.Mesh(new T.PlaneGeometry(net.extent,net.extent),new T.MeshLambertMaterial({map:texture}))
  // Extend the grass past the texture at wide aspect ratios.
  const apron=new T.Mesh(new T.PlaneGeometry(2200,2200),new T.MeshLambertMaterial({color:0x9fab88}))
  apron.rotation.x=-Math.PI/2;apron.position.y=-.08;scene.add(apron)
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor)
  const p=new Parts(scene)
  const edges=physical(net),rings=net.nodes.filter(n=>n.ring)
  function clearance(pt){
    return Math.min(...edges.map(e=>distance(pt,projection(pt,e.a.p,e.b.p))-e.w),
      ...rings.map(n=>distance(pt,n.p)-n.cut))
  }
  const radius=Math.hypot(net.halfX,net.halfZ)+24
  let seed=29
  function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  const blocks=[]
  for(let x=-radius;x<radius;x+=16)for(let z=-radius;z<radius;z+=16){
    const d=clearance([x,z])
    if(d<4||d>45)continue
    if(d>13&&rand()>.48){
      blocks.push([x,z])
    }else if(rand()>.26){
      tree(p,x,z,.88+rand()*.66,seed)
      if(d>8)tree(p,x+3,z+2,.78+rand()*.55,seed+1)
    }
  }
  // Limit facade instances for large networks, distributing them across the map.
  for(let i=0;i<Math.min(145,blocks.length);i++){
    const [x,z]=blocks[Math.floor(i*Math.max(1,blocks.length/145))]
    building(p,x,z,10+rand()*2,10,1+Math.floor(rand()*3),i)
  }
  for(const e of edges){
    p.at(...e.a.p,e.angle)
    for(let s=e.start+8;s<e.len-e.end-2;s+=22){
      for(const side of [-1,1]){
        p.pole(side*(e.w+.75),3.1,-s,.18,6.2,.18,0x36495c)
        p.box(side*e.w,6.18,-s,1.65,.15,.18,0x36495c)
        p.lamp(side*(e.w-.9),6.18,-s,1,.2,.47,0xffe1a4)
        p.pool(side*(e.w-1.5),.045,-s,16,18,0xb47139)
      }
    }
  }
  p.at(0,0)
  for(const n of rings)tree(p,...n.p,1.1,n.i)
  for(const e of net.lights){
    p.at(...e.pos,e.angle)
    p.pole(-e.w*.35-.48,3,0,.22,6,.22,0x263339)
    p.box(-e.w*.18,5.93,0,e.w*.4+1.5,.2,.2,0x21313a)
    p.box(0,4.95,0,1.15,2.85,.68,0xd29b3c)
    p.box(0,4.95,0,1,2.71,.75,0x1b242b)
  }
  p.end()
}
export function customSignals(p,net,frame){
  for(const e of net.lights){
    p.at(...e.pos,e.angle)
    const state=frame?.signals[e.light]||'red'
    const lamp=state==='green'?2:state==='amber'?1:0
    const tint=[0xff413a,0xffbb2e,0x4bffb0][lamp]
    p.lamp(0,6.4,0,.94,.13,.75,tint)
    p.pool(0,6.5,0,3.5,3.5,tint)
    p.pool(0,.06,1,9,9,[0x760904,0x7f5008,0x096552][lamp])
    for(let j=0;j<3;j++){
      const r=j===lamp?.83:.6
      p.ball(0,5.79-j*.83,0,r,r,1.06,j===lamp?[0xff3425,0xffba1f,0x20ff81][j]:0x11181e)
    }
  }
}
