const {createCanvas}=require('../one-more/node_modules/@napi-rs/canvas'),fs=require('fs'), draw=require('./display.cjs')
fs.mkdirSync('plates',{recursive:true})
const c=createCanvas(1080,2340),g=c.getContext('2d')
for(let i=300;i<=769;i++){
 g.save();draw(g,i/60);g.restore()
 fs.writeFileSync('plates/'+i+'.jpg',c.toBuffer('image/jpeg',96))
}
