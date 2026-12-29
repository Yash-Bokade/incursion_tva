import {useLayoutEffect,useRef} from 'react'
import {gsap} from 'gsap'

const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
export function useMotion(route){
  useLayoutEffect(()=>{
    if(reduced())return
    const context=gsap.context(()=>{
      const items=document.querySelectorAll('main .heading, main aside > section, main .metric, main .table, main .chart')
      if(items.length)gsap.from(items,{
        opacity:0,y:10,duration:.48,stagger:.045,ease:'power2.out',clearProps:'opacity,transform'
      })
    })
    const press=e=>{
      const target=e.target.closest('button:not(:disabled)')
      if(target)gsap.fromTo(target,{scale:.955},{scale:1,duration:.4,ease:'back.out(2)',overwrite:'auto',clearProps:'transform'})
    }
    document.addEventListener('pointerdown',press)
    return ()=>{document.removeEventListener('pointerdown',press);context.revert()}
  },[route])
}

// Animate the actual canvas bounds. Its resize observer adjusts the projection during travel.
export function useExpansion(expanded){
  const slot=useRef(),animation=useRef()
  useLayoutEffect(()=>{
    const host=slot.current
    if(!host)return
    const player=host.firstElementChild
    if(!expanded&&!player.classList.contains('full'))return
    const rect=node=>{
      const {top,left,width,height}=node.getBoundingClientRect()
      return {top,left,width,height}
    }
    const start=rect(player)
    animation.current?.kill()
    player.classList.add('full')
    gsap.set(player,{clearProps:'top,left,width,height'})
    const end=rect(expanded?player:host)
    animation.current=gsap.fromTo(player,start,{...end,duration:reduced()?0:.65,ease:'power3.inOut',
      onComplete(){
        player.classList.toggle('full',expanded)
        gsap.set(player,{clearProps:'top,left,width,height'})
      }
    })
    return ()=>animation.current?.kill()
  },[expanded])
  return slot
}
