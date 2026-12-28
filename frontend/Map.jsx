import React,{useEffect,useRef,useState} from 'react'
import {Maximize2,Minimize2,Plus,Minus,RotateCcw,Box,Map as Plan} from 'lucide-react'
import * as T from 'three'
import {gsap} from 'gsap'
import {buildCity,customSignals,planTexture} from './customScene'
import {arms,exitInfo} from './turns'
import {Parts,street,signals,traffic,people,tau,ground} from './scene'

function createView(host,ways,lanes,refs,net){
  const canvas=host.querySelector('canvas')
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false})
  if(context){
    context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL,false)
    context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
  }
  const renderer=context && new T.WebGLRenderer({canvas,context,antialias:true})
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-50,50,30,-30,1,2400)
  const target=new T.Vector3()
  const tags=host.querySelectorAll('.roadTag')
  const w=lanes*3.5, stop=w/Math.tan(Math.PI/ways)+4, extent=net?.extent||Math.max(200,stop*7.7)
  let parts,flat,base,angle=net?-.24:-.56,tilt=net?1.02:.85,zoom=1,targets=new Map(),last
  let width,height,halfX,halfY,dirty=true,raf
  const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
  let transition,goal=1,follow=null
  if(net)base=planTexture(net)
  if(renderer){
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75))
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    renderer.setClearColor(net?0xabb899:0xb5cc9b)
    scene.add(new T.HemisphereLight(0xfff9eb,0xd7e7fa,1.63))
    const sun=new T.DirectionalLight(0xfff0d8,2.06)
    sun.position.set(-43,72,34).multiplyScalar(net?4:1)
    sun.castShadow=true
    const span=net?Math.hypot(net.halfX,net.halfZ)+5:stop+48
    Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:net?950:210})
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.055
    sun.shadow.bias=-.00025
    scene.add(sun)
    if(net)buildCity(scene,net,base)
    else street(scene,ways,lanes)
    parts=new Parts(scene,true)
  }else{
    flat=canvas.getContext('2d')
    base??=ground(ways,lanes,stop,extent)
    tilt=Math.PI/2;angle=0
  }
  function perspective(){
    if(!width||!height)return
    const ratio=width/height
    halfY=(stop+15)*.94/zoom*Math.max(1,1/ratio)
    if(net){
      const a=Math.abs(Math.cos(angle)),b=Math.abs(Math.sin(angle))
      halfY=Math.max((a*net.halfX+b*net.halfZ)/ratio,(a*net.halfZ+b*net.halfX)*Math.sin(tilt))/zoom
    }
    halfX=halfY*ratio
    Object.assign(camera,{left:-halfX,right:halfX,top:halfY,bottom:-halfY})
    const distance=net?950:190
    camera.position.set(distance*Math.sin(angle)*Math.cos(tilt),distance*Math.sin(tilt),distance*Math.cos(tilt)*Math.cos(angle))
    camera.position.add(target)
    camera.lookAt(target)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    dirty=true
  }
  const resize=new ResizeObserver(()=>{
    width=host.clientWidth;height=host.clientHeight
    if(!width||!height)return
    if(renderer)renderer.setSize(width,height,false)
    else{canvas.width=width*2;canvas.height=height*2}
    perspective()
  })
  resize.observe(host)
  // Leave some road ahead of a responder and keep the edge of the street out of view.
  function followPoint(x,z){
    if(net)return [x,z]
    const limit=extent/2-38
    return [T.MathUtils.clamp(x,-limit,limit),T.MathUtils.clamp(z,-limit,limit)]
  }
  function change(action){
    transition?.kill()
    const current={angle,tilt,zoom,x:target.x,z:target.z}
    const end={...current}
    const wheel=action==='in'||action==='out'
    if(!wheel)follow=action?.id??null
    if(action?.id!=null){
      const [x,z]=followPoint(action.x,action.z)
      end.x=x;end.z=z
      end.angle=renderer?-.32:0;end.tilt=renderer?.86:Math.PI/2-.0001
      end.zoom=net?T.MathUtils.clamp(Math.max(net.halfX/(width/height),net.halfZ)/22,1,10):1.55
    }
    if(action==='reset'||action==='intro'||action==='top'){
      Object.assign(end,{x:0,z:0,zoom:1,angle:renderer?(net?-.24:-.56):0,tilt:renderer?(net?1.02:.85):Math.PI/2-.0001})
      if(action==='top'){end.tilt=Math.PI/2-.0001;end.angle=0}
    }
    if(typeof action==='number'){
      const theta=action*tau/ways
      end.x=Math.sin(theta)*(stop-1.74);end.z=-Math.cos(theta)*(stop-1.74)
      end.angle=-theta+.18
      end.tilt=renderer?.83:Math.PI/2-.0001
      end.zoom=Math.min(4.5,(stop+15)*.94/(Math.max(7.2,(w+2.9)/Math.max(1,width/height))))
    }
    if(action?.node){
      const n=action.node
      ;[end.x,end.z]=n.p
      end.angle=renderer?-.22:0;end.tilt=renderer?.95:Math.PI/2-.0001
      end.zoom=T.MathUtils.clamp(Math.max(net.halfX/(width/height),net.halfZ)/(n.cut+16),1.15,9)
    }
    if(wheel)end.zoom=T.MathUtils.clamp(goal*(action==='in'?1.31:1/1.31),.82,net?12:5)
    goal=end.zoom
    end.angle=angle+Math.atan2(Math.sin(end.angle-angle),Math.cos(end.angle-angle))
    const update=()=>{
      angle=current.angle;tilt=current.tilt;zoom=current.zoom
      target.set(current.x,0,current.z);perspective()
    }
    if(!motion){Object.assign(current,end);update();return}
    if(action==='intro'){current.zoom=.79;current.tilt=renderer?1.32:current.tilt;update()}
    transition=gsap.timeline({onUpdate:update})
    if(!wheel&&action!=='intro'&&Math.abs(current.zoom-end.zoom)<.6){
      transition.to(current,{zoom:current.zoom*1.14,duration:.23,ease:'power2.inOut'})
    }
    transition.to(current,{...end,duration:wheel?.32:.82,ease:wheel?'power2.out':'power3.inOut'},transition.duration() ? .2 : 0)
  }
  change('intro')
  let pointer
  canvas.onpointerdown=e=>{follow=null;transition?.kill();goal=zoom;pointer=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}
  canvas.onpointermove=e=>{
    if(!pointer)return
    angle-=(e.clientX-pointer[0])*.009
    if(renderer)tilt=T.MathUtils.clamp(tilt+(e.clientY-pointer[1])*.007,.59,Math.PI/2-.0001)
    pointer=[e.clientX,e.clientY];perspective()
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{pointer=null}
  canvas.onwheel=e=>{e.preventDefault();change(e.deltaY>0?'out':'in')}
  let previousTime=-1
  function draw(){
    raf=requestAnimationFrame(draw)
    const {frame,next,clock}=refs.current
    const time=clock.current
    if(!width||!height || (!dirty && frame===last && time===previousTime))return
    previousTime=time
    if(last!==frame){
      last=frame
      targets=new Map((next?.vehicles||[]).map(v=>[v[0],v]))
    }
    if(follow!=null){
      const v=frame?.vehicles.find(v=>v[0]===follow)
      if(!v)change('reset')
      else if(!transition?.isActive()){
        const b=targets.get(follow)||v,f=time%1
        const [x,z]=followPoint(v[3]+(b[3]-v[3])*f,-v[4]-(b[4]-v[4])*f)
        target.set(x,0,z)
        perspective()
      }
    }
    if(renderer){
      parts.reset()
      if(net)customSignals(parts,net,frame)
      else signals(parts,ways,w,stop,frame)
      traffic(parts,frame,targets,time,Math.hypot(halfX,halfY/Math.sin(tilt))+8+target.length())
      if(!net)people(parts,frame,time,ways,lanes,stop)
      parts.end()
      renderer.render(scene,camera)
    }else{
      const k=canvas.width/(2*halfX)
      flat.setTransform(k,0,0,k,canvas.width/2,canvas.height/2)
      flat.rotate(angle);flat.translate(-target.x,-target.z)
      flat.fillStyle='#abb899';flat.fillRect(-extent,-extent,2*extent,2*extent)
      flat.drawImage(base.image,-extent/2,-extent/2,extent,extent)
      for(const v of frame?.vehicles||[]){
        const b=targets.get(v[0])||v, f=time%1
        const [cw,cl,c]={bus:[2.5,10.5,'#ff6643'],car:[1.8,4.3,'#67adff'],motorcycle:[.8,2.1,'#f7f6ec'],auto:[1.45,2.9,'#ffc22b'],ambulance:[2.1,5.6,'#ffffff'],fire:[2.45,8.8,'#e52d24']}[v[2]]||[1.8,4.3,'#67adff']
        flat.save();flat.translate(v[3]+(b[3]-v[3])*f,-v[4]-(b[4]-v[4])*f)
        flat.rotate((v[5]+(((b[5]-v[5]+540)%360)-180)*f)*Math.PI/180)
        flat.fillStyle=c;flat.fillRect(-cw/2,0,cw,cl)
        flat.fillStyle='#26374b';flat.fillRect(-cw*.4,cl*.18,cw*.8,cl*.22)
        if(v[2]==='ambulance'||v[2]==='fire'){
          flat.fillStyle=Math.floor(time*4)%2?'#ff2d2d':'#2b7bff'
          flat.fillRect(-cw*.35,cl*.32,cw*.7,cl*.14)
        }
        flat.restore()
      }
      for(const e of net?.lights||[]){
        flat.fillStyle={red:'#ee4135',green:'#12d788',amber:'#ffaa22'}[frame?.signals[e.light]]||'#ee4135'
        flat.beginPath();flat.arc(...e.pos,1.2,0,tau);flat.fill()
      }
      for(const [id,arm,n,s,start] of frame?.groups||[]){
        flat.save();flat.rotate(arm*tau/ways)
        for(let i=0;i<n;i++){
          const progress=start<0?0:Math.min(1,Math.max(0,(time-start-i*.16)/(Math.max(14,lanes*7)-.56)))
          flat.fillStyle=['#ff843b','#376fe0','#fce372','#eab3df'][(id+i)%4]
          flat.beginPath();flat.arc(s*(w+.8)*(1-2*progress),-stop+.8+i*.62,.31,0,tau);flat.fill()
        }
        flat.restore()
      }
    }
    // Project labels along each approach, spreading only crowded groups at low zoom.
    const placed=[]
    if(dirty)tags.forEach((tag,i)=>{
      const a=i*tau/ways, point=new T.Vector3(0,0,0)
      const x=w+.8,r=stop+1.65
      if(net){
        const edge=net.lights[i]
        const [ex,ez]=edge.pos
        point.set(ex,renderer?7.7:0,ez).project(camera)
        const [x,z]=edge.b.p
        const center=new T.Vector3(x,renderer?7.7:0,z).project(camera)
        const dx=(point.x-center.x)*width/2,dy=(point.y-center.y)*height/2
        const length=Math.max(.001,Math.hypot(dx,dy))
        const stepX=dx/length,stepY=dy/length
        let px=(point.x+1)*width/2,py=(point.y+1)*height/2
        for(let extra=0;extra<54;extra+=3){
          if(length+extra>=26&&!placed.some(([a,b])=>Math.abs(a-px)<37&&Math.abs(b-py)<21))break
          px+=stepX*3;py-=stepY*3
        }
        placed.push([px,py])
        tag.style.left=px+'px';tag.style.top=py+'px'
        return
      }else point.set(x*Math.cos(a)+r*Math.sin(a),renderer?6.7:0,x*Math.sin(a)-r*Math.cos(a)).project(camera)
      tag.style.left=((point.x+1)*50)+'%';tag.style.top=((1-point.y)*50)+'%'

    })
    dirty=false
  }
  draw()
  return {change,is3d:!!renderer,dispose(){
    transition?.kill();resize.disconnect();cancelAnimationFrame(raf)
    canvas.onwheel=canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null
    scene.traverse(o=>{
      o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()
      o.shadow?.dispose();if(o.isInstancedMesh)o.dispose()
    })
    base?.dispose()
    renderer?.resetState();renderer?.dispose()
  }}
}

export default function MapView({ways,lanes,frame,next,clock,expanded,expand,focus,net,children}){
  const host=useRef(),view=useRef(),refs=useRef()
  const [plan,setPlan]=useState(false),[available,setAvailable]=useState(true)
  refs.current={frame,next,clock}
  useEffect(()=>{
    const v=createView(host.current,ways,lanes,refs,net)
    view.current=v;setPlan(!v.is3d);setAvailable(v.is3d)
    return ()=>v.dispose()
  },[ways,lanes,net])
  useEffect(()=>{
    if(focus){view.current?.change(focus.node||focus.id!=null?focus:focus.arm);setPlan(!available)}
  },[focus])
  const change=action=>view.current?.change(action)
  return <div className="map" ref={host}>
    <canvas role="img" aria-label={net?net.map.name+' · 3D network with '+net.sites.length+' signalized junctions':ways+'-way junction with '+lanes+' lanes per direction'} />
    {net?net.lights.map(e=><span className="roadTag customTag" key={e.id} data-light={frame?.signals[e.light]||'red'}>{e.tag}</span>):arms(ways).map(arm=>{
      const {label,light}=exitInfo(frame,arm,ways)
      return <span key={arm} className="roadTag" data-light={light}>{arm}{label && <em>→ {label}</em>}</span>
    })}
    {children}
    <button className="mapLabel" disabled={!available} onClick={()=>{change(plan?'reset':'top');setPlan(!plan)}}>
      {plan?<Plan/>:<Box/>}{!available?'2D view':plan?'Top view':'3D view'}</button>
    <button className="expand" title={expanded?'Exit expanded view':'Expand junction'} onClick={expand}>{expanded?<Minimize2/>:<Maximize2/>}</button>
    <div className="cameraTools">
      <button title="Zoom in" onClick={()=>change('in')}><Plus/></button>
      <button title="Zoom out" onClick={()=>change('out')}><Minus/></button>
      <button title="Reset camera" onClick={()=>{change('reset');setPlan(!available)}}><RotateCcw/></button>
    </div>
    {frame && <div className="turns" title="Completed turns and through traffic"><span>↰</span>{frame.turns[0]} {(net||ways%2===0)&&<><span>↑</span>{frame.turns[1]}</>}<span>↱</span>{frame.turns[2]}</div>}
  </div>
}
