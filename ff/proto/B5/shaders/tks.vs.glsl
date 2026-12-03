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
layout(location=0)in vec4 aA;
layout(location=1)in vec4 aB;
uniform vec4 uW;
out vec4 vQ,vS;
void main(){
  vec2 d=aA.zw-aA.xy;
  float L=length(d),h=max(aB.x,.5*uW.w),r=h*2.6+uW.w;
  d=L>1e-4?d/L:vec2(1.,0.);
  vec2 n=vec2(-d.y,d.x),c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
  vec2 q=vec2(mix(-r,L+r,c.x),(c.y*2.-1.)*r),p=aA.xy+d*q.x+n*q.y;
  vQ=vec4(q,L,h);
  vS=vec4(aB.w,aB.w,aB.y,aB.z);
  gl_Position=vec4((p-uW.xy)*uW.z*2.-1.,0.,1.);
}
