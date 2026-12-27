import React,{useEffect,useRef,useState} from 'react'
import {Maximize2,Minimize2,Plus,Minus,RotateCcw,Box,Map as Plan} from 'lucide-react'
import * as T from 'three'
import {arms,exitInfo} from './turns'
import {Parts,street,signals,traffic,people,tau,ground} from './scene'

function createView(host,ways,lanes,refs){
  const canvas=host.querySelector('canvas')
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false})
  if(context){
    context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL,false)
    context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
  }
  const renderer=context && new T.WebGLRenderer({canvas,context,antialias:true})
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-50,50,30,-30,1,600)
  const target=new T.Vector3()
  const tags=host.querySelectorAll('.roadTag')
  const w=lanes*3.5, stop=w/Math.tan(Math.PI/ways)+4, extent=Math.max(200,stop*7.7)
  let parts,flat,base,angle=-.56,tilt=.85,zoom=1,targets=new Map(),last
  let width,height,halfX,halfY,dirty=true,raf
  if(renderer){
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75))
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    renderer.setClearColor(0xb5cc9b)
    scene.add(new T.HemisphereLight(0xfff9eb,0xd7e7fa,1.63))
    const sun=new T.DirectionalLight(0xfff0d8,2.06)
    sun.position.set(-43,72,34)
    sun.castShadow=true
    const span=stop+48
    Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:210})
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.055
    sun.shadow.bias=-.00025
    scene.add(sun)
    street(scene,ways,lanes)
    parts=new Parts(scene,true)
  }else{
    flat=canvas.getContext('2d')
    base=ground(ways,lanes,stop,extent)
    tilt=Math.PI/2;angle=0
  }
  function perspective(){
    const ratio=width/height
    halfY=(stop+15)*.94/zoom*Math.max(1,1/ratio)
    halfX=halfY*ratio
    Object.assign(camera,{left:-halfX,right:halfX,top:halfY,bottom:-halfY})
    const distance=190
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
  function change(action){
    if(action==='reset'){target.set(0,0,0);zoom=1;angle=renderer?-.56:0;tilt=renderer ? .85 : Math.PI/2}
    if(action==='top'){target.set(0,0,0);zoom=1;tilt=Math.PI/2-.0001;angle=0}
    if(typeof action==='number'){
      const theta=action*tau/ways
      target.set(Math.sin(theta)*(stop-1.74),.5,-Math.cos(theta)*(stop-1.74))
      angle=-theta+.18
      tilt=renderer ? .83 : Math.PI/2-.0001
      zoom=Math.min(4.5,(stop+15)*.94/(Math.max(7.2,(w+2.9)/Math.max(1,width/height))))
    }
    if(action==='in'||action==='out')zoom=T.MathUtils.clamp(zoom*(action==='in'?1.27:1/1.27),.82,5)
    perspective()
  }
  let pointer
  canvas.onpointerdown=e=>{pointer=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}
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
    if(renderer){
      parts.reset()
      signals(parts,ways,w,stop,frame)
      traffic(parts,frame,targets,time,Math.hypot(halfX,halfY/Math.sin(tilt))+8+target.length())
      people(parts,frame,time,ways,lanes,stop)
      parts.end()
      renderer.render(scene,camera)
    }else{
      const k=canvas.width/(2*halfX)
      flat.setTransform(k,0,0,k,canvas.width/2,canvas.height/2)
      flat.rotate(angle);flat.translate(-target.x,-target.z)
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
    tags.forEach((tag,i)=>{
      const a=i*tau/ways, point=new T.Vector3(0,0,0)
      const x=w+.8,r=stop+1.65
      point.set(x*Math.cos(a)+r*Math.sin(a),renderer?6.7:0,x*Math.sin(a)-r*Math.cos(a)).project(camera)
      tag.style.left=((point.x+1)*50)+'%';tag.style.top=((1-point.y)*50)+'%'

    })
    dirty=false
  }
  draw()
  return {change,is3d:!!renderer,dispose(){
    resize.disconnect();cancelAnimationFrame(raf)
    canvas.onwheel=canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null
    scene.traverse(o=>{
      o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()
      o.shadow?.dispose();if(o.isInstancedMesh)o.dispose()
    })
    base?.dispose()
    renderer?.resetState();renderer?.dispose()
  }}
}

export default function MapView({ways,lanes,frame,next,clock,expanded,expand,focus}){
  const host=useRef(),view=useRef(),refs=useRef()
  const [plan,setPlan]=useState(false),[available,setAvailable]=useState(true)
  refs.current={frame,next,clock}
  useEffect(()=>{
    const v=createView(host.current,ways,lanes,refs)
    view.current=v;setPlan(!v.is3d);setAvailable(v.is3d)
    return ()=>v.dispose()
  },[ways,lanes])
  useEffect(()=>{
    if(focus){view.current?.change(focus.arm);setPlan(!available)}
  },[focus])
  const change=action=>view.current?.change(action)
  return <div className="map" ref={host}>
    <canvas role="img" aria-label={ways+'-way SUMO junction with '+lanes+' lanes per direction'} />
    {arms(ways).map(arm=>{
      const {label,light}=exitInfo(frame,arm,ways)
      return <span key={arm} className="roadTag" data-light={light}>{arm}{label && <em>→ {label}</em>}</span>
    })}
    <button className="mapLabel" disabled={!available} onClick={()=>{change(plan?'reset':'top');setPlan(!plan)}}>
      {plan?<Plan/>:<Box/>}{!available?'2D view':plan?'Top view':'3D view'}</button>
    <button className="expand" title={expanded?'Exit expanded view':'Expand junction'} onClick={expand}>{expanded?<Minimize2/>:<Maximize2/>}</button>
    <div className="cameraTools">
      <button title="Zoom in" onClick={()=>change('in')}><Plus/></button>
      <button title="Zoom out" onClick={()=>change('out')}><Minus/></button>
      <button title="Reset camera" onClick={()=>{change('reset');setPlan(!available)}}><RotateCcw/></button>
    </div>
    {frame && <div className="turns" title="Completed turns and through traffic"><span>↰</span>{frame.turns[0]} {ways%2===0&&<><span>↑</span>{frame.turns[1]}</>}<span>↱</span>{frame.turns[2]}</div>}
  </div>
}


