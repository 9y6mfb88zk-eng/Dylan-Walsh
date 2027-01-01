"""Joins the rendered shots, adds the mix and writes the master MP4. Refuses to run if any shot is missing or has the wrong length."""
import film,subprocess,json,os,sys
from film import *; film.load(); OUTF=sys.argv[1] if len(sys.argv)>1 else '/root/at/out/AFTERTRACE_The_Helicopter_Heist_1080p24.mp4'; os.makedirs(os.path.dirname(OUTF),exist_ok=True)
bad=[]; L=[]
from concurrent.futures import ThreadPoolExecutor
def chk(s):
    fn=f"{OUT}{s['i']:03}_{s['h']}.mp4"
    if not os.path.exists(fn): return (s['key'],'missing')
    n=int(subprocess.run(['ffprobe','-v','error','-select_streams','v','-count_packets','-show_entries','stream=nb_read_packets','-of','csv=p=0',fn],capture_output=True,text=True).stdout.strip().strip(',') or 0)
    return None if n==s['f1']-s['f0'] else (s['key'],n,s['f1']-s['f0'])
with ThreadPoolExecutor(4) as ex: bad=[b for b in ex.map(chk,SH) if b]
if bad: print('NOT READY',len(bad),bad[:20]); sys.exit(1)
open('/root/at/shots/list.txt','w').write(''.join(f"file '{OUT}{s['i']:03}_{s['h']}.mp4'\n" for s in SH))
# true-peak limiter at four times the sample rate, so later re-encoding does not clip
subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/root/at/aud/mix.wav','-af','aresample=192000,alimiter=limit=0.76:attack=4:release=60:level=disabled:latency=1,aresample=48000','-c:a','pcm_s24le','/root/at/aud/mix_tp.wav'],check=True)
N=SH[-1]['f1']
ch=json.load(open('/root/at/test/chapters.json')); C=[(0,'A quarter past five'),(ch['TITLE'],'The Helicopter Heist')]+[(ch[f'CH{i}'],n) for i,n in enumerate(('Before the robbery','The robbery','The disappearing money','The investigation','Arrests and trial','The aftermath','The final questions'),2)]+[(N/24,'')]
open('/root/at/shots/meta.txt','w').write(';FFMETADATA1\ntitle=THE HELICOPTER HEIST: The Robbery That Left Stockholm Stunned\nartist=AFTERTRACE\ncomment=Every story leaves a trail. Illustrative reconstructions. Map data © OpenStreetMap contributors.\n'+''.join(f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={int(a*1000)}\nEND={int(C[i+1][0]*1000)}\ntitle={n}\n' for i,(a,n) in enumerate(C[:-1])))
subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i','/root/at/shots/list.txt','-i','/root/at/aud/mix_tp.wav','-i','/root/at/shots/meta.txt','-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2','-c:v','copy','-c:a','aac','-b:a','320k','-ar','48000','-ac','2','-t',f'{N/24:.6f}','-movflags','+faststart',OUTF],check=True)
print('OK',OUTF,os.path.getsize(OUTF)/1e6,'MB',N,'frames')
