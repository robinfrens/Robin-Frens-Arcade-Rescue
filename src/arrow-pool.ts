import {engine,Material,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4} from '@dcl/sdk/math'

type Point={x:number;y:number;z:number}
type Emit=(a:Point,b:Point,width:number,color:number)=>void

// Pass SDK scene positions after the usual arena origin/axis conversion.
export function arrowEffectPool(capacity=7,onColor?:(entity:Entity,rgb:number)=>void){
  const slots=Array.from({length:capacity},()=>{
    const entity=engine.addEntity()
    MeshRenderer.setBox(entity);Transform.create(entity)
    VisibilityComponent.create(entity,{visible:false})
    return {entity,color:-1}
  })
  let previous=0
  return {draw(sample:(emit:Emit)=>void){
    let count=0
    sample((a,b,width,rgb)=>{
      const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz)
      if(len<1e-6)return
      const slot=slots[count++],tr=Transform.getMutable(slot.entity)
      tr.position={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}
      tr.scale={x:width,y:len,z:width}
      // Quaternion rotating local +Y to the segment, including the antiparallel case.
      const w=1+dy/len,n=Math.hypot(dz/len,dx/len,w)
      tr.rotation=n<1e-7?{x:1,y:0,z:0,w:0}:{x:dz/len/n,y:0,z:-dx/len/n,w:w/n}
      if(slot.color!==rgb){
        const color=Color3.fromHexString('#'+rgb.toString(16).padStart(6,'0'))
        if(onColor)onColor(slot.entity,rgb)
        else Material.setPbrMaterial(slot.entity,{albedoColor:Color4.create(0,0,0,1),emissiveColor:color,emissiveIntensity:1})
        slot.color=rgb
      }
      if(count>previous)VisibilityComponent.getMutable(slot.entity).visible=true
    })
    for(let i=count;i<previous;i++)VisibilityComponent.getMutable(slots[i].entity).visible=false
    previous=count
  },dispose(){for(const slot of slots)engine.removeEntity(slot.entity)}}
}
