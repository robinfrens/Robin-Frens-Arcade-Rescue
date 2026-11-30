import {boardingSpikes,ferryCheckpoint,ferryRow,pressPose} from "./rom5/route"
import {finalRideRow,flashRow,returnShuttleRow} from "./rom5/return-route"
import {centerCheckpoint,chainBlocked,chainRide,retiredOutbound} from "./rom5/chains"
import {hammerPlatformPose} from './battle'
import { hammerCheckpoint, hammerHeight, hammerOptions, hammerPlatformsOpenAfter, hammerPoint, hammerPulseProgress, hammerStartYaw, hammerTrickProgress, isHammerPlatformSolid, type Battle } from './battle'
import { cameraRig as gameCamera, orbitStart as gameOrbitStart, stage as gameStage, type Orbit, type Placement as GamePlacement } from './game-stage'
import { cannonAnchor, cannonHeading, challengeOf } from './design-challenges'

export { orbitBy, worldInput } from './game-stage'
export function orbitStart(): Orbit {
  return gameOrbitStart()
}
export type Placement = GamePlacement & { eyePitch?: number }

export function cameraRig(b: Battle, orbit: Orbit) {
  if (b.hammerTrial && !b.hammerTrial.viewStarted) {
    orbit.yaw = hammerStartYaw
    b.hammerTrial.viewStarted = true
  }
  const challenge = challengeOf(b)
  if (challenge?.cannon?.mounted) {
    if (challenge.cannon.centerView) {
      orbit.yaw = cannonHeading
      orbit.pitch = -.43
      challenge.cannon.centerView = false
    }
    const turn = orbit.yaw-cannonHeading
    orbit.yaw = cannonHeading+Math.max(-.7,Math.min(.7,Math.atan2(Math.sin(turn),Math.cos(turn))))
    orbit.pitch = Math.max(-.72,Math.min(-.36,orbit.pitch))
    const eye = {x:cannonAnchor.x-3.45*Math.sin(cannonHeading)+.28*Math.cos(cannonHeading),
      y:1.7,z:cannonAnchor.z-3.45*Math.cos(cannonHeading)-.28*Math.sin(cannonHeading)}
    const direction = (pitch: number) => ({x:Math.sin(orbit.yaw)*Math.cos(pitch),y:-Math.sin(pitch),
      z:Math.cos(orbit.yaw)*Math.cos(pitch)})
    challenge.cannon.aim = direction(orbit.pitch)
    const view = direction(orbit.pitch*.43)
    const camera = {eye,look:{x:eye.x+view.x,y:eye.y+view.y,z:eye.z+view.z}}
    challenge.yaw = orbit.yaw
    challenge.view = camera
    return camera
  }
  const camera = gameCamera(b,orbit)
  if (challenge) {
    challenge.yaw = orbit.yaw
    challenge.view = camera
  }
  if (!b.hammerTrial || !b.player.height) return camera
  const rise = Math.min(b.player.height*.78,Math.max(0,6.95-camera.eye.y))
  return {eye:{...camera.eye,y:camera.eye.y+rise},look:{...camera.look,y:camera.look.y+rise}}
}

export function stage(b: Battle, includeWaves = true): Placement[] {
  const placements: Placement[] = gameStage(b,includeWaves)
  const challenge = challengeOf(b)
  if (challenge) {
    if (challenge.cannon?.mounted) {
      const ash = placements.find(item => item.id === 'ash')
      if (ash) ash.clip = 'CarryIdle'
    }
    if (challenge.runeCycle && challenge.beat === 'void') {
      const cabinet = placements.find(item => item.id === 'cabinet')
      if (cabinet) Object.assign(cabinet,{id:'cabinet-void',model:'cabinet-void'})
      return placements.filter(item => item.id !== 'ash-shadow' && item.id !== 'boss-shadow').concat(challenge.stage)
    }
    if (challenge.bowRound?.lowered) {
      for (const item of placements) {
        const match=/^(pad|glass|kitten)-(\d+)$/.exec(item.id)
        if (match&&!b.capsules[Number(match[2])]?.open) item.y -= challenge.bowRound.lowered*1.85
      }
    }
    if (challenge.duel && challenge.bowRound?.eyes) {
      const boss = placements.find(item => item.model === 'boss')
      if (boss) Object.assign(boss,{id:'eye-boss',clip:'Idle',speed:0,eyePitch:challenge.bowRound.eyes.pitch[0] ?? 0})
    }
    const movingClaw = challenge.stage.find(item => item.model === 'claw')
    if (movingClaw) {
      const gantry = placements.find(item => item.id === 'gantry')
      const trolley = placements.find(item => item.id === 'trolley')
      const cable = placements.find(item => item.id === 'cable')
      if (gantry) gantry.z = movingClaw.z
      if (trolley) Object.assign(trolley,{x:movingClaw.x,z:movingClaw.z})
      if (cable) Object.assign(cable,{x:movingClaw.x,z:movingClaw.z,y:movingClaw.y+.13,sy:6.91-movingClaw.y-.13})
      return placements.filter(item => item.id !== 'claw' && !item.id.startsWith('claw-finger-')).concat(challenge.stage)
    }
    placements.push(...challenge.stage)
    return placements
  }
  if (b.shieldPractice) {
    const p = b.player
    placements.push({id:'pinball-shield',model:'sample-amber',x:p.x+.32*Math.sin(p.yaw)+.29*Math.cos(p.yaw),
      z:p.z+.32*Math.cos(p.yaw)-.29*Math.sin(p.yaw),y:p.height+.98,yaw:Math.PI-p.yaw,
      sx:.56,sy:3.0,sz:.11,roll:b.guarding ? 0 : -.16})
  }
  const trial = b.hammerTrial
  if (!trial) return placements
  if (trial.step === 'approach' || trial.entryPending) return placements
  const next = trial.highestRow+1
  const height = hammerHeight(trial)
  const previous = trial.parkour && trial.highestRow>=0 ?
    hammerOptions(trial,trial.highestRow).find(option=>option.lane===trial.landedLane[trial.highestRow])?.pad : undefined
  const origin = previous ? {...previous,y:previous.y+.09} : {...hammerPoint,y:height}
  const pulseTo = (id: string, pad: {x:number;y:number;z:number}, progress: number) => {
    for (let spark=0;spark<3;spark++) {
      const t = progress-spark*.09
      if (t < 0 || t > 1) continue
      placements.push({id:`${id}-pulse-${spark}`,model:trial.parkour?'sample-cyan':'sample-violet',
        x:origin.x+(pad.x-origin.x)*t,y:origin.y+(pad.y-origin.y)*t+.32*Math.sin(t*Math.PI),
        z:origin.z+(pad.z-origin.z)*t,yaw:trial.castTime*12,sx:.19,sy:1.15,sz:.19})
    }
  }
  trial.platforms.forEach((platform,i) => {
    if (retiredOutbound(trial,i)) {
      const dockedAt=trial.parkour?.chains?.[centerCheckpoint]?.arrivedAt ?? -Infinity
      const age=trial.castTime-dockedAt
      if (age<.86 && trial.landedAt[i]!==undefined && !platform.crumbles) {
        const pad=hammerPlatformPose(trial,i,dockedAt-1/60)
        const t=Math.min(1,Math.max(0,(age-(centerCheckpoint-1-i)*.017)/.65))
        if (t<1) for (let chip=0;chip<4;chip++) {
          const dx=chip%2===0?-1:1,dz=chip<2?-1:1
          placements.push({id:`retired-pad-${i}-${chip}`,model:'platform-active',
            x:pad.x+dx*pad.halfX*(.5+t*.59),z:pad.z+dz*pad.halfZ*(.5+t*.52),y:Math.max(.02,pad.y-3.7*t*t),
            yaw:dx*t*1.3,roll:dz*t*1.9,sx:pad.halfX*(1-t),sy:1-t,sz:pad.halfZ*(1-t)})
        }
      }
      return
    }
    if (chainBlocked(trial,i)) return
    const trick = hammerTrickProgress(trial,i)
    if (trial.step === 'cast' && i === next && (!platform.alternate || platform.trick)) {
      const reveal = i === 0 ? hammerPlatformsOpenAfter :
        trial.parkour?.chains?.[i-1]?.arrivedAt ?? trial.landedAt[i-1]
      if (trial.trickAt[i] === undefined && (!trial.parkour || i>0)) pulseTo(`cast-pad-${i}`,platform,(trial.castTime-reveal)/.28)
      if (platform.trick === 'decoy' && trick >= 1 && trick < 2.6) {
        const t = (trick-1)/1.6
        for (let chip=0;chip<5;chip++) {
          const a = chip*2*Math.PI/5
          placements.push({id:`decoy-chip-${chip}`,model:'platform-warning',x:platform.x+(.25+.8*t)*Math.sin(a),
            y:platform.y+.36*t-1.25*t*t,z:platform.z+(.25+.8*t)*Math.cos(a),
            yaw:a+t*4,roll:a+t*7,sx:.18*(1-t),sy:.7*(1-t),sz:.18*(1-t)})
        }
      }
    }
    for (const {lane,state,pad:{x,y,z,halfX,halfZ,ferryTo}} of hammerOptions(trial,i)) {
      const ferryPreview=i===ferryRow && trial.parkour?.chains && trial.highestRow===ferryCheckpoint-1
      if (state === 'off' && !ferryPreview) continue
      if (isHammerPlatformSolid(state) || ferryPreview) {
        const model = ferryTo || chainRide(trial,i)?.kind==='shuttle' ? 'platform-ferry' : (trial.parkour?.chains ? i===centerCheckpoint && trial.parkour.chains[i]?.arrived : i===hammerCheckpoint) ? 'sample-amber' :
          state === 'flash' ? (Math.floor(trial.castTime*8)%2 ? 'sample-amber' : 'platform-warning') :
          i === trial.highestRow+1 ? 'sample-cyan' : 'platform-active'
        placements.push({id:`platform-${i}-${lane}`,model,x,y,z,yaw:0,sx:halfX*2,sz:halfZ*2})
        if (ferryTo && !trial.parkour?.chains) {
          for (const offset of [-.42,.42]) {
            placements.push({id:`ferry-rail-${offset}`,model:'sample-slate',x:(platform.x+ferryTo.x)/2,
              y:y-.23,z:z+offset,yaw:0,sx:Math.abs(ferryTo.x-platform.x)+.35,sy:.38,sz:.08})
          }
        }
        continue
      }
      const warm = state === 'signal'
      const model = warm ? 'sample-cyan' : 'sample-slate'
      const id = `relay-${i}-${lane}`
      for (const [j,dx,dz] of [[0,-1,-1],[1,1,-1],[2,-1,1],[3,1,1]]) {
        placements.push({id:`${id}-edge-x-${j}`,model,x:x+dx*halfX*.74,y:y+.015,z:z+dz*halfZ,
          yaw:0,sx:halfX*.55,sy:.17,sz:.065})
        placements.push({id:`${id}-edge-z-${j}`,model,x:x+dx*halfX,y:y+.015,z:z+dz*halfZ*.74,
          yaw:0,sx:.065,sy:.17,sz:halfZ*.55})
      }
      if (warm) pulseTo(id,{x,y,z},hammerPulseProgress(trial,i))
    }
  })
  if (trial.step==='cast' && trial.parkour?.chains) {
    const spikes=boardingSpikes(trial)
    if (spikes) {
      const {pad,height}=spikes
      placements.push({id:'parkour-spike-light',model:height>.03?'sample-amber':'sample-cyan',
        x:pad.x-pad.halfX+.03,y:pad.y+.028,z:pad.z,yaw:0,sx:.088,sy:.28,sz:pad.halfZ*1.85})
    }
    const press=pressPose(trial)
    if (press) for (const side of [-1,1]) {
      placements.push({id:'parkour-press-'+side,model:press.closing?'platform-warning':'sample-amber',
        x:press.x+side*press.gap,y:press.y,z:press.z,yaw:0,sx:.20,sy:3.3,sz:press.halfZ*2+.20})
    }
    const onShuttle=trial.highestRow===returnShuttleRow
    if (onShuttle || trial.highestRow>=flashRow-1 && trial.highestRow<finalRideRow) {
      for (let row=next;row<=Math.min(next+(onShuttle?0:1),finalRideRow);row++) {
        const pad=hammerPlatformPose(trial,row)
        const ready=row===next && !chainBlocked(trial,row)
        for (const side of [-1,1]) {
          placements.push({id:'parkour-guide-'+row+'-'+side,model:ready?'sample-cyan':'sample-violet',
            x:pad.x+side*pad.halfX,z:pad.z,y:pad.y+.025,yaw:0,sx:ready?.075:.09,sy:.23,sz:pad.halfZ*2})
          if (!ready) placements.push({id:'parkour-guide-end-'+row+'-'+side,model:'sample-violet',
            x:pad.x,z:pad.z+side*pad.halfZ,y:pad.y+.025,yaw:0,sx:pad.halfX*2,sy:.23,sz:.09})
        }
      }
    }
  }
  const caster = placements.find(item => item.model === 'boss')
  if (caster) {
    caster.id = 'hammer-caster'
    caster.model = 'boss-unarmed'
    if (trial.step === 'result' && trial.interrupted) {
      const fall = Math.min(1,trial.time/.44)
      caster.clip = undefined
      caster.pitch = 1.3*fall*fall
      caster.y += .22*fall
    }
  }
  if (trial.step === 'cast' || trial.step === 'fall' || trial.interrupted) {
    const dropped = trial.step === 'result'
    const y = dropped ? .23 : height
    const trick = trial.step === 'cast' && next < trial.platforms.length ? hammerTrickProgress(trial,next) : -1
    const kick = trick >= 0 && trick < 1 ? .47*Math.sin(Math.PI*trick) : 0
    placements.push({id:'cast-hammer',model:'hammer',x:hammerPoint.x,y,z:hammerPoint.z,
      yaw:trial.castTime*1.4,pitch:dropped ? 1.38 : -.20+kick,roll:trial.step === 'fall' ? trial.time*5 : .12+kick,
      sx:.82,sy:.82,sz:.82})
  }
  return placements
}
