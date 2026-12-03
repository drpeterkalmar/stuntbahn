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
uniform vec4 uWnd;
vec3 wind(vec3 p,float w,float t){
  w*=.4+.6*uWnd.z;
  p.x+=(sin(t*1.6+p.x*.31+p.z*.17)*.07+sin(t*4.3+p.x*1.7+p.y*2.1)*.015)*w;
  p.z+=(cos(t*1.3+p.z*.27)*.05+cos(t*3.7+p.z*1.9)*.012)*w;
  return p;
}
layout(location=0)in vec3 aP;
layout(location=1)in vec3 aN;
layout(location=2)in vec3 aC;
layout(location=3)in vec2 aU;
uniform mat4 uVP,uVPn,uPVP;
uniform float uTime,uDt;
out vec3 vW,vN,vC;
out vec2 vU;
out vec4 vP0,vP1;
void main(){
  float w=fract(aU.y);
  vec3 p=wind(aP,w,uTime);
  vW=p;
  vN=aN;
  vC=aC;
  vU=aU;
  vec4 q=vec4(p,1.);
  gl_Position=uVP*q;
  vP0=uVPn*q;
  vP1=uPVP*vec4(wind(aP,w,uTime-uDt),1.);
}
