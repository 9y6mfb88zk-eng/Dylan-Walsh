"""2D graphics layer (skia): titles, callouts, timelines, documents, charts. All times in seconds local to the shot."""
import skia, numpy as np, math, random
FD='/root/at/fonts/'; W,H=1920,1080
IV=(241,233,216);OR=(209,139,82);TE=(82,125,130);TL=(127,178,184);GR=(112,119,125);BK=(17,24,32);RD=(196,64,48)
_tf={}
def F(n,z):
    if n not in _tf: _tf[n]=skia.Typeface.MakeFromFile(FD+n+'.ttf')
    f=skia.Font(_tf[n],z); f.setSubpixel(True); f.setEdging(skia.Font.Edging.kAntiAlias); return f
BC,BM,MO,HA,BB='barlow-condensed-600','barlow-500','ibm-plex-mono-500','caveat-700','barlow-condensed-700'
def col(c,a=1.): return skia.Color(int(c[0]),int(c[1]),int(c[2]),int(255*max(0,min(1,a))))
def pt(c,a=1.,w=0,**k):
    p=skia.Paint(AntiAlias=True,Color=col(c,a))
    if w: p.setStyle(skia.Paint.kStroke_Style); p.setStrokeWidth(w); p.setStrokeCap(skia.Paint.kRound_Cap); p.setStrokeJoin(skia.Paint.kRound_Join)
    return p
def ez(t): t=max(0,min(1,t)); return 1-(1-t)**3
def io(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def win(t,a,b,fi=.5,fo=.4): return io((t-a)/fi)*io((b-t)/fo)
class O:
    def __init__(s,arr): s.s=skia.Surface(arr,colorType=skia.kRGBA_8888_ColorType) if False else skia.Surface.MakeRasterDirect(skia.ImageInfo.Make(W,H,skia.kRGBA_8888_ColorType,skia.kPremul_AlphaType),arr); s.c=s.s.getCanvas()
    def text(s,x,y,t,f,z,c=IV,a=1.,al='l',sp=0,sh=.55):
        if a<=.003: return 0
        fo=F(f,z); w=sum(fo.measureText(ch)+sp for ch in t)-sp if sp else fo.measureText(t)
        if al=='c': x-=w/2
        elif al=='r': x-=w
        if sh>0:
            p=pt((0,0,0),a*sh); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,z*.10+2)); s._t(x,y+z*.03,t,fo,p,sp)
        s._t(x,y,t,fo,pt(c,a),sp); return w
    def _t(s,x,y,t,fo,p,sp):
        if not sp: s.c.drawString(t,x,y,fo,p); return
        for ch in t: s.c.drawString(ch,x,y,fo,p); x+=fo.measureText(ch)+sp
    def tw(s,t,f,z,sp=0): fo=F(f,z); return sum(fo.measureText(c)+sp for c in t)-sp if sp else fo.measureText(t)
    def line(s,x0,y0,x1,y1,c=OR,a=1.,w=3): s.c.drawLine(x0,y0,x1,y1,pt(c,a,w))
    def rect(s,x,y,w,h,c=BK,a=1.,r=0,sw=0): s.c.drawRoundRect(skia.Rect.MakeXYWH(x,y,w,h),r,r,pt(c,a,sw))
    def circ(s,x,y,r,c=OR,a=1.,w=0): s.c.drawCircle(x,y,r,pt(c,a,w))
    def poly(s,P,c=OR,a=1.,w=3,close=False,dash=None):
        if len(P)<2: return
        q=skia.Path(); q.moveTo(*P[0]); [q.lineTo(*p) for p in P[1:]]; 
        if close: q.close()
        p=pt(c,a,w)
        if dash: p.setPathEffect(skia.DashPathEffect.Make(list(dash),0))
        s.c.drawPath(q,p)
    def dim(s,a): s.c.drawRect(skia.Rect.MakeWH(W,H),pt(BK,a))
    def grad(s,a,h=360,top=False):
        y0,y1=(0,h) if top else (H,H-h); p=skia.Paint(Shader=skia.GradientShader.MakeLinear([skia.Point(0,y0),skia.Point(0,y1)],[col((6,10,15),a),col((6,10,15),0)])); s.c.drawRect(skia.Rect.MakeXYWH(0,min(y0,y1),W,h),p)
    def soft(s,x,y,w,h,a=.5,r=60):
        p=pt((5,9,13),a); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,r)); s.c.drawRect(skia.Rect.MakeXYWH(x,y,w,h),p)
    def save(s): s.c.save()
    def restore(s): s.c.restore()
def wrap(o,t,f,z,w):
    L=[];l=''
    for k in t.split(' '):
        if o.tw((l+' '+k).strip(),f,z)>w and l: L.append(l); l=k
        else: l=(l+' '+k).strip()
    return L+[l]
# ---- graphic components: fn(o,t,...)
def trace(o,x,y,L,t,c=OR,a=1.,w=4):
    """AFTERTRACE signature: a line that draws itself, ending in a node"""
    k=ez(t/.7); o.line(x,y,x+L*k,y,c,a,w); o.circ(x+L*k,y,7,c,a); o.circ(x,y,4,c,a)
def loc(o,t,title,sub='',t0=.35,t1=5.,y=930):
    a=win(t,t0,t1)
    if a<=0: return
    q=t-t0; o.soft(70,y-70,max(o.tw(title,BB,62,2),o.tw(sub,MO,27))+60,140,.62*a,34); trace(o,96,y+54 if sub else y+26,170,q,a=a); o.text(96+18*(1-ez(q/.7)),y,title,BB,62,IV,a,sp=2)
    if sub: o.text(96,y+34,sub,MO,26,OR,a*io((q-.25)/.4))
def person(o,t,name,role,t0=.4,t1=5.4,note='ILLUSTRATIVE FIGURE · NOT A LIKENESS',y=900,right=False):
    a=win(t,t0,t1)
    if a<=0: return
    q=t-t0;x=1824 if right else 96;al='r' if right else 'l'; w=max(o.tw(name,BB,70,1),o.tw(role,BM,32)); o.soft(x-w-20 if right else x-26,y-86,w+50,200,.45*a,46)
    if right: k=ez(q/.7);o.line(x,y+18,x-190*k,y+18,OR,a,4);o.circ(x-190*k,y+18,7,OR,a)
    else: trace(o,x,y+18,190,q,a=a)
    o.text(x,y,name,BB,70,IV,a,al); o.text(x,y+60,role,BM,32,IV,a*io((q-.2)/.4)*.92,al)
    if note: o.text(x,y+98,note,MO,19,TL,a*io((q-.35)/.4)*.95,al)
def recon(o,t,T,txt='ILLUSTRATIVE RECONSTRUCTION',t1=None):
    a=win(t,.3,t1 or min(T-.2,5.))*.9
    if a>0: o.circ(1812-o.tw(txt,MO,20)-14,69,5,OR,a); o.text(1824,76,txt,MO,20,IV,a,'r')
def call(o,t,p,txt,sub='',dx=120,dy=-90,t0=0,t1=99,c=OR,z=36,dot=1):
    """callout to projected point"""
    if p is None: return
    a=win(t,t0,t1,.35,.3)
    if a<=0: return
    x,y=p[0],p[1]; k=ez((t-t0)/.5); w=max(o.tw(txt,BC,z,.5),o.tw(sub,MO,21) if sub else 0)
    a*=io((x+150)/110)*io((W+150-x)/110)*io((y+150)/110)*io((H+150-y)/110)  # anchor well out of frame: let go
    if a<=0: return
    ex,ey=x+dx*k,y+dy*k; al='l' if dx>=0 else 'r'; s=1 if dx>=0 else -1
    ex=max(12,min(ex,W-40-w-28)) if s>0 else min(W-12,max(ex,40+w+28)); ey=max(62,min(H-50-(30 if sub else 0),ey))  # keep the label inside the frame
    X0=ex if dx>=0 else ex-w-14; o.soft(X0-2,ey-z*.8,w+22,z*1.05+(34 if sub else 0),.82*a*k,14)
    if dot: o.circ(x,y,6,c,a); o.circ(x,y,6+10*((t*0.8)%1),c,a*(1-(t*.8)%1)*.7,2)
    o.poly([(x,y),(ex,ey),(ex+s*18*k,ey)],c,a,2.5); b=a*io((t-t0-.2)/.35); o.text(ex+s*28,ey+z*.33,txt,BC,z,IV,b,al,sp=.5)
    if sub: o.text(ex+s*28,ey+z*.33+30,sub,MO,21,c if c!=GR else IV,b,al)
def clock(o,t,h0,h1,T,t0=.2,t1=None,lab='',sec=False,k=None):
    """time-of-night clock, h in decimal hours; interpolates h0->h1"""
    a=win(t,t0,t1 or T-.1,.4,.3)
    if a<=0: return
    h=h0+(h1-h0)*(io((t-t0)/(T-t0-.6)) if k is None else k); hh=int(h);mm=int((h-hh)*60+1e-6);ss=int((((h-hh)*60)%1)*60+1e-6)%60; s=f'{hh:02}:{mm:02}'+(f':{ss:02}' if sec else '')
    o.soft(70,52,(330 if sec else 250),130 if lab else 90,.45*a,36); o.text(96,122,s,MO,72,IV,a); 
    if lab: o.text(98,160,lab,BC,30,OR,a,sp=1.5)
NIGHT_EV=[(2+30/60,'POLICE HELICOPTER BACK AT BASE'),(4+43/60,'RADAR CONTACT'),(5+16/60,'ON THE ROOF'),(5+38/60,'DOOR GIVES WAY'),(5+42/60,'THEY TURN BACK'),(6.25,'ARNINGE')]
def nightbar(o,t,h,T,t0=.3,ev=NIGHT_EV):
    a=win(t,t0,T-.1,.4,.3)
    if a<=0: return
    x0,x1,y=96,1824,1014; X=lambda q:x0+(x1-x0)*(q-2.25)/(7.25-2.25); o.grad(.62*a,190); o.line(x0,y,x1,y,GR,a*.7,2)
    for q in range(5): o.line(X(3+q),y-7,X(3+q),y+7,GR,a*.8,2); o.text(X(3+q),y+34,f'{3+q:02}:00',MO,18,GR,a,'c')
    o.line(x0,y,X(h),y,OR,a,4); o.circ(X(h),y,9,OR,a); o.circ(X(h),y,9+12*((t*.7)%1),OR,a*(1-(t*.7)%1)*.6,2)
    for q,n in ev: 
        if q<=h+.001: o.circ(X(q),y,5,IV,a)
def big(o,t,num,unit='',sub='',t0=.3,t1=6,x=960,y=560,z=230,al='c',c=IV,count=None,fmt=None):
    a=win(t,t0,t1)
    if a<=0: return
    q=t-t0
    if count is not None: v=count[0]+(count[1]-count[0])*ez(q/1.4); num=(fmt or '{:,.0f}').format(v).replace(',','\u202f' if 0 else ' ')
    w=o.tw(num,BB,z,0); ww=max(w,o.tw(unit,BC,z*.25,3)); o.soft((x-ww/2 if al=='c' else x)-30,y-z*.8,ww+60,z*1.25+(60 if sub else 0),.66*a,50); o.text(x,y,num,BB,z,c,a,al)
    if unit: o.text(x,y+z*.30,unit,BC,z*.25,OR,a*io((q-.3)/.4),al,sp=3)
    if sub: o.text(x,y+z*.30+z*.24,sub,BM,34,IV,a*io((q-.55)/.4)*.9,al)
def quote(o,t,txt,who,t0=.3,t1=7,x=150,y=430,w=1300,z=70):
    a=win(t,t0,t1,.6)
    if a<=0: return
    L=wrap(o,txt,BC,z,w); h=len(L)*z*1.16; o.soft(x-70,y-z-40,w+150,h+150,.55*a,70); k=ez((t-t0)/.8); o.line(x-36,y-z*.8,x-36,y-z*.8+(h+40)*k,OR,a,5)
    for i,l in enumerate(L): o.text(x,y+i*z*1.16,l,BC,z,IV,a*io((t-t0-.12*i)/.5))
    o.text(x,y+h+14,who,MO,26,OR,a*io((t-t0-.5)/.5))
def bars(o,t,rows,t0=.4,x=300,y=360,w=1200,h=110,gap=60,title='',src='',mx=None,t1=99):
    a=win(t,t0,t1)
    if title: o.text(x,y-90,title,BB,58,IV,a)
    mx=mx or max(r[1] for r in rows)
    for i,(n,v,c) in enumerate(rows):
        k=ez((t-t0-.3-i*.35)/1.1); Y=y+i*(h+gap); o.rect(x,Y,w,h,(40,50,58),.55*a,6); L=max(6,w*v/mx*k); o.rect(x,Y,L,h,c,a*min(1,k*4),6); o.text(x+4,Y-14,n,BC,34,IV,a*min(1,k*3),sp=.5); o.text(x+max(L,0)+26 if v/mx<.8 else x+L-26,Y+h*.70,f'{int(round(v*k)):,}'.replace(',',' '),BB,h*.62,IV,a*min(1,k*3),'l' if v/mx<.8 else 'r')
    if src: o.text(x,y+len(rows)*(h+gap)+6,src,MO,21,GR,a)
def tline(o,t,evs,t0=.4,y=560,x0=210,x1=1710,dt=.8,t1=99,z=34,title=''):
    """events: (label, text)"""
    a=win(t,t0,t1); n=len(evs); k=max(0,min(1,(t-t0)/(dt*max(1,n-1)+.4))); o.line(x0,y,x0+(x1-x0)*k,y,OR,a,4)
    if title: o.text(x0,y-190,title,BB,58,IV,a)
    for i,(l,tx) in enumerate(evs):
        X=x0+(x1-x0)*(i/(n-1) if n>1 else 0); b=a*io((t-t0-dt*i)/.4); up=i%2==0; o.circ(X,y,11*b,IV,b); o.circ(X,y,18,OR,b,3); o.text(X,y-44,l,MO,30,OR,b,'c')
        for j,ln in enumerate(tx.split('\n')): o.text(X,y+66+j*z*1.12,ln,BC,z,IV,b,'c')
def sheet(o,t,title,lines,x=1080,y=140,w=700,h=820,t0=.3,t1=99,hl=(),stamp='',rot=1.2,foot='ILLUSTRATIVE DOCUMENT · NOT A FACSIMILE',ht=0.8):
    a=win(t,t0,t1,.6)
    if a<=0: return
    k=ez((t-t0)/.8); o.save(); o.c.translate(x+w/2,y+h/2+60*(1-k)); o.c.rotate(rot*k); o.c.translate(-w/2,-h/2)
    p=pt((0,0,0),.55*a); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,26)); o.c.drawRect(skia.Rect.MakeXYWH(8,18,w,h),p); o.rect(0,0,w,h,(236,227,207),a,3); o.line(48,118,w-48,118,(150,140,122),a,2); o.text(48,92,title,BB,46,BK,a,sh=0)
    Y=172
    for i,l in enumerate(lines):
        b=a*io((t-t0-.35-.10*i)/.4)
        if i in hl: tw=o.tw(l,BM,30); q=ez((t-t0-ht-.35*list(hl).index(i))/.6); o.rect(44,Y-30,(tw+14)*q,42,OR,.45*a,3)
        if l=='~': 
            r=random.Random(i+int(w)); o.line(48,Y-9,48+(w-96)*r.uniform(.6,1),Y-9,(170,160,142),b,8); Y+=30; continue
        o.text(50,Y,l,BM,30,(30,36,42),b,sh=0); Y+=48
    if stamp: 
        o.save(); o.c.translate(w-240,h-190); o.c.rotate(-9); b=a*io((t-t0-1.2)/.2); o.rect(-120,-44,330,84,RD,b*.8,8,5); o.text(45,16,stamp,BB,48,RD,b*.85,'c',sp=2,sh=0); o.restore()
    if foot: o.text(48,h-30,foot,MO,16,(120,112,98),a,sh=0)
    o.restore()
def bullets(o,t,items,times,x=140,y=330,z=50,title='',t1=99,gap=1.5):
    if title: a=win(t,.2,t1); o.soft(x-30,y-165,max([o.tw(title,BB,58)]+[o.tw(q,BC,z)+76 for q in items])+60,165+len(items)*z*gap,.62*a,40); o.text(x,y-90,title,BB,58,IV,a); trace(o,x,y-62,160,t-.2,a=a)
    for i,(s,q) in enumerate(zip(items,times)):
        a=win(t,q,t1,.45); Y=y+i*z*gap; o.soft(x-10,Y-z*.9,o.tw(s,BC,z)+76,z*1.25,.72*a,16) if a>0 else 0
        if a>0: o.circ(x+8,Y-z*.32,8,OR,a); o.text(x+40+16*(1-ez((t-q)/.5)),Y,s,BC,z,IV,a)
def chapter(o,t,T,n,title,sub):
    a=win(t,.3,T-.1,.6,.5); k=ez((t-.3)/1.1); o.soft(200,380,1200,360,.5*a,90); o.text(300,470,n,MO,34,OR,a,sp=6); o.text(300,590,title,BB,124,IV,a*io((t-.55)/.6),sp=2); o.line(300,640,300+620*k,640,OR,a,5); o.circ(300+620*k,640,9,OR,a); o.text(300,704,sub,BM,38,IV,a*io((t-1.1)/.6)*.9)
def logo(o,x,y,z,a=1.,k=1.,c=IV,mark=True):
    """AFTERTRACE mark: 'A' whose crossbar is a trace line running out to a node"""
    if mark:
        s=z; o.poly([(x,y+s),(x+s*.42,y),(x+s*.84,y+s)],c,a,s*.13); L=s*(.62+.95*k) ; o.line(x+s*.20,y+s*.64,x+s*.20+L*k,y+s*.64,OR,a,s*.09); o.circ(x+s*.20+L*k,y+s*.64,s*.11,OR,a)
def wordmark(o,x,y,z,a=1.,c=IV,al='c',sp=None): return o.text(x,y,'AFTERTRACE',BB,z,c,a,al,sp=z*.16 if sp is None else sp)
