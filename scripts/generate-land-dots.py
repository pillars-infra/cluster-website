import json, math, sys
d=json.load(open(sys.argv[1]))
polys=[]
for f in d['features']:
    g=f['geometry']; ps=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
    for p in ps:
        if not p or not p[0]: continue
        outer=p[0]; xs=[a[0] for a in outer]; ys=[a[1] for a in outer]
        polys.append((min(xs),max(xs),min(ys),max(ys),p))
def inring(x,y,r):
    c=False; j=len(r)-1
    for i in range(len(r)):
        xi,yi=r[i][:2]; xj,yj=r[j][:2]
        if (yi>y)!=(yj>y) and x < (xj-xi)*(y-yi)/(yj-yi)+xi: c=not c
        j=i
    return c
def onland(x,y):
    for a,b,c_,d_,p in polys:
        if a<=x<=b and c_<=y<=d_ and inring(x,y,p[0]) and not any(inring(x,y,h) for h in p[1:]): return True
    return False
N=int(sys.argv[2]); out=[]
ga=math.pi*(3-math.sqrt(5))
for i in range(N):
    y=1-2*(i+0.5)/N; lat=math.degrees(math.asin(y)); lng=math.degrees((i*ga)%(2*math.pi))
    if lng>180: lng-=360
    if lat<-60: continue
    if onland(lng,lat): out+= [round(lat,2), round(lng,2)]
json.dump(out,open(sys.argv[3],'w'),separators=(',',':'))
print(len(out)//2)
