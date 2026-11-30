import {AssetLoad,engine,GltfContainer,GltfNodeModifiers,Material,TextureFilterMode,
  Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import type {Battle} from '../battle'
import {boardingSpikes,gateInReach,gateRope,gateRow,pressPose} from './route'
import bake from './hardware-bake.json'

type World=(x:number,y:number,z:number)=>Vector3
type Point={x:number;y:number;z:number}
const models='assets/models/sdk-rom5-'
const braid=models+'braid.glb'
const hook=models+'rope-hook.glb'
const cutTexture='assets/ui/sdk-rom5-braid-ready.png'
const sockets=models+'spike-sockets.glb'
const teeth=models+'spike-teeth.glb'
const jaws=[models+'press-0.glb',models+'press-1.glb']
const basis=Quaternion.fromEulerDegrees(0,180,0)
const turnedHook=Quaternion.fromEulerDegrees(0,90,0)

function model(src:string) {
  const id=engine.addEntity()
  Transform.create(id)
  GltfContainer.create(id,{src,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  VisibilityComponent.create(id,{visible:false})
  return id
}

function visible(id:Entity,value:boolean) {
  if(VisibilityComponent.get(id).visible!==value)VisibilityComponent.getMutable(id).visible=value
}

function fromUp(x:number,y:number,z:number,length:number) {
  // Same shortest arc as the source; use a horizontal axis when antiparallel.
  const w=1+y/length
  return w<1e-8 ? Quaternion.create(0,0,1,0) : Quaternion.normalize(Quaternion.create(z/length,0,-x/length,w))
}

function span(id:Entity,a:Point,b:Point,at:World) {
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,length=Math.hypot(x,y,z)
  const transform=Transform.getMutable(id)
  transform.position=at(a.x,a.y,a.z)
  transform.rotation=length ? Quaternion.multiply(fromUp(x,y,z,length),basis) : basis
  transform.scale={x:2,y:length,z:2}
}

function hardwareTrial(battle:Battle) {
  const trial=battle.hammerTrial
  return trial?.step==='cast'&&!trial.entryPending&&trial.parkour?.chains ? trial : undefined
}

export function replacesSdkRom5Hardware(battle:Battle,id:string) {
  return (id==='parkour-spike-light'||id==='parkour-press--1'||id==='parkour-press-1') && !!hardwareTrial(battle)
}

function showModel(id:Entity,position:Vector3,scale:Point) {
  const transform=Transform.getMutable(id)
  transform.position=position
  transform.rotation=basis
  transform.scale=scale
  visible(id,true)
}

function lamp(name:string,roughness:number) {
  const finishes=new Map<string,ReturnType<typeof finish>>()
  let applied:string|undefined
  function finish(hex:string,power:number) {
    return {modifiers:[{path:name,material:{material:{$case:'pbr' as const,pbr:{
      albedoColor:Color4.fromHexString(hex+'ff'),emissiveColor:Color3.fromHexString(hex),emissiveIntensity:power,
      roughness,metallic:0,castShadows:false
    }}}}]}
  }
  return (entities:Entity[],hex:string,power:number)=>{
    const intensity=Math.round(power*24)/24,key=hex+'/'+intensity
    if(key===applied)return
    applied=key
    let material=finishes.get(key)
    if(!material){material=finish(hex,intensity);finishes.set(key,material)}
    for(const id of entities)GltfNodeModifiers.createOrReplace(id,material)
  }
}

export function createSdkRom5Hardware(at:World) {
  AssetLoad.create(engine.addEntity(),{assets:[braid,hook,cutTexture,sockets,teeth,...jaws]})
  const cutFinish={modifiers:[{path:'Braid',material:{material:{$case:'pbr' as const,pbr:{
    texture:Material.Texture.Common({src:cutTexture,filterMode:TextureFilterMode.TFM_POINT}),
    albedoColor:Color4.White(),metallic:0,roughness:.92
  }}}}]}
  let ropes:{body:Entity;hook:Entity}[]|undefined
  let spikeModels:{sockets:Entity;teeth:Entity}|undefined
  let pressModels:Entity[]|undefined
  const spikeLamp=lamp('SpikeLamps',.58),pressLamp=lamp('PressLamp',1)
  let ready=false
  function drawRopes(battle:Battle,trial:ReturnType<typeof hardwareTrial>) {
    const row=trial ? trial.highestRow+1 : -1
    const rope=trial&&gateRow(row,trial)?gateRope(trial,row):undefined
    if(!rope || rope.age>=.85){
      ropes?.forEach(({body,hook})=>{visible(body,false);visible(hook,false)})
      return
    }
    ropes??=[0,1].map(()=>({body:model(braid),hook:model(hook)}))
    const canCut=gateInReach(battle,row)&&trial?.parkour?.cuts[row]===undefined
    for(const [index,pair] of ropes.entries()){
      const start=rope.hooks[index],end=rope.tips[index]
      span(pair.body,start,end,at)
      const anchor=Transform.getMutable(pair.hook)
      anchor.position=at(start.x,start.y,start.z)
      anchor.rotation=rope.alongZ ? basis : turnedHook
      if(canCut!==ready){
        if(canCut)GltfNodeModifiers.createOrReplace(pair.body,cutFinish)
        else GltfNodeModifiers.deleteFrom(pair.body)
      }
      visible(pair.body,true)
      visible(pair.hook,true)
    }
    ready=canCut
  }
  function drawSpikes(trial:ReturnType<typeof hardwareTrial>) {
    const spike=trial&&boardingSpikes(trial)
    if(!spike||!trial){
      if(spikeModels){visible(spikeModels.sockets,false);visible(spikeModels.teeth,false)}
      return
    }
    spikeModels??={sockets:model(sockets),teeth:model(teeth)}
    const {pad,height}=spike,time=trial.castTime
    const x=pad.halfX/bake.halfX,z=pad.halfZ/bake.halfZ,position=at(pad.x,pad.y,pad.z)
    const raising=(boardingSpikes(trial,time+.20)?.height??0)>height+.01
    const unsafe=height>.03||raising
    spikeLamp([spikeModels.sockets],unsafe?'#ffcd64':'#72e9d4',raising?.28+.68*(.5+.5*Math.sin(time*34)):.42)
    showModel(spikeModels.sockets,position,{x,y:1,z})
    if(height>.012)showModel(spikeModels.teeth,position,{x,y:height,z})
    else visible(spikeModels.teeth,false)
  }
  function drawPress(trial:ReturnType<typeof hardwareTrial>) {
    const press=trial&&pressPose(trial)
    if(!press||!trial){pressModels?.forEach(id=>visible(id,false));return}
    pressModels??=jaws.map(model)
    pressLamp(pressModels,'#ffcd64',(press.closing?.80:.28)+.52*(.5+.5*Math.sin(trial.castTime*33)))
    for(const [index,id] of pressModels.entries())showModel(id,
      at(press.x+(index===0?-1:1)*press.gap,press.y-.258,press.z),{x:1,y:1,z:press.halfZ*2+.20})
  }
  return (battle:Battle)=>{
    const trial=hardwareTrial(battle)
    drawRopes(battle,trial)
    drawSpikes(trial)
    drawPress(trial)
  }
}
