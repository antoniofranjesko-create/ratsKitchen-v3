import random, itertools, statistics as st
ING=range(6)
def trial(k,size,faceup=0):
    recs=random.sample(list(itertools.combinations(ING,size)),k)
    have=set(); n=0
    while True:
        n+=1; have.add(random.randrange(6))
        if any(set(r)<=have for r in recs): return n
for size,k in [(3,3),(3,4),(3,5),(3,6),(4,2),(4,3),(5,3)]:
    xs=[trial(k,size) for _ in range(40000)]
    print(f"recipes of {size}, {k} recipes: blind Food to finish any one = {st.mean(xs):.1f} (median {st.median(xs)})")
