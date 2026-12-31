from lineup import *
r=Renderer(); o=r.load('lineup'); I=np.eye(4)[None]
def T(x,y,z=0,yaw=0,n=3): return np.array([T4(R('z',yaw),(x,y,z))]*n)
A=[dict(mesh=loadchar(r,n),B=T(x,y,0,a),pp=(0,0,1)) for n,x,y,a in (('police',-6,2,-40),('audi',-2.8,0,-40),('truck',7.5,6,-40),('toyota',.6,-1.5,-40),('policevan',-8,8,-30),('boat',5,-3,-60),('heli',0,8,-55),('toolbox',2.5,-5,-20),('dog',1.8,-5.2,-60),('sack',3.2,-5,0))]
A+=[dict(mesh=loadchar(r,n),B=solve(p,(x,y,0),a),pp=(0,0,1)) for n,x,y,a,p in (('pilot',-.6,-5,-20,talk(1)),('undercover',-1.6,-5,20,stand(2)),('prosecutor',.4,-5,0,crossed(1)))]
F=dict(set=o,eye=(-3,-19,6),at=(0,2,1),fov=36,actors=A,refl=(0,.3),fogc=(.012,.018,.026),fog=(.005,0,.1,.9),lights=[dict(p=(-6,-12,9),c=(1,.8,.6),e=140,r=1),dict(p=(9,2,9),c=(.4,.6,1),e=120,r=1)])
Image.fromarray(r.draw(F)[...,:3]).save('/root/at/test/v.png')
