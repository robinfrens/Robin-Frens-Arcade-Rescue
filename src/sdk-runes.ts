import {GltfNodeModifiers,Material,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4} from '@dcl/sdk/math'
import type {Placement} from './stage'

const states=new Set(['idle','waiting','ready','marked','blocked','discharge'])

export type SdkRuneFinish={model:string;texture:string;glow:number;emissive?:string}

export function sdkRuneFinish(pose:Placement):SdkRuneFinish|undefined {
  const state=pose.runeState
  if(!state || !states.has(state) || !/^rune-[1-5]$/.test(pose.model))return
  const pulse=Math.max(0,Math.min(1,pose.runePulse??.5))
  const glow=state==='idle'?0:state==='waiting'?Math.round(pulse*24)*1.8/24:1.25
  const form=pose.rom4Rune?'slab':'plate'
  return {model:`sdk-baked-${pose.model}-${form}`,texture:`assets/sdk-runes/${pose.model}-${state}`,glow}
}

export function applySdkRuneFinish(entity:Entity,finish:SdkRuneFinish,previous?:SdkRuneFinish) {
  if(finish.texture===previous?.texture && finish.glow===previous.glow && finish.emissive===previous.emissive)return
  GltfNodeModifiers.createOrReplace(entity,{modifiers:[{
    path:'RuneFace',
    material:{material:{$case:'pbr',pbr:{
      texture:Material.Texture.Common({src:finish.texture+'-face.jpg'}),
      emissiveTexture:Material.Texture.Common({src:finish.emissive??(finish.texture+'-glow.png')}),
      albedoColor:Color4.White(),emissiveColor:Color3.White(),
      emissiveIntensity:finish.glow,metallic:.16,roughness:.74
    }}}
  }]})
}
