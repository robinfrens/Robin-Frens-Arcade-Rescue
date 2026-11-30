import {GltfNodeModifiers, Material, MaterialTransparencyMode, type Entity} from '@dcl/sdk/ecs'
import {Color3, Color4} from '@dcl/sdk/math'
import {gatherAt, launchAt} from './rom4-timing.mjs'

const folder='assets/ui/sdk-rom4-hammer-'
const path='WEB3000_Rig/Pelvis/Spine/Chest/Collar.R/Arm.R/Forearm.R/Hand.R/HammerSocket/HeldHammer'
const normal=Material.Texture.Common({src:folder+'normal.png'})
const stages=Array.from({length:16},(_,index)=>{
  const key=String(index).padStart(2,'0')
  return {
    texture:Material.Texture.Common({src:folder+'albedo-'+key+'.jpg'}),
    emissiveTexture:Material.Texture.Common({src:folder+'light-'+key+'.png'})
  }
})

export function createSdkRom4HammerCharge() {
  let active:Entity|undefined, previous=-1
  let original:ReturnType<typeof GltfNodeModifiers.getOrNull>
  return (boss:Entity|undefined,age:number)=>{
    const stage=Math.min(stages.length-1,Math.round(stages.length*(age-gatherAt)/(launchAt+.14-gatherAt)))
    if(active!==undefined&&(active!==boss||stage<=0||age>=launchAt+.14)){
      GltfNodeModifiers.createOrReplace(active,{modifiers:[...(original?.modifiers??[])]})
      active=undefined
      previous=-1
    }
    if(boss===undefined||stage<=0||age>=launchAt+.14||stage===previous)return
    if(active===undefined){
      active=boss
      original=GltfNodeModifiers.getOrNull(boss)
    }
    previous=stage
    GltfNodeModifiers.createOrReplace(boss,{modifiers:[...(original?.modifiers??[]),{path,material:{material:{
      $case:'pbr',pbr:{...stages[stage],bumpTexture:normal,albedoColor:Color4.White(),emissiveColor:Color3.White(),
        emissiveIntensity:3.2,metallic:.75,roughness:.42,
        transparencyMode:MaterialTransparencyMode.MTM_OPAQUE}
    }}}]})
  }
}
