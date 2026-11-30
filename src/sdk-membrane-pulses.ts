import {engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3, Color4, type Vector3} from '@dcl/sdk/math'
import type {membraneFrame} from './rom2-membrane'
import {wall} from './rom2-layout.mjs'
import atlas from './rom1-membrane-pulse-atlas.json'

type Frame=NonNullable<ReturnType<typeof membraneFrame>>
type At=(x:number,y:number,z:number)=>Vector3
type Kind=keyof typeof atlas.pulses
const texture=Material.Texture.Common({src:'assets/ui/rom1-membrane-pulses.png'})
const halfWall=wall.width/2, topWall=wall.height+1.8

export function membranePulsePose(kind:Kind,origin:{x:number;y:number},age:number) {
  const {half,life,frames,first}=atlas.pulses[kind]
  if(age<0||age>=life)return undefined
  const frameIndex=Math.min(frames-1,Math.floor(frames*age/life))
  const frame=first+frameIndex
  const alpha=(1-age/life)/(1-frameIndex/frames)
  const x0=origin.x-half,x1=origin.x+half,y0=origin.y-half,y1=origin.y+half
  const left=Math.max(-halfWall,x0),right=Math.min(halfWall,x1)
  const low=Math.max(0,y0),high=Math.min(topWall,y1)
  if(right-left<.001||high-low<.001)return undefined
  const {grid,tile,pad}=atlas, image=grid*tile, span=tile-2*pad-1
  const startU=(frame%grid)*tile+pad+.5
  const startV=image-(Math.floor(frame/grid)*tile+tile-pad-.5)
  const u=(x:number)=>(startU+(x-x0)*span/(2*half))/image
  const v=(y:number)=>(startV+(y-y0)*span/(2*half))/image
  const uv=[u(left),v(low),u(right),v(low),u(right),v(high),u(left),v(high)]
  return {frame,alpha,uvs:[...uv,...uv],
    x:(left+right)/2,y:(low+high)/2,width:right-left,height:high-low}
}

export function createSdkMembranePulses(at:At) {
  function make(kind:Kind,zOffset:number) {
    const entity=engine.addEntity()
    Transform.create(entity)
    VisibilityComponent.create(entity,{visible:false})
    let visible=false,alpha=-1,key=''
    return (point:Frame['contact']|undefined,age:number)=>{
      const sample=point&&membranePulsePose(kind,point,age)
      const opacity=sample?Math.round(sample.alpha*255):0
      if(visible!==(opacity>0)){
        visible=opacity>0
        VisibilityComponent.getMutable(entity).visible=visible
      }
      if(!opacity||!sample||!point)return
      const nextKey=`${sample.frame}:${point.x}:${point.y}`
      if(nextKey!==key){
        const tr=Transform.getMutable(entity)
        tr.position=at(sample.x,sample.y,wall.z+zOffset)
        tr.scale={x:sample.width,y:sample.height,z:1}
        MeshRenderer.setPlane(entity,sample.uvs)
        key=nextKey
      }
      if(opacity!==alpha){
        Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),
          emissiveIntensity:1,albedoColor:Color4.create(0,0,0,opacity/255),metallic:0,roughness:1,castShadows:false,
          transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
        alpha=opacity
      }
    }
  }
  const touch=make('contact',-.012), shot=make('shot',-.0124)
  return (frame?:Frame)=>{
    touch(frame?.contact,frame?.contactAge??-1)
    shot(frame?.shot,frame?.shotAge??-1)
  }
}
