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
uniform sampler2D uC,uD,uVl,uTm;
uniform mat4 uP;
uniform vec4 uRes,uQ;
uniform float uBlur;
float lz(float d){
  return uP[3][2]/(-ZN(d)-uP[2][2]);
}
float SC(float z){
  return 1.-.9*smoothstep(18.,70.,z);
}
float cone(float d,float l){
  return clamp(1.-d/max(l,.001),0.,1.);
}
float cyl(float d,float l){
  return 1.-smoothstep(.95*l,1.05*l+.001,d);
}
void main(){
  vec3 c0=fin(texture(uC,vU).rgb);
  float j=ign(gl_FragCoord.xy);
  vec2 vn=texture(uTm,vU+(vec2(j,fract(j*7.31))-.5)*uRes.zw*18.).xy*uBlur*uRes.xy;
  float ln=length(vn);
  int NS=int(uQ.x);
  if(ln<1.||NS<1){
    o=vec4(c0,1.);
    return;
  }
  vec4 vc=texture(uVl,vU);
  if(vc.w>.5){
    o=vec4(c0,1.);
    return;
  }
  float mx=min(uRes.x,uRes.y)*.034,kr=mix(.3,1.,smoothstep(.1,.5,length((vU-vec2(.5,.47))*uRes.xy*vec2(1.,uRes.x<uRes.y?.72*uRes.x/uRes.y:1.))/min(uRes.x,uRes.y)));
  ln=min(ln,mx)*kr;
  vn*=ln/max(length(vn),1e-4);
  if(ln<1.){
    o=vec4(c0,1.);
    return;
  }
  float zc=-lz(texture(uD,vU).r),lc=min(length(vc.xy*uBlur*uRes.xy),mx)*kr*SC(zc),ex=.06*zc+.15;
  float w=1./max(lc,1.),ml=clamp(log2(2.*ln/float(NS))-.3,0.,2.);
  vec3 acc=c0*w;
  for(int i=0;i<16;i++){
    if(i>=NS)break;
    float t=((float(i)+j)/float(NS))*2.-1.;
    vec2 u=vU+vn*t*uRes.zw;
    float dy=abs(t)*ln;
    vec4 vy=textureLod(uVl,u,0.);
    float zy=-lz(textureLod(uD,u,0.).r),ly=min(length(vy.xy*uBlur*uRes.xy),mx)*kr*SC(zy);
    float f=clamp(1.-(zy-zc)/ex,0.,1.),b=clamp(1.-(zc-zy)/ex,0.,1.);
    float ws=(f*cone(dy,ly)+b*cone(dy,lc)+cyl(dy,ly)*cyl(dy,lc)*2.)*(1.-vy.w);
    acc+=textureLod(uC,u,ml).rgb*ws;
    w+=ws;
  }
  o=vec4(fin(acc/w),1.);
}
