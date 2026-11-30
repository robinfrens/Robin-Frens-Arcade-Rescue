import {Animator,engine,GltfContainer,GltfContainerLoadingState,GltfNodeModifiers,LoadingState,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Quaternion,type Vector3} from '@dcl/sdk/math'
import type {Battle} from '../battle'
import type {Placement} from '../stage'
import {portraitPhases,portraitStretch} from './portrait-timing'

type World=(x:number,y:number,z:number)=>Vector3
const model='assets/models/sdk-rom5-boss-pixels.glb'
const clip='BossPortraitPixels'
const duration=(portraitPhases[0].peel+portraitPhases[0].flight)*portraitStretch
const catchUpWindow=3/60
const settledError=.0008
const catchUpSpeed=(error:number)=>Math.min(1.5,Math.max(.75,1+error/catchUpWindow))

function matchesBakedBoss(pose?:Placement) {
  if(pose?.model!=='boss-held')return false
  return Math.hypot(pose.x,pose.y-.28,pose.z-4.18)<1e-4&&Math.cos(pose.yaw)>1-1e-8&&
    Math.abs((pose.pitch??0))<1e-4&&Math.abs((pose.roll??0))<1e-4&&
    [pose.sx,pose.sy,pose.sz].every(scale=>Math.abs((scale??1)-.8)<1e-4)
}

export function createSdkBossPortraitPixels(at:World) {
  let actor:Entity|undefined,hitAt:number|undefined,baked=false
  let catchUp:{age:number;elapsed:number;speed:number}|undefined
  return (battle:Battle,pose?:Placement)=>{
    if(battle.rescued!==5){
      if(actor!==undefined)engine.removeEntity(actor)
      actor=undefined;hitAt=undefined;baked=false;catchUp=undefined
      return false
    }
    if(actor===undefined){
      actor=engine.addEntity()
      Transform.create(actor,{position:at(0,0,0),rotation:Quaternion.fromEulerDegrees(0,180,0)})
      GltfContainer.create(actor,{src:model,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
      GltfNodeModifiers.create(actor,{modifiers:[{path:'',castShadows:false}]})
      VisibilityComponent.create(actor,{visible:false})
      Animator.create(actor,{states:[{clip,playing:false,loop:false}]})
    }
    const hit=battle.rom5FinishAt
    const age=hit===undefined?Infinity:battle.time-hit
    if(hitAt!==hit){
      hitAt=hit
      const ready=GltfContainerLoadingState.getOrNull(actor)?.currentState===LoadingState.FINISHED
      baked=age>=0&&age<=catchUpWindow+1e-7&&ready&&matchesBakedBoss(pose)
      catchUp=undefined
      if(baked){
        Animator.playSingleAnimation(actor,clip,true)
        const speed=age>settledError?catchUpSpeed(age):1
        Animator.getClip(actor,clip).speed=speed
        if(speed!==1)catchUp={age,elapsed:0,speed}
      }else Animator.stopAllAnimations(actor)
    }else if(catchUp&&age>catchUp.age){
      const elapsed=catchUp.elapsed+(age-catchUp.age)*catchUp.speed
      const error=age-elapsed
      const speed=Math.abs(error)<=settledError?1:catchUpSpeed(error)
      if(speed!==catchUp.speed)Animator.getClip(actor,clip).speed=speed
      catchUp=speed===1?undefined:{age,elapsed,speed}
    }
    const visible=baked&&age<duration
    if(VisibilityComponent.get(actor).visible!==visible){
      VisibilityComponent.getMutable(actor).visible=visible
      if(!visible){Animator.stopAllAnimations(actor);catchUp=undefined}
    }
    return baked
  }
}
