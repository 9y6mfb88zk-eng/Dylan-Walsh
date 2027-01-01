import sys,os,re,json,numpy as np, soundfile as sf; sys.path.insert(0,os.path.dirname(__file__)); from script import N,SAY
import onnxruntime as ort
from kokoro_onnx.tokenizer import Tokenizer
S=os.environ.get('KOKORO_DIR',os.path.join(os.path.dirname(os.path.abspath(__file__)),'../cache/tts'))+'/'
# kokoro.onnx (Kokoro-82M v1.0, Apache 2.0) + voice .bin files from the npm package 'kokoro-js'
D=os.path.join(os.path.dirname(__file__),'../../AUDIO/narration'); os.makedirs(D,exist_ok=True)
tk=Tokenizer(); so=ort.SessionOptions(); so.intra_op_num_threads=4; sess=ort.InferenceSession(S+'kokoro.onnx',so)
V=lambda n:np.fromfile(S+f'dl_kokoro-js/package/voices/{n}.bin','<f4').reshape(-1,1,256)
voice=V('bm_george')*.72+V('bm_lewis')*.16+V('am_michael')*.12
def ph(t):
    parts=re.split('('+'|'.join(sorted(SAY,key=len,reverse=True))+')',t); return ' '.join(SAY[p] if p in SAY else tk.phonemize(p.strip(),'en-gb') if re.search('[a-zA-Z]',p) else p.strip() for p in parts if p.strip()).replace(' ,',',').replace(' .','.')
def say(t,speed):
    p=ph(t); ids=tk.tokenize(p); a=sess.run(None,dict(input_ids=np.array([[0,*ids,0]],np.int64),style=voice[len(ids)].astype('f4'),speed=np.array([speed],'f4')))[0].ravel(); return a,p
def trim(a,th=.004):
    k=np.nonzero(np.abs(a)>th)[0]; return a[max(0,k[0]-700):k[-1]+2200]
if __name__=='__main__':
    out={}; only=set(sys.argv[1:])
    for i,t in N:
        f=f'{D}/{i}.wav'
        if only and i not in only and os.path.exists(f): continue
        sents=[s.strip() for s in re.findall(r'[^.?!]+(?:\.\.\.|[.?!])+',t)]; A=[]
        for k,s in enumerate(sents):
            a,p=say(s,dict([('54',.74),('34',.80)]).get(i,.90)); a=trim(a); A+= [a,np.zeros(int(24000*(.42 if len(s)>24 else .34)*(1.5 if s.endswith('...') else 1)),'f4')]
        a=np.concatenate(A[:-1]); sf.write(f,a,24000); print(i,round(len(a)/24000,2),flush=True)
