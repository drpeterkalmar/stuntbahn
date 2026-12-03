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
uniform mat4 uVP;
uniform vec3 uCam,uCv,uHd;
uniform float uTime;
uniform vec4 uRes,uSw,uHl,uTp,uTm,uPc;
uniform vec2 uSn;
out vec4 vQ;
out vec3 vS;
void main(){
  int id=gl_VertexID/6,c=gl_VertexID%6;
  float fx=(c==1||c==2||c==4)?1.:-1.,fy=(c==2||c==4||c==5)?1.:0.,f=float(id),fr=1.+1.6*uSw.w*step(.4,fract(f*.5));
  vec3 B=vec3(22.,13.,22.)*fr,h=fract(f*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  h=fract((h.xxy+h.yzz)*h.zyx);
  vec3 rv=mix(mix(vec3(1.2,-8.5-3.*h.x,.6),vec3(.7,-1.1-.9*h.x,.4),uSn.x),uSw.xyz*(.7+.6*h.y)+vec3(0.,-1.3-1.3*h.x,0.),uSw.w),fw=vec3(uVP[0][3],0.,uVP[2][3]),C=uCam+fw/max(length(fw),1e-4)*7.*fr;
  vec3 p0=h*B+rv*uTime+uSn.x*vec3(sin(uTime*.9+f),0.,cos(uTime*.7+f*1.7))*.45;
  vec3 p=C+mod(p0-C+B*.5,B)-B*.5;
  vec3 q=p-(rv-uCv)*mix(.032,.008-.002*uSw.w,uSn.x);
  vec2 td=p.xz-uTp.xy;
  float tu=dot(td,uTp.zw);
  vec4 a=uVP*vec4(p,1.),b=uVP*vec4(q,1.);
  if(a.w<.3||b.w<.3||(tu>0.&&tu<uTm.x&&abs(td.x*uTp.w-td.y*uTp.z)<5.6&&p.y<uTm.y+3.+uTm.z*tu)){
    gl_Position=vec4(2.,2.,2.,1.);
    vQ=vec4(0.);
    vS=vec3(0.);
    return;
  }
  vec2 na=a.xy/a.w,nb=b.xy/b.w,dir=(nb-na)*uRes.xy;
  float len=length(dir),l0=max(len,1e-3),mr=min(uRes.x,uRes.y),hw=mr*.00105*(1.+2.2/max(a.w,1.)),cv=min(1.,90./(len+30.));
  dir=len>1e-3?dir/len:vec2(0.,1.);
  if(uSn.x>.5){
    float tr=mr*.021/a.w,lo=max(1.25,mr*.0014),sr=max(tr,lo);
    hw=min(sr+mr*.05*max(1./a.w-.083,0.),mr*.02);
    len=min(len,sr*(8.+4.*uSw.w));
    cv=clamp(tr/lo,.45,1.)*pow(1.+.2*len/hw,-.7)*sr/hw*sqrt(max(sr/hw,0.));
  }
  else cv*=clamp(a.w*.2,.3,1.)*mix(1.,.55,smoothstep(8.,24.,a.w));
  vec3 pv=uPc.xyz-uCam,pe=p-uCam;
  cv*=mix(1.,smoothstep(1.2,2.1,length(pe-pv*clamp(dot(pe,pv)/max(dot(pv,pv),1e-3),0.,1.15))),uPc.w);
  vec3 ef=abs(p-C)/(B*.5),lv=p-uHl.xyz;
  float L=.5*len/hw,ld=length(lv);
  vec4 e=mix(a,b,fy*len/l0);
  e.xy+=(vec2(-dir.y,dir.x)*fx+dir*(fy*2.-1.)*uSn.x)*uRes.zw*2.*hw*e.w;
  gl_Position=e;
  float dd=length(p-uCam);
  vS=vec3(fy*(L+2.)-1.,L,uHl.w*smoothstep(.82,.97,dot(lv,uHd)/max(ld,.1))/(1.+ld*ld*.006));
  vQ=vec4(fx,e.w,smoothstep(1.2,3.6,dd)*smoothstep(1.,.7,max(ef.x,max(ef.y,ef.z)))*(.5+.5*h.z)*cv,fy);
}
