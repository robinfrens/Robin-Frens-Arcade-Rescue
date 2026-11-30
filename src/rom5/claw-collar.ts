import {GltfNodeModifiers,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4} from '@dcl/sdk/math'
import {canStrikeHammer,type Battle} from '../battle'
import {finalRideRow} from './return-route'

const path='CollarSurface'
const body=Color4.fromHexString('#e8c6a4ff')
const amber=Color3.fromHexString('#e4a64b'),mint=Color3.fromHexString('#64f0cc')
type Finish='idle'|'ready'

function set(entity:Entity,finish?:Finish) {
  const modifiers=(GltfNodeModifiers.getOrNull(entity)?.modifiers??[]).filter(modifier=>modifier.path!==path)
  if(finish)modifiers.push({path,material:{material:{$case:'pbr',pbr:{
    albedoColor:body,emissiveColor:finish==='ready'?mint:amber,
    emissiveIntensity:finish==='ready'?.95:.48,metallic:0,roughness:.54
  }}}})
  if(modifiers.length)GltfNodeModifiers.createOrReplace(entity,{modifiers})
  else if(GltfNodeModifiers.has(entity))GltfNodeModifiers.deleteFrom(entity)
}

export function createSdkRom5ClawCollar() {
  let previous:Entity|undefined
  let displayed:Finish|undefined
  return (battle:Battle,claw:Entity|undefined)=>{
    const trial=battle.hammerTrial
    const docked=trial?.step==='cast'&&trial.parkour?.chains?.[finalRideRow]?.arrived
    const next=claw!==undefined&&docked?claw:undefined
    if(previous!==next){
      if(previous!==undefined)set(previous)
      previous=next
      displayed=undefined
    }
    if(next===undefined)return
    const state=canStrikeHammer(battle)||trial?.cutAt!==undefined?'ready':'idle'
    if(state!==displayed){set(next,state);displayed=state}
  }
}
