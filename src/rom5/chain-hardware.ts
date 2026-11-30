import {AssetLoad,engine,GltfContainer,GltfNodeModifiers,Transform,VisibilityComponent,type Entity} from '@dcl/sdk/ecs'
import {Color4,Quaternion,type Vector3} from '@dcl/sdk/math'
import type {Battle} from '../battle'
import {chainRig,chainVisible} from './chains'
import baked from './chain-bake.json'

type World=(x:number,y:number,z:number)=>Vector3
type Point={x:number;y:number;z:number}
const spacing=.121
const sizes=Array.from({length:8},(_,i)=>'assets/models/sdk-rom5-chain-'+(i+1)+'.glb')
const linkBasis=[Quaternion.fromEulerDegrees(0,180,0),Quaternion.fromEulerDegrees(0,90,0)]

function fromUp(x:number,y:number,z:number,length:number) {
  const w=1+y/length
  return w<1e-8 ? Quaternion.create(0,0,1,0) : Quaternion.normalize(Quaternion.create(z/length,0,-x/length,w))
}

export function sdkChainSections(a:Point,b:Point,slack=0,mark=0) {
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,length=Math.hypot(x,y,z)
  const count=Math.min(52,Math.max(1,Math.ceil(length/spacing)))
  const plain=Math.max(0,count-mark)
  const limit=slack>0 ? 4 : length/(count*spacing)<.82 ? 1 : 8
  const segments=[]
  for(let first=0;first<count;){
    const tagged=first>=plain
    const links=Math.min(limit,(tagged?count:plain)-first)
    const center=(first+links/2)/count
    const angle=center*Math.PI,tx=x+slack*Math.PI*Math.cos(angle),size=Math.hypot(tx,y,z)
    segments.push({links,tagged,center:{x:a.x+x*center+slack*Math.sin(angle),y:a.y+y*center,z:a.z+z*center},
      rotation:size ? Quaternion.multiply(fromUp(tx,y,z,size),linkBasis[first%2]) : linkBasis[first%2],
      stretch:links===1 ? 1 : size/(count*spacing)})
    first+=links
  }
  return segments
}

function visible(id:Entity,value:boolean) {
  if(VisibilityComponent.get(id).visible!==value)VisibilityComponent.getMutable(id).visible=value
}

export function createSdkRom5Chains(at:World) {
  AssetLoad.create(engine.addEntity(),{assets:sizes})
  const mint={modifiers:[{path:'ChainLinks',material:{material:{$case:'pbr' as const,pbr:{
    albedoColor:Color4.fromHexString(baked.color+'ff'),metallic:baked.metallic,roughness:baked.roughness
  }}}}]}
  const pools=new Map<string,{items:Entity[];used:number}>()
  function next(links:number,tagged:boolean) {
    const key=String(links)+'/'+tagged
    let pool=pools.get(key)
    if(!pool){pool={items:[],used:0};pools.set(key,pool)}
    const current=pool.items[pool.used++]
    if(current!==undefined)return current
    const id=engine.addEntity()
    pool.items.push(id)
    Transform.create(id)
    VisibilityComponent.create(id,{visible:false})
    GltfContainer.create(id,{src:sizes[links-1],visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
    if(tagged)GltfNodeModifiers.create(id,mint)
    return id
  }
  function show(a:Point,b:Point,slack=0,mark=0) {
    for(const {links,tagged,center,rotation,stretch} of sdkChainSections(a,b,slack,mark)){
      const id=next(links,tagged),transform=Transform.getMutable(id)
      transform.position=at(center.x,center.y,center.z)
      transform.rotation=rotation
      transform.scale={x:1,y:stretch,z:1}
      visible(id,true)
    }
  }
  return (battle:Battle)=>{
    for(const pool of pools.values())pool.used=0
    const trial=battle.hammerTrial
    if(trial?.step==='cast'&&!trial.entryPending&&trial.parkour?.chains){
      const ride=chainVisible(trial)[0]
      if(ride){
        const {hook,sideHook,deck,tag,age,loose}=chainRig(trial,ride)
        const eye={x:deck.x-.27,y:deck.y,z:deck.z+.22}
        const lower=age<0 ? tag : {...eye,y:eye.y+.13}
        show(hook,deck,.51*Math.max(0,1-Math.max(0,age)/.9))
        show(sideHook,loose,0,age<0?4:0)
        show(lower,eye)
      }
    }
    for(const pool of pools.values())for(let i=pool.used;i<pool.items.length;i++)visible(pool.items[i],false)
  }
}
