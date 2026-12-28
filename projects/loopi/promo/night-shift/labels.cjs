const {createCanvas,GlobalFonts}=require('../one-more/node_modules/@napi-rs/canvas')
const fs=require('fs')
for (const w of [800,1000])GlobalFonts.registerFromPath('../one-more/node_modules/@fontsource/nunito/files/nunito-latin-'+w+'-normal.woff2','N'+w)
const titles={}
fs.mkdirSync('type',{recursive:true})
const ink='#331956',violet='#8146e4',berry='#dd3083',ivory='#fffaff',lemon='#ffde8d',lilac='#e9dfff'
function make(key,parts,colours,size,track=-.026,weight=1000){
 const factor=1.5
 const c=createCanvas(1800,600),g=c.getContext('2d')
 g.scale(factor,factor)
 g.textBaseline='alphabetic';g.font=size+'px N'+weight
 const measure=ch=>g.measureText(ch).width+track*size
 const widths=parts.map(x=>[...x].reduce((w,ch)=>w+measure(ch),0))
 const total=widths.reduce((a,b)=>a+b,0)-track*size+(parts.length-1)*size*.21
 let x=(1200-total)*.5
 titles[key]=[]
 for(let i=0;i<parts.length;i++){
  const seg=parts[i],start=x
  g.clearRect(0,0,1200,400)
  const mark=key==='logo'
  g.fillStyle=colours[i]
  const baseline=200+.327*size
  for(let ch of seg){
   g.fillText(ch,x,baseline)
   x+=measure(ch)
  }
  if(mark){
   // Pair of leaves above the last letter
   g.fillStyle='#bef684';g.save()
   g.translate(x-29,baseline-size*.77)
   g.rotate(.08)
   g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(4,-45,61,-48);g.quadraticCurveTo(53,2,0,0);g.fill()
   g.beginPath();g.moveTo(-8,-1);g.quadraticCurveTo(-55,0,-63,-41);g.quadraticCurveTo(-14,-42,-8,-1);g.fill()
   g.restore()
  }
  titles[key].push([key+i,start-600,widths[i]])
  fs.writeFileSync('type/'+key+i+'.png',c.toBuffer('image/png'))
  x+=size*.21
 }
 console.log(key,Math.round(total))
}
make('one',['“One','more','Reel.”'],[ink,ink,violet],121)
make('set',['Set','your','limit.'],[ink,ink,violet],126)
make('count',['Loopi','counts.'],[violet,ink],126)
make('awake',['Still','awake?'],[ivory,lemon],139)
make('said',['You','said','one.'],[ivory,ivory,lemon],132)
make('rest',['Nap','time.'],[ivory,lemon],153)
make('unlock',['Reels back at 7:00 AM'],[lilac],56,-.01,800)
make('z',['z'],[lemon],96,-.015,1000)
make('logo',['Loopi'],[ivory],247,-.031)
make('desc',['Your Reel buddy for Android'],[ivory],58,-.017,800)
fs.writeFileSync('type/data.json',JSON.stringify(titles))

function tile(name,w,h,draw){
 const c=createCanvas(w*2,h*2),g=c.getContext('2d');g.scale(2,2)
 const box=(x,y,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
 const word=(s,x,y,size,col,align='left')=>{g.textAlign=align;g.font=size+'px N1000';g.fillStyle=col;g.fillText(s,x,y)}
 draw(g,box,word)
 fs.writeFileSync('type/'+name+'.png',c.toBuffer('image/png'))
 titles[name]=[[name,0,0]]
}
for(let n=5;n<=12;n++)tile('num'+n,324,112,(g,box,word)=>{
 box(2,2,320,108,54,'#ffffffaa')
 box(5,5,314,102,53,'#382454')
 word(n+' Reels',162,76,59,'#fffeff','center')
})
tile('notice',884,230,(g,box,word)=>{
 const grad=g.createLinearGradient(0,0,814,140)
 grad.addColorStop(0,'#503483');grad.addColorStop(.7,'#2a1e48');grad.addColorStop(1,'#201734')
 box(3,4,878,222,72,'#ffffffcc')
 box(6,7,872,216,69,grad)
 const dot=(x,y,r,col)=>{g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 dot(120,115,82,'#ffdd8d')
 g.strokeStyle='#482d67';g.lineWidth=14;g.lineCap='round'
 g.beginPath();g.arc(120,107,29,Math.PI,Math.PI*2);g.stroke()
 box(78,102,84,62,18,'#482d67');dot(120,130,9,'#ffdd8d')
 word('12 Reels watched',238,94,53,'#d8c8ff')
 word('Back at 7:00 AM',235,169,70,'#fffdf6')
})
fs.writeFileSync('type/data.json',JSON.stringify(titles))
