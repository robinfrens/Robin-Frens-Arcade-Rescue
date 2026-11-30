import {AssetLoad,engine,GltfContainer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Quaternion,type Vector3} from '@dcl/sdk/math'

type GhostState='preview'|'signal'
type GhostPose={x:number;y:number;z:number;halfX:number;halfZ:number;pitch?:number;roll?:number}
type World=(x:number,y:number,z:number)=>Vector3
const path=(state:GhostState)=>`assets/models/sdk-rom5-ghost-${state}.glb`
const degrees=180/Math.PI

function makeGhost(state:GhostState) {
  const entity=engine.addEntity()
  GltfContainer.create(entity,{src:path(state),visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  Transform.create(entity)
  VisibilityComponent.create(entity,{visible:false})
  return entity
}

export function createSdkRom5PadGhosts(at:World) {
  AssetLoad.create(engine.addEntity(),{assets:[path('preview'),path('signal')]})
  const pool=new Map<string,Entity>()
  let seen=new Set<Entity>(),visible=new Set<Entity>()
  return {
    start(){seen.clear()},
    draw(id:string,pose:GhostPose,state:GhostState){
      const key=`${id}/${state}`
      let entity=pool.get(key)
      if(entity===undefined){entity=makeGhost(state);pool.set(key,entity)}
      const tr=Transform.getMutable(entity)
      tr.position=at(pose.x,pose.y,pose.z)
      tr.rotation=Quaternion.fromEulerDegrees((pose.pitch??0)*degrees,180,-(pose.roll??0)*degrees)
      tr.scale={x:pose.halfX*2,y:1,z:pose.halfZ*2}
      seen.add(entity)
    },
    finish(){
      for(const entity of visible)if(!seen.has(entity))VisibilityComponent.getMutable(entity).visible=false
      for(const entity of seen)if(!visible.has(entity))VisibilityComponent.getMutable(entity).visible=true
      const previous=visible
      visible=seen
      seen=previous
    }
  }
}
