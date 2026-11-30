import pawContactParts from './paw-contact-parts.json'
import {closestTrianglePoint,distanceSquared} from './closest-triangle'
import type {BossImpact,HitSurface,Point3} from './boss-hit'
import type {Placement} from './stage'
import data from './boss-contact-data.json'

type PackedModel=typeof data[keyof typeof data]
type Motion={duration:number;frames:number;joints:string[];boxes:string[]}
type Sample={matrices:Float32Array;bounds:Float32Array}
type Block={samples:Int16Array;bounds:Int16Array}
type MatrixTrack={blocks:Map<number,Block>;motion:Motion}
type Model={geometry:PackedModel;points:Int16Array;weights:Uint16Array;triangles:Uint16Array;tracks:Map<string,MatrixTrack>}
type Pose=Placement & {elapsed:number}
type Ray={origin:Point3;direction:Point3}
const symbols='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const alphabet=new Uint8Array(128)
for(let i=0;i<symbols.length;i++)alphabet[symbols.charCodeAt(i)]=i
const epsilon=.004
const supported=(key:string):key is keyof typeof data=>Object.prototype.hasOwnProperty.call(data,key)
const loops=new Set(['Walk','Idle','Hover'])

function bytes(encoded:string) {
  const end=encoded.endsWith('==')?2:encoded.endsWith('=')?1:0
  const result=new Uint8Array(encoded.length/4*3-end)
  let word=0,count=0,byte=0
  for(let i=0;i<encoded.length-end;i++){
    word=word<<6|alphabet[encoded.charCodeAt(i)]
    count+=6
    if(count<8)continue
    count-=8
    result[byte++]=(word>>>count)&255
  }
  return result
}
const signed=(encoded:string)=>new Int16Array(bytes(encoded).buffer)
const shorts=(encoded:string)=>new Uint16Array(bytes(encoded).buffer)
function decodeTrack(encoded:string,stride:number,frames:number) {
  const source=bytes(encoded),values=new Int16Array(stride*frames)
  let from=0,to=0
  const next=()=>{
    let value=0,shift=0,byte=0
    do {
      byte=source[from++]
      value|=(byte&127)<<shift
      shift+=7
    } while(byte&128)
    return value
  }
  while(to<values.length){
    const value=next()
    if(!value) {
      const end=to+next()
      for(;to<end;to++)values[to]=values[to-stride]??0
    }else{
      const delta=value&1?-(value+1)/2:value/2
      values[to]=(values[to-stride]??0)+delta
      to++
    }
  }
  return values
}
const models=new Map<string,Model>()

function getModel(name:keyof typeof data) {
  const cached=models.get(name)
  if(cached)return cached
  const geometry=data[name]
  const result={geometry,points:signed(geometry.vertices),weights:shorts(geometry.influences),
    triangles:shorts(geometry.triangles),tracks:new Map<string,MatrixTrack>()}
  models.set(name,result)
  return result
}

function sample(model:Model,clip:string,time:number):Sample|undefined {
  let track=model.tracks.get(clip)
  const {geometry}=model
  if(!track){
    const motion=(geometry.motions as Record<string,Motion>)[clip]
    if(!motion)return undefined
    track={motion,blocks:new Map()}
    model.tracks.set(clip,track)
  }
  const {motion,blocks}=track
  const age=Math.max(0,loops.has(clip)?time%motion.duration:Math.min(time,motion.duration))
  const index=(motion.frames-1)*age/motion.duration,first=Math.floor(index),second=Math.min(first+1,motion.frames-1),u=index-first
  const matrixWidth=geometry.palette*12,boundsWidth=geometry.parts.length*6
  function block(frame:number){
    const number=Math.floor(frame/geometry.blockFrames),present=blocks.get(number)
    if(present)return present
    const count=Math.min(geometry.blockFrames,motion.frames-number*geometry.blockFrames)
    const loaded={samples:decodeTrack(motion.joints[number],matrixWidth,count),
      bounds:decodeTrack(motion.boxes[number],boundsWidth,count)}
    blocks.set(number,loaded)
    return loaded
  }
  const a=block(first),b=block(second),low=first%geometry.blockFrames,high=second%geometry.blockFrames
  const joints=new Float32Array(matrixWidth),boxes=new Float32Array(boundsWidth)
  for(let i=0;i<matrixWidth;i++)joints[i]=(a.samples[low*matrixWidth+i]*(1-u)+b.samples[high*matrixWidth+i]*u)/geometry.quantum
  for(let i=0;i<boundsWidth;i++){
    const x=a.bounds[low*boundsWidth+i],y=b.bounds[high*boundsWidth+i]
    boxes[i]=(i%6<3?Math.min(x,y):Math.max(x,y))/geometry.quantum
  }
  return {matrices:joints,bounds:boxes}
}

function posed(model:Model,pose:Pose) {
  if(!pose.clip)return undefined
  const eye=pose.model==='boss-combat'&&pose.clip==='Idle'&&pose.eyePitch!==undefined
  const clip=eye?`EyePitch${Math.max(0,Math.min(16,Math.round((pose.eyePitch!+.24)/.06)))}`:pose.clip
  const now=sample(model,clip,pose.clipTime??pose.elapsed)
  if(!now||!pose.poseFrom)return now
  const {clip:previous,time,weight}=pose.poseFrom,old=sample(model,previous,time)
  if(!old)return undefined
  for(let i=0;i<now.matrices.length;i++)now.matrices[i]=now.matrices[i]*(1-weight)+old.matrices[i]*weight
  for(let i=0;i<now.bounds.length;i++)now.bounds[i]=i%6<3?
    Math.min(now.bounds[i],old.bounds[i]):Math.max(now.bounds[i],old.bounds[i])
  return now
}

function transform(pose:Pose) {
  const yaw=pose.yaw,pitch=pose.pitch??0,roll=pose.roll??0
  const c=Math.cos(yaw),s=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll)
  const xScale=pose.sx??1,yScale=pose.sy??1,zScale=pose.sz??1
  function rotate({x,y,z}:Point3):Point3{
    const px=cz*x-sz*y,py=sz*x+cz*y
    const tz=sx*py+cx*z
    return {x:c*px+s*tz,y:cx*py-sx*z,z:-s*px+c*tz}
  }
  function inverse({x,y,z}:Point3):Point3 {
    const px=c*x-s*z,pz=s*x+c*z
    const ty=cx*y+sx*pz
    return {x:(cz*px+sz*ty)/xScale,y:(-sz*px+cz*ty)/yScale,z:(-sx*y+cx*pz)/zScale}
  }
  return {
    pointFromScaledLocal:(p:Point3):Point3=>{
      const world=rotate(p)
      return {x:pose.x+world.x,y:pose.y+world.y,z:pose.z-world.z}
    },
    point:(p:Point3)=>inverse({x:p.x-pose.x,y:p.y-pose.y,z:pose.z-p.z}),
    direction:(d:Point3)=>inverse({x:d.x,y:d.y,z:-d.z}),
    normal:(p:Point3)=>{
      const n=rotate({x:p.x/xScale,y:p.y/yScale,z:p.z/zScale})
      const length=Math.hypot(n.x,n.y,n.z)
      return {x:n.x/length,y:n.y/length,z:-n.z/length}
    }
  }
}

function intersects(ray:Ray,bounds:Float32Array,i:number,limit:number) {
  let near=0,far=limit
  for(const axis of ['x','y','z'] as const){
    const lo=bounds[i]-epsilon,hi=bounds[i+3]+epsilon
    const p=ray.origin[axis],d=ray.direction[axis]
    i++
    if(Math.abs(d)<1e-8){if(p<lo||p>hi)return false;continue}
    const a=(lo-p)/d,b=(hi-p)/d
    near=Math.max(near,Math.min(a,b))
    far=Math.min(far,Math.max(a,b))
    if(far<near)return false
  }
  return true
}

function skin(model:Model,matrices:Float32Array,from:number,to:number,buffer:Float32Array) {
  const {points,weights,geometry}=model
  for(let i=from;i<to;i++){
    const p=i*3,w=i*8,q=geometry.quantum
    const x=points[p]/q,y=points[p+1]/q,z=points[p+2]/q
    let a=0,b=0,c=0
    for(let term=w;term<w+8;term+=2){
      const weight=weights[term+1]/4096
      if(!weight)break
      const m=weights[term]*12
      a+=weight*(matrices[m]*x+matrices[m+1]*y+matrices[m+2]*z+matrices[m+3])
      b+=weight*(matrices[m+4]*x+matrices[m+5]*y+matrices[m+6]*z+matrices[m+7])
      c+=weight*(matrices[m+8]*x+matrices[m+9]*y+matrices[m+10]*z+matrices[m+11])
    }
    buffer[p]=a
    buffer[p+1]=b
    buffer[p+2]=c
  }
}

function cast(model:Model,sample:Sample,ray:Ray,limit:number) {
  const {triangles,points,geometry}=model,posedPoints=new Float32Array(points.length)
  const d=ray.direction,o=ray.origin
  let normal:Point3|undefined,triangleTests=0
  for(const [part,[from,to,first,last,side]] of geometry.parts.entries()){
    if(!intersects(ray,sample.bounds,part*6,limit))continue
    skin(model,sample.matrices,from,to,posedPoints)
    for(let i=first;i<last;i+=3){
      triangleTests++
      const a=triangles[i]*3,b=triangles[i+1]*3,c=triangles[i+2]*3
      const ax=posedPoints[a],ay=posedPoints[a+1],az=posedPoints[a+2]
      const ux=posedPoints[b]-ax,uy=posedPoints[b+1]-ay,uz=posedPoints[b+2]-az
      const vx=posedPoints[c]-ax,vy=posedPoints[c+1]-ay,vz=posedPoints[c+2]-az
      const px=d.y*vz-d.z*vy,py=d.z*vx-d.x*vz,pz=d.x*vy-d.y*vx
      const det=ux*px+uy*py+uz*pz
      if(Math.abs(det)<1e-9||side===0&&det<0||side===1&&det>0)continue
      const tx=o.x-ax,ty=o.y-ay,tz=o.z-az
      const u=(tx*px+ty*py+tz*pz)/det
      if(u<0||u>1)continue
      const qx=ty*uz-tz*uy,qy=tz*ux-tx*uz,qz=tx*uy-ty*ux
      const v=(d.x*qx+d.y*qy+d.z*qz)/det
      if(v<0||u+v>1)continue
      const t=(vx*qx+vy*qy+vz*qz)/det
      if(t<0||t>limit)continue
      limit=t
      const sign=det>0?1:-1
      normal={x:sign*(uy*vz-uz*vy),y:sign*(uz*vx-ux*vz),z:sign*(ux*vy-uy*vx)}
    }
  }
  return {normal,distance:limit,triangleTests}
}

export function resolveSdkBossContact(hit:BossImpact,pose:Pose) {
  if(hit.kind==='hammer'||!supported(pose.model))return undefined
  const model=getModel(pose.model),sample=posed(model,pose)
  if(!sample)return undefined
  const space=transform(pose),reach=hit.cape?1.48:.72,d=hit.direction,p=hit.point
  const origin={x:p.x-d.x*reach,y:p.y-d.y*reach,z:p.z-d.z*reach}
  const castRay={origin:space.point(origin),direction:space.direction(d)}
  const result=cast(model,sample,castRay,reach+.72)
  if(!result.normal)return {triangleTests:result.triangleTests}
  const t=result.distance
  return {triangleTests:result.triangleTests,surface:{
    point:{x:origin.x+d.x*t,y:origin.y+d.y*t,z:origin.z+d.z*t},normal:space.normal(result.normal)
  }}
}

export function nextContactClipClock(old:Placement|undefined,next:Placement,elapsed:number,dt:number,visible:boolean) {
  if(!supported(next.model))return 0
  if(!visible||old?.model!==next.model||old.clip!==next.clip||old.clipStart!==next.clipStart||
    (old.eyePitch!==undefined&&next.eyePitch===undefined)||(old.rom4Pose&&!next.rom4Pose))return 0
  return elapsed+dt*(next.speed??1)
}

export function createSdkBossContact() {
  const hits=new Map<number,{hit:BossImpact;surface:HitSurface|undefined}>()
  let previousTime=-1
  return (active:BossImpact[],time:number,poseOf:(owner:number)=>Pose|undefined)=>{
    if(time<previousTime)hits.clear()
    previousTime=time
    for(const id of hits.keys())if(!active.some(hit=>hit.id===id))hits.delete(id)
    return (hit:BossImpact)=>{
      if(hit.kind==='hammer')return undefined
      const cached=hits.get(hit.id)
      if(cached?.hit===hit)return cached.surface
      const pose=poseOf(hit.owner)
      const surface=pose?resolveSdkBossContact(hit,pose)?.surface:undefined
      hits.set(hit.id,{hit,surface})
      return surface
    }
  }
}

type PawParts = {body:number[];cape:number[]}

export function resolveSdkBossNearest(point:Point3,cape:boolean,pose:Pose) {
  if(!supported(pose.model))return undefined
  const model=getModel(pose.model),sample=posed(model,pose)
  if(!sample)return undefined
  const mask:Record<string,PawParts>=pawContactParts
  const parts=mask[pose.model]?.[cape?'cape':'body']
  if(!parts?.length)return undefined
  const space=transform(pose), axes=['x','y','z'] as const
  const scale={x:pose.sx??1,y:pose.sy??1,z:pose.sz??1}
  if(Math.min(scale.x,scale.y,scale.z)<=0)return undefined
  const local=space.point(point)
  const query={x:local.x*scale.x,y:local.y*scale.y,z:local.z*scale.z}
  const vertices=new Float32Array(model.points.length)
  const vector=(offset:number,out:Point3)=>{
    out.x=vertices[offset]*scale.x
    out.y=vertices[offset+1]*scale.y
    out.z=vertices[offset+2]*scale.z
  }
  const a={...query},b={...query},c={...query}
  let nearest:Point3|undefined,best=Infinity,triangleTests=0
  for(const part of parts){
    const [from,to,first,last]=model.geometry.parts[part]
    const box=part*6
    let lowerBound=0
    for(const [i,axis] of axes.entries()){
      const lo=(sample.bounds[box+i]-epsilon)*scale[axis]
      const hi=(sample.bounds[box+i+3]+epsilon)*scale[axis]
      lowerBound+=Math.max(0,lo-query[axis],query[axis]-hi)**2
    }
    if(lowerBound>best)continue
    skin(model,sample.matrices,from,to,vertices)
    for(let i=first;i<last;i+=3){
      triangleTests++
      vector(model.triangles[i]*3,a)
      vector(model.triangles[i+1]*3,b)
      vector(model.triangles[i+2]*3,c)
      const candidate=closestTrianglePoint(query,a,b,c),score=distanceSquared(query,candidate)
      if(score<best){nearest=candidate;best=score}
    }
  }
  return nearest?{point:space.pointFromScaledLocal(nearest),triangleTests}:undefined
}
