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
