import {Animator,GltfContainerLoadingState,LoadingState,Transform,type Entity} from '@dcl/sdk/ecs'
import {Vector3} from '@dcl/sdk/math'
import data from './sdk-eye-sockets-data.json'

type LocalLens = {point: number[]; normal: number[]}
const sockets: Record<string,LocalLens[]> = data.sockets
export const sdkLensDepth=.003

export function sdkWorldEyeSockets(entity: Entity) {
  if(GltfContainerLoadingState.getOrNull(entity)?.currentState!==LoadingState.FINISHED)return []
  const active=Animator.getOrNull(entity)?.states.find(({clip,playing,weight})=>playing&&(weight??1)>0&&sockets[clip])
  const transform=Transform.getOrNull(entity)
  if(!active||!transform)return []
  const {position,rotation,scale}=transform
  return sockets[active.clip].map(({point:[x,y,z],normal:[nx,ny,nz]})=>{
    // SDK model coordinates reverse glTF X before applying the scene entity's rotation.
    const offset=Vector3.rotate({x:-x*scale.x,y:y*scale.y,z:z*scale.z},rotation)
    const normal=Vector3.normalize(Vector3.rotate({x:-nx/scale.x,y:ny/scale.y,z:nz/scale.z},rotation))
    return {point:Vector3.add(position,offset),normal}
  })
}
