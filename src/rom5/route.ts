import type { Battle, HammerTrial } from '../battle'
import type {ChainProgress} from './chains'
import {returnTrap} from './return-route'

export const classicFerryRow = 6
export const ferryRow = 5
export const ferryCheckpoint = ferryRow-1
export const ferryExitRow = ferryRow+1
export const cutContact = .30
export const pressRow = ferryExitRow+1
export const sinkRow = pressRow+1
export const pressExitDelay=.48

const openingTime = .42
const foldAngle = Math.PI/3
const startLift = .68
const ferryPause=.92
const ferryOut=3.35
const ferryFarPause=1.60
const ferryBack=1.55
const ferryCycle=ferryPause+ferryOut+ferryFarPause+ferryBack
const spikeHeight=.50
const clamp01=(n:number)=>Math.max(0,Math.min(1,n))

export interface ParkourProgress {
  cuts: Record<number,number | undefined>
  swingAt?: number
  swingMoving?: boolean
  clawStrike?: {from:{x:number;z:number};to:{x:number;z:number;yaw:number}}
  liftSide?: {axis:'x'|'z'; direction:-1|1}
  starterDocked?: boolean
  chains?: Record<number,ChainProgress | undefined>
  lastHazard?: 'spikes' | 'press'
}

function boardingPhase(trial:HammerTrial,time:number) {
  const landed=trial.landedAt[ferryCheckpoint-1] ?? time
  return (Math.max(0,time-landed)+ferryCycle-.57)%ferryCycle
}

export function boardingFerryPose(trial:HammerTrial,time:number) {
  const pad=trial.platforms[ferryRow]
  const dock=pad.ferryTo!
  const phase=boardingPhase(trial,time)
  const outward=clamp01((phase-ferryPause)/ferryOut)
  const back=clamp01((phase-ferryPause-ferryOut-ferryFarPause)/ferryBack)
  const distance=Math.sin(outward*Math.PI/2)**4*(1-back*back*(3-2*back))
  return {...pad,x:pad.x+(dock.x-pad.x)*distance,z:pad.z+(dock.z-pad.z)*distance}
}

export function boardingSpikes(trial:HammerTrial,time=trial.castTime) {
  if (!trial.parkour?.chains || trial.highestRow<ferryCheckpoint-1 || trial.highestRow>ferryRow) return
  const phase=boardingPhase(trial,time)
  const height=spikeHeight*Math.max(1-clamp01((phase-.22)/.30),clamp01((phase-2.80)/.31))
  return {pad:trial.platforms[ferryCheckpoint],height}
}

export const spikeOffsets=[-.65,0,.65].flatMap(x=>[-.62,0,.62].map(z=>({x,z})))

export function boardingSpikesHit(b:Battle) {
  const spikes=b.hammerTrial && boardingSpikes(b.hammerTrial)
  if (!spikes || spikes.height<=.03) return false
  const p=b.player
  const {pad,height}=spikes
  return p.height>=pad.y-.12 && p.height<pad.y+height &&
    spikeOffsets.some(offset=>Math.hypot(p.x-pad.x-offset.x*pad.halfX,p.z-pad.z-offset.z*pad.halfZ)<.37)
}

export function pressPose(trial:HammerTrial) {
  const boarded=trial.landedAt[pressRow]
  if (!trial.parkour?.chains || trial.highestRow!==pressRow || boarded===undefined) return
  const pad=trial.platforms[pressRow]
  const at=trial.landedLane[pressRow]===0 ? pad.alternate ?? pad : pad
  const age=trial.castTime-boarded
  const closing=age>=.63
  const gap=pad.halfX+.25-(pad.halfX+.22)*Math.min(1,Math.max(0,(age-.63)/.50))
  return {x:at.x,z:at.z,y:pad.y+.35,gap,halfZ:pad.halfZ,closing}
}

export function pressHits(b:Battle) {
  const press=b.hammerTrial && pressPose(b.hammerTrial)
  const p=b.player
  return !!press?.closing && Math.abs(Math.abs(p.x-press.x)-press.gap)<.22 &&
    Math.abs(p.z-press.z)<press.halfZ+.12 && p.height>press.y-.67 && p.height<press.y+.11
}

export function gateRow(row: number,trial: HammerTrial) {
  return row===0 || (trial.parkour?.chains ? row===ferryExitRow || row===returnTrap : row===1 || row===classicFerryRow+1)
}

export function gateCutAge(trial: HammerTrial,row: number) {
  const cut = trial.parkour?.cuts[row]
  return cut===undefined ? -Infinity : trial.castTime-cut-cutContact
}

export function gateProgress(trial: HammerTrial,row: number) {
  return Math.min(1,Math.max(0,gateCutAge(trial,row)/openingTime))
}

export function rearmReturnTrap(trial:HammerTrial) {
  if (trial.parkour?.chains && trial.highestRow===returnTrap-1 && gateCutAge(trial,returnTrap)>2.50) {
    delete trial.parkour.cuts[returnTrap]
  }
}

export function gatePose(trial: HammerTrial,row: number,progress = gateProgress(trial,row)) {
  const pad = trial.platforms[row]
  if (row===0) {
    const y=pad.y+startLift*(1-progress*progress)
    return {pad,board:{x:pad.x,y,z:pad.z},strap:{x:pad.x,y:y+.065,z:pad.z+pad.halfZ+.045},pitch:0,roll:0}
  }
  const alongZ = row===1
  const fromEast=row===returnTrap
  const arm = alongZ ? pad.halfZ : pad.halfX
  const angle = foldAngle*(1-progress*progress*(3-2*progress))
  const sine = Math.sin(angle), cosine = Math.cos(angle)
  // The board rotates around its near edge. Its closed pose never creates support.
  const at = (length: number,up: number) => {
    const along = (length*cosine-up*sine)*(alongZ?-1:1)
    return {x:pad.x+(alongZ?0:(along-arm)*(fromEast?-1:1)),z:pad.z+(alongZ?along+arm:0),y:pad.y+length*sine+up*cosine}
  }
  return {pad,board:at(arm,0),strap:at(arm*.72,.035),pitch:alongZ?-angle:0,roll:alongZ?0:angle*(fromEast?-1:1)}
}

export function gateRope(trial: HammerTrial,row: number) {
  const {pad,strap} = gatePose(trial,row,0)
  const alongZ = row<=1
  const hooks = [-1,1].map(side=>({
    x:alongZ ? pad.x+side*(pad.halfX+.14) : strap.x+(row===returnTrap?.31:-.31),
    z:alongZ ? strap.z+(row===0?-.12:.31) : pad.z+side*(pad.halfZ+.14),
    y:strap.y+(row===0?.35:-.25)
  }))
  const age = gateCutAge(trial,row)
  const fall = Math.min(1,Math.max(0,age/.46))
  const tips = hooks.map(hook=>({
    x:strap.x+(hook.x-strap.x)*.69*fall,
    y:strap.y-(strap.y-hook.y)*fall-.48*fall*fall,
    z:strap.z+(hook.z-strap.z)*.69*fall
  }))
  return {hooks,tips,strap,age,alongZ,baseY:row===0?0:pad.y}
}

export function gateCutTarget(b: Battle,row: number) {
  const trial = b.hammerTrial
  if (!trial?.parkour || !gateRow(row,trial) || row!==trial.highestRow+1 || b.jumpVelocity!==0) return
  const ferry=trial.parkour.chains?ferryRow:classicFerryRow
  if (row===ferry+1 && trial.riding!==ferry) return
  const p=b.player
  const reach = row===ferry+1 ? 1.68 : 1.42
  if (!trial.parkour.chains || row!==returnTrap) {
    const strap=gatePose(trial,row).strap
    if (Math.abs(p.height+.68-strap.y)<.7 && Math.hypot(p.x-strap.x,p.z-strap.z)<=reach) return strap
    return
  }

  const rope=gateRope(trial,row)
  let nearest:typeof rope.strap|undefined
  let best=reach
  for (const [index,start] of rope.hooks.entries()) {
    const end=rope.tips[index]
    const dx=end.x-start.x,dz=end.z-start.z
    const lengthSquared=dx*dx+dz*dz
    const t=lengthSquared ? clamp01(((p.x-start.x)*dx+(p.z-start.z)*dz)/lengthSquared) : 0
    const point={x:start.x+dx*t,y:start.y+(end.y-start.y)*t,z:start.z+dz*t}
    const distance=Math.hypot(p.x-point.x,p.z-point.z)
    if (distance<=best && Math.abs(p.height+.68-point.y)<.7) {
      best=distance
      nearest=point
    }
  }
  return nearest
}

export function gateInReach(b: Battle,row: number) {
  return gateCutTarget(b,row)!==undefined
}

export function resetParkourGates(trial: HammerTrial) {
  const cuts=trial.parkour?.cuts
  const ferry=trial.parkour?.chains?ferryRow:classicFerryRow
  if (cuts && trial.highestRow<ferry) delete cuts[ferry+1]
}
