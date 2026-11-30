import audioClips from './audio-clips.json'
import battleGains from './battle-gains.json'
import {footstepFrame} from './sdk-footsteps'
import {createSdkSingleWaveWarning} from './sdk-single-wave-warning'
import {createTutorialMonitor} from './tutorial-monitor'
import {drawRom2BowRelease,rom2BowReleasePose,rom2BowReleaseStates} from './bow-phase'
import {drawRom5RopeStrike,rom5RopeCutPose,rom5RopeStrikeStates} from './rom5/rope-strike'
import {drawRom5Cheer,rom5CheerStates} from './sdk-rom5-cheer'
import {createSdkStaffHalo,staffHaloClock} from './sdk-staff-halo'
import {createBossCastLoading} from './boss-cast-loading'
import {UiCanvasInformation} from '@dcl/sdk/ecs'
import {rom1TargetOwnsPose} from './rom1-target'
import {replacesSdkRom5Hardware} from './rom5/hardware'
import {sdkRom4CollapseOwns} from './sdk-rom4-collapse'
import {createSdkItemCues} from './sdk-item-cues'
import {createSdkBossContact,nextContactClipClock} from './sdk-boss-contact'
import {challengeOf, wallAttackOf} from './design-challenges'
import {bakedWallTiles} from './wave-tiles'
import {createWallSignals} from './wave-signals'
import {createWallCharge} from './wall-charge'
import {createSdkCloseStrike} from './sdk-close-strike'
import {sdkActorId} from './sdk-actor-id'
import {drawSdkRom4Pose, sdkRom4PoseClips} from './sdk-rom4-pose'
import {sdkBossFadeFrom} from './sdk-attack-fade'
import {createSdkRescueCue} from './sdk-rescue-cue'
import {createSdkEyeLaser, replacesEyeLaserPlacement} from './sdk-eye-laser'
import {drawSdkEyePitch, sdkEyePitchClips, usesSdkEyePitch} from './sdk-eye-pitch'
import {createSdkRom5Portrait, guideSdkRom5PortraitLook} from './rom5/portrait'
import {createSdkRom5PadCues, drawSdkRom5PadWarning, replacesSdkRom5PadCue, sdkRom5PadModels, type Rom5PadPlacement} from './rom5/pad-cues'
import {createSdkParkour} from './rom5/sdk-view'
import {portraitPhases,portraitStretch} from './rom5/portrait-timing'
import {createSdkPortraitPeel} from './rom5/portrait-peel'
import {
  Animator, AudioSource, AvatarModifierArea, AvatarModifierType, engine, Entity,
  GltfContainer, GltfContainerLoadingState, GltfNodeModifiers, InputAction, InputModifier, inputSystem, LoadingState, MainCamera, Material, MeshRenderer,
  PointerEventType, PointerLock, PrimaryPointerInfo, Skybox, SkyboxTime, Sun, Transform, VirtualCamera, VisibilityComponent
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { createBattle, updateBattle } from './battle'
import { arenaCues, cameraRig, orbitBy, orbitStart, Placement, stage, worldInput } from './stage'
import { drawWeaponHits } from './weapon-hit-draw'
import { createSdkStaffVfx,staffVfxOwned } from './sdk-staff-vfx'
import { arrowEffectPool } from './arrow-pool'
import { dragonCapacity } from './dragon-breath.mjs'
import { showCabinetHud } from './overlay'
import { createSdkMembrane } from './sdk-membrane'
import { createSdkRom4 } from './sdk-rom4'
import { createSdkPawFX } from './sdk-paw-strike'
import { createSdkShipImpact, sdkShipDropFrame, sdkShipDropOwns } from './sdk-ship-impact'
import { applySdkRuneFinish, sdkRuneFinish, type SdkRuneFinish } from './sdk-runes'
import { createSdkRom4RuneFlash } from './sdk-rom4-rune-flash'
import { rom4RuneLinkFrame } from './sdk-rom4-link'
import { carryClips } from './carry-motion'

const RAD_TO_DEG = 180 / Math.PI
const DECK = 4.5
const EFFECTS_VOLUME = .576
const FOOTSTEPS_VOLUME = .576
const ACCENT_VOLUME = EFFECTS_VOLUME * 1.2
const louderCues = new Set<keyof typeof audioClips>([
  'bow-release','staff-shot','ship-card','ship-play','ship-open','ship-end','frame-warning','capsule-reminder'
])
const fixedMixClips = new Set([...Object.keys(battleGains),'eyes-shot'])
const at = (x: number, y: number, z: number) => Vector3.create(16 + x, DECK + y, 16 + z)
const clips: Record<string, string[]> = {
  'boss-combat':['Idle','Walk','StrikeClose','RingTap','LiftOff','Hover','Landing',...sdkEyePitchClips,...sdkRom4PoseClips],
  'ship-cast':['ShipSummon'], 'clone-cast':['CloneCast'], 'capsule-pixels':['Break'], 'ship-end':['Break'],
  'ash-rom': carryClips(false),
  'ash-hammer':['HammerLift','HammerStrike','Rom5HammerSettled',...carryClips(true)],
  'ash-bow':['BowIdle','BowRun','BowShoot','BowShootRun'],
  'ash-staff':['StaffIdle','StaffRun','StaffJump','StaffShoot','StaffShootRun'],
  'sdk-ash-staff':['StaffIdle','StaffRun','StaffJump','StaffShoot','StaffShootRun'],
  'ash-dagger':['DaggerIdle','DaggerRun','DaggerJump','DaggerStrike','DaggerStrikeRun','DaggerStrikeCollarHold'],
  'boss-unarmed':['Idle','Walk','Strike'],
  boss: ['Idle', 'Walk', 'Strike'],
  'boss-chase': ['Walk'],
  ash: ['Paw0Idle','Paw1Idle','Paw2Idle','Paw0Run','Paw1Run','Paw2Run','Idle', 'Run', 'Carry', 'CarryIdle', 'Jump', 'Swing'],
  kitten: ['Idle', 'Walk', 'Run', 'Cheer']
}

type SdkPlacement = Rom5PadPlacement & { rom2BowRelease?: boolean; rom5RopeCut?: boolean; runeFinish?: SdkRuneFinish }
type Actor = { entity: Entity; pose?: SdkPlacement; visible: boolean; staffHaloElapsed?:number; contactElapsed?:number;
  footstepClock?:number; fade?: { from: string; time: number } }

const capsuleCatModels: Partial<Record<string, string>> = {
  "kitten-0": "kitten-plum-glhf",
  "kitten-1": "kitten-rose-pixel-heart",
  "kitten-2": "kitten-midnight-cheeky",
  "kitten-3": "kitten-forest-nine-lives"
}

function createActor(model: string, hidden = false, id = ''): Actor {
  const capsuleCat = model === 'kitten' ? capsuleCatModels[id] : undefined
  const entity = engine.addEntity()
  Transform.create(entity)
  GltfContainer.create(entity, {
    src: 'assets/models/' + (capsuleCat ?? (model==='claw'?'sdk-rom5-claw':model)) + '.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0
  })
  if (clips[model]) {
    Animator.create(entity, {
      states: [...clips[model].map(clip => ({
        clip, playing: false, loop: !/^(Paw|BowShoot|StaffShoot|DaggerStrike|(?:Carry|HammerWalk)(?:Start|Stop))/.test(clip) &&
          !['Strike','StrikeClose','Swing','RingTap','ShipSummon','CloneCast','Break','HammerStrike','HammerLift',
            'LiftOff','Landing','StaffJump','DaggerJump'].includes(clip)
      })),...(model==='ash-bow'?rom2BowReleaseStates():[]),...(model==='ash-dagger'?rom5RopeStrikeStates():[]),...(model==='kitten'?rom5CheerStates():[])]
    })
  }
  if (hidden) VisibilityComponent.create(entity, {visible: false})
  return {entity, visible: !hidden}
}

function hideActor(actor: Actor) {
  if (actor.pose?.clip) Animator.stopAllAnimations(actor.entity)
  VisibilityComponent.createOrReplace(actor.entity, {visible: false})
  actor.visible = false
}

function holdsDaggerCollar(pose?: SdkPlacement) {
  return pose?.model === 'ash-dagger' && pose.clip === 'DaggerStrike' && pose.speed === 0
}

function drawActor(actor: Actor, pose: SdkPlacement, dt: number) {
  const old = actor.pose
  const playback = pose.clip
  drawSdkRom5PadWarning(actor.entity,pose.rom5PadWarning,old?.rom5PadWarning)
  if (pose.runeFinish) applySdkRuneFinish(actor.entity,pose.runeFinish,old?.runeFinish)
  if (pose.staffCharges!==undefined && old?.staffCharges!==pose.staffCharges) {
    const full=pose.staffCharges>=2, charged=pose.staffCharges>0
    const base=charged?1:.48
    GltfNodeModifiers.createOrReplace(actor.entity,{modifiers:[{path:'StaffChargeCrystal',material:{material:{
      $case:'pbr',pbr:{albedoColor:Color4.create(base,base,base,1),metallic:.23,roughness:.27,
        emissiveColor:Color3.fromHexString(full?'#8fffe0':'#24bec1'),emissiveIntensity:full?2.1:charged?.82:0}
    }}}]})
  }
  if (!actor.visible) {
    VisibilityComponent.createOrReplace(actor.entity, {visible: true})
  }
  if (!old || old.x !== pose.x || old.y !== pose.y || old.z !== pose.z ||
      old.yaw !== pose.yaw || old.pitch !== pose.pitch || old.roll !== pose.roll ||
      old.sx !== pose.sx || old.sy !== pose.sy || old.sz !== pose.sz) {
    const tr = Transform.getMutable(actor.entity)
    tr.position = at(pose.x, pose.y, pose.z)
    tr.scale = Vector3.create(pose.sx ?? 1, pose.sy ?? 1, pose.sz ?? 1)
    tr.rotation = Quaternion.fromEulerDegrees((pose.pitch ?? 0) * RAD_TO_DEG,
      180 - pose.yaw * RAD_TO_DEG, -(pose.roll ?? 0) * RAD_TO_DEG)
  }
  if (pose.model === 'forge-crest' && pose.clip) {
    const wallTile = pose.id.startsWith('wall-tile-')
    if (!actor.visible || old?.clip !== pose.clip || wallTile && old?.clipStart !== pose.clipStart) {
      Animator.createOrReplace(actor.entity, {states:[{clip:pose.clip, playing:true, loop:false, shouldReset:true,
        ...(wallTile ? {speed:pose.speed ?? 1} : {})}]})
    }
  } else if (usesSdkEyePitch(pose)) {
    actor.fade=undefined
    drawSdkEyePitch(actor.entity,pose.eyePitch)
  } else if (pose.rom4Pose && pose.clip) {
    drawSdkRom4Pose(actor.entity,pose,old,actor.visible)
    actor.fade=undefined
  } else if (pose.model === 'ash-hammer' && pose.clip === 'HammerStrike' && pose.clipTime === 1.7) {
    if (!actor.visible || old?.clip !== 'HammerStrike' || old.clipTime !== 1.7) {
      Animator.playSingleAnimation(actor.entity, 'Rom5HammerSettled', true)
      const hold = Animator.getClip(actor.entity, 'Rom5HammerSettled')
      hold.weight = 1
      hold.speed = 0
    }
    actor.fade = undefined
  } else if (holdsDaggerCollar(pose)) {
    if (!actor.visible || !holdsDaggerCollar(old) || old?.clipStart !== pose.clipStart) {
      Animator.playSingleAnimation(actor.entity, 'DaggerStrikeCollarHold', true)
      const hold = Animator.getClip(actor.entity, 'DaggerStrikeCollarHold')
      hold.weight = 1
      hold.speed = 0
    }
    actor.fade = undefined
  } else if (drawRom5Cheer(actor.entity,pose,old,actor.visible)) {
    actor.fade = undefined
  } else if (drawRom5RopeStrike(actor.entity,pose,old,actor.visible)) {
    actor.fade = undefined
  } else if (drawRom2BowRelease(actor.entity,pose,old,actor.visible)) {
    actor.fade = undefined
  } else if (playback) {
    const newCapsule = pose.model === 'capsule-pixels' && old?.id !== pose.id
    const start = !actor.visible || newCapsule || holdsDaggerCollar(old) || old?.rom4Pose || old?.clip !== pose.clip || old?.clipStart !== pose.clipStart || (old !== undefined && usesSdkEyePitch(old))
    const fadeFrom=sdkBossFadeFrom(pose,old,actor.visible)
    if (start && fadeFrom) {
      actor.fade = {from:fadeFrom,time:0}
      const incoming = Animator.getClip(actor.entity, playback)
      incoming.playing = true
      incoming.shouldReset = true
    } else if (start) {
      actor.fade = undefined
      Animator.playSingleAnimation(actor.entity, playback, true)
      Animator.getClip(actor.entity, playback).weight = 1
    }
    if (actor.fade) {
      const outgoing = Animator.getClip(actor.entity, actor.fade.from)
      const weight = Math.min(1, actor.fade.time/.14)
      Animator.getClip(actor.entity, playback).weight = weight
      outgoing.weight = 1-weight
      actor.fade.time += dt
      if (weight === 1) { outgoing.playing = false; actor.fade = undefined }
    }
    if (start || old?.speed !== pose.speed) Animator.getClip(actor.entity, playback).speed = pose.speed ?? 1
  } else if (old?.clip && actor.visible) {
    Animator.stopAllAnimations(actor.entity)
  }
  actor.contactElapsed=nextContactClipClock(old,pose,actor.contactElapsed??0,dt,actor.visible)
  if(pose.model==='sdk-ash-staff')actor.staffHaloElapsed=staffHaloClock(old,pose,actor.staffHaloElapsed??0,dt,actor.visible)
  actor.visible = true
  actor.pose = pose
}

function cabinetLights() {
  const srgbToLinear=(value:number)=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4
  const daylight=(hex:string)=>{
    const {r,g,b}=Color4.fromHexString(hex)
    return {keys:[{time:0,color:Color4.create(srgbToLinear(r),srgbToLinear(g),srgbToLinear(b),1)}]}
  }
  // The web scene uses a fixed warm key and separate sky and ground colours.
  SkyboxTime.createOrReplace(engine.RootEntity,{fixedTime:12*3600})
  Skybox.createOrReplace(engine.RootEntity,{skyColors:{
    zenith:daylight('#fff1e4'),horizon:daylight('#f1e9df'),nadir:daylight('#e6dbd3')
  }})
  Sun.createOrReplace(engine.RootEntity,{
    color:daylight('#ffddb0'),intensity:.95,direction:Vector3.normalize(Vector3.create(4,-8,5))
  })
}

// Run after the draw calls, which can add models and replace material overrides.
function disableSceneShadowCasting() {
  for (const [entity] of engine.getEntitiesWith(GltfContainer)) {
    const current = GltfNodeModifiers.getOrNull(entity)?.modifiers
    if (!current) {
      GltfNodeModifiers.create(entity, {modifiers: [{path: '', castShadows: false}]})
      continue
    }
    if (current[0]?.path === '' && current.every(node => node.castShadows === false)) continue

    const modifiers = GltfNodeModifiers.getMutable(entity).modifiers
    const globalIndex = modifiers.findIndex(node => node.path === '')
    if (globalIndex < 0) modifiers.unshift({path: '', castShadows: false})
    else if (globalIndex > 0) modifiers.unshift(...modifiers.splice(globalIndex, 1))
    for (const node of modifiers) node.castShadows = false
  }

  for (const [entity] of engine.getEntitiesWith(MeshRenderer)) {
    const material = Material.getOrNull(entity)?.material
    if (material?.$case === 'pbr') {
      if (material.pbr.castShadows !== false) Material.getFlatMutable(entity).castShadows = false
    } else if (material?.$case === 'unlit') {
      if (material.unlit.castShadows !== false) Material.getFlatMutable(entity).castShadows = false
    } else {
      Material.setPbrMaterial(entity, {castShadows: false})
    }
  }
}

export function main() {
  const battle = createBattle()
  const orbit = orbitStart()
  const eye = engine.addEntity()
  const aim = engine.addEntity()
  Transform.create(eye)
  Transform.create(aim)
  VirtualCamera.create(eye, {lookAtEntity: aim, fov: 56})
  MainCamera.createOrReplace(engine.CameraEntity, {virtualCameraEntity: eye})
  InputModifier.createOrReplace(engine.PlayerEntity, {
    mode: InputModifier.Mode.Standard({disableWalk: true, disableJog: true, disableRun: true, disableJump: true})
  })
  const enclosure = engine.addEntity()
  Transform.create(enclosure, {position: Vector3.create(16, 4, 16)})
  AvatarModifierArea.create(enclosure, {
    area: Vector3.create(32, 12, 32), excludeIds: [],
    modifiers: [AvatarModifierType.AMT_HIDE_AVATARS, AvatarModifierType.AMT_HIDE_NAMETAGS]
  })
  cabinetLights()
  const arrowFX=arrowEffectPool(dragonCapacity*8)
  const weaponContact=createSdkBossContact()
  const drawItemCues=createSdkItemCues(at)
  const drawMembrane=createSdkMembrane(at)
  const drawWallSignals=createWallSignals(at)
  const drawWallCharge=createWallCharge(at)
  const drawCloseStrike=createSdkCloseStrike(at)
  const drawRescueCue=createSdkRescueCue(at)
  const drawEyeLaser=createSdkEyeLaser(at)
  const drawSingleWaveWarning=createSdkSingleWaveWarning(at)
  const drawRom4=createSdkRom4(at)
  const applyRuneFlash=createSdkRom4RuneFlash()
  const staffVfx=createSdkStaffVfx(at)
  const drawStaffHalo=createSdkStaffHalo()
  const drawPawStrike=createSdkPawFX(at)
  const drawShipImpact=createSdkShipImpact(at)

  const actors = new Map<string, Actor>()
  const prepared = new Map<string, Map<string, Actor>>()
  function prepareModels(id: string, ...models: string[]) {
    let variants = prepared.get(id)
    if (!variants) prepared.set(id, variants = new Map())
    for (const model of models) {
      if (!variants.has(model)) variants.set(model, createActor(model, true, id))
    }
  }
  prepareModels('ash', 'ash', 'ash-rom', 'ash-hammer')
  prepareModels('boss-main', 'boss-combat')
  prepareModels('cabinet', 'cabinet', 'sdk-cabinet-runes')
  prepareModels('cabinet-void', 'cabinet-void')
  prepareModels('capsule-break', 'capsule-pixels')
  let preparedRound = 0
  const castLoading=createBossCastLoading(model=>{
    const actor=prepared.get('boss-main')?.get(model)
    return actor&&GltfContainerLoadingState.getOrNull(actor.entity)?.currentState
  })
  const unusedCrests: Actor[] = []
  const unusedOrdinaryCrests: Actor[] = []
  let preparedWallTiles = false
  const speakers = Array.from({length:8},()=>engine.addEntity())
  const stepIndex = { 'ash-footstep': 0, 'boss-footstep': 0 }
  let speakerIndex = 0
  function playSound(clip:string, volume=EFFECTS_VOLUME, position?:Vector3) {
    const speaker = speakers[speakerIndex]
    if(position) Transform.createOrReplace(speaker,{position})
    AudioSource.createOrReplace(speaker,{
      audioClipUrl:'assets/sfx/'+clip+'.mp3', global:!position, playing:true, currentTime:0, volume
    })
    speakerIndex=(speakerIndex+1)%speakers.length
  }
  let dagger=false,use=false,jump=false,restart=false,runeMark=false,debt=0
  const down = (key: InputAction) => inputSystem.isTriggered(key, PointerEventType.PET_DOWN)
  const held = (key: InputAction) => Number(inputSystem.isPressed(key))
  function wantsLook() {
    if (!PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked) {
      PointerLock.createOrReplace(engine.CameraEntity, {isPointerLocked: true})
    }
  }
  const tutorialMonitor=createTutorialMonitor(at)
  const drawParkour=createSdkParkour(at)
  const drawPortrait=createSdkRom5Portrait(at)
  const drawPortraitPeel=createSdkPortraitPeel()
  const drawRom5PadCues=createSdkRom5PadCues(at)
  let renderedView=cameraRig(battle,orbit)
  showCabinetHud(battle,()=>renderedView)
  engine.addSystem(dt => {
    if (down(InputAction.IA_POINTER)) {
      wantsLook()
      if (battle.phase === 'ready') use = true
      else dagger = true
    }
    if (down(InputAction.IA_PRIMARY)) {
      if (battle.phase === 'ready') wantsLook()
      use = true
    }
    if (down(InputAction.IA_SECONDARY)) runeMark = true
    if (down(InputAction.IA_ACTION_6)) restart = true
    if (down(InputAction.IA_JUMP)) jump = true
    if (battle.phase!=='romGuide' && !tutorialMonitor.blocksLook() && PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked) {
      const delta = PrimaryPointerInfo.getOrNull(engine.RootEntity)?.screenDelta
      if (delta) orbitBy(orbit, delta.x, delta.y)
    }
    const frameDt = Math.min(Math.max(0, dt), .15)
    const direction = worldInput(orbit, held(InputAction.IA_RIGHT) - held(InputAction.IA_LEFT),
      held(InputAction.IA_FORWARD) - held(InputAction.IA_BACKWARD))
    debt += frameDt
    let castLoad=castLoading(challengeOf(battle),frameDt,restart||battle.phase==='lost')
    while (debt >= 1 / 60 && castLoad!=='waiting' && castLoad!=='starting') {
      if (restart || battle.phase === 'lost') {
        Object.assign(orbit, orbitStart())
        actors.forEach(hideActor)
        tutorialMonitor.reset()
      }
      cameraRig(battle,orbit)
      updateBattle(battle, 1 / 60, {...direction,jump,use,restart,dagger,runeMark,showRomGuide:true,warnSingleWaves:true})
      dagger=use=jump=restart=runeMark=false
      debt -= 1 / 60
      for(const cue of battle.soundEvents.splice(0)){
        const source = cue==='rune-activate' && challengeOf(battle)?.rom4?.runeGesture?.source
        const clip = audioClips[cue]
        const base = louderCues.has(cue)?ACCENT_VOLUME:EFFECTS_VOLUME
        playSound(clip,fixedMixClips.has(clip)?base:base*1.2,source ? at(source.x,.05,source.z) : undefined)
      }
      castLoad=castLoading(challengeOf(battle),0)
    }
    if(castLoad==='waiting'||castLoad==='starting'){
      debt=0
      dagger=use=jump=runeMark=false
    }
    if (battle.rescued !== preparedRound) {
      preparedRound = battle.rescued
      if (preparedRound === 1 || preparedRound === 2) prepareModels('ash', 'ash-bow')
      if (preparedRound === 1) {
        prepareModels('boss-main', 'clone-cast')
        prepareModels('trial-eye-copy-1-boss', 'boss-combat')
        prepareModels('trial-eye-copy-2-boss', 'boss-combat')
      }
      if (preparedRound === 3 || preparedRound === 4) prepareModels('ash', 'ash-staff', 'sdk-ash-staff')
      if (preparedRound === 2 || preparedRound === 4) {
        prepareModels('boss-main', 'ship-cast')
        prepareModels('companion', 'ship')
      }
      if (preparedRound === 5) {
        prepareModels('ash','ash-dagger')
        prepareModels('rom5-pad-look',...sdkRom5PadModels)
      }
    }
    const active = new Set<string>()
    const shipDrops=sdkShipDropFrame(battle)
    let shipHeight:number|undefined
    let readyWeapon: Placement | undefined
    const portraitAge=(battle.time-(battle.rom5FinishAt??Infinity))/portraitStretch
    const wallRound = challengeOf(battle)?.id === 'bow-eyes'
    const ordinaryWaveRound = battle.rescued === 0 || battle.rescued === 2 || battle.rescued === 4
    if (!ordinaryWaveRound && unusedOrdinaryCrests.length) {
      for (const actor of unusedOrdinaryCrests.splice(0)) engine.removeEntity(actor.entity)
    }
    if (wallRound !== preparedWallTiles) {
      preparedWallTiles = wallRound
      if (wallRound) {
        for (let i = unusedCrests.length; i < 176; i++) unusedCrests.push(createActor('forge-crest', true))
      } else {
        for (const actor of unusedCrests.splice(0)) engine.removeEntity(actor.entity)
      }
    }
    const wallAttack = wallAttackOf(battle)
    const placements = stage(battle).filter(pose =>
      !replacesSdkRom5Hardware(battle,pose.id) &&
      !pose.id.startsWith('close-stamp-') && !pose.id.startsWith('trial-wall-guide-') &&
      (!wallAttack || !pose.id.startsWith('trial-wall-')) &&
      !replacesSdkRom5PadCue(battle,pose) && !replacesEyeLaserPlacement(pose.id))
    if (wallAttack) placements.push(...bakedWallTiles(battle,wallAttack))
    drawWallSignals(battle)
    drawWallCharge(wallAttack)
    drawCloseStrike(battle)
    const hiddenRom5Pads=drawRom5PadCues(battle,placements)
    const rescueCue = placements.find(pose=>pose.id==='cue-lure')
    drawRescueCue(rescueCue)
    const runeInsets=placements.some(placement=>Boolean(placement.runeState))
    const runeRun=challengeOf(battle)
    const runeLink=runeRun?.rom4?rom4RuneLinkFrame(runeRun):undefined
    for (const placement of placements) {
      if(placement.id==='rom2-target'&&rom1TargetOwnsPose(battle,placement.id,UiCanvasInformation.getOrNull(engine.RootEntity)))continue
      if(sdkRom4CollapseOwns(challengeOf(battle),placement.id))continue
      if(staffVfxOwned(placement))continue
      if(placement.id==='cue-lure'||hiddenRom5Pads.has(placement.id))continue
      if(sdkShipDropOwns(shipDrops,placement.id))continue
      if(placement.id==='companion')shipHeight=placement.y
      if (portraitAge>=portraitPhases[0].peel && ['boss-released-boss-held','boss-shadow'].includes(placement.id)) continue
      if(battle.membrane&&placement.id==='rom2-barrier')continue
      const runeFinish=applyRuneFlash(placement,sdkRuneFinish(placement),runeLink)
      let model=runeFinish?.model ?? (placement.staffCharges!==undefined ? 'sdk-ash-staff' :
        runeInsets&&placement.model==='cabinet' ? 'sdk-cabinet-runes' : placement.model)
      let pose:SdkPlacement=model===placement.model?placement:{...placement,model,runeFinish}
      if(rom2BowReleasePose(runeRun,pose))pose={...pose,rom2BowRelease:true}
      if(rom5RopeCutPose(battle,pose))pose={...pose,rom5RopeCut:true}
      const id = model === 'capsule-pixels' ? 'capsule-break' : sdkActorId(pose.id)
      const variants = prepared.get(id)
      let next = variants?.get(model)
      if (id === 'boss-main' && (model === 'clone-cast' || model === 'ship-cast') &&
          (castLoad==='waiting'||castLoad==='fallback'||
           next&&GltfContainerLoadingState.getOrNull(next.entity)?.currentState !== LoadingState.FINISHED)) {
        // Keep the base boss visible whenever this cast was skipped or is waiting for its model.
        const baseBoss = variants?.get('boss-combat')
        if (baseBoss) {
          model = 'boss-combat'
          pose = {...pose, model, clip:'Idle', speed:1, clipTime:undefined, clipStart:undefined}
          next = baseBoss
        }
      }
      let actor = actors.get(id)
      const old = actor?.pose
      if (actor && old && old.model !== model) {
        if (next && actor.visible && GltfContainerLoadingState.getOrNull(next.entity)?.currentState !== LoadingState.FINISHED) {
          const {x, y, z, yaw, pitch, roll} = pose
          drawActor(actor, {...old, x, y, z, yaw, pitch, roll}, frameDt)
          active.add(id)
          continue
        }
        if (variants?.get(old.model) === actor) hideActor(actor)
        else engine.removeEntity(actor.entity)
        actor = undefined
      }
      if (!actor) {
        actor = next ?? (model === 'forge-crest' ? (id.startsWith('wall-tile-') ? unusedCrests : unusedOrdinaryCrests).pop() : undefined) ?? createActor(model, false, id)
        actors.set(id, actor)
      }
      const isAsh = id==='ash'
      if (isAsh || id==='boss-main' || id==='boss-walking') {
        const contact = footstepFrame(actor.visible ? actor.pose : undefined,pose,actor.footstepClock??0,frameDt)
        actor.footstepClock = contact.clock
        if (contact.side && (isAsh ? battle.jumpVelocity===0 : battle.boss.height<.08) &&
            GltfContainerLoadingState.getOrNull(actor.entity)?.currentState===LoadingState.FINISHED) {
          const cue = isAsh ? 'ash-footstep' : 'boss-footstep'
          const variants = audioClips[cue]
          const lateral = contact.side*(isAsh?.095:.21)
          playSound(variants[stepIndex[cue]++%variants.length],FOOTSTEPS_VOLUME,
            at(pose.x+Math.cos(pose.yaw)*lateral,pose.y,pose.z+Math.sin(pose.yaw)*lateral))
        }
      }
      drawActor(actor, pose, frameDt)
      if(pose.weaponCue)readyWeapon=pose
      active.add(id)
    }
    actors.forEach((actor, id) => {
      if (!active.has(id)) {
        if (actor.visible) hideActor(actor)
        if (/^trial-(pursuit-|duel-arrow-|eye-bolt-)/.test(id)) {
          actors.delete(id); engine.removeEntity(actor.entity)
        } else if (actor.pose?.model === 'forge-crest') {
          actors.delete(id)
          if (id.startsWith('wall-tile-')) {
            if (wallRound) unusedCrests.push(actor)
            else engine.removeEntity(actor.entity)
          } else if (ordinaryWaveRound) unusedOrdinaryCrests.push(actor)
          else engine.removeEntity(actor.entity)
        }
      }
    })
    guideSdkRom5PortraitLook(battle,orbit,frameDt)
    const camera = renderedView = tutorialMonitor.camera(cameraRig(battle,orbit),battle,true,frameDt)
    drawSingleWaveWarning(battle)
    drawEyeLaser(battle,camera,owner=>{
      const live=actors.get(owner===0?'boss-main':'trial-eye-copy-'+owner+'-boss')
      return live?.visible?live.entity:undefined
    })
    drawShipImpact(shipDrops,shipHeight,camera)
    const readyContactPose = (owner: number)=>{
      const actor=actors.get(owner?'trial-eye-copy-'+owner+'-boss':'boss-main')
      if(!actor?.visible||!actor.pose||actor.fade||
        GltfContainerLoadingState.getOrNull(actor.entity)?.currentState!==LoadingState.FINISHED)return undefined
      return {...actor.pose,elapsed:actor.contactElapsed??0}
    }
    drawPawStrike(battle,camera,()=>readyContactPose(0))
    drawMembrane(battle)
    const rom4Boss=actors.get('boss-main')
    drawRom4(battle,camera,rom4Boss?.visible&&rom4Boss.pose?.model==='boss-combat'?rom4Boss.entity:undefined)
    const claw=actors.get('claw')
    drawParkour(battle,claw?.visible?claw.entity:undefined)
    const peelBoss=actors.get('boss-released-boss-held')
    const peelAsh=actors.get('ash')
    drawPortraitPeel(battle,[
      peelBoss?.visible&&peelBoss.pose?.model==='boss-held'?peelBoss.entity:undefined,
      peelAsh?.visible&&peelAsh.pose?.model==='ash-hammer'?peelAsh.entity:undefined
    ])
    drawPortrait(battle,placements)
    staffVfx.draw(placements,camera)
    drawStaffHalo(camera,runeRun?.id==='rom-3'?actors.get('ash'):undefined)
    const hitSurface=weaponContact(battle.bossImpacts,battle.time,readyContactPose)
    arrowFX.draw(emit=>staffVfx.sparks.draw(spark=>drawWeaponHits(battle,
      (a,b,width,color)=>emit(at(a.x,a.y,a.z),at(b.x,b.y,b.z),width,color),hitSurface,
      (a,b,width,color)=>spark(at(a.x,a.y,a.z),at(b.x,b.y,b.z),width,color))))
    const cues=arenaCues(battle)
    const visibleItem=(id:string)=>{
      const actor=actors.get(id)
      return actor?.visible?actor.entity:undefined
    }
    const weapon=readyWeapon&&visibleItem(readyWeapon.id)
    drawItemCues(battle.time,cues,{eye:at(camera.eye.x,camera.eye.y,camera.eye.z)},visibleItem('rom-rom-paw'),
      visibleItem('loose-hammer'),readyWeapon&&weapon!==undefined?{placement:readyWeapon,entity:weapon}:undefined)
    Transform.getMutable(eye).position = at(camera.eye.x, camera.eye.y, camera.eye.z)
    Transform.getMutable(aim).position = at(camera.look.x, camera.look.y, camera.look.z)
    disableSceneShadowCasting()
  })
}
