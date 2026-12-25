from fractions import Fraction as F
from kidney_reference import load
from kidney_certificate import verify

def pooled_bound(mean_limit,sample=True):
    """Variance upper bound in squared generations for ten full binary trees."""
    # 5*d² <= -402 + 89*d + 6*2**(9-d), touching at 6, 7 and 9.
    n=741
    center=F("6.35")
    squares=(-402*n+89*n*mean_limit+6*512*10)/5
    return (squares-2*center*n*mean_limit+n*center**2)/(n-int(sample))

def check():
    verify(load()[0][21])
    slack=[-402+89*d+6*2**(9-d)-5*d*d for d in range(10)]
    assert min(slack)==0 and [i for i,x in enumerate(slack) if x==0]==[6,7,9]
    assert -402+89*10+6*F(1,2)<500  # A deeper tree invalidates this argument.
    # Independent maximization over vertices of the relaxed tip histogram.
    from itertools import combinations
    from fractions import Fraction
    best=F(0)
    m=F("6.35")
    for a,b,c in combinations(range(10),3):
        u,v,w=[2**(9-d) for d in (a,b,c)]
        # Intersect the mass constraint with either the mean plane or a zero count.
        for x,y,z in [(a-c,b-c,741*(m-c)),(1,0,0),(0,1,0),(1,1,741)]:
            det=(u-w)*y-(v-w)*x
            if not det:continue
            r=5120-741*w
            A=Fraction(r*y-(v-w)*z,det)
            B=Fraction((u-w)*z-r*x,det)
            C=741-A-B
            if min(A,B,C)<0 or a*A+b*B+c*C>741*m:continue
            best=max(best,(A*(a-m)**2+B*(b-m)**2+C*(c-m)**2)/740)
    assert best==pooled_bound(m)
    for sample in [True,False]:
        bound=pooled_bound(m,sample)
        assert bound<F("1.15")**2
        print("Sample" if sample else "Population",bound,float(bound)**.5)

if __name__=="__main__":
    check()
