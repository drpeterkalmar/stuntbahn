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
uniform vec4 uWnd;
float gust(vec2 p,float t){
  float a=p.x*.31+p.y*.17;
  return .55+.3*sin(t*.41+a*.21)+.15*sin(t*1.07+a*.53+1.7);
}
vec3 cloth(vec3 p,inout vec3 n,vec3 m,float t){
  float S=uWnd.z;
  if(m.x<21.5||m.x>22.5){
    vec2 o=m.yz,nh=n.xz;
    float nn=dot(nh,nh);
    vec2 sv=nn>1e-4?nh*(dot(o,nh)/nn):vec2(0.),f=o-sv;
    float w=length(f);
    if(w<1e-4)return p;
    vec2 F=f/w,ax=p.xz-o;
    float ph=ax.x*1.3+ax.y*1.7,e=S*gust(ax,t),em=min(e,1.4),dr=mix(1.05,.1,smoothstep(.1,.9,e)),a=(sin(t*.63+ph)*.3+sin(t*1.47+ph*2.)*.12)*(1.3-.6*em);
    vec2 D=uWnd.xy;
    D=vec2(D.x*cos(a)-D.y*sin(a),D.x*sin(a)+D.y*cos(a));
    float cs=dot(F,D),sn=F.x*D.y-F.y*D.x;
    if(m.x>22.5){
      a=clamp(atan(sn,cs),-.52,.52);
      cs=cos(a);
      sn=sin(a);
      D=vec2(F.x*cs-F.y*sn,F.x*sn+F.y*cs);
    }
    vec2 B=vec2(-D.y,D.x);
    vec2 s2=vec2(sv.x*cs-sv.y*sn,sv.x*sn+sv.y*cs),n2=vec2(nh.x*cs-nh.y*sn,nh.x*sn+nh.y*cs);
    float k1=w*3.6-t*6.5+ph+p.y*1.1,k2=w*7.6-t*13.7+ph*1.7-p.y*.7,A=(.02+.1*w)*em,wq=sin(k1)+.35*sin(k2),dw=A*(3.6*cos(k1)+2.66*cos(k2))+.1*em*wq;
    vec2 q=ax+D*(w*cos(dr))+B*(A*wq)+s2;
    n=nz(vec3(n2.x,n.y,n2.y)-vec3(D.x,0.,D.y)*dw*sign(dot(n2,B)));
    return vec3(q.x,p.y-w*sin(dr)+A*.4*sin(k1*.7+1.),q.y);
  }
  vec2 nh=nz(n.xz);
  float ph=p.x*.9+p.z*.7,e=S*gust(p.xz,t),em=min(e,1.5),ac=dot(nh,uWnd.xy);
  float th=clamp(ac*.45*e+(sin(t*1.1+ph*.15)*.2+sin(t*2.3+ph*.4)*.07)*em,-1.,1.),fl=clamp(ac*.5*e+(sin(t*5.1+ph*2.3)*.3+sin(t*8.3+ph*4.1)*.12)*em,-1.2,1.2);
  p.xz+=nh*(m.z*sin(th)+m.y*sin(fl));
  p.y+=m.z*(1.-cos(th))+m.y*(1.-cos(fl));
  n=vec3(nh.x*cos(fl),sin(fl),nh.y*cos(fl));
  return p;
}
layout(location=0)in vec3 aP;
layout(location=1)in vec3 aN;
layout(location=2)in vec4 aC4;
layout(location=3)in vec2 aU2;
#define aC aC4.xyz
#define aM vec3(aC4.w,aT)
uniform mat4 uVP,uVPn,uPVP,uM,uPM;
uniform float uTime,uDt,uMr;
out vec3 vW,vN,vC,vL,vM,vNl;
flat out vec3 fW;
flat out vec2 fM;
out vec4 vP0,vP1;
vec2 aT;
void main(){
  aT=aU2;
  if(aC4.w>5.5&&aC4.w<7.5){
    vec2 k=floor(aT*.5);
    aT-=k*2.;
    if(uMr<0.)aT.x=(k.x*32.+k.y)/512.-aT.x;
  }
  vec3 p=aP,pp=aP,n=aN;
  if(aM.x>20.5){
    p=cloth(aP,n,aM,uTime);
    vec3 n0=aN;
    pp=cloth(aP,n0,aM,uTime-uDt);
  }
  vec4 w=uM*vec4(p,1.);
  vW=fW=w.xyz;
  fM=aM.yz;
  vL=aP;
  vNl=aN;
  vN=mat3(uM)*n;
  vC=aC;
  vM=aM;
  gl_Position=aC4.w<.5&&aU2.x*uMr<-63.?vec4(2.,2.,2.,1.):uVP*w;
  vP0=uVPn*w;
  vP1=uPVP*(uPM*vec4(pp,1.));
}
