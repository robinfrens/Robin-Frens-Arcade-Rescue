import { closeStrike, closeStrikeActive, type Battle, type Point } from './battle'
import type { Placement } from './stage'
import { playfieldOf } from './arena'

type Place = (id: string, model: string, at: Point, y: number, props: Partial<Placement>) => void
const size = (scale: number) => ({ sx: scale, sy: scale, sz: scale })

export function hammerStrikeView(b: Battle) {
  if(!closeStrikeActive(b))return
  const age=b.attackTime-closeStrike.flight-(b.attack==='windup'?closeStrike.release:0)
  return {aim:b.aim,boss:b.boss,age,showWarning:age<.31}
}

function placeFloorWave(b: Battle, wave: Battle['waves'][number], index: number, place: Place) {
  const field = playfieldOf(b), block = 1.95 / 2
  const cols = Math.ceil(2 * field.halfX / block), rows = Math.ceil((field.farZ - field.nearZ) / block)
  const width = 2 * field.halfX / cols, depth = (field.farZ - field.nearZ) / rows
  for (let row = 0; row < rows; row++) {
    const z = field.nearZ + (row + .5) * depth
    for (let col = 0; col < cols; col++) {
      const x = -field.halfX + (col + .5) * width
      const dx = x - wave.x, dz = z - wave.z
      const distance = Math.hypot(dx, dz)
      if (Math.abs(distance - wave.radius) > 1) continue
      const angle = Math.atan2(dx, -dz)
      const yaw = Math.round(angle / (Math.PI / 2)) * Math.PI / 2
      const direction = 2 + Math.round((angle - yaw) / (Math.PI / 8))
      const lead = Math.round(4 * Math.min(1, distance))
      const quarterTurn = Math.abs(Math.sin(yaw)) > .5
      place(`crest-${index}-${row}-${col}`, 'forge-crest', {x,z}, -.002, {
        yaw, sx:(quarterTurn ? depth : width)/block, sz:(quarterTurn ? width : depth)/block,
        clip:`Crest_${direction}_${lead}`
      })
    }
  }
}

export function placeCombatSignals(b: Battle, place: Place, includeWaveModels = true) {
  const { phase, boss } = b
  if (phase === 'mark' || phase === 'closing') {
    const scale = 1.17 + .055 * Math.sin(b.time * (phase === 'closing' ? 21 : 9))
    place('lock', 'target', b.trap, .045, { ...size(scale), yaw: .57 * b.time })
    if (!b.pushed && b.target >= 0) place('signal', 'target', b.capsules[b.target], .265, size(.61))
  }
  const chasing = phase === 'chase' || phase === 'mark'
  if (b.shield && chasing && b.attack === 'windup') {
    place('aim', 'target', b.aim, .048, size(closeStrike.radius))
  }
  if (includeWaveModels) b.waves.forEach((wave, i) => placeFloorWave(b, wave, i, place))
  if (phase === 'drop' && b.landed && b.phaseTime < 1.27) {
    const progress = Math.max(0, Math.min(1, (b.phaseTime - .82) / .45))
    place('landing', 'wave', boss, .055, size(.6 + 2.15 * progress))
  }
}
