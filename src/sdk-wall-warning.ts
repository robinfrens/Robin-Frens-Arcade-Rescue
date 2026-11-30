import {engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent} from '@dcl/sdk/ecs'
import {Color3, Color4, Vector3} from '@dcl/sdk/math'
import {bowBarrier, bowShelter, playfieldOf} from './arena'
import {arrowEffectPool} from './arrow-pool'
import type {Battle} from './battle'
import {wallApproachWarning, wallAttackOf} from './design-challenges'
import {membraneLoad} from './wave-tiles'

type At = (x: number, y: number, z: number) => Vector3
const bankColumns = 20
const heat = [0x7951b6, 0xb788ed, 0xe8bcff]

export function createWallSignals(at: At, includeBank = true) {
  const strokes = arrowEffectPool((includeBank ? bankColumns : 0) + 4 * 3 * 2 + 4)
  const floor = Array.from({length: 4}, () => {
    const entity = engine.addEntity()
    MeshRenderer.setBox(entity)
    Transform.create(entity)
    VisibilityComponent.create(entity, {visible: false})
    return entity
  })
  return (battle?: Battle) => {
    const attack = battle && wallAttackOf(battle)
    const warning = attack?.warning ?? (battle ? wallApproachWarning(battle) : 0)
    const field = battle && playfieldOf(battle)
    const near = field?.nearZ ?? 0
    const wall = bowBarrier.z
    const visible = !!field && warning > .005
    for (const entity of floor) {
      if (VisibilityComponent.get(entity).visible !== visible) VisibilityComponent.getMutable(entity).visible = visible
    }
    if (field && visible) {
      const {halfX} = field
      const {x, z, halfX: safeX, halfZ: safeZ} = bowShelter
      const rectangles = [
        [-halfX, x - safeX, near, wall], [x + safeX, halfX, near, wall],
        [x - safeX, x + safeX, near, z - safeZ], [x - safeX, x + safeX, z + safeZ, wall]
      ]
      rectangles.forEach(([x0, x1, z0, z1], index) => {
        const tr = Transform.getMutable(floor[index])
        tr.position = at((x0 + x1) / 2, .005, (z0 + z1) / 2)
        tr.scale = Vector3.create(x1 - x0, .004, z1 - z0)
        Material.setPbrMaterial(floor[index], {
          albedoColor: Color4.create(.8, .17, .038, .15 * warning), emissiveColor: Color3.create(.65,.12,.025),
          emissiveIntensity: .08, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
        })
      })
    }
    strokes.draw(emit => {
      if (includeBank && attack && attack.age >= attack.contactAt && attack.age <= attack.releases[attack.releases.length - 1] + .23) {
        const {halfX} = attack
        const step = 2 * halfX / bankColumns
        for (let i = 0; i < bankColumns; i++) {
          const x = -halfX + (i + .5) * step
          const load = membraneLoad(attack, x)
          if (load <= .008) continue
          const color = heat[Math.min(2, Math.floor(load * 3))]
          const height = .021 + .23 * load
          const shift = .028 + .10 * load
          emit(at(x - step / 2, height, wall - shift), at(x + step / 2, height, wall - shift), .015 + .055 * load, color)
        }
      }
      if (!battle || !visible) return
      const {x, z, halfX: sx, halfZ: sz} = bowShelter
      const rim = [at(x-sx,.02,z-sz), at(x+sx,.02,z-sz), at(x+sx,.02,z+sz), at(x-sx,.02,z+sz)]
      rim.forEach((point, i) => emit(point, rim[(i+1)%rim.length], .018 * warning, 0x79edd1))
      for (const xx of [-7, -4, 4, 7]) for (const zz of [near+.8, z, wall-.7]) {
        const dx = x - xx, dz = z - zz, length = Math.hypot(dx,dz)
        const ux = dx / length, uz = dz / length
        const move = (battle.time * 1.5 + Math.abs(xx) * .2) % .9
        const ax = xx + ux * move, az = zz + uz * move
        const tip = at(ax + .48 * ux, .025, az + .48 * uz)
        for (const s of [-1, 1]) emit(at(ax + s * uz * .23, .025, az - s * ux * .23), tip,
          .028 * warning, 0xe78649)
      }
    })
  }
}
