import {engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3, Color4, Quaternion, type Vector3} from '@dcl/sdk/math'
import {closeStrike, type Battle} from './battle'
import {hammerStrikeView} from './effects'
import socket from './hammer-socket.json'

type At = (x:number,y:number,z:number)=>Vector3
const flat = Quaternion.fromEulerDegrees(-90, 0, 0)
const texture = Material.Texture.Common({src:'assets/ui/close-strike.png'})
const strikeSize = closeStrike.radius * 2
const clamp = (value:number)=>Math.max(0,Math.min(1,value))
const lerp = (from:number,to:number,time:number)=>from+(to-from)*time
function smooth(lo:number,hi:number,value:number) {
  const time = clamp((value-lo)/(hi-lo))
  return time*time*(3-2*time)
}

function plane() {
  const entity=engine.addEntity()
  Transform.create(entity)
  VisibilityComponent.create(entity,{visible:false})
  let previousFrame=-1, previousAlpha=-1
  return {
    transform:()=>Transform.getMutable(entity),
    show(frame:number,opacity:number) {
      const alpha=Math.round(255*clamp(opacity))
      if(VisibilityComponent.get(entity).visible!==(alpha>0))VisibilityComponent.getMutable(entity).visible=alpha>0
      if(!alpha) return
      if(frame!==previousFrame) {
        const u=(frame%8*128+2)/1024, v=1-(Math.floor(frame/8)*128+2)/1024
        const size=124/1024
        const uv=[u,v-size,u+size,v-size,u+size,v,u,v]
        MeshRenderer.setPlane(entity,[...uv,...uv])
        previousFrame=frame
      }
      if(alpha!==previousAlpha) {
        Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),emissiveIntensity:1,
          albedoColor:Color4.create(0,0,0,alpha/255),metallic:0,roughness:1,castShadows:false,
          transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
        previousAlpha=alpha
      }
    }
  }
}

export function closeStampFrame(distance:number) {
  return Math.min(32,Math.max(0,Math.round(distance/.05)))
}

export function createSdkCloseStrike(at:At) {
  const warning=plane(), flying=plane(), crack=plane()
  const chips=Array.from({length:6},()=>{
    const entity=engine.addEntity()
    Transform.create(entity)
    MeshRenderer.setBox(entity)
    Material.setPbrMaterial(entity,{albedoColor:Color4.fromHexString('#48474fff'),roughness:.95,metallic:0,castShadows:false})
    VisibilityComponent.create(entity,{visible:false})
    return entity
  })
  return (battle:Battle)=>{
    const strike=hammerStrikeView(battle)
    if(!strike) {
      for(const mark of [warning,flying,crack])mark.show(0,0)
      for(const chip of chips)if(VisibilityComponent.get(chip).visible) VisibilityComponent.getMutable(chip).visible=false
      return
    }
    const {aim,boss,age}=strike
    const dx=aim.x-boss.x, dz=aim.z-boss.z
    const frame=closeStampFrame(Math.hypot(dx,dz))
    const face=Quaternion.multiply(Quaternion.fromEulerDegrees(0,-Math.atan2(dz,dx)*180/Math.PI,0),flat)
    if(strike.showWarning) {
      const mark=warning.transform()
      mark.position=at(aim.x,.019,aim.z)
      mark.rotation=face
      mark.scale={x:strikeSize,y:strikeSize,z:1}
    }
    warning.show(frame,strike.showWarning ? age<0 ? .78 : 1-smooth(0,.31,age) : 0)

    const inFlight=battle.attack==='swing' && age<.09
    if(inFlight) {
      const time=clamp(battle.attackTime/closeStrike.flight)**2
      // Sampled glTF is in the browser's right-handed coordinates. The scene mirrors Z.
      const yaw=Math.PI-boss.yaw, sin=Math.sin(yaw), cos=Math.cos(yaw)
      const [x,y,z]=socket.center.map(value=>value*.8)
      const [qx,qy,qz,qw]=socket.rotation
      const faceRotation=Quaternion.multiply(Quaternion.fromEulerDegrees(0,-yaw*180/Math.PI,0),
        {x:-qx,y:-qy,z:qz,w:qw})
      const stamp=flying.transform()
      stamp.position=at(lerp(boss.x+cos*x+sin*z,aim.x,time),lerp(boss.height+y,.019,time)+.009,
        lerp(boss.z+sin*x-cos*z,aim.z,time))
      stamp.rotation=Quaternion.slerp(faceRotation,face,time)
      stamp.scale={x:lerp(socket.width*.8,strikeSize,time),y:lerp(socket.height*.8,strikeSize,time),z:1}
    }
    flying.show(age<-.04 ? 33 : frame,inFlight ? 1-smooth(0,.09,age) : 0)

    const fractured=age>=0 && age<.78
    if(fractured) {
      const spread=1.55*(.35+.65*clamp(age/.085))
      const mark=crack.transform()
      mark.position=at(aim.x,.023,aim.z)
      mark.rotation=flat
      mark.scale={x:spread,y:spread,z:1}
    }
    crack.show(34,fractured ? 1-smooth(.32,.78,age) : 0)
    for(const [index,chip] of chips.entries()) {
      const flight=clamp(age/(.24+index*.028))
      const visible=fractured && age<.39 && flight<1
      if(VisibilityComponent.get(chip).visible!==visible)VisibilityComponent.getMutable(chip).visible=visible
      if(!visible)continue
      const angle=index*2.4+.34, radius=.11+index*.022+flight*(.17+.04*(index%3))
      const size=(.072+.009*(index%3))*(1-smooth(.76,1,flight))
      const box=Transform.getMutable(chip)
      box.position=at(aim.x+Math.cos(angle)*radius,.018+(.10+.03*(index%3))*4*flight*(1-flight),aim.z-Math.sin(angle)*radius)
      box.rotation=Quaternion.fromEulerDegrees(-51.6*flight,-angle*180/Math.PI,31.5*flight)
      box.scale={x:size,y:size*.45,z:size*.85}
    }
  }
}
