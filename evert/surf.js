"use strict";
/* Turning a sphere inside out. s runs from -1 (outside out) to 1 (inside out).
   The middle part follows the ruled-surface eversion of A. and W. Bednorz; the ends unroll into a round ball. */
const EV={};
EV.make=(NU,NV)=>{const cu=new Float64Array(NU+1),su=new Float64Array(NU+1),ct=new Float64Array(NV+1),st=new Float64Array(NV+1);
 for(let i=0;i<=NU;i++){const a=i/NU*2*Math.PI;cu[i]=Math.cos(a);su[i]=Math.sin(a)}
 for(let j=0;j<=NV;j++){const e=1e-4,a=-Math.PI/2+e+(Math.PI-2*e)*j/NV;ct[j]=Math.cos(a);st[j]=Math.sin(a)}
 return{NU,NV,cu,su,ct,st,P:new Float32Array((NU+1)*(NV+1)*3),N:new Float32Array((NU+1)*(NV+1)*3)}};
EV.sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*x*(x*(x*6-15)+10)};
EV.pose=s=>{const a=Math.abs(s),g=s<0?-1:1;return{t:g*1.5*Math.sin(Math.PI/2*Math.min(1,a/.62)),lam:1-EV.sm(.46,.80,a),rnd:EV.sm(.62,1,a)}};
EV.build=(M,n,s)=>{const{NU,NV,cu,su,ct,st,P,N}=M,{t:t0,lam,rnd}=EV.pose(s),q=2/3,om=2,xi=1,eta=1,al=1,be=1,ga=2*Math.sqrt(al*be),kap=(n-1)/(2*n),kz=EV.kz||.42;
 const t=t0,p=Math.max(0,1-(Math.sqrt(q*q*t*t+.0144)-.12)/(Math.sqrt(1.0144)-.12)),sg=t<0?-1:1,cn=new Float64Array(NU+1),sn=new Float64Array(NU+1),cm=new Float64Array(NU+1),sm=new Float64Array(NU+1);
 for(let i=0;i<=NU;i++){const a=i/NU*2*Math.PI;cn[i]=Math.cos(n*a);sn[i]=Math.sin(n*a);cm[i]=Math.cos((n-1)*a);sm[i]=Math.sin((n-1)*a)}
 const a=Math.exp(ga*kz*1.5),Rr=EV.R||.62,zc=EV.zc||-.62;let k=0;
 for(let j=0;j<=NV;j++){const c=ct[j],si=st[j],C=Math.pow(c,n),A=t*(1-lam+lam*C);for(let i=0;i<=NU;i++,k+=3){
  const h=lam*om*si,X=A*cu[i]+lam*p*C*sm[i]-h*su[i],Y=A*su[i]+lam*p*C*cm[i]+h*cu[i],R2=X*X+Y*Y,D=xi*C*C*lam+xi*(1-lam)*c*c+eta*R2,d=Math.pow(D,-kap),x=X*d,y=Y*d;
  const Z=om*si*(sn[i]-q*t)-t/n*C*cn[i],zp=lam*Z*C/D-(1-lam)*kz*t*si,e=Math.exp(ga*zp),r2=x*x+y*y,DD=al*c*c+be*r2;
  let px=x*c*e/DD,py=y*c*e/DD,pz=(al*c*c-be*r2)/DD*e/ga;
  if(rnd>0){px+=(sg*c*cu[i]*Rr-px)*rnd;py+=(sg*c*su[i]*Rr-py)*rnd;pz+=(zc+sg*si*Rr-pz)*rnd}
  P[k]=px;P[k+1]=py;P[k+2]=pz-zc}}
 const w=(NU+1)*3;k=0;for(let j=0;j<=NV;j++){const u=j<NV?w:0,v=j>0?w:0;for(let i=0;i<=NU;i++,k+=3){const r=i<NU?3:3-NU*3,l=i>0?3:3-NU*3,a=i<NU?k+3:k+3-NU*3,b=i>0?k-3:k-3+NU*3;
  const x1=P[a]-P[b],y1=P[a+1]-P[b+1],z1=P[a+2]-P[b+2],x2=P[k+u]-P[k-v],y2=P[k+u+1]-P[k-v+1],z2=P[k+u+2]-P[k-v+2];
  const nx=y1*z2-z1*y2,ny=z1*x2-x1*z2,nz=x1*y2-y1*x2,l0=Math.hypot(nx,ny,nz)||1;N[k]=nx/l0;N[k+1]=ny/l0;N[k+2]=nz/l0}}
};
if(typeof module!='undefined')module.exports=EV;
