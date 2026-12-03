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
in vec2 vU;
in vec3 vW;
uniform float uLd;
void main(){
  vec3 t;
  if(leafA(vU,vW,uLd,t)<.5)discard;
}
