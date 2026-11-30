import {Animator,type Entity} from '@dcl/sdk/ecs'
import type {Placement} from './stage'

const tickRate=60,maxStartTicks=9
export const rom5CheerPhases=Array.from({length:maxStartTicks},(_,index)=>{
  const ticks=index+1
  return {clip:`Rom5CheerAt_${ticks}`,phase:ticks/tickRate}
})

export function rom5CheerStates() {
  return rom5CheerPhases.map(({clip})=>({clip,playing:false,loop:true}))
}

function cheerTime(pose?:Placement) {
  return pose?.model==='kitten'&&pose.clip==='Cheer'?pose.clipTime:undefined
}

export function drawRom5Cheer(entity:Entity,next:Placement,old:Placement|undefined,visible:boolean,entryClip?:string) {
  const time=cheerTime(next)
  if(time===undefined)return false
  const previous=cheerTime(old)
  if(!visible||previous===undefined||previous>time||entryClip){
    const ticks=Math.round(time*tickRate)
    const clip=entryClip??rom5CheerPhases[ticks-1]?.clip??'Cheer'
    Animator.playSingleAnimation(entity,clip,true)
    const state=Animator.getClip(entity,clip)
    state.weight=1
    state.speed=next.speed??1
  }
  return true
}
