"use strict";
(()=>{
const EN=/lang=en/.test(location.search),$=s=>document.querySelector(s),stage=$('#stage'),cv=document.createElement('canvas');stage.prepend(cv);
const gl=cv.getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
if(!gl||!gl.getExtension('EXT_color_buffer_float')){$('#msg').textContent=EN?'This browser cannot draw this work.':'이 브라우저에서는 작품을 그릴 수 없어요';return}
gl.getExtension('OES_texture_float_linear');
const hex=h=>[1,3,5].map(i=>Math.pow(parseInt(h.slice(i,i+2),16)/255,2.2));
/* background inner, outer, the outside of the ball, the inside; ink; colour words */
const MOODS=[{c:['#eceae6','#cfc9c9','#f2502a','#16336b'],ink:'#1b1a16',w:['주황','남색'],x:['orange','navy']},
{c:['#1c3a34','#0a1715','#e2213c','#f3dcc0'],ink:'#f2efe6',w:['빨강','크림색'],x:['red','cream']},
{c:['#f4d9c6','#dba99a','#fff4e6','#c2341d'],ink:'#2a1512',w:['흰색','벽돌색'],x:['white','brick red']},
{c:['#262b52','#0d0f22','#f6b73c','#5a4be0'],ink:'#eeeaf8',w:['노랑','보라'],x:['yellow','violet']}];
const S={mood:0,n:2,gap:.42,turns:15,speed:.35,s:-1},D0={...S};let playing=!matchMedia('(prefers-reduced-motion:reduce)').matches;
const HD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
`,QV=HD+`out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const PEEL=`uniform float gap,turns;in vec2 vU;float peel(){float w=vU.y*turns+vU.x;float f=abs(fract(w)-.5)*2.;return (1.-gap)-f;}`;
const MV=HD+`layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 u;uniform mat4 VP;out vec3 vP,vN;out vec2 vU;void main(){vP=p;vN=n;vU=u;gl_Position=VP*vec4(p,1);}`;
const DF=HD+PEEL+`out vec4 o;void main(){if(gap>.001&&peel()<0.)discard;o=vec4(1);}`;
const MF=HD+PEEL+`in vec3 vP,vN;uniform sampler2D sun,sky;uniform mat4 LS,LK[4];uniform vec3 KD[4],eye,SD,A,B,B0,B1;out vec4 o;
float r0(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 env(vec3 r,float ro){float up=r.y*.5+.5;vec3 c=mix(B1*.35,B0*1.05,smoothstep(0.,1.,up));
 vec3 q=vec3(dot(r,normalize(vec3(.8,.1,.6))),dot(r,normalize(vec3(-.32,.92,.2))),dot(r,SD));float bx=smoothstep(.86-ro,.97,q.z);c+=vec3(1.,.96,.9)*bx*4.5;c+=vec3(.75,.85,1.)*smoothstep(.72,.95,-q.x)*.35;return c;}
void main(){float pe=peel(),fw=fwidth(pe)+1e-5,cov=gap>.001?clamp(pe/fw+.5,0.,1.):1.;if(cov<=0.)discard;
 vec3 V=normalize(eye-vP),N=normalize(vN);bool out_=dot(N,V)<0.;if(out_)N=-N;vec3 al=out_?A:B;
 float an=r0(gl_FragCoord.xy)*6.2832;vec3 P=vP+N*.022;
 vec4 h=LS*vec4(P,1);vec3 q=h.xyz*.5+.5;float bk=0.,bn=0.,sh=0.;for(int i=0;i<8;i++){float a=an+float(i)*2.4,r=.028*sqrt((float(i)+.5)/8.);float z=texture(sun,q.xy+r*vec2(cos(a),sin(a))).r;if(z<q.z-.002){bk+=q.z-z;bn+=1.;}}
 float pr=bn>0.?clamp(bk/bn*.16,.0016,.022):.0016;for(int i=0;i<18;i++){float a=an+float(i)*2.4,r=pr*sqrt((float(i)+.5)/18.);sh+=step(q.z-.0015,texture(sun,q.xy+r*vec2(cos(a),sin(a))).r);}sh/=18.;
 float ao=0.,wt=0.;for(int k=0;k<4;k++){float d=max(0.,dot(N,KD[k])*.85+.15);vec3 g=(LK[k]*vec4(vP+N*.04,1)).xyz*.5+.5;float v=0.;for(int i=0;i<7;i++){float a=an+float(i)*2.4,r=.034*sqrt((float(i)+.4)/7.);vec2 c=clamp(g.xy+r*vec2(cos(a),sin(a)),.004,.996)*.5+.5*vec2(k&1,k>>1);v+=step(g.z-.004,texture(sky,c).r);}ao+=d*v/7.;wt+=d;}ao/=wt+1e-4;
 float nl=max(0.,dot(N,SD)),nv=max(1e-3,dot(N,V));vec3 bounce=mix(out_?al:al,B0,.35);
 vec3 c=al*(nl*sh*1.28*vec3(1.,.96,.90)+(.10+.44*ao)*mix(B0*.9,vec3(1),.45)*(.72+.28*N.y));c+=al*al*(1.-ao)*.16;
 float F=.04+.96*pow(1.-nv,5.);vec3 R=reflect(-V,N);c+=env(R,.10)*F*(.25+.75*ao)*mix(.75,1.,sh);c+=al*pow(1.-nv,2.5)*.12*ao;
 if(gap>.001){float e=1.-smoothstep(.6,1.9,pe/fw);c=mix(c,mix(vec3(.96,.94,.90),al,.12)*(.30+.55*ao+.35*nl*sh),e*.85);}
 o=vec4(c,cov);}`;
const BG=HD+`in vec2 uv;uniform vec3 B0,B1;uniform float asp;uniform vec4 sp;out vec4 o;void main(){float l=length((uv-vec2(.45,.58))*vec2(min(asp,1.6),1.1));o=vec4(mix(B0,B1,smoothstep(.05,.95,l)),1);}`;
const BLUR=HD+`in vec2 uv;uniform sampler2D a;uniform vec2 d;uniform float th;out vec4 o;void main(){vec3 s=vec3(0);float w=0.;for(int i=-6;i<=6;i++){float g=exp(-float(i*i)/16.);s+=min(max(texture(a,uv+d*float(i)).rgb-th,0.),vec3(3))*g;w+=g;}o=vec4(s/w,1);}`;
const END=HD+`in vec2 uv;uniform sampler2D a,b;out vec4 o;void main(){vec3 x=texture(a,uv).rgb+texture(b,uv).rgb*.45;x=mix(x,.7+.3*(1.-exp(-(x-.7)*2.6)),step(.7,x));x=pow(max(x,0.),vec3(1./2.2));x+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)/255.;o=vec4(x,1);}`;
function prog(v,f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))console.error(gl.getProgramInfoLog(p));const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name.replace('[0]','')]=gl.getUniformLocation(p,a.name)}return{p,u}}
const pM=prog(MV,MF),pD=prog(MV,DF),pG=prog(QV,BG),pB=prog(QV,BLUR),pE=prog(QV,END);
/* mesh */
const NU=320,NV=320,M=EV.make(NU,NV),vao=gl.createVertexArray(),qv=gl.createVertexArray();gl.bindVertexArray(vao);
const buf=(d,l,s,u)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,u);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,0,0);return b};
const bP=buf(M.P,0,3,gl.DYNAMIC_DRAW),bN=buf(M.N,1,3,gl.DYNAMIC_DRAW),U=new Float32Array((NU+1)*(NV+1)*2);for(let j=0,k=0;j<=NV;j++)for(let i=0;i<=NU;i++){U[k++]=i/NU;U[k++]=j/NV}buf(U,2,2,gl.STATIC_DRAW);
const I=new Uint32Array(NU*NV*6);for(let j=0,k=0;j<NV;j++)for(let i=0;i<NU;i++){const a=j*(NU+1)+i,b=a+NU+1;I.set([a,a+1,b,b,a+1,b+1],k);k+=6}gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);
let key='';
/* The frame is worked out once for the whole turn and smoothed, so the picture never jumps. The turn is also re-timed so that the skin moves at an even pace. */
const TAB={},KN=241;
function table(n){if(TAB[n])return TAB[n];const m=EV.make(72,72),cx=[],cy=[],c=[],r=[],P=[];for(let k=0;k<KN;k++){EV.build(m,n,k/(KN-1)*2-1);const p=m.P.slice(),lo=[9,9,9],hi=[-9,-9,-9];for(let i=0;i<p.length;i++){const v=p[i],q=i%3;if(v<lo[q])lo[q]=v;if(v>hi[q])hi[q]=v}const o=(lo[2]+hi[2])/2;let f=0;for(let i=0;i<p.length;i+=3)f=Math.max(f,Math.hypot(p[i],p[i+1],p[i+2]-o));c.push(o);r.push(f);P.push(p)}
 const soft=(v,w)=>v.map((_,i)=>{let a=0,b=0;for(let d=-3*w;d<=3*w;d++){const j=Math.min(KN-1,Math.max(0,i+d)),g=Math.exp(-d*d/(2*w*w));a+=v[j]*g;b+=g}return a/b});const C=soft(c,9),R=soft(r,9).map((v,k)=>{const x=k/(KN-1)*2-1;return v/(1+.16*(1-x*x)**2)});
 const v=[];for(let k=1;k<KN;k++){let a=0,b=P[k-1],d=P[k];for(let i=0;i<d.length;i+=3)a+=Math.hypot(d[i]/R[k]-b[i]/R[k-1],d[i+1]/R[k]-b[i+1]/R[k-1],(d[i+2]-C[k])/R[k]-(b[i+2]-C[k-1])/R[k-1]);v.push(a/(d.length/3)+.0012)}
 const V=soft(v.concat(v[v.length-1]),5),L=[0];for(let k=1;k<KN;k++)L.push(L[k-1]+(V[k-1]+V[k])/2);return TAB[n]={C,R,L:L.map(x=>x/L[KN-1])}}
const cub=(a,x)=>{x=Math.min(KN-1.0001,Math.max(0,x));const i=x|0,f=x-i,g=j=>a[Math.min(KN-1,Math.max(0,j))],p=g(i-1),q=g(i),r=g(i+1),s=g(i+2);return q+.5*f*(r-p+f*(2*p-5*q+4*r-s+f*(3*(q-r)+s-p)))};
function real(T,u){const y=(u+1)/2;let a=0,b=KN-1;if(y<=0)return-1;if(y>=1)return 1;for(let i=0;i<34;i++){const m=(a+b)/2;cub(T.L,m)<y?a=m:b=m}return a/(KN-1)*2-1}
function build(){const k=S.n+'|'+S.s;if(k==key)return;key=k;const T=table(S.n);let s=real(T,S.s);const x=(s+1)/2*(KN-1),o=cub(T.C,x),g=1/cub(T.R,x);if(S.n&1&&Math.abs(s)<.0004)s=s<0?-.0004:.0004;EV.build(M,S.n,s);const P=M.P,N=M.N;
 for(let i=0;i<P.length;i+=3){const x=P[i]*g,y=P[i+1]*g,z=(P[i+2]-o)*g,a=N[i],b=N[i+1],c=N[i+2];P[i]=x;P[i+1]=z;P[i+2]=-y;N[i]=a;N[i+1]=c;N[i+2]=-b}
 gl.bindBuffer(gl.ARRAY_BUFFER,bP);gl.bufferSubData(gl.ARRAY_BUFFER,0,P);gl.bindBuffer(gl.ARRAY_BUFFER,bN);gl.bufferSubData(gl.ARRAY_BUFFER,0,N)}
/* targets */
function tex(w,h,i,f,t,l){const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texImage2D(gl.TEXTURE_2D,0,i,w,h,0,f,t,null);for(const[a,b]of[[gl.TEXTURE_MIN_FILTER,l],[gl.TEXTURE_MAG_FILTER,l],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);return x}
const cfbo=t=>{const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return f},dmap=n=>{const t=tex(n,n,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.NEAREST),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t,0);gl.drawBuffers([gl.NONE]);return{t,f,n}},sun=dmap(2048),sky=dmap(1024);
const bind=(u,i,t)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(u,i)};
let W=0,H=0,dpr=1,ms,msF,rT,rF,bl=[];
function size(){const r=stage.getBoundingClientRect(),w=Math.max(2,Math.round(r.width*dpr)),h=Math.max(2,Math.round(r.height*dpr));if(w==W&&h==H)return;W=w;H=h;cv.width=w;cv.height=h;if(ms){ms.forEach(x=>gl.deleteRenderbuffer(x));gl.deleteFramebuffer(msF);gl.deleteTexture(rT);gl.deleteFramebuffer(rF);bl.forEach(b=>{gl.deleteTexture(b.t);gl.deleteFramebuffer(b.f)})}
 const n=Math.min(4,gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)[0]||0);ms=[gl.createRenderbuffer(),gl.createRenderbuffer()];msF=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,msF);[[gl.RGBA16F,gl.COLOR_ATTACHMENT0],[gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]].forEach(([f,a],i)=>{gl.bindRenderbuffer(gl.RENDERBUFFER,ms[i]);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,f,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,a,gl.RENDERBUFFER,ms[i])});
 const t=(a,b)=>tex(a,b,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,gl.LINEAR);rT=t(w,h);rF=cfbo(rT);bl=[0,1].map(()=>{const x=t(w>>2||1,h>>2||1);return{t:x,f:cfbo(x)}})}
const mul=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)o[i*4+j]+=b[i*4+k]*a[k*4+j];return o},nrm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function look(e,c){const f=nrm(e.map((x,i)=>x-c[i])),r=nrm(crs([0,1,.001],f)),u=crs(f,r);return new Float32Array([r[0],u[0],f[0],0,r[1],u[1],f[1],0,r[2],u[2],f[2],0,-dot(r,e),-dot(u,e),-dot(f,e),1])}
const ortho=d=>{const s=1/1.08;return mul(new Float32Array([s,0,0,0,0,s,0,0,0,0,-2/2.4,0,0,0,-(2.8+5.2)/2.4,1]),look(d.map(x=>x*4),[0,0,0]))};
let yaw=.62,pit=.50,ty=yaw,tp=pit;
function draw(){size();build();const c=MOODS[S.mood].c.map(hex),a=W/H,F0=.24,F=F0/zoom,narrow=H/dpr<420,D=1.32/F0*Math.max(1,1.12/a)*(narrow?1.12:1),eye=[D*Math.sin(yaw)*Math.cos(pit),D*Math.sin(pit),D*Math.cos(yaw)*Math.cos(pit)],cam=look(eye,[0,0,0]);const oy=narrow?.13:.09;
 const P=new Float32Array([1/F/a,0,0,0,0,1/F,0,0,0,-oy,-(20+1)/19,-1,0,0,-40/19,0]),VP=mul(P,cam);
 const back=cam.slice(0,12),wd=(x,y,z)=>nrm([back[0]*x+back[1]*y+back[2]*z,back[4]*x+back[5]*y+back[6]*z,back[8]*x+back[9]*y+back[10]*z]);
 const SD=wd(-.52,.70,.50),KD=[wd(.1,.95,.35),wd(-.8,.1,.62),wd(.82,.25,.52),wd(.05,-.55,.8)],LS=ortho(SD),LK=KD.map(ortho);
 gl.bindVertexArray(vao);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(pD.p);gl.uniform1f(pD.u.gap,S.gap);gl.uniform1f(pD.u.turns,S.turns);
 gl.bindFramebuffer(gl.FRAMEBUFFER,sun.f);gl.viewport(0,0,sun.n,sun.n);gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(pD.u.VP,false,LS);gl.drawElements(gl.TRIANGLES,I.length,gl.UNSIGNED_INT,0);
 gl.bindFramebuffer(gl.FRAMEBUFFER,sky.f);gl.viewport(0,0,sky.n,sky.n);gl.clear(gl.DEPTH_BUFFER_BIT);LK.forEach((m,k)=>{const h=sky.n/2;gl.viewport((k&1)*h,(k>>1)*h,h,h);gl.uniformMatrix4fv(pD.u.VP,false,m);gl.drawElements(gl.TRIANGLES,I.length,gl.UNSIGNED_INT,0)});
 gl.bindFramebuffer(gl.FRAMEBUFFER,msF);gl.viewport(0,0,W,H);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.useProgram(pG.p);gl.uniform3fv(pG.u.B0,c[0]);gl.uniform3fv(pG.u.B1,c[1]);gl.uniform1f(pG.u.asp,a);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.DEPTH_TEST);gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);const u=pM.u;gl.useProgram(pM.p);gl.uniform1f(u.gap,S.gap);gl.uniform1f(u.turns,S.turns);gl.uniformMatrix4fv(u.VP,false,VP);gl.uniformMatrix4fv(u.LS,false,LS);const L=new Float32Array(64);LK.forEach((m,i)=>L.set(m,i*16));gl.uniformMatrix4fv(u.LK,false,L);gl.uniform3fv(u.KD,KD.flat());gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.SD,SD);gl.uniform3fv(u.A,c[2]);gl.uniform3fv(u.B,c[3]);gl.uniform3fv(u.B0,c[0]);gl.uniform3fv(u.B1,c[1]);bind(u.sun,0,sun.t);bind(u.sky,1,sky.t);gl.drawElements(gl.TRIANGLES,I.length,gl.UNSIGNED_INT,0);gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
 gl.bindFramebuffer(gl.READ_FRAMEBUFFER,msF);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,rF);gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
 gl.disable(gl.DEPTH_TEST);const w=W>>2||1,h=H>>2||1,q=()=>gl.drawArrays(gl.TRIANGLES,0,3);gl.useProgram(pB.p);gl.viewport(0,0,w,h);gl.bindFramebuffer(gl.FRAMEBUFFER,bl[0].f);bind(pB.u.a,0,rT);gl.uniform1f(pB.u.th,.95);gl.uniform2f(pB.u.d,1.6/w,0);q();gl.bindFramebuffer(gl.FRAMEBUFFER,bl[1].f);bind(pB.u.a,0,bl[0].t);gl.uniform1f(pB.u.th,0);gl.uniform2f(pB.u.d,0,1.6/h);q();
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.useProgram(pE.p);bind(pE.u.a,0,rT);bind(pE.u.b,1,bl[1].t);q()}
/* motion */
let dir=1,hold=.8;const sl=$('#s'),setS=()=>{sl.value=S.s;sl.style.setProperty('--p',(S.s+1)*50+'%')};
function tick(dt){const e=1-Math.exp(-dt*9);yaw+=(ty-yaw)*e;pit+=(tp-pit)*e;zoom+=(tz-zoom)*e;if(!playing)return;if(hold>0){hold-=dt;return}const a=1-Math.abs(S.s);S.s+=dir*dt*(.02+.20*S.speed)*(.18+.82*Math.min(1,a/.16));if(S.s*dir>=1){S.s=dir;dir=-dir;hold=1.3}setS()}
sl.oninput=()=>{S.s=+sl.value;play(false);setS()};
const play=p=>{playing=p;if(p){hold=0;if(Math.abs(S.s)>=.999)dir=-Math.sign(S.s)}$('#play').innerHTML=p?'<svg viewBox="0 0 16 16"><path d="M3 2h4v12H3zM9 2h4v12H9z"/></svg>':'<svg viewBox="0 0 16 16"><path d="M4 2l10 6-10 6z"/></svg>';$('#play').setAttribute('aria-label',p?(EN?'Pause':'멈추기'):(EN?'Play':'움직이기'))};$('#play').onclick=()=>play(!playing);
let zoom=1,tz=1;const pts=new Map(),near=()=>stage.classList.toggle('near',tz>1.08),zoomBy=k=>{tz=Math.max(1,Math.min(5,tz*k));near()};
cv.style.touchAction='pan-y';cv.addEventListener('pointerdown',e=>{try{cv.setPointerCapture(e.pointerId)}catch(_){}pts.set(e.pointerId,[e.clientX,e.clientY])});
cv.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const v=[...pts.values()],d0=pts.size>1?Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1]):0,dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;if(d0)zoomBy(Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1])/d0);const k=1/(pts.size*Math.sqrt(tz));ty-=dx*.007*k;tp=Math.max(-1.4,Math.min(1.4,tp+dy*.006*k))});
for(const t of['pointerup','pointercancel'])cv.addEventListener(t,e=>pts.delete(e.pointerId));
/* inside an article the wheel must go on scrolling the page, so there it zooms only with Ctrl or a trackpad pinch */
cv.addEventListener('wheel',e=>{if(innerHeight<=640&&!e.ctrlKey)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016)))},{passive:false});
$('#zin').onclick=()=>zoomBy(1.4);$('#zout').onclick=()=>zoomBy(1/1.4);if(EN){$('#zin').setAttribute('aria-label','Zoom in');$('#zout').setAttribute('aria-label','Zoom out')}
/* panel */
const sync=[],lead=$('#lead').textContent,ROWS=[['gap','띠 사이 틈','Gap',0,.8,.01,v=>v?Math.round(v*100)+'%':EN?'None':'없음'],['turns','띠를 감은 수','Turns',4,30,1,v=>v+(EN?'':'바퀴')],['speed','뒤집는 속도','Speed',0,1,.01,v=>Math.round(v*100)]];
for(const[k,ko,en,a,b,s,f]of ROWS){const d=document.createElement('div');d.className='row';if(k=='turns')d.dataset.x=1;d.innerHTML=`<label for="r-${k}">${EN?en:ko}<output></output></label><input id="r-${k}" type="range" min="${a}" max="${b}" step="${s}">`;$('#rows').append(d);const i=d.querySelector('input'),o=d.querySelector('output'),r=()=>{i.value=S[k];o.textContent=f(S[k]);i.style.setProperty('--p',(S[k]-a)/(b-a)*100+'%')};i.oninput=()=>{S[k]=+i.value;r()};r();sync.push(r)}
const jo=w=>w+((w.charCodeAt(w.length-1)-0xac00)%28?'이에요':'예요'),mb=MOODS.map((m,i)=>{const b=document.createElement('button');b.style.background=`linear-gradient(90deg,${m.c[2]} 50%,${m.c[3]} 50%)`;b.setAttribute('aria-label',(EN?m.x:m.w).join(', '));b.onclick=()=>{S.mood=i;sync.forEach(f=>f())};$('#colors').append(b);return b});$('#clr').textContent=EN?'Colour':'색';
sync.push(()=>{const m=MOODS[S.mood];mb.forEach((b,i)=>b.setAttribute('aria-pressed',i==S.mood));$('#zoom').style.setProperty('--ink',m.ink);stage.style.setProperty('--ink',m.ink);stage.style.setProperty('--on',m.c[0]);$('#way').style.setProperty('--ink',m.ink);$('#d0').style.background=m.c[2];$('#d1').style.background=m.c[3];$('#lead').textContent=EN?`The ball is ${m.x[0]} outside and ${m.x[1]} inside. It turns inside out without a tear and without a crease. The only thing it may do is pass through itself.`:lead.replace('{A}',m.w[0]).replace('{B}이에요',jo(m.w[1]))});
$('#fresh').onclick=()=>{Object.assign(S,D0);ty=.62;tp=.5;tz=1;near();dir=1;hold=.8;play(true);setS();sync.forEach(f=>f())};
if(EN){document.documentElement.lang='en';document.title=$('#ttl').textContent='Inside, Out';$('#fresh').textContent='Reset';sl.setAttribute('aria-label','How far it has turned')}
sync.forEach(f=>f());setS();play(playing);dpr=Math.min(devicePixelRatio||1,2);draw();$('#msg').remove();
window.__s={M,build,S,tick,draw,play,setS,set:(a,b)=>{yaw=ty=a;pit=tp=b}};
let last=0,acc=0,fr=0,slow=0,lab;if(/fps/.test(location.hash)){lab=document.createElement('div');lab.style.cssText='position:absolute;left:12px;top:10px;font-size:13px;color:#1b1a16;background:#fff;padding:2px 8px;border-radius:4px';stage.append(lab)}
requestAnimationFrame(function loop(t){requestAnimationFrame(loop);if(window.__hold||document.hidden){last=t;return}const d=Math.min(.1,(t-last)/1000||.016);last=t;tick(d);draw();acc+=d;fr++;if(acc>1){const f=fr/acc;if(lab)lab.textContent=f.toFixed(0)+' fps · '+dpr.toFixed(2);if(f<40&&dpr>1.01){if(++slow>1){slow=0;dpr=Math.max(1,dpr*.75)}}else slow=0;acc=fr=0}});
})();
