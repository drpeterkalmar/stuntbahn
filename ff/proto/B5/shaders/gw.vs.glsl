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
layout(location=0)in vec4 aP;
layout(location=1)in vec4 aC;
layout(location=2)in vec2 aQ;
uniform mat4 uVP,uVJ,uP;
uniform sampler2D uD,uM;
uniform vec4 uRes;
uniform float uMk;
out vec2 vQ;
out vec4 vC;
float lz(float d){
  return uP[3][2]/(-ZN(d)-uP[2][2]);
}
void main(){
  vec4 c=uVP*vec4(aP.xyz,1.),cj=uVJ*vec4(aP.xyz,1.);
  vec2 n=c.xy/c.w,u=cj.xy/cj.w*.5+.5;
  float vis=0.;
  if(c.w>.3&&abs(n.x)<1.&&abs(n.y)<1.){
    float zr=c.w*.985-.12,zs=1./(c.w*.012+.06);
    if(aP.w<0.&&(aP.w>-.09||aP.w<-50.))vis=clamp((-lz(textureLod(uD,u,0.).r)-zr)*zs+.5,0.,1.);
    else{
      for(int i=0;i<16;i++){
        vec2 o=vec2(float(i&3),float(i>>2))*2.-3.;
        vis+=clamp((-lz(textureLod(uD,u+o*uRes.zw,0.).r)-zr)*zs+.5,0.,1.);
      }
      vis=smoothstep(.08,.92,vis*.0625);
    }
  }
  float mk=aP.w>200.&&uMk>0.&&vis>0.?textureLod(uM,u,0.).a:0.,gw=aP.w>200.?(aP.w-200.)*(1.+3.*mk):aP.w,sy=max(abs(gw)*uP[1][1]/max(c.w,.3),7.*uRes.w);
  vQ=aQ;
  vC=vec4(aC.rgb*aC.a*vis*(1.+30.*mk),aP.w>200.?smoothstep(7.,20.,c.w)+.001:aP.w<0.?aP.w:1.);
  gl_Position=vis>0.?vec4(n+aQ*vec2(sy*uRes.y*uRes.z,sy),0.,1.):vec4(2.,2.,2.,1.);
  if(aP.w<-50.&&vis>0.){
    vec4 b=uVP*vec4(aC.rgb,1.);
    if(b.w<.3){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    vec2 d=(b.xy/b.w-n)*uRes.xy*.5;
    float l=max(length(d),1e-3),hw=max(.009*uP[1][1]/c.w*uRes.y*.5,1.5),s=step(0.,aQ.y)*l+aQ.y*hw;
    d/=l;
    vQ=vec2(aQ.x,s/l);
    vC=vec4(aC.a*vis,0.,l/hw,aP.w);
    gl_Position=vec4(n+(d*s+vec2(-d.y,d.x)*aQ.x*hw)*2.*uRes.zw,0.,1.);
  }
}
