import ReactEcs,{UiEntity} from '@dcl/sdk/react-ecs'
import type {Battle} from './battle'
import {gameRom1Target,projectRom1Target,rom1TargetSprite,screenSpaceRect} from './rom1-target'

type View=Parameters<typeof projectRom1Target>[2]
type Canvas=Parameters<typeof projectRom1Target>[3]

export function rom1TargetHud(game:Battle,view:View,canvas?:Canvas|null) {
  const state=gameRom1Target(game)
  if(!state||!canvas)return null
  const mark=projectRom1Target(state.target,state.yaw,view,canvas)
  if(!mark)return null
  const {src,uvs,width}=rom1TargetSprite(mark)
  return <UiEntity key="rom1-target" uiTransform={{...screenSpaceRect(mark,width,width,canvas),pointerFilter:'none'}}
    uiBackground={{texture:{src,filterMode:'bi-linear'},textureMode:'stretch',uvs}}/>
}
