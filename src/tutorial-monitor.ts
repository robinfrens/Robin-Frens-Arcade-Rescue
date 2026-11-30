import {engine, GltfContainer, Material, MeshRenderer, Transform} from '@dcl/sdk/ecs'
import {Color4, Quaternion, Vector3} from '@dcl/sdk/math'
import {receiverMouth} from './arena'
import type {Battle} from './battle'
import {createMonitor, monitorWidth, monitorHeight, type Clip} from './tutorial-atlas-renderer'

const screen = Vector3.create(receiverMouth.x - .53, 2.18, receiverMouth.z)
const viewingEye = Vector3.create(screen.x + 2.18, screen.y, screen.z)
const cameraTravel = .48

type Camera = {eye: Vector3; look: Vector3}
type World = (x: number, y: number, z: number) => Vector3

export function createTutorialMonitor(at: World) {
  const screenRotation = Quaternion.fromEulerDegrees(0, -90, 0)
  const housing = engine.addEntity()
  Transform.create(housing, {
    position: at(screen.x + .92, 0, screen.z),
    rotation: Quaternion.fromEulerDegrees(0, 180, 0)
  })
  GltfContainer.create(housing, {
    src: 'assets/models/tutorial-monitor-housing.glb',
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: 0
  })

  const backing = engine.addEntity()
  Transform.create(backing, {
    position: at(screen.x - .018, screen.y, screen.z),
    rotation: screenRotation,
    scale: Vector3.create(monitorWidth, monitorHeight, .015)
  })
  MeshRenderer.setBox(backing)
  Material.setBasicMaterial(backing, {diffuseColor: Color4.fromHexString('#191420'), castShadows: false})

  const draw = createMonitor(screen, screenRotation, at)
  let blend = 0
  return {
    reset() { blend = 0 },
    blocksLook() { return blend > 0 },
    camera(normal: Camera, battle: Battle, live: boolean, dt: number): Camera {
      const viewing = live && battle.phase === 'romGuide'
      const preloading = live && (battle.phase === 'pickupRom' || battle.phase === 'carryRom')
      const rom = battle.rescued as Clip
      draw(viewing ? rom : live && battle.phase === 'ready' ? 0 : undefined,
        viewing ? battle.phaseTime : 0, preloading ? rom : undefined)

      if (viewing && battle.romGuideRespawn) blend = 1
      else blend = Math.max(0, Math.min(1, blend + (viewing ? 1 : -1) * dt / cameraTravel))
      if (!blend) return normal
      const eased = blend * blend * (3 - 2 * blend)
      return {eye: Vector3.lerp(normal.eye, viewingEye, eased), look: Vector3.lerp(normal.look, screen, eased)}
    }
  }
}
