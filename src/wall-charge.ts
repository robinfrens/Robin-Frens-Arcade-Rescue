import {AssetLoad, engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3, Color4, Quaternion, type Vector3} from '@dcl/sdk/math'
import type {wallAttackOf} from './design-challenges'
import atlas from './rom1-membrane-response.json'

type Attack=NonNullable<ReturnType<typeof wallAttackOf>>
type World=(x:number,y:number,z:number)=>Vector3
const nearestStep=1/30
const origin=atlas.frames[0].age
const releaseCut=atlas.reference.releases.map(age=>atlas.frames.findIndex(frame=>frame.age>=age))
const layerOffset=.008

export function membraneResponseFrame(attack?:Attack) {
  if(!attack||attack.age<attack.contactAt)return undefined
  const release=attack.releases.findIndex((at,i)=>at<=attack.age&&
    (i===attack.releases.length-1||attack.age<attack.releases[i+1]))
  const past=release>=0?attack.age-attack.releases[release]:-1
  if(release===attack.releases.length-1&&past>=.29)return undefined
  const t=release>=0?atlas.reference.releases[release]+past:atlas.reference.contactAt+
    (attack.age-attack.contactAt)/(attack.releases[0]-attack.contactAt)*
      (atlas.reference.releases[0]-atlas.reference.contactAt)
  if(t<origin)return undefined
  const low=release<0?0:releaseCut[release]
  const high=release+1===releaseCut.length?atlas.frames.length-1:releaseCut[release+1]-1
  const index=Math.min(high,Math.max(low,Math.round((t-origin)/nearestStep)))
  const entry=atlas.frames[index]
  return {index,entry,phase:release}
}

export function membraneResponseBands(attack:Attack,index:number) {
  const entry=atlas.frames[index],step=2*attack.halfX/atlas.segments
  const slot=index%atlas.perPage,page=atlas.pages[Math.floor(index/atlas.perPage)]
  const left=slot%atlas.columns*atlas.tileWidth+atlas.gutter+.5
  const above=Math.floor(slot/atlas.columns)*atlas.tileHeight+atlas.gutter+.5
  const sw=atlas.tileWidth-2*atlas.gutter-1,sh=atlas.tileHeight-2*atlas.gutter-1
  const bottom=1-(above+sh)/page.height,top=1-above/page.height
  return entry.depth.slice(0,-1).map((depth,i)=>{
    const zLeft=depth/10000,zRight=entry.depth[i+1]/10000
    const u0=(left+i/atlas.segments*sw)/page.width,u1=(left+(i+1)/atlas.segments*sw)/page.width
    const uv=[u0,bottom,u1,bottom,u1,top,u0,top]
    return {x:-attack.halfX+(i+.5)*step,z:attack.wall-layerOffset-(zLeft+zRight)/2,
      y:atlas.top/2,height:atlas.top,width:Math.hypot(step,zRight-zLeft),
      yaw:Math.atan2(zRight-zLeft,step)*180/Math.PI,uvs:[...uv,...uv],
      active:!!(entry.mask&(1<<i))}
  })
}

export function createWallCharge(at:World) {
  const names=atlas.pages.map(({src})=>'assets/ui/'+src)
  AssetLoad.create(engine.addEntity(),{assets:names})
  const paints=names.map(src=>{
    const texture=Material.Texture.Common({src})
    return {texture,emissiveTexture:texture,emissiveColor:Color3.White(),
      emissiveIntensity:1,albedoColor:Color4.create(0,0,0,1),metallic:0,roughness:1,castShadows:false,
      transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND}
  })
  const strips=Array.from({length:atlas.segments},()=>{
    const entity=engine.addEntity()
    Transform.create(entity)
    VisibilityComponent.create(entity,{visible:false})
    return {entity,visible:false,page:-1}
  })
  let previous=-1,span=-1,wall=Infinity
  return (attack?:Attack)=>{
    const frame=membraneResponseFrame(attack)
    if(!frame||!attack){
      if(previous<0)return
      for(const strip of strips)if(strip.visible){
        VisibilityComponent.getMutable(strip.entity).visible=strip.visible=false
      }
      previous=-1
      return
    }
    const {index}=frame
    if(index===previous&&span===attack.halfX&&wall===attack.wall)return
    previous=index
    span=attack.halfX
    wall=attack.wall
    const page=Math.floor(index/atlas.perPage)
    const bands=membraneResponseBands(attack,index)
    for(const [i,{active,x,y,z,width,height,yaw,uvs}] of bands.entries()){
      const strip=strips[i]
      if(strip.visible!==active)VisibilityComponent.getMutable(strip.entity).visible=strip.visible=active
      if(!active)continue
      const p=Transform.getMutable(strip.entity)
      p.position=at(x,y,z)
      p.rotation=Quaternion.fromEulerDegrees(0,yaw,0)
      p.scale={x:width,y:height,z:1}
      MeshRenderer.setPlane(strip.entity,uvs)
      if(strip.page!==page){
        Material.setPbrMaterial(strip.entity,paints[page])
        strip.page=page
      }
    }
  }
}
