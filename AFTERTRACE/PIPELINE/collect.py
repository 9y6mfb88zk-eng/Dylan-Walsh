"""Copies working files into the delivery folders."""
import shutil,glob,os,subprocess,json,csv
A='/home/user/Dylan-Walsh/AFTERTRACE/'; W='/root/at/'
def mk(*d): [os.makedirs(A+x,exist_ok=True) for x in d]
mk('BLENDER/MINIATURES','BLENDER/CUTAWAYS','ASSETS/TEXTURES','ASSETS/PICTURES','ASSETS/MAPS','ASSETS/CHARACTERS','AUDIO/narration_beats')
CUT={'depotcut'}
import sys; sys.path.insert(0,W+'pl'); import film; film.load(); used=sorted({s['set'] for s in film.SH})
for n in used: shutil.copy(W+f'blend/set_{n}.blend',A+('BLENDER/CUTAWAYS/' if n in CUT else 'BLENDER/MINIATURES/')+f'{n}.blend')
for f in glob.glob(W+'img/*.png'): b=os.path.basename(f); shutil.copy(f,A+('ASSETS/MAPS/' if 'map' in b else 'ASSETS/PICTURES/')+b)
import numpy as np; from PIL import Image
z=np.load(W+'tex.npz',allow_pickle=True)
for k in z.files:
    t=z[k]
    if t.ndim==2 and min(t.shape)>=64: Image.fromarray((np.clip(t,0,1)*255 if t.dtype.kind=='f' else t).astype('uint8')).save(A+f'ASSETS/TEXTURES/{k}.png')
    elif t.ndim==3 and t.dtype!='<U10':
        for i,q in enumerate(t): Image.fromarray((np.clip(q,0,1)*255 if q.dtype.kind=='f' else q).astype('uint8')).save(A+f'ASSETS/TEXTURES/{z["n"][i]}.png')
for w,n,br in (('voice','narration','128k'),('music','music','160k'),('sfx','sound_design','160k'),('mix','final_mix','224k')):
    src=W+f'aud/{w}.flac' if w!='mix' else W+'aud/mix_tp.wav'; subprocess.run(['ffmpeg','-y','-loglevel','error','-i',src,'-c:a','aac','-b:a',br,'-ar','48000',A+f'AUDIO/{n}.m4a'],check=True)
for b in film.B: 
    f=W+f'narr/{b}.wav'
    if os.path.exists(f): subprocess.run(['ffmpeg','-y','-loglevel','error','-i',f,'-c:a','flac',A+f'AUDIO/narration_beats/{b}.flac'],check=True)
print('sets',len(used),'pictures',len(os.listdir(A+'ASSETS/PICTURES')),'textures',len(os.listdir(A+'ASSETS/TEXTURES')),'beats',len(os.listdir(A+'AUDIO/narration_beats')))
