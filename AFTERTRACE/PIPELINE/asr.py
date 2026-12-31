"""Narration check: transcribe every beat and compare with the script. asr.py k n"""
import sys,json,glob,re,difflib,sherpa_onnx,soundfile as sf
from scipy.signal import resample_poly
D='/root/at/asr/sherpa-onnx-whisper-small.en/small.en-'
R=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=D+'encoder.int8.onnx',decoder=D+'decoder.int8.onnx',tokens=D+'tokens.txt',num_threads=1,language='en')
k,n=int(sys.argv[1]),int(sys.argv[2]); w=lambda t:re.findall(r"[a-z0-9']+",t.lower())
for f in sorted(glob.glob('/root/at/narr/*.wav'))[k::n]:
    j=json.load(open(f[:-3]+'json')); a,sr=sf.read(f,dtype='float32'); a=resample_poly(a,2,3).astype('float32'); s=R.create_stream(); s.accept_waveform(16000,a[:16000*29]); R.decode_stream(s); h=s.result.text
    print(json.dumps(dict(i=f[-8:-4],r=round(difflib.SequenceMatcher(None,w(j['text']),w(h)).ratio(),3),t=j['text'],h=h.strip(),peak=round(float(abs(a).max()),3)),ensure_ascii=False),flush=True)
