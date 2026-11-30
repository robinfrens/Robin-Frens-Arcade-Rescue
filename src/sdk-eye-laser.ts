import {engine, GltfContainer, Material, MaterialTransparencyMode, MeshRenderer, Transform, UiCanvasInformation, VisibilityComponent, type Entity} from '@dcl/sdk/ecs'
import {Color3, Color4, Quaternion, Vector3} from '@dcl/sdk/math'
import {bowShelter} from './arena'
import type {Battle} from './battle'
import {challengeOf, eyeShooters, wallAttackOf} from './design-challenges'
import {aimDash, aimDashPlacements, eyeBoltPose, eyeFlash} from './rom2-laser.mjs'
import {sdkLensDepth,sdkWorldEyeSockets} from './sdk-eye-sockets'
import type {cameraRig} from './stage'

type View = ReturnType<typeof cameraRig>
type World = (x: number, y: number, z: number) => Vector3
type Round = NonNullable<ReturnType<typeof challengeOf>>
type Bolt = NonNullable<Round['duel']>['bolts'][number]
type Point = {x: number; y: number; z: number}
type Tail = {point: Point; direction: Point; started: number; contact: boolean}
type EyeActor = (owner: number) => Entity | undefined
const degrees = 180 / Math.PI
const radius = .053
const tailDuration = .16
const clamp = (n: number) => Math.max(0, Math.min(1, n))

export const replacesEyeLaserPlacement = (id: string) => /^trial-eye-(?:glow|warning|bolt|lock)-/.test(id)

function pool(create: () => Entity) {
  const items: Entity[] = []
  let count = 0, last = 0
  return {
    next() {
      const index = count++
      const entity = items[index] ?? (items[index] = create())
      if (index >= last) VisibilityComponent.getMutable(entity).visible = true
      return entity
    },
    flush() {
      for (let index = count; index < last; index++) VisibilityComponent.getMutable(items[index]).visible = false
      last = count
      count = 0
    }
  }
}

function spawn() {
  const entity = engine.addEntity()
  Transform.create(entity)
  VisibilityComponent.create(entity, {visible: false})
  return entity
}

function sheet() {
  const entity = spawn()
  MeshRenderer.setPlane(entity)
  return entity
}

function dash(model: string) {
  const entity = spawn()
  GltfContainer.create(entity, {src: `assets/models/${model}.glb`, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0})
  return entity
}

function face(from: Point, camera: Point, direction?: Point) {
  const toward = Vector3.normalize(Vector3.subtract(camera,from))
  if (!direction) return Quaternion.lookRotation(toward)
  const axis = Vector3.normalize(direction)
  const perpendicular = Vector3.subtract(toward,Vector3.scale(axis,Vector3.dot(axis,toward)))
  const stable = Vector3.lengthSquared(perpendicular) > 1e-5 ? perpendicular : Vector3.cross(axis,
    Math.abs(axis.y)>.9 ? Vector3.Right() : Vector3.Up())
  return Quaternion.lookRotation(Vector3.normalize(stable),axis)
}

function lostTail(before: Bolt, elapsed: number, player: Battle['player'], time: number): Tail {
  const next = Vector3.add(before,Vector3.scale(before.velocity,Math.min(elapsed,before.life)))
  const along = Vector3.subtract(next,before)
  // Match the shared flight's two contact volumes to locate the end of the visible streak.
  for (const height of [.39,.75]) {
    const center = {x:player.x,y:player.height+height,z:player.z}
    const t = clamp(Vector3.dot(Vector3.subtract(center,before),along)/(Vector3.lengthSquared(along)||1))
    const point = Vector3.add(before,Vector3.scale(along,t))
    if (Vector3.distanceSquared(center,point) <= .36 ** 2) return {point,direction:before.velocity,started:time,contact:true}
  }
  return {point:next,direction:before.velocity,started:time,contact:false}
}

export function createSdkEyeLaser(at: World) {
  const lens = Material.Texture.Common({src:'assets/ui/rom1-laser-lens.png'})
  const streak = Material.Texture.Common({src:'assets/ui/rom1-laser-streak.png'})
  const glows = pool(sheet), bolts = pool(sheet), tails = pool(sheet)
  const dashes = pool(() => dash('rom2-aim-dash')), strips = pool(() => dash('rom2-aim-strip'))
  const pools = [glows,bolts,tails,dashes,strips]
  let lastRound: Round | undefined, lastTime = -1, previousFlights = new Map<number,Bolt>()
  let fading: Tail[] = []

  function paintCard(entity: Entity, texture: typeof lens, alpha: number) {
    Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,castShadows:false,metallic:0,roughness:1,
      albedoColor:Color4.create(0,0,0,alpha),emissiveColor:Color3.White(),emissiveIntensity:1,
      transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
  }

  function drawCard(entity: Entity, view: View, point: Point, width: number, height: number, texture: typeof lens,
      alpha = 1, direction?: Point) {
    const pose = Transform.getMutable(entity)
    pose.position = at(point.x,point.y,point.z)
    pose.rotation = face(point,view.eye,direction)
    pose.scale = {x:width,y:height,z:1}
    paintCard(entity,texture,alpha)
  }

  return (b: Battle, view: View, eyeActor: EyeActor) => {
    const run = challengeOf(b), round = run?.bowRound, eyes = round?.eyes, duel = run?.duel
    if (run?.id !== 'bow-eyes' || !round || !eyes || !duel) {
      if (lastRound) {
        pools.forEach(p => p.flush())
        previousFlights.clear()
        fading = []
        lastRound = undefined
      }
      return
    }
    const {time} = run, wall = wallAttackOf(b), {volley} = eyes
    const flash = eyeFlash(time,eyes.releasedAt)
    if (volley || flash>0) for (const {owner} of eyeShooters(b,round)) {
      const actor=eyeActor(owner)
      if(actor===undefined)continue
      const charge = volley ? clamp(1-(volley.firesAt-time)/(volley.chargeTime??1.02)) : 0
      const size = .15+.15*charge+.22*flash
      const camera=at(view.eye.x,view.eye.y,view.eye.z)
      for (const {point,normal} of sdkWorldEyeSockets(actor)) {
        const entity=glows.next(), pose=Transform.getMutable(entity)
        pose.position=Vector3.add(point,Vector3.scale(normal,sdkLensDepth))
        pose.rotation=face(pose.position,camera)
        pose.scale={x:size*(1+.50*flash),y:size,z:1}
        paintCard(entity,lens,volley?1:Math.min(1,flash*2.2))
      }
    }

    const canvasHeight = UiCanvasInformation.getOrNull(engine.RootEntity)?.height ?? 720
    const cameraDirection = Vector3.normalize(Vector3.subtract(view.look,view.eye))
    for (const ray of volley?.rays ?? []) for (const p of aimDashPlacements(ray,wall?bowShelter:undefined)) {
      const entity = (p.model === 'rom2-aim-strip' ? strips : dashes).next()
      const transform = Transform.getMutable(entity)
      transform.position = at(p.x,p.y,p.z)
      transform.rotation = Quaternion.fromEulerDegrees(0,180-degrees*p.yaw,0)
      const depth = Vector3.dot(Vector3.subtract(p,view.eye),cameraDirection)
      const width = Math.max(.026,Math.min(.082,2*1.315*aimDash.thickness*depth*2*Math.tan(28/degrees)/canvasHeight))
      transform.scale = {x:width/.046,y:1,z:p.sz}
    }

    if (lastRound !== run || time < lastTime || time-lastTime > .16) {
      previousFlights.clear()
      fading = []
    }
    const nextFlights = new Map<number,Bolt>()
    for (const flight of duel.bolts) {
      if (!flight.eyeShot) continue
      nextFlights.set(flight.serial,flight)
      const pose = eyeBoltPose(flight)
      if (pose) drawCard(bolts.next(),view,pose,2*radius*pose.sx,pose.sy,streak,1,flight.velocity)
    }
    if (time > lastTime && lastRound === run && ['first-volley','stations','copy-volley'].includes(run.beat)) {
      for (const [id,bolt] of previousFlights) if (!nextFlights.has(id)) fading.push(lostTail(bolt,time-lastTime,b.player,time))
    }
    fading = fading.filter(tail => time-tail.started < tailDuration)
    for (const tail of fading) {
      const age = clamp((time-tail.started)/tailDuration), power = (1-age)**2
      if (tail.contact) {
        const size = .12+.17*age
        drawCard(tails.next(),view,tail.point,size,size,lens,.80*power)
      } else drawCard(tails.next(),view,tail.point,.08,.38-.31*age,streak,.66*power,tail.direction)
    }
    previousFlights = new Map([...nextFlights].map(([id,bolt])=>[id,{...bolt}]))
    lastRound=run
    lastTime=time
    pools.forEach(p=>p.flush())
  }
}
