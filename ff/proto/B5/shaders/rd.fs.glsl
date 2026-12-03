#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
vec3 nz(vec3 v){
  return v*inversesqrt(max(dot(v,v),1e-12));
}
vec2 nz(vec2 v){
  return v*inversesqrt(max(dot(v,v),1e-12));
}
vec3 fin(vec3 c){
  return min(max(c,0.),16e3);
}
#define OD 0
#if OD==1
#define FW(x,e) fwidth(x)
#define DX(x,e) dFdx(x)
#define DY(x,e) dFdy(x)
#define TX(s,u,l) texture(s,u)
#elif OD==2
float gE=-1.;
float fwe(float h,float e){
  gE=max(gE,abs(h-e)/(h+e+1e-6));
  return e;
}
vec2 fwe(vec2 h,vec2 e){
  fwe(h.x,e.x);
  fwe(h.y,e.y);
  return e;
}
#define FW(x,e) fwe(fwidth(x),e)
#define DX(x,e) (e)
#define DY(x,e) (e)
#define TX(s,u,l) textureLod(s,u,l)
#else
#define FW(x,e) (e)
#define DX(x,e) (e)
#define DY(x,e) (e)
#define TX(s,u,l) textureLod(s,u,l)
#endif
#define BD(x,a,b,e) band(x,a,b,FW(x,e))
#define ZN(d) ((d)*2.-1.)
#define ZF 1.
#define ZC -1.
#define DS(d) (d)
float h21(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float vno(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p){
  float a=.5,s=0.;
  for(int i=0;i<5;i++){
    s+=a*vno(p);
    p=p*2.03+vec2(11.3,5.7);
    a*=.5;
  }
  return s;
}
float fb3(vec2 p){
  return vno(p)*.5+vno(p*2.03+vec2(11.3,5.7))*.3+vno(p*4.1+vec2(3.,17.))*.2;
}
float ign(vec2 p){
  return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));
}
uniform sampler2D uSky;
uniform vec3 uCam;
uniform float uFog,uTime,uGy;
uniform vec4 uEnv,uTp,uTm,uTk,uGh;
float gT=0.,gTu=0.,gTf=0.;
float gHl(vec3 w){
  vec2 d=w.xz-uGh.xy;
  float x=uGh.z*d.x-uGh.w*d.y,z=uGh.w*d.x+uGh.z*d.y;
  return step(.5,dot(uGh.zw,uGh.zw))*step(abs(x),11.8)*step(abs(z),7.3)*step(w.y,uGy+8.44-.2*abs(z));
}
void tun(vec3 w){
  vec2 d=w.xz-uTp.xy;
  float u=dot(d,uTp.zw),v=abs(d.x*uTp.w-d.y*uTp.z);
  gTu=u;
  gTf=step(v,6.7)*smoothstep(-2.,10.,u)*smoothstep(-2.,10.,uTm.x-u);
  gT=gTf*step(w.y,uTm.y+uTm.z*u);
}
vec3 tunL(){
  return vec3(1.,.8,.52)*uTm.w*(.7+.3*cos((gTu-2.)*1.0472));
}
uniform sampler2DShadow uSM0,uSM1;
uniform mat4 uSMat0,uSMat1;
uniform vec4 uSPar,uL[6];
#define SUN uL[0].xyz
#define SUNC uL[1].xyz
#define VEL min(max((vP0.xy/vP0.w-vP1.xy/vP1.w)*.5,-2.),2.)
vec2 skyUV(vec3 d){
  return vec2(atan(d.x,d.z+(d.z<0.?-1e-6:1e-6))*.159155+.5+uEnv.y,sqrt(clamp(d.y,0.,1.)));
}
vec3 sky(vec3 d,float l){
  return textureLod(uSky,skyUV(d),l).rgb;
}
vec3 envR0(vec3 R,float rough);
vec3 envR(vec3 R,float rough){
  vec3 e=envR0(R,rough);
  if(gT>0.)e=mix(e,tunL()*(.05+1.5*smoothstep(.5,.92,R.y)*smoothstep(.75,.3,abs(fract(gTu/6.-.33+R.y*.7)-.5)*2.)),gT);
  return e;
}
vec3 envR0(vec3 R,float rough){
  float l=rough*7.5;
  if(uEnv.x>1.5){
    vec2 p=R.xz/max(R.y,.06);
    float u=dot(p,vec2(-.47,-.88)),v=dot(p,vec2(.88,-.47)),a=smoothstep(2.4,1.6,abs(u)),w=.05+rough*.6;
    vec2 hs=vec2(1.,1.732),hq=vec2(u,v-.07)/.115,ha=mod(hq,hs)-hs*.5,hb=mod(hq-hs*.5,hs)-hs*.5,hg=abs(dot(ha,ha)<dot(hb,hb)?ha:hb);
    float hd=max(dot(hg,hs*.5),hg.x),hw=.07+rough*1.2;
    float hl=length(R.xz)+1e-4,hx=dot(R.xz,vec2(-.47,-.88))/hl,hz=dot(R.xz,vec2(.88,-.47))/hl,tx=12./max(abs(hx),1e-3),tz=(hz>0.?7.1:7.9)/max(abs(hz),1e-3),wt=min(tx,tz),wy=.7+R.y/hl*wt,wx=hx*wt,wz=hz*wt,wr=1./(1.+rough*6.),ww=.05+rough*1.5;
    vec3 wl=vec3(.03,.033,.04)*smoothstep(7.,1.,wy);
    if(tz<tx){
      if(hz>0.)wl+=vec3(2.2,.6,1.6)*smoothstep(ww,0.,abs(wy-.92))*wr;
      else wl+=mix(vec3(.07,.08,.1),vec3(.7,.76,.82),smoothstep(2.5,2.1,abs(wx))*smoothstep(4.4,4.,wy))*smoothstep(5.5,5.,wy);
    }
    else if(hx<0.)wl+=vec3(.3,1.9,2.2)*smoothstep(ww,0.,abs(wy-.92))*wr+vec3(4.,3.85,3.6)*smoothstep(.15+ww,0.,abs(wy-3.55)-1.05)*smoothstep(.2+ww,0.,abs(abs(wz+.2)-3.8)-1.7>0.&&abs(wz+.2)>1.7?min(abs(abs(wz+.2)-3.8)-1.7,9.):0.)/(1.+rough*2.);
    else wl+=vec3(.3,1.9,2.2)*smoothstep(ww,0.,abs(.7+R.y/hl*7.2/hx-2.88))*wr+vec3(.05,.1,.14)*smoothstep(2.6,2.2,wy)*(.6+.4*sin(wz*2.1));
    wl*=step(0.,wy)*smoothstep(.16,.1,rough);
    return mix(vec3(.05,.05,.048),vec3(.03,.032,.036)+a*(vec3(2.2,2.1,1.9)*smoothstep(w,0.,abs(abs(v)-.75)-.03)/(1.+rough*6.)+vec3(.11,.14,.18)*smoothstep(.3,.1,abs(v)))+vec3(3.7,3.9,4.2)*smoothstep(hw,0.,abs(hd-.5))*smoothstep(.66,.58,abs(u))*smoothstep(.56,.5,abs(v-.07))/(1.+rough*6.)+wl*smoothstep(8.,6.5,wy),smoothstep(-.05,.03,R.y));
  }
  vec3 e=sky(nz(vec3(R.x,max(R.y,.015),R.z)),l);
  e=mix(e,vec3(.05,.07,.05)*uL[4].w,.7*uEnv.x*(1.-smoothstep(.0,.2,R.y)));
  return mix(vec3(.09,.095,.105)*uL[4].w,e,smoothstep(-.2-rough*.4,.02,R.y));
}
vec3 fog(vec3 c,vec3 w){
  vec3 v=w-uCam;
  float d=length(v);
  float f=1.-exp(-d*uFog*(1.+uL[3].w*exp(-max(w.y,0.)*.035)));
  f*=1.-.92*gTf*uTk.x;
  vec3 fc=sky(nz(vec3(v.x,.035*d+.001,v.z)),5.5)*uL[4].xyz;
  float s=dot(v,SUN)/max(d,1e-3),s2=max(s,0.);
  s2*=s2;
  fc*=1.+(SUNC-SUNC.g*.8)*((.22*s2+.4*s2*s2*s2-.1*max(-s,0.))*(1.-f*f)*smoothstep(.8,.55,SUN.y));
  return mix(c,fc,f);
}
float fogF(vec3 w){
  float d=length(w-uCam);
  return exp(-d*uFog*2.);
}
vec3 amb(vec3 n){
  vec3 a=mix(uL[3].xyz,uL[2].xyz,n.y*.5+.5);
  if(gT>0.)a=mix(a,tunL()*(.42+.5*n.y+.08*n.y*n.y),gT);
  return a;
}
vec2 sgr(mat4 M,vec3 n){
  mat4 T=transpose(M);
  float l=dot(n,SUN);
  return l<0.?vec2(0.):vec2(dot(n,T[0].xyz),dot(n,T[1].xyz))*length(T[2].xyz)/(dot(T[0].xyz,T[0].xyz)*max(l,.2));
}
float shw(mat4 M,vec3 p,float a,float b){
  vec3 e=p*2.-1.;
  float l=e.z*sqrt((M[0].x*M[0].x+M[1].x*M[1].x+M[2].x*M[2].x)/(M[0].z*M[0].z+M[1].z*M[1].z+M[2].z*M[2].z))*sqrt(max(1.-SUN.y*SUN.y,0.))+e.y*SUN.y;
  return abs(e.z)>.98?0.:smoothstep(b,a,sqrt(e.x*e.x+l*l))*smoothstep(b,a,abs(e.y));
}
float shadow0(vec3 w,vec3 n);
float shadow(vec3 w,vec3 n){
  return gT>.99?0.:shadow0(w,n)*(1.-gT);
}
float shadow0(vec3 w,vec3 n){
  if(uSPar.w<.5)return 1.;
  float an=ign(gl_FragCoord.xy+uEnv.w*vec2(47.,17.))*6.2832,s=0.;
  vec4 p=uSMat0*vec4(w+n*.07,1.);
  float k=shw(uSMat0,p.xyz,.76,.94),t=1.;
  if(k>0.){
    vec2 g=sgr(uSMat0,n);
    for(int i=0;i<6;i++){
      float r=sqrt((float(i)+.5)/6.),a=an+float(i)*2.4;
      vec2 o=vec2(cos(a),sin(a))*r*uSPar.x;
      s+=TX(uSM0,vec3(p.xy+o,p.z-.0006+clamp(dot(o,g),-.004,.004)),0.);
    }
    s/=6.;
    if(k>=1.)return s;
  }
  p=uSMat1*vec4(w+n*.07,1.);
  float j=shw(uSMat1,p.xyz,.8,.97);
  if(j>0.){
    vec2 g=sgr(uSMat1,n);
    for(int i=0;i<5;i++){
      float r=sqrt((float(i)+.5)/5.),a=an+float(i)*2.4;
      vec2 o=vec2(cos(a),sin(a))*r*uSPar.y;
      t+=TX(uSM1,vec3(p.xy+o,p.z-.0002+clamp(dot(o,g),-.01,.01)),0.);
    }
    t=mix(1.,(t-1.)/5.,j);
  }
  return mix(t,s,k);
}
uniform vec3 uFw,uDx,uDy;
vec3 gX,gY;
void ftp(vec3 w,vec3 n){
  vec3 v=w-uCam;
  float z=dot(v,uFw),d=dot(n,v),m=.02*length(v);
  d=d<0.?min(d,-m):max(d,m);
  gX=z*(uDx-v*(dot(n,uDx)/d));
  gY=z*(uDy-v*(dot(n,uDy)/d));
}
vec2 gD(vec3 g){
  return vec2(dot(g,gX),dot(g,gY));
}
float gW(vec2 d){
  return abs(d.x)+abs(d.y);
}
uniform vec4 uLP[8],uLC[8],uLW[8],uMP[4],uMW[4];
uniform vec3 uLD[8];
uniform vec4 uLK,uLH[8],uLR[8],uLS[8],uLQ[8];
float lbr(float dl,float dp,float hp,float hl,float u,vec2 r){
  float q=u*dl/(dl+dp);
  return smoothstep(r.x-.5,r.x+.5,q)*smoothstep(r.y+.5,r.y-.5,q)*smoothstep(0.,.35,dp)*smoothstep(.1,-.15,hp-hl-(.81-hl)*(1.+dp/max(dl,.3)));
}
float lhc(int i,vec3 w){
  vec4 H=uLH[i],A=uLR[i],B=uLS[i],Q=uLQ[i];
  vec3 d=w-uLP[i].xyz;
  float t=dot(d.xz,H.xy),c=H.z>0.?1.-smoothstep(H.z-4.,H.z,t)*smoothstep(0.,-.5-.01*t,d.y-H.w*t):1.;
  if(B.y>B.x){
    vec2 T=vec2(sin(A.x),cos(A.x));
    float u=dot(d.xz,T),v=d.x*T.y-d.z*T.x+A.z-(A.y+Q.x*u)*u*u,hp=d.y+A.w-(B.w+Q.y*u)*u,e=abs(v)-B.z;
    c*=1.-max(v*A.z<0.?lbr(abs(A.z),abs(v),hp,A.w,u,B.xy):0.,B.z>0.&&e>0.?lbr(B.z-sign(v)*A.z,e,hp,A.w,u,B.xy):0.);
  }
  return c;
}
vec3 lsh(vec3 x,float c){
  float m=max(x.r,max(x.g,x.b)),k=.4*c,t=max(m-k,0.);
  return x*((min(m,k)+t/(1.+t/(c-k)))/max(m,1e-5));
}
vec3 lamps(vec3 w,vec3 N,vec3 V,float wr,float e,out vec3 sp,out vec3 rr){
  vec3 df=vec3(0.),Rv=reflect(-V,N);
  sp=df;
  rr=df;
  for(int i=0;i<8;i++){
    if(float(i)>=uLK.x)break;
    vec3 Pc=uLP[i].xyz-w,r=vec3(uLW[i].x,0.,uLW[i].y);
    float s=-dot(Pc,r);
    vec3 L=Pc+r*(sign(s)*clamp(abs(s),uLW[i].z,uLW[i].w));
    float d2=dot(L,L);
    if(uLC[i].w<=0.||d2>14400.)continue;
    L*=inversesqrt(max(d2,1e-4));
    float cs=dot(-L,uLD[i]),a=(.5+.5*d2/(d2+uLW[i].w*uLW[i].w*4.+1e-4))/(1.+d2*.08),cn=smoothstep(uLP[i].w,1.,cs),c0=cn,af=0.;
    if(uLP[i].w>.5)cn=max(cn,.06),a+=af=uLK.y*(.3+.7*smoothstep(.9,.995,cs))*mix(.3,1.,smoothstep(.1,-.02,-L.y))*smoothstep(14400.,4900.,d2)*(1./(1.+d2*.012)+.15/(1.+d2*.001));
    vec3 I=uLC[i].rgb*(uLC[i].w*cn*a*lhc(i,w));
    float nl_=max(mix(dot(N,L),1.,wr),0.);
    df+=I*(nl_-af/max(a,1e-5)*max(nl_-mix(1.,.12,smoothstep(225.,2025.,d2)),0.));
    if(e>0.&&c0>0.&&uLP[i].w>-.99){
      float fd=dot(Rv.zx,vec2(r.x,-r.z)),u=dot(Rv*(dot(Pc.zx,vec2(r.x,-r.z))*fd/(fd*fd+1e-3))-Pc,r);
      sp+=I*(c0/cn*(1.-.5*step(1e-4,uLW[i].w))/(1.+2.*(uLW[i].w-uLW[i].z)))*pow(max(dot(N,nz(nz(Pc+r*(sign(u)*clamp(abs(u),uLW[i].z,uLW[i].w)))+V)),0.),e);
    }
    rr+=I*pow(max(dot(L,V),0.),12.);
  }
  sp=lsh(sp,3.);
  rr=lsh(rr,4.);
  return lsh(df,1.6);
}
float lmf(vec3 Pc,vec4 W,vec3 Rv,vec3 S,vec4 K){
  vec3 r=vec3(W.x,0.,W.y);
  float mi=.5*(W.z-100.+W.w),hw=.5*(W.w-W.z+100.)+.1,o=0.;
  for(int j=0;j<2;j++){
    vec3 Q=Pc+r*(j==0?mi:-mi);
    float q=inversesqrt(dot(Q,Q)+1e-4);
    vec3 D=Q*q-Rv;
    float dl=dot(D,S),ah=.15*q,aw=hw*q,sv=K.x*(D.y>0.?1.6:.7),vP=sv*sv+ah*ah,vL=K.w*K.w+aw*aw,x=.5*(dl*dl/vL+max(dot(D,D)-dl*dl,0.)/vP);
    if(x<9.)o+=sqrt(ah*aw*inversesqrt(vP*vL))*exp(-x);
  }
  return o*(mi<.06?.5:1.);
}
float lmi(vec3 Pc,vec4 W,vec3 Rv,vec3 S,vec4 K,float tl){
  vec3 r=vec3(W.x,0.,W.y);
  float pn=dot(Pc.zx,vec2(r.x,-r.z))-.3,m=abs(dot(Pc,S))-W.w-.2;
  if(pn>=0.||m>0.&&m*m>20.*K.w*K.w*dot(Pc,Pc))return 0.;
  Pc-=vec3(-r.z,0.,r.x)*.3;
  float fd=dot(Rv.zx,vec2(r.x,-r.z)),u=dot(Rv*(pn*fd/(fd*fd+1e-3))-Pc,r);
  vec3 Q=Pc+r*(sign(u)*clamp(abs(u),W.z,W.w));
  float q=inversesqrt(dot(Q,Q)+1e-4),ft=max(Q.y-K.y*length(Q.xz),0.),ff=1.-ft/max(Q.y,.1),fk=mix(ff*ff,1.3-.3*ff,max(K.z,.7*tl))*(1.-.4*clamp((W.w-W.z)*3.33-1.67,0.,1.));
  Q.y-=ft;
  float qd=inversesqrt(dot(Q,Q)+1e-4);
  vec3 D=Q*qd-Rv;
  float dl=dot(D,S)*min(q/qd,1.),ah=.06*q,aw=max(.5*(W.w-W.z),.05)*q,sv=K.x*(D.y>0.?1.6:.7),vP=sv*sv+ah*ah,ts=tl*(.06-.11*pn)*q,vL=K.w*K.w+.0009*q*q+ts*ts,x=.5*(dl*dl/vL+max(dot(D,D)-dl*dl,0.)/vP);
  return x<9.?smoothstep(0.,-.6,pn)*mix(1.,1.5*exp(.3*pn),tl)*fk*sqrt(ah*aw*inversesqrt(vP*(aw*aw+vL)))*exp(-x):0.;
}
vec3 lmir(vec3 w,vec3 N,vec3 V,float sg){
  vec3 o=vec3(0.),Rv=reflect(-V,N);
  float ir=inversesqrt(max(dot(Rv.xz,Rv.xz),1e-4));
  vec3 S=vec3(Rv.z,0.,-Rv.x)*ir;
  vec4 K=vec4(sg,max(Rv.y,0.)*ir,smoothstep(.05,.14,sg),.08*sg);
  for(int i=0;i<8;i++){
    if(float(i)>=uLK.x)break;
    vec3 Pc=uLP[i].xyz-w;
    if(uLC[i].w<=0.||uLP[i].w<-.99||dot(Pc,Pc)>14400.)continue;
    o+=uLC[i].rgb*(uLC[i].w*(uLP[i].w>.5?uLK.z:uLK.w)*lhc(i,w)*lmi(Pc,uLW[i],Rv,S,K,step(uLP[i].w,.5)));
  }
  float mq=uMP[3].w>0.?4.:uMP[2].w>0.?3.:uMP[1].w>0.?2.:uMP[0].w>0.?1.:0.;
  for(int i=0;i<4;i++){
    if(float(i)>=mq)break;
    vec3 Pc=uMP[i].xyz-w;
    if(uMP[i].w<=0.||dot(Pc,Pc)>900.)continue;
    if(uMW[i].z>50.)continue;
    o+=vec3(1.,.07,.035)*(uMP[i].w*uLK.w*lmi(Pc,uMW[i],Rv,S,K,1.));
  }
  return lsh(o,3.);
}
vec3 lmfr(vec3 w,vec3 N,vec3 V,float sg){
  float mq=uMP[3].w>0.?4.:uMP[2].w>0.?3.:uMP[1].w>0.?2.:uMP[0].w>0.?1.:0.,o=0.;
  if(mq<.5)return vec3(0.);
  vec3 Rv=reflect(-V,N);
  float ir=inversesqrt(max(dot(Rv.xz,Rv.xz),1e-4));
  vec3 S=vec3(Rv.z,0.,-Rv.x)*ir;
  vec4 K=vec4(sg,0.,0.,.08*sg);
  for(int i=0;i<4;i++){
    if(float(i)>=mq)break;
    vec3 Pc=uMP[i].xyz-w;
    if(uMP[i].w<=0.||uMW[i].z<50.||dot(Pc,Pc)>900.)continue;
    o+=uMP[i].w*lmf(Pc,uMW[i],Rv,S,K);
  }
  return lsh(vec3(1.,.5,.15)*o,3.);
}
uniform sampler2D uTk0,uTk1;
uniform vec4 uTkO,uTkS;
vec4 trk(vec2 w,float fw,out vec4 gx,out vec4 gz){
  vec2 a=(w-uTkO.xy)*uTkS.x,b=(w-uTkO.zw)*uTkS.y,ea=abs(a-.5),eb=abs(b-.5);
  float l=log2(max(fw,1e-4)/uTkS.z),fa=smoothstep(.5,.45,max(ea.x,ea.y))*smoothstep(4.5,3.,l),fb=smoothstep(.5,.46,max(eb.x,eb.y));
  vec4 c=textureLod(uTk1,b,max(l-2.,0.))*fb;
  gx=vec4(0.);
  gz=vec4(0.);
  if(fa>0.){
    float ll=max(l,0.);
    vec4 t=textureLod(uTk0,a,ll);
    gx=(textureLod(uTk0,a+vec2(uTkS.w,0.),ll)-t)*fa;
    gz=(textureLod(uTk0,a+vec2(0.,uTkS.w),ll)-t)*fa;
    c=mix(c,t,fa);
  }
  return c;
}
in vec3 vW,vN;
in vec4 vR,vP0,vP1;
flat in vec4 vG;
flat in vec3 fN;
layout(location=0)out vec4 oC;
layout(location=1)out vec4 oA;
layout(location=2)out vec4 oV;
uniform vec4 uSh[8],uSz[8],uMo[4],uMl[2];
uniform vec3 uFt[9];
uniform vec2 uRd;
uniform vec3 uFz;
uniform float uRainK,uMr,uSt;
vec2 rings(vec2 wp,float sc,float sd){
  vec2 g=wp*sc,ci=floor(g);
  float h=h21(ci+sd),t=fract(uTime*(.7+.5*h)+h*9.);
  vec2 f=fract(g)-.5-(vec2(h,fract(h*7.7))-.5)*.4;
  float r=length(f),w=t*.42;
  float a=sin((r-w)*46.)*smoothstep(.07,.0,abs(r-w))*(1.-t)*step(.3,h);
  return f/max(r,.01)*a;
}
uniform vec4 uMk[3],uMq,uMw[4];
void mouthz(float s,float lat,float fs,out float me,out float mz,out float mcl){
  me=0.;
  mz=0.;
  mcl=1.;
  if(s>8500.){
    float u=mod(s-9000.,1000.);
    bool t2=s>9999.5;
    vec2 ce=t2?uMk[0].zw:uMk[0].xy;
    mz=max(1.-smoothstep(ce.x+5.,ce.x+13.,u),smoothstep(ce.y-13.,ce.y-5.,u));
    mcl=smoothstep(ce.x-fs,ce.x+fs,u)*(1.-smoothstep(ce.y-fs,ce.y+fs,u));
    if(t2){
      mz=max(mz,smoothstep(uMk[1].x-24.,uMk[1].x-14.,u)*(1.-smoothstep(uMk[1].y+14.,uMk[1].y+24.,u)));
      mcl*=1.-smoothstep(uMk[1].x-fs,uMk[1].x+fs,u)*(1.-smoothstep(uMk[1].y-fs,uMk[1].y+fs,u));
    }
    else if(lat*uMk[1].z>0.)me=max(smoothstep(uMk[2].x-1.5,uMk[2].x+.5,u)*(1.-smoothstep(uMk[2].y-.5,uMk[2].y+1.5,u)),smoothstep(uMk[2].z-1.5,uMk[2].z+.5,u)*(1.-smoothstep(uMk[2].w-.5,uMk[2].w+1.5,u)));
  }
  else if(lat>0.)for(int i=0;i<4;i++)me=max(me,smoothstep(uMl[0][i]-1.5,uMl[0][i]+.5,s)*smoothstep(uMl[1][i]+1.5,uMl[1][i]-.5,s));
}
float band(float x,float a,float b,float w){
  w+=.002;
  return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));
}
float arw(vec2 p){
  return max(step(abs(p.x),.08)*step(abs(p.y+.5),1.3),step(.8,p.y)*step(abs(p.x),.38*(1.9-p.y)/1.1));
}
vec2 gO;
void ftq(vec3 w,vec3 n){
  vec3 v=w-uCam;
  float z=dot(v,uFw),d=dot(n,v),m=1e-4*length(v);
  d=d<0.?min(d,-m):max(d,m);
  vec2 e=z*vec2(dot(n,uDx),dot(n,uDy))/d,o=1.-2.*floor(fract(gl_FragCoord.xy*.5)*2.);
  gO=o;
  gX=(z*uDx-v*e.x)/max(1.+o.x*e.x,.05);
  gY=(z*uDy-v*e.y)/max(1.+o.y*e.y,.05);
}
void main(){
  tun(vW);
  float lat=vR.x,s=vR.y,hw=vR.z,a=abs(lat);
  vec2 wp=vW.xz;
  vec3 Vv=uCam-vW;
  float dist=max(length(Vv),1e-4),lod=smoothstep(70.,8.,dist),lod2=smoothstep(26.,4.,dist);
  vec3 V=Vv/dist;
  bool cross=vR.w>.5;
  ftq(vW,fN);
  vec2 dL=gD(vec3(vG.x,0.,vG.y)),dS=gD(vec3(vG.z,0.,vG.w)),dJx=cross?dS:dL,dJy=cross?dL:dS;
  vec2 dA=abs(lat+gO*dL)-a;
  float fL=gW(dL),fA=gW(dA),fS=gW(dS),fJx=gW(dJx),fJy=gW(dJy);
  float SJ=uRd.x,SB=uRd.y;
  float me,mz,mcl;
  mouthz(s,lat,fS,me,mz,mcl);
  if(cross)me=0.;
  vec2 jP=cross?vec2(s-2000.,lat):vec2(lat,s-SJ),jQ=abs(jP);
  bool jZ=cross||jQ.y<17.;
  vec3 jA=jP.y>0.?vec3(12.18,15.875,6.375):vec3(12.5,17.,7.5);
  float kd=jQ.x>jA.x?9.5-jQ.y:length(jA.xy-jQ)-jA.z;
  float n1=fbm(wp*.045),n2=vno(wp*1.1),n3=vno(wp*9.),n4=vno(wp*37.)*lod,n5=vno(vec2(s*.07,lat*1.3));
  float dq=step(uEnv.z,0.),n6=0.;
  if(dq>0.)n6=vno(vec2(lat*5.,s*.07))*.65+vno(vec2(lat*19.,s*.23))*.35*smoothstep(60.,15.,dist)-.5;
  float br=cross?0.:clamp(vR.w*4.,0.,1.),kb=cross?0.:step(vR.w,-.5),xk=cross?0.:clamp(-vR.w-1.,0.,1.),fl=FW(lat,fL);
  if(jZ)kb=cross&&jQ.x>jA.x?1.:1.-smoothstep(14.5,17.,-jP.y);
  float ag=h21(floor(wp*75.)),ag2=h21(floor(wp*31.+3.));
  vec3 c=mix(vec3(.046,.046,.056),vec3(.125,.123,.138),n2*.45+n3*.3+n4*.3);
  c+=(step(.93,ag)*.025+step(.94,ag2)*.02)*lod2;
  c*=1.-.2*step(ag,.1)*lod2;
  vec2 pg=vec2(s/11.,lat/3.4+floor(s/11.)*.37);
  float ph=h21(floor(pg)+40.);
  vec2 pf=abs(fract(pg)-.5);
  float patch_=step(.78,ph)*step(max(pf.x*1.25,pf.y*1.1),.4+.08*fract(ph*9.))*(1.-br)*(1.-mz)*(1.-me*smoothstep(hw-2.6,hw-1.,a));
  float seam=patch_*smoothstep(.36+.08*fract(ph*9.),.4+.08*fract(ph*9.),max(pf.x*1.25,pf.y*1.1));
  c=mix(c,c*.6+.004,patch_*.7);
  c=mix(c,vec3(.012),seam*.8*lod);
  float crk=0.,crg=smoothstep(.45,.6,vno(wp*.08+5.));
  if(crg*lod>0.){
    crk=smoothstep(.022,.004,abs(vno(wp*.33+n2*.4)-.5))*crg*lod;
    c=mix(c,vec3(.011),crk*.8);
  }
  float tl=floor(lat/3.1),tsg=cross||dist>=90.?0.:smoothstep(.6,.72,vno(vec2(s*.013+tl*3.7,7.)));
  if(tsg>0.){
    float tsn=smoothstep(.035+fl,.012,abs(lat-tl*3.1-1.55-(vno(vec2(s*.11,tl*5.3))-.5)*2.2-(vno(vec2(s*.9,lat))-.5)*.12))*tsg*(1.-br)*(cross?0.:1.)*(1.-mz)*smoothstep(90.,30.,dist);
    c=mix(c,vec3(.009),tsn*.85);
  }
  c*=mix(vec3(1.),vec3(1.01,1.,.965)*clamp(1.02+.42*(c.g/.08-1.)+.2*n6,.6,1.7),dq);
  float mi=floor(s/41.),mhh=h21(vec2(mi,3.));
  vec2 mq=vec2(s-(mi+.25+.5*fract(mhh*7.))*41.,lat-(fract(mhh*13.)-.5)*hw*1.5);
  float mr=length(mq),mw=.006+FW(mr,gW(mq.x*dS+mq.y*dL)/max(mr,1e-4));
  if(kb>.5&&mhh>.4&&mr<1.){
    c=mix(c,c*.62,smoothstep(.62+mw,.62-mw,max(abs(mq.x),abs(mq.y))));
    c=mix(c,vec3(.1,.1,.095)*(.7+.4*n3),smoothstep(.41+mw,.41-mw,mr));
    c=mix(c,vec3(.034,.032,.031)*(.6+.5*step(.5,fract(mq.x*9.))*step(.5,fract(mq.y*9.))*lod2+.3*n4),smoothstep(.31+mw,.31-mw,mr));
    c=mix(c,vec3(.008),smoothstep(.014,.004,abs(mr-.31))*lod);
  }
  c=mix(c,c*.72,br);
  float ej=1e3,jt_,jg=0.,jv=0.;
  jt_=s-1014.0;
  jt_-=50.0*clamp(floor(jt_/50.0+.5),0.,12.0);
  if(abs(jt_)<abs(ej))ej=jt_;
  jt_=s-7004.0;
  jt_-=50.0*clamp(floor(jt_/50.0+.5),0.,6.0);
  if(abs(jt_)<abs(ej))ej=jt_;
  jt_=s-1008.0;
  if(abs(jt_)<abs(ej))ej=jt_;
  jt_=s-1640.0;
  if(abs(jt_)<abs(ej))ej=jt_;
  jt_=s-6956.0;
  if(abs(jt_)<abs(ej))ej=jt_;
  jt_=s-7324.0;
  if(abs(jt_)<abs(ej))ej=jt_;
  if(br>.004){
    float eo_=a-hw,fs=FW(s,fS),dj=abs(ej),ku=smoothstep(.06-fl,.06+fl,eo_)*smoothstep(.3,.7,br),sl=abs(fract(s/4.+.5)-.5)*4.;
    float jd_=ej*(lat<0.?1.:-1.),jw=smoothstep(.5,.15,abs(abs(a-(hw>6.?(a>hw*.5?hw*.72:hw*.27):hw*.5))-.82)),jf=clamp(.17/(fs+.02),0.,1.),fg=abs(ej-.014*(abs(fract(lat*5.)-.5)*4.-1.));
    c*=1.-.3*smoothstep(.9,.1,dj)*(.4+.6*n2);
    c*=1.-.3*smoothstep(2.4,.05,jd_)*step(0.,jd_)*smoothstep(.25,.7,vno(vec2(lat*2.1,(s-ej)*.37))*.65+n2*.45);
    c=mix(c,c*1.18+.006,jw*smoothstep(.45,.1,dj)*.6*jf);
    c=mix(c,mix(vec3(.085,.087,.092),vec3(.27,.275,.29),(.2+.8*jw)*(.5+.5*n3))*(.7+.5*n3),smoothstep(.085+fs,.07,dj)*jf);
    c=mix(c,vec3(.02,.02,.022),smoothstep(.016,.009,length(vec2(dj-.056,(fract(lat/.25)-.5)*.25)))*lod2*.9);
    c=mix(c,vec3(.008),smoothstep(.03+fs,.022,fg)*jf);
    c=mix(c,vec3(.03,.03,.032),smoothstep(.012+fs*.5,.006,fg)*jf*lod2);
    jg=smoothstep(.034+fs,.02,fg)*jf;
    jv=smoothstep(.1+fs,.06,dj)*(.3+.7*smoothstep(.3,.6,n2*.6+n3*.4));
    c*=1.-br*(.4*smoothstep(-.4,.04,eo_)*smoothstep(.35,.7,vno(vec2(s*.37,lat*.9))*.6+n2*.4)+.35*smoothstep(.55+fs,.12,sl)*smoothstep(-.9-.5*n5,.02,eo_))*(1.-ku);
    vec3 kc=vec3(.115,.115,.108)*(.7+.35*n2+.25*n3)*(1.-.25*smoothstep(.45,.75,vno(vec2(s*.21,lat*3.))));
    kc=mix(kc,vec3(.008),smoothstep(.15+fs,.12,sl)*smoothstep(.06,.09,eo_)*smoothstep(.2+fl,.17,eo_)*.92);
    c=mix(c,kc,ku);
  }
  float jx=1.-(cross?smoothstep(18.35,18.45,jQ.x):smoothstep(18.85,18.95,jQ.y)),lc=cross?(a>6.?7.3:4.25):hw>6.?(a>hw*.5?hw*.72:hw*.27):hw*.5;
  float wp_=(cross?1.-jx:1.)*(1.-mz)*smoothstep(.5,.15,abs(abs(a-lc)-.82));
  c*=1.-(.14+.1*dq)*wp_*(1.-uFz.x);
  float oj=smoothstep(70.,16.,cross?jQ.x:jQ.y),oig=smoothstep(.6,.12,abs(a-lc));
  if(oig>0.){
    float oil=(cross?1.-jx:1.)*(1.-mz)*oig*smoothstep(.72-.3*oj,.86-.22*oj,n2*.5+vno(wp*3.1+21.)*.5)*(1.-.5*br);
    c*=1.-.45*oil;
  }
  if(jZ){
    float jb=smoothstep(21.,14.,max(jQ.x,jQ.y)+(n2-.5)*4.),tr=abs(length(jA.xy-jQ)-jA.z-3.4);
    c=mix(c,c*1.13+.004,jb*(.5+.5*n1));
    c*=1.-.22*jb*smoothstep(.55,.2,abs(tr-.85))*step(jQ.x,jA.x+2.)*step(jQ.y,jA.y)*smoothstep(.25,.6,n2*.6+n1*.5);
    vec2 pj=abs(jP-vec2(-1.6,5.2))-vec2(2.1,1.5);
    float pd=max(pj.x,pj.y);
    c=mix(c,c*.58+.003,step(pd,0.));
    c=mix(c,vec3(.012),smoothstep(.07,.02,abs(pd))*lod);
  }
  float jn=cross?.03:.14*smoothstep(60.,10.,abs(s-SJ))+.2*smoothstep(70.,20.,s)+.13*smoothstep(520.,600.,s);
  float eo=(jZ?mix(a-hw,.8-kd,cross?1.:kb):a-hw)-3.*me,ew=.012+(jZ?FW(kd,(jQ.x>jA.x?fJy:gW((jQ.x-jA.x)*sign(jP.x)*dJx+(jQ.y-jA.y)*sign(jP.y)*dJy)/max(length(jA.xy-jQ),1e-4))):fl),et=eo-.22;
  if(eo>-max(ew,1.5)-.5)et=mix(eo+.03+.24*smoothstep(.55,.82,vno(wp*.23+11.))+(n2-.5)*.13+(n3-.5)*.07*lod+(vno(wp*.61+31.)-.6)*.3,eo-.22,kb);
  float shd=smoothstep(-ew,ew,et)*(1.-br),gut=shd*kb;
  shd-=gut;
  float wd=0.;
  if(uEnv.z>0.){
    float wz=fbm(wp*.011+7.)-.5;
    wd=n1+.1*n2-.1*br+jn*.6+.1*smoothstep(hw-1.6,hw,a)*(1.-me)+.07*(n5-.5)+.14*gut+.045*wp_-.05*patch_+wz*.22+(uRainK-.16)*.35+uL[5].x+.16*jg;
  }
  float pud=smoothstep(.6,.66,wd),film=smoothstep(.5,.6,wd+.06*n3),dry=smoothstep(.4,.22,wd+.1*n3);
  float fz=uFz.x,nw=max(max(fz,step(uEnv.z,0.)),gT);
  pud*=1.-nw;
  film*=1.-nw;
  dry=mix(dry,1.,nw);
  float wide=smoothstep(5.,7.,hw)*step(700.,s)*step(s,7910.0),mk=0.;
  vec3 mc=vec3(.62,.62,.6);
  if(!cross){
    float cu=0.+smoothstep(844.0,874.0,s)-smoothstep(992.0,1016.0,s)+smoothstep(1638.0,1662.0,s)-smoothstep(2828.0,2868.0,s)+smoothstep(6780.0,6820.0,s)-smoothstep(6938.0,6962.0,s),yl=BD(a,mix(mix(0.045,0.070,br),0.550,cu),mix(mix(0.145,0.200,br),0.700,cu),fA)*(1.-jx)*mcl;
    float we=BD(a,hw-.5,hw-.36,fL)*wide;
    float ld=BD(abs(a-hw*.5-.2),-1.,.075,gW(abs(a-hw*.5-.2+dA)-abs(a-hw*.5-.2)))*step(fract(s/12.),.28)*wide;
    float ml=1.-me;
    float weg=BD(a,hw-.3,hw-.19,fL)*(1.-wide)*(1.-br)*(1.-jx)*ml*smoothstep(4.7,4.3,hw);
    if(weg>0.)we=max(we,weg*smoothstep(.3,.5,vno(vec2(s*.031,lat*.3))*.6+n1*.4));
    we=max(we,BD(a,hw-.32,hw-.17,fL)*me*step(fract(s*.5),.5)*(1.-wide));
    mk=max(yl,max(we,ld));
    if(yl>we+ld)mc=vec3(.5,.39,.1);
    float zb=BD(abs(fract(lat/1.1)-.5),-1.,.24,fL/1.1)*smoothstep(.45,.55,xk)*step(a,hw-.35)*(1.-.4*wp_);
    if(zb>mk){
      mk=zb;
      mc=vec3(.62,.62,.6);
    }
    zb=max(BD(jQ.y,18.55,18.95,fJy)*step(.1,a)*step(a,hw-.25),arw(vec2(a-lc,23.-jQ.y)))*step(0.,lat*jP.y*uMr);
    if(zb>mk){
      mk=zb;
      mc=vec3(.62,.62,.6);
    }
    float xn=s-2221.5;
    xn-=clamp(floor(xn/310.+.5),0.,2.)*310.;
    zb=BD(abs(xn),6.55,6.95,fS)*step(.75,a)*step(a,hw-.55)*step(0.,lat*xn*uMr);
    if(zb>mk){
      mk=zb;
      mc=vec3(.62,.62,.6);
    }
    float sq=s-abs(uSt),su=sq-68.;
    if(abs(su)<27.&&(hw>5.||uSt!=0.)){
      float gw=FW(s,fS)+.002,cq=BD(abs(su)+(n3-.5)*.03,-1.,.6,fS)*(1.-smoothstep(hw-.4-fl,hw-.4+fl,a));
      vec2 ct=abs(fract((vec2(lat,su)+(vec2(n3,n2)-.5)*.02)/.6-.25)-.5)-.25;
      if(cq>mk){
        mk=cq;
        mc=vec3(.03)+vec3(.59,.59,.57)*(.5-.5*clamp(ct.x/(fl/.6+.004),-1.,1.)*clamp(ct.y/(gw/.6+.004),-1.,1.));
      }
      c=mix(c,vec3(.012),BD(max(abs(abs(su)-2.)/.5,abs(a-hw*.5)/(hw*.38)),.93,1.,(abs(abs(su)-2.)/.5>abs(a-hw*.5)/(hw*.38)?fS/.5:fL/(hw*.38)))*.8);
      float gl=a<3.8?2.3:5.3,gt=((uSt!=0.?uSt>0.:lat*uMr<0.)?67.4-sq:sq-68.6)-(a<3.8?0.:2.5),gf=gt-floor((gt+.5)/8.)*8.+(n3-.5)*.02,gb=step(-.5,gt)*step(gt,23.4)*max(smoothstep(-gw,gw,gf)*(1.-smoothstep(.12-gw,.12+gw,gf))*(1.-smoothstep(1.15-fl,1.15+fl,abs(a-gl))),BD(abs(a-gl)+(n3-.5)*.02,1.03,1.15,fL)*smoothstep(-gw,gw,gf)*(1.-smoothstep(1.3-gw,1.3+gw,gf)));
      if(gb>mk){
        mk=gb;
        mc=vec3(.62,.62,.6);
      }
    }
  }
  else mk=step(18.45,jQ.x)*max(BD(a,2.42,2.58,fL),max(BD(abs(a-6.),-1.,.06,fL)*step(fract(jQ.x/9.),.33),BD(abs(fract((jQ.x+a*1.2)/4.)-.5),-1.,.07,gW(sign(jP.x)*dJx+sign(lat)*1.2*dL)/4.)*step(a,2.3)));
  if(jZ){
    vec2 ap=vec2((jQ.y-lc)*(jQ.y>6.?1.:-1.),23.-jQ.x);
    float ar=cross?max(arw(ap),arw(vec2((ap.y+.9)*1.6,ap.x*1.6-.4))*step(0.,ap.x))*step(jP.x*jP.y*uMr,0.)*step(2.6,jQ.y):0.;
    float jm=max(max(BD(jQ.x,14.,17.2,fJx)*BD(abs(fract(jP.y/1.1)-.5),-1.,.24,fJy/1.1),BD(jQ.y,12.4,15.4,fJy)*BD(abs(fract(jP.x/1.1)-.5),-1.,.24,fJx/1.1)),max(BD(jQ.x,18.05,18.45,fJx)*step(2.58,jQ.y)*step(jP.x*jP.y*uMr,0.),ar))*smoothstep(.62,.72,kd);
    if(jm>mk){
      mk=jm;
      mc=vec3(.62,.62,.6);
    }
  }
  mk*=(.3+.25*dq+(.7-.25*dq)*smoothstep(.2,.55,n3*.55+n2*.5+.25*h21(floor(wp*23.))))*(1.-.8*crk);
  c=mix(c,mc*(.5+.28*dq)*(.8+.3*n4),mk*(mc.b<.2?mix(.6*smoothstep(.25,.6,n2*.6+n3*.5),.9,.8*dq):.92));
  float ein=-et,ek=(1.-kb)*(1.-br)*(1.-jx)*step(0.,ein),ecr=0.;
  if(ek*lod>0.&&ein<1.5)ecr=smoothstep(.03+FW(s,fS),.008,abs(vno(vec2(s*.55+lat*.08,lat*.13+2.))-.5))*smoothstep(.2+1.3*vno(vec2(s*.19,lat*.02+9.)),.05,ein)*ek*lod;
  c=mix(c,vec3(.011),ecr*.8);
  c*=1.-.5*ek*smoothstep(.16,0.,ein)*step(ag2,.4)*lod2;
  float vs_=0.;
  if(shd>0.){
    float fb_=fbm(wp*.11),v47=vno(wp*.47+5.);
    vec3 gr=mix(vec3(.05,.05,.04),vec3(.14,.13,.105),n3*.6+n2*.4)*(.75+.5*n4);
    gr=mix(gr,gr*1.5,step(.85,ag2)*lod2);
    vec2 sg=wp*4.3+n2*1.5;
    float sth=h21(floor(sg)+3.),sr=.12+.22*fract(sth*17.3);
    vec2 sf=fract(sg)-.5-(vec2(sth,fract(sth*7.7))-.5)*.4;
    gr=mix(gr*.72,vec3(.069,.064,.052)*(.6+.5*n2+.33*n3)*(1.-.08*uEnv.z)*(1.-.3*smoothstep(.55,.3,fb_)),smoothstep(.2,.65,eo+(v47-.5)*.5+(n2-.5)*.3))/(1.+.4*dry);
    vs_=smoothstep(.05,.7,eo+(v47-.5)*.5+(n2-.5)*.3)*(1.-kb);
    float la2=vno(wp*.9),la3=vno(wp*5.3)*lod;
    vec3 lv=vec3(.0872,.0815,.0657)*(.46+.4*la2+.26*la3)*(1.-.25*uEnv.z)*(1.-.3*smoothstep(.55,.3,fb_));
    lv=mix(lv,lv*vec3(1.4,1.36,1.3),step(.8,h21(floor(wp*9.+la2*3.)))*lod2*.5);
    gr=mix(gr,lv/(1.+.4*dry),vs_);
    gr=mix(gr,vec3(.2,.19,.17)*(.5+.8*fract(sth*5.3)),step(.55+.3*smoothstep(.1,.7,et)+vs_,sth)*smoothstep(sr,sr*.7,length(sf))*lod);
    sg=wp*3.7+la2*1.5;
    sth=h21(floor(sg)+3.);
    sr=.1+.22*fract(sth*17.3);
    sf=fract(sg)-.5-(vec2(sth,fract(sth*7.7))-.5)*.45;
    gr=mix(gr,vec3(.2,.19,.17)*(.55+.9*fract(sth*5.3))*(1.-.2*uEnv.z)/(1.+.4*dry),step(1.-.4*vs_,sth)*smoothstep(sr,sr*.7,length(sf))*smoothstep(60.,20.,dist));
    gr=mix(gr,vec3(.012,.026,.005)*(.6+.9*n3),smoothstep(.6,.74,vno(wp*1.9+9.)*.75+n3*.25)*smoothstep(.66,.42,eo)*.85);
    c=mix(c,gr,shd);
  }
  if(gut>0.){
    vec3 gc=vec3(.105,.105,.1)*(.68+.35*n2+.2*n3)*(1.-.5*smoothstep(.02+FW(s,fS),.008,abs(fract(s/2.4)-.5)*2.4)*lod)*(1.-.45*smoothstep(.5,.8,eo)*(.4+n2))/(1.+.4*dry);
    gc=mix(gc,vec3(.03,.024,.016),smoothstep(.55,.75,vno(wp*.7+33.))*smoothstep(.35,.7,eo)*.7);
    c=mix(c,gc,gut);
    c=mix(c,vec3(.012),smoothstep(.03,.01,abs(et))*lod*(1.-br)*kb*.8);
    if(cross)c=mix(c,vec3(.014)+.05*step(.5,fract(jQ.x*11.)),step(abs(fract(jQ.x/38.+.03)-.5)*38.,.26)*smoothstep(.27,.3,eo)*smoothstep(.74,.7,eo)*gut);
  }
  vs_*=shd;
  film*=1.-shd*mix(.75,1.,vs_);
  pud*=1.-shd*mix(.5,1.,vs_);
  float md=0.,mrt=0.,mqs=0.;
  vec3 mdc=vec3(0.);
  bool moA=false;
  if(!cross&&lat>0.)for(int i=0;i<4;i++)for(int j=0;j<2;j++){
    float ms=uMo[j][i],t=j==0?s-ms:ms-s;
    if(!(ms<1.||t<-16.||t>26.))moA=true;
  }
  if(moA)for(int i=0;i<4;i++)for(int j=0;j<2;j++){
    float ms=uMo[j][i],t=j==0?s-ms:ms-s;
    if(ms<1.||t<-16.||t>26.)continue;
    float tt=max(t,0.),x=lat-(hw-1.5+.2027*tt+uMo[j+2][i]*tt*tt),dn=smoothstep(3.7,2.3,abs(x))*smoothstep(-16.,1.,t)*(.3+.7*smoothstep(hw-3.2,hw-.3,lat)+.7*smoothstep(hw-.7,hw+.1,lat));
    dn*=1.+.6*smoothstep(.5,.15,abs(abs(x)-.85));
    float cv=smoothstep(-.1,.15,dn-.2-(n2*.45+n3*.35+n4*.2+.1*(1.-lod))*.9)*(i==2?.5:1.);
    if(cv>md){
      md=cv;
      mdc=i==3?vec3(.156,.141,.106):i==2?vec3(.1,.098,.09):vec3(.087,.058,.029);
      mrt=i==2?0.:smoothstep(.5,.15,abs(abs(x)-.85))*smoothstep(-8.,1.,t);
      mqs=i==3?1.:0.;
    }
  }
  if(!cross&&a>hw-2.6)for(int i=0;i<9;i++){
    vec3 ft=uFt[i];
    float cx=s-ft.x-(ft.z<1.5?.7:0.);
    if(ft.z<.5||abs(cx)>5.||lat*ft.y<0.)continue;
    float dn=smoothstep(3.6,1.2,abs(cx)+(n5-.5))*(.75*smoothstep(hw-2.6,hw-.2,a)+.6*smoothstep(hw-.6,hw+.2,a))*(1.+.5*smoothstep(.5,.15,abs(abs(cx)-.85))),cv=smoothstep(-.1,.15,dn-.2-(n2*.45+n3*.35+n4*.2+.1*(1.-lod))*.9);
    if(cv>md){
      md=cv;
      mdc=vec3(.071,.052,.029);
    }
  }
  mdc*=mix(vec3(1.),mix(vec3(.8,1.,1.5),vec3(.71,.755,1.08),mqs),dq)*mix(vec3(1.),vec3(1.,1.06,1.3),min(uEnv.z*1.5,1.))*mix(1.,mix(1.4,.62,min(uEnv.z*1.5,1.)),mrt*.85);
  c=mix(c,mdc*(.4+.4*n2+.25*n3+.15*n4)*(1.-.1*uEnv.z)/(1.+.4*dry),md);
  film*=1.-.97*md;
  pud*=1.-.8*md;
  float sh=1.;
  bool shA=false;
  for(int i=0;i<8;i++){
    vec2 d=wp-uSh[i].xy;
    float rq=length(uSz[i].xy)+2.25;
    if(dot(d,d)<rq*rq)shA=true;
  }
  if(shA)for(int i=0;i<8;i++){
    vec2 d=wp-uSh[i].xy;
    if(abs(d.x)+abs(d.y)>80.)continue;
    vec2 l=vec2(d.x*uSh[i].z-d.y*uSh[i].w,d.x*uSh[i].w+d.y*uSh[i].z);
    vec2 sz=uSz[i].xy;
    vec2 qd=abs(l)-sz;
    float dd=length(max(qd,0.))+min(max(qd.x,qd.y),0.);
    sh*=mix(mix(.16,1.,smoothstep(-.5,.5,dd))*mix(.78,1.,smoothstep(.3,2.2,dd)),1.,uSz[i].w);
  }
  vec4 tkX,tkZ,tkT=trk(wp,max(FW(wp.x,gW(vec2(gX.x,gY.x))),FW(wp.y,gW(vec2(gX.z,gY.z)))),tkX,tkZ);
  float tk0=pud,tkw=smoothstep(.2,.55,tkT.x),tkm=smoothstep(.03,.2,tkT.x)*smoothstep(.55,.25,tkT.x)*pud,tkf=smoothstep(.2,.6,tkT.y)*(1.-fz);
  pud*=1.-.95*tkw;
  film*=1.-.45*max(tkw*tk0,tkf);
  dry=max(dry,.45*tkf*(1.-tk0));
  float lsh=shadow(vW,nz(vN)),sn=0.,pk=0.,bi=0.,cl=0.,t6=0.;
  if(uL[5].y>0.){
    float li=cross?(a>6.?2.:1.):hw>6.&&a>hw*.5?2.:1.,ln=lat<0.?-li-6.:li,jz=smoothstep(70.,12.,abs(cross?s-2000.:s-SJ));
    float m1=mix(vno(vec2(s*.019+ln*13.7,ln*7.3)),.5,mz),u=a-lc-(m1-.5)*.7,tid=ln*3.+(u<0.?-1.:1.);
    float m2=mix(vno(vec2(s*.043+tid*3.1,tid*11.7)),.5,mz),m3=mix(vno(vec2(s*.0125+tid*5.3,tid*3.3+40.)),.5,mz),e1=mix(vno(vec2(s*.23+tid,lat*1.9)),.5,mz);
    float pr=max(mz,smoothstep(.2,.42,m3+.3*jz+.7-.7*uL[5].y-(cross?.12:0.)-1.+smoothstep(0.,.6,abs(hw-6.))));
    float d=abs(abs(u)-.82-(m2-.5)*.36)-mix(.14,.4,m3)-.18*(n5-.5)-.25*jz+(1.-pr)*.7+(e1-.5)*.5+(n2-.5)*.22*smoothstep(160.,50.,dist)+(n3-.5)*.09*lod+(shd+gut)*2.;
    d=mix(d,(n1-.47)*2.5+(n2-.5)*.5,jx*.6);
    if(!cross&&s<8500.&&lat>2.)for(int i=0;i<4;i++){
      float t=(i&1)==0?s-uMl[0][i]-12.5:uMl[1][i]-12.5-s;
      if(t<-16.||t>28.)continue;
      float tt=max(t,0.),x=lat-(hw-1.5+.2027*tt+uMq[i]*tt*tt+min(t,0.)*.2027);
      d=min(d,mix(d,abs(abs(abs(x)-2.05)-.82)-.27-.18*(n5-.5)+(n2-.5)*.22*smoothstep(160.,50.,dist)+(n3-.5)*.09*lod+(1.-pr)*.7,smoothstep(2.3,2.9,lat)*smoothstep(-16.,-13.,t)));
    }
    if(!cross&&s<8500.&&lat>2.)for(int i=0;i<4;i++)for(int j=0;j<2;j++){
      float ms=uMo[j][i],t=j==0?s-ms:ms-s;
      if(i==2||ms<1.||t<-12.||t>26.)continue;
      float tt=max(t,0.),x=lat-(hw-1.5+.2027*t+uMo[j+2][i]*tt*tt);
      d=min(d,mix(d,abs(abs(x)-.85)-.22-.18*(n5-.5)+(n2-.5)*.22*smoothstep(160.,50.,dist)+(n3-.5)*.09*lod,smoothstep(2.3,2.9,lat)*smoothstep(-12.,-9.,t)));
    }
    if(s>8500.&&s<9999.5&&lat*uMk[1].z>2.)for(int i=0;i<2;i++){
      float u1=s-9000.,t=u1-uMw[i*2].x;
      if(t<-3.||u1>uMw[i*2].y+3.)continue;
      vec4 k=uMw[i*2+1];
      float x=a-(k.x+t*(k.y+t*(k.z+t*k.w)));
      d=min(d,mix(d,abs(abs(abs(x)-2.05)-.82)-.27-.18*(n5-.5)+(n2-.5)*.22*smoothstep(160.,50.,dist)+(n3-.5)*.09*lod+(1.-pr)*.7,smoothstep(2.3,2.9,a)*smoothstep(-3.,0.,t)*smoothstep(uMw[i*2].y+3.,uMw[i*2].y,u1)));
    }
    float sw=.06+FW(lat,fL)*1.5,q=min(uL[5].y*2.,1.);
    sn=q*smoothstep(-sw,sw,d)*(1.-gT);
    pk=q*smoothstep(.05,.28+sw,d)*(1.-gT);
    cl=smoothstep(.4,1.1,d);
    sn*=1.-.65*jv;
    pk*=1.-.65*jv;
    bi=(1.-sn)*fz*smoothstep(0.,.1,vno(wp*.21+50.)*.7+n2*.3-.86+uFz.y*(.22+.14*(1.-lsh)+.16*br));
    t6=(vno(vec2(s*.9,lat*16.))-.5)*lod2*pk*(1.-.6*cl);
  }
  float tkp=smoothstep(.25,.6,tkT.z)*sn,tkl=smoothstep(.08,.4,tkT.w)*sn*(1.-tkp),tks=clamp((tkT.w-.4)*2.8,0.,1.)*(1.-sn)*(1.-shd),tkd=1.+.05*sin(s*37.7+lat*15.7)*lod2;
  vec3 N=nz(vN);
  float rgh=(1.-pud)*(1.-.4*br)*(1.-bi);
  vec2 mic=vec2(n4-.5*lod+(ag-.5)*lod2*.25,vno(wp*37.+7.)*lod-.5*lod+(h21(floor(wp*75.)+9.)-.5)*lod2*.25);
  vec2 np=mic*smoothstep(34.,7.,dist)*(.01+.08*rgh*(1.-.85*film))+vec2(n3-.5,vno(wp*9.+31.)-.5)*.035*rgh*smoothstep(110.,22.,dist)+vec2(vno(wp*.6)-.5,vno(wp*.6+9.)-.5)*.02;
  float rn=uRainK*(.25+.75*pud)*lod2;
  if(rn>.01)np+=(rings(wp,1.3,0.)+rings(wp+3.7,2.1,5.)*.7+rings(wp+9.1,3.3,11.)*.5*lod2)*.11*rn;
  vec2 tkc=vec2(0.);
  if(tkw*tk0>0.)tkc=tkw*tk0*(vec2(vno(wp*21.+uTime*3.),vno(wp*21.+5.-uTime*3.))-.5)*.12;
  np+=vec2(tkX.x,tkZ.x)*.45*tk0+tkc+vec2(tkX.z,tkZ.z)*1.1*sn+t6*.1;
  N=nz(N+vec3(np.x,0.,np.y));
  float ndl=max(dot(N,SUN),0.);
  c*=mix(1.,.66,max(film,.55*(1.-dry)*(1.-vs_)))*(1.+.4*dry);
  float sdw=lsh*sh,ndd=ndl+dq*2.*ndl*(1.-ndl)*(1.-ndl);
  vec3 sgd=vec3(0.);
  if(dq>0.){
    vec3 Hd=nz(SUN+V);
    float vh=1.-clamp(dot(V,Hd),0.,1.),v2=vh*vh;
    sgd=SUNC*(sdw*(1.-shd)*(.02+.98*v2*v2*vh)*pow(max(dot(N,Hd),0.),10.)*(.55+.6*wp_+.9*n6+.5*(n3-.5))*2.4);
  }
  vec3 lit=amb(N)*mix(vec3(.66+.34*lsh),mix(vec3(.36,.4,.5),vec3(.95,.9,.8),lsh),dq)*sh+SUNC*ndd*sdw;
  float nv=clamp(dot(N,V),0.,1.),F=.022+.978*pow(1.-nv,5.);
  float kk=mix(mix(.07,.6,film),1.,pud)*mix(1.,.3,dry),rough=mix(mix(.74,.28,film),.012,pud)+.12*shd;
  vec3 c0=c;
  if(uL[5].y>0.){
    c=mix(c,vec3(.25,.26,.285),fz*(.12+.3*smoothstep(.3,.7,n1*.55+n2*.45)));
    c=mix(c,c*.5,bi);
    c=mix(c,vec3(.3,.31,.335)*(.85+.3*n2),sn);
    c=mix(c,mix(vec3(.4,.41,.435),vec3(.56,.6,.66),cl)*(.88+.24*n4+.3*t6),pk);
    kk=mix(mix(mix(kk,.5,bi),.06,sn),.012,pk);
    rough=mix(mix(mix(rough+.14*fz,.1,bi),.62,sn),.85,pk);
  }
  c=mix(c,vec3(.34,.36,.38),tkm*.4);
  c=mix(c,c*.17,tks*(.7+.3*n3));
  rough=mix(rough,.5,tks*.5);
  if(sn>0.){
    float tkv=mix(mix(.9,.7,pk),1.,clamp((tkT.w-.4)*2.8,0.,1.));
    c=mix(c,mix(vec3(.44,.48,.56)*tkd*(.9+.2*n4),c0*(.56+.12*n2),tkv),tkp);
    c=mix(c,vec3(.62,.66,.72)*(.9+.2*n3),tkl*.7);
    kk=mix(kk,mix(.12,.03,pk*(1.-tkv)),tkp);
    rough=mix(rough,mix(.5,.7,pk*(1.-tkv)),tkp);
  }
  if(uFz.z>0.){
    vec2 wq=vec2(dot(wp,vec2(.914,.406))-uTime*12.,dot(wp,vec2(-.406,.914)));
    float dn=smoothstep(.5,.78,vno(wq*vec2(.07,.8))*.65+vno(wq*vec2(.21,2.1)+7.)*.35+.3*vno(wq*vec2(.011,.05)+3.)-.12)*uFz.z*(1.-gT);
    c=mix(c,vec3(.6,.64,.7)*(.92+.16*n3),dn*.8);
    rough=mix(rough,.7,dn);
    kk*=1.-dn;
  }
  float bk=min(uLK.y,1.);
  vec3 ls,rr,lp=lamps(vW,N,V,.16*bk,0.,ls,rr);
  float dw=(1.-film)*(1.-pud)*(1.-sn)*min(uEnv.z*2.,1.)*mix(.7,1.,smoothstep(.1,.62,wd));
  float pq_=pud*(1.-sn)*(1.-bi),lr=rough+.19*pq_,lk=kk*(1.-.4*pq_);
  ls=lmir(vW,N,V,.04+.5*(lr-.46*dw))*((lk+.4*dw)*(1.-.85*bi)*(.12+F)+.04*sn)*(1.-.92*gT)+lmfr(vW,N,V,.04+.5*rough)*(kk*(1.-.85*bi)*(.12+F)*(1.-.92*gT));
  float gs=dist<14.?60.:dist<40.?24.:9.;
  float glint=step(.9972,h21(floor(wp*gs)+floor(V.xz*9.)))*smoothstep(150.,30.,dist)*(1.-pud)*(.4+.6*film+1.4*pk*lod)*.12;
  vec3 col=c*(lit+lp)*(1.-F*kk)+max(sgd,0.)+ls+mc*mk*rr*bk*(.35-.35*sn)+glint*sky(vec3(.01,1.,0.),6.)*(2.5+5.*F);
  float ff=fogF(vW);
  oC=vec4(fin(fog(col,vW)),min(max(F*kk*ff*mix(.6,1.,sh),0.),1.));
  oA=vec4(N*.5+.5,0.);
  oV=vec4(VEL,rough,0.);
  #if OD==2
  if(gE>=0.)oC.rgb=gE>.1?vec3(12.*gE,0.,0.):oC.rgb*vec3(.3,1.,.3);
  #endif
}
