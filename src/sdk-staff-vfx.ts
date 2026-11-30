import {engine,GltfContainer,Material,MaterialTransparencyMode,MeshRenderer,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color3,Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import {arrowEffectPool} from './arrow-pool'
import type {Placement} from './stage'

type Camera={eye:Vector3;look:Vector3}
type World=(x:number,y:number,z:number)=>Vector3
type Slot={entity:Entity;tile?:number}
const crystalSize=.25
const stamp=/^trial-return-flash-[01]-sample-violet$/
const source='assets/ui/staff-paw-bolt.png'

export function staffVfxOwned(pose:Placement) {
  return pose.model==='paw-bolt'||pose.model==='rune-echo'||stamp.test(pose.id)
}

export function sdkStaffBillboard(camera:Camera) {
  const face=Vector3.subtract(camera.eye,camera.look)
  const yaw=Math.atan2(face.x,face.z)
  const tile=(Math.round(yaw/(Math.PI/4))+8)%8
  return {rotation:Quaternion.lookRotation(face),tile}
}

function uvs(index:number) {
  const x=index%4,y=Math.floor(index/4)
  const pad=.5/128
  const left=(x+pad)/4,right=(x+1-pad)/4,bottom=1-(y+1-pad)/2,top=1-(y+pad)/2
  const front=[left,bottom,right,bottom,right,top,left,top]
  return [...front,...front]
}

function make(model:string):Slot {
  const entity=engine.addEntity()
  Transform.create(entity)
  VisibilityComponent.create(entity,{visible:false})
  if(model==='paw-bolt'){
    MeshRenderer.setPlane(entity,uvs(0))
    const texture=Material.Texture.Common({src:source})
    Material.setPbrMaterial(entity,{texture,emissiveTexture:texture,emissiveColor:Color3.White(),emissiveIntensity:1,
      albedoColor:Color4.create(0,0,0,1),castShadows:false,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
  }else{
    const src=model==='sample-violet'?'assets/models/sdk-rom3-return-flash.glb':`assets/models/${model}.glb`
    GltfContainer.create(entity,{src,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
  }
  return {entity,tile:model==='paw-bolt'?0:undefined}
}

function visible(entity:Entity,show:boolean){
  if(VisibilityComponent.get(entity).visible!==show)VisibilityComponent.getMutable(entity).visible=show
}

export function createSdkStaffVfx(at:World){
  const reuse=new Map<string,Slot[]>([
    ['paw-bolt',[make('paw-bolt')]],
    ['rune-echo',[make('rune-echo')]],
    ['sample-violet',[make('sample-violet'),make('sample-violet')]]
  ])
  const sparks=arrowEffectPool(42,(entity,rgb)=>{
    const color=Color4.fromHexString('#'+rgb.toString(16).padStart(6,'0'))
    Material.setBasicMaterial(entity,{diffuseColor:color,castShadows:false})
  })
  function draw(placements:readonly Placement[],camera:Camera){
    const tally=new Map<string,number>()
    const facing=sdkStaffBillboard(camera)
    for(const p of placements){
      if(!staffVfxOwned(p))continue
      const items=reuse.get(p.model)!,index=tally.get(p.model)??0
      if(index===items.length)items.push(make(p.model))
      tally.set(p.model,index+1)
      const {entity}=items[index],transform=Transform.getMutable(entity)
      transform.position=at(p.x,p.y,p.z)
      transform.scale=Vector3.create(p.sx??1,p.sy??1,p.sz??1)
      if(p.model==='paw-bolt'){
        transform.rotation=facing.rotation
        transform.scale=Vector3.create(crystalSize,crystalSize,1)
        if(items[index].tile!==facing.tile){
          MeshRenderer.setPlane(entity,uvs(facing.tile))
          items[index].tile=facing.tile
        }
      }else if(p.model==='rune-echo'){
        transform.rotation=Quaternion.lookRotation({x:camera.eye.x-p.x,y:0,z:camera.eye.z-p.z})
      }else{
        transform.rotation=Quaternion.fromEulerDegrees((p.pitch??0)*180/Math.PI,180-p.yaw*180/Math.PI,-(p.roll??0)*180/Math.PI)
      }
      visible(entity,true)
    }
    for(const [model,slots] of reuse)for(let i=tally.get(model)??0;i<slots.length;i++)visible(slots[i].entity,false)
  }
  return {draw,sparks}
}
