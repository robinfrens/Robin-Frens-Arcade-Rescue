import bossPortraitData from './boss-portrait-fallback.json'
import {hammerPortraitData,hammerPortraitCenter,hammerPortraitPlacement} from './hammer-portrait'
import {createSdkBossPortraitPixels} from './boss-portrait-pixels'
import {AssetLoad,engine,Material,MaterialTransparencyMode,MeshRenderer,TextureFilterMode,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,type Vector3} from '@dcl/sdk/math'
import type {Battle} from '../battle'
import type {Placement} from '../stage'
import {portraitPanel,portraitPhases,portraitStretch} from './portrait-timing'
import {grid} from './portrait-bake.json'

type World = (x:number,y:number,z:number)=>Vector3
type Layer = {entity:Entity;frame:number}
type Path = {origin:Vector3;entry:Vector3;neck:Vector3;end:Vector3;depart:number;arrive:number;size:number;spin:number}
const partIds = ['boss-released-boss-held','ash-ash-hammer']
const wall = -portraitPanel.z-.022
const frames = grid*grid
const particleData=(part:number)=>part===1?hammerPortraitData:bossPortraitData
const pictureTextures=portraitPhases.map((_,part)=>Array.from({length:frames},(_,i)=>
  i===frames-1?`assets/rom5/ink-${part}.png`:`assets/rom5/ink-reveal-${part}-${i+1}.png`))
const clamp = (x:number) => Math.max(0,Math.min(1,x))
const smooth = (x:number) => x*x*(3-2*x)
const mix = (x:number,y:number,t:number) => x+(y-x)*t
const zero = Color4.create(0,0,0,1)
const white = Color3.White()

function sheet() {
  const entity=engine.addEntity()
  Transform.create(entity)
  MeshRenderer.setPlane(entity)
  VisibilityComponent.create(entity,{visible:false})
  return entity
}

function show(entity:Entity,visible:boolean) {
  if (VisibilityComponent.get(entity).visible!==visible) VisibilityComponent.getMutable(entity).visible=visible
}

function createPicture(at:World,part:number) {
  const entity=sheet()
  const transform=Transform.getMutable(entity)
  transform.position=at(portraitPanel.x,portraitPanel.bottom+portraitPanel.height/2,wall-part*.001)
  transform.scale={x:portraitPanel.width,y:portraitPanel.height,z:1}
  return entity
}

function showPictureFrame(entity:Entity,src:string) {
  const texture=Material.Texture.Common({src,filterMode:TextureFilterMode.TFM_POINT})
  Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:white,emissiveIntensity:1,
    albedoColor:zero,metallic:0,roughness:1,castShadows:false,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
}

function cellNoise(x:number,y:number,z:number) {
  const key=((x*23+y*67+z*43)%251+251)%251
  return (key*key%251)/251
}

function meshPoint([x,y,z]:number[],pose:Placement) {
  let xx=x*(pose.sx??1),yy=y*(pose.sy??1),zz=z*(pose.sz??1)
  // Web uses YXZ Euler order, followed here by conversion from Web Z to SDK Z.
  if(pose.roll){
    const c=Math.cos(pose.roll),s=Math.sin(pose.roll)
    const rotatedX=c*xx-s*yy
    yy=s*xx+c*yy;xx=rotatedX
  }
  if(pose.pitch){
    const c=Math.cos(pose.pitch),s=Math.sin(pose.pitch)
    const rotatedY=c*yy-s*zz
    zz=s*yy+c*zz;yy=rotatedY
  }
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  return {x:pose.x+c*xx+s*zz,y:pose.y+yy,z:pose.z+s*xx-c*zz}
}

function bossPortraitBounds(pose:Placement) {
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
  for(const vertex of bossPortraitData.hull){
    const {x,y,z}=meshPoint(vertex,pose)
    minX=Math.min(minX,x);minY=Math.min(minY,y);minZ=Math.min(minZ,z)
    maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxZ=Math.max(maxZ,z)
  }
  return {minY,maxY,center:{x:(minX+maxX)/2,y:(minY+maxY)/2,z:(minZ+maxZ)/2}}
}

function makePaths(part:number,pose:Placement) {
  const data=particleData(part),{start,peel,flight}=portraitPhases[part]
  const bounds=part===0?bossPortraitBounds(pose):undefined
  const center=bounds?.center??hammerPortraitCenter(point=>meshPoint(point,pose))
  const focusZ=-portraitPanel.z
  const fx=portraitPanel.x-center.x,fz=focusZ-center.z,length=Math.hypot(fx,fz)||1
  const forward={x:fx/length,z:fz/length},side={x:fz/length,z:-fx/length}
  const tangent={x:.105*forward.x+.065*side.x,z:.105*forward.z+.065*side.z}
  const sources=data.points.map(point=>{
    const at=meshPoint(point,pose)
    const height=bounds?(at.y-bounds.minY)/(bounds.maxY-bounds.minY||1):
      (point[1]-hammerPortraitData.min[1])/(hammerPortraitData.max[1]-hammerPortraitData.min[1])
    const rank=.88*height+.12*cellNoise(Math.floor(at.x*21),Math.floor(at.y*21),Math.floor(-at.z*21))
    return {at,rank}
  }).sort((a,b)=>a.rank-b.rank)
  let seed=29371+part
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
  for(let i=0;i<2*sources.length;i++)random()

  return sources.map(({at,rank},index):Path=>{
    const [u,v,,endRank]=data.targets[index]
    const end={x:portraitPanel.x+(u-.5)*portraitPanel.width,y:portraitPanel.bottom+v*portraitPanel.height,z:focusZ-.014}
    const shift=.8*smooth(clamp(rank/.08))
    const origin={x:at.x+tangent.x*shift,y:at.y,z:at.z+tangent.z*shift}
    const fan=.8+random()*.26
    const entry={x:origin.x+.85*forward.x+fan*side.x,y:origin.y+.13,z:origin.z+.85*forward.z+fan*side.z}
    const bend=1.35+(random()-.5)*.28,cross=portraitPanel.bottom+portraitPanel.height*.42
    const neck={x:mix(portraitPanel.x,center.x,.55)+bend*side.x,
      y:mix(cross,center.y,.55)+.15*(end.y-cross)+(random()-.5)*.23,z:mix(focusZ,center.z,.55)+bend*side.z}
    return {origin,entry,neck,end,depart:start+peel*rank,arrive:start+flight+peel*endRank,
      size:.048+random()*.065,spin:random()*7}
  })
}

function travel(path:Path,t:number):Vector3 {
  const a=1-t,weights=[a*a*a,3*a*a*t,3*a*t*t,t*t*t]
  const points=[path.origin,path.entry,path.neck,path.end]
  return points.reduce((sum,p,i)=>({x:sum.x+p.x*weights[i],y:sum.y+p.y*weights[i],z:sum.z+p.z*weights[i]}),{x:0,y:0,z:0})
}

export function sdkRom5PortraitCamera(battle:Battle) {
  const {boss,player,rom5FinishAt}=battle
  const elapsed=rom5FinishAt===undefined?0:battle.time-rom5FinishAt
  const t=smooth(clamp((elapsed-.12)/(2.4-.12)))
  const endY=portraitPanel.bottom+portraitPanel.height*.40
  return {eye:{x:-5.6,y:2.95,z:1.25},look:{x:mix((boss.x+player.x)/2,portraitPanel.x*.55,t),
    y:mix(1.36,endY*.67,t),z:mix(boss.z,-portraitPanel.z*.76,t)}}
}

export function guideSdkRom5PortraitLook(battle:Battle,orbit:{yaw:number;pitch:number},dt:number) {
  if(battle.rom5FinishAt===undefined)return
  const progress=(battle.time-battle.rom5FinishAt-.35)/1.15
  if(progress<=0||progress>=1)return
  const bearing=Math.atan2(portraitPanel.x-battle.boss.x,-portraitPanel.z-battle.boss.z)
  const delta=bearing-.43-orbit.yaw
  const blend=1-Math.exp(-8*Math.sin(Math.PI*progress)*dt)
  orbit.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*blend
  orbit.pitch=mix(orbit.pitch,-.07,blend)
}

export function createSdkRom5Portrait(at:World) {
  AssetLoad.create(engine.addEntity(),{assets:pictureTextures.flat()})
  let layers:Layer[]|undefined
  const particles:((Entity|undefined)[]|undefined)[]=[]
  const drawBossPixels=createSdkBossPortraitPixels(at)
  let paths:(Path[]|undefined)[]=[]
  let hitAt:number|undefined
  function freePortraitPixels(part:number){
    const group=particles[part]
    if(!group)return
    for(const particle of group)if(particle!==undefined)engine.removeEntity(particle)
    particles[part]=undefined
  }
  return (battle:Battle,placements:readonly Placement[])=>{
    const bakedBoss=drawBossPixels(battle,placements.find(pose=>pose.id===partIds[0]))
    if(battle.rom5HeldFinal&&!layers) layers=portraitPhases.map((_,part)=>({
      entity:createPicture(at,part),frame:-1
    }))
    if(battle.rom5FinishAt===undefined){
      if(hitAt!==undefined){
        freePortraitPixels(0);freePortraitPixels(1)
        for(const layer of layers??[])show(layer.entity,false)
      }
      hitAt=undefined
      return
    }
    if(hitAt!==battle.rom5FinishAt){
      hitAt=battle.rom5FinishAt
      freePortraitPixels(0);freePortraitPixels(1)
      paths=[]
    }
    if(!layers)return

    const age=(battle.time-hitAt)/portraitStretch
    for(const [part,layer] of layers.entries()){
      const phase=portraitPhases[part]
      const arrive=(age-phase.start-phase.flight)/phase.peel
      const frame=Math.floor(clamp(arrive)*frames)
      // Use the same plane and default UVs throughout the reveal and final picture.
      if(frame>0&&frame!==layer.frame)showPictureFrame(layer.entity,pictureTextures[part][frame-1])
      show(layer.entity,frame>0)
      layer.frame=frame
      if(part===0&&bakedBoss||age<phase.start)continue
      if(age>=phase.start+phase.peel+phase.flight){freePortraitPixels(part);continue}
      const group=particles[part]??=[]
      if(!paths[part]&&age>=phase.start){
        const pose=(part===1?hammerPortraitPlacement(battle):undefined)??placements.find(p=>p.id===partIds[part])
        if(pose)paths[part]=makePaths(part,pose)
      }
      const livePaths=paths[part]
      if(!livePaths)continue
      for(const [i,path] of livePaths.entries()){
        if(age<path.depart||age>=path.arrive){
          const entity=group[i]
          if(entity!==undefined)show(entity,false)
          continue
        }
        let entity=group[i]
        if(entity===undefined){
          entity=sheet();group[i]=entity
          const color=particleData(part).targets[i][2]
          Material.setBasicMaterial(entity,{diffuseColor:Color4.fromHexString('#'+color.toString(16).padStart(6,'0')+'ff'),castShadows:false})
        }
        show(entity,true)
        const t=(age-path.depart)/(path.arrive-path.depart),arc=Math.sin(Math.PI*t)
        const {x,y,z}=travel(path,.3*t+.7*smooth(t))
        const pose=Transform.getMutable(entity)
        pose.position=at(x,y,z)
        const size=path.size*(.70+.65*arc)
        pose.scale={x:size,y:size,z:size}
        pose.rotation=Quaternion.fromEulerDegrees(0,0,.35*Math.sin(path.spin)*arc*180/Math.PI)
      }
    }
  }
}
