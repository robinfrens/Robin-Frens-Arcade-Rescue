import {preloadSdkTextures} from './sdk-texture-loading'
import {engine,Material,MaterialTransparencyMode,MeshRenderer,TextureFilterMode,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import type {Battle,Point} from './battle'
import {burstFlight,challengeOf} from './design-challenges'

type Drop={serial:number;from:Point;at:Point;landsAt:number}
type DropFrame={clock:object;time:number;halfExtent:number;bursts:Drop[]}
type World=(x:number,y:number,z:number)=>Vector3
type Camera={eye:Vector3;look:Vector3}
type Picture={card:Entity;mark:Entity;height:number;art:number;warning:number}

const flightWidth=.49,floorHeight=.071,fadeSeconds=.22
const flightFrames=24,contactFrames=8,warningTail=.34
const flat=Quaternion.fromEulerDegrees(90,0,0)
const unit=(value:number)=>Math.min(1,Math.max(0,value))
const ease=(value:number)=>{const t=unit(value);return t*t*(3-2*t)}
const mix=(from:number,to:number,t:number)=>from+(to-from)*t

export function sdkShipDropFrame(battle:Battle):DropFrame|undefined {
  const run=challengeOf(battle)
  if(!run?.campaign||run.outcome)return
  const pressure=run.rom4?run.runeCycle:run.id==='rom-1'?run.ranged:undefined
  if(pressure?.squareHalfExtent===undefined)return
  return {clock:run,time:run.time,halfExtent:pressure.squareHalfExtent,bursts:pressure.bursts}
}

export function sdkShipDropOwns(frame:DropFrame|undefined,id:string) {
  return !!frame&&/^trial-pursuit-\d+-(?:orb|warning|impact)-/.test(id)
}

export function shipDropSample(time:number,landsAt:number,serial:number,halfExtent:number) {
  const after=time-landsAt,t=unit(1+after/burstFlight),tail=after/fadeSeconds
  const warning=after<0?Math.min(flightFrames-1,Math.floor(t*flightFrames)):
    tail<warningTail?flightFrames+Math.min(contactFrames-1,Math.floor(tail/warningTail*contactFrames)):-1
  return {t,tail,warning,art:(serial-1)%4,
    size:mix(flightWidth,2*halfExtent,ease((t-.86)/.14))*(1-ease((tail-.38)/.62))}
}

function plane(){
  const entity=engine.addEntity()
  Transform.create(entity)
  VisibilityComponent.create(entity,{visible:false})
  return entity
}

function uvs(index:number,columns:number,rows:number,inset:number){
  const col=index%columns,row=Math.floor(index/columns)
  const left=(col+inset)/columns,right=(col+1-inset)/columns
  const bottom=1-(row+1-inset)/rows,top=1-(row+inset)/rows
  const front=[left,bottom,right,bottom,right,top,left,top]
  return [...front,...front]
}

function visible(entity:Entity,show:boolean){
  if(VisibilityComponent.get(entity).visible!==show)VisibilityComponent.getMutable(entity).visible=show
}

export function createSdkShipImpact(at:World){
  const live=new Map<number,Picture>()
  let clock:object|undefined,time=-Infinity
  const artPath='assets/ui/ship-drops.png', signalPath='assets/ui/ship-drop-warning.png'
  const textureReady=preloadSdkTextures([artPath,signalPath])
  const art=Material.Texture.Common({src:artPath,filterMode:TextureFilterMode.TFM_POINT})
  const signal=Material.Texture.Common({src:signalPath,filterMode:TextureFilterMode.TFM_BILINEAR})
  const warningSurface={transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false,metallic:0,roughness:1}
  const bakedWarning={...warningSurface,texture:signal,emissiveTexture:signal,
    albedoColor:Color4.create(0,0,0,1),emissiveColor:Color3.White(),emissiveIntensity:.85}
  const plainWarning={...warningSurface,albedoColor:Color4.create(1,.40,.055,.32),
    emissiveColor:Color3.create(1,.40,.055),emissiveIntensity:.35}
  function makePicture():Picture {
    const card=plane(),mark=plane()
    MeshRenderer.setPlane(card,uvs(0,4,1,.5/32))
    MeshRenderer.setPlane(mark)
    Material.setBasicMaterial(card,{texture:art,diffuseColor:Color4.White(),castShadows:false})
    Material.setPbrMaterial(mark,plainWarning)
    // A negative frame means the mark still uses the plain SDK material.
    return {card,mark,height:0,art:0,warning:-1}
  }
  const spare=[makePicture()]
  function recycle(serial:number,picture:Picture){
    visible(picture.card,false);visible(picture.mark,false)
    live.delete(serial);spare.push(picture)
  }
  return (frame:DropFrame|undefined,shipHeight:number|undefined,camera:Camera)=>{
    if(frame?.clock!==clock||(frame?.time??-Infinity)<time){
      for(const [serial,picture] of live)recycle(serial,picture)
    }
    clock=frame?.clock;time=frame?.time??-Infinity
    if(!frame)return
    for(const [serial,picture] of live){
      if(!frame.bursts.some(burst=>burst.serial===serial))recycle(serial,picture)
    }
    if(!frame.bursts.length)return
    const facing=Quaternion.lookRotation(Vector3.subtract(camera.look,camera.eye))
    for(const burst of frame.bursts){
      const {t,tail,warning,art,size}=shipDropSample(time,burst.landsAt,burst.serial,frame.halfExtent)
      let picture=live.get(burst.serial)
      if(tail>=1){
        if(picture)recycle(burst.serial,picture)
        continue
      }
      if(!picture){
        picture=spare.pop()??makePicture()
        picture.height=shipHeight??1.81;live.set(burst.serial,picture)
      }
      const oscillation=Math.sin(2*Math.PI*t)
      // Match the web card's local Z then X turns. Positive world Z mirrors its pitch.
      const roll=Quaternion.fromRotationYawPitchRoll(0,0,.13+.46*oscillation)
      const pitch=Quaternion.fromRotationYawPitchRoll(0,-.24*oscillation,0)
      const tilt=Quaternion.multiply(roll,pitch)
      const flight=Quaternion.multiply(facing,tilt),card=Transform.getMutable(picture.card)
      card.position=at(mix(burst.from.x,burst.at.x,t),mix(picture.height,floorHeight,t)+3.04*t*(1-t),mix(burst.from.z,burst.at.z,t))
      card.rotation=Quaternion.slerp(flight,flat,ease((t-.62)/.33))
      card.scale=Vector3.create(size,size,1)
      if(picture.art!==art){
        MeshRenderer.setPlane(picture.card,uvs(art,4,1,.5/32));picture.art=art
      }
      visible(picture.card,textureReady(artPath))
      if(warning>=0){
        const mark=Transform.getMutable(picture.mark),width=2*frame.halfExtent
        mark.position=at(burst.at.x,tail<0?.048:.064,burst.at.z)
        mark.rotation=flat;mark.scale=Vector3.create(width,width,1)
        if(textureReady(signalPath)&&picture.warning!==warning){
          if(picture.warning<0)Material.setPbrMaterial(picture.mark,bakedWarning)
          MeshRenderer.setPlane(picture.mark,uvs(warning,8,4,2/64));picture.warning=warning
        }
      }
      visible(picture.mark,warning>=0)
    }
  }
}
