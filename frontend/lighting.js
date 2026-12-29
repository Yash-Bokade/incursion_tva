import * as T from 'three'

// A shared falloff texture paints the pools on the tarmac. Vehicle lights use
// the same instancing path as the vehicles so they follow each heading.
function falloff(beam){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const ctx=c.getContext('2d')
  const image=ctx.createImageData(128,128)
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const u=(x-63.5)/64,v=(y-63.5)/64
    const ahead=(1-v)/2
    const a=beam?
      Math.pow(1-ahead,1.6)*Math.exp(-3.9*(u/(.3+ahead))**2):
      Math.max(0,1-Math.hypot(u,v))**2
    image.data.set([255,255,255,Math.round(255*a)],(y*128+x)*4)
  }
  ctx.putImageData(image,0,0)
  return new T.CanvasTexture(c)
}

export function lightMaterial(type){
  if(type==='lamp')return new T.MeshBasicMaterial()
  return new T.MeshBasicMaterial({
    map:falloff(type==='beam'),transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,toneMapped:false
  })
}

export function lighting(scene,net,stop){
  const sky=new T.HemisphereLight(0xffffff,0xd7e7fa)
  const sun=new T.DirectionalLight()
  sun.position.set(-43,72,34).multiplyScalar(net?4:1)
  sun.castShadow=true
  const span=net?Math.hypot(net.halfX,net.halfZ)+5:stop+48
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:net?950:210})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.055
  sun.shadow.bias=-.00025
  scene.add(sky,sun)
  const skyColor=[0xfff9eb,0x98b3f9].map(c=>new T.Color(c))
  const direct=[0xffefd6,0x86c4ff].map(c=>new T.Color(c))
  const base=[0x9eba78,0x253651].map(c=>new T.Color(c))
  scene.background=new T.Color()
  return value=>{
    sky.color.lerpColors(...skyColor,value)
    sun.color.lerpColors(...direct,value)
    scene.background.lerpColors(...base,value)
    sky.intensity=1.6-.62*value
    sun.intensity=2.04-1.38*value
    scene.userData.twilight=value
    for(const mesh of scene.children){
      if(mesh.userData.glow)mesh.material.opacity=value
    }
  }
}
