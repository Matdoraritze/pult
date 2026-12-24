# Schritt 4a → liste_n.json, danach bau_nachlese.py
# Wichtige Wörter, die beim ersten Durchgang nicht verstanden wurden
import json
weg=set("ii iii iv xi vol min cant gonna huh piss thy debut senate democratic petition bob terry earl guys per hey voter bout unto don em yo op rep sec uh ugh ken um est gig drake nick rick dean heck".split())
R=[w for t in (0,1) for w in json.load(open(f'rest_{t}.json')) if w not in weg]
json.dump({'woerter':R,'gross':json.load(open('liste.json'))['gross']},open('liste_n.json','w')); print(len(R))
