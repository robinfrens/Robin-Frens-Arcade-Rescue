// Generated from web/rom5/level-view.ts by bake.mjs.
import {hammerOptions,hammerPlatformPose,hammerPulseProgress,isHammerPlatformSolid,type Battle,type HammerTrial} from '../battle'
import {chainRide} from './chains'
import {gatePose,gateRow} from './route'

type Pad=HammerTrial['platforms'][number]
export type Pulse={origin:Pick<Pad,'x'|'y'|'z'>;target:Pad;progress:number;assemble?:boolean}

const initialAssembly=.70
const handoffTime=.52

export function followPulse(b:Battle,trial:HammerTrial,next:number):Pulse|undefined {
  const time=trial.castTime
  if(next===0 && time<initialAssembly) {
    const {pad,board}=gatePose(trial,0)
    return {origin:{...b.hammer,y:.49},target:{...pad,...board},progress:time/initialAssembly,assemble:b.phase!=='finalTransit'}
  }
  if(next<=0 || next>=trial.platforms.length)return
  const last=next-1
  const options=hammerOptions(trial,next)
  const signal=options.find(option=>option.state==='signal')
  const old=options.find(option=>isHammerPlatformSolid(option.state))
  const previous=hammerPlatformPose(trial,last)
  if(signal) {
    const progress=hammerPulseProgress(trial,next)
    if(Number.isFinite(progress)&&progress>=0&&progress<=1) {
      const from=old?.pad??previous
      return {origin:{...from,y:from.y+.09},target:signal.pad,progress}
    }
  }
  const event=chainRide(trial,last)?trial.parkour!.chains![last]?.arrivedAt:trial.landedAt[last]
  if(event===undefined)return
  const age=time-event
  if(age<0 || age>=handoffTime)return
  const target=signal?.pad??old?.pad??trial.platforms[next]
  const gate=gateRow(next,trial)
  const board=gate?gatePose(trial,next).board:target
  return {origin:{...previous,y:previous.y+.09},target:{...target,...board},
    progress:age/handoffTime,assemble:!gate}
}
