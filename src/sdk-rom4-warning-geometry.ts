import {engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent, type Entity} from '@dcl/sdk/ecs'
import {Color3, Color4, type Vector3} from '@dcl/sdk/math'
import type {Playfield} from './arena'
import {arrowEffectPool} from './arrow-pool'
import type {Point} from './battle'

type Rectangle = {left:number;right:number;near:number;far:number}
type ToWorld = (x:number,y:number,z:number)=>Vector3
type FloorSections = (field:Playfield,runes:readonly Point[])=>Rectangle[]

export function createRom4WarningGeometry(at:ToWorld,halfGap:number,sectionsOf:FloorSections) {
  const floor:Entity[]=[]
  let strokes:ReturnType<typeof arrowEffectPool>|undefined,capacity=0
  let sections:Rectangle[]=[],layout='',lastAlpha=-1

  function show(entity:Entity,visible:boolean) {
    if(VisibilityComponent.get(entity).visible!==visible)VisibilityComponent.getMutable(entity).visible=visible
  }

  return (field:Playfield,runes:readonly Point[],strength:number,age:number)=>{
    const alpha=Math.round(255*strength)
    if(!runes.length||alpha===0){
      floor.forEach(entity=>show(entity,false))
      strokes?.draw(()=>{})
      return
    }

    const nextLayout=`${field.halfX}:${field.nearZ}:${field.farZ}:${runes.map(({x,z})=>`${x},${z}`).join(';')}`
    if(layout!==nextLayout){
      layout=nextLayout
      sections=sectionsOf(field,runes)
      for(const [index,{left,right,near,far}] of sections.entries()){
        if(floor[index]===undefined){
          const entity=engine.addEntity()
          MeshRenderer.setBox(entity)
          Transform.create(entity)
          VisibilityComponent.create(entity,{visible:false})
          floor.push(entity)
        }
        const transform=Transform.getMutable(floor[index])
        transform.position=at((left+right)/2,.005,(near+far)/2)
        transform.scale={x:right-left,y:.004,z:far-near}
      }
      lastAlpha=-1
    }

    for(const [index,entity] of floor.entries()){
      const visible=index<sections.length
      if(visible&&lastAlpha!==alpha)Material.setPbrMaterial(entity,{
        albedoColor:Color4.create(.8,.17,.038,.15*alpha/255),
        emissiveColor:Color3.create(.65,.12,.025),emissiveIntensity:.08,
        transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false
      })
      show(entity,visible)
    }
    lastAlpha=alpha

    const slotsPerRune=8
    if(!strokes||capacity<runes.length*slotsPerRune){
      strokes?.dispose()
      capacity=runes.length*slotsPerRune
      strokes=arrowEffectPool(capacity)
    }
    strokes.draw(emit=>{
      // Put the thin border just outside the safe cutout, leaving the plate clear.
      const rim=halfGap+.02
      for(const {x,z} of runes){
        if(Math.abs(x)+rim>field.halfX||z-rim<field.nearZ||z+rim>field.farZ)continue
        const corners=[at(x-rim,.02,z-rim),at(x+rim,.02,z-rim),at(x+rim,.02,z+rim),at(x-rim,.02,z+rim)]
        for(const [index,corner] of corners.entries())emit(corner,corners[(index+1)%corners.length],.018*strength,0x79edd1)

        for(const direction of [-1,1]){
          const travel=(Math.max(0,age)*1.5+Math.abs(x)*.2)%.9
          const tipZ=z+direction*(halfGap+.14+.9-travel)
          const tailZ=tipZ+direction*.48
          if(tailZ<field.nearZ+.025||tailZ>field.farZ-.025)continue
          const tip=at(x,.025,tipZ)
          emit(at(x-.23,.025,tailZ),tip,.028*strength,0xe78649)
          emit(at(x+.23,.025,tailZ),tip,.028*strength,0xe78649)
        }
      }
    })
  }
}
