// node tests/verify.js  — kiểm chứng bóng đen Kerr (xích đạo) và giới hạn Roche
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..');
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const ksR=(x,a)=>{const q=dot(x,x)-a*a;return Math.sqrt(Math.max(0.5*(q+Math.sqrt(q*q+4*a*a*x[2]*x[2])),1e-4))};
function deriv(x,p,a){ // bản sao JS của ksDeriv trong js/01-core-render.js
  const r=ksR(x,a),r2=r*r,a2=a*a,q=dot(x,x)-a2,k=r*Math.max(2*r2-q,1e-4),dr=[x[0]*r2/k,x[1]*r2/k,x[2]*(r2+a2)/k];
  const den=r2*r2+a2*x[2]*x[2],f=2*r2*r/den,D=r2+a2;
  const df=dr.map((d,i)=>f*(3*d/r-(4*r2*r*d+(i==2?2*a2*x[2]:0))/den));
  const l=[(r*x[0]+a*x[1])/D,(r*x[1]-a*x[0])/D,x[2]/r],N=r*(x[0]*p[0]+x[1]*p[1])+a*(x[1]*p[0]-x[0]*p[1]),L=dot(l,p)+1;
  const c=(x[0]*p[0]+x[1]*p[1])/D-2*r*N/(D*D)-x[2]*p[2]/r2,e=[(r*p[0]-a*p[1])/D,(r*p[1]+a*p[0])/D,p[2]/r];
  return [p.map((v,i)=>v-f*L*l[i]), dr.map((d,i)=>0.5*df[i]*L*L+f*L*(d*c+e[i]))];
}
function trace(b,aS,steps){ // tia trong mặt xích đạo, lệch b (GM/c²)
  const a=-aS,R=80;let x=[-Math.sqrt(R*R-b*b),b,0],d=[1,0,0];
  let r=ksR(x,a),D=r*r+a*a,l=[(r*x[0]+a*x[1])/D,(r*x[1]-a*x[0])/D,0],f=2*r*r*r/(r**4),cl=dot(l,d),A=1-f*cl*cl;
  let p=d.map(v=>v*(f*cl+Math.sqrt(Math.max(f*f*cl*cl+A*(1+f),0)))/A),v=d;
  const rp=1+Math.sqrt(1-aS*aS),lz=-(x[0]*p[1]-x[1]*p[0]);
  for(let i=0;i<steps;i++){r=ksR(x,a);if(r<rp*1.02)return{cap:true,lz};if(r>R*1.001&&dot(x,v)>0)return{cap:false,lz};
    const h=Math.min(Math.max(0.09*(r-0.8*rp),0.02),0.15*r),[k1x,k1p]=deriv(x,p,a);
    const [k2x,k2p]=deriv(x.map((q,j)=>q+0.5*h*k1x[j]),p.map((q,j)=>q+0.5*h*k1p[j]),a);
    x=x.map((q,j)=>q+h*k2x[j]);p=p.map((q,j)=>q+h*k2p[j]);v=k2x;}
  return{cap:Math.hypot(...x)<8,lz};
}
function edge(a,sign,steps){let lo=0,hi=12;for(let i=0;i<40;i++){const m=(lo+hi)/2;trace(sign*m,a,steps).cap?lo=m:hi=m}return Math.abs(trace(sign*lo,a,steps).lz)}
function exact(a,pro){if(a<1e-6)return 3*Math.sqrt(3);const r=2*(1+Math.cos(2/3*Math.acos(pro?-a:a)));return Math.abs((r**3-3*r*r+a*a*r+a*a)/(a*(r-1)))}
let bad=0;
console.log('spin | cạnh | giải tích | mô phỏng | sai số');
for(const a of [0.02,0.5,0.9,0.998]){const e=[exact(a,true),exact(a,false)].sort((x,y)=>x-y);
  const s=[edge(a,1,240),edge(a,-1,240)].sort((x,y)=>x-y);
  s.forEach((v,i)=>{const err=Math.abs(v-e[i])/e[i]*100;if(err>3)bad++;console.log(a,'|',i?'rộng':'hẹp','|',e[i].toFixed(3),'|',v.toFixed(3),'|',err.toFixed(2)+'%')})}
// Roche: so rocheKm với công thức  d = k · r_v · (M/m)^(1/3)
const src=fs.readFileSync(path.join(root,'js/08-tidal-world.js'),'utf8');
const rocheKm=eval('('+src.slice(src.indexOf('function rocheKm'),src.indexOf('function rocheUnits')).trim()+')');global.EARTH_PER_SUN=333000;
for(const [n,v,k] of [['Trái Đất',{kind:'planet',solarMass:3.003e-6,radiusKm:6371},1.26],['Mặt Trời',{kind:'star',solarMass:1,radiusKm:696340},2.44]]){
  const got=rocheKm(v,{solarMass:10}),want=k*v.radiusKm*Math.cbrt(10/v.solarMass);if(Math.abs(got/want-1)>1e-9)bad++;
  console.log('Roche',n,'quanh 10 M☉:',got.toExponential(3),'km, chân trời',(2.953*10).toFixed(1),'km')}
console.log(bad?'CÓ '+bad+' MỤC LỆCH':'ĐẠT');

// ---- Xưởng tạo hành tinh (js/28): công thức bán kính, độ dẹt, giới hạn vỡ, nhiệt độ ----
{ const src=fs.readFileSync(path.join(root,'js','28-planet-lab.js'),'utf8'), blk=src.slice(src.indexOf('// <physics>'),src.indexOf('// </physics>'));
  const {planetLabPhysics:ph,planetLabClimate:cl}=new Function(blk+';return {planetLabPhysics,planetLabClimate}')();
  const E=ph({mass:1,iron:33,water:0.02,gas:0,hours:24,flux:1}), near=(a,b,t)=>Math.abs(a-b)<=t;
  const ok=[near(E.R,1.0,0.01),near(E.g,9.81,0.1),near(E.f,0.00335,0.0003),near(E.breakH,1.41,0.03),near(E.vesc,11.2,0.2),
    ph({mass:1,iron:100,water:0,gas:0,hours:24,flux:1}).R<E.R, ph({mass:1,iron:33,water:50,gas:0,hours:24,flux:1}).R>E.R,
    ph({mass:5,iron:33,water:0,gas:5,hours:24,flux:1}).R>2.8, cl(E,{gas:0,water:0.02},1).state==='liquid', cl(E,{gas:0,water:0.02},0.2).state==='ice'];
  const names=['R⊕','g','độ dẹt','vỡ quay','v thoát','sắt nhỏ hơn','nước lớn hơn','sub-Neptune ≥2.8','1 AU lỏng','0.2 L đóng băng'];
  ok.forEach((v,i)=>{ if(!v){bad++; console.log('XưởngHT SAI:',names[i]); }}); console.log('Xưởng hành tinh:', ok.every(Boolean)?'ĐẠT':'LỖI'); }

// ---- Vùng sống được (js/29) + va chạm có góc (js/12): công thức và bảo toàn khối lượng (THREE giả lập) ----
{ const rd=f=>fs.readFileSync(path.join(root,'js',f),'utf8'), fails=[], ok=(n,v)=>{if(!v){fails.push(n);bad++}};
  const hzS=rd('29-habitable-zone.js'); const H=new Function(hzS.slice(hzS.indexOf('// <hz>'),hzS.indexOf('// </hz>'))+';return {hzBounds,hzClassify}')();
  const s=H.hzBounds(1,5780); ok('HZ Mặt Trời',Math.abs(s.runaway-0.975)<0.01&&Math.abs(s.maxGreenhouse-1.706)<0.01);
  ok('Trái Đất trong HZ',H.hzClassify(1,s)==='hz'); ok('Kim nóng',H.hzClassify(0.72,s)==='hot');
  class V{constructor(x=0,y=0,z=0){this.set(x,y,z)} set(x,y,z){this.x=x;this.y=y;this.z=z;return this} clone(){return new V(this.x,this.y,this.z)} copy(v){return this.set(v.x,v.y,v.z)}
    add(v){return this.addScaledVector(v,1)} sub(v){return this.addScaledVector(v,-1)} addScaledVector(v,k){return this.set(this.x+v.x*k,this.y+v.y*k,this.z+v.z*k)}
    multiplyScalar(k){return this.set(this.x*k,this.y*k,this.z*k)} divideScalar(k){return this.multiplyScalar(1/k)} dot(v){return this.x*v.x+this.y*v.y+this.z*v.z}
    cross(v){return this.set(this.y*v.z-this.z*v.y,this.z*v.x-this.x*v.z,this.x*v.y-this.y*v.x)} lengthSq(){return this.dot(this)} length(){return Math.sqrt(this.lengthSq())}
    normalize(){return this.divideScalar(this.length()||1)} distanceToSquared(v){return this.clone().sub(v).lengthSq()}}
  const E=1/332946, K=1, env=`let bodies=[],selectedBody=null;const THREE={Vector3:V},UNIT_PER_KMS=K,EARTH_PER_SUN=332946;
    const rockyBody=b=>true,removeBody=b=>{bodies.splice(bodies.indexOf(b),1)},updateBodyPhysicalParams=(b,m)=>{b.solarMass=m},spawnShockwave=()=>{},spawnDebrisCloud=()=>{},syncInspectorInputs=()=>{},fnum=String,formatMassDisplay=String;
    const document={getElementById:()=>({classList:{add(){}}})};
    const addBody=c=>{const b={name:c.name,solarMass:c.solarMass,pos:new V(c.x,c.y,c.z),vel:new V(c.vx,c.vy,c.vz),radius:1};bodies.push(b);return b};`;
  const src=rd('12-impact-physics.js'), I=new Function('V','K',env+src.slice(0,src.indexOf('function moonShouldRelease'))+';return {resolveImpact,impactGeometry,processDust,dustMass,bodies}')(V,K);
  const total=()=>I.bodies.reduce((a,b)=>a+b.solarMass,0)+I.dustMass();
  for(const [name,off,v,left] of [['trực diện',0,20,null],['xiên 30°',0.5,20,null],['lướt nhanh',0.95,25,2],['lướt chậm',0.95,1,null],['phá hủy',0,80,null]]){
    I.bodies.length=0; I.processDust(1e9);
    const mk=(n,m,r,km,x,y,vx)=>{const b={name:n,solarMass:m*E,radius:r,radiusKm:km,pos:new V(x,0,y),vel:new V(vx,0,0),group:{position:new V()}};I.bodies.push(b);return b};
    const A=mk('A',1,3,6371,0,0,0), r=1, sum=4, z=off*sum, B=mk('B',0.1,r,3000,-Math.sqrt(sum*sum-z*z),z,v), g=I.impactGeometry(A,B), p0=A.vel.clone().multiplyScalar(A.solarMass).addScaledVector(B.vel,B.solarMass);
    ok(name+' sinθ',Math.abs(g.sinT-off)<1e-9); I.resolveImpact(A,B);
    const t0=total(); ok(name+' khối lượng',Math.abs(t0/(1.1*E)-1)<1e-9);
    if(left){ok(name+' còn 2 vật',I.bodies.length===left); ok(name+' động lượng',A.vel.clone().multiplyScalar(A.solarMass).addScaledVector(B.vel,B.solarMass).addScaledVector(A.vel.clone().multiplyScalar(A.solarMass).addScaledVector(B.vel,B.solarMass).divideScalar(A.solarMass+B.solarMass),I.dustMass()).sub(p0).length()<1e-3*p0.length())}
    console.log(name,'| θ',g.theta.toFixed(0),'| α',g.alpha.toFixed(2),'| vật',I.bodies.length,'| bụi M⊕',(I.dustMass()/E).toFixed(4));
    for(let i=0;i<600;i++)I.processDust(0.5); ok(name+' bụi bồi tụ hết',I.dustMass()===0&&Math.abs(total()/(1.1*E)-1)<1e-9||I.bodies.length===0);
  }
  console.log('HZ + va chạm góc:',fails.length?'LỖI '+fails.join('; '):'ĐẠT'); }
