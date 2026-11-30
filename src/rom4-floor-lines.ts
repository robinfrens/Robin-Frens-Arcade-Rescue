import {engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3, Color4, Quaternion, Vector3} from '@dcl/sdk/math'

type Position={x:number;y:number;z:number}
type World=(x:number,y:number,z:number)=>Position
const width=.070,edge=1.95
const unit=(k:number)=>Math.max(0,Math.min(1,k))
const smooth=(age:number,a:number,b:number)=>{const k=unit((age-a)/(b-a));return k*k*(3-2*k)}

export function rom4FloorAcross(low:number,high:number,offset:number) {
  // In a strip containing the impact axis, the Manhattan distance changes direction inside it.
  return low<offset&&offset<high?
    [{low,high:offset,far:-1},{low:offset,high,far:1}]:
    [{low,high,far:high<=offset?-1:1}]
}

export function rom4FloorMarkUvs(u0:number,v0:number,u1:number,v1:number) {
  // PNG interior samples have their centres half a texel in from the texture limits.
  const u=(n:number)=>(.5+255*n)/256,v=(n:number)=>(.5+511*n)/512
  const l=u(u0),r=u(u1),b=v(v0),t=v(v1)
  // SDK plane front: BL, BR, TR, TL. The other face has the opposite order.
  return [l,b,r,b,r,t,l,t,r,b,l,b,l,t,r,t]
}

export function rom4CrackRoutes(origin:Position) {
  function lerp(a:Position,b:Position,k:number):Position{
    return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k}
  }
  return (['x','z'] as const).flatMap(axis=>[-1,1].map(dir=>{
    const other=axis==='x'?'z':'x',line=axis==='x'?-9.75:7.93
    const end={...origin,[axis]:line+(Math.floor((origin[axis]-line)/edge)+(dir>0?1:0))*edge}
    const kink=lerp(origin,end,.52)
    // Three.js stores floor Z reversed from the simulation. Both turns must flip sign.
    kink[other]-=.14*dir
    return [origin,kink,end,{...end,[other]:end[other]-.75*dir}]
  }))
}

export function rom4CrackFrame(age:number,origin:Position) {
  if(age<0||age>=.37)return undefined
  const reveal=Math.ceil(18*smooth(age,-.016,.12))/18
  const opacity=1-smooth(age,.14,.37)
  const pieces=rom4CrackRoutes(origin).flatMap(route=>{
    const lengths=route.slice(1).map((p,i)=>Vector3.distance(p,route[i]))
    let left=lengths.reduce((sum,n)=>sum+n,0)*reveal
    return lengths.flatMap((len,i)=>{
      const draw=Math.max(0,Math.min(len,left))
      left-=len
      if(draw<=.001)return []
      const a=route[i],d=Vector3.subtract(route[i+1],a),toward=Vector3.scale(d,1/len)
      const p=Vector3.add(a,Vector3.scale(toward,draw*.5))
      return [{p,toward,length:draw}]
    })
  })
  return {opacity,pieces}
}

export function createSdkRom4Cracks(at:World) {
  const color=Color3.fromHexString('#9838ea')
  const pieces=Array.from({length:12},()=>{
    const entity=engine.addEntity()
    Transform.create(entity)
    MeshRenderer.setPlane(entity)
    VisibilityComponent.create(entity,{visible:false})
    return {entity,visible:false,opacity:-1}
  })
  return (age:number,origin:Position)=>{
    const frame=rom4CrackFrame(age,origin),opacity=frame?Math.round(255*frame.opacity):0
    for(const [i,slot] of pieces.entries()){
      const part=frame?.pieces[i],visible=!!part&&opacity>0
      if(slot.visible!==visible)VisibilityComponent.getMutable(slot.entity).visible=slot.visible=visible
      if(!part||!visible)continue
      const {p,toward,length}=part,tr=Transform.getMutable(slot.entity)
      tr.position=at(p.x,p.y,p.z)
      tr.rotation=Quaternion.lookRotation(Vector3.Up(),toward)
      tr.scale={x:width,y:length,z:1}
      if(opacity===slot.opacity)continue
      slot.opacity=opacity
      Material.setPbrMaterial(slot.entity,{albedoColor:Color4.create(color.r,color.g,color.b,opacity/255),
        transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,
        castShadows:false,metallic:0,roughness:1,specularIntensity:0})
    }
  }
}
