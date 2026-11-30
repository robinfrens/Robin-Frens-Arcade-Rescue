import {Animator,type Entity} from '@dcl/sdk/ecs'
import type {Battle} from '../battle'
import {portraitPhases,portraitStretch} from './portrait-timing'

const prefix='PortraitPeel'
const bands=[20,12] as const
type Actors=readonly [Entity|undefined,Entity|undefined]

export function portraitPeelFrame(age:number,part:0|1) {
  const {start,peel}=portraitPhases[part]
  const progress=Math.min(1,Math.max(0,(age-start)/peel))
  return Math.floor(progress*bands[part]+1e-9)
}

function showFrame(entity:Entity,frame:number) {
  const clip=prefix+String(frame).padStart(2,'0')
  const states=Animator.getOrNull(entity)?.states??[]
  if(states.some(state=>state.clip===clip&&state.playing))return
  Animator.createOrReplace(entity,{states:[
    ...states.filter(state=>!state.clip.startsWith(prefix))
      .map(state=>frame>0&&state.playing?{...state,shouldReset:false}:state),
    {clip,playing:true,loop:true,speed:0,weight:1,shouldReset:true}
  ]})
}

export function createSdkPortraitPeel() {
  const previous: [Entity|undefined,Entity|undefined]=[undefined,undefined]
  const frame=(part:0|1,entity:Entity|undefined,age:number)=>{
    const old=previous[part]
    const step=entity===undefined?0:portraitPeelFrame(age,part)
    if(old!==undefined&&(old!==entity||step===0)&&Animator.has(old))showFrame(old,0)
    if(entity!==undefined&&step>0)showFrame(entity,step)
    previous[part]=step>0?entity:undefined
  }
  return (battle:Battle,actors:Actors)=>{
    const start=battle.rom5FinishAt
    const age=start===undefined?-1:(battle.time-start)/portraitStretch
    frame(0,actors[0],age)
    frame(1,actors[1],age)
  }
}
