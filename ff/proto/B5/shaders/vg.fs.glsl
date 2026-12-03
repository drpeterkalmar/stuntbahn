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
uniform sampler2D uLeaf;
float leafA(vec2 uv,vec3 w,float d,out vec3 tx){
  float t=floor(uv.x),vs=floor(uv.y);
  vec2 q=vec2(fract(uv.x),uv.y-vs);
  vec4 x=texture(uLeaf,vec2((q.x+mod(t,4.))*.25,q.y));
  tx=x.rgb;
  if(t<.5){
    vec2 g=q*7.*clamp((1.+vs)*45./d,1.,1.+vs)+floor(w.xz*.37);
    float n=vno(g*1.9)*.55+vno(g*5.3)*.45,e=1.-smoothstep(.55,1.,length(q-.5)*2.);
    tx=vec3(.5+.6*vno(g*3.1));
    return(n*e+.25*e*smoothstep(40.,160.,d))-.37+.5;
  }
  return x.a-(t>3.5?mix(.5,.13,smoothstep(8.,55.,d)):mix(.5,.22,smoothstep(25.,200.,d)))+.5;
}
in vec3 vW,vN,vC;
in vec2 vU;
in vec4 vP0,vP1;
layout(location=0)out vec4 oC;
layout(location=1)out vec4 oA;
layout(location=2)out vec4 oV;
void main(){
  vec3 Vv=uCam-vW;
  float d=max(length(Vv),1e-4);
  vec3 V=Vv/d,tx;
  float al_=leafA(vU,vW,d,tx);
  if(al_<.5+(ign(gl_FragCoord.xy+uEnv.w*vec2(31.,13.))-.5)*.16*uSPar.z)discard;
  vec3 N=nz(vN);
  vec3 al=pow(max(vC,0.)*vec3(1.,1.06,.92),vec3(2.2))*(.5+.8*tx)*2.;
  al=lsh(al,mix(.35,1.1,smoothstep(.1,.6,uL[4].w)));
  vec3 lf=al;
  float sh=shadow(vW+SUN*.25,N),wrap=max(dot(N,SUN)*.6+.4,0.);
  float back=pow(max(dot(-V,SUN),0.),2.);
  vec3 c=al*(amb(N)*(.42+.58*sh)*.6+SUNC*wrap*sh*.58)+al*vec3(1.3,1.4,.5)*sh*(.03+.3*back)*uL[4].w+lf*SUNC*vec3(.9,1.1,.35)*((1.-sh)*(.3+.45*back)*max(uL[5].w*1.5-.5,0.));
  if(uLK.x>0.){
    vec3 sp,rr;
    c+=lsh(al*lamps(vW,N,V,.6,8.,sp,rr),.22);
  }
  vec3 R=reflect(-V,N);
  float F=pow(1.-clamp(dot(N,V),0.,1.),4.);
  c+=sky(vec3(R.x,abs(R.y),R.z),4.)*(.012+.04*F)*sh*step(.6,tx.r);
  c=mix(c,lsh(c,1.),smoothstep(.14,.4,max(lf.r,max(lf.g,lf.b))));
  oC=vec4(fin(fog(c,vW)),0.);
  oA=vec4(N*.5+.5,0.);
  oV=vec4(VEL,1.,0.);
}
