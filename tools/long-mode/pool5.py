import itertools, random, statistics as st
from collections import Counter
random.seed(2)
cats=range(5)
distinct=[tuple(r) for r in itertools.combinations(cats,3)]
pairs=[(a,a,b) for a in cats for b in cats if a!=b]
def blind(pool,k,trials=30000):
    out=[]
    for _ in range(trials):
        recs=random.sample(pool,k); have=Counter(); c=0
        while True:
            c+=1; have[random.randrange(5)]+=1
            if any(all(have[x]>=m for x,m in Counter(r).items()) for r in recs): out.append(c); break
    return round(st.mean(out),1)
print("now (6 ingredients, 6 dealt) = 5.8; before L4.5 (3 dealt) = 7.5")
for name,pool in [("3 different categories",distinct),("one pair + one other (e.g. 2 Carb + Protein)",pairs),("both kinds",distinct+pairs)]:
    print(f"{name}: {len(pool)} recipes;", ", ".join(f"{k} dealt -> {blind(pool,k)}" for k in (3,4,6)))
