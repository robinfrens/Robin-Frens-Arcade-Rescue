import {canCutChain} from './rom5/chains'
import {gateInReach} from './rom5/route'
import { weaponForRom } from './arena'
import { canStrikeHammer, type Battle } from './battle'
import { challengeOf, staffTeleportMode } from './design-challenges'

export const weaponNames={paw:'Paws',bow:'Bow',staff:'Staff',dagger:'Dagger'}
type Weapon = keyof typeof weaponNames
export type WeaponHud = {weapon:Weapon;canAttack:boolean;charges?:number|'unlimited';mode?:ReturnType<typeof staffTeleportMode>}
export const teleportIcons={inactive:'rune-idle',mark:'rune-mark',locked:'rune-locked',ready:'rune-ready'} as const

export function weaponHud(b:Battle):WeaponHud|undefined {
  if(b.hasHammer||b.hammerAction||b.hasRom||!b.hearts)return
  if(b.hammerTrial||b.phase==='finalTransit'){
    const trial=b.hammerTrial
    const progress=trial?.parkour
    const next=(trial?.highestRow??-1)+1
    const ready=progress && b.time-(progress.swingAt??-Infinity)>=.48
    return {weapon:'dagger',canAttack:b.phase!=='finalTransit' && !trial?.entryPending &&
      (canStrikeHammer(b) || !!ready && (canCutChain(b) ||
        progress.cuts[next]===undefined && gateInReach(b,next)))}
  }
  if(b.rom5HeldFinal)return
  const run=challengeOf(b)
  if(run&&!run.outcome){
    const staff=run.ranged?.staff
    if(staff||run.rom4)return {weapon:'staff',
      charges:staff?.charges??'unlimited',canAttack:staff ? staff.charges>0 : run.hits<2,mode:staffTeleportMode(b,run)}
    if(run.id==='bow-eyes'||run.id==='rom-1')return {weapon:'bow',
      canAttack:run.beat!=='clone-cast'&&run.beat!=='finish-attack'&&
        (run.beat!=='stations'||!!run.bowRound?.wallVolleyFired)}
  }
  if(b.phase==='drop'){
    const weapon=weaponForRom(b.rescued)
    if(weapon==='staff')return {weapon,canAttack:false,charges:b.rescued===4?'unlimited':0,mode:'inactive'}
    if(weapon)return {weapon,canAttack:false}
  }
  if(!run&&!b.shield&&(b.phase==='chase'||b.phase==='mark'||b.phase==='closing'))return {weapon:'paw',canAttack:true}
}

export function teleportLabel(mode:WeaponHud['mode']) {
  return mode==='locked'||mode==='ready'?'Teleport Back':'Set Teleport'
}
