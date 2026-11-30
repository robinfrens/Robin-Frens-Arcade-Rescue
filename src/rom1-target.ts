import type {Battle} from './battle'
import {projectDamageHead} from './damage-number'
import {challengeOf} from './design-challenges'
import atlas from './rom1-target-atlas.json'

type View=Parameters<typeof projectDamageHead>[1]
type Canvas={width:number;height:number}
type Run=NonNullable<ReturnType<typeof challengeOf>>
export type Rom1Target=NonNullable<NonNullable<Run['duel']>['target']>

export function gameRom1Target(game:Battle) {
  const run=challengeOf(game)
  if(run?.id!=='bow-eyes'||run.beat==='opening'||!run.duel?.target)return undefined
  return {target:run.duel.target,yaw:run.yaw}
}

export function rom1TargetOwnsPose(game:Battle, id:string, canvas?:Canvas|null) {
  return id==='rom2-target'&&!!canvas&&canvas.width>0&&canvas.height>0&&challengeOf(game)?.id==='bow-eyes'
}

function depth(point:Rom1Target['center'],view:View) {
  const dx=view.look.x-view.eye.x,dy=view.look.y-view.eye.y,dz=view.look.z-view.eye.z
  return ((point.x-view.eye.x)*dx+(point.y-view.eye.y)*dy+(point.z-view.eye.z)*dz)/Math.hypot(dx,dy,dz)
}

function project(point:Rom1Target['center'],view:View,{width,height}:Canvas) {
  const d=depth(point,view)
  return d>=.06&&d<=90?projectDamageHead(point,view,width,height):undefined
}

export function projectRom1Target(target:Rom1Target,yaw:number|undefined,view:View,canvas:Canvas) {
  const {center,radius}=target
  const heading=yaw??Math.atan2(view.look.x-view.eye.x,view.look.z-view.eye.z)
  const midpoint=project(center,view,canvas)
  const edge=project({x:center.x+Math.cos(heading)*radius,y:center.y,z:center.z-Math.sin(heading)*radius},view,canvas)
  if(!midpoint||!edge)return undefined
  const r=Math.max(4,Math.hypot(edge.x-midpoint.x,edge.y-midpoint.y))
  const {x,y}=midpoint,{width,height}=canvas
  const margin=r+2
  if(x+margin<0||y+margin<0||x-margin>width||y-margin>height)return undefined
  return {x,y,radius:r,aligned:Math.hypot(x-width/2,y-height/2)<r,owner:target.owner??0}
}

export function rom1TargetSprite(projected:NonNullable<ReturnType<typeof projectRom1Target>>) {
  const tile=atlas.tiles.reduce((closest,entry)=>
    Math.abs(Math.log(entry.radius/projected.radius))<Math.abs(Math.log(closest.radius/projected.radius))?entry:closest)
  const width=tile.size*(projected.radius/tile.radius), image=atlas.size
  const left=tile.x/image,right=(tile.x+tile.size)/image
  const bottom=1-(tile.y+tile.size)/image,top=1-tile.y/image
  return {width,uvs:[left,bottom,left,top,right,top,right,bottom],
    src:`assets/ui/rom1-target-${projected.aligned?'amber':'mint'}.png`}
}

export function screenSpaceRect(center:{x:number;y:number},width:number,height:number,canvas:Canvas) {
  // Relative coordinates follow the scene canvas when Bevy scales the HUD separately.
  const percent=(pixels:number,span:number)=>`${100*pixels/span}%` as const
  return {positionType:'absolute' as const,position:{
    left:percent(center.x-width/2,canvas.width),
    top:percent(center.y-height/2,canvas.height)
  },width:percent(width,canvas.width),height:percent(height,canvas.height)}
}
