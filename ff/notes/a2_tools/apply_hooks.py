#!/usr/bin/env python3
"""Wendet die vorgeschlagenen Einhaengepunkte auf eine KOPIE von ws.min.js an (Original bleibt unveraendert).
Jeder Anker muss genau 1x vorkommen (assert)."""
import sys
SRC = '/home/hermes/dev/fastfable-ref/ws.min.js'
import os
DST = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ws.ffx.min.js')  # Kopie, nie das Original
s = open(SRC, encoding='utf-8').read()

PRELUDE = r'''var FFX={
cuts:[],            /* [[s0,s1],...] Fahrbahn+Bankett+Leitplanken in (s0,s1] weg */
bumps:[],           /* [[s0,s1,h],...] sin^2-Huegel der Mittellinie (konsistent fuer Mesh+Terrain+Physik) */
loops:[],           /* [{s:..,r:..,w:..,shift:..}] Demo-Looping im Chunk-Mesh */
cut:function(s){for(var i=0;i<this.cuts.length;i++)if(s>this.cuts[i][0]&&s<=this.cuts[i][1])return 1;return 0},
track:function(){var i,j,b,u;for(j=0;j<this.bumps.length;j++)for(b=this.bumps[j],i=Math.ceil(b[0]/DS);i<=Math.floor(b[1]/DS)&&i<k;i++)u=Math.sin(Math.PI*(i*DS-b[0])/(b[1]-b[0])),g[i]+=b[2]*u*u},
chunk:function(B,c,s0,s1){for(var j=0;j<this.loops.length;j++){var L=this.loops[j];if(L.s>=s0&&L.s<s1)FFX.loop(B,L)}},
loop:function(B,L){var p=at(L.s,0),h=p[3],ch=Math.cos(h),sh=Math.sin(h),N=96,R=L.r,W=L.w/2,i,a,f,y,o,cx,cy,cz,nx,ny,nz,l,r,pv=null,ring=[];
 for(i=0;i<=N;i++){a=i/N*6.2832;f=R*Math.sin(a);y=R*(1-Math.cos(a))+.03;o=L.shift*(i/N-.5);
  cx=p[0]+sh*f+ch*o;cz=p[2]+ch*f-sh*o;cy=p[1]+y;nx=-sh*Math.sin(a);ny=Math.cos(a);nz=-ch*Math.sin(a);
  l=B.v(cx-ch*W,cy,cz+sh*W,nx,ny,nz,.3,.3,.31,0,0,0);r=B.v(cx+ch*W,cy,cz-sh*W,nx,ny,nz,.3,.3,.31,0,0,0);
  pv&&B.quad(pv[0],pv[1],r,l);pv=[l,r];ring.push([cx-ch*(W+.15),cy-ny*.25,cz+sh*(W+.15)-0,cx+ch*(W+.15),cy-ny*.25,cz-sh*(W+.15)])}
 for(i=0;i<N;i++){var A=ring[i],C=ring[i+1];
  Ar(B,A[0],A[1],A[2],.12,C[0],C[1],C[2],.12,6,[.5,.52,.55],[.5,.52,.55],4);
  Ar(B,A[3],A[4],A[5],.12,C[3],C[4],C[5],.12,6,[.5,.52,.55],[.5,.52,.55],4);
  if(i%8==0&&A[1]>p[1]+1){Ar(B,A[0],A[1],A[2],.1,A[0],we(A[0],A[2])-.2,A[2],.14,6,[.42,.43,.45],[.42,.43,.45],12);
   Ar(B,A[3],A[4],A[5],.1,A[3],we(A[3],A[5])-.2,A[5],.14,6,[.42,.43,.45],[.42,.43,.45],12)}}}
};
'''

def rep(old, new):
    global s
    c = s.count(old)
    assert c == 1, (c, old)
    s = s.replace(old, new)

rep('var t=function(){"use strict";', PRELUDE + 'var t=function(){"use strict";')
# (1) Fahrbahn-Quads im s-Intervall weglassen (te)
rep('if(t)for(r=0;r<6;r++)a.quad(n[t-1][r+1],n[t-1][r],c[r],c[r+1]);n.push(c)}',
    'if(t&&!FFX.cut(e))for(r=0;r<6;r++)a.quad(n[t-1][r+1],n[t-1][r],c[r],c[r+1]);n.push(c)}')
# (2) Mittellinien-Hoehen nach Strecken-Init patchen (vor A/R/L/S/z-Init, vor Ct-Cache)
rep('y[k-1]=y[0]}()', 'y[k-1]=y[0]}(),FFX.track()')
# (3) Bankett-Streifen (Land) im Intervall weglassen
rep('if(!(Math.abs(2*r+1-SJ)<17||I(2*r)||I(2*r+2)))', 'if(!(Math.abs(2*r+1-SJ)<17||I(2*r)||I(2*r+2)||FFX.cut(2*r+2)))')
# (4) Leitplanken/Zaun im Intervall weglassen
rep('function X(t,r){return t>=et||r>0&&or(t)?0:', 'function X(t,r){return t>=et||r>0&&or(t)||FFX.cut(t)?0:')
rep('function rt(t,r){return t>=et||r>0&&or(t)?0:', 'function rt(t,r){return t>=et||r>0&&or(t)||FFX.cut(t)?0:')
# (5) Zusatz-Geometrie in den Chunk-Builder (Worker) einspeisen
rep('Jn(s,c,t,u,v),{B:yr(s,t),V:yr(c,t),s0:u,s1:v}', 'Jn(s,c,t,u,v),FFX.chunk(s,t,u,v),{B:yr(s,t),V:yr(c,t),s0:u,s1:v}')
open(DST, 'w', encoding='utf-8').write(s)
print('ok', DST, len(s))
