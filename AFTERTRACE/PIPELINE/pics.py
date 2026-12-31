"""stills used as textures inside sets (CCTV, surveillance photos, evidence pictures, region map)"""
import sys; sys.path.insert(0,'/root/at/pl')
import os; os.makedirs('/root/at/img',exist_ok=True)
import film; from film import *; from gl import Renderer; from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageOps
IMD='/root/at/img/'
def shot(R,set_,cam,fn=None,**o):
    s=dict(key='a101',set=set_,cam=cam,fn=fn,o=dict(o,hand=0),i=0,f0=0,f1=240,T=10.,h='x'); return Image.fromarray(frame(R,s,60)[...,:3])
def grey(im,w=640,h=360,cap='',tint=('#050b0d','#cfe8e6'),noise=10):
    g=ImageOps.colorize(ImageOps.autocontrast(im.resize((w,h)).convert('L'),1),*tint); a=np.asarray(g).astype(float)+np.random.default_rng(1).normal(0,noise,(h,w,1)); a[::3]*=.86; g=Image.fromarray(np.clip(a,0,255).astype('uint8'))
    if cap: ImageDraw.Draw(g).text((14,h-34),cap,font=ImageFont.truetype('/root/at/fonts/ibm-plex-mono-600.ttf',22),fill='#f1e9d8')
    return g
if __name__=='__main__':
    R=Renderer(); w=sys.argv[1:]
    if not w or 'cctv' in w:
        def h(f): f.heli((-.4,-5.2,13.62),-90,0,0,1,shadow=13.6); f.who('robber1',climb(1),(-6.2,-3.4,13.7),180); f.who('robber2',stand(1),(-3.4,-4.6,13.62),70)
        for n,c,fn in(('cctv_roof','-16.5,-8.4,18.5;-2,-3,13.5;60',h),('cctv_street','-15.5,-10.2,5.2;8,-15.5,0;62',None),('cctv_dock','17.6,-10,5;4,-12,0;66',None),('cctv_pyramid','-13.5,-7,17.5;-6,0,14;58',h),('cctv_east','18.2,9,7;24,-14,0;60',None)): grey(shot(R,'depot',c,fn,expo=2.2),cap={'cctv_roof':'CAM 11  TAK V','cctv_street':'CAM 02  GATA','cctv_dock':'CAM 04  PORT','cctv_pyramid':'CAM 12  TAK','cctv_east':'CAM 07  ÖST'}[n]).save(IMD+n+'.png')
        grey(shot(R,'depotcut','-14.6,-6.8,9.7;-6,1.4,7.2;66',lambda f:(f.grp('facade',0),f.grp('front',0))),cap='CAM 09  ATRIUM').save(IMD+'cctv_atrium.png')
        nw=shot(R,'depot','-34,-44,30;-2,-4,12;26',h,expo=2.).resize((640,360)); d=ImageDraw.Draw(nw); d.rectangle((0,300,640,360),fill='#17202a'); d.rectangle((0,296,640,300),fill='#D18B52'); d.text((20,308),'HELIKOPTERRÅN I VÄSTBERGA',font=ImageFont.truetype('/root/at/fonts/barlow-condensed-700.ttf',38),fill='#f1e9d8'); nw.save(IMD+'news_heli.png')
    if not w or 'surv' in w:
        def b(f):
            y=.62
            f.who('associate',sit(1,1),(-.62,y,0),0);f.who('planner',sit(2,2,hy=25),(0,y,0),0);f.who('pilot',sit(3,3,hy=-20),(.62,y,0),0)
        def b2(f): f.who('associate',talk(1),(-.7,-.7,0),70);f.who('planner',stand(2),(0,-.5,0),0);f.who('pilot',talk(3,2),(.7,-.8,0),-70)
        for n,c,fn in(('surv0','-7,-9,1.7;0,.6,.9;13',b),('surv1','9,-8,1.7;0,-.6,.95;14',b2),('surv3','-3,-9,1.7;.4,.6,1.;9',b)): grey(shot(R,'skepp',c,fn),noise=7,tint=('#0a0d10','#ece4d2')).save(IMD+n+'.png')
        grey(shot(R,'depot','14,-20,2;22,-13,.8;24',lambda f:f.car('peugeot',(22,-13.5,0),40,head=0),expo=3),noise=7,tint=('#0a0d10','#ece4d2')).save(IMD+'surv2.png')
    if not w or 'map' in w:
        im=Image.open('/root/at/research/map.png').convert('RGB'); a=np.asarray(im).astype(int); d=np.abs(a-np.array([170,211,223])).sum(2); wt=(d<30); red=(a[...,0]>200)&(a[...,1]<150)&(a[...,2]<170); o=np.zeros(a.shape,'uint8'); o[:]=(222,210,184); g=np.clip((a.mean(2)-190)/60,0,1)[...,None]; o=(o*(.9+.1*g)).astype('uint8'); o[wt]=(134,164,166); o[red]=(170,92,60); m=Image.fromarray(o).filter(ImageFilter.MedianFilter(3))
        P=json.load(open('/root/at/research/map.json'))
        def crop(x0,y0,x1,y1,W,H,pts=(),z=20):
            c=m.crop((x0,y0,x1,y1)).resize((W,H),Image.LANCZOS); q=ImageDraw.Draw(c); f_=ImageFont.truetype('/root/at/fonts/barlow-condensed-700.ttf',z)
            for k,n in pts: x,y=(P[k][0]-x0)*W/(x1-x0),(P[k][1]-y0)*H/(y1-y0); q.ellipse((x-7,y-7,x+7,y+7),fill='#b0382a',outline='#f1e9d8',width=2); q.text((x+12,y-z*.6),n,font=f_,fill='#1a1f26')
            q.text((8,H-16),'© OpenStreetMap contributors',font=ImageFont.truetype('/root/at/fonts/barlow-500.ttf',11),fill='#4a4a44'); return c
        L=(('depot','VÄSTBERGA'),('norr','NORRTÄLJE'),('myt','MYTTINGE'),('gravel','NORSBORG'),('kanaan','KANAAN'),('arninge','ARNINGE'))
        crop(330,560,1150,872,1380,525,L[:1]+L[2:],24).save(IMD+'regionmap.png'); crop(340,180,1140,745+200,1275,1220,L,30).resize((1275,900)).save(IMD+'regionmap2.png')
    if not w or 'ev' in w:
        def cv(bg='#20262c',W=512,H=320): i=Image.new('RGB',(W,H),bg); return i,ImageDraw.Draw(i)
        F=lambda n,z:ImageFont.truetype('/root/at/fonts/'+n+'.ttf',z)
        i,d=cv('#17323a'); d.line((40,280,160,190,260,210,470,60),fill='#d18b52',width=9); d.ellipse((455,45,485,75),fill='#f1e9d8'); d.text((24,18),'59.30 N  18.01 E',font=F('ibm-plex-mono-600',30),fill='#9fd0dc'); i.save(IMD+'ev_gps.png')
        i,d=cv('#5b5f60'); [d.line((x,20,x+10,310),fill='#c9cdcf',width=16) for x in(170,330)]; [d.line((174,y,336,y),fill='#c9cdcf',width=11) for y in(60,130,200,270)]; [d.ellipse((x,y,x+w_,y+w_),fill='#7a1713') for x,y,w_ in((215,190,16),(250,196,9),(286,262,12))]; i.save(IMD+'ev_ladder.png')
        i,d=cv('#3a4338'); [ (d.rectangle((x,130,x+170,260),fill='#a3241d'),d.rectangle((x-5,112,x+175,134),fill='#17191c'),d.ellipse((x+70,90,x+98,118),fill='#ff3a20')) for x in(60,290)]; i.save(IMD+'ev_box.png')
        i,d=cv('#8d8a80'); [ (d.rounded_rectangle((x,130,x+110,270),24,fill='#17191c'),[d.rounded_rectangle((x+4+k*26,50+abs(k-1.5)*14,x+26+k*26,160),10,fill='#17191c') for k in range(4)]) for x in(100,290)]; i.save(IMD+'ev_glove.png')
        i=Image.new('RGB',(340,540),'#ece6d8'); d=ImageDraw.Draw(i); d.text((170,40),'MOBILBUTIK',font=F('barlow-condensed-700',46),fill='#1a1f26',anchor='mm'); d.text((170,84),'MALMÖ',font=F('ibm-plex-mono-600',26),fill='#1a1f26',anchor='mm')
        for k in range(5): d.text((24,130+k*58),'1 KONTANTTELEFON\n  + SIM ••••%d'%(k+1),font=F('ibm-plex-mono-500',21),fill='#2a2f36')
        d.line((24,430,316,430),fill='#2a2f36',width=2); d.text((24,446),'ILLUSTRATION',font=F('ibm-plex-mono-500',18),fill='#7a7468'); d.text((24,480),'5 ST',font=F('ibm-plex-mono-600',34),fill='#1a1f26'); i.save(IMD+'ev_receipt.png')
        # phone activity plot
        r=np.random.default_rng(4); i,d=cv('#0d1c22',960,540); 
        for k in range(9):
            y=60+k*50; d.line((110,y,930,y),fill='#1f3a42',width=2); d.text((16,y-12),f'TEL {k+1:02}',font=F('ibm-plex-mono-500',22),fill='#9fd0dc'); [d.rectangle((x,y-13,x+r.integers(4,26),y+13),fill='#D18B52' if 380<x<640 else '#527D82') for x in r.integers(120,900,14)]
        i.save(IMD+'phonegraph.png')
