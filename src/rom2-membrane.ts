import type { Battle } from './battle'
import { challengeOf } from './design-challenges'
import { campaignRoundIds } from './arena'
import { wall } from './rom2-layout.mjs'

type Pulse = {x:number;y:number;at:number}
export type MembraneState = {startedAt:number;pressing:boolean;contact?:Pulse;shot?:Pulse}
export const membraneBoundary = wall.z-wall.playerClearance
export const enteringLaserRound = (b:Battle) => b.phase==='drop'&&campaignRoundIds[b.rescued-1]==='bow-eyes'

export function syncMembrane(b:Battle) {
  const run=challengeOf(b)
  if (enteringLaserRound(b) || run?.bowRound&&run.campaign) {
    b.membrane ??= {startedAt:b.time,pressing:false}
  } else b.membrane=undefined
}

export function stopAtMembrane(b:Battle,jump:boolean) {
  const p=b.player,contact=b.membrane
  const pushing=p.z>membraneBoundary
  p.z=Math.min(p.z,membraneBoundary)
  if(!contact)return
  if(pushing&&!contact.pressing || jump&&p.z>=membraneBoundary-.01) {
    contact.contact={x:p.x,y:p.height+.52,at:b.time}
  }
  contact.pressing=pushing
}

export function recordMembraneCrossing(b:Battle,tip:{x:number;y:number;z:number},next:typeof tip,dt:number) {
  if(!b.membrane || tip.z>=wall.z || next.z<wall.z)return
  const t=(wall.z-tip.z)/(next.z-tip.z)
  const x=tip.x+(next.x-tip.x)*t,y=tip.y+(next.y-tip.y)*t
  if(y>=0 && y<wall.height+1.8 && Math.abs(x)<=wall.width/2) {
    b.membrane.shot={x,y,at:b.time-(1-t)*dt}
  }
}

export function membraneFrame(b:Battle) {
  const field=b.membrane
  if(!field)return
  const p=b.player,distance=Math.max(0,membraneBoundary-p.z)
  const t=Math.min(1,distance/.48)
  const contactAge=field.contact?b.time-field.contact.at:-1
  const shotAge=field.shot?b.time-field.shot.at:-1
  return {time:b.time-field.startedAt,proximity:1-t*t*(3-2*t),contactAge,shotAge,
    contact:field.contact&&contactAge<.8?field.contact:{x:p.x,y:p.height+.52},shot:field.shot}
}
