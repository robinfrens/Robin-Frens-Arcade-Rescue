import {playfieldOf} from './arena'
import type {Battle} from './battle'
import {wallAttackOf, wallWave} from './design-challenges'
import type {Placement} from './stage'

const tileSize = 1.95 / 2
const bakedSpeed = 4.65
type Attack = NonNullable<ReturnType<typeof wallAttackOf>>
type Tile = {x: number; z: number; width: number; depth: number; id: string}
type Crest = {arrival: number; released: number; speed: number; dx: number; dz: number}

function crestAt(age: number, candidates: Crest[]) {
  const active = candidates.filter(({arrival, speed, released}) =>
    age >= Math.max(released, arrival - 1 / speed) && age < arrival + 1 / speed)
  return active.reduce<Crest | undefined>((nearest, crest) =>
    !nearest || Math.abs(crest.arrival - age) < Math.abs(nearest.arrival - age) ? crest : nearest, undefined)
}

function placeTile(tile: Tile, crest: Crest, candidates: Crest[], startedAt: number): Placement {
  const {dx, dz, speed, released, arrival} = crest
  const angle = Math.atan2(dx, -dz)
  const yaw = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2)
  const direction = 2 + Math.round((angle - yaw) / (Math.PI / 8))
  const quarterTurn = Math.abs(Math.sin(yaw)) > .5
  let start = Math.max(released, arrival - 1 / speed)
  // If another ring already covers this tile, quantize the lead at the point they exchange it.
  for (const earlier of candidates) {
    if (earlier.arrival >= arrival) continue
    const handover = (earlier.arrival + arrival) / 2
    if (earlier.arrival + 1 / earlier.speed > handover) start = Math.max(start, handover)
  }
  const lead = Math.min(4, Math.max(0, Math.round((arrival - start) * speed * 4)))
  return {id: tile.id, model: 'forge-crest', x: tile.x, y: -.002, z: tile.z, yaw,
    sx: (quarterTurn ? tile.depth : tile.width) / tileSize,
    sz: (quarterTurn ? tile.width : tile.depth) / tileSize,
    clip: `Crest_${direction}_${lead}`, clipStart: startedAt + arrival, speed: speed / bakedSpeed}
}

export function bakedWallTiles(b: Battle, attack = wallAttackOf(b)): Placement[] {
  if (!attack || attack.age < attack.contactAt) return []
  const {age, contactAt, wall, near, halfX, centers, releases, startedAt} = attack
  const incoming = age < releases[0]
  // Grid sides are separate. All four corners of any tile remain on one side of the membrane.
  const lo = incoming ? wall : near
  const hi = incoming ? playfieldOf(b).farZ : wall
  const rows = Math.ceil((hi - lo) / tileSize), cols = Math.ceil(2 * halfX / tileSize)
  const depth = (hi - lo) / rows, width = 2 * halfX / cols
  const tiles: Placement[] = []
  for (let row = 0; row < rows; row++) {
    const z = lo + (row + .5) * depth
    for (let col = 0; col < cols; col++) {
      const x = -halfX + (col + .5) * width
      const candidates = incoming ? centers.map(center => {
        const dx = x - center.x, dz = z - center.z
        return {dx, dz, released: contactAt, speed: wallWave.incomingSpeed,
          arrival: contactAt + (Math.hypot(dx, dz) - wallWave.startRadius) / wallWave.incomingSpeed}
      }) : releases.map(released => ({dx: 0, dz: -1, released, speed: wallWave.speed,
        arrival: released + (wall - z) / wallWave.speed}))
      const crest = crestAt(age, candidates)
      if (!crest) continue
      const id = `wall-tile-${incoming ? 'in' : 'out'}-${row}-${col}`
      tiles.push(placeTile({x, z, width, depth, id}, crest, candidates, startedAt))
    }
  }
  return tiles
}

export function membraneLoad(attack: Attack, x: number) {
  return attack.centers.reduce((sum, center, index) => {
    const gap = Math.hypot(x - center.x, center.z - attack.wall)
    const t = Math.max(0, Math.min(1, (attack.radius - gap + .14) / .39))
    return sum + t * t * (3 - 2 * t) * attack.retained[index] / 3
  }, 0)
}
