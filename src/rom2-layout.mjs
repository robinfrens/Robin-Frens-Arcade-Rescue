// Metres in gameplay space. +Z points from Ash towards the boss.
export const wall = {z:-3.6375, height:1.15, width:19.5, playerClearance:.32}
export const platform = {x:0, z:-5.9355, y:.62, halfX:1.57, halfZ:.992}
export function supportAt(p,height){
  return height>=platform.y-.00001 && Math.abs(p.x-platform.x)<=platform.halfX &&
    Math.abs(p.z-platform.z)<=platform.halfZ ? platform.y : 0
}
