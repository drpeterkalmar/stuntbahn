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
uniform sampler2D uSky;
uniform vec3 uCam;
uniform float uFog,uTime,uGy;
uniform vec4 uEnv,uTp,uTm,uTk,uGh;
float gT=0.,gTu=0.,gTf=0.;
float gHl(vec3 w){
  vec2 d=w.xz-uGh.xy;
  float x=uGh.z*d.x-uGh.w*d.y,z=uGh.w*d.x+uGh.z*d.y;
  return step(.5,dot(uGh.zw,uGh.zw))*step(abs(x),11.8)*step(abs(z),7.3)*step(w.y,uGy+8.44-.2*abs(z));
}
void tun(vec3 w){
  vec2 d=w.xz-uTp.xy;
  float u=dot(d,uTp.zw),v=abs(d.x*uTp.w-d.y*uTp.z);
  gTu=u;
  gTf=step(v,6.7)*smoothstep(-2.,10.,u)*smoothstep(-2.,10.,uTm.x-u);
  gT=gTf*step(w.y,uTm.y+uTm.z*u);
}
vec3 tunL(){
  return vec3(1.,.8,.52)*uTm.w*(.7+.3*cos((gTu-2.)*1.0472));
}
uniform sampler2DShadow uSM0,uSM1;
uniform mat4 uSMat0,uSMat1;
uniform vec4 uSPar,uL[6];
#define SUN uL[0].xyz
#define SUNC uL[1].xyz
#define VEL min(max((vP0.xy/vP0.w-vP1.xy/vP1.w)*.5,-2.),2.)
vec2 skyUV(vec3 d){
  return vec2(atan(d.x,d.z+(d.z<0.?-1e-6:1e-6))*.159155+.5+uEnv.y,sqrt(clamp(d.y,0.,1.)));
}
vec3 sky(vec3 d,float l){
  return textureLod(uSky,skyUV(d),l).rgb;
}
vec3 envR0(vec3 R,float rough);
vec3 envR(vec3 R,float rough){
  vec3 e=envR0(R,rough);
  if(gT>0.)e=mix(e,tunL()*(.05+1.5*smoothstep(.5,.92,R.y)*smoothstep(.75,.3,abs(fract(gTu/6.-.33+R.y*.7)-.5)*2.)),gT);
  return e;
}
vec3 envR0(vec3 R,float rough){
  float l=rough*7.5;
  if(uEnv.x>1.5){
    vec2 p=R.xz/max(R.y,.06);
    float u=dot(p,vec2(-.47,-.88)),v=dot(p,vec2(.88,-.47)),a=smoothstep(2.4,1.6,abs(u)),w=.05+rough*.6;
    vec2 hs=vec2(1.,1.732),hq=vec2(u,v-.07)/.115,ha=mod(hq,hs)-hs*.5,hb=mod(hq-hs*.5,hs)-hs*.5,hg=abs(dot(ha,ha)<dot(hb,hb)?ha:hb);
    float hd=max(dot(hg,hs*.5),hg.x),hw=.07+rough*1.2;
    float hl=length(R.xz)+1e-4,hx=dot(R.xz,vec2(-.47,-.88))/hl,hz=dot(R.xz,vec2(.88,-.47))/hl,tx=12./max(abs(hx),1e-3),tz=(hz>0.?7.1:7.9)/max(abs(hz),1e-3),wt=min(tx,tz),wy=.7+R.y/hl*wt,wx=hx*wt,wz=hz*wt,wr=1./(1.+rough*6.),ww=.05+rough*1.5;
    vec3 wl=vec3(.03,.033,.04)*smoothstep(7.,1.,wy);
    if(tz<tx){
      if(hz>0.)wl+=vec3(2.2,.6,1.6)*smoothstep(ww,0.,abs(wy-.92))*wr;
      else wl+=mix(vec3(.07,.08,.1),vec3(.7,.76,.82),smoothstep(2.5,2.1,abs(wx))*smoothstep(4.4,4.,wy))*smoothstep(5.5,5.,wy);
    }
    else if(hx<0.)wl+=vec3(.3,1.9,2.2)*smoothstep(ww,0.,abs(wy-.92))*wr+vec3(4.,3.85,3.6)*smoothstep(.15+ww,0.,abs(wy-3.55)-1.05)*smoothstep(.2+ww,0.,abs(abs(wz+.2)-3.8)-1.7>0.&&abs(wz+.2)>1.7?min(abs(abs(wz+.2)-3.8)-1.7,9.):0.)/(1.+rough*2.);
    else wl+=vec3(.3,1.9,2.2)*smoothstep(ww,0.,abs(.7+R.y/hl*7.2/hx-2.88))*wr+vec3(.05,.1,.14)*smoothstep(2.6,2.2,wy)*(.6+.4*sin(wz*2.1));
    wl*=step(0.,wy)*smoothstep(.16,.1,rough);
    return mix(vec3(.05,.05,.048),vec3(.03,.032,.036)+a*(vec3(2.2,2.1,1.9)*smoothstep(w,0.,abs(abs(v)-.75)-.03)/(1.+rough*6.)+vec3(.11,.14,.18)*smoothstep(.3,.1,abs(v)))+vec3(3.7,3.9,4.2)*smoothstep(hw,0.,abs(hd-.5))*smoothstep(.66,.58,abs(u))*smoothstep(.56,.5,abs(v-.07))/(1.+rough*6.)+wl*smoothstep(8.,6.5,wy),smoothstep(-.05,.03,R.y));
  }
  vec3 e=sky(nz(vec3(R.x,max(R.y,.015),R.z)),l);
  e=mix(e,vec3(.05,.07,.05)*uL[4].w,.7*uEnv.x*(1.-smoothstep(.0,.2,R.y)));
  return mix(vec3(.09,.095,.105)*uL[4].w,e,smoothstep(-.2-rough*.4,.02,R.y));
}
vec3 fog(vec3 c,vec3 w){
  vec3 v=w-uCam;
  float d=length(v);
  float f=1.-exp(-d*uFog*(1.+uL[3].w*exp(-max(w.y,0.)*.035)));
  f*=1.-.92*gTf*uTk.x;
  vec3 fc=sky(nz(vec3(v.x,.035*d+.001,v.z)),5.5)*uL[4].xyz;
  float s=dot(v,SUN)/max(d,1e-3),s2=max(s,0.);
  s2*=s2;
  fc*=1.+(SUNC-SUNC.g*.8)*((.22*s2+.4*s2*s2*s2-.1*max(-s,0.))*(1.-f*f)*smoothstep(.8,.55,SUN.y));
  return mix(c,fc,f);
}
float fogF(vec3 w){
  float d=length(w-uCam);
  return exp(-d*uFog*2.);
}
vec3 amb(vec3 n){
  vec3 a=mix(uL[3].xyz,uL[2].xyz,n.y*.5+.5);
  if(gT>0.)a=mix(a,tunL()*(.42+.5*n.y+.08*n.y*n.y),gT);
  return a;
}
vec2 sgr(mat4 M,vec3 n){
  mat4 T=transpose(M);
  float l=dot(n,SUN);
  return l<0.?vec2(0.):vec2(dot(n,T[0].xyz),dot(n,T[1].xyz))*length(T[2].xyz)/(dot(T[0].xyz,T[0].xyz)*max(l,.2));
}
float shw(mat4 M,vec3 p,float a,float b){
  vec3 e=p*2.-1.;
  float l=e.z*sqrt((M[0].x*M[0].x+M[1].x*M[1].x+M[2].x*M[2].x)/(M[0].z*M[0].z+M[1].z*M[1].z+M[2].z*M[2].z))*sqrt(max(1.-SUN.y*SUN.y,0.))+e.y*SUN.y;
  return abs(e.z)>.98?0.:smoothstep(b,a,sqrt(e.x*e.x+l*l))*smoothstep(b,a,abs(e.y));
}
float shadow0(vec3 w,vec3 n);
float shadow(vec3 w,vec3 n){
  return gT>.99?0.:shadow0(w,n)*(1.-gT);
}
float shadow0(vec3 w,vec3 n){
  if(uSPar.w<.5)return 1.;
  float an=ign(gl_FragCoord.xy+uEnv.w*vec2(47.,17.))*6.2832,s=0.;
  vec4 p=uSMat0*vec4(w+n*.07,1.);
  float k=shw(uSMat0,p.xyz,.76,.94),t=1.;
  if(k>0.){
    vec2 g=sgr(uSMat0,n);
    for(int i=0;i<6;i++){
      float r=sqrt((float(i)+.5)/6.),a=an+float(i)*2.4;
      vec2 o=vec2(cos(a),sin(a))*r*uSPar.x;
      s+=TX(uSM0,vec3(p.xy+o,p.z-.0006+clamp(dot(o,g),-.004,.004)),0.);
    }
    s/=6.;
    if(k>=1.)return s;
  }
  p=uSMat1*vec4(w+n*.07,1.);
  float j=shw(uSMat1,p.xyz,.8,.97);
  if(j>0.){
    vec2 g=sgr(uSMat1,n);
    for(int i=0;i<5;i++){
      float r=sqrt((float(i)+.5)/5.),a=an+float(i)*2.4;
      vec2 o=vec2(cos(a),sin(a))*r*uSPar.y;
      t+=TX(uSM1,vec3(p.xy+o,p.z-.0002+clamp(dot(o,g),-.01,.01)),0.);
    }
    t=mix(1.,(t-1.)/5.,j);
  }
  return mix(t,s,k);
}
in vec2 vU;
out vec4 o;
uniform sampler2D uC,uA,uD,uVl,uAO;
uniform mat4 uP,uIP,uV,uIV;
uniform vec4 uRes,uQ;
float lz(float d){
  return uP[3][2]/(-ZN(d)-uP[2][2]);
}
vec3 vp(vec2 u,float d){
  vec4 p=uIP*vec4(u*2.-1.,ZN(d),1.);
  return p.xyz/p.w;
}
void main(){
  vec4 c=texture(uC,vU);
  c=vec4(fin(c.rgb),min(max(c.a,0.),1.));
  float dp=texture(uD,vU).r;
  if(DS(dp)>=1.){
    o=vec4(c.rgb,1.);
    return;
  }
  vec4 a=texture(uA,vU);
  float cls=a.a*3.,ao=1.;
  vec3 Pv=vp(vU,dp);
  if(uQ.y>.5){
    ivec2 b=ivec2(gl_FragCoord.xy*.5-.5);
    vec2 f=fract(gl_FragCoord.xy*.5-.5);
    float s=0.,w=0.;
    for(int i=0;i<4;i++){
      ivec2 of=ivec2(i&1,i>>1);
      vec2 t=texelFetch(uAO,b+of,0).rg;
      float k=(of.x==1?f.x:1.-f.x)*(of.y==1?f.y:1.-f.y)/(.03+abs(t.g+Pv.z)/(-Pv.z*.03+.04))+1e-4;
      s+=t.r*k;
      w+=k;
    }
    ao=s/w;
    if(cls>.5&&cls<1.5)ao=max(ao,.55);
    if(cls<1.5||cls>2.5)c.rgb*=mix(1.,ao,.92)*mix(vec3(1.),vec3(.96,.98,1.04),1.-ao);
  }
  float k=c.a;
  if(k>.004){
    float rough=texture(uVl,vU).z;
    vec3 Vd=nz(Pv),Nw=nz(a.xyz*2.-1.);
    float n0=ign(gl_FragCoord.xy+uQ.z*vec2(47.,17.)),n1=ign(gl_FragCoord.yx+uQ.z*vec2(31.,59.)+71.);
    vec3 Nv=nz(mat3(uV)*Nw+(vec3(n0,n1,fract(n0*7.+n1*3.))-.5)*rough*.1*uQ.w);
    vec3 R=reflect(Vd,Nv);
    vec3 Rw=mat3(uIV)*R;
    tun((uIV*vec4(Pv,1.)).xyz);
    vec3 fb=envR(Rw,rough*.7),rc=fb;
    float maxD=R.z>0.?min(180.,(-.35-Pv.z)/R.z):180.;
    vec3 P0=Pv+Nv*(.02-Pv.z*.002),P1=P0+R*maxD;
    vec4 H0=uP*vec4(P0,1.),H1=uP*vec4(P1,1.);
    float k0=1./H0.w,k1=1./H1.w;
    vec2 S0=H0.xy*k0*.5+.5,S1=H1.xy*k1*.5+.5;
    float z0=P0.z*k0,z1=P1.z*k1;
    vec2 dS=S1-S0;
    float tE=1.;
    if(dS.x>0.)tE=min(tE,(1.-S0.x)/dS.x);
    else if(dS.x<0.)tE=min(tE,-S0.x/dS.x);
    if(dS.y>0.)tE=min(tE,(1.-S0.y)/dS.y);
    else if(dS.y<0.)tE=min(tE,-S0.y/dS.y);
    float pxl=length(dS*uRes.xy)*tE;
    if(pxl>3.){
      int NS=int(uQ.x);
      float t=0.,tp=0.,zp=P0.z,hit=0.,oc=-1.;
      for(int i=0;i<64;i++){
        if(i>=NS)break;
        tp=t;
        float f=(float(i)+.25+mix(.5,n0,uQ.w)*.75)/float(NS);
        t=tE*f*(.22+.78*f);
        vec2 u=S0+dS*t;
        float zr=mix(z0,z1,t)/mix(k0,k1,t),zs=lz(textureLod(uD,u,0.).r),dz=zs-zr;
        float th=.3-zs*.05+abs(zr-zp)*1.3;
        if(dz>(cls>.5&&cls<1.5?0.:.25)&&(oc<0.||dz<th)&&textureLod(uA,u,0.).a>.9){
          zp=zr;
          continue;
        }
        if(dz>0.&&oc<0.)oc=t;
        if(dz>0.&&dz<th){
          float lo=tp,hi=t;
          for(int j=0;j<5;j++){
            float tm=(lo+hi)*.5;
            vec2 u2=S0+dS*tm;
            float zr2=mix(z0,z1,tm)/mix(k0,k1,tm);
            if(lz(textureLod(uD,u2,0.).r)>zr2)hi=tm;
            else lo=tm;
          }
          t=hi;
          hit=1.;
          break;
        }
        zp=zr;
      }
      float lodr=log2(1.+rough*pxl*t*.45);
      if(hit>.5){
        vec2 hu=S0+dS*t;
        vec2 e=smoothstep(vec2(0.),vec2(.05),hu)*smoothstep(vec2(0.),vec2(.05),1.-hu);
        rc=mix(fb,textureLod(uC,hu,min(lodr,6.)).rgb,e.x*e.y);
      }
      else if(oc>=0.)rc=mix(fb,textureLod(uC,S0+dS*oc,min(lodr+2.5,6.)).rgb,.65);
      else if(tE<1.){
        vec2 u=clamp(S0+dS*tE,uRes.zw,1.-uRes.zw);
        float de=textureLod(uD,u,0.).r,zr=mix(z0,z1,tE)/mix(k0,k1,tE);
        if(DS(de)<1.&&lz(de)>zr)rc=mix(fb,textureLod(uC,u,min(lodr+2.,6.)).rgb,.55);
      }
    }
    c.rgb+=fin(rc)*k*mix(1.,ao,.6);
  }
  o=vec4(fin(c.rgb),1.);
}
