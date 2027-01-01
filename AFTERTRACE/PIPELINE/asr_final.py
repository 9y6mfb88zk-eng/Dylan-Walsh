"""Listens to the finished film: cuts the sound out at each planned narration time and compares what is heard, music and effects included, with the script. asr_final.py k n step"""
import sys,json,re,difflib,subprocess,sherpa_onnx,numpy as np
F='/root/at/out/AFTERTRACE_The_Helicopter_Heist_1080p24.mp4'; D='/root/at/asr/sherpa-onnx-whisper-small.en/small.en-'
B=json.load(open('/root/at/test/beats.json')); k,n,st=map(int,sys.argv[1:4]); w=lambda t:re.findall(r"[a-z0-9']+",t.lower())
R=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=D+'encoder.int8.onnx',decoder=D+'decoder.int8.onnx',tokens=D+'tokens.txt',num_threads=1,language='en')
for b in list(B)[::st][k::n]:
    t,d=B[b]; a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-ss',f'{t-.15:.3f}','-t',f'{min(d+.3,28.5):.3f}','-i',F,'-vn','-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,'f4'); s=R.create_stream(); s.accept_waveform(16000,a); R.decode_stream(s); x=json.load(open(f'/root/at/narr/{b}.json'))['text']; h=s.result.text.strip(); print(json.dumps(dict(beat=b,at=round(t,1),ratio=round(difflib.SequenceMatcher(None,w(x),w(h)).ratio(),3),script=x,heard=h),ensure_ascii=False),flush=True)
print('END',flush=True)
