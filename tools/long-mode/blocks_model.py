# Verbs x zones model of the live L4.4 deck (copies weighted). Hand-tagged from engine text.
# tag = (verb, zone, whose)  whose: self / rival / any / all
Z = ['Hand cards','Food','Recipes & dishes','Rats & weight (crown)','Heat & breeds','Rat abilities','Stars','Spoons']
cards = {
 # name: (copies, timing, [tags])
 'Special Delivery':(8,'instant',[('build','Rats & weight (crown)','any')]),
 'Health Inspection (1 or 2 breeds)':(9,'armed',[('hit','Stars','rival')]),
 'Ratata Quente':(6,'instant',[('hit','Heat & breeds','rival')]),
 'Hot Ratato (held rat)':(4,'instant',[('hit','Heat & breeds','rival')]),
 'Poach':(5,'instant',[('hit','Rats & weight (crown)','rival')]),
 'Wok Block':(5,'reaction',[('shield','Rats & weight (crown)','self')]),
 'Cat':(5,'persistent',[('shield','Rats & weight (crown)','self')]),
 'Board Up':(5,'persistent',[('shield','Rats & weight (crown)','self'),('shield','Stars','self')]),
 'Back Door':(5,'instant',[('build','Rats & weight (crown)','self')]),
 'Hot Chilli':(4,'armed',[('hit','Rats & weight (crown)','rival')]),
 'Disease':(4,'persistent',[('hit','Heat & breeds','rival')]),
 'Last Resort':(4,'instant',[('build','Stars','self')]),
 'Grease the Palm':(3,'reaction',[('shield','Stars','self')]),
 'Kleptomaniac':(3,'instant',[('hit','Hand cards','rival'),('hit_part','Food','rival')]),
 'Muzzle':(3,'persistent',[('hit','Rat abilities','rival')]),
 'Diet Pill':(3,'persistent',[('hit','Rats & weight (crown)','rival')]),
 'Inheritance':(3,'persistent',[('hit','Hand cards','rival')]),
 'Territorial':(3,'persistent',[('hit','Rats & weight (crown)','rival')]),
 'Deep Clean':(2,'instant',[('shield','Heat & breeds','self'),('shield','Rat abilities','self')]),
 'Scrap Fight':(2,'instant',[('hit','Rats & weight (crown)','rival')]),
 'Snap Inspection':(4,'when drawn',[('hit','Stars','self')]),
 'Pied Piper':(1,'when drawn',[('hit','Rats & weight (crown)','all')]),
 'All You Can Eat':(1,'when drawn',[('build','Food','all')]),
}
rats = {
 'Fat Rat':(6,[('build','Rats & weight (crown)','self'),('build','Food','self')]),
 'Ratato':(4,[('build','Food','self')]),
 'Grub Rat':(3,[('build','Food','self')]),
 'Toll Rat':(3,[('shield','Stars','self'),('build','Hand cards','self')]),
 'Runner Rat':(3,[('build','Food','self'),('build','Hand cards','self')]),
 'Hog Rat':(3,[('build','Rats & weight (crown)','self')]),
 'Rat Trap':(3,[('build','Heat & breeds','self')]),
 'Feral Rat':(2,[('shield','Rats & weight (crown)','self')]),
 'Lookout Rat':(2,[('look','Hand cards','self'),('build','Food','self')]),
 'Spice Rat':(2,[('shield','Rats & weight (crown)','self')]),
 'Sewer Rat':(2,[('shield','Heat & breeds','self')]),
 'Breeder Rat':(2,[('build','Rats & weight (crown)','self')]),
 'Street Rat':(2,[('build','Food','self')]),
 'Scavenger Rat':(2,[('build','Food','self'),('build','Hand cards','self')]),
 'Pouch Rat':(1,[('build','Food','self'),('build','Rats & weight (crown)','self')]),
 'Giant Rat':(1,[('build','Rats & weight (crown)','self')]),
 'Alpha Rat':(1,[('shield','Rats & weight (crown)','self')]),
}
V=['build','shield','hit','look']
import collections
M={z:collections.Counter() for z in Z}
for n,(c,t,tags) in cards.items():
  for v,z,w in tags:
    if v=='hit_part': continue
    M[z][v]+=c
for n,(c,tags) in rats.items():
  for v,z,w in tags: M[z][v]+=c
print('zone'.ljust(26),*[v.rjust(7) for v in V])
for z in Z: print(z.ljust(26),*[str(M[z][v]).rjust(7) for v in V])
tc=collections.Counter()
for n,(c,t,tags) in cards.items(): tc[t]+=c
print('timing',dict(tc), 'total market',sum(c for c,_,_ in cards.values()))
print('rats total',sum(c for c,_ in rats.values()))
# rival-hitting copies by route
crown=sum(c for n,(c,t,tags) in cards.items() if any(v=='hit' and z=='Rats & weight (crown)' and w in('rival','all') for v,z,w in tags))
print('cards that hit a rival\'s rats/weight:',crown)
