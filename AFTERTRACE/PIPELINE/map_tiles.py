import math,subprocess,io,numpy as np,os
from PIL import Image
def tx(lon,z): return (lon+180)/360*2**z
def ty(lat,z): r=math.radians(lat); return (1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*2**z
z=10; x0,x1=int(tx(17.55,z)),int(tx(18.95,z)); y0,y1=int(ty(59.83,z)),int(ty(59.17,z)); print(x0,x1,y0,y1,(x1-x0+1)*(y1-y0+1))
os.makedirs('tiles',exist_ok=True); from concurrent.futures import ThreadPoolExecutor
def g(a):
    x,y=a; f=f'tiles/o{x}_{y}.png'
    if not os.path.exists(f): subprocess.run(['curl','-sS','-m','30','-o',f,f'https://tile.openstreetmap.org/{z}/{x}/{y}.png','-A','documentary-map-mask/1.0'])
    return a
with ThreadPoolExecutor(2) as e: L=list(e.map(g,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]))
W=Image.new('RGB',(256*(x1-x0+1),256*(y1-y0+1)))
for x,y in L: W.paste(Image.open(f'tiles/o{x}_{y}.png').convert('RGB'),((x-x0)*256,(y-y0)*256))
W.save('map.png'); print(W.size); 
P=dict(depot=(59.2980,18.0130),norr=(59.7328,18.6964),myt=(59.4000,18.4667),gravel=(59.2560,17.8080),kanaan=(59.3480,17.8480),arninge=(59.4600,18.1350),skepp=(59.3270,18.0840),burger=(59.4620,18.1180),police=(59.3290,18.0430),arlanda=(59.6500,17.9300))
import json; json.dump({k:((tx(b,z)-x0)*256,(ty(a,z)-y0)*256) for k,(a,b) in P.items()}|{'size':W.size,'mpp':156543.03*math.cos(math.radians(59.45))/2**z},open('map.json','w')); print(open('map.json').read())
W.resize((W.width,W.height)).save('/root/at/test/map.png')
