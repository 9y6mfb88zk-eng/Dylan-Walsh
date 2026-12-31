import numpy as np
def table(tn):
    from kit import M,srgb
    v=list(M.values()); return np.array([srgb(a[0]) for a in v],'f4'),np.array([tn.index(a[1]) for a in v]),np.array([a[2] for a in v],float),np.array([a[3] for a in v],'f4'),np.array([a[4] for a in v],'f4')
