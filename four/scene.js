"use strict";
(()=>{
const EN=/lang=en/.test(location.search),$=s=>document.querySelector(s),stage=$('#stage'),cv=document.createElement('canvas');stage.prepend(cv);
const gl=cv.getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
if(!gl||!gl.getExtension('EXT_color_buffer_float')){$('#msg').textContent=EN?'This browser cannot draw this work.':'이 브라우저에서는 작품을 그릴 수 없어요';return}
gl.getExtension('OES_texture_float_linear');
const hex=h=>[1,3,5].map(i=>Math.pow(parseInt(h.slice(i,i+2),16)/255,2.2));
/* background inner, outer; about to shrink (deep, light); staying; about to grow (light, deep) */
const MOODS=[{c:['#e8e4df','#bdbcc6','#123a8c','#2f9fd8','#f6efe2','#ff8a2a','#d3182a'],ink:'#1b1a16',w:['주황·빨강','파랑'],x:['Orange and red','blue']},
{c:['#20242e','#0a0c12','#0b7f86','#5fe0cf','#fff3df','#ff9ec0','#e0187a'],ink:'#eeeaf2',w:['분홍','청록'],x:['Pink','teal']},
{c:['#f3dccb','#d3a596','#3a1c5c','#8d6fd1','#fff6ea','#f3a51c','#b8320e'],ink:'#2a1512',w:['노랑·주황','보라'],x:['Yellow and orange','violet']},
{c:['#eeece8','#c6c4c0','#08080b','#6f6f78','#fbf8f2','#ff7a5c','#d81e14'],ink:'#1b1a16',w:['빨강','검정'],x:['Red','black']}];
const SH=[{n:'구멍',e:'Hollows'},{n:'고리',e:'Rings'},{n:'모서리',e:'Edges'}],EXT=[1.56,1.5,1.62];
const S={sh:1,mood:0,tilt:.55,thick:.5,speed:.4,w:-.62},D0={...S};let playing=!matchMedia('(prefers-reduced-motion:reduce)').matches;
const HD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
`,QV=HD+`out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const SDF=[`float smx(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
float f4(vec4 x){vec4 q=Q*x*4.7;vec4 s=sin(q),c=cos(q);float g=s.x*c.y+s.y*c.z+s.z*c.w+s.w*c.x;return smx((abs(g-.15)-(.12+.30*TH))/7.3,length(x)-1.5,.07);}`,
`float f4(vec4 x){vec4 q=Q*x;vec2 a=vec2(length(q.xy)-.80,length(q.zw)-.80);float t=atan(q.y,q.x)*2.+atan(q.w,q.z);float r=.13+.16*TH;return (length(a)-r-.035*cos(t*3.)*(.5+TH))*.86;}`,
`float smn(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float f4(vec4 x){vec4 p=abs(Q*x)-.74,m=max(p,0.),pp=p*p,mm=m*m;float k=.05+.05*TH;float d=sqrt(mm.x+mm.y+pp.z+pp.w);d=smn(d,sqrt(mm.x+mm.z+pp.y+pp.w),k);d=smn(d,sqrt(mm.x+mm.w+pp.y+pp.z),k);d=smn(d,sqrt(mm.y+mm.z+pp.x+pp.w),k);d=smn(d,sqrt(mm.y+mm.w+pp.x+pp.z),k);d=smn(d,sqrt(mm.z+mm.w+pp.x+pp.y),k);return d-.035-.10*TH;}`];
const FS=i=>HD+`uniform mat4 Q;uniform float TH,wv,RAD,pix,asp,F,oy,lite;uniform vec3 eye,cr,cu,cf,SD,C[7];uniform vec2 jit;in vec2 uv;out vec4 o;
${SDF[i]}
float f(vec3 p){return f4(vec4(p,wv));}
vec4 grad(vec3 p){const float e=.0022;vec4 x=vec4(p,wv);const vec4 a=vec4(1,1,1,-.4472136),b=vec4(1,-1,-1,-.4472136),c=vec4(-1,1,-1,-.4472136),d=vec4(-1,-1,1,-.4472136),g=vec4(0,0,0,1.7888544);
 return a*f4(x+a*e)+b*f4(x+b*e)+c*f4(x+c*e)+d*f4(x+d*e)+g*f4(x+g*e);}
float h1(vec2 p){return fract(52.9829189*fract(dot(p+jit*37.,vec2(.06711056,.00583715))));}
void main(){vec2 s=(uv*2.-1.)+jit*pix;s.y-=oy;vec3 rd=normalize(cr*s.x*asp*F+cu*s.y*F-cf);
 float b=dot(eye,rd),q=b*b-dot(eye,eye)+RAD*RAD;if(q<0.){o=vec4(0);return;}q=sqrt(q);float t=-b-q,t1=-b+q,px=F*pix*.5*length(eye),cov=1e3,th=t;bool hit=false;
 for(int i=0;i<120;i++){float d=f(eye+rd*t);if(d<px*.25){hit=true;break;}if(d<cov){cov=d;th=t;}t+=d*.92;if(t>t1)break;}
 float al=1.;if(!hit){al=1.-clamp(cov/px,0.,1.);if(al<=0.){o=vec4(0);return;}t=th;}
 vec3 p=eye+rd*t;vec4 g=grad(p);vec3 N=normalize(g.xyz);float wn=-g.w/length(g);
 float k=clamp(wn*1.15,-1.,1.)*2.+2.;int i0=int(min(k,3.));float fr=smoothstep(0.,1.,k-float(i0));vec3 A=mix(C[2+i0],C[3+i0],fr);
 float rn=h1(gl_FragCoord.xy);vec3 V=-rd,P=p+N*.01;
 float sh=1.;if(lite<.5){float u=.015+.02*rn;for(int i=0;i<30;i++){float d=f(P+SD*u);sh=min(sh,.5+.5*d/(.10*u+.004));if(sh<0.||u>2.2)break;u+=clamp(d*.9,.012,.16);}sh=max(sh,0.);sh=sh*sh*(3.-2.*sh);}
 float ao=0.,wt=0.;vec3 tx=normalize(cross(N,abs(N.y)<.9?vec3(0,1,0):vec3(1,0,0))),ty=cross(N,tx);int na=lite<.5?7:3;for(int i=0;i<na;i++){float a=6.2832*(float(i)*.618+rn),z=1.-(float(i)+.3)/float(na)*.8,r=sqrt(1.-z*z);vec3 d=N*z+(tx*cos(a)+ty*sin(a))*r;float up=.72+.28*dot(d,cu),v=1.;for(int j=1;j<=3;j++){float u=.075*float(j*j)*(.8+.4*rn);v=min(v,.5+.5*f(p+d*u)/(u*.55));}ao+=clamp(v,0.,1.)*up;wt+=1.;}ao/=wt;
 float nl=max(0.,dot(N,SD)),nv=max(.001,dot(N,V));vec3 c=A*(nl*sh*1.22*vec3(1.,.96,.90)+(.05+.62*ao)*mix(C[0],vec3(1),.5)*(.74+.26*dot(N,cu)))+A*A*(1.-ao)*.22;
 vec3 R=reflect(rd,N);float Fz=.04+.96*pow(1.-nv,5.);vec3 e=mix(C[1]*.4,C[0],smoothstep(-1.,1.,dot(R,cu)));e+=vec3(1.,.96,.9)*smoothstep(.80,.97,dot(R,SD))*5.*sh+vec3(.75,.85,1.)*smoothstep(.70,.95,dot(R,-cr*.8+cf*.5))*.5;c+=e*Fz*(.2+.8*ao);c+=A*pow(1.-nv,2.5)*.14*ao;
 o=vec4(c*al,al);}`;
/* one slice as clear glass: the same surface and the same colours as in the row, with its distance kept so that the slices can be laid over one another in the right order */
const GLASS=i=>FS(i).replace('out vec4 o;','layout(location=0)out vec4 o;layout(location=1)out vec4 dd;').replace('void main(){','void main(){dd=vec4(1e4);').replace('o=vec4(c*al,al);}','float g_=.10+.80*pow(1.-nv,1.8);o=vec4(c,g_*al);dd=vec4(t);}');
/* the slice of this moment, drawn as it always is, with its distance */
const NOW=i=>FS(i).replace('out vec4 o;','layout(location=0)out vec4 o;layout(location=1)out vec4 dd;').replace('void main(){','void main(){dd=vec4(1e4);').replace('o=vec4(c*al,al);}','o=vec4(c,al);dd=vec4(t);}');
const LAY=HD+`precision highp sampler2DArray;in vec2 uv;uniform sampler2DArray C,D;uniform sampler2D PC,PD;uniform int N;uniform float w;out vec4 o;void main(){vec4 c[14];float d[14];ivec2 q=ivec2(uv*vec2(textureSize(D,0).xy));c[0]=texture(PC,uv);d[0]=texelFetch(PD,q,0).r;int M=1;
 for(int s=0;s<N;s++){float k=smoothstep(.0,.25,abs(w-(float(s)/float(N-1)*2.-1.))*float(N-1)*.5);vec4 a=texture(C,vec3(uv,float(s)));a.a*=k;float z=texelFetch(D,ivec3(q,s),0).r;int i=M;M++;int j=i;for(;j>0&&d[j-1]>z;j--){c[j]=c[j-1];d[j]=d[j-1];}c[j]=a;d[j]=z;}
 vec4 r=vec4(0);for(int i=0;i<M;i++){float a=c[i].a*(1.-r.a);r+=vec4(c[i].rgb*a,a);}o=r;}`;
const ACC=HD+`in vec2 uv;uniform sampler2D a;uniform float k;out vec4 o;void main(){o=vec4(texture(a,uv))*k;}`;
const END=HD+`in vec2 uv;uniform sampler2D a,film;uniform float plate;uniform vec3 B0,B1;uniform float asp;uniform vec4 fr;out vec4 o;void main(){vec4 c=texture(a,uv);float l=length((uv-vec2(.45,.58))*vec2(min(asp,1.6),1.1));vec3 x=mix(B0,B1,smoothstep(.05,.95,l));x=x*(1.-c.a)+c.rgb;
 vec2 g=(uv-fr.xy)/fr.zw;if(all(greaterThan(g,vec2(0)))&&all(lessThan(g,vec2(1)))){x=mix(x,B0,plate);vec4 t=texture(film,g);x=x*(1.-t.a)+t.rgb;}
 x=mix(x,.7+.3*(1.-exp(-(x-.7)*2.6)),step(.7,x));x=pow(max(x,0.),vec3(1./2.2));x+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)/255.;o=vec4(x,1);}`;
function prog(f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,QV],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))console.error(gl.getProgramInfoLog(p));const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name.replace('[0]','')]=gl.getUniformLocation(p,a.name)}return{p,u}}
const pF=[],shp=i=>pF[i]||(pF[i]=prog(FS(i))),pG=[],glass=i=>pG[i]||(pG[i]=prog(GLASS(i))),pN=[],now=i=>pN[i]||(pN[i]=prog(NOW(i))),pL=prog(LAY),pA=prog(ACC),pE=prog(END);gl.bindVertexArray(gl.createVertexArray());
function tex(w,h,i=gl.RGBA16F,t=gl.HALF_FLOAT){const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texImage2D(gl.TEXTURE_2D,0,i,w,h,0,gl.RGBA,t,null);for(const[a,b]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,x,0);return{t:x,f,w,h}}
const bind=(u,i,t)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(u,i)},tri=()=>gl.drawArrays(gl.TRIANGLES,0,3),kill=o=>{if(o){gl.deleteTexture(o.t);gl.deleteFramebuffer(o.f)}};
function stack(w,h,n){const mk=(i,f,t,l)=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,x);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,i,w,h,n);for(const[a,b]of[[gl.TEXTURE_MIN_FILTER,l],[gl.TEXTURE_MAG_FILTER,l],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,a,b);return x};return{w,h,n,c:mk(gl.RGBA16F,0,0,gl.LINEAR),d:mk(gl.R32F,0,0,gl.NEAREST),f:gl.createFramebuffer(),out:tex(w,h),pc:tex(w,h),pd:(()=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);return x})(),mix:'',done:0,key:''}}
const unstack=k=>{if(k){gl.deleteTexture(k.c);gl.deleteTexture(k.d);gl.deleteFramebuffer(k.f);kill(k.out);kill(k.pc);gl.deleteTexture(k.pd)}};
let over=false,lo,hi,showLay=null,W=0,H=0,dpr=1,ren=1,one,sum,film,cells=11,fr=[0,0,1,1],n=0,key='',fkey='';
function size(){const r=stage.getBoundingClientRect(),f=$('#film').getBoundingClientRect(),D=Math.min(devicePixelRatio||1,2),w=Math.max(2,Math.round(r.width*D)),h=Math.max(2,Math.round(r.height*D)),rw=Math.round(w*ren),rh=Math.round(h*ren);dpr=D;
 if(w!=W||h!=H){W=cv.width=w;H=cv.height=h}if(!one||one.w!=rw||one.h!=rh){kill(one);kill(sum);one=tex(rw,rh);sum=tex(rw,rh,gl.RGBA32F,gl.FLOAT);key=''}
 cells=Math.max(3,Math.round(f.width/f.height*1.02));const fw=Math.round(f.width*D),fh=Math.round(f.height*D);fr=[(f.left-r.left)/r.width,1-(f.bottom-r.top)/r.height,f.width/r.width,f.height/r.height];if(!film||film.w!=fw||film.h!=fh){kill(film);film=tex(fw,fh);fkey=''}}
const nrm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function rot(){const a=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]],R=(i,j,t)=>{const c=Math.cos(t),s=Math.sin(t);for(let k=0;k<4;k++){const u=a[i][k],v=a[j][k];a[i][k]=c*u-s*v;a[j][k]=s*u+c*v}},t=S.tilt;
 if(S.sh==0){R(0,1,.6);R(1,2,.4);R(0,3,t*1.31);R(1,3,-t*.9);R(2,3,t*1.7)}else if(S.sh==1){R(1,3,t*1.25);R(0,2,t*.75)}else{R(0,3,Math.PI/4*t*1.35);R(1,3,Math.asin(1/Math.sqrt(3))*t*1.35);R(2,3,Math.PI/6*t*1.5)}
 const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)o[j*4+i]=a[i][j];return o}
let yaw=.5,pit=.30,ty=yaw,tp=pit;
function view(p,w,h,asp,F,oy,lite,j){const u=p.u,c=MOODS[S.mood].c.map(hex),D=9,eye=[D*Math.sin(yaw)*Math.cos(pit),D*Math.sin(pit),D*Math.cos(yaw)*Math.cos(pit)],f=nrm(eye),r=nrm(crs([0,1,0],f)),up=crs(f,r),L=nrm([0,1,2].map(i=>r[i]*-.52+up[i]*.68+f[i]*.52));
 gl.useProgram(p.p);gl.uniformMatrix4fv(u.Q,false,rot());gl.uniform1f(u.TH,S.thick);gl.uniform1f(u.RAD,1.68);gl.uniform1f(u.pix,2/h);gl.uniform1f(u.asp,asp);gl.uniform1f(u.F,F);gl.uniform1f(u.oy,oy);gl.uniform1f(u.lite,lite);gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.cr,r);gl.uniform3fv(u.cu,up);gl.uniform3fv(u.cf,f);gl.uniform3fv(u.SD,L);gl.uniform3fv(u.C,c.flat());gl.uniform2f(u.jit,...j)}
const hal=(i,b)=>{let f=1,r=0;while(i){f/=b;r+=f*(i%b);i=i/b|0}return r};
/* all the slices of the row in one place. While the view turns they are drawn small; once it rests, again at full size. */
function layers(K,key,a,F,oy,count){const X=EXT[S.sh],p=glass(S.sh);if(K.key!=key){K.key=key;K.done=0}for(let z=0;z<count&&K.done<cells;z++,K.done++){gl.bindFramebuffer(gl.FRAMEBUFFER,K.f);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,K.c,0,K.done);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,K.d,0,K.done);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);gl.viewport(0,0,K.w,K.h);view(p,K.w,K.h,a,F,oy,1,[0,0]);gl.uniform1f(p.u.wv,(K.done/(cells-1)*2-1)*X);tri()}
 return K.done>=cells}
/* every moment at once, as glass, with the one that is passing now drawn solid among them */
function compose(K,a,F,oy){const k=K.key+S.w.toFixed(4)+K.done;if(k==K.mix)return;K.mix=k;const p=now(S.sh);gl.bindFramebuffer(gl.FRAMEBUFFER,K.f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,K.pc.t,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,K.pd,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);gl.viewport(0,0,K.w,K.h);view(p,K.w,K.h,a,F,oy,0,[0,0]);gl.uniform1f(p.u.wv,S.w*EXT[S.sh]);tri();
 gl.bindFramebuffer(gl.FRAMEBUFFER,K.out.f);gl.viewport(0,0,K.w,K.h);gl.useProgram(pL.p);bind(pL.u.PC,2,K.pc.t);bind(pL.u.PD,3,K.pd);gl.uniform1i(pL.u.N,cells);gl.uniform1f(pL.u.w,S.w);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,K.c);gl.uniform1i(pL.u.C,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,K.d);gl.uniform1i(pL.u.D,1);tri()}
function draw(){size();const p=shp(S.sh),base=[S.sh,S.mood,S.tilt,S.thick,yaw.toFixed(4),pit.toFixed(4)].join(),k=base+zoom.toFixed(4)+S.w.toFixed(4),X=EXT[S.sh],a=W/H;gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);
 if(k!=key){key=k;n=0}
 const fh=fr[3],F=1.66/9/(1-fh*1.05)*Math.max(1,1.05/a)/zoom;if(over){const q=Math.min(1,Math.sqrt(1.1e6/(W*H))),w=Math.round(W*q),h=Math.round(H*q);if(!hi||hi.w!=w||hi.h!=h||hi.n!=cells){unstack(hi);unstack(lo);hi=stack(w,h,cells);lo=stack(Math.round(w*.5),Math.round(h*.5),cells)}const g=base+zoom.toFixed(4)+[F.toFixed(5),fh.toFixed(4)];let K=lo;if(lo.key!=g){layers(lo,g,a,F,fh*1.12,99);if(hi.key==g&&hi.done>=cells)K=hi}else if(layers(hi,g,a,F,fh*1.12,2))K=hi;compose(K,a,F,fh*1.12);showLay=K.out}
 if(!over&&n<40){gl.bindFramebuffer(gl.FRAMEBUFFER,one.f);gl.viewport(0,0,one.w,one.h);view(p,one.w,one.h,a,F,fh*1.12,0,n?[hal(n,2)-.5,hal(n,3)-.5]:[0,0]);gl.uniform1f(p.u.wv,S.w*X);tri();
  gl.bindFramebuffer(gl.FRAMEBUFFER,sum.f);gl.useProgram(pA.p);bind(pA.u.a,0,one.t);gl.uniform1f(pA.u.k,1);if(n){gl.enable(gl.BLEND);gl.blendColor(0,0,0,1/(n+1));gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA)}tri();gl.disable(gl.BLEND);n++}
 if(base!=fkey){fkey=base;gl.bindFramebuffer(gl.FRAMEBUFFER,film.f);gl.viewport(0,0,film.w,film.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);const h=film.h,span=film.w-h;view(p,h,h,1,1.72/9,0,1,[0,0]);for(let i=0;i<cells;i++){const x=i/(cells-1);gl.viewport(Math.round(x*span),0,h,h);gl.enable(gl.SCISSOR_TEST);gl.scissor(Math.round(x*span),0,h,h);gl.uniform1f(p.u.wv,(x*2-1)*X);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);tri()}gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);const c=MOODS[S.mood].c.map(hex);gl.useProgram(pE.p);bind(pE.u.a,0,over?showLay.t:sum.t);bind(pE.u.film,1,film.t);gl.uniform1f(pE.u.plate,Math.max(0,Math.min(.94,(zoom-1.04)*6)));gl.uniform3fv(pE.u.B0,c[0]);gl.uniform3fv(pE.u.B1,c[1]);gl.uniform1f(pE.u.asp,a);gl.uniform4f(pE.u.fr,...fr);tri()}
/* motion */
let dir=1,hold=.3;const sl=$('#s'),win=$('#win'),setS=()=>{sl.value=S.w;const f=$('#film').getBoundingClientRect();const x=(S.w+1)/2*(f.width-f.height);win.style.left=f.height/2+x+'px'};
function tick(dt){const e=1-Math.exp(-dt*9);yaw+=(ty-yaw)*e;pit+=(tp-pit)*e;zoom+=(tz-zoom)*e;if(Math.abs(tz-zoom)<1e-3)zoom=tz;if(Math.abs(ty-yaw)<1e-4)yaw=ty;if(Math.abs(tp-pit)<1e-4)pit=tp;if(!playing)return;if(hold>0){hold-=dt;return}S.w+=dir*dt*(.02+.22*S.speed);if(S.w>=1){S.w=-1;hold=.25}setS()}
const fl=$('#film'),play=p=>{playing=p;$('#play').innerHTML=p?'<svg viewBox="0 0 16 16"><path d="M3 2h4v12H3zM9 2h4v12H9z"/></svg>':'<svg viewBox="0 0 16 16"><path d="M4 2l10 6-10 6z"/></svg>';$('#play').setAttribute('aria-label',p?(EN?'Pause':'멈추기'):(EN?'Play':'움직이기'))};$('#play').onclick=()=>play(!playing);
sl.oninput=()=>{S.w=+sl.value;play(false);setS()};let fd=false;const at=e=>{const f=fl.getBoundingClientRect();S.w=Math.max(-1,Math.min(1,(e.clientX-f.left-f.height/2)/(f.width-f.height)*2-1));play(false);setS()};
sl.style.touchAction='none';sl.addEventListener('pointerdown',e=>{e.preventDefault();sl.focus();try{sl.setPointerCapture(e.pointerId)}catch(_){}fd=true;at(e)});sl.addEventListener('pointermove',e=>{if(fd)at(e)});for(const t of['pointerup','pointercancel'])sl.addEventListener(t,()=>fd=false);
let zoom=1,tz=1;const pts=new Map(),near=()=>stage.classList.toggle('near',tz>1.08),zoomBy=k=>{tz=Math.max(1,Math.min(5,tz*k));near()};
cv.style.touchAction='pan-y';cv.addEventListener('pointerdown',e=>{try{cv.setPointerCapture(e.pointerId)}catch(_){}pts.set(e.pointerId,[e.clientX,e.clientY])});
cv.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const v=[...pts.values()],d0=pts.size>1?Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1]):0,dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;if(d0)zoomBy(Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1])/d0);const k=1/(pts.size*Math.sqrt(tz));ty-=dx*.007*k;tp=Math.max(-1.4,Math.min(1.4,tp+dy*.006*k))});
for(const t of['pointerup','pointercancel'])cv.addEventListener(t,e=>pts.delete(e.pointerId));
/* inside an article the wheel must go on scrolling the page, so there it zooms only with Ctrl or a trackpad pinch */
cv.addEventListener('wheel',e=>{if(innerHeight<=640&&!e.ctrlKey)return;e.preventDefault();zoomBy(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016)))},{passive:false});
$('#zin').onclick=()=>zoomBy(1.4);$('#zout').onclick=()=>zoomBy(1/1.4);if(EN){$('#zin').setAttribute('aria-label','Zoom in');$('#zout').setAttribute('aria-label','Zoom out')}
/* panel */
const setOver=v=>{over=v;stage.classList.toggle('over',v);$('#over').setAttribute('aria-pressed',v)};$('#over').onclick=()=>setOver(!over);if(EN)$('#over').textContent='Overlay all slices';
const sync=[],lead=$('#lead').textContent,ROWS=[['tilt','4차원 기울기','Tilt in 4D',0,1,.01,v=>Math.round(v*100)],['thick','두께','Thickness',0,1,.01,v=>Math.round(v*100)],['speed','지나가는 속도','Speed',0,1,.01,v=>Math.round(v*100)]];
for(const[k,ko,en,a,b,s,f]of ROWS){const d=document.createElement('div');d.className='row';d.innerHTML=`<label for="r-${k}">${EN?en:ko}<output></output></label><input id="r-${k}" type="range" min="${a}" max="${b}" step="${s}">`;$('#rows').append(d);const i=d.querySelector('input'),o=d.querySelector('output'),r=()=>{i.value=S[k];o.textContent=f(S[k]);i.style.setProperty('--p',(S[k]-a)/(b-a)*100+'%')};i.oninput=()=>{S[k]=+i.value;r()};r();sync.push(r)}
const sb=SH.map((m,i)=>{const b=document.createElement('button');b.textContent=EN?m.e:m.n;b.onclick=()=>{S.sh=i;sync.forEach(f=>f())};$('#presets').append(b);return b}),cb=MOODS.map((m,i)=>{const b=document.createElement('button');b.style.background=`linear-gradient(90deg,${m.c[2]} 33%,${m.c[4]} 33% 66%,${m.c[6]} 66%)`;b.setAttribute('aria-label',EN?m.x.join(', '):m.w.join(', '));b.onclick=()=>{S.mood=i;sync.forEach(f=>f())};$('#colors').append(b);return b});$('#clr').textContent=EN?'Colour':'색';
sync.push(()=>{const m=MOODS[S.mood];sb.forEach((b,i)=>b.setAttribute('aria-pressed',i==S.sh));cb.forEach((b,i)=>b.setAttribute('aria-pressed',i==S.mood));stage.style.setProperty('--ink',m.ink);stage.style.setProperty('--on',m.c[0]);$('#zoom').style.setProperty('--ink',m.ink);$('#over').style.setProperty('--ink',m.ink);$('#way').style.setProperty('--ink',m.ink);$('#lead').textContent=EN?`If the fourth axis is time, every moment of an object exists at once in one space. We see only the one we call now. ${m.x[0]} parts will grow in the next moment, ${m.x[1]} parts will shrink.`:lead.replace('{A}',m.w[0]).replace('{B}은',m.w[1]+((m.w[1].charCodeAt(m.w[1].length-1)-0xac00)%28?'은':'는'))});
$('#fresh').onclick=()=>{Object.assign(S,D0);ty=.5;tp=.3;tz=1;near();setOver(false);dir=1;play(true);setS();sync.forEach(f=>f())};
if(EN){document.documentElement.lang='en';document.title=$('#ttl').textContent='The Fourth Axis';stage.setAttribute('aria-label','3D The Fourth Axis');$('#fresh').textContent='Reset';sl.setAttribute('aria-label','Position along the fourth axis')}
sync.forEach(f=>f());setS();play(playing);draw();$('#msg').remove();addEventListener('resize',setS);
window.__s={S,setOver,tick,draw,play,setS,sync:()=>sync.forEach(f=>f()),set:(a,b)=>{yaw=ty=a;pit=tp=b}};
let last=0,acc=0,frn=0,slow=0,lab;if(/fps/.test(location.hash)){lab=document.createElement('div');lab.style.cssText='position:absolute;left:12px;top:10px;font-size:13px;color:#1b1a16;background:#fff;padding:2px 8px;border-radius:4px';stage.append(lab)}
requestAnimationFrame(function loop(t){requestAnimationFrame(loop);if(window.__hold||document.hidden){last=t;return}const d=Math.min(.1,(t-last)/1000||.016);last=t;tick(d);draw();acc+=d;frn++;if(acc>1){const f=frn/acc;if(lab)lab.textContent=f.toFixed(0)+' fps · '+(dpr*ren).toFixed(2);if(f<40&&dpr*ren>.7){if(++slow>1){slow=0;ren*=.78}}else slow=0;acc=frn=0}});
})();
