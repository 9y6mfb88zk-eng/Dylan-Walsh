cd /root/at/pl; for w in a b; do (LP_NUM_THREADS=1 timeout 110 /root/at/venv/bin/python thumbs.py $w 2>&1 | grep -v -i "EGL\|font" | tail -3) & done; wait
/root/at/venv/bin/python -c "
from PIL import Image
M=Image.new('RGB',(1920,640)); 
for i,w in enumerate('ab'): I=Image.open(f'/root/at/test/thumb_{w}.png'); M.paste(I.resize((960,540)),(i*960,0)); M.paste(I.resize((168,94)),(i*960+20,543))
M.save('/root/at/test/thumbs.jpg')"
