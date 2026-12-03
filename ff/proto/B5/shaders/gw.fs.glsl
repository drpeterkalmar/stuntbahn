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
in vec2 vQ;
in vec4 vC;
out vec4 o;
void main(){
  if(vC.a<-50.){
    float h=-vC.a-100.,t=clamp(vQ.y,0.,1.),e=max(-vQ.y,vQ.y-1.)*vC.b,x=vQ.x/(1.-.6*t),g=exp(-(x*x*7.+max(e,0.)*e*3.))*pow(1.-t,1.4),T=h*(1.-.55*t);
    o=vec4(min(fin((vec3(1.,.1+.75*T*T,.01+.5*T*T*T*T)*(.35+2.2*T)+exp(-x*x*30.)*T*T*1.5)*vC.r*g),4e3),1.);
    return;
  }
  float r=length(vQ);
  if(r>1.)discard;
  if(vC.a<0.){
    o=vec4(min(fin(vC.rgb*(exp(-r*r*5.)+exp(-r*r*40.))*smoothstep(1.,.5,r)),4e3),1.);
    return;
  }
  float a=atan(vQ.y,vQ.x);
  float core=exp(-r*r*40.)*2.,halo=exp(-r*5.)*.3,sp=(pow(abs(cos(a*3.+.3)),90.)*.5+pow(abs(cos(a*2.)),200.)*.4)*exp(-r*4.5)*min(vC.a,1.),an=exp(-abs(vQ.y)*60.)*exp(-abs(vQ.x)*3.5)*.5;
  o=vec4(min(fin(vC.rgb*(core+halo+sp+an)*smoothstep(1.,.6,r)),4e3),1.);
}
