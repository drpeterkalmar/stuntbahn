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
vec2 rings(vec2 wp,float sc,float sd){
  vec2 g=wp*sc,ci=floor(g);
  float h=h21(ci+sd),t=fract(uTime*(.7+.5*h)+h*9.);
  vec2 f=fract(g)-.5-(vec2(h,fract(h*7.7))-.5)*.4;
  float r=length(f),w=t*.42;
  float a=sin((r-w)*46.)*smoothstep(.07,.0,abs(r-w))*(1.-t)*step(.3,h);
  return f/max(r,.01)*a;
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
uniform vec4 uCs[5];
float cBd(float a,float b,float x,float w){
  return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));
}
vec3 cLv(vec3 al,vec3 L,vec3 nl,vec2 q,vec2 dx,vec2 dy,vec2 dz,vec2 qx,vec2 qy){
  int t=int(uCs[1].a+.5),rt=int(uCs[4].a+.5);
  if(t+rt<1)return al;
  float ax=abs(L.x),y=L.y,sd=smoothstep(.45,.75,abs(nl.x)),m=0.,w=FW(ax,gW(dx))+1e-4,v=FW(y,gW(dy))+1e-4,bl=uCs[3].x,zr=uCs[3].y,zf=uCs[3].z;
  if(t==1)m=sd*max(cBd(.33,.45,y,v),cBd(.475,.49,y,v));
  else if(t==2){
    float sz=sin(L.z*36.96),sy=sin(y*36.96),s=sz*sy,e=FW(s,gW(36.96*(cos(L.z*36.96)*sy*dz+sz*cos(y*36.96)*dy)))+1e-4;
    m=sd*smoothstep(-e,e,s)*(1.-smoothstep(zr+.7,zr+2.1,L.z+(y-.5)*.9))*step(.26,y)*(1.-smoothstep(bl-.03,bl,y));
  }
  else if(t==3)m=.97*(1.-smoothstep(zr+.25,zf-1.,L.z+(y-.6)*.5));
  else if(t==4){
    vec2 pa=q*3.7+y*2.,pb=q*8.3+11.;
    float a=vno(pa),b=vno(pb);
    vec2 ga=(vec2(vno(pa+vec2(.01,0.)),vno(pa+vec2(0.,.01)))-a)*100.,gb=(vec2(vno(pb+vec2(.01,0.)),vno(pb+vec2(0.,.01)))-b)*100.;
    float e=FW(a,gW(ga.x*(3.7*qx+2.*dy)+ga.y*(3.7*qy+2.*dy)))+1e-4,f=FW(b,gW(8.3*(gb.x*qx+gb.y*qy)))+1e-4;
    al*=1.-.5*smoothstep(.56-f,.56+f,b);
    m=smoothstep(.52-e,.52+e,a);
  }
  else if(t==5){
    vec2 c=vec2(L.z-(zr+zf)*.5-.12,y-bl*.7);
    float r=length(c),e=FW(r,gW((c.x*dz+c.y*dy)/max(r,1e-4)))+1e-4;
    m=sd*(1.-smoothstep(.25-e,.25+e,r));
    al=mix(al,vec3(.02),sd*cBd(.25,.275,r,e));
  }
  al=mix(al,uCs[1].rgb,m);
  if(rt<1)return al;
  m=rt==1?cBd(.07,.2,ax,w):rt==2?max(1.-smoothstep(.16-w,.16+w,ax),cBd(.195,.215,ax,w)):smoothstep(bl-v,bl+v,y);
  return mix(al,uCs[4].rgb,m);
}
vec3 cHd(){
  return 1.+uCs[2].rgb/vec3(1.,.95,.86);
}
float cTl(){
  float t=uCs[2].a;
  return t<.5?1.:t<1.5?.62:.45;
}
float cTr(){
  float t=uCs[2].a;
  return t<.5?.5:t<1.5?.2:.86;
}
vec3 cTe(vec3 e,float k){
  return uCs[2].a<1.5?e:e+e.r*k*vec3(1.6,2.6,2.6);
}
float cTw(float g,float lz){
  return step(g,.1)*(1.-lz);
}
in vec3 vW,vN,vC,vL,vM,vNl;
flat in vec3 fW;
flat in vec2 fM;
in vec4 vP0,vP1;
layout(location=0)out vec4 oC;
layout(location=1)out vec4 oA;
layout(location=2)out vec4 oV;
uniform float uBrake,uMask,uLoc,uGlass,uRainK,uHl;
uniform sampler2D uAtlas;
uniform mat4 uM;
vec3 beads(vec2 q,float steep){
  vec2 g=q*30.;
  vec2 ci=floor(g);
  float h=h21(ci);
  vec2 f=fract(g)-.5-(vec2(h,fract(h*7.3))-.5)*.5;
  float r=.1+.2*fract(h*13.7);
  float m=step(.5,h)*smoothstep(r,r*.55,length(f));
  vec2 n=f/r;
  vec2 g2=q*vec2(70.,9.);
  g2.y+=uTime*(.35+1.2*h21(vec2(floor(g2.x),3.)))*steep;
  vec2 c2=floor(g2);
  float h2=h21(c2);
  vec2 f2=fract(g2)-.5;
  f2.x-=(h2-.5)*.4;
  float m2=step(.82,h2)*steep*smoothstep(.3,.12,abs(f2.x))*smoothstep(.5,.1,abs(f2.y));
  if(m2>m){
    m=m2;
    n=vec2(f2.x/.3,f2.y*.5);
  }
  g=q*85.;
  ci=floor(g);
  h=h21(ci+7.);
  f=fract(g)-.5-(vec2(h,fract(h*5.1))-.5)*.5;
  float m3=step(.6,h)*smoothstep(.28,.14,length(f));
  if(m3>m){
    m=m3;
    n=f/.3;
  }
  return vec3(n*m,m)*uEnv.z;
}
void mS(vec3 n,float h,out vec2 a,out vec2 b){
  vec3 D=vW-fW,E=cross(D,n);
  vec2 d=vM.yz-fM;
  float i=1./max(dot(D,D),1e-9);
  a=gD((d.x*D+h*d.y*E)*i);
  b=gD((d.y*D-h*d.x*E)*i);
}
void mA(vec3 n,out vec2 a,out vec2 b){
  vec3 U=uLoc>.5?nz(uM[1].xyz):vec3(0,1,0);
  if(abs(dot(n,U))>.95){
    mS(n,1.,a,b);
    return;
  }
  vec3 D=vW-fW,t=nz(cross(U,n)),c=cross(n,t);
  vec2 d=vM.yz-fM;
  float x=dot(D,t),y=dot(D,c),l=length(D),z=max(.002*l,2e-4),s=length(d)/max(l,1e-5);
  a=gD(t)*(abs(x)>z?d.x/x:s);
  b=gD(c)*(abs(y)>z?d.y/y:s);
}
vec3 atl(vec2 uv,vec2 a,vec2 b){
  vec2 sz=vec2(textureSize(uAtlas,0)),px=vec2(a.x,b.x),py=vec2(a.y,b.y),p=px*sz,q=py*sz;
  float lx=dot(p,p),ly=dot(q,q),M=max(lx,ly),N=min(sqrt(M/max(min(lx,ly),1e-12)),8.),l=.5*log2(max(M,1e-12))-log2(N);
  vec2 j=(lx>ly?px:py)*(1.-1./N)*.25;
  return(textureLod(uAtlas,uv-1.5*j,l).rgb+textureLod(uAtlas,uv-.5*j,l).rgb+textureLod(uAtlas,uv+.5*j,l).rgb+textureLod(uAtlas,uv+1.5*j,l).rgb)*.25;
}
float fhb(float a,float k,float c){
  float u=a/13.+k*.37,v=a/21.+k*1.7,f=abs(fract(u)*2.-1.),g=abs(fract(v)*2.-1.),p=h21(vec2(floor(u),k)),q=h21(vec2(floor(v),k+9.));
  return max(mix(9.*(1.-f*f),15.*(1.-f)*(1.-.4*f),c*step(.3,p))*p,mix(11.*(1.-g*g),18.*(1.-g)*(1.-.4*g),c*step(.5,q))*(.3+.7*q));
}
vec4 fhc(vec2 p){
  vec2 g=floor(p-.5),q=vec2(0.),id=g;
  float bd=9.;
  for(int i=0;i<4;i++){
    vec2 c=g+vec2(i&1,i>>1),o=p-c-.5-(vec2(h21(c),h21(c+7.3))-.5)*.8;
    float d=dot(o,o);
    if(d<bd){
      bd=d;
      q=o;
      id=c;
    }
  }
  return vec4(q,bd,h21(id+3.1));
}
float FT=0.;
float fhs(vec4 w,float d){
  float l=clamp(.5+w.y*1.1+d*w.x,0.,1.);
  return mix(.45,.62+.75*l*l,1.-smoothstep(.16,.42,w.z)*(.5+.5*w.w))*(.8+.4*w.w);
}
float fsn(vec4 w){
  return smoothstep(-.28,.22,.3+.25*w.w-2.1*abs(w.x)-w.y)*smoothstep(-.7,-.3,w.y)*smoothstep(.12,.3,w.w)*(.7+.3*w.w);
}
void main(){
  tun(vW);
  vec3 N=nz(vN),V=nz(uCam-vW);
  float fs=1.;
  if(dot(N,V)<0.){
    N=-N;
    fs=-1.;
  }
  int m=int(vM.x+.5);
  vec3 al=pow(max(vC,0.),vec3(2.2)),p=mix(vW,vL,uLoc),nl=nz(vNl),an=abs(nl);
  vec2 q;
  vec3 ax,ay;
  if(an.y>.6){
    q=p.xz;
    ax=vec3(1,0,0);
    ay=vec3(0,0,1);
  }
  else if(an.x>an.z){
    q=p.zy;
    ax=vec3(0,0,1);
    ay=vec3(0,1,0);
  }
  else{
    q=p.xy;
    ax=vec3(1,0,0);
    ay=vec3(0,1,0);
  }
  float dist=length(vW-uCam),lod=smoothstep(110.,12.,dist),lod2=smoothstep(14.,4.,dist);
  float rough=.8,F0=.04,k=0.,metal=0.,cls=uMask,ssr=0.,aoK=1.,fk=1.,wr=.12,pwk=1.,rk=0.,up=smoothstep(.1,.8,nl.y*fs),wet=uEnv.z*(.35+.65*up)*(1.-gT);
  ftp(vW,N);
  vec2 dQx=gD(uLoc>.5?mat3(uM)*ax:ax),dQy=gD(uLoc>.5?mat3(uM)*ay:ay),ma,mb;
  float n1=vno(q*1.3),n2=vno(q*6.),n3=vno(q*29.)*lod,sgl=0.,tkr=0.,qw=max(FW(q.x,gW(dQx)),FW(q.y,gW(dQy)));
  vec3 em=vec3(0.);
  vec2 bp=vec2(0.);
  float lz=0.,ll=0.;
  vec4 tkX=vec4(0.),tkZ=tkX,tkT=tkX;
  vec3 tka=al;
  float tkg=0.;
  bool tkG=uLoc<.5&&an.y>.6&&fs>0.&&(m==9||m==11||(m>16&&m<20)||(m==10&&uL[0].w>0.));
  if(tkG)tkT=trk(vW.xz,qw,tkX,tkZ);
  if(m==0){
    al*=mix(.8+.3*n1+.14*n3,.94+.08*n1,uLoc);
    float st=vno(vec2(q.x*5.,q.y*.5));
    al*=1.-.22*smoothstep(.5,.9,st)*(1.-up);
    rough=.72-.3*wet;
    al*=1.-.28*wet;
    bp=(vec2(n3,vno(q*29.+9.)*lod)-.5*lod)*.25;
    if(uLoc<.5){
      if(abs(vM.z-.5)<.01)rk=.9;
      else if(max(vC.r,vC.g)>.6&&vC.b<.12)rk=.8;
    }
  }
  else if(m==1){
    {
      mat3 cR=mat3(uM);
      al=cLv(al,vL,nl,q,gD(cR[0]),gD(cR[1]),gD(cR[2]),dQx,dQy);
    }
    float dz=uLoc*smoothstep(.7,.1,vL.y)*(.3+.7*vno(vL.zy*vec2(2.5,8.)+vL.x*3.))+.25*uLoc*smoothstep(.45,.2,vL.y);
    dz=clamp(dz*.9,0.,1.);
    float fl=step(.975,h21(floor(q*900.)))*smoothstep(7.,3.,dist)*smoothstep(1.,.5,qw*(uSPar.z>.5?270.:900.));
    al*=1.+.1*fl;
    al=mix(al,lsh(al,mix(.3,.55,smoothstep(.1,.6,uL[4].w))),smoothstep(.1,.5,min(al.r,min(al.g,al.b))));
    al=mix(al,vec3(.1,.094,.082),dz*.6);
    vec3 b=beads(q,1.-up)*lod2*(1.-.6*dz)*step(uEnv.x,1.5);
    bp=b.xy*.34;
    al*=1.-.1*b.z*smoothstep(.3,.9,length(b.xy));
    rough=mix(.035,.5,dz)+.1*b.z;
    F0=.05;
    ssr=1.;
    aoK=.6+.4*smoothstep(.08,.7,mix(1.,vL.y,uLoc));
    em=vec3(fl*(1.-dz)*.12);
  }
  else if(m==2){
    if(uMask>.5){
      float lr=step(al.g*3.,al.r),lh=step(.3,al.g)*uHl;
      lz=max(lr,lh);
      ll=lr*min(1.,uHl+uBrake);
      em=(vec3(1.,.03,.012)*lr*cTl()*(.22*uHl+(.4+.5/max(uL[1].w,.6))*uBrake)*max(1.,.533*(uL[2].r+uL[2].g+uL[2].b)/uL[1].w)+cHd()*vec3(1.,.95,.86)*lh*1.1)*uL[1].w*mix(1.,.72+.38*sin(vL.y*300.)*sin(vL.x*300.),smoothstep(9.,3.,dist));
    }
    al=vec3(.012,.014,.017)+al*.12;
    rough=.02;
    F0=.13;
    vec3 b=beads(q,1.-up)*lod2*step(uEnv.x,1.5);
    bp=b.xy*.22;
  }
  else if(m==4){
    metal=.6;
    F0=mix(.22,.42,uLoc);
    al=pow(max(vC,0.),vec3(mix(2.1,1.2,uLoc)))*(.82+.3*n1);
    rough=.16+.22*n2;
    vec3 b=beads(q,1.-up)*lod2*.6;
    bp=b.xy+(vec2(n3,vno(q*29.+9.)*lod)-.5*lod)*.12;
  }
  else if(m==6||m==7){
    mA(N,ma,mb);
    #if OD==1
    vec3 t=texture(uAtlas,vM.yz).rgb;
    #else
    vec3 t=atl(vM.yz,ma,mb);
    #endif
    #if OD==2
    fwe(fwidth(vM.yz),vec2(gW(ma),gW(mb)));
    #endif
    t=pow(t,vec3(2.2));
    al=t;
    if(vC.r>1.5)em=t*1.5*uL[1].w;
    if(m==7){
      float st=vno(vec2(q.x*4.,q.y*.35)+3.);
      al*=1.-.3*smoothstep(.55,.9,st);
      al=mix(al,vec3(.25,.24,.22),.12*n1);
      rough=.45;
    }
    else{
      rough=.3;
      vec3 b=beads(q,1.)*lod2;
      bp=b.xy*.7;
      al*=.9+.1*n2;
    }
    F0=.05;
    rk=1.;
  }
  else if(m==8){
    vec2 w=vW.xz,g;
    float t=uTime,dp=vC.r*16.-7.,f1=smoothstep(2500.,300.,dist),f2=smoothstep(420.,50.,dist),f3=smoothstep(70.,12.,dist),ic=uL[0].w,gu=.5+vno(w*.008+t*.012);
    vec2 a=w*.055+vec2(t*.045,t*.02)+vno(w*.013+3.)*1.7;
    float h0=vno(a);
    g=vec2(vno(a+vec2(.25,0.))-h0,vno(a+vec2(0.,.25))-h0)*1.1*f1;
    g+=(vec2(vno(w*.31+vec2(t*.2,t*.07)),vno(w*.31+vec2(7.-t*.06,3.+t*.19)))+vec2(vno(w.yx*.47+vec2(t*.13,-t*.22)+11.),vno(w.yx*.47+vec2(5.-t*.21,-t*.1)))-1.)*.055*f2*gu;
    if(f3>0.)g+=(vec2(vno(w*1.9+vec2(-t*.55,t*.3)),vno(w*1.9+vec2(4.+t*.4,9.-t*.5)))-.5)*.04*f3*gu;
    float rn=uRainK*smoothstep(90.,15.,dist);
    if(rn>.01)g+=(rings(w,.55,0.)+rings(w+3.7,.9,5.)*.7)*.3*rn;
    al=mix(vec3(.065,.078,.055),mix(vec3(.03,.062,.054),vec3(.011,.028,.036),smoothstep(.8,5.5,dp)),smoothstep(.0,.9,dp))*(.8+.4*vno(w*.021+5.));
    float fn=vno(w*1.4+vec2(t*.12,-t*.05))*.6+n2*.4,lap=.3+.2*sin(t*.7+vno(w*.09)*9.),fo=smoothstep(lap+.3,lap-.1,dp)*smoothstep(.34,.62,fn+.3*smoothstep(.6,.0,dp));
    if(vC.g>.01){
      vec2 pq=vec2(mod(vM.y+21.,50.)-25.,abs(vM.z)-5.4),pd=abs(pq)-vec2(1.,1.1);
      float sd=length(max(pd,0.))+min(max(pd.x,pd.y),0.),pf=smoothstep(.8,.1,sd)*smoothstep(.25,.6,fn);
      for(int i=0;i<2;i++){
        float dl=vM.z+(i==0?-5.4:5.4)-1.1,wd=1.+max(dl,0.)*.2,ax_=abs(pq.x);
        pf+=smoothstep(-.3,.8,dl)*exp(-max(dl,0.)*.15)*(smoothstep(.5,.05,abs(ax_-wd))*.8+smoothstep(wd,.0,ax_)*.5)*smoothstep(.3,.65,vno(vec2(pq.x*2.5,dl*.7-t*.6)+n1));
      }
      fo+=pf*vC.g;
      g+=(fn-.5)*.12*min(pf,1.)*vC.g;
    }
    float fz=ic*smoothstep(.5,.6,vno(w*.04+9.)*.6+vno(w*.19)*.25+.35*smoothstep(3.,.2,dp)+.1);
    fo=clamp(fo,0.,1.)*(1.-fz);
    g*=(1.-.5*ic)*(1.-fz);
    al=mix(al,vec3(.5,.55,.57),fo);
    al=mix(al,mix(vec3(.16,.22,.26),vec3(.72,.76,.82),smoothstep(.3,.6,n1*.4+vno(w*.11)*.7)),fz);
    N=nz(vec3(g.x,1.,g.y));
    rough=mix(.05+.14*(1.-f2)+.1*(1.-f1)+.08*ic,.55,max(fo,fz*.8));
    F0=.022;
    ssr=1.;
    aoK=.8;
    fk=1.-.85*fo-.7*fz;
    float ge=mix(110.,800.,f2);
    vec3 Hs=nz(SUN+V);
    sgl=min(uL[5].w*(.022+.978*pow(1.-clamp(dot(V,Hs),0.,1.),5.))*pow(max(dot(N,Hs),0.),ge)*(ge+2.)*.012,10.)*fk;
  }
  else if(m==9&&vM.z>63.){
    float a=vM.y,t=vM.z-64.,y=vW.y,px=dist*length(uDx),ed=max(t-1.,0.),H=(y-4.)/clamp(t,.08,1.),sw=uL[0].w,alt=vC.g,L=0.,tl=smoothstep(.35,1.,ed),gl=0.,dl=0.,kc=smoothstep(.4,.6,alt*.9+(vno(vec2(a/330.+7.,2.))-.5)*.8);
    float TL=vC.b>.22?790.:vC.b>.05?660.:1e4;
    vec3 T=nz(vec3(-nl.z,0.,nl.x)),sx=gX,sy=gY;
    float W=step(.5,sw),Wd=vC.b>.22?700.:vC.b>.05?1500.:800.;
    float SLn=vC.b>.22?25.375:vC.b>.05?22.125:44.,kk=vC.b>.22?1.06:vC.b>.05?1.27:1.17,ku=fract(a/SLn),ka=H,kb=0.,kv=fW.y-4.,kd_=t-ku;
    if(W>0.&&ku<t&&fM.y>64.5){
      if(abs(fM.x-(a-ku*SLn))<.5*SLn){
        ka=kv;
        kb=(y-4.-t*ka)*ku*SLn/(ku*ku*SLn*SLn+9.);
      }
      else{
        ka=(y-4.-kv*ku)*kd_/(kd_*kd_+1e-3);
        kb=(kv-ka)/SLn;
      }
    }
    ftp(vW,t>1.?vec3(nl.x,0.,nl.z):W>0.?vec3(0.,1.,0.)+nz(vec3(nl.x,0.,nl.z))*(ka/Wd)-T*(kb*kk):vec3(nl.xz*(2.*H/Wd),1.).xzy);
    vec2 jA=gD(T),jY=gD(vec3(0,1,0));
    float sT=dot(SUN,T),low=1.-smoothstep(.15,.6,SUN.y),fa=gW(jA),fy=max(gW(jY),.3*px),s=.7*fy,hc=W*clamp(jA.y/max(jY.y,.3*px),-12.,12.),c0=floor(hc*4.)*.25,cf=smoothstep(.2,.8,(hc-c0)*4.),lv=min(log2(max(1.,mix(fa,abs(jA.x-hc*jY.x),W)/fy*1.1)),6.),l0=floor(lv),lf=smoothstep(.5,1.,lv-l0);
    gX=sx;
    gY=sy;
    if(t<1.)for(int i=0;i<3;i++){
      float fi=float(i),d=4.+H*(.78-.24*fi+(.5-.06*fi)*(vno(vec2(a/(600.-90.*fi)+3.*fi,fi))-.5))+fhb(a,fi,kc)*clamp(1.5-lv,0.,1.)*smoothstep(TL-20.,TL-70.,y)+14.*vno(vec2(a/75.,5.+fi))-y,k=smoothstep(-s,s,d),w=.15*H+18.;
      tl=mix(tl,exp(-max(d,0.)/12.)*.75,k);
      gl=mix(max(gl,exp(-max(-d,0.)/w)),0.,k);
      dl=mix(dl,.4+.3*fi,k);
      if(d>0.)L=fi+1.;
    }
    vec2 cs=vec2(mix(22.,15.,W)*exp2(l0),mix(16.,18.,W)),po=vec2(l0*17.3+c0*22.8,L*3.7);
    vec4 w0=fhc(vec2(a-c0*y,y)/cs+po),w2=w0;
    float kd=smoothstep(13.,4.5,px),sd=(.3+.4*low)*sT,r1=w0.w,cr=fhs(w0,sd),bl=mix(lf,cf,W);
    if(bl>0.){
      w2=fhc(W>0.?vec2(a-(c0+.25)*y,y)/cs+po+vec2(5.7,0.):vec2(a,y)/vec2(cs.x*2.,16.)+po+vec2(17.3,0.));
      cr=mix(cr,fhs(w2,sd),bl);
    }
    cr=mix(.86,cr,kd);
    vec2 cc=W>0.?vec2(a,y):(vec2(a,y)/cs-w0.xy)*cs;
    float tr=vC.b>.05?smoothstep(TL-25.,TL+25.,cc.y+70.*(vno(cc/vec2(140.,60.))-.5)*smoothstep(1.,.8,t)):0.,cv=t>1.?1.:max(vC.r*(1.-tr)*1.25+(vno(cc/vec2(170.,40.)+31.)-.5)*.7*smoothstep(1.,.75,t)-(1.-alt)*smoothstep(.4,0.,t)*.8,(1.-alt)*smoothstep(.5,.75,vno(cc/vec2(130.,34.)+7.))*.5),fm=smoothstep(.42,.48,cv),s1=vno(vec2(a/200.,y/70.+L*5.)),s2=vno(vec2(a/70.+5.,y/35.+L*3.)),kf=smoothstep(.4,.6,alt*.9+.22*sw+(vno(vec2(a/330.+7.,y/60.))-.5)*.8+(r1-.5)*.3),fo=vno(vec2(a/300.,y/120.+L*3.)),nb=(vno(vec2((a+50.)/300.,y/120.+L*3.))-fo)*2.5,lit=clamp(.5+w0.y*1.1,0.,1.);
    vec3 fc=pow(mix(mix(vec3(.17,.27,.07),vec3(.24,.32,.09),s1),vec3(.08,.16,.09),kf),vec3(2.2)),sc_=vec3(.8,.84,.9);
    fc=mix(fc,mix(mix(vec3(.075,.065,.06),sc_,.12+.22*lit),mix(vec3(.014,.026,.022),sc_,smoothstep(.65,1.,lit)*.5*kd+.12*(1.-kd)),kf),sw);
    float gn=(.75+.3*s1+.25*s2)*mix(1.12,.8,dl)*(1.+.25*tl)*(1.-(.4+.15*sw)*gl)*(.9+.2*fo);
    fc*=mix(cr,mix(.95,(.84+.26*lit)*(.9+.2*r1),kd),sw)*gn;
    if(W>0.){
      float kw=smoothstep(8.5,3.,px),q=mix(.36,mix(fsn(w0),fsn(w2),bl),kw);
      fc=mix(mix(vec3(.075,.065,.06),sc_,.34+.4*q),mix(vec3(.014,.026,.022),sc_,q*(.55+.6*s2)),kf)*mix(.95,.88+.24*r1,kw)*gn;
    }
    vec3 gc=fc;
    if(fm<.995){
      vec2 fp=vec2(a/110.+3.*vno(vec2(a/400.,t*2.)),t*4.+vno(vec2(a/200.,7.))),fi=floor(fp),ff_=abs(fract(fp)-.5);
      float fr=h21(fi),rk_=smoothstep(.55,.7,mix(vno(vec2(a/cs.x*.37,y/14.)),vno(vec2(a/cs.x*.185+9.,y/14.)),lf)*.7+s2*.3);
      gc=mix(pow(mix(vec3(.16,.23,.1),vec3(.23,.27,.13),fr*fr),vec3(2.2))*(1.-.55*smoothstep(.44,.48,max(ff_.x,ff_.y))*smoothstep(11.,4.,px)),mix(mix(vec3(.02,.03,.011),vec3(.042,.042,.018),s2)*(.3+.8*cr),mix(vec3(.034,.032,.03),vec3(.075,.07,.063),vno(vec2(y/11.+a/260.,3.)))*(.75+.5*s2),rk_*(.25+.75*smoothstep(430.,720.,y)))*(.7+.4*s1+.2*s2),smoothstep(.4,.6,alt));
      gc=mix(gc,sc_*(1.-.5*rk_*smoothstep(.4,.6,alt)),sw*.92)*(1.+.25*tl)*(1.-.35*gl)*(.85+.3*fo);
    }
    al=mix(gc,fc,fm);
    FT=fm*clamp(mix(cr,.9,sw)*gn/.9-1.,-.6,.6);
    al=mix(al,vec3(.05,.065,.075)*(1.+3.*sw),max(vC.b,(1.-dl)*.1*step(t,1.)));
    rough=.9;
    F0=0.;
    wr=.3;
    aoK=1.-.3*gl*fm;
    up=0.;
    bp=T.xz*(nb+fm*kd*w0.x*.5);
  }
  else if(m==9||m==19||m==18){
    vec2 w=vW.xz;
    float a1=fbm(w*.11),a2=vno(w*.9),a3=vno(w*5.3)*lod,a4=vno(vec2(w.x*17.+w.y*5.,w.y*23.))*lod2;
    float gr=smoothstep(.02,.1,al.g-al.r*1.05);
    if(m==19)gr=1.;
    if(m==18)gr=0.;
    vec3 gc=al,dc=al;
    vec2 rb=vec2(0.),tdn=vec2(0.);
    float sto=0.,S=0.,pw=0.,qf=0.,mdS=0.,trd=0.,kqS=0.;
    if(m!=9&&vM.z>1.5){
      float fc=clamp((vC.r+vC.g-.34)*7.,0.,1.),f=fc,x=vM.y,ax_=abs(x),tk=step(5.,vM.z),kq=step(5e3,vM.z),fv=0.;
      vec3 G0=vec3(.12,.17,.07),dS=clamp(G0+(vC-G0)/max(fc,.35),0.,1.);
      if(tk>.5){
        f=mix(max(1.-smoothstep(2.5,4.1,ax_-(vno(w*.17+41.)-.3)*2.8-(vno(w*.45+3.)-.5)*.9),fc*smoothstep(3.,3.4,ax_)),fc,kq);
        dS=mix(mix(vec3(.33,.275,.2),vec3(.43,.41,.36),kq),dS,fc);
        float qg_=kq*smoothstep(5.,8.,ax_+(a2-.5)*1.5)*smoothstep(9.5,8.5,ax_)*smoothstep(.45,.7,vno(w*.3+41.)*.7+vno(w*1.1+3.)*.3);
        f*=1.-qg_;
      }
      else if(x>0.){
        fv=smoothstep(3.5,4.5,x+(vno(w*.7+9.)-.5)*.8*lod);
        f=max(f,fv);
        dS=mix(dS,vec3(.33,.32,.29),max(fv,1.-fc));
        fv*=1.+smoothstep(4.7,5.7,x);
      }
      float bd=4.*f*(1.-f),e=f+((a1-.5)*2.2+(a2-.5)*.7+(a3-.5*lod)*.4-smoothstep(.55,.8,vno(w*2.3+7.))*.5)*bd;
      gr=1.-smoothstep(.4,.6,e);
      dc=pow(dS,vec3(2.2));
      gc=pow(max(mix(vC,G0,fc),0.),vec3(2.2));
      sto=max(smoothstep(.42,.6,e)*smoothstep(1.,.7,e),.27*fv);
      if(x<-1.&&tk<.5)gr=max(gr,smoothstep(.5,0.,-x-4.6)*smoothstep(.46,.62,vno(w*1.9+9.)*.7+a3*.3));
      if(tk>.5){
        mS(N*fs,-1.,ma,mb);
        float u=mod(vM.z-10.,2e3),sd=x<0.?-1.:1.,fw=FW(x,gW(ma)),far_=smoothstep(1.,.3,fw),r=abs(ax_-.85),t=clamp((.34+fw-r)/(.26+fw),0.,1.),ts=t*t*(3.-2.*t),dv=.6+.4*vno(vec2(u*.13,sd*3.+5.));
        S=ts*dv*far_;
        vec2 px=DX(w,gX.xz),py=DY(w,gY.xz);
        float sx=DX(x,ma.x),sy=DY(x,ma.y);
        vec2 gd=nz(sign(px.x*py.y-px.y*py.x)*vec2(py.y*sx-px.y*sy,px.x*sy-py.x*sx));
        rb=-gd*sd*sign(ax_-.85)*6.*t*(1.-t)*dv*far_*.38;
        float cr=smoothstep(.55,.2,ax_),cn=vno(vec2(u*.31,x*1.7)+3.)*.6+a2*.4;
        gr=max(gr,max(cr*smoothstep(.4,.58,cn),.8*smoothstep(1.3,2.,ax_)*smoothstep(3.2,2.6,ax_)*smoothstep(.6,.72,cn))*(1.-kq)*(1.-.8*S));
        sto=max(sto,max(cr*(.3+.5*kq),.1));
        if(kq>.5){
          float bh=.5+vno(vec2(u*.4,sd*5.));
          sto=max(sto,.75*smoothstep(2.6,3.4,ax_)*smoothstep(5.6,4.2,ax_)+.6*smoothstep(.5,.72,vno(vec2(u*.07+sd*9.,ax_*.3+a1*2.)))*smoothstep(2.2,3.6,ax_));
          qf=smoothstep(2.,3.3,ax_)*smoothstep(.35,.6,vno(w*.6+3.)*.6+a1*.5);
          rb-=gd*sd*(smoothstep(2.4,2.8,ax_)*smoothstep(3.2,2.8,ax_)*.35-smoothstep(3.1,3.6,ax_)*smoothstep(4.6,3.6,ax_)*.2)*bh*far_;
        }
        float th=1.05-.45*uEnv.z-.2*uRainK-.5*uL[5].x,pd=vno(vec2(u*.09,sd*7.+1.))*.3+vno(vec2(u*.31,sd*3.+9.))*.5+a2*.2-th+.03-.3*(1.-ts)+(a3-.5*lod)*.08+(vno(w*2.3+7.)-.5)*.16;
        pw=smoothstep(-.06,.11,pd)*smoothstep(0.,.35,ts)*(1.-uL[0].w)*far_*step(1e-4,uEnv.z);
        if(vM.z>4e3&&vM.z<5e3)sto=max(sto,.7*smoothstep(6.5,5.,ax_));
        mdS=(1.-kq)*step(vM.z,4e3);
        kqS=kq;
        tdn=vec2(gd.y,-gd.x);
        trd=smoothstep(.2,.36,abs(fract(u*9.+r*11.)-.5))*smoothstep(.3,.12,r)*far_*lod2*mdS*smoothstep(.42,.6,vno(vec2(u*.55,sd*7.+5.)))*(1.-uL[0].w);
        tkr=smoothstep(.55,.25,r)*far_;
      }
    }
    vec3 g=gc*(.5+.7*a1+.5*a3)*mix(vec3(1.),vec3(1.25,1.12,.6),smoothstep(.45,.8,a2)*.5);
    g*=.75+.5*a4;
    float peb=h21(floor(w*9.+a2*3.));
    vec3 dr=dc*(.46+.4*a2+.26*a3)*(1.-.25*wet);
    dr=mix(dr,dr*vec3(1.4,1.36,1.3),step(.8,peb)*lod2*.5*(1.-S));
    dr*=1.-.3*smoothstep(.55,.3,a1);
    dr*=mix(1.,mix(1.45,.6,min(wet*1.5,1.)),S);
    dr=mix(dr,vec3(.2,.19,.17)*(.7+.5*a3)*(1.-.3*wet),qf*.6);
    float mw=mdS*max(min(wet*1.4,1.),.6*uL[0].w),cl_=vno(w*13.+3.)*lod2,cl2=vno(w*13.+17.)*lod2;
    dr*=mix(vec3(1.),vec3(.66,.6,.52)*(.6+.12*a2+.26*a3)/(.46+.4*a2+.26*a3),mw);
    dr*=1.-mdS*(1.-.6*S)*(.3*(cl_-.5*lod2))-(.14+.14*mw)*trd;
    dr*=1.-kqS*wet*(.2+.08*S);
    al=mix(dr,g,gr);
    wr+=.4*gr;
    rough=mix(mix(mix(.72-.2*wet-.15*wet*S,.74+.08*wet-.05*wet*S,kqS),mix(.9,.78,mw)-(.04+.04*mw)*S,mdS),.85,gr);
    bp=(vec2(a3,vno(w*5.3+11.)*lod)-.5*lod)*.5*(1.-.75*S)+(vec2(a4,vno(w*21.+3.)*lod2)-.5*lod2)*.5*gr;
    aoK=.8+.2*a3-.25*S;
    bp+=((vec2(cl_,cl2)-.5*lod2)*.65*(1.-.7*S)+tdn*(trd-.5*smoothstep(.3,.12,abs(abs(vM.y)-.85))*lod2)*.5*S)*mdS*(1.-gr);
    float sk=sto*(1.-gr)*(1.-.85*S)*smoothstep(60.,20.,dist);
    if(sk>.01){
      vec2 sg=w*3.7+a2*1.5;
      float h=h21(floor(sg)+3.),sr=.1+.22*fract(h*17.3);
      vec2 sf=fract(sg)-.5-(vec2(h,fract(h*7.7))-.5)*.45;
      float sv=step(1.-.55*sk,h)*smoothstep(sr,sr*.7,length(sf));
      al=mix(al,vec3(.2,.19,.17)*(.55+.9*fract(h*5.3))*(1.-.2*wet),sv);
      bp+=sf/sr*sv*.9;
    }
    if(an.y>.6)bp+=rb;
    tkg=gr;
    pw*=1.-.95*smoothstep(.2,.55,tkT.x);
    if(pw>0.){
      float pq=pw*pw;
      al=mix(al,vec3(.03,.026,.02),pw*.85);
      rough=mix(rough,.1,pq);
      F0=mix(F0,.03,pw);
      pwk=1.-.7*pq;
      bp*=1.-pw;
      float rn=uRainK*pw*lod2;
      if(rn>.01)bp+=rings(w,2.3,3.)*.25*rn;
    }
  }
  else if(m==10){
    float f1=vno(vec2(q.x*26.,q.y*2.2)),f2=vno(vec2(q.x*70.,q.y*5.))*lod,f3=vno(q*vec2(5.,.6));
    al*=.5+.6*f1+.4*f2;
    al=mix(al,al*vec3(.62,.66,.7)+.012,smoothstep(.5,.85,f3)*.6);
    al=mix(al,vec3(.05,.085,.03),smoothstep(.6,.9,vno(q*2.3))*.5*(.3+.7*up));
    al*=1.-.3*wet;
    rough=.85-.25*wet;
    bp=vec2((f1-.5)*1.4+(f2-.5*lod)*.8,0.);
    aoK=.65+.35*f1;
  }
  else if(m==11||m==17){
    float sl=m==17?1.2:3.;
    vec2 j=abs(fract(q/sl)-.5);
    float jt=smoothstep(.5-.012/sl*2.5,.5-.004/sl,max(j.x,an.y>.6?j.y:0.))*lod;
    float c1=fbm(q*.45),st=vno(vec2(q.x*3.1,q.y*.3))*(1.-up),pit=step(.965,h21(floor(q*90.)))*lod2;
    vec2 cid=floor(q/sl);
    float sv=h21(cid)*.12*(m==17?1.:.4);
    al*=.72+.42*c1+.12*n3+sv;
    al*=1.-.42*smoothstep(.5,.85,st)-.25*pit-.5*jt;
    al=mix(al,al*vec3(.72,.78,.6),smoothstep(.62,.8,vno(q*.8+5.))*.4*up);
    if(m==17&&up>.8){
      float rs=h21(cid+17.);
      vec2 j2=abs(fract(q/4.8)-.5);
      al*=(1.+.3*step(.88,rs)-.2*step(rs,.12))*(1.-.3*smoothstep(.5,.68,vno(q*.33+41.)*.7+c1*.4))*(1.-.6*smoothstep(.5-.022/4.8,.5-.008/4.8,max(j2.x,j2.y))*lod);
    }
    float dmp=smoothstep(.35,.7,fbm(q*.3+9.))*wet;
    al*=1.-.4*dmp-.12*wet;
    rough=mix(.8,.3,dmp);
    bp=(vec2(n3,vno(q*29.+9.)*lod)-.5*lod)*.3+vec2(jt)*.3;
    if(up>.8){
      ssr=1.;
      F0=.03+.03*dmp;
      rough=mix(.6,.16,dmp);
      fk=.12+.88*smoothstep(.25,.85,dmp);
    }
    if(m==17&&vM.z>1.5&&vM.y<-1.){
      mS(N*fs,1.,ma,mb);
      vec2 ww=vW.xz;
      float ev=-vM.y-1.,tz=(vM.z-2.)*2.,fw=FW(ev,gW(ma))+.003,fu=FW(tz,2.*gW(mb))+.003,ed=smoothstep(3.44-fw,3.44,ev),ej=abs(fract(tz+.5)-.5),e1=vno(ww*.8+3.),e2=vno(ww*2.3+31.);
      float bk=smoothstep(.6,.72,vno(ww*.5+31.)*.7+e2*.3)*smoothstep(2.45,2.9,ev+(e2-.5)*.5)*(1.-ed);
      al*=1.-.3*smoothstep(2.3,3.4,ev)*smoothstep(.3,.7,e1)*(1.-ed);
      al=mix(al,vec3(.085,.08,.07)*(.5+.6*n2+.4*n3)*(1.-.25*wet),bk*.9);
      rough=mix(rough,.85,bk);
      bp+=(vec2(n2,e2)-.5)*bk;
      al=mix(al,al/(1.-.5*jt)*(.66+.4*e1)*vec3(.97,.98,1.),ed);
      al=mix(al,vec3(.015),ed*lod*max(smoothstep(.012+fu,.004,ej),.8*step(.62,vno(ww*.4+7.))*smoothstep(.008+fu,.002,abs(ej-.3-.12*vno(vec2(ev*9.,tz+ww.x))))));
      float wj=smoothstep(.1+fw,.02,abs(ev-3.44))*smoothstep(.5,.66,vno(ww*1.9+9.)*.7+n2*.3);
      al=mix(al,vec3(.012),smoothstep(.014+fw,.004,abs(ev-3.44))*lod*.8);
      al=mix(al,vec3(.03,.055,.014)*(.6+.8*n3),max(wj,bk*smoothstep(.55,.7,n2))*.85);
    }
    if(vM.z>4e3&&vM.z<5e3){
      mS(N*fs,-1.,ma,mb);
      float x=vM.y,ax_=abs(x),u=vM.z-4010.,sd=x<0.?-1.:1.,fw=FW(x,gW(ma))+.003,fu=FW(u,gW(mb))+.003,w1=vno(vec2(u*.11+sd*5.,sd*3.)),ed=ax_-3.55-(w1-.5)*.5,bj=abs(fract(u/5.0+.5)-.5)*5.0,fo=smoothstep(5.,4.2,ax_),fgt=smoothstep(5.,4.2+.7*smoothstep(.3,.7,vno(vec2(u*.085+sd*13.,sd*7.))),ax_);
      float ahz=smoothstep(.07+fw,.05,abs(ax_-2.75))*smoothstep(.5,.7,vno(vec2(u*.23+sd*7.,ax_*2.+1.))*.6+n2*.5);
      al=mix(al,vec3(.3,.24,.05)*(1.-.3*wet),ahz*.7);
      al*=1.-.3*smoothstep(.4,.7,vno(vec2(u*.19+sd*3.,ax_*1.3)))*smoothstep(1.6,3.,ax_)*fo;
      al*=1.-.35*fo*smoothstep(.7,0.,bj)*smoothstep(.45,.7,vno(vec2(u*.9,x*.7)+13.));
      al=mix(al,vec3(.012),smoothstep(.02+fu,.006,bj)*lod*.85*fo);
      float dn=step(0.,x)*smoothstep(.19+fw,.15,abs(ax_-3.1)),ds_=dn*max(smoothstep(.03+fw,.015,abs(ax_-3.1)),smoothstep(.02+fu,.008,abs(fract(u)-.5))*lod);
      al*=1.-.4*dn*(.6+.4*n2);
      al=mix(al,vec3(.012),ds_*.85);
      rough=mix(rough,.2,dn*wet*.6);
      float gt=fgt*smoothstep(-.5,.25,ed+(vno(q*1.3)-.5)*.9+(n2-.5)*.4);
      al=mix(al,vec3(.105,.098,.085)*(.5+.6*n2+.4*n3)*(1.-.25*wet),gt*.9);
      rough=mix(rough,.8,gt);
      float wd_=max(smoothstep(.6,.75,vno(q*1.7+9.)*.7+n2*.3)*smoothstep(-1.,-.2,ed),jt*smoothstep(.5,.7,vno(q*.9+4.)))*fo;
      al=mix(al,vec3(.03,.055,.014)*(.6+.8*n3),wd_*.85);
      float te=ax_-4.62-(vno(vec2(u*.23+sd*11.,sd*5.))-.5)*.7-(n2-.5)*.25-(vno(q*1.3+17.)-.5)*.3,tb=smoothstep(-.06,.06,te)*smoothstep(.06,-.06,ax_-5.2-(vno(vec2(u*.31+sd*3.,9.))-.5)*.6-(n2-.5)*.25),gn=smoothstep(0.,.05,vC.g-vC.r*1.05);
      vec3 rub=mix(vec3(.07,.058,.042),vec3(.17,.165,.155),step(.62,h21(floor(q*7.+n2*2.))))*(.6+.6*n3)*(1.-.25*wet);
      rub=mix(rub,vec3(.03,.055,.014)*(.6+.8*n3),max(gn,smoothstep(.5,.68,vno(q*1.7+9.)*.7+n2*.3)));
      al*=1.-.55*smoothstep(.1,0.,abs(te+.04));
      al=mix(al,rub,tb*.95);
      rough=mix(rough,.85,tb);
    }
  }
  else if(m==12){
    float r1=fbm(q*.9+3.),r2=vno(vec2(q.x*7.,q.y*.45)),r3=vno(q*14.)*lod;
    float rust=smoothstep(.52,.7,r1*.6+r2*.5+r3*.12);
    vec2 rv=fract(q/vec2(.3))-.5;
    vec2 ri=floor(q/vec2(.3));
    float edge=step(.62,h21(vec2(ri.x,7.)))*step(abs(fract(q.y/1.5)-.5),.1)+step(.7,h21(vec2(3.,ri.y)))*step(abs(fract(q.x/1.5)-.5),.1);
    float rd=length(rv),riv=smoothstep(.1,.07,rd)*step(.5,edge)*lod2;
    rust=max(rust,riv*.45*step(.5,h21(ri)));
    vec3 rc=mix(vec3(.12,.058,.032),vec3(.06,.036,.026),vno(q*9.));
    al*=.75+.3*n1;
    al=mix(al,rc,rust*.85);
    al*=1.+.25*riv*(.5-rv.y*4.);
    rough=mix(.38,.9,rust)-.15*wet*(1.-rust);
    F0=mix(.05,.03,rust);
    bp=rv*riv*-3.+(vec2(r3,vno(q*14.+5.)*lod)-.5*lod)*.5*rust;
    al*=1.-.2*wet*rust;
  }
  else if(m==13){
    float u=an.y>.6?q.x:q.x,rb=sin(u*39.27);
    float sheet=abs(fract(u/.92)-.5),lap=smoothstep(.02,.0,abs(fract(q.y/2.4+.5*floor(u/.92))-.5)*2.4-.02)*(1.-up);
    float r1=fbm(q*.6+7.),r2=vno(vec2(u*5.,q.y*.33));
    float rust=smoothstep(.5,.72,r1*.55+r2*.55+lap*.3);
    vec2 sc=floor(vec2(u/.92,q.y/2.4));
    al*=.78+.2*h21(sc)+.2*n1;
    al=mix(al,mix(vec3(.21,.08,.03),vec3(.09,.045,.025),n2),rust*.8);
    al*=.72+.28*smoothstep(-1.,.4,rb);
    al*=1.-.4*smoothstep(.49,.5,sheet)*lod-.35*lap*lod;
    metal=.55*(1.-rust);
    rough=mix(.3,.9,rust);
    bp=vec2(cos(u*39.27)*.55*lod,0.);
  }
  else if(m==14){
    if(an.y>.6){
      al*=.55+.4*fbm(q*.4)+.2*n3;
      rough=.85;
    }
    else{
      vec2 g=q/vec2(3.1,3.3);
      vec2 ci=floor(g),f=fract(g),fg=FW(g,vec2(gW(dQx)/3.1,gW(dQy)/3.3));
      float sd_=floor(dot(nl,vec3(3.,0.,7.))+.5)*13.,h=h21(ci+sd_),h2=fract(h*17.3),h3=fract(h*91.7),tf=smoothstep(.25,.7,max(fg.x,fg.y));
      vec2 wd=smoothstep(vec2(.16,.3)-fg*.5,vec2(.19,.34)+fg*.5,f)*smoothstep(vec2(.84,.82)+fg*.5,vec2(.81,.78)-fg*.5,f);
      float win=mix(wd.x*wd.y,.31,tf)*step(.5,q.y);
      float fr=win*(1.-smoothstep(.0,.03,abs(f.x-.5)-.004)*smoothstep(.0,.03,abs(f.y-.56)-.004))*smoothstep(.05,.015,max(fg.x,fg.y));
      float st=vno(vec2(q.x*2.3,q.y*.25)),c1=fbm(q*.35);
      al*=.74+.36*c1+.12*n3;
      al*=1.-.35*smoothstep(.5,.9,st)-.3*smoothstep(.78,.8,f.y)*(1.-win)*smoothstep(.3,.0,f.y-.8)*(1.-tf);
      float ofl=step(1.-.14*(1.-uL[2].w),h21(vec2(ci.y*3.7+sd_,5.))),on_=max(step(uL[2].w,h),ofl*step(.1,h3)),bl=step(h3,.16)*smoothstep(-.012,.012,f.y-.7+.28*h2)*(1.-tf);
      vec3 gc=vec3(.02,.025,.03)+.05*h,wc=ofl>.5?vec3(.8,.95,1.2):h2<.07?vec3(.3,.42,.95):mix(vec3(1.4,.88,.4),vec3(1.2,1.,.72),fract(h*7.7));
      al=mix(al,gc,win*(1.-fr));
      al=mix(al,vec3(.32,.3,.27),bl*win*(1.-fr)*.8);
      al=mix(al,vec3(.1,.1,.11),fr);
      em=mix(wc*(.5+.6*fract(h*29.3))*on_*(1.-.78*bl),vec3(1.2,.93,.56)*.78*(1.-uL[2].w),tf)*win*(1.-fr)*(.5+.5*mix(vno(q*3.),.5,smoothstep(.1,.35,qw)))*.7*uL[1].w;
      rough=mix(.8,.05,win*(1.-fr)*(1.-.7*bl));
      F0=mix(.04,.09,win);
      bp=vec2(h-.5,fract(h*9.)-.5)*.05*win*(1.-tf);
    }
  }
  else if(m==15){
    float rr=length(vL.yz),ang=atan(vL.y,vL.z+1e-5);
    float wall=smoothstep(.02,.0,abs(nl.x)-.75);
    float tr=step(.5,fract(ang*9.+vL.x*14.))*step(.18,abs(fract(vL.x*11.)-.5));
    float rib=.5+.5*sin(rr*260.);
    al=vec3(.014,.014,.016)*(1.+.35*n2)*(1.-.45*(1.-wall)*tr*uLoc)*(1.-.18*wall*rib*uLoc);
    rough=.6-.2*wet;
    F0=.045;
    al+=vec3(.012,.011,.01)*wall*smoothstep(.7,.3,vno(vec2(ang*2.,rr*9.)));
  }
  else if(m==16){
    float r1=fbm(q*.5),r2=vno(q*vec2(1.2,6.)+r1*3.),r3=vno(q*11.)*lod;
    al*=.5+.55*r1+.3*r2+.2*r3;
    float cr=smoothstep(.04,.0,abs(vno(q*1.7+r1*2.)-.5))*lod;
    al*=1.-.55*cr;
    al=mix(al,vec3(.1,.13,.05),smoothstep(.6,.85,vno(q*.9+20.))*.5*up);
    al*=1.-.3*wet;
    rough=.8-.3*wet;
    bp=(vec2(r3,vno(q*11.+3.)*lod)-.5*lod)*.8+(vec2(r2,vno(q*vec2(1.2,6.)+9.))-.5)*.5;
    aoK=.7+.3*r2;
  }
  else if(m==20){
    float wn=uL[5].z,shr=min(wn*1.5,1.),e0=.6+.6*vno(q*vec2(.45,.3)+nl.xz*7.);
    vec3 lc=al;
    al=vec3(.012,.014,.017);
    rough=.04;
    F0=.1;
    if(vM.z<.5)em=lc*2.2*wn*e0*(.75+.25*smoothstep(.12,.3,fract(vW.y/3.3)));
    else{
      mA(N,ma,mb);
      float id=floor((vM.y+.02)/64.);
      vec2 g=vec2(max(vM.y-id*64.,0.),max(vM.z-1.,0.)),ci=floor(g),f=g-ci,fg=FW(g,vec2(gW(ma),gW(mb)))+1e-4,d=min(f,1.-f);
      float tf=smoothstep(.25,.7,max(fg.x,fg.y)),lum=max(lc.r,max(lc.g,lc.b)),h=h21(ci*vec2(1.,7.)+id*3.17+floor(dot(nl,vec3(3.,0.,7.))+.5)),h2=fract(h*17.3),h3=fract(h*91.7),h4=fract(h*7.7);
      vec2 iv=smoothstep(vec2(.035,.03)-fg*.5,vec2(.039,.034)+fg*.5,d);
      float in_=mix(iv.x*iv.y,.87,tf),on_,pav,bri=.62+.5*h4;
      vec3 wc=lc,wav=lc;
      if(id>127.5){
        on_=pav=step(h2,shr)*step(.004,lum);
        bri=1.;
      }
      else if(lum>.004){
        pav=mix(.62,.97,smoothstep(.25,.7,lum));
        on_=step(h,pav)*step(h2,shr);
        pav*=shr;
        if(lc.r>lc.b*1.25&&h3<.06)wc=vec3(.35,.5,1.)*lum*.8;
        else wc*=mix(vec3(1.08,.97,.84),vec3(.9,1.,1.14),h3);
      }
      else{
        pav=.05*shr;
        on_=step(h,.05)*step(h2,shr);
        wc=mix(vec3(1.,.72,.4),vec3(.75,.85,1.),step(.6,h3))*.5;
        wav=vec3(.9,.78,.6)*.5;
      }
      float bl=step(fract(h*53.1),.14)*smoothstep(-.01,.01,f.y-.75+.45*h4)*(1.-tf);
      em=2.2*(.3+.7*wn)*mix(wc*bri*on_*(1.-.8*bl)*(.78+.4*f.y),wav*pav*.87,tf)*in_*(.55+.5*e0);
      al=mix(vec3(.05,.052,.055),al,in_);
      al=mix(al,vec3(.3,.29,.26),bl*in_*.85);
      rough=mix(.5,.04,in_*(1.-.7*bl));
      bp=(vec2(h2,h3)-.5)*.04*in_*(1.-tf);
    }
  }
  if(m==3){
    vec3 e=al*5.5*max(uL[1].w,gT*2.6*uTm.w)*(al.r>al.g*3.?uMask>.5?.12+.4*uHl+(.2+.3/max(uL[1].w,.6))*uBrake:.25+.75*uBrake:uMask>.5?.3+.7*uHl:1.);
    if(uMask>.5){
      e.gb*=.13+.87*step(al.r,al.g*3.);
      if(al.r<=al.g*3.)e*=cHd();
      else e=cTe(e,.12/(.12+.4*uHl+(.2+.3/max(uL[1].w,.6))*uBrake));
    }
    if(uLK.x>0.&&uMask<.5){
      vec3 sp,rr;
      lamps(vW,N,V,0.,8.,sp,rr);
      e+=al*rr*6.;
    }
    oC=vec4(fin(fog(e,vW)),0.);
    oA=vec4(N*.5+.5,.667);
    oV=vec4(VEL,1.,1.);
    return;
  }
  tka=al;
  float sn=m==2||m==5||m==8?0.:uL[0].w*(1.-gT)*(1.-gHl(vW))*up*(1.-uLoc)*smoothstep(.2,.45,n1*.7+n2*.3+.25);
  al=mix(al,vec3(.8,.84,.9)*(.9+.1*n2),sn);
  rough=mix(rough,.85,sn);
  fk*=1.-sn;
  metal*=1.-sn;
  bp*=1.-.7*sn;
  if(m==18&&vM.z>.5&&vM.z<1.5&&sn>0.)al=mix(al,vec3(.4,.43,.475)*(.88+.24*vno(vW.xz*37.)*lod+.12*(1.-lod)),sn*smoothstep(.15,.7,vM.y+(vno(vW.xz*5.)-.5)*.7+(vno(vW.xz*17.+3.)-.5)*.3*lod));
  if(tkr>0.){
    al=mix(al,mix(vec3(.36,.34,.32),tka*1.1+vec3(.03,.02,.01),.65)*(.75+.5*n2),sn*tkr*.75);
    rough=mix(rough,.55,sn*tkr*.6);
  }
  if(tkG){
    float tkp=smoothstep(.25,.6,tkT.z),tkl=smoothstep(.08,.4,tkT.w),tkd=1.+.05*sin((vW.x+vW.z)*25.13)*lod2,dw=1.-tkg;
    if(sn>.02){
      bool tso=!(m==10||m==11||m==17);
      if(tso)tkp=smoothstep(.16,.9,tkT.z*(.5+1.1*(vno(vW.xz*6.)*.6+vno(vW.xz*19.+5.)*.4*lod)));
      float tkv=max(1.-.2*smoothstep(.3,.85,sn),clamp((tkT.w-.4)*2.8,0.,1.));
      float tkh=dot(tka,vec3(.3,.6,.1));
      vec3 tkb=mix((m==10?tka:m==11||m==17?mix(vec3(tkh),tka,.4):mix(vec3(tkh),tka*vec3(1.2,1.,.74),.9))*((m==10?.3:m==11||m==17?.34:.12)/(tkh+.02)),vec3(.15,.155,.085),tkg*.75)*(.85+.3*n2);
      al=mix(al,mix(vec3(.5,.52,.57)*tkd,tkb,tkv),tkp);
      al=mix(al,vec3(.86,.9,.96),tkl*(1.-tkp)*sn*.6);
      rough=mix(rough,mix(.62,.8,tkv),tkp);
      bp+=vec2(tkX.z,tkZ.z)*(tso?.4:1.3)*sn*(1.-.75*tkp*tkv);
    }
    else if(m==10){
    }
    else if(m==11||m==17){
      float tkf=smoothstep(.2,.6,tkT.y)*wet;
      al*=1.+.3*tkf;
      rough+=.15*tkf;
      al=mix(al,al*.3,smoothstep(.35,.7,tkT.w)*(.55+.45*n3));
    }
    else{
      float mud=smoothstep(.25,.7,uEnv.z)*dw,tkw=tkp*mud*(1.-smoothstep(.05,.5,tkT.y))*smoothstep(.47,.68,n1*.55+n2*.45+.3*uRainK);
      al=mix(al,al*mix(.72,.5,mud),tkp*dw);
      al=mix(al,al*1.3+vec3(.012,.014,0.),tkp*tkg*.55);
      rough=mix(rough,mix(.8,.7,mud),tkp*dw);
      bp=bp*(1.-.6*tkp)+vec2(tkX.z,tkZ.z)*mix(.5,1.2,mud);
      al=mix(al,vec3(.03,.026,.02),tkw*.8);
      rough=mix(rough,.1,tkw*tkw);
      pwk=min(pwk,1.-.7*tkw*tkw);
      al=mix(al,vec3(.2,.19,.17)*(.6+.8*n3),tkl*dw*step(.72,h21(floor(vW.xz*13.)))*lod*.7);
    }
  }
  N=nz(N+mat3(uM)*(ax*bp.x+ay*bp.y)*fs);
  float nv=clamp(dot(N,V),0.,1.),F=F0+(max(1.-rough*(ssr>.5?0.:1.15),F0)-F0)*pow(1.-nv,m==1||m==2?2.6:5.);
  vec3 R=reflect(-V,N);
  float pup=m==1&&uEnv.x<1.5?smoothstep(.4,.9,N.y):0.;
  F=min(F,mix(1.,.1,pup));
  if(m==1&&uEnv.x>1.5)F=min(F,.3);
  float sdn=dot(N,SUN),sh=m>20?1.:shadow(vW,nz(vN)*fs),ndl=max(sdn,0.)+(m>20?max(-sdn,0.)*.42:0.);
  vec3 A=amb(N);
  if(m==1){
    float Al=dot(A,vec3(.3,.55,.15));
    A=mix(vec3(Al),A,.14)*(1.45+.17/(Al+.1)+.5*uL[0].w);
  }
  vec3 c=al*(1.-metal)*(A*(.66+.34*sh)*aoK+SUNC*ndl*sh)*(m==1?.62:1.);
  vec3 sc=mix(vec3(1.),al,metal)*F;
  if(m==5){
    float rb=.7+.3*sin(vL.y*320.)*sin(vL.x*320.);
    c=(uMask>.5&&vC.b<.005?c*.15+al*uBrake*4.9*rb:al*(.9+uBrake*4.)*rb)+envR(R,.1)*F;
    cls=2.;
  }
  else if(m==1){
    c+=em*sky(R,3.5)*al*2.2*sh*(1.-.5*pup);
  }
  else c+=em+SUNC*sgl*sh;
  if(uLK.x>0.){
    float e=2./(rough*rough+.01);
    vec3 sp,rr,df=lamps(vW,N,V,wr,e,sp,rr);
    if(m==1){
      df=lsh(df*(.2+.42*nv*nv),.6);
      sp=lsh(sp*e*.12,1.2);
    }
    else sp*=e*.12;
    if(uLoc>.5&&m!=1){
      df=lsh(al*(1.-metal)*df,.4);
      sp=lsh(sp,1.);
      c+=df+sp*mix(vec3(F0),al,metal);
    }
    else c+=al*(1.-metal)*(df+lsh(rr,1.1)*rk*2.5)+sp*mix(vec3(m==8?F:m==1?.07:F0),al,metal);
  }
  if(uGlass>.5){
    float tr=mix(mix(.2,.05,pow(1.-nv,3.))*(fs>0.?1.:.82)*(1.-uCs[0].a*cTw(vC.g,lz)),cTr(),lz);
    vec3 rf=envR(R,.02);
    rf=(mix(vec3(dot(rf,vec3(.3,.55,.15))),rf,.4)*.7*max(F,.3)+amb(N)*.07)*(.55+.45*sh)*(fs>0.?1.:.85);
    oC=vec4(fin(fog(rf*(1.-.75*ll)*(fs>0.?1.+uCs[0].rgb*cTw(vC.g,lz):vec3(1.-uCs[0].a*cTw(vC.g,lz)))+em,vW)),tr);
    oA=vec4(0.);
    oV=vec4(0.);
    return;
  }
  float ff=fogF(vW);
  if(ssr>.5){
    k=F*fk*ff*mix(.75,1.,sh)*(m==8?.72:1.);
    c*=1.-F*fk;
  }
  else if(m==2){
    vec3 e=envR(R,.3);
    float el=dot(e,vec3(.3,.55,.15)),tb=uLoc*smoothstep(.85,1.4,vL.y);
    e=mix(vec3(el),e,.32)*(.5/(1.+.8*el))*(1.+uCs[0].rgb*cTw(vC.g,lz));
    c=c*(1.-F)+e*(F+.06)*(.55+1.1*tb)*mix(.6,1.,sh)+A*vec3(.05,.046,.042)*uLoc*(smoothstep(.17,.07,abs(abs(vL.x)-.34))*smoothstep(.2,.45,tb)*smoothstep(.8,.55,tb)+.5*smoothstep(.3,0.,tb));
  }
  else c+=envR(R,rough)*sc*mix(.6,1.,sh)*aoK*pwk;
  if(m==1){
    float cc=1.-smoothstep(.06,.4,rough),fr=pow(1.-nv,3.),hb=smoothstep(-.3,.03,R.y)*smoothstep(.55,.08,R.y)*(1.-.8*pup);
    vec3 wg=vec3(1.,.68,.38)*uLK.y;
    c+=((uL[2].xyz*.5+wg*.045)*hb*(.12+.88*fr)*aoK+(SUNC*.32+uL[2].xyz*.22)*fr*smoothstep(-.3,.7,sdn)*mix(.45,1.,sh))*cc+al*(wg*.035*(1.-.6*N.y)*aoK+vec3(1.,.1,.04)*uLK.y*.4*(.3+.7*uBrake)*uLoc*uMask*smoothstep(-.35,-.95,nl.z)*smoothstep(1.25,.75,vL.y));
  }
  c=fog(c,vW);
  if(m==9&&vM.z>63.){
    float ff=(1.-exp(-dist*uFog))*smoothstep(.0012,.0005,uFog);
    float sb=max(-dot(V,SUN),0.);
    sb*=sb;
    c*=(1.-max(.26-.8*vC.b,0.)*ff)*(1.+FT*ff*(1.-ff))*(1.-.22*sb*sb*ff*smoothstep(.8,.55,SUN.y));
  }
  if(m==8){
    float hz=smoothstep(1200.,6500.,dist);
    c=mix(c,sky(vec3(-V.x,.02,-V.z),4.)*vec3(.96,.99,1.03),hz);
    k*=1.-hz;
  }
  oC=vec4(fin(c),min(max(k,0.),1.));
  oA=vec4(N*.5+.5,(uMask>.5?vM.z<-8.:m<5&&abs(vM.z+9.)<.01)?1.:cls/3.);
  oV=vec4(VEL,rough,uLoc>.5?(m==15||m==4?0.:1.):step(.9,rk));
  #if OD==2
  if(gE>=0.)oC.rgb=gE>.1?vec3(12.*gE,0.,0.):oC.rgb*vec3(.3,1.,.3);
  #endif
}
