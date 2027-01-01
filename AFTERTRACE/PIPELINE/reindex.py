"""After shots were added or moved: give every finished clip whose content hash is unchanged its new running number; park the rest in shots_old."""
import os,glob,film; film.load(); O='/root/at/shots/'; P='/root/at/shots_old/'; os.makedirs(P,exist_ok=True)
F={}; [F.setdefault(os.path.basename(f).split('_')[1][:8],f) for f in sorted(glob.glob(O+'*_????????.mp4'))+sorted(glob.glob(P+'*_????????.mp4'))]; todo=[];new=0;nf=0
for s in film.SH:
    if s['h'] in F: todo.append((F.pop(s['h']),f"{s['i']:03}_{s['h']}.mp4"))
    else: new+=1; nf+=s['f1']-s['f0']
for a,b in todo: os.replace(a,O+b+'.mv')
for f in F.values(): os.replace(f,P+os.path.basename(f)) if f.startswith(O) else None
for a,b in todo: os.replace(O+b+'.mv',O+b)
print('kept',len(todo),'to render',new,'shots',nf,'frames; parked',len(F))
