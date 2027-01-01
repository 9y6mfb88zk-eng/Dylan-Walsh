"""YouTube package. Chapter times come from the edit."""
import json,os
A='/home/user/Dylan-Walsh/AFTERTRACE/EXPORT/YOUTUBE/'; os.makedirs(A,exist_ok=True); C=json.load(open('/root/at/test/chapters.json'))
t=lambda s:f'{int(s//60):02}:{int(s%60):02}'
ch='\n'.join(f'{t(a)} {n}' for a,n in [(0,'A quarter past five'),(C['TITLE'],'The Helicopter Heist')]+[(C[f'CH{i}'],n) for i,n in enumerate(('Before the robbery','The robbery','The disappearing money','The investigation','Arrests and trial','The aftermath','The final questions'),2)])
T='THE HELICOPTER HEIST: The Robbery That Left Stockholm Stunned'
D=f'''At a quarter past five on a dark September morning in 2009, a stolen helicopter landed on the roof of a cash depot in Stockholm. About half an hour later it flew away with 39 million kronor. The police were already outside. And somebody had already told them it was coming.

This is the story of the Västberga helicopter robbery: how a warning from Serbia reached Swedish police weeks earlier, why the officers on the street did not go in, how a few phone records turned eighteen thousand numbers into a case, and why most of the money, and some of the men, have never been found.

WHAT THIS FILM INVESTIGATES
• What the police knew before 23 September 2009, and what they did not pass on
• What happened inside the depot, minute by minute, as far as the record allows
• How phone data, DNA, a receipt and a sold Peugeot built the case
• What the courts found, who was acquitted, and why six witnesses still matter
• The questions no court has answered

{ch}

ABOUT THE RECONSTRUCTIONS
Every scene is an original miniature world made for this film. Reconstructions, cutaways and documents are illustrative and labelled on screen. Figures have no faces and are not likenesses of anyone. The depot interior is not the real floor plan. No real recording, police audio or court document is reproduced.

HOW IT WAS MADE
No AI image or video generators were used. Every scene was built as a 3D model and rendered with 3D software. The narration is a synthetic voice.

Seven people were convicted in 2010 and three were acquitted. The acquitted men are not named here. Alexander Eriksson, convicted of flying the helicopter, has always maintained his innocence.

SOURCES
• Evan Ratliff, "Lifted", The Atavist Magazine: https://magazine.atavist.com/1969/lifted
• SVT Nyheter, 2010–2013: https://www.svt.se/nyheter/inrikes/sju-doms-till-fangelse-for-helikopterran
• SVT Nyheter on the National Police Board review: https://www.svt.se/nyheter/inrikes/helikoperranet-skarp-kritik-mot-polisens-insats
• Göteborgs-Posten / TT, 2010–2011
• Ystads Allehanda / TT, 2010–2011: https://www.ystadsallehanda.se/nyheter/fangelse-for-helikopterranare/
• Realtid, 16 February 2011: https://www.realtid.se/skarpta-straff-i-helikopterranet/
• The Local / TT, 16 February 2011: https://www.thelocal.se/20110216/32088
Where the sources disagree, on landing time, time on site and the police arrival, the film uses cautious wording.

Map data © OpenStreetMap contributors (openstreetmap.org/copyright).
Music and sound design: original, made for this film.

AFTERTRACE
Every story leaves a trail.

#Aftertrace #Documentary #TrueCrime #HelicopterHeist #Sweden #Investigation #History
'''
assert len(D)<5000,len(D); assert len(T)<=100
open(A+'title.txt','w').write(T+'\n'); open(A+'description.txt','w').write(D)
open(A+'pinned_comment.txt','w').write('''One detail stayed with us through the whole edit: the ladder was the right length.

Somebody knew the height between those floors. The trial never established who.

If you could put one question to the people who planned this, or to the people who were warned about it, what would it be? If you have a source we should read, reply with a link. Corrections are welcome and will be pinned here.

(Please do not name the men who were acquitted. The court cleared them.)
''')
tags=['aftertrace','helicopter heist','västberga robbery','vastberga helicopter robbery','helikopterrånet','stockholm robbery','sweden true crime','g4s robbery','cash depot robbery','heist documentary','true crime documentary','swedish crime','2009 robbery','biggest heists','unsolved money','goran bojovic','alexander eriksson','the helicopter heist','investigation documentary','miniature documentary']
assert len(','.join(tags))<=500,len(','.join(tags)); open(A+'tags.txt','w').write(', '.join(tags)+'\n')
open(A+'community_announcement.txt','w').write('''Stockholm, 2009. A stolen helicopter lands on the roof of a cash depot. The police are outside within minutes. They stay outside.

Our new film, THE HELICOPTER HEIST, is out now. It follows the trail from a warning in Belgrade to a ladder that was exactly the right length, told entirely in miniature.

Before you watch: weeks earlier, police had been told that a helicopter robbery was coming. What do you think went wrong?

Every story leaves a trail.
''')
open(A+'end_screen.txt','w').write('''END SCREEN (last 20 seconds, over the outro miniature)

On screen in the film:
  EVERY STORY LEAVES A TRAIL.
  WATCH THE NEXT TRAIL   (video element, right frame: x 1000–1760, y 270–698 at 1080p)
  SUBSCRIBE              (subscribe element, left frame: x 196–764, y 420–740)

Suggested element text:
  Video: Best for viewer
  Link title: The next trail
''')
print(len(D),len(','.join(tags)),ch)
