import {AssetLoad,engine,GltfContainer,GltfNodeModifiers,Material,MaterialTransparencyMode,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import {receiverMouth} from './arena'
import type {arenaCues,Placement} from './stage'

type World=(x:number,y:number,z:number)=>Vector3
type Camera={eye:Vector3}
const texturePath=(name:string)=>`assets/ui/sdk-cue-${name}.png`
const texture=(name:string)=>Material.Texture.Common({src:texturePath(name)})
const tinted={white:Color3.White(),amber:Color3.fromHexString('#ffcd88'),star:Color3.fromHexString('#ffe5ab'),
  violet:Color3.fromHexString('#f2c2ff'),mint:Color3.create(.39,1,.82)}
const scanFrames=Object.fromEntries(['weapon','hammer'].map(name=>[name,Array.from({length:16},(_,step)=>
  `${name}-scan-${String(step).padStart(2,'0')}`)]))
const scans={weapon:scanFrames.weapon.map(texture),hammer:scanFrames.hammer.map(texture)}

function effect(model?:string) {
  const entity=engine.addEntity()
  Transform.create(entity)
  if(model)GltfContainer.create(entity,{src:`assets/models/sdk-cue-${model}.glb`,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  else MeshRenderer.setPlane(entity)
  VisibilityComponent.create(entity,{visible:false})
  let visible=false,last=''
  function show(value:boolean){
    if(visible===value)return
    visible=value
    VisibilityComponent.getMutable(entity).visible=value
  }
  function material(map:ReturnType<typeof texture>, color:Color3, opacity:number, intensity:number){
    const level=Math.round(Math.max(0,Math.min(1,opacity))*31)
    show(level>0)
    if(!level)return
    const key=`${map.tex?.$case==='texture'?map.tex.texture.src:''}:${level}`
    if(last===key)return
    last=key
    const pbr={texture:map,emissiveTexture:map,emissiveColor:color,emissiveIntensity:intensity,
      albedoColor:Color4.create(0,0,0,level/31),metallic:0,roughness:1,castShadows:false,
      transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND}
    if(model)GltfNodeModifiers.createOrReplace(entity,{modifiers:[{path:'',castShadows:false,material:{material:{$case:'pbr',pbr}}}]})
    else Material.setPbrMaterial(entity,pbr)
  }
  return {entity,show,material}
}

export function createSdkItemCues(at:World) {
  const slot=effect(),label=effect('rom-paw'),spark=effect(),flare=effect()
  AssetLoad.create(engine.addEntity(),{assets:[...scanFrames.weapon,...scanFrames.hammer,
    'hammer-flare','weapon-flare','rom-label','receiver'].map(texturePath)})
  const amberStar=texture('hammer-flare'),mintStar=texture('weapon-flare'),romInk=texture('rom-label'),slotInk=texture('receiver')
  const surfaces=new Map<string,ReturnType<typeof effect>>()
  let lastWeapon:ReturnType<typeof effect>|undefined
  const hammerSurface=effect('hammer')
  Transform.createOrReplace(slot.entity,{position:at(receiverMouth.x+.005,.64,receiverMouth.z),
    rotation:Quaternion.fromEulerDegrees(0,90,0),scale:{x:.856,y:.152,z:1}})

  function pose(entity:Entity,source:Entity){
    const {position,rotation,scale}=Transform.get(source)
    const output=Transform.getMutable(entity)
    output.position=position;output.rotation=rotation;output.scale=scale
  }
  function sprite(target:ReturnType<typeof effect>,center:Vector3,camera:Camera,width:number,roll=0){
    const output=Transform.getMutable(target.entity)
    output.position=center
    output.rotation=Quaternion.multiply(Quaternion.lookRotation(Vector3.subtract(camera.eye,center)),Quaternion.fromEulerDegrees(0,0,roll))
    output.scale={x:width,y:width,z:1}
  }

  return (time:number,cues:ReturnType<typeof arenaCues>,camera:Camera,rom?:Entity,hammer?:Entity,
    weapon?:{placement:Placement;entity:Entity})=>{
    const beat=time%1.60
    const pulse=Math.sin(Math.PI*Math.min(beat/.84,1))**2
    slot.material(slotInk,tinted.violet,pulse*(cues.atReader?1:cues.onShelf?.62/2.1:0),2.1)
    const showLabel=rom!==undefined&&(cues.onShelf||cues.atReader)&&pulse>0
    if(showLabel)pose(label.entity,rom)
    label.material(romInk,tinted.violet,showLabel?pulse:0,2.6)

    const hammerActive=cues.hammer&&hammer!==undefined
    const hit=hammerActive?Math.max(0,1-Math.abs(beat-.70)/.26):0
    if(hammerActive&&beat<.94){
      pose(hammerSurface.entity,hammer)
      hammerSurface.material(scans.hammer[Math.round(15*beat/.94)],tinted.amber,1,1.45)
    }else hammerSurface.show(false)
    if(hit>0&&hammer!==undefined){
      const model=Transform.get(hammer),offset=Vector3.rotate({x:-.34,y:.77,z:.22},model.rotation)
      sprite(spark,Vector3.add(model.position,offset),camera,.34*Math.sin(hit*Math.PI/2),.17*180/Math.PI)
    }
    spark.material(amberStar,tinted.star,hit>0?1:0,1)

    const hint=weapon?.placement.weaponCue
    const key=weapon?.placement.model
    let activeWeapon:ReturnType<typeof effect>|undefined
    if(key&&hint){
      activeWeapon=surfaces.get(key)
      if(!activeWeapon){activeWeapon=effect(key);surfaces.set(key,activeWeapon)}
    }
    if(lastWeapon!==activeWeapon)lastWeapon?.show(false)
    lastWeapon=activeWeapon
    if(!hint||!weapon||hint.age<0){
      activeWeapon?.show(false)
      flare.show(false)
      return
    }
    const cycle=hint.age%2.35
    if(activeWeapon&&cycle<.70){
      pose(activeWeapon.entity,weapon.entity)
      activeWeapon.material(scans.weapon[Math.round(15*cycle/.70)],tinted.mint,1,2.2)
    }else activeWeapon?.show(false)
    const flash=Math.exp(-(((cycle-.67)/.19)**2))
    const {x,y,z}=weapon.placement
    sprite(flare,at(x,y+hint.top+.038,z),camera,.21+.26*flash)
    flare.material(mintStar,tinted.white,.74+.26*flash,1)
  }
}
