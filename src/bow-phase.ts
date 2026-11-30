import {Animator,type Entity} from '@dcl/sdk/ecs'
import type {Placement} from './stage'
import type {challengeOf} from './design-challenges'

const tickRate=60,maxStartTicks=9
const clips=['BowShoot','BowShootRun'] as const
const regularStarts=Array.from({length:maxStartTicks},(_,i)=>i+1)
export const bowReleaseStarts=[...new Set(regularStarts.flatMap(tick=>[tick,tick*2]))].sort((a,b)=>a-b)
type Clip=(typeof clips)[number]
type BowPose=Placement & {rom2BowRelease?:boolean}
const shotClip=(clip:Clip,tick:number)=>`Rom2${clip}At_${tick}`
const isBowClip=(clip:Placement['clip']):clip is Clip=>clip==='BowShoot'||clip==='BowShootRun'

export function rom2BowReleaseStates() {
  return clips.flatMap(source=>bowReleaseStarts.map(step=>({
    clip:shotClip(source,step),loop:false,playing:false
  })))
}

export function rom2BowReleasePose(round:ReturnType<typeof challengeOf>,pose:Placement) {
  return (round?.id==='rom-1'||round?.id==='bow-eyes')&&!!round.campaign&&
    pose.model==='ash-bow'&&isBowClip(pose.clip)&&pose.clipTime!==undefined
}

export function drawRom2BowRelease(entity:Entity,pose:BowPose,old:BowPose|undefined,visible:boolean,entry?:string) {
  if(!pose.rom2BowRelease||!isBowClip(pose.clip)||pose.clipTime===undefined)return false
  if(!visible||!old?.rom2BowRelease||old.clip!==pose.clip||old.clipStart!==pose.clipStart||entry){
    const step=Math.round(pose.clipTime*tickRate)
    const clip=entry??(bowReleaseStarts.includes(step)?shotClip(pose.clip,step):pose.clip)
    Animator.playSingleAnimation(entity,clip,true)
    const command=Animator.getClip(entity,clip)
    command.weight=1
    command.speed=pose.speed??1
  }
  return true
}
