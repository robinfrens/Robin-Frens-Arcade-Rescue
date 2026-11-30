import type {Vector3} from '@dcl/sdk/math'
import type {Playfield} from './arena'
import type {Point} from './battle'
import {floorWarningEndAt,floorWarningFadeIn,floorWarningSecondAt,floorWarningSecondFadeIn,membraneAt} from './rom4-timing.mjs'
import bake from './rom4-floor-warning-bake.json'
import {createRom4WarningGeometry} from './sdk-rom4-warning-geometry'

type Rectangle = {left:number;right:number;near:number;far:number}
type ToWorld = (x:number,y:number,z:number)=>Vector3

function step(time:number,start:number,end:number) {
  const u=Math.max(0,Math.min(1,(time-start)/(end-start)))
  return u*u*(3-2*u)
}

export function rom4FloorWarningStrength(shieldAge:number,chargeAge:number) {
  const first=step(shieldAge,0,floorWarningFadeIn)*(1-step(shieldAge,.5,1.05))
  const second=step(chargeAge,floorWarningSecondAt,floorWarningSecondAt+floorWarningSecondFadeIn)
    *(1-step(chargeAge,membraneAt,floorWarningEndAt))
  return Math.max(first,second)
}

export function rom4FloorWarningSections(field:Playfield,runes:readonly Point[]) {
  const side=Math.min(field.halfX,bake.halfX)
  const near=Math.max(field.nearZ,bake.nearZ), far=Math.min(field.farZ,bake.farZ)
  if(far<=near||side<=0)return []
  const holes=runes.map(({x,z})=>({left:Math.max(-side,x-bake.halfGap),right:Math.min(side,x+bake.halfGap),
    near:Math.max(near,z-bake.halfGap),far:Math.min(far,z+bake.halfGap)}))
    .filter(hole=>hole.right>hole.left&&hole.far>hole.near)
  const edges=[...new Set([near,far,...holes.flatMap(hole=>[hole.near,hole.far])])].sort((a,b)=>a-b)
  const sections:Rectangle[]=[]
  for(let row=1;row<edges.length;row++){
    const z0=edges[row-1],z1=edges[row]
    const crossed=holes.filter(hole=>hole.near<z1&&hole.far>z0).sort((a,b)=>a.left-b.left)
    let left=-side
    for(const hole of crossed){
      if(hole.left>left)sections.push({left,right:hole.left,near:z0,far:z1})
      left=Math.max(left,hole.right)
    }
    if(left<side)sections.push({left,right:side,near:z0,far:z1})
  }
  return sections
}

export function createSdkRom4FloorWarning(at:ToWorld) {
  const draw=createRom4WarningGeometry(at,bake.halfGap,rom4FloorWarningSections)
  return (field:Playfield,runes:readonly Point[],shieldAge:number,chargeAge:number)=>
    draw(field,runes,rom4FloorWarningStrength(shieldAge,chargeAge),shieldAge)
}
