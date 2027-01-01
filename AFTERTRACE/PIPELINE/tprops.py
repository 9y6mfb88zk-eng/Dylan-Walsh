"""Small close-up props for the suspense shots: cup, padlock, disc cutter (bone 1 = disc), rotating beacon (bone 1 = reflector), wall clock face, bolt."""
from veh import ell
from veh import B; import numpy as np
one=lambda V:np.ones(len(V))
def go():
    b=B(); b.cyl((0,0,0),(0,0,.095),.040,'#d9d2c2',.55,n=40,r2=.044); b.cyl((0,0,.0955),(0,0,.0965),.0405,'#1a0f09',.95,n=40); 
    for i in range(7): a,c=-1.2+i*.4,-1.2+(i+1)*.4; b.cyl((.043+.026*np.cos(a),0,.05+.028*np.sin(a)),(.043+.026*np.cos(c),0,.05+.028*np.sin(c)),.006,'#d9d2c2',.5,n=8) if i<6 else None
    b.save('cup',one)
    b=B(); b.box((0,0,0),(.034,.013,.028),'#b98a3c',.75); b.cyl((0,-.0135,-.004),(0,-.0128,-.004),.008,'#15130f',.3,n=16); b.cyl((-.022,0,.028),(-.022,0,.052),.0055,'#c9ccd0',.85,n=12); b.cyl((.022,0,.028),(.022,0,.052),.0055,'#c9ccd0',.85,n=12)
    for i in range(8): a,c=np.pi*i/8,np.pi*(i+1)/8; b.cyl((.022*np.cos(a),0,.052+.022*np.sin(a)),(.022*np.cos(c),0,.052+.022*np.sin(c)),.0055,'#c9ccd0',.85,n=12)
    b.save('padlock',one)
    b=B(); b.cyl((0,-.004,0),(0,.004,0),.115,'#9aa0a6',.8,n=48,bone=1); b.cyl((0,-.008,0),(0,.008,0),.03,'#22262b',.6,n=20,bone=1)
    for i in range(6): a=i*np.pi/3; b.box((.075*np.cos(a),0,.075*np.sin(a)),(.012,.0045,.012),'#3a3f45',.4,bone=1)
    b.box((.10,.05,.10),(.10,.035,.05),'#b4542a',.35); b.box((.26,.06,.12),(.10,.045,.045),'#1d2024',.4); b.cyl((.30,.06,.165),(.16,.06,.21),.014,'#15171a',.3,n=10)
    for i in range(7): a,c=.15+i*.36,.15+(i+1)*.36; b.cyl((.125*np.cos(a),.0,.125*np.sin(a)),(.125*np.cos(c),.0,.125*np.sin(c)),.014,'#b4542a',.35,n=8)
    b.save('cutter',one)
    b=B(); b.cyl((0,0,0),(0,0,.10),.10,'#c9c4b6',.5,n=64); b.cyl((0,0,.10),(0,0,.102),.092,'#f1ead9',.2,n=64)
    for i in range(12): a=i*np.pi/6; b.box((.076*np.sin(a),.076*np.cos(a),.1035),(.0028 if i%3 else .0045,.008 if i%3 else .011,.0008),'#15171a',.2,rz=-np.degrees(a))
    a=2*np.pi*5.27/12; b.box((.020*np.sin(a),.020*np.cos(a),.1050),(.0036,.030,.0008),'#101215',.2,rz=-np.degrees(a))
    b.box((0,.027,.1070),(.0026,.045,.0008),'#101215',.2,bone=1); b.box((0,.024,.1090),(.0011,.052,.0007),'#b5361c',.3,bone=2); b.cyl((0,0,.104),(0,0,.1105),.005,'#b5361c',.3,n=20,bone=2); b.save('wallclock',one)
    b=B(); b.cyl((0,0,0),(0,0,.030),.046,'#2c3137',.55,n=40); b.cyl((0,0,.030),(0,0,.048),.027,'#4a5159',.6,n=6); b.cyl((0,0,.048),(0,0,.052),.012,'#1a1d21',.4,n=24); b.save('boltcap',one)
    b=B(); b.lay(lambda P: ell(P,(0,0,0),(.0115,.0088,.0042)),(-.015,-.013,-.007),(.015,.013,.007),.0010,'#5a0a08',.8,keep=600); b.save('drop1',one)
if __name__=='__main__': go()
