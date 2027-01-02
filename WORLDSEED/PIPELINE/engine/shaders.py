"""GLSL for the WORLDSEED renderer (OpenGL 4.5 core)."""

COMMON = r'''
#define PI 3.14159265
uniform vec3 uEye,uSun,uSunCol,uZen,uHor,uGnd; uniform float uTime,uPTime,uPix; uniform vec4 uFog; // density, falloff, base z, sun glow
uniform vec3 uFogTint; uniform vec2 uRes; uniform vec4 uCloud; // cover, scale, brightness, drift
uniform float uStars; uniform vec4 uMoonA,uMoonB; uniform vec3 uMoonCol; uniform float uCloudShadow; uniform float uFrame;
float hsh(uvec3 q){ q*=uvec3(1597334673U,3812015801U,2798796415U); uint n=(q.x^q.y^q.z)*1597334673U; n^=n>>15; n*=2246822519U; n^=n>>13; return float(n)*2.3283064e-10; }
float hsh3(vec3 p){ return hsh(uvec3(ivec3(floor(p)))); }
float h2(vec2 p){ return hsh(uvec3(ivec3(floor(p.x),floor(p.y),7))); }
// value noise with analytic derivative: x = value 0..1, yzw = gradient
vec4 nd(vec3 x){ vec3 p=floor(x),w=x-p; vec3 u=w*w*w*(w*(w*6.-15.)+10.),du=30.*w*w*(w*(w-2.)+1.); uvec3 i=uvec3(ivec3(p));
 float a=hsh(i),b=hsh(i+uvec3(1,0,0)),c=hsh(i+uvec3(0,1,0)),d=hsh(i+uvec3(1,1,0)),e=hsh(i+uvec3(0,0,1)),f=hsh(i+uvec3(1,0,1)),g=hsh(i+uvec3(0,1,1)),h=hsh(i+uvec3(1,1,1));
 float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+g,k6=a-b-e+f,k7=-a+b+c-d+e-f-g+h;
 return vec4(a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,
  du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y)); }
float vn(vec2 x){ vec2 p=floor(x),w=x-p; w=w*w*(3.-2.*w); return mix(mix(h2(p),h2(p+vec2(1,0)),w.x),mix(h2(p+vec2(0,1)),h2(p+vec2(1,1)),w.x),w.y); }
float fbm2(vec2 p,int o){ float a=.5,r=0.,n=0.; for(int i=0;i<o;i++){ r+=a*vn(p); n+=a; a*=.5; p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; } return r/n; }
vec4 fbmd(vec3 p,int o,float foot){ vec4 r=vec4(0); float a=.5,f=1.,n=0.; for(int i=0;i<o;i++){ float fade=clamp(1.5-foot*f*2.,0.,1.); vec4 v=nd(p*f+float(i)*13.7); r+=a*vec4(mix(.5,v.x,fade),v.yzw*f*fade); n+=a; a*=.5; f*=2.03; } return r/n; }
vec3 skyBase(vec3 rd){ float h=max(rd.z,0.); vec3 c=mix(uHor,uZen,1.-exp(-h*3.2)); float s=max(dot(rd,uSun),0.);
 c+=uSunCol*(.035*pow(s,6.)+.11*pow(s,48.)+.25*pow(s,400.))*uFog.w*exp(-h*1.2); return c; }
vec3 fogCol(vec3 rd){ vec3 r=normalize(vec3(rd.xy,abs(rd.z)*.35+.015)); return skyBase(r)*uFogTint; }
float fogAmt(vec3 rd,float d){ float b=uFog.y; float z0=uEye.z-uFog.z; float k=rd.z*b; float e=exp(-max(z0,-3./max(b,1e-5))*b); float o=abs(k*d)<1e-3? d : (1.-exp(-clamp(k*d,-30.,30.)))/k; return 1.-exp(-uFog.x*e*o); }
'''

GEO_VS = r'''#version 450
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aExt;
#ifdef SKIN
layout(location=4) in uvec4 aBone; layout(location=5) in vec4 aWgt;
layout(std430,binding=0) readonly buffer BC{ vec4 bn[]; }; layout(std430,binding=1) readonly buffer BP{ vec4 bp[]; };
uniform int uBase;
#endif
#ifdef INST
layout(location=6) in vec4 iA; layout(location=7) in vec4 iB; layout(location=8) in vec4 iC; layout(location=9) in vec4 iT;
#endif
uniform mat4 uVP,uVPn,uPVP; uniform float uTime,uPTime; uniform vec4 uWind; uniform mat4 uModel,uPModel; uniform float uGrow;
out vec3 vP,vN,vR; out vec4 vC,vE,vCur,vPrv; flat out vec4 vT;
vec3 sway(vec3 w,float f,float t){ float g=.55+.45*sin(dot(w.xy,uWind.xy)*.07-t*.8)+.25*sin(w.x*.31+w.y*.17-t*1.7); return f*uWind.z*(vec3(uWind.xy*g,0)+.22*vec3(sin(t*2.9+w.x*1.7+w.z),cos(t*2.5+w.y*1.9+w.z),.3*sin(t*3.3+w.x))); }
void main(){
 vec3 p=aPos,n=aNrm; vec3 c,q; vR=aPos; vT=vec4(1,1,1,0);
#ifdef SKIN
 vec4 m0=vec4(0),m1=vec4(0),m2=vec4(0),q0=vec4(0),q1=vec4(0),q2=vec4(0);
 for(int i=0;i<4;i++){ int b=(uBase+int(aBone[i]))*3; float w=aWgt[i]; m0+=w*bn[b]; m1+=w*bn[b+1]; m2+=w*bn[b+2]; q0+=w*bp[b]; q1+=w*bp[b+1]; q2+=w*bp[b+2]; }
 vec4 h=vec4(p,1); c=vec3(dot(m0,h),dot(m1,h),dot(m2,h)); q=vec3(dot(q0,h),dot(q1,h),dot(q2,h)); n=vec3(dot(m0.xyz,n),dot(m1.xyz,n),dot(m2.xyz,n));
#elif defined(INST)
 p*=smoothstep(iT.w*.6,iT.w*.6+.4,uGrow); vec4 h=vec4(p,1); c=vec3(dot(iA,h),dot(iB,h),dot(iC,h)); q=c; n=vec3(dot(iA.xyz,n),dot(iB.xyz,n),dot(iC.xyz,n)); vT=iT;
 c=(uModel*vec4(c,1)).xyz; q=(uPModel*vec4(q,1)).xyz; n=mat3(uModel)*n;
#else
 c=(uModel*vec4(p,1)).xyz; q=(uPModel*vec4(p,1)).xyz; n=mat3(uModel)*n;
#endif
#ifndef TERRAIN
 if(aExt.w>0.){ vec3 o=c; c+=sway(o,aExt.w,uTime); q+=sway(o,aExt.w,uPTime); }
#endif
 vP=c; vN=n; vC=aCol; vE=aExt; vCur=uVPn*vec4(c,1); vPrv=uPVP*vec4(q,1); gl_Position=uVP*vec4(c,1);
}'''

SHADOW_FS = "#version 450\nvoid main(){}"

GEO_FS = r'''#version 450
//COMMON
in vec3 vP,vN,vR; in vec4 vC,vE,vCur,vPrv; flat in vec4 vT;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec2 o3;
uniform vec3 uSandA,uSandB,uRockA,uRockB,uRockC,uVegA,uVegB,uSpecial; uniform vec4 uTer; // ripple amt, strata freq, crack amt, sparkle
uniform vec4 uTer2; // rock bump, sand variation, special emissive, wetness gloss
uniform vec2 uWindDir; uniform float uVegK; uniform vec4 uSkin; // scale freq, scale bump, wrinkle, sheen
uniform float uBurn;
void bump(inout vec3 N,vec3 g,float k){ N=normalize(N-k*(g-dot(g,N)*N)); }
vec3 vorE(vec2 x){ vec2 p=floor(x),f=x-p; float a=9.,b=9.; vec2 ra; for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ vec2 g=vec2(i,j); float h=h2(p+g); vec2 o=vec2(h,fract(h*57.31)); vec2 r=g+o-f; float d=dot(r,r); if(d<a){b=a;a=d;ra=r;}else if(d<b)b=d; } return vec3(sqrt(a),sqrt(b)-sqrt(a),h2(p+floor(ra+f))); }
vec4 cell3(vec3 x){ vec3 p=floor(x),f=x-p; float a=9.,b=9.; vec3 ra=vec3(0); float id=0.; for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ vec3 g=vec3(i,j,k); float h=hsh3(p+g); vec3 o=vec3(h,fract(h*57.31),fract(h*113.7)); vec3 r=g+.15+.7*o-f; float d=dot(r,r); if(d<a){b=a;a=d;ra=r;id=h;}else if(d<b)b=d; } a=sqrt(a);b=sqrt(b); return vec4(ra/max(a,1e-3)*smoothstep(.25,.0,b-a),id); }
vec3 rockMat(vec3 P,inout vec3 N,float foot,out float rg,float k){
 vec4 w=fbmd(P*.06,3,foot*.06); vec4 m=fbmd(P*.55+w.x*3.,5,foot*.55); vec4 f=fbmd(P*vec3(4.,4.,7.),4,foot*5.);
 float h=(P.z+(w.x-.5)*9.)*uTer.y; float s=vn(vec2(h,3.3)),s2=vn(vec2(h*3.7,9.1)),s3=vn(vec2(h*11.,1.7)); s3=mix(s3,.5,clamp(foot*uTer.y*12.,0.,1.));
 vec3 c=mix(uRockA,uRockB,smoothstep(.25,.75,s*.65+s2*.35)); c=mix(c,uRockC,smoothstep(.62,.8,s2*.6+m.x*.4)*.75);
 c*=.62+.5*m.x+.28*f.x; c*=.86+.28*s3; float cr=smoothstep(.36,.46,m.x); c*=mix(.62,1.,cr);
 float flatness=abs(N.z); vec3 g=m.yzw*.55*1.1+f.yzw*.22; g.z+=(s3-.5)*1.6*(1.-flatness); bump(N,g,uTer2.x*k); rg=.82-.15*f.x; return c; }
void main(){
 vec3 N=normalize(vN); float d=length(vP-uEye); float foot=d*uPix; vec3 al; float rg=.9,sss=0.,ao=1.; vec3 em=vec3(0);
#ifdef TERRAIN
 // vC: rock, veg, wet, special   vE.x: ao, vE.y tint shift
 ao=vE.x; vec4 a=fbmd(vec3(vP.xy*.035,vE.y*3.),4,foot*.04); vec4 b=fbmd(vec3(vP.xy*.9,1.),4,foot); vec3 N0=N;
 float rock=smoothstep(.38,.62,vC.r+(b.x-.5)*.55); float rr=.9;
 vec3 sand=mix(uSandA,uSandB,clamp((a.x-.5)*2.*uTer2.y+.5+vE.y*.5,0.,1.)); vec3 Ns=N;
 { float sl=smoothstep(.72,.9,N.z); float fr=9.5; vec2 wd=normalize(uWindDir); float q=dot(vP.xy,wd)*fr+ (a.x*30.+b.x*1.5); float fd=clamp(1.3-foot*fr*.9,0.,1.)*sl*uTer.x*smoothstep(.3,.55,a.x+.1);
   float s=sin(q),c=cos(q); Ns=normalize(N+vec3(wd,0)*(c*.26+.09*cos(2.*q+.6))*fd); sand*=1.-.14*fd*(.5-.5*s);
   float fr2=.62; float q2=dot(vP.xy,normalize(wd+vec2(.35,-.2)))*fr2+a.x*17.; float fd2=sl*uTer.x*clamp(1.2-foot*fr2,0.,1.); Ns=normalize(Ns+vec3(wd,0)*cos(q2)*.075*fd2); sand*=1.-.05*fd2*sin(q2);
   bump(Ns,vec3(b.yz,0),.07*clamp(1.-foot*3.,0.,1.)); float g=h2(vP.xy*90.); float gf=clamp(1.-foot*55.,0.,1.); sand*=1.+(g-.5)*.34*gf; if(uTer.w>0.){ float gl=step(.9965,h2(vP.xy*55.))*clamp(1.-foot*20.,0.,1.); rr=mix(rr,.18,gl*uTer.w);} }
 if(uTer.z>0.){ vec3 v=vorE(vP.xy*.34+a.x*1.2); vec3 v2=vorE(vP.xy*1.7); float fd=clamp(1.2-foot*.5,0.,1.); float e=smoothstep(.16,.02,v.y)*fd,e2=smoothstep(.1,.0,v2.y)*clamp(1.-foot*2.5,0.,1.); float flat1=smoothstep(.93,.99,N.z)*uTer.z;
   sand*=mix(1.,.93+.14*v.z,flat1); sand=mix(sand,sand*1.35+.05,e*flat1*.8); sand*=1.-.25*e2*flat1*(1.-e); bump(Ns,vec3(b.yz*.5,0)*e,.5*flat1); rr=mix(rr,.55,flat1*.5); }
 vec3 rc=vec3(0); vec3 Nr=N; float r2=.85; if(rock>.003) rc=rockMat(vP,Nr,foot,r2,1.);
 al=mix(sand,rc,rock); N=normalize(mix(Ns,Nr,rock)); rg=mix(rr,r2,rock);
 if(vC.g>.002){ vec4 v=fbmd(vec3(vP.xy*2.3,5.),4,foot*2.3); float m=smoothstep(.36,.64,vC.g*1.15+(uVegK-1.)*1.5+(v.x-.5)*.9+(a.x-.5)*.5-.08); vec3 vc=mix(uVegA,uVegB,clamp(v.x*1.5-.2+ (a.x-.5),0.,1.)); vc*=.7+.6*b.x; al=mix(al,vc,m*.92); bump(N,vec3(v.yz*2.3,0),.10*m); rg=mix(rg,.8,m); sss=.25*m; }
 if(vC.b>.002){ float w=smoothstep(.0,1.,vC.b); al*=mix(1.,.42,w); rg=mix(rg,.16,w*uTer2.w); N=normalize(mix(N,N0,w*.55)); }
 if(vC.a>.002){ vec4 l=fbmd(vec3(vP.xy*.35,uTime*.05),5,foot*.35); float c=smoothstep(.30,.62,vC.a+(l.x-.5)*1.1); al=mix(al,mix(uSpecial*.3,uSpecial,l.x),c*(uTer2.z>0.?.0:1.)); if(uTer2.z>0.){ float cr=pow(smoothstep(.62,.30,l.x),1.5); al=mix(al,vec3(.03,.025,.03),c); em+=uSpecial*uTer2.z*c*(.04+cr*1.7); } }
#elif defined(ROCK)
 ao=vC.a; al=rockMat(vP,N,foot,rg,1.); al*=mix(vec3(1),vC.rgb*1.6,.5)*vT.rgb; float sandy=smoothstep(.55,.95,N.z+(fbm2(vP.xy*2.,3)-.5)*.6)*vT.w; al=mix(al,uSandA*.92,sandy*.8);
#else
 ao=vC.a; al=vC.rgb*vT.rgb; sss=vE.x; rg=vE.y; em=al*vE.z;
 if(uSkin.x>0.){ vec3 R=vR*uSkin.x; float ft=foot*uSkin.x; float fd=clamp(1.25-ft*1.6,0.,1.); vec4 w=fbmd(vR*uSkin.x*.16,4,ft*.16); al*=.74+.52*w.x; float k=step(.2,rg);
  if(fd>0.){ vec4 c=cell3(R); al*=1.-.34*fd*k*pow(length(c.xyz),2.); al*=1.+(c.w-.5)*.26*fd; vec3 g=c.xyz; 
#ifdef SKIN
  N=normalize(N+k*uSkin.y*fd*(g-dot(g,N)*N)*.55); 
#else
  N=normalize(N+k*uSkin.y*fd*(g-dot(g,N)*N)*.55);
#endif
  } vec4 wr=fbmd(vR*uSkin.x*vec3(.16,.16,.42),4,ft*.4); al*=mix(1.,.55+.9*wr.x,k); bump(N,wr.yzw,uSkin.z*k); }
#endif
 if(!gl_FrontFacing) N=-N;
 o0=vec4(sqrt(clamp(al,0.,1.)),rg); o1=vec4(N,sss); o2=vec4(em,ao); vec2 c=vCur.xy/vCur.w,q=vPrv.xy/vPrv.w; o3=(c-q)*.5;
}'''

FSQ = r'''#version 450
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }'''

RECON = r'''
uniform sampler2D tDepth; uniform mat4 uInv; uniform mat4 uPVP,uVPn;
vec3 rayDir(vec2 uv){ vec4 a=uInv*vec4(uv*2.-1.,1,1); return normalize(a.xyz/a.w-uEye); }
vec3 posAt(vec2 uv,float z){ vec4 a=uInv*vec4(uv*2.-1.,z*2.-1.,1); return a.xyz/a.w; }
'''
SHADOWLIB = r'''
uniform sampler2DShadow tShadow; uniform mat4 uSM[3]; uniform vec3 uSMr; uniform float uShadowOn;
float shTap(vec3 P,vec3 N,int n,float rad){ if(uShadowOn<.5) return 1.; 
 for(int c=0;c<3;c++){ float tx=uSMr[c]*2./SMRES; vec3 q=P+N*tx*1.6; vec4 s=uSM[c]*vec4(q,1); vec3 u=s.xyz*.5+.5; if(all(greaterThan(u,vec3(.01)))&&all(lessThan(u,vec3(.99)))){
   if(n==1) return texture(tShadow,vec3((u.x+float(c))/3.,u.y,u.z-.0006)); float a=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588238,vec2(.06711056,.00583715)))); float r=0.; float w=max(rad/uSMr[c]*.5,1.1/SMRES);
   for(int i=0;i<n;i++){ float t=a+float(i)*2.399963; float l=sqrt((float(i)+.5)/float(n)); r+=texture(tShadow,vec3((clamp(u.x+cos(t)*l*w,.002,.998)+float(c))/3.,u.y+sin(t)*l*w,u.z-.0006)); } return r/float(n); } }
 return 1.; }
float cloudSh(vec3 P){ if(uCloudShadow<=0.) return 1.; float n=fbm2(P.xy*.0016+uTime*.006,3); return 1.-uCloudShadow*smoothstep(.45,.62,n); }
'''

AO_FS = r'''#version 450
//COMMON
//RECON
in vec2 uv; out float o; uniform sampler2D t1; uniform float uAOr;
void main(){ float z=textureLod(tDepth,uv,0.).r; if(z>=1.){o=1.;return;} vec3 P=posAt(uv,z); vec3 N=textureLod(t1,uv,0.).xyz; float d=length(P-uEye); float R=uAOr*clamp(d*.05,.35,12.); float pr=R/(d*uPix)/uRes.y; pr=min(pr,.18);
 float a=6.2831*fract(52.98*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.0671,.00584)))); float s=0.; 
 for(int i=0;i<9;i++){ float t=a+float(i)*2.39996; float l=(float(i)+.6)/9.; vec2 q=uv+vec2(cos(t)*uRes.y/uRes.x,sin(t))*l*pr; float zz=textureLod(tDepth,q,0.).r; vec3 V=posAt(q,zz)-P; float L=length(V)+1e-4; float c=max(dot(V/L,N)-.06,0.); s+=c*smoothstep(1.6,0.3,L/R); }
 o=clamp(1.-s/9.*2.7,0.,1.); }'''

VOL_FS = r'''#version 450
//COMMON
//RECON
//SHADOW
in vec2 uv; out vec4 o; uniform vec4 uVol; // density, max dist, noise, anisotropy
uniform vec3 uVolTint;
void main(){ float z=textureLod(tDepth,uv,0.).r; vec3 P=posAt(uv,min(z,.999999)); vec3 rd=rayDir(uv); float D=min(z>=1.?1e9:length(P-uEye),uVol.y); const int n=16; float j=fract(52.98*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.0671,.00584)))); float s=0.,pt=0.;
 float mu=dot(rd,uSun),g=uVol.w; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.25+.12;
 for(int i=0;i<n;i++){ float f=(float(i)+j)/float(n); float t=D*f*f; float dt=D*2.*f/float(n); vec3 q=uEye+rd*t; float den=uVol.x*exp(-max(q.z-uFog.z,0.)*uFog.y); if(uVol.z>0.) den*=mix(1.,2.*nd(q*.07+vec3(uTime*.15,0,0)).x,uVol.z); s+=shTap(q,vec3(0),1,0.)*den*dt*exp(-pt); pt+=den*dt*.5; }
 o=vec4(uSunCol*uVolTint*s*ph,1); }'''

LIGHT_FS = r'''#version 450
//COMMON
//RECON
//SHADOW
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out float oLin;
uniform sampler2D t0,t1,t2,tAO,tVol; uniform int uNL; uniform vec4 uLP[24]; uniform vec3 uLC[24]; uniform float uAmb,uShR; uniform vec4 uUnder; uniform vec3 uUnderCol,uUnderAbs; uniform float uVolOn; uniform vec4 uRim; uniform vec3 uLight2,uLight2C,uMoonSun;
float cau(vec3 p){ vec2 q=p.xy*uUnder.z+p.z*.3; float t=uTime*.55; vec2 i=q; float c=1.; for(int n=0;n<3;n++){ float k=t*(1.-3.5/float(n+1)); i=q+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x)); c+=1./length(vec2(q.x/(sin(i.x+k)/.005),q.y/(cos(i.y+k)/.005))); } c/=3.; c=1.17-pow(c,1.4); return pow(abs(c),8.); }
vec3 moon(vec3 rd,vec4 m,vec3 col,float sd,inout float cov){ float c=dot(rd,normalize(m.xyz)); float r=m.w; if(r<=0.) return vec3(0); float a=acos(clamp(c,-1.,1.)); if(a>r) return vec3(0); vec3 w=normalize(m.xyz); vec3 u=normalize(cross(w,vec3(0,0,1))),v=cross(u,w); vec2 q=vec2(dot(rd,u),dot(rd,v))/sin(r); float zz=sqrt(max(1.-dot(q,q),0.)); vec3 n=normalize(u*q.x+v*q.y-w*zz); float l=max(dot(n,dot(uMoonSun,uMoonSun)>0.?normalize(uMoonSun):uSun),0.); 
 float t=fbm2(q*3.+sd,5); float cr=smoothstep(.1,.0,abs(vn(q*6.+sd)-.5)); cov=smoothstep(r,r*.985,a); return col*(.45+.8*t-.12*cr)*(l*1.25+.012)*cov; }
void main(){ float z=texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r; vec3 rd=rayDir(uv); vec3 col; 
 if(z>=1.){ oLin=1e6; col=skyBase(rd); float cov=0.; 
  if(uStars>0.&&rd.z>-.05){ vec3 q=rd*190.; float h=hsh3(q); vec3 f=fract(q)-.5; float s=step(.9955,h)*smoothstep(.32,.0,length(f)); col+=uStars*s*(.3+2.5*fract(h*991.))*mix(vec3(1,.8,.6),vec3(.65,.8,1),fract(h*77.)); float mw=exp(-pow(dot(rd,normalize(vec3(.5,.45,-.55)))*3.2,2.)); col+=uStars*mw*vec3(.05,.045,.075)*(.3+1.6*pow(fbm2(rd.xy*5.+rd.z*3.,5),2.)); }
  vec3 m=moon(rd,uMoonA,uMoonCol,3.,cov); float hz=exp(-max(rd.z,0.)*7.)*.75; vec3 day=col; col=mix(col,mix(m+day*.45,day,hz),cov); cov=0.; m=moon(rd,uMoonB,uMoonCol.zyx*.9,9.,cov); col=mix(col,mix(m+day*.45,day,hz),cov);
  float sd=dot(rd,uSun); col+=uSunCol*smoothstep(.99993,.99997,sd)*9.*step(.5,uShadowOn);
  if(uCloud.x>0.&&rd.z>.004){ vec2 p=rd.xy/(rd.z+.09)*uCloud.y+uTime*uCloud.w*vec2(.01,.004); float a=fbm2(p*vec2(1.,2.3)+fbm2(p*1.3,3)*1.4,6); float c=smoothstep(1.-uCloud.x,1.35-uCloud.x*.6,a+.12); float l=fbm2(p*vec2(1.,2.3)+uSun.xy*.12+fbm2(p*1.3,3)*1.4,4); float sh=clamp(.55+(a-l)*3.5,0.,1.3); vec3 cc=mix(uZen*.55+uHor*.45,uSunCol*.34*uCloud.z+uHor*.5,sh); cc+=uSunCol*pow(max(sd,0.),10.)*.25*(1.-c*.6); col=mix(col,cc,c*smoothstep(.0,.16,rd.z)*.88); }
  if(uUnder.x>.5) col=uUnderCol*(.35+2.2*pow(max(rd.z,0.),2.));
 } else {
  vec3 P=posAt(uv,z); float d=length(P-uEye); oLin=d; vec4 a=texelFetch(t0,ivec2(gl_FragCoord.xy),0),n=texelFetch(t1,ivec2(gl_FragCoord.xy),0),e=texelFetch(t2,ivec2(gl_FragCoord.xy),0); vec3 al=a.rgb*a.rgb; vec3 N=normalize(n.xyz); float sss=n.w,rg=max(a.a,.06); vec3 V=-rd;
  float ao=0.,wt=0.; vec2 hp=2./uRes; for(int i=0;i<4;i++){ vec2 q=uv+vec2((i&1)*2-1,(i>>1)*2-1)*hp*.5; float w=1.; ao+=textureLod(tAO,q,0.).r*w; wt+=w; } ao=ao/wt*e.a; 
  float nl=dot(N,uSun); float sh=shTap(P,N*sign(nl),9,uShR)*cloudSh(P); vec3 sun=uSunCol*sh; 
  if(uUnder.x>.5){ float dp=max(uUnder.y-P.z,0.); sun*=exp(-uUnderAbs*dp*.6)*(.5+1.9*min(cau(P),2.)); }
  float up=N.z*.5+.5; vec3 amb=mix(uGnd,mix(uHor,uZen,.55)*1.05,smoothstep(0.,1.,up))*uAmb; float w=sss*.55; float df=max((nl+w)/(1.+w),0.); 
  vec3 bounce=uGnd*max(dot(N,-vec3(uSun.xy,0)),0.)*.25*uAmb;
  col=al*(sun*df+(amb+bounce)*ao); 
  float tr=max(-nl,0.)*sss; float vt=pow(max(dot(rd,uSun),0.),3.); col+=sqrt(al)*al*uSunCol*cloudSh(P)*(tr*1.5+sss*vt*.9)*mix(.35,1.,sh);
  vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.),al2=rg*rg*rg*rg; float D=al2/(PI*pow(nh*nh*(al2-1.)+1.,2.)); float fr=pow(1.-max(dot(H,V),0.),5.); float nv=max(dot(N,V),.05); float G=1./mix(nv*max(nl,.05)*4.,1.,rg); col+=sun*max(nl,0.)*min(D*G,18.)*(.035+.9*fr)*.5;
  vec3 R=reflect(rd,N); float fe=pow(1.-nv,5.); float gl=(1.-rg)*(1.-rg); col+=skyBase(normalize(vec3(R.xy,abs(R.z)+.02)))*(.03+.5*fe)*gl*ao*uAmb; col+=uSunCol*uRim.x*pow(1.-nv,3.)*(.3+sss)*ao*al*1.5*max(.2+dot(rd,uSun),0.);
  col+=al*uLight2C*(max(dot(N,uLight2),0.)*.8+.2)*ao;
  for(int i=0;i<uNL;i++){ vec3 L=uLP[i].xyz-P; float q=length(L); float at=uLP[i].w*uLP[i].w; at=at/(q*q+at*.06)*pow(clamp(1.-pow(q/(uLP[i].w*7.),2.),0.,1.),2.); L/=q; float k=max((dot(N,L)+.25+sss)/(1.25+sss),0.); col+=(al*k+.05*pow(max(dot(reflect(rd,N),L),0.),mix(60.,6.,rg))*(1.5-rg))*uLC[i]*at*(.4+.6*ao); }
  col+=e.rgb;
  if(uUnder.x>.5){ float dp=max(uUnder.y-P.z,0.); float vd=max(uUnder.y-uEye.z,0.); vec3 tr=exp(-uUnderAbs*d); vec3 sc=uUnderCol*(.35+.9*pow(max(rd.z*.5+.5,0.),2.)+.5*pow(max(dot(rd,uSun),0.),4.)); col=col*tr+sc*(1.-exp(-uUnderAbs*d*uUnder.w)); }
  else { float f=fogAmt(rd,d); col=mix(col,fogCol(rd),f); }
 }
 if(uVolOn>.5) { vec3 v=vec3(0); vec2 q=4./uRes; v+=textureLod(tVol,uv+q*vec2(-.5,-.5),0.).rgb+textureLod(tVol,uv+q*vec2(.5,-.5),0.).rgb+textureLod(tVol,uv+q*vec2(-.5,.5),0.).rgb+textureLod(tVol,uv+q*vec2(.5,.5),0.).rgb; col+=v*.25; }
 o=vec4(min(col,vec3(60.)),1); }'''

WATER_FS = r'''#version 450
//COMMON
//RECON
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out float oLin; layout(location=2) out vec2 oVel;
uniform sampler2D tCol,tLin,tVel; uniform vec4 uWater; // z, ripple amp, ripple freq, clarity
uniform vec3 uWatA,uWatB,uUnderCol,uUnderAbs; uniform vec4 uRing[8]; uniform int uNR;
void main(){ vec3 rd=rayDir(uv); float ld=textureLod(tLin,uv,0.).r; vec3 c=textureLod(tCol,uv,0.).rgb; o=vec4(c,1); oLin=ld; oVel=textureLod(tVel,uv,0.).rg; float t=(uWater.x-uEye.z)/rd.z; if(t<=0.||t>=ld||t>4000.) return;
 vec3 P=uEye+rd*t; float foot=t*uPix/max(abs(rd.z),.05); vec2 g=vec2(0); float a=uWater.y; float f=uWater.z; vec2 p=P.xy; for(int i=0;i<4;i++){ vec4 n=nd(vec3(p*f+uTime*vec2(.25,.17)*float(i+1),uTime*.35+float(i)*7.)); g+=(n.yz)*a*clamp(1.4-foot*f*1.5,0.,1.); f*=1.9; a*=.62; p=mat2(.8,.6,-.6,.8)*p; }
 for(int i=0;i<uNR;i++){ vec2 q=P.xy-uRing[i].xy; float r=length(q)+1e-3; float age=uRing[i].z; if(age<0.||age>6.) continue; float w=r-age*1.1; g+=q/r*cos(w*9.)*exp(-w*w*5.)*.22*uRing[i].w*exp(-age*.7)*smoothstep(.0,.4,r); }
 vec3 N=normalize(vec3(-g,1)); if(uEye.z<uWater.x){ // seen from below: a bright window of sky inside a mirror
  N=-N; vec3 td=refract(rd,N,1.33); if(dot(td,td)<.1) td=normalize(vec3(rd.xy,.05)); vec3 tr=exp(-uUnderAbs*t); float kk=1.-1.7689*(1.-pow(max(dot(-rd,N),0.),2.)); float win=smoothstep(0.,.22,kk); vec3 sky=skyBase(td)*1.6+uSunCol*(pow(max(dot(td,uSun),0.),90.)*2.5+pow(max(dot(td,uSun),0.),9.)*.25); if(ld<9e5) sky=mix(c,fogCol(rd),.35);
  vec3 mr=reflect(rd,N); mr.z=-abs(mr.z)-.01; mr=normalize(mr); vec3 mir=uSunCol*.007+uUnderCol*(.5+1.1*pow(max(1.+mr.z,0.),3.)+.5*pow(max(dot(mr,uSun),0.),4.)); float st=max(.12,t*.06),s=st*(.4+1.2*fract(52.98*fract(dot(gl_FragCoord.xy+5.588*mod(uTime*24.,64.),vec2(.0671,.00584))))); for(int i=0;i<24;i++){ vec3 q=P+mr*s; vec4 k=uVPn*vec4(q,1); if(k.w<=0.) break; vec2 u=k.xy/k.w*.5+.5; if(any(lessThan(u,vec2(.002)))||any(greaterThan(u,vec2(.998)))) break; float l=textureLod(tLin,u,0.).r; float qd=length(q-uEye); if(l<qd&&l>qd-st*3.5-s*.12){ float e=smoothstep(0.,.10,min(min(u.x,1.-u.x),min(u.y,1.-u.y))); mir=mix(mir,textureLod(tCol,u,0.).rgb*exp(-uUnderAbs*s),e); break; } s+=st; st*=1.17; }
  vec3 w=mix(mir,sky,win)*tr+uUnderCol*(1.-tr)*.9; o=vec4(w,1); oLin=t; return; }
 float nv=max(dot(-rd,N),0.); float F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(rd,N); R.z=abs(R.z)+.004; R=normalize(R);
 vec3 rc=mix(skyBase(R),fogCol(R),.25); float st=max(.25,t*.045),s=st; float hit=0.; for(int i=0;i<26;i++){ vec3 q=P+R*s; vec4 k=uVPn*vec4(q,1); if(k.w<=0.) break; vec2 u=k.xy/k.w*.5+.5; if(any(lessThan(u,vec2(.002)))||any(greaterThan(u,vec2(.998)))) break; float l=textureLod(tLin,u,0.).r; float qd=length(q-uEye); if(l<qd&&l>qd-st*3.5-s*.12&&l>t*.9){ float e=smoothstep(0.,.08,min(min(u.x,1.-u.x),min(u.y,1.-u.y))); rc=mix(rc,textureLod(tCol,u,0.).rgb,e); hit=1.; break; } s+=st; st*=1.17; }
 float th=max(ld-t,0.); vec2 ru=uv+N.xy*.035*min(th,1.5)/max(t*.25,1.); float l2=textureLod(tLin,ru,0.).r; if(l2<t) ru=uv; else th=max(l2-t,0.); vec3 under=textureLod(tCol,ru,0.).rgb; vec3 ab=exp(-th*uWater.w*(vec3(1)-uWatA)*1.6); vec3 body=uWatB*(uHor*.5+uZen*.4+uSunCol*.10*max(uSun.z,0.)); under=under*ab+body*(1.-ab);
 vec3 H=normalize(uSun-rd); float sp=pow(max(dot(N,H),0.),900.)*28.+pow(max(dot(N,H),0.),120.)*1.2; vec3 w=mix(under,rc,F)+uSunCol*sp*(1.-hit)*F*3.; w=mix(w,fogCol(rd),fogAmt(rd,t)); float edge=smoothstep(0.,.10,ld-t); o=vec4(mix(c,w,edge),1); oLin=t; vec4 k=uVPn*vec4(P,1),q=uPVP*vec4(P,1); oVel=(k.xy/k.w-q.xy/q.w)*.5; }'''

GHOST_FS = r'''#version 450
//COMMON
in vec3 vP,vN,vR; in vec4 vC,vE,vCur,vPrv; flat in vec4 vT; out vec4 o; uniform sampler2D tLin; uniform vec4 uGhost; uniform vec4 uUnder; uniform vec3 uUnderAbs; // rim, body, power, noise
void main(){ vec3 rd=normalize(vP-uEye); float d=length(vP-uEye); if(d>textureLod(tLin,gl_FragCoord.xy/uRes,0.).r) discard; vec3 N=normalize(vN); float f=clamp(1.-abs(dot(N,rd)),0.,1.); float n=mix(1.,fbmd(vR*uGhost.w,4,d*uPix*uGhost.w).x*1.8,step(.001,uGhost.w)); float l=.45+.55*max(dot(N,uSun),0.); vec3 c=vC.rgb*vT.rgb*(uGhost.x*pow(f,uGhost.z)+uGhost.y*(.35+.65*n)*l*vE.x+vE.z*n); if(uUnder.x>.5) c*=exp(-uUnderAbs*d); else c*=1.-fogAmt(rd,d); o=vec4(c*vC.a,0); }'''

PART_VS = r'''#version 450
layout(location=0) in vec4 iP; layout(location=1) in vec4 iC; layout(location=2) in vec4 iX; uniform mat4 uVP; uniform vec3 uRight,uUp; out vec2 q; out vec4 vC; out vec4 vX; out vec3 vP;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c; float a=iX.x; vec2 r=mat2(cos(a),sin(a),-sin(a),cos(a))*c*vec2(1.,iX.w); vP=iP.xyz+(uRight*r.x+uUp*r.y)*iP.w; vC=iC; vX=iX; gl_Position=uVP*vec4(vP,1); }'''
PART_FS = r'''#version 450
//COMMON
in vec2 q; in vec4 vC,vX; in vec3 vP; out vec4 o; uniform sampler2D tLin; uniform vec4 uUnder; uniform vec3 uUnderAbs;
void main(){ float r=dot(q,q); if(r>1.) discard; float d=length(vP-uEye); float l=textureLod(tLin,gl_FragCoord.xy/uRes,0.).r; float s=clamp((l-d)/max(vX.y,.001),0.,1.); if(s<=0.) discard; float a; if(vX.z>.5){ vec2 k=q*1.3+vX.x*7.; float n=fbm2(k+fbm2(k*1.7+uTime*.12,3)*1.1,5); a=smoothstep(1.,.0,r)*smoothstep(.28,.75,n+.22*(1.-r)); } else a=exp(-r*4.)*(1.-r); a*=vC.a*s*smoothstep(.0,1.,d/max(vX.y*.6,.05)); vec3 c=vC.rgb; if(uUnder.x>.5) c*=exp(-uUnderAbs*d); 
 if(vX.z>1.5||vX.z<.5&&vC.a>0.&&vX.y<0.) {} float add=step(vX.z,.5); vec3 rd=normalize(vP-uEye); if(add<.5){ vec3 lit=c*(uSunCol*(.28+.5*pow(max(dot(rd,uSun),0.),4.))+uHor*.6+uZen*.25); lit=mix(lit,fogCol(rd),uUnder.x>.5?0.:fogAmt(rd,d)); o=vec4(lit*a,a); } else o=vec4(c*a,0.); }'''

TAA_FS = r'''#version 450
in vec2 uv; out vec4 o; uniform sampler2D tCur,tHist,tVel; uniform vec2 uRes; uniform float uReset;
vec3 ok3(vec3 c){ return (c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r+c.g+c.b<1e6)?c:vec3(0); }
vec3 tm(vec3 c){ c=ok3(c); return c/(1.+max(c.r,max(c.g,c.b))); } vec3 itm(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
void main(){ vec2 px=1./uRes; vec3 c=tm(textureLod(tCur,uv,0.).rgb); if(uReset>.5){ o=vec4(itm(c),1); return; } vec3 m=c,s=c*c; vec2 v=textureLod(tVel,uv,0.).rg; float ml=dot(v,v); for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ if(i==0&&j==0) continue; vec2 q=uv+vec2(i,j)*px; vec3 k=tm(textureLod(tCur,q,0.).rgb); m+=k; s+=k*k; if(((i+j)&1)==0){ vec2 w=textureLod(tVel,q,0.).rg; float l=dot(w,w); if(l>ml){ml=l;v=w;} } }
 m/=9.; s=sqrt(max(s/9.-m*m,0.)); vec2 h=uv-v; if(any(lessThan(h,vec2(0)))||any(greaterThan(h,vec2(1)))){ o=vec4(itm(c),1); return; }
 vec2 sp=h*uRes,t1=floor(sp-.5)+.5,f=sp-t1; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f); vec2 w12=w1+w2,o12=w2/w12; vec2 a=(t1-1.)*px,b=(t1+o12)*px,d=(t1+2.)*px;
 vec3 r=textureLod(tHist,vec2(b.x,a.y),0.).rgb*w12.x*w0.y+textureLod(tHist,vec2(a.x,b.y),0.).rgb*w0.x*w12.y+textureLod(tHist,b,0.).rgb*w12.x*w12.y+textureLod(tHist,vec2(d.x,b.y),0.).rgb*w3.x*w12.y+textureLod(tHist,vec2(b.x,d.y),0.).rgb*w12.x*w3.y; float ws=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; r=max(r/ws,vec3(0)); r=tm(r); r=clamp(r,m-1.35*s,m+1.35*s); float sp2=length(v*uRes); float k=mix(.085,.22,clamp(sp2/30.,0.,1.)); o=vec4(itm(mix(r,c,k)),1); }'''

DOF_FS = r'''#version 450
in vec2 uv; out vec4 o; uniform sampler2D tCol,tLin,tVel; uniform vec2 uRes; uniform vec4 uDof; uniform float uMB,uFrame; // focus, aperture(px at inf, 1080p), max px, near scale
float coc(float l){ float c=uDof.y*(1.-uDof.x/l); return clamp(c<0.?c*uDof.w:c,-uDof.z,uDof.z); }
void main(){ vec2 px=1./uRes; vec3 c=textureLod(tCol,uv,0.).rgb; 
 if(uMB>0.){ vec2 v=textureLod(tVel,uv,0.).rg*uMB; float l=length(v*uRes); if(l>1.5){ v*=min(1.,40./l); vec3 s=c; float n=1.; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5; for(int i=0;i<7;i++){ float t=(float(i)+.5+j)/7.-.5; s+=textureLod(tCol,uv+v*t,0.).rgb; n+=1.; } c=s/n; } }
 if(uDof.y>0.){ float l0=textureLod(tLin,uv,0.).r; float c0=coc(l0); float R=uDof.z; float a0=6.2831*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec3 s=c; float w=1.; for(int i=0;i<36;i++){ float r=sqrt((float(i)+.5)/36.)*R,a=a0+float(i)*2.399963; vec2 q=uv+vec2(cos(a),sin(a))*r*px; float l=textureLod(tLin,q,0.).r; float k=coc(l); float kk=abs(k); if(l>l0) kk=min(kk,abs(c0)*1.5+.5); float ww=smoothstep(r-1.5,r+1.5,kk)/(1.+kk*kk*.06); vec3 t=min(textureLod(tCol,q,0.).rgb,vec3(14)); s+=t*ww; w+=ww; } c=s/w; }
 o=vec4(c,1); }'''

DOWN_FS = r'''#version 450
in vec2 uv; out vec4 o; uniform sampler2D tCol; uniform vec2 uPx; uniform float uTh;
void main(){ vec3 c=textureLod(tCol,uv,0.).rgb*.25; for(int i=0;i<4;i++) c+=textureLod(tCol,uv+vec2((i&1)*2-1,(i>>1)*2-1)*uPx,0.).rgb*.1875; if(uTh>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uTh*.5,uTh*1.8,l); c=min(c,vec3(12)); } o=vec4(c,1); }'''
UP_FS = r'''#version 450
in vec2 uv; out vec4 o; uniform sampler2D tCol; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c=vec3(0); for(int j=-1;j<2;j++)for(int i=-1;i<2;i++) c+=textureLod(tCol,uv+vec2(i,j)*uPx,0.).rgb*float((2-abs(i))*(2-abs(j))); o=vec4(c/16.*uK,1); }'''

FINAL_FS = r'''#version 450
in vec2 uv; out vec4 o; uniform sampler2D tCol,tBloom,tOver; uniform vec2 uRes; uniform vec4 uGrade; // exposure, contrast, saturation, bloom
uniform vec3 uLift,uGain; uniform float uFade,uVig,uFrame,uOver,uSharp; uniform vec3 uFadeCol; uniform float uBars;
vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
void main(){ vec2 px=1./uRes; vec3 c=textureLod(tCol,uv,0.).rgb; if(uSharp>0.){ vec3 b=textureLod(tCol,uv+vec2(px.x,0),0.).rgb+textureLod(tCol,uv-vec2(px.x,0),0.).rgb+textureLod(tCol,uv+vec2(0,px.y),0.).rgb+textureLod(tCol,uv-vec2(0,px.y),0.).rgb; b*=.25; vec3 d=(c-b)/(1.+c+b); c=max(c+d*uSharp*(1.+c),vec3(0)); }
 c=mix(c,textureLod(tBloom,uv,0.).rgb,uGrade.w); c*=uGrade.x*.50; c*=uGain; c=aces(c); vec2 q=uv-.5; c*=1.-uVig*smoothstep(.25,.95,dot(q,q)*2.2); c=pow(c,vec3(1./2.2)); c=c+uLift*(1.-c)*(1.-c); c=mix(vec3(.5),c,uGrade.y); float l=dot(c,vec3(.25,.65,.1)); c=mix(vec3(l),c,uGrade.z); c=mix(c,uFadeCol,uFade);
 if(uOver>.5){ vec4 t=textureLod(tOver,vec2(uv.x,1.-uv.y),0.); c=c*(1.-t.a)+t.rgb; }
 float n=fract(sin(dot(gl_FragCoord.xy+fract(uFrame*.618)*vec2(91.7,37.3),vec2(12.9898,78.233)))*43758.5453)-.5; c+=n*(.011); o=vec4(clamp(c,0.,1.),1); }'''

PLANET_FS = r'''#version 450
//COMMON
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out float oLin; uniform mat4 uInv; uniform vec4 uPl; // life(0-1), haze colour mix(0 rust..1 blue), lava, rot
uniform vec3 uPCol; uniform float uRoutes,uRegion; uniform vec4 uMoonP; uniform float uNight;
vec3 rayDir(vec2 uv){ vec4 a=uInv*vec4(uv*2.-1.,1,1); return normalize(a.xyz/a.w-uEye); }
vec2 sph(vec3 ro,vec3 rd,float r){ float b=dot(ro,rd),c=dot(ro,ro)-r*r,h=b*b-c; if(h<0.) return vec2(-1); h=sqrt(h); return vec2(-b-h,-b+h); }
float f3(vec3 p,int n,float foot){ return fbmd(p,n,foot).x; }
float rid(vec3 p,int n){ float a=.5,r=0.,k=0.; for(int i=0;i<n;i++){ float v=1.-abs(nd(p).x*2.-1.); r+=a*v*v*v; k+=a; a*=.5; p=p*2.07+3.1; } return r/k; }
vec3 rotz(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z); }
uniform float uFt;
float hgt(vec3 p,out float bas){ vec3 w=vec3(f3(p*2.6,3,0.),f3(p*2.6+17.,3,0.),f3(p*2.6+31.,3,0.))-.5; vec3 q=p+.22*w; bas=f3(q*1.7+4.,8,uFt*1.7); float m=rid(q*6.3+9.,5); float d=f3(q*21.,6,uFt*21.); float cr=0.; { vec3 c=q*7.; vec3 ip=floor(c),fp=c-ip; float a=9.; for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ vec3 g=vec3(i,j,k); float h=hsh3(ip+g); if(h<.72) continue; vec3 o=vec3(h,fract(h*57.31),fract(h*113.7)); float r=length(g+o-fp)/(.25+.5*fract(h*31.7)); a=min(a,r);} cr=smoothstep(.55,.9,a)*smoothstep(1.5,.95,a)*.5-smoothstep(.9,.5,a)*.35; } return bas*.62+m*.30*smoothstep(.44,.60,bas)+d*.16+cr*.10; }
vec3 atm(vec3 ro,vec3 rd,float tmax,vec3 tint,vec3 sunc){ vec2 h=sph(ro,rd,1.045); if(h.y<0.) return vec3(0); float a=max(h.x,0.),b=min(h.y,tmax); if(b<=a) return vec3(0); float s=0.,g=0.; const int n=8; for(int i=0;i<n;i++){ float t=a+(b-a)*(float(i)+.5)/float(n); vec3 p=ro+rd*t; float r=length(p); float den=exp(-(r-1.)*85.)+.25*exp(-(r-1.)*32.); float mu=dot(p/r,uSun); float l=smoothstep(-.16,.25,mu); s+=den*l; g+=den*smoothstep(-.22,.02,mu)*smoothstep(.28,.0,mu); } float dt=(b-a)/float(n); float ph=.75*(1.+pow(dot(rd,uSun),2.))+.9*pow(max(dot(rd,uSun),0.),8.); return sunc*(tint*s*ph*1.9+vec3(1.,.38,.12)*g*.75)*dt; }
void main(){ vec3 rd=rayDir(uv),ro=uEye; oLin=1e6; vec3 col=vec3(0); { vec3 q=rd*210.; float h=hsh3(q); vec3 f=fract(q)-.5; float s=step(.9962,h)*smoothstep(.3,.0,length(f)); col+=s*(.15+1.8*pow(fract(h*991.),3.))*mix(vec3(1,.8,.6),vec3(.65,.8,1),fract(h*77.)); float mw=exp(-pow(dot(rd,normalize(vec3(.35,.3,.85)))*2.6,2.)); float a=fbm2(rd.xy*4.+rd.z*5.,6); col+=mw*(vec3(.035,.03,.055)*pow(a*1.5,3.)+vec3(.02,.008,.004)*a); }
 col+=uSunCol*(pow(max(dot(rd,uSun),0.),3000.)*30.+pow(max(dot(rd,uSun),0.),60.)*.06); vec3 tint=mix(vec3(1.0,.42,.17),vec3(.24,.52,1.),uPl.y);
 if(uMoonP.w>0.){ vec2 h=sph(ro-uMoonP.xyz,rd,uMoonP.w); if(h.x>0.){ vec3 n=normalize(ro+rd*h.x-uMoonP.xyz); vec4 b=fbmd(n*5.,6,0.); vec4 c=fbmd(n*16.,4,0.); vec3 N=normalize(n-.10*(b.yzw-dot(b.yzw,n)*n)-.06*(c.yzw-dot(c.yzw,n)*n)); col=uMoonCol*(.35+.9*b.x)*max(dot(N,uSun),0.)*uSunCol*.22; } }
 vec2 h=sph(ro,rd,1.); float tm=1e9; if(h.x>0.){ tm=h.x; vec3 P=ro+rd*h.x; vec3 n=P; vec3 p=rotz(n,uPl.w); float foot=h.x*uPix/max(dot(-rd,n),.15); float bas,b2; float H=hgt(p,bas); float e=max(.0016,foot*1.3); vec3 up=abs(n.z)<.95?vec3(0,0,1):vec3(1,0,0); vec3 tx=normalize(cross(up,p)),ty=cross(p,tx); float hx=hgt(normalize(p+tx*e),b2),hy=hgt(normalize(p+ty*e),b2); vec3 g=(tx*(hx-H)+ty*(hy-H))/e; vec3 N=rotz(normalize(p-g*.17),-uPl.w);
  float lat=abs(p.z); float dn=f3(p*vec3(9.,9.,22.)+H*3.,5,foot*12.); float streak=f3(p*vec3(14,14,60.)+dn*2.,4,foot*40.);
  vec3 a=mix(vec3(.20,.060,.022),vec3(.46,.20,.075),smoothstep(.25,.72,dn*.6+bas*.4)); a=mix(a,vec3(.60,.35,.16),smoothstep(.50,.74,streak)*.6*smoothstep(.56,.44,bas)); vec3 hi=mix(vec3(.040,.022,.022),vec3(.17,.065,.042),dn); a=mix(a,hi,smoothstep(.50,.62,H)); float salt=smoothstep(.385,.33,bas)*smoothstep(.34,.52,f3(p*17.,6,foot*17.)+.06); a=mix(a,vec3(.62,.54,.45),salt*.85); a*=.72+.56*f3(p*38.,5,foot*38.); a=mix(a,vec3(.72,.74,.78),smoothstep(.84,.93,lat+(dn-.5)*.26)*.85);
  float life=uPl.x; float wetness=0.; if(life>0.){ vec3 q=p+.16*(vec3(f3(p*4.,4,0.),f3(p*4.+9.,4,0.),f3(p*4.+23.,4,0.))-.5); float r1=abs(f3(q*3.7+20.,4,0.)-.5),r2=abs(f3(q*8.1+31.,4,0.)-.5); float w1=mix(.012,.030,life)+foot,w2=.010+foot; float v=smoothstep(w1,.0,r1)*.95+smoothstep(w2,.0,r2)*.6*smoothstep(.06,.0,r1*.5); v*=smoothstep(.86,.70,lat)*smoothstep(.66,.50,H); float bl=smoothstep(.37,.31,bas+(1.-life)*.10)*life; float pat=f3(p*26.,4,foot*26.); float lv=clamp(v*uRoutes+bl*.9*smoothstep(.35,.6,pat),0.,1.); vec3 vc=mix(vec3(.006,.060,.066),vec3(.030,.20,.165),pat); vc=mix(vc,vec3(.10,.045,.11),smoothstep(.55,.75,f3(p*6.+9.,3,0.))*.5); a=mix(a,vc,lv*.93); float lake=smoothstep(.285,.265,bas)*life; a=mix(a,vec3(.012,.07,.10),lake); wetness=lake; col=vec3(0); uint dd=0u; a+=0.; 
    col=vec3(0); float night=smoothstep(.12,-.1,dot(n,uSun)); col+=vec3(.05,.9,.75)*lv*pow(pat,3.)*3.2*night*uNight; } else col=vec3(0);
  float ndl=dot(N,uSun); float term=smoothstep(-.08,.25,dot(n,uSun)); float l=max(ndl,0.)*term; col+=a*uSunCol*l*.50; col+=a*tint*.012; if(uPl.z>0.){ float lv=smoothstep(.70,.86,rid(p*6.+2.,4))*smoothstep(.52,.62,H); col+=vec3(3.5,.65,.08)*lv*uPl.z*(1.1-term*.8); }
  if(wetness>0.){ vec3 Hh=normalize(uSun-rd); col+=uSunCol*wetness*pow(max(dot(n,Hh),0.),90.)*.9; }
  vec3 cp=rotz(n*1.0,uPl.w*1.25+uTime*.002); vec3 cw=vec3(f3(cp*2.3+3.,4,0.),f3(cp*2.3+13.,4,0.),f3(cp*2.3+33.,4,0.))-.5; float c1=f3(cp*vec3(3.2,3.2,7.)+cw*2.4,9,foot*5.); float cv=smoothstep(mix(.56,.50,life),.76,c1)*(.35+.65*smoothstep(.4,.6,f3(cp*2.1+8.,3,0.))); vec3 cc=mix(vec3(.85,.62,.42),vec3(1.,.98,.95),uPl.y); col=mix(col,cc*uSunCol*(max(dot(n,uSun),0.)*.30*term+.0015),cv*.9); }
 col+=atm(ro,rd,tm,tint,uSunCol*.52); if(h.x>0.){ float rim=pow(1.-max(dot(-rd,normalize(ro+rd*h.x)),0.),4.); col=mix(col,col+tint*uSunCol*.05*rim*smoothstep(-.1,.3,dot(normalize(ro+rd*h.x),uSun)),1.); }
 o=vec4(col,1); }'''
