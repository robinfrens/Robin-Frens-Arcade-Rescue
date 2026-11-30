import type {Battle} from '../battle'
import type {Placement} from '../stage'
import data from './hammer-portrait-bake.json'

export const hammerPortraitData=data
type Point = {x:number;y:number;z:number}

export function hammerPortraitPlacement(battle:Battle):Placement|undefined {
  const pose=battle.rom5HammerPortrait
  if(!pose)return undefined
  return {id:'ash-ash-hammer',model:'ash-hammer',x:pose.x,y:pose.height,z:pose.z,yaw:Math.PI-pose.yaw}
}

export function hammerPortraitCenter(place:(point:number[])=>Point):Point {
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  for(const [x,z] of data.hull){
    const point=place([x,0,z])
    minX=Math.min(minX,point.x);maxX=Math.max(maxX,point.x)
    minZ=Math.min(minZ,point.z);maxZ=Math.max(maxZ,point.z)
  }
  return {x:(minX+maxX)/2,y:place([0,(data.min[1]+data.max[1])/2,0]).y,z:(minZ+maxZ)/2}
}
