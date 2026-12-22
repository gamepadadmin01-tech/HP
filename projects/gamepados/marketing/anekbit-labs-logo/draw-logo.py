import sys,math
O='#FF5500';W='#FFF6F0';R=3.2
def inset(p,r):
    n=len(p);L=[]
    for i in range(n):
        (x1,y1),(x2,y2)=p[i],p[(i+1)%n];l=math.hypot(x2-x1,y2-y1);nx,ny=-(y2-y1)/l,(x2-x1)/l
        L.append((x1+nx*r,y1+ny*r,x2-x1,y2-y1))
    o=[]
    for i in range(n):
        x1,y1,a,b=L[i-1];x3,y3,c,d=L[i];t=((x3-x1)*d-(y3-y1)*c)/(a*d-b*c);o.append((x1+a*t,y1+b*t))
    return o
def P(p,f):
    p=[(50+(x-50)*.92,50+(y-50)*.92) for x,y in p]
    return f'<path fill="{f}" stroke="{f}" stroke-width="{2*R}" stroke-linejoin="round" d="M'+'L'.join(f'{x:.2f} {y:.2f}' for x,y in inset(p,R))+'Z"/>'
yi=20+60*(8/25); e=lambda y:25*(y-20)/60
A=[(38,20),(62,20),(62+e(55),55),(42+e(55),55),(50,yi),(33,80),(13,80)]
B=[(42+e(62),62),(62+e(62),62),(87,80),(67,80)]
mark=lambda f:P(A,f)+P(B,f)
s=lambda inner:f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{inner}</svg>\n'
pub,mk=sys.argv[1:]
tile=s(f'<rect width="100" height="100" rx="28" fill="{O}"/>'+mark(W)); sq=s(f'<rect width="100" height="100" fill="{O}"/>'+mark(W))
for p,t in((pub+'/logo.svg',tile),(mk+'/logo-tile.svg',tile),(mk+'/logo-square.svg',sq),(mk+'/mark-white.svg',s(mark(W))),(mk+'/mark-orange.svg',s(mark(O)))): open(p,'w',encoding='utf-8',newline='\n').write(t)
