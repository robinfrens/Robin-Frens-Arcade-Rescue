// The delivery socket is behind the narrow cartridge cradle in the same housing.
const sillEdgeX=-9.750, cradleEdgeX=-9.271
export const hatch={x:(sillEdgeX+cradleEdgeX)/2,y:.547,z:-4.1075,radius:.160}
export const mouth={x:-9.054,y:.640,z:-5.2975}
export const duration=1.85
function smooth(t,a,b){
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
export function deliveryPose(t,bottom,top){
  const feed=smooth(t,0,.36), open=smooth(t,.36,.80), lift=smooth(t,.81,1.82)
  const storedSupport=hatch.y-.075-(top-bottom)
  const supportY=hatch.y+(storedSupport-hatch.y)*(1-lift)
  return {romX:mouth.x+.23-.48*feed,romVisible:t<.36,open,
    gripY:supportY-bottom,supportY,ready:t>=1.82}
}
