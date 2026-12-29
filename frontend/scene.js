import * as T from 'three'
import {lightMaterial} from './lighting'

export const tau=Math.PI*2
const pick=(a,i)=>a[i%a.length]
const rad=(deg)=>deg*Math.PI/180
function rng(seed){
  return ()=>{ seed=(1664525*seed+1013904223)>>>0; return seed/4294967296 }
}

// Batch repeated parts by geometry, including all moving objects.
export class Parts {
  constructor(scene,dynamic=false){
    this.scene=scene
    this.dynamic=dynamic
    this.shapes={
      box:new T.BoxGeometry(),
      lamp:new T.BoxGeometry(),
      pool:new T.PlaneGeometry().rotateX(-Math.PI/2),
      beam:new T.PlaneGeometry().rotateX(-Math.PI/2),
      ball:new T.DodecahedronGeometry(.5,0),
      pole:new T.CylinderGeometry(.5,.5,1,10),
      roof:new T.CylinderGeometry(.38,.51,1,4,1,false,Math.PI/4).scale(1.39,1,1.39),
      wheel:new T.CylinderGeometry(.5,.5,1,12).rotateZ(Math.PI/2)
    }
    this.material=new T.MeshLambertMaterial({flatShading:true})
    this.batches={}
    this.cache=new Map()
    this.m=new T.Matrix4()
    this.local=new T.Object3D()
    this.origin=new T.Matrix4()
    this.reset()
  }
  reset(){for(const b of Object.values(this.batches))b.count=0}
  at(x,z,theta=0,y=0){
    this.origin.makeRotationY(-theta).setPosition(x,y,z)
    return this
  }
  part(shape,x,y,z,w,h,d,col,rx=0,ry=0,rz=0){
    let b=this.batches[shape]
    if(!b){
      const glow=shape==='pool'||shape==='beam'
      const mat=glow||shape==='lamp'?lightMaterial(shape):this.material
      const mesh=new T.InstancedMesh(this.shapes[shape],mat,this.dynamic?5500:14000)
      if(glow){
        mesh.userData.glow=true
        mat.opacity=this.scene.userData.twilight??1
      }
      mesh.count=0
      mesh.frustumCulled=false
      mesh.castShadow=mesh.receiveShadow=mat===this.material
      this.scene.add(mesh)
      b=this.batches[shape]=mesh
    }
    if(b.count>=b.instanceMatrix.count)return
    const p=this.local
    p.position.set(x,y,z);p.rotation.set(rx,ry,rz);p.scale.set(w,h,d)
    p.updateMatrix()
    this.m.multiplyMatrices(this.origin,p.matrix)
    if(!this.cache.has(col))this.cache.set(col,new T.Color(col))
    b.setMatrixAt(b.count,this.m)
    b.setColorAt(b.count++,this.cache.get(col))
  }
  box(...args){this.part('box',...args)}
  lamp(...args){this.part('lamp',...args)}
  pool(x,y,z,w,d,color){this.part('pool',x,y,z,w,1,d,color)}
  beam(x,z,w,d,color){this.part('beam',x,.064,z,w,1,d,color)}
  pole(...args){this.part('pole',...args)}
  ball(...args){this.part('ball',...args)}
  end(){
    for(const b of Object.values(this.batches)){
      b.instanceMatrix.needsUpdate=true
      if(b.instanceColor)b.instanceColor.needsUpdate=true
    }
  }
}

export function ground(ways,lanes,stop,extent){
  const w=3.5*lanes, rand=rng(1234)
  const canvas=document.createElement('canvas')
  const n=canvas.width=canvas.height=3072
  const ctx=canvas.getContext('2d')
  ctx.translate(n/2,n/2);ctx.scale(n/extent,n/extent)
  const rect=(x,y,a,b,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,a,b)}
  const line=(x,y,x2,y2,width,color)=>{
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2)
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  const disk=(x,y,r,c)=>{ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=c;ctx.fill()}
  const paint='#fbfaf0'
  rect(-extent/2,-extent/2,extent,extent,'#9cb772')
  function repeat(fn){
    for(let i=0;i<ways;i++){ctx.save();ctx.rotate(i*tau/ways);fn(i);ctx.restore()}
  }
  // Paving slabs and a narrow brick border around each approach.
  repeat(()=>{
    rect(-w-3.6,-extent,w*2+7.2,extent,'#c1bcb0')
    for(let s of [-1,1]){
      rect(s*w-(s<0?3.4:0),-extent,3.4,extent,'#d4cbb8')
      line(s*(w+3),-extent,s*(w+3),0,.36,'#bf8974')
      for(let m=0;m<extent;m+=1.3)line(s*w,-m,s*(w+3.4),-m,.044,'#b4ac9e')
      line(s*(w+1.5),-extent,s*(w+1.5),0,.05,'#b6ac9e')
    }
  })
  const asphalt='#384352'
  repeat(()=>rect(-w,-extent,2*w,extent,asphalt))
  disk(0,0,w/Math.sin(Math.PI/ways)+.2,asphalt)
  repeat(()=>{
    for(const side of [-1,1]){
      line(side*.13,-extent,side*.13,-stop-.25,.115,'#f4c356')
      line(side*(w-.23),-extent,side*(w-.23),-stop,.13,paint)
      for(let lane=1;lane<lanes;lane++){
        const x=side*lane*3.5
        for(let m=stop+1;m<extent;m+=5.8)rect(x-.075,-m-3,.15,3,paint)
      }
      for(let lane=0;lane<lanes;lane++){
        const x=side*(lane+.5)*3.5
        for(const dx of [-.76,.76])line(x+dx,-stop,x+dx,-extent,.42,'rgba(12,19,29,.085)')
        for(let y=stop+8;y<extent;y+=31){
          ctx.save();ctx.translate(x,-y);if(side<0)ctx.rotate(Math.PI)
          line(0,-1.8,0,.9,.2,paint)
          const tip=(x,y,r)=>{
            ctx.save();ctx.translate(x,y);ctx.rotate(r);ctx.fillStyle=paint
            ctx.beginPath();ctx.moveTo(-.62,0);ctx.lineTo(.62,0);ctx.lineTo(0,1.2);ctx.fill();ctx.restore()
          }
          tip(0,.62,0)
          if(side>0 && (lane===0||lane===lanes-1)){
            const k=lane===0?-1:1
            line(0,-.4,k*.68,-.4,.2,paint)
            tip(k*.52,-.4,-k*Math.PI/2)
          }
          ctx.restore()
        }
      }
    }
    rect(.1,-stop-.42,w-.25,.36,paint)
    for(let x=-w+.3;x<w-.3;x+=.82)rect(x,-stop+.42,.46,2.65,paint)
    for(let y=stop+13;y<extent/2;y+=21){
      disk(-w+.8,-y,.38,'#282e37');disk(-w+.8,-y,.31,'#58606b')
      for(let dx=-.15;dx<.3;dx+=.14)rect(-w+.78+dx,-y-.18,.05,.36,'#303440')
    }
  })
  // A hatched keep-clear box, inset from the zebra crossings.
  ctx.save()
  const r=(stop-4)*.73
  ctx.rotate(Math.PI/4)
  ctx.beginPath();ctx.rect(-r,-r,2*r,2*r)
  ctx.lineWidth=.15;ctx.strokeStyle='#cfa656';ctx.stroke();ctx.clip()
  for(let i=-2*r;i<2*r;i+=Math.max(2.25,r/4)){
    line(-r,i-r,r,i+r,.09,'rgba(245,194,87,.66)')
    line(-r,i+r,r,i-r,.09,'rgba(245,194,87,.66)')
  }
  ctx.restore()
  // Fine aggregate keeps the tarmac and concrete from reading as flat colours.
  ctx.setTransform(1,0,0,1,0,0)
  const img=ctx.getImageData(0,0,n,n)
  for(let k=0;k<img.data.length;k+=4){
    const v=(rand()-.5)*16
    img.data[k]+=v;img.data[k+1]+=v;img.data[k+2]+=v
  }
  ctx.putImageData(img,0,0)
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
  return texture
}

export function tree(p,x,z,size,i){
  p.pole(x,1.35*size,z,.31*size,2.7*size,.31*size,0x75563e)
  const colors=[0x438545,0x579347,0x75a646,0x387c50,0x739d3f]
  for(let k=0;k<4;k++){
    const a=k*tau/3
    const off=k===3?0:size*.73
    p.ball(x+off*Math.cos(a),(k===3?4.45:3.38)*size,z+off*Math.sin(a),
      2.65*size,2.8*size,2.65*size,pick(colors,i+(k===3?1:0)),0,a)
  }
}

export function building(p,x,z,width,depth,levels,index){
  const facade=pick([0xf5e5c9,0xc6ddd8,0xeac6a6,0xe0ddcf,0xd9c6af,0xf8ecd7],index)
  const trim=pick([0x32777d,0xdb714a,0x42759d,0xde9e3b,0xac524e],index)
  const h=levels*3.15
  p.box(x,h/2,z,width,h,depth,facade)
  p.box(x,h+.14,z,width+.45,.28,depth+.45,0xfff4db)
  p.box(x,h+.30,z,width-.65,.09,depth-.65,0xbfc3bd)
  p.box(x-width*.23,h+1,z-depth*.13,width*.36,1.6,depth*.42,facade)
  p.pole(x+width*.2,h+1.1,z,1.7,1.65,1.7,0x415666)
  p.pole(x+width*.2,h+2,z,1.36,.15,1.36,0x283b4b)
  for(const side of [-1,1]){
    for(let k=0;k<levels;k++){
      const y=k*3.15+1.55
      for(let j=0;j<3;j++){
        const dx=x+(j-1)*width*.296
        const warm=(index*17+k*13+j*19+side*7)%9
        if(warm===0||warm===2||warm===5){
          p.lamp(dx,y,z+side*depth/2,width*.21,1.65,.11,warm===0?0xffe8ac:0xffb163)
        }else p.box(dx,y,z+side*depth/2,width*.21,1.65,.11,0x355373)
        p.box(dx,y+.53,z+side*(depth/2+.08),width*.21,.39,.08,0x89b1bd)
      }
      p.box(x,y+.98,z+side*(depth/2+.22),width+.12,.16,.64,k===0?trim:0xf2f1e6)
      p.box(x+side*width/2,y,z,.13,1.56,depth*.75,0x597689)
      for(let j=-1;j<2;j++){
        p.box(x+side*(width/2+.08),y,z+j*depth*.24,.15,1.65,.28,facade)
        if((index+k*5+j+side)%4===0)p.lamp(x+side*(width/2+.08),y,z+(j-.5)*depth*.24,.16,1.45,depth*.194,0xffc67d)
      }
    }
  }
  p.pool(x,.04,z+depth/2+1,width*1.45,8,0x99562c)
  for(let j=0;j<10;j++)p.box(x+width*(j-4.5)/10,2.62,z+depth/2+.78,width*.10,.2,1.65,j%2?trim:0xffedd2,.21)
}

export function street(scene,ways,lanes){
  const w=3.5*lanes,half=Math.PI/ways, stop=w/Math.tan(half)+4
  const extent=Math.max(200,stop*7.7),rand=rng(ways*111+lanes)
  const map=ground(ways,lanes,stop,extent)
  const groundMesh=new T.Mesh(new T.PlaneGeometry(extent,extent),new T.MeshLambertMaterial({map}))
  groundMesh.rotation.x=-Math.PI/2;groundMesh.receiveShadow=true;scene.add(groundMesh)
  const p=new Parts(scene)
  for(let i=0;i<ways;i++){
    const theta=i*tau/ways
    p.at(0,0,theta)
    for(const s of [-1,1]){
      for(let j=0;j<72;j++){
        p.box(s*(w+.09),.115,-stop-j*1.32-.66,.22,.23,1.32,j%2?0x30343a:0xe7af3d)
      }
      for(let j=0;j<8;j++){
        const y=stop+5.8+j*10.9
        if(y>extent/2)break
        const x=s*(w+2.22)
        p.box(x,.09,-y,1.65,.18,2.35,0x7d9a51)
        tree(p,x,-y,.73+rand()*.39,i+j)
        if(j%2===1){
          const post=s*(w+.68)
          p.pole(post,3.42,-y+4,.14,6.85,.14,0x46546a)
          p.box(post-s*.8,6.83,-y+4,1.8,.13,.14,0x546174)
          p.lamp(post-s*1.73,6.76,-y+4,.92,.2,.42,0xffefb9)
          p.pool(post-s*1.73,6.94,-y+4,3.2,3.2,0xf6b460)
          p.pool(post-s*2,.045,-y+4,17,19,0xbb7741)
        }
      }
    }
    // Traffic-light mast, cantilever arm, solar-coloured edge and vertical head.
    const x=w+.5, z=-stop-.45
    p.pole(x,2.95,z,.2,5.9,.2,0x303845)
    p.pole(x,.42,z,.42,.84,.42,0x29323c)
    p.box(x*.5,5.8,z,x,.17,.21,0x303845)
    const pitch=w/(ways-1)
    const scale=Math.min(1,pitch/1.04)
    for(let k=1;k<ways;k++){
      const pos=w-(k-.5)*pitch
      p.box(pos,5.07,z,.86*scale,2.1,.42,0xebb636)
      p.box(pos,5.07,z,.74*scale,1.98,.49,0x222934)
      for(let j=0;j<3;j++)p.box(pos,5.98-j*.64,z,.73*scale,.08,.85,0x222934)
    }
    p.at(0,0,theta+half)
    const tip=w/Math.sin(half)
    // Each city block is contained within the sector between two approaches.
    for(let j=0;j<4;j++){
      const distance=tip+(6.7/Math.sin(half))+j*14
      const span=(distance-tip)*Math.tan(half)-4/Math.cos(half)
      if(span>1.6){
        p.box(0,.29,-distance,Math.min(12,span*1.7),.55,1.25,0x639448)
        tree(p,0,-distance,.85+rand()*.48,i+j)
      }
    }
    for(let j=0;j<6;j++){
      const near=tip+(4.2*Math.cos(half)+4.1)/Math.sin(half)+j*12
      if(near>extent*.58)break
      const width=(near-tip)*Math.tan(half)-4.1/Math.cos(half)
      const count=Math.max(1,Math.floor(width*2/10))
      const unit=Math.min(13,2*width/count)
      for(let k=0;k<count;k++){
        const px=(k-(count-1)/2)*unit
        if((i+k+j*3)%5===1){
          for(let n=0;n<3;n++)tree(p,px+(n-1)*2.6,-near-3-rand()*5,1+rand()*.5,n+i)
        }else building(p,px,-near-5.7,unit-.65,9.2,1+Math.floor(rand()*(j<1?2:4)),i*3+j+k)
      }
    }
  }
  p.end()
  return {w,stop,extent}
}
export function signals(p,ways,w,stop,frame){
  for(let i=0;i<ways;i++){
    p.at(0,0,i*tau/ways)
    const pitch=w/(ways-1)
    const arm=String.fromCharCode(65+i)
    const active=frame?.routes?.some(r=>r[0]===arm)
    const tint=!active?0xd01814:frame.phase==='amber'?0xff9508:0x08c882
    p.pool(w*.5,.052,-stop-1.4,w*1.75,9,!active?0x600e0b:frame.phase==='amber'?0x79430e:0x095c43)
    for(let k=1;k<ways;k++){
      const route=String.fromCharCode(65+i,65+(i+k)%ways)
      const phase=frame?.routes?.includes(route)?frame.phase:'red'
      const lamp=phase==='green'?2:phase==='amber'?1:0
      for(let j=0;j<3;j++){
        const on=lamp===j, r=on ? .61 : .46
        const x=w-(k-.5)*pitch
        if(on){
          p.lamp(x,6.05,-stop-.45,r*Math.min(1,pitch/1.04),.17,.7,[0xff4d41,0xffc224,0x43ffae][j])
          p.pool(x,6.17,-stop-.45,2.65,2.65,tint)
        }
        p.ball(x,5.71-.64*j,-stop-.45,r*Math.min(1,pitch/1.04),r,.88,on?[0xff3529,0xffc224,0x21ff8b][j]:0x111c29)
      }
    }
  }
}

const paint=[0xe94a35,0x3374cc,0xf9f5ed,0x9bb8ce,0xf9c54e,0x32aeaf,0xecebef,0x835dad,0x274468,0xff7542]
const tire=0x1e2630,glass=0x203a52
function wheels(p,width,len,r){
  for(let s of [-1,1])for(let q of [-1,1]){
    const x=s*(width/2-.08), z=q*len*.325
    p.part('wheel',x,r,z,.24,r*2,r*2,tire)
    p.part('wheel',x+s*.13,r,z,.05,r*1.1,r*1.1,0x98a7b4)
  }
}
function vehicle(p,kind,id,blink=0){
  const color=pick(paint,id*7+3)
  if(kind==='motorcycle'){
    for(const s of [-1,1])p.part('wheel',0,.32,s*.71,.19,.62,.62,tire)
    p.box(0,.62,0,.52,.45,1.65,color)
    p.box(0,.85,.25,.48,.14,.96,tire)
    p.box(0,1.0,-.5,.86,.12,.11,tire)
    p.ball(0,1.18,.07,.63,.83,.61,pick(paint,id),-.28)
    p.ball(0,1.73,-.1,.52,.54,.54,tire)
    p.box(0,1.69,-.3,.39,.16,.11,0x547595)
    p.lamp(0,.77,-.86,.24,.23,.07,0xfff3bf)
    return
  }
  if(kind==='ambulance'){
    const w=2.1, l=5.6
    p.box(0,.95,0,w,1.15,l,0xfafbfd)
    p.box(0,1.75,.55,w-.08,1.15,l*.62,0xffffff)
    p.part('roof',0,1.55,-1.2,w*.92,.58,l*.28,glass)
    p.box(0,1.15,.55,w+.03,.18,l*.6,0xe2312d)
    for(const s of [-1,1]){
      p.box(s*(w/2+.02),1.72,.55,.04,.46,.14,0xe2312d)
      p.box(s*(w/2+.02),1.72,.55,.04,.14,.46,0xe2312d)
    }
    p.box(-.38,2.41,-.3,.52,.18,.26,blink?0xff2a2a:0x365278)
    p.box(.38,2.41,-.3,.52,.18,.26,blink?0x365278:0x2b7bff)
    wheels(p,w,l,.38)
    for(const s of [-1,1]){
      p.lamp(s*w*.34,.79,-l/2,w*.24,.17,.1,0xfff4cc)
      p.lamp(s*w*.34,.81,l/2,w*.24,.19,.1,0xff5035)
    }
    return
  }
  if(kind==='fire'){
    const w=2.45, l=8.8
    p.box(0,1.3,0,w,1.8,l,0xd9261c)
    p.box(0,2.25,-2.5,w-.06,1.1,2.6,0xc91e16)
    p.box(0,2.22,-3.79,w*.88,.76,.1,glass)
    p.box(0,1.38,1.1,w+.04,1.2,4.4,0xd6dde6)
    p.box(0,2.35,1.2,1.1,.28,5.2,0xebeff4)
    p.box(-.52,2.92,-2.2,.44,.22,.28,blink?0xff2e2a:0xffaa22)
    p.box(.52,2.92,-2.2,.44,.22,.28,blink?0xffaa22:0xff2e2a)
    wheels(p,w,l,.46)
    for(const s of [-1,1]){
      p.lamp(s*w*.34,.79,-l/2,w*.24,.17,.1,0xfff4cc)
      p.lamp(s*w*.34,.81,l/2,w*.24,.19,.1,0xff5035)
    }
    return
  }
  const bus=kind==='bus',auto=kind==='auto'
  const w=bus?2.5:auto?1.45:1.8, l=bus?10.5:auto?2.9:4.3
  if(bus){
    p.box(0,1.37,0,w,2.03,l,0xd44c32)
    p.box(0,2.29,0,w+.01,1.18,l+.02,glass)
    p.box(0,2.95,0,w+.04,.24,l+.02,0xffefd2)
    p.box(0,3.19,.25,1.72,.31,3.5,0xb9c6cb)
    for(let j=0;j<=8;j++)p.box(0,2.29,-5.18+1.295*j,w+.04,1.23,.11,0xf2b65e)
    p.box(0,1.34,0,w+.05,.28,l+.08,0xffd16c)
    wheels(p,w,l,.49)
  }else if(auto){
    p.box(0,.66,0,w,.88,l,0x058650)
    p.box(0,1.32,0,w-.08,.82,l-.22,0x243746)
    p.part('roof',0,1.85,.04,w+.05,.41,l-.14,0xffc21c)
    p.box(0,.99,0,w+.04,.22,l+.01,0xf6bb26)
    for(const s of [-1,1])p.box(s*.66,1.3,.62,.08,.75,.13,0xf9bd24)
    wheels(p,w,l,.27)
  }else{
    p.box(0,.64,0,w,.75,l,color)
    p.part('roof',0,1.23,.14,w*.96,.66,l*.72,glass)
    p.box(0,1.58,.14,w*.73,.10,l*.44,color)
    p.box(0,.98,-1.63,w*.96,.17,.95,color)
    p.box(0,.89,1.76,w*.98,.29,.67,color)
    p.box(0,.52,-l/2,w*.55,.2,.07,tire)
    p.box(0,1.19,.19,w*.88,.59,.11,color)
    wheels(p,w,l,.34)
  }
  for(const s of [-1,1]){
    p.lamp(s*w*.34,.79,-l/2,w*.24,.17,.1,0xfff4cc)
    p.lamp(s*w*.34,.81,l/2,w*.24,.19,.1,0xff5035)
  }
}

export function traffic(p,frame,targets,t,radius){
  const frac=t%1, blink=Math.floor(t*4)%2
  for(const v of frame?.vehicles||[]){
    const [id,,kind,x,y,heading]=v
    const b=targets.get(id)||v
    const angle=rad(heading+(((b[5]-heading+540)%360)-180)*frac)
    const half={bus:5.25,auto:1.45,motorcycle:1.05,car:2.15,ambulance:2.8,fire:4.4}[kind]||2.15
    const px=x+(b[3]-x)*frac-half*Math.sin(angle)
    const pz=-y-(b[4]-y)*frac+half*Math.cos(angle)
    if(Math.abs(px)>radius || Math.abs(pz)>radius)continue
    p.at(px,pz,angle)
    const bike=kind==='motorcycle',wide=kind==='bus'||kind==='fire'
    const spread=bike?0:wide?.86:kind==='auto'?.49:.63
    const beam=bike?3.9:5.5
    for(const side of bike?[0]:[-1,1]){
      p.beam(side*spread,-half-beam/2,2.8,beam,0x978c69)
      p.pool(side*spread,.09,half,1.85,2.55,0xed2413)
    }
    if(kind==='ambulance'||kind==='fire'){
      p.pool(0,kind==='fire'?3.12:2.59,kind==='fire'?-2.2:-.3,4.4,4.4,blink?0xff2216:0x1574ff)
    }
    vehicle(p,kind,id,blink)
  }
}

export function people(p,frame,time,ways,lanes,stop){
  const slots={}
  for(const [arrival,arm,count,sign,start] of frame?.groups||[]){
    const angle=arm*tau/ways
    const slot=arm+'-'+sign
    const base=slots[slot]||0
    slots[slot]=base+count
    for(let j=0;j<count;j++){
      const child=count===4 && (j===1||j===2), size=child ? .68 : 1
      const moving=start>=0
      const duration=Math.max(14,lanes*7)
      const progress=moving?Math.min(1,Math.max(0,(time-start-j*.16)/(duration-.56))):0
      // Offset people along the path so a family stays visible from the side.
      const stagger=(j-(count-1)/2)*.64*Math.min(1,progress*8,(1-progress)*8)
      const side=((lanes*3.5+.79+Math.floor((j+base)/4)*.63)*(1-2*progress)+stagger)*sign
      const along=stop-1.74+((j+base)%4-1.5)*.59
      const x=side*Math.cos(angle)+along*Math.sin(angle)
      const z=side*Math.sin(angle)-along*Math.cos(angle)
      const step=moving?Math.sin(time*8.1+j*1.84)*.55:0
      p.at(x,z,angle-sign*Math.PI/2)
      const shirt=pick([0xf15b36,0x2148ac,0x0c9481,0xf6c622,0xcb426e,0x6d47c7],arrival+j)
      for(const s of [-1,1]){
        p.box(s*.11*size,.45*size,-s*step*.34*size,.17*size,.85*size,.19*size,0x29364a,s*step)
        p.box(s*.29*size,1.11*size,s*step*.31*size,.13*size,.62*size,.16*size,shirt,-s*step)
      }
      p.box(0,1.16*size,0,.48*size,.73*size,.33*size,shirt)
      p.ball(0,1.68*size,0,.43*size,.48*size,.45*size,0xb87345)
      p.ball(0,1.83*size,.03*size,.47*size,.26*size,.51*size,0x362923)
    }
  }
}



