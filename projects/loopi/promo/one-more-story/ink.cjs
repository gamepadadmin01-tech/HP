// The same Nunito family as the app. Oversample before subpixel compositing.
const fs=require('fs'), {createCanvas,GlobalFonts,loadImage,Path2D}=require('../one-more/node_modules/@napi-rs/canvas')
const app='../../app/src/main/assets/'
fs.mkdirSync('ink',{recursive:true})
for(const w of [800,900,1000]) GlobalFonts.registerFromPath('../one-more/node_modules/@fontsource/nunito/files/nunito-latin-'+w+'-normal.woff2','Face'+w)
const ink='#341e54',cream='#fffdf9',gold='#ffde75',lilac='#cfc3ff',pink='#ff96bd'
let c,g
function fresh(w,h){
 c=createCanvas(w*2,h*2);g=c.getContext('2d');g.scale(2,2);g.lineCap='round';g.lineJoin='round'
}
function save(name){fs.writeFileSync('ink/'+name+'.png',c.toBuffer('image/png'))}
function grad(x,y,a,b,...colors){let q=g.createLinearGradient(x,y,a,b);colors.forEach((col,i)=>q.addColorStop(i/(colors.length-1),col));return q}
function fill(f,s,w=1){if(f){g.fillStyle=f;g.fill()}if(s){g.strokeStyle=s;g.lineWidth=w;g.stroke()}}
function box(x,y,w,h,r,f,s,l){g.beginPath();g.roundRect(x,y,w,h,r);fill(f,s,l)}
function oval(x,y,w,h,f,s,l){g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);fill(f,s,l)}
function line(path,col,l=4){g.strokeStyle=col;g.lineWidth=l;g.stroke(new Path2D(path))}
function font(size,w=1000){g.font=size+'px Face'+w;g.textBaseline='middle'}
function measure(text,kerning){return [...text].reduce((t,a)=>t+g.measureText(a).width+kerning,0)-kerning}
function txt(text,x,y,sz,f=cream,w=1000,kerning=-.025,center=true,border=0,outline=ink){
 font(sz,w);let k=sz*kerning
 if(center)x-=measure(text,k)*.5
 let x0=x
 if(border){
  g.lineWidth=border;g.strokeStyle=outline
  for(let l of text){g.strokeText(l,x,y);x+=g.measureText(l).width+k}
  x=x0
 }
 if(f){g.fillStyle=f;for(let l of text){g.fillText(l,x,y);x+=g.measureText(l).width+k}}
}
function word(name,text,col=cream,size=148,style='pop'){
 fresh(40,40);font(size)
 const wt=Math.ceil(measure(text,-size*.032)+64)
 fresh(wt,Math.round(size*1.6));let y=.78*size
 if(style==='pop'){
  g.shadowColor='rgba(44,16,78,.30)';g.shadowOffsetY=10;g.shadowBlur=21
  txt(text,wt/2,y+9,size,null,1000,-.032,true,18,ink);g.shadowColor='transparent'
  txt(text,wt/2,y+7,size,ink,1000,-.032,true,17,ink)
  txt(text,wt/2,y,size,col,1000,-.032,true,17,ink)
 }else txt(text,wt/2,y,size,col,1000,-.032)
 save(name)
}
function chip(name,text,bg=ink,fg=cream,size=53,spacing=.04){
 fresh(40,40);font(size)
 let w=Math.ceil(measure(text,size*spacing)+98)
 fresh(w+28,size+97)
 box(9,19,w,size+53,(size+53)/2,ink)
 box(9,11,w,size+53,(size+53)/2,bg,ink,5)
 txt(text,9+w/2,11+(size+53)*.51,size,fg,1000,spacing)
 save(name)
}
word('promise','One more Reel.',cream,156)
word('one','One more',cream,176)
word('reel','Reel.',gold,202)
chip('swear','I swear.',gold,ink,72,-.025)
chip('limit','MY LOOPI LIMIT',ink,'#ffefa8')
chip('reset','RESET TIME',ink,'#ffefa8')
word('five','5 Reels',gold,182)
word('alarm','7:00 AM',gold,175)
word('meet','Meet Loopi!',cream,145)
word('counts','Loopi counts',cream)
word('each','each new Reel.',gold)
word('scroll','The more I scroll...',cream,122)
word('sleepier','the sleepier he gets.',gold,121)
word('done','Five. We’re done.',cream,135)
word('right','Right?',gold,178)
word('bonus','2 bonus Reels!',gold,132)
word('wait','Wait...',cream,135)
chip('roll','RANDOM BONUS  •  1–10',ink,'#fff3c6',48,.019)
word('bonk','BONK!',gold,149)
word('clock','Clocking out.',cream,143)
word('paused','Reels paused',cream)
word('until','until 7 AM.',gold)
word('both','We both needed',cream,132)
word('rest','a break.',gold,157)
word('call','Set your scroll limit.',cream,104,'simple')
chip('android','FOR ANDROID','#c2f794',ink,53,.08)
word('z','z',gold,101,'simple')
word('plus','+1',gold,115)
fresh(200,220)
g.beginPath();g.moveTo(100,0);g.bezierCurveTo(113,78,118,91,199,110);g.bezierCurveTo(118,129,113,141,100,220);g.bezierCurveTo(87,141,82,129,1,110);g.bezierCurveTo(82,91,87,78,100,0);fill('#fff3a3');save('shine')
fresh(230,240)
line('M54 117V76A61 61 0 0 1 176 76V107',ink,28)
line('M54 117V76A61 61 0 0 1 176 76V107',grad(0,0,140,97,'#fffde6','#ffcd68','#ffac47'),18)
save('loop')
fresh(230,240)
box(12,90,206,138,43,grad(0,94,0,220,'#fff7bf','#ffda64','#ff9c42'),ink,10)
line('M29 135Q30 109 58 108L115 108','#fff9d7',8)
oval(115,147,18,18,ink)
box(106,147,18,44,8,ink)
save('lock')
fresh(180,104)
oval(90,52,77,41,'#ebcdff33')
oval(90,52,71,36,null,'#ffffffe8',7)
save('orbit')
async function message(){
 const art=fs.readFileSync(app+'art.js','utf8')
 const bun=new Function(art+';return bunny(9);')()
 const defs=fs.readFileSync(app+'index.html','utf8').match(/<defs>[\s\S]+?<\/defs>/)[0]
 const svg=bun.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="900" height="840" ').replace(/>/,'>'+defs)
 const img=await loadImage(Buffer.from(svg))
 fresh(302,288);g.drawImage(img,1,4,300,280);save('sleeper')
 // Enlarged presentation of the in-app break bubble, with the same heading and lock row.
 fresh(980,398)
 box(10,15,960,363,89,'#150d32')
 box(10,8,960,363,89,grad(10,0,940,361,'#573a8c','#332152','#1b1533'),'#cebefd',4)
 g.save();g.beginPath();g.roundRect(12,10,956,359,87);g.clip()
 oval(171,208,125,126,'#7150aa')
 oval(18,377,125,125,'#8668c1');oval(128,419,116,128,'#9a7ad5');oval(257,393,93,85,'#7453a9')
 g.restore()
 txt('7 Reels! Nap time.',323,91,58,'#e7ccff',1000,-.021,false)
 txt('7 hours off',320,183,92,cream,1000,-.033,false)
 box(319,242,608,87,40,'#50406e')
 line('M361 287V277A9 9 0 0 1 379 277V287',gold,5)
 box(355,282,29,23,6,gold)
 txt('Reels back at 7:00 AM',404,285,46,cream,900,-.028,false)
 save('bubble')
}
message().catch(e=>{console.error(e);process.exitCode=1})
