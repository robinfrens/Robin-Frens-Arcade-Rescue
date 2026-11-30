import {engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3, Color4, Quaternion, type Vector3} from '@dcl/sdk/math'
import {singleWaveWarningAge,type Battle} from './battle'
import {singleWaveWarningDiameter,singleWaveWarningPose} from './single-wave-warning.mjs'
import {preloadSdkTextures} from './sdk-texture-loading'

type At = (x:number,y:number,z:number)=>Vector3
const path = 'assets/ui/single-wave-warning.png'

export function createSdkSingleWaveWarning(at:At) {
  const ready = preloadSdkTextures([path])
  const flat = Quaternion.fromEulerDegrees(-90,0,0)
  const texture = Material.Texture.Common({src:path})
  function plane(tile:number,height:number) {
    const entity = engine.addEntity()
    const lo=tile/2, hi=(tile+1)/2
    const uv=[lo,0,hi,0,hi,1,lo,1]
    MeshRenderer.setPlane(entity,[...uv,...uv])
    Transform.create(entity,{rotation:flat})
    VisibilityComponent.create(entity,{visible:false})
    let previousAlpha=-1
    return (boss:Battle['boss'],scale:number,opacity:number)=>{
      const alpha=Math.round(opacity*64)
      const visible=alpha>0
      if (VisibilityComponent.get(entity).visible!==visible) VisibilityComponent.getMutable(entity).visible=visible
      if (!visible) return
      const transform=Transform.getMutable(entity)
      transform.position=at(boss.x,height,boss.z)
      const size=scale*singleWaveWarningDiameter
      transform.scale={x:size,y:size,z:1}
      if (previousAlpha!==alpha) {
        Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),
          emissiveIntensity:1,albedoColor:Color4.create(0,0,0,alpha/64),metallic:0,roughness:1,
          transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
        previousAlpha=alpha
      }
    }
  }
  const outer=plane(0,.024),inner=plane(1,.026)
  return (battle:Battle,recordedAge?:number)=>{
    const age=recordedAge??singleWaveWarningAge(battle)
    const {boss}=battle
    if (age===undefined||!ready(path)) {
      outer(boss,1,0)
      inner(boss,1,0)
      return
    }
    const {outerScale,outerAlpha,innerScale,innerAlpha}=singleWaveWarningPose(age)
    outer(boss,outerScale,outerAlpha)
    inner(boss,innerScale,innerAlpha)
  }
}
