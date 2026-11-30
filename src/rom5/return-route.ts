import type {HammerTrial} from '../battle'

export const centerCheckpoint=9
export const returnLiftRow=centerCheckpoint+1
export const returnShuttleRow=centerCheckpoint+2
export const returnTrap=centerCheckpoint+4
export const flashRow=returnTrap+2
export const flashExitRow=flashRow+1
export const finalRideRow=centerCheckpoint+9
export const launchRow=finalRideRow-1
export const launchLifetime=1.04
const fuseDuration:Partial<Record<number,number>>={
  [returnTrap-1]:1.50,[flashRow-1]:1.45,
  [flashRow]:.90,[flashExitRow]:.88
}

export const returnRoute:HammerTrial['platforms']=[
  {x:2.57,y:1.02,z:-.70,halfX:.83,halfZ:.73},
  {x:4.91,y:2.25,z:-1.62,halfX:.65,halfZ:.58},
  {x:3.26,y:3.00,z:4.70,halfX:.84,halfZ:.77},
  {x:1.25,y:3.39,z:5.63,halfX:.68,halfZ:.63,crumbles:true},
  {x:-1.98,y:3.76,z:6.38,halfX:.74,halfZ:.64},
  {x:-3.80,y:4.08,z:4.98,halfX:.73,halfZ:.63},
  {x:-4.04,y:4.33,z:2.75,halfX:.68,halfZ:.60},
  {x:-2.88,y:4.60,z:1.28,halfX:.71,halfZ:.65,crumbles:true},
  {x:-.91,y:4.90,z:1.55,halfX:.68,halfZ:.64}
]

export function launchPadPose(trial:HammerTrial,time:number) {
  const pad=trial.platforms[launchRow]
  const age=time-trial.landedAt[launchRow]
  const fold=Math.max(0,Math.min(1,(age-.25)/(launchLifetime-.25)))
  const lost=pad.halfX*.74*fold
  return {...pad,x:pad.x+lost,halfX:pad.halfX-lost}
}

export function returnFuse(trial:HammerTrial,row:number) {
  if (!trial.parkour?.chains) return
  const duration=fuseDuration[row]
  const landed=trial.landedAt[row]
  if (duration===undefined || landed===undefined) return
  const age=trial.castTime-landed
  if (age>=duration) return 'off'
  if (row===flashRow || age>=duration-.51) return 'flash'
}

