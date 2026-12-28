// The scrolling texture is continuous in seconds. Android status, the Loopi counter
// and the navigation bar stay anchored to the glass as the cartoon films move.
const {GlobalFonts,Path2D}=require('../one-more/node_modules/@napi-rs/canvas')
const feed=require('../one-more/feed.cjs')
for(const w of [700,900,1000]) GlobalFonts.registerFromPath(
  __dirname+'/../one-more/node_modules/@fontsource/nunito/files/nunito-latin-'+w+'-normal.woff2','Film'+w)
const shots=[5,6,6.9,7.7,8.35,8.9,9.35,9.75,10.12,10.45,10.75,11.05]
const captions=[
  ['peach.paws','Midnight mix','14.8K','214'],
  ['avo.club','Breakfast boogie','8,715','107'],
  ['sugar.studio','Wobble test','23.6K','438'],
  ['berry.society','Fancy fruit','9,410','205'],
  ['tiny.whisk','Pancake flip','18.4K','278'],
  ['little.boo','Ghost ride','42.5K','530'],
  ['puddle.pals','Rain check','19.1K','603'],
  ['toastie','Sunny side up','11.6K','76'],
  ['bear.beats','Pocket disco','7,846','308'],
  ['snow.globe','Ice break','9,926','146'],
  ['soda.sea','Eight left feet','14.2K','128'],
  ['peach.paws','Nap time','56.9K','729']
]
const palette=[
  ['9d8ce8','ffd1e9'], ['ff896c','ffe4ae'], ['6dcfca','cdffd9'],
  ['75b8ef','d8efff'], ['ef90ac','ffe9a9'], ['7272da','d2aaff'],
  ['50b2b5','abffe0'], ['ef81af','ffdbca'], ['72a6e1','bbc0ff'],
  ['63c8e2','fce9fc'], ['7792ec','7be1de'], ['7968c6','ffb6cd']
]
const W='#ffffff',D='#432a42', {sin,cos,PI,exp}=Math
const clip=x=>Math.min(1,Math.max(0,x)),smooth=x=>clip(x)**3*(10-15*clip(x)+6*clip(x)**2)
module.exports=function draw(c,t) {
  let i=0
  while(i<11 && t>=shots[i+1]) i++
  const duration=i<11?Math.min(.335,(shots[i+1]-shots[i])*.81):.25
  const u=i<11?smooth(1+(t-shots[i+1])/duration):0
  const mark=u>.7?i+1:i
  const age=t-shots[mark]
  const pop=exp(-Math.pow((age-.017)/.072,2))
  const two=[-1,1]
  function set(x,y,s=1,r=0){c.save();c.translate(x,y);c.rotate(r);c.scale(s,s)}
  function end(){c.restore()}
  function paint(fill,stroke,w,p){
    if(fill){c.fillStyle=fill;if(p)c.fill(p);else c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;if(p)c.stroke(p);else c.stroke()}
  }
  function box(x,y,w,h,r,f,s,l){c.beginPath();c.roundRect(x,y,w,h,r);paint(f,s,l)}
  function egg(x,y,w,h,f,s,l,r=0){c.beginPath();c.ellipse(x,y,w,h,r,0,2*PI);paint(f,s,l)}
  function dot(x,y,r,f,s,l){egg(x,y,r,r,f,s,l)}
  function path(d,f=null,s=W,w=7){paint(f,s,w,new Path2D(d))}
  function text(txt,x,y,px,weight=900,col=W,align='center'){
    c.fillStyle=col;c.font=px+'px Film'+weight;c.textAlign=align;c.textBaseline='alphabetic'
    const m=c.measureText(txt)
    c.fillText(txt,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5)
  }
  function grad(y,h,stops) {
    const color=c.createLinearGradient(0,y,0,y+h)
    for(const [n,f] of stops) color.addColorStop(n,f)
    return color
  }
  function avatar(x,y,s,col){
    set(x,y,s)
    dot(0,0,38,col,W,3)
    path('M-7-18Q0-34 7-18L11-12L21-10Q35-9 23 3L18 8L19 19Q21 27 13 23L0 18L-13 23Q-21 27-19 19L-18 8L-23 3Q-35-9-21-10L-11-12Z','#fff0a0',null)
    for(const k of two) egg(k*8,0,2,3,D)
    path('M-3 5Q0 8 3 5',null,D,2);end()
  }
  function reaction(m) {
    const tired=smooth((t-7.7)/2.86)
    const asleep=m>=10, yawn=m===9||m===10
    const blink=Math.max(...[5.73,7.55,8.66].map(b=>exp(-Math.pow((t-b)/.056,2))))
    set(-91,8+2*sin(t*3.5)-3*pop,1,.045*sin(t*3.7)+tired*.116)
    for(let k of two) {
      set(k*18,-17,1,k*(.26+.72*tired+.082*sin(6*t+k)-.16*pop))
      egg(0,-12,11,23,'#fffafa')
      egg(0,-13,5.4,15,'#ff9db3')
      end()
    }
    set(0,-23,1,.18*sin(t*5))
    path('M-1 0Q-18-1-17-13Q-4-15-1 0M1 0Q0-18 17-18Q17-2 1 0','#bbec79',null)
    end()
    path('M0-25C29-25 44-4 43 11Q42 35 0 33Q-42 35-43 11C-44-4-29-25 0-25Z',grad(-22,57,[[0,W],[.72,'#fffaf4'],[1,'#ffdadc']]),null)
    for(let k of two){
      egg(k*29,14,10,6,'#ffa5ba')
      egg(k*29-3,12,2.5,1.4,'#ffdae1')
      set(k*17,6)
      if(asleep||yawn||blink>.9) path('M-6 0Q0 7 6 0',null,D,4)
      else if(m===1 || m===3) path('M-6 0Q0-10 6 0',null,D,4)
      else if(m>=7) {
        egg(0,2,4.5,3,D)
        path('M-7-1H7',null,D,3.1)
      } else {
        let h=(1-.91*blink)*(m===4?8:7)
        c.scale(1,h/7)
        egg(0,0,6,7,D)
        dot(-2,-2.5,2.45,W);dot(2,2,1.1,'#fad8fa')
      }
      if(m===4||m===6||m===8)path('M-4-10Q0-14 4-12',null,D,2.4)
      end()
    }
    if(yawn||m===1||m===4) {
      egg(0,14,yawn?4:4.8,yawn?6:4.1,D)
      egg(0,16.5,2.8,1.67,'#ff9bac')
    } else {
      egg(0,7,2,1.45,'#f88ba0')
      path(m>=7?'M-4 12Q0 15 4 12':'M-5 12Q-3 16 0 12Q3 16 5 12',null,D,2.7)
    }
    end()
    if(asleep)text('z',-42,-28+4*sin(t*6),25,1000,'#e2caff')
  }
  function chrome(){
    text('1:'+String(mark).padStart(2,'0'),154,102,52,900)
    for(let j=0;j<4;j++)box(800+15*j,114-9*j,10,10+j*9,4,W)
    set(899,102,.92)
    path('M-29-10Q0-34 29-10M-18 2Q0-13 18 2',null,W,7)
    dot(0,15,5.6,W);end()
    box(952,83,70,37,11,null,W,4)
    box(958,89,55,25,6,W)
    box(1026,95,5,13,3,W)
    set(540,102,1+pop*.04)
    box(-165,-59,330,122,61,'#22173244')
    box(-165,-61,330,122,61,'#0a0911')
    reaction(mark)
    dot(0,0,24,'#08080a','#1b1a24',2)
    dot(0,0,17,'#121126'); dot(0,0,13,'#050509')
    dot(-7,-7,5,'#2b284b');dot(8,7,2.8,'#29313c')
    text(String(mark+1),90,1,78+pop*5,1000,'#f5eeff')
    end()
    text('Reels',57,270,71,1000,W,'left')
    path('M262 261L278 276L294 261',null,W,7)
    set(986,271)
    path('M-22-23L-12-34H12L22-23H29Q38-23 38-13V19Q38 30 26 30H-26Q-38 30-38 19V-13Q-38-23-29-23Z')
    dot(0,2,15,null,W,6.2)
    end()
  }
  function controls(k) {
    const [name,title,likes,replies]=captions[k]
    set(984,1323)
    path('M0 34C-73-13-27-55 0-23C27-55 73-13 0 34Z')
    text(likes,0,79,36)
    set(0,175)
    path('M-34 1C-34-44 34-46 34 1Q34 12 27 20L32 34L14 30C-13 42-34 24-34 1Z')
    text(replies,0,79,36)
    end()
    set(0,344)
    path('M-39-9L37-34L14 37L-4 7L-39-9M-4 7L37-34')
    end()
    for(let j=-1;j<2;j++) dot(0,488+16*j,5,W)
    box(-32,607,64,64,16,'#363147',W,5)
    dot(0,639,19,'#615973');dot(0,639,9,'#ffd59d')
    end()
    avatar(95,1803,1.13,'#'+palette[k][0])
    text(name,166,1803,48,900,W,'left')
    text(title,53,1917,46,700,W,'left')
    set(73,2010,.87)
    path('M-6 9V-17L19-23V3',null,W,5)
    egg(-13,10,9,7.5,W);egg(12,4,9,7.5,W)
    end()
    for(let j=0;j<30;j++) {
      const h=9+20*(.5+.5*sin(j*.67+t*9))*(.5+.5*cos(j*.29+t*2))
      box(120+10*j,2010-h*.5,6,h,3,'#ffffffcd')
    }
  }

  function film(k,y) {
    const [a,b]=palette[k].map(s=>'#'+s)
    const start=356,h=830*1080/700,H=2112
    set(0,y)
    c.beginPath();c.rect(0,0,1080,H);c.clip()
    c.fillStyle=a;c.fillRect(0,0,1080,start+5)
    c.fillStyle=b;c.fillRect(0,start+h-5,1080,H-start-h+5)
    set(0,start,1080/700)
    c.beginPath();c.rect(0,0,700,830);c.clip()
    feed(c,k,t)
    end()
    c.fillStyle=grad(start,h,[[0,a],[.1,a+'00'],[.75,b+'00'],[1,b]])
    c.fillRect(0,start-3,1080,h+6)
    c.fillStyle=grad(0,H,[[0,'#24143b00'],[.57,'#24143b00'],[.79,'#251d4885'],[1,'#120e27ee']])
    c.fillRect(0,0,1080,H)
    c.globalAlpha*=1-smooth((-y/H-.38)/.18)
    controls(k)
    end()
  }
  function nav(){
    c.fillStyle='#111018';c.fillRect(0,2112,1080,228)
    set(112,2200)
    path('M-33 31V-6L0-34L33-6V31H11V10Q0-4-11 10V31Z')
    end()
    set(324,2200)
    dot(-5,-5,27,null,W,7)
    path('M15 15L34 34')
    end()
    for(const x of [540,756])box(x-34,2166,68,68,18,x===756?W:null,W,6.6)
    path('M521 2200H559M540 2181V2219')
    path('M747 2183L771 2200L747 2217Z','#16151f','#16151f',4)
    avatar(968,2200,.98,'#ad92eb')
    box(392,2300,296,11,6,'#ffffffe8')
  }
  c.save()
  c.lineCap='round';c.lineJoin='round'
  c.fillStyle='#181327';c.fillRect(0,0,1080,2340)
  film(i,-u*2112)
  if(u>0)film(i+1,(1-u)*2112)
  c.fillStyle=grad(0,700,[[0,'#100c318c'],[.6,'#24143b1c'],[1,'#24143b00']])
  c.fillRect(0,0,1080,700)
  chrome()
  nav()
  c.restore()
}

