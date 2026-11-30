import {AssetLoad,engine,GltfContainer,GltfNodeModifiers,Material,MaterialTransparencyMode,TextureFilterMode,
  Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import {hammerStepState,isHammerPlatformSolid,type HammerTrial} from '../battle'
import type {Placement} from '../stage'
import baked from './pad-collapse-bake.json'

type World=(x:number,y:number,z:number)=>Vector3
type State=ReturnType<typeof hammerStepState>
type Pose=Pick<Placement,'x'|'y'|'z'|'yaw'|'pitch'|'roll'> & {halfX:number;halfZ:number;state:State}
type PadState={previous?:Pose;collapse?:{since:number;pose:Pose}}
type Fragment={id:Entity;finish?:string}
const models=baked.frames.map((_,i)=>'assets/models/sdk-rom5-cut-section-'+i+'.glb')
const styles=baked.styles.map(style=>'assets/ui/sdk-rom5-cut-'+style+'.png')
const maskPath='assets/ui/sdk-rom5-cut-emissive.png'
const color=Color3.fromHexString(baked.warningYellow)
const degrees=180/Math.PI
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const mix=(a:number,b:number,t:number)=>a+(b-a)*t

export function sdkRom5WarningSpread(trial:HammerTrial,row:number,lane:0|1) {
  const future={...trial,castTime:trial.castTime+baked.lead}
  if(isHammerPlatformSolid(hammerStepState(future,row,lane)))return 0
  let low=0,high=baked.lead
  for(let i=0;i<5;i++){
    const mid=(low+high)/2
    future.castTime=trial.castTime+mid
    if(isHammerPlatformSolid(hammerStepState(future,row,lane)))low=mid
    else high=mid
  }
  const t=clamp((1-high/baked.lead-.07)/(1-.07))
  return baked.spreadDistance*t*t*(3-2*t)
}

export function sdkRom5PadFragment(index:number,distance:number,fall:number) {
  const {direction,samples}=baked.frames[index]
  const frame=clamp(fall)*baked.quantum,base=Math.floor(frame),alpha=frame-base
  const a=samples[base],b=samples[Math.min(base+1,baked.quantum)]
  const bias=distance-baked.spreadDistance
  return {x:mix(a[0],b[0],alpha)+direction[0]*bias,y:mix(a[1],b[1],alpha),
    z:mix(a[2],b[2],alpha)+direction[2]*bias,scale:mix(a[3],b[3],alpha)}
}

function visible(id:Entity,value:boolean) {
  if(VisibilityComponent.get(id).visible!==value)VisibilityComponent.getMutable(id).visible=value
}

function newFragments():Fragment[] {
  return models.map(src=>{
    const id=engine.addEntity()
    Transform.create(id)
    VisibilityComponent.create(id,{visible:false})
    GltfContainer.create(id,{src,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
    return {id}
  })
}

export function createSdkRom5PadCollapse(at:World) {
  AssetLoad.create(engine.addEntity(),{assets:[...models,...styles,maskPath]})
  const texture=(src:string)=>Material.Texture.Common({src,filterMode:TextureFilterMode.TFM_POINT})
  const palette=styles.map(texture),emissiveTexture=texture(maskPath)
  const tracked=new Map<string,PadState>(),groups:Fragment[][]=[]
  let priorTrial:HammerTrial|undefined,priorRow=-1,priorTime=-1,used=0

  function start(trial:HammerTrial|undefined) {
    if(!trial||trial!==priorTrial||trial.highestRow<priorRow||trial.castTime<priorTime)tracked.clear()
    priorTrial=trial
    priorRow=trial?.highestRow??-1
    priorTime=trial?.castTime??-1
    used=0
  }

  function draw(id:string,pose:Pose,style:number,gate:boolean,trial:HammerTrial,row:number,lane:0|1) {
    if(gate)return false
    const state=tracked.get(id)??{}
    const solid=isHammerPlatformSolid(pose.state),time=trial.castTime
    if(state.previous?.state==='flash'&&!solid)state.collapse={since:time,pose:state.previous}
    if(solid||time-(state.collapse?.since??Infinity)>=baked.collapseTime)state.collapse=undefined
    const collapse=state.collapse
    state.previous=pose.state!=='off'||collapse?pose:undefined
    if(state.previous||collapse)tracked.set(id,state)
    else tracked.delete(id)
    const distance=collapse?baked.spreadDistance:pose.state==='flash'?sdkRom5WarningSpread(trial,row,lane):0
    if(distance<=0)return false
    const where=collapse?.pose??pose,fall=collapse ? (time-collapse.since)/baked.collapseTime : 0
    const group=groups[used]??(groups[used]=newFragments())
    used++
    const bright=.5+.5*Math.sin(time*40),fade=1-fall
    const glow=Math.round((.11+1.04*bright)*fade*32)/32
    const opacity=Math.round((.07+.32*bright)*fade*60)/60
    const finish=style+'/'+glow+'/'+opacity
    const rotation=Quaternion.fromEulerDegrees((where.pitch??0)*degrees,180-where.yaw*degrees,-(where.roll??0)*degrees)
    const tilt=Quaternion.fromEulerDegrees((where.pitch??0)*degrees,-where.yaw*degrees,-(where.roll??0)*degrees)
    const center=at(where.x,where.y,where.z)
    for(const [i,fragment] of group.entries()){
      const sample=sdkRom5PadFragment(i,distance,fall)
      const delta=Vector3.rotate({x:sample.x*where.halfX*2,y:sample.y,z:-sample.z*where.halfZ*2},tilt)
      const transform=Transform.getMutable(fragment.id)
      transform.position=Vector3.add(center,delta)
      transform.rotation=rotation
      transform.scale={x:where.halfX*2*sample.scale,y:sample.scale,z:where.halfZ*2*sample.scale}
      if(fragment.finish!==finish){
        fragment.finish=finish
        GltfNodeModifiers.createOrReplace(fragment.id,{modifiers:[
          {path:'SectionSurface',material:{material:{$case:'pbr',pbr:{
            texture:palette[style],emissiveTexture,emissiveColor:color,emissiveIntensity:glow,
            albedoColor:Color4.White(),metallic:0,roughness:.83,castShadows:false
          }}}},
          {path:'SectionHaze',castShadows:false,material:{material:{$case:'pbr',pbr:{
            albedoColor:Color4.create(0,0,0,opacity),emissiveColor:color,emissiveIntensity:1,metallic:0,roughness:1,
            transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false
          }}}}
        ]})
      }
      visible(fragment.id,sample.scale>0)
    }
    return true
  }

  function finish() {
    for(let i=used;i<groups.length;i++)for(const fragment of groups[i])visible(fragment.id,false)
  }

  return {start,draw,finish}
}
