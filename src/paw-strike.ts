import motion from './paw-strike-motion.json'
import {bossContactFrame,capeSurface,rearOfBoss,type BossPose,type Point3} from './boss-hit'

export const pawPeaks = [.168,.2058,.2279] as const
export const pawLife = [.19,.19,.24] as const
export type PawMove = 0 | 1 | 2
type RootSample = {age:number;root:BossPose}
export type PawStrike = {
  move:PawMove; running:boolean; startedAt:number; hit:boolean
  roots:RootSample[]; contactBoss?:BossPose
}
export function pawClip(move:PawMove,running:boolean) {
  return `Paw${move}${running?'Run':'Idle'}` as const
}

export function pawTip(strike:PawStrike,age:number):Point3 {
  const {points,duration}=motion[pawClip(strike.move,strike.running)]
  const frame=Math.max(0,Math.min(1,age/duration))*(points.length-1)
  const index=Math.floor(frame),a=points[index],c=points[Math.min(index+1,points.length-1)]
  const u=frame-index
  const x=a[0]+(c[0]-a[0])*u,y=a[1]+(c[1]-a[1])*u,z=a[2]+(c[2]-a[2])*u
  const samples=strike.roots
  const next=samples.findIndex(sample=>sample.age>=age)
  const p=next<=0?samples[next<0?samples.length-1:0]:samples[next-1]
  const q=next>0?samples[next]:p
  const v=q===p?0:(age-p.age)/(q.age-p.age)
  const yaw=p.root.yaw+Math.atan2(Math.sin(q.root.yaw-p.root.yaw),Math.cos(q.root.yaw-p.root.yaw))*v
  return {x:p.root.x+(q.root.x-p.root.x)*v-x*Math.cos(yaw)+z*Math.sin(yaw),
    y:p.root.height+(q.root.height-p.root.height)*v+y,
    z:p.root.z+(q.root.z-p.root.z)*v+x*Math.sin(yaw)+z*Math.cos(yaw)}
}

export function pawHitsCape(strike:PawStrike,tip:Point3) {
  return !!strike.contactBoss&&rearOfBoss(strike.contactBoss,tip)
}

export function pawContactFallback(strike:PawStrike,tip:Point3):Point3|undefined {
  const boss=strike.contactBoss
  if(!boss)return
  if(rearOfBoss(boss,tip))return capeSurface(boss,tip).point
  const {c,s,side,front}=bossContactFrame(boss,tip)
  const height=Math.max(.06,Math.min(1.56,tip.y-boss.height))
  const leg=height<.90
  const offset=leg?Math.sign(side||1)*.22:0
  const rx=leg?.18:.39,rz=leg?.22:.25
  const length=Math.hypot((side-offset)/rx,front/rz)||1
  const x=offset+(side-offset)/length,z=front/length
  return {x:boss.x+x*c+z*s,y:boss.height+height,z:boss.z-x*s+z*c}
}
