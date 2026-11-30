import {exitCeiling,rescuedSeats,victoryCameraReach,victoryFloor,victoryFriendCheer,victoryWalk} from "./rom5/victory"
import { ashStart, playfieldOf, starterShelf } from './arena'
import { capsuleHammerRelease, kittenRunToOutlet, OUTLET, SLOT, type Battle, type Point } from './battle'
import { placeCombatSignals } from './effects'
import { carryPose, carriedRomPose, type CarryClip } from './carry-motion'
export const capsulePixelDuration=1.06

export type Clip = CarryClip | `Paw${number}${'Idle'|'Run'}` | `Staff${'Idle'|'Run'|'Jump'|'Shoot'|'ShootRun'}` | `Dagger${'Idle'|'Run'|'Jump'|'Strike'|'StrikeRun'}` | 'RingTap' | 'StrikeClose' | 'ShipSummon' | 'CloneCast' | 'Break' | 'LiftOff' | 'Hover' | 'Landing' | 'HammerLift' | 'HammerStrike' | 'BowIdle' | 'BowRun' | 'BowShoot' | 'BowShootRun' | 'Idle' | 'Walk' | 'Run' | 'Strike' | 'Jump' | 'Swing' | 'Cheer' | `Crest_${number}_${number}`
export type Placement = {
  id: string
  model: string
  x: number
  y: number
  z: number
  yaw: number
  pitch?: number
  roll?: number
  sx?: number
  sy?: number
  sz?: number
  clip?: Clip
  clipTime?: number
  clipStart?: number
  speed?: number
}

type Spot = Point & { y: number }
export type Orbit = { yaw: number; pitch: number }
const tau = 2 * Math.PI
const limit = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
const unit = (v: number) => limit(v, 0, 1)
const ease = (v: number) => { const t = unit(v); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const size = (s: number) => ({ sx: s, sy: s, sz: s })
const direction = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)
const face = (heading: number) => Math.PI - heading

// Game coordinates use +Z into the cabinet. At the rendering boundary negate Z;
// placement angles already describe the model's local YXZ Euler rotation in Three.
export function worldInput(orbit: Orbit, side: number, forward: number): Point {
  const c = Math.cos(orbit.yaw), s = Math.sin(orbit.yaw)
  return { x: side * c + forward * s, z: forward * c - side * s }
}
export function orbitStart(): Orbit { return { yaw: ashStart.yaw + .30, pitch: .16 } }
export function orbitBy(view: Orbit, dx: number, dy: number) {
  view.yaw = (view.yaw + dx * .0043) % tau
  view.pitch = limit(view.pitch + dy * .0032, -1.04, .78)
}
export function cameraRig(b: Battle, view: Orbit): { eye: Spot; look: Spot } {
  const forward = worldInput(view, 0, 1), right = worldInput(view, 1, 0)
  const pivot = { x: b.player.x, z: b.player.z, y: 1.18 + b.player.height * .22 }
  const boom = 4.48
  const cos = Math.cos(view.pitch), sin = Math.sin(view.pitch)
  const delta = { x: right.x * .34 - forward.x * cos * boom,
    z: right.z * .34 - forward.z * cos * boom, y: sin * boom }
  let t = 1
  const field = playfieldOf(b)
  if (victoryWalk(b) && b.player.z>field.farZ-.48) {
    pivot.y=Math.min(victoryFloor(b.player)+1.18,exitCeiling(b.player)-.14)
    t=victoryCameraReach(pivot,delta,field)
  } else for (const [from, move, min, max] of [
    [pivot.x, delta.x, -field.halfX+.12, field.halfX-.12],
    [pivot.z, delta.z, field.nearZ+.12, field.farZ-.12],
    [pivot.y, delta.y, .28, 6.3]
  ]) {
    if (move > 0) t = Math.min(t, (max - from) / move)
    if (move < 0) t = Math.min(t, (min - from) / move)
  }
  const eye = { x: pivot.x + t * delta.x, z: pivot.z + t * delta.z, y: pivot.y + t * delta.y }
  return { eye, look: { x: eye.x + forward.x * cos, z: eye.z + forward.z * cos, y: eye.y - sin } }
}

const seats = rescuedSeats
const gingerSize = size(.89)

export function stage(b: Battle, includeWaveModels = true): Placement[] {
  const items: Placement[] = []
  function place(id: string, model: string, at: Point, y: number, props: Partial<Placement> = {}) {
    items.push({ id, model, x: at.x, z: at.z, y, yaw: 0, ...props })
  }
  const { phase, player, boss } = b
  place('cabinet', 'cabinet', { x: 0, z: 0 }, 0)

  const holding = b.rom5HeldFinal || !!b.hammerTrial || ['lift','hammer','pickupRom','carryRom','romGuide','weaponDelivery','finalTransit'].includes(phase)
  const fallen = ['drop', 'kneel', 'finishing', 'won'].includes(phase)
  const cheer = holding || phase === 'won'
  const field = playfieldOf(b)
  const walkingAfterWin=victoryWalk(b)
  const ashFloor=walkingAfterWin?victoryFloor(player):0
  const step = b.moving ? .018 * Math.sin(b.stride) : 0
  const hand = (lateral: number, reach: number) => ({
    x: player.x + Math.cos(player.yaw) * lateral + Math.sin(player.yaw) * reach,
    z: player.z - Math.sin(player.yaw) * lateral + Math.cos(player.yaw) * reach
  })
  place('ash-shadow', 'shadow', player, ashFloor+.016, { sx: .39, sz: .28 })
  const playerClip = walkingAfterWin ? player.height>ashFloor+.025?'Jump':b.moving?'Run':'Idle'
    : phase === 'finishing' || b.swing > 0 && b.hasHammer ? 'Swing'
    : b.hasHammer || b.hasRom ? (b.moving ? 'Carry' : 'CarryIdle')
    : player.height > .035 ? 'Jump' : b.moving ? 'Run' : 'Idle'
  const romCarry=b.hasRom?carryPose('rom',b.carryMotion):undefined
  place('ash', romCarry?'ash-rom':'ash', player, player.height, { yaw: face(player.yaw), clip: playerClip,...romCarry })

  place('boss-shadow', 'shadow', boss, .018, { sx: .86, sz: .61 })
  const striking = b.attack === 'windup' || b.attack === 'swing'
  const chasing = phase === 'chase' || phase === 'mark'
  const bossClip = (chasing || phase==='closing') && striking ? 'Strike' : chasing && b.attack === 'pursue' ? 'Walk' : 'Idle'
  const resting = phase === 'won' ? 1.32 : phase === 'finishing' ? .15 + .9 * ease((b.phaseTime - .24) / .35)
    : phase === 'kneel' ? .15 : (phase === 'drop' && b.landed ? .14 : 0)
  const walking = bossClip === 'Walk' && !holding && !fallen
  const bossId = walking ? 'boss-walking' : holding || fallen ? 'boss-released' : 'boss-armed'
  place(bossId, walking ? 'boss-chase' : 'boss', boss, boss.height + (phase === 'won' ? .26 : 0),
    { yaw: face(boss.yaw), pitch: resting, ...size(.8),
      clip: holding || fallen ? undefined : bossClip,
      speed: bossClip === 'Walk' ? (phase==='mark'?2.65:2.55+.105*b.rescued) / 2.55 : 1 })

  b.capsules.forEach((cap, i) => {
    const friend=b.rom5Friends?.[i]
    if (cap.open && friend && b.time>=friend.startAt) {
      const cheer=friend.leg==='settled'?victoryFriendCheer(b,i):undefined
      const clip=cheer?'Cheer':friend.leg==='settled'?'Idle':'Run'
      place('kitten-'+i,'kitten',friend,Math.max(.03,victoryFloor(friend))+(cheer?.hop??0),
        {...gingerSize,yaw:face(friend.yaw),clip,clipTime:cheer?.time})
      return
    }
    if (!cap.open) {
      place('pad-' + i, 'capsule-base', cap, .012)
      place('glass-' + i, 'dome', cap, .225)
      place('kitten-' + i, 'kitten', cap, .225, {
        ...gingerSize, yaw: .09 * Math.sin(i), clip: 'Idle', speed: .9 + .06 * i
      })
      return
    }
    const approach = unit(cap.escapeTime / kittenRunToOutlet)
    const arrive = ease((cap.escapeTime - kittenRunToOutlet) / 2.4)
    const seat = { x: seats[i], z: field.farZ+1.57 }
    const rampLength = seat.z - OUTLET.z
    const distance = arrive * (rampLength + Math.abs(seat.x - OUTLET.x))
    const at = {
      x: mix(cap.x, OUTLET.x, approach) + Math.sign(seat.x - OUTLET.x) * Math.max(0, distance - rampLength),
      z: mix(cap.z, OUTLET.z, approach) + Math.min(rampLength, distance)
    }
    const galleryTurn = ease((distance - rampLength + .18) / .36)
    const heading = approach < 1 ? direction(cap, OUTLET) : arrive < 1
      ? Math.sign(seat.x - OUTLET.x) * Math.PI / 2 * galleryTurn : direction(at, boss)
    const floor = .03 + .025 * unit((at.z - 7.63) / .15) + .855 * unit((at.z - 7.78) / 1.35)
    place('kitten-' + i, 'kitten', at, floor,
      { ...gingerSize, yaw: face(heading), clip: arrive < 1 ? 'Run' : cheer ? 'Cheer' : 'Idle' })
    if(cap.escapeTime<capsulePixelDuration)
      place('break-capsule-'+i,'capsule-pixels',cap,0,{clip:'Break',clipTime:cap.escapeTime})
  })

  const rail = phase==='finalTransit' ? boss : b.target < 0 ? { x: -2.85 + .31 * Math.sin(b.time * .47), z: 1.95 } : b.trap
  const lowered = phase === 'closing' ? ease(b.phaseTime / .59) : 0
  const squeeze = phase === 'closing' ? ease((b.phaseTime - .49) / .23) : holding ? 1 : 0
  const hub = holding ? 3.00 + boss.height : phase === 'drop' ? 5.72 : 4.90 - 1.90 * lowered
  const gantryHeight = 7.27, trolleyHeight = gantryHeight-.15
  place('gantry', 'gantry', { x: 0, z: rail.z }, gantryHeight)
  place('trolley', 'trolley', rail, trolleyHeight)
  place('cable', 'cable', rail, hub + .13, { sy: trolleyHeight-.21 - (hub+.13) })
  const swivel = b.rom5ClawTurn ? b.rom5ClawTurn.from - boss.yaw : 0
  place('claw', 'claw', rail, hub, { yaw: swivel })
  for (let i = 0; i < 3; i++) {
    const a = .37 + tau * i / 3 + swivel
    place('claw-finger-' + i, 'claw-finger', { x: rail.x + .27 * Math.sin(a), z: rail.z - .27 * Math.cos(a) },
      hub - .13, { yaw: a, pitch: -.24 + .52 * squeeze })
  }
  placeCombatSignals(b, place, includeWaveModels)

  if (b.hasHammer) {
    place('loose-hammer', 'hammer', hand(.26, .14), player.height + .47 + step,
      { yaw: face(player.yaw), pitch: -.46 - b.swing * 1.58, roll: .2 })
  } else if (b.hammerRelease) {
    const {startY,startedAt} = b.hammerRelease
    const progress = unit((b.time-startedAt)/capsuleHammerRelease.duration)
    place('loose-hammer','hammer',b.hammer,mix(startY,.181,progress*progress),{
      yaw:face(b.hammerYaw ?? player.yaw)-Math.PI/2,
      pitch:mix(capsuleHammerRelease.pitch,-Math.PI/2,ease(progress))
    })
  } else if (holding || fallen) {
    const f = phase === 'lift' ? ease(b.phaseTime / .38) : 1
    const recall = phase === 'drop' && !b.rom5HeldFinal && b.health > 0 ? ease((b.phaseTime - 1.22) / .46) : 0
    const at = { x: mix(boss.x, b.hammer.x, f * (1 - recall)), z: mix(boss.z, b.hammer.z, f * (1 - recall)) }
    if (phase === 'lift' || phase === 'kneel') {
      const yaw = face(b.hammerYaw ?? player.yaw)-Math.PI/2
      place('loose-hammer','hammer',at,mix(1.62,.181,f),
        {yaw,pitch:-Math.PI/2,roll:0})
    } else {
      place('loose-hammer','hammer',at,mix(1.62,.181,f*(1-recall)),
        {yaw:face(b.hammerYaw ?? player.yaw)-Math.PI/2,pitch:-Math.PI/2})
    }
    if (phase === 'lift' || phase === 'kneel') place('hammer-guide', 'target', b.hammer, .055, size(.55))
  }
  if (phase === 'ready' && !b.hasRom) {
    place('rom', 'rom', starterShelf, .735, { yaw: Math.PI/2, pitch: -Math.PI/15 })
  } else if (phase === 'pickupRom') {
    place('rom', 'rom', b.rom, .48 + .07 * Math.sin(4 * b.time), { yaw: 1.4 * b.time })
  } else if (romCarry) {
    const socket=carriedRomPose(player,romCarry)
    place('rom', 'rom', socket, socket.y, {yaw:socket.yaw,pitch:socket.pitch,roll:socket.roll})
    place('slot-guide', 'target', {x:SLOT.x+.49,z:SLOT.z}, .052, size(.48))
  }
  return items
}
