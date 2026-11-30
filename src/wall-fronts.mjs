// Game coordinates, metres and seconds. One attack owns all three contacts and all releases.
export function wallFronts({time, contacts, releases, warningAt, wallZ, edgeZ, minX, maxX,
  incomingSpeed=4.65, frontSpeed=6.8, headDiameter=.825}, place){
  const side=Math.sign(edgeZ-wallZ)
  const width=maxX-minX, mid=(minX+maxX)/2
  if(!side || width<=0)return
  function strip(id,x,z,length,height,thickness,yaw=0,y=0){
    place(id,{x,y,z,yaw,sx:length,sy:height,sz:thickness})
  }
  const fan=Math.PI*.34,segments=16
  contacts.forEach(({x,z,at},owner)=>{
    const age=time-at,gap=(wallZ-z)*side
    if(age<0 || gap<=0)return
    const radius=headDiameter/2+age*incomingSpeed
    if(radius>gap/Math.cos(fan)+.22)return
    for(let i=0;i<segments;i++){
      const a=fan*(2*i/segments-1),b=fan*(2*(i+1)/segments-1)
      let ax=x+radius*Math.sin(a),az=z+side*radius*Math.cos(a)
      let bx=x+radius*Math.sin(b),bz=z+side*radius*Math.cos(b)
      // Clip the chord at the wall and side rails before emitting it.
      let lo=0,hi=1
      for(const [start,end] of [[(wallZ-az)*side,(wallZ-bz)*side],[ax-minX,bx-minX],[maxX-ax,maxX-bx]]){
        if(start<0 && end<0){hi=-1;break}
        if(start<0)lo=Math.max(lo,start/(start-end))
        if(end<0)hi=Math.min(hi,start/(start-end))
      }
      if(hi<=lo)continue
      const dx=bx-ax,dz=bz-az,m=(lo+hi)/2
      const height=.18*Math.min(1,.2+age/.12)
      strip('arc-'+owner+'-'+i,ax+dx*m,az+dz*m,Math.hypot(dx,dz)*(hi-lo),height,.075,
        Math.atan2(dz,dx))
    }
    const charge=(radius-gap)/incomingSpeed
    if(charge>=0 && charge<.35){
      const w=Math.min(width,1+charge*10),cx=Math.max(minX+w/2,Math.min(maxX-w/2,x))
      strip('contact-'+owner,cx,wallZ,w,.9*(1-charge/.35),.08)
    }
  })
  if(releases.length && time>=warningAt && time<releases[0]){
    const glow=.025+.018*(1+Math.cos((releases[0]-time)*16))
    // Short staggered floor bars make the affected side visible from Ash's camera.
    for(let row=0;row<3;row++)for(let col=0;col<5;col++){
      const z=wallZ+(edgeZ-wallZ)*(.08+row*.29)
      strip('warning-'+row+'-'+col,minX+width*(col+.5)/5,z,width*.115,glow,.075)
    }
  }
  releases.forEach((at,i)=>{
    const travel=(time-at)*frontSpeed
    if(travel<0||travel>=Math.abs(edgeZ-wallZ))return
    const z=wallZ+side*travel
    strip('front-'+i,mid,z,width,.37,.19)
    const wake=travel-.23
    if(wake>0)strip('wake-'+i,mid,wallZ+side*wake,width,.065,.13)
  })
}
