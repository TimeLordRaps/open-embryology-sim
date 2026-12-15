"""Exact stage 21 moment certificate for equal-weight full binary kidneys."""
from fractions import Fraction as F
from kidney_reference import load

def lower(n):
    # For any integer depth d, d >= k+2-2**(k+1-d).
    # Average and use sum(2**-d)=1 across leaves.
    return max(k+2-F(2**(k+1),n) for k in range(8))

def margin(n,y):
    x=n-74
    z=y-F("6.35")
    return F(".255")-F(".07448")*x+F(".00146")*x*x+F("2.91344")*z-z*z

def ceiling_squared(mean_limit,divisor):
    if divisor not in (9,10):
        raise ValueError("Expected sample or population divisor")
    count_budget=divisor*F("15.25")**2+F(".1")
    return (10*F(".255")-F(".07448")+F(".00146")*count_budget+
            10*F("2.91344")*(mean_limit-F("6.35")))/divisor

def verify(row):
    if (row.organs,row.branch_tips,row.mean_depth,row.max_depth,row.branching_spreads)!=(
            10,74.1,6.3,8.8,(15.2,1.2,.4)):
        raise ValueError("Certificate requires original stage 21 observations")
    # Only one integer total per mean interval. The larger divisor covers both conventions.
    for center,total in [(F("74.1"),741),(F("8.8"),88)]:
        assert [i for i in range(total-1,total+2) if abs(i-10*center)<=F(".5")]==[total]
    assert 10*F(".45")**2+10*F(".2")**2<3
    # Integer deviations from 9 sum to -2 and their squares sum to at most 2.
    # Exactly two -1s, eight zeros. No other caps are possible.
    assert 10*F("15.25")**2<min((F("74.1")-24)**2,(124-F("74.1"))**2)
    # Concavity of margin in y makes the two endpoints sufficient.
    smallest=min(margin(n,y) for n in range(25,124) for y in (lower(n),9))
    if smallest<0:
        raise ValueError("Negative envelope margin")
    for divisor in (9,10):
        value=ceiling_squared(F("6.35"),divisor)
        assert value<F("1.15")**2
        print(divisor,"variance bound",value,"spread",float(value)**.5)
    print("Minimum endpoint margin",smallest)

if __name__=="__main__":
    verify(load()[0][21])
