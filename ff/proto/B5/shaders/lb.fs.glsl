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
uniform vec3 uCam;
uniform vec4 uLP[8],uLC[8],uLW[8];
uniform vec3 uLD[8];
uniform vec4 uLK,uLH[8],uLR[8],uLS[8],uLQ[8];
in vec3 vW,vN;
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
layout(location=0)out vec4 o0;
layout(location=1)out vec4 o1;
layout(location=2)out vec4 o2;
void main(){
  vec3 w=vW,N=nz(vN),Vv=uCam-vW,df=vec3(0.),rr=df,G=df;
  float dist=max(length(Vv),1e-4),wr=.16*min(uLK.y,1.);
  vec3 V=Vv/dist;
  for(int i=0;i<8;i++){
    if(float(i)>=uLK.x)break;
    vec3 Pc=uLP[i].xyz-w,r=vec3(uLW[i].x,0.,uLW[i].y);
    float s=-dot(Pc,r);
    vec3 L=Pc+r*(sign(s)*clamp(abs(s),uLW[i].z,uLW[i].w));
    float d2=dot(L,L);
    if(uLC[i].w<=0.||d2>14400.)continue;
    L*=inversesqrt(max(d2,1e-4));
    float cs=dot(-L,uLD[i]),a=(.5+.5*d2/(d2+uLW[i].w*uLW[i].w*4.+1e-4))/(1.+d2*.08),cn=smoothstep(uLP[i].w,1.,cs),af=0.;
    if(uLP[i].w>.5)cn=max(cn,.06),a+=af=uLK.y*(.3+.7*smoothstep(.9,.995,cs))*mix(.3,1.,smoothstep(.1,-.02,-L.y))*smoothstep(14400.,4900.,d2)*(1./(1.+d2*.012)+.15/(1.+d2*.001));
    vec3 I=uLC[i].rgb*(uLC[i].w*cn*a*lhc(i,w));
    float n0=mix(dot(N,L),1.,wr),nl_=max(n0,0.),th=mix(1.,.12,smoothstep(225.,2025.,d2)),k=af/max(a,1e-5);
    df+=I*(nl_-k*max(nl_-th,0.));
    G+=L*(dot(I,vec3(.2126,.7152,.0722))*step(0.,n0)*(1.-k*step(th,nl_))*(1.-wr));
    rr+=I*pow(max(dot(L,V),0.),12.);
  }
  o0=vec4(df,1.);
  o1=vec4(rr,dist);
  o2=vec4(G,0.);
}
