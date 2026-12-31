"""Writes RESEARCH/ source database, claim table, conflicts and timeline."""
import csv,os
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','RESEARCH'); AT='A1'
SRC=[
('A1','Lifted','Atavist Magazine (Evan Ratliff)','2011','https://magazine.atavist.com/1969/lifted','Long-form investigation; interviews with police, prosecutor, G4S staff','Read in full','Principal narrative source. Secondary journalism, not a court record.'),
('S1','Sju döms till fängelse för helikopterrån','SVT Nyheter','2010-10-07','https://www.svt.se/nyheter/inrikes/sju-doms-till-fangelse-for-helikopterran','News report of judgment','Read in full','District court verdict.'),
('S2','Lindriga straff för helikopterrån','SVT Nyheter Stockholm','2010-10-07','https://www.svt.se/nyheter/lokalt/stockholm/lindriga-straff-for-helikopterran','News report of judgment','Read in full','263 pages, unanimous, 18 trial days, role of each convicted person.'),
('S3','Helikopterrånet – Skarp kritik mot polisens insats','SVT Nyheter / TT','2011-10-27','https://www.svt.se/nyheter/inrikes/helikoperranet-skarp-kritik-mot-polisens-insats','News report of National Police Board review','Read in full','Review itself was not obtained.'),
('S4','Skarp kritik mot helikopterinsats','SVT Nyheter Stockholm','2011-10-27','https://www.svt.se/nyheter/lokalt/stockholm/skarp-kritik-mot-helikopterinsats','News report of National Police Board review','Read in full','Source of the phrase "både beklagligt och svårt att förstå".'),
('S5','Helikoptermålet nedlagt igen','SVT Nyheter Stockholm','2012-10-17','https://www.svt.se/nyheter/lokalt/stockholm/helikoptermalet-nedlagt-igen-1','News report','Read in full','Six unheard witnesses; 06:15 against about 07:00; camera 06:50.'),
('S6','Pilot vid Västbergarån söker resning','SVT Nyheter Stockholm','2013-06-13','https://www.svt.se/nyheter/lokalt/stockholm/pilot-vid-vastbergaran-soker-resning-1','News report','Read in full','Application for retrial.'),
('S7','Ingen resning för helikopterpilot','SVT Nyheter Stockholm','2013-10-16','https://www.svt.se/nyheter/lokalt/stockholm/ingen-resning-for-helikopterpilot-1','News report','Read in full','Supreme Court refused retrial.'),
('G1','Fängelse för helikopterrån','Göteborgs-Posten / TT','2010-10-07','https://www.gp.se/nyheter/sverige/fangelse-for-helikopterran.2e987e7d-9c59-45d3-a260-feb799b3bcd1','News report of judgment','Read in full','Kadhum\'s statements in court; blood on five objects; 17-year-old witness.'),
('G2','Tre överklagar helikopterdom','Göteborgs-Posten / TT','2011-03-16','https://www.gp.se/nyheter/sverige/tre-overklagar-helikopterdom.f5fe9377-57b0-4362-b1c9-a92f708fc63c','News report','Read in full','Three men seek leave to appeal.'),
('Y1','Fängelse för helikopterrånare','Ystads Allehanda / TT','2010-10','https://www.ystadsallehanda.se/nyheter/fangelse-for-helikopterranare/','Agency report','Read in full','Corroborates S1/G1.'),
('Y2','Skärpta straff för helikopterrån','Ystads Allehanda / TT','2011-02','https://www.ystadsallehanda.se/nyheter/skarpta-straff-for-helikopterran/','Agency report','Read in full','Court of Appeal.'),
('R1','Skärpta straff i helikopterrånet','Realtid','2011-02-16','https://www.realtid.se/skarpta-straff-i-helikopterranet/','News report','Read in full','Court of Appeal, case B 8147-10.'),
('L1','Swedish court hikes helicopter heist penalties','The Local / TT','2011-02-16','https://www.thelocal.se/20110216/32088','News report (English)','Read up to subscriber notice','Appeal outcome; less than 100,000 kronor recovered.'),
('W1','Helikopterrånet i Västberga','Swedish Wikipedia','accessed 2026-12','https://sv.wikipedia.org/wiki/Helikopterrånet_i_Västberga','Tertiary, cites Swedish press and police review','Read in full','Used where it cites named press or the police review.'),
('W2','Västberga helicopter robbery','English Wikipedia','accessed 2026-12','https://en.wikipedia.org/wiki/V%C3%A4stberga_helicopter_robbery','Tertiary','Read in full','Its sentence list disagrees with court reporting and was NOT used.'),
('M1','OpenStreetMap standard tiles','OpenStreetMap contributors','accessed 2026-12','https://www.openstreetmap.org/copyright','Map data (ODbL)','Used','Basis for the 3D relief map. Attribution required.'),
('X1','Several Sveriges Radio articles','Sveriges Radio','—','https://sverigesradio.se','News','NOT READ – site refused automated access','Listed for completeness. No claim relies on them.'),
('X2','Norrtelje Tidning interviews','Norrtelje Tidning','—','https://norrteljetidning.se','News','NOT READ – page returned no article text','Referred to only through SVT.')]
# claim, sources, date, confidence, type, beats
C=[
('Robbery took place on 23 September 2009, a little after 05:15','A1 S2 S3 W1','2010-2011','High','Established','a101 c205'),
('Eleven staff on the overnight shift in the cash room','A1','2011','Medium','Reported','a103'),
('Around 1 billion kronor was stored in the building','A1 S3 S4','2011','High','Reported','a104 d111'),
('Three men went in; "it looked like they do this every day" (guard)','A1 S2 S3','2011','High','Reported','a108'),
('First police about nine minutes in (A1); about a quarter of an hour (W1)','A1 W1','2011','Medium','Conflicting','a109 c301'),
('About 39 million kronor was taken','S2 S3 S4 L1','2010-2011','High','Established','a111 d111 g302'),
('First helicopter robbery in Sweden','W1','—','Medium','Reported','a112'),
('Police had been warned about a helicopter robbery beforehand','A1 S2 S3','2010-2011','High','Established (police review)','a113 b201-b203 d116 g202'),
('Building formerly an ambulance dispatch centre; G4S moved in in 2006','A1','2011','Medium','Reported','b105'),
('Vault on second floor, cash room on sixth, linked by a lift; glass pyramid over atrium','A1','2011','High','Reported. Film layout is illustrative','b106-b109'),
('Petersson, 29, former army captain; doors designed to withstand 15 minutes','A1','2011','High','Reported','b110'),
('224 large attacks in Sweden 1998–2004; four in Finland','A1','2011','Medium','Reported','b111'),
('Arlanda runway robbery 2002; Gothenburg airport robbery','A1','2011','High','Reported','b112'),
('27 August 2009 warning from Serbia through diplomatic channels','A1 S2 S3','2010-2011','High','Established','b201-b203'),
('Bojovic, 38, construction business, earlier record of traffic tickets','A1','2011','Medium','Reported','b204'),
('2 September meeting at Skeppsholmen watched by an undercover officer with a small black dog','A1','2011','High','Reported; meeting acknowledged by both men in court','b206-b209 f212'),
('Bearded man left in a Peugeot; registration noted and filed','A1','2011','High','Reported','b210-b213 e306-e307'),
('"This is done… We don\'t need to look any more" (intercept)','A1','2011','Medium','Reported intercept, translated','b301'),
('Police prepared at a Panaxia depot in mid-September; nobody came','A1 S3','2011','High','Established (police review)','b304-b306'),
('Neither G4S nor Stockholm police were told','S3 S4 A1','2011','High','Finding of police review','b308 g202-g203'),
('Bell 206 stolen from a canvas hangar at Norrtälje; radar 04:43','A1 W1','2011','High','Reported','c106-c108'),
('Spiked chains on five roads','A1','2011','High','Reported','c109 e103'),
('Hooded man filmed placing two boxes at Myttinge; tried to burn gloves and mask','A1','2011','High','Reported; nobody convicted','c110-c112 f308'),
('Ladder measured to fit the fifth-floor balcony','A1','2011','High','Reported','c208-c209 h204'),
('Lindgren saw a man in black; wondered why nobody had told him','A1','2011','Medium','Reported, from interview','c210-c211'),
('Window blown with a fitted charge; steel door failed on the third charge at 05:38','A1','2011','High','Reported','c213-c216'),
('Command post at a petrol station about 600 m away','A1','2011','High','Reported','c303'),
('Boxes were toolboxes with red LEDs and nine-volt batteries','A1','2011','High','Reported','c305-c308'),
('The word "bomb" was not written on the boxes','A1 (against L1)','2011','Medium','Disputed; film says so','c309'),
('Petersson could see all cameras from his laptop; commander did not use him','A1 S4','2011','High','Finding of police review','c402-c405'),
('Request to fire at the helicopter refused; review agreed','W1 (citing review)','2011','High','Finding of police review','c411'),
('Robbers left bags at the foot of the ladder; blood on the bottom step','A1 G1','2010-2011','High','Established (DNA)','c409-c412 f111'),
('Fighter jets on standby, not used','A1 W1','2011','Medium','Reported','d101'),
('Stops at a gravel pit near Norsborg and at Kanaan beach; boats heard','A1 S3','2011','High','Reported; boats from witnesses','d103-d105'),
('Helicopter found at Arninge/Skavlöten a little after 08:00','A1 W1 S3','2011','High','Established','d108-d109'),
('Staff evacuation took about four hours','S3 S4','2011','High','Finding of police review','d113'),
('G4S reward of 7 million kronor','W1','2009','High','Reported','d114'),
('"Tricks from a book for boys" (newspaper column, paraphrased)','A1','2009','High','Opinion, attributed','d115'),
('18,000 numbers, 300,000+ calls; closed circle of 14 phones after four days','A1','2011','High','Reported','e203-e208'),
('Phone timings 02:55, 03:13, 04:38, 05:13, 05:40','A1','2011','High','Reported from phone analysis','e210-e216'),
('552 active helicopter licences','A1','2011','High','Reported','e301'),
('Peugeot registered to Eriksson\'s wife','A1','2011','High','Reported','e307'),
('Restaurant camera filmed Eriksson about 06:50–06:55; taxi ordered as "John"','A1 S5','2011-2012','High','Reported; both sides rely on the film','e402-e403 g103'),
('Arrests 27–28 September 2009','A1 W1','2009','High','Established','e404-e405'),
('Alibi car accident 05:22 with time-stamped photographs','A1 S2','2010-2011','High','Alibi claim; court found it staged','e407-e409 f303'),
('Malmö receipt: five prepaid phones in sequence; one used in the helicopter','A1','2011','High','Reported','f102-f106'),
('Södergran DNA on a rubber band; Eriksson DNA on GPS and cable ties; Kadhum blood','A1 G1','2010-2011','High','Trial evidence','f109-f111'),
('Kadhum served a sentence over the 2000 National Museum robbery','A1','2011','High','Established','f112'),
('Kadhum detained in the Dominican Republic, January 2010','A1','2011','High','Reported','f113'),
('Ten men charged; trial from 2 August 2010, police headquarters basement','A1 S2','2010-2011','High','Established; roof reason per A1','f114-f202'),
('Charro: "maybe someone was following me"','A1','2011','High','Statement in court, translated','f205'),
('Bojovic: crane operator who looked like Tom Cruise','A1','2011','High','Statement in court','f206'),
('Kadhum admitted being on the film; said rifle was unloaded and unusable','G1','2010','High','Defendant\'s claim','f207'),
('17-year-old witness; defence said it was not disclosed','G1 Y1 A1','2010-2011','High','Defence argument','f209-f210'),
('Judgment 7 October 2010: 263 pages, unanimous','S2','2010-10-07','High','Court finding','f301'),
('District court: Eriksson 7, Kadhum 7, Charro 5, Södergran 5, Bojovic 3 years; two others 2 and 1','S1 S2 G1 A1','2010-10','High','Court finding','f302-f307'),
('Three men acquitted (not named in the film)','S2 L1','2010-2011','High','Court finding','f308'),
('Court of Appeal 16 February 2011: Eriksson 8, Kadhum 8, Bojovic 4','L1 R1 Y2','2011-02-16','High','Court finding','f309'),
('Supreme Court refused leave to appeal, summer 2011','S3 G2','2011','High','Court decision','f310'),
('Defence: six unheard witnesses put landing near 07:00, not 06:15','S5','2012-10-17','High','Defence claim; not accepted','g103-g105'),
('Investigation reopened summer 2012, closed 17 October 2012','S5','2012-10-17','High','Prosecutor\'s decision','g106'),
('Retrial refused 16 October 2013','S7 S6','2013','High','Court decision','g107'),
('Eriksson maintains his innocence','S6 A1','2013','High','Stated position','g108'),
('First tactical team redirected to look for the helicopter','S3','2011-10-27','High','Finding of police review','g204'),
('Law on protected sites; roof fences and barbed wire','A1','2011','High','Reported','g205-g206'),
('Less than 100,000 kronor recovered','L1','2011-02-16','Medium','Conflicting: W1 says none','g302'),
('Close to 10 million kronor damages to G4S; staff also awarded damages','W1','2010','High','Court finding','g303 h205'),
('Money probably left Sweden; "best money to steal" (Görts)','A1','2011','Medium','Opinion, attributed','g304-g305'),
('Görts: probably fewer than half of those involved were caught','A1','2011','Medium','Opinion, attributed','h203'),
('Suspected inside information; no source publicly identified','A1','2011','Medium','Unresolved','h204 h305')]
K=[('Time of the landing','05:15, 05:16 and 05:18 appear in different sources','Film says "a quarter past five" and "sixteen minutes past"; no exact landing time is claimed'),
('Parked or hovering','Some reports say the helicopter hovered; A1 and W1 describe it on the roof with the engine running','Shown landed'),
('Time on site','24 minutes inside (A1), about 30 minutes from landing (A1), 32 minutes (S3)','Film says "about half an hour"'),
('Panaxia stake-out','A1: airport depot, 17 September. S3: Bromma, night to 15 September','Film says "one of the city\'s airports" and "the middle of September"'),
('"Bomb" label','L1 says the bags were marked "bomb"; A1 says that detail is untrue','Film presents it as disputed and attributes the correction'),
('Norrtälje distance','A1 says 100 miles north; the map distance is about 70 km','Film uses 70 km'),
('Sentences','W2 lists figures that differ from court reporting','Court reporting used (S1, S2, G1, L1, R1)'),
('Money recovered','L1: less than 100,000 kronor. W1: none. S2: "a fraction"','Film says "less than one hundred thousand was reported"'),
('Landing at Arninge','06:15 at trial; about 07:00 according to six defence witnesses','Both versions shown on screen, with the outcome'),
('Police arrival','Nine minutes (A1) or about a quarter of an hour (W1)','Film says "about nine minutes"')]
TL=[('2006','G4S takes over the Västberga building','A1'),('2009-08-27','Serbian warning reaches Stockholm','A1'),('2009-09-02','Meeting on a bench at Skeppsholmen','A1'),('2009-09-09','"This is done" call intercepted','A1'),('mid-Sept 2009','Police lie in wait at a Panaxia depot; nobody comes','A1 S3'),
('09-23 02:30','Police helicopter returns to Myttinge','A1'),('09-23 02:55','Phone near Myttinge calls the central phone','A1'),('09-23 03:13','Phone at Norrtälje','A1'),('09-23 04:38','Norrtälje phone again','A1'),('09-23 04:43','Radar picks up the helicopter','A1'),('09-23 05:13','Myttinge phone: last call','A1'),('09-23 05:16','Alarm centre reports vibrating walls','A1'),('09-23 05:18','Petersson woken','A1'),('09-23 05:22','Time stamp on alibi photographs','A1'),('09-23 05:38','Steel door gives way','A1'),('09-23 05:40','Last call, Kanaan to helicopter','A1'),('09-23 ~05:42','Robbers begin to leave','A1'),('09-23 ~05:48','Helicopter leaves the roof','A1 S3'),('09-23 06:15 / ~07:00','Landing at Arninge (trial / defence witnesses)','S5'),('09-23 ~06:50','Eriksson filmed at the restaurant','S5 A1'),('09-23 ~08:00','Helicopter found','W1 A1'),
('2009-09-27','Bojovic arrested; Charro\'s car stopped the same evening','A1'),('2009-09-28','Eriksson detained at Arlanda','A1'),('2010-01','Kadhum detained in the Dominican Republic','A1'),('2010-08-02','Trial opens','A1'),('2010-10-07','District court judgment','S1 S2'),('2011-02-16','Court of Appeal judgment','L1 R1'),('2011-07','Supreme Court refuses leave to appeal','S3'),('2011-10-27','National Police Board review published','S3 S4'),('2012-10-17','Reopened investigation closed','S5'),('2013-06-13','Application for retrial reported','S6'),('2013-10-16','Retrial refused','S7')]
def w(n,h,rows):
    with open(f'{O}/{n}.csv','w',newline='',encoding='utf-8-sig') as f: c=csv.writer(f); c.writerow(h); c.writerows(rows)
w('source_database',['ID','Title','Publisher','Date','URL','Type','Access','Notes'],SRC); w('claim_verification',['Claim','Source','Source date','Confidence','Status type','Script section'],C); w('source_conflicts',['Point','What the sources say','How the film handles it'],K); w('timeline',['When','Event','Source'],TL)
ids={s[0] for s in SRC}; import re
for c in C+[(t[1],t[2]) for t in TL]:
    for i in re.findall(r'\b[A-Z]\d\b',c[1]): assert i in ids,(i,c)
beats=set(re.findall(r'^\[(\w+)\]',open(os.path.join(O,'../SCRIPT/script.txt')).read(),re.M))
for c in C:
    for b in re.findall(r'[a-h]\d{3}',c[5]): assert b in beats,(b,c)
md=lambda h,R:'| '+' | '.join(h)+' |\n|'+'---|'*len(h)+'\n'+'\n'.join('| '+' | '.join(str(x).replace('|','/') for x in r)+' |' for r in R)
open(f'{O}/RESEARCH_NOTES.md','w').write(f'''# Research notes

Primary court documents and the full National Police Board review were **not** obtained. The film relies on contemporary Swedish news reporting of them and on one long investigative article. The tables below say which.

## Naming
The film names people convicted of principal roles (Eriksson, Kadhum, Charro, Södergran, Bojovic), officials, and people who were interviewed by name in published reporting. It does not name the three acquitted men, the two men with minor convictions, or the contact in Belgrade. Eriksson has always said that he is innocent, and the film says so three times.

## What is reconstructed
Room layouts, clothing, faces, gestures, vehicles' colours and most camera positions are invented for illustration. The cutaway is labelled on screen. No figure is a likeness. Texts on screen in quotation marks are published statements, translated or paraphrased as labelled.

## Conflicts between sources
{md(['Point','What the sources say','How the film handles it'],K)}

## Map positions
The depot, Arninge, Myttinge and Norrtälje are placed from map data. The gravel pit, the Panaxia depot and the restaurant are approximate. The meeting point before the robbery has never been published, and is drawn as unknown.
''')
print(len(SRC),'sources',len(C),'claims',len(K),'conflicts',len(TL),'timeline rows')
