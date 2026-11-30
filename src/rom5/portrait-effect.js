import * as T from 'three'

// Coordinates on the rear forest panel of the cabinet, behind the exit glazing.
export const picture={x:5.65,bottom:2.2,z:-13,height:5.7,width:5.7*853/1280}
export const phases=[
  {start:0,peel:.72,flight:.75,count:420},
  {start:1.02,peel:.37,flight:.64,count:120}
]
const clamp=T.MathUtils.clamp
export const stretch=1.8
// Small integer products keep the CPU release timings and shader mask in step.
export function cellNoise(x,y,z){
  const k=T.MathUtils.euclideanModulo(x*23+y*67+z*43,251)
  return (k*k%251)/251
}
const seedNoise=`float noiseCell(vec3 p){float k=mod(dot(p,vec3(23.,67.,43.)),251.);return mod(k*k,251.)/251.;}`

export function printOnForest(scene,ink,parts){
  const arrival=new T.Vector2(-2,-2)
  let found=false
  scene.traverse(mesh=>{
    if(!mesh.isMesh||mesh.material.name!=='sky')return
    found=true
    const mat=mesh.material=mesh.material.clone()
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{ink:{value:ink},parts:{value:parts},arrival:{value:arrival},
        panel:{value:new T.Vector4(picture.x,picture.bottom,picture.width,picture.height)}})
      shader.vertexShader='varying vec3 worldInk;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nworldInk=(modelMatrix*vec4(position,1.)).xyz;')
      shader.fragmentShader='varying vec3 worldInk;uniform sampler2D ink,parts;uniform vec2 arrival;uniform vec4 panel;\n'+seedNoise+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        vec2 q=vec2((worldInk.x-panel.x)/panel.z+.5,(worldInk.y-panel.y)/panel.w);
        if(worldInk.z< -12.9 && all(greaterThanEqual(q,vec2(0.))) && all(lessThanEqual(q,vec2(1.)))){
          vec2 mask=texture2D(parts,q).rg;
          float fill=mix(arrival.x,arrival.y,step(.5,mask.g));
          float threshold=.84*q.y+.16*noiseCell(vec3(floor(q*vec2(57.,85.)),0.));
          if(mask.r>.5 && fill>=threshold)gl_FragColor.rgb=texture2D(ink,q).rgb;
        }`)
    }
  })
  if(!found)throw Error('В модели арены не найден материал пейзажа')
  return t=>phases.forEach(({start,peel,flight},i)=>arrival.setComponent(i,(t-start-flight)/peel))
}

function peelMesh(mesh,level,bounds,tangent){
  const mat=mesh.material=mesh.material.clone()
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{peel:level,extent:{value:new T.Vector2(bounds.min.y,Math.max(.04,bounds.max.y-bounds.min.y))},tangent:{value:tangent}})
    shader.vertexShader='varying vec3 shred;uniform float peel;uniform vec2 extent;uniform vec3 tangent;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      shred=(modelMatrix*vec4(transformed,1.)).xyz;
      float heightRank=.88*clamp((shred.y-extent.x)/extent.y,0.,1.);
      float tug=smoothstep(-.08,.08,peel-heightRank)*smoothstep(0.,.08,peel);
      mvPosition.xyz+=mat3(viewMatrix)*tangent*tug;
      gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader='varying vec3 shred;uniform float peel;uniform vec2 extent;\n'+seedNoise+'\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      float rank=.88*clamp((shred.y-extent.x)/extent.y,0.,1.)+.12*noiseCell(floor(shred*21.));
      if(peel>rank)discard;`)
  }
}

export function transfer(scene,meshes,targets,index){
  const {start,peel,flight,count}=phases[index],level={value:-1}
  const bounds=new T.Box3(),vertices=[],v=new T.Vector3()
  for(const mesh of meshes){
    const attr=mesh.geometry.attributes.position
    for(let i=0;i<attr.count;i++){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
      bounds.expandByPoint(v);vertices.push(v.clone())
    }
  }
  let state=29371+index
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const center=bounds.getCenter(new T.Vector3())
  const forward=new T.Vector3(picture.x-center.x,0,picture.z-center.z).normalize()
  const side=new T.Vector3(-forward.z,0,forward.x)
  const tangent=forward.clone().multiplyScalar(.105).addScaledVector(side,.065)
  for(const mesh of meshes)peelMesh(mesh,level,bounds,tangent)
  // Travel starts at actual posed vertices. Sort both ends so the front of the
  // dissolving figure feeds the corresponding gathering front in the landscape.
  const sources=Array.from({length:count},()=>{
    const at=vertices[Math.floor(rand()*vertices.length)]
    const noise=cellNoise(Math.floor(at.x*21),Math.floor(at.y*21),Math.floor(at.z*21))
    return {at,rank:.88*(at.y-bounds.min.y)/(bounds.max.y-bounds.min.y||1)+.12*noise}
  }).sort((a,b)=>a.rank-b.rank)
  const ends=Array.from({length:count},()=>targets[Math.floor(rand()*targets.length)])
    .sort((a,b)=>a.rank-b.rank)
  const particles=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({toneMapped:false,side:T.DoubleSide}),count)
  particles.frustumCulled=false;particles.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(particles)
  const paths=sources.map(({at,rank},i)=>{
    const end=ends[i]
    const origin=at.clone().addScaledVector(tangent,T.MathUtils.smoothstep(rank,0,.08)*.8)
    const entry=origin.clone().addScaledVector(forward,.85).addScaledVector(side,.8+rand()*.26)
    entry.y+=.13
    const neck=new T.Vector3(picture.x,picture.bottom+picture.height*.42,picture.z)
      .lerp(center,.55).addScaledVector(side,1.35+(rand()-.5)*.28)
    neck.y+=.15*(end.at.y-picture.bottom-picture.height*.42)+(rand()-.5)*.23
    return {curve:new T.CubicBezierCurve3(origin,entry,neck,end.at),end,depart:start+peel*rank,arrive:start+flight+peel*end.rank,
      size:.048+rand()*.065,spin:rand()*7}
  })
  const pixel=new T.Object3D()
  return time=>{
    level.value=(time-start)/peel
    let visible=0
    for(const path of paths){
      if(time<path.depart||time>=path.arrive)continue
      const u=clamp((time-path.depart)/(path.arrive-path.depart),0,1)
      const travel=.3*u+.7*u*u*(3-2*u)
      path.curve.getPoint(travel,pixel.position)
      pixel.rotation.z=.35*Math.sin(path.spin)*Math.sin(Math.PI*u)
      pixel.scale.setScalar(path.size*(.70+.65*Math.sin(Math.PI*u)))
      pixel.updateMatrix();particles.setMatrixAt(visible,pixel.matrix);particles.setColorAt(visible,path.end.color);visible++
    }
    particles.count=visible;particles.visible=visible>0
    if(visible){particles.instanceMatrix.needsUpdate=true;particles.instanceColor.needsUpdate=true}
  }
}
