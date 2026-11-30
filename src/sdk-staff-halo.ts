import {engine,GltfContainerLoadingState,LoadingState,Material,MaterialTransparencyMode,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import data from './staff-halo-sockets.json'
import type {Placement} from './stage'

type SocketTrack={duration:number;positions:number[][]}
type StaffActor={entity:Entity;visible:boolean;pose?:Placement;staffHaloElapsed?:number}
type Camera={eye:Vector3;look:Vector3}
const tracks:Record<string,SocketTrack>=data

export function staffHaloClock(old:Placement|undefined,next:Placement,elapsed:number,seconds:number,visible:boolean,entry?:number) {
  if(entry!==undefined)return entry
  if(!visible||old?.model!==next.model||old.clip!==next.clip||old.clipStart!==next.clipStart)return 0
  return elapsed+seconds*(next.speed??1)
}

export function staffHaloSocket(clip:string,time:number) {
  const track=tracks[clip]
  if(!track)return
  const {duration,positions}=track,loop=clip==='StaffIdle'||clip==='StaffRun'
  const elapsed=loop?time%duration:Math.min(time,duration)
  const index=Math.max(0,elapsed/duration*(positions.length-1)),from=Math.floor(index),t=index-from
  const a=positions[from],b=positions[Math.min(from+1,positions.length-1)]
  return {x:(a[0]+(b[0]-a[0])*t)*1e-5,y:(a[1]+(b[1]-a[1])*t)*1e-5,z:(a[2]+(b[2]-a[2])*t)*1e-5}
}

export function createSdkStaffHalo() {
  let entity:Entity|undefined,lastCharges=0,visible=false
  return (camera:Camera,actor?:StaffActor)=>{
    const pose=actor?.pose,charges=pose?.staffCharges??0
    const point=pose?.clip&&charges>0?staffHaloSocket(pose.clip,actor?.staffHaloElapsed??0):undefined
    const host=actor?.visible&&point&&GltfContainerLoadingState.getOrNull(actor.entity)?.currentState===LoadingState.FINISHED?
      Transform.getOrNull(actor.entity):undefined
    if(!host||!point){
      if(entity!==undefined&&visible){VisibilityComponent.getMutable(entity).visible=false;visible=false}
      return
    }
    if(entity===undefined){
      entity=engine.addEntity()
      Transform.create(entity)
      MeshRenderer.setPlane(entity)
      VisibilityComponent.create(entity,{visible:false})
    }
    if(lastCharges!==charges){
      const texture=Material.Texture.Common({src:'assets/ui/staff-crystal-halo.png'})
      Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),emissiveIntensity:1,
        albedoColor:Color4.create(0,0,0,charges>=2?.94:.50),metallic:0,roughness:1,castShadows:false,
        transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
      lastCharges=charges
    }
    const {position,rotation,scale}=host,transform=Transform.getMutable(entity),size=charges>=2?.26:.17
    // SDK flips the glTF local X axis before the actor's scene transform.
    const offset=Vector3.rotate({x:-point.x*scale.x,y:point.y*scale.y,z:point.z*scale.z},rotation)
    transform.position=Vector3.add(position,offset)
    transform.rotation=Quaternion.lookRotation(Vector3.subtract(camera.eye,camera.look))
    transform.scale=Vector3.create(size,size,1)
    if(!visible){VisibilityComponent.getMutable(entity).visible=true;visible=true}
  }
}
