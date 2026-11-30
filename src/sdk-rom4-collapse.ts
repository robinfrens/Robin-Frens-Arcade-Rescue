import {createSdkRom4Cracks} from './rom4-floor-lines'
import {GltfNodeModifiers,Material,MaterialTransparencyMode,Transform,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import type {Battle} from './battle'
import {shieldAirPose,shieldCollapseAge,shieldHoverDelay,shieldIsUp,shieldRadius,shieldVolume} from './rom4-state'
import {floorContactAt,gatherAt,hoverAt,launchAt,membraneAt,stampAt} from './rom4-timing.mjs'
import {createSdkRom4Deck} from './sdk-rom4-deck'
import {createSdkRom4HammerCharge} from './sdk-rom4-hammer-charge'
import {rom4Visible,sdkRom4Gltf,type Rom4Run,type Rom4World} from './sdk-rom4-shell'
import socketData from './rom4-hammer-socket.json'

type V={x:number;y:number;z:number}
const {points,directions,duration}=socketData
const pressAt=membraneAt-.14,releaseAt=membraneAt+.035,throughAt=membraneAt+.14
const up=Vector3.Up(),white=Color3.White()
const coreTextures=Array.from({length:4},(_,i)=>Material.Texture.Common({src:`assets/ui/sdk-rom4-core-${i}.png`}))
const clamp=(v:number)=>Math.max(0,Math.min(v,1))
const smooth=(v:number,a:number,b:number)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const mod=(n:number,d:number)=>(n%d+d)%d
const add=(a:V,b:V,k=1)=>({x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k})
const mix=(a:V,b:V,k:number)=>add(a,Vector3.subtract(b,a),k)

function socket(age:number,boss:Battle['boss']) {
  const index=mod(age,duration)/duration*points.length
  const low=Math.floor(index),high=(low+1)%points.length,t=index-low
  const yaw=Math.PI-boss.yaw, c=Math.cos(yaw),s=Math.sin(yaw)
  const turn=(samples:number[][])=>{
    const [x,y,z]=samples[low].map((a,j)=>a+(samples[high][j]-a)*t)
    return {x:c*x+s*z,y,z:s*x-c*z}
  }
  const direction=Vector3.normalize(turn(directions))
  const p=turn(points)
  return {head:{x:boss.x+p.x*.8,y:p.y*.8,z:boss.z+p.z*.8},direction,
    right:{x:c,y:0,z:s},forward:{x:s,y:0,z:-c}}
}

export function sdkRom4CollapseFrame(b:Battle,run:Rom4Run) {
  const age=shieldCollapseAge(run)
  if(!run.rom4||!shieldIsUp(run)||age===undefined||age<gatherAt)return
  const center=shieldVolume(b,run)
  const current=socket(shieldAirPose(run)?.time??0,b.boss)
  const launch=socket(launchAt-hoverAt+shieldHoverDelay(run),b.boss)
  const side=Vector3.normalize(add(Vector3.normalize({x:launch.head.x-b.boss.x,y:0,z:launch.head.z-b.boss.z}),launch.right,.95))
  const normal=Vector3.normalize({x:side.x*.89,y:-Math.sqrt(shieldRadius**2-.89**2),z:side.z*.89})
  const surface=add(center,normal,shieldRadius)
  const impact={x:b.boss.x+side.x*.89,y:.02,z:b.boss.z+side.z*.89}
  return {age,center,current,launch,normal,surface,impact,dropAge:run.beat==='void'?age-floorContactAt:-1}
}

export function sdkRom4CollapseOwns(run:Rom4Run|undefined,id:string) {
  return id.startsWith('trial-deck-chunk-')&&!!run&&run.beat==='void'&&run.rom4?.collapseAt!==undefined&&shieldIsUp(run)
}

export function createSdkRom4Collapse(at:Rom4World) {
  const deck=createSdkRom4Deck(at)
  const drawHammerCharge=createSdkRom4HammerCharge()
  const ball=sdkRom4Gltf('collapse-core'),flash=sdkRom4Gltf('collapse-core')
  const coreSlots=new Map<Entity,string>()
  function core(entity:Entity,age:number,opacity:number){
    const index=Math.floor(age*4/Math.PI*2)%4,alpha=Math.round(16*opacity)/16
    const key=`${index}:${alpha}`
    if(coreSlots.get(entity)===key)return
    coreSlots.set(entity,key)
    const texture=coreTextures[index]
    GltfNodeModifiers.createOrReplace(entity,{modifiers:[{path:'',castShadows:false,material:{material:{$case:'pbr',pbr:{
      texture,emissiveTexture:texture,emissiveColor:white,emissiveIntensity:1,
      albedoColor:Color4.create(0,0,0,alpha),metallic:0,roughness:1,castShadows:false,
      transparencyMode:alpha<1?MaterialTransparencyMode.MTM_ALPHA_BLEND:MaterialTransparencyMode.MTM_OPAQUE
    }}}}]})
  }
  const strands=Array.from({length:16},()=>sdkRom4Gltf('collapse-stream'))
  const drawCracks=createSdkRom4Cracks(at)
  const shrapnel=Array.from({length:14},()=>sdkRom4Gltf('collapse-chip'))

  function show(entity:Entity,p:V,rotation:Quaternion,s:V) {
    const tr=Transform.getMutable(entity)
    tr.position=at(p.x,p.y,p.z)
    tr.rotation=rotation
    tr.scale=s
    rom4Visible(entity,true)
  }
  const size=(x:number,y=x,z=x)=>({x,y,z})
  let hadFrame=false

  return (b:Battle,run:Rom4Run|undefined,boss?:Entity,frame=run&&sdkRom4CollapseFrame(b,run))=>{
    const floor=frame?.impact??{x:0,y:0,z:0}
    const age=frame?.age??-1,after=age-floorContactAt
    drawHammerCharge(boss,age)
    deck(frame?.dropAge??-1,floor)
    if(!frame&&!hadFrame)return
    hadFrame=!!frame
    let count=0
    const active=new Set<Entity>()
    const reveal=(entity:Entity,p:V,rotation:Quaternion,scale:V)=>{
      active.add(entity)
      show(entity,p,rotation,scale)
    }
    function emit(a:V,c:V,width:number){
      const delta=Vector3.subtract(c,a),len=Vector3.length(delta)
      if(len<.003||width<.001)return
      const entity=strands[count++]
      core(entity,age,1)
      show(entity,mix(a,c,.5),Quaternion.fromToRotation(up,delta),size(width,len,width))
    }
    if(frame){
      const {center,current,launch,normal,surface}=frame
      const pull=smooth(age,gatherAt,stampAt),toHead=Vector3.normalize(Vector3.subtract(current.head,center))
      const flow=smooth(age,gatherAt,gatherAt+.32)*(1-smooth(age,stampAt-.20,stampAt))
      if(flow>0){
        const tangent=Vector3.normalize(Vector3.cross(up,toHead)),across=Vector3.cross(tangent,toHead)
        for(let i=0;i<3;i++){
          const route=(k:number)=>{
            const theta=i*2.094+(1-k)*1.05+age*.42,span=(1-k)*(.85-.55*pull)
            const dir=Vector3.normalize(add(add(toHead,tangent,Math.cos(theta)*span),across,Math.sin(theta)*span))
            return mix(add(center,dir,shieldRadius),current.head,k*k)
          }
          let from=route(0)
          for(let j=1;j<=4;j++){
            const k=j/4,to=route(k)
            emit(from,to,.042*flow*(1-.3*k));from=to
          }
        }
      }
      const pass=smooth(age,releaseAt,throughAt),exit=add(surface,normal,.12*(1-pass))
      const discharge=(k:number)=>{
        const bend=(exit.y-floor.y)*k*(1-k)**2/-normal.y
        const kink=Math.sin(Math.PI*k)*smooth(k,.2,.55)
        return add(add(mix(exit,floor,k),{x:normal.x,y:0,z:normal.z},bend),
          {x:.105*Math.sin(k*9.5),y:0,z:-.08*Math.sin(k*7.7)},kink)
      }
      if(age>launchAt&&age<throughAt+.035){
        const k=smooth(age,launchAt,pressAt),press=smooth(age,pressAt,membraneAt),crest=Math.sin(Math.PI*k)
        let pos=mix(launch.head,add(surface,normal,-.21+.233*press),k)
        pos=add(add(pos,launch.direction,.36*crest*(1-k)**3),launch.forward,.48*crest)
        pos.y+=.16*crest
        if(pass>0)pos=mix(pos,discharge(.63*pass),pass)
        const tail=1-smooth(age,throughAt-.015,throughAt+.035)
        const s=(.21+.08*crest)*smooth(age,launchAt,launchAt+.12)
        const rotation=Quaternion.slerp(Quaternion.fromEulerDegrees(-age*360/Math.PI,age*720/Math.PI,0),
          Quaternion.fromToRotation(up,normal),k)
        const trajectory=Vector3.subtract(discharge(.63*pass+.012),discharge(.63*pass))
        const aligned=pass>0?Quaternion.slerp(rotation,Quaternion.fromToRotation(up,trajectory),pass):rotation
        core(ball,age,1)
        reveal(ball,pos,aligned,size(s*(1+.37*press)*(1-.77*pass)*tail,
          s*(1+.62*crest-.50*press+.69*pass)*tail,s*(1+.37*press)*(1-.77*pass)*tail))
        if(age<launchAt+.16){
          const w=.09*smooth(age,launchAt,launchAt+.04)*(1-smooth(age,launchAt+.075,launchAt+.16))
          const mid=add(mix(current.head,pos,.48),launch.direction,.07*Math.sin(Math.PI*smooth(age,launchAt,launchAt+.16)))
          emit(current.head,mid,w);emit(mid,pos,w*.8)
        }
      }
      if(age>=releaseAt&&age<floorContactAt+.095){
        const extent=smooth(age,releaseAt,floorContactAt)
        let prev=exit
        for(let i=1;i<=4;i++){
          const next=discharge(i*extent/4)
          emit(prev,next,.063*(1-smooth(age,floorContactAt,floorContactAt+.095)));prev=next
        }
      }
      if(after>=0&&after<.24){
        const k=after/.24,width=.36+k*.93
        core(flash,age,1-smooth(k,.25,1))
        reveal(flash,floor,Quaternion.Identity(),size(width,.29*(1-k)+.025,width))
      }
      if(after>=0&&after<.49)for(const [i,entity] of shrapnel.entries()){
        const theta=i*2.4,speed=1.6+i%5*.7,k=(.06+i%4*.022)*(1-smooth(after,.25,.49))
        const point={x:floor.x+Math.cos(theta)*speed*after,z:floor.z-Math.sin(theta)*speed*after,
          y:floor.y+Math.max(0,(2.5+i%3*.8)*after-7.2*after*after)}
        reveal(entity,point,Quaternion.fromRotationYawPitchRoll(i*.9+after*5,i+after*7,theta),size(k))
      }
    }
    for(let i=count;i<strands.length;i++)rom4Visible(strands[i],false)
    drawCracks(after,floor)
    for(const entity of [ball,flash,...shrapnel])if(!active.has(entity))rom4Visible(entity,false)
  }
}
