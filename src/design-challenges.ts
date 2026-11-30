import { closeStrikeActive, contactAt, interruptBossAttack, recordBossDamage, recordBossImpact, sound as cue, waveContact, type Battle, type Controls, type Point } from './battle'
import { shipPosition, shipSummonDuration, shipSummonSounds, shipSummonSpeed } from './ship'
import { bossSegments, bowBarrier, bowShelter, bowShelterSupport, campaignRoundIds, playfieldOf } from './arena'
import { wallFronts } from './wall-fronts.mjs'
import bowRelease from './bow-release.json'
import { shotSpec } from './dragon-breath.mjs'
import weaponAnchors from './staff-dagger-anchors.json'
import { recordMembraneCrossing, stopAtMembrane } from './rom2-membrane'
import { aimDashPlacements, eyeBoltPose, eyeFlash, eyeGlowOffset, lensSurface } from './rom2-laser.mjs'
import {rom1Duel,rom1GroupTargets,rom1TotalTargets} from './rom1-duel'
import {rom4HitsPerShield,shipArrowDamage,shipDropInterval,staffHitsPerRound} from './combat-balance'
import { firstRuneContact,floorContactAt,gatherAt,runeRevealDuration,secondRuneContact,stanceTime } from './rom4-timing.mjs'
import { landingContact,landingSettled,returnSpeed,shieldAirPose,shieldCenterY,shieldCollapseAge,shieldIsUp,
  shieldRadius,shieldRuneImpactAt,shieldRunesOpen,shieldTravel,shieldVolume,type Rom4State } from './rom4-state'

export const challengeGroups = [
  ['Утверждённые', [
    ['bow-eyes','Лучный раунд с клонами','Переживи атаку по полу и сбей по пять мишеней у каждого стрелка.'],
    ['runes','Посох и обвал арены','Запомни две руны, поставь метку и соедини их после обвала.']
  ]],
  ['Твои идеи', [
    ['rom-1','ROM 1 · Лук под обстрелом','Shoot WEB 3000 on the move and stay out of the red markers.'],
    ['rom-3','ROM 3 · Посох и телепорт','Set teleport, lure the boss away, then return to the rune to get two shots.'],
    ['paws','Лапы и контратака','Вымани удар, уклонись и вернись к боссу.'],
    ['dagger','Дуэль с кинжалом','После удара или волны зайди сбоку и ударь вблизи. Три попадания снимают половину здоровья WEB 3000.'],
    ['shield','Щит и пинбол','Спарьируй рывок и отправь босса в отбойник.'],
    ['claw-duel','Погоня, клешня и котопушка','Поймай босса и сбей пять мишеней со стационарной пушки.'],
    ['hammer','Кинжал и летающий молот','Пройди 17 площадок по периметру арены и сбей молот.']
  ]],
  ['Атаки и контратаки', [
    ['bow-round','Лучный раунд · прежняя версия','Открой предыдущую перестрелку для сравнения.'],
    ['shield-store','Щит копит удары','Выдержи два рывка и верни заряд.']
  ]],
  ['Мини-игры', [
    ['kitten','Лови котят и бомбы','Спаси трёх котят и успей вернуть боссу пойманную бомбу.'],
    ['rps','Кошачий мухлёж','Выбери символ и один раз смени его после хода босса.']
  ]]
] as const

const runeWalk=['rune-arena','Руны на арене','WASD — движение · E — сменить подсветку руны рядом.'] as const
type Mode = (typeof challengeGroups)[number][1][number][0] | typeof runeWalk[0]
export type ChallengeId = Exclude<Mode,'shield'|'hammer'>
const entries = [...challengeGroups.flatMap(([,group]) => [...group]),runeWalk]
export function challengeMode(hash: string): Mode | undefined {
  if (hash === '#staff-floor') return 'runes'
  return entries.find(([id]) => hash === '#' + id)?.[0]
}
export function challengeInfo(id: Mode) { return entries.find(([key]) => key === id)! }

type MarkerColor = 'cyan'|'amber'|'hot'|'violet'|'night'
export interface ChallengePiece extends Point {
  runeState?: RuneLight
  runePulse?: number
  id: string
  model: string
  y: number
  yaw: number
  pitch?: number
  roll?: number
  sx?: number
  sy?: number
  sz?: number
  clip?: 'Idle'|'Walk'
  speed?: number
  eyePitch?: number
  label?: string
}
interface SpacePoint extends Point { y: number }
interface Flight extends SpacePoint {
  velocity: SpacePoint; life: number; serial: number
  eyeShot?: {from:SpacePoint;left:SpacePoint;at:number;flank?:SpacePoint;wallVolley?:true}
}
interface Aim { eye: SpacePoint; look: SpacePoint }
interface DuelTarget { center: SpacePoint; radius: number; name: string; owner?: number }
interface BowDuel {
  order: number[]
  readyAt: number
  volleyAt: number
  volley: number
  serial: number
  pending?: { from: SpacePoint; heading: number; spread: boolean; firesAt: number }
  target?: DuelTarget
  arrows: Flight[]
  bolts: Flight[]
  flash?: SpacePoint
}
interface Copy extends Point {height: number; yaw: number; hits: number; quota: number}
type EyeActor = Point & {height: number; yaw: number}
interface EyeRay {owner: number; from: SpacePoint; direction: SpacePoint; range: number}
interface EyeVolley {
  locksAt: number
  firesAt: number
  spread: boolean
  chargeTime?: number
  turns?: number[]
  aim?: SpacePoint
  rays?: EyeRay[]
}
interface EyeRound {pitch: number[]; volley?: EyeVolley; releasedAt?:number; targetOrders?: number[][]}
interface BowRound {
  health: number
  lowered: number
  copies: Copy[]
  mainHits: number
  targetOwner?: number
  melee?: {at: Point; until: number}
  waveFrom?: Point
  waveTried: boolean
  blastCenters?: Point[]
  blastAt: number
  blastHit?: boolean
  wallVolleyFired?: boolean
  groupShot?: {at: number; aim: SpacePoint}
  groupVolleyAt: number
  eyes?: EyeRound
}
interface GroundBurst {
  serial: number
  from: Point
  at: Point
  landsAt: number
}
interface BurstPressure {
  bursts: GroundBurst[]
  nextBurst: number
  serial: number
  squareHalfExtent?: number
}
interface StaffPractice {
  markAt?: Point
  punish?: {start:number;at:number;end:number;hit:boolean}
  rune: number
  anchor?: number
  charges: number
  volley?: {hit: boolean}
  previousPlayer: Point
  lastReturn?: {from: Point; time: number; rune: number}
}
interface RangedRound extends BurstPressure {
  damage: number
  summonAt?: number
  firstShipWave?: boolean
  lastDamage?: {amount: number; head: boolean}
  staff?: StaffPractice
}
interface FrenClaw extends BurstPressure {
  ready: boolean
  retryUntil: number
}
interface CannonShot {from: SpacePoint; velocity: SpacePoint; age: number}
interface CannonTrial {
  caughtAt: Point
  fired: number
  hp: number
  charge: number
  chargeSweep: number
  inReach: boolean
  mounted: boolean
  centerView: boolean
  aim?: SpacePoint
  aimOnTarget?: boolean
  target?: DuelTarget
  trajectory: SpacePoint[]
  projectile?: CannonShot
  greenShot?: {shot: CannonShot; trajectory: SpacePoint[]; until: number}
  flash?: {center: SpacePoint; until: number}
  feedback?: string
}
type ChallengeControls = Controls & {chargeShot?: boolean; releaseShot?: boolean}
interface RuneCycle extends BurstPressure {
  firstPulseAt?:number
  secondLanded?:boolean
  markAt?: Point
  pair?: [number,number]
  anchor?: number
  revealUntil: number
  windup: number
  pressure: number
  progress: 0|1|2|3
  reply: string
  replyUntil: number
  hitAt?: number
}
interface FallingCatch {
  serial: number
  from: Point
  at: Point
  landsAt: number
  bomb: boolean
}
interface KittenCatch {
  nextDrop: number
  serial: number
  previousLane: number
  drops: FallingCatch[]
  escaped: {serial: number; at: Point}[]
  fuseAt?: number
  toss?: {from: SpacePoint; to: Point; start: number; land: number}
  impact?: {at: Point; until: number}
  bombHits: number
  messageUntil: number
  feedback: string
}
type MovePlayer = (b: Battle, input: Controls, dt: number, ground?: (p: Point,height: number) => number) => void
type MoveOpponent = (b: Battle, dt: number, canAttack?: boolean) => void
type CreateBattle = () => Battle

interface DaggerDuel {
  spent: boolean
  waveHearts?: number
  swingUntil: number
  hitUntil: number
}

interface ChallengeRun {
  bowShot?: {age:number;moving:boolean;start:number}
  campaign?: boolean
  staffShot?: {age:number;moving:boolean;start:number}
  rom4?:Rom4State
  id: ChallengeId
  attempt: number
  wins: number
  time: number
  limit: number
  beat: string
  elapsed: number
  cooldown: number
  hits: number
  misses: number
  outcome?: string
  resultTime: number
  message: string
  seed: number
  target: Point
  object: Point
  stage: ChallengePiece[]
  yaw?: number
  view?: Aim
  dagger?: DaggerDuel
  ranged?: RangedRound
  duel?: BowDuel
  bowRound?: BowRound
  frenClaw?: FrenClaw
  cannon?: CannonTrial
  runeCycle?: RuneCycle
  kittens?: KittenCatch
  holding: boolean
  used: boolean
  choice: number
  opponent: number
}
const runs = new WeakMap<Battle,ChallengeRun>()
export const challengeOf = (b: Battle) => runs.get(b)
export const clearChallenge = (b: Battle) => runs.delete(b)
export function snapshotForReview(b: Battle,clone:<T>(value:T)=>T): Battle {
  const snapshot=clone({...b,random:undefined})
  const run=runs.get(b)
  if(run)runs.set(snapshot,clone(run))
  return snapshot
}
const times: Partial<Record<ChallengeId,number>> = {
  rps:48,runes:64,'bow-round':80,'bow-eyes':80,'claw-duel':28,kitten:30,dagger:38,
  'rom-1':45,'rom-3':64
}
const daggerHits = 3
const daggerReach = 1.56
const equipment: Partial<Record<ChallengeId,'shield'|'bow'|'staff'>> = {
  'shield-store':'shield','bow-round':'bow','bow-eyes':'bow',runes:'staff','rom-1':'bow','rom-3':'staff'
}
const symbols = ['Камень','Ножницы','Бумага']
const colors: MarkerColor[] = ['cyan','amber','violet']
const point = (p: Point): Point => ({x:p.x,z:p.z})
const distance = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.z-b.z)
const within = (a: Point,b: Point,r: number) => distance(a,b) <= r
const clamp = (value: number,min: number,max: number) => Math.min(max,Math.max(min,value))
const lerp = (a: Point,b: Point,t: number) => ({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t})
const yaw = (a: Point,b: Point) => Math.atan2(b.x-a.x,b.z-a.z)
const direction = (angle: number) => ({x:Math.sin(angle),z:Math.cos(angle)})
const dot = (a: SpacePoint,b: SpacePoint) => a.x*b.x+a.y*b.y+a.z*b.z
const subtract = (a: SpacePoint,b: SpacePoint): SpacePoint => ({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
const advance = (p: SpacePoint,v: SpacePoint,t: number): SpacePoint => ({x:p.x+v.x*t,y:p.y+v.y*t,z:p.z+v.z*t})
function normalized(v: SpacePoint): SpacePoint {
  const length = Math.hypot(v.x,v.y,v.z) || 1
  return {x:v.x/length,y:v.y/length,z:v.z/length}
}
function ahead(p: Point,angle: number,amount: number): Point {
  const d = direction(angle)
  return {x:p.x+d.x*amount,z:p.z+d.z*amount}
}
function moveToward(p: Point,target: Point,amount: number) {
  Object.assign(p,lerp(p,target,Math.min(1,amount/(distance(p,target) || 1))))
}
function choose(r: ChallengeRun,count: number) {
  r.seed = (Math.imul(1664525,r.seed)+1013904223) >>> 0
  return Math.floor(r.seed / 2**32 * count)
}
function beat(r: ChallengeRun,next: string) { r.beat = next; r.elapsed = 0 }
function finish(b: Battle,r: ChallengeRun,ok: boolean,message: string) {
  if (r.outcome) return
  if (ok) r.wins++
  r.outcome = message
  r.resultTime = 2
  b.attack = 'recover'
  if(b.hearts)cue(b,ok ? 'win' : 'miss')
}
function hurt(b: Battle,r: ChallengeRun,contact:'hurt'|'close-hit'='hurt') {
  if (b.hitFlash > 0 || r.outcome) return
  b.hitFlash = 1.6
  b.hearts--
  cue(b,b.hearts?contact:'defeat')
  if (!b.hearts) finish(b,r,false,'Ash is out of hearts.')
}
function bossMove(b: Battle,target: Point,speed: number,dt: number) {
  b.boss.yaw = yaw(b.boss,target)
  moveToward(b.boss,target,speed*dt)
  b.attack = 'pursue'
}
function put(r: ChallengeRun,id: string,model: string,at: Point,y: number,style: Partial<ChallengePiece> = {}) {
  r.stage.push({id:'trial-'+id+'-'+model,model,...point(at),y,yaw:0,...style})
}
function pad(r: ChallengeRun,id: string,p: Point,color: MarkerColor,width: number,depth = width,label?: string,y = .045) {
  put(r,id,'sample-'+color,p,y,{sx:width,sy:y > .15 ? 1 : .22,sz:depth,label})
}
function beam(r: ChallengeRun,id: string,a: Point,b: Point,color: MarkerColor,y: number,width = .08) {
  put(r,id,'sample-'+color,lerp(a,b,.5),y,{yaw:Math.PI-yaw(a,b),sx:width,sy:.36,sz:distance(a,b)})
}
function kit(b: Battle,r: ChallengeRun) {
  const tool = equipment[r.id]
  if (!tool || r.bowRound && !r.duel) return
  const angle = b.player.yaw
  const hand = ahead(ahead(b.player,angle,.31),angle+Math.PI/2,.25)
  const height = b.player.height+.85
  const style = {yaw:Math.PI-angle}
  if (tool === 'staff') {
    put(r,'staff','sample-violet',hand,height+.36,{...style,sx:.082,sy:5.5,sz:.082})
    const charged = !r.ranged?.staff || r.ranged.staff.charges > 0
    put(r,'staff-tip',charged ? 'sample-cyan' : 'sample-slate',hand,height+.41,{...style,sx:.2,sy:.65,sz:.2})
  }
  if (tool === 'shield') put(r,'shield','sample-amber',hand,height+.25,{...style,sx:.58,sy:3.25,sz:.12})
  if (tool === 'bow') {
    put(r,'bow','sample-amber',hand,height+.27,{...style,sx:.09,sy:3.4,sz:.11,pitch:.22})
    put(r,'bow-string','sample-cyan',ahead(hand,angle,-.11),height+.24,{...style,sx:.028,sy:3.0,sz:.03})
    put(r,'bow-grip','sample-amber',hand,height-.01,{...style,sx:.08,sy:.36,sz:.31})
  }
}

export function startChallenge(b: Battle,id: ChallengeId,createBattle: CreateBattle,attempt = 1,wins = 0,
    seed = Math.floor((b.random??Math.random)()*2**32)) {
  const run: ChallengeRun = {
    id,attempt,wins,seed,time:0,limit:times[id] ?? 17,beat:'start',elapsed:0,cooldown:0,hits:0,misses:0,
    resultTime:0,message:challengeInfo(id)[2],target:{x:0,z:0},object:{x:0,z:.2},
    stage:[],holding:false,used:false,choice:0,opponent:0
  }
  b.capsules = []
  b.phase = 'chase'
  b.hearts = b.health = 5
  b.waves = []
  b.shield = b.pinball = b.hammerTrial = undefined
  b.shieldPractice = b.hasRom = b.hasHammer = b.counter = b.guarding = false
  b.target = -1
  b.jumpVelocity = b.hitFlash = b.swing = 0
  b.moving = false
  b.attack = 'recover'
  Object.assign(b.player,{x:0,z:-4,height:0,yaw:0})
  Object.assign(b.boss,{x:0,z:2.8,height:0,yaw:Math.PI})
  run.opponent = choose(run,3)
  if(id==='rune-arena'){
    run.limit=Infinity
    b.capsules=createBattle().capsules
    Object.assign(b.player,{x:-.95,z:-7.25})
    Object.assign(b.boss,{x:2,z:3})
  }
  if (id === 'rom-1' || id === 'rom-3') {
    const staff = id === 'rom-3'
    const rescued = staff ? 3 : 1
    b.capsules = createBattle().capsules.map((capsule,index) =>
      index < rescued ? {...capsule,open:true,escapeTime:8} : capsule)
    run.ranged = {damage:0,bursts:[],nextBurst:1.25,serial:0}
    startDuel(run,0,0)
    if (staff) {
      Object.assign(b.player,runeSpots[1])
      Object.assign(b.boss,{x:b.player.x,z:b.player.z+2.4})
      run.ranged.staff = {rune:1,charges:0,previousPlayer:point(b.player)}
    }
  }
  if (id === 'dagger') {
    run.dagger = {spent:false,swingUntil:0,hitUntil:0}
    b.player.z = -2.6
    b.boss.z = 1.5
  }
  if (id === 'dagger' || id === 'rom-1') {
    interruptBossAttack(b)
    b.waveCooldown = 3.5
  }
  if (id === 'bow-round' || id === 'bow-eyes') {
    run.bowRound = {health:100,lowered:0,copies:[],mainHits:0,waveTried:false,blastAt:0,groupVolleyAt:0,
      eyes:id === 'bow-eyes' ? {pitch:[]} : undefined}
    b.capsules = [{x:-4.4,z:-.9},{x:4.4,z:-.9},{x:-4.8,z:3.6},{x:4.8,z:3.6}].map(home =>
      ({...home,home,open:false,escapeTime:0}))
  }
  if (id === 'claw-duel') {
    b.boss.z = -.9
    run.object = {x:-4.55,z:1.4}
    run.frenClaw = {bursts:[],nextBurst:.77,serial:0,ready:false,retryUntil:0}
  }
  if (id === 'kitten') {
    run.kittens = {nextDrop:.38,serial:0,previousLane:-1,drops:[],escaped:[],bombHits:0,messageUntil:0,feedback:''}
  }
  if (id === 'runes') {
    run.runeCycle = {bursts:[],nextBurst:.86,serial:0,revealUntil:0,windup:0,pressure:1.35,
      progress:0,reply:'',replyUntil:0}
  }
  runs.set(b,run)
  return run
}

export function startCampaignRound(b: Battle, create: CreateBattle) {
  const saved = {capsules:b.capsules,hearts:b.hearts,health:bossSegments-b.rescued}
  const player={...b.player}, boss={...b.boss}
  const run=startChallenge(b,campaignRoundIds[b.rescued-1],create)
  Object.assign(b,saved)
  Object.assign(b.player,player)
  Object.assign(b.boss,boss,{height:0,yaw:yaw(boss,player)})
  run.limit=Infinity
  run.campaign=true
  if (run.id==='bow-eyes') {
    startDuel(run,0,0)
    beat(run,'enter')
    run.message='Shoot two targets on the boss and jump onto the platform.'
  }
  if (run.id==='rom-1') {
    run.ranged!.squareHalfExtent=.84
    run.ranged!.nextBurst=Infinity
    run.ranged!.firstShipWave=false
  }
  if (run.ranged?.staff) {
    const staff=run.ranged.staff
    staff.rune=runeSpots.reduce((best,p,i)=>distance(p,b.player)<distance(runeSpots[best],b.player)?i:best,0)
    staff.previousPlayer=point(b.player)
  }
  if(run.id==='runes'){
    const cycle=run.runeCycle!
    cycle.squareHalfExtent=.84
    cycle.nextBurst=run.time+shipSummonDuration
    b.waveCooldown=rom4WaveDelay
    run.rom4={hits:0,summonAt:run.time}
    startDuel(run,0,0)
    beat(run,'start')
    run.message='The boss is summoning the ship.'
  }
  return run
}
function startDuel(run: ChallengeRun,readyDelay: number,volleyDelay: number) {
  const remaining = [1,2,3,4]
  const order = [0]
  while (remaining.length) order.push(remaining.splice(choose(run,remaining.length),1)[0])
  run.duel = {order,readyAt:run.time+readyDelay,volleyAt:run.time+volleyDelay,volley:0,serial:0,arrows:[],bolts:[]}
}

function closeCombat(b: Battle,r: ChallengeRun,input: Controls,dt: number) {
  if (r.beat === 'start') {
    r.message = 'Подпусти босса и выйди из подсвеченного удара.'
    bossMove(b,b.player,2.65,dt)
    if (within(b.boss,b.player,2.05)) {
      r.target = point(b.player)
      beat(r,'wind')
      b.attack = 'windup'
      cue(b,'wind')
    }
  } else if (r.beat === 'wind') {
    pad(r,'impact',r.target,'hot',2.12,2.12,'УДАР')
    r.message = 'Выходи из красной зоны.'
    if (r.elapsed < .78) return
    if (within(b.player,r.target,1.14) && b.player.height < .42) hurt(b,r)
    beat(r,'open')
    b.attack = 'recover'
    cue(b,'slam')
  } else if (r.beat === 'open') {
    r.message = 'Босс открыт. Подойди и ударь ЛКМ.'
    if (input.dagger && within(b.player,b.boss,1.85)) finish(b,r,true,'Контратака! Новый заход.')
    else if (r.elapsed > 2.42) beat(r,'rest')
  } else if (r.elapsed > .65) beat(r,'start')
}

function daggerDuel(b: Battle,r: ChallengeRun,input: Controls,dt: number,moveOpponent: MoveOpponent) {
  const fight = r.dagger!
  const {boss,player} = b
  if (within(boss,player,.86)) {
    const out = distance(boss,player) > .001 ? yaw(boss,player) : player.yaw+Math.PI
    Object.assign(player,ahead(boss,out,.86))
  }
  const attack = b.attack
  const hearts = b.hearts
  moveOpponent(b,dt)
  if (!b.hearts) { finish(b,r,false,'Сердца закончились. Новый заход.'); return }
  if (b.attack !== attack && (b.attack === 'windup' || b.attack === 'wave')) fight.spent = false
  if (attack === 'wave' && b.attack === 'recover') fight.waveHearts = hearts
  const wave = b.waves[b.waves.length-1]
  const opening = !fight.spent && (b.attack === 'swing' && b.counter ||
    b.attack === 'recover' && fight.waveHearts === b.hearts && wave?.passed)
  const flank = Math.cos(yaw(boss,player)-boss.yaw) <= .55
  const inReach = within(boss,player,daggerReach) && player.height < .9
  if (input.dagger && r.cooldown <= 0) {
    r.cooldown = .32
    fight.swingUntil = r.time+.19
    if (inReach) player.yaw = yaw(player,boss)
    if (opening && flank && inReach) {
      fight.spent = true
      fight.hitUntil = r.time+.24
      r.hits++
      b.health = 5-2.5*r.hits/daggerHits
      cue(b,'break')
      if (r.hits === daggerHits) finish(b,r,true,'50% снято. WEB 3000 готов перейти к последней атаке.')
    } else if (hearts === b.hearts) cue(b,'miss')
  }
  if (r.time < fight.hitUntil) {
    const at = ahead(boss,yaw(boss,player),.56)
    put(r,'dagger-hit','sample-amber',at,.97,{yaw:Math.PI-yaw(player,boss),sx:.39,sy:.28,sz:.10,roll:.57})
  }
  r.message = b.attack === 'windup' ? 'Выйди из круга удара и зайди сбоку.' :
    b.attack === 'wave' ? 'Перепрыгни волну и держись рядом.' :
    opening && !fight.spent ? flank && inReach ? 'ЛКМ — удар кинжалом!' : 'Подойди к голубой отметке сбоку.' :
    'Держись рядом. Лови паузу после атаки.'
  if (opening && !fight.spent) {
    for (const side of [-1,1]) {
      const at = ahead(boss,boss.yaw+side*1.82,1.03)
      put(r,'dagger-flank-'+side,'sample-cyan',at,.055,{yaw:Math.PI-yaw(at,boss),sx:.25,sy:.27,sz:.52})
    }
  }
  if (b.attack === 'wave') {
    const size = .84+.17*Math.sin(b.attackTime*16)
    put(r,'dagger-wave-warning','wave',boss,.054,{sx:size,sy:size,sz:size})
  }
  const angle = player.yaw
  const swing = Math.max(0,(fight.swingUntil-r.time)/.19)
  const hand = ahead(ahead(player,angle,.30),angle+Math.PI/2,.24)
  const slashAngle = angle-swing*1.35
  const orient = {yaw:Math.PI-slashAngle,roll:.14}
  put(r,'dagger-grip','sample-slate',hand,player.height+.75,{...orient,sx:.102,sy:.35,sz:.14})
  put(r,'dagger-blade','sample-cyan',ahead(hand,slashAngle,.212),player.height+.75,{...orient,sx:.075,sy:.21,sz:.30})
}

// Front offsets are measured against the boss at its arena scale and idle pose.
export const bowTargets = [
  {name:'Chest',side:0,y:1.66,front:.35,radius:.32},
  {name:'Head',side:0,y:2.15,front:.32,radius:.27},
  {name:'Left elbow',side:.53,y:1.45,front:.23,radius:.26},
  {name:'Right elbow',side:-.49,y:1.45,front:.23,radius:.26},
  {name:'Knee',side:.24,y:.72,front:.36,radius:.28}
]

export function duelTarget(actor: Point & {yaw: number;height: number},index: number,owner?: number): DuelTarget {
  const {name,side,y,front,radius} = bowTargets[index]
  const horizontal = ahead(ahead(actor,actor.yaw,front),actor.yaw+Math.PI/2,side)
  return {name,radius,center:{...horizontal,y:actor.height+y},owner}
}

function spawnFlight(duel: BowDuel,from: SpacePoint,heading: SpacePoint,speed: number,life: number): Flight {
  const v = normalized(heading)
  return {...from,velocity:{x:v.x*speed,y:v.y*speed,z:v.z*speed},life,serial:++duel.serial}
}

function flightHits(from: SpacePoint,to: SpacePoint,target: DuelTarget) {
  const delta = subtract(to,from)
  const t = clamp(dot(subtract(target.center,from),delta)/(dot(delta,delta) || 1),0,1)
  const miss = subtract(target.center,advance(from,delta,t))
  return dot(miss,miss) <= target.radius**2
}

function sightPoint(view: Aim | undefined, from: SpacePoint, heading: number, target: SpacePoint) {
  const eye = view?.eye ?? from
  const forward = normalized(view ? subtract(view.look,eye) : {...direction(heading),y:0})
  const depth = dot(subtract(target,eye),forward)
  return advance(eye,forward,depth > .8 ? depth : 14)
}

export function rangedBody(actor: Point): DuelTarget {
  return {center:{x:actor.x,z:actor.z,y:1.28},radius:.83,name:'WEB 3000'}
}
export function rangedDamage(staff: boolean,headHit: boolean) { return staff ? 25 : headHit ? 34 : 20 }
export function aimedFlight(duel: BowDuel,player: Point & {height:number},heading:number,view:Aim|undefined,target:SpacePoint,staff:boolean) {
  const hand = ahead(ahead(player,heading,.37),heading+Math.PI/2,.23)
  const from = {...hand,y:player.height+.83}
  const aim = sightPoint(view,from,heading,target)
  return spawnFlight(duel,from,subtract(aim,from),staff ? 10 : 13,28/(staff ? 10 : 13))
}
export function stepDuelFlight(arrow:Flight,dt:number,body?:DuelTarget,head?:DuelTarget) {
  const next = advance(arrow,arrow.velocity,dt)
  const target = body && (head && flightHits(arrow,next,head) ? head : flightHits(arrow,next,body) ? body : undefined)
  Object.assign(arrow,next)
  arrow.life -= dt
  return target
}

function duelArrows(b: Battle,r: ChallengeRun,duel: BowDuel,input: Controls,dt: number,hit: (target: DuelTarget) => void,
    {staff = false,head}: {staff?: boolean;head?: DuelTarget} = {}) {
  const fitted = !staff && (r.id==='rom-1'||r.id==='bow-eyes')
  const staffFitted=staff && (r.id==='rom-3'||!!r.rom4)
  let fired = input.dagger && r.cooldown <= 0
  if (fitted) {
    fired=false
    const shot=r.bowShot
    if(shot) {
      const release=bowRelease.releases[shot.moving?'BowShootRun':'BowShoot']
      const previous=shot.age
      shot.age+=dt*bowTimeScale(r)
      fired=previous<release.seconds&&shot.age>=release.seconds
      if(fired) {
        const heading=r.yaw??b.player.yaw
        const [x,y,z]=release.tail
        const h=ahead(ahead(b.player,heading,z),heading+Math.PI/2,-x)
        const from={...h,y:b.player.height+y}
        const aim=sightPoint(r.view,from,heading,duel.target?.center??{...b.boss,y:1.6})
        const flight=spawnFlight(duel,from,subtract(aim,from),bowRelease.speed,bowRelease.range/bowRelease.speed)
        duel.arrows.push(flight)
        if(r.id==='bow-eyes'&&r.campaign){
          const tip=advance(from,normalized(flight.velocity),shotSpec.length)
          recordMembraneCrossing(b,from,tip,0)
        }
      }
      if(shot.age>=.70)r.bowShot=undefined
    }
    if(!shot && input.dagger)r.bowShot={age:0,moving:b.moving,start:r.time}
  }
  if (staffFitted) {
    fired=false
    const shot=r.staffShot
    if (shot) {
      const {seconds,anchor}=weaponAnchors.staff.events[shot.moving?'StaffShootRun':'StaffShoot']
      const previous=shot.age
      shot.age+=dt
      fired=previous<seconds&&shot.age>=seconds
      if(fired) {
        const heading=r.yaw??b.player.yaw
        const [x,y,z]=anchor
        const from={...ahead(ahead(b.player,heading,z),heading+Math.PI/2,-x),y:b.player.height+y}
        const aim=sightPoint(r.view,from,heading,duel.target?.center??{...b.boss,y:1.28})
        const {speed,range}=weaponAnchors.staff.projectile
        duel.arrows.push(spawnFlight(duel,from,subtract(aim,from),speed,range/speed))
      }
      if(shot.age>=.48)r.staffShot=undefined
    }
    if(!shot && input.dagger)r.staffShot={age:0,moving:b.moving,start:r.time}
  }
  if (fired) {
    if(!fitted&&!staffFitted){
      const heading = r.yaw ?? b.player.yaw
      duel.arrows.push(aimedFlight(duel,b.player,heading,r.view,duel.target?.center ?? {...b.boss,y:1.6},staff))
      r.cooldown = staff ? .45 : .28
    }
    cue(b,staff ? 'staff-shot' : 'bow-release')
  }
  duel.arrows = duel.arrows.filter(arrow => {
    const v=arrow.velocity
    const heading=normalized(v)
    const tip=fitted?advance(arrow,heading,shotSpec.length):arrow
    const tail=advance(arrow,v,dt),tipNext=advance(tip,v,dt)
    if(fitted&&r.id==='bow-eyes'&&r.campaign)recordMembraneCrossing(b,tip,tipNext,dt)
    const target=duel.target && head&&flightHits(tip,tipNext,head)?head:
      duel.target&&flightHits(tip,tipNext,duel.target)?duel.target:undefined
    Object.assign(arrow,tail)
    arrow.life-=dt
    if (target) {
      const previousHealth=r.bowRound?.health??(r.ranged?100-r.ranged.damage:undefined)
      const owner=target.owner??0
      const actor=owner?r.bowRound?.copies[owner-1]:b.boss
      const pose=actor&&{...actor}
      const previousDamage=b.damageNotice
      duel.flash = target.center
      duel.target = undefined
      duel.readyAt = r.time+.46
      const deflected=r.rom4&&shieldIsUp(r)
      hit(target)
      if(deflected&&r.rom4){
        const from=arrowContact(tip,tipNext,heading,target)
        const normal=normalized(subtract(from,target.center))
        r.rom4.impact={at:r.time,normal,from,direction:normalized(advance(heading,normal,-2*dot(heading,normal)))}
      }
      const currentHealth=r.bowRound?.health??(r.ranged?100-r.ranged.damage:undefined)
      if(previousHealth!==undefined&&currentHealth!==undefined&&previousHealth>currentHealth) {
        const amount=isRom1Duel(r)?Math.round(previousHealth)-Math.round(currentHealth):Math.round(previousHealth-currentHealth)
        recordBossDamage(b,target.center,amount,owner)
      }
      if(pose&&(fitted||staffFitted&&!deflected&&b.damageNotice!==previousDamage&&(b.damageNotice?.amount??0)>0)) {
        recordBossImpact(b,fitted?'arrow':'staff',pose,arrowContact(tip,tipNext,heading,target),heading,owner)
        cue(b,fitted?(target===head?'arrow-head':'arrow-body'):'staff-hit')
      }
      return false
    }
    if(fitted&&(!duel.target||!flightHits(tip,advance(tip,heading,28),duel.target))) {
      const fighters=[b.boss,...(r.bowRound?.copies??[])]
      for(const [owner,actor] of fighters.entries()){
        const copy=r.bowRound?.copies[owner-1]
        if(copy&&copy.hits>=copy.quota&&!isRom1Duel(r))continue
        const body=rangedBody(actor),head=duelTarget(actor,1)
        const surface=flightHits(tip,tipNext,head)?head:flightHits(tip,tipNext,body)?body:undefined
        if(!surface)continue
        recordBossImpact(b,'arrow',actor,arrowContact(tip,tipNext,heading,surface),heading,owner)
        cue(b,surface===head?'arrow-head':'arrow-body')
        return false
      }
    }
    const model=r.campaign?(staff?'paw-bolt':'arrow'):(staff?'sample-cyan':'sample-amber')
    put(r,'duel-arrow-'+arrow.serial,model,arrow,arrow.y,{
      yaw:Math.PI-Math.atan2(v.x,v.z),pitch:-Math.atan2(v.y,Math.hypot(v.x,v.z)),
      sx:staff ? .20 : .045,sy:staff ? .88 : .26,sz:staff ? .56 : .44
    })
    return arrow.life > 0 && arrow.y > -.1
  })
  return fired
}

function arrowContact(tip:SpacePoint,next:SpacePoint,heading:SpacePoint,target:DuelTarget) {
  const offset=subtract(target.center,tip)
  const along=dot(offset,heading)
  const entry=along-Math.sqrt(Math.max(0,target.radius**2-dot(offset,offset)+along**2))
  return advance(tip,heading,clamp(entry,0,dot(subtract(next,tip),heading)))
}

export function bowFlights(b:Battle) {
  const run=challengeOf(b)
  if(run?.id==='rom-1'||run?.id==='bow-eyes')return run.duel?.arrows??[]
  return []
}

function duelVolley(b: Battle,r: ChallengeRun,duel: BowDuel,dt: number) {
  if (!duel.pending && r.time >= duel.volleyAt) {
    const heading = yaw(b.boss,b.player)
    const spread = r.hits >= 2 && duel.volley%2 === 0
    const from = {...ahead(b.boss,heading,Math.min(.72,distance(b.boss,b.player)*.4)),y:spread ? .48 : .82}
    duel.pending = {from,heading,spread,firesAt:r.time+.57}
    cue(b,'wind')
  }
  const warning = duel.pending
  if (warning) {
    pad(r,'duel-wind',warning.from,'hot',.52,.52,undefined,1.28)
    const angles = warning.spread ? [-.23,0,.23] : [0]
    angles.forEach((angle,i) =>
      beam(r,'duel-warning-'+i,warning.from,ahead(warning.from,warning.heading+angle,10),'hot',.052,.15))
    if (r.time >= warning.firesAt) {
      for (const angle of angles) {
        const velocity = {...direction(warning.heading+angle),y:0}
        duel.bolts.push(spawnFlight(duel,warning.from,velocity,warning.spread ? 5.5 : 6.8,2.5))
      }
      duel.volley++
      duel.pending = undefined
      duel.volleyAt = r.time+(r.hits < 2 ? 1.34 : .94)
      cue(b,'wave')
    }
  }
  flyBolts(b,r,duel,dt)
}

function flyBolts(b: Battle,r: ChallengeRun,duel: BowDuel,dt: number) {
  duel.bolts = duel.bolts.filter(bolt => {
    const next = advance(bolt,bolt.velocity,dt)
    const p = b.player
    const y = clamp(next.y,p.height+.2,p.height+.95)
    if (flightHits(bolt,next,{center:{x:p.x,z:p.z,y},radius:.49,name:''})) {
      hurt(b,r)
      return false
    }
    Object.assign(bolt,next)
    bolt.life -= dt
    pad(r,'duel-bolt-'+bolt.serial,bolt,'hot',.37,.37,undefined,bolt.y+.16)
    return bolt.life > 0 && Math.abs(bolt.x)<9.4 && Math.abs(bolt.z)<8
  })
}

function faceBowPlayer(actor: Point & {yaw: number},player: Point,dt: number) {
  const heading = yaw(actor,player)
  const angle = Math.atan2(Math.sin(heading-actor.yaw),Math.cos(heading-actor.yaw))
  actor.yaw += clamp(angle,-1.9*dt,1.9*dt)
}

const eyeScale = .8
// Lens surfaces and head pivot measured on boss.glb in the first frame of Idle, in model coordinates.
const eyePivotY = 2.5216643
const eyePivotZ = -.0022146

export function bossLens(actor: EyeActor,pitch: number,lens: number): SpacePoint {
  const local = lensSurface[lens]
  const dy = local.y-eyePivotY, dz = local.z-eyePivotZ
  const y = eyePivotY + dy*Math.cos(pitch)-dz*Math.sin(pitch)
  const front = eyePivotZ + dy*Math.sin(pitch)+dz*Math.cos(pitch)
  const at = ahead(ahead(actor,actor.yaw,front*eyeScale),actor.yaw+Math.PI/2,-local.x*eyeScale)
  return {...at,y:actor.height+y*eyeScale}
}

export function eyeShooters(b: Battle,round: BowRound) {
  const main = round.mainHits<5 ? [{actor:b.boss,owner:0}] : []
  return [...main,...round.copies.flatMap((actor,index) =>
    isRom1Duel(challengeOf(b))||actor.hits<actor.quota ? [{actor,owner:index+1}] : [])]
}

function eyeVolleyTurns(r: ChallengeRun,shooters: ReturnType<typeof eyeShooters>) {
  const turns: number[] = []
  const center = choose(r,shooters.length), side = choose(r,2) ? 1 : -1
  const offsets = [0,side*.25,-side*.25]
  shooters.forEach(({owner},index) => { turns[owner] = offsets[(index-center+shooters.length)%shooters.length] })
  return turns
}

function showEyeGlow(r:ChallengeRun,owner:number,at:SpacePoint,lens:number,heading:number,power:number) {
  const size=.62+.58*power
  put(r,`eye-glow-${owner}-${lens}`,'rom2-eye-glow',ahead(at,heading,eyeGlowOffset),at.y,
    {sx:size,sy:size,sz:size})
}

function showEyeBolt(r: ChallengeRun,bolt: Flight) {
  const pose=eyeBoltPose(bolt)
  if(pose)put(r,'eye-bolt-'+bolt.serial,'rom2-eye-bolt',pose,pose.y,pose)
}

function showEyeAim(r:ChallengeRun,id:number,ray:EyeRay,shelter?:typeof bowShelter) {
  for(const [index,{model,...pose}] of aimDashPlacements(ray,shelter).entries())
    put(r,`eye-warning-${id}-${index}`,model,pose,pose.y,pose)
}

function advanceEyeBolts(b: Battle,r: ChallengeRun,duel: BowDuel,dt: number) {
  duel.bolts = duel.bolts.filter(bolt => {
    const next = advance(bolt,bolt.velocity,dt)
    const p = b.player
    if ([.39,.75].some(height => flightHits(bolt,next,{center:{x:p.x,z:p.z,y:p.height+height},radius:.36,name:''}))) {
      if(bolt.eyeShot?.wallVolley)wallHit(b,r,'laser')
      else hurt(b,r)
      return false
    }
    const field = isRom1Duel(r)?playfieldOf(b):b.playfield
    if (bolt.life <= dt || next.y < .035 || Math.abs(next.x) > (field?.halfX ?? 9.2) ||
        next.z < (field?.nearZ ?? -7.93) || next.z > (field?.farZ ?? 7.93)) return false
    Object.assign(bolt,next)
    bolt.life -= dt
    showEyeBolt(r,bolt)
    return true
  })
}

function updateEyeVolley(b: Battle,r: ChallengeRun,round: BowRound,dt: number) {
  const eyes = round.eyes!, duel = r.duel!
  const campaignLaser = isRom1Duel(r)
  const rate = eyeRate(r), chargeTime=rom1Duel.eyeCharge/rate
  const group = r.beat === 'stations' || r.beat === 'copy-volley'
  const shooting = group || r.beat === 'first-volley'
  const shooters = eyeShooters(b,round)
  const player = {x:b.player.x,z:b.player.z,y:b.player.height+.60}
  if (shooting) {
    advanceEyeBolts(b,r,duel,dt)
    if (r.outcome) return
    const nextAt = group ? round.groupVolleyAt : duel.volleyAt
    if (!eyes.volley && r.time >= nextAt) {
      // Use the scheduled start for repeats so rounding the charge start to a tick does not shift the release.
      const startsAt = campaignLaser && eyes.releasedAt !== undefined ? Math.max(nextAt,r.time-dt) : r.time
      eyes.volley = {locksAt:startsAt+.36/rate,firesAt:startsAt+chargeTime,chargeTime,
        spread:!group&&r.hits>=(campaignLaser?1:2)&&duel.volley%2===0,
        turns:group ? eyeVolleyTurns(r,shooters) : undefined}
      cue(b,'eyes-charge')
    }
  }

  const volley = eyes.volley
  if (!volley?.aim) {
    const locking = volley && r.time >= volley.locksAt
    for (const {actor,owner} of shooters) {
      const turn = volley?.turns?.[owner] ?? 0
      const tracking = turn ? ahead(actor,yaw(actor,player)+turn,distance(actor,player)) : player
      if (locking) actor.yaw = yaw(actor,tracking)
      else faceBowPlayer(actor,tracking,dt*1.9*rate)
      const lens = bossLens(actor,0,1)
      const down = clamp(Math.atan2(lens.y-player.y,distance(lens,tracking)),-.24,.72)
      const current = eyes.pitch[owner] ?? down
      eyes.pitch[owner] = locking ? down : current+clamp(down-current,-3.4*dt,3.4*dt)
    }
    if (locking) {
      volley.aim = player
      volley.rays = shooters.flatMap(({actor,owner}) => {
        const from = bossLens(actor,eyes.pitch[owner],1)
        const turn = volley.turns?.[owner] ?? 0
        const lane = turn ? {...ahead(actor,actor.yaw,distance(actor,player)),y:player.y} : player
        const delta = subtract(lane,from)
        const toward = normalized(delta)
        const heading = yaw(from,lane), horizontal = Math.hypot(toward.x,toward.z)
        const range = Math.hypot(delta.x,delta.y,delta.z)
        return (volley.spread ? [-.32,0,.32] : [0]).map(angle => {
          const side = direction(heading+angle)
          return {owner,from,range,direction:{x:side.x*horizontal,y:toward.y,z:side.z*horizontal}}
        })
      })
      cue(b,'eyes-lock')
    }
  }
  if (!volley) {
    const flash=eyeFlash(r.time,eyes.releasedAt)
    if(flash>0)for(const {actor,owner} of shooters)for(let lens=0;lens<2;lens++)
      showEyeGlow(r,owner,bossLens(actor,eyes.pitch[owner]??0,lens),lens,actor.yaw,flash)
    return
  }

  const firing = r.time + (campaignLaser ? 1e-8 : 0) >= volley.firesAt
  const active = new Set(shooters.map(shooter => shooter.owner))
  for (const {actor,owner} of shooters) for (let lens=0;lens<2;lens++) {
    const at = bossLens(actor,eyes.pitch[owner],lens)
    showEyeGlow(r,owner,at,lens,actor.yaw,firing?1:clamp(1-(volley.firesAt-r.time)/chargeTime,0,1))
  }
  if (volley.rays && volley.aim) {
    for (const [index,ray] of volley.rays.entries()) {
      if (!active.has(ray.owner)) continue
      if(!firing)showEyeAim(r,index,ray)
      if (firing) {
        const speed = (group ? 6.85 : volley.spread ? 5.5 : 6.8)*rate
        const bolt = spawnFlight(duel,ray.from,ray.direction,speed,2.65/rate)
        const actor=shooters.find(shooter=>shooter.owner===ray.owner)!.actor
        const left=bossLens(actor,eyes.pitch[ray.owner],0)
        bolt.eyeShot={from:ray.from,left,at:r.time}
        if(volley.spread&&index!==1){
          const end=advance(ray.from,ray.direction,ray.range)
          bolt.eyeShot.flank=Math.hypot(end.x-left.x,end.y-left.y,end.z-left.z)<ray.range?left:ray.from
        }
        duel.bolts.push(bolt)
        showEyeBolt(r,bolt)
      }
    }
    const at = volley.aim
    pad(r,'eye-lock',at,'hot',.63,.63,undefined,Math.max(.09,at.y-.53))
  }
  if (firing) {
    eyes.releasedAt = r.time
    eyes.volley = undefined
    const recovery = campaignLaser ? rom1Duel.laserVolleyInterval-chargeTime
      : (group ? 1.24 : r.hits < 2 ? 1.34 : .94)/rate
    if (group) round.groupVolleyAt = r.time+recovery
    else {
      duel.volley++
      duel.volleyAt = r.time+recovery
    }
    cue(b,'eyes-shot')
  }
}

function bowDuel(b: Battle,r: ChallengeRun,input: Controls,dt: number,onHit: () => void) {
  const duel = r.duel!
  const eyes = r.bowRound?.eyes
  if (!eyes) faceBowPlayer(b.boss,b.player,dt)
  if (r.time < duel.readyAt && duel.flash && !r.campaign) pad(r,'duel-hit',duel.flash,'amber',.25,.25,undefined,duel.flash.y+.08)
  duel.target = r.time >= duel.readyAt ? duelTarget(b.boss,duel.order[r.hits]) : undefined
  const startingBeat = r.beat
  duelArrows(b,r,duel,input,dt,() => {
    r.hits++
    onHit()
  })
  if (!eyes && !r.outcome && r.beat === startingBeat) duelVolley(b,r,duel,dt)
  const target = duel.target
  if (target) pad(r,'duel-center',target.center,'cyan',.13,.13,undefined,target.center.y+.045)
  const progress = 'Targets '+r.hits+'/'+(r.campaign?rom1Duel.soloTargets:5)
  r.message = r.campaign ?
    progress+'. '+(target ? target.name+' · LMB to shoot.' : 'Wait for the next target.')+' Dodge the lasers.' :
    progress+' · '+(target?.name ?? 'next target')+'. Aim and click LMB. Dodge the volley.'
}

const bowStand = {x:0,z:2.8}
const isRom1Duel = (r: ChallengeRun|undefined) => r?.campaign&&r.id==='bow-eyes'
const eyeRate = (r: ChallengeRun) => isRom1Duel(r) ? rom1Duel.laserRate : 1
export const rom1WallContact = () => waveContact/rom1Duel.hammerCastRate
const rom4WaveDelay=1.35
const bowConsole = {x:0,z:-3.08}
const volleyPlatform = {x:0,z:-2.85}
const volleyPlatformHeight = .62
const floorBlastTime = .84
export const wallWave = {spacing:.29,count:3,speed:10,incomingSpeed:8.8,startRadius:.4125,halfCrest:.48} as const
// Vertices 37 and 120 of the eyewear, sampled at the end of RingTap's grip recovery at scale 0.8.
const gripLenses = [[-.1671627664,2.0148290365,.2776758125],[-.0053173616,2.0100875060,.2845417253]] as const
export function wallLens(actor:EyeActor,index:number):SpacePoint {
  const [x,y,z]=gripLenses[index]
  return {...ahead(ahead(actor,actor.yaw,z),actor.yaw+Math.PI/2,-x),y:actor.height+y}
}
function wallSmooth(t:number,start:number,end:number) {
  const u=clamp((t-start)/(end-start),0,1)
  return u*u*(3-2*u)
}
export function wallApproachWarning(b:Battle) {
  const r=challengeOf(b)
  return r?.campaign&&r.beat==='clone-cast'?wallSmooth(r.elapsed,0,.20):0
}
export function bowTimeScale(r: ChallengeRun) { return r.campaign && r.id==='bow-eyes' ? 2 : 1 }
function shelter(r: ChallengeRun) {
  return r.campaign ? bowShelter : {...volleyPlatform,y:volleyPlatformHeight,halfX:1.57,halfZ:1.24}
}
function onShelter(p: Point,r: ChallengeRun) {
  const at=shelter(r)
  return Math.abs(p.x-at.x)<=at.halfX && Math.abs(p.z-at.z)<=at.halfZ
}
function hasVolleyPlatform(r: ChallengeRun) {
  if(isRom1Duel(r)&&(r.beat==='clone-cast'||r.beat==='stations'))return true
  return r.beat === 'stations' || r.beat === 'copy-volley' && (!r.bowRound?.eyes || r.elapsed < floorBlastTime)
}
function onVolleyPlatform(b:Battle,r:ChallengeRun) {
  const p=b.player
  return hasVolleyPlatform(r)&&onShelter(p,r)&&b.jumpVelocity===0&&Math.abs(p.height-bowShelter.y)<1e-5
}
function drawVolleyPlatform(b: Battle,r: ChallengeRun) {
  const at=shelter(r)
  if(r.campaign) {
    const attack=wallAttackOf(b)
    const cracked=r.beat==='copy-volley'||!!attack&&attack.age>=attack.crackedAt
    put(r,'volley-platform',cracked?'rom2-glass-cracked':'rom2-glass',at,at.y)
    return
  }
  put(r,'volley-platform','platform-active',at,at.y,{
    sx:3.14,sy:1.35,sz:2.48,label:r.beat==='stations' ? 'JUMP HERE · SPACE' : undefined
  })
}
export function wallAttackOf(b: Battle) {
  const r=challengeOf(b),round=r?.bowRound
  if(!r?.campaign||!round||r.beat!=='stations')return
  const field=playfieldOf(b)
  const wall=bowBarrier.z,near=field.nearZ
  const centers=round.blastCenters??[b.boss,...round.copies].map(actor=>contactAt({...actor,yaw:Math.PI}))
  // The incoming rings must cover the complete span of membrane before it can fire.
  const lastRadius=Math.max(...centers.map(p=>Math.hypot(field.halfX+Math.abs(p.x),p.z-wall)))+wallWave.halfCrest
  const contactAtAge=rom1WallContact()
  const release=contactAtAge+(lastRadius-wallWave.startRadius)/wallWave.incomingSpeed+.06
  const warnAt=-rom1Duel.cloneCastEndInClip/rom1Duel.cloneCastRate
  const eyeLead=rom1Duel.wallEyeLead/rom1Duel.laserRate
  const releases=Array.from({length:wallWave.count},(_,i)=>release+i*wallWave.spacing)
  const finish=releases[releases.length-1]+(wall-near+wallWave.halfCrest)/wallWave.speed
  const startedAt=round.blastAt-contactAtAge,age=Math.max(0,r.time-startedAt)
  const aimAt=release-eyeLead,fireAt=release
  const radius=wallWave.startRadius+(age-contactAtAge)*wallWave.incomingSpeed
  const retained=releases.map(at=>1-wallSmooth(age,at,at+.23))
  let charge=0
  if(age>=contactAtAge){
    for(const center of centers){
      const span=Math.sqrt(Math.max(0,radius*radius-(center.z-wall)**2))
      charge+=(Math.min(field.halfX,center.x+span)-Math.max(-field.halfX,center.x-span))/(2*field.halfX*3)
    }
    charge=Math.max(0,charge-retained.reduce((sum,value)=>sum+(1-value)/3,0))
  }
  const warning=wallSmooth(age,warnAt,warnAt+.20)*(1-wallSmooth(age,release-.12,release+.08))
  const crackedAt=release+(wall-bowShelter.z-bowShelter.halfZ)/wallWave.speed
  return {age,startedAt,contactAt:contactAtAge,near,halfX:field.halfX,centers,wall,releases,finish,warnAt,aimAt,fireAt,radius,retained,charge,warning,crackedAt}
}

function wallHit(b:Battle,r:ChallengeRun,source:'front'|'laser') {
  const round=r.bowRound!
  if(round.blastHit||source==='front'&&onVolleyPlatform(b,r))return
  round.blastHit=true
  hurt(b,r)
}

function wallEyes(b:Battle,r:ChallengeRun,attack:NonNullable<ReturnType<typeof wallAttackOf>>,dt:number) {
  const round=r.bowRound!,eyes=round.eyes!,duel=r.duel!
  advanceEyeBolts(b,r,duel,dt)
  if(attack.age<attack.aimAt||r.outcome)return
  const shooters=eyeShooters(b,round)
  if(round.wallVolleyFired){
    const flash=eyeFlash(r.time,eyes.releasedAt)
    if(flash>0)for(const {actor,owner} of shooters)for(let lens=0;lens<2;lens++)
      showEyeGlow(r,owner,wallLens(actor,lens),lens,actor.yaw,flash)
    return
  }
  const {x,z,height}=b.player, aim={x,z,y:height+.60}
  const turnTime=.22/rom1Duel.laserRate
  if(attack.age-dt<attack.aimAt)cue(b,'eyes-charge')
  if(attack.age>=attack.aimAt+turnTime&&attack.age-dt<attack.aimAt+turnTime)cue(b,'eyes-lock')
  const turn=wallSmooth(attack.age,attack.aimAt,attack.aimAt+turnTime)
  const rays=shooters.map(({actor,owner})=>{
    actor.yaw=Math.PI+turn*Math.atan2(Math.sin(yaw(actor,aim)-Math.PI),Math.cos(yaw(actor,aim)-Math.PI))
    const from=wallLens(actor,1),delta=subtract(aim,from)
    return {owner,from,left:wallLens(actor,0),direction:normalized(delta),range:Math.hypot(delta.x,delta.y,delta.z)}
  })
  const firesAt=attack.startedAt+attack.fireAt
  const chargeTime=attack.fireAt-attack.aimAt
  const glow=clamp(1-(firesAt-r.time)/chargeTime,0,1)
  for(const {actor,owner} of shooters)for(let lens=0;lens<2;lens++)
    showEyeGlow(r,owner,wallLens(actor,lens),lens,actor.yaw,glow)
  if(attack.age+1e-8<attack.fireAt){
    eyes.volley={locksAt:attack.startedAt+attack.aimAt+turnTime,firesAt,spread:false,chargeTime}
    return
  }
  round.wallVolleyFired=true
  eyes.volley=undefined
  eyes.releasedAt=firesAt
  duel.readyAt=r.time
  for(const ray of rays){
    const speed=8*rom1Duel.laserRate
    const bolt=spawnFlight(duel,ray.from,ray.direction,speed,ray.range/speed)
    bolt.eyeShot={from:ray.from,left:ray.left,at:firesAt,wallVolley:true}
    const remainder=Math.max(0,r.time-firesAt)
    Object.assign(bolt,advance(bolt,bolt.velocity,remainder))
    bolt.life-=remainder
    duel.bolts.push(bolt)
    showEyeBolt(r,bolt)
  }
  cue(b,'eyes-shot')
}

function drawWallAttack(b: Battle,r: ChallengeRun,dt: number) {
  const round=r.bowRound!
  const attack=wallAttackOf(b)!
  const {age,contactAt,wall,near,halfX,releases}=attack
  if(age+1e-8>=contactAt&&!round.blastCenters) {
    round.blastCenters=attack.centers
    // All three hammers hit on this tick, so their shared global sound plays once.
    cue(b,'wave-contact')
  }
  if(age>=attack.crackedAt&&age-dt<attack.crackedAt)cue(b,'glass-crack')
  const contacts=age<releases[0]?(round.blastCenters??[]).map(center=>({...center,at:contactAt})):[]
  wallFronts({time:age,contacts,releases,warningAt:Infinity,wallZ:wall,edgeZ:near,minX:-halfX,maxX:halfX,
    incomingSpeed:wallWave.incomingSpeed,frontSpeed:wallWave.speed},(id,pose)=>{
    put(r,'wall-'+id,'crest-strip',pose,pose.y,pose)
  })
  if(attack.charge>0){
    for(let i=0;i<20;i++){
      const x=halfX*((i+.5)/10-1),load=attack.centers.reduce((sum,p,j)=>sum+
        attack.retained[j]*wallSmooth(attack.radius,Math.hypot(x-p.x,p.z-wall)-.14,Math.hypot(x-p.x,p.z-wall)+.25),0)/3
      if(load>.01)put(r,'wall-charge-'+i,'crest-strip',{x,z:wall+.12},0,{sx:halfX/11,sy:.17*load,sz:.26})
    }
  }
  drawWallGuide(r,attack.warning,age,near)
  for(const release of releases) {
    const t=age-release
    if(t<0)continue
    if(age-dt<release)cue(b,'wave-front')
    const front=wall-t*wallWave.speed
    if(front<near-.08)continue
    const p=b.player
    if(p.z>=front-.24&&p.z<=front+wallWave.speed*dt+.24)wallHit(b,r,'front')
  }
  wallEyes(b,r,attack,dt)
  return age+1e-8>=attack.finish
}
function drawWallGuide(r:ChallengeRun,warning:number,age:number,near:number) {
  if(warning<=0)return
  for(const x of [-6,-3,3,6])for(const z of [bowBarrier.z-.75,bowShelter.z,near+.8]){
    const yaw=Math.atan2(z-bowShelter.z,x-bowShelter.x)
    const pulses=warning*(.9+.12*Math.sin(age*7+x))
    put(r,`wall-guide-${x}-${z}`,'cue-insert',{x,z},.018,{yaw,sx:pulses*2,sy:.35,sz:pulses*2})
  }
}
function roundHealth(b: Battle,round: BowRound,health: number) {
  round.health = health
  b.health = Math.ceil(health/20)
}

function bowPrelude(b: Battle,r: ChallengeRun,round: BowRound,input: Controls,dt: number) {
  if (r.beat === 'start') {
    pad(r,'rom-console',bowConsole,'violet',.94,.66,'ВСТАВИТЬ ROM · E',.63)
    const hands = ahead(b.player,b.player.yaw,.38)
    put(r,'round-rom','rom',hands,b.player.height+.68)
    r.message = 'Подойди к приёмнику и вставь картридж на E.'
    if (input.use && within(b.player,bowConsole,1.08)) {
      beat(r,'pursuit')
      cue(b,'insert')
    }
    return
  }
  if (r.beat === 'pursuit') {
    r.message = 'Босс неуязвим. Держись подальше от молота.'
    if (round.melee) {
      const hit = round.melee
      pad(r,'bow-melee',hit.at,'hot',2.16,2.16,undefined,.052)
      if (r.time >= hit.until) {
        if (b.player.height < .47 && within(b.player,hit.at,1.12)) hurt(b,r)
        round.melee = undefined
        r.cooldown = .56
        cue(b,'slam')
      }
    } else if (r.cooldown<=0 && within(b.boss,b.player,2.14)) {
      round.melee = {at:point(b.player),until:r.time+.67}
      b.attack = 'windup'
      cue(b,'wind')
    } else bossMove(b,b.player,3.25,dt)
    if (r.elapsed >= 4.6 && !r.outcome) {
      round.waveFrom = point(b.boss)
      b.attack = 'wave'
      beat(r,'pulse')
      cue(b,'wind')
    }
    return
  }
  if (r.beat === 'pulse') {
    const origin = round.waveFrom!
    r.message = 'Босс заряжает волну. Прыгай, когда кольцо подойдёт.'
    if (r.elapsed <= .72) return
    const radius = (r.elapsed-.72)*7
    if (r.elapsed-dt <= .72) cue(b,'wave')
    put(r,'round-wave','wave',origin,.067,{sx:radius,sy:radius,sz:radius})
    const along = distance(b.player,origin)
    if (!round.waveTried && Math.abs(along-radius)<=.44) {
      round.waveTried = true
      if (b.player.height<.39) hurt(b,r)
    }
    if (r.elapsed >= 3.35 && !r.outcome) beat(r,'position')
    return
  }
  r.message = 'Капсулы уходят под пол. Готовься к перестрелке.'
  bossMove(b,bowStand,4.15,dt)
  round.lowered = clamp(r.elapsed/.9,0,1)
  if (round.lowered >= 1) b.capsules = []
  if (round.lowered >= 1 && within(b.boss,bowStand,.07)) {
    Object.assign(b.boss,bowStand,{yaw:yaw(b.boss,b.player)})
    b.attack = 'recover'
    startDuel(r,.35,1.15)
    beat(r,'first-volley')
  }
}

function placeCopies(r: ChallengeRun,round: BowRound) {
  const two = choose(r,2)
  round.copies = [-1,1].map((side,i) => ({
    x:2.85*side,z:bowStand.z-.16,yaw:Math.PI,height:0,hits:0,
    quota:r.campaign ? rom1Duel.targetSets : round.eyes ? 5 : i===two ? 2 : 1
  }))
}
function startCopies(b: Battle,r: ChallengeRun,round: BowRound) {
  if (!round.copies.length)placeCopies(r,round)
  round.blastAt = r.time+(r.campaign?rom1WallContact():Math.max(4.0,distance(b.player,shelter(r))/4.45+1.45))
  if(r.campaign)r.hits=0
  if(r.campaign)r.duel!.arrows=[]
  r.duel!.bolts = []
  r.duel!.pending = undefined
  if (round.eyes) {
    round.eyes.volley = undefined
    round.eyes.releasedAt = undefined
    round.eyes.targetOrders = Array.from({length:3},() => {
      const remaining = bowTargets.map((_,index) => index)
      return bowTargets.map(() => remaining.splice(choose(r,remaining.length),1)[0])
    })
    round.groupVolleyAt = r.campaign ? Infinity : round.blastAt-1.16
  }
  beat(r,'stations')
  if(!r.campaign)cue(b,'clone-appear')
}

function liveCopies(round: BowRound,keepCompleted=false) {
  return round.copies.flatMap((copy,index) => keepCompleted||copy.hits<copy.quota ? [{...copy,owner:index+1}] : [])
}
function showCopies(b: Battle,r: ChallengeRun,round: BowRound,dt: number) {
  if (!round.eyes) for (const copy of round.copies) faceBowPlayer(copy,b.player,dt)
  for (const copy of liveCopies(round,isRom1Duel(r))) {
    put(r,(round.eyes ? 'eye-copy-' : 'round-copy-')+copy.owner,'boss',copy,copy.height,{
      yaw:Math.PI-copy.yaw,sx:.8,sy:.8,sz:.8,clip:'Idle',speed:round.eyes ? 0 : undefined,eyePitch:round.eyes?.pitch[copy.owner]})
    if(!round.eyes)pad(r,'copy-sign-'+copy.owner,copy,'violet',.29,.29,'КЛОН',2.82)
  }
}
function groupVolley(b: Battle,r: ChallengeRun,round: BowRound,duel: BowDuel,dt: number) {
  if (!round.groupShot && r.time >= round.groupVolleyAt) {
    round.groupShot = {at:r.time+.62,aim:{...b.player,y:b.player.height+.58}}
    cue(b,'wind')
  }
  if (round.groupShot) {
    const {at,aim} = round.groupShot
    const firing = r.time >= at
    const shooters = [{...b.boss,owner:0},...liveCopies(round)]
    for (const actor of shooters) {
      const heading = yaw(actor,aim)
      const from = {...ahead(actor,heading,.61),y:actor.height+1.09}
      beam(r,'group-warning-'+actor.owner,from,ahead(from,heading,12),'hot',.065,.15)
      pad(r,'group-wind-'+actor.owner,from,'hot',.41,.41,undefined,from.y+.14)
      if (firing) duel.bolts.push(spawnFlight(duel,from,subtract(aim,from),6.85,2.5))
    }
    if (firing) {
      round.groupShot = undefined
      round.groupVolleyAt = r.time+1.24
      cue(b,'wave')
    }
  }
  flyBolts(b,r,duel,dt)
}
function chooseCopyTarget(r: ChallengeRun,round: BowRound) {
  const copies = liveCopies(round)
    .filter(copy=>!r.campaign||copy.hits===round.mainHits)
    .map(copy => copy.owner)
  if(r.campaign)return copies.length?copies[choose(r,copies.length)]:0
  if (round.eyes) {
    const active = round.mainHits<4 || !copies.length ? [0,...copies] : copies
    return active[choose(r,active.length)]
  }
  const options = round.mainHits<3 || !copies.length ? [0,...copies] : copies
  const different = options.filter(owner => owner !== round.targetOwner)
  return different.length ? different[choose(r,different.length)] : options[0]
}
function aimAtCopy(b:Battle,r:ChallengeRun,round:BowRound,owner:number) {
  const duel=r.duel!,actor=owner===0?b.boss:round.copies[owner-1]
  const hits=owner===0?round.mainHits:round.copies[owner-1].hits
  const index=round.eyes?.targetOrders?.[owner][hits]??duel.order[(hits+owner)%bowTargets.length]
  duel.target=duelTarget(actor,index,owner)
}
function fightCopies(b: Battle,r: ChallengeRun,round: BowRound,input: Controls,dt: number) {
  const duel = r.duel!
  if (!round.eyes) faceBowPlayer(b.boss,b.player,dt)
  if (r.time >= duel.readyAt) {
    if (!duel.target) round.targetOwner = chooseCopyTarget(r,round)
    aimAtCopy(b,r,round,round.targetOwner!)
  } else if (duel.flash && !r.campaign) pad(r,'duel-hit',duel.flash,'amber',.25,.25,undefined,duel.flash.y+.08)
  duelArrows(b,r,duel,input,dt,target => {
    if (target.owner === 0) {
      round.mainHits++
      if(!r.campaign)roundHealth(b,round,Math.max(0,round.health-10))
    } else round.copies[target.owner!-1].hits++
    r.hits++
    if(r.campaign)roundHealth(b,round,100*(rom1GroupTargets-r.hits)/rom1TotalTargets)
    const completed=r.campaign?r.hits===rom1GroupTargets:round.mainHits===5&&(!round.eyes||!liveCopies(round).length)
    if(completed)finish(b,r,true,'The clones vanished. The boss is down!')
  })
  if (!round.eyes && !r.outcome) groupVolley(b,r,round,duel,dt)
  const target = duel.target
  if (target) pad(r,'duel-center',target.center,'cyan',.13,.13,undefined,target.center.y+.045)
  const copyHits = r.hits-round.mainHits
  const progress = r.campaign ? 'Targets '+r.hits+'/'+rom1GroupTargets+
    (target?.owner===0&&round.mainHits===rom1Duel.targetSets-1?' · Last target':'') :
    round.eyes ? 'Boss '+round.mainHits+'/5 · Clones '+round.copies.map(copy => copy.hits+'/5').join(' and ') :
    'Clones '+copyHits+'/3 · Boss '+round.mainHits+'/5'
  r.message = progress+'. '+(target ? 'LMB · Shoot the '+(target.owner ? 'clone' : 'boss')+'.' : 'Dodge the volley.')
}
function bowRound(b: Battle,r: ChallengeRun,input: Controls,dt: number) {
  const round = r.bowRound!
  if (!r.duel) {
    bowPrelude(b,r,round,input,dt)
    return
  }
  if (r.beat==='enter') {
    r.message='The boss is getting into position. Wait for a target.'
    round.lowered = Math.min(1,r.elapsed/.9)
    r.duel.target=undefined
    duelArrows(b,r,r.duel,input,dt,()=>{})
    if(distance(b.boss,bowStand)>.08)bossMove(b,bowStand,2.55,dt)
    else if(round.lowered>=1) {
      b.attack='recover'
      r.duel.readyAt=r.time+.35
      r.duel.volleyAt=r.time+1.15/eyeRate(r)
      beat(r,'first-volley')
    }
    return
  }
  if(r.beat==='clone-cast') {
    const elapsed=r.elapsed*rom1Duel.cloneCastRate
    r.message='The boss is summoning clones. Jump onto the platform.'
    if(elapsed>=rom1Duel.clonesAppearInClip&&!round.copies.length) {
      placeCopies(r,round)
      cue(b,'clone-appear')
    }
    showCopies(b,r,round,dt)
    if(elapsed>=rom1Duel.cloneCastEndInClip)startCopies(b,r,round)
    drawVolleyPlatform(b,r)
    drawWallGuide(r,r.beat==='clone-cast'?wallApproachWarning(b):1,elapsed/rom1Duel.cloneCastRate,playfieldOf(b).nearZ)
    return
  }
  if (round.eyes && (!r.campaign||r.beat!=='stations')) {
    updateEyeVolley(b,r,round,dt)
    if (r.outcome) return
  }
  const eyeCue = round.eyes?.volley ? (round.eyes.volley.aim ? ' Aim locked. Sidestep!' : ' The boss is tracking Ash.') : ''
  if (r.beat === 'first-volley') {
    const solo=r.campaign?rom1Duel.soloTargets:5
    bowDuel(b,r,input,dt,() => {
      roundHealth(b,round,r.campaign?100*(rom1TotalTargets-r.hits)/rom1TotalTargets:100-r.hits*10)
      if (r.hits===solo) {
        if(r.campaign) {
          r.duel!.bolts=[]
          r.duel!.arrows=[]
          r.bowShot=undefined
          if(round.eyes)round.eyes.volley=undefined
          beat(r,'clone-cast')
          cue(b,'clone-cast')
          drawVolleyPlatform(b,r)
        } else startCopies(b,r,round)
      }
    })
    if (r.beat === 'first-volley') {
      if (!r.campaign) r.message = 'Здоровье босса '+Math.round(round.health)+'%. '+r.message
      r.message += eyeCue
    }
    return
  }
  if (r.beat === 'stations') {
    const count = Math.max(0,Math.ceil(round.blastAt-r.time))
    r.message = count>0 ? 'Jump onto the platform before the slam. '+count+' s.' : 'Stay on the platform until the waves pass.'
    const attack=r.campaign?wallAttackOf(b):undefined
    if(attack){
      const {age,aimAt,fireAt}=attack
      if(age<aimAt)for(const actor of [b.boss,...round.copies])actor.yaw=Math.PI
      r.message=age<fireAt?'Jump onto the platform before the volley.':'Stay on the platform until the waves pass.'
    }
    if (!r.campaign)for (let i=-1;i<=1;i++) pad(r,'blast-floor-'+i,{x:i*5.75,z:0},'hot',5.66,14.3,undefined,.023)
    const done=r.campaign?drawWallAttack(b,r,dt):r.time>=round.blastAt
    if(attack&&round.wallVolleyFired&&!r.outcome)fightCopies(b,r,round,input,dt)
    if (done) {
      if(!r.campaign) {
        round.blastCenters=[b.boss,...round.copies].map(contactAt)
        if (!onShelter(b.player,r) || b.player.height<shelter(r).y-.12) hurt(b,r)
        cue(b,'wave')
      }
      if (!r.outcome) {
        if(r.campaign)round.groupVolleyAt=r.time+1.24/eyeRate(r)
        else if (round.eyes) {
          r.hits=0
          r.duel.readyAt = r.time+.44
          r.duel.target = undefined
          r.duel.arrows = []
        } else {
          r.hits=0
          startDuel(r,.44,1.4)
          round.groupVolleyAt = r.time+1.4
        }
        beat(r,'copy-volley')
      }
    }
    if(hasVolleyPlatform(r))drawVolleyPlatform(b,r)
    showCopies(b,r,round,dt)
    return
  }
  if(hasVolleyPlatform(r))drawVolleyPlatform(b,r)
  showCopies(b,r,round,dt)
  if (!r.campaign&&r.elapsed < floorBlastTime) {
    const radius = .38+r.elapsed*12
    for (const [i,actor] of [b.boss,...round.copies].entries()) {
      put(r,'floor-blast-'+i,'wave',actor,.084+i*.007,{sx:radius,sy:radius,sz:radius})
    }
  }
  fightCopies(b,r,round,input,dt)
  r.message += eyeCue
}

function shieldStore(b: Battle,r: ChallengeRun,input: Controls,dt: number) {
  b.guarding = Boolean(input.guard)
  r.message = 'Заряды щита '+r.hits+'/2. Удерживай E навстречу рывку.'
  if (r.hits && input.dagger && within(b.player,b.boss,2.1)) {
    if (r.hits === 2 || Math.abs(b.boss.x) > 5.25) {
      r.target = ahead(b.boss,yaw(b.player,b.boss),4.4)
      beat(r,'rebound')
      cue(b,'slam')
    } else { r.hits = 0; beat(r,'wind'); r.target = point(b.player) }
  }
  if (r.beat === 'rebound') {
    moveToward(b.boss,r.target,8.4*dt)
    b.boss.x = clamp(b.boss.x,-7.65,7.65)
    b.boss.z = clamp(b.boss.z,-6.9,6.9)
    if (r.elapsed > .45) finish(b,r,true,'Заряд отправил босса через арену!')
    return
  }
  if (r.beat === 'start' || r.beat === 'block') {
    if (r.hits === 2) r.message = 'Щит заряжен. Подойди к боссу и разрядись на ЛКМ.'
    if (r.elapsed > (r.hits === 2 ? 2 : .76)) {
      r.target = point(b.player)
      beat(r,'wind')
      cue(b,'wind')
    }
  } else if (r.beat === 'wind') {
    beam(r,'rush',b.boss,r.target,'hot',.055,.82)
    b.attack = 'windup'
    if (r.elapsed > .67) beat(r,'rush')
  } else if (r.beat === 'rush') {
    bossMove(b,r.target,7.25,dt)
    const hit = within(b.player,b.boss,1.2)
    if (hit || within(b.boss,r.target,.18)) {
      if (hit && b.guarding) { r.hits = Math.min(2,r.hits+1); cue(b,'break') }
      else if (hit) hurt(b,r)
      b.attack = 'recover'
      beat(r,'block')
    }
  }
}

const clawRestY = 4.82
const clawGripY = 3

function showClaw(r: ChallengeRun,hub = clawRestY,grip = 0) {
  put(r,'test-claw','claw',r.object,hub)
  for (let i=0;i<3;i++) {
    const a = i*Math.PI*2/3
    const at = {x:r.object.x+.27*Math.sin(a),z:r.object.z-.27*Math.cos(a)}
    put(r,'test-finger'+i,'claw-finger',at,hub-.13,{yaw:a,pitch:-.26+grip*.51})
  }
}

const frenTakeoverTime = 5.2
const captureRadius = 1.25
export const burstFlight = .69
function groundBursts(b: Battle,r: ChallengeRun,pressure: BurstPressure,dt: number,interval: number,lead = 0,launch = true) {
  const pictureHalfExtent = pressure.squareHalfExtent
  if (launch && r.time >= pressure.nextBurst) {
    const target = ahead(b.player,b.player.yaw,b.moving ? lead : 0)
    const {halfX,nearZ,farZ}=playfieldOf(b)
    target.x = clamp(target.x,-halfX+.3,halfX-.3)
    target.z = clamp(target.z,nearZ+.3,farZ-.3)
    const shipAge=r.time-(r.rom4?.summonAt??r.ranged?.summonAt??0)-shipSummonDuration
    const origin = pictureHalfExtent === undefined ? b.boss : shipPosition(b.boss,shipAge)
    pressure.bursts.push({from:point(origin),at:target,landsAt:r.time+burstFlight,serial:++pressure.serial})
    pressure.nextBurst = r.time+interval
    cue(b,pictureHalfExtent===undefined?'wind':'frame-warning')
  }
  pressure.bursts = pressure.bursts.filter(burst => {
    const remaining = burst.landsAt-r.time
    const name = 'pursuit-'+burst.serial
    const half = pictureHalfExtent ?? .84
    if (remaining > 0) {
      const t = 1-remaining/burstFlight
      const projectile = lerp(burst.from,burst.at,t)
      pad(r,name+'-warning',burst.at,'hot',2*half,2*half,undefined,.036)
      const height = pictureHalfExtent === undefined ? 1.38 : 1.68
      pad(r,name+'-orb',projectile,'hot',.29,.29,undefined,.13+height*(1-t)+4*.76*t*(1-t))
    } else {
      if (remaining <= -dt && remaining > -.22) {
        pad(r,name+'-impact',burst.at,'amber',2*half,2*half,undefined,.061)
      }
      if (remaining > -dt) {
        cue(b,pictureHalfExtent===undefined?'slam':'frame-impact')
        const onTarget = pictureHalfExtent === undefined ? within(b.player,burst.at,half)
          : Math.max(Math.abs(b.player.x-burst.at.x),Math.abs(b.player.z-burst.at.z)) <= half
        if (onTarget && (pictureHalfExtent !== undefined || b.player.height < .35)) hurt(b,r)
      }
    }
    return remaining > -.22
  })
}

export const runeSpots: Point[] = [
  {x:-5.85,z:-3.85},{x:0,z:-5.45},{x:5.85,z:-3.85},{x:4.65,z:3.95},{x:-4.65,z:3.95}
]
const runeHalf = 1.12
const arenaCenter = {x:0,z:0}
const runeCastWindow = 6.5
const runeHitHold = .85
const runeBossReturnSpeed = 2.2
const runeTravelPace = 3.25
export function revealedRunes(b: Battle) {
  const run=challengeOf(b), cycle=run?.runeCycle
  if (run && cycle && !run.outcome && run.time<cycle.revealUntil) return cycle.pair
}
function runeUnder(p: Point) {
  return runeSpots.findIndex(at => Math.abs(p.x-at.x)<=runeHalf && Math.abs(p.z-at.z)<=runeHalf)
}
function ritualRune(b: Battle) {
  return b.player.height > -.08 && b.player.height < .79 ? runeUnder(b.player) : -1
}
function runeRitualAction(r: ChallengeRun, at: number) {
  const cycle=r.runeCycle
  const pair=cycle?.pair
  if(!cycle||!pair||r.outcome||at<0||!pair.includes(at))return
  if((r.beat==='center'||r.beat==='windup')&&!cycle.progress)return 'mark'
  if(r.beat!=='void'||cycle.hitAt!==undefined||r.elapsed>=runeCastWindow)return
  const anchor=cycle.anchor??pair[0]
  if(at===anchor)return cycle.progress===3?'complete':undefined
  if(cycle.progress===1)return 'cast'
  if(cycle.progress===2)return 'recall'
}

export function rom4RuneCue(b:Battle) {
  const run=challengeOf(b)
  if(!run?.rom4||!shieldRunesOpen(run))return
  const action=runeRitualAction(run,ritualRune(b))
  if(action==='cast'||action==='complete')return true
}

function startRuneRitual(b: Battle,r: ChallengeRun,cycle: RuneCycle) {
  const pairs: [number,number][] = []
  for (const [i] of runeSpots.entries()) {
    for (const [j] of runeSpots.entries()) {
      if (i !== j && !(cycle.pair?.includes(i) && cycle.pair.includes(j))) pairs.push([i,j])
    }
  }
  const pair = pairs[choose(r,pairs.length)]
  cycle.pair = pair
  cycle.anchor = undefined
  cycle.markAt = undefined
  const [a,bRune] = pair.map(index => runeSpots[index])
  const route = Math.max(distance(b.player,a),distance(b.player,bRune))+distance(a,bRune)
  cycle.windup = Math.max(7.5,route/runeTravelPace+2.15)
  cycle.pressure = clamp(1.42-.058*distance(b.boss,arenaCenter),.88,1.42)
  cycle.revealUntil = r.time+1.75
  cycle.progress = 0
  cycle.hitAt = undefined
  cycle.replyUntil = 0
  beat(r,'center')
  if (!r.rom4) cue(b,'rune-ready')
}
type RuneLight = 'idle'|'waiting'|'blocked'|'ready'|'marked'|'discharge'
function drawRuneSites(r: ChallengeRun, light: (i:number)=>RuneLight, echo?: Point) {
  runeSpots.forEach((p,i) => put(r,'rune-island-'+i,'rune-'+(i+1),p,.005,{
    sx:2*runeHalf,sz:2*runeHalf,runeState:light(i),runePulse:.5+.5*Math.sin(r.time*5)
  }))
  if(echo)put(r,'return-mark','rune-echo',echo,.011)
}
function drawRunes(r: ChallengeRun,cycle: RuneCycle) {
  const active=r.beat==='center' || r.beat==='windup' || r.beat==='void'
  drawRuneSites(r,i=>{
    if(!active || !cycle.pair?.includes(i))return 'idle'
    if(cycle.hitAt!==undefined)return r.time-cycle.hitAt<(r.rom4?secondRuneContact:.22)?'ready':'discharge'
    if(i===cycle.anchor)return cycle.progress===3?'waiting':'marked'
    if(r.rom4&&r.beat==='void'&&!shieldRunesOpen(r))return 'ready'
    if(cycle.progress>=2)return 'ready'
    if(r.beat==='void' && cycle.progress===1)return 'waiting'
    return r.beat==='void'?'idle':'ready'
  },active && cycle.progress>0 && cycle.progress<3?cycle.markAt:undefined)
}
function drawFallingDeck(b: Battle,r: ChallengeRun) {
  const {halfX,nearZ:near,farZ:far}=playfieldOf(b)
  const columns = 6, rows = 5
  const width = halfX*2/columns, depth = (far-near)/rows
  put(r,'abyss','sample-night',{x:0,z:(near+far)/2},-4.8,{sx:halfX*2,sy:.38,sz:far-near})
  if (r.elapsed > 1.02) return
  for (let z=0;z<rows;z++) {
    for (let x=0;x<columns;x++) {
      const at = {x:-halfX+(x+.5)*width,z:near+(z+.5)*depth}
      const t = Math.max(0,r.elapsed-.028*(Math.abs(x-2.5)+Math.abs(z-2)))
      const sign = (x+z)%2 ? 1 : -1
      put(r,'deck-chunk-'+x+'-'+z,'sample-slate',at,-.025-5.3*t*t,{
        pitch:sign*.77*t,roll:sign*.47*t,sx:width-.05,sy:.8,sz:depth-.05
      })
    }
  }
}
function restoreRunes(b: Battle,r: ChallengeRun,cycle: RuneCycle) {
  if (b.player.height < 0) Object.assign(b.player,{x:0,z:-3.95,height:0})
  b.jumpVelocity = 0
  b.boss.height = 0
  beat(r,'restore')
  if (cycle.hitAt === undefined) cue(b,'miss')
}
function runeTimeToCollapse(b: Battle,r: ChallengeRun,cycle: RuneCycle) {
  return r.beat === 'center' ? cycle.windup+distance(b.boss,arenaCenter)/runeBossReturnSpeed : cycle.windup-r.elapsed
}
function runes(b: Battle,r: ChallengeRun,input: Controls,dt: number,opponent:MoveOpponent) {
  if(r.rom4){
    stepRom4(b,r,input,dt,opponent)
    return
  }
  if(r.staffShot) {
    r.staffShot.age+=dt
    if(r.staffShot.age>=.48)r.staffShot=undefined
  }
  stepRuneRitual(b,r,input,dt)
  drawRunes(r,r.runeCycle!)
}

function startRom4Shield(b:Battle,r:ChallengeRun,cycle:RuneCycle,shield:Rom4State) {
  interruptBossAttack(b)
  b.waves.length=0
  b.attack='recover'
  shield.exitStep=undefined
  shield.shieldAt=r.time
  startRuneRitual(b,r,cycle)
  cycle.revealUntil=r.time+runeRevealDuration
  cycle.firstPulseAt=undefined
  cycle.secondLanded=false
  const length=distance(b.boss,arenaCenter)
  if(length<=.065){
    b.attack='recover'
    shield.liftAt=r.time
    beat(r,'windup')
    return
  }
  const brake=Math.min(.36,2*length/returnSpeed)
  shield.approach={from:point(b.boss),length,brake,duration:length/returnSpeed+brake/2,
    at:r.time,heading:yaw(b.boss,arenaCenter)}
}

function finishRom4Floor(b:Battle,r:ChallengeRun,cycle:RuneCycle,shield:Rom4State) {
  if(cycle.hitAt!==undefined){
    shield.shatter={at:r.time,center:shieldVolume(b,r)}
    restoreRunes(b,r,cycle)
    cue(b,'shield-disperse')
    cue(b,'boss-fall')
  } else {
    shield.healAt=r.time
    cue(b,'shield-heal')
    shield.hits=0
    restoreRunes(b,r,cycle)
  }
  cycle.nextBurst=r.time+.42
}

function rom4Ritual(b:Battle,r:ChallengeRun,input:Controls,dt:number,cycle:RuneCycle,shield:Rom4State) {
  const at=ritualRune(b)
  if(r.beat==='center'||r.beat==='windup'){
    const path=shield.approach
    if(path&&r.beat==='center'){
      const elapsed=Math.min(path.duration,r.time-path.at)
      Object.assign(b.boss,lerp(path.from,arenaCenter,shieldTravel(path,elapsed)/path.length),{yaw:path.heading})
      b.attack='pursue'
      if(elapsed>=path.duration-1e-9){
        Object.assign(b.boss,arenaCenter)
        b.attack='recover'
        beat(r,'windup')
      }
    }
    if(path&&r.beat==='windup'&&shield.liftAt===undefined&&r.time>=path.at+path.duration+stanceTime) {
      shield.liftAt=path.at+path.duration+stanceTime
    }
    if(!cycle.progress&&input.runeMark&&runeRitualAction(r,at)==='mark'){
      cycle.anchor=at
      cycle.markAt=point(b.player)
      cycle.progress=1
      cue(b,'rune-marked')
    }
    const destination=at>=0&&at!==cycle.anchor&&cycle.pair?.includes(at)
    r.message=!cycle.progress?'F · Set teleport on one of the two runes.':destination?
      'Stay here. Press E to activate the rune after the floor falls.':'Teleport set. Run to the other rune.'
    const collapseAge=shieldCollapseAge(r)??-1
    if(collapseAge>=gatherAt&&collapseAge-dt<gatherAt)cue(b,'shield-gather')
    if(collapseAge>=floorContactAt-1e-9){
      shield.collapseAt=r.time
      b.boss.height=.816
      b.attack='recover'
      beat(r,'void')
      cue(b,'deck-collapse')
    }
    return
  }
  if(r.beat==='void'){
    drawFallingDeck(b,r)
    if(cycle.firstPulseAt!==undefined){
      const impact = cycle.firstPulseAt+firstRuneContact
      if(r.time+1e-9>=impact && r.time+1e-9-dt<impact)cue(b,'rune-strike')
    }
    if(cycle.hitAt!==undefined){
      if(r.time+1e-9>=shieldRuneImpactAt(r)!&&!cycle.secondLanded){
        cycle.secondLanded=true
        cue(b,'rune-strike')
      }
      r.message=cycle.secondLanded?'Spell hit! '+r.hits+'/2.':'Rune link activated.'
      const pose=shieldAirPose(r)
      if(pose?.clip==='Landing'&&pose.time>=landingContact)finishRom4Floor(b,r,cycle,shield)
      return
    }
    if(b.player.height < -1.25){
      hurt(b,r)
      if(!r.outcome)finishRom4Floor(b,r,cycle,shield)
      return
    }
    if(r.elapsed>=runeCastWindow){finishRom4Floor(b,r,cycle,shield);return}
    const action=shieldRunesOpen(r)?runeRitualAction(r,at):undefined
    if(action==='recall'&&input.runeMark){
      Object.assign(b.player,cycle.markAt!,{height:0})
      b.jumpVelocity=0
      cycle.progress=3
      cue(b,'teleport')
    } else if((input.use||input.runeActivate)&&(action==='cast'||action==='complete')){
      shield.runeGesture={age:0,moving:b.moving,start:r.time,source:runeSpots[at]}
      cue(b,'rune-activate')
      if(action==='cast'){
        cycle.firstPulseAt=r.time
        cycle.progress=2
      } else {
        cycle.hitAt=r.time
        shield.hits=0
        r.hits++
      }
    }
    if(cycle.hitAt!==undefined)r.message='Rune link activated.'
    else if(!cycle.progress)r.message='Teleport missed. Wait for the floor to return.'
    else if(!shieldRunesOpen(r))r.message='Wait for the rune to unlock.'
    else {
      const ready = runeRitualAction(r,ritualRune(b))
      const hints = [
        ready==='cast' ? 'E · Activate the rune.' : 'Stand on the other rune to activate it.',
        ready==='recall' ? 'F · Teleport back.' : 'Return to the rune you activated.',
        ready==='complete' ? 'E · Complete the link.' : 'Stand on the marked rune to complete the link.'
      ]
      r.message = hints[cycle.progress-1]
    }
    return
  }
  const landed=r.elapsed>=(shield.shatter?landingSettled-landingContact:landingSettled)
  r.message=shield.healAt!==undefined?'The boss is healing.':'The floor is returning.'
  if(!landed)return
  if(r.hits>=2){
    if(cycle.bursts.length)r.message='Health segment cleared. Dodge the last drop.'
    else r.wins=1
    return
  }
  const heading=distance(b.boss,b.player)>4.75?yaw(b.boss,b.player):b.boss.yaw
  Object.assign(shield,{exitStep:ahead(b.boss,heading,.45),shieldAt:undefined,liftAt:undefined,collapseAt:undefined,
    approach:undefined,healAt:undefined,shatter:undefined,impact:undefined})
  cycle.anchor=undefined
  cycle.progress=0
  b.waveCooldown=rom4WaveDelay
  beat(r,'start')
  r.message='Hits before shield 0/'+rom4HitsPerShield+'.'
}

function stepRom4(b:Battle,r:ChallengeRun,input:Controls,dt:number,opponent:MoveOpponent) {
  const shield=r.rom4!,cycle=r.runeCycle!,duel=r.duel!
  if(shield.runeGesture&&(shield.runeGesture.age+=dt)>=.48)shield.runeGesture=undefined
  const shipAge=r.time-shield.summonAt
  shipSounds(b,shipAge,dt)
  const summoning=shipAge<shipSummonDuration
  if(r.beat==='start'){
    const gap=distance(b.boss,b.player)
    if(summoning){
      const clipTime=shipAge*shipSummonSpeed
      if(clipTime<.86||clipTime>2.74)
        Object.assign(b.boss,ahead(b.boss,b.boss.yaw,Math.max(0,Math.min(gap-3,2.55*dt*shipSummonSpeed))))
      b.attack='recover'
    } else if(shield.exitStep){
      bossMove(b,shield.exitStep,2.15,dt)
      if(within(b.boss,shield.exitStep,.001))shield.exitStep=undefined
    } else opponent(b,dt)
    r.message=summoning?'The boss is summoning the ship.':b.attack==='wave'?'Jump over the hammer wave.':
      b.attack==='windup'?'Dodge the hammer strike.':'Hits before shield '+shield.hits+'/'+rom4HitsPerShield+'.'
  } else rom4Ritual(b,r,input,dt,cycle,shield)
  if(!b.hearts||r.outcome)return

  const charging=(shieldCollapseAge(r)??-1)>=gatherAt
  const finishing=r.hits===2&&r.beat==='restore'&&r.elapsed>=landingSettled-landingContact
  if(!summoning)groundBursts(b,r,cycle,dt,r.campaign?shipDropInterval:1.45,cycle.serial%3===2?2.15:.48,
    r.beat!=='void'&&!charging&&!finishing)
  if(r.outcome)return
  const center=shieldVolume(b,r),body=rangedBody(b.boss)
  duel.target=shieldIsUp(r)?{...body,center,radius:shieldRadius}:{...body,center:{...center,y:center.y-shieldCenterY+body.center.y}}
  duelArrows(b,r,duel,r.hits<2?input:{...input,dagger:false},dt,()=>{
    if(shieldIsUp(r)){cue(b,'staff-hit');return}
    if(r.beat!=='start'||summoning)return
    shield.hits++
    recordBossDamage(b,body.center,1)
    if(shield.hits===rom4HitsPerShield)startRom4Shield(b,r,cycle,shield)
  },{staff:true})
  drawRunes(r,cycle)
}
function stepRuneRitual(b: Battle,r: ChallengeRun,input: Controls,dt: number) {
  const cycle = r.runeCycle!
  if (r.beat==='enter') {
    r.message='Посох в лапах. Отойди от приёмника на настил, чтобы начать.'
    if (b.player.x > -7.1 || r.elapsed > 4) {
      cycle.nextBurst=r.time+1.25
      beat(r,'start')
    }
    return
  }
  const playerRune = ritualRune(b)
  if (r.beat === 'start' && r.elapsed >= 4.45) startRuneRitual(b,r,cycle)
  if (r.beat === 'start') {
    if (within(b.boss,b.player,1.1)) hurt(b,r)
    if (!within(b.boss,b.player,.88)) bossMove(b,b.player,3.38,dt)
    groundBursts(b,r,cycle,dt,1.32,.48)
    r.message = 'Заклинания '+r.hits+'/2. Уходи от босса и красных меток.'
    return
  }
  const pair = cycle.pair!
  const anchor = cycle.anchor ?? pair[0]
  const casting = pair.find(index => index !== anchor)!
  const action = runeRitualAction(r,playerRune)
  if (r.beat === 'center' || r.beat === 'windup') {
    if (r.beat === 'center') {
      bossMove(b,arenaCenter,runeBossReturnSpeed,dt)
      if (within(b.boss,arenaCenter,.065)) {
        Object.assign(b.boss,arenaCenter)
        beat(r,'windup')
        b.attack = 'windup'
      }
    }
    groundBursts(b,r,cycle,dt,cycle.pressure,cycle.serial%2 === 0 ? 2.85 : .65)
    if (!cycle.progress && input.use) {
      if (action==='mark') {
        cycle.anchor = playerRune
        cycle.markAt = point(b.player)
        cycle.progress = 1
        const other = pair.find(index => index !== playerRune)!
        const crossingTime = distance(b.player,runeSpots[other])/runeTravelPace+1.45
        cycle.windup += Math.max(0,crossingTime-runeTimeToCollapse(b,r,cycle))
        cue(b,'mark')
      } else {
        cycle.reply = 'Метка здесь не закрепилась.'
        cycle.replyUntil = r.time+.65
        cue(b,'miss')
      }
    }
    const left = runeTimeToCollapse(b,r,cycle)
    const atDestination = cycle.anchor !== undefined && playerRune>=0 && playerRune!==cycle.anchor && pair.includes(playerRune)
    r.message = 'Обвал через '+Math.max(0,Math.ceil(left))+' с. '+(r.time < cycle.replyUntil ? cycle.reply :
      atDestination ? 'Ты на нужной руне. ЛКМ после обвала.' :
      cycle.progress ? 'Телепорт поставлен. Беги на другую руну.' : 'E — поставить телепорт на любой из двух рун.')
    if (r.beat === 'windup' && r.elapsed >= cycle.windup && !r.outcome) {
      cycle.bursts = []
      b.boss.height = .816
      b.attack = 'recover'
      beat(r,'void')
      cue(b,'wave')
    }
    return
  }
  if (r.beat === 'void') {
    drawFallingDeck(b,r)
    if (cycle.hitAt !== undefined) {
      beam(r,'spell-link',runeSpots[casting],runeSpots[anchor],'cyan',.35,.13)
      if(r.time-cycle.hitAt>=.22)beam(r,'spell-hit',runeSpots[anchor],arenaCenter,'cyan',1.06,.27)
      r.message = 'Заклинание попало! '+r.hits+'/2.'
      if (r.time-cycle.hitAt >= runeHitHold && r.elapsed>=2.10) restoreRunes(b,r,cycle)
      return
    }
    if (b.player.height < -1.25) {
      hurt(b,r)
      if (!r.outcome) restoreRunes(b,r,cycle)
      return
    }
    if (r.elapsed >= runeCastWindow) {
      restoreRunes(b,r,cycle)
      return
    }
    if (action==='recall' && input.use) {
      Object.assign(b.player,cycle.markAt ?? runeSpots[anchor],{height:0})
      b.jumpVelocity = 0
      cycle.progress = 3
      cue(b,'recall')
    } else if (input.dagger) {
      if (action==='cast') {
        r.staffShot={age:0,moving:b.moving,start:r.time}
        cycle.progress = 2
        cue(b,'break')
      } else if (action==='complete') {
        r.staffShot={age:0,moving:b.moving,start:r.time}
        cycle.hitAt = r.time
        b.health--
        r.hits++
        if (r.hits === 2) r.limit = Math.max(r.limit,r.time+runeHitHold+.85)
        cue(b,'break')
        return
      }
    }
    const instructions = [
      'Метка пропущена. Дождись возврата пола.',
      'ЛКМ на другой руне.',
      'E — вернуться к метке.',
      'ЛКМ — замкнуть заклинание.'
    ]
    r.message = Math.ceil(runeCastWindow-r.elapsed)+' с. '+instructions[cycle.progress]
    return
  }
  r.message = cycle.hitAt !== undefined ? 'Заклинание попало! '+r.hits+'/2.' :
    'Пол возвращается. Следующая ульта даст другую пару рун.'
  if (r.elapsed >= 62/30) {
    if (r.hits === 2) finish(b,r,true,'Два заклинания попали в босса!')
    else {
      cycle.anchor = undefined
      cycle.progress = 0
      cycle.nextBurst = r.time+.82
      beat(r,'start')
    }
  }
}

function staffRune(b: Battle) {
  return b.player.height < .72 ? runeUnder(b.player) : -1
}
function staffRuneAction(staff: StaffPractice,at: number,canRecall: boolean) {
  if(staff.anchor!==undefined && at!==staff.anchor && canRecall)return 'recall'
  if(!staff.volley && staff.anchor===undefined && at===staff.rune)return 'mark'
}
function staffRuneBlocked(b: Battle,staff: StaffPractice) {
  return within(b.boss,runeSpots[staff.rune],2.65)
}
export function staffTeleportMode(b: Battle,run: ChallengeRun):'inactive'|'mark'|'locked'|'ready' {
  const staff=run.ranged?.staff
  if(staff&&!run.outcome&&run.beat==='start'){
    const action=staffRuneAction(staff,staffRune(b),!run.campaign||!staffRuneBlocked(b,staff))
    return action==='mark'?'mark':action==='recall'?'ready':staff.anchor!==undefined?'locked':'inactive'
  }
  const cycle=run.runeCycle
  if(run.rom4&&cycle?.pair&&!run.outcome){
    const action=runeRitualAction(run,ritualRune(b))
    if(action==='mark')return 'mark'
    if(action==='recall'&&shieldRunesOpen(run))return 'ready'
    if((cycle.progress===1||cycle.progress===2)&&['center','windup','void'].includes(run.beat))return 'locked'
  }
  return 'inactive'
}
function staffPractice(b: Battle,r: ChallengeRun,staff: StaffPractice,input: Controls) {
  const at = staffRune(b)
  const rune = staff.rune
  const blocked = staffRuneBlocked(b,staff)
  const anchor = staff.anchor
  const action=input.runeMark?staffRuneAction(staff,at,!r.campaign||!blocked):undefined
  const returning=action==='recall' && anchor!==undefined
  if (returning) {
    staff.lastReturn = {from:point(b.player),time:r.time,rune:anchor}
    Object.assign(b.player,staff.markAt ?? runeSpots[anchor],{height:0})
    b.jumpVelocity = 0
    cue(b,'teleport')
  } else if (action==='mark') {
    staff.anchor = rune
    staff.markAt = point(b.player)
    cue(b,'rune-marked')
  }
  const ready = !blocked && staff.lastReturn?.rune === rune
  if (!staff.volley && ready && (returning || at===rune)) {
    staff.charges = 2
    staff.anchor = undefined
    staff.markAt = undefined
    staff.volley = {hit:false}
    cue(b,'staff-charge')
  }
  if (staff.lastReturn) {
    const fade = 1-(r.time-staff.lastReturn.time)/.32
    if (fade > 0) {
      for (const [i,site] of [staff.lastReturn.from,b.player].entries()) {
        put(r,'return-flash-'+i,'sample-violet',site,1.16*fade,
          {yaw:Math.PI*fade,sx:.30*fade,sy:6*fade,sz:.30*fade})
      }
    }
  }
  r.message = staff.volley ?
    staff.volley.hit ? 'Run again when the boss gets close.' :
      staff.charges > 0 ? 'LMB · Shoot. The boss is coming for you.' : 'Run again when the boss gets close.' :
    staff.anchor === undefined ? 'Stand on rune '+(rune+1)+' and press F to set teleport.' :
    blocked || at === rune ? 'Lure the boss away from rune '+(rune+1)+'.' : 'The boss is clear. Press F to teleport back, then LMB to shoot.';
  return staff.charges > 0 && !returning
}

function staffPursuit(b: Battle,r: ChallengeRun,staff: StaffPractice,dt: number) {
  const {boss,player} = b
  const moving = distance(staff.previousPlayer,player) > dt*1.2
  staff.previousPlayer = point(player)
  const gap = distance(boss,player)
  const punish=staff.punish
  if(punish) {
    if(!punish.hit&&r.time>=punish.at) { punish.hit=true; hurt(b,r,'close-hit') }
    if(r.time<punish.end)return false
    staff.punish=undefined
    if(b.attack==='swing')b.attack='recover'
  }
  if (!moving && gap <= 1.54 && player.height < .48) {
    if (b.hitFlash <= 0) {
      b.aim=point(player)
      boss.yaw=yaw(boss,player)
      b.attack='swing'
      b.attackTime=0
      staff.punish={start:r.time,at:r.time+23/90,end:r.time+1.6/3,hit:false}
    }
    return false
  }
  if (gap > 1.02) bossMove(b,player,Math.min(4.28,(gap-1.02)/dt),dt)
  else {
    boss.yaw = yaw(boss,player)
    b.attack = 'recover'
  }
  return moving && within(boss,player,2.18)
}

function rangedChase(b: Battle,r: ChallengeRun,dt: number) {
  if (r.beat === 'capture') {
    const drop = clamp(r.elapsed/.52,0,1)
    const lift = clamp((r.elapsed-.52)/.43,0,1)
    b.boss.height = .85*lift
    showClaw(r,clawRestY+(clawGripY-clawRestY)*drop+b.boss.height,drop)
    r.message = 'The claw caught the boss.'
    if (lift === 1) finish(b,r,true,'The claw caught the boss. Try again.')
    return
  }
  bossMove(b,b.player,3.18,dt)
  if (within(b.player,b.boss,1.03) && b.player.height < .38) hurt(b,r)
  showClaw(r)
  put(r,'rom-claw-circle','target',r.object,.065,{sx:captureRadius,sz:captureRadius,label:'CLAW'})
  r.message = 'Health segment cleared. Lure the boss into the claw circle.'
  if (!r.outcome && within(b.boss,r.object,captureRadius) && !within(b.player,r.object,1.62)) {
    Object.assign(b.boss,r.object)
    b.attack = 'recover'
    beat(r,'capture')
    cue(b,'claw')
  }
}

function startRangedLure(b: Battle,r: ChallengeRun) {
  r.object = {x:b.boss.x >= 0 ? -2.2 : 2.2,z:2.1}
  r.limit = Math.max(r.limit,r.time+16)
  beat(r,'lure')
  r.message = 'Health segment cleared. Lure the boss into the claw circle.'
}

function rangedRound(b: Battle,r: ChallengeRun,input: Controls,dt: number,opponent:MoveOpponent) {
  const finishingAttack = r.beat==='finish-attack'
  if (r.beat !== 'start' && !finishingAttack) { rangedChase(b,r,dt); return }
  const field = r.ranged!, duel = r.duel!, staff = field.staff
  const canFire = staff ? staffPractice(b,r,staff,input) : true
  const chaseResumed = staff ? staffPursuit(b,r,staff,dt) : false
  const summonAge=r.time-(field.summonAt??Infinity)
  if(!staff)shipSounds(b,summonAge,dt)
  if(staff && input.dagger && staff.charges===0 && !r.staffShot)cue(b,'staff-empty')
  const casting=!staff && summonAge>=0 && summonAge<shipSummonDuration
  const firstWaveDue=field.firstShipWave===false && summonAge>=shipSummonDuration
  const activeBossAttack = () => b.attack==='waveWarning' || b.attack==='wave' || closeStrikeActive(b)
  const attacksPending = () => activeBossAttack() || b.waves.length > 0 || field.bursts.length > 0 ||
    field.summonAt!==undefined && (r.time<field.summonAt+shipSummonDuration || field.serial===0 || field.firstShipWave===false)
  if (!staff) {
    opponent(b,dt,!casting && (!finishingAttack || activeBossAttack() || firstWaveDue))
    if(firstWaveDue&&b.attack==='wave')field.firstShipWave=true
  }
  if (!b.hearts || r.outcome) return
  if (casting) {
    const gap = distance(b.boss,b.player)
    const clipTime = summonAge*shipSummonSpeed
    const walking = clipTime < .86 || clipTime > 2.74
    const step = walking ? Math.max(0,Math.min(gap-3,2.55*dt*shipSummonSpeed)) : 0
    b.boss.x += Math.sin(b.boss.yaw)*step
    b.boss.z += Math.cos(b.boss.yaw)*step
  } else if (!staff && summonAge>=shipSummonDuration) {
    // The first drop belongs to the summon. Subsequent drops are separate attacks.
    groundBursts(b,r,field,dt,r.campaign?shipDropInterval:1.45,field.serial%3 === 2 ? 2.15 : .48,!finishingAttack || field.serial===0)
  }
  if (r.outcome) return
  if (finishingAttack) {
    if (!attacksPending()) startRangedLure(b,r)
    return
  }
  duel.target = rangedBody(b.boss)
  const head = staff ? undefined : duelTarget(b.boss,1)
  const fired = duelArrows(b,r,duel,canFire ? input : {...input,dagger:false},dt,target => {
    if (staff?.volley) staff.volley.hit = true
    const headHit=target===head
    let amount=rangedDamage(Boolean(staff),headHit)
    if(r.campaign&&r.id==='rom-1'){
      amount=shipArrowDamage(headHit)
    }else if(r.campaign&&r.id==='rom-3'){
      amount=Math.round(Math.min(r.hits+1,staffHitsPerRound)*100/staffHitsPerRound)-field.damage
    }
    field.lastDamage = {amount,head:headHit}
    field.damage = Math.min(100,field.damage+amount)
    r.hits++
    if (!staff && r.hits===1) {
      interruptBossAttack(b)
      if(r.campaign)b.waveCooldown=0
      field.summonAt=r.time
      field.nextBurst=r.time+shipSummonDuration
    }
    b.health = 5-field.damage/100
  },{staff:Boolean(staff),head})
  if (staff && fired) staff.charges--
  if (staff && field.damage < 100) {
    if (staff.volley && chaseResumed && duel.arrows.length === 0 && (staff.volley.hit || staff.charges === 0)) {
      const options = runeSpots.map((_,index) => index).filter(index => index !== staff.rune)
      staff.rune = options[choose(r,options.length)]
      r.message = (staff.volley.hit ? 'New rune ' : 'Miss. New rune ')+(staff.rune+1)+' · F to set teleport.'
      staff.charges = 0
      const shot=r.staffShot
      if (shot && shot.age<weaponAnchors.staff.events[shot.moving?'StaffShootRun':'StaffShoot'].seconds) {
        r.staffShot=undefined
      }
      staff.volley = undefined
      staff.lastReturn = undefined
      cue(b,'rune-ready')
    }
    drawRuneSites(r,i=>{
      if(i!==staff.rune || staff.volley)return 'idle'
      if(within(b.boss,runeSpots[i],2.65))return 'blocked'
      return staff.anchor===i?'marked':'ready'
    },staff.anchor!==undefined?staff.markAt:undefined)
  }
  if (duel.flash && field.lastDamage && r.time < duel.readyAt && !r.campaign) {
    const hit = field.lastDamage
    pad(r,'rom-hit',duel.flash,'amber',.26,.26,'−'+hit.amount+(hit.head ? ' · HEAD' : ''),duel.flash.y+.08)
  }
  if (!staff) r.message = field.summonAt===r.time || casting ? 'WEB 3000 is summoning the ship.' :
    b.attack==='wave' ? 'Jump over the hammer wave!' :
    b.attack==='windup' ? 'Dodge the hammer strike.' :
    summonAge>=shipSummonDuration ? 'LMB · Shoot the boss. Stay out of the red markers.' : 'LMB · Shoot the boss.'
  if (field.damage >= 100) {
    duel.arrows = []
    duel.target = undefined
    if (!staff && attacksPending()) {
      r.bowShot=undefined
      beat(r,'finish-attack')
      r.message = 'Health segment cleared. Dodge the last attack.'
      return
    }
    field.bursts = []
    r.stage = r.stage.filter(piece => !piece.id.startsWith('trial-pursuit-'))
    startRangedLure(b,r)
  }
}
function shipSounds(b: Battle, age: number, dt: number) {
  for (const [frame,cueName] of shipSummonSounds) {
    const at = (frame-1)/(30*shipSummonSpeed)
    if (age>=at && age-dt<at) cue(b,cueName)
  }
}

const cannonDamage = 105
const cannonAmmo = bowTargets.length
const cannonMinSpeed = 7
const cannonMaxSpeed = 18.5
const cannonGravity = 12
const cannonFlightTime = 2.8
const cannonChargeTime = 6.6
const cannonAimDuration = 65
const cannonGreenGrace = .28
const prizeExit = {x:6.74,z:6.7}
const cannonEntrance = {x:prizeExit.x,z:8.45}
const cannonTurn = {x:prizeExit.x,z:6.7}
export const cannonAnchor = {x:5.55,z:1.35}
const cannonReach = 1.65
const cannonStops: readonly Point[] = [
  {x:-7.35,z:-6.85},{x:-4.8,z:-6.05},{x:-6.4,z:-4.35},{x:-3.75,z:-6.45},{x:-.8,z:-3.75}
]
export const cannonHeading = yaw(cannonAnchor,cannonStops[0])
const clawTransportTime = 2.46
const clawShiftTime = .72
const clawLift = 1.08
const clawOpenTime = .16
const clawDropTime = Math.sqrt(2*clawLift/9.8)
const clawHeldY = clawGripY+clawLift

function kittenPosition(from: SpacePoint,velocity: SpacePoint,age: number): SpacePoint {
  const p = advance(from,velocity,age)
  p.y -= .5*cannonGravity*age**2
  return p
}

function cannonCart(r: ChallengeRun) {
  const t = r.beat === 'capture' ? clamp((r.elapsed-.59)/1.44,0,1) : 1
  const travel = t*t*(3-2*t)
  const cart = travel < .3 ? lerp(cannonEntrance,cannonTurn,travel/.3) : lerp(cannonTurn,cannonAnchor,(travel-.3)/.7)
  const lift = .055*clamp((cart.z-7.63)/.15,0,1)+.855*clamp((cart.z-7.78)/1.35,0,1)
  if (t === 1) {
    pad(r,'cannon-dock',cannonAnchor,'violet',1.05,1.05,undefined,.039)
    for (const offset of [-.34,.34]) {
      const turn = {x:cannonTurn.x+offset,z:cannonTurn.z}
      beam(r,'cannon-rail-dock-'+offset,{x:cannonAnchor.x+offset,z:cannonAnchor.z},turn,'amber',.05)
      beam(r,'cannon-rail-exit-'+offset,turn,{x:prizeExit.x+offset,z:7.73},'amber',.05)
    }
  }
  for (const offset of [-.35,.35]) {
    put(r,'cannon-wheel-'+offset,'sample-night',{x:cart.x+offset,z:cart.z},.271+lift,{sx:.14,sy:1.35,sz:.47})
  }
  const label = t === 1 && !r.cannon?.mounted ? (r.cannon?.inReach ? 'E · ВЗЯТЬСЯ' : 'КОТОПУШКА') : undefined
  put(r,'cannon-base','sample-violet',cart,.5+lift,{sx:.64,sy:1.8,sz:.74,label})
  put(r,'cannon-joint','sample-slate',cart,.74+lift,{sx:.38,sy:1.35,sz:.46})
  return {...cart,y:.74+lift}
}

function cannonAim(r: ChallengeRun,pivot: SpacePoint,followAim: boolean): CannonShot {
  const rest = subtract({...cannonStops[0],y:4.7},pivot)
  const cannon = r.cannon!
  const axis = followAim && cannon.aim ? cannon.aim : normalized(rest)
  const speed = cannonMinSpeed+(cannonMaxSpeed-cannonMinSpeed)*cannon.charge
  const velocity = {x:axis.x*speed,y:axis.y*speed,z:axis.z*speed}
  return {from:advance(pivot,axis,.61),velocity,age:0}
}

function drawCannonBarrel(r: ChallengeRun,pivot: SpacePoint,shot: CannonShot) {
  const axis = normalized(shot.velocity)
  const angle = {yaw:Math.PI-Math.atan2(axis.x,axis.z),pitch:-Math.atan2(axis.y,Math.hypot(axis.x,axis.z))}
  const barrel = advance(pivot,axis,.25)
  const tip = shot.from
  put(r,'cannon-barrel','sample-slate',barrel,barrel.y+.15,{...angle,sx:.32,sy:1.65,sz:.62})
  put(r,'cannon-mouth','sample-amber',tip,tip.y+.18,{...angle,sx:.39,sy:1.95,sz:.14})
}

function showCannon(r: ChallengeRun,followAim: boolean) {
  const pivot = cannonCart(r)
  drawCannonBarrel(r,pivot,cannonAim(r,pivot,followAim))
}

function cannonOut(p: SpacePoint,b: Battle) {
  const field = b.playfield
  return p.y < .04 || Math.abs(p.x) > (field?.halfX ?? 9.2) ||
    p.z < (field?.nearZ ?? -7.93) || p.z > (field?.farZ ?? 7.93)
}

function cannonMiss(shot: CannonShot,target: DuelTarget) {
  const {from,velocity} = shot
  const horizontal = velocity.x**2+velocity.z**2
  if (horizontal === 0) return 'Мимо.'
  const t = ((target.center.x-from.x)*velocity.x+(target.center.z-from.z)*velocity.z)/horizontal
  if (t <= 0 || t > cannonFlightTime) return 'Мимо.'
  const cross = kittenPosition(from,velocity,t)
  if (!within(cross,target.center,target.radius*2)) return 'Мимо.'
  return cross.y > target.center.y ? 'Перелёт.' : 'Недолёт.'
}

function fireCannon(b: Battle,r: ChallengeRun,input: ChallengeControls,dt: number,cannon: CannonTrial) {
  const shotIndex = cannon.fired-(cannon.projectile ? 1 : 0)
  cannon.target = shotIndex < cannonAmmo ? duelTarget(b.boss,shotIndex) : undefined
  if (cannon.target) cannon.target.radius *= (shotIndex === 0 ? 1.65 : 1.42)*1.3
  const ready = !cannon.projectile && r.cooldown <= 0 && cannon.fired < cannonAmmo
  cannon.inReach = within(b.player,cannonAnchor,cannonReach)
  if (!cannon.mounted && cannon.inReach && input.use) {
    const stance = ahead(ahead(cannonAnchor,cannonHeading,-.43),cannonHeading+Math.PI/2,-.51)
    Object.assign(b.player,stance,{height:0,yaw:cannonHeading})
    b.moving = false
    b.jumpVelocity = 0
    cannon.mounted = cannon.centerView = true
  }
  const canAim = ready && cannon.mounted && !cannon.centerView
  if (canAim && input.chargeShot) {
    cannon.chargeSweep = (cannon.chargeSweep+dt/cannonChargeTime)%2
    cannon.charge = 1-Math.abs(1-cannon.chargeSweep)
  } else if (!(canAim && input.releaseShot)) cannon.chargeSweep = cannon.charge = 0
  const pivot = cannonCart(r)
  let launch = cannonAim(r,pivot,cannon.mounted && !cannon.centerView)
  cannon.trajectory = []
  cannon.aimOnTarget = false
  const greenShot = canAim && (input.chargeShot || input.releaseShot) && cannon.greenShot &&
    r.time <= cannon.greenShot.until ? cannon.greenShot : undefined
  if (canAim && cannon.target && dt > 0) {
    const target = cannon.target
    const guideRange = distance(launch.from,target.center)+.8
    let previous = launch.from
    for (let frame=1;frame*dt<=cannonFlightTime;frame++) {
      const p = kittenPosition(launch.from,launch.velocity,frame*dt)
      if (flightHits(previous,p,target)) {
        cannon.trajectory.push(p)
        cannon.aimOnTarget = true
        break
      }
      if (cannonOut(p,b) || distance(launch.from,p)>guideRange) break
      if (frame%3===0) cannon.trajectory.push(p)
      previous = p
    }
  }
  if (greenShot && (input.releaseShot || !cannon.aimOnTarget)) {
    launch = greenShot.shot
    cannon.trajectory = greenShot.trajectory
    cannon.aimOnTarget = true
    cannon.greenShot = greenShot
  } else {
    cannon.greenShot = cannon.aimOnTarget ? {shot:launch,trajectory:cannon.trajectory,until:r.time+cannonGreenGrace} : undefined
  }
  drawCannonBarrel(r,pivot,cannon.projectile ?? launch)
  if (canAim && input.releaseShot) {
    cannon.fired++
    cannon.projectile = {...launch}
    cannon.trajectory = []
    cannon.aimOnTarget = false
    cannon.greenShot = undefined
    cannon.chargeSweep = cannon.charge = 0
    cannon.feedback = undefined
    if (cannon.fired === cannonAmmo) {
      r.limit = Math.max(r.limit,r.time+cannonFlightTime+clawOpenTime+clawDropTime+.1)
    }
    cue(b,'jump')
  }
  const target = cannon.target
  const shot = cannon.projectile
  if (shot) {
    const previous = kittenPosition(shot.from,shot.velocity,shot.age)
    shot.age += dt
    const next = kittenPosition(shot.from,shot.velocity,shot.age)
    const hit = target && flightHits(previous,next,target)
    const expired = shot.age > cannonFlightTime || cannonOut(next,b)
    if (hit || expired) {
      cannon.projectile = undefined
      cannon.target = undefined
      r.cooldown = .34
      if (hit) {
        cannon.hp -= cannonDamage
        r.hits++
        b.health = cannonAmmo-r.hits
        cannon.flash = {center:target.center,until:r.time+.34}
        cannon.feedback = 'Попадание!'
        cue(b,'break')
      } else {
        r.misses++
        cannon.feedback = target ? cannonMiss(shot,target) : 'Мимо.'
        cue(b,'miss')
      }
      r.target = point(r.object)
      beat(r,cannon.fired === cannonAmmo ? 'release' : 'cannon-shift')
    } else {
      const horizontalSpeed = Math.hypot(shot.velocity.x,shot.velocity.z)
      const verticalSpeed = shot.velocity.y-cannonGravity*shot.age
      const tilt = -.26*Math.atan2(verticalSpeed,horizontalSpeed)
      put(r,'cannon-kitten','kitten',next,next.y-.12,{
        yaw:Math.PI-Math.atan2(shot.velocity.x,shot.velocity.z),pitch:tilt,
        sx:.74,sy:.74,sz:.74,clip:'Idle'
      })
    }
  }
  if (cannon.flash && r.time < cannon.flash.until) {
    const {center} = cannon.flash
    pad(r,'cannon-hit',center,'amber',.24,.24,undefined,center.y+.08)
  }
  r.message = cannon.projectile ? 'Котёнок летит.' : cannon.mounted ?
    (cannon.aimOnTarget ? 'Зелёный! Отпусти ЛКМ.' : 'Подбери угол и силу. Отпусти ЛКМ на зелёной мишени.') :
    cannon.inReach ? 'Нажми E, чтобы взяться за пушку.' : 'Подбеги к пушке на рельсах.'
}

function carryBoss(b: Battle,r: ChallengeRun,from: Point,to: Point,t: number) {
  r.object = lerp(from,to,t*t*(3-2*t))
  Object.assign(b.boss,r.object)
  b.boss.yaw = yaw(b.boss,cannonAnchor)
}

function clawDuel(b: Battle,r: ChallengeRun,input: ChallengeControls,dt: number) {
  const claw = r.frenClaw!
  if (r.beat === 'cannon') {
    showClaw(r,clawHeldY,1)
    fireCannon(b,r,input,dt,r.cannon!)
    return
  }
  if (r.beat === 'cannon-shift') {
    const cannon = r.cannon!
    const t = clamp(r.elapsed/clawShiftTime,0,1)
    carryBoss(b,r,r.target,cannonStops[cannon.fired],t)
    showClaw(r,clawHeldY,1)
    showCannon(r,cannon.mounted)
    r.message = `${cannon.feedback ?? ''} Клешня переносит босса.`.trim()
    if (t === 1) beat(r,'cannon')
    return
  }
  if (r.beat === 'release') {
    const fall = Math.max(0,r.elapsed-clawOpenTime)
    showClaw(r,clawHeldY+(clawRestY-clawHeldY)*clamp(fall/clawDropTime,0,1),1-clamp(r.elapsed/clawOpenTime,0,1))
    b.boss.height = Math.max(0,clawLift-4.9*fall**2)
    const cannon = r.cannon!
    showCannon(r,false)
    r.message = `${cannon.feedback ?? ''} Клешня раскрылась. Босс падает!`.trim()
    if (fall >= clawDropTime) {
      const won = cannon.hp === 0
      finish(b,r,won,won ? 'Пять попаданий! Босс сбит.' :
        'Боезапас кончился. Попаданий '+r.hits+'/'+cannonAmmo+'. Новый заход.')
    }
    return
  }
  if (r.beat === 'capture') {
    const t = r.elapsed
    const lower = clamp(t/.42,0,1)
    const grip = clamp((t-.42)/.17,0,1)
    const lift = clamp((t-.59)/.55,0,1)
    const cannon = r.cannon!
    if (t < 1.14) r.object = lerp(r.target,cannon.caughtAt,lower)
    else {
      const travel = clamp((t-1.14)/(clawTransportTime-1.14),0,1)
      carryBoss(b,r,cannon.caughtAt,cannonStops[0],travel)
    }
    b.boss.height = clawLift*lift*lift*(3-2*lift)
    showClaw(r,clawRestY+(clawGripY-clawRestY)*lower+b.boss.height,grip)
    showCannon(r,false)
    r.message = t < 1.14 ? 'Босс пойман! Френы выкатывают пушку из выхода котят.' :
      'Клешня уносит босса. Подойди к пушке на рельсах.'
    if (t >= clawTransportTime) {
      r.limit = r.time+cannonAimDuration
      beat(r,'cannon')
      cue(b,'catch')
    }
    return
  }
  if (r.beat === 'start' && r.time >= frenTakeoverTime) {
    beat(r,'lure')
    cue(b,'start')
  }
  const luring = r.beat === 'lure'
  if (luring) r.object.x = -4.55*Math.cos(r.elapsed*.91)
  showClaw(r)
  if (within(b.boss,b.player,1.15)) hurt(b,r)
  if (!within(b.boss,b.player,.9)) bossMove(b,b.player,4.02,dt)
  groundBursts(b,r,claw,dt,luring ? 1.03 : 1.2)
  if (r.outcome) return
  if (!luring) {
    r.message = 'Босс неуязвим. Беги и уходи с красных меток под ногами.'
    return
  }
  claw.ready = within(b.boss,r.object,captureRadius)
  put(r,'fren-circle','target',r.object,.065,{sx:captureRadius,sz:captureRadius})
  const takeover = r.elapsed < 2.2 ? 'Френы перехватили клешню. ' : ''
  r.message = takeover+(claw.ready ? 'Босс в круге! Нажми E.' :
    r.time < claw.retryUntil ? 'Босс ещё за кругом. Продолжай бег.' :
      'Замани босса в движущийся круг и нажми E.')
  if (input.use) {
    if (claw.ready) {
      claw.ready = false
      claw.bursts = []
      r.target = point(r.object)
      r.limit = Math.max(r.limit,r.time+clawTransportTime+.1)
      r.cannon = {caughtAt:point(b.boss),fired:0,hp:cannonDamage*cannonAmmo,charge:0,chargeSweep:0,inReach:false,
        mounted:false,centerView:false,trajectory:[]}
      b.attack = 'recover'
      beat(r,'capture')
      cue(b,'claw')
    } else if (r.time >= claw.retryUntil) {
      claw.retryUntil = r.time+.6
      cue(b,'miss')
    }
  }
}

const landingSpots: Point[] = [{x:-3.85,z:-1.6},{x:-1.25,z:.22},{x:1.3,z:.22},{x:3.85,z:-1.6}]
const catchFallTime = 2.24
function catchFeedback(r: ChallengeRun,k: KittenCatch,message: string) {
  k.feedback = message
  k.messageUntil = r.time+1.15
}
function bombAt(r: ChallengeRun,id: string,p: Point,y: number) {
  put(r,id,'sample-hot',p,y,{yaw:r.time*3,roll:.33,sx:.38,sy:1.65,sz:.38})
  pad(r,id+'-fuse',p,'amber',.15,.15,undefined,y+.14)
}
function kittenCatch(b: Battle,r: ChallengeRun,input: Controls,dt: number) {
  const k = r.kittens!
  if (r.time >= k.nextDrop) {
    let lane = choose(r,landingSpots.length-(k.previousLane >= 0 ? 1 : 0))
    if (lane >= k.previousLane && k.previousLane >= 0) lane++
    k.previousLane = lane
    const serial = ++k.serial
    const bomb = serial%5===3 || serial%5===0
    k.drops.push({serial,from:point(b.boss),at:landingSpots[lane],landsAt:r.time+catchFallTime,bomb})
    k.nextDrop = r.time+1.78
    b.attack = 'windup'
    cue(b,'wind')
  } else if (k.nextDrop-r.time < 1.25) b.attack = 'recover'
  b.boss.yaw = yaw(b.boss,b.player)
  k.drops = k.drops.filter(drop => {
    const id = 'catch-'+drop.serial
    if (r.time < drop.landsAt) {
      const t = clamp(1-(drop.landsAt-r.time)/catchFallTime,0,1)
      const at = lerp(drop.from,drop.at,t)
      const y = .31+1.38*(1-t)+4*3.3*t*(1-t)
      const urgent = drop.landsAt-r.time < .45
      put(r,id+'-ring','target',drop.at,.05,{sx:.91,sz:.91})
      pad(r,id+'-cue',drop.at,drop.bomb ? 'hot' : 'cyan',urgent ? .72 : .39,urgent ? .72 : .39,
        drop.bomb ? 'БОМБА' : 'КОТЁНОК')
      if (drop.bomb) bombAt(r,id,at,y)
      else put(r,id,'kitten',at,y,{yaw:drop.serial*.7+t*4})
      return true
    }
    const caught = within(b.player,drop.at,.93) && b.player.height < .68
    if (drop.bomb) {
      if (caught && k.fuseAt === undefined) {
        k.fuseAt = r.time+1.65
        cue(b,'pickup')
      } else {
        if (within(b.player,drop.at,.65) && b.player.height<.34) hurt(b,r)
        k.impact = {at:drop.at,until:r.time+.29}
        cue(b,'slam')
      }
    } else if (caught) {
      r.hits++
      k.escaped.push({serial:drop.serial,at:point(drop.at)})
      catchFeedback(r,k,'Котёнок бежит к выходу.')
      cue(b,'pickup')
    } else catchFeedback(r,k,'Котёнок выскользнул. Следи за следующей меткой.')
    return false
  })
  k.escaped = k.escaped.filter(cat => {
    moveToward(cat.at,prizeExit,3.3*dt)
    put(r,'saved-'+cat.serial,'kitten',cat.at,.03,{yaw:Math.PI-yaw(cat.at,prizeExit),clip:'Walk'})
    return !within(cat.at,prizeExit,.36)
  })
  if (k.fuseAt !== undefined) {
    const hand = ahead(b.player,b.player.yaw,.49)
    if (r.time >= k.fuseAt) {
      k.fuseAt = undefined
      k.impact = {at:point(b.player),until:r.time+.3}
      hurt(b,r)
      catchFeedback(r,k,'Бомба взорвалась в лапах!')
    } else if (input.dagger && !k.toss) {
      k.toss = {from:{...hand,y:b.player.height+.78},to:point(b.boss),start:r.time,
        land:r.time+.46+.027*distance(hand,b.boss)}
      k.fuseAt = undefined
      cue(b,'jump')
    } else bombAt(r,'held-bomb',hand,b.player.height+.87)
  }
  if (k.toss) {
    const {from,to,start,land} = k.toss
    const t = clamp((r.time-start)/(land-start),0,1)
    bombAt(r,'thrown-bomb',lerp(from,to,t),from.y+(1.37-from.y)*t+2.8*t*(1-t))
    if (t === 1) {
      k.toss = undefined
      k.impact = {at:to,until:r.time+.32}
      if (within(b.boss,to,1)) {
        k.bombHits++
        b.attack = 'recover'
        catchFeedback(r,k,'Бомба вернулась к боссу!')
      }
      cue(b,'slam')
    }
  }
  if (k.impact && r.time < k.impact.until) pad(r,'bomb-impact',k.impact.at,'amber',1.65,1.65,undefined,.085)
  const score = 'Котята '+Math.min(3,r.hits)+'/3 · Бомбы в босса '+Math.min(1,k.bombHits)+'/1. '
  r.message = score+(k.fuseAt !== undefined ? 'ЛКМ — бросить бомбу в босса! '+Math.max(0,k.fuseAt-r.time).toFixed(1)+' с' :
    r.time < k.messageUntil ? k.feedback : 'Беги к метке падения. ЛКМ бросает пойманную бомбу.')
  if (r.hits>=3 && k.bombHits>=1) finish(b,r,true,'Котята спасены, бомба вернулась к боссу!')
}

function rps(b: Battle,r: ChallengeRun,input: Controls) {
  const stations = [{x:-1.55,z:-1.18},{x:0,z:-.62},{x:1.55,z:-1.18}]
  stations.forEach((p,i) => pad(r,'rps'+i,p,colors[i],1.05,1.05,
    symbols[i]+(r.beat === 'reveal' && i === r.choice ? ' ✓' : '')))
  const at = stations.findIndex(p => within(b.player,p,.65))
  if (r.beat === 'start') {
    r.message = 'Ты '+r.hits+' : '+r.misses+' Босс. Встань на символ и нажми E.'
    if (input.use && at!==-1) { r.choice = at; r.opponent = choose(r,3); beat(r,'reveal') }
  }
  if (r.beat === 'reveal') {
    pad(r,'boss-token',b.boss,colors[r.opponent],.65,.65,symbols[r.opponent],2.2)
    r.message = 'Босс выбрал «'+symbols[r.opponent]+'». '+(r.used ? 'Мухлёж потрачен.' : 'Можно перебежать и сменить выбор на E.')
    if (input.use && at!==-1 && at!==r.choice && !r.used) {
      r.choice = at
      r.used = true
      cue(b,'recall')
    }
    if (r.elapsed >= 2) {
      const duel = (r.choice-r.opponent+3)%3
      if (duel === 2) r.hits++
      if (duel === 1) r.misses++
      if (r.hits === 3 || r.misses === 3) finish(b,r,r.hits===3,'Дуэль '+r.hits+' : '+r.misses+'. Новый заход.')
      else beat(r,'score')
    }
  } else if (r.beat === 'score') {
    r.message = 'Ты '+r.hits+' : '+r.misses+' Босс.'
    if (r.elapsed>1) beat(r,'start')
  }
}

const play: Record<Exclude<ChallengeId,'dagger'>,(b: Battle,r: ChallengeRun,input: ChallengeControls,dt: number,opponent:MoveOpponent) => void> = {
  'rune-arena':(b,r,input)=>{
    const lights: RuneLight[]=['discharge','idle','marked','waiting','ready','blocked']
    if(input.use)r.choice=(r.choice+1)%lights.length
    const nearest=runeSpots.reduce((best,p,i)=>distance(b.player,p)<distance(b.player,runeSpots[best])?i:best,0)
    runeSpots.forEach((p,i)=>put(r,'approved-rune-'+i,'imprint-'+(i+1),p,.005,{
      sx:2*runeHalf,sz:2*runeHalf,runeState:i===nearest?lights[r.choice]:'idle',runePulse:.5+.5*Math.sin(r.time*5)
    }))
  },
  paws:closeCombat,'bow-round':bowRound,'bow-eyes':bowRound,runes,
  'rom-1':rangedRound,'rom-3':rangedRound,
  'shield-store':shieldStore,'claw-duel':clawDuel,
  kitten:kittenCatch,rps
}

export function tickChallenge(b: Battle,r: ChallengeRun,input: ChallengeControls,dt: number,move: MovePlayer,
    opponent: MoveOpponent,createBattle: CreateBattle) {
  if (input.restart || r.outcome && r.resultTime <= 0) {
    const next = startChallenge(b,r.id,createBattle,input.restart ? 1 : r.attempt+1,input.restart ? 0 : r.wins)
    next.yaw = r.yaw
    next.view = r.view
    return
  }
  b.hitFlash = Math.max(0,b.hitFlash-dt)
  r.time += dt
  if (r.outcome) { r.resultTime -= dt; return }
  if (r.time > r.limit) { finish(b,r,false,'Time is up. Try again.'); return }
  r.elapsed += dt
  r.cooldown -= dt
  r.stage = []
  const ground = r.runeCycle && r.beat === 'void' ?
    (p: Point,height: number) => height >= -.00001 && runeUnder(p) >= 0 ? 0 : -4.8 :
    r.bowRound && hasVolleyPlatform(r) ?
      (r.campaign ? bowShelterSupport : (p: Point,height: number) =>
        height >= shelter(r).y-.00001 && onShelter(p,r) ? shelter(r).y : 0) :
      undefined
  if (r.cannon?.mounted) b.player.yaw = r.yaw ?? cannonHeading
  else move(b,input,dt,ground)
  if (r.id==='bow-eyes') {
    if(r.campaign)stopAtMembrane(b,input.jump)
    else b.player.z=Math.min(.25,b.player.z)
  }
  b.time += dt
  if (r.id === 'dagger') daggerDuel(b,r,input,dt,opponent)
  else play[r.id](b,r,input,dt,opponent)
  kit(b,r)
}
