import sys; sys.path.insert(0,'/root/at')
from tts import *
P={'Västberga':'vˈɛstbˌæɹjə','Norrtälje':'nˈɔɹtˌɛljə','Myttinge':'mˈɪtɪŋə','Skeppsholmen':'ʃˈɛpshˌɔlmən','Eriksson':'ˈɛɹɪksən','Goran':'ɡˈɔɹɑn','Bojovic':'bˈɔjəvɪʧ','Charbel':'ʃˈɑɹbɛl','Charro':'ʃˈɑɹO','Södergran':'sˈɜdəɹɡɹˌɑn','Mikael':'mˈɪkɑˌɛl','Görts':'jˈɜɹts','Leif':'lˈAf','Jonas':'jˈunɑs','Hildeby':'hˈɪldəbˌi','Johan':'jˈuɑn','Petersson':'pˈAtəɹsən','Norsborg':'nˈɔɹsbˌɔɹi','Kanaan':'kˈɑnəˌɑn','Mälaren':'mˈɛlɑɹən','Arninge':'ˈɑɹnɪŋə','Södertörn':'sˈɜdəɹtˌɜɹn','Svea':'svˈAə','Silbersky':'sˈɪlbəɹskˌi','kronor':'kɹˈOnɔɹ','Panaxia':'pənˈæksiə','Safa':'sˈɑfə','Kadhum':'kˈɑdəm','Malmö':'mˈælmˌɜ','Bell 206':'bˈɛl tˈu O sˈɪks','E4':'ˈi fˈɔɹ','Lindgren':'lˈɪndɡɹən','Oskar':'ˈɑskəɹ'}
MIX={'michael':.7,'onyx':.3}
def mark(t):
    for k,v in P.items():
        t=re.sub(r"\b"+re.escape(k)+r"('s)?\b",lambda m:f"[{m.group(0)}](/{v}{'z' if m.group(1) else ''}/)",t)
    return t
def trim(a):
    e=np.convolve(np.abs(a),np.ones(240)/240,'same'); i=np.where(e>.004)[0]
    return a[max(0,i[0]-480):i[-1]+1900]
O='/root/at/narr'; os.makedirs(O,exist_ok=True)
def run(lines):
    for l in lines:
        m=re.match(r'\[(\w+)\] (.*)',l)
        if not m: continue
        i,t=m.groups(); h=hashlib.md5((t+str(MIX)+'.92').encode()).hexdigest()[:10]; f=f'{O}/{i}.wav'; j=f'{O}/{i}.json'
        if os.path.exists(j) and json.load(open(j))['h']==h: continue
        sents=re.findall(r"[^.?!]+[.?!]+",t); ch=[];cur=''
        for s in sents:
            if len(cur)+len(s)>230 and cur: ch.append(cur);cur=''
            cur+=s
        ch.append(cur); out=[];pos=0;cues=[];ph=[]
        for c in ch:
            a,p=synth(mark(c.strip()),MIX,.92); a=trim(a); ph.append(p)
            ss=re.findall(r"[^.?!]+[.?!]+",c); ln=[len(x) for x in ss]; k=0
            for x,n in zip(ss,ln): cues.append([round((pos+len(a)*k/sum(ln))/24000,2),x.strip()]); k+=n
            out+=[a,np.zeros(int(24000*.38),np.float32)]; pos+=len(a)+int(24000*.38)
        a=np.concatenate(out[:-1]); sf.write(f,a,24000); json.dump(dict(h=h,text=t,dur=len(a)/24000,cues=cues,ph=' '.join(ph)),open(j,'w'),ensure_ascii=False)
        print(i,round(len(a)/24000,1),flush=True)
if __name__=='__main__':
    L=open('/home/user/Dylan-Walsh/AFTERTRACE/SCRIPT/script.txt',encoding='utf8').read().split('\n')
    n,k=int(sys.argv[1]),int(sys.argv[2]); L=[l for l in L if l.startswith('[')]; run(L[k::n])
