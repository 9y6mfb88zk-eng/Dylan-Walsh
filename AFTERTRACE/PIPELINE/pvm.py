from pv import *
r=Renderer(); V=eval(open('/root/at/pl/views.txt').read()); names=[n for n in sys.argv[2:] if os.path.exists(f'/root/at/sets/{n}.npz')]; I=[]
for n in names:
    c,k=V[n]; I.append(Image.fromarray(shot(r,n,c,**k)).resize((960,540)))
M=Image.new('RGB',(1920,540*((len(I)+1)//2)))
for i,x in enumerate(I): M.paste(x,((i%2)*960,(i//2)*540))
M.save(f'/root/at/test/pvm_{sys.argv[1]}.png'); print(names)
