// Loopi · One More Story. 60Hz, original film frames. No real account or engagement data.
// Run "node feed.cjs" for production. "node feed.cjs --proof" makes a timing strip.
// The reusable mini-film primitives originate in our own I Can Count insert artwork.
'use strict'
const {createCanvas,Path2D}=require('../one-more/node_modules/@napi-rs/canvas')
const {sin,cos,exp,abs,sqrt,PI,floor}=Math
const fs=require('node:fs'), path=require('node:path')
const out=path.join(__dirname,'feed')
fs.mkdirSync(out,{recursive:true})
const W=540,H=960,T=2*PI, ink='#332036', iv='#fffdf4',peach='#ff9587',cream='#fff1c5'
const surface=createCanvas(1080,2340), c=surface.getContext('2d')
const sat=x=>Math.min(1,Math.max(0,x)), ease=x=>sat(x)**2*(3-2*sat(x))
const mod=(x,m)=>(x%m+m)%m, gauss=x=>exp(-x*x), s=(i)=>mod(sin(i*82.82+71.9)*763951.97,1)
const both=fn=>{fn(-1);fn(1)}
const many=(n,fn)=>{for(let k=0;k<n;k++) fn(k)}
function push(x=0,y=0,a=0,sx=1,sy=sx){c.save(); c.translate(x,y); c.rotate(a); c.scale(sx,sy)}
function pop(){c.restore()}
function alpha(a,draw){c.save(); c.globalAlpha*=sat(a);draw();c.restore()}
function gradient(g,colors){colors.forEach((col,i)=>Array.isArray(col)?g.addColorStop(...col):g.addColorStop(i/(colors.length-1),col));return g}
const linear=(x,y,u,v,...colors)=>gradient(c.createLinearGradient(x,y,u,v),colors)
const down=(y,v,...colors)=>linear(0,y,0,v,...colors)
const rad=(x,y,r,...colors)=>gradient(c.createRadialGradient(x,y,0,x,y,r),colors)
const tint=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)}
function paint(f,b,line,p){
 if(f){c.fillStyle=f;p?c.fill(p):c.fill()}
 if(b){c.lineWidth=line;c.strokeStyle=b;p?c.stroke(p):c.stroke()}
}
function oval(x,y,a,b,f,stroke=null,n=5,rotation=0){
 c.beginPath();c.ellipse(x,y,a,b,rotation,0,T);paint(f,stroke,n)
}
const dot=(x,y,a,f,b,l)=>oval(x,y,a,a,f,b,l)
function box(x,y,w,h,r,f,b,n=5){c.beginPath();c.roundRect(x,y,w,h,r);paint(f,b,n)}
function art(d,f,b,n=5){paint(f,b,n,new Path2D(d))}
function line(d,f=ink,n=5){art(d,null,f,n)}
function clip(d,draw){c.save();c.clip(new Path2D(d));draw();c.restore()}
function shine(x,y,w,h,a=-.42){oval(x,y,w,h,'#fffef4c9',null,0,a)}
function halo(x,y,size,color){dot(x,y,size,rad(x,y,size,color,'#ffffff00'))}
function sparkle(x,y,size,col=iv,angle=0){
 push(x,y,angle,size/12)
 art('M0-16Q2-2 12 0Q2 1 0 16Q-2 2-12 0Q-2-2 0-16Z',col)
 pop()
}
function heart(x,y,size,col='#ff4267'){
 push(x,y,0,size/16)
 art('M0 13C-29-4-12-19 0-9C11-19 29-4 0 13Z',col)
 pop()
}
function sky(...cols){tint(0,0,W,H,down(0,H,...cols))}
function burst(x,y,count,a,col,width=.32){
 push(x,y,a)
 many(count,i=>{
  c.rotate(T/count)
  art('M0 0L-15 -1250 L'+(width*1230*T/count)+' -1250Z',col)
 })
 pop()
}
function shimmer(u,n=24,col=iv){
 many(n,i=>{
   const q=i+88,x=s(q)*W,y=s(q+51)*935+28+18*cos(u*.8+i*7)
   const r=(s(q+29)*9+2)*(1+.44*sin(i*15+u*6))
   if(i%3) sparkle(x,y,r,col,.2*sin(i+u*3))
   else { dot(x,y,r*.4,col); halo(x,y,r*3,col+'64') }
 })
}
function streaks(u,a=0,pale='#ffffff7d'){
 push(270,480,a)
 many(50,i=>{
   const x=940*s(i+15)-470
   const y=mod(s(i+144)*1440+u*(580+220*s(i+731)),1440)-830
   const l=43+160*s(i+230)
   const w=.8+5*s(i+420)
   box(x,y,w,l,w*.4,down(y,y+l,pale.slice(0,7)+'00',pale))
 })
 pop()
}
function cheeks(x,y,r=1){
 both(k=>{
   const j=k*x
   oval(j,y,30*r,19*r,rad(j,y,26*r,'#ff5f82be','#ff5f8200'))
   oval(j,y,16*r,8*r,'#ff857b')
   push(j,y,-.2,r)
   line('M-5-2L-7 2M3-2L1 2', '#ffdad9',2.7)
   pop()
 })
}
function pupil(x,y,r=1,u=0){
 push(x,y,0,r)
 oval(0,0,16,21,down(-20,18,'#171831','#381831','#862c53'),ink,2)
 dot(-5,-7,6.5,iv);dot(5,4,3,'#fff8f7');oval(0,14,7,2,'#ff9eac87')
 pop()
}
function yell(x,y,sx=1,sy=sx){
 push(x,y,0,sx,sy)
 const d='M-36-21C-31-38 31-38 36-21C43-3 26 38 0 38C-26 38-43-3-36-21Z'
 art(d,down(-27,32,'#170f30','#522342','#a22e45'),ink,5)
 clip(d,()=>{
  oval(1,32,30,24,down(7,35,'#ff7f91','#ff5d71'))
  oval(-6,12,9,2.2,'#ffd7d8',null,0,-.25)
  box(-28,-40,56,21,7,iv)
 })
 line(d,ink,4)
 pop()
}
function bean(x,y,r,col1,col2,col3,k=0){
 push(x,y,k)
 oval(0,0,r*1.13,r,rad(-r*.36,-r*.42,r*1.36,col1,col2,col3),ink,5)
 shine(-r*.37,-r*.58,.34*r,.13*r)
 pop()
}
function cloud(x,y,r,shade){
 push(x,y,0,r)
 oval(0,14,104,19,shade)
 dot(-44,3,28,shade);dot(22,-5,39,shade);dot(60,2,27,shade)
 pop()
}
function checkers(x,y,w,h,dx,dy,n,rows,colA,colB) {
 push(x,y)
 many(rows,i=>many(n,j=>tint(w*j+dx*i,h*i+dy*j,w+.5,h+.5,(i+j)%2?colA:colB)))
 pop()
}
// Film 1: an overconfident duck running a pair of homemade jetpacks.
const bodyYellow=(x,y,r)=>rad(x,y,r,'#fffbc0','#ffeb48','#ffcc19','#fb802e')
function visor(k,flat,u){
 push(k*70,-10,k*.075)
 dot(0,0,64,down(-64,65,'#90fafc','#56e2ea','#117bad','#294376'),ink,5)
 dot(0,0,56,down(-50,60,'#37345e','#262c5e','#75315f'),ink,3)
 dot(0,-2,49,linear(-34,-30,30,48,'#b5fff4','#ddf7fd','#ffecca','#ffbad8'))
 if(!flat){
  push(-3*k,-5+u*5,-.12*k)
  oval(0,0,21,27,ink);oval(-2,-2,12,14,'#0d203c')
  dot(-7,-10,7,iv);dot(8,6,3,'#fffefb')
  pop()
 } else {
  line('M-16 -15L15 16M16-15L-13 16',ink,9)
 }
 art('M-47 -10A49 49 0 0 1 18-47L-46 16Z','#ffffff75')
 line('M-42-26Q-31-44-11-47',iv,5.5);dot(35,27,3,'#fbffff')
 pop()
}
function duck(u,shot){
 const boom=shot==='finish', smash=shot==='lens'
 const hit=smash?ease((u-.19)/.12):0
 const bounce=smash?gauss((u-.32)/.06):0
 const arrive=smash?ease(u/.30):0
 const zoom=smash?.66+.91*arrive+.14*bounce:boom?.7+.83*u*u:.79+u*.15
 const j=sin(22*u)
 const x=256+(smash?-55*(1-arrive):boom?40*sin(u*6-1):88*(u-.5)-6)
 const y=smash?520-75*arrive+84*ease((u-.41)/.67):boom?485-87*u+17*cos(11*u):528-130*u+4*j
 sky('#213ecc','#2085ff','#54ddff','#befffc')
 burst(x,y,21,.4+.13*u,'#c1f9ff35')
 halo(x,y,449,'#f8ffffc4')
 many(11,i=>{
  cloud((i%2?548:-7)+42*cos(i*7),mod(127*i+u*430,1180)-100,.6+.9*s(i+17),'#f2fcffad')
 })
 streaks(smash?Math.min(u,.36):u,.13)
 shimmer(u,21)
 push(x,y,(smash?(-.23+.35*arrive)+.02*sin(u*19):boom?.27*sin(6*u):-.09+.08*sin(u*7)),zoom*(1+.16*bounce),zoom*(1-.28*bounce))
 // Fire, exhaust and scarlet scarf.
 if(!smash||u<.3){
  both(k=>{
   push(99*k,81,-k*.14)
   oval(0,130,73,245,rad(0,94,100,'#ffe698a9','#ffffff00'))
   push(0,26,.034*j,1,.91+sin(41*u)*.19)
   art('M-38 1Q-58 98 0 244Q58 103 38 1Z',down(0,235,'#fb5962','#ffae3b','#fff470','#fff28600'))
   art('M-23 0Q-34 84 0 181Q35 74 25 0Z',down(0,181,'#ffffff','#fff5ad','#feefa400'))
   pop()
   box(-31,-100,62,134,27,linear(-30,0,28,0,'#78649b','#faeeff','#677ed2'),ink)
   box(-35,10,70,27,9,'#625896',ink)
   box(-25,15,50,4,2,'#b2b5ef')
   pop()
  })
  both(k=>{push(k*43,143,k*.42+.19*sin(u*20+k));oval(0,0,42,23,'#f69b25',ink);pop()})
  oval(0,66,100,103,bodyYellow(-49,-2,180),ink)
  oval(0,106,57,45,'#fff6aa')
  both(k=>{
   push(106*k,52,k*(.7+.46*sin(u*15)))
   oval(0,2,31,75,bodyYellow(-6,-17,72),ink)
   pop()
  })
  push(-50,40,.87+.28*sin(u*9))
  art('M0 6Q18 113-41 164L6 141 23 172Q65 96 36 0Z',down(0,171,'#ff3b64','#b91543'),ink)
  pop()
  oval(0,70,103,31,down(43,96,'#c32f43','#ff6276','#dc2851'),ink)
 }
 push(0,-32+.6*j,.05*j*(1-hit))
 oval(0,-4,152,123,bodyYellow(-46,-73,214),ink,6)
 art('M-21-121Q-67-148-45-154Q-28-157-9-140Q-15-173 7-165Q25-156 11-126',down(-170,-116,'#fff97d','#ffdb2c'),ink)
 line('M-111-72Q-85-99-65-101','#fff5a9',7)
 both(k=>{
  push(k*135,-12,k*.08)
  box(-23,-25,46,45,10,'#165782',ink)
  pop()
 })
 cheeks(101,53,1.22)
 box(-60,-29,120,35,14,down(-23,8,'#28c2d7','#443d65'),ink)
 both(k=>visor(k,smash&&hit>.7,u))
 push(0,50+2*cos(20*u),0,1+hit*.42,1-hit*.24)
 art('M-55-1Q-54 40 0 43Q48 41 55-3',down(-12,45,'#a6331f','#f57e27'),ink,4)
 oval(0,13,47,14,'#8e291a')
 art('M-17-14C-42-5-69-19-69-2C-69 17-18 20 0 18C18 20 69 17 69-2C69-19 42-5 17-14Q0-25-17-14Z',down(-16,18,'#ffcf70','#ff991b','#f57725'),ink,4)
 shine(-26,-6,13,3.8,-.1)
 both(k=>oval(12*k,-10,2,3,'#cb5b23'))
 pop();pop()
 if(hit>0) both(k=>{push(92*k,101,k*.48,hit);bean(0,0,34,'#fffe9c','#ffe246','#ff9e22');line('M-11-19L-9-9M6-22L7-9','#e79b2b',4);pop()})
 pop()
 if(hit>0){
   alpha(.21*bounce,()=>tint(0,0,W,H,iv))
   alpha(.4*hit,()=>{art('M0 284L321 0H431L0 405Z M0 452L470 0H498L0 479Z','#f6ffff77')
    art('M540 614L269 960H321L540 686Z','#ffffff4a')})
   many(5,i=>{
     const a=i*T/5+u*5
     const x=270+cos(a)*182,y=198+41*sin(a)
     sparkle(x,y,15*(1+.51*sin(a))*hit,'#fffa6c',u*3+i)
   })
 }
}

function montage(i,u){
 const b=sin(u*T), hop=abs(b),pulse=sin(u*11)
 if(i<=2){
  // Original Loopi miniature actors from One More on a new fast stage.
  const feed=require('../one-more/feed.cjs')
  sky(...(i===1?['#9d8ce8','#ffd1e9']:['#ef81af','#ffdbca']))
  push(254,480,.061*b,(i===1?.945:1.008)+.042*sin(6.7*u))
  c.translate(-315,-403); feed(c,i===1?0:7,.12+u*1.23);tint(-120,-180,970,1200,down(-15,850,i===1?'#9d8ce8':'#ef81af',[.19,'#9d8ce800'],[.79,'#ffd1e900'],i===1?'#ffd1e9':'#ffdbca'))
  pop()
  tint(0,0,W,H,down(0,H,'#471865',[.3,'#87086200'],[.65,'#ef557100'],'#ba3372'))
  shimmer(u,23)
  if(i===1){
   push(261,632,.04*b)
   box(-306,-32,612,152,21,down(-32,130,'#464886','#092642'),ink)
   both(k=>{
    oval(164*k,36,103,46,'#101432',ink,5)
    oval(164*k,36,93,40,'#232852','#63fced',3)
    oval(164*k,36,37,16,'#ff5486');oval(164*k,36,7,4,iv)
    oval(164*k+67*sin(22*u),36+30*cos(22*u),6,3,iv)
    many(4,j=>box(16*j-20,j%2?5:12,9,55-(j%2)*7,5,'#121437'))
    many(4,j=>box(16*j-23,20+12*cos(j+u*9),15,12,3,'#ffe973'))
   })
   tint(-269,118,540,5,'#72edff')
   pop()
   both(k=>{push(270+k*210,120,.32*k);art('M-20 0L-89 621L120 620L20 0Z',down(0,620,'#fffacd95','#ffc1ff00'));pop()})
  } else both(k=>heart(270+k*182,264-hop*34,22+7*pulse))
  return
 }
 if(i===3){
  sky('#71d9c1','#effc82','#4db87c')
  burst(270,501,17,.05+u*.22,'#ffffff54')
  shimmer(u)
  push(261,502-30*hop,.10*b,.87+.036*u)
  const green=down(-146,130,'#e8ff65','#7ee444','#18ae7a')
  both(k=>{
   push(137*k,-12,0,k,1)
   art('M-55-16Q-4-92 35-49Q47-71 22-101L72-110C116-22 74 82-38 40Z',green,ink)
   oval(30,-91,34,28,green,ink)
   line('M6-29Q38-32 47-11',ink,5)
   pop()
  })
  push(0,-108-66*hop,.06*pulse)
  box(-201,-7,402,14,7,'#9fb4bb',ink)
  both(k=>{
   box(187*k-19,-63,38,126,11,down(-70,60,'#807aae','#2e2848','#635a80'),ink)
   box(221*k-11,-44,22,88,8,'#454161',ink)
   oval(163*k,6,19,26,green,ink)
  })
  pop()
  oval(0,67,101,85,green,ink)
  oval(0,87,64,59,cream)
  both(k=>bean(64*k,134,37,'#adff63','#88de3b','#45b95d'))
  push(0,-12-15*hop,-.045*b)
  oval(0,0,128,83,green,ink)
  both(k=>{
   dot(65*k,-60,49,green,ink)
   dot(65*k,-60,33,iv)
   pupil(65*k,-64,.83)
  })
  cheeks(85,9)
  yell(0,21,.85,.64+hop*.38)
  pop();pop()
 }
 if(i===4){
  sky('#10104b','#9620a9','#3446c8')
  burst(270,478,38,u*.15,'#6c9cff22',.09)
  shimmer(u,77)
  halo(270,464,250,'#ff7bf5b8')
  push(265,463-32*b,u*T-2,.79+.15*hop)
  oval(0,0,249,65,null,'#fff79c',13)
  oval(0,0,222,51,null,'#f5b48c',7)
  both(k=>{dot(88*k,-93,52,'#f19558',ink);dot(88*k,-93,33,'#ff9996')})
  dot(0,0,147,rad(-45,-58,205,'#ffe2a9','#ffab60','#e66a44'),ink)
  oval(0,55,115,89,iv)
  both(k=>pupil(k*54,-25,1.3))
  cheeks(83,4)
  art('M-13-3Q0-10 13-3L0 9Z','#fc7c76',ink,3)
  line('M-21 8Q-13 21 0 10Q12 20 21 8',ink,5)
  line('M-238 19Q-1 111 238 19','#fff5a7',16)
  both(k=>bean(63*k,54,24,iv,'#fff6dc','#fdbeab'))
  shine(-70,-86,21,7)
  pop()
  dot(85+365*u,195+42*b,28,'#ff956e',ink)
 }
 if(i===5){
  sky('#ff947a','#fff1ac','#75f0f4','#2b67d5')
  burst(327,352,25,.2+u*.08,'#ffe69f6e')
  dot(327,352,129,'#fffbd8')
  shimmer(u)
  const wave=(y,col,u)=>{push(0,y);many(8,j=>{let x=j*107-mod(255*u,107)-55;dot(x,24*cos(u*5+j),75,col)});tint(0,50,W,360,col);pop()}
  wave(566,'#2bc7dc',u)
  push(253+34*b,491-68*sin(PI*u),.32*b-.2,.88)
  art('M-152-43Q-203-51-207-116Q-252-53-209-32Q-231-5-226 25Q-186 15-142-29Z','#5a6ec9',ink)
  art('M-78-73Q-68-143-118-176Q-7-172 35-91Z','#658bde',ink)
  oval(0,0,172,124,down(-110,126,'#90dcff','#4776d9','#284e9e'),ink)
  oval(20,47,129,73,iv)
  oval(35,53,86,45,'#652244',ink)
  oval(37,77,54,15,'#f7667e')
  many(6,j=>{push(-27+j*24,12+Math.pow(j-2.5,2)*2);art('M-13 0L-1 24L14 1Z',iv);pop()})
  box(-84,-77,224,19,9,ink)
  both(k=>{
   push(29+k*55,-49)
   art('M-50-22H50Q44 45 0 39Q-48 38-50-22Z',down(-20,40,'#4a3059','#101024'),ink)
   line('M-29 5L-16-8M-14 7L-2-5',iv,4);pop()
  })
  art('M-211 110Q-20 126 230 103Q177 189-171 159Z',down(112,163,'#ffe668','#ff6030'),ink)
  pop();wave(722,'#2480c3',u)
  many(36,j=>dot(s(j)*540,605+83*sin(8*u+j),s(j+47)*7,iv))
 }
}



// All timestamps below use final edit frame indices. During the cutaway the film clock stops.
const {GlobalFonts}=require('../one-more/node_modules/@napi-rs/canvas')
for (const w of [700,900,1000]) GlobalFonts.registerFromPath(__dirname+'/../one-more/node_modules/@fontsource/nunito/files/nunito-latin-'+w+'-normal.woff2','Screen'+w)
const captions=[
 ['quack.lab','First day at flight school','38.2K','341','1,204','Sky Patrol','#ffae32'],
 ['meow.wav','My cat dropped a beat','62.4K','558','2,079','Purr pressure','#9766ed'],
 ['toast.club','I was told there’d be brunch','14.8K','132','503','Sunny side up','#ed7994'],
 ['frog.day','Never skip leap day','91.5K','825','3,153','Gym and tonic','#91db61'],
 ['orbit.puff','Someone spun the hamster','26.7K','214','643','Cosmic crumbs','#cd71fc'],
 ['fin.chill','Board meeting at noon','80.1K','937','4,026','High tide','#167bd1'],
 ['quack.lab','Forgot the brakes.','112K','1,207','8,392','Sky Patrol','#ffae32']
]
const white='#ffffff',swipes=[636,756,876,996,1326,1452],changes=swipes.map(f=>f+26)
const active=f=>f>=1290?f-150:f
const startTimes=[540,...changes.map(active)]
function text(t,x,y,size,w=900,col=white,align='center'){
 c.font=size+'px Screen'+w;c.fillStyle=col;c.textAlign=align;c.textBaseline='alphabetic'
 const m=c.measureText(t);c.fillText(t,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5)
 return m.width
}
function avatar(j,x,y,scl=1){
 push(x,y,0,scl)
 const accent=captions[j][6]
 dot(0,0,53,linear(-33,47,29,-42,'#ffd858','#fa307e','#b755ff'))
 dot(0,0,46,'#292037');dot(0,0,42,down(-42,44,'#fff9de',accent))
 if(j===1){
  both(k=>{push(k*17,-12,k*.22);art('M-11 6L0-15L12 6Z','#faaf4b',ink,3);pop()})
 }
 if(j===4)both(k=>dot(k*21,-12,9,'#ffbb84',ink,2))
 if(j===3)both(k=>dot(k*14,-14,11,'#98ea83',ink,3))
 oval(0,4,29,22,[0,6].includes(j)?'#ffe759':j===1?'#ffb65c':j===3?'#80dc5b':j===4?'#f5a268':j===5?'#89bcff':'#fff3bb',ink,3)
 both(k=>{dot(k*13,-1,3.4,ink);oval(19*k,7,4,2.3,'#ff8770')})
 if(j===0||j===6){oval(0,9,12,5,'#f69114',ink,2.5)}
 else line('M-4 6Q0 12 4 6',ink,3)
 pop()
}
function loopi(j,f){
 const age=f-startTimes[j],t=f/60
 const popN=gauss((age-4)/4.7),arrival=ease(age/13)
 const tired=sat((j-1+arrival)/4.5)
 const yawn=Math.max(gauss((f-936)/11),gauss((f-1075)/18),gauss((f-1378)/11))
 const blink=Math.max(...[585,710,828,914].map(pos=>gauss((f-pos)/3)))
 const sleep=j===6||j===5&&age>34||j===4&&age>72
 push(540,125)
 box(-228,-76,456,160,80,'#140c283c')
 box(-228,-80,456,160,80,down(-80,80,'#151324','#07070e'),'#211e2afb',2)
 // Camera stays completely still even on the landing frame.
 dot(0,0,31,'#09080f','#252330',2.5);dot(0,0,23,'#161526')
 dot(0,0,17,'#060615');dot(-8,-9,6,'#282640');dot(9,10,3.5,'#262540')
 push(118,-4*popN,0,1+.19*popN,1+.18*popN)
 text(String(j+1),0,2,108,1000,j<4?'#fff8fc':j===4?'#ffe897':'#d8c9ff')
 pop()
 // The eyes, ears and little sprout relax independently as the allowance runs down.
 const low=.11*tired+.077*sin(t*3.7)+.065*yawn
 push(-116,11+2*sin(t*4)-5*popN+3*tired,low,1.45)
 both(k=>{
   push(k*19,-15,k*(.26+.94*tired+.072*sin(t*5+k)-.13*popN))
   oval(0,-12,11,23,'#fffffd');oval(0,-14,5,15,'#ff94b9')
   pop()
 })
 push(0,-24,.15*sin(t*5.4))
 art('M0 2Q-16 3-18-12Q-7-14 0 2M2 2Q1-14 17-17Q16-2 2 2','#c2f47a')
 pop()
 art('M0-25C24-25 43-10 43 11Q42 35 0 34Q-42 35-43 11C-44-9-26-25 0-25Z',down(-25,35,'#ffffff','#fffaf6','#ffdfe4'))
 both(k=>{
  oval(k*29,14,9.5,6,'#ff9eae')
  oval(k*29-3,12,2.2,1.3,'#ffddd2')
  push(k*17,5)
  if(sleep||blink>.85||yawn>.56)line('M-7 0Q0 8 7 0',ink,4.1)
  else if(j===1)line('M-7 3Q0-9 7 3',ink,4.3)
  else if(j>2){oval(0,2,5.5,3.5,ink);line('M-7-1H7',ink,3.5)}
  else{
   const h=(1-.87*blink)*(j===0?8:6)
   oval(0,0,6,h,ink);dot(-2,-.32*h,2.55,iv);dot(2.4,.26*h,1.15,'#fbdfff')
  }
  if(j===3||yawn>.56)line('M-4-9Q0-12 5-10',ink,2.2)
  pop()
 })
 if(yawn>.15||sleep){
   oval(0,15,3.8+yawn*2.5,3.6+6*yawn,ink)
   oval(0,16.6+4*yawn,2.8+yawn,1.2+yawn,'#ff8ba3')
 }else{oval(0,7,2.6,1.9,'#f17c98');line('M-6 12Q-2 18 0 12Q3 18 6 12',ink,2.85)}
 pop()
 if(sleep){
  for(let n=0;n<2;n++){
   let p=mod((t+n*.44)*1.1,1)
   alpha(sin(PI*p),()=>text('z',-74+20*p,-21-34*p,22+9*p,1000,'#d3bdff'))
  }
 }else if(j===1||j===0)sparkle(-58,-30,8+4*sin(8*t),'#ffec9c',.2)
 pop()
}
function chrome(j,f){
 tint(0,0,1080,553,down(0,553,'#140b3692',[.57,'#16093152'],'#140b3600'))
 text('11:59',140,125,51)
 many(4,n=>box(812+14*n,134-n*8,9,9+n*8,4,white))
 push(909,126,0,.83)
 line('M-29-10Q0-34 29-10M-18 2Q0-13 18 2',white,7);dot(0,15,5,white);pop()
 box(957,108,66,34,10,null,white,4);box(963,114,47,22,5,white);box(1027,119,5,12,3,white)
 loopi(j,f)
 text('Reels',52,317,77,1000,white,'left')
 line('M264 309L280 324L296 309',white,7)
 push(984,317)
 line('M-22-23L-12-34H12L22-23H29Q38-23 38-13V19Q38 30 26 30H-26Q-38 30-38 19V-13Q-38-23-29-23Z',white,6.5)
 dot(0,2,15,null,white,6.2);pop()
 // Fixed bottom navigation, reel selected
 tint(0,2112,1080,228,'#101016')
 push(110,2202);line('M-33 31V-6L0-34L33-6V31H11V10Q0-4-11 10V31Z',white,6.5);pop()
 push(325,2202);dot(-5,-5,27,null,white,6.8);line('M15 15L34 34',white,7);pop()
 box(506,2168,68,68,18,null,white,6.3);line('M521 2202H559M540 2183V2221',white,6.6)
 box(721,2168,70,68,19,white,white,4)
 line('M720 2185H792M739 2168L750 2185M760 2168L771 2185','#101016',4)
 art('M749 2196L768 2209L749 2222Z','#101016')
 avatar(4,967,2202,.69)
 box(392,2291,296,11,6,'#ffffffe8')
}
function controls(i,f,p){
 const [name,caption,likes,replies,sends,audio,color]=captions[i]
 const t=f/60
 tint(0,0,1080,2112,down(0,2112,'#110f2a00',[.61,'#190d3200'],[.83,'#170f3366'],'#070715e2'))
 tint(840,650,240,1440,linear(840,0,1096,0,'#11203200','#0e0d211b'))
 push(987,1193)
 c.shadowBlur=7;c.shadowColor='#11121c63';c.shadowOffsetY=2
 line('M0 34C-73-13-27-55 0-23C27-55 73-13 0 34Z',white,6.6)
 text(likes,0,80,38)
 push(0,179)
 line('M-34 1C-34-44 34-46 34 1Q34 12 27 20L32 34L14 30C-13 42-34 24-34 1Z',white,6.6)
 text(replies,0,79,38)
 pop()
 push(0,357)
 line('M-39-9L37-34L14 37L-4 7L-39-9M-4 7L37-34',white,6.6)
 text(sends,0,79,38)
 pop()
 line('M-25 490H25V552L0 531L-25 552Z',white,6.3)
 many(3,n=>dot(0,630+17*n,5,white))
 box(-35,758,70,70,15,down(758,828,color,'#412855'),white,4)
 push(0,793,t*2.9)
 dot(0,0,24,'#202437');dot(0,0,12,color);dot(0,0,4,white)
 line('M-18 0Q-17-13-8-16','#ffffff9f',2.8)
 pop();pop()
 avatar(i,102,1767)
 const w=text(name,179,1767,52,1000,white,'left')
 box(213+w,1734,166,66,20,'#ffffff15',white,3.4)
 text('Follow',296+w,1768,37,900)
 text(caption,57,1884,49,900,white,'left')
 push(58,1992)
 box(-6,-44,731,86,43,'#ffffff21')
 many(5,n=>{const l=11+23*abs(sin(n*1.04+t*9));box(26+n*10,-l/2,5.5,l,3,white)})
 text(audio+'  ·  Original audio',97,0,41,700,white,'left')
 pop()
 tint(0,2104,1080,8,'#ffffff4d');tint(0,2104,1080*p,8,'#ffffffc5')
}
function film(i,f,offset){
 let age=f-startTimes[i]
 let l=i===4?180:120
 let u=(age+18)/(l+30)
 if(i===0)u=age/134
 if(i===6){
  // Arrive at the lens precisely at 1505. Compressed beak and stars linger for the punchline.
  u=age<=27?.04+age*.28/27:age<63?.32+.45*(age-27)/36:.77+(age-63)*.005
 }
 push(0,offset)
 c.beginPath();c.rect(0,0,1080,2112);c.clip()
 push(-54,0,0,2.2)
 if(i===0||i===6)duck(u,i===0?'lift':'lens')
 else montage(i,u)
 pop()
 c.beginPath();c.rect(0,391-offset,1080,1721);c.clip();controls(i,f,sat((age+30)/(l+78)))
 pop()
}
const ease5=x=>sat(x)**3*(10-15*sat(x)+6*sat(x)**2)
const motion=createCanvas(1080,2112),ctx=motion.getContext('2d')
function swipeFX(u){
 const a=ease((u+.05)/.15)*(1-ease((u-.64)/.23))
 if(a<=.01)return
 const touch=p=>{
  const y=ease5((p-.015)/.69)
  return [766+19*y+13*sin(y*PI),1590-720*y]
 }
 const [x,y]=touch(u)
 alpha(a,()=>{
   for(let i=0;i<12;i++){
     const [xx,yy]=touch(u-(12-i)*.011)
     dot(xx,yy,18+i*1.7,'#ffffff16')
   }
   const spread=ease((u+.05)/.49)
   alpha(1-spread,()=>dot(x,y,49+61*spread,'#fffefe2d','#fffdfd',4.2))
   dot(x,y,46,'#2810442b','#ffffffdb',4.5)
   dot(x,y,31,'#ffffffe3')
 })
}
function frame(n){
 const f=active(n)
 const from=swipes.filter(v=>n>v+35).length
 const mark=changes.filter(v=>n>=v).length
 const phase=from<6?(n-swipes[from])/35:0
 const scroll=ease5(phase)
 c.save();c.lineCap='round';c.lineJoin='round'
 if(phase>=0&&phase<=1&&from<6){
  film(from,f,-2112*scroll);film(from+1,f,2112*(1-scroll))
  const blur=2112*(ease5(phase+.115/35)-ease5(phase-.115/35))
  if(blur>1.02){
   ctx.drawImage(surface,0,0)
   for(let i=-3;i<=3;i++){
    if(!i)continue
    alpha(.095,()=>c.drawImage(motion,0,i*blur/6))
   }
  }
 }else film(from,f,0)
 chrome(mark,f)
 if(from<6)swipeFX(phase)
 c.restore()
}
const arg=process.argv.slice(2)
if(arg[0]==='--proof'){
 const samples=arg.length>1?arg.slice(1).map(Number):[575,652,669,813,961,1114,1417,1487,1505,1535]
 const cols=Math.min(5,samples.length),thumb=createCanvas(cols*270,585*Math.ceil(samples.length/cols)),tc=thumb.getContext('2d')
 samples.forEach((n,i)=>{frame(n);tc.drawImage(surface,270*(i%cols),585*floor(i/cols),270,585)})
 fs.writeFileSync(path.join(out,'proof.jpg'),thumb.toBuffer('image/jpeg',94))
}else {
 let first=+arg[0]||540,last=+arg[1]||1709
 for(let i=first;i<=last;i++){
  if(i>1139&&i<1290) continue
  frame(i);fs.writeFileSync(path.join(out,i+'.jpg'),surface.toBuffer('image/jpeg',95))
  if(i%120===0) console.log('frame '+i+' complete')
 }
}


