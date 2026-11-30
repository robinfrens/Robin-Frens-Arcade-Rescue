import {engine,Material,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,type Vector3} from '@dcl/sdk/math'
import type {Battle,HammerTrial} from '../battle'
import type {Placement} from '../stage'
import {followPulse,type Pulse} from './pad-pulse'
import baked from './pad-appearance-bake.json'

type World=(x:number,y:number,z:number)=>Vector3
type Track={from:number;to:number;frames:number[][]}
const degrees=180/Math.PI
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t

function pose(track:Track,progress:number) {
  const cursor=Math.max(0,Math.min(baked.steps,(progress-track.from)/(track.to-track.from)*baked.steps))
  const index=Math.floor(cursor),amount=cursor-index
  const a=track.frames[index],b=track.frames[Math.min(index+1,baked.steps)]
  return a.map((value,i)=>lerp(value,b[i],amount))
}

export function sdkRom5Spark(index:number,pulse:Pulse) {
  const track=baked.stream[index],{origin,target,progress}=pulse
  const phase=progress*baked.sparkClock[0]-index*baked.sparkClock[1]
  if(phase<=0||phase>=1)return
  const [t,x,y,z,qx,qy,qz,qw]=pose(track,progress),size=track.size
  return {
    x:lerp(origin.x,target.x,t)+x,y:lerp(origin.y,target.y,t)+y,z:lerp(origin.z,target.z,t)-z,
    scale:{x:size,y:size,z:size},rotation:Quaternion.normalize(Quaternion.create(-qx,-qy,qz,qw))
  }
}

export function sdkRom5AssemblyBlock(index:number,pulse:Pulse) {
  const track=baked.forming[index],{target,progress}=pulse
  if(pulse.assemble===false||progress-baked.blockClock[0]-track.order*baked.blockClock[1]<=0)return
  const [x,y,z,sx,sy,sz,yaw]=pose(track,progress)
  return {
    x:target.x+x*target.halfX,y:target.y+y,z:target.z-z*target.halfZ,
    scale:{x:sx*target.halfX,y:sy,z:sz*target.halfZ},rotation:Quaternion.fromEulerDegrees(0,-yaw*degrees,0)
  }
}

export function replacesSdkRom5LegacyPulse(id:string,row:number) {
  return id.startsWith('cast-pad-'+row+'-pulse-') || id.startsWith('relay-'+row+'-0-pulse-') ||
    id.startsWith('relay-'+row+'-1-pulse-')
}

function finish({base,emission,power,roughness,metallic}:typeof baked.mint) {
  return {albedoColor:Color4.fromHexString(base+'ff'),emissiveColor:Color3.fromHexString(emission),emissiveIntensity:power,
    roughness,metallic,castShadows:false}
}

function cube(material:ReturnType<typeof finish>) {
  const entity=engine.addEntity()
  MeshRenderer.setBox(entity)
  Transform.create(entity)
  VisibilityComponent.create(entity,{visible:false})
  Material.setPbrMaterial(entity,material)
  return entity
}

export function createSdkRom5PadAppearance(at:World) {
  const mint=finish(baked.mint),amber=finish(baked.amber),light=finish(baked.light),plain=finish(baked.plain)
  const sparks:Entity[]=[],blocks:Entity[]=[]
  let amberFirst=false
  function place(id:Entity|undefined,pose:ReturnType<typeof sdkRom5Spark>) {
    if(id===undefined)return
    const visible=pose!==undefined
    if(VisibilityComponent.get(id).visible!==visible)VisibilityComponent.getMutable(id).visible=visible
    if(!pose)return
    const transform=Transform.getMutable(id)
    transform.position=at(pose.x,pose.y,pose.z)
    transform.scale=pose.scale
    transform.rotation=pose.rotation
  }
  return (battle:Battle,trial:HammerTrial|undefined,placements:readonly Placement[],hidden:Set<string>)=>{
    const row=(trial?.highestRow??-1)+1
    const pulse=trial&&followPulse(battle,trial,row)
    let show=false
    for(let i=0;i<baked.stream.length;i++){
      const draw=pulse&&sdkRom5Spark(i,pulse)
      if(draw){sparks[i]??=cube(mint);show=true}
      place(sparks[i],draw)
    }
    const castFromHammer=!!pulse&&row===0
    if(sparks[0]!==undefined&&castFromHammer!==amberFirst){
      amberFirst=castFromHammer
      Material.setPbrMaterial(sparks[0],castFromHammer?amber:mint)
    }
    for(let i=0;i<baked.forming.length;i++){
      const draw=pulse&&sdkRom5AssemblyBlock(i,pulse)
      if(draw){blocks[i]??=cube(baked.forming[i].lit?light:plain);show=true}
      place(blocks[i],draw)
    }
    if(show)for(const {id} of placements)if(replacesSdkRom5LegacyPulse(id,row))hidden.add(id)
  }
}
