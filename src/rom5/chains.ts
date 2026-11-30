import type {Battle,HammerTrial} from '../battle'
import staffDagger from '../staff-dagger-anchors.json'
import {boardingSpikes,cutContact,ferryCheckpoint,ferryExitRow,pressPose,pressRow,sinkRow} from './route'
import {centerCheckpoint,finalRideRow,flashExitRow,flashRow,launchRow,returnLiftRow,returnRoute,returnShuttleRow,returnTrap} from './return-route'
export {centerCheckpoint} from './return-route'

const shuttlePad=returnRoute[returnShuttleRow-centerCheckpoint-1]
const trapApproach=returnRoute[returnTrap-centerCheckpoint-2]
const collarHeight=.20
export const bossHoverClearance=.28
export const clawDescentTime=1.36
export const clawFinishYaw=Math.PI
export const clawContact=staffDagger.dagger.events.DaggerStrike
export const clawCollarWork=.13
const routes = [
  {row:centerCheckpoint,kind:'drop',end:{x:.34,y:.50,z:.23},seconds:1.67},
  {row:returnLiftRow,kind:'lift',end:{x:2.57,y:1.94,z:-.70},seconds:.58},
  {row:returnShuttleRow,kind:'shuttle',end:{x:trapApproach.x+.76,
    y:trapApproach.y-.25,z:trapApproach.z-trapApproach.halfZ-shuttlePad.halfZ-.10},seconds:1.0},
  {row:finalRideRow,kind:'curve',end:{x:-.86,y:5.72+collarHeight-clawContact.anchor[1],z:3.37},seconds:1.80}
] as const
type Ride = typeof routes[number]
export interface ChainProgress { cut?:number; arrived?:boolean; arrivedAt?:number }

export function clawCollarPosition(claw:{x:number;y:number;z:number}) {
  // Center of the diagonal face of the 12-sided collar on claw.glb.
  const offset=.232*Math.cos(Math.PI/12)/Math.SQRT2
  return {x:claw.x-offset,y:claw.y+collarHeight,z:claw.z-offset}
}

export function clawCollarPoint(b:Battle) {
  return clawCollarPosition({...b.trap,y:b.boss.height+3})
}

export function clawStrikeStance(b:Battle) {
  const target=clawCollarPoint(b)
  const [lateral,,forward]=clawContact.anchor
  const aim=Math.atan2(target.x-b.player.x,target.z-b.player.z)
  const reach=Math.hypot(lateral,forward)
  return {x:target.x-reach*Math.sin(aim),z:target.z-reach*Math.cos(aim),yaw:aim+Math.atan2(lateral,forward)}
}

export function setupChains(trial:HammerTrial) {
  trial.parkour!.chains={}
  const original=trial.platforms
  trial.platforms=[
    original[0],
    {...original[2],z:1.35,alternate:{x:-6.43,z:1.24}},
    {...original[3],z:-1.04,alternate:{x:-6.25,z:-1.05}},
    {...original[4],z:-3.58,crumbles:false},
    ...original.slice(5,8),
    {x:5.62,y:2.71,z:-4.20,halfX:.62,halfZ:.66,alternate:{x:4.49,z:-4.08},trick:'slide'},
    {x:5.49,y:2.98,z:-1.68,halfX:.66,halfZ:.68,crumbles:true},
    {x:4.80,y:2.77,z:1.52,halfX:.95,halfZ:.85},
    ...returnRoute
  ]
}

export function chainRide(trial:HammerTrial,row:number) {
  return trial.parkour?.chains && routes.find(ride=>ride.row===row)
}

export function chainBlocked(trial:HammerTrial,row:number) {
  if (retiredOutbound(trial,row)) return true
  return !!chainRide(trial,row-1) && !trial.parkour?.chains?.[row-1]?.arrived
}

export function retiredOutbound(trial:HammerTrial,row:number) {
  return row<centerCheckpoint && !!trial.parkour?.chains?.[centerCheckpoint]?.arrived
}

export function chainProgress(trial:HammerTrial,ride:Ride,time=trial.castTime) {
  if (ride.kind==='lift') {
    const arrival=trial.parkour?.chains?.[centerCheckpoint]?.arrivedAt ?? time
    const phase=(Math.max(0,time-arrival)/ride.seconds)%2
    return 1-Math.abs(phase-1)
  }
  if (ride.kind==='shuttle') {
    const arrival=trial.parkour?.chains?.[returnLiftRow]?.arrivedAt ?? time
    const near=1.18,far=.96
    const t=Math.max(0,time-arrival)%(near+far+2*ride.seconds)
    return Math.max(0,Math.min(1,(t-near)/ride.seconds,(near+far+2*ride.seconds-t)/ride.seconds))
  }
  const start=trial.parkour?.chains?.[ride.row]?.cut
  return start===undefined ? 0 : Math.max(0,Math.min(1,(time-start-cutContact)/ride.seconds))
}

export function chainDeck(trial:HammerTrial,ride:Ride,time=trial.castTime) {
  const pad=trial.platforms[ride.row],end=ride.end
  const progress=chainProgress(trial,ride,time)
  const t=.5-.5*Math.cos(Math.PI*progress)
  const halfDistance=Math.hypot(end.x-pad.x,end.z-pad.z)/2
  const length=Math.max(2.22,halfDistance+.24)
  const sag=Math.sqrt(length**2-(halfDistance*(2*t-1))**2)-Math.sqrt(length**2-halfDistance**2)
  const y=pad.y+(end.y-pad.y)*t-(ride.kind==='drop'?sag*.35:0)
  const boardTime=trial.parkour?.chains?.[ride.row]?.cut
  const launchAt=trial.landedAt[launchRow]
  const drift=ride.kind==='curve' && launchAt!==undefined ?
    Math.max(0,Math.min(1,((boardTime ?? time)-launchAt-.18)/.78)) : 0
  if (ride.kind==='curve') {
    const startX=pad.x+.39*drift,startZ=pad.z+.29*drift
    const arc=Math.sin(Math.PI*t)
    return {...pad,x:startX+(end.x-startX)*t-.16*arc,y:y+.22*arc,z:startZ+(end.z-startZ)*t}
  }
  return {...pad,x:pad.x+(end.x-pad.x)*t,y,z:pad.z+(end.z-pad.z)*t}
}

// Sweep Ash's feet against the lift expanded by his body, in lift-relative space.
export function liftContact(b:Battle,from:Pick<Battle['player'],'x'|'z'|'height'>,nextHeight:number,dt:number) {
  const trial=b.hammerTrial
  const progress=trial?.parkour
  const ride=trial && chainRide(trial,returnLiftRow)
  if (!trial || !progress?.chains || !ride || trial.step!=='cast' ||
      trial.highestRow<returnLiftRow-1 || chainBlocked(trial,returnLiftRow) || trial.riding===returnLiftRow) return

  const pad=chainDeck(trial,ride)
  const previous=chainDeck(trial,ride,trial.castTime-dt)
  const p=b.player
  const width={x:pad.halfX+.21,z:pad.halfZ+.21}
  const blockSide=(side:NonNullable<typeof progress.liftSide>)=>{
    const edge=pad[side.axis]+side.direction*(width[side.axis]+.001)
    p[side.axis]=side.direction<0?Math.min(p[side.axis],edge):Math.max(p[side.axis],edge)
  }
  if (progress.liftSide) {
    blockSide(progress.liftSide)
    return
  }

  const start={x:from.x-pad.x,y:from.height-previous.y,z:from.z-pad.z}
  const end={x:p.x-pad.x,y:nextHeight-pad.y,z:p.z-pad.z}
  const min={x:-width.x,y:-.19-.81,z:-width.z}
  const max={x:width.x,y:0,z:width.z}
  let first=-Infinity,last=1
  let face:'x'|'y'|'z'='y'
  for (const axis of ['x','y','z'] as const) {
    const speed=end[axis]-start[axis]
    if (Math.abs(speed)<1e-8) {
      if (start[axis]<min[axis] || start[axis]>max[axis]) return
      continue
    }
    const a=(min[axis]-start[axis])/speed
    const c=(max[axis]-start[axis])/speed
    const enters=Math.min(a,c)
    if (enters>first) {first=enters;face=axis}
    last=Math.min(last,Math.max(a,c))
    if (last<first) return
  }
  if (last<=0 || first>1) return
  const t=Math.max(0,first)
  const x=start.x+(end.x-start.x)*t,z=start.z+(end.z-start.z)*t
  if (face==='y' && start.y>=-1e-5 && end.y<=0 &&
      Math.abs(x)<=pad.halfX+.16 && Math.abs(z)<=pad.halfZ+.16) {
    return {platform:pad,index:returnLiftRow,lane:0 as const}
  }

  const axis=face==='y' ? width.x-Math.abs(x)<width.z-Math.abs(z)?'x':'z' : face
  const direction=(axis==='x'?x:z)<0?-1:1
  const side={axis,direction} as const
  if (trial.highestRow<returnLiftRow) progress.liftSide=side
  blockSide(side)
  b.jumpVelocity=Math.min(0,b.jumpVelocity)
}

export function chainCutPoint(trial:HammerTrial,ride:Ride) {
  const pad=trial.platforms[ride.row]
  return {x:pad.x-.27,y:pad.y+.53,z:pad.z+.22}
}

function chainCut(b:Battle) {
  const trial=b.hammerTrial
  if(!trial || trial.step!=='cast') return
  const ride=chainRide(trial,trial.highestRow)
  const chains=trial.parkour?.chains
  if (ride?.kind!=='drop' || !chains ||
      trial.riding!==ride.row || b.jumpVelocity!==0 || chains[ride.row]) return
  const point=chainCutPoint(trial,ride)
  if (Math.hypot(b.player.x-point.x,b.player.z-point.z)>.95) return
  return {trial,ride,chains,point}
}
export function canCutChain(b:Battle) {
  return !!chainCut(b)
}
export function cutChain(b:Battle) {
  const cut=chainCut(b)
  if (!cut) return false
  const {trial,ride,chains,point}=cut
  b.player.yaw=Math.atan2(point.x-b.player.x,point.z-b.player.z)
  chains[ride.row]={cut:trial.castTime}
  return true
}

export function chainEvents(trial:HammerTrial,dt:number) {
  const ride=chainRide(trial,trial.highestRow)
  const chains=trial.parkour?.chains
  if (!ride || !chains) return
  if (ride.kind==='lift' || ride.kind==='shuttle') {
    const docked=chainProgress(trial,ride)>=(ride.kind==='lift'?.98:1)
    if (!chains[ride.row]?.arrived && trial.riding===ride.row && docked) {
      chains[ride.row]={arrived:true,arrivedAt:trial.castTime}
      return 'mark'
    }
    return
  }
  if (ride.kind==='curve' && trial.riding===ride.row && !chains[ride.row]) {
    chains[ride.row]={cut:trial.castTime}
    return 'mark'
  }
  const state=chains[ride.row]
  if (!state || state.cut===undefined || state.arrived) return
  const contact=state.cut+cutContact
  if (ride.kind!=='curve' && trial.castTime>=contact && trial.castTime-dt<contact) return 'break'
  if (trial.riding===ride.row && chainProgress(trial,ride)===1) {
    state.arrived=true
    state.arrivedAt=trial.castTime
    return 'mark'
  }
}

export function chainRecovery(trial:HammerTrial) {
  if (trial.parkour?.chains) {
    return trial.parkour.chains[centerCheckpoint]?.arrived ? centerCheckpoint : -1
  }
}

export function resetChains(trial:HammerTrial) {
  const chains=trial.parkour?.chains
  if (!chains) return
  delete trial.parkour!.liftSide
  for (const {row} of routes) if (row>trial.highestRow) delete chains[row]
  delete trial.parkour!.cuts[returnTrap]
  if (trial.highestRow<0) {
    const firstCut=trial.parkour!.cuts[0]
    trial.parkour!.cuts=firstCut===undefined?{}:{0:firstCut}
  }
}

export function chainHint(trial:HammerTrial) {
  if (!trial.parkour?.chains) return
  const spikes=boardingSpikes(trial)
  if (spikes && trial.highestRow===ferryCheckpoint-1) return spikes.height>.03 ?
    'Wait for the spikes to retract and the edge to turn teal.' : 'Spikes down. Jump to the platform, then straight to the ferry.'
  if (trial.highestRow===ferryCheckpoint) return 'The ferry is leaving. Jump to the middle!'
  if (trial.highestRow===pressRow) return pressPose(trial)?.closing ?
    'The press is closing! Jump to the sinking platform.' : 'The yellow press is about to close. Get ready to jump.'
  if (trial.highestRow===ferryExitRow) return 'The next platform slides sideways. Steer in midair.'
  if (trial.highestRow===sinkRow) return 'The platform is sinking. Jump toward the chains!'
  if (trial.highestRow===returnShuttleRow && trial.parkour.chains[returnShuttleRow]?.arrived) {
    return 'Jump to the nearby platform and cut the rope.'
  }
  if (trial.highestRow===returnTrap) return 'Keep jumping from the ramp. The platforms fade fast!'
  if (trial.highestRow===flashRow-1) return 'The next platform flashes when you land.'
  if (trial.highestRow===flashRow) return 'The platform is flashing. Jump again now!'
  if (trial.highestRow===flashExitRow) return 'This platform is fading. Jump to the one sliding away.'
  if (trial.highestRow===launchRow) return 'The edge is moving. Steer toward the platform by the claw.'
  if (trial.highestRow===finalRideRow && trial.parkour.chains[finalRideRow]?.arrived) return
  const ride=chainRide(trial,trial.highestRow)
  const state=ride && trial.parkour?.chains?.[ride.row]
  if (ride && !state?.arrived) {
    if (ride.kind==='lift') return 'Stay on the lift until it reaches the top.'
    if (ride.kind==='shuttle') return 'Stay on the platform until it reaches the far side.'
    if (ride.kind==='curve') return 'Stay on the platform until it lifts you to the claw nut.'
    if (state) return 'Stay on the platform until it reaches the bottom.'
    return 'LMB · Release the platform toward the center.'
  }
  const next=chainRide(trial,trial.highestRow+1)
  if (next?.kind==='lift') return chainProgress(trial,next,trial.castTime+.67)<.24 ?
    'Jump now to catch the lift at the bottom.' : 'Catch the lift on its way down.'
  if (next?.kind==='shuttle') return 'Jump to the shuttle when it reaches the lift.'
  if (next) return 'Jump to the platform with two chains.'
  if (state?.arrived) return 'The platform has stopped. Jump to the next one.'
}

export function chainVisible(trial:HammerTrial) {
  return routes.filter(ride=>ride.kind==='drop' && ride.row>=trial.highestRow-1 && ride.row<=trial.highestRow+1 &&
    chainRide(trial,ride.row) && !chainBlocked(trial,ride.row))
}

export function chainRig(trial:HammerTrial,ride:Ride) {
  const pad=trial.platforms[ride.row],end=ride.end,deck=chainDeck(trial,ride)
  const gap=Math.hypot(end.x-pad.x,end.z-pad.z)/2
  const hook={x:(pad.x+end.x)/2,y:pad.y+Math.sqrt(Math.max(2.22,gap+.24)**2-gap**2)+.20,z:(pad.z+end.z)/2}
  const tag=chainCutPoint(trial,ride)
  const sideHook={x:tag.x-.40,y:hook.y+.12,z:tag.z+.48}
  const start=trial.parkour?.chains?.[ride.row]?.cut
  const age=start===undefined ? -Infinity : trial.castTime-start-cutContact
  const fall=Math.max(0,Math.min(1,age/.82))
  const loose={x:tag.x+(sideHook.x-tag.x)*.72*fall,y:tag.y-.45*fall,z:tag.z+(sideHook.z-tag.z)*.64*fall}
  return {hook,sideHook,deck,tag,age,loose}
}
