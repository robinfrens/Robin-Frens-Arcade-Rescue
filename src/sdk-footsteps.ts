import type { Placement } from './stage'

// Ground contacts measured in the exported GLB clips. The weapon run cycles
// share the same lower-body animation. Carry uses the authored gait.
const run = { period:.30, left:4/120, right:25/120 }
const carry = { period:.30, left:.282, right:.132 }
const bossWalk = { period:26/30, left:36/120, right:88/120 }
const bossChase = { period:.80, left:12/120, right:60/120 }

const ashGaits: Partial<Record<string, typeof run>> = {
  Run:run, BowRun:run, StaffRun:run, DaggerRun:run,
  Carry:carry, CarryStart:carry, HammerWalk:carry, HammerWalkStart:carry
}

export function footstepFrame(previous: Placement | undefined, pose: Placement, clock: number, dt: number) {
  const boss = pose.id.startsWith('boss-')
  const gait = pose.clip && (boss
    ? pose.clip==='Walk' ? pose.model==='boss-chase' ? bossChase : bossWalk : undefined
    : ashGaits[pose.clip])
  if (!gait) return {clock:0}
  const time = pose.clipTime ?? 0
  if (previous?.model!==pose.model || previous.clip!==pose.clip || previous.clipStart!==pose.clipStart) return {clock:time}

  const speed = pose.speed ?? 1
  const next = pose.clipTime ?? clock+dt*speed
  const advance = next-clock+(next<clock ? gait.period : 0)
  const travel = Math.hypot(pose.x-previous.x,pose.z-previous.z)
  // Simulation consumes fixed 60 Hz ticks; a rendered frame can contain
  // one extra boundary tick. Teleports are outside this walking bound.
  const walkLimit = (dt+1/60)*6.5
  if (speed<=0 || advance<=0 || advance>dt*Math.max(1,speed)+.01 ||
      travel<.001 || travel>walkLimit) return {clock:next}

  const phase = clock%gait.period
  const until = (contact: number) => contact-phase>1e-8 ? contact-phase : gait.period+contact-phase
  const left = until(gait.left), right = until(gait.right)
  return {clock:next, side:Math.min(left,right)<=advance+1e-8 ? (left<right?-1:1) : undefined}
}
