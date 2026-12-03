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
layout(location=1)in vec4 aQ;
uniform mat4 uVP;
uniform vec3 uR,uU,uCam;
uniform vec4 uL[6];
uniform vec4 uLP[8],uLC[8];
uniform vec3 uLD[8];
uniform vec4 uLK;
out vec3 vQ,vC,vW,vA;
void main(){
  vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  vQ=vec3(c,aQ.y);
  vec3 w=aP.xyz+(uR*c.x+uU*(c.y*aQ.w))*aP.w;
  gl_Position=uVP*vec4(w,1.);
  vA=vec3(aQ.x,gl_Position.w,aP.w);
  vW=w;
  vec3 v=nz(aP.xyz-uCam),vL=vec3(0.);
  float ph=max(dot(v,uL[0].xyz),0.);
  ph*=ph;
  ph*=ph;
  for(int i=0;i<8;i++){
    if(float(i)>=uLK.x)break;
    vec3 L=uLP[i].xyz-aP.xyz;
    float d2=dot(L,L),k=uLP[i].w;
    if(uLC[i].w<=0.||d2>14400.)continue;
    L*=inversesqrt(max(d2,1e-4));
    float cs=dot(-L,uLD[i]),a=1./(1.+d2*.08);
    if(k>.5)a+=uLK.y*(.3+.7*smoothstep(.9,.995,cs))*smoothstep(14400.,4900.,d2)/(1.+d2*.012);
    else if(k>-.9&&k<0.)a=(uLK.y>1.?12.:7.)/(1.+d2*.4);
    vL+=uLC[i].rgb*(uLC[i].w*smoothstep(k,1.,cs)*a);
  }
  vC=uL[2].rgb*(.86+.2*c.y*uU.y)+uL[1].rgb*(.05+.5*ph*ph)+min(vL*.09,vec3(.8));
}
