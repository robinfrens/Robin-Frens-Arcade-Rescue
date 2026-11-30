import { engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import {createSdkMembranePulses} from './sdk-membrane-pulses'
import { membraneFrame } from './rom2-membrane'
import type { Battle } from './battle'
import { wall } from './rom2-layout.mjs'

export function createSdkMembrane(at:(x:number,y:number,z:number)=>Vector3) {
  const tint=Color3.create(.64,.46,1)
  const pieces=[
    {y:wall.height/2,height:wall.height,alpha:.015,glow:0},
    {y:wall.height,height:.018,alpha:.58,glow:.8},
    {y:.016,height:.022,alpha:.20,glow:.5}
  ].map(({y,height,alpha,glow})=>{
    const entity=engine.addEntity()
    Transform.create(entity,{position:at(0,y,wall.z),scale:Vector3.create(wall.width,height,.005)})
    MeshRenderer.setBox(entity)
    Material.setPbrMaterial(entity,{albedoColor:Color4.create(tint.r,tint.g,tint.b,alpha),
      emissiveColor:tint,emissiveIntensity:glow,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
    VisibilityComponent.create(entity,{visible:false})
    return entity
  })
  const pulses=createSdkMembranePulses(at)
  let visible=false
  return (b:Battle)=>{
    const frame=membraneFrame(b)
    if(visible!==!!frame){
      visible=!!frame
      for(const entity of pieces)VisibilityComponent.getMutable(entity).visible=visible
    }
    pulses(frame)
  }
}
