// One cycle contains two footfalls. The contact travels backwards at exactly
// the player's forward speed in actor space, including its entry/exit tangent.
export const speed=4.45, period=.30, contact=.036, stopDuration=.26, bins=18
const tau=2*Math.PI
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
function foot(t,side){
  const phase=((t+contact/2+side*period/2)%period+period)%period
  if(phase<contact)return {z:speed*(contact/2-phase),h:0,roll:0}
  const duration=period-contact,u=(phase-contact)/duration
  const tangent=u*(1-u)**14-(1-u)*u**14
  return {z:speed*contact*(smooth(u)-.5)-speed*duration*tangent,
    h:.044*Math.sin(Math.PI*u)**1.45,roll:.22*Math.sin(tau*u)*Math.sin(Math.PI*u)}
}
export function stride(t,starting=false){
  const w=starting?smooth(t/.095):1
  const feet=[foot(t,0),foot(t,1)]
  if(starting && t<.095){
    feet[1].z=w*feet[1].z-(1-w)*speed*t
    feet[1].h*=Math.min(1,t/.045)
    feet[1].roll*=w
  }
  return {feet,weight:w,bob:w*(.0035-.0035*Math.cos(tau*t*2/period)),
    sway:w*Math.cos(tau*t/period),pitch:w*Math.sin(tau*t*2/period)}
}
export function settle(t,initial){
  const f=initial.feet
  const support=f[0].h<=f[1].h?0:1
  const feet=f.map((p,i)=>{
    if(i===support){
      const reposition=smooth((t-.137)/.123)
      return {z:p.z*(1-reposition),roll:p.roll*(1-smooth(t/.075)),h:p.h*(1-smooth(t/.075))+
        Math.min(.024,Math.abs(p.z)*.45)*Math.sin(Math.PI*reposition)}
    }
    const u=smooth(t/.145)
    return {z:p.z*(1-u),roll:p.roll*(1-u),h:p.h*(1-u)+.027*Math.sin(Math.PI*u)}
  })
  const keep=1-smooth(t/stopDuration)
  return {feet,weight:initial.weight*keep,bob:initial.bob*keep,sway:initial.sway*keep,pitch:initial.pitch*keep}
}
