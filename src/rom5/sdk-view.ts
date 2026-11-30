import {createSdkRom5ClawCollar} from './claw-collar'
import {createSdkRom5Chains} from './chain-hardware'
import {createSdkRom5Hardware} from './hardware'
import {engine,Material,MaterialTransparencyMode,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,type Vector3} from '@dcl/sdk/math'
import type {Battle} from '../battle'
import {portraitPhases,portraitStretch,portraitPanel} from './portrait-timing'

type Point = {x:number;y:number;z:number}
type World = (x:number,y:number,z:number)=>Vector3
const unit=(x:number)=>Math.max(0,Math.min(1,x))
const wave=(x:number)=>x*x*(3-2*x)

function mesh(setup:(entity:Entity)=>void) {
  const entity=engine.addEntity()
  Transform.create(entity)
  setup(entity)
  VisibilityComponent.create(entity,{visible:false})
  return entity
}
function visible(entity:Entity,show:boolean) {
  if (VisibilityComponent.get(entity).visible!==show) VisibilityComponent.getMutable(entity).visible=show
}

export function createSdkParkour(at:World) {
  const drawHardware=createSdkRom5Hardware(at)
  const drawChains=createSdkRom5Chains(at)
  const drawCollar=createSdkRom5ClawCollar()
  return (battle:Battle,claw?:Entity)=>{
    drawHardware(battle)
    drawChains(battle)
    drawCollar(battle,claw)
  }
}

type Pixel={entity:Entity;part:number;rank:number;endRank:number;u:number;v:number;size:number}

export function createSdkPortrait(at:World) {
  let planes:Entity[]|undefined
  let pixels:Pixel[]|undefined
  let impact:Point|undefined
  let hammer:Point|undefined
  let hitAt:number|undefined
  const palette=['#f9d6adff','#feedd2ff','#98598dff','#bd7c70ff','#fa9c52ff','#633b5bff']
  return (battle:Battle)=>{
    if(battle.rom5FinishAt===undefined){
      if(hitAt!==undefined){
        planes?.forEach(entity=>visible(entity,false))
        pixels?.forEach(({entity})=>visible(entity,false))
      }
      hitAt=undefined
      return
    }
    if(hitAt!==battle.rom5FinishAt){
      hitAt=battle.rom5FinishAt
      impact={...battle.boss,y:battle.boss.height}
      hammer={x:battle.player.x+.32*Math.sin(battle.player.yaw),y:battle.player.height+.47,
        z:battle.player.z+.32*Math.cos(battle.player.yaw)}
    }
    if(!planes)planes=portraitPhases.map((_,part)=>mesh(entity=>{
      MeshRenderer.setPlane(entity)
      const transform=Transform.getMutable(entity)
      transform.position=at(portraitPanel.x,portraitPanel.bottom+portraitPanel.height/2,-portraitPanel.z-.022-part*.001)
      transform.scale={x:portraitPanel.width,y:portraitPanel.height,z:1}
    }))
    if(!pixels)pixels=portraitPhases.flatMap((_,part)=>Array.from({length:part===0?52:18},(_,i)=>{
      const rank=(i+.5)/(part===0?52:18),u=((i*13)%37+.5)/37,v=((i*9)%29+.5)/29
      const entity=mesh(id=>{
        MeshRenderer.setBox(id)
        Material.setBasicMaterial(id,{diffuseColor:Color4.fromHexString(palette[(i+part*2)%palette.length]),castShadows:false})
      })
      return {entity,part,rank,endRank:.84*v+.16*u,u,v,size:.053+.046*u}
    }))
    const age=(battle.time-hitAt)/portraitStretch
    for(const [part,entity] of planes.entries()){
      const phase=portraitPhases[part]
      const opacity=unit((age-phase.start-phase.flight)/phase.peel)
      visible(entity,opacity>0)
      if(opacity>0){
        const ink=Material.Texture.Common({src:'assets/rom5/ink-'+part+'.png'})
        Material.setPbrMaterial(entity,{texture:ink,emissiveTexture:ink,emissiveColor:Color3.White(),emissiveIntensity:1,
          albedoColor:Color4.create(0,0,0,opacity),metallic:0,roughness:1,castShadows:false,
          transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
      }
    }
    for(const {entity,part,rank,endRank,u,v,size} of pixels){
      const {start,peel,flight}=portraitPhases[part]
      const depart=start+peel*rank,arrive=start+flight+peel*endRank
      const show=age>=depart && age<arrive
      visible(entity,show)
      if(!show)continue
      const t=wave(unit((age-depart)/(arrive-depart))),arch=Math.sin(t*Math.PI)
      const from=part===0?impact!:hammer!
      const x=from.x+(u-.5)*(part===0?1.5:.68),y=from.y+rank*(part===0?2.36:.70)
      const endX=portraitPanel.x+(u-.5)*portraitPanel.width,endY=portraitPanel.bottom+v*portraitPanel.height
      const p=Transform.getMutable(entity),s=size*(.7+.65*arch)
      p.position=at(x+(endX-x)*t-1.4*arch,y+(endY-y)*t+.5*arch,from.z+(-portraitPanel.z-from.z)*t)
      p.scale={x:s,y:s,z:s*.63}
      p.rotation=Quaternion.fromEulerDegrees(0,0,(u-.5)*48*arch)
    }
  }
}
