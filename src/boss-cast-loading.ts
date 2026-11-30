import {LoadingState} from '@dcl/sdk/ecs'
import type {challengeOf} from './design-challenges'
import {shipSummonDuration} from './ship'

type Run = NonNullable<ReturnType<typeof challengeOf>>
type CastModel = 'clone-cast' | 'ship-cast'
type Cast = {model:CastModel; start:number; age:number}
type Decision = 'ready' | 'waiting' | 'starting' | 'fallback'
const firstTick = 1/60 + 1e-7
const maxWait = .5

function currentCast(run?:Run):Cast|undefined {
  if(!run || run.outcome)return
  if(run.id==='bow-eyes' && run.beat==='clone-cast')return {model:'clone-cast',start:0,age:run.elapsed}
  const start=run.rom4?.summonAt ?? (run.id==='rom-1' ? run.ranged?.summonAt : undefined)
  if(start!==undefined && run.time>=start && run.time-start<shipSummonDuration)
    return {model:'ship-cast',start,age:run.time-start}
}

export function createBossCastLoading(stateOf:(model:CastModel)=>LoadingState|undefined) {
  let active:{run:Run;model:CastModel;start:number;waited:number;decision:Decision}|undefined
  return (run:Run|undefined,dt:number,reloaded=false):Decision=>{
    const cast=currentCast(run)
    if(!run || !cast){active=undefined;return 'ready'}
    if(reloaded || active?.run!==run || active.model!==cast.model || active.start!==cast.start)active=undefined
    if(active?.decision==='fallback')return 'fallback'

    const status=stateOf(cast.model)
    if(!active){
      const failed=status===LoadingState.NOT_FOUND || status===LoadingState.FINISHED_WITH_ERROR
      const decision=status===LoadingState.FINISHED?'ready':failed || cast.age>firstTick?'fallback':'waiting'
      active={run,model:cast.model,start:cast.start,waited:0,decision}
      return decision
    }
    if(status===LoadingState.FINISHED){
      // Submit the animation on the held simulation frame. The next frame can advance the cast.
      const starting=active.decision==='waiting'
      active.decision='ready'
      return starting?'starting':'ready'
    }
    active.waited+=dt
    if(active.decision==='ready' || status===LoadingState.NOT_FOUND ||
        status===LoadingState.FINISHED_WITH_ERROR || active.waited>=maxWait-1e-7){
      active.decision='fallback'
    }
    return active.decision
  }
}
