import itertools, random, math, statistics as st
def anyfit(n, size, k, trials=20000):
    combos=list(itertools.combinations(range(n),size)); out=[]
    for _ in range(trials):
        recs=random.sample(combos,k); have=set(); c=0
        while True:
            c+=1; have.add(random.randrange(n))
            if any(set(r)<=have for r in recs): out.append(c); break
    return st.mean(out)
print("n  C(n,3)  one named recipe  any of 6  any of 9  chance a Food fits >=1 of 6 recipes")
for n in [6,7,8,9,10,12]:
    combos=list(itertools.combinations(range(n),3))
    # chance a random ingredient appears in at least one of 6 random recipes
    fits=st.mean(1 if any(0 in r for r in random.sample(combos,6)) else 0 for _ in range(20000))
    print(n, math.comb(n,3), round(11*n/6,1), round(anyfit(n,3,6),1), round(anyfit(n,3,9),1), f"{fits:.0%}")
print("bases x toppings: 4 bases, t toppings, recipe = 1 base + 2 toppings")
for t in [4,5,6,8]: print(t, 4*math.comb(t,2))
