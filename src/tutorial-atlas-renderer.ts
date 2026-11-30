import {
  engine, Material, MeshRenderer, TextureFilterMode, TextureWrapMode,
  Transform, VisibilityComponent, type Entity
} from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import atlas from './monitor-atlas.json'
export type Clip = 0 | 1 | 2 | 3 | 4 | 5
const {pageSize,tileWidth,tileHeight,columns,rows,pad}=atlas.layout
const strideX=tileWidth+2*pad
const strideY=tileHeight+2*pad
const tilesAcross=Math.floor(pageSize/strideX)
const pageCapacity=tilesAcross*Math.floor(pageSize/strideY)
export const monitorWidth = 2.20
export const monitorHeight = monitorWidth*(tileHeight*rows)/(tileWidth*columns)
const sectionWidth=monitorWidth/columns
const sectionHeight=monitorHeight/rows

function uvs(cell:number) {
  const x=(cell%tilesAcross)*strideX+pad
  const y=Math.floor(cell/tilesAcross)*strideY+pad
  const left=x/pageSize
  const right=(x+tileWidth)/pageSize
  const bottom=1-(y+tileHeight)/pageSize
  const top=1-y/pageSize
  // Bevy's plane corner order swaps the atlas axes on this vertical face.
  return [left,bottom,left,top,right,top,right,bottom,left,top,left,bottom,right,bottom,right,top]
}

export function createMonitor(screen:Vector3, rotation:import('@dcl/sdk/math').Quaternion, at:(x:number,y:number,z:number)=>Vector3) {
  function makeSurface(rom:Clip, slot:number, page:number) {
    const surface=engine.addEntity()
    Transform.create(surface,{
      position:at(screen.x,
        screen.y+(rows/2-Math.floor(slot/columns)-.5)*sectionHeight,
        screen.z+(slot%columns+.5-columns/2)*sectionWidth
      ), rotation,
      scale:Vector3.create(sectionWidth,sectionHeight,1)
    })
    MeshRenderer.setPlane(surface,uvs(0))
    Material.setBasicMaterial(surface, {
      diffuseColor:Color4.White(),castShadows:false,
      texture:Material.Texture.Common({
        src:'assets/monitor/detail-'+rom+'-'+page+'.png',
        filterMode:TextureFilterMode.TFM_BILINEAR,wrapMode:TextureWrapMode.TWM_CLAMP
      })
    })
    VisibilityComponent.create(surface,{visible:false})
    return surface
  }

  let slots:Map<number,Entity>[]=[]
  let active:Entity[]=[]
  let loaded:Clip|undefined
  let lastFrame=-1
  return (rom:Clip|undefined, age:number, preload?:Clip) => {
    const requested=rom??preload
    if (requested!==undefined && loaded!==requested) {
      const clip=atlas.clips[requested]
      for (const pages of slots) for (const surface of pages.values()) engine.removeEntity(surface)
      slots=Array.from({length:columns*rows},(_,slot)=>{
        const pages=new Set(clip.frames.map(frame=>Math.floor(frame[slot]/pageCapacity)))
        return new Map(Array.from(pages,page=>[page,makeSurface(requested,slot,page)]))
      })
      loaded=requested
      active=[]
      lastFrame=-1
    }
    if (rom===undefined) {
      for (const surface of active) VisibilityComponent.getMutable(surface).visible=false
      active=[]
      lastFrame=-1
      return
    }
    const clip=atlas.clips[rom]
    const frame=clip.seconds ? Math.floor((age%clip.seconds)/clip.seconds*clip.frames.length) : 0
    if (frame===lastFrame) return
    const prior=clip.frames[lastFrame]
    clip.frames[frame].forEach((tile,slot)=>{
      if (prior?.[slot]===tile) return
      const surface=slots[slot].get(Math.floor(tile/pageCapacity))!
      MeshRenderer.setPlane(surface,uvs(tile%pageCapacity))
      if (active[slot]!==surface) {
        if (active[slot]!==undefined) VisibilityComponent.getMutable(active[slot]).visible=false
        VisibilityComponent.getMutable(surface).visible=true
        active[slot]=surface
      }
    })
    lastFrame=frame
  }
}
