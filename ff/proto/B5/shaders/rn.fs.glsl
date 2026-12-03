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
in vec4 vQ;
in vec3 vS;
out vec4 o;
uniform sampler2D uD;
uniform mat4 uP;
uniform vec4 uRes;
uniform float uRainK;
uniform vec2 uSn;
float lz(float d){
  return uP[3][2]/(-ZN(d)-uP[2][2]);
}
void main(){
  float sd=-lz(texture(uD,gl_FragCoord.xy*uRes.zw).r);
  if(sd<vQ.y)discard;
  if(uSn.x>.5){
    float dy=max(abs(vS.x-vS.y*.5)-vS.y*.5,0.);
    o=vec4(vec3(.85,.9,.97)*uSn.y+vec3(1.,.94,.82)*vS.z*2.,min(max(exp(-3.*(vQ.x*vQ.x+dy*dy))-.05,0.)*vQ.z*2.7*uRainK*(1.+vS.z),1.));
  }
  else{
    float x=1.-vQ.x*vQ.x;
    o=vec4(vec3(.85,.9,.97)*uSn.y+vec3(1.,.94,.82)*vS.z*1.5,min(x*x*smoothstep(0.,.3,vQ.w)*smoothstep(1.,.45,vQ.w)*vQ.z*.4*uRainK*(1.+2.*vS.z),1.));
  }
}
