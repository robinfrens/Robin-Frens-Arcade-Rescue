import type {Point3} from './boss-hit'
import {pawContactFallback,pawHitsCape,pawTip,type PawStrike} from './paw-strike'
import {resolveSdkBossNearest} from './sdk-boss-contact'
import {distanceSquared} from './closest-triangle'

type Pose = Parameters<typeof resolveSdkBossNearest>[2]
export type PawBossPose = () => Pose | undefined

export function choosePawSurface(point:Point3|undefined,fallback:Point3,cape:boolean) {
  // At 30 Hz a small displacement on swinging cloth is less reliable than the fallback.
  return point&&(!cape||distanceSquared(point,fallback)>.02**2)?point:fallback
}

export function createPawContactCache(resolve=resolveSdkBossNearest) {
  const saved=new WeakMap<PawStrike,Point3>()
  return (strike:PawStrike,peak:number,bossPose?:PawBossPose):Point3|undefined=>{
    if(!strike.contactBoss)return undefined
    const previous=saved.get(strike)
    if(previous)return previous
    const tip=pawTip(strike,peak), fallback=pawContactFallback(strike,tip)
    if(!fallback)return undefined
    const cape=pawHitsCape(strike,tip), pose=bossPose?.()
    const contact=choosePawSurface(pose&&resolve(cape?fallback:tip,cape,pose)?.point,fallback,cape)
    saved.set(strike,contact)
    return contact
  }
}
