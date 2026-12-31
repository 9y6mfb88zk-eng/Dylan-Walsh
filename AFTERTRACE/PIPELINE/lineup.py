import sys
from gl import *; from anim import *; from kit import Set; from PIL import Image
def loadchar(r,n,d='/root/at/chars'):
    z=np.load(f'{d}/{n}.npz'); return r.mesh(z['V'],z['N'],z['C'],z['G'],z['BI'],z['BW'],z['F'])
if __name__=='__main__':
    names=sys.argv[1].split(','); r=Renderer(ms=int(os.environ.get('MS','0')))
    if not os.path.exists('/root/at/sets/lineup.npz'):
        s=Set('lineup',1024,48,world=(.02,.03,.045)); s.box(0,0,-.2,60,60,.2,'studio'); s.box(-1.5,.9,0,.5,.5,.46,'wood'); s.box(-1.5,.1,.72,1.2,.6,.03,'woodl'); s.area(-3,-4,4,0,0,1,'#ffd9ae',700,1.5); s.area(4,1,3,0,0,1,'#7fb4d8',420,1.5); s.probes(-3,-2,.2,3,2,2,5,3,3); s.bake(blend=False)
    o=r.load('lineup'); t=1.3
    acts=[lambda t:stand(t),lambda t:walk(t,1.3),lambda t:sit(t),lambda t:talk(t),lambda t:walk(t,3.,run=1),lambda t:climb(t),lambda t:crouch(t),lambda t:typing(t)]
    A=[];S=[]
    for i,n in enumerate(names):
        x=(i-(len(names)-1)/2)*.95; p=acts[i%len(acts)](t); A.append(dict(mesh=loadchar(r,n),B=solve(p,(x,0,0),-15),pp=(x,0,1))); S.append((x,0,0,.38,.3,0,.75))
    F=dict(set=o,eye=(0,-5.2,1.6),at=(0,0,.95),fov=float(sys.argv[2]) if len(sys.argv)>2 else 30,actors=A,shadows=S,refl=(0,.3),fogc=(.012,.018,.026),fog=(.02,0,.1,.9),dof=(5.2,14))
    Image.fromarray(r.draw(F)[...,:3]).save('/root/at/test/line.png')
