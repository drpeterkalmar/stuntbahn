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
uniform vec3 uR,uU;
uniform vec4 uLP[8],uLC[8];
uniform vec3 uLD[8];
uniform vec4 uLK;
out vec3 vQ,vW,vL;
out vec2 vA;
void main(){
  vQ=vec3(aQ.xy,aQ.w);
  vec2 c=aQ.xy;
  if(aQ.w<-4.2&&aQ.w>=-8.){
    float th=(floor((-4.5-aQ.w)*10.6667)+.5)*.0981748;
    vec2 e=vec2(cos(th),sin(th));
    c=vec2(e.x*c.x-e.y*c.y*.385,e.y*c.x+e.x*c.y*.385);
  }
  vec3 w=aP.xyz+(uR*c.x+uU*c.y)*aP.w;
  vW=w;
  gl_Position=uVP*vec4(w,1.);
  vA=vec2(aQ.z*(aQ.w<0.?mix(.3,1.,smoothstep(110.,16.,gl_Position.w)):1.),gl_Position.w);
  vL=vec3(0.);
  if(aQ.w<0.){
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
    vL=min(vL*.1,vec3(.5));
  }
}
