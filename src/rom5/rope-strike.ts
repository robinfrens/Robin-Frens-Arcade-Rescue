import {Animator,type Entity} from '@dcl/sdk/ecs'
import type {Battle} from '../battle'
import type {Placement} from '../stage'

const tickRate=60,maxStartTicks=9
const clips=['DaggerStrike','DaggerStrikeRun'] as const
type Clip=(typeof clips)[number]
type RopePose=Placement & {rom5RopeCut?:boolean}
const cutClip=(source:Clip,tick:number)=>`Rom5${source}At_${tick}`

export function rom5RopeStrikeStates(){
  return clips.flatMap(source=>Array.from({length:maxStartTicks},(_,i)=>({
    clip:cutClip(source,i+1),loop:false,playing:false
  })))
}

function swingClip(clip:Placement['clip']):clip is Clip {
  return clip==='DaggerStrike'||clip==='DaggerStrikeRun'
}

export function rom5RopeCutPose(battle:Battle,pose:Placement){
  if(pose.model!=='ash-dagger'||!swingClip(pose.clip)||pose.clipTime===undefined)return false
  const trial=battle.hammerTrial,parkour=trial?.parkour
  if(!trial||!parkour?.chains||parkour.clawStrike||trial.step!=='cast')return false
  const cut=parkour.cuts[trial.highestRow+1]
  return cut!==undefined&&Math.abs(trial.castTime-cut-pose.clipTime)<1e-6
}

export function drawRom5RopeStrike(entity:Entity,pose:RopePose,old:RopePose|undefined,visible:boolean,entry?:string){
  if(!pose.rom5RopeCut||!swingClip(pose.clip)||pose.clipTime===undefined)return false
  if(!visible||!old?.rom5RopeCut||old.clip!==pose.clip||old.clipStart!==pose.clipStart||entry){
    const step=Math.round(pose.clipTime*tickRate)
    const clip=entry??(step>0&&step<=maxStartTicks?cutClip(pose.clip,step):pose.clip)
    Animator.playSingleAnimation(entity,clip,true)
    const state=Animator.getClip(entity,clip)
    state.weight=1
    state.speed=pose.speed??1
  }
  return true
}
