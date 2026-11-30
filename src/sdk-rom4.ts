import {prepareConduitTubes} from './conduit-tubes'
import {rom4ShellContactTextures} from './sdk-rom4-shell-contact'
import {preloadSdkTextures} from './sdk-texture-loading'
import {engine,Material,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color4,Quaternion} from '@dcl/sdk/math'
import {playfieldOf} from './arena'
import type {Battle} from './battle'
import {challengeOf,runeSpots} from './design-challenges'
import {shieldCollapseAge,shieldIsUp} from './rom4-state'
import {createSdkRom4FloorWarning} from './sdk-rom4-floor-warning'
import {createSdkRom4Shell,primeRom4Shell,rom4ShellTextures,type Rom4Camera,type Rom4World} from './sdk-rom4-shell'
import {createSdkRom4Link} from './sdk-rom4-link'
import {createSdkRom4Collapse,sdkRom4CollapseFrame} from './sdk-rom4-collapse'

export function createSdkRom4(at:Rom4World){
  const tubes=prepareConduitTubes(at)
  const shellTextureReady=preloadSdkTextures([...Object.values(rom4ShellTextures),...rom4ShellContactTextures])
  primeRom4Shell(at,rom4ShellContactTextures)
  const underfloorColor=Color4.fromHexString('#201c27')
  const {x,z}=at(0,0,0)
  const edge=15.99, bottom=.03, top=at(0,-.18,0).y
  function backdrop(px:number,py:number,pz:number,pitch:number,yaw:number,height:number){
    const entity=engine.addEntity()
    Transform.create(entity,{position:{x:px,y:py,z:pz},rotation:Quaternion.fromEulerDegrees(pitch,yaw,0),
      scale:{x:2*edge,y:height,z:1}})
    MeshRenderer.setPlane(entity)
    Material.setBasicMaterial(entity,{diffuseColor:underfloorColor,castShadows:false})
    VisibilityComponent.create(entity,{visible:false})
    return entity
  }
  // Shallow rays through the missing deck reach other parcels before the horizontal plane.
  const middle=(bottom+top)/2,height=top-bottom
  const underfloorParts=[
    backdrop(x,bottom,z,90,0,2*edge),
    backdrop(x-edge,middle,z,0,90,height),backdrop(x+edge,middle,z,0,90,height),
    backdrop(x,middle,z-edge,0,0,height),backdrop(x,middle,z+edge,0,0,height)
  ]
  let underfloorVisible=false
  const warning=createSdkRom4FloorWarning(at)
  let shell:ReturnType<typeof createSdkRom4Shell>|undefined
  let link:ReturnType<typeof createSdkRom4Link>|undefined
  let collapse:ReturnType<typeof createSdkRom4Collapse>|undefined
  return (battle:Battle,camera:Rom4Camera,boss?:Entity)=>{
    const run=challengeOf(battle),shield=run?.rom4
    if(underfloorVisible!==!!shield){
      underfloorVisible=!!shield
      for(const part of underfloorParts)VisibilityComponent.getMutable(part).visible=underfloorVisible
    }
    if(!run||!shield){
      warning(playfieldOf(battle),[],-1,-1)
      shell?.(battle,undefined,camera)
      link?.(battle,undefined,camera)
      collapse?.(battle,undefined)
      return
    }
    shell??=createSdkRom4Shell(at,shellTextureReady)
    link??=createSdkRom4Link(at,tubes)
    collapse??=createSdkRom4Collapse(at)
    const warn=shieldIsUp(run)&&(run.beat==='center'||run.beat==='windup')
    warning(playfieldOf(battle),runeSpots,warn?run.time-(shield.shieldAt??Infinity):-1,warn?shieldCollapseAge(run)??-1:-1)
    const contact=sdkRom4CollapseFrame(battle,run)
    shell(battle,run,camera,contact)
    link(battle,run,camera)
    collapse(battle,run,boss,contact)
  }
}
