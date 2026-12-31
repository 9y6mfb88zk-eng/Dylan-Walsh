import sys,glob,os
from PIL import Image
u,a,b,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
f=[x for x in sorted(glob.glob(f'/root/at/test/sh/*_{u}.jpg')) if a<=int(os.path.basename(x)[:3])<b]
M=Image.new('RGB',(1920,270*((len(f)+3)//4)))
for i,x in enumerate(f): M.paste(Image.open(x).resize((480,270)),((i%4)*480,(i//4)*270))
M.save(f'/root/at/test/{out}.jpg',quality=88); print(len(f))
