'use strict';
const $=id=>document.getElementById(id), T=THREE, canvas=$('stage'),PI=Math.PI, tau=PI*2, {sin,cos,pow,sqrt,abs}=Math;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)), smooth=x=>clamp(x)**2*(3-2*clamp(x));
let seed=38214;
function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const pick=a=>a[Math.floor(rnd()*a.length)], mix=(a,b,t)=>a+(b-a)*t;

let active=false, running=false, distance=0, current=-1, time=0, yaw=0, pitch=0, turning=0, tilt=0, step=0, side=0, busy=false, speed=0, ready=false, ended=false;
let renderer,scene,camera,mirror,reflection,water,sky,boat,bird,wings=[],flowers,worldTime={value:0},rings=Array.from({length:5},()=>new T.Vector3(0,0,-50)),ringId=0;
let flight=-10, flyDir=1,birdZ=0,birdX=0, fall=0;
const path=d=>-5+5*smooth((d+3)/36)+10*smooth((d-33)/37);
const vector=(...a)=>new T.Vector3(...a);
function mesh(g,m,x=0,y=0,z=0,parent=scene){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o
}
const basic=p=>new T.MeshBasicMaterial(p), lit=p=>new T.MeshLambertMaterial(p);
function surface(n,m,fn){
 let coords=[],uv=[],indices=[];
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  let a=j*(n+1)+i, [x,y,z,u=i/n,v=j/m]=fn(i/n,j/m);
  coords.push(x,y,z);uv.push(u,v);
  if(i*j)indices.push(a-n-2,a-n-1,a,a-n-2,a,a-1);
 }
 const g=new T.BufferGeometry();
 g.setAttribute("position",new T.Float32BufferAttribute(coords,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g
}
function batch(geo,mat,objs){
 const set=new T.InstancedMesh(geo,mat,objs.length),dummy=new T.Object3D();
 objs.forEach(([x,y,z,a,b,c,rx=0,ry=0,rz=0,color=0xffffff],i)=>{
  dummy.position.set(x,y,z);dummy.scale.set(a,b,c);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.updateMatrix();
  set.setMatrixAt(i,dummy.matrix);set.setColorAt(i,new T.Color(color))
 });
 scene.add(set);return set
}
function painting(w,h,fn){
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');fn(ctx,w,h);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.wrapT=map.wrapS=T.RepeatWrapping;map.anisotropy=4;return map
}
const textures={};
async function init(context){
 renderer=new T.WebGLRenderer({canvas,context,antialias:true,powerPreference:'high-performance'});
 renderer.debug.onShaderError=()=>{throw new Error("Shader compilation failed")};
 scene=new T.Scene();scene.fog=new T.FogExp2(0xeec295,.0097);
 camera=new T.PerspectiveCamera(56,1,.04,320);mirror=camera.clone();
 reflection=new T.WebGLRenderTarget(960,540);
 reflection.depthTexture=new T.DepthTexture(960,540);
 reflection.texture.colorSpace=T.SRGBColorSpace;
 await Promise.all(['lake','shore','home','bow','rock','wall','wood'].map(async k=>{
  let tex=await new T.TextureLoader().loadAsync(media[k]);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;textures[k]=tex;
 }));
 if(failed)return;
 for(let name of ['rock','wall','wood']){
  textures[name].wrapT=textures[name].wrapS=T.RepeatWrapping
 }
 scene.add(new T.HemisphereLight(0xffefd9,0xffba85,1.48));
 const sun=new T.DirectionalLight(0xffdec0,2.25);sun.position.set(6,8,-7);scene.add(sun);
 sky=mesh(new T.SphereGeometry(230,40,20),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{image:{value:textures.lake}},
 vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform sampler2D image;varying vec3 dir;void main(){
 vec3 d=normalize(dir);
 float u=.5+atan(d.x,-d.z)/2.6;
 float v=.444+asin(d.y)/1.3;
 gl_FragColor=texture2D(image,vec2(1.-abs(mod(u,2.)-1.),clamp(v,.003,.998)));
 #include <colorspace_fragment>
 }`}));
 sky.renderOrder=-30;
 water=mesh(new T.PlaneGeometry(360,360),new T.ShaderMaterial({
 uniforms:{lake:{value:reflection.texture},depthMap:{value:reflection.depthTexture},shadeMap:{value:null},
    t:worldTime,r:{value:rings},projScale:{value:new T.Vector2()}},
 vertexShader:`varying vec3 p;varying vec4 screen;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;screen=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=screen;}`,
 fragmentShader:`uniform sampler2D lake,depthMap,shadeMap;uniform float t;uniform vec3 r[5];uniform vec2 projScale;
 varying vec3 p;varying vec4 screen;
 float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 float sceneDepth(vec2 uv){
   float s=texture2D(depthMap,uv).x;
   return 1./((1.-s)/.04+s/320.);
 }
 vec2 projectRay(vec3 ray){
   vec3 q=mat3(viewMatrix)*vec3(ray.x,-ray.y,ray.z);
   return .5+vec2(1.,-1.)*projScale*q.xy/max(.01,-q.z);
 }
 void main(){
   vec2 uv=screen.xy/screen.w*.5+.5;uv.y=1.-uv.y;
   vec3 ray=normalize(p-cameraPosition);
   vec2 pos=p.xz;
   float footprint=max(length(dFdx(pos)),length(dFdy(pos)));
   float micro=1.-smoothstep(.024,.16,footprint);
   float mid=1.-smoothstep(.08,.69,footprint);
   float large=1.-smoothstep(.6,3.8,footprint);
   // Slopes of crossing wind waves. Filter small waves before the horizon aliases.
   vec2 q=pos+vec2(.13,-.043)*t;
   float bend=noise(q*.75);
   float swell=sin(dot(q,vec2(1.33,6.8))+t*.62+2.3*bend);
   float wave=sin(dot(pos,vec2(-4.2,16.6))-2.79*t+4.*bend);
   float chop=noise(pos*vec2(2.8,10.3)+vec2(-.45,t*1.25))-.5;
   float cap=noise(pos*vec2(7.,27.)+vec2(t*.43,-t*1.84))-.5;
   vec2 slope=vec2(.0035,.0049)*swell*large+vec2(-.0029,.0045)*wave*mid;
   slope+=vec2(chop*.012, .024*chop)*mid+vec2(-.012,.026)*cap*micro;
   float ring=0.;
   for(int i=0;i<5;i++){
    float age=t-r[i].z;
    if(age>=0.&&age<3.4){
     vec2 diff=pos-r[i].xy;float x=length(diff)-age*.93;
     float pulse=sin(x*29.)*exp(-x*x*11.-age*1.04);
     slope+=normalize(diff+.0001)*pulse*.079;ring+=pulse;
    }
   }
   vec3 normal=normalize(vec3(slope.x,1.,slope.y));
   vec3 reflected=reflect(ray,normal);
   // Nearby stems meet their reflections at the waterline. Distant sky moves more.
   float z0=sceneDepth(uv);
   float parallax=clamp(1.-screen.w/z0,0.,1.);
   vec2 off=(projectRay(reflected)-uv)*parallax;
   off*=smoothstep(0.,.035,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
   vec2 sampleUV=clamp(uv+off,.001,.999);
   float z1=sceneDepth(sampleUV);
   if(z1<screen.w*.984){sampleUV=uv;z1=z0;}
   vec2 blur=vec2(.00037,.00066)*(.6+parallax);
   vec3 image=texture2D(lake,sampleUV).rgb*.62;
   image+=.19*(texture2D(lake,sampleUV+blur).rgb+texture2D(lake,sampleUV-blur).rgb);
   float shade=texture2D(shadeMap,vec2((pos.x+17.)*22./1024.,1.-(4.-pos.y)*22./2048.)).r;
   float mu=clamp(dot(-ray,normal),0.,1.);
   float fresnel=.021+.979*pow(1.-mu,5.);
   float reflectionWeight=mix(fresnel,sqrt(fresnel),.73);
   vec3 deep=mix(vec3(.008,.027,.027),vec3(.021,.081,.075),.28+.5*bend);
   vec3 waterColor=mix(deep*shade,image*vec3(.95,.976,.957),reflectionWeight);
   // Only unobstructed sky can reflect the solar disc. No painted highlight stripe.
   vec3 sun=normalize(vec3(.135,.277,-1.));
   vec2 error=reflected.xy-sun.xy;
   float visible=smoothstep(110.,190.,z1)*shade;
   float glint=exp(-dot(error,error)*565.);
   float scatter=exp(-365.*error.x*error.x-51.*error.y*error.y);
   float facet=noise(pos*vec2(13.,65.)+vec2(t*.5,t*2.7));
   float specks=smoothstep(.62,.96,facet)*micro*micro;
   waterColor+=vec3(1.,.59,.23)*visible*(glint*1.5+scatter*(.105+specks*.58));
   waterColor+=vec3(1.,.91,.66)*max(0.,ring)*.083;
   gl_FragColor=vec4(waterColor,1.);
   #include <colorspace_fragment>
 }`
 }),0,0,-45);water.rotation.x=-PI/2;
 water.onBeforeRender=(_,s,c)=>{
   const e=c.projectionMatrix.elements;
   water.material.uniforms.projScale.value.set(e[0]*.5,e[5]*.5)
 };
 environment();bridge();garden();kingfisher();
 boat=mesh(new T.PlaneGeometry(2,1),basic({map:textures.bow,transparent:true,depthTest:false,fog:false}),0,0,0);
 boat.renderOrder=12;
 resize();
}
function grove(x,z,w,h,rotation=0,flip=false,key='shore',base=-.12,tint=0xffffff){
 // Preserve partial leaf coverage at sub-pixel scales. The same layers appear in the reflection.
 const mat=basic({map:textures[key],fog:false,transparent:true,alphaTest:.012,side:T.DoubleSide,color:tint});
 mat.forceSinglePass=true;
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec4 c=texture2D(map,vMapUv,.29);
   vec3 rgb=c.rgb;
   float lum=dot(rgb,vec3(.2126,.7152,.0722));
   float autumn=smoothstep(.04,.25,rgb.r-rgb.b);
   float pine=smoothstep(.001,.035,rgb.g-rgb.b)*(1.-smoothstep(.005,.12,rgb.r-rgb.g));
   rgb=mix(vec3(lum),rgb,1.05);
   rgb*=1.+.16*autumn+.48*pine;
   rgb+=vec3(.017,.038,.009)*pine+vec3(.028,.007,.001)*autumn;
   float haze=smoothstep(13.,96.,1./gl_FragCoord.w);
   diffuseColor.rgb*=max(rgb,vec3(.0));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.233,.167),.235*haze);
   diffuseColor.a*=smoothstep(.015,.965,c.a);
  `);
 };
 let m=mesh(new T.PlaneGeometry(w,h),mat,x,base+h/2,-z);
 m.renderOrder=-z;
 m.rotation.y=rotation;if(flip)m.scale.x=-1;return m
}
function environment(){
 grove(-20,34,25,11,.22);grove(20,33,22,10,-.21,true);
 grove(-16,30,15,6,.3,false,'shore',-.24,0xbeb188);
 grove(18,28,15,7,-.5,true,'shore',-.24,0xd39160);
 grove(-23,52,33,14,.58,true,'shore',-.34,0xa9b299);
 grove(26,55,20,9,-.88,false,'shore',-.25,0xc6c09a);
 grove(-13,88,39,15,.23,false,'shore',-.42,0xd9ae7f);
 grove(34,86,39,16,-.17,true,'shore',-.42,0xbdac87);
 grove(10,84,14,7.88,0,false,'home',.21);
 grove(2.9,82,10,4.8,.23,false,'shore',-.51,0xefe8c9);grove(17.3,82,10,5.3,-.18,true,'shore',-.56);
 grove(-.7,89,18,8.4,.15,true,'shore',-.55,0xdec190);
 grove(21.5,89,17,8.1,-.2,false,'shore',-.45,0xfcd8a9);
 const light=new T.PointLight(0xffb465,9.5,7,2);light.position.set(10,2.38,-83);scene.add(light);
 const wood=textures.wood,boards=[],poles=[],caps=[];
 for(let i=0;i<36;i++)boards.push([10,.34,-72-i*.37,2.54,.18,.359,0,rnd()*.009,0,pick([0xfad79f,0xeed0b1,0xbcaca0])]);
 for(let x of [8.77,11.23])for(let j=0;j<5;j++){
  poles.push([x,.32,-72-j*2.58,.125,1.45,.125]);
  caps.push([x,1.06,-72-j*2.58,.14,.048,.14])
 }
 const block=new T.BoxGeometry(),mat=lit({map:wood});
 const timber=mat.clone();
 timber.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.y = (uv.y+.5+mod(floor(abs(instanceMatrix[3].z)/.37),13.))/13.;')};
 batch(block,timber,boards);batch(new T.CylinderGeometry(1,1,1,12),mat,poles);batch(new T.CylinderGeometry(1,1,1,12),lit({map:wood}),caps);
 mesh(new T.BoxGeometry(13,.43,3.05),lit({map:textures.rock,color:0x8e8871}),10,.02,-85.53);
 const rocks=[];
 for(let i=0;i<90;i++){
  let x=rnd()*25-12.5;if(abs(x)<2.12)continue;
  rocks.push([10+x,-.105,-82.7-rnd()*2.3,.34+rnd(),.16+rnd()*.36,.46+rnd(),rnd(),rnd(),rnd(),pick([0xbecc94,0xb9bc9a,0x919e6d])])
 }
 batch(new T.DodecahedronGeometry(1,2),lit({map:textures.rock}),rocks)
}
function bridge(){
 const mat=lit({map:textures.wall,side:T.DoubleSide}),dark=lit({map:textures.wall,color:0x766c63,side:T.DoubleSide});
 const deck=x=>5.34-4.65*(1-cos(x/13*1.55));
 const underside=x=>sqrt(Math.max(0,1-(x/4.65)**2))*4.3;
 for(let z of [-31,-34]){
  mesh(surface(200,1,(u,v)=>{
   let x=(u-.5)*26,y=mix(underside(x)-.055,deck(x),v);return [x,y,z,x/3.45,y/3.45]
  }),mat);
 }
 mesh(surface(90,1,(u,v)=>{let x=-4.65*cos(u*PI);return [x,4.3*sin(u*PI)-.082,-31-v*3,u*4,v]}),dark);
 mesh(surface(70,1,(u,v)=>{let x=(u-.5)*26;return [x,deck(x),-31-v*3,u*6,v]}),mat);
 const blocks=[],pillars=[],rails=[],balls=[];
 for(let j=0;j<41;j++){
  let a=PI*(j+.5)/41;
  blocks.push([4.9*cos(a),4.55*sin(a)-.05,-32.5,.5,.346,3.14,0,0,a,pick([0xb8a686,0x978064,0xb99f7e,0xc7b899,0x9f927b])])
 }
 for(let z of [-30.99,-34.01]){
  for(let i=-10;i<=10;i++){
   let x=i*1.25,y=deck(x);
   pillars.push([x,y+.42,z,.224,1.04,.235],[x,y+.9,z,.265,.09,.27],[x,y+.11,z,.3,.23,.3]);
   balls.push([x,y+1.03,z,.122,.15,.122]);
   if(i===10)continue;
   let dy=deck(x+1.25)-y,l=Math.hypot(1.25,dy);
   for(let [h,w,b] of [[.67,.14,.18],[.025,.195,.36]])rails.push([x+.625,y+dy/2+h,z,l,w,b,0,0,Math.atan2(dy,1.25)]);
  }
 }
 const cols=lit({map:textures.rock}), box=new T.BoxGeometry();
 batch(box,lit({map:textures.rock}),blocks);batch(box,cols,pillars);batch(box,cols,rails);
 batch(new T.SphereGeometry(1,8,6),cols,balls)
}
// A thin leaf or petal receives light on both sides, including in the mirror pass.
function botanical(map,petal=false){
 return new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{albedo:{value:map},clock:worldTime,petal:{value:petal}},
  vertexShader:`varying vec2 st;varying vec3 n,p,ink;uniform float clock;uniform bool petal;
  void main(){
   st=uv;ink=instanceColor;
   mat3 basis=mat3(instanceMatrix);
   n=normalize(basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]))));
   p=(instanceMatrix*vec4(position,1.)).xyz;
   if(!petal) p.y+=.012*length(st-.5)*sin(clock*1.53+p.x*2.75+p.z*1.23);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`uniform sampler2D albedo;uniform bool petal;varying vec2 st;varying vec3 n,p,ink;
  void main(){
   vec3 N=normalize(n), V=normalize(cameraPosition-p);
   vec3 L=normalize(vec3(.135,.29,-1.));
   if(dot(N,V)<0.) N=-N;
   float front=max(dot(L,N),0.), through=max(-dot(L,N),0.);
   vec3 tex=texture2D(albedo,st).rgb;
   vec3 c;
   if(petal){
    float v=st.y, middle=1.-abs(st.x*2.-1.);
    // The petal lightens towards its throat, with pigment strongest at the tip.
    c=mix(vec3(1.,.84,.57),ink,smoothstep(.03,.51,v)*.57);
    c=mix(c,ink,smoothstep(.18,.99,v))*tex;
    float open=smoothstep(.04,.78,v);
    c*=vec3(.57,.61,.67)+vec3(.32,.29,.24)*front+vec3(.55,.43,.36)*through;
    c*=.56+.38*open+.1*middle;
    c+=vec3(.16,.115,.095)*pow(v,3.)*(.3+through);
   }else{
    float r=length(st-.5)*2.1;
    float edge=smoothstep(.74,1.,r);
    float sky=.32+.24*abs(N.y);
    c=tex*ink*(vec3(.78,.75,.79)*sky+front*vec3(.81,.62,.39)+through*vec3(.68,.52,.17));
    float exposure=.74+.26*smoothstep(.0,.36,p.y);
    c*=exposure;
    c+=vec3(.141,.103,.02)*through*(.15+1.18*edge);
    c+=vec3(.012,.026,.021)*(1.-abs(dot(N,V)));
    c+=vec3(.09,.076,.026)*smoothstep(.9,.97,r)*through;
    c+=vec3(.56,.38,.19)*pow(max(dot(reflect(-L,N),V),0.),45.);
    c*=cameraPosition.y<0.?.75:1.;
   }
   float d=distance(p,cameraPosition);
   gl_FragColor=vec4(mix(c,vec3(.856,.539,.3),1.-exp(-.000094*d*d)),1.);
   #include <colorspace_fragment>
  }`
 })
}
function garden(){
 const pads=[],stems=[],petals=[],cores=[],stamens=[];
 const leafmap=painting(512,512,(ctx,w,h)=>{
  const grad=ctx.createRadialGradient(256,256,0,256,256,256);
  for(const [v,c] of [[0,'#f0e297'],[.08,'#aecc6c'],[.22,'#82ae5b'],[.63,'#72a35c'],[.92,'#9bc475'],[1,'#d9d877']])grad.addColorStop(v,c);
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  for(let i=0;i<22;i++){
   ctx.save();ctx.translate(256,256);ctx.rotate(i*tau/22+.02*sin(i*32));
   ctx.fillStyle=i%2?'#44623319':'#ffea8610';
   ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,256,0,tau/22);ctx.fill();
   ctx.lineWidth=1.85;ctx.strokeStyle='#e5ee958a';ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(150,5,254,0);ctx.stroke();
   ctx.strokeStyle='#deef9966';ctx.lineWidth=.72;
   for(let j=0;j<17;j++){
    const start=30+j*12;
    for(let sign of [-1,1]){
     ctx.beginPath();ctx.moveTo(start,2);ctx.quadraticCurveTo(start+16,sign*7,start+35,sign*(start*.144+3));ctx.stroke();
    }
   }
   ctx.restore()
  }
  for(let i=0;i<48;i++){
   let x=rnd()*w,y=rnd()*h,r=rnd()**4*4;
   ctx.fillStyle='#1a522751';ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
   ctx.fillStyle='#fffeddca';ctx.beginPath();ctx.arc(x+.28*r,y-.32*r,.38*r,0,tau);ctx.fill()
  }
 });
 const petalmap=painting(128,256,(ctx,w,h)=>{
  const g=ctx.createLinearGradient(0,0,w,0);
  for(const [v,c] of [[0,'#fffcf6'],[.12,'#e1c5c4'],[.44,'#fffaf5'],[.76,'#fff7f6'],[.92,'#e7d5da'],[1,'#fffefc']])g.addColorStop(v,c);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(let i=0;i<80;i++){
   ctx.strokeStyle=rnd()>.5?'#ffffff46':'#ce727426';ctx.beginPath();let x=rnd()*w;
   ctx.moveTo(x,0);ctx.quadraticCurveTo(x+6,h*.5,x-4,h);ctx.lineWidth=rnd()*1.35;ctx.stroke()
  }
 });
 for(let j=0;j<130;j++){
  let z=j<40?rnd()*13:36+29*rnd(),sign=j%2?1:-1;
  let center=path(z)+sign*(1.95+pow(rnd(),1.7)*9);
  for(let i=0;i<8;i++){
   let d=z+rnd()*2,x=center+(rnd()-.5)*2.5;
   if(abs(x-path(d))<1.47)continue;
   let s=.17+rnd()*.31,h=.021+pow(rnd(),4)*.34,lean=Math.min(.48,.055+h/s*.64);
   pads.push([x,h,-d,s,s,s,(rnd()-.5)*lean,rnd()*6,(rnd()-.5)*lean,pick([0xfff8c9,0xd6edcb,0xb8e1e4,0xeaf3e2,0xdde7af])]);
   stems.push([x,h/2,-d,.007,h,.007]);
  }
  if(rnd()>.82&&j>3)continue;
  let y=.36+rnd()*.44,s=.15+rnd()*.14;
  const ivory=(j*37%10)<4, opening=.52+.46*cos(j*8.16);
  const tones=ivory?[0xfff7e4,0xfffffb,0xfffff7,0xfff1ee]:[0xf991ad,0xffadc4,0xffc1cf,0xf78ca4];
  stems.push([center,y/2,-z,.009,y,.009]);
  cores.push([center,y+.307*s,-z,s*.188,s*.112,s*.188]);
  for(let k=0;k<16;k++){
   const a=k*tau/16;
   stamens.push([center+.21*s*cos(a),y+s*(.32+.04*sin(k*3)),-z+.21*s*sin(a),.021*s,.123*s,.021*s,.26*sin(a),0,-.26*cos(a)])
  }
  for(let l=0;l<3;l++)for(let i=0;i<8-l;i++){
   let a=tau*i/(8-l)+l*1.82+j;
   const spread=.66+opening*.49-l*.316+rnd()*.21;
   petals.push([center,y,-z,s*(1-l*.116),s*(.97-l*.115),s,spread,a,.055*sin(i*22+j),pick(tones)])
  }
 }
 const pad=(u,v)=>{
  let a=u*(tau-.013),r=v*(1-.022*cos(6*a)-.018*sin(11*a));
  return [cos(a)*r,v*v*(.156+sin(5*a)*.038+sin(9*a)*.019)+v*.038*sin(a*3.),sin(a)*r,.5+.47*r*cos(a),.5+.47*r*sin(a)]
 };
 const detail=[];
 function patches(g,m,items,far=g){
  const groups={};
  for(const obj of items)(groups[Math.floor(-obj[2]/8)]??=[]).push(obj);
  for(const [bin,group] of Object.entries(groups)){
   const obj=batch(g,m,group);
   if(far!==g)detail.push({obj,g,far,center:Number(bin)*8+4});
  }
 }
 scene.onBeforeRender=(_,s,cam)=>{
  for(const {obj,g,far,center} of detail){
   const close=Math.abs(center+cam.position.z)<17;
   obj.visible=close||!!far;
   obj.geometry=close||!far?g:far;
  }
 };
 patches(surface(48,4,pad),botanical(leafmap),pads,surface(24,2,pad));
 patches(new T.CylinderGeometry(1,1,1,5,1,true),lit({color:0x7c9748,emissive:0x1e3015}),stems);
 const petal=(u,v)=>{
  let a=2*u-1,w=pow(Math.max(0,sin(v*PI)),.68);
  return [a*w*(.293+.073*v),v,.21*w+.22*v+.074*v**6-.13*a*a*w]
 };
 patches(surface(6,8,petal),botanical(petalmap,true),petals,surface(4,4,petal));
 patches(new T.SphereGeometry(1,8,5),lit({color:0xffc04b,emissive:0xa96509}),cores);
 patches(new T.CylinderGeometry(.82,1,1,4),basic({color:0xffcf62}),stamens,null);
 water.material.uniforms.shadeMap.value=pondShadows(pads)
}
function pondShadows(pads){
 // Project a soft contact shadow and a longer, sun-facing penumbra onto the lake.
 const tex=painting(1024,2048,ctx=>{
  ctx.fillStyle='white';ctx.fillRect(0,0,1024,2048);
  ctx.scale(22,22);ctx.translate(17,4);
  function shade(x,z,w,h,alpha){
   ctx.save();ctx.translate(x,z);ctx.scale(w,h);
   const g=ctx.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,'rgba(0,0,0,'+alpha+')');g.addColorStop(.54,'rgba(0,0,0,'+alpha*.82+')');g.addColorStop(1,'rgba(0,0,0,0)');
   ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  for(const [x,h,z,s] of pads){
   shade(x,-z,s*1.29,s*1.29,.64/(1+6*h));
   shade(x-h*.37,-z-h*2.6,s+h*.84,s+h,.32/(1+h*4))
  }
  shade(0,31,19,6,.74);shade(10,78,2.4,12,.76);
 });
 tex.colorSpace=T.NoColorSpace;tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;return tex
}
function kingfisher(){
 bird=new T.Group();scene.add(bird);
 function oval(x,y,z,w,h,d,c,parent=bird){
  let o=mesh(new T.SphereGeometry(1,16,10),lit({color:c}),x,y,z,parent);o.scale.set(w,h,d);return o
 }
 oval(0,0,0,.18,.077,.073,0x057696);
 oval(.03,-.031,0,.142,.06,.071,0xd77023);
 oval(.121,.048,0,.086,.082,.078,0x007e98);
 oval(.147,.008,0,.057,.037,.074,0xffedca);
 oval(-.165,.023,0,.114,.018,.048,0x0e566c);
 let beak=mesh(new T.ConeGeometry(.023,.161,9),basic({color:0x231717}),.263,.038,0,bird);beak.rotation.z=-1.65;
 for(let sign of [-1,1]){
  oval(.157,.069,.068*sign,.014,.014,.012,0x10191e);
  oval(.161,.073,.079*sign,.003,.003,.003,0xffffff);
  let joint=new T.Group();bird.add(joint);wings.push(joint);
  oval(-.017,.021,sign*.109,.104,.025,.15,0x068db5,joint);
  for(let i=0;i<9;i++){
   let p=oval(.025-i*.022,.017,sign*(.235-i*.011),.023,.012,.125-i*.006,i%2?0x1c5976:0x174869,joint);
   p.rotation.y=sign*(-.18-i*.076);
  }
 }
 bird.scale.setScalar(1.32);bird.visible=false
}
function ripple(x,z){rings[ringId++%5].set(x,z,time)}
// The same journey runs during startup, without WebGL, and after a lost context.
const marks=Object.keys(media.views).map(Number).sort((a,b)=>a-b);
const stills=new Map(),previews=new Map();
const lightMode=new URLSearchParams(location.search).get('lite')==='1';
const desktop=!lightMode && matchMedia('(pointer:fine), (min-width:1024px)').matches;
let shown=null,live=false,failed=false;
function getView(n,preview=false){
 const store=preview?previews:stills;
 if(!store.has(n)){
  const img=new Image();
  img.alt='';img.decoding='async';img.dataset.mark=n;
  if(desktop&&!preview){
   img.onerror=()=>{img.onerror=null;img.src=media.views[n]};
   img.src=media.desktop[n]
  }else img.src=media.views[n];
  store.set(n,img)
 }
 return store.get(n)
}
function renderViews(dt){
 const d=distance;
 let i=0;
 while(i+1<marks.length&&d>=marks[i+1])i++;
 const n=marks[i];
 let img=getView(n);
 // Never hold the first frame or a chapter jump for a large download.
 if(desktop&&(!img.complete||!img.naturalWidth)){
  img=getView(n,true)
 }
 if(img.complete&&img.naturalWidth&&img!==shown){
  const old=shown;shown=img;
  $('views').appendChild(img);
  if(old){
   img.classList.remove('visible');
   void img.offsetWidth;
   setTimeout(()=>{if(shown!==old)old.remove()},650)
  }
  img.classList.add('visible');
  // Keep only adjacent desktop views decoded and leave bandwidth for live textures.
  for(const key of stills.keys()){
   if(Math.abs(marks.indexOf(key)-i)>1)stills.delete(key)
  }
  if(i+1<marks.length&&!renderer&&!streaming&&img===stills.get(n))getView(marks[i+1])
 }
 if(!shown)return;
 turning=mix(turning,yaw,1-Math.exp(-dt*5));tilt=mix(tilt,pitch,1-Math.exp(-dt*5));
 const phase=clamp((d-n)/((marks[i+1]||81)-n));
 const x=-turning*7-side*1.2, y=tilt*13+sin(time*1.26)*.22;
 const zoom=1.005+phase*.045+Math.max(abs(x),abs(y)-.22)*.02;
 shown.style.transform='translate('+x+'%,'+y+'%) scale('+zoom+')'
}
// Use the continuous camera pass when WebGL is unavailable. Both renderers
// follow the same distance curve, including the slower walk along the pier.
const sail=$('sail');
const routeTime=d=>Math.min(d,66)/1.27+Math.max(0,d-66)/.92;
// Video timestamps have finite precision. Keep an exact chapter seek on its boundary.
const routeDistance=t=>Math.min(80.2,Math.round((Math.min(66,t*1.27)+Math.max(0,t-66/1.27)*.92)*10000)/10000);
let motion=false,streaming=false,needSeek=false,blocked=false,compact=false;
let retryTimer,manualUntil=0;
function showMotion(value){
 motion=value;
 document.body.classList.toggle('motion',value)
}
function syncPlayback(){
 if(!streaming)return;
 if(!active||!running||document.hidden||$('paper').open||time<manualUntil){
  if(!sail.paused)sail.pause();
 }else if(sail.paused&&!blocked&&!sail.ended){
  const request=sail.play();
  if(request)request.catch(e=>{
   if(e.name==='NotAllowedError'){blocked=true;showMotion(false)}
  })
 }
}
function seekRoute(){
 if(!streaming)return;
 if(sail.readyState===0){needSeek=true;return}
 needSeek=false;
 const target=routeTime(distance);
 // Some static servers can only start a movie at zero. Keep the interactive
 // views at the requested location instead of silently returning to the start.
 if(sail.seekable.length&&target>sail.seekable.end(sail.seekable.length-1)+.1){
  stopRoute();return
 }
 sail.currentTime=target;
 syncPlayback()
}
function stopRoute(){
 clearTimeout(retryTimer);
 if(!streaming)return;
 streaming=false;showMotion(false);sail.pause();sail.removeAttribute('src');sail.load()
}
function startRoute(small=!desktop||!media.sailHD){
 if(live||streaming||!sail.canPlayType('video/mp4'))return;
 streaming=true;compact=small;needSeek=true;blocked=false;
 sail.muted=true;sail.src=small?media.sail:media.sailHD;
 syncPlayback();
 if(!small)retryTimer=setTimeout(()=>{if(!motion)reduceStream()},5500)
}
function reduceStream(){
 const smaller=!compact;
 stopRoute();
 if(smaller)startRoute(true)
}
sail.onloadedmetadata=()=>{if(needSeek&&distance>.6)seekRoute();else needSeek=false};
sail.onplaying=sail.onseeked=()=>{
 if(!streaming||live||blocked||sail.readyState<2)return;
 clearTimeout(retryTimer);
 showMotion(true)
};
sail.onwaiting=()=>{
 if(!streaming||!motion||sail.seeking)return;
 clearTimeout(retryTimer);
 retryTimer=setTimeout(()=>{if(streaming&&running&&sail.readyState<3)reduceStream()},compact?9000:3500)
};
sail.onerror=()=>{if(streaming)reduceStream()};
function resumeRoute(){
 if(streaming&&blocked){blocked=false;seekRoute()}
}
document.addEventListener('pointerup',resumeRoute,true);
document.addEventListener('keydown',resumeRoute,true);
document.addEventListener('visibilitychange',syncPlayback);
function moveView(dt){
 turning=mix(turning,yaw,1-Math.exp(-dt*5));tilt=mix(tilt,pitch,1-Math.exp(-dt*5));
 const x=-turning*7-side*1.2,y=tilt*13;
 const zoom=1+Math.max(abs(x),abs(y))*.02;
 sail.style.transform='translate('+x+'%,'+y+'%) scale('+zoom+')'
}
function useViews(error){
 if(failed)return;
 failed=true;live=false;
 for(const r of rings)r.z=-50;
 document.body.classList.remove('live');
 if(error)console.warn('已使用兼容画面',error);
 renderViews(0);
 if(renderer){renderer.dispose();renderer=null}
 startRoute()
}
canvas.addEventListener('webglcontextlost',()=>useViews());
function drawScene(dt){
 if(!live){if(motion)moveView(dt);else renderViews(dt);return}
 try{renderWorld(dt)}catch(error){useViews(error)}
}
async function startRenderer(){
 if(lightMode){startRoute();return}
 try{
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
  if(!gl){startRoute();return}
  // Keep the voyage moving even on a slow texture download.
  setTimeout(()=>{if(!live&&!failed)startRoute()},2200);
  await init(gl);
  if(failed||gl.isContextLost())return;
  for(const r of rings)r.z=-50;
  renderWorld(0);
  if(gl.isContextLost()||failed)return;
  live=true;document.body.classList.add('live');stopRoute()
 }catch(error){useViews(error)}
}
function viewEffects(ctx,w,h){
 for(const r of rings){
  const age=(time-r.z)/2.6;
  if(age<0||age>=1)continue;
  ctx.save();ctx.translate(r.x*w,r.y*h);ctx.scale(1,.23);
  const size=Math.min(w,h)*.21;
  for(let j=0;j<3;j++){
   const radius=(age-j*.11)*size;
   if(radius<=0)continue;
   ctx.beginPath();ctx.arc(0,0,radius,0,tau);
   ctx.lineWidth=2.6;ctx.strokeStyle='rgba(48,54,41,'+(.5*(1-age))+')';ctx.stroke();
   ctx.translate(0,-3);ctx.strokeStyle='rgba(255,240,184,'+(.88*(1-age))+')';ctx.stroke()
  }
  ctx.restore()
 }
 const ft=time-flight;
 if(ft<0||ft>3.6)return;
 ctx.save();
 ctx.translate(w*(.49+flyDir*(ft*.23-.21)),h*(.63-.15*ft+.014*sin(9*ft)));
 const s=Math.min(w,h)*.0027/(1+.45*ft);
 ctx.scale(flyDir*s,s);
 ctx.fillStyle='#07555e';ctx.beginPath();ctx.ellipse(0,0,12,5,-.2,0,tau);ctx.fill();
 ctx.fillStyle='#e19c43';ctx.beginPath();ctx.ellipse(4,2,7,3,-.23,0,tau);ctx.fill();
 ctx.fillStyle='#053c4b';ctx.beginPath();ctx.arc(9,-4,5,0,tau);ctx.fill();
 ctx.beginPath();ctx.moveTo(11,-6);ctx.lineTo(25,-6);ctx.lineTo(11,-3);ctx.fill();
 ctx.fillStyle='#23949d';ctx.scale(1,sin(ft*43));
 ctx.beginPath();ctx.moveTo(3,0);ctx.quadraticCurveTo(-4,-16,-23,-21);
 ctx.quadraticCurveTo(-18,-5,-6,1);ctx.fill();ctx.restore()
}
function fly(){
 flight=time;flyDir=cos(time*1.1)>0?1:-1;birdX=(live?camera.position.x:path(distance))+sin(turning)*5;birdZ=-distance-5;
 if(live)ripple(birdX-2.5*flyDir,birdZ);else ripple(.48,.62);chirp()
}
function resize(){
 const w=innerWidth,h=innerHeight;
 $('dust').width=w;$('dust').height=h;
 if(!renderer||!camera||!reflection)return;
 // Respect the physical display resolution on desktop, including OS scaling.
 const budget=desktop?3840*2160:2400000;
 const limit=renderer.capabilities.maxTextureSize;
 renderer.setPixelRatio(Math.min(devicePixelRatio,desktop?3:1.65,limit/w,limit/h,Math.sqrt(budget/(w*h))));
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<1?68:Math.max(44,Math.min(58,96*h/w));camera.updateProjectionMatrix();
 const scale=Math.min(renderer.getPixelRatio(),(desktop?2560:1680)/w,Math.sqrt((desktop?2560*1440:1850000)/(w*h)));
 reflection.setSize(Math.ceil(w*scale),Math.ceil(h*scale))
}
addEventListener('resize',resize);resize();
const aboveWater=[new T.Plane(vector(0,1,0),.001)];
function renderWorld(dt){
 const d=distance, t=time;
 const walk=smooth((d-69)/3.5), bob=sin(t*1.37)*.029+sin(t*.73)*.025;
 const head=1.26+bob*(1-walk)+walk*(.8+Math.sin(d*4.7)*.023);
 const px=path(d)+side+.038*sin(t*.8)*(1-walk);
 const course=Math.atan((path(d+5)-path(d))/5);
 turning=mix(turning,yaw,1-Math.exp(-dt*5));tilt=mix(tilt,pitch,1-Math.exp(-dt*5));
 camera.position.set(px,head,-d);
 camera.rotation.set(-.047+Math.max(-.062-walk*.4,tilt)+cos(t*1.2)*.003,-course-turning,sin(t*.78)*.004*(1-walk),'YXZ');
 const fov=Math.tan(camera.fov*PI/360), size=fov*.92;
 const offset=Math.tan(turning);
 boat.position.copy(camera.position).add(vector(-offset,-fov*.86-Math.max(-.021,tilt)+sin(t*1.41)*.008,-1).applyQuaternion(camera.quaternion));
 boat.quaternion.copy(camera.quaternion);boat.rotateZ(.011*sin(t*.95));boat.scale.setScalar(size);
 boat.material.opacity=1-smooth((d-68)/3);
 const ft=t-flight;
 bird.visible=ft>=0&&ft<4.7;
 if(bird.visible){
  bird.position.set(birdX+flyDir*(ft*3.35-2.5),.21+ft*.81+.19*sin(ft*5),birdZ-ft*2.92);
  bird.rotation.set(0,flyDir>0?.5:PI-.5,.09*sin(ft*5),'YXZ');
  wings[0].rotation.x=1.18*sin(ft*61);wings[1].rotation.x=-wings[0].rotation.x
 }
 worldTime.value=t;
 mirror.copy(camera,false);mirror.position.y=-head;mirror.rotation.x*=-1;mirror.rotation.z*=-1;
 water.visible=boat.visible=false;sky.position.copy(mirror.position);
 renderer.clippingPlanes=aboveWater;
 renderer.setRenderTarget(reflection);renderer.render(scene,mirror);
 renderer.clippingPlanes=[];
 water.visible=true;boat.visible=d<71;sky.position.copy(camera.position);renderer.setRenderTarget(null);renderer.render(scene,camera)
}
const particles=Array.from({length:68},()=>[rnd(),rnd(),rnd(),rnd()]);
function dust(){
 const c=$('dust'),ctx=c.getContext('2d'),w=c.width,h=c.height;ctx.clearRect(0,0,w,h);
 if(active&&!live)viewEffects(ctx,w,h);
 for(let [a,b,k,m] of particles){
  const t=time+30*m;
  ctx.save();
  if(k>.79||fall>0&&k<.44){
   let shower=k<.44;
   ctx.translate(((a+t*.017)%1.22-.12)*w+sin(t*.86)*37,shower?((45-fall)*.043-b*.72)*h:((b+t*(.038+m*.023))%1.28-.15)*h);
   ctx.rotate(t*1.26+b*33);ctx.scale(.18+.82*abs(sin(t*1.6)),1);ctx.globalAlpha=.4+m*.42;
   ctx.fillStyle=m>.4?'#c34a1e':'#ed9a32';ctx.beginPath();let s=(.45+m)*Math.min(w,h)*.012;
   for(let i=0;i<=16;i++){let r=i%2?s*.36:s*(.78+.25*cos(i*PI/8));ctx.lineTo(r*cos(i*PI/8),r*sin(i*PI/8))}
   ctx.fill()
  }else if(!active){
   ctx.globalAlpha=(.34+.15*cos(t*.54))*k;ctx.fillStyle='#ffe7a4';ctx.shadowColor='#ffb336';ctx.shadowBlur=6;
   ctx.beginPath();ctx.arc(a*w+sin(t*.56)*24,(.27+b*.73)*h+cos(t*.38)*25,.6+m*1.4,0,tau);ctx.fill()
  }
  ctx.restore()
 }
}
let audio,master,soundOn=false,chosen=false,samples={},melody=0,echo,homeLast=-20;
function initSound(){
 if(!audio){
 audio=new (window.AudioContext||window.webkitAudioContext)();master=audio.createGain();master.gain.value=0;master.connect(audio.destination);
 const delay=audio.createDelay(),gain=audio.createGain();delay.delayTime.value=.36;gain.gain.value=.19;
 delay.connect(gain);gain.connect(delay);gain.connect(master);echo=delay;
 const buf=audio.createBuffer(2,audio.sampleRate*9,audio.sampleRate);
 for(let k=0;k<2;k++){
  let a=buf.getChannelData(k),n=0;
  for(let j=0;j<a.length;j++){n=.955*n+.045*(Math.random()*2-1);a[j]=n*(.31+.09*sin(j*tau*4/a.length)+.13*sin(j*tau*7/a.length))}
 }
 const wind=audio.createBufferSource();wind.buffer=buf;wind.loop=true;wind.connect(master);wind.start();
 for(let k of ['dog','rooster'])if(media[k])fetch(media[k]).then(r=>r.arrayBuffer()).then(v=>audio.decodeAudioData(v)).then(v=>samples[k]=v).catch(()=>{});
 setInterval(()=>{
  if(!soundOn||document.hidden)return;
  const notes=[196,293.66,392,440,0,369.99,293.66,220,0,164.81,220,293.66,0,246.94,196,0];
  const f=notes[melody++%notes.length];
  if(f)pluck(f,.047);
  if(active&&distance>58&&time-homeLast>17)hearth();
  if(active&&distance<68&&rnd()>.73)chirp()
 },2350)
 }
 audio.resume().catch(()=>{});
}
function note(freq,end,volume,life,wait=0,kind='sine'){
 if(!soundOn)return;let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+wait;
 o.type=kind;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+life*.74);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+Math.min(.019,life*.14));g.gain.exponentialRampToValueAtTime(.00001,t+life);
 o.connect(g);g.connect(master);g.connect(echo);o.start(t);o.stop(t+life+.05)
}
function pluck(f,v){[1,.33,.15,.086,.04].forEach((amp,i)=>note(f*(i+1.006),f*(i+1),amp*v,4.9/(1+.61*i)))}
function chirp(){note(2380,3490,.025,.24);note(3210,2170,.019,.31,.18);note(2770,3550,.014,.21,.49)}
function drip(){note(430,1120,.046,.18);note(590,1330,.021,.13,.085)}
function hearth(){
 if(!soundOn||time-homeLast<6)return;homeLast=time;
 function play(key,v,delay,rate){
 if(!samples[key])return;
 const s=audio.createBufferSource(),g=audio.createGain(),filter=audio.createBiquadFilter();
 filter.type='lowpass';filter.frequency.value=1850;s.buffer=samples[key];s.playbackRate.value=rate;
 g.gain.value=v;s.connect(filter);filter.connect(g);g.connect(master);g.connect(echo);s.start(audio.currentTime+delay)
 }
 play('rooster',.32,0,1);play('dog',.24,3.4,.95);play('dog',.18,3.93,.87)
}
const icon=(id,label,d)=>{let b=$(id);b.setAttribute('aria-label',label);b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'};
function sound(v){
 if(v){
  try{initSound()}catch{v=false;audio=null}
 }
 soundOn=v;
 if(audio)master.gain.setTargetAtTime(v?.84:0,audio.currentTime,.16);
 icon('sound',v?'关闭声音':'开启声音',v?'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4':'M3 10v4m4-8v12m5-15v5m0 8v5m5-14v6m4-3v4M3 3l18 18');
 if(v)pluck(293.66,.083)
}
// Browsers may block sound before a real user gesture. Never block sailing on audio.
function unlock(e){
 if(!active||chosen||$('sound').contains(e.target))return;
 chosen=true;sound(true)
}
document.addEventListener('pointerup',unlock,true);
document.addEventListener('keydown',unlock,true);
sound(false);$('sound').onclick=()=>{chosen=true;sound(!soundOn)};
function clearView(value){
 document.body.classList.toggle('clear',value);
 icon('view',value?'显示界面':'隐藏界面',value?'M2 4l20 16M3 9l-1 3q4 7 10 7l3-1M8 6q8-3 14 6l-2 3':'M2 12Q12-2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0')
}
clearView(false);$('view').onclick=()=>clearView(!document.body.classList.contains('clear'));
function fullscreen(){icon('wide',document.fullscreenElement?'退出全屏':'进入全屏',document.fullscreenElement?'M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5':'M3 9V4h6m6 0h6v5M3 15v5h6m6 0h6v-5')}
fullscreen();document.onfullscreenchange=fullscreen;
$('wide').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('paper').showModal()}};
$('poem').onclick=()=>$('paper').showModal();$('close').onclick=()=>$('paper').close();
$('paper').onclick=e=>{if(e.target===$('paper'))$('paper').close()};
const parts=$('fullPoem').innerHTML.split('<br>').map(line=>line.slice(0,-1).split('，'));
const tabs=[...document.querySelectorAll('#route button')],stops=[0,16,40,60,80.2];
let fadeTimer;
function hint(text){
 $('hint').textContent=text;$('hint').style.opacity=1;clearTimeout(fadeTimer);fadeTimer=setTimeout(()=>$('hint').style.opacity=0,4300)
}
function play(v){
 running=v;syncPlayback();
 icon('play',ended?'重游':v?'停留':'继续',ended?'M4 9A8 8 0 1 1 5 17M4 4v5h5':v?'M8 5v14M16 5v14':'M7 4l12 8-12 8z')
}
function chapter(){
 let n=distance>=60?3:distance>=40?2:distance>=16?1:0;
 $('progress').style.width='calc((100% - 48px) * '+Math.min(1,(n+(distance-stops[n])/(stops[n+1]-stops[n]))/3)+')';
 if(current===n)return;
 current=n;
 tabs.forEach((tab,i)=>tab.classList.toggle('on',n===i));
 $('verse').innerHTML=parts[n].map(x=>'<span>'+x+'</span>').join('');
 if($('verse').animate)$('verse').animate([{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'none'}],{duration:1300});
 $('action').textContent=['轻叩船舷','摇落秋叶','惊起翠羽','静听鸡犬'][n];
 pluck([196,220,293.66,246.94][n],.065);
 if(n===2)fly();
 if(n===3)hearth()
}
function resetView(){yaw=pitch=side=0}
function travel(where,auto){
 if(busy)return;
 busy=true;$('veil').style.opacity=1;
 setTimeout(()=>{
  clearTimeout(fadeTimer);$('hint').style.opacity=0;distance=where;current=-1;ended=false;flight=-20;resetView();turning=tilt=0;speed=step=manualUntil=0;seekRoute();play(auto);chapter();
  $('veil').style.opacity=0;busy=false;
 },390)
}
tabs.forEach((b,n)=>b.onclick=()=>travel(stops[n],running||ended));
function toggle(){if(ended)travel(0,true);else play(!running)}
$('play').onclick=toggle;
$('action').onclick=()=>{
 if(ended){travel(0,true);return}
 if(current===0){
  if(live)ripple(camera.position.x-1.18,-distance-3.25);else ripple(.34,.72);
  note(195,86,.12,.29,0,'triangle');note(307,147,.06,.22,.27,'triangle');drip()
 }else if(current===1){fall=45;pluck(392,.075)}
 else if(current===2)fly();
 else {if(!soundOn){chosen=true;sound(true)}homeLast=-20;hearth();hint("林萝深处，鸡犬相闻。")}
};
function enter(automatic=false){
 if(busy)return;
 if(!automatic&&!chosen&&!soundOn)sound(true);
 ready=true;
 active=true;distance=0;ended=false;speed=0;current=-1;resetView();flight=-20;turning=tilt=0;
 step=manualUntil=0;seekRoute();play(true);drawScene(0);document.body.classList.add('sailing');$('opening').inert=true;$('hud').inert=false;$('return').inert=false;chapter();busy=false;
 hint(automatic?'拖动环顾　·　轻触画面开启声音':'拖动环顾　·　点水起波　·　空格停舟')
}
$('enter').onclick=()=>enter();
$('return').onclick=()=>{
 if(!$('cover').hasAttribute('src'))$('cover').src=media.cover;
 active=false;clearView(false);play(false);document.body.classList.remove('sailing');$('hud').inert=true;$('return').inert=true;$('opening').inert=false;
};
$('hud').inert=true;$('return').inert=true;
let drag=null;const keys={};
canvas.onpointerdown=e=>{
 if(!active)return;canvas.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY,u:yaw,v:pitch}
};
canvas.onpointermove=e=>{
 if(!drag)return;
 yaw=clamp(drag.u+(drag.x-e.clientX)*1.5/innerWidth,-.88,.88);
 pitch=clamp(drag.v+(e.clientY-drag.y)*.94/innerHeight,-.41,.37)
};
canvas.onpointercancel=()=>drag=null;
canvas.onpointerup=e=>{
 if(!drag)return;let moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);drag=null;if(moved>6)return;
 if(!live){
  const x=e.clientX/innerWidth,y=e.clientY/innerHeight;
  if(y>.42&&distance<70){ripple(x,y);drip();if(current===2&&time-flight>2.5)fly()}
  else if(current===3)hearth();else fly();
  return
 }
 const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);
 const p=ray.ray.intersectPlane(new T.Plane(vector(0,1,0),0),new T.Vector3());
 if(p&&p.distanceTo(camera.position)<49&&-p.z<82){
  ripple(p.x,p.z);drip();if(current===2&&time-flight>2.5)fly()
 }else if(current===3)hearth();else fly()
};
canvas.ondblclick=resetView;
canvas.onwheel=e=>{if(active&&!e.ctrlKey&&abs(e.deltaY)>1)step+=clamp(e.deltaY*.008,-1,1)};
document.onkeydown=e=>{
 if(!active||$('paper').open)return;
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle();return}
 keys[e.code]=true;

 if(e.code==='KeyR')resetView();
 if(e.code==='KeyH'&&!e.repeat)$('view').click()
};
document.onkeyup=e=>delete keys[e.code];
window.onblur=()=>Object.keys(keys).forEach(k=>delete keys[k]);
document.onvisibilitychange=()=>{if(audio){if(document.hidden)audio.suspend().catch(()=>{});else audio.resume().catch(()=>{});}};
let prev=performance.now();
function frame(now){
 requestAnimationFrame(frame);
 const dt=Math.min((now-prev)*.001,.11);prev=now;time+=dt;
 fall=Math.max(0,fall-dt*14);dust();
 if(!active||!ready)return;
 if($('paper').open){if(streaming&&!sail.paused)sail.pause();return}
 if(!busy){
 const manual=(keys.ArrowUp||keys.KeyW?1:0)-(keys.ArrowDown||keys.KeyS?1:0);
 const steer=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
 const maxSide=distance<69?1.16:.81;
 side=clamp(side+steer*dt*1.4,-maxSide,maxSide);
 const before=distance,adjusting=manual||abs(step)>.012;
 if(adjusting)manualUntil=time+.15;
 const steering=time<manualUntil;
 if(streaming&&(steering||sail.paused&&running&&!ended&&!blocked))syncPlayback();
 if(streaming&&!blocked&&motion&&!steering){
  // Use decoded playback time to keep the boat and the caption together.
  if(!sail.seeking)distance=sail.ended?stops[4]:routeDistance(sail.currentTime);
  speed=0
 }else{
  const target=manual*3.6+(running&&!steering?(distance>66?.92:1.27):0);
  speed=mix(speed,target,1-Math.exp(-dt*6));
  const wheel=step*(1-Math.exp(-dt*7));step-=wheel;
  distance=clamp(distance+dt*speed+wheel,0,stops[4]);
  if(streaming&&steering&&(!sail.seeking||manualUntil-time<=dt))seekRoute()
 }
 if(before<69&&distance>=69)hint('舟已靠岸　·　沿栈桥步入林间');
 if(!ended&&distance>=stops[4]){
  ended=true;play(false);$('action').textContent='再游西湖';hint('归来，灯火已暖。');pluck(196,.089)
 }
 if(ended&&distance<stops[4]-.01){ended=false;current=-1;play(false)}
 chapter();
 }
 drawScene(dt)
}
enter(true);
document.body.classList.remove('starting');
requestAnimationFrame(frame);
requestAnimationFrame(()=>requestAnimationFrame(startRenderer));

