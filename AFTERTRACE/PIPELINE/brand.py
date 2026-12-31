"""AFTERTRACE brand kit: logo (SVG+PNG), profile picture, channel banner, watermark, palette files, guidelines."""
import skia,numpy as np,json,os,shutil,sys
import ov; from ov import *
B='/home/user/Dylan-Walsh/AFTERTRACE/BRAND/'
for d in('LOGO','PALETTE','FONTS','CHANNEL'): os.makedirs(B+d,exist_ok=True)
def cv(w,h,bg=None):
    s=skia.Surface(w,h); c=s.getCanvas(); c.clear(skia.Color(*bg) if bg else 0); return s,c
def P(c,w): p=pt(c,1,w); return p
def mark(c,x,y,s,a=IV,b=OR):
    p=skia.Path(); p.moveTo(x,y+s); p.lineTo(x+s*.42,y); p.lineTo(x+s*.84,y+s); q=P(a,s*.13); q.setStrokeJoin(skia.Paint.kMiter_Join); c.drawPath(p,q)
    c.drawLine(x+s*.20,y+s*.64,x+s*1.22,y+s*.64,P(b,s*.09)); c.drawCircle(x+s*1.22,y+s*.64,s*.11,pt(b))
def word(c,x,y,z,a=IV,sp=.16,f=BB):
    fo=F(f,z)
    for ch in 'AFTERTRACE': c.drawString(ch,x,y,fo,pt(a)); x+=fo.measureText(ch)+z*sp
    return x-z*sp
def ww(z,sp=.16): fo=F(BB,z); return sum(fo.measureText(c)+z*sp for c in 'AFTERTRACE')-z*sp
def save(s,n): s.makeImageSnapshot().save(B+n,skia.kPNG)
def txt(c,x,y,t,f,z,a,sp=0,al='l'):
    fo=F(f,z); w=sum(fo.measureText(k)+sp for k in t)-sp
    if al=='c': x-=w/2
    for k in t: c.drawString(k,x,y,fo,pt(a)); x+=fo.measureText(k)+sp
    return w
for n,bg,a in(('dark',BK,IV),('light',IV,BK),('transparent_ivory',None,IV),('transparent_charcoal',None,BK)):
    s,c=cv(1024,1024,bg); mark(c,235,262,470,a); save(s,f'LOGO/mark_{n}.png')
    z=250; w=ww(z); s,c=cv(int(w+560),460,bg); mark(c,60,128,205,a); word(c,390,318,z,a); save(s,f'LOGO/lockup_{n}.png')
    s,c=cv(1700,640,bg); w=ww(240); X=850-w/2; word(c,X,330,240,a); c.drawLine(X,404,X+w,404,P(OR,10)); c.drawCircle(X+w,404,18,pt(OR)); txt(c,850,500,'EVERY STORY LEAVES A TRAIL.',MO,50,a,8,'c'); save(s,f'LOGO/stacked_{n}.png')
def svg(fn,w,h,bg,body): open(B+fn,'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">'+(f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else '')+body+'</svg>')
def smark(x,y,s,a): return f'<path d="M{x} {y+s}L{x+s*.42:.1f} {y}L{x+s*.84:.1f} {y+s}" fill="none" stroke="{a}" stroke-width="{s*.13:.1f}" stroke-linecap="round" stroke-linejoin="miter"/><path d="M{x+s*.2:.1f} {y+s*.64:.1f}H{x+s*1.22:.1f}" stroke="#D18B52" stroke-width="{s*.09:.1f}" stroke-linecap="round"/><circle cx="{x+s*1.22:.1f}" cy="{y+s*.64:.1f}" r="{s*.11:.1f}" fill="#D18B52"/>'
def gpath(t,x,y,z,sp):
    from fontTools.ttLib import TTFont; from fontTools.pens.svgPathPen import SVGPathPen; from fontTools.pens.transformPen import TransformPen
    f=TTFont(FD+BB+'.ttf'); gs=f.getGlyphSet(); cm=f.getBestCmap(); k=z/f['head'].unitsPerEm; pen=SVGPathPen(gs)
    for ch in t: g=gs[cm[ord(ch)]]; g.draw(TransformPen(pen,(k,0,0,-k,x,y))); x+=g.width*k+z*sp
    return pen.getCommands()
for n,a in(('ivory','#F1E9D8'),('charcoal','#111820')):
    svg(f'LOGO/mark_{n}.svg',1024,1024,None,smark(235,262,470,a))
    try:
        d=gpath('AFTERTRACE',390,318,250,.16)
        if d: svg(f'LOGO/lockup_{n}.svg',int(ww(250)+560),460,None,smark(60,128,205,a)+f'<path d="{d}" fill="{a}"/>')
    except Exception as e: print('svg text',e)
# channel art
s,c=cv(800,800,BK)
g=skia.GradientShader.MakeRadial((400,330),560,[skia.Color(34,48,60),skia.Color(*BK),skia.Color(8,12,17)],[0,.65,1]); c.drawRect(skia.Rect.MakeWH(800,800),skia.Paint(Shader=g)); mark(c,196,222,356); save(s,'CHANNEL/profile_picture_800.png')
s,c=cv(150,150,None); mark(c,26,34,80); save(s,'CHANNEL/video_watermark_150.png')
bg='/root/at/test/banner_bg.png'
s,c=cv(2560,1440,BK)
if os.path.exists(bg):
    im=skia.Image.open(bg); c.drawImageRect(im,skia.Rect.MakeWH(2560,1440),skia.SamplingOptions(skia.CubicResampler.Mitchell()))
g=skia.GradientShader.MakeLinear([(0,0),(0,1440)],[skia.Color(17,24,32,90),skia.Color(17,24,32,150),skia.Color(17,24,32,110)],[0,.5,1]); c.drawRect(skia.Rect.MakeWH(2560,1440),skia.Paint(Shader=g))
z=210; w=ww(z); X=1280-w/2
sh=pt((0,0,0),.6); sh.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,60)); c.drawRect(skia.Rect.MakeXYWH(X-60,540,w+120,330),sh)
word(c,X,728,z); c.drawLine(X,772,X+w,772,P(OR,8)); c.drawCircle(X+w,772,15,pt(OR)); txt(c,1280,846,'EVERY STORY LEAVES A TRAIL.',MO,42,IV,7,'c'); save(s,'CHANNEL/banner_2560x1440.png')
# palette
PAL=[('Midnight charcoal','#111820','Backgrounds, frames, night'),('Archive ivory','#F1E9D8','Type, paper, key light'),('Evidence orange','#D18B52','Key connections only: the trace line, proven links, the logo node'),('Signal teal','#527D82','Data, maps, secondary graphics'),('Steel grey','#70777D','Labels, inactive or acquitted, structure')]
json.dump([dict(name=a,hex=b,use=u) for a,b,u in PAL],open(B+'PALETTE/palette.json','w'),indent=1)
open(B+'PALETTE/palette.css','w').write(':root{\n'+''.join(f"  --{a.lower().replace(' ','-')}: {b};\n" for a,b,_ in PAL)+'}\n')
open(B+'PALETTE/AFTERTRACE.gpl','w').write('GIMP Palette\nName: AFTERTRACE\nColumns: 5\n#\n'+''.join('%d %d %d\t%s\n'%(*[int(b[i:i+2],16) for i in(1,3,5)],a) for a,b,_ in PAL))
s,c=cv(2000,700,BK)
for i,(a,b,u) in enumerate(PAL):
    q=tuple(int(b[k:k+2],16) for k in(1,3,5)); c.drawRect(skia.Rect.MakeXYWH(i*400,0,400,480),pt(q)); 
    txt(c,i*400+24,540,a,BC,36,IV); txt(c,i*400+24,590,b,MO,28,OR)
c.drawRect(skia.Rect.MakeXYWH(3,3,394,474),pt(GR,1,2)); save(s,'PALETTE/palette.png')
for f in('barlow-condensed-600','barlow-condensed-700','barlow-500','ibm-plex-mono-500','caveat-700'): shutil.copy(FD+f+'.ttf',B+'FONTS/')
open(B+'FONTS/LICENCES.md','w').write('# Fonts\n\nBarlow and Barlow Condensed (The Barlow Project Authors), IBM Plex Mono (IBM Corp.) and Caveat (The Caveat Project Authors) are all published under the SIL Open Font License 1.1, which allows use in video, print and web, including commercially. Licence text: https://openfontlicense.org\n\n| Role | Font |\n|---|---|\n| Titles, names, numbers | Barlow Condensed 600/700 |\n| Captions, sentences | Barlow 500 |\n| Times, places, sources, labels | IBM Plex Mono 500 |\n| Handwritten notes inside the miniature sets only | Caveat 700 |\n')
open(B+'BRAND_GUIDELINES.md','w').write('''# AFTERTRACE brand guidelines

**Tagline:** EVERY STORY LEAVES A TRAIL.

## The mark
An open "A" whose crossbar does not stop at the letter. It runs on, as a trace, to a node: the thing the trail leads to. The orange line is always the crossbar plus the node, and nothing else in the mark is orange.

- Clear space: the height of the crossbar node on every side, at least.
- Minimum size: 24 px high on screen for the mark, 120 px wide for the lockup.
- Use ivory on charcoal first. Charcoal on ivory is the only light version.
- Do not outline, tilt, add glow to, or recolour the mark.

## Colour
| Name | Hex | Use |
|---|---|---|
'''+''.join(f'| {a} | `{b}` | {u} |\n' for a,b,u in PAL)+'''
Orange means "this is connected". It is not decoration: if a viewer sees orange in a map, wall or chart, that is the link being talked about.

## The look of the films
1. **Miniature worlds.** Every place is a physical-looking model on a dark studio floor, seen from three-quarter height, lit by its own lamps and windows.
2. **Cutaways.** Buildings open up so the viewer can follow a route. Structure is explained, method is not.
3. **Faceless figures.** Smooth ivory porcelain heads and hands, tailored clothes, natural movement. Who a figure is comes from wardrobe, posture and a caption, never from a face. Real people are always captioned "illustrative figure, not a likeness".
4. **Working evidence.** Maps, notes and photographs live inside the scene, on a cork wall under warm lamps. Handwriting there may only state facts the film itself sources.
5. **No presenter.** The narrator is never on screen.

## Labels
- `ILLUSTRATIVE RECONSTRUCTION` on staged moments
- `ILLUSTRATIVE FIGURE · NOT A LIKENESS` under real names
- `ILLUSTRATIVE DOCUMENT · NOT A FACSIMILE` on any document we drew

## Motion
Slow, motivated camera moves: approach, reveal, follow. Overlays draw on like a trace, left to right, 0.4 to 0.7 seconds, and leave quickly. Hard cuts inside a scene, dips to charcoal between chapters.

## Sound
A single calm narrator. Restrained electronic textures under the voice, never over it. Diegetic ambience for every miniature. No imitation of real emergency audio.

## Language
Say who said it. Keep allegation, finding and open question apart, on screen and in the voice.
''')
print('brand ok')
