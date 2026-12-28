// Loopi — One more Reel. 1080 × 1920, 16 s. Local rendering with Skia.
const fs=require('fs'), {createCanvas,Path2D,GlobalFonts}=require('@napi-rs/canvas'), feed=require('./feed.cjs')
process.chdir(__dirname)
for(let [name,font,w] of [['F','fredoka',700],['L','lilita-one',400],['N','nunito',1000]])
 if(!GlobalFonts.registerFromPath('node_modules/@fontsource/'+font+'/files/'+font+'-latin-'+w+'-normal.woff2',name))throw Error('Install fonts')
const {PI,sin,cos,min,max,abs,exp,pow}=Math, TAU=2*PI,D='#442a4c',P='#824dcf',R='#ff6393',W='#fffdf8',Y='#ffe884'
const full=process.argv[2]==='movie'||process.argv[2]==='cover', res=full?1:.5
const can=createCanvas(1080*res,1920*res), g=can.getContext('2d')
g.scale(res,res);g.lineJoin='round';g.lineCap='round'
const clamp=x=>min(1,max(0,x)), lerp=(a,b,t)=>a+(b-a)*t, sm=x=>clamp(x)**2*(3-2*clamp(x)), bell=x=>exp(-x*x)
const spring=(x,rate=12)=>x<=0?0:1-Math.cos(x*rate*1.65)*exp(-rate*x)
let t=0;const e=(a,b)=>sm((t-a)/(b-a)), pulse=(a,w=.1)=>bell((t-a)/w)
function set(x,y,s=1,r=0,sy=s){g.save();g.translate(x,y);g.rotate(r);g.scale(s,sy)}
function end(){g.restore()}
function ink(f,s,l=5,p){
 if(f){g.fillStyle=f;p?g.fill(p):g.fill()}
 if(s){g.strokeStyle=s;g.lineWidth=l;p?g.stroke(p):g.stroke()}
}
const path=(d,f,s,l)=>ink(f,s,l,new Path2D(d))
function oval(x,y,w,h,f,s,l,r=0){g.beginPath();g.ellipse(x,y,w,h,r,0,TAU);ink(f,s,l)}
const dot=(x,y,w,f,s,l)=>oval(x,y,w,w,f,s,l)
function box(x,y,w,h,r,f,s,l){g.beginPath();g.roundRect(x,y,w,h,r);ink(f,s,l)}
function grad(p,stops){stops.forEach((col,j)=>p.addColorStop(j/(stops.length-1),col));return p}
const linear=(y,h,...c)=>grad(g.createLinearGradient(0,y,0,y+h),c)
const radial=(x,y,r,...c)=>grad(g.createRadialGradient(x,y,0,x,y,r),c)
function text(str,x,y,size,c=D,font='F',outline,width=10,limit=1020){
 g.font=size+'px '+font;g.textAlign='center';g.textBaseline='alphabetic'
 let m=g.measureText(str),s=min(1,limit/m.width), off=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2
 set(x,y,s)
 if(outline){g.lineWidth=width;g.strokeStyle=outline;g.strokeText(str,0,off)}
 g.fillStyle=c;g.fillText(str,0,off);end()
}
function sticker(str,x,y,size,col=D,rot=0,limit=905,font='L'){
 set(x,y,1,rot)
 text(str,0,13,size,'#74459f',font,'#74459f',28,limit)
 text(str,0,0,size,col,font,'#fffdf7',24,limit);end()
}
function star(x,y,s=1,c=Y,r=0,st=null){
 set(x,y,s,r);path('M0-31Q4-5 25 0Q4 5 0 31Q-4 5-25 0Q-4-5 0-31Z',c,st,3);end()
}
function heart(x,y,s=1,c=R,r=0,st=null){
 set(x,y,s,r);path('M0 14C-28-3-11-20 0-10C12-20 27-3 0 14Z',c,st,2)
 oval(-8,-6,3.6,2.4,'#ffffffaa',null,0,-.6);end()
}
function cloud(x,y,s,col){
 set(x,y,s);path('M-149 0Q-155-29-96-30C-94-72-45-89-21-64C10-126 109-92 100-35Q138-39 153-8Q158 5 134 5H-138Z',col)
 box(-85,19,118,9,5,col);box(47,19,31,9,5,col);end()
}
function daisy(x,y,s,c){
 set(x,y,s,.18*sin(t*2+x));path('M0 0L0 55M0 40Q-28 39-29 21Q-11 22 0 40M0 47Q10 22 32 28Q28 45 0 47','#7662ba','#7662ba',5)
 for(let k=0;k<5;k++)oval(17*sin(k*TAU/5),-17*cos(k*TAU/5),12,17,c,null,0,k*TAU/5)
 dot(0,0,12,'#ffbf67');end()
}
function background(night){
 g.fillStyle=linear(0,1610,'#9991f1','#dec4ff','#ffe0e0','#ffdaa8');g.fillRect(0,0,1080,1920)
 g.save();g.globalAlpha=night
 g.fillStyle=linear(0,1640,'#514298','#9077dc','#b899f1','#ffc3ce');g.fillRect(0,0,1080,1920);end()
 g.fillStyle=radial(526,882,630,'#fff8ea88','#ffdef35a','#ffffff00');g.fillRect(0,0,1080,1650)
 for(let j=0;j<100;j++){
  let x=(j*593.36)%1120,y=(j*j*245.51)%1600
  g.globalAlpha=.38+.31*cos(t*2+j)
  dot(x,y+9*sin(j+t*1.5),j%4+1.3,W)
 }
 g.globalAlpha=1
 for(const [x,y,s] of [[80,415,.87],[937,175,.93],[311,107,.56],[988,681,.8],[78,979,.89],[933,1282,1.28],[123,730,1.21],[767,531,.8],[951,477,.51],[358,675,.5],[51,805,.42],[265,351,.45],[1018,1126,.8],[150,1206,1.3]]){
  star(x,y,s*(1+.23*cos(t*5+x)),x%2?Y:'#fff9dc',.14*sin(t*2+x))
 }
 // A sleepily smiling crescent
 set(149-67*night,200+26*night+11*sin(t*1.7),1,-.16)
 path('M31-69C-33-58-25 43 58 32C34 92-74 81-74 1C-74-48-33-84 31-69Z','#ffe181','#fff7be',7)
 path('M-55 4Q-45 16-35 5',null,'#995c67',5);oval(-55,20,9,5,'#ff987d');star(31,-22,.8,'#fff7bf');end()
 cloud(-31+57*sin(.35*t),576,1.4,'#fffaf475');cloud(1096+69*sin(t*.42),833,1.72,'#fffaf486')
 cloud(1088+55*cos(t*.42),338,1,'#fff6ff65');cloud(80+31*sin(t*.3),1145,1.3,'#fffafa77')
 path('M0 1290Q163 1244 454 1464Q715 1517 1080 1246V1920H0Z','#b699ea')
 path('M0 1519Q191 1375 443 1452T1080 1403V1920H0Z','#927cd9')
 path('M-40 1591Q494 1432 1120 1586V1960H-40Z','#c1aafa')
 path('M-40 1738Q301 1667 708 1754T1120 1661V1960H-40Z','#a28ae4')
 path('M-40 1875Q272 1781 677 1851T1120 1821V1960H-40Z','#9582d6')
 for(let [x,y,z,c] of [[105,1480,.86,W],[179,1530,.58,Y],[963,1486,1.13,Y],[883,1445,.65,W],[109,1710,.77,'#ffcdde'],[264,1665,1.1,W],[795,1729,.72,W],[1017,1686,.75,'#ffe1ec'],[588,1833,.54,Y]])daisy(x,y,z,c)
 for(let j=1;j<19;j++){set((j*217.7)%1024,1520+(j*129)%373,.63+.22*(j%3));path('M0 0L-9-13M13 1L19-12',null,'#7962c099',7);end()}
}


const fur=(x,y,r)=>radial(x,y,r,'#ffffff','#fffcf6','#fff8f1','#ffdadb')
function face(k,m,fatigue,blink,gaze,dy){
 set(k*43,0,1)
 const bored=m==='tired'||m==='faint',peace=m==='sleep'||m==='yawn'
 const happy=m==='yay'||m==='wink'&&k===1
 if(happy||peace||blink>.93){
  path(happy?'M-13 2Q0-17 13 2':'M-13 0Q0 14 13 0',null,D,5.6)
 }else if(m==='love'){
  heart(0,0,1.21,R,-.21*k)
 }else if(m==='shock'){
  oval(0,0,6,8,D);dot(-2,-3,1.8,W)
 }else if(m==='death'){
  path('M-11-11L11 11M-11 11L11-11',null,D,6)
 }else if(m==='stare'){
  path('M-15 0H15',null,D,5.5)
  path('M-11 6H-4M2 6H9',null,'#9c839c',1.5)
 }else{
  let r=m==='whoa'?18:m==='plead'?17:14
  set(gaze,dy,1,0,max(.07,1-blink))
  let lid=bored?(m==='faint'?(k===1?10:4):1):-30
  g.save()
  if(bored){g.beginPath();g.rect(-24,lid,48,30);g.clip()}
  oval(0,0,r,r+2,linear(-14,32,'#221a34','#48304c','#9f5e80'),'#331e39',1.7)
  path('M-8 10Q0 16 8 10',null,'#ffbdd1',2.6)
  if(m==='whoa')star(0,-2,.52,Y,.09*cos(t*7))
  else {dot(-5,-6,5.4,'white');dot(5,-10,1.75,'#fff9');dot(6,5,2.6+.6*sin(t*9),W)}
  if(m==='plead')oval(0,9,11,4,'#bfe9ffcf')
  end()
  if(bored)path('M-16 '+lid+'h32',null,D,4.5)
  end()
 }
 if(['plead','yawn','tired','faint','shock','stare'].includes(m)){
  set(0,m==='stare'?-16:-25-3*sin(t*4+k),1,k*(m==='stare'?-.24:.26))
  path('M-8 0Q0-5 8 0',null,'#613a54',3.5);end()
 }
 end()
}
function head(m,fatigue,ear,blink,gaze=0,dy=0,yawn=0,mini=false){
 for(let k of [-1,1]){
  let flop=(k===1?20:11)+fatigue*(k===1?54:50)+sin(6*t+k)*4+ear*(k===1?1:.69)
  if(m==='sleep')flop=64+sin(t*3+k)*3
  set(k*48,-49,k,k*flop*PI/180,1)
  path('M-25 1C-35-113 38-91 24-25Q21-9 19 1Z',fur(0,-61,65),D,4.8)
  path('M-13-5C-21-92 24-78 10-9Z',linear(-60,56,'#ff8ea8','#ffdad8'))
  path('M-11-48Q-10-58-5-61',null,'#fff8fa',3.5);end()
 }
 path('M-1-74C61-74 88-41 96-14C126 30 100 66 48 69Q-2 77-49 69C-102 66-127 33-96-14C-88-43-61-74-1-74Z',fur(-5,-38,117),D,4.8)
 path('M-77-23Q-67-43-45-51',null,'white',7)
 for(let k of [-1,1]){
  set(k*66,17,1+.07*sin(4*t+k),.08*k,.61)
  dot(0,0,28,radial(0,0,28,'#ff879f','#ff99af','#ffb4bf','#ffb8c100'))
  path('M-9-5L-13 6M1-5L-3 6M11-5L7 6',null,'#fa7894',3.2)
  oval(-13,-9,4,3.6,'#fff9f3')
  end()
  face(k,m,fatigue,blink,gaze,dy)
 }
 set(gaze*.45,dy*.5,1)
 path('M-4 0Q0-3 4 0Q4 4 0 4Q-4 4-4 0','#ea8395')
 if(['yay','shock','whoa','yawn','wink'].includes(m)){
  let r=m==='yawn'?7+6*yawn:m==='yay'?12:m==='shock'?5:8
  let h=m==='yawn'?7+14*yawn:m==='shock'?6:9+sin(t*10)
  oval(0,7+h,r,h,'#542940');oval(0,7+h*1.49,r*.68,h*.39,'#ff8ca0')
 }else path(m==='stare'?'M-8 10h16':m==='faint'||m==='plead'?'M-8 13Q0 4 8 13':m==='sleep'||m==='tired'?'M-7 8Q0 14 7 8':'M-11 7Q-6 17 0 7Q6 17 11 7',null,D,4)
 end()
 set(0,-74,1,.12*sin(5*t)+ear*.014)
 path('M0 0Q1-13-4-20',null,D,4)
 path('M-1-12Q-30-9-32-33Q-4-36-1-12ZM1-13Q0-40 31-42Q31-15 1-13Z',linear(-42,36,'#d8f58a','#9ed660'),D,4)
 path('M9-25q4-7 12-9M-21-26l6 4',null,'#f2ffae',3.8)
 end()
 if(mini)return
 if(m==='tired'||m==='plead'){
  set(91,-29+7*sin(5*t),1)
  path('M0-14Q-22 15 0 16Q22 15 0-14Z','#7cd6ff',W,3.3);dot(-4,7,3,W);end()
 }
 if(m==='yawn'){
  for(let k of [-1,1]){dot(k*55,9+4*yawn,3.8,'#a0deff',W,1.2)}
 }
 if(m==='sleep'){
  let z=.5+.5*sin(4*t+.3)
  set(10+z*9,-5-10*z,.51+.6*z)
  dot(0,0,15,'#b5e6ffb0','#9acfed',1.6);path('M-10-4Q-8-10-3-10',null,W,3);end()
 }
}
function body(m,fatigue,blink,ear,phoneAngle,swipe){
 dot(76,73,22,fur(78,64,35),D,4.8);oval(0,70,83,46,'#ffe8e5',D,4.8)
 set(0,0,1,-.053+.053*sin(t*4.9))
 head(m,fatigue,ear,blink,2*sin(4*t),3,0);end()
 set(0,74+1.8*sin(t*7)+43*e(1.84,2),1,phoneAngle)
 box(-33,-36,68,78,14,'#a28ae5',D,4.8)
 box(-28,-36,63,74,12,linear(-36,75,'#e6dcff','#bdabff','#9374e6'),D,3.3)
 box(-21,-30,18,17,6,'#9578dc');dot(-12,-22,5.3,'#4b375e',D,1.6);dot(-13,-23,1.8,W)
 path('M4-30H23',null,'#efe8ff',3)
 heart(4,8,.97,W);heart(4,8,.68,'#ff91b3')
 for(let k of [-1,1])oval(k*40,-2-(k===1?swipe*21:0),19.5,15.5,fur(k*40,-9,34),D,4.8,-k*.55)
 end()
 for(let k of [-1,1]){
  set(k*69,94+2*sin(t*7+k),1,.4*k+.1*sin(t*8))
  oval(0,0,25,29,fur(0,-9,44),D,4.8)
  heart(0,7,.79,'#ffaab9')
  dot(-11,-7,4.5,'#ffabbc');dot(0,-12,4.5,'#ffabbc');dot(11,-7,4.5,'#ffabbc');end()
 }
}
function zzz(x,y,z){
 for(let j=0;j<3;j++){
  let p=(t*.72+.333*j)%1
  set(x+130*p+18*sin(p*TAU),y-190*p,z*(.5+.76*p),.27*sin(p*TAU))
  g.globalAlpha*=min(1,6*p,6*(1-p))
  text('z',0,0,72,'#8454cb','F',W,10);end()
 }
}


// Video arrivals are the musical accents. The counter advances once per arrival.
const beats=[2,3.04,3.56,4.08,5.1,5.62,6.14,6.91,7.42,7.93,8.45,9.45]
function cues(){
 let idx=0,progress=0,fling=0,accent=0
 for(let j=1;j<beats.length;j++){
  const b=beats[j],slide=e(b-.24,b+.055)
  if(t>=b-.24){idx=j-1;progress=slide}
  fling+=pulse(b-.10,.088);accent+=pulse(b+.012,.087)
 }
 const n=idx+1+(progress>.65?1:0)
 if(progress===1){idx++;progress=0}
 return {idx,progress,n,fling,accent}
}
function screen(idx){
 feed(g,idx,t)
 // Social controls on the right. Keep the feed artwork clear of the bottom UI.
 set(615,347,1.5,.03);heart(0,0,1.74,'#ff597d',0,W);end()
 set(615,461,1)
 path('M-25 28L-20 12C-41-12-13-35 11-26C42-16 34 24 3 24Q-5 24-12 21Z',W,'#49234a44',3)
 for(let k=-1;k<=1;k++)dot(11*k,-2,3.5,'#ac91d1')
 end()
 path('M586 558L646 538L625 595L614 572Z M614 572L646 538',W,'#aaaaaa70',3)
 g.fillStyle=linear(575,255,'#24152e00','#27142e88');g.fillRect(0,575,700,255)
 box(46,686,207,16,9,'#fffcffcd');box(46,720,408,12,8,'#fffcffa1');box(46,749,330,12,8,'#fffcffa1')
}
function phone(cue,m,ft,blink){
 let {idx,progress:p,n,fling,accent}=cue
 box(-416,175,38,104,13,'#9e89df',D,10)
 box(380,214,37,152,13,'#9e89df',D,10)
 box(-411,3,822,1470,114,'#9276c9',D,12)
 box(-408,0,816,1445,112,'#d5c4ff',D,11)
 box(-394,14,788,1440,102,'#313049',W,6)
 set(-375,33,750/700)
 g.beginPath();g.roundRect(0,0,700,1190,83);g.clip()
 g.fillStyle='#26233c';g.fillRect(0,0,700,1230)
 set(0,102)
 g.save();g.beginPath();g.rect(0,0,700,830);g.clip()
 set(0,-830*p);screen(idx);end()
 if(p>0){set(0,830*(1-p));screen(idx+1);end()}
 if(fling>.12){
  g.globalAlpha*=fling*.78
  for(let k=0;k<8;k++){
   let x=70+77*k,y=(k*164+870*(1-p))%810
   box(x,y,5,57+k*8,3,'#fff8ea77')
  }
 }
 end();end()
 g.fillStyle='#f6efff';g.fillRect(0,0,700,108)
 text('1:'+('0'+(n-1)).slice(-2),114,56,39,D,'N')
 box(556,39,62,31,9,null,D,4);box(623,49,4,11,2,D)
 box(561,44,52-(n-1)*3.83,21,5,n>9?'#ff5485':'#6a54a4')
 for(let j=0;j<4;j++)box(478+j*14,60-j*6,10,10+j*6,4,D)
 set(350,54,1+.086*accent)
 box(-104,-45,208,90,45,'#161323')
 dot(0,0,16,'#090914');dot(0,0,11,'#14112a');dot(-3,-4,3.8,'#262446')
 set(-56,5,.303)
 head(m,ft,0,blink,0,0,1,true)
 end()
 text(String(n),55,0,51+6*accent,'#eee4ff','N');end()
 end()
}
function tag(x,y,label,size=47,bg=P,fg=W){
 g.font=size+'px N'
 let w=g.measureText(label).width+74,h=size+34
 set(x,y);box(-w/2,-h/2+6,w,h,h/2,'#663e91')
 box(-w/2,-h/2,w,h,h/2,bg,W,6);text(label,0,-1,size,fg,'N');end()
}
function opening(mix,cover){
 let a=1-e(1.68,2.02)
 if(a>.001){
  set(540,432-650*(1-a),.98+.02*sin(2*t),-.042)
  g.globalAlpha=a
  tag(0,-178,'ME AT 1 AM',50)
  let f=cover?1:.94+.06*spring(t+.02,11)
  set(0,0,f)
  sticker('“One more',0,-19,190,D,0,885)
  let b=cover?1:.87+.13*spring(t-.13,12)
  set(0,161,b,-.02)
  sticker('Reel.”',0,0,228,'#f5508b',0,749);end()
  star(-354,142,1.33,Y,.19,W);star(-301,200,.85,W);star(339,113,.82,W);star(381,167,1.52,Y,.09,W)
  end();end()
 }
 set(540,1592,1)
 g.globalAlpha=1-mix;oval(0,0,337-29*sin(t*6),46,'#5c478d42');end()
}
function bubble(str,at,until,width,rotation,em=false){
 if(t<=at||t>=until)return
 let scale=spring(t-at,14)*(1-e(until-.16,until))
 if(scale<.01)return
 set(530,299+10*sin(3*t),scale,rotation+.014*sin(4*t))
 // Hand-shaped tail tucked behind the bubble.
 box(-width/2,-74,width,168,84,'#6f4ca9')
 box(-width/2,-88,width,168,84,W,D,8)
 path('M-64 66Q-50 100-88 122Q-30 124 1 70',W,D,8)
 box(-85,33,131,41,14,W)
 text(str,0,-5,96,em?'#df407b':D,'F',null,0,width-105)
 end()
}
function introBunny(mix){
 const wink=t>.88&&t<1.45, love=t>1.45&&t<1.79
 let beat=sin(2*TAU*(t-.095))
 let hop=18*beat-41*pulse(1.03,.14)-19*pulse(.28)
 let sc=lerp(3.17,2.65,mix)
 set(533+12*sin(5*t),lerp(1179+hop,769,mix),sc*(1-.016*beat),-.02+.057*sin(t*4),sc*(1+.024*beat))
 body(love?'love':wink?'wink':'bright',0,pulse(.7,.046),6*sin(t*7)-18*pulse(1.1),.1+.07*sin(5*t),pulse(.52)+pulse(1.5))
 end()
 for(let k of [-1,1]){
  let p=(t*.72+(k>0?.08:.4))%1
  set(540+k*(375+24*cos(t*3)),990-260*p,1-mix)
  g.globalAlpha=clamp(1.5*sin(PI*p))
  heart(0,0,2.4+.21*sin(t*8),'#ff729c',.3*k,W);end()
  star(540+k*405,1188+31*cos(3*t+k),1.31+sin(t*8+k)*.3,Y,.14,W)
 }
}


function action(mix,out){
 const q=cues(), {fling,accent,n}=q
 const punch=e(9.92,10.08)*(1-e(11.38,11.75))
 const sleepy=e(11.48,11.84), yawn=e(7.55,8.21)*(1-e(9.1,9.57))
 let fat=(.32*e(3.9,5.22)+.65*e(6.5,8.13))*(1-.04*punch)
 let m=t<2.65?'whoa':t<3.2?'yay':t<3.85?'bright':t<4.47?'shock':t<5.44?'plead':t<6.03?'tired':t<6.55?'bright':t<7.23?'faint':t<7.57?'tired':t<9.36?'yawn':t<9.97?'faint':t<11.51?'stare':'sleep'
 const blink=max(...[2.54,3.67,4.88,5.74,6.61,7.31,9.43,10.94].map((b,j)=>pulse(b,j===5?.114:.05)))
 const top=920+1080*(1-mix)+out*1110-14*accent+20*fling+55*sleepy+21*punch+49*pulse(11.72,.084)
 const lean=.013*sin(t*3.7)+.025*fling+.12*(1-mix)-.04*out
 const droop=10+32*fat+18*sin(t*5)*fat+65*pulse(5.84,.175)+34*pulse(7.2,.21)+32*sleepy
 const s=2.63+.058*sin(6*t)+.078*accent-.1*fling+.16*yawn+.16*pulse(6.13)
 const x=535+18*sin(t*4)*(1-punch)+36*sleepy
 const y=773+droop-35*accent+21*fling-67*yawn-30*pulse(6.12,.093)+13*cos(t*5)+25*punch+55*pulse(11.7)
 const ear=8*sin(t*5)+11*accent-16*fling-29*pulse(6.2)+8*yawn+19*pulse(11.63)
 const tilt=.045*sin(t*5)+.092*sin(t*2.3)*fat-.08*pulse(4.36,.44)+.16*sleepy-.04*punch
 const close=1+.26*punch
 set(540,844+65*punch,close,-.02*punch);g.translate(-540,-844)
 if(t<2.01)introBunny(mix)
 else{
  let squash=1+.13*pulse(5.88)+.06*pulse(9.48)+.21*pulse(11.72,.084)
  set(lerp(x,538,out),lerp(y,975,out),lerp(s*squash,3.18,out),tilt,lerp(s/squash,3.18,out))
  head(m,fat,ear,blink,2*cos(t*4),3*(1-punch)+fling*4,yawn);end()
 }
 if(t>=2.01&&t<9.95){
  if(t<3.12){
   let s=min(spring(t-2.05,12),1-e(2.88,3.12))
   for(let k of [-1,1]){heart(538+k*326,724-95*(t-2),2.6*s,R,k*.32,W);star(535+k*360,796-40*(t-2),s,Y,0,W)}
  }else if(m==='shock'){
   set(891,636,1,.2)
   sticker('?!',0,0,125,R);end()
  }else if(m==='yawn'||m==='faint')zzz(827,676,.91)
  if(t>5.9&&t<6.54){
   for(let k of [-1,1]){
    set(538+k*324,669,k,0,1);g.globalAlpha=1-e(6.28,6.54)
    path('M-10-32L14-77M17 3L64-19M11 41L47 53',null,W,16)
    path('M-10-32L14-77M17 3L64-19M11 41L47 53',null,'#f85c8a',8)
    end()
   }
  }
 }
 set(535,top,1,lean)
 phone(q,m,fat,blink)
 if(t>1.89&&out<.45){
  for(let k of [-1,1]){
   let up=k===1?fling:0
   set(k*179+up*30,6+21*up,e(1.89,2.04)*(1-e(11.79,12.04)),k*-.29+up*.53)
   oval(0,0,59,50,fur(-6,-15,77),D,11)
   path('M-18 26l5 10M4 25l3 10',null,'#f1baba',6);end()
  }
 }
 end()
 end()
 bubble('okay, ONE.',2.02,3.84,654,-.045)
 bubble('that’s four.',3.96,5.057,674,.035)
 bubble('I’m awake!',5.36,7.28,669,-.04)
 bubble('I’m awa…',7.34,9.64,592,.035)
 if(t>9.94&&t<11.69){
  let a=spring(t-9.94,14)*(1-e(11.44,11.66))
  set(536,249,a,-.04)
  sticker('YOU SAID',0,0,132,D,-.01,804)
  if(t>10.34){set(0,141,spring(t-10.34,17),.021);sticker('ONE.',0,0,176,'#f64f88');end()}
  end()
 }
}
function outro(out){
 if(t<=11.75)return
 if(t>11.93){
  let a=spring(t-11.93,9)
  set(540,337,a,-.04+.014*sin(4*t))
  sticker('Loopi',0,0,252,'#6437ba',0,871,'N')
  star(-362,-62,1.24,Y,.14,W);star(-402,14,.72,W);heart(373,-20,2.31,R,.42,W)
  end()
 }
 if(t>12.28){
  set(533,545,spring(t-12.28,11))
  text('Your Reel counter for Android',0,0,54,D,'N',W,12,801);end()
 }
 if(t>=11.75)zzz(795,761+42*out,1.3)
 set(536,lerp(1049,1290,out),1)
 let pop=spring(t-11.79,9), active=e(11.78,12.18)
 if(pop>.001){
  let w=lerp(204,856,pop),h=lerp(100,291,pop)
  box(-w/2,-h/2+17,w,h,78,'#6a56a7')
  box(-w/2,-h/2,w,h,78,linear(-150,314,'#483460','#211930'),W,10)
  if(active>.01){
   set(0,0,active)
   star(-363,-55,.82,Y);star(344,66,.68,'#ddbeff');star(365,34,.4,W)
   text('12 Reels! Nap time.',0,-66,60,'#e4d4ff','N')
   text('1 hr time-out',0,30,93,W,'F')
   end()
  }
  if(t>12.02){
   for(let k of [-1,1]){
    set(k*173,-h/2+4,spring(t-12.02,12),-.16*k)
    oval(0,0,61,44,fur(0,-15,62),D,10);oval(0,4,25,15,'#ffabbd');end()
   }
  }
 }
 end()
 if(t>12.68){
  set(540,1531,spring(t-12.68,9))
  tag(0,0,'Set your Reel limit',53,'#7747ce')
  end()
 }
}
function scene(time,cover=false){
 t=time
 const mix=e(1.65,2.01),out=e(11.76,12.38)
 background(.15+.85*e(3,10))
 if(t<2.01)opening(mix,cover)
 action(mix,out)
 outro(out)
}
// A star expands into the opening frame so repeat playback has no hard cut.
function frame(time,cover=false){
 scene(time,cover)
 if(time<15.48)return
 const k=sm((time-15.48)/.52)
 const shape=new Path2D('M0 -1 Q.17 -.19 .96 -.02 Q.23 .19 0 1 Q-.23 .19 -.96 -.02 Q-.17 -.19 0 -1Z')
 function wipe(rad,fill){
  if(rad<.1)return
  set(540,959,rad,.5*(1-k))
  if(fill){g.fillStyle=fill;g.fill(shape)}
  else{g.clip(shape);g.setTransform(res,0,0,res,0,0);scene(0)}
  end()
 }
 let r=3100*k
 wipe(r,'#fff2a0');wipe(r-200,'#ff9fbd');wipe(r-408,'#fffaf4');wipe(r-571,null)
}
async function run(){
 let cmd=process.argv[2]
 if(cmd==='movie'){
  const fps=+process.argv[3]||60
  for(let i=0;i<16*fps;i++){
   frame(i/fps)
   if(i%120===0)console.error('Frame',i)
   if(!process.stdout.write(can.data()))await new Promise(r=>process.stdout.once('drain',r))
  }
 }else if(cmd==='cover'){
  frame(.42,true)
  fs.writeFileSync('Loopi-One-More-Cover.png',can.toBuffer('image/png'))
 }else{
  for(let k of process.argv.slice(2)){
   frame(+k)
   fs.writeFileSync('v'+k+'.png',can.toBuffer('image/png'))
  }
 }
}
run()
