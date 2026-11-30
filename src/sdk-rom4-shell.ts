import {createSdkRom4ShellContact,type Rom4ShellContactInput} from './sdk-rom4-shell-contact'
import {engine,GltfContainer,GltfNodeModifiers,Material,MaterialTransparencyMode,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import type {Battle} from './battle'
import type {challengeOf} from './design-challenges'
import {shieldCollapseAge,shieldIsUp,shieldRadius,shieldResolution,shieldRuneImpactAt,shieldVolume} from './rom4-state'
import {approachBudget,firstRuneContact,gatherAt,stampAt,stanceTime} from './rom4-timing.mjs'
import impactColors from './rom4-shield-impact-colors.json'

export type Rom4Run=NonNullable<ReturnType<typeof challengeOf>>
export type Rom4Camera={eye:Vector3;look:Vector3}
export type Rom4World=(x:number,y:number,z:number)=>Vector3
export const rom4VfxAssets='assets/rom4-vfx/'
const unit=(n:number)=>Math.max(0,Math.min(1,n))
const impactColor={ripple:Color3.fromArray(impactColors.ripple),reflected:Color3.fromArray(impactColors.reflected),
  shard:Color3.fromArray(impactColors.shard)}
const toDegrees=180/Math.PI
const pulseHeat=[0,.45,.8,1]
export const rom4ShellTextures = {
  base: rom4VfxAssets + 'shell.png',
  ink: 'assets/ui/sdk-rom4-ink.png'
}

export function rom4ShellUvs(tile:number) {
  const x=tile%4,y=Math.floor(tile/4),pad=2.5/128
  const left=(x+pad)/4,right=(x+1-pad)/4
  const bottom=1-(y+1-pad)/8,top=1-(y+pad)/8
  const front=[left,bottom,right,bottom,right,top,left,top]
  return [...front,...front]
}

export function rom4InkTile(age:number,timeToGather:number) {
  if(age>=stampAt)return
  if(age<gatherAt){
    // Traverse the existing ambient frames without a jump from the last frame to the first.
    // End on 7 just before the gathered charge begins with 8.
    const elapsed=Math.floor(8*Math.max(0,timeToGather)/(gatherAt+1))
    const phase=((7-elapsed)%14+14)%14
    return Math.min(phase,14-phase)
  }
  return 8+Math.round(23*unit((age-gatherAt)/(stampAt-gatherAt)))
}

function rom4TimeToGather(shield:NonNullable<Rom4Run['rom4']>,time:number) {
  const raisedAt=shield.shieldAt??time,approach=shield.approach
  const liftAt=shield.liftAt??(approach?approach.at+approach.duration+stanceTime:raisedAt)
  return Math.max(liftAt,raisedAt+approachBudget)+gatherAt-time
}

export function rom4ShellProjection(center:Vector3,eye:Vector3,radius:number) {
  const direction=Vector3.subtract(eye,center),distance=Vector3.length(direction)
  if(distance<=radius+.03)return
  // Put the transparent plane in front of the boss while retaining the projected sphere outline.
  const depth=radius*.57,forward=Vector3.scale(direction,1/distance)
  return {position:Vector3.add(center,Vector3.scale(forward,depth)),rotation:Quaternion.lookRotation(forward),
    diameter:(2*radius*(distance-depth))/Math.sqrt(distance*distance-radius*radius)}
}

export function rom4ShellFrame(battle:Battle,run:Rom4Run) {
  const shield=run.rom4
  if(!shield)return
  const cycle=run.runeCycle, now=run.time
  const resolution=shieldResolution(run), progress=resolution?.progress??0
  const healing=shield.healAt!==undefined&&!!resolution
  const shattering=shield.shatter!==undefined&&!!resolution
  const raised=shieldIsUp(run), shell=raised&&!shattering
  const center=shieldVolume(battle,run), rise=unit((now-(shield.shieldAt??Infinity))/.36)
  const impactAge=now-(shield.impact?.at??Infinity)
  const runeAge=now-(shieldRuneImpactAt(run)??Infinity)
  const heat=healing?.8:Math.max(0,impactAge>=0?1-impactAge*5:0,runeAge>=0?1-runeAge*4:0)
  const opacity=(healing?1-progress*.65:Math.min(1,rise*2.5))*(resolution?.alpha??1)
  const firstCrack=shell&&!healing&&cycle?.firstPulseAt!==undefined&&now>=cycle.firstPulseAt+firstRuneContact
  const deepCrack=firstCrack&&cycle?.secondLanded===true
  return {center,raised,shell,shattering,healing,impactAge,heat,opacity,progress,firstCrack,deepCrack,
    scale:healing?Math.max(.01,(1-progress)**.8):1,shardOpacity:(1-progress)*(resolution?.alpha??1)}
}

export function sdkRom4Gltf(name:string) {
  const entity=engine.addEntity()
  Transform.create(entity)
  GltfContainer.create(entity,{src:`${rom4VfxAssets}${name}.glb`,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  VisibilityComponent.create(entity,{visible:false})
  return entity
}

export function rom4Visible(entity:Entity,value:boolean) {
  if(VisibilityComponent.get(entity).visible!==value)VisibilityComponent.getMutable(entity).visible=value
}

function localShellPoint(direction:Vector3) {
  const {x,y,z}=Vector3.normalize(direction)
  return {x,y,z}
}

function applyImpactMaterial(entity:Entity,color:Color3,alpha:number) {
  GltfNodeModifiers.createOrReplace(entity,{modifiers:[{path:'',castShadows:false,
    material:{material:{$case:'pbr',pbr:{albedoColor:Color4.create(0,0,0,alpha),emissiveColor:color,
      emissiveIntensity:1,castShadows:false,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND}}}}]})
}

export function rom4FractureEdge(center:Vector3,eye:Vector3) {
  // The junction [.02,-.05] in the approved first branch follows the eye on the sphere.
  const forward=localShellPoint(Vector3.subtract(eye,center))
  const side=localShellPoint(Vector3.cross(Vector3.Up(),forward))
  const top=Vector3.cross(forward,side)
  const z=Math.sqrt(1-.02**2-.05**2), radius=shieldRadius*1.009
  return {x:center.x+radius*(forward.x*z+side.x*.02-top.x*.05),
    y:center.y+radius*(forward.y*z+side.y*.02-top.y*.05),
    z:center.z+radius*(forward.z*z+side.z*.02-top.z*.05)}
}

function applyRom4ShellMaterial(entity:Entity,texture:ReturnType<typeof Material.Texture.Common>,alpha:number) {
  Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),
      emissiveIntensity:.93,albedoColor:Color4.create(0,0,0,alpha),metallic:0,roughness:1,castShadows:false,
      transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
}

export function primeRom4Shell(at:Rom4World, contactTextures:readonly string[]) {
  // Bind the projection materials while the preview is still in VOID.
  for (const path of [rom4ShellTextures.base,rom4ShellTextures.ink,...contactTextures]) {
    const primer=engine.addEntity()
    Transform.create(primer,{position:at(0,-48,0)})
    MeshRenderer.setPlane(primer,rom4ShellUvs(0))
    applyRom4ShellMaterial(primer,Material.Texture.Common({src:path}),1)
  }
}

export function createSdkRom4Shell(at:Rom4World, textureReady:(path:string)=>boolean) {
  const drawContact=createSdkRom4ShellContact(textureReady)
  const shell=engine.addEntity(),first=sdkRom4Gltf('cracks'), deep=sdkRom4Gltf('cracks-deep')
  const shards=Array.from({length:14},()=>sdkRom4Gltf('shard'))
  const ripple=sdkRom4Gltf('ripple'), reflected=sdkRom4Gltf('reflected')
  Transform.create(shell)
  VisibilityComponent.create(shell,{visible:false})
  MeshRenderer.setPlane(shell,rom4ShellUvs(0))
  const shellTexture=Material.Texture.Common({src:rom4ShellTextures.base})
  const inkTexture=Material.Texture.Common({src:rom4ShellTextures.ink})
  function shellMaterial(alpha:number,ink=false){
    const texture=ink?inkTexture:shellTexture
    applyRom4ShellMaterial(shell,texture,alpha)
  }
  shellMaterial(0)
  let previousTile=0,previousShellAlpha=0,previousShardAlpha=-1,previousRingAlpha=-1,previousShotAlpha=-1
  let previousInk=false
  const hidden=[shell,first,deep,ripple,reflected,...shards]
  const pose=(id:Entity,position:Vector3,rotation:Quaternion,scale:number)=>{
    const tr=Transform.getMutable(id)
    tr.position=position; tr.rotation=rotation; tr.scale=Vector3.create(scale,scale,scale)
  }
  return (battle:Battle,run:Rom4Run|undefined,camera:Rom4Camera,contact?:Rom4ShellContactInput)=>{
    const shield=run?.rom4, frame=run&&rom4ShellFrame(battle,run)
    if(!shield||!run||!frame){
      for(const entity of hidden)rom4Visible(entity,false)
      drawContact()
      return
    }

    const {center,raised,shattering,healing,impactAge,heat,opacity,progress,scale}=frame
    const world=at(center.x,center.y,center.z), eye=at(camera.eye.x,camera.eye.y,camera.eye.z)
    const orient=Quaternion.lookRotation(Vector3.subtract(eye,world))
    const projection=frame.shell&&opacity>0?rom4ShellProjection(world,eye,shieldRadius*scale):undefined
    let split=false,ready=!!projection
    if(projection){
      const phase=Math.floor(run.time*4.2/(Math.PI*2)*8)%8
      const warm=pulseHeat.reduce((best,value,i)=>Math.abs(value-heat)<Math.abs(pulseHeat[best]-heat)?i:best,0)
      const casting=!run.outcome&&['center','windup','void'].includes(run.beat)
      const inkTile=casting?rom4InkTile(shieldCollapseAge(run)??-1,rom4TimeToGather(shield,run.time)):undefined
      const ink=inkTile!==undefined&&textureReady(rom4ShellTextures.ink)
      ready=ink||textureReady(rom4ShellTextures.base)
      const tile=ink&&inkTile!==undefined?inkTile:warm*8+phase,alpha=Math.round(opacity*64)/64
      pose(shell,projection.position,projection.rotation,projection.diameter)
      if(previousTile!==tile){
        MeshRenderer.setPlane(shell,rom4ShellUvs(tile))
        previousTile=tile
      }
      if(previousShellAlpha!==alpha||previousInk!==ink){
        shellMaterial(alpha,ink)
        previousShellAlpha=alpha
        previousInk=ink
      }
      const contactWorld=contact?{...contact,surface:at(contact.surface.x,contact.surface.y,contact.surface.z)}:undefined
      const skin=ready?{projection,eye,opacity:alpha}:undefined
      split=drawContact(skin,contactWorld)
    } else drawContact()
    rom4Visible(shell,ready&&!split)
    for(const [entity,visible] of [[first,frame.firstCrack],[deep,frame.deepCrack]] as const){
      rom4Visible(entity,visible)
      if(visible)pose(entity,world,orient,shieldRadius*1.009)
    }
    const impact=shield.impact
    const showRing=frame.shell&&!healing&&!!impact&&impactAge>=0&&impactAge<.38
    const showShot=raised&&!!impact&&impactAge>=0&&impactAge<.40
    rom4Visible(ripple,showRing)
    rom4Visible(reflected,showShot)
    if(impact&&showRing){
      const {normal}=impact, r=shieldRadius+.04, alpha=Math.round(64*(1-impactAge/.38))/64
      pose(ripple,at(center.x+normal.x*r,center.y+normal.y*r,center.z+normal.z*r),
        Quaternion.fromToRotation(Vector3.Backward(),normal),.10+impactAge*2.4)
      if(previousRingAlpha!==alpha){
        applyImpactMaterial(ripple,impactColor.ripple,alpha)
        previousRingAlpha=alpha
      }
    }
    if(impact&&showShot){
      const {from,direction}=impact, t=impactAge*9, alpha=Math.round(64*(1-impactAge/.40))/64
      pose(reflected,at(from.x+direction.x*t,from.y+direction.y*t,from.z+direction.z*t),Quaternion.Identity(),1)
      if(previousShotAlpha!==alpha){
        applyImpactMaterial(reflected,impactColor.reflected,alpha)
        previousShotAlpha=alpha
      }
    }
    const origin=shield.shatter?.center
    const flight=.58*(1-(1-progress)**1.6), alpha=Math.round(frame.shardOpacity*64)/64
    const yaw=shattering&&alpha>0?Quaternion.fromAngleAxis(-run.time*4*toDegrees,Vector3.Up()):undefined
    for(const [i,shard] of shards.entries()){
      rom4Visible(shard,shattering&&alpha>0)
      if(!yaw||!origin)continue
      const angle=i*2*Math.PI/shards.length,r=shieldRadius+flight*(1.6+i%3)
      // THREE Euler XYZ, conjugated by the reflection of the Web Z axis into SDK space.
      const pitch=Quaternion.fromAngleAxis(-(run.time*8+i)*toDegrees,Vector3.Right())
      const roll=Quaternion.fromAngleAxis(angle*toDegrees,Vector3.Forward())
      pose(shard,at(origin.x+Math.sin(angle)*r,origin.y+Math.sin(i*2)*.87+flight*.6-flight**2*2,
        origin.z-Math.cos(angle)*r),Quaternion.multiply(Quaternion.multiply(pitch,yaw),roll),1-progress*.85)
      if(previousShardAlpha!==alpha)applyImpactMaterial(shard,impactColor.shard,alpha)
    }
    previousShardAlpha=shattering?alpha:-1
  }
}
