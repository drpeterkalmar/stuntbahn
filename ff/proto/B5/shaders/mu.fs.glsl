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
#define MSQ 2
out vec4 o;
uniform sampler2D uM,uD;
uniform mat4 uP;
float lz(float d){
  return uP[3][2]/(-ZN(d)-uP[2][2]);
}
void main(){
  vec2 q=gl_FragCoord.xy/float(1<<MSQ);
  o=texture(uM,q/vec2(textureSize(uM,0)));
  if(o.a<.003)discard;
  ivec2 m=textureSize(uM,0)-1,i=ivec2(q-.5),j=min(i+1,m),h=textureSize(uD,0)-1;
  float d=lz(texelFetch(uD,ivec2(gl_FragCoord.xy),0).r);
  vec4 e=abs(vec4(lz(texelFetch(uD,min((i<<MSQ)+MSQ-1,h),0).r),lz(texelFetch(uD,min((ivec2(j.x,i.y)<<MSQ)+MSQ-1,h),0).r),lz(texelFetch(uD,min((ivec2(i.x,j.y)<<MSQ)+MSQ-1,h),0).r),lz(texelFetch(uD,min((j<<MSQ)+MSQ-1,h),0).r))-d);
  float n=min(min(e.x,e.y),min(e.z,e.w));
  if(max(max(e.x,e.y),max(e.z,e.w))>-d*.05+.12)o=texelFetch(uM,e.x==n?i:e.y==n?ivec2(j.x,i.y):e.z==n?ivec2(i.x,j.y):j,0);
}
