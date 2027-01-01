"""Tower crane (prop). Bone 1 carries the trolley, cable and hook, so it can travel along the jib."""
from veh import B; import numpy as np
Y='#d9a21e'; D='#2a2e33'
def crane(H=8.6,J=11.,C=3.6):
    b=B(); w=.42
    def bar(p,q,r=.045,c=Y): b.cyl(p,q,r,c,.35,n=6)
    def truss(at,N,L,hw):   # square lattice: at(t,i) gives corner i at distance t
        for i in range(4): bar(at(0,i),at(L,i),.055)
        for k in range(N):
            a,c=L*k/N,L*(k+1)/N
            for i in range(4): j=(i+1)%4; bar(at(c,i),at(c,j),.028); bar(at(a,i) if k%2 else at(a,j),at(c,j) if k%2 else at(c,i),.028)
    q=((-w,-w),(w,-w),(w,w),(-w,w)); truss(lambda t,i:(q[i][0],q[i][1],.35+t),10,H-.35,w); b.box((0,0,.18),(1.1,1.1,.18),'#8b8e90',.2)
    b.box((0,0,H+.12),(.62,.62,.12),D); b.box((.62,-.55,H+.62),(.34,.36,.42),Y); b.box((.66,-.92,H+.70),(.28,.012,.26),'#20303a',.9); b.box((.97,-.55,H+.70),(.012,.28,.26),'#20303a',.9)
    top=(0,0,H+2.5); [bar((x*.3,y*.3,H+.2),top,.05) for x in(-1,1) for y in(-1,1)]; z=H+.35
    def jib(s,L,N):
        for y in(-.32,.32): bar((s*.5,y,z),(s*L,y,z),.045)
        bar((s*.5,0,z+.62),(s*(L-.3),0,z+.62),.045)
        for k in range(N):
            a,c=.5+(L-.8)*k/N,.5+(L-.8)*(k+1)/N
            for y in(-.32,.32): bar((s*a,y,z),(s*(a+c)/2,0,z+.62),.024); bar((s*(a+c)/2,0,z+.62),(s*c,y,z),.024)
            bar((s*c,-.32,z),(s*c,.32,z),.024)
    jib(1,J,14); jib(-1,C,4); bar(top,(J*.72,0,z+.62),.022,D); bar(top,(J*.36,0,z+.62),.022,D); bar(top,(-C+.3,0,z+.62),.022,D); [b.box((-C+.5+i*.42,0,z-.35),(.18,.42,.55),'#8b8e90',.15) for i in range(3)]
    b.box((0,0,z-.08),(.3,.36,.06),D,bone=1); b.cyl((0,0,z-.1),(0,0,z-4.3),.018,D,.3,bone=1,n=6); b.box((0,0,z-4.4),(.12,.08,.16),'#c43a22',.4,bone=1); b.cyl((0,0,z-4.5),(0,0,z-4.85),.035,D,.5,bone=1,n=6)
    b.save('crane',lambda V:np.ones(len(V)))
if __name__=='__main__': crane()
