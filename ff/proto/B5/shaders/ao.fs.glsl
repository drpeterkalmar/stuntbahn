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
uniform sampler2D uD,uA;
uniform mat4 uP,uV;
uniform vec4 uRes;
uniform float uFn;
float lz(float d){
  return uP[3][2]/(-ZN(d)-uP[2][2]);
}
vec3 vpos(vec2 u){
  float z=lz(textureLod(uD,u,0.).r);
  return vec3((u*2.-1.+vec2(uP[2][0],uP[2][1]))*vec2(1./uP[0][0],1./uP[1][1])*-z,z);
}
void main(){
  vec3 P=vpos(vU);
  if(P.z<-800.){
    o=vec4(1.,800.,0.,1.);
    return;
  }
  vec3 N=mat3(uV)*nz(texture(uA,vU).xyz*2.-1.);
  float R=1.5,rp=min(R*uP[1][1]*.5*uRes.y/-P.z,uRes.y*.11);
  if(rp<2.){
    o=vec4(1.,-P.z,0.,1.);
    return;
  }
  float an=ign(gl_FragCoord.xy+uFn*vec2(5.,3.))*6.2832,s=0.,bias=.03-P.z*.004;
  for(int i=0;i<11;i++){
    float r=(float(i)+.6)/11.,a=an+float(i)*2.4;
    vec3 v=vpos(vU+vec2(cos(a),sin(a))*r*rp*uRes.zw)-P;
    float vv=dot(v,v),f=max(R*R-vv,0.);
    s+=f*f*f*max((dot(v,N)-bias)/(vv+.012),0.);
  }
  o=vec4(max(0.,1.-s*5./(R*R*R*R*R*R*11.)*1.25),-P.z,0.,1.);
}
