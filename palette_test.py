"""Synthetic color evidence checks. Includes near collisions and unoccupied indices."""
from atlas_836_check import palette_audit
import numpy as np

raw=b"""    Materials {
        Exterior {
            Id 1
        }
        A {
            Id 2
            Color 1 0 0
        }
        B {
            Id 3
            Color 0 1 0
        }
    }
"""
occupied=np.arange(3)
palette=np.array([[0,0,0],[254,0,0],[0,255,0],[255,0,0]])
assert palette_audit(raw,palette,occupied)==(2,0,[1,2])
palette[0]=[255,0,0]
assert palette_audit(raw,palette,occupied)==(2,0,[2])
palette[1]=[250,0,0]
with np.testing.assert_raises(ValueError):
    palette_audit(raw,palette,occupied)
print("Palette checks passed")
