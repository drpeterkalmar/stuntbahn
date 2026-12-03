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
layout(location=0)in vec3 aP;
layout(location=1)in vec4 aR;
layout(location=2)in vec3 aN;
layout(location=4)in vec4 aG;
layout(location=5)in vec3 aF;
uniform mat4 uVP,uVPn,uPVP;
out vec3 vW,vN;
out vec4 vR,vP0,vP1;
flat out vec4 vG;
flat out vec3 fN;
void main(){
  vG=aG;
  fN=aF;
  vW=aP;
  vR=aR;
  vN=aN;
  vec4 w=vec4(aP,1.);
  gl_Position=uVP*w;
  vP0=uVPn*w;
  vP1=uPVP*w;
}
