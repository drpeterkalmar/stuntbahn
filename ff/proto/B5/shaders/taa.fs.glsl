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
in vec2 vU;
out vec4 o;
uniform sampler2D uC,uH,uVl,uD;
uniform vec4 uRes,uTq;
uniform mat4 uRe;
uniform float uA;
vec3 tm(vec3 c){
  return c/(1.+max(c.r,max(c.g,c.b)));
}
vec3 itm(vec3 c){
  return c/max(1.-max(c.r,max(c.g,c.b)),.004);
}
float ha;
vec3 hist(vec2 uv){
  vec2 p=uv*uRes.xy,tc=floor(p-.5)+.5,f=p-tc,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t0=(tc-1.)*uRes.zw,t3=(tc+2.)*uRes.zw,t12=(tc+w2/w12)*uRes.zw;
  vec4 r=texture(uH,vec2(t12.x,t0.y))*w12.x*w0.y+texture(uH,vec2(t0.x,t12.y))*w0.x*w12.y+texture(uH,t12)*w12.x*w12.y+texture(uH,vec2(t3.x,t12.y))*w3.x*w12.y+texture(uH,vec2(t12.x,t3.y))*w12.x*w3.y;
  r/=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;
  ha=min(max(r.a,0.),1.);
  return max(r.rgb,0.);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 c=tm(fin(texelFetch(uC,p,0).rgb)),m1=vec3(0.),m2=vec3(0.),mn=vec3(9.),mx=vec3(0.);
  float dm=2.;
  ivec2 bo=p,sz=ivec2(uRes.xy)-1;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    ivec2 q=clamp(p+ivec2(i,j),ivec2(0),sz);
    vec3 s=tm(fin(texelFetch(uC,q,0).rgb));
    m1+=s;
    m2+=s*s;
    mn=min(mn,s);
    mx=max(mx,s);
    float d=DS(texelFetch(uD,q,0).r);
    if(d<dm){
      dm=d;
      bo=q;
    }
  }
  vec2 vel=texelFetch(uVl,bo,0).xy;
  if(dm>=1.){
    vec4 q=uRe*vec4(vU*2.-1.,ZF,1.);
    vel=vU-(q.xy/q.w*.5+.5);
  }
  vel=min(max(vel,-2.),2.);
  vec2 hu=vU-vel;
  float al=uA;
  if(!(hu.x>=0.&&hu.x<=1.&&hu.y>=0.&&hu.y<=1.))al=1.;
  vec3 h=min(max(tm(fin(hist(hu))),0.),1.);
  m1/=9.;
  vec3 sg=sqrt(max(m2/9.-m1*m1,0.))*uTq.w;
  vec3 lo=max(m1-sg,mn),hi=min(m1+sg,mx);
  float vl=length(vel*uRes.xy),st=1.-smoothstep(.3,1.5,vl);
  st*=1.-smoothstep(.25,1.,ha*4.-vl);
  vec3 dd=h-m1,ex=max(.5*(hi-lo),1e-4)*(1.+uTq.z*st),ce=.5*(hi+lo);
  dd=h-ce;
  vec3 ra=abs(dd)/ex;
  float mr=max(ra.x,max(ra.y,ra.z));
  if(mr>1.)h=mix(ce+dd/mr,h,uTq.y*st);
  al=max(al,mix(mix(.085,uTq.x,st),.75,clamp((vl-2.)*.035,0.,1.)));
  o=vec4(fin(itm(mix(h,c,al))),min(max(vl*.25,0.),1.));
}
