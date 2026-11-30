import type {Battle, Point} from '../battle'
import {playfieldOf, type Playfield} from '../arena'
import {portraitPhases,portraitStretch} from './portrait-timing'

const hammerGone=(portraitPhases[1].start+portraitPhases[1].peel)*portraitStretch
// Floor and opening in the cabinet's prize_outlet geometry.
const exitX=6.74, openingHalf=.98, galleryFront=9.13, galleryBack=10.01
const rampStart=7.63, rampLip=7.78
const rampExit={x:exitX,z:rampStart-.52}
export const rescuedSeats=[5.9,4.8,1.4,-.7,-2.35]
const meetingOffsets=[{x:.55,z:.90},{x:1.26,z:1.65},{x:1.67,z:-.64},{x:2.25,z:.80},{x:2.80,z:-.35}]
const cheerDuration=82/30

export interface VictoryFriend extends Point {
  yaw:number
  startAt:number
  leg:'gallery'|'ramp'|'meeting'|'settled'
  destination:Point
  greetYaw:number
}

export function victoryWalk(b:Battle) {
  return b.phase==='won' && b.rom5FinishAt!==undefined && b.time-b.rom5FinishAt>=hammerGone
}

export function victoryFloor(p:Point) {
  if(p.z>=galleryFront)return .91
  if(Math.abs(p.x-exitX)>openingHalf || p.z<rampStart)return 0
  if(p.z<rampLip)return .018+.037*(p.z-rampStart)/(rampLip-rampStart)
  return .055+.855*(p.z-rampLip)/(galleryFront-rampLip)
}

export function advanceVictoryFriends(b:Battle,dt:number) {
  const field=playfieldOf(b)
  b.rom5Friends??=rescuedSeats.map((x,i)=>{
    const offset=meetingOffsets[i]
    const destination={
      x:Math.max(-field.halfX+.45,Math.min(field.halfX-.45,b.player.x+offset.x)),
      z:Math.max(field.nearZ+.45,Math.min(rampStart-.6,b.player.z+offset.z))
    }
    return {x,z:field.farZ+1.57,yaw:Math.PI/2,startAt:b.time+i*.17,leg:'gallery',destination,
      greetYaw:Math.atan2(b.player.x-destination.x,b.player.z-destination.z)}
  })
  for(const friend of b.rom5Friends) {
    if(b.time<friend.startAt||friend.leg==='settled')continue
    const target=friend.leg==='gallery'?{x:exitX,z:friend.z}:friend.leg==='ramp'?rampExit:friend.destination
    const dx=target.x-friend.x,dz=target.z-friend.z,distance=Math.hypot(dx,dz)
    if(distance>.0001) {
      const step=Math.min(3.72*dt,distance)
      const turn=Math.atan2(dx,dz)-friend.yaw
      friend.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,11*dt)
      friend.x+=dx/distance*step
      friend.z+=dz/distance*step
      if(step<distance)continue
    }
    if(friend.leg==='gallery')friend.leg='ramp'
    else if(friend.leg==='ramp')friend.leg='meeting'
    else {
      friend.leg='settled'
      friend.yaw=friend.greetYaw
    }
  }
  if(b.rom5CheerAt===undefined && b.rom5Friends.every(friend=>friend.leg==='settled')) {
    b.rom5CheerAt=b.time+.1
  }
}

export function victoryFriendCheer(b:Battle,i:number) {
  if(b.rom5CheerAt===undefined)return
  const elapsed=b.time-b.rom5CheerAt-i*.05
  if(elapsed<0)return
  const time=elapsed%cheerDuration
  const hop=.16*Math.max(0,1-((time-.66)/.27)**2,1-((time-1.49)/.26)**2)
  return {time,hop}
}

export function exitCeiling(p:Point) {
  if(p.z<7.77 || p.z>=8.975 || Math.abs(p.x-exitX)>openingHalf)return Infinity
  return 1.625+.415*Math.max(0,(p.z-8.255)/(8.975-8.255))
}

export function fitVictoryExit(p:Point,previous:Point,farZ:number,clearanceX:number,clearanceZ:number) {
  const front=farZ-clearanceZ
  const gallery=galleryFront+clearanceZ
  const half=openingHalf-clearanceX
  if(p.z<=front)return
  if(p.z>=gallery){p.z=Math.min(p.z,galleryBack-clearanceZ);return}
  if(Math.abs(p.x-exitX)<=half)return
  if(previous.z>=galleryFront)p.z=gallery
  else if(previous.z>front && Math.abs(previous.x-exitX)<=openingHalf)
    p.x=exitX+Math.sign(p.x-exitX)*half
  else p.z=front
}

type Spot=Point & {y:number}
export function victoryCameraReach(pivot:Spot,delta:Spot,field:Playfield) {
  const margin=.12
  let reach=0
  for(let i=1;i<=48;i++) {
    const t=i/48
    const p={x:pivot.x+t*delta.x,z:pivot.z+t*delta.z,y:pivot.y+t*delta.y}
    if(Math.abs(p.x)>field.halfX-margin || p.z<field.nearZ+margin || p.z>galleryBack-margin)break
    if(p.z>field.farZ-margin && p.z<galleryFront && Math.abs(p.x-exitX)>openingHalf-margin)break
    if(p.y<victoryFloor(p)+margin || p.y>Math.min(6.3,exitCeiling(p)-margin))break
    reach=t
  }
  return reach
}
