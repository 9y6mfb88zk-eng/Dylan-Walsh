"""Automatic checks of the finished file, beginning to end. qa.py <file> <part k> <parts n>: decodes a slice; qa.py <file> probe"""
import subprocess,sys,json,re
f=sys.argv[1]
if sys.argv[2]=='probe':
    print(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration,size,bit_rate:stream=codec_name,profile,width,height,r_frame_rate,pix_fmt,nb_frames,sample_rate,channels,bit_rate,duration,color_space','-of','json',f],capture_output=True,text=True).stdout); sys.exit()
k,n=int(sys.argv[2]),int(sys.argv[3]); D=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout); a=D*k/n; L=D/n+.5
r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-threads','1','-ss',f'{a:.3f}','-t',f'{L:.3f}','-i',f,'-vf','scale=640:-1,blackdetect=d=0.25:pix_th=0.06:pic_th=0.985,freezedetect=n=0.0004:d=1.5','-af','silencedetect=n=-55dB:d=1.2','-f','null','-'],capture_output=True,text=True).stderr
E=[]
for l in r.split('\n'):
    m=re.search(r'black_start:([\d.]+) black_end:([\d.]+)',l)
    if m: E.append(('black',round(a+float(m[1]),2),round(a+float(m[2]),2)))
    m=re.search(r'freeze_start: ([\d.]+)',l)
    if m: E.append(('freeze',round(a+float(m[1]),2)))
    m=re.search(r'silence_start: ([-\d.]+)',l)
    if m: E.append(('silence',round(a+float(m[1]),2)))
    if re.search(r'error|corrupt|invalid|missing',l,re.I): E.append(('decode',l.strip()[:160]))
fr=re.findall(r'frame=\s*(\d+)',r); print(json.dumps(dict(part=k,start=round(a,1),frames=int(fr[-1]) if fr else 0,events=E)))
