/**
 * Loopi • I can count — seven original, hand-drawn miniature films, clock, and callback.
 * node inserts.cjs                 Render the complete range at 60Hz, 1080 × 1920.
 * node inserts.cjs 140 369 765     Individual frames by edit number.
 * node inserts.cjs --proof         Storyboard for checking color, scale and timing.
 */
'use strict'
const {createCanvas,Path2D}=require('../one-more/node_modules/@napi-rs/canvas')
const {sin,cos,exp,abs,sqrt,PI,floor}=Math
const fs=require('node:fs'), path=require('node:path')
const out=path.join(__dirname,'inserts')
fs.mkdirSync(out,{recursive:true})
const W=540,H=960,T=2*PI, ink='#332036', iv='#fffdf4',peach='#ff9587',cream='#fff1c5'
const surface=createCanvas(W*2,H*2), c=surface.getContext('2d')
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
 const zoom=smash?.82+1.11*arrive+.16*bounce:boom?.7+.83*u*u:.79+u*.15
 const j=sin(22*u)
 const x=270+(smash?-55*(1-arrive):boom?40*sin(u*6-1):95*(u-.5))
 const y=smash?520-105*arrive+88*ease((u-.41)/.67):boom?485-87*u+17*cos(11*u):541-147*u+4*j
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

function digital(x,y){
 push(x,y)
 box(-116,-32,232,64,17,'#4e163c','#ba2e50',3)
 box(-114,-29,228,57,14,down(-30,30,'#080e28','#23153b','#461535'))
 const strip=(x,y,a=0)=>{
  push(x,y,a)
  art('M-13 0L-10-3H10L13 0L10 3H-10Z','#fff0b1')
  pop()
 }
 c.save()
 c.shadowColor='#ff5400';c.shadowBlur=14
 for(const [j,x] of [-90,-55,-3,32].entries()){
  strip(x,-22);strip(x,22)
  if(j===1)strip(x,0)
  strip(x+13,-11,PI/2);strip(x-13,11,PI/2)
  if(j!==1){strip(x-13,-11,PI/2);strip(x+13,11,PI/2)}
 }
 both(k=>dot(-29,10*k,3.7,'#fff4b2'))
 line('M61 14L68 -7L75 14M64 6H72M81 14V-7L89 6L97-7V14','#fff7c5',3.7)
 c.restore();pop()
}
function clock(u){
 const spin=sin(u*T*10), r=sin(47*u), fury=ease(u*5), hop=abs(sin(u*PI*4)), y=527-40*hop
 const red=rad(-71,-109,305,'#ff9765','#ff362e','#d50037','#700a3f')
 const steel=linear(-45,-65,60,48,'#9db6ff','#fffced','#a498ba','#4b4582')
 sky('#080c32','#1b346d','#37308a','#0b102f')
 push(0,0,-.052)
 box(-69,68,436,457,15,down(72,538,'#111148','#555cca','#ff96bb'),'#0b1442',17)
 halo(90,204,138,'#a0e8ff99');dot(90,204,53,'#c4f5ff');dot(105,189,50,'#252664')
 many(40,i=>sparkle(s(i)*360,s(i+100)*313+83,(1+s(i+3)*3)*(1+.5*sin(7*u+i)),iv))
 many(11,i=>{const x=i*38-30,h=261*s(191+i);box(x,515-h,38,h,1,'#121c59');many(3,j=>{dot(x+11,524-h+j*19,3,'#febb9660')})})
 tint(203,70,14,449,'#171545');tint(-10,264,377,14,'#171545')
 art('M357-5H610V554L426 546Q484 327 357-5',linear(366,23,550,11,'#283774','#16205a','#1e2a64','#101443'))
 pop()
 tint(0,655,W,305,down(655,956,'#7972c7','#3a2b62','#150e39'))
 tint(0,723,W,7,'#edc3ff32');tint(0,734,W,226,down(738,960,'#231443','#453264','#160b31'))
 oval(267,695,246,35,rad(270,695,249,'#09031ee8','#16063000'))
 halo(278,502,343,'#ff335442')
 push(267+9*spin,y,.068*r,1.02+.10*ease(u*3)+.015*r)
 // feet, hammer and jumping twin enamel bells
 both(k=>{
  push(86*k,144,-k*.27)
  box(-18,-29,36,56,11,steel,ink)
  oval(0,25,29,11,steel,ink)
  pop()
 })
 line('M-77-145C-76-229 76-229 77-145',ink,18);line('M-77-145C-76-229 76-229 77-145',steel,10)
 push(0,-130,spin*.46)
 box(-6,-67,12,77,6,steel,ink,3);box(-23,-72,46,26,10,steel,ink,4)
 pop()
 both(k=>{
  let lift=32*abs(sin(35*u+1.7*k))+52*gauss((u-.66)/.074)
  push(k*(113+lift*.43),-128-lift,k*(.68+.22*sin(u*50+k)))
  box(-8,-85,16,117+lift,6,steel,ink)
  dot(0,-80,12,steel,ink)
  art('M-72-8C-67-107 65-103 73-8Z',rad(-30,-65,85,'#ffaf92','#ff3f33','#920835'),ink)
  box(-77,-16,154,20,9,down(-15,5,'#ff8663','#c20b28','#741246'),ink)
  shine(-30,-52,17,4.7,-.61)
  both(j=>{if(j==k)line('M'+(j*84)+' -70q'+(j*19)+' 17 '+(j*17)+' 39','#fff4ae',6)})
  pop()
 })
 dot(0,0,167,red,'#170f38',7)
 line('M-155-16Q-143-126-35-150','#ffb080',5)
 dot(0,0,149,down(-150,150,'#860935','#bc2330','#ff6946'))
 dot(0,0,141,rad(-22,-45,225,'#fffce8','#ffe6a9','#ee7d64'),'#841537',4)
 many(24,j=>{
   push(0,0,j*T/24)
   box(-2,-132,4,j%3?6:11,2,'#ae465c')
   pop()
 })
 digital(0,-58)
 cheeks(95,61,.95)
 both(k=>{
  push(64*k,24,k*.16)
  oval(0,0,29,34,iv,ink,4);dot(-k*5,7+spin*1.5,11,ink);dot(-k*5-3,4,3.5,iv)
  pop()
 })
 yell(0,72,.85+.31*fury,.67+.49*fury+.14*r)
 pop()
 both(k=>{
  push(267+k*222,421+spin*8,.09*r,k,1)
  line('M-27 -81L-5-118L-6-92L16-105','#ffe36b',8)
  line('M-11 65Q17 10-4-31M7 79Q39 34 23-13','#fff2c7',5)
  pop()
 })
 tint(0,0,W,H,rad(271,429,557,'#00083800',[.56,'#00083800'],'#05042297'))
}
function proof(a,name='story'){
 const n=Math.min(5,a.length),thumb=createCanvas(208*n,370*Math.ceil(a.length/n)),tc=thumb.getContext('2d')
 a.forEach((f,i)=>{frame(f);tc.drawImage(surface,(i%n)*208,370*floor(i/n),208,370)})
 fs.writeFileSync(path.join(out,name+'.jpg'),thumb.toBuffer('image/jpeg',94))
}
function frame(f){
 const cuts=[136,153,171,187,204,221,238,270,340,408,748,782]
 const i=cuts.findIndex(a=>a>f)-1, u=(f-cuts[i])/(cuts[i+1]-cuts[i]-1)
 c.save();c.scale(2,2);c.lineCap='round';c.lineJoin='round'
 if(i===0||i===6||i===10)duck(u,i===10?'lens':i===6?'finish':'lift')
 else if(i===8)clock(u)
 else montage(i,u)
 c.restore()
}
function run(){
 const args=process.argv.slice(2)
 if(args[0]==='--proof')return proof([144,163,179,195,211,231,260,357,387,772])
 if(args[0]==='--first')return proof([144,345,365,263,771],'first')
 const shots=args.length?args.map(Number):[...Array.from({length:134},(_,i)=>136+i),...Array.from({length:68},(_,i)=>340+i),...Array.from({length:34},(_,i)=>748+i)]
 for(let f of shots){
  frame(f);fs.writeFileSync(path.join(out,f+'.jpg'),surface.toBuffer('image/jpeg',96))
 }
}
run()
function montage(i,u){
 const b=sin(u*T), hop=abs(b),pulse=sin(u*11)
 if(i<=2){
  // Original Loopi miniature actors from One More on a new fast stage.
  const feed=require('../one-more/feed.cjs')
  sky(...(i===1?['#9d8ce8','#ffd1e9']:['#ef81af','#ffdbca']))
  push(266,480,.093*b,1.08+.23*u)
  c.translate(-315,-403); feed(c,i===1?0:7,.12+u*.54);tint(-120,-180,970,1200,down(-15,850,i===1?'#9d8ce8':'#ef81af',[.19,'#9d8ce800'],[.79,'#ffd1e900'],i===1?'#ffd1e9':'#ffdbca'))
  pop()
  tint(0,0,W,H,down(0,H,'#471865',[.3,'#87086200'],[.65,'#ef557100'],'#ba3372'))
  shimmer(u,23)
  if(i===1){
   push(272,652,.04*b)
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
  push(270,530-30*hop,.12*b,.94+.11*u)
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
  push(270,458-34*b,u*4.6-1.8,.9+.2*u)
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
  push(270+45*b,489-68*sin(PI*u),.32*b-.2)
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

