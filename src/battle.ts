import {bossHoverClearance,centerCheckpoint,clawContact,clawCollarPoint,clawCollarWork,clawDescentTime,clawFinishYaw,clawStrikeStance,chainBlocked,chainDeck,chainEvents,chainHint,chainRecovery,chainRide,cutChain,liftContact,resetChains,setupChains} from "./rom5/chains"
import {finalRideRow,flashRow,launchLifetime,launchPadPose,launchRow,returnFuse,returnLiftRow,returnTrap} from "./rom5/return-route"
import {boardingFerryPose, boardingSpikesHit, classicFerryRow, cutContact, ferryCheckpoint, ferryExitRow, ferryRow, gateCutTarget, gateInReach, gateProgress, gateRow, pressExitDelay, pressHits, pressPose, pressRow, rearmReturnTrap, resetParkourGates, sinkRow, type ParkourProgress} from "./rom5/route"
import {advanceVictoryFriends,exitCeiling,fitVictoryExit,victoryFloor,victoryWalk,type VictoryFriend} from "./rom5/victory"
import { bossSegments } from './arena'
import { startCampaignRound, challengeOf, clearChallenge, tickChallenge } from './design-challenges'
import { weaponReturnOrigin } from './weapon-return'
// Shield trial with a separate browser overlay.
import { ashStart, weaponDelivery, weaponForRom, playfieldOf, receiverMouth, starterShelf, stopAtReceiver, type Playfield } from './arena'
import ring from './boss-combat.json'
import { shotSpec } from './dragon-breath.mjs'
import { enteringLaserRound, membraneBoundary, stopAtMembrane, syncMembrane, type MembraneState } from './rom2-membrane'
import { shipAtEnd, shipEndDuration } from './ship'
import { damageNumber } from './damage-number'
import { shieldResolution } from './rom4-state'
import { pawLife, pawPeaks, type PawMove, type PawStrike } from './paw-strike'
import { advanceCarry, type CarryKind, type CarryMotion } from './carry-motion'
import { separateFromBoss } from './boss-contact'
import { rom4HitsPerShield, staffHitsPerRound, waveRepeatPause } from './combat-balance'
import { singleWaveWarningLead } from './single-wave-warning.mjs'
import { capeSurface, rearOfBoss, type BossImpact, type BossPose, type Point3 } from './boss-hit'

export interface Point { x: number; z: number }
export interface Controls extends Point {
  jump: boolean; use: boolean; restart?: boolean; guard?: boolean; guardReleased?: boolean; dagger?: boolean
  runeMark?:boolean; runeActivate?:boolean; showRomGuide?:boolean; warnSingleWaves?:boolean
}
export type Phase = 'ready' | 'chase' | 'mark' | 'closing' | 'lift' | 'hammer' | 'pickupRom' | 'carryRom' |
  'romGuide' | 'weaponDelivery' | 'finalTransit' | 'drop' | 'kneel' | 'finishing' | 'won' | 'lost' | 'trialDone'
export type Attack = 'pursue' | 'windup' | 'swing' | 'waveWarning' | 'wave' | 'recover'
export type Cue = '' | 'start' | 'jump' | 'wind' | 'slam' | 'wave' | 'hurt' | 'mark' | 'push' | 'claw' | 'catch' | 'miss' | 'pickup' | 'break' | 'insert' | 'recall' | 'win'
  | 'paw-hit' | 'weapon-delivery' | 'defeat'
  | 'capsule-windup' | 'capsule-break' | 'kitten-free' | 'finisher' | 'wave-contact' | 'wave-front' | 'capsule-lure' | 'capsule-reminder' | 'victory'
  | 'bow-release' | 'arrow-body' | 'arrow-head' | 'staff-shot' | 'staff-hit' | 'staff-charge'
  | 'clone-cast' | 'clone-appear' | 'eyes-charge' | 'eyes-lock' | 'eyes-shot' | 'frame-warning' | 'frame-impact'
  | 'rune-ready' | 'rune-marked' | 'rune-activate' | 'rune-strike' | 'teleport' | 'staff-empty'
  | 'deck-collapse' | 'glass-crack' | 'boss-fall' | 'hammer-drop' | 'hammer-wind' | 'hammer-hit' | 'close-hit'
  | 'ship-card' | 'ship-play' | 'ship-open' | 'ship-end' | 'shield-gather' | 'shield-heal' | 'shield-disperse'
  | 'dagger-swing' | 'dagger-cut' | 'chain-cut' | 'platform-shift' | 'platform-dock' | 'plate-blink' | 'press-close' | 'parkour-checkpoint' | 'claw-lower'
interface Actor extends Point { yaw: number; height: number }
interface HammerAction {
  kind: 'lift' | 'unlock' | 'finish'
  from: Actor
  to: Point
  yaw: number
  alignTime: number
  time: number
}
interface Slide { from: Point; to: Point; elapsed: number }
export interface Capsule extends Point { home: Point; open: boolean; escapeTime: number; clearAt?: number; slide?: Slide }
interface RoundCheckpoint {
  rom: number
  capsules: Capsule[]
  boss: Actor
  target: number
  nextTarget: number
  trap: Point
  hammer: Point
  hammerYaw?: number
}
export interface Shockwave extends Point { radius: number; passed: boolean }
type ShieldStep = 'warning' | 'rush' | 'contact' | 'reset' | 'parry'
interface Shield { step: ShieldStep; time: number; blocked: boolean }
interface Rebound { start: Point; end: Point; hitsBumper: boolean }
interface Pinball { target: number; score: number; ricochets: number; rebound?: Rebound }
export const shieldTiming = { duration: 1.05, from: .43, to: .69 }
export const pinballBumpers: readonly Point[] = [{x:-6.65,z:1.25},{x:6.3,z:1.05}]
export const pinballRadius = 1.12

type HammerPhase = 'approach' | 'cast' | 'fall' | 'result'
interface HammerPlatform extends Point {
  y: number; halfX: number; halfZ: number
  crumbles?: boolean
  ferryTo?: Point
  alternate?: Point
  trick?: 'decoy' | 'slide'
}
type HammerLane = 0 | 1
type HammerStepState = 'off' | 'solid' | 'flash' | 'signal' | 'preview'
export interface HammerTrial {
  parkour?: ParkourProgress
  step: HammerPhase
  time: number
  castTime: number
  interrupted: boolean
  swing: number
  takeoffTime: number
  bufferedJump: number
  returned: number
  platforms: readonly HammerPlatform[]
  highestRow: number
  landedAt: number[]
  landedLane: HammerLane[]
  trickAt: number[]
  viewStarted: boolean
  entryPending?: boolean
  cutAt?: number
  riding?: number
}
export const hammerPoint = {x:0,z:4.18}
export const hammerStart = {x:-7,z:5.2}
export const hammerStartYaw = Math.PI
export const hammerPeak = 6.57
export const hammerCastDuration = 36
export const hammerPlatformsOpenAfter = .65
const hammerFerryRow = 6
export const hammerCheckpoint = 7
const hammerFerryPause = 1.60
const hammerFerryTravel = 1.55
const hammerSignalTime = .38
const hammerLaneTime = 2.15
const hammerWarningTime = .79
const hammerTrickDelay = .13
const hammerTrickDuration = {decoy:.24,slide:.43}
const hammerRoute: HammerPlatform[] = [
  {x:-7,z:3.55,y:.43,halfX:1.59,halfZ:.89},
  {x:-7.28,z:1.23,y:.65,halfX:.68,halfZ:.69},
  {x:-7.58,z:-.91,y:.88,halfX:.62,halfZ:.65,alternate:{x:-5.97,z:-.96},trick:'decoy'},
  {x:-7.55,z:-3.12,y:1.14,halfX:.59,halfZ:.66,alternate:{x:-6.03,z:-3.24},crumbles:true},
  {x:-6.68,z:-5.4,y:1.41,halfX:.67,halfZ:.65,crumbles:true},
  {x:-4.61,z:-6.19,y:1.65,halfX:.77,halfZ:.75},
  {x:-2.49,z:-6.19,y:1.94,halfX:.86,halfZ:.74,ferryTo:{x:1.08,z:-6.19}},
  {x:3.06,z:-6.17,y:2.23,halfX:.83,halfZ:.75},
  {x:5.27,z:-6.12,y:2.49,halfX:.74,halfZ:.64},
  {x:7.56,z:-4.66,y:2.75,halfX:.61,halfZ:.66,alternate:{x:6.02,z:-4.24}},
  {x:7.57,z:-2.48,y:3.01,halfX:.59,halfZ:.63,alternate:{x:6.01,z:-2.48},crumbles:true},
  {x:7.53,z:-.26,y:3.29,halfX:.58,halfZ:.65,alternate:{x:5.98,z:-.38},crumbles:true},
  {x:7.14,z:1.77,y:3.58,halfX:.68,halfZ:.70},
  {x:6.98,z:4.04,y:3.90,halfX:.74,halfZ:.69},
  {x:5.54,z:5.65,y:4.22,halfX:.72,halfZ:.66},
  {x:3.39,z:6.12,y:4.68,halfX:.67,halfZ:.60,alternate:{x:3.48,z:4.53},trick:'slide',crumbles:true},
  {x:1.44,z:5.34,y:5.16,halfX:.68,halfZ:.64,crumbles:true}
]
export function hammerTrickProgress(trial: HammerTrial,index: number,time = trial.castTime) {
  const trick = trial.platforms[index].trick
  const started = trial.trickAt[index]
  return trick && started !== undefined ? (time-started-hammerTrickDelay)/hammerTrickDuration[trick] : -1
}
export function hammerPlatformPose(trial: HammerTrial,index: number,time = trial.castTime,
    lane = trial.landedLane[index] ?? 0): HammerPlatform {
  const ride=chainRide(trial,index)
  if (ride) return chainDeck(trial,ride,time)
  if (index===ferryRow && trial.parkour?.chains) return boardingFerryPose(trial,time)
  const platform = trial.platforms[index]
  if (index===launchRow && trial.parkour?.chains && trial.landedAt[index]!==undefined) return launchPadPose(trial,time)
  if (index===sinkRow && trial.parkour?.chains && trial.landedAt[index]!==undefined) {
    const t=limit((time-trial.landedAt[index]-.14)/.96,0,1)
    return {...platform,y:platform.y-.67*t*t}
  }
  if (lane === 1 && platform.alternate) return {...platform,...platform.alternate}
  if (platform.trick === 'slide' && platform.alternate) {
    const progress = limit(hammerTrickProgress(trial,index,time),0,1)
    const t = progress*progress*(3-2*progress)
    return {...platform,x:platform.x+(platform.alternate.x-platform.x)*t,z:platform.z+(platform.alternate.z-platform.z)*t}
  }
  if (!platform.ferryTo) return platform
  const leg = hammerFerryPause+hammerFerryTravel
  const cycle = Math.max(0,time-hammerPlatformsOpenAfter)%(2*leg)
  const progress = limit((cycle%leg-hammerFerryPause)/hammerFerryTravel,0,1)
  const eased = progress*progress*(3-2*progress)
  const t = cycle < leg ? eased : 1-eased
  return {...platform,x:platform.x+(platform.ferryTo.x-platform.x)*t,z:platform.z+(platform.ferryTo.z-platform.z)*t}
}
export function isHammerPlatformSolid(state: HammerStepState) {
  return state === 'solid' || state === 'flash'
}
function hammerRelayClock(trial: HammerTrial,index: number) {
  return trial.castTime-trial.landedAt[index-1]-hammerSignalTime
}
export function hammerStepState(trial: HammerTrial, index: number, lane: HammerLane = 0): HammerStepState {
  if (trial.step === 'result' || trial.step === 'approach' ||
      trial.castTime < hammerPlatformsOpenAfter || index > trial.highestRow+1) return 'off'
  const platform = trial.platforms[index]
  if (lane === 1 && !platform.alternate) return 'off'
  if (trial.parkour && gateRow(index,trial) && gateProgress(trial,index)<1) return 'off'
  if (chainBlocked(trial,index)) return 'off'
  const fuse=returnFuse(trial,index)
  if (fuse) return fuse
  if (trial.parkour?.chains && index===pressRow+1 && trial.highestRow===pressRow &&
      trial.castTime-trial.landedAt[pressRow]<pressExitDelay) return 'off'
  if (trial.parkour?.chains && index===returnTrap && trial.highestRow===returnTrap-1 &&
      trial.castTime-(trial.parkour.cuts[index] ?? Infinity)>2.03) return 'flash'
  const landedAt = trial.landedAt[index]
  if (landedAt !== undefined) {
    if (lane !== trial.landedLane[index]) return 'off'
    if (!platform.crumbles) return 'solid'
    const baseLifetime=platform.alternate ? 2.85 : 1.7
    const lifetime=trial.parkour?.chains ?
      ({[sinkRow]:1.08,[launchRow]:launchLifetime}[index] ?? baseLifetime) : baseLifetime
    if (trial.castTime < landedAt+lifetime-1.05) return 'solid'
    return trial.castTime < landedAt+lifetime ? 'flash' : 'off'
  }
  if (!platform.alternate) return 'solid'
  const revealAt = trial.landedAt[index-1]
  if (revealAt === undefined) return 'off'
  if (platform.trick) {
    const progress = hammerTrickProgress(trial,index)
    if (progress < 0) return lane === 0 ? 'solid' : 'preview'
    if (progress < 1) return lane === 0 ? 'flash' : 'signal'
    if (platform.trick === 'decoy') return lane === 0 ? 'off' : 'solid'
    return lane === 0 ? 'solid' : 'off'
  }
  const clock = hammerRelayClock(trial,index)
  if (clock < 0) return 'signal'
  const cycle = Math.floor(clock/hammerLaneTime)
  const activeLane = (Math.floor(revealAt*2)+cycle+index)%2
  const switching = clock%hammerLaneTime >= hammerLaneTime-hammerWarningTime
  return lane === activeLane ? (switching ? 'flash' : 'solid') : (switching ? 'signal' : 'preview')
}

export function hammerOptions(trial: HammerTrial,index: number) {
  const lanes: HammerLane[] = trial.platforms[index].alternate ? [0,1] : [0]
  return lanes.map(lane => ({
    lane, state:hammerStepState(trial,index,lane), pad:hammerPlatformPose(trial,index,trial.castTime,lane)
  }))
}
export function hammerPulseProgress(trial: HammerTrial,index: number) {
  if (trial.platforms[index].trick) return hammerTrickProgress(trial,index)
  const clock = hammerRelayClock(trial,index)
  if (clock < 0) return 1+clock/hammerSignalTime
  return (clock%hammerLaneTime-hammerLaneTime+hammerWarningTime)/hammerWarningTime
}
export const clawLatch = {x:.42,y:5.66,z:4.53}
export function parkourClawTarget(b:Battle) { return b.hammerTrial?.parkour?.chains ? clawCollarPoint(b) : clawLatch }

export function canStrikeHammer(b: Battle) {
  const trial = b.hammerTrial
  if (b.phase==='finalTransit' || trial?.step !== 'cast' || trial.cutAt!==undefined || trial.highestRow!==trial.platforms.length-1) return false
  if (trial.parkour) {
    const grounded=b.jumpVelocity===0 && Math.abs(b.player.height-hammerPlatformPose(trial,trial.highestRow).y)<1e-5
    const target=parkourClawTarget(b)
    if (!trial.parkour.chains) return grounded && distance(b.player,target)<=1.26
    return grounded && trial.riding===finalRideRow && !!trial.parkour.chains[finalRideRow]?.arrived &&
      distance(b.player,target)<=.76 && Math.abs(b.player.height+clawContact.anchor[1]-target.y)<=.05
  }
  return b.player.height >= hammerPeak-.79 && distance(b.player,hammerPoint) <= 1.14
}
export function hammerHeight(trial: HammerTrial) {
  if (trial.step === 'fall') return hammerPeak-(hammerPeak-2.04)*Math.min(1,(trial.time/.67)**2)
  const rise = Math.min(1,trial.castTime/.83)
  return 1.54+(hammerPeak-1.54)*rise*(2-rise)
}

export interface Battle {
  random?: () => number
  pawMove: number
  pawHits: number
  pawCooldown: number
  pawRun?: boolean
  pawStrikes: PawStrike[]
  carryMotion?: CarryMotion
  waveReleased: boolean
  warnSingleWaves?: boolean
  singleWaveWarned: boolean
  waveApproach?: { from: Point; distance: number }
  playfield?: Playfield
  phase: Phase
  phaseTime: number
  remaining: number
  time: number
  player: Actor
  boss: Actor
  moving: boolean
  stride: number
  hearts: number
  health: number
  rescued: number
  roundCheckpoint?: RoundCheckpoint
  romGuideSeen?: boolean
  romGuideRespawn?: boolean
  capsules: Capsule[]
  target: number
  nextTarget: number
  trap: Point
  hammer: Point
  hammerYaw?: number
  hammerAction?: HammerAction
  hammerRelease?: { startY: number; startedAt: number }
  rom: Point
  aim: Point
  pushed: boolean
  hasHammer: boolean
  returningWeapon?: ReturnType<typeof weaponReturnOrigin>&{model:'bow'|'staff';startedAt:number}
  shipEnd?: NonNullable<ReturnType<typeof shipAtEnd>>&{startedAt:number}
  damageNotice?: {x:number;y:number;z:number;amount:number;time:number;owner?:number;series?:number}
  bossImpacts: BossImpact[]
  impactSerial: number
  membrane?: MembraneState
  hasRom: boolean
  attack: Attack
  attackTime: number
  counter: boolean
  shield?: Shield
  pinball?: Pinball
  shieldPractice?: boolean
  hammerTrial?: HammerTrial
  rom5HeldFinal?: boolean
  rom5ClawTurn?: {from: number; angle: number}
  rom5FinishAt?: number
  rom5HammerPortrait?: Battle['player']
  rom5Friends?: VictoryFriend[]
  rom5CheerAt?: number
  guarding: boolean
  waveCooldown: number
  waves: Shockwave[]
  hitFlash: number
  jumpVelocity: number
  liftStart: number
  landed: boolean
  missed: number
  swing: number
  sound: Cue
  soundId: number
  soundEvents: Exclude<Cue,''>[]
}

export const SLOT: Readonly<Point> = receiverMouth
export const OUTLET: Readonly<Point> = {x: 6.74, z: 6.7}
export const kittenRunToOutlet = 3.5
const capsuleRadius = .64
const berths: Point[] = [
  {x: -4.45, z: 1.65}, {x: 4.25, z: 2}, {x: -4.2, z: -2.55},
  {x: 4.4, z: -2.7}, {x: -.25, z: 4.05}
]
const liftHeight = 2.72
// Same warning, reach and release as the two-handed stamp trial.
export const closeStrike = {startRange:1.55,radius:1.28,reach:2.25,release:23/30,flight:.14} as const
const strikeFrame = closeStrike.release
const pawReach = 1.72
const voidHits = 10
const capsuleReminderEvery = 2

export function createBattle(): Battle {
  const actor = (x: number, z: number, yaw: number): Actor => ({x,z,yaw,height:0})
  return {
    phase:'ready', pawHits:0, pawMove:0, pawCooldown:0, pawRun:undefined, pawStrikes:[], carryMotion:undefined, waveReleased:false,
    warnSingleWaves:undefined, singleWaveWarned:false,
    waveApproach:undefined, phaseTime:0, remaining:0, time:0,
    player:actor(ashStart.x,ashStart.z,ashStart.yaw), boss:actor(.15,1.2,Math.PI), moving:false, stride:0,
    hearts:5, health:bossSegments, rescued:0, roundCheckpoint:undefined, romGuideSeen:undefined, romGuideRespawn:undefined, rom5HeldFinal:undefined, rom5FinishAt:undefined, rom5HammerPortrait:undefined,
    rom5ClawTurn:undefined, rom5Friends:undefined, rom5CheerAt:undefined,
    capsules:berths.map(home => ({...home, home:{...home}, open:false, escapeTime:0})),
    target:-1, nextTarget:0, trap:{x:0,z:0}, hammer:{x:0,z:0}, hammerYaw:undefined,
    hammerAction:undefined, hammerRelease:undefined, shipEnd:undefined, rom:{...starterShelf}, aim:{x:0,z:0},
    pushed:false, hasHammer:false, hasRom:false, returningWeapon:undefined, damageNotice:undefined,
    bossImpacts:[],impactSerial:0,membrane:undefined,
    attack:'pursue', attackTime:0, waveCooldown:3.5,
    counter:false, shield:undefined, pinball:undefined, shieldPractice:false, hammerTrial:undefined, guarding:false,
    waves:[], hitFlash:0, jumpVelocity:0, liftStart:0, landed:false, missed:0, swing:0, sound:'', soundId:0, soundEvents:[]
  }
}

export function visibleBossHealth(b: Battle) {
  const run=challengeOf(b)
  if (!run && b.phase==='chase' && b.rescued===0 && !b.shield && !b.hammerTrial)
    return b.health-b.pawHits/voidHits
  if(run?.rom4){
    const heal=run.rom4.healAt!==undefined?shieldResolution(run)?.progress??0:undefined
    const pending=heal===undefined?run.rom4.hits/rom4HitsPerShield:1-heal
    return (run.campaign?1:0)+Math.max(0,(2-run.hits-pending)/2)
  }
  const pace=run?.bowRound?.health??(run?.ranged?100-run.ranged.damage:undefined)
  const segments = run && !run.campaign ? 5 : bossSegments
  return Math.max(0,Math.min(segments,pace===undefined?b.health:segments-1-b.rescued+pace/100))
}

function distance(a: Point, b: Point) { return Math.hypot(a.x-b.x, a.z-b.z) }
function limit(value: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, value)) }
export function sound(b: Battle, cue: Exclude<Cue,''>) {
  b.sound = cue
  b.soundId++
  b.soundEvents.push(cue)
}
export function recordBossDamage(b:Battle, point:Point & {y:number}, amount:number, owner=0) {
  const last=b.damageNotice
  const series=last&&b.time-last.time<=damageNumber.seriesGap ? ((last.series??0)+1)%damageNumber.series.length : 0
  b.damageNotice={...point,amount,time:b.time,owner,series}
}
export function recordBossImpact(b:Battle,kind:BossImpact['kind'],boss:BossPose,point:Point3,direction:Point3,owner=0) {
  const source={x:point.x-1.5*direction.x,y:point.y-1.5*direction.y,z:point.z-1.5*direction.z}
  const cape=point.y<=boss.height+1.72&&rearOfBoss(boss,source)?capeSurface(boss,point,kind==='hammer'):undefined
  b.bossImpacts.push({id:++b.impactSerial,owner,at:b.time,kind,point,direction,cape})
}

export function damageTargetHead(b:Battle) {
  const owner=b.damageNotice?.owner??0
  const target=challengeOf(b)?.bowRound?.copies[owner-1]??b.boss
  return {x:target.x,y:target.height+2.15,z:target.z}
}
function enter(b: Battle, phase: Phase, duration = 0) {
  b.phase = phase
  b.phaseTime = 0
  b.remaining = duration
}
function attack(b: Battle, next: Attack) { b.attack = next; b.attackTime = 0 }
export function damage(b: Battle) {
  if (b.hitFlash > 0 || b.hearts === 0) return
  if (!b.shieldPractice) b.hearts--
  b.hitFlash = 1.6
  sound(b,b.hearts?'hurt':'defeat')
  if (!b.hearts) {
    b.waves.length = 0
    b.moving = false
    enter(b,'lost')
  }
}

type Action = 'counter' | 'push' | 'collectHammer' | 'unlock' | 'takeRom' | 'insert' | 'collectWeapon' | 'finish' | 'flourish' | 'retry'
const actionText: Record<Action,string> = {
  counter:'Strike with paws', push:'Push capsule', collectHammer:'Pick up hammer', unlock:'Open capsule',
  takeRom:'Pick up ROM', insert:'Insert ROM', collectWeapon:'Pick up weapon',
  finish:'Finish the boss', flourish:'Swing hammer', retry:'Try again'
}
const objectActions = new Set<Action>(['takeRom','insert','collectWeapon','collectHammer','push','unlock','finish'])
function available(b: Battle): Action | undefined {
  if (b.hammerAction) return
  const near = (p: Point, reach = 1.7) => distance(b.player,p) <= reach
  switch (b.phase) {
    case 'ready':
      if (b.hasRom) return near(SLOT,.94) ? 'insert' : undefined
      return near(starterShelf,.94) ? 'takeRom' : undefined
    case 'trialDone': return 'retry'
    case 'chase': break
    case 'mark': if (!b.pushed && near(b.capsules[b.target])) return 'push'; break
    case 'lift': if (b.phaseTime >= .70 && b.player.height < .02 && near(b.hammer,1.25)) return 'collectHammer'; break
    case 'hammer': if (b.player.height < .02 && near(b.capsules[b.target])) return 'unlock'; break
    case 'pickupRom': if (near(b.rom)) return 'takeRom'; break
    case 'carryRom': if (near(SLOT,.94)) return 'insert'; break
    case 'weaponDelivery':
      if (b.phaseTime>=weaponDelivery.time && near(weaponDelivery.to,1.12) && b.player.height<.1) return 'collectWeapon'
      break
    case 'kneel':
      if (b.hasHammer && near(b.boss,1.06)) return 'finish'
      if (!b.hasHammer && b.player.height < .02 && near(b.hammer,1.25)) return 'collectHammer'
      break
    case 'won': return b.rom5HeldFinal ? undefined : 'flourish'
  }
}
export function actionLabel(b: Battle): string {
  if (b.hammerTrial?.entryPending && distance(b.player,hammerStart)<.65) return 'Start climbing'
  const a = available(b)
  return a ? labelForAction(b,a) : ''
}
function labelForAction(b: Battle, a: Action) {
  return a==='collectWeapon' ? 'Pick up '+deliveredWeaponName(b.rescued) : actionText[a]
}
export function actionHint(b: Battle) {
  const a=available(b)
  if(a && objectActions.has(a))return {key:'E'} as const
}
export function checkpointNotice(b: Battle) {
  if (b.roundCheckpoint && b.phase==='weaponDelivery' && b.phaseTime<1.5) return 'Saved'
}
function deliveredWeaponName(rom: number) {
  const weapon=weaponForRom(rom)
  return weapon==='bow'?'bow':weapon==='staff'?'staff':'dagger'
}
const objectives: Record<Phase,string> = {
  ready:'Take the VOID cartridge from the shelf to the right of the reader.',
  chase:'Let the boss come close, dodge, then counter with your paws.',
  mark:'Run to the marked capsule and push it.',
  closing:'Get out of the circle! The claw is closing.',
  lift:'The boss is caught. Go to the capsule and open it.',
  hammer:'Press E at the capsule lock to break it.',
  pickupRom:'Pick up the dropped cartridge.',
  carryRom:'Take the cartridge to the INSERT ROM slot.',
  romGuide:'Press E to close the guide.',
  weaponDelivery:'Your weapon is on its way.',
  finalTransit:'The claw carries the boss away. Go to the first platforms.',
  drop:'The claw is releasing the boss.',
  kneel:'Pick up the hammer for the final blow.',
  finishing:'Final blow!',
  won:'All kittens are free. The hammer is yours.',
  lost:'Ash is out of hearts.',
  trialDone:'Shield round cleared. Press E to play again.'
}
export function objective(b: Battle): string {
  if (b.phase==='drop' && b.rom5HeldFinal) return 'The claw is lowering the boss. Drop down for the hammer.'
  if (b.phase==='won' && b.rom5HeldFinal) return 'All kittens are free.'
  if (b.phase === 'lost') return objectives.lost
  if (b.hammerTrial?.entryPending) return 'ROM 5 · Dagger. Press E at the marker by the first platforms.'
  if (b.hammerAction?.kind === 'lift') return 'Ash is picking up the hammer.'
  if (b.hammerAction?.kind === 'unlock') return 'Ash is breaking the lock.'
  if (b.phase==='weaponDelivery' && b.phaseTime>=weaponDelivery.time) {
    return 'Press E to pick up the '+deliveredWeaponName(b.rescued)+' by the reader.'
  }
  if (b.phase === 'ready' && b.hasRom) return 'Insert VOID in the slot left of the shelf to start the fight.'
  if (b.shield && b.phase === 'chase') {
    switch (b.shield.step) {
      case 'warning': return 'Line up the arrow with the bumper. Hold E to raise the shield.'
      case 'rush': return 'The boss is charging. Hold E until impact.'
      case 'contact': return 'Release E when the marker reaches the bright zone.'
      case 'reset': return b.shield.blocked ? 'Hit blocked. Get ready for the next charge.' : 'Raise your shield before the next hit.'
      case 'parry': return b.pinball?.rebound?.hitsBumper ? 'Bounced off the bumper!' : 'Clean parry.'
    }
  }
  const round = challengeOf(b)
  if (round) {
    const staff = round.ranged?.staff
    const pair = round.runeCycle?.pair
    const digits = !round.rom4 && pair && ['center','windup','void'].includes(round.beat) ? 'Runes '+pair.map(i=>i+1).join(' & ')+'. ' : ''
    let progress = ''
    if (round.campaign && round.beat==='start') {
      if (staff) progress = 'Hits '+round.hits+'/'+staffHitsPerRound+'. '
      else if (round.id==='rom-1' && round.ranged) progress = 'Damage '+round.ranged.damage+'/100. '
    } else if (staff && !round.campaign) {
      progress = 'Staff '+('●'.repeat(staff.charges))+('○'.repeat(2-staff.charges))+' · '
    }
    return 'ROM '+b.rescued+' · '+digits+progress+round.message
  }
  if (b.rom5HeldFinal && b.phase==='finalTransit') return 'Approach the hanging platform.'
  if (b.hammerTrial?.cutAt!==undefined && !b.rom5HeldFinal) return b.hammerTrial.interrupted ?
    'The boss is falling. Get ready to pick up the hammer.' : 'Ash is cutting the claw latch.'
  const parkour = b.hammerTrial
  if (parkour?.parkour && parkour.step==='cast') {
    if (parkour.returned>0 && parkour.highestRow>=centerCheckpoint) return parkour.parkour.chains ?
      'Back at the checkpoint.' :
      'Continue from the checkpoint platform.'
    if (parkour.returned>0 && parkour.parkour.chains) return parkour.parkour.lastHazard==='spikes' ?
      'Ash hit the spikes. Wait for the edge to turn teal, then jump.' : parkour.parkour.lastHazard==='press' ?
      'The press closed. Jump when the next platform lights up.' : 'Ash fell. The first platform is still lowered.'
    const suspended=chainHint(parkour)
    if (suspended) return suspended
    if (parkour.highestRow===parkour.platforms.length-1) {
      if (parkour.parkour.chains) {
        if (parkour.cutAt!==undefined) return 'The claw nut is loose. The claw is lowering.'
        if (canStrikeHammer(b)) return 'LMB · Turn the claw nut.'
        return parkour.parkour.chains[finalRideRow]?.arrived ? 'Approach the highlighted claw nut.' : 'Wait for the platform to rise to the nut.'
      }
      return canStrikeHammer(b) ? 'LMB · Cut the claw latch.' : 'Use the platform to reach the claw latch.'
    }
    const row=parkour.highestRow+1
    const ferryGate=parkour.parkour.chains ? ferryExitRow : classicFerryRow+1
    if (gateRow(row,parkour)) {
      if (gateProgress(parkour,row)===1) return row===0 ? 'Jump onto the first platform.' :
        row===ferryGate ? 'Ramp open. Jump across from the ferry.' : parkour.parkour.chains && row===returnTrap ?
          'Ramp open. Jump before it folds.' : 'Ramp open. Jump onto it.'
      if (parkour.parkour.cuts[row]!==undefined) return row===0 ? 'The platform is lowering…' : 'The ramp is unfolding…'
      if (gateInReach(b,row)) return parkour.parkour.chains && row===returnTrap ? 'LMB · Cut the rope before your platform disappears.' :
        'LMB · Cut the rope.'
      if (row===0) return 'Approach the hanging platform and cut the rope with LMB.'
      return row===ferryGate ? 'Wait for the ferry to approach the ramp.' : 'Approach the rope holding the ramp.'
    }
  }
  if (b.hammerTrial?.step === 'cast') return canStrikeHammer(b) ? 'LMB · Cut the claw latch.' : 'ROM 5 · Dagger. '+trialClimbHint(b.hammerTrial)
  if (b.phase === 'chase') {
    const count = ' Hits '+b.pawHits+'/'+voidHits+'.'
    if (b.attack === 'wave' && b.waveReleased) return 'Jump over the hammer wave!'+count
    if (distance(b.player,b.boss) <= pawReach) return 'LMB · Strike with your paws.'+count
    return 'Run in and attack with LMB. Back away when the boss winds up.'+count
  }
  if (b.phase === 'lift') return 'The claw has the boss. Press E to pick up the hammer.'
  if (b.phase === 'mark' && b.pushed) return 'Lure the boss into the marked circle, then back away.'
  if (b.phase === 'kneel' && b.hasHammer) return 'Approach the boss and press E for the final blow.'
  return objectives[b.phase]
}
export function showBrief(b: Battle): boolean {
  if (b.hammerAction) return false
  const trial = b.hammerTrial
  if (trial?.parkour?.chains) {
    return trial.highestRow < 0 && trial.parkour.cuts[0] === undefined
  }
  const round = challengeOf(b)
  if (b.shield || trial || (round && !round.campaign)) return true
  switch (b.phase) {
    case 'ready':
    case 'weaponDelivery':
    case 'mark':
    case 'lift':
    case 'hammer':
    case 'pickupRom':
    case 'carryRom':
    case 'finalTransit':
    case 'drop':
    case 'kneel':
    case 'won':
    case 'lost':
    case 'trialDone':
      return true
    default:
      return false
  }
}
export function controlsHint(b: Battle): string {
  if (b.phase==='lost') return ''
  const base = 'WASD · Mouse · Space · E Interact'
  const reset = ' · 4 Restart'
  const round = challengeOf(b)
  const staff = round?.ranged?.staff || round?.rom4
  if (staff) {
    const rune = round.rom4 ? ' · E Activate Rune' : ''
    return base+' · LMB Shoot · F Teleport'+rune+reset
  }
  if (b.phase==='ready'||b.phase==='chase'||b.phase==='mark'||b.phase==='closing') return base+' · LMB Attack'+reset
  return base+reset
}
function trialClimbHint(trial: HammerTrial) {
  if (trial.returned > 0) return trial.highestRow >= hammerCheckpoint ?
    'Ash fell. Continue from the checkpoint.' : 'Ash fell. Try the first jump again.'
  if (trial.castTime < hammerPlatformsOpenAfter) return 'The hammer is rising. The first platforms will appear.'
  if (trial.highestRow === trial.platforms.length-1) return 'Jump to the claw latch and press LMB.'
  if (trial.riding !== undefined) return 'Ride to the far side, then jump to the gold platform.'
  if (trial.highestRow === hammerFerryRow-1) return 'Wait for the ferry, then jump aboard.'
  const next = trial.highestRow+1
  const trick = trial.platforms[next].trick
  if (trick && hammerTrickProgress(trial,next) >= 0) {
    return trick === 'decoy' ? 'The platform is fading! Steer toward the arrow.' : 'The platform is sliding sideways! Follow it.'
  }
  if (trial.platforms[next].alternate && !trick) return 'Aim for blue. Yellow fades. The dotted outline marks the next platform.'
  if (trial.highestRow >= 0) return 'Jump to the lit platform. Flashing platforms disappear.'
  return 'Press W + Space for the first jump. Landing reveals the next platform.'
}
function reset(b: Battle) {
  const {soundId,soundEvents}=b
  Object.assign(b,createBattle(),{soundId,soundEvents})
  enter(b,'chase')
  sound(b,'start')
}
function slide(c: Capsule, to: Point) {
  c.slide = {from:{x:c.x,z:c.z}, to, elapsed:0}
}
function interact(b: Battle, a: Action, showRomGuide?: boolean) {
  const c = b.capsules[b.target]
  switch (a) {
    case 'retry':
      reset(b)
      break
    case 'counter':
      b.player.yaw = Math.atan2(b.boss.x-b.player.x,b.boss.z-b.player.z)
      b.health--
      mark(b)
      break
    case 'push':
      slide(c,{x:limit(c.x + (c.x < 0 ? -2 : 2),-7.55,7.55), z:limit(c.z+.5,-4,4)})
      b.pushed = true
      sound(b,'push')
      break
    case 'collectHammer': {
      const yaw = b.hammerYaw ?? b.player.yaw
      startHammerAction(b,'lift',{x:b.hammer.x-.16*Math.sin(yaw),z:b.hammer.z-.16*Math.cos(yaw)},yaw)
      break
    }
    case 'unlock':
      startHammerStrike(b,c,'unlock')
      break
    case 'takeRom':
      b.hasRom = true
      if (b.phase !== 'ready') enter(b,'carryRom')
      sound(b,'pickup')
      break
    case 'insert':
      insertRom(b,showRomGuide)
      break
    case 'collectWeapon':
      if (b.rescued===5) {
        beginFinalRound(b)
        enter(b,'finalTransit',.9)
        sound(b,'pickup')
        break
      }
      b.landed = false
      enter(b,'drop',1.1)
      sound(b,'pickup')
      break
    case 'finish':
      startHammerStrike(b,b.boss,'finish')
      break
    case 'flourish':
      b.swing = 1
      sound(b,'slam')
      break
  }
}

function openCapsule(b: Battle) {
  const c = b.capsules[b.target]
  b.hasHammer = false
  c.open = true
  c.clearAt = kittenRunToOutlet*Math.min(1,capsuleRadius/distance(c,OUTLET))
  b.rescued++
  // Keep the spinning cartridge on the far side of the capsule for every strike angle.
  b.rom = {x:c.x+.22*Math.sin(b.player.yaw),z:c.z+.22*Math.cos(b.player.yaw)}
  enter(b,'pickupRom')
  sound(b,'capsule-break')
}

// Hammer transform sampled at the last key of Ash's HammerStrike, relative to Ash.
export const capsuleHammerRelease = {duration:.22,reach:.173,height:.361,yaw:-1.727876,pitch:-1.27409} as const

function releaseCapsuleHammer(b: Battle) {
  const p = b.player
  const {reach,height,yaw} = capsuleHammerRelease
  b.hammer = {x:p.x+reach*Math.sin(p.yaw),z:p.z+reach*Math.cos(p.yaw)}
  b.hammerYaw = p.yaw-yaw-Math.PI/2
  b.hammerRelease = {startY:p.height+height,startedAt:b.time}
}

function insertRom(b: Battle, showRomGuide?: boolean) {
  b.hasRom = false
  if (b.phase === 'ready') {
    enter(b,'chase')
    sound(b,'start')
    return
  }
  if (weaponForRom(b.rescued)) {
    b.roundCheckpoint = {
      rom:b.rescued,
      capsules:b.capsules.map(c => ({...c,slide:undefined,escapeTime:c.open ? 8 : 0})),
      boss:{...b.boss,height:liftHeight},
      target:b.target,
      nextTarget:b.nextTarget,
      trap:{...b.trap},
      hammer:{...b.hammer},
      hammerYaw:b.hammerYaw
    }
    b.romGuideSeen = showRomGuide
    b.moving = false
    enter(b,showRomGuide?'romGuide':'weaponDelivery')
    sound(b,'insert')
    return
  }
  b.landed = false
  enter(b,'drop',1.68)
  sound(b,'insert')
}

function beginFinalRound(b: Battle) {
  const trial = createHammerTrial()
  trial.step = 'cast'
  trial.viewStarted = true
  trial.parkour = {cuts:{}}
  setupChains(trial)
  b.hammerTrial = trial
  b.rom5HeldFinal = true
  b.attack = 'recover'
  // Start at the actual fifth rescue instead of rebuilding the party.
  Object.assign(b.trap, {x:b.boss.x,z:b.boss.z})
}

function startHammerAction(b: Battle, kind: HammerAction['kind'], to: Point, yaw: number) {
  b.hammerAction = {kind, from:{...b.player},to,yaw,alignTime:limit(distance(b.player,to)/2.8,.13,.42),time:0}
}

function startHammerStrike(b: Battle, target: Point, kind: 'unlock' | 'finish') {
  let yaw = Math.atan2(target.x-b.player.x,target.z-b.player.z)
  // Position the actor at the authored contact distance from the capsule.
  const along = kind === 'finish' ? .99 : 1.433
  const across = kind === 'finish' ? 0 : .198
  const at = () => ({x:target.x-along*Math.sin(yaw)-across*Math.cos(yaw),
    z:target.z-along*Math.cos(yaw)+across*Math.sin(yaw)})
  const field = playfieldOf(b), first = at()
  if (Math.abs(first.x) > field.halfX-.42 || first.z < field.nearZ+.42 || first.z > field.farZ-.42) {
    yaw = Math.atan2(target.x,target.z)
  }
  startHammerAction(b,kind,at(),yaw)
  if(kind==='finish')sound(b,'wind')
}

function advanceHammerAction(b: Battle, dt: number) {
  const action = b.hammerAction!
  const old = action.time-action.alignTime
  action.time += dt
  const age = action.time-action.alignTime
  if (old < 0) {
    const u = Math.min(1,action.time/action.alignTime)
    const turn = action.yaw-action.from.yaw
    b.player.x = action.from.x+(action.to.x-action.from.x)*u
    b.player.z = action.from.z+(action.to.z-action.from.z)*u
    b.player.yaw = action.from.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*u
    b.moving = u < 1
    fitPlayerToPlayfield(b)
  }
  if (age < 0) return
  if (action.kind === 'lift') {
    if (age < 1.52) return
    b.hasHammer = true
    if (b.phase === 'lift') enter(b,'hammer')
    sound(b,'pickup')
  } else {
    if (action.kind==='unlock' && old < 0 && age >= 0) sound(b,'capsule-windup')
    if (old < .87 && age >= .87) {
      if (action.kind === 'unlock') openCapsule(b)
      else {
        const x=Math.sin(action.yaw),z=Math.cos(action.yaw)
        recordBossImpact(b,'hammer',b.boss,{x:b.boss.x-.32*x,y:b.boss.height+1.10,z:b.boss.z-.32*z},{x,y:0,z})
        if (b.rom5HeldFinal) {
          b.health=0
          b.rom5FinishAt=b.time
          b.rom5HammerPortrait={...b.player}
        }
        enter(b,'finishing',1.7-.87)
        sound(b,'finisher')
      }
    }
    if (age < 1.7) return
    if (action.kind === 'finish') { enter(b,'won'); sound(b,'victory') }
    else releaseCapsuleHammer(b)
  }
  b.hammerAction = undefined
}

function advanceCapsules(b: Battle, dt: number) {
  for (const c of b.capsules) {
    if (c.open) {
      if (c.clearAt!==undefined && c.escapeTime < c.clearAt && c.escapeTime+dt >= c.clearAt) sound(b,'kitten-free')
      c.escapeTime = Math.min(8,c.escapeTime + dt)
    }
    if (!c.slide) continue
    c.slide.elapsed += dt
    const progress = Math.min(1,c.slide.elapsed/.42)
    const ease = progress*(2-progress)
    c.x = c.slide.from.x + (c.slide.to.x-c.slide.from.x)*ease
    c.z = c.slide.from.z + (c.slide.to.z-c.slide.from.z)*ease
    if (progress === 1) delete c.slide
  }
}
function fitPlayerToPlayfield(b: Battle,p=b.player,previous?:Point) {
  // Ash is wider across the shoulders than nose to back.
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
  const field = playfieldOf(b)
  const clearanceX = Math.hypot(.31*cos, .21*sin)
  const edgeX = field.halfX - clearanceX
  const clearanceZ = Math.hypot(.31*sin, .21*cos)
  p.x = limit(p.x,-edgeX,edgeX)
  if (previous && victoryWalk(b)) {
    p.z=Math.max(p.z,field.nearZ+clearanceZ)
    fitVictoryExit(p,previous,field.farZ,clearanceX,clearanceZ)
  } else p.z = limit(p.z,field.nearZ+clearanceZ,field.farZ-clearanceZ)
  stopAtReceiver(p,clearanceX,clearanceZ)
}
function fitPlayerToBoss(b:Battle,previous:Point) {
  if(b.shield||b.hammerTrial||!['ready','chase','mark','closing','drop','kneel'].includes(b.phase))return
  const run=challengeOf(b)
  if(run&&!run.campaign)return
  const p=b.player
  const behindMembrane=enteringLaserRound(b)||!!run?.bowRound
  const capsulesBelowFloor=(run?.bowRound?.lowered??0)>.45
  const legal=(candidate:Point)=>{
    const fitted={...p,...candidate}
    fitPlayerToPlayfield(b,fitted)
    return distance(fitted,candidate)<1e-6&&(!behindMembrane||candidate.z<=membraneBoundary+1e-6)
      &&(capsulesBelowFloor||b.capsules.every(c=>c.open||distance(c,candidate)>=.64-1e-6))
  }
  separateFromBoss(p,previous,b.boss,b.phase==='kneel',legal)
  if(run?.bowRound)for(const copy of run.bowRound.copies)
    if(copy.hits<copy.quota)separateFromBoss(p,previous,copy,false,legal)
}
export function advancePlayer(b: Battle, input: Controls, dt: number, extraFloor?: (p: Point,height: number) => number) {
  const p = b.player
  const previous={x:p.x,z:p.z}
  const trial = b.hammerTrial
  const liftFrom=trial?.parkour?.chains?{x:p.x,z:p.z,height:p.height}:undefined
  const platformAt = () => {
    if (!trial) return
    let support: {platform: HammerPlatform; index: number; lane: HammerLane} | undefined
    for (let i=0;i<=Math.min(trial.platforms.length-1,trial.highestRow+1);i++) {
      if (trial.parkour?.chains && i===returnLiftRow && trial.riding!==i) continue
      for (const {pad:platform,state,lane} of hammerOptions(trial,i)) {
        if (platform.y > (support?.platform.y ?? 0) && p.height >= platform.y-1e-5 &&
            isHammerPlatformSolid(state) &&
            Math.abs(p.x-platform.x) <= platform.halfX+.17 && Math.abs(p.z-platform.z) <= platform.halfZ+.17) {
          support = {platform,index:i,lane}
        }
      }
    }
    return support
  }
  const startSupport = platformAt()
  const startFloor = startSupport?.platform.y ?? extraFloor?.(p,p.height) ?? 0
  const grounded = Math.abs(p.height-startFloor)<1e-5
  const magnitude = Math.hypot(input.x,input.z)
  b.moving = magnitude > .01
  if (b.moving) {
    const airSpeed = trial && trial.highestRow >= 0 ? 3.75 : 3.18
    const speed = trial && (!grounded || input.jump) ? airSpeed : 4.45
    const step = dt*speed/magnitude
    p.x += input.x*step
    p.z += input.z*step
    p.yaw = Math.atan2(input.x,input.z)
    b.stride += 12*dt
  }
  const capsulesBelowFloor=(challengeOf(b)?.bowRound?.lowered??0)>.45
  for (const c of b.capsules) {
    if(c.open||capsulesBelowFloor)continue
    const radius = capsuleRadius
    const gap = distance(c,p)
    if (gap < radius) {
      p.x = c.x + (gap ? (p.x-c.x)/gap : 0)*radius
      p.z = c.z + (gap ? (p.z-c.z)/gap : -1)*radius
    }
  }
  fitPlayerToPlayfield(b,p,previous)
  if(enteringLaserRound(b))stopAtMembrane(b,input.jump)
  fitPlayerToBoss(b,previous)
  let jump = input.jump && grounded
  if (trial) {
    trial.bufferedJump = input.jump ? .15 : Math.max(0,trial.bufferedJump-dt)
    trial.takeoffTime = grounded ? .11 : Math.max(0,trial.takeoffTime-dt)
    jump = trial.bufferedJump > 0 && trial.takeoffTime > 0
    if (jump) trial.bufferedJump = trial.takeoffTime = 0
  }
  if (jump) {
    if (trial?.step === 'cast' && (startSupport?.index === trial.highestRow || !grounded)) {
      const next = trial.highestRow+1
      if (trial.platforms[next]?.trick && trial.trickAt[next] === undefined) trial.trickAt[next] = trial.castTime
    }
    b.jumpVelocity = trial ? 6.55 : 6.15
    sound(b,'jump')
  }
  if (jump && trial?.parkour?.liftSide) delete trial.parkour.liftSide
  const nextHeight=p.height+b.jumpVelocity*dt-.5*16.5*dt*dt
  const support=(liftFrom && liftContact(b,liftFrom,nextHeight,dt)) ?? platformAt()
  const platform = support?.platform
  const floor = platform?.y ?? extraFloor?.(p,p.height) ?? 0
  p.height = Math.max(floor,p.height + b.jumpVelocity*dt - .5*16.5*dt*dt)
  b.jumpVelocity = p.height > floor ? b.jumpVelocity - 16.5*dt : 0
  if (trial?.step === 'cast') {
    const hitSpikes=boardingSpikesHit(b)
    trial.riding = support && (platform?.ferryTo || chainRide(trial,support.index) ||
      trial.parkour?.chains && support.index===sinkRow) && p.height===floor ? support.index : undefined
    if (!hitSpikes && support?.index === trial.highestRow+1 && p.height === floor) {
      trial.highestRow = support.index
      trial.landedAt[support.index] = trial.castTime
      trial.landedLane[support.index] = support.lane
    }
    const hazard=hitSpikes ? 'spikes' : pressHits(b) ? 'press' : undefined
    if (trial.highestRow >= 0 && (p.height === 0 || hazard)) {
      if (trial.parkour?.chains) trial.parkour.lastHazard=hazard
      b.jumpVelocity=0
      sound(b,'parkour-checkpoint')
      trial.highestRow = chainRecovery(trial) ?? (trial.highestRow>=hammerCheckpoint ? hammerCheckpoint :
        trial.parkour && trial.highestRow>=classicFerryRow-1 ? classicFerryRow-1 : -1)
      const checkpoint = trial.highestRow>=0 ? hammerPlatformPose(trial,trial.highestRow) : undefined
      resetParkourGates(trial)
      resetChains(trial)
      trial.landedAt.length = trial.highestRow+1
      trial.landedLane.length = trial.highestRow+1
      trial.trickAt.length = trial.highestRow+1
      const at = checkpoint ?? hammerStart
      Object.assign(p,{x:at.x,z:at.z,height:checkpoint?.y ?? 0})
      trial.returned = .85
      trial.takeoffTime = trial.bufferedJump = 0
    }
  }
}
export function startHammerTrial(b: Battle) {
  const {playfield,soundId,soundEvents}=b
  Object.assign(b,createBattle(),{playfield,soundId,soundEvents})
  b.health *= .5
  b.capsules = []
  Object.assign(b.player,hammerStart,{yaw:hammerStartYaw})
  Object.assign(b.boss,{x:3.25,z:4.4})
  b.hammerTrial = createHammerTrial()
  b.health=5
  enter(b,'chase')
}
function createHammerTrial(): HammerTrial {
  return {step:'approach',time:0,castTime:0,interrupted:false,swing:0,
    takeoffTime:0,bufferedJump:0,returned:0,highestRow:-1,landedAt:[],landedLane:[],trickAt:[],viewStarted:false,platforms:hammerRoute}
}
function hammerPhase(trial: HammerTrial, step: HammerPhase) {
  trial.step = step
  trial.time = 0
}
function advanceHammerTrial(b: Battle, trial: HammerTrial, dt: number, input: Controls) {
  trial.time += dt
  trial.swing = Math.max(0,trial.swing-dt)
  trial.returned = Math.max(0,trial.returned-dt)
  const next = trial.highestRow+1
  const relay = trial.step === 'cast' && trial.platforms[next]?.alternate
  const trick = relay && trial.platforms[next].trick
  const poweredLane = () => hammerOptions(trial,next).find(option => option.state === 'solid')?.lane
  const previousLane = relay ? poweredLane() : undefined
  const previousProgress = trick ? hammerTrickProgress(trial,next) : -1
  const before = trial.riding === undefined ? undefined : hammerPlatformPose(trial,trial.riding)
  const pressClosing = pressPose(trial)?.closing
  if (trial.step === 'cast' || trial.step === 'fall') trial.castTime += dt
  if (!pressClosing && pressPose(trial)?.closing) sound(b,'press-close')
  if (trick && previousProgress < 0 && hammerTrickProgress(trial,next) >= 0) sound(b,'platform-shift')
  else if (relay && previousLane === undefined && poweredLane() !== undefined) sound(b,'platform-dock')
  if (before && trial.riding !== undefined) {
    const after = hammerPlatformPose(trial,trial.riding)
    b.player.x += after.x-before.x
    b.player.z += after.z-before.z
    b.player.height += after.y-before.y
  }
  const clawStrike=trial.step==='cast' ? trial.parkour?.clawStrike : undefined
  advancePlayer(b,clawStrike?{...input,x:0,z:0,jump:false}:input,dt)
  if (clawStrike && trial.cutAt!==undefined) {
    const {from,to}=clawStrike
    const t=limit((b.time-trial.cutAt)/.22,0,1)
    const ease=t*t*(3-2*t)
    b.player.x=from.x+(to.x-from.x)*ease
    b.player.z=from.z+(to.z-from.z)*ease
  }
  const chainCue=chainEvents(trial,dt)
  if (chainCue) sound(b,chainCue==='break'?'chain-cut':trial.highestRow===centerCheckpoint?'parkour-checkpoint':'platform-dock')
  if (trial.parkour?.chains && next===flashRow && trial.highestRow===next) sound(b,'plate-blink')
  rearmReturnTrap(trial)
  switch (trial.step) {
    case 'approach': {
      const gap = distance(b.boss,hammerPoint)
      b.boss.yaw = Math.atan2(hammerPoint.x-b.boss.x,hammerPoint.z-b.boss.z)
      if (gap <= .05) {
        Object.assign(b.boss,hammerPoint,{yaw:Math.PI})
        attack(b,'windup')
        hammerPhase(trial,'cast')
        sound(b,'wind')
      } else {
        const amount = Math.min(gap,dt*2.62)/gap
        b.boss.x += (hammerPoint.x-b.boss.x)*amount
        b.boss.z += (hammerPoint.z-b.boss.z)*amount
      }
      break
    }
    case 'cast':
      if (trial.castTime >= .83 && b.attack === 'windup') attack(b,'recover')
      if (input.dagger) {
        if (trial.parkour) strikeParkour(b,trial)
        else {
          trial.swing = .22
          if (canStrikeHammer(b)) trial.cutAt=b.time
        }
      }
      const gateCut = trial.parkour?.cuts[next]
      if (gateCut!==undefined && trial.castTime-dt<gateCut+cutContact && trial.castTime>=gateCut+cutContact) {
        sound(b,'dagger-cut')
      } else if (next===0 && gateCut!==undefined && gateProgress(trial,0)===1 && !trial.parkour!.starterDocked) {
        trial.parkour!.starterDocked=true
        sound(b,'platform-dock')
      }
      if (trial.cutAt!==undefined && b.time-trial.cutAt>=.298+(trial.parkour?.clawStrike?clawCollarWork:0)) {
        trial.interrupted = true
        hammerPhase(trial,'fall')
        sound(b,'chain-cut')
      }
      break
    case 'fall':
      if (trial.time >= .67) {
        b.health = 0
        hammerPhase(trial,'result')
        sound(b,'boss-fall')
      }
      break
    case 'result':
      if (!trial.interrupted) {
        for (const wave of b.waves) wave.radius += 4.65*dt
        if (trial.time >= 2.35) startHammerTrial(b)
      }
      break
  }
}
export const waveCastSpeed = 1.5
export const waveContact = ring.contact/waveCastSpeed
export const waveDuration = ring.duration/waveCastSpeed
export const waveStrikeDuration = ring.returnAt/waveCastSpeed
export const waveGripTime = (ring.returnAt+61/30)/waveCastSpeed
const waveRest = 5.8
const waveFollowTurnSpeed = 1.65*Math.PI
function waveRestFor(b: Battle) {
  const run=challengeOf(b)
  return run?.campaign&&(run.id==='rom-1'||run.rom4)?waveRepeatPause:waveRest
}
export function interruptBossAttack(b: Battle) {
  if (b.attack==='wave' && b.waveReleased) b.waveCooldown=waveRestFor(b)
  b.waveApproach=undefined
  b.waveReleased=b.counter=false
  b.singleWaveWarned=false
  attack(b,'pursue')
}
export function singleWaveWarningAge(b: Battle) {
  if (b.phase!=='chase') return
  if (b.attack==='waveWarning') return b.attackTime
  if (b.attack==='wave' && b.singleWaveWarned && !b.waveReleased) return singleWaveWarningLead+b.attackTime
}
function returningStep(time: number) {
  const path=ring.recoveryPath, frame=limit((time-ring.returnAt)*120,0,path.length-1)
  const i=Math.floor(frame)
  const [x,z]=path[i], [nextX,nextZ]=path[i+1]??path[i]
  return {x:x+(nextX-x)*(frame-i),z:z+(nextZ-z)*(frame-i)}
}
function turnBossAfterWave(b: Battle, dt: number) {
  const dx=b.player.x-b.boss.x,dz=b.player.z-b.boss.z
  if(Math.hypot(dx,dz)<=.001)return
  const offset=Math.atan2(dx,dz)-b.boss.yaw
  const angle=Math.atan2(Math.sin(offset),Math.cos(offset))
  b.boss.yaw+=limit(angle,-waveFollowTurnSpeed*dt,waveFollowTurnSpeed*dt)
}
export function contactAt(boss: Point & {yaw:number}) {
  const yaw = Math.PI-boss.yaw
  return {x:boss.x-.85251*Math.cos(yaw)+.66955*Math.sin(yaw),
    z:boss.z-.85251*Math.sin(yaw)-.66955*Math.cos(yaw)}
}
function startSingleWave(b: Battle, gap: number) {
  b.waveApproach = {from:{x:b.boss.x,z:b.boss.z},distance:limit(gap-1.35,0,ring.approachDistance)}
  b.waveReleased = false
  b.singleWaveWarned = b.attack==='waveWarning'
  attack(b,'wave')
}
function advanceEnemy(b: Battle, dt: number) {
  const boss = b.boss
  const lure = b.phase === 'mark' || b.phase === 'closing'
  if (!lure) b.waveCooldown -= dt
  b.attackTime += dt
  switch (b.attack) {
    case 'pursue': {
      if (b.attackTime >= .20) b.waveReleased = false
      const gap = distance(b.player,boss)
      const dx = b.player.x-boss.x, dz = b.player.z-boss.z
      if (b.waveReleased) turnBossAfterWave(b,dt)
      else if (gap > .001) boss.yaw = Math.atan2(dx,dz)
      if (!lure && b.waveCooldown <= 0) {
        if (b.warnSingleWaves) attack(b,'waveWarning')
        else startSingleWave(b,gap)
        break
      }
      if (gap <= closeStrike.startRange && !b.waveReleased) {
        b.aim = {x:b.player.x,z:b.player.z}
        attack(b,'windup')
        sound(b,'hammer-wind')
        break
      }
      const step = Math.min(gap,dt*(lure ? 2.65 : 2.55+.105*b.rescued))
      if(b.waveReleased){
        const bounds=bossClearance(b)
        boss.x=limit(boss.x+Math.sin(boss.yaw)*step,-bounds.halfX,bounds.halfX)
        boss.z=limit(boss.z+Math.cos(boss.yaw)*step,bounds.nearZ,bounds.farZ)
      } else {
        boss.x += dx*step/Math.max(gap,.001)
        boss.z += dz*step/Math.max(gap,.001)
      }
      break
    }
    case 'windup':
      if (b.attackTime >= strikeFrame) {
        attack(b,'swing')
        const hit = distance(b.player,b.aim) < closeStrike.radius && distance(b.player,boss) < closeStrike.reach
        sound(b,'hammer-hit')
        if (hit) damage(b)
        b.counter = !hit && b.phase === 'chase'
      }
      break
    case 'swing':
      if (b.attackTime >= (b.counter ? 1.45 : 1.6-strikeFrame)) {
        b.counter = false
        attack(b,'pursue')
      }
      break
    case 'waveWarning':
      if (b.attackTime+1e-8>=singleWaveWarningLead) {
        const dx=b.player.x-boss.x,dz=b.player.z-boss.z
        const gap=Math.hypot(dx,dz)
        if (gap>.001) boss.yaw=Math.atan2(dx,dz)
        startSingleWave(b,gap)
      }
      break
    case 'wave':
      const clipTime=b.attackTime*waveCastSpeed
      const clipStep=dt*waveCastSpeed
      if (b.waveApproach && clipTime <= ring.approachTime + clipStep) {
        const {from,distance:travel} = b.waveApproach
        const u = Math.min(1,clipTime/ring.approachTime)
        const advance = travel*u*(2-u)
        const bounds = bossClearance(b)
        boss.x = limit(from.x+Math.sin(boss.yaw)*advance,-bounds.halfX,bounds.halfX)
        boss.z = limit(from.z+Math.cos(boss.yaw)*advance,bounds.nearZ,bounds.farZ)
      }
      if (!b.waveReleased && b.attackTime >= waveContact) {
        b.waves.push({...contactAt(b.boss),radius:0,passed:false})
        b.waveReleased = true
        sound(b,'wave-contact')
      }
      const recovery=returningStep(clipTime), previous=returningStep(clipTime-clipStep)
      const side=recovery.x-previous.x, forward=recovery.z-previous.z
      if(b.attackTime>=waveGripTime)turnBossAfterWave(b,dt)
      if (side || forward) {
        const sin=Math.sin(boss.yaw),cos=Math.cos(boss.yaw)
        const bounds=bossClearance(b)
        boss.x=limit(boss.x+sin*forward-cos*side,-bounds.halfX,bounds.halfX)
        boss.z=limit(boss.z+cos*forward+sin*side,bounds.nearZ,bounds.farZ)
      }
      if (b.attackTime >= waveDuration) { b.waveCooldown = waveRestFor(b); attack(b,'pursue') }
      break
    case 'recover':
      if (b.attackTime >= .64) attack(b,'pursue')
      break
  }
}
function shieldStep(b: Battle, step: ShieldStep, blocked = false) {
  b.shield = {step, time:0, blocked}
  attack(b,step === 'rush' ? 'pursue' : 'recover')
}
export function startShieldPractice(b: Battle): void {
  const {soundId,soundEvents}=b
  Object.assign(b,createBattle(),{soundId,soundEvents})
  b.shieldPractice = true
  b.capsules = []
  Object.assign(b.player,{x:-2.5,z:-3.7})
  Object.assign(b.boss,{x:-4.4,z:-.15})
  b.pinball = {target:0,score:0,ricochets:0}
  shieldStep(b,'warning')
  enter(b,'chase')
  sound(b,'wind')
}
function bossClearance(b: Battle) {
  const field = playfieldOf(b)
  return {halfX:field.halfX-.75, nearZ:field.nearZ+.85, farZ:field.farZ-.85}
}
export function pinballLine(b: Battle): Rebound {
  const start = {x:b.boss.x,z:b.boss.z}
  const towardPlayer = Math.atan2(b.player.x-start.x,b.player.z-start.z)
  const heading = (b.shield?.step === 'contact' ? b.boss.yaw : towardPlayer) + Math.PI
  const dx = Math.sin(heading), dz = Math.cos(heading)
  const edge = (value: number, direction: number, low: number, high: number) => Math.abs(direction) < .0001 ? Infinity :
    ((direction > 0 ? high : low)-value)/direction
  const bounds = bossClearance(b)
  const reach = Math.max(0,Math.min(5.8,edge(start.x,dx,-bounds.halfX,bounds.halfX),edge(start.z,dz,bounds.nearZ,bounds.farZ)))
  const bumper = pinballBumpers[b.pinball?.target ?? 0]
  const bx = bumper.x-start.x, bz = bumper.z-start.z
  const depth = bx*dx+bz*dz
  const side = bx*dz-bz*dx
  const entry = depth-Math.sqrt(Math.max(0,pinballRadius**2-side**2))
  const hitsBumper = Math.abs(side) <= pinballRadius && depth > .28 && entry <= reach
  const travel = hitsBumper ? Math.min(reach,Math.max(.28,entry)) : reach
  return {start, end:{x:start.x+dx*travel,z:start.z+dz*travel}, hitsBumper}
}
function advanceShield(b: Battle, shield: Shield, dt: number, input: Controls) {
  const {boss,player} = b
  const progress = shield.time / shieldTiming.duration
  shield.time += dt
  b.guarding = Boolean(input.guard) && ['warning','rush','contact'].includes(shield.step)
  if (shield.step === 'warning' || shield.step === 'rush') {
    boss.yaw = Math.atan2(player.x-boss.x,player.z-boss.z)
  }
  if (b.guarding) player.yaw = boss.yaw + Math.PI
  switch (shield.step) {
    case 'warning':
      if (shield.time >= 1.45) shieldStep(b,'rush')
      break
    case 'rush': {
      const gap = distance(boss,player)
      const stride = limit(gap-1.02,0,8.8*dt)
      boss.x += Math.sin(boss.yaw)*stride
      boss.z += Math.cos(boss.yaw)*stride
      if (gap-stride > 1.021) break
      if (b.guarding) {
        shieldStep(b,'contact')
        sound(b,'slam')
      } else {
        shieldStep(b,'reset')
        damage(b)
      }
      break
    }
    case 'contact':
      if (input.guardReleased && progress >= shieldTiming.from && progress <= shieldTiming.to) {
        const pinball = b.pinball!
        pinball.rebound = pinballLine(b)
        if (pinball.rebound.hitsBumper) pinball.ricochets++
        pinball.score = Math.min(2,pinball.score+(pinball.rebound.hitsBumper ? 2 : 1))
        if (pinball.score === 2 && !b.shieldPractice) b.health--
        b.guarding = false
        shieldStep(b,'parry')
        sound(b,'catch')
      } else if (!input.guard || shield.time >= shieldTiming.duration) {
        shieldStep(b,'reset',true)
        b.guarding = false
      } else {
        const {x,z} = player
        player.x += Math.sin(boss.yaw)*1.65*dt
        player.z += Math.cos(boss.yaw)*1.65*dt
        fitPlayerToPlayfield(b)
        boss.x += player.x-x
        boss.z += player.z-z
      }
      break
    case 'reset':
      if (shield.time >= 1.22) {
        shieldStep(b,'warning')
        sound(b,'wind')
      } else if (distance(boss,player) < 3.6) {
        const bounds = bossClearance(b)
        boss.x = limit(boss.x-Math.sin(boss.yaw)*2.8*dt,-bounds.halfX,bounds.halfX)
        boss.z = limit(boss.z-Math.cos(boss.yaw)*2.8*dt,bounds.nearZ,bounds.farZ)
      }
      break
    case 'parry': {
      const pinball = b.pinball!
      const {start,end,hitsBumper} = pinball.rebound!
      const t = Math.min(1,shield.time/.46)
      const bounce = hitsBumper ? .25*limit((shield.time-.46)/.24,0,1) : 0
      const position = t*(2-t)-bounce
      boss.x = start.x+(end.x-start.x)*position
      boss.z = start.z+(end.z-start.z)*position
      if (hitsBumper && shield.time >= .46 && shield.time-dt < .46) sound(b,'slam')
      if (shield.time < .80) break
      if (pinball.score === 2 && !b.shieldPractice) {
        b.moving = false
        enter(b,'trialDone')
        sound(b,'win')
      } else {
        if (pinball.score === 2) pinball.score = 0
        pinball.target = 1-pinball.target
        pinball.rebound = undefined
        shieldStep(b,'reset',true)
      }
      break
    }
  }
}
function advanceWaves(b: Battle, dt: number) {
  for (const wave of b.waves) {
    const before = wave.radius
    wave.radius += 4.65*dt
    const gap = distance(wave,b.player)
    if (!wave.passed && before-.22 <= gap && gap <= wave.radius+.22) {
      if (b.player.height < .29) { wave.passed = true; damage(b) }
    }
    if (wave.radius > gap+.22) wave.passed = true
  }
  b.waves = b.waves.filter(wave => wave.radius < 15)
}
export function advanceOpponent(b: Battle, dt: number, canAttack = true) {
  if (canAttack) advanceEnemy(b,dt)
  if (b.hearts) advanceWaves(b,dt)
}
export function closeStrikeActive(b: Battle) {
  const run=challengeOf(b)
  return (b.phase==='mark' || b.phase==='closing' ||
    b.phase==='chase' && !b.shield && (b.rescued===0 || run?.id==='rom-1' || run?.rom4 && run.beat==='start')) &&
    (b.attack==='windup' || b.attack==='swing')
}
function mark(b: Battle) {
  for (let offset = 0; offset < b.capsules.length; offset++) {
    const index = (b.nextTarget+offset)%b.capsules.length
    if (b.capsules[index].open) continue
    b.target = index
    b.nextTarget = (index+1)%b.capsules.length
    const c = b.capsules[index]
    b.trap = {x:c.x,z:c.z}
    b.pushed = false
    b.counter = false
    b.waves.length = 0
    b.waveApproach = undefined
    b.waveReleased = false
    attack(b,'pursue')
    enter(b,'mark')
    sound(b,'capsule-lure')
    return
  }
}
function closeClaw(b: Battle) {
  if (b.pushed && distance(b.boss,b.trap) <= 1.17 && distance(b.player,b.trap) > 1.15) {
    b.boss.x = b.trap.x
    b.boss.z = b.trap.z
    b.hammer = {x:b.trap.x-.75,z:b.trap.z-.85}
    b.hammerYaw = b.boss.yaw
    b.waves.length = 0
    b.liftStart = b.time
    b.landed = false
    attack(b,'pursue')
    enter(b,'lift')
    sound(b,'catch')
    return
  }
  enter(b,'mark')
  sound(b,'miss')
}
function step(b: Battle, dt: number, input: Controls) {
  const run = challengeOf(b)
  if (!run) b.time += dt
  if(b.bossImpacts.length)b.bossImpacts=b.bossImpacts.filter(impact=>b.time-impact.at<shotSpec.endTime)
  if(b.shipEnd && b.time-b.shipEnd.startedAt>=shipEndDuration)b.shipEnd=undefined
  if (b.returningWeapon&&b.time-b.returningWeapon.startedAt>=.66)b.returningWeapon=undefined
  if (b.hammerRelease && b.time-b.hammerRelease.startedAt>=capsuleHammerRelease.duration) {
    b.hammerRelease=undefined
    sound(b,'hammer-drop')
  }
  b.phaseTime += dt
  b.remaining = Math.max(0,b.remaining-dt)
  if (!run) b.hitFlash = Math.max(0,b.hitFlash-dt)
  b.pawCooldown = Math.max(0,b.pawCooldown-dt)
  b.missed = Math.max(0,b.missed-dt)
  b.swing = Math.max(0,b.swing-2*dt)
  advanceCapsules(b,dt)
  if (b.phase==='won' && b.rom5HeldFinal) {
    if (victoryWalk(b)) {
      b.hasHammer=false
      advanceVictoryFriends(b,dt)
      const walking=b.jumpVelocity===0 && !input.jump
      advancePlayer(b,input,dt,victoryFloor)
      if (walking) {
        b.player.height=victoryFloor(b.player)
        b.jumpVelocity=0
      }
      const ceiling=exitCeiling(b.player)-.94
      if (b.player.height>ceiling) {
        b.player.height=ceiling
        b.jumpVelocity=Math.min(0,b.jumpVelocity)
      }
    }
    return
  }
  if (b.phase === 'lost' || b.phase === 'won') {
    if (b.phase === 'won' && input.use) restartParty(b)
    return
  }
  if (b.hammerTrial && b.phase!=='finalTransit') {
    const trial = b.hammerTrial
    if(trial.entryPending) {
      advancePlayer(b,input,dt)
      if(input.use && distance(b.player,hammerStart)<.65)trial.entryPending=false
      return
    }
    const cut=trial.cutAt!==undefined && b.time-trial.cutAt<.48
    advanceHammerTrial(b,trial,dt,cut?{x:0,z:0,jump:false,use:false}:input)
    if (trial.interrupted && trial.step === 'fall') {
      b.hammerTrial = undefined
      b.landed = false
      if (b.rom5HeldFinal) {
        const from=b.boss.yaw
        const delta=clawFinishYaw-from
        b.rom5ClawTurn={from,angle:Math.atan2(Math.sin(delta),Math.cos(delta))}
      }
      enter(b,'drop',b.rom5HeldFinal ? clawDescentTime : 1.1)
      if (b.rom5HeldFinal) sound(b,'claw-lower')
    }
    return
  }
  if (run) {
    tickChallenge(b,run,input,dt,advancePlayer,advanceOpponent,createBattle)
    b.health = (run.campaign ? bossSegments : 5)-b.rescued
    if (!b.hearts || (run.outcome && !run.wins)) {
      clearChallenge(b); b.waves=[]; enter(b,'lost'); return
    }
    if (run.wins || (run.ranged && run.beat === 'lure')) {
      const summoned=run.rom4?.summonAt??(run.id==='rom-1'?run.ranged?.summonAt:undefined)
      if (summoned!==undefined) {
        const pose=shipAtEnd(b.boss,run.time-summoned)
        if (pose) {
          b.shipEnd={...pose,startedAt:b.time}
          sound(b,'ship-end')
        }
      }
      const model=run.id==='rom-1'||run.id==='bow-eyes'?'bow':run.id==='rom-3'||run.id==='runes'?'staff':undefined
      if(model) {
        const p=b.player,shot=model==='bow'?run.bowShot:run.staffShot
        const heading=shot?run.yaw??p.yaw:p.yaw
        const prefix=model==='bow'?'Bow':'Staff'
        const motion=shot?(shot.moving?'ShootRun':'Shoot'):model==='staff'&&p.height>.075?'Jump':b.moving?'Run':'Idle'
        const age=shot?.age??b.time%(motion==='Run'?.6:motion==='Jump'?.7:2.24)
        b.returningWeapon={model,startedAt:b.time,...weaponReturnOrigin(p,heading,prefix+motion,age)}
      }
      clearChallenge(b); b.health--; b.boss.height=0; mark(b)
    }
    return
  }
  if (b.hammerAction) {
    if (b.phase === 'lift') {
      const t = limit((b.time-b.liftStart)/.96,0,1)
      b.boss.height = liftHeight*t*t*(3-2*t)
    }
    advanceHammerAction(b,dt)
    return
  }
  if (b.phase === 'finishing') {
    if (!b.remaining) { enter(b,'won'); sound(b,'victory') }
    return
  }
  if (b.phase==='romGuide') {
    if (input.use && (b.romGuideRespawn || b.phaseTime>=.36)) {
      const resumed = b.romGuideRespawn
      b.romGuideRespawn = undefined
      enter(b,'weaponDelivery')
      if (resumed) b.phaseTime = weaponDelivery.time
    }
    return
  }
  const revealSoundAt = 63/60
  if (b.phase==='weaponDelivery' && b.phaseTime>=revealSoundAt && b.phaseTime-dt<revealSoundAt) sound(b,'weapon-delivery')
  const waitingOnShield = b.shield?.step === 'contact'
  advancePlayer(b,waitingOnShield ? {...input,x:0,z:0,jump:false} : input,dt)
  const command = input.use && available(b)
  if (command) {
    interact(b,command,input.showRomGuide)
    if (b.phase==='finalTransit') return
  }
  const fighting=b.phase==='chase'
  if(input.dagger && !b.shield && !b.rom5HeldFinal && b.pawCooldown===0 && (fighting||b.phase==='mark'||b.phase==='closing')) {
    const move=b.pawMove as PawMove
    b.pawMove=(b.pawMove+1)%3
    b.pawCooldown=[.43,.35,.42][b.pawMove]
    b.pawRun=b.moving
    const gap=distance(b.player,b.boss)
    if(gap<=pawReach) {
      if(gap>.01)b.player.yaw=Math.atan2(b.boss.x-b.player.x,b.boss.z-b.player.z)
      if(fighting)b.pawHits++
      recordBossDamage(b,{x:b.boss.x,y:1.64+b.boss.height,z:b.boss.z},fighting?100/voidHits:0)
    }
    b.pawStrikes.push({move,running:b.moving,startedAt:b.time,hit:fighting&&gap<=pawReach,
      roots:[{age:0,root:{...b.player}}]})
    if(fighting&&b.pawHits>=voidHits) {
      b.health--
      mark(b)
      return
    }
  }
  switch (b.phase) {
    case 'chase':
      if (b.shield) {
        advanceShield(b,b.shield,dt,input)
        break
      }
      advanceOpponent(b,dt)
      break
    case 'mark': {
      advanceEnemy(b,dt)
      if (!b.hearts) break
      if (!b.pushed) {
        const time = b.phaseTime+1e-8
        const reminder = Math.floor(time/capsuleReminderEvery)
        if(reminder>0 && time-dt<reminder*capsuleReminderEvery) sound(b,'capsule-reminder')
      }
      if (b.pushed && distance(b.boss,b.trap) < 1.05 && distance(b.player,b.trap) > 1.34) {
        enter(b,'closing',.72)
        sound(b,'claw')
      }
      break
    }
    case 'closing':
      if (!b.remaining) closeClaw(b)
      else if (closeStrikeActive(b)) advanceEnemy(b,dt)
      break
    case 'lift': case 'hammer': case 'pickupRom': case 'carryRom': case 'weaponDelivery': {
      const t = limit((b.time-b.liftStart)/.96,0,1)
      b.boss.height = liftHeight*t*t*(3-2*t)
      break
    }
    case 'finalTransit': {
      const t=limit(b.phaseTime/.9,0,1), p=t*t*(3-2*t)
      b.boss.x=b.trap.x+(hammerPoint.x-b.trap.x)*p
      b.boss.z=b.trap.z+(hammerPoint.z-b.trap.z)*p
      if (b.hammerTrial) b.hammerTrial.castTime=b.phaseTime
      if (!b.remaining) {
        b.trap={...hammerPoint}
        enter(b,'chase')
      }
      break
    }
    case 'drop': {
      if (b.rom5HeldFinal) {
        const t=limit(b.phaseTime/clawDescentTime,0,1)
        const ease=t*t*(3-2*t)
        b.boss.height=liftHeight+(bossHoverClearance-liftHeight)*ease
        const turn=b.rom5ClawTurn
        if (turn) b.boss.yaw=turn.from+turn.angle*ease
        if (!b.remaining) {
          b.boss.height=bossHoverClearance
          enter(b,'kneel')
          sound(b,'mark')
        }
        break
      }
      const t = limit((b.phaseTime-.17)/.65,0,1)
      b.boss.height = liftHeight*(1-t*t)
      if (t === 1 && !b.landed) {
        b.landed = true
        sound(b,'boss-fall')
      }
      if (b.remaining > 0) break
      b.target = -1
      b.pushed = false
      if (b.rescued === 5) {
        b.boss.height=0
        enter(b,'kneel')
      } else {
        startCampaignRound(b,createBattle)
      }
      break
    }
  }
}

function restartParty(b: Battle, checkpoint?: RoundCheckpoint, showRomGuide = false) {
  const {playfield,soundId,soundEvents,random} = b
  clearChallenge(b)
  Object.assign(b,createBattle(),{playfield,soundId,soundEvents,random})
  if (!checkpoint) return
  b.roundCheckpoint = checkpoint
  b.rescued = checkpoint.rom
  b.health = bossSegments-checkpoint.rom
  b.capsules = checkpoint.capsules.map(c => ({...c}))
  b.boss = {...checkpoint.boss}
  b.target = checkpoint.target
  b.nextTarget = checkpoint.nextTarget
  b.trap = {...checkpoint.trap}
  b.hammer = {...checkpoint.hammer}
  b.hammerYaw = checkpoint.hammerYaw
  b.liftStart = -.96
  Object.assign(b.player,{x:weaponDelivery.to.x+.85,z:weaponDelivery.to.z})
  fitPlayerToPlayfield(b)
  if (showRomGuide) {
    b.romGuideSeen = true
    b.romGuideRespawn = true
    enter(b,'romGuide')
  } else {
    enter(b,'weaponDelivery')
    b.phaseTime = weaponDelivery.time
  }
}
export let updateBattle = function (b: Battle, dt: number, input: Controls): void {
  b.soundEvents.length=0
  if (input.restart || b.phase === 'lost') {
    restartParty(b,input.restart ? undefined : b.roundCheckpoint,input.showRomGuide)
    return
  }
  if (!Number.isFinite(dt) || dt <= 0) return
  b.warnSingleWaves=input.warnSingleWaves
  const elapsed = Math.min(.25,dt)
  const slices = Math.ceil(elapsed*60)
  const held = {x:input.x,z:input.z,jump:false,use:false,guard:input.guard}
  for (let i=0; i<slices; i++) {
    const slice=elapsed/slices
    const before:CarryKind|undefined=b.hasRom?'rom':b.hasHammer&&!b.hammerAction?'hammer':undefined
    const {x,z}=b.player
    const boss={x:b.boss.x,z:b.boss.z,yaw:b.boss.yaw,height:b.boss.height}
    step(b,slice,i===0 ? input : held)
    if(boss.x!==b.boss.x||boss.z!==b.boss.z||boss.yaw!==b.boss.yaw||boss.height!==b.boss.height)
      fitPlayerToBoss(b,distance({x,z},b.player)<.25?{x,z}:b.player)
    const kind=b.hasRom?'rom':b.hasHammer&&!b.hammerAction?'hammer':undefined
    const travel=kind===before&&b.moving?Math.hypot(b.player.x-x,b.player.z-z):0
    b.carryMotion=kind?advanceCarry(b.carryMotion,kind,travel,slice,b.time):undefined
    if(b.pawStrikes.length){
      b.pawStrikes=b.pawStrikes.filter(strike=>b.time-strike.startedAt<pawPeaks[strike.move]+pawLife[strike.move])
      for(const strike of b.pawStrikes){
        const age=b.time-strike.startedAt
        const peak=pawPeaks[strike.move]
        if(age>strike.roots[strike.roots.length-1].age&&age<peak+.09)
          strike.roots.push({age,root:{...b.player}})
        if(strike.hit&&age>=peak&&!strike.contactBoss){
          strike.contactBoss={...b.boss}
          sound(b,'paw-hit')
        }
      }
    }
    syncMembrane(b)
  }
}



function strikeParkour(b: Battle,trial: HammerTrial) {
  const progress=trial.parkour!
  if (b.time-(progress.swingAt ?? -Infinity)<.48) return
  progress.swingAt = b.time
  progress.swingMoving = b.moving
  sound(b,'dagger-swing')
  if (cutChain(b)) return
  const row = trial.highestRow+1
  if (canStrikeHammer(b) && trial.cutAt===undefined) {
    const target=parkourClawTarget(b)
    b.player.yaw = Math.atan2(target.x-b.player.x,target.z-b.player.z)
    if (progress.chains) {
      const to=clawStrikeStance(b)
      progress.clawStrike={from:{x:b.player.x,z:b.player.z},to}
      progress.swingMoving=false
      b.player.yaw=to.yaw
    }
    trial.cutAt = b.time
  } else if (progress.cuts[row]===undefined) {
    const target=gateCutTarget(b,row)
    if (!target) return
    b.player.yaw = Math.atan2(target.x-b.player.x,target.z-b.player.z)
    progress.cuts[row] = trial.castTime
  }
}
