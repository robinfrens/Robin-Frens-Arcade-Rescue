import {createSdkRom5PadGhosts} from './pad-ghost'
import {createSdkRom5PadAppearance} from './pad-appearance'
import {createSdkRom5PadCollapse} from './pad-collapse'
import {engine,GltfNodeModifiers,Material,MaterialTransparencyMode,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,type Vector3} from '@dcl/sdk/math'
import {hammerOptions,isHammerPlatformSolid,type Battle} from '../battle'
import type {Placement} from '../stage'
import {ferryRow,gateRow} from './route'
import {centerCheckpoint,returnShuttleRow} from './return-route'

type World = (x:number,y:number,z:number)=>Vector3
type Mark = {entity:Entity;strength?:number}
export type Rom5PadPlacement = Placement & {rom5PadWarning?:number}
export const sdkRom5PadModels=['sdk-rom5-pad-teal','sdk-rom5-pad-violet','sdk-rom5-pad-amber'] as const
const top=Quaternion.fromEulerDegrees(-90,0,0)
const degrees=180/Math.PI
const cracks=Material.Texture.Common({src:'assets/ui/rom5-plate-cracks.png'})
const flash=Color3.fromHexString('#ffd250')

const active=(battle:Battle)=>{
  const trial=battle.hammerTrial
  return trial?.step==='cast'&&!trial.entryPending&&trial.parkour?.chains?trial:undefined
}

export function replacesSdkRom5PadCue(battle:Battle,placement:Placement) {
  return /^relay-\d+-[01]-edge-/.test(placement.id)&&!!active(battle)
}

function setVisible(entity:Entity,visible:boolean) {
  if(VisibilityComponent.get(entity).visible!==visible)VisibilityComponent.getMutable(entity).visible=visible
}

export function drawSdkRom5PadWarning(entity:Entity,warning:number|undefined,previous:number|undefined) {
  if(warning===previous)return
  if(warning===undefined){
    GltfNodeModifiers.deleteFrom(entity)
    return
  }
  const amber=flash
  GltfNodeModifiers.createOrReplace(entity,{modifiers:[{
    path:'PlateEdge',material:{material:{$case:'pbr',pbr:{roughness:.73,metallic:0,
      albedoColor:Color4.create(amber.r,amber.g,amber.b,1),emissiveColor:amber,emissiveIntensity:.11+1.04*warning}}}
  },{
    path:'PlateHaze',castShadows:false,material:{material:{$case:'pbr',pbr:{roughness:1,metallic:0,
      albedoColor:Color4.create(0,0,0,.07+.32*warning),emissiveColor:amber,emissiveIntensity:1,
      transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false}}}
  }]})
}

export function createSdkRom5PadCues(at:World) {
  const marks=new Map<string,Mark>()
  const ghosts=createSdkRom5PadGhosts(at)
  const drawAppearance=createSdkRom5PadAppearance(at)
  const collapse=createSdkRom5PadCollapse(at)
  return (battle:Battle,placements:Rom5PadPlacement[])=>{
    const shown=new Set<string>(),hidden=new Set<string>()
    const trial=active(battle)
    drawAppearance(battle,trial,placements,hidden)
    collapse.start(trial)
    ghosts.start()
    if(trial){
      const parts=new Map(placements.map(placement=>[placement.id,placement]))
      const flicker=.5+.5*Math.sin(trial.castTime*40)
      const next=trial.highestRow+1
      for(let row=0;row<=Math.min(next,trial.platforms.length-1);row++){
        const gate=gateRow(row,trial)
        const style=row===ferryRow||row===returnShuttleRow?1:
          row===centerCheckpoint&&trial.parkour?.chains?.[row]?.arrived?2:0
        for(const {lane,pad,state:baseState} of hammerOptions(trial,row)){
          const id=`platform-${row}-${lane}`
          const plate=parts.get(id)??(gate&&row===next?parts.get(row===0?'held-start-platform':'folded-trap'):undefined)
          const assembling=row===0&&next===0&&trial.castTime<.70&&battle.phase!=='finalTransit'
          const state=assembling?'signal':plate&&baseState==='off'?'solid':baseState

          const where=plate??pad
          const pose={x:where.x,y:where.y,z:where.z,yaw:plate?.yaw??0,pitch:plate?.pitch,roll:plate?.roll,
            halfX:pad.halfX,halfZ:pad.halfZ,state}
          if(collapse.draw(id,pose,style,gate,trial,row,lane)){
            if(plate)hidden.add(plate.id)
            continue
          }
          if(isHammerPlatformSolid(state)){
            const native:Rom5PadPlacement=plate??{id,model:sdkRom5PadModels[style],x:pad.x,y:pad.y,z:pad.z,yaw:0,sx:pad.halfX*2,sz:pad.halfZ*2}
            native.model=sdkRom5PadModels[style]
            native.rom5PadWarning=state==='flash'?Math.round(flicker*32)/32:undefined
            if(!plate)placements.push(native)
          }else if(plate)hidden.add(plate.id)
          if(state==='preview'||state==='signal'){
            ghosts.draw(id,pose,state)
            continue
          }
          if(state!=='flash')continue
          shown.add(id)
          let mark=marks.get(id)
          if(!mark){
            const entity=engine.addEntity()
            Transform.create(entity)
            MeshRenderer.setPlane(entity)
            VisibilityComponent.create(entity,{visible:false})
            mark={entity}
            marks.set(id,mark)
          }
          const strength=Math.round((.28+.61*flicker)*60)/60
          if(mark.strength!==strength){
            Material.setPbrMaterial(mark.entity,{texture:cracks,emissiveTexture:cracks,emissiveColor:flash,emissiveIntensity:.22+strength,
              albedoColor:Color4.create(0,0,0,strength),metallic:0,roughness:1,castShadows:false,
              transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
            mark.strength=strength
          }
          const transform=Transform.getMutable(mark.entity)
          transform.position=at(where.x,where.y+.012,where.z)
          transform.scale={x:pad.halfX*2,y:pad.halfZ*2,z:1}
          const tilt=Quaternion.fromEulerDegrees((plate?.pitch??0)*degrees,-(plate?.yaw??0)*degrees,-(plate?.roll??0)*degrees)
          transform.rotation=Quaternion.multiply(tilt,top)
        }
      }
    }
    for(const [id,mark] of marks)setVisible(mark.entity,shown.has(id))
    ghosts.finish()
    collapse.finish()
    return hidden
  }
}
