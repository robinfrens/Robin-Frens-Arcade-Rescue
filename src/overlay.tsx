import {rom1TargetHud} from './rom1-target-hud'
import {screenSpaceRect} from './rom1-target'
import {ashHitFeedback} from './sdk-hit-feedback'
import {bossSegments} from './arena'
import ReactEcs, { ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { actionHint, Battle, checkpointNotice, controlsHint, damageTargetHead, objective, showBrief, visibleBossHealth } from './battle'
import { challengeOf,revealedRunes,rom4RuneCue } from './design-challenges'
import { shieldIsUp } from './rom4-state'
import { damageFontSize, damageNumber, placeDamageNumber, projectDamageHead } from './damage-number'
import { teleportIcons, teleportLabel, weaponHud, type WeaponHud } from './weapon-hud'

const ink = Color4.create(.08, .07, .12, .90)
const amber = Color4.create(1, .78, .4, 1)
const ivory = Color4.create(1, .97, .88, 1)
const keyFace = Color4.fromHexString('#ffdf9a')
const keyRim = Color4.fromHexString('#fff1cb')
const keyBevel = Color4.fromHexString('#d99965')
const keyGlyph = Color4.fromHexString('#332029')
const plate = Color4.fromHexString('#251a27')
const plateRim = Color4.fromHexString('#ac856f')
const mint = Color4.fromHexString('#a2ffdd')
const quietPlate = Color4.fromHexString('#27212a')
const quietRim = Color4.fromHexString('#6e626e')
const quietText = Color4.fromHexString('#c1b7c3')
const quietKey = Color4.fromHexString('#504751')
const emptyCharge = Color4.fromHexString('#9c8999')
const border=(color:Color4)=>({top:color,right:color,bottom:color,left:color})
const thinRim={top:1,right:1,bottom:1,left:1}
const equipmentInset=18
const equipmentHeight=56
const staffHudWidth=177
const hudGap=10
const heartRowWidth=132
const heartRowHeight=34

function hudIcon(name:string,size:number,key?:number) {
  return <UiEntity key={key} uiTransform={{width:size,height:size,pointerFilter:'none'}}
    uiBackground={{texture:{src:`assets/ui/${name}.png`,filterMode:'bi-linear'},textureMode:'stretch'}} />
}

function ashHealthHud(hearts:number,bottom:number) {
  return <UiEntity key="ash-health" uiTransform={{positionType:'absolute',position:{left:0,bottom},
    width:'100%',height:heartRowHeight,flexDirection:'row',justifyContent:'center',pointerFilter:'none'}}>
    <UiEntity uiTransform={{width:heartRowWidth,height:heartRowHeight,padding:{left:8,right:8},flexDirection:'row',
      justifyContent:'space-between',alignItems:'center',borderRadius:5,pointerFilter:'none'}}
      uiBackground={{color:ink}}>
      {Array.from({length:5},(_,i)=>hudIcon(i<hearts?'ash-heart-full':'ash-heart-empty',22,i))}
    </UiEntity>
  </UiEntity>
}

function hudKey(text:string,quiet=false) {
  return <UiEntity uiTransform={{positionType:'absolute',position:{top:-6,right:5},
    width:text.length>1?28:18,height:17,borderRadius:3,pointerFilter:'none'}}
    uiBackground={{color:quiet?quietKey:keyFace}}
    uiText={{value:`<b>${text}</b>`,fontSize:10,textAlign:'middle-center',color:quiet?quietText:keyGlyph}} />
}

function equipmentHud(hud:WeaponHud,flash:number) {
  const {mode,canAttack}=hud
  const charges=hud.charges==='unlimited'?2:hud.charges
  const quiet=mode==='inactive'||mode==='locked'
  const active=mode==='mark'?keyFace:mode==='ready'?mint:quietRim
  return <UiEntity key="weapon-hud" uiTransform={{positionType:'absolute',position:{bottom:equipmentInset,right:equipmentInset},
    width:mode?staffHudWidth:equipmentHeight,height:equipmentHeight,justifyContent:'space-between',flexDirection:'row',pointerFilter:'none'}}>
    {mode?<UiEntity uiTransform={{width:114,height:56,borderRadius:5,
      borderWidth:borderWidths(flash),borderColor:border(active),flexDirection:'column',
      justifyContent:'center',alignItems:'center',pointerFilter:'none'}}
      uiBackground={{color:quiet?quietPlate:flash>0.1?Color4.create(.15,.25,.24,1):plate}}>
      {hudKey('F',quiet)}
      {hudIcon(teleportIcons[mode],16)}
      <UiEntity uiTransform={{height:15,width:'100%',margin:{top:3},pointerFilter:'none'}}
        uiText={{value:`<b>${teleportLabel(mode)}</b>`,fontSize:12,textAlign:'middle-center',color:quiet?quietText:mode==='ready'?mint:ivory}} />
    </UiEntity>:null}
    <UiEntity uiTransform={{width:56,height:56,borderRadius:5,borderWidth:thinRim,borderColor:border(canAttack?plateRim:quietRim),
      flexDirection:'column',justifyContent:'center',alignItems:'center',pointerFilter:'none'}} uiBackground={{color:canAttack?plate:quietPlate}}>
      {hudKey('LMB',!canAttack)}
      {hudIcon(hud.weapon,28)}
      {charges===undefined?null:<UiEntity uiTransform={{height:7,width:19,margin:{top:3},flexDirection:'row',
        justifyContent:'space-between',pointerFilter:'none'}}>
        {[0,1].map(i=><UiEntity key={i} uiTransform={{width:7,height:7,borderRadius:4,borderWidth:thinRim,
          borderColor:border(i<charges?mint:emptyCharge),pointerFilter:'none'}}
          uiBackground={{color:i<charges?mint:plate}} />)}
      </UiEntity>}
    </UiEntity>
  </UiEntity>
}

function borderWidths(flash:number) {
  return flash>.15?{top:2,right:2,bottom:2,left:2}:thinRim
}

const outlineDirections=[[-1,0],[-.7,-.7],[0,-1],[.7,-.7],[1,0],[.7,.7],[0,1],[-.7,.7],[0,0]]

function damageMarker(game:Battle,view:Parameters<typeof projectDamageHead>[1]) {
  const hit=game.damageNotice
  const canvas=UiCanvasInformation.getOrNull(engine.RootEntity)
  if(!hit || !canvas || game.time-hit.time>=damageNumber.duration)return null
  const {width,height}=canvas
  const projected=projectDamageHead(damageTargetHead(game),view,width,height)
  const at=projected&&placeDamageNumber(projected,width,height,hit.series??0)
  if(!at)return null
  const size=Math.round(damageFontSize(width)), stroke=3*damageNumber.scale
  const opacity=Math.min(1,(damageNumber.duration-game.time+hit.time)*4)
  const value=`<b>${hit.amount===0?'0':`−${hit.amount}`}</b>`
  return <UiEntity key="hit-number" uiTransform={{...screenSpaceRect(at,120,size+8,canvas),pointerFilter:'none'}}>
    {outlineDirections.map(([x,y],i)=><UiEntity key={i} uiTransform={{positionType:'absolute',
      position:{left:x*stroke,top:y*stroke},width:'100%',height:'100%',pointerFilter:'none'}}
      uiText={{value,fontSize:size,textAlign:'middle-center',color:i===8?
        Color4.create(1,.953,.847,opacity):Color4.create(.149,.094,.129,opacity)}} />)}
  </UiEntity>
}

export function showCabinetHud(game: Battle,view:()=>Parameters<typeof projectDamageHead>[1]) {
  let previous:WeaponHud['mode'], flashedAt=-Infinity, lastTime=-1
  ReactEcsRenderer.setUiRenderer(() => {
    if (game.phase==='romGuide') return <UiEntity key="close-rom-guide"
      uiTransform={{positionType:'absolute',position:{bottom:'8%',left:0},width:'100%',
        height:42,justifyContent:'center',pointerFilter:'none'}}>
      <UiEntity uiTransform={{width:180,height:42,borderRadius:5,pointerFilter:'none'}}
        uiBackground={{color:ink}} uiText={{value:'E  Close guide',fontSize:17,color:amber,textAlign:'middle-center'}} />
    </UiEntity>

    const hint = actionHint(game)
    const pair = revealedRunes(game)
    const health = visibleBossHealth(game)
    const round=challengeOf(game)
    const runeCue=rom4RuneCue(game)
    const hud=weaponHud(game)
    const checkpoint=checkpointNotice(game)
    if(game.time<lastTime)flashedAt=-Infinity
    if(hud?.mode==='ready'&&previous!=='ready')flashedAt=game.time
    previous=hud?.mode
    lastTime=game.time
    const flash=hud?.mode==='ready'?Math.max(0,1-(game.time-flashedAt)/.65):0
    const canvas=UiCanvasInformation.getOrNull(engine.RootEntity)
    const insets=canvas?.screenInsetArea
    const safeArea=canvas?.interactableArea
    // The client reserves the chat horizontally. The brief fits above it next to the sidebar.
    const briefLeft=Math.max(56,(insets?.left??0)+8)
    const briefRight=16+Math.max(insets?.right??0,safeArea?.right??0)
    const briefWidth=canvas?Math.min(420,Math.max(1,canvas.width-briefLeft-briefRight)):420
    const compactBrief=briefWidth<340
    const briefHeight=compactBrief?106:82
    const spaceBesideEquipment=heartRowWidth+2*(staffHudWidth+equipmentInset+hudGap)
    const equipmentClearance=canvas&&canvas.width<spaceBesideEquipment?equipmentInset+equipmentHeight+hudGap:20
    const heartBottom=Math.max(equipmentClearance,(insets?.bottom??0)+hudGap)
    const briefBottom=Math.max(112,heartBottom+heartRowHeight+hudGap,(safeArea?.bottom??0)+hudGap)
    return [
      rom1TargetHud(game,view(),canvas),
      ashHitFeedback(game),
      hint || runeCue ? <UiEntity key="action-hint" uiTransform={{positionType:'absolute',position:{left:0,top:'54%'},
        width:'100%',height:runeCue?28:22,justifyContent:'center',pointerFilter:'none'}}>
        <UiEntity uiTransform={{height:runeCue?28:22,width:runeCue?178:24,flexDirection:'row',alignItems:'center',
          justifyContent:'center',borderRadius:5,pointerFilter:'none'}} uiBackground={runeCue?{color:plate}:undefined}>
          <UiEntity uiTransform={{width:24,height:22,borderRadius:5,pointerFilter:'none',
          borderWidth:{top:1,right:1,bottom:4,left:1},borderColor:{top:keyRim,right:keyRim,bottom:keyBevel,left:keyRim}}}
            uiBackground={{color:keyFace}} uiText={{value:'<b>E</b>',color:keyGlyph,fontSize:13,textAlign:'middle-center'}} />
          {runeCue?<UiEntity uiTransform={{width:130,height:22,margin:{left:6},pointerFilter:'none'}}
            uiText={{value:'<b>Activate Rune</b>',color:ivory,fontSize:12,textAlign:'middle-center'}} />:null}
        </UiEntity>
      </UiEntity> : null,
      pair ? <UiEntity key="rune-prompt" uiTransform={{positionType:'absolute',position:{left:'40%',top:'14%'},width:'20%',height:42}}
        uiBackground={{color:ink}} uiText={{value:`Runes ${pair[0]+1} & ${pair[1]+1}`,fontSize:24,color:ivory}} /> : null,
      <UiEntity key="score" uiTransform={{positionType:'absolute', position:{right:18,top:18}, width:122, height:34,
          padding:7, flexDirection:'column'}} uiBackground={{color:ink}}>
        <UiEntity uiTransform={{height:21}} uiText={{value:`KITTENS  ${game.rescued} / 5`, color:ivory, fontSize:14}} />
      </UiEntity>,
      checkpoint?<UiEntity key="checkpoint-notice" uiTransform={{positionType:'absolute', position:{right:18,top:58},
        width:100,height:26,borderRadius:4,pointerFilter:'none'}} uiBackground={{color:ink}}
        uiText={{value:'<b>'+checkpoint+'</b>',color:keyFace,textAlign:'middle-center',fontSize:13}} />:null,
      <UiEntity key="boss-health" uiTransform={{positionType:'absolute',position:{left:'32%',top:12},width:'36%',height:45,flexDirection:'column'}}>
        <UiEntity uiTransform={{height:22}} uiText={{value:'WEB 3000',fontSize:18,color:ivory}} />
        <UiEntity uiTransform={{height:12,flexDirection:'row',justifyContent:'space-between'}}>
          {Array.from({length:bossSegments},(_,i)=><UiEntity key={i} uiTransform={{width:'16%',height:12}} uiBackground={{color:ink}}>
            <UiEntity uiTransform={{width:`${100*Math.min(1,Math.max(0,health-i))}%`,height:12}} uiBackground={{color:amber}} />
          </UiEntity>)}
        </UiEntity>
        {round?.rom4&&shieldIsUp(round)?<UiEntity uiTransform={{height:17}}
          uiText={{value:round.rom4.healAt!==undefined?'HEALING':'SHIELD',fontSize:11,color:keyFace}} />:null}
      </UiEntity>,
      damageMarker(game,view()),
      ashHealthHud(game.hearts,heartBottom),
      hud?equipmentHud(hud,flash):null,
      showBrief(game)?<UiEntity key="instruction" uiTransform={{positionType:'absolute',position:{bottom:briefBottom,left:briefLeft},
        width:briefWidth,height:briefHeight,padding:8,flexDirection:'column',pointerFilter:'none'}} uiBackground={{color:ink}}>
        <UiEntity uiTransform={{height:compactBrief?50:38,pointerFilter:'none'}}
          uiText={{value:objective(game),color:ivory,textAlign:'middle-left',fontSize:15}} />
        {game.phase!=='lost'?<UiEntity uiTransform={{height:compactBrief?40:28,pointerFilter:'none'}}
          uiText={{value:controlsHint(game),color:ivory,textAlign:'middle-left',fontSize:11}} />:null}
      </UiEntity>:null
    ]
  })
}
