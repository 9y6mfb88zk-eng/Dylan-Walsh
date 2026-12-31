from kit import *
s=Set('test',1024,32,world=(.01,.015,.025))
s.box(0,0,-.3,10,10,.3,'plinth',top='paving'); s.box(-2,2,0,3,3,5,'brick'); s.box(-2,.49,1,.8,.02,1.2,'winw'); s.cyl((2,0,0),(2,0,4),.06,'dsteel'); s.point(2,0,3.8,'#ffb060',120); s.probes(-4,-4,.5,4,4,2,3,3,2); s.bake()
