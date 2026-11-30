import {gatePose,gateProgress,gateRope,gateRow} from "./rom5/route"
import {clawContact,clawCollarWork} from "./rom5/chains"
import {clawLatch} from './battle'
import {victoryWalk} from "./rom5/victory"
import { stage as roundStage } from './round-stage'
import { bowTimeScale, challengeOf, runeSpots, wallAttackOf } from './design-challenges'
import { rom1Duel } from './rom1-duel'
import { closeStrike, hammerPeak, hammerPoint, hammerStart, waveCastSpeed, waveGripTime, type Battle } from './battle'
import { hammerStrikeView } from './effects'
import type { Placement as BasePose } from './game-stage'
import ring from './boss-combat.json'
import { shipPosition, shipSummonDuration, shipSummonSpeed } from './ship'
import { bowBarrier, playfieldOf, receiverMouth, starterShelf, weaponDelivery, weaponForRom } from './arena'
import { deliveryPose, hatch } from './delivery-motion.mjs'
import { shieldAirPose,shieldGroundPose,shieldVolume,shieldCenterY,type GroundPose } from './rom4-state'
import { enteringLaserRound } from './rom2-membrane'
import { pawClip } from './paw-strike'
import { carryPose } from './carry-motion'
export { cameraRig, orbitStart, orbitBy, worldInput } from './round-stage'

export type Placement = BasePose & {runeState?:string; runePulse?:number; eyePitch?:number; label?:string;
  poseFrom?:GroundPose['from']; rom4Pose?:boolean; rom4Rune?:boolean;
  staffCharges?:number; weaponCue?:{age:number;bottom:number;top:number}}
export function arenaCues(b: Battle) {
  return {
    onShelf:b.phase==='ready'&&!b.hasRom,
    atReader:b.phase==='ready'&&b.hasRom || b.phase==='carryRom',
    hammer:!b.hasHammer&&!b.hammerAction&&(b.phase==='lift'&&b.phaseTime>=.70 || b.phase==='kneel')
  }
}
function replaceModel(p: Placement, model: string) {
  p.model = model
  p.id += '-'+model
}
export function stage(b: Battle, includeWaves = true): Placement[] {
  const run = challengeOf(b)
  const action = b.hammerAction
  const acting = action && action.time >= action.alignTime
  const dropWeapon=b.phase==='drop'?weaponForRom(b.rescued):undefined
  const bow = run?.id==='rom-1'||run?.id==='bow-eyes'||dropWeapon==='bow'
  const staff=run?.id==='rom-3'||run?.id==='runes'||dropWeapon==='staff'
  const dagger=b.phase==='finalTransit'||!!b.hammerTrial
  const shipAge=run?.id==='rom-1'&&run.ranged?.summonAt!==undefined?run.time-run.ranged.summonAt:-1
  const rom4ShipAge=run?.rom4?run.time-run.rom4.summonAt:-1
  const wallAttack=wallAttackOf(b)
  const poses: Placement[] = []
  for (const item of roundStage(b,includeWaves) as Placement[]) {
    const p = {...item}
    if (['slot-guide','hammer-guide','lock','signal'].includes(p.id))continue
    if(run?.rom4&&p.runeState){p.runePulse=.5;p.rom4Rune=true}
    if (p.id==='ash' && !run && b.pawCooldown>0 && ['chase','mark','closing'].includes(b.phase)) {
      const strike=b.pawStrikes?.[b.pawStrikes.length-1]
      if(strike){
        p.clip=pawClip(strike.move,strike.running)
        p.clipStart=strike.startedAt
        p.clipTime=b.time-strike.startedAt
      } else p.clip=`Paw${(b.pawMove+2)%3}${b.pawRun?'Run':'Idle'}`
    }
    if (p.id.startsWith('trial-floor-blast-') && run?.bowRound) {
      const owner=Number(p.id.split('-')[3])
      const center=run.bowRound.blastCenters?.[owner]
      if(center)Object.assign(p,center)
    }
    if (p.model==='rom') {
      const number = b.phase==='ready' ? 0 : b.rescued
      if (number===5) replaceModel(p,'rom-dagger')
      else if (number < 5) replaceModel(p,number===0?'rom-paw':number<=2?'rom-bow':'rom-staff')
    }
    if (p.id==='loose-hammer' && (b.hasHammer || acting || victoryWalk(b))) continue
    if (p.id==='ash' && (b.hasHammer || acting)) {
      replaceModel(p,'ash-hammer')
      p.clip=acting ? action.kind==='lift' ? 'HammerLift' : 'HammerStrike'
        : b.swing>.01 ? 'HammerStrike' : b.moving ? 'HammerWalk' : 'HammerHold'
      if(!acting&&b.swing<=.01)Object.assign(p,carryPose('hammer',b.carryMotion))
      if (acting && (action.kind==='unlock' || action.kind==='finish' && b.rom5HeldFinal)) p.clipTime=action.time-action.alignTime
      if (b.phase==='won' && b.rom5FinishAt!==undefined) {
        p.clip='HammerStrike'
        p.clipTime=1.7
      }
    }
    if (p.id==='ash' && bow) {
      replaceModel(p,'ash-bow')
      if(run?.bowShot){
        p.clip=run.bowShot.moving?'BowShootRun':'BowShoot'
        p.clipTime=run.bowShot.age
        p.clipStart=run.bowShot.start
        p.speed=bowTimeScale(run)
        p.yaw=Math.PI-(run.yaw??b.player.yaw)
      } else p.clip=b.moving?'BowRun':'BowIdle'
    }
    if (p.id==='ash' && staff) {
      replaceModel(p,'ash-staff')
      if (run?.id==='rom-3') p.staffCharges=run.ranged?.staff?.charges
      if(run?.staffShot) {
        p.clip=run.staffShot.moving?'StaffShootRun':'StaffShoot'
        p.clipTime=run.staffShot.age
        p.clipStart=run.staffShot.start
        p.yaw=Math.PI-(run.yaw??b.player.yaw)
      } else if(run?.rom4?.runeGesture){
        const motion=run.rom4.runeGesture
        p.clip=motion.moving?'StaffShootRun':'StaffShoot'
        p.clipTime=motion.age
        p.clipStart=motion.start
        p.yaw=Math.PI-(run.yaw??b.player.yaw)
      } else p.clip=b.player.height>.075?'StaffJump':b.moving?'StaffRun':'StaffIdle'
      if(run?.rom4)p.staffCharges=2
    }
    if (p.id==='ash' && dagger) {
      replaceModel(p,'ash-dagger')
      const parkour=b.hammerTrial?.parkour
      const cut=parkour?.swingAt ?? b.hammerTrial?.cutAt
      const airborne=parkour ? b.jumpVelocity!==0 : b.player.height>.075
      const age=b.time-(cut??-Infinity)
      const clipTime=parkour?.clawStrike && age>clawContact.seconds ? Math.max(clawContact.seconds,age-clawCollarWork) : age
      if (clipTime<.48) {
        p.clip=parkour?.swingMoving?'DaggerStrikeRun':'DaggerStrike'
        p.clipTime=clipTime
        p.clipStart=cut
        if (parkour?.clawStrike && age>clawContact.seconds && age<clawContact.seconds+clawCollarWork) p.speed=0
      } else p.clip=airborne?'DaggerJump':b.moving?'DaggerRun':'DaggerIdle'
    }
    if (p.id==='boss-released' || p.id==='hammer-caster') {
      const captured = b.rom5HeldFinal || ['lift','hammer','pickupRom','carryRom','romGuide','weaponDelivery','finalTransit'].includes(b.phase) || !!b.hammerTrial
      replaceModel(p,captured?'boss-held':'boss-unarmed')
      if (captured) {p.y=b.boss.height;p.pitch=0;p.clip=undefined}
    }
    if (p.id==='cast-hammer' && b.hammerTrial?.parkour) continue
    if (p.id==='cast-hammer') {
      replaceModel(p,'claw-finger')
      Object.assign(p,{...hammerPoint,y:hammerPeak,pitch:0,roll:0,yaw:0,sx:.7,sy:.7,sz:.7})
    }
    if (p.id==='boss-armed' || p.id==='boss-walking') {
      if (!run || run.id==='rom-3' || run.id==='runes' || run.id==='bow-eyes'&&run.campaign ||
          run.id==='rom-1'&&(shipAge<0||shipAge>=shipSummonDuration)) {
        p.id='boss-main'
        p.model='boss-combat'
        if (p.clip==='Strike') p.clip='StrikeClose'
        if (run?.id==='rom-3' && b.attack==='swing') {
          p.speed=3
          p.clipStart=run.ranged?.staff?.punish?.start
        }
        if ((!run || run.id==='rom-1' || run.rom4) && b.attack==='wave') {
          p.clip='RingTap';p.speed=waveCastSpeed;p.clipTime=b.attackTime*waveCastSpeed
        }
        if (run?.id==='runes' && (run.beat==='void'||run.beat==='restore')) {
          p.y=0
          p.clip=run.beat==='restore'?'Landing':run.elapsed<2.10?'LiftOff':'Hover'
        }
      }
    }
    if (shipAge>=0 && shipAge<shipSummonDuration && (p.model==='boss' || p.model==='boss-chase')) {
      p.id='boss-ship-cast';p.model='ship-cast';p.clip='ShipSummon';p.speed=shipSummonSpeed;p.clipTime=shipAge*shipSummonSpeed
    }
    if(run?.rom4&&p.id==='boss-main'){
      if(rom4ShipAge>=0&&rom4ShipAge<shipSummonDuration){
        Object.assign(p,{id:'boss-ship-cast',model:'ship-cast',clip:'ShipSummon',speed:shipSummonSpeed,clipTime:rom4ShipAge*shipSummonSpeed})
      } else {
        const air=shieldAirPose(run),ground=shieldGroundPose(run)
        const pose=air??ground
        if(pose){
          p.y=0;p.clip=pose.clip;p.clipTime=pose.time;p.poseFrom=air?undefined:ground?.from;p.rom4Pose=true
          if(!air&&pose.clip==='LiftOff')p.speed=0
        }
      }
    }
    if (run?.bowRound && (p.id==='eye-boss' || p.id.includes('eye-copy-'))) {
      if(run.beat==='clone-cast'&&p.id==='eye-boss') {
        replaceModel(p,'clone-cast');p.clip='CloneCast';p.speed=rom1Duel.cloneCastRate;p.clipTime=run.elapsed*p.speed
        delete p.eyePitch
      }
      const grip=waveGripTime*waveCastSpeed
      const sinceHit=run.time-run.bowRound.blastAt
      const speed=wallAttack ? sinceHit<0 ? waveCastSpeed*rom1Duel.hammerCastRate :
        (grip-ring.contact)/(wallAttack.aimAt-wallAttack.contactAt) : 1
      const clipTime=ring.contact+sinceHit*speed
      const hammering=wallAttack || !run.campaign&&clipTime<=ring.returnAt&&['stations','copy-volley'].includes(run.beat)
      if (clipTime>=-1e-8 && hammering) {
        replaceModel(p,'boss-combat');p.clip='RingTap';p.speed=clipTime<grip-1e-8?speed:0;p.clipTime=Math.max(0,Math.min(clipTime,grip))
        delete p.eyePitch
      }
      if(run.campaign&&p.model==='boss')p.model='boss-combat'
    }
    if (run?.id==='bow-eyes' && p.id.startsWith('trial-duel-center-')) continue
    if (p.id.startsWith('trial-bow-string-') || p.id.startsWith('trial-bow-grip-') ||
        p.id.startsWith('trial-staff-tip-') || staff && p.id.startsWith('trial-staff-sample') ||
        bow && p.id.startsWith('trial-bow-sample')) continue
    if (p.id.startsWith('trial-bow-sample') || p.id.startsWith('trial-staff-sample')) {
      replaceModel(p,p.id.startsWith('trial-bow')?'bow':'staff');p.sx=p.sy=p.sz=1;p.pitch=0;p.y=b.player.height+.77
    }
    if (p.id.startsWith('trial-duel-arrow-')) {
      const staff = p.model==='paw-bolt'||!!run?.ranged?.staff
      if(p.model!=='arrow'&&p.model!=='paw-bolt')replaceModel(p,staff?'paw-bolt':'arrow')
      p.sx=p.sy=p.sz=staff?2:1
      if (!staff) { p.yaw+=Math.PI/2; p.roll=p.pitch; p.pitch=0 }
    }
    if ((run?.id==='rom-1'||run?.rom4) && p.id.startsWith('trial-pursuit-') && p.id.includes('-orb-')) {
      replaceModel(p,'print');p.sx=p.sy=p.sz=1.7;p.pitch=-.45
    }
    poses.push(p)
  }
  const target=run?.id==='bow-eyes'?run.duel?.target:undefined
  if (target) {
    const eye=run?.view?.eye ?? {...b.player,y:1.6}
    const dx=eye.x-target.center.x,dy=eye.y-target.center.y,dz=eye.z-target.center.z
    const offset=.08/(Math.hypot(dx,dy,dz)||1)
    poses.push({id:'rom2-target',model:'rom-target-ring',x:target.center.x+offset*dx,
      y:target.center.y+offset*dy,z:target.center.z+offset*dz,
      yaw:Math.atan2(dx,-dz),pitch:-Math.atan2(dy,Math.hypot(dx,dz)),
      sx:target.radius,sy:target.radius})
  }
  if (run?.id==='rom-1' && shipAge>=shipSummonDuration && (run.beat==='start'||run.beat==='finish-attack')) {
    poses.push({id:'companion',model:'ship',...shipPosition(b.boss,shipAge-shipSummonDuration)})
  }
  if(run?.rom4&&rom4ShipAge>=shipSummonDuration){
    const ship=shipPosition(b.boss,rom4ShipAge-shipSummonDuration)
    poses.push({id:'companion',model:'ship',...ship,y:ship.y+shieldVolume(b,run).y-shieldCenterY})
  }
  if (b.shipEnd) {
    const {startedAt,...pose}=b.shipEnd
    poses.push({id:'companion-end',model:'ship-end',...pose,clip:'Break',clipTime:b.time-startedAt})
  }
  const returning=b.returningWeapon
  if(returning) {
    const u=Math.min(1,(b.time-returning.startedAt)/.66), movement=u*u*(3-2*u)
    const size=1-Math.max(0,(u-.72)/.28)**2
    poses.push({id:'weapon-return',model:returning.model,
      x:returning.x+(receiverMouth.x-returning.x)*movement,
      z:returning.z+(receiverMouth.z-returning.z)*movement,
      y:returning.y+(.64-returning.y)*movement+Math.sin(Math.PI*u)*.43,
      yaw:returning.yaw+(Math.PI/2-returning.yaw)*movement,
      pitch:returning.pitch*(1-movement)-.78*Math.sin(Math.PI*u),roll:returning.roll*(1-movement),
      sx:size,sy:size,sz:size})
  }
  const delivery=b.phase==='weaponDelivery' && weaponForRom(b.rescued)
  const closing=!delivery && (b.phase==='drop' && !!weaponForRom(b.rescued) || b.phase==='finalTransit')
  const deliveryTime=delivery ? b.phaseTime : closing ? Math.max(0,weaponDelivery.time-3.4*b.phaseTime) : 0
  const weapon=weaponForRom(b.rescued)??'bow'
  const [bottom,top]={bow:[-.38115,.48528],staff:[-.32295,.87963],dagger:[-.092,.30914]}[weapon]
  const mechanism=deliveryPose(deliveryTime,bottom,top)
  poses.push({id:'hatch-housing',model:'hatch-housing',...hatch,yaw:0})
  for(const side of [-1,1]) {
    const name='hatch-shutter-'+(side<0?'left':'right')
    poses.push({id:name,model:name,...hatch,x:hatch.x+side*(.0007+mechanism.open*(hatch.radius+.008)),yaw:0})
  }
  poses.push({id:'hatch-lift',model:'hatch-lift',...hatch,y:mechanism.supportY,yaw:0})
  if (delivery || b.phase==='romGuide') {
    const model=weapon==='bow'?'rom-bow':weapon==='staff'?'rom-staff':'rom-dagger'
    const feed = b.phase==='romGuide' ? deliveryPose(b.phaseTime,bottom,top) : mechanism
    if (!b.romGuideRespawn && feed.romVisible && (b.phase==='romGuide'||!b.romGuideSeen)) {
      poses.push({id:'dispenser-rom',model,x:feed.romX,y:.640,z:receiverMouth.z,yaw:Math.PI/2,pitch:-Math.PI/2})
    }
  }
  if (delivery) {
    const age=mechanism.ready?deliveryTime-weaponDelivery.time:-1
    poses.push({id:'weapon-delivery-'+delivery,model:delivery,x:hatch.x,z:hatch.z,
      y:mechanism.gripY,yaw:Math.PI/2+Math.max(0,age)*1.55,weaponCue:{age,bottom,top}})
  }
  if ((b.rescued===3||b.rescued===4) && (b.phase==='weaponDelivery'||b.phase==='drop')) {
    runeSpots.forEach((at,i)=>poses.push(runePlacement(at,i)))
  }
  const strike=includeWaves?hammerStrikeView(b):undefined
  if (strike?.showWarning) {
    const {aim,boss}=strike
    const dx=aim.x-boss.x, dz=aim.z-boss.z
    const root=closeStrike.reach**2-dx**2-dz**2
    const outline=Array.from({length:24},(_,i)=>{
      const angle=i*Math.PI/12, x=Math.cos(angle), z=Math.sin(angle)
      const dot=dx*x+dz*z
      const r=Math.min(closeStrike.radius,Math.sqrt(Math.max(0,dot*dot+root))-dot)
      return {x:aim.x+r*x,z:aim.z+r*z}
    })
    for (let i=0;i<outline.length;i++) {
      const a=outline[i], c=outline[(i+1)%outline.length]
      poses.push({id:'close-stamp-'+i,model:'sample-amber',x:(a.x+c.x)/2,y:.017,z:(a.z+c.z)/2,
        sx:Math.hypot(c.x-a.x,c.z-a.z)/1.95,sy:.1,sz:.025,yaw:Math.atan2(c.z-a.z,c.x-a.x)})
    }
  }
  if (run?.bowRound || enteringLaserRound(b)) {
    const field=playfieldOf(b)
    poses.push({id:'rom2-barrier',model:'rom2-barrier',x:0,y:0,z:bowBarrier.z,yaw:0,sx:2*field.halfX/bowBarrier.width})
  } else if (!run) {
    const cue=(model:string,at:{x:number;z:number},y:number)=>poses.push({id:model,model,...at,y,yaw:0})
    if(b.phase==='mark'||b.phase==='closing')cue('cue-lure',b.trap,.034)
  }
  if (b.hammerTrial?.entryPending) {
    poses.push({id:'climb-entry-marker',model:'target',...hammerStart,y:.033,yaw:b.time,sx:.8,sz:.8})
  }
  const trial=b.hammerTrial
  if (trial?.parkour && !trial.entryPending && trial.step==='cast') {
    const row=trial.highestRow+1
    const starter=trial.platforms[0]
    if (!trial.parkour.chains) for (const [side,hook] of gateRope(trial,0).hooks.entries()) {
      const y=hook.y+.06
      poses.push({id:'starter-rail-'+side,model:'sample-slate',x:hook.x,z:hook.z,y,yaw:0,sx:.16,sy:y/.19,sz:.21})
      poses.push({id:'starter-stop-'+side,model:'sample-slate',x:hook.x+(side===0?.12:-.12),z:hook.z,y:starter.y-.19,
        yaw:0,sx:.33,sy:1.26,sz:.30})
    }
    if (gateRow(row,trial) && gateProgress(trial,row)<1) {
      const {board,pad,pitch,roll}=gatePose(trial,row)
      poses.push({id:row===0?'held-start-platform':'folded-trap',model:'platform-active',
        ...board,yaw:0,pitch,roll,sx:pad.halfX*2,sz:pad.halfZ*2})
    }
    const ready=trial.highestRow===trial.platforms.length-1
    if (!trial.parkour.chains) poses.push({id:'parkour-latch',model:ready?'sample-cyan':'sample-amber',...clawLatch,
      yaw:0,sx:.28,sy:.92,sz:.34})
  }
  return poses
}

export function runePlacement(at:{x:number;z:number},i:number): Placement {
  return {id:'trial-rune-island-'+i+'-rune-'+(i+1),model:'rune-'+(i+1),...at,y:.005,yaw:0,sx:2.24,sz:2.24,runeState:'idle'}
}

