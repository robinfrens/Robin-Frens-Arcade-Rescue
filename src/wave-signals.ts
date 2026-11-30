import {engine, GltfContainer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Quaternion, type Vector3} from '@dcl/sdk/math'
import type {Battle} from './battle'
import {wallAttackOf} from './design-challenges'
import {createWallSignals as createOriginalWallSignals} from './sdk-wall-warning'

type At = (x:number,y:number,z:number)=>Vector3
type WallAttack = NonNullable<ReturnType<typeof wallAttackOf>>
const count=20, columns=80
const bankModel='assets/models/sdk-rom1-floor-bank.glb'
const gltfRotation=Quaternion.fromEulerDegrees(0,180,0)
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const smooth=(a:number,b:number,n:number)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t)}

// The three seeded relief profiles from web/membrane-response.js.
function reliefProfile(seed:number) {
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const profile=Float32Array.from({length:columns},()=>.17+.08*random())
  function peak(x:number,left:number,right:number,force:number){
    for(let i=Math.max(0,Math.floor(x-left));i<Math.min(columns,x+right);i++){
      const d=(i-x)/(i<x?left:right)
      const shape=Math.max(0,1-d*d)
      profile[i]=Math.max(profile[i],.18+force*shape*(.84+.16*random()))
    }
  }
  for(let start=0;start<columns;){
    const length=Math.min(columns-start,5+Math.floor(5*random()))
    const offset=Math.min(length-1,Math.floor(length*(.2+.61*random())))
    peak(start+offset,1.1+2.2*random(),1+2.5*random(),.52+.28*random())
    if(length>=7)peak(start+(offset+3)%length,.7+random(),.8+random(),.22+.17*random())
    start+=length
  }
  return profile
}
const profiles=[0x741b02,0x2b9f85,0xb7d173].map(reliefProfile)

export function wallFloorBank(attack?:WallAttack) {
  if(!attack||attack.charge<=.009)return undefined
  const step=2*attack.halfX/count
  const sections=Array.from({length:count},(_,section)=>{
    const x=-attack.halfX+(section+.5)*step
    let sum=0
    for(let i=section*(columns/count);i<(section+1)*(columns/count);i++){
      const columnX=-attack.halfX+(i+.5)*2*attack.halfX/columns
      let pressure=0,share=0
      for(const [j,actor] of attack.centers.entries()){
        const distance=Math.hypot(columnX-actor.x,actor.z-attack.wall)
        const load=smooth(distance-.14,distance+.25,attack.radius)*attack.retained[j]
        pressure+=profiles[j][i]*load
        share+=load
      }
      sum+=Math.round(255*pressure/Math.max(1,share))/255
    }
    const relief=sum/(columns/count)
    return {x,height:(.185+.088*relief)*attack.charge}
  })
  return {sections,depth:.30+.45*attack.charge,step,wall:attack.wall}
}

export function createWallSignals(at:At) {
  const drawWarning=createOriginalWallSignals(at,false)
  const bank=Array.from({length:count},()=>{
    const entity=engine.addEntity()
    Transform.create(entity,{rotation:gltfRotation})
    VisibilityComponent.create(entity,{visible:false})
    GltfContainer.create(entity,{src:bankModel,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
    return entity
  })
  let bankVisible=false
  return (battle?:Battle)=>{
    drawWarning(battle)
    const attack=battle&&wallAttackOf(battle)
    const frame=wallFloorBank(attack)
    if(bankVisible!==!!frame) {
      bankVisible=!!frame
      for(const entity of bank)VisibilityComponent.getMutable(entity).visible=bankVisible
    }
    if(!frame)return
    for(const [i,{x,height}] of frame.sections.entries()){
      const pose=Transform.getMutable(bank[i])
      pose.position=at(x,-.002,frame.wall)
      pose.scale={x:frame.step,y:height,z:frame.depth}
    }
  }
}
