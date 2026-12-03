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
in vec2 vU;
out vec4 o;
uniform sampler2D uC;
uniform vec2 uT;
uniform float uThr;
vec3 pre(vec3 c){
  if(uThr<=0.)return c;
  float l=max(c.r,max(c.g,c.b)),s=clamp(l-uThr+.5,0.,1.);
  s=s*s*.5;
  return c*max(s,l-uThr)/max(l,1e-4)/(1.+l*.08);
}
void main(){
  vec3 a=pre(texture(uC,vU).rgb)*.5;
  for(int i=0;i<4;i++){
    vec2 f=vec2(float(i&1),float(i>>1))*2.-1.;
    a+=pre(texture(uC,vU+f*uT).rgb)*.125;
  }
  o=vec4(fin(a),1.);
}
