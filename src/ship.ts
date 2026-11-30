import follow from './ship-follow.json'
import castFrames from './ship-cast-socket.json'
import type { Point } from './battle'

export const shipSummonSpeed = 1.5
export const shipSummonDuration = follow.duration/shipSummonSpeed
// ShipSummon source frames at 30 fps: pinch the card, let go, begin unfolding.
export const shipSummonSounds = [[42,'ship-card'],[55,'ship-play'],[67,'ship-open']] as const
export const shipEndDuration = .8
export function shipAtEnd(boss: Point & {yaw:number}, age:number) {
  if (age>=shipSummonDuration) return shipPosition(boss,age-shipSummonDuration)
  const frame=Math.max(0,age*shipSummonSpeed*120), i=Math.min(castFrames.length-2,Math.floor(frame)), u=frame-i
  const [x,y,z,pitch,tilt,roll,sx,sy,sz]=castFrames[i].map((value,k)=>value+(castFrames[i+1][k]-value)*u)
  // The prop stays hidden in the card until the actual summon.
  if (Math.max(sx,sy,sz)<.025) return
  const yaw=Math.PI-boss.yaw, scale=.8
  return {x:boss.x+scale*(x*Math.cos(yaw)+z*Math.sin(yaw)),y:y*scale,
    z:boss.z+scale*(x*Math.sin(yaw)-z*Math.cos(yaw)),yaw:yaw+tilt,pitch,roll,
    sx:sx*scale,sy:sy*scale,sz:sz*scale}
}
export function shipPosition(boss: Point & {yaw: number}, sinceSummon: number) {
  const yaw = Math.PI-boss.yaw
  return {
    x:boss.x+follow.x*Math.cos(yaw)+follow.z*Math.sin(yaw),
    z:boss.z+follow.x*Math.sin(yaw)-follow.z*Math.cos(yaw),
    y:follow.y+.045*Math.sin(5*sinceSummon)*Math.min(1,3*sinceSummon),
    yaw:yaw+follow.tilt,
    sx:follow.scale,sy:follow.scale,sz:follow.scale
  }
}
