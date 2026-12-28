"""Continuous shot and character rig shared by Blender and the finishing renderer."""
from math import sin,cos,exp,pi,radians as rad
from itertools import chain
W=4.8
D=11.6
def mix(x,y,t):return x+(y-x)*t
def ease(a,b,t):
 x=max(0,min(1,(t-a)/(b-a)))
 return x*x*x*(10+x*(6*x-15))
def pose(t):
 m={}
 def obj(name,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1):
    m[name]=((x,y,z),tuple(map(rad,(rx,ry,rz))),(s,)*3 if isinstance(s,(int,float)) else s)
 E=lambda a,b:ease(a,b,t)
 P=lambda a,w:exp(-((t-a)/w)**2)
 # Phone moves and focus pulls. Its upper edge stays framed as we zoom in.
 enter=E(1.82,2.92)
 front=E(2.31,3.96)
 zoom=E(4.49,5.38)
 pull=E(6.52,8.34)
 pair=E(8.11,9.25)
 out=E(10.94,11.41)
 night=E(12.12,12.95)
 end=E(14.55,15.42)
 if t<12:
    s=(1.27+.022*sin(t*2))*(1-enter)+enter*(1.24+.04*sin(t*1.55))
    s+=2.37*(zoom-pull)-.30*pair
    ry=22*(1-enter)-7*enter+7*front+2*sin(t*2)+9*(zoom-pull)-4*pair-32*out
    rz=190-201*front+8*E(3.8,4.9)+10*(zoom-pull)+12*pair-43*out
    rx=-7+8*zoom-3*pull+4*pair
    x=5.35*(1-enter)-.087*sin(t*2)-.979*(zoom-pull)-1.03*pair-6*out
    z=-.595+.065*cos(t*3)-5.47*(zoom-pull)-.27*pair+1.3*out
    obj('Phone',x,.1,z,rx,ry,rz,s)
 else:
    obj('Phone',-5.6*(1-night)+6.1*end,0,-.86-.17*end,6-10*E(12.56,14.98),-16+20*night+27*end,50-65*night+17*E(12.7,14.87)+88*end,1.13+.12*E(12.39,14.6))
 # Bunny remains an independent subject. Eye-line changes carry the joke.
 wide=E(.07,1.27)
 depart=E(2.01,2.76)
 return1=E(7.89,9.03)
 snap=E(10.98,11.47)
 fall=E(12.24,12.95)
 if t<6:
    x=.26*(1-wide)-5.55*depart
    z=-.03-.72*wide+.078*sin(t*3)+.62*depart
    s=2.31-.89*wide
    turn=-13+21*wide+18*depart
    spin=-7+10*wide-24*depart
 elif t<14:
    x=4.86-3.792*return1-1.068*snap+6.9*fall
    z=-.59+.047*sin(t*3)+.12*snap-.93*fall
    s=.913+.625*snap
    turn=-13+14*snap+34*fall
    spin=5-7*snap+39*fall
 else:
    x=-5.21*(1-end)
    z=-.162+.062*sin(3*t)-.42*(1-end)
    s=1.25
    turn=24-28*end+5*cos(t*2)
    spin=-35*(1-end)+3*sin(t*2.3)
 obj('Loopi',x,0,z,-4+3*sin(t*1.7),spin,turn,s)
 tired=E(8.69,10.91)
 dead=E(10.73,11.18)*(1-E(12.32,12.58))
 yawn=E(9.5,9.83)*(1-E(10.51,10.83))
 nap=E(12,12.32)
 obj('Head',0,0,.02-.076*tired-.012*nap,-3-5*tired+9*yawn+5*dead,5*sin(t*3.1)*(1-tired)+8*P(1.47,.34)-8*yawn+5*dead+11*nap,5*sin(t*1.7)*(1-tired))
 obj('Hood')
 obj('Sprout',0,-.27,.658,-4,8*sin(t*4)+10*P(1.13,.16),4*sin(t*3))
 obj('Wishing star',0,-.692,-.786,1,-5+2.6*sin(t*3),0,.97)
 for k in (-1,1):
    tag=str(k)
    ear=14+4*k+51*tired+5*sin(t*3.9+k)+12*P(1.36,.19)-8*P(1.65,.19)-11*dead
    obj('Ear'+tag,.428*k,.003,.48,4,k*ear,k*9)
    obj('Foot'+tag,.655*k,-.525,-.963,-14+4*sin(3.6*t+k),-k*(23+3*sin(t*3)),k*8)
    wave=(E(.98,1.29)*(1-E(1.86,2.21))) if k==1 else 0
    paw=yawn if k==1 else 0
    obj('Paw'+tag,k*(.466+.374*wave-.368*paw),-.854-.111*paw,-.716+.62*wave+.473*paw,6,-k*7+wave*27*sin(21*t),0,1+.18*wave)
    blink=max(P(.22,.058),P(1.82,.085) if k==1 else 0,P(9.16,.092),P(10.88,.076))
    shut=max(blink,yawn,nap,dead)
    gaze=-.044*return1*(1-snap) if t>6 else .036*P(1.94,.32)
    obj('Eye'+tag,k*.380+gaze,-.756,-.046,0,0,k*16,(1-.9998*shut**6,1-.9998*shut**6,max(.0001,(1-shut)*(1-.40*tired))))
    obj('Lid'+tag,k*.393,-.758,-.048,-3,0,k*16,(max(.0001,shut**3),max(.0001,shut**3),max(.0001,shut**3*(1-.32*dead))))
 obj('Smile',0,0,-.006,s=.00001 if yawn>.28 else 1)
 obj('Yawn',0,-.804,-.14,s=(max(.0001,yawn),max(.0001,yawn),max(.0001,1.23*yawn)))
 # An orbit of polished sugar charms flanks the product.
 fade=1-.96*(zoom-pull)
 points=[(-1.74,2.63,.19),(1.78,1.78,.188),(-2.13,.98,.117),(1.84,-2.33,.18),(-1.81,-2.35,.21),(1.49,3.64,.115),(-1.19,-3.36,.089),(2.18,.19,.168),(-2.08,-.4,.142)]
 for j,(a,b,r) in enumerate(points):
    p=t*(.86+.031*j)+j*2
    obj('Spark'+str(j),a+.18*cos(p)+.42*P(2.22,.32)+.46*P(14.94,.28),1.77+.9*sin(p*.5),b+.205*sin(p),24*sin(p),20*sin(p*1.7)+j*23,t*35+j*39,s=r*fade*(1-.84*pair*(1-out)))
 for j in (0,1):
    obj('Ring'+str(j),-.36+1.47*sin(t*.5+j*3.14),6.8,-1.25+.61*cos(t*.5+j),64+8*sin(t*.98+j*2.3),(-1 if j==0 else 1)*(33+10*cos(t*.6)),4*sin(t),s=(4.72,4.72,4.72) if j==0 else 5.53)
 return m
