import * as T from 'three';
import { seeded, type Kit } from '../yard/field';
import { buildings, dist, ground, key, landing, point, roads, sites, woods, type Point } from './level';

const tau = Math.PI * 2;
const west = -18, north = -50, width = 128, depth = 100;
const pads = sites.map(landing);
// A few direct connections cut through the corner of a shed. Bend the painted road
// around its foundation, retaining the exact junctions used by the mission.
const bends:Record<string,Point[]> = {
  'village-clinic':[point(54,-5)], 'yard-shop':[point(41,16),point(41,25)],
  'clinic-town':[point(69,-8),point(70,-2)],
};
const siteId=(p:Point)=>sites.find(s=>s.x===p.x&&s.z===p.z)?.id;
const lanes=roads.map(([a,b])=>[a,...(bends[`${siteId(a)}-${siteId(b)}`]??[]),b]);
const roof:Record<string,number> = {
  base:0x487f75, yard:0x958044, village:0x99583e, clinic:0x679ba5,
  shop:0x55758f, post:0x737455, town:0x80605b, relay:0x986141,
};

// One atlas for the whole bay. Paint coverage first, then distress the paint,
// shoulders and tyre tracks together, so that detail never swims under the camera.
function pavement() {
  const rand = seeded(7119), ppm = 20;
  const c = document.createElement('canvas'); c.width = width*ppm; c.height = depth*ppm;
  const g = c.getContext('2d',{willReadFrequently:true})!;
  g.setTransform(ppm,0,0,ppm,-west*ppm,-north*ppm);
  g.lineCap='round';g.lineJoin='round';
  function line(path:Point[],size:number,ink:string) {
    g.beginPath();for(const p of path)g.lineTo(p.x,p.z);
    g.strokeStyle=ink;g.lineWidth=size;g.stroke();
  }
  function disc(x:number,z:number,r:number,ink:string){
    g.fillStyle=ink;g.beginPath();g.arc(x,z,r,0,tau);g.fill();
  }
  const roadsToPaint = [...lanes,[point(-6,0),sites[0]]];
  for(const b of buildings){
    const s=sites.find(s=>s.id===b.site)!;
    line([point(b.x,b.z+1.6),s],2.3,'#987a54');
    disc(b.x,b.z,3.5,'#897653');
  }
  for(const p of woods){
    const radius=.92+rand()*.22;
    disc(p.x,p.z,radius,'#79623e');
    for(let i=0;i<33;i++){
      const a=i*tau/33,r=radius*(.82+rand()*.34);
      disc(p.x+r*Math.cos(a),p.z+r*Math.sin(a),.04+rand()*.22,rand()<.5?'#866e47':'#756440');
    }
  }
  for(const path of roadsToPaint)line(path,5.36,'#907951');
  for(const path of roadsToPaint)line(path,4.36,'#645c49');
  for(const path of roadsToPaint)line(path,4.08,'#646967');
  for(const path of roadsToPaint)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],len=dist(a,b);
    g.save();g.translate(a.x,a.z);g.rotate(Math.atan2(b.z-a.z,b.x-a.x));
    g.lineCap='butt';
    for(const side of [-1,1]){
      line([point(0,side*.92),point(len,side*.92)],.35,'rgba(33,33,32,.115)');
      line([point(3,side*1.76),point(len-3,side*1.76)],.065,'rgba(235,221,163,.59)');
      for(let j=0;j<len*.73;j++){
        let x=rand()*len,z=side*2;
        const crack=[point(x,z)];
        for(let k=0;k<4+rand()*8;k++)crack.push(point(x+=rand()*.32-.14,z-=side*rand()*.24));
        line(crack,.018+rand()*.029,'rgba(30,23,21,.57)');
      }
    }
    for(let x=2.5;x<len-2.8;x+=2.47){
      g.fillStyle='#cda253';g.fillRect(x,-.06,1.31,.12);
      g.fillStyle='#747264';for(let n=0;n<22;n++)g.fillRect(x+rand()*1.3,rand()*.1-.065,.048,.052);
    }
    g.restore();
  }
  // Bridge joints, rusty scuppers, abutment paint and an eastbound chevron.
  for(const x of [12,15.2,18.4,21.6,24.8]){
    g.fillStyle='#353934';g.fillRect(x,-2.28,.074,4.56);
    g.fillStyle='#858478';g.fillRect(x+.078,-2.28,.045,4.56);
  }
  for(const s of [-1,1]){
    g.fillStyle='#77776c';g.fillRect(12,s*2.24-.247,12.9,.494);
    for(let x=12;x<24.8;x+=.78){
      g.fillStyle='#464638';g.fillRect(x,s*2.18-.06,.5,.12);
      g.fillStyle='#b38b47';g.fillRect(x,s*2.18-.06,.24,.12);
    }
    for(let x=9.9;x<11.8;x+=.56)line([point(x,1.53*s),point(x+.38,.85*s)],.13,'#cab371');
  }
  for(const b of buildings){
    g.save();g.translate(b.x,b.z);
    g.fillStyle='#69665a';g.fillRect(-2.12,-1.79,4.24,3.83);
    g.fillStyle='#7d786a';g.fillRect(-1.94,-1.67,3.88,3.54);
    for(const side of [-1,1]){
      line([point(1.26*side,1.45),point(1.26*side,3.36),point(.85*side,3.36)],.078,'#d9c493');
      for(let k=0;k<5;k++)line([point(1.36*side,1.65+k*.34),point(1.64*side,1.88+k*.34)],.071,'#ccaa69');
    }
    // Local workshop markings: ambulance bay, inspection stop, grease-stained
    // service lanes, crosswalks and the relay station's three painted signal arcs.
    if(b.site==='clinic'){
      disc(0,2.53,.77,'#496960');g.fillStyle='#f0e2bb';
      g.fillRect(-.56,2.36,1.12,.34);g.fillRect(-.17,1.97,.34,1.12);
    }else if(b.site==='shop'){
      for(let k=0;k<39;k++)disc(rand()*2-1,1.73+rand()*1.53,rand()*.35,'rgba(42,32,23,.24)');
    }else if(b.site==='relay'){
      for(let k=0;k<3;k++){g.beginPath();g.arc(0,3.26,.52+k*.37,-2.37,-.77);g.lineWidth=.11;g.strokeStyle='#d6c896';g.stroke();}
    }else if(b.site==='post'||b.site==='town'){
      g.fillStyle=b.site==='post'?'#d9a74e':'#c3bca5';
      for(let k=0;k<6;k++)g.fillRect(-1+k*.37,2,.19,1.07);
    }
    const shade=g.createRadialGradient(0,0,.81,0,0,2.94);
    shade.addColorStop(0,'rgba(23,19,13,.81)');shade.addColorStop(1,'rgba(23,19,13,0)');
    g.fillStyle=shade;g.fillRect(-3,-3,6,6);g.restore();
  }
  for(const pad of pads){
    g.save();g.translate(pad.x,pad.z);
    disc(0,0,2.71,'#595c52');disc(0,0,2.61,'#78796e');
    g.fillStyle='#464943';for(const side of [-1,1])g.fillRect(-2.14,side*1.46,4.28,.038);
    g.strokeStyle='#d1b872';g.lineWidth=.105;
    for(let i=0;i<8;i++){
      g.rotate(tau/8);g.beginPath();g.arc(0,0,2.18,.037,tau/8-.037);g.stroke();
      disc(2.49,0,.114,'#383c39');disc(2.49,0,.065,'#dcc274');
    }
    g.fillStyle='#d5c9a7';g.fillRect(-.79,-1.16,.35,2.32);g.fillRect(.44,-1.16,.35,2.32);g.fillRect(-.5,-.18,1,.36);
    for(let i=0;i<500;i++){
      g.fillStyle=rand()<.5?'rgba(76,73,60,.45)':'rgba(138,131,101,.4)';
      g.fillRect(rand()*4.9-2.45,rand()*4.9-2.45,.024+rand()*.13,.015+rand()*.06);
    }
    g.restore();
  }
  const img=g.getImageData(0,0,c.width,c.height),src=img.data,out=g.createImageData(c.width,c.height);
  const lattice=Float32Array.from({length:65536},()=>rand()-.5);
  function noise(x:number,z:number){
    const ix=x|0,iz=z|0,u=x-ix,v=z-iz,k=(ix&255)+(iz&255)*256;
    return (lattice[k]*(1-u)+lattice[(k+1)&65535]*u)*(1-v)+(lattice[(k+256)&65535]*(1-u)+lattice[(k+257)&65535]*u)*v;
  }
  // Large moss islands, small dry tufts and isolated pinpricks of gravel.
  for(let j=0,k=0;j<c.height;j++)for(let i=0;i<c.width;i++,k+=4){
    const a=noise(i/96,j/96),b=noise(i/23,j/23),f=noise(i/5,j/5),grain=rand()-.5;
    const brush=a*32+b*26+f*16+grain*16;
    const d=k+4*(Math.round((f+b)*4)+Math.round((grain+f)*2)*c.width);
    const idx=src[k+3]===255&&src[d+3]===255?k:d;
    if(src[idx+3]>100){
      const grit=brush*.51+grain*9+(rand()<.025?rand()*77-39:0);
      out.data[k]=src[idx]+grit;out.data[k+1]=src[idx+1]+grit;out.data[k+2]=src[idx+2]+grit*.87;
    }else{
      const dry=Math.max(0,a+.52*b+.51*f);
      out.data[k]=87+brush+dry*48;out.data[k+1]=107+brush;out.data[k+2]=68+brush*.64-dry*12;
    }
    out.data[k+3]=255;
  }
  g.putImageData(out,0,0);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

// Sample the actual navigation predicate on a quarter-metre grid. Coalesce
// adjacent horizontal spans, only spending vertices where the land drops away.
function coast() {
  const w=width*4,h=depth*4,field=new Uint8Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)field[j*w+i]=ground(west+(i+.5)/4,north+(j+.5)/4)?0:255;
  const xyz:number[]=[],uv:number[]=[],rgb:number[]=[];
  function vertex(i:number,j:number){
    const dry=!field[j*w+i],x=(i+.5)/4,z=(j+.5)/4;
    xyz.push(x+west,dry?0:-.86,z+north);uv.push(x/width,1-z/depth);
    if(dry)rgb.push(1,1,1);else rgb.push(.31,.26,.23);
  }
  for(let j=0;j<h-1;j++)for(let i=0;i<w-1;){
    const k=j*w+i;let end=i+1;
    if(field[k]&&field[k+w]&&field[k+1]&&field[k+w+1]){i++;continue;}
    if(!field[k]&&!field[k+w])while(end<w-1&&!field[j*w+end]&&!field[(j+1)*w+end])end++;
    if(end>i+1)end--;
    vertex(i,j);vertex(i,j+1);vertex(end,j);vertex(end,j);vertex(i,j+1);vertex(end,j+1);i=end;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
  // Two chamfer passes give shallow-water distance in the same coordinate frame.
  for(const s of [1,-1])for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const k=s===1?j*w+i:(h-j-1)*w+w-i-1;
    field[k]=Math.min(field[k],field[k-s]+12,field[k-s*w]+12,field[k-s*(w+1)]+17,field[k-s*(w-1)]+17);
  }
  const shallows=new T.DataTexture(field,w,h,T.RedFormat);
  shallows.minFilter=shallows.magFilter=T.LinearFilter;shallows.needsUpdate=true;
  return {geo,shallows};
}

// The same world-space mist is used on both ground and instanced scenery, so
// moving the camera cannot expose the bases of objects behind an opaque overlay.
function visibility(shallows:T.Texture) {
  const w=157,h=137,mask=new Uint8Array(w*h),known=new T.DataTexture(mask,w,h,T.RedFormat);
  known.magFilter=known.minFilter=T.LinearFilter;known.needsUpdate=true;
  const rand=seeded(735),noise=new T.DataTexture(Uint8Array.from({length:128*128},()=>rand()*256),128,128,T.RedFormat);
  noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true;
  const uniforms={bayTime:{value:0},bayNight:{value:0},bayEye:{value:new T.Vector2()},baySeen:{value:known},bayNoise:{value:noise},bayShore:{value:shallows}};
  function veil<M extends T.Material>(mat:M,sea=false){
    mat.customProgramCacheKey=()=>sea?'bay:water':'bay:scenery';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader='varying vec2 bayPos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 bayWorld = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          bayWorld = instanceMatrix * bayWorld;
        #endif
        bayPos = (modelMatrix * bayWorld).xz;`);
      shader.fragmentShader=`
        varying vec2 bayPos;
        uniform vec2 bayEye;
        uniform float bayTime,bayNight;
        uniform sampler2D bayNoise,baySeen,bayShore;
        float grainAt(vec2 p){return texture2D(bayNoise,p/128.).r;}
        `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 p = bayPos;
        float mist = .57*grainAt(p*.23+bayTime*vec2(.044,.013))+.29*grainAt(p*.56)+.14*grainAt(p*1.41);
        float rangeEye = length(p-bayEye);
        vec2 uvBay = (p+vec2(26.5,68.5))/vec2(157.,137.);
        float memory = texture2D(baySeen,uvBay).r;
        float lit = 1.-smoothstep(12.4,14.05,rangeEye);
        float knownBay = max(memory,1.-smoothstep(13.3,14.55,rangeEye+(mist-.5)*1.2));
        vec3 cloud = mix(vec3(.098,.126,.136),vec3(.025,.041,.062),bayNight)*(.66+.68*mist);
        ${sea?`
        float depthBay=texture2D(bayShore,(p-vec2(${west}.,${north}.))/vec2(${width}.,${depth}.)).r;
        float swell=grainAt(p*vec2(.8,2.3)+bayTime*vec2(-.29,.39));
        float ripples=grainAt(p*vec2(2.2,7.3)+vec2(bayTime*.68,swell-bayTime*.45));
        float edge=depthBay*5.31+.26*(swell-.5)+.13*(ripples-.5);
        float breaker=1.-smoothstep(.06,.31,abs(edge-.26-.13*sin(bayTime*1.88+mist*5.)));
        float surf=(1.-smoothstep(.035,.11,abs(edge-.89-.16*sin(bayTime*1.35+3.*swell))))*smoothstep(.43,.81,swell);
        vec3 seaCol=mix(vec3(.068,.357,.31),vec3(.016,.118,.155),smoothstep(0.,3.94,edge));
        seaCol*=.68+.38*swell+.27*ripples+.11*mist;
        seaCol+=vec3(.24,.38,.38)*smoothstep(.80,.965,ripples)*smoothstep(.44,.87,swell);
        seaCol=mix(seaCol,vec3(.70,.88,.76),clamp(breaker*(.56+.38*ripples)+surf*.65,0.,1.));
        outgoingLight=seaCol*mix(vec3(1.),vec3(.18,.31,.49),bayNight);
        knownBay=max(knownBay,.58*(1.-smoothstep(14.,22.,rangeEye)));
        `:''}
        outgoingLight=mix(cloud,mix(outgoingLight*.49+cloud*.09,outgoingLight,lit),knownBay);
        #include <opaque_fragment>`);
    };
    return mat;
  }
  let previous:ReadonlySet<string>|undefined,size=-1;
  function update(time:number,night:number,hero:Point,seen:ReadonlySet<string>){
    uniforms.bayTime.value=time;uniforms.bayNight.value=night;uniforms.bayEye.value.set(hero.x,hero.z);
    if(previous===seen&&size===seen.size)return;
    previous=seen;size=seen.size;mask.fill(0);
    for(const id of seen){
      const comma=id.indexOf(','),x=Number(id.slice(0,comma))+26,z=Number(id.slice(comma+1))+68;
      if(x>=0&&x<w&&z>=0&&z<h)mask[x+z*w]=255;
    }
    known.needsUpdate=true;
  }
  return {update,veil};
}

function scatter(scene:T.Scene,kit:Kit,veil:ReturnType<typeof visibility>['veil']) {
  const rand=seeded(4492),stamp=new T.Object3D(),color=new T.Color();
  const batches=new Map<string,{kind:'stone'|'verge'|'barrier';items:number[][]}>();
  function add(kind:'stone'|'verge'|'barrier',x:number,z:number,s:number,y=0,h=s){
    const id=kind==='barrier'?kind:`${kind}:${Math.floor(x/14)},${Math.floor(z/14)}`;
    let batch=batches.get(id);if(!batch){batch={kind,items:[]};batches.set(id,batch);}
    batch.items.push([x,y,z,s,h]);
  }
  // Place only small pass-through ground cover inland. Larger weathered rocks
  // are intertidal, never on route cells. No extra, unharvestable trees.
  function patch(x:number,z:number,s:number){
    if(!ground(x,z)||x>10&&x<27&&Math.abs(z)<2.65)return;
    if(pads.some(p=>Math.hypot(x-p.x,z-p.z)<2.87)||buildings.some(p=>Math.abs(x-p.x)<2.16&&Math.abs(z-p.z)<2.3))return;
    for(const path of lanes)for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z;
      const t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
      if((x-a.x-t*dx)**2+(z-a.z-t*dz)**2<4.2)return;
    }
    if(x<0&&x>-7&&Math.abs(z)<2.1)return;
    add(rand()<.19?'stone':'verge',x,z,s);
  }
  for(let i=0;i<3600;i++){
    const x=west+rand()*width,z=north+rand()*depth;
    for(let j=0;j<3;j++)patch(x+rand()*1.6,z+rand()*1.2,.55+rand()*.94);
  }
  for(const path of lanes)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],len=dist(a,b),dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
    for(let n=0;n<len*3.5;n++){
      const d=rand()*len,r=(2.09+rand()*.64)*(rand()<.5?-1:1);
      patch(a.x+d*dx-r*dz,a.z+d*dz+r*dx,.42+rand()*.67);
    }
  }
  for(let x=-16;x<109;x+=.37)for(let z=-49;z<49;z+=.37){
    if(ground(x,z)||x>12&&x<25&&Math.abs(z)<3.05||rand()<.61)continue;
    if(!ground(x+.48,z)&&!ground(x-.48,z)&&!ground(x,z+.48)&&!ground(x,z-.48))continue;
    add('stone',x,z,1.7+rand()*2.1,-.44,2.56+rand()*3.04);
  }
  // Follow the two different shore intersections, not the whole approach road.
  for(const side of [-1,1]){
    let left=10,right=27;
    while(left<27&&ground(left,side*2.51))left+=.04;
    while(right>10&&ground(right,side*2.51))right-=.04;
    const count=Math.round((right-left)/1.8),len=(right-left)/count;
    for(let i=0;i<count;i++)add('barrier',left+(i+.5)*len,side*2.48,len/1.8,0,.92);
  }
  const materials=new Map<string,T.Material>();
  const chunks:{mesh:T.InstancedMesh;cells:string[];bounds:T.Box3;known:boolean}[]=[];
  for(const {kind,items} of batches.values()){
    const src=kit[kind].getObjectByName(kind) as T.Mesh<T.BufferGeometry,T.Material>;
    if(!materials.has(kind))materials.set(kind,veil(src.material.clone()));
    const mesh=new T.InstancedMesh(src.geometry,materials.get(kind)!,items.length);
    items.forEach(([x,y,z,s,h],i)=>{
      stamp.position.set(x,y,z);stamp.rotation.y=kind==='barrier'?0:rand()*tau;
      stamp.scale.set(s,h,kind==='barrier'?.68:s);stamp.updateMatrix();mesh.setMatrixAt(i,stamp.matrix);
      mesh.setColorAt(i,color.setRGB(.74+rand()*.34,.76+rand()*.23,.77+rand()*.23));
    });
    mesh.castShadow=kind==='barrier';mesh.receiveShadow=true;scene.add(mesh);
    mesh.computeBoundingBox();
    chunks.push({mesh,cells:items.map(([x,,z])=>key({x,z})),bounds:mesh.boundingBox!,known:false});
  }
  // Once discovered, a batch stays eligible for normal camera frustum culling.
  // Recheck only on exploration ticks, not every frame of the render loop.
  const eye=new T.Vector3();let previous:ReadonlySet<string>|undefined,size=-1;
  return (hero:Point,seen:ReadonlySet<string>)=>{
    const reset=previous!==seen||seen.size<size,changed=reset||seen.size!==size;
    previous=seen;size=seen.size;eye.set(hero.x,0,hero.z);
    for(const chunk of chunks){
      if(changed&&(reset||!chunk.known))chunk.known=chunk.cells.some(id=>seen.has(id));
      chunk.mesh.visible=chunk.known||chunk.bounds.distanceToPoint(eye)<16;
    }
  };
}

export function createTerrain(scene:T.Scene,kit:Kit,soft:T.Texture){
  const {geo,shallows}=coast(),fog=visibility(shallows);
  const terrain=new T.Mesh(geo,fog.veil(new T.MeshLambertMaterial({map:pavement(),vertexColors:true})));
  terrain.receiveShadow=true;scene.add(terrain);
  const sea=new T.Mesh(new T.PlaneGeometry(300,260),fog.veil(new T.MeshBasicMaterial(),true));
  sea.rotation.x=-Math.PI/2;sea.position.set(52,-.43,0);scene.add(sea);
  const revealChunks=scatter(scene,kit,fog.veil);
  const lamp=new T.PointLight(0xffc977,0,7.8,1.65);scene.add(lamp);
  const glow=(ink:number)=>new T.SpriteMaterial({map:soft,color:ink,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const hangars=buildings.map(b=>{
    const hall=kit.depot.clone(),bulb=new T.Sprite(glow(0xffae51));
    hall.position.set(b.x,0,b.z);hall.visible=false;scene.add(hall);
    bulb.position.set(0,2.094,1.41);bulb.scale.setScalar(1.46);hall.add(bulb);
    if(b.site==='base')lamp.position.set(b.x,2.08,b.z+1.92);
    const body=hall.getObjectByName('depot') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const mat=body.material=body.material.clone();
    // Only re-tint the blue-green sheets; leave copper, ribs, chips and glass intact.
    mat.customProgramCacheKey=()=>'bay:roof';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.roofPaint={value:new T.Color(roof[b.site])};
      shader.vertexShader='uniform vec3 roofPaint;\n'+shader.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        if(position.y>2.16 && color.g>color.r*1.42 && color.b>color.g*.6){
          vColor.rgb = roofPaint * (color.g/.2);
        }`);
    };
    return {b,hall,bulb,mat};
  });
  const flash=glow(0xffc870);
  const lights=pads.map(p=>{
    const group=new T.Group();group.position.set(p.x,0,p.z);group.visible=false;scene.add(group);
    for(let i=0;i<8;i++){
      const s=new T.Sprite(flash);s.position.set(2.49*Math.cos(i*tau/8),.054,2.49*Math.sin(i*tau/8));
      s.scale.setScalar(.4);group.add(s);
    }
    return {p,group};
  });
  return {update(time:number,night:number,hero:Point,seen:ReadonlySet<string>){
    fog.update(time,night,hero,seen);revealChunks(hero,seen);
    for(const {b,hall,bulb,mat} of hangars){
      const d=dist(b,hero),near=1-T.MathUtils.smoothstep(d,12,14);
      hall.visible=d<=14||seen.has(key(b));
      mat.color.setScalar(.49+near*.51);
      bulb.material.opacity=(.18+night*.67)*(.21+.79*near);
      if(b.site==='base')lamp.intensity=hall.visible?(2.1+night*15)*(.28+near*.72):0;
    }
    flash.opacity=(.16+.59*night)*(.86+.14*Math.sin(time*3));
    for(const {p,group} of lights)group.visible=dist(p,hero)<11.7;
  }};
}
