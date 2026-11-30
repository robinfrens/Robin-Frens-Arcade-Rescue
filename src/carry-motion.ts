import { carryClip, socketFrame } from './playback.mjs'
import { bins, speed as carrySpeed, stopDuration } from './gait.mjs'
import sockets from './rom-socket.json'
import { weaponSocketPose } from './weapon-return'

export type CarryKind = 'rom' | 'hammer'
export type CarryClip = 'Carry'|'CarryIdle'|'HammerWalk'|'HammerHold'|
  `${'Carry'|'HammerWalk'}${'Start'|`Stop${number}`|`StartStop${number}`}`
export type CarryMotion = {
  kind:CarryKind; age:number; stoppedFor:number; running:boolean; clipStart:number; speed:number
}

export function carryClips(hammer:boolean):CarryClip[] {
  const base=hammer?'HammerWalk':'Carry'
  return [base,hammer?'HammerHold':'CarryIdle',`${base}Start`,
    ...Array.from({length:bins},(_,i)=>`${base}Stop${i}` as const),
    ...Array.from({length:6},(_,i)=>`${base}StartStop${i}` as const)]
}

export function advanceCarry(motion:CarryMotion|undefined,kind:CarryKind,travel:number,dt:number,time:number):CarryMotion {
  if(!motion||motion.kind!==kind)motion={kind,age:0,stoppedFor:0,running:false,clipStart:time,speed:1}
  if(travel>.0001){
    const age=travel/carrySpeed
    return {...motion,age:(motion.running?motion.age:0)+age,stoppedFor:0,running:true,
      clipStart:motion.running?motion.clipStart:time,speed:age/dt}
  }
  return {...motion,running:false,stoppedFor:motion.running?0:motion.stoppedFor+dt,
    clipStart:motion.running?time:motion.clipStart,speed:1}
}

export function carryPose(kind:CarryKind,motion?:CarryMotion) {
  const hammer=kind==='hammer'
  const playing=motion?.kind===kind?motion:undefined
  const moving=!!playing?.running
  const stoppedFor=playing?.stoppedFor??0
  const age=playing?.age??0
  const stopped=!moving&&age>0
  const sample=carryClip(hammer,moving?age+1e-9:age,stoppedFor,stopped)
  return {clip:sample.name as CarryClip,
    clipTime:!moving&&!stopped?stoppedFor:sample.time,
    clipStart:playing?.clipStart??0,
    speed:playing?.speed??1}
}

const clips:Record<string,{duration:number;intervals:number;frames:number[][]}>=sockets.clips
export function carriedRomPose(player:{x:number;yaw:number;z:number;height:number},pose:ReturnType<typeof carryPose>){
  const clip=clips[pose.clip]
  const phase=pose.clip==='CarryIdle'?pose.clipTime%clip.duration:pose.clipTime
  const [a,b,u]=socketFrame(clip,phase) as [number[],number[],number]
  const dot=a[3]*b[3]+a[4]*b[4]+a[5]*b[5]+a[6]*b[6]
  const angle=Math.acos(Math.min(1,Math.abs(dot)))
  const v=angle<1e-5?1-u:Math.sin((1-u)*angle)/Math.sin(angle)
  const w=(angle<1e-5?u:Math.sin(u*angle)/Math.sin(angle))*Math.sign(dot||1)
  return weaponSocketPose(player,player.yaw,[
    a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u,
    a[3]*v+b[3]*w,a[4]*v+b[4]*w,a[5]*v+b[5]*w,a[6]*v+b[6]*w])
}
