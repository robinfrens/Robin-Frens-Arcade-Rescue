import type { Battle, Point } from './battle'
import { approachBudget, collapseRadius, floorContactAt, hoverAt, runeOpenAfterContact, secondRuneContact } from './rom4-timing.mjs'
import pelvis from './rom4-pelvis.json'

type GroundClip = 'Idle' | 'Walk' | 'LiftOff'
type FlightPoint = Point & { y:number }
type StaffGesture = { age:number; moving:boolean; start:number; source:Point }
export type Rom4State = {
  hits:number; summonAt:number; shieldAt?:number; liftAt?:number; collapseAt?:number
  approach?:{from:Point;at:number;duration:number;brake:number;length:number;heading:number}
  healAt?:number; exitStep?:Point; runeGesture?:StaffGesture; shatter?:{at:number;center:FlightPoint}
  impact?:{at:number;normal:FlightPoint;from:FlightPoint;direction:FlightPoint}
}
type Sequence = { rom4?:Rom4State; time:number; elapsed:number; beat:string; outcome?:string;
  runeCycle?:{hitAt?:number;firstPulseAt?:number} }
export type GroundPose = { clip:GroundClip;time:number;from?:{clip:GroundClip;time:number;weight:number} }

export const shieldRadius=collapseRadius
export const shieldCenterY=1.53
export const landingContact=28/30
export const landingSettled=59/30
export const returnSpeed=2.2
const limit=(n:number)=>Math.max(0,Math.min(1,n))
const ease=(n:number)=>{const u=limit(n);return u*u*(3-2*u)}

export function shieldTravel(path:NonNullable<Rom4State['approach']>,elapsed:number) {
  const braking=Math.max(0,elapsed-(path.duration-path.brake))
  return Math.min(path.length,(elapsed-braking**2/(2*path.brake))*returnSpeed)
}

export function shieldGroundPose(run:Sequence):GroundPose|undefined {
  const shield=run.rom4,path=shield?.approach
  if(!path||!shield||shield.liftAt!==undefined||(run.beat!=='center'&&run.beat!=='windup'))return
  const elapsed=run.time-path.at
  const brakeAt=path.duration-path.brake
  const stride=26/30
  const raw=17/30+(shieldTravel(path,Math.min(elapsed,path.duration))-shieldTravel(path,brakeAt))/2.55
  const walkTime=((raw%stride)+stride)%stride
  const idleTime=(run.time-shield.shieldAt!)%2
  const nearCenter=path.duration<.42
  if(!nearCenter&&elapsed<brakeAt){
    const weight=1-ease(elapsed/.18)
    return {clip:'Walk',time:walkTime,from:weight>0?{clip:'Idle',time:idleTime,weight}:undefined}
  }
  const blendAt=nearCenter?0:brakeAt
  const weight=1-ease((elapsed-blendAt)/Math.max(.12,path.duration-blendAt+.07))
  return {clip:'LiftOff',time:0,from:weight>0?{clip:nearCenter?'Idle':'Walk',time:nearCenter?idleTime:walkTime,weight}:undefined}
}

export function shieldHoverDelay(run:Sequence) {
  const shield=run.rom4
  if(shield?.liftAt===undefined||shield.shieldAt===undefined)return 0
  return Math.max(0,approachBudget-(shield.liftAt-shield.shieldAt))
}

export function shieldCollapseAge(run:Sequence) {
  const shield=run.rom4
  if(shield?.liftAt===undefined)return
  if(run.beat==='windup'){
    const elapsed=run.time-shield.liftAt
    return Math.min(elapsed,Math.max(hoverAt,elapsed-shieldHoverDelay(run)))
  }
  if(run.beat==='void'&&shield.collapseAt!==undefined)return floorContactAt+run.time-shield.collapseAt
}

export function shieldRuneImpactAt(run:Sequence) {
  const pressed=run.runeCycle?.hitAt
  if(pressed!==undefined&&run.rom4)return pressed+secondRuneContact
}

export function shieldAirPose(run:Sequence) {
  const shield=run.rom4
  if(!shield)return
  const impact=shieldRuneImpactAt(run)
  if(run.beat==='void'&&impact!==undefined&&run.time>=impact)
    return {clip:'Landing',time:Math.min(landingContact,run.time-impact)} as const
  if(shield.liftAt!==undefined&&(run.beat==='windup'||run.beat==='void')){
    const age=run.time-shield.liftAt
    return age<hoverAt?{clip:'LiftOff',time:age} as const:{clip:'Hover',time:(age-hoverAt)%2} as const
  }
  if(run.beat==='restore')
    return {clip:'Landing',time:Math.min(landingSettled,run.elapsed+(shield.shatter?landingContact:0))} as const
}

export const shieldIsUp=(run:Sequence)=>run.rom4?.shieldAt!==undefined&&!run.outcome
export const shieldRunesOpen=(run:Sequence)=>run.beat==='void'&&run.elapsed>=runeOpenAfterContact

export function shieldResolution(run:Sequence) {
  const shield=run.rom4,at=shield?.shatter?.at??shield?.healAt
  if(!shield||at===undefined||run.beat!=='restore')return
  const duration=landingSettled-(shield.shatter?landingContact:0)
  const remaining=Math.max(0,duration-(run.time-at))
  return {progress:1-remaining/duration,alpha:Math.min(1,remaining/(10/60))}
}

export function shieldVolume(b:Battle,run:Sequence):FlightPoint {
  const ground=shieldGroundPose(run),pose=shieldAirPose(run)??ground
  const sample=(clip:keyof typeof pelvis,time:number)=>{
    const track=pelvis[clip],frame=Math.max(0,time*30),first=Math.min(track.length-2,Math.floor(frame))
    return track[first]+(track[first+1]-track[first])*(frame-first)
  }
  let y=b.boss.height+shieldCenterY
  if(pose){
    let height=sample(pose.clip,pose.time)
    if(ground?.from)height+=(sample(ground.from.clip,ground.from.time)-height)*ground.from.weight
    y=shieldCenterY+(height-pelvis.LiftOff[0])*.8
  }
  return {x:b.boss.x,z:b.boss.z,y}
}
