import ReactEcs,{UiEntity} from '@dcl/sdk/react-ecs'
import type {Battle} from './battle'

export function ashHitOpacity(hitFlash:number) {
  return Math.max(0,Math.min(1,(hitFlash-1.29)*2.6))
}

export function ashHitFeedback(game:Battle) {
  const opacity=ashHitOpacity(game.hitFlash)
  return opacity>0?<UiEntity key="ash-hit-flash" uiTransform={{positionType:'absolute',
    position:{top:0,left:0},width:'100%',height:'100%',opacity,pointerFilter:'none'}}
    uiBackground={{texture:{src:'assets/ui/ash-hit-flash.png',filterMode:'bi-linear'},textureMode:'stretch'}} />:null
}
