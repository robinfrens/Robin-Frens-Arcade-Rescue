import {period,bins,stopDuration} from './gait.mjs'
export function carryClip(hammer,age,stoppedFor=0,stopping=false){
  const run=hammer?'HammerWalk':'Carry',idle=hammer?'HammerHold':'CarryIdle'
  if(!stopping && age>0)return {name:age<period?run+'Start':run,time:age%period}
  if(stopping && stoppedFor<stopDuration && age>0){
    const tick=Math.round(age*bins/period),index=tick%bins
    const launch=tick<6
    return {name:run+(launch?'StartStop':'Stop')+index,time:stoppedFor}
  }
  return {name:idle,time:stopping?Math.max(0,stoppedFor-stopDuration):0}
}
export function socketFrame(clip,t){
  const u=Math.min(clip.intervals,Math.max(0,t/clip.duration*clip.intervals))
  const index=Math.floor(u)
  return [clip.frames[index],clip.frames[Math.min(index+1,clip.intervals)],u-index]
}
