import itertools, random, statistics as st
from collections import Counter
random.seed(1)
def sim(n_cat, recipes_pool, k, weights=None, trials=20000):
    """blind Food (category drawn by weights) until some dealt recipe (multiset of categories) is covered"""
    cats=list(range(n_cat)); w=weights or [1]*n_cat; out=[]; fit=[]
    for _ in range(trials):
        recs=random.sample(recipes_pool,k); have=Counter(); c=0
        fit.append(st.mean(1 if any(x in r for r in recs) else 0 for x in cats))
        while True:
            c+=1; have[random.choices(cats,w)[0]]+=1
            if any(all(have[x]>=m for x,m in Counter(r).items()) for r in recs): out.append(c); break
    return st.mean(out), st.mean(fit)
def distinct(n,s=3): return [tuple(r) for r in itertools.combinations(range(n),s)]
def multi(n,s=3): return [tuple(r) for r in itertools.combinations_with_replacement(range(n),s)]
rows=[]
for label,n,pool,k in [
 ("now: 6 ingredients, 3 different, 6 dealt",6,distinct(6),6),
 ("now before L4.5: 6 ingredients, 3 dealt",6,distinct(6),3),
 ("5 categories, 3 different, 6 dealt",5,distinct(5),6),
 ("5 categories, 3 different, 4 dealt",5,distinct(5),4),
 ("5 categories, 3 different, 3 dealt",5,distinct(5),3),
 ("5 categories, repeats allowed, 6 dealt",5,multi(5),6),
 ("4 categories, repeats allowed, 6 dealt",4,multi(4),6),
 ("6 categories, repeats allowed, 6 dealt",6,multi(6),6),
 ("6 categories, 3 different, 6 dealt",6,distinct(6),6),
]:
    m,f=sim(n,pool,k); rows.append((label,len(pool),round(m,1),f"{f:.0%}"))
for r in rows: print(r)
# weighted: carbs common, spice rare (5 categories: Carb, Protein, Veg, Dairy, Spice)
m,f=sim(5,distinct(5),6,weights=[3,2,2,2,1]); print(("5 categories weighted 3:2:2:2:1, 3 different, 6 dealt",10,round(m,1),f"{f:.0%}"))
# hybrid: 10 named foods (2 per category of 5); recipe = 1 named food + 2 other categories
def hybrid(k,trials=20000):
    out=[]
    for _ in range(trials):
        recs=[]
        for _ in range(k):
            nm=random.randrange(10); cat=nm//2; others=random.sample([c for c in range(5) if c!=cat],2); recs.append((nm,others))
        have=Counter(); names=Counter(); c=0
        while True:
            c+=1; f=random.randrange(10); names[f]+=1; have[f//2]+=1
            ok=False
            for nm,oth in recs:
                if names[nm]>=1 and all(have[o]>=1 for o in oth): ok=True;break
            if ok: out.append(c); break
    return st.mean(out)
print(("hybrid: 10 named foods in 5 categories, recipe = 1 named + 2 categories, 6 dealt", '-', round(hybrid(6),1)))
