import {createPawContactCache,type PawBossPose} from './sdk-paw-contact'
import {engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3, Color4, Quaternion, Vector3} from '@dcl/sdk/math'
import type {Battle} from './battle'
import {pawLife, pawPeaks, pawTip, type PawStrike} from './paw-strike'

type Camera={eye:Vector3;look:Vector3}
type At=(x:number,y:number,z:number)=>Vector3
const steps=12, scratchFrames=32
const clamp=(n:number)=>Math.min(1,Math.max(0,n))
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const profile=(f:number)=>Math.sin(Math.PI*f)**.65
const durationFade=(t:number)=>{const n=clamp(t);return 1-n*n*(3-2*n)}
const texture=Material.Texture.Common({src:'assets/ui/paw-strike-atlas.png'})

function inkPlane() {
  const entity=engine.addEntity()
  Transform.create(entity)
  VisibilityComponent.create(entity,{visible:false})
  let oldFrame=-1,oldAlpha=-1,oldMirror=false,visible=false
  function show(frame:number,opacity:number,mirror=false) {
    const alpha=Math.round(255*clamp(opacity))
    if(visible!==(alpha>0)){
      visible=alpha>0
      VisibilityComponent.getMutable(entity).visible=visible
    }
    if(!alpha)return
    if(frame!==oldFrame||mirror!==oldMirror){
      const startU=(frame%8*64+2.5)/512,endU=startU+59/512
      const top=1-(Math.floor(frame/8)*64+2.5)/512,bottom=top-59/512
      const left=mirror?endU:startU,right=mirror?startU:endU
      const uv=[left,bottom,right,bottom,right,top,left,top]
      MeshRenderer.setPlane(entity,[...uv,...uv])
      oldFrame=frame
      oldMirror=mirror
    }
    if(alpha!==oldAlpha){
      Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),emissiveIntensity:1,
        albedoColor:Color4.create(0,0,0,alpha/255),metallic:0,roughness:1,castShadows:false,
        transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
      oldAlpha=alpha
    }
  }
  return {pose:()=>Transform.getMutable(entity),show,hide:()=>show(0,0)}
}

function tipWithOffset(strike:PawStrike, time:number, camera:Camera, gap:number) {
  const tip=pawTip(strike,time)
  if(!gap)return tip
  const tangent=Vector3.subtract(tip,pawTip(strike,Math.max(0,time-.007)))
  const side=Vector3.normalize(Vector3.cross(Vector3.subtract(camera.eye,tip),tangent))
  return Vector3.add(tip,Vector3.scale(side,gap))
}

export function createSdkPawFX(at:At) {
  const contactAt=createPawContactCache()
  const slots=Array.from({length:2},()=>({
    ribbons:Array.from({length:2},()=>Array.from({length:steps},inkPlane)),
    scratch:inkPlane()
  }))
  return (battle:Battle,camera:Camera,bossPose?:PawBossPose)=>{
    for(const [index,{ribbons,scratch}] of slots.entries()){
      const strike=battle.pawStrikes[index]
      const peak=strike?pawPeaks[strike.move]:0
      const age=strike?battle.time-strike.startedAt:-1
      const kick=strike?.move===2, start=peak-(kick?.14:.115),end=peak+.075
      for(const [layer,strip] of ribbons.entries()){
        if(!strike||age<=start||age>=end+.09){
          strip.forEach(tile=>tile.hide())
          continue
        }
        const head=Math.min(age,end),tail=Math.max(start,head-(kick?.15:.10))
        const half=layer?.014:kick?.056:.034
        const fade=(layer?.67:1)*durationFade((age-end)/.09)
        const gap=layer?(kick?.082:.057):0
        const points=Array.from({length:steps+1},(_,segment)=>{
          const f=segment/steps
          return tipWithOffset(strike,mix(tail,head,f),camera,gap*(.5+.5*profile(f)))
        })
        for(const [segment,tile] of strip.entries()){
          const a=points[segment],b=points[segment+1],delta=Vector3.subtract(b,a)
          const length=Vector3.length(delta)
          if(length<.0001){tile.hide();continue}
          const mid=Vector3.scale(Vector3.add(a,b),.5)
          const facing=Vector3.subtract(camera.eye,mid)
          const side=Vector3.normalize(Vector3.cross(facing,delta))
          if(Vector3.lengthSquared(side)<.0001){tile.hide();continue}
          const front=Vector3.cross(delta,side)
          const transform=tile.pose()
          transform.position=at(mid.x,mid.y,mid.z)
          transform.rotation=Quaternion.lookRotation(front,side)
          transform.scale=Vector3.create(length+.001,2*half*profile(Math.max(segment/steps,Math.min((segment+1)/steps,.5))),1)
          tile.show(scratchFrames+segment,fade)
        }
      }
      const progress=strike?(age-peak)/pawLife[strike.move]:-1
      const contact=strike?.contactBoss&&progress>=0&&progress<1?contactAt(strike,peak,bossPose):undefined
      if(!contact||!strike){scratch.hide();continue}
      const toward=Vector3.normalize(Vector3.subtract(camera.eye,contact))
      const center=Vector3.add(contact,Vector3.scale(toward,.13+.09*progress))
      const transform=scratch.pose(),left=strike.move===1
      transform.position=at(center.x,center.y+.035+.065*progress,center.z)
      transform.scale=Vector3.create(kick?.60:.47,kick?.31:.26,1)
      const billboard=Quaternion.lookRotation(Vector3.subtract(camera.look,camera.eye))
      const tilt=(kick?.30:left?-.83:.83)*180/Math.PI
      transform.rotation=Quaternion.multiply(billboard,Quaternion.fromEulerDegrees(0,0,tilt))
      scratch.show(Math.min(scratchFrames-1,Math.round(progress*scratchFrames)),1,left)
    }
  }
}
