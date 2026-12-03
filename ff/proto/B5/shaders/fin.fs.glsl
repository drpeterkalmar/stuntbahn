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
in vec2 vU;
out vec4 o;
uniform sampler2D uC,uB,uK;
uniform float uTime,uFade,uMx,uSk;
uniform vec4 uRes,uGr,uFx;
uniform vec3 uTn;
void main(){
  vec2 d=vU-.5;
  float r2=dot(d,d);
  vec2 ca=d*r2*uRes.zw*uRes.x*.0045*(1.+5.*uFx.y);
  vec3 c=texture(uC,vU).rgb;
  c.r=texture(uC,vU+ca).r;
  c.b=texture(uC,vU-ca).b;
  vec3 nb=texture(uC,vU+vec2(uRes.z,0.)).rgb+texture(uC,vU-vec2(uRes.z,0.)).rgb+texture(uC,vU+vec2(0.,uRes.w)).rgb+texture(uC,vU-vec2(0.,uRes.w)).rgb;
  float l0=dot(c,vec3(.3,.59,.11)),ln=dot(nb,vec3(.3,.59,.11))*.25;
  c*=clamp(1.+uGr.x*(l0-ln)/(l0+.02),.6,1.6);
  float sk=(uFx.y*.1+smoothstep(.6,1.,uFx.x)*.025)*uSk;
  if(sk>.001){
    sk*=smoothstep(.16,.6,length(d*vec2(1.,1.25)));
    float j=h21(gl_FragCoord.xy+fract(uTime)*37.);
    vec3 a=c;
    for(int i=1;i<9;i++)a+=texture(uC,vU-(vU-uFx.zw)*sk*(float(i)-j)/8.).rgb;
    c=a/9.;
  }
  c+=texture(uB,vU).rgb*uGr.y*(1.+.35*uFx.y);
  c*=mix(vec3(1.),vec3(1.07,1.,.9),uFx.y*(.6+.4*sin(uTime*9.)));
  c*=uGr.z*vec3(1.01,1.,.995)*uTn;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(.4545));
  float l=dot(c,vec3(.3,.59,.11));
  c=mix(vec3(l),c,uGr.w);
  c=mix(c,c*c*(3.-2.*c),.46);
  c=c*vec3(.965,.968,.975)+vec3(.034,.034,.042)*(1.-l);
  c*=1.-r2*(.48+.3*smoothstep(.6,1.,uFx.x)+.15*uFx.y);
  c+=(h21(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.02;
  c*=uFade;
  if(uMx<1.)c=mix(texture(uK,vU).rgb,c,uMx);
  o=vec4(c,1.);
}
