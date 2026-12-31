import sys,types,re,os,json,hashlib
try:
    import torch
    if not hasattr(torch.jit,'script'): torch.jit.script=lambda f=None,*a,**k:f
except ImportError: pass
import numpy as np,soundfile as sf,onnxruntime as o
from misaki import en,espeak
D='/root/at/tts/kokoro-multi-lang-v1_0/'
so=o.SessionOptions(); so.intra_op_num_threads=int(os.environ.get('T','4'))
S=o.InferenceSession(D+'model.onnx',so)
V=np.fromfile(D+'voices.bin',dtype=np.float32).reshape(-1,510,256)
TOK={}
for l in open(D+'tokens.txt',encoding='utf8'):
    l=l.rstrip('\n'); k,i=l.rsplit(' ',1); TOK[k if k else ' ']=int(i)
G=en.G2P(trf=False,british=False,fallback=espeak.EspeakFallback(british=False))
IDS=dict(fenrir=14,michael=16,onyx=17,puck=18,daniel=24,fable=25,george=26,lewis=27)
def voice(mix): return sum(V[IDS[k]]*w for k,w in mix.items())/sum(mix.values())
def phon(t):
    p=G(t)[0]; bad=set(c for c in p if c not in TOK)
    if bad: print('BAD',bad,t)
    return p
def synth(text,mix,speed=1.0):
    p=phon(text); ids=[TOK[c] for c in p if c in TOK]
    assert len(ids)<505,(len(ids),text)
    st=voice(mix)[len(ids)][None].astype(np.float32)
    a=S.run(None,{S.get_inputs()[0].name:np.array([[0]+ids+[0]],np.int64),S.get_inputs()[1].name:st,S.get_inputs()[2].name:np.array([speed],np.float32)})[0].ravel()
    return a,p
