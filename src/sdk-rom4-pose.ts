import {Animator,type Entity} from '@dcl/sdk/ecs'
import type {Placement} from './stage'
import {landingSettled} from './rom4-state'

const walkClips=Array.from({length:27},(_,frame)=>`Rom4Walk${frame}`)
const settledLanding='Rom4LandingSettled'
export const sdkRom4PoseClips=[...walkClips,settledLanding]

type Phase = {clip: string; weight: number; speed: number}

function tracks(clip: string,time: number,weight: number,speed: number): Phase[] {
  if(weight<=0)return []
  if(clip==='Landing'&&time>=landingSettled-1e-8)return [{clip:settledLanding,weight,speed:0}]
  if(clip!=='Walk')return [{clip,weight,speed}]
  const frame=Math.max(0,Math.min(26,time*30)), low=Math.floor(frame), part=frame-low
  const poses=[{clip:walkClips[low],weight:weight*(1-part),speed:0}]
  if(part>1e-8)poses.push({clip:walkClips[low+1],weight:weight*part,speed:0})
  return poses
}

export function drawSdkRom4Pose(entity:Entity,pose:Placement,old:Placement|undefined,visible:boolean){
  if(!pose.clip)return
  const previous=pose.poseFrom
  const desired=[...tracks(pose.clip,pose.clipTime??0,1-(previous?.weight??0),pose.speed??1),
    ...(previous?tracks(previous.clip,previous.time,previous.weight,1):[])]
  const starting=!visible||!old?.rom4Pose
  if(!starting&&Animator.get(entity).states.every(state=>{
    const target=desired.find(choice=>choice.clip===state.clip)
    return target?!!state.playing&&state.speed===target.speed&&state.weight===target.weight:!state.playing
  }))return
  const states=Animator.getMutable(entity).states
  for(const state of states){
    const target=desired.find(choice=>choice.clip===state.clip)
    if(!target){state.playing=false;continue}
    if(starting||!state.playing)state.shouldReset=true
    state.playing=true
    state.speed=target.speed
    state.weight=target.weight
  }
}
