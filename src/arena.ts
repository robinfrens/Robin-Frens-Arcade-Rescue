import { hatch } from './delivery-motion.mjs'
import { platform, wall } from './rom2-layout.mjs'

export interface Playfield { halfX: number; nearZ: number; farZ: number }

// Mouth and tray on the near pane of the left wall, in gameplay coordinates.
export const receiverMouth = { x: -9.054, z: -5.2975 } as const
export const starterShelf = { x: receiverMouth.x - .156, z: receiverMouth.z + 1.19 }
export const bowBarrier = { z:wall.z, clearance:wall.playerClearance, width:wall.width }
export const bowShelter = platform
export { supportAt as bowShelterSupport } from './rom2-layout.mjs'
export const ashStart = { x: -5.85, z: receiverMouth.z, yaw: -Math.PI / 2 }
export const weaponDelivery = {
  to: hatch,
  time: 1.82
}
export const campaignRoundIds = ['bow-eyes','rom-1','rom-3','runes'] as const
export function weaponForRom(number: number) {
  return number>=1&&number<=2?'bow':number>=3&&number<=4?'staff':number===5?'dagger':undefined
}

export function stopAtReceiver(p: { x:number; z:number }, clearanceX: number, clearanceZ: number) {
  const front = receiverMouth.x + .05 + clearanceX
  const left = receiverMouth.z - .765 - clearanceZ, right = starterShelf.z + .47 + clearanceZ
  if (p.x >= front || p.z <= left || p.z >= right) return
  const side = p.z-left < right-p.z ? left : right
  if (Math.abs(side-p.z) < front-p.x) p.z = side
  else p.x = front
}

const mainPlayfield: Playfield = { halfX: 9.75, nearZ: -9.62, farZ: 7.93 }
// Browser previews of older cabinets can lack embedded playable bounds.
export const legacyPlayfield: Playfield = { halfX: 9.20, nearZ: -7.93, farZ: 7.93 }

export function playfieldOf(state: object & { playfield?: Playfield }): Playfield {
  return state.playfield ?? mainPlayfield
}


export const bossSegments = 6
