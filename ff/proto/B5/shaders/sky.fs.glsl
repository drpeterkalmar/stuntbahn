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
uniform vec4 uK[8];
float fb(vec2 p,int n){
  float a=.5,s=0.;
  for(int i=0;i<9;i++){
    if(i>=n)break;
    s+=a*vno(p);
    p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(11.3,5.7);
    a*=.5;
  }
  return s;
}
float bil(vec2 p,int n){
  float a=.5,s=0.;
  for(int i=0;i<7;i++){
    if(i>=n)break;
    s+=a*(1.-abs(vno(p)*2.-1.));
    p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(3.3,7.1);
    a*=.5;
  }
  return s;
}
float dens(vec2 p,int n){
  vec2 w=vec2(fb(p*.7+vec2(1.7,9.2),3),fb(p*.7+vec2(8.3,2.8),3))-.5;
  p+=w*.4;
  return fb(p,n)*.5+bil(p*1.25+5.,n-2)*.55;
}
void main(){
  float y=vU.y*vU.y,r=sqrt(max(1.-y*y,0.)),a=(vU.x-.5)*6.2831853;
  vec3 d=vec3(sin(a)*r,y,cos(a)*r);
  vec3 sd=nz(uK[0].xyz);
  float sd_=dot(d,sd),sa=max(sd_,0.);
  vec2 p=d.xz/(d.y+.3)*.8+vec2(3.,1.);
  float fine=fb(p*7.+2.,5),c=dens(p,9)+(fine-.5)*.15,c2=dens(p*1.07,7),t=smoothstep(.598,.672,c);
  vec3 grey=uK[1].xyz*(.42+1.25*fb(p*.8+9.,4)),cream=uK[2].xyz*(.8+.4*smoothstep(.66,.85,c)+.12*fine);
  vec3 col=mix(grey,cream,t);
  col=mix(col,grey*1.25,clamp((c-c2)*7.,0.,1.)*t*.75);
  float hi=fb(p*vec2(.3,.7)+vec2(40.,7.),5);
  col=mix(col,uK[3].xyz,smoothstep(.5,.75,hi)*(1.-t)*.6);
  vec3 bl=mix(uK[6].xyz,uK[5].xyz,vU.y)+uK[7].xyz*(uK[6].w*(pow(sa,6.)*.25+pow(sa,60.))+uK[5].w*smoothstep(uK[7].w,uK[7].w+(1.-uK[7].w)*.35,sd_));
  float cv=smoothstep(uK[0].w,uK[0].w+.09,c);
  col=mix(bl,col,cv);
  col*=1.+uK[1].w*pow(sa,2.5);
  float hz=smoothstep(.0,.055,d.y);
  col=mix(uK[4].xyz*(1.+uK[4].w*pow(max(dot(nz(d.xz+1e-4),nz(sd.xz)),0.),2.)),col,hz*.85+.15*smoothstep(0.,.3,d.y));
  o=vec4(fin(col*uK[2].w),(1.-cv)*hz);
}
