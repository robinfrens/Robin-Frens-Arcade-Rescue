import type {prepareConduitTubes} from './conduit-tubes'
import {engine,Material,MeshRenderer,Transform,VisibilityComponent} from '@dcl/sdk/ecs'
import {Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import type {Battle} from './battle'
import {runeSpots} from './design-challenges'
import {shieldIsUp,shieldRunesOpen,shieldVolume} from './rom4-state'
import {rom4FractureEdge,rom4Visible,sdkRom4Gltf,type Rom4Camera,type Rom4Run,type Rom4World} from './sdk-rom4-shell'
import sockets from './rune-pulse-sockets.json'

const speedScale=2, gather=.12, crossing=.18
const unit=(n:number)=>Math.max(0,Math.min(1,n))
const smooth=(x:number,a:number,b:number)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t)}

export function rom4RuneLinkFrame(run:Rom4Run) {
  const cycle=run.runeCycle, shield=run.rom4
  if(!cycle||!shield||cycle.progress<2||cycle.firstPulseAt===undefined||cycle.anchor===undefined)return
  const shatter=run.beat==='restore'?shield.shatter:undefined
  if(!(run.beat==='void'&&shieldIsUp(run))&&!shatter)return
  const first=cycle.pair?.find(index=>index!==cycle.anchor)
  if(first===undefined)return
  const firstAge=(run.time-cycle.firstPulseAt)/speedScale, hitAge=(run.time-(cycle.hitAt??Infinity))/speedScale
  const discharge=hitAge-crossing
  return {first,second:cycle.anchor,firstAge,hitAge,discharge,shatter,
    firstFlow:smooth(firstAge,0,gather),
    firstFlash:1-smooth(firstAge,gather,.36)+(hitAge>=0?1-smooth(hitAge,0,.26):0),
    firstEmber:.65*(1-smooth(hitAge,.28,.60)),
    secondFlow:smooth(discharge,0,.09),
    secondFlash:discharge>=0?2.65*(1-smooth(discharge,.07,.37)):0}
}

const atSocket=(index:number)=>{
  const site=runeSpots[index],[x,y,z]=sockets[index]
  return {x:site.x+x,y,z:site.z+z}
}

export function createSdkRom4Link(at:Rom4World,tubes:ReturnType<typeof prepareConduitTubes>) {
  const {first,bridge,core,braids}=tubes
  const ribbons=[first,bridge,core,...braids]
  const locks=Array.from({length:2},()=>{
    const model=sdkRom4Gltf('lock'),hole=engine.addEntity()
    Transform.create(hole,{parent:model,position:Vector3.create(0,0,.025),scale:Vector3.create(.048,.048,.048)})
    MeshRenderer.setSphere(hole)
    Material.setBasicMaterial(hole,{diffuseColor:Color4.fromHexString('#493047'),castShadows:false})
    VisibilityComponent.create(hole,{visible:false})
    return {model,hole}
  })
  let hadLayer=false
  return (battle:Battle,run:Rom4Run|undefined,camera:Rom4Camera)=>{
    const {eye}=camera,cycle=run?.runeCycle
    const locked=run&&shieldIsUp(run)&&(run.beat==='center'||run.beat==='windup'||run.beat==='void'&&!shieldRunesOpen(run))
    const frame=run&&rom4RuneLinkFrame(run)
    if(!locked&&!frame&&!hadLayer)return
    hadLayer=!!(locked||frame)
    for(const [i,{model,hole}] of locks.entries()){
      const index=locked?cycle?.pair?.[i]:undefined
      rom4Visible(model,index!==undefined);rom4Visible(hole,index!==undefined)
      if(index===undefined||!run)continue
      const {x,z}=runeSpots[index],y=.39+Math.sin(run.time*4)*.04
      const tr=Transform.getMutable(model)
      tr.position=at(x,y,z)
      tr.rotation=Quaternion.lookRotation({x:eye.x-x,y:eye.y-y,z:eye.z-z})
    }
    if(!run||!frame){
      for(const ribbon of ribbons)ribbon.conceal()
      return
    }
    const a=atSocket(frame.first),b=atSocket(frame.second),center=shieldVolume(battle,run)
    const edge=rom4FractureEdge(center,eye)
    if(frame.shatter){
      const {x,y,z}=frame.shatter.center
      edge.x+=x-center.x;edge.y+=y-center.y;edge.z+=z-center.z
    }
    // RuneFace owns both floor inlays.
    first.draw(a,edge,frame.firstAge-gather)
    bridge.draw(a,b,frame.hitAge)
    core.draw(b,edge,frame.discharge)
    for(const strand of braids)strand.draw(b,edge,frame.discharge)
  }
}
