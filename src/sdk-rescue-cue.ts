import {AssetLoad,engine,GltfContainer,GltfContainerLoadingState,LoadingState,Material,MaterialTransparencyMode,
  MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,type Vector3} from '@dcl/sdk/math'
import type {Placement} from './stage'

type Cue = Pick<Placement,'x'|'y'|'z'|'yaw'>
type At = (x:number,y:number,z:number)=>Vector3
const model='assets/models/sdk-rescue-relief.glb'
const flatPath='assets/ui/rescue-cue.png'

function visible(entity:Entity,show:boolean) {
  if(VisibilityComponent.get(entity).visible!==show)VisibilityComponent.getMutable(entity).visible=show
}

export function createSdkRescueCue(at:At) {
  const relief=engine.addEntity(),fallback=engine.addEntity()
  Transform.create(relief)
  GltfContainer.create(relief,{src:model,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  VisibilityComponent.create(relief,{visible:false})

  // Keep the existing signal available while the relief model is still warming up.
  AssetLoad.create(engine.addEntity(),{assets:[flatPath]})
  const texture=Material.Texture.Common({src:flatPath})
  Transform.create(fallback,{rotation:Quaternion.fromEulerDegrees(-90,0,0),scale:{x:2.8,y:2.8,z:1}})
  MeshRenderer.setPlane(fallback)
  Material.setPbrMaterial(fallback,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),emissiveIntensity:1,
    albedoColor:Color4.create(0,0,0,1),metallic:0,roughness:1,castShadows:false,
    transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
  VisibilityComponent.create(fallback,{visible:false})

  let last:Cue|undefined
  return (cue?:Cue)=>{
    const ready=!!cue&&GltfContainerLoadingState.getOrNull(relief)?.currentState===LoadingState.FINISHED
    if(cue&&(!last||last.x!==cue.x||last.y!==cue.y||last.z!==cue.z||last.yaw!==cue.yaw)){
      const transform=Transform.getMutable(relief)
      transform.position=at(cue.x,cue.y,cue.z)
      transform.rotation=Quaternion.fromEulerDegrees(0,180-cue.yaw*180/Math.PI,0)
      Transform.getMutable(fallback).position=at(cue.x,cue.y-.014,cue.z)
    }
    visible(fallback,!!cue&&!ready)
    visible(relief,ready)
    last=cue
  }
}
