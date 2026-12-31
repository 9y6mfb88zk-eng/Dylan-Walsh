from gl import *; import time
from PIL import Image
r=Renderer(); o=r.load('test'); F=dict(set=o,eye=(9,-9,7),at=(0,0,1.5),fov=35,refl=(0,.3),fog=(.004,0,.1,.9),dof=(13,60),sprites=[((2,0,3.8),1.,(1.2,.7,.3))])
for i in range(3): t=time.time(); a=r.draw(F); print(time.time()-t)
Image.fromarray(a[...,:3]).save('/root/at/test/gl.png')
