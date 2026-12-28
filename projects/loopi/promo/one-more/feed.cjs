// Small animated films for Loopi's phone. Everything is drawn at local feed size.
const palettes = [
  ['#9d8ce8','#ffd1e9'], ['#ff896c','#ffe4ae'], ['#6dcfca','#cdffd9'],
  ['#75b8ef','#d8efff'], ['#ef90ac','#ffe9a9'], ['#7272da','#d2aaff'],
  ['#50b2b5','#abffe0'], ['#ef81af','#ffdbca'], ['#72a6e1','#bbc0ff'],
  ['#63c8e2','#fce9fc'], ['#7792ec','#7be1de'], ['#7968c6','#ffb6cd']
]

module.exports = function feed(c, index, t) {
  const i = ((index % 12) + 12) % 12
  const {sin, cos, PI} = Math
  const D = '#452943', W = '#fffcf3', sun = '#ffe376', pink = '#ff779a'
  const a = 2*PI*t, q = a + i, b = sin(q), beat = sin(q*2), hop = Math.abs(b)
  function group(x,y,rot,fn,sx=1,sy=sx) {
    c.save(); c.translate(x,y); c.rotate(rot); c.scale(sx,sy); fn(); c.restore()
  }
  function ink(f, s, n) {
    if(f) {c.fillStyle=f; c.fill()}
    if(s) {c.lineWidth=n; c.strokeStyle=s; c.stroke()}
  }
  function oval(x,y,w,h,f,s=D,n=8,r=0) {
    c.beginPath(); c.ellipse(x,y,w,h,r,0,2*PI); ink(f,s,n)
  }
  function box(x,y,w,h,r,f,s=D,n=8) {
    c.beginPath(); c.roundRect(x,y,w,h,r); ink(f,s,n)
  }
  function path(points,f=null,s=D,n=8) {
    c.beginPath()
    for(const cmd of points) {
      if(cmd.length===2) c.lineTo(...cmd)
      else if(cmd.length===4) c.quadraticCurveTo(...cmd)
      else if(cmd.length===6) c.bezierCurveTo(...cmd)
    }
    ink(f,s,n)
  }
  function pair(fn) {fn(-1);fn(1)}
  function sparkle(x,y,r,col,spin=0) {
    group(x,y,spin,()=>path([[0,-r],[.1*r,-.14*r,r,0],[.14*r,.1*r,0,r],
      [-.12*r,.16*r,-r,0],[-.15*r,-.08*r,0,-r]],col,null))
  }
  function face(y,wide=63,smile=false,nap=false) {
    const blink = cos(q*.73+.7)>.993
    pair(k=>{
      const x=wide*k
      oval(x+k*20,y+22,24,13,'#ff8497',null)
      if(smile||nap||blink) path([[x-13,y],[x,y+(nap?16:-17),x+13,y]],null,D,10)
      else {
        oval(x,y,13,17,D,null);oval(x-4,y-6,4.8,5,W,null)
      }
    })
    if(nap) oval(0,y+10,6,7+2*b,D,null)
    else path([[-18,y+7],[-14,y+24,0,y+12],[14,y+24,18,y+7]],null,D,7)
  }
  function headphones(){
    path([[-167,-20],[-167,-213,166,-213,167,-20]],null,D,30)
    path([[-167,-20],[-167,-213,166,-213,167,-20]],null,'#bfb3ff',16)
    pair(k=>group(k*163,-9,-k*.12,()=>{
      box(-29,-53,58,106,24,'#9e84ed')
      box(-27+k*17,-41,54,82,23,'#ff9fc2')
      oval(k*17,-4,11,12,W,null)
    }))
  }
  function cherry(x,y){
    group(x,y,.16*b,()=>{
      path([[0,0],[3,-46,34,-53]])
      oval(0,0,30,28,'#f84a60'); oval(-9,-8,7,6,W,null)
    })
  }
  function hat(){
    group(39,-142,.24+.14*b,()=>{
      box(-51,-67,102,78,14,'#5d4365')
      box(-51,-35,102,33,4,sun,D,5)
      box(-78,-13,156,23,11,'#71546e')
    })
  }
  function limb(k,x,y,dx,dy,col) {
    path([[k*x,y],[k*(x+dx*.55),y+32,k*(x+dx),y+dy]],null,D,11)
    oval(k*(x+dx),y+dy,17,18,col)
  }
  c.save()
  c.lineCap='round'; c.lineJoin='round'
  const [top,bottom]=palettes[i], sky=c.createLinearGradient(0,60,0,790)
  sky.addColorStop(0,top);sky.addColorStop(1,bottom)
  c.fillStyle=sky;c.fillRect(0,0,700,830)
  for(let n=0;n<44;n++) {
    const x=(n*127+41*i)%775-25, y=(n*251+63*i)%910-40+14*sin(q*.4+n)
    const r=4+(13*n)%24
    if(i%3===2) oval(x,y,r,r,'#ffffff19','#ffffff4d',3)
    else if(i%3===1) group(x,y,-.73,()=>box(-r,-6,r*2,12,6,'#ffffff33',null))
    else oval(x,y,r*.53,r*.53,'#ffffff46',null)
  }
  path([[-1,605],[160,537,376,585],[524,615,706,546],[706,836],[-1,836]],'#ffffff48',null)
  oval(315+12*b,599,167-hop*19,23,'#5f32552e',null)
  for(let n=0;n<8;n++){
    const ang=n*PI*.25 +.06*b
    sparkle(315+259*cos(ang),384+249*sin(ang),22+9*sin(q+n*2),n%3?W:sun,.26*sin(q+n))
  }
  if(i===0||i===8) {
    // The two DJs.
    const col=i?'#cf8756':'#ffb552'
    group(315+22*b,449-17*hop,.115*b,()=>{
      oval(0,73,126,81,col)
      pair(k=>{
        if(i) {
          oval(k*112,-122,56,55,col)
          oval(k*112,-122,31,31,'#ffa48c',null)
        } else {
          group(104*k,-113,k*.34,()=>{
            path([[-63,34],[-32,-155,2,-158,58,33]],col)
            path([[-34,11],[-12,-95,1,-81,31,11]],'#ff8b90',null)
          })
        }
      })
      oval(0,-21,165,130,col)
      oval(0,35,103,62,'#ffe7c7',null)
      if(!i) for(let n=-1;n<2;n++) oval(30*n,-114,10,23,'#e07a33',null)
      face(-23,64,!i)
      headphones()
      pair(k=>oval(k*78,106+k*beat*22,49,36,col,D,8,-k*.42))
    })
    pair(k=>group(315+k*205,222+k*40*beat,k*.25,()=>{
      path([[0,0],[0,-60],[34,-44]],null,D,13)
      oval(-13,0,21,16,D,null)
    }))
  } else if(i===1||i===7) {
    // Two very different breakfasts out for a boogie.
    group(315+39*b,391-45*hop,.16*b,()=>{
      pair(k=>{
        limb(k,119,9,79,-35+64*k*beat,sun)
        path([[64*k,118],[77*k,195+k*beat*34]],null,D,13)
        oval(83*k,195+k*beat*34,41,20,'#fa597b',D,8,-k*.09)
      })
      if(i===1) {
        const pear=[[0,-181],[90,-181,100,-86,139,4],[212,201,-212,201,-139,4],[-100,-86,-90,-181,0,-181]]
        path(pear,'#73be60')
        group(0,0,0,()=>path(pear,'#e4f683',null),.86)
        oval(0,60,61,57,'#bd704f')
        oval(-17,40,17,10,'#f8ae7b',null,0,-.49)
        face(-64,50,true)
      } else {
        path([[-143,-47],[-222,-192,213,-203,143,-47],[143,79],[143,140,90,140],[-90,140],[-143,140,-143,79],[-143,-47]],'#eda054')
        box(-120,-102,240,218,45,'#ffe1a3',null)
        oval(0,26,98,77,W,null)
        oval(-54,44,59,45,W,null)
        oval(38,2,56,55,W,null)
        oval(0,28,56,54,sun,'#f7ae3c',5)
        group(0,19,0,()=>face(0,35),.73)
      }
    })
  } else if(i===2){
    oval(315,547,213,52,W);oval(315,539,171,33,'#ffd6b8',null)
    group(315,546,.059*b,()=>{
      path([[-165,-29],[-118,-215],[-110,-283,110,-283,118,-215],[165,-29],[170,43,-170,43,-165,-29]],'#ffdf75')
      path([[-130,-175],[-119,-231],[-102,-277,100,-277,119,-231],[130,-175],[83,-205,88,-127],[71,-92,42,-125],[51,-179,7,-167],[-100,-147,-130,-175]],'#cf7846')
      oval(0,-231,117,31,'#ef9a49')
      cherry(0,-265)
      face(-84,57,true)
    },1+.094*beat,1-.13*beat)
  } else if(i===3) {
    group(315,421-29*hop,.16*b,()=>{
      pair(k=>limb(k,134,0,66,48*k*b,W))
      path([[0,171],[-130,164,-275,-133,-50,-135],[0,-116],[272,-200,164,152,0,171]],'#ff596c')
      for(let j=0;j<12;j++){
        const x=(j%4-1.5)*54
        if(j>7&&Math.abs(x)>60) continue
        oval(x,j<4?-65:64+42*Math.floor((j-4)/4),6,11,'#ffc49a',null)
      }
      path([[0,-114],[-111,-76],[-76,-126],[-127,-145],[-23,-150],[5,-181],[34,-137],[112,-128],[72,-119],[85,-76],[0,-114]],'#74d797')
      face(-12)
      oval(63,-11,35,35,'#ffffff56',D,6)
      path([[97,-10],[159,4,116,88]],null,D,5)
      hat()
    })
  } else if(i===4) {
    group(312,458,.048*b,()=>{
      pair(k=>oval(k*111,-77,45,46,'#f4b075'))
      oval(0,13,163,124,'#f4b075')
      oval(0,59,126,69,W,null)
      face(-1,56)
      box(-99,-174,198,95,20,W)
      for (let x of [-81,81,0]) oval(x,-172-(x?0:17),60,53,W)
      box(-119,-201,234,92,38,W,null)
      path([[0,98],[216,33]],null,D,26)
      path([[0,98],[216,33]],null,'#d78c50',11)
      oval(0,97,142,36,'#736283')
      oval(0,80,144,28,'#ab9ac4')
      oval(136,61,35,29,'#f9d1b0')
    })
    group(313+64*b,521-396*hop,0,()=>{
      oval(0,0,84,5+19*Math.abs(cos(q*2)),'#ffc364')
    })
  } else if(i===5||i===9){
    group(315+60*b,395-26*hop,.21*b,()=>{
      box(-203,152,406,37,19,'#ff9a90')
      pair(k=>oval(126*k,204,27,27,sun))
      pair(k=>limb(k,122,4,77,k*beat*38,W))
      if(i===5) {
        path([[-144,121],[-144,-231,144,-231,144,121],[86,183,50,118],[0,193,-48,118],[-93,192,-144,121]],W)
        face(-19,55)
      } else {
        oval(0,0,139,164,'#50486a')
        oval(0,15,117,133,W,null)
        face(-39,52,true)
        oval(0,-28,27,17,sun,D,6)
        box(-128,32,256,49,24,pink)
        box(41,50,57,93,21,pink)
      }
    })
  } else if(i===6) {
    group(315,445-36*hop,.09*b,()=>{
      path([[185,-260],[185,65]])
      group(66,-210,.13*b,()=>{
        path([[-241,0],[-138,-162,124,-162,241,0],[111,-51,92,3],[0,-46,-96,3],[-164,-38,-241,0]],'#66cd80')
      })
      pair(k=>oval(k*89,-69,61,63,'#a4e575'))
      oval(0,30,170,118,'#a4e575')
      oval(0,96,111,45,'#efffab',null)
      pair(k=>{
        oval(k*89,-69,56,56,'#a4e575',null)
        oval(k*85,-53,50,42,'#a4e575',null)
        oval(k*110,-5,23,14,'#ff8497',null)
        if (cos(q)>.98) path([[k*90-12,-73],[k*90,-84,k*90+12,-73]],null,D,10)
        else {
          oval(k*89,-74,17,21,D,null)
          oval(k*89-6,-81,6,6,W,null)
        }
      })
      path([[-35,-21],[0,15,35,-21]])
      pair(k=>oval(85*k,124,49,27,'#a4e575'))
      oval(168,48,36,28,'#a4e575')
    })
  } else if(i===10){
    group(315+37*b,406+34*beat,.1*b,()=>{
      for(let n=-2;n<3;n++) oval(n*60,92+22*sin(q+n),43,68,pink,D,8,-n*.48)
      oval(0,-19,166,138,pink)
      face(-21,60)
      oval(0,-6,30,29,'#ffacc4')
      oval(0,-6,13,12,D,null)
      group(-32,-151,-.26,()=>{
        path([[-81,-60],[0,-24,81,-60],[60,18],[-60,18],[-81,-60]],W)
        box(-73,-8,146,30,9,'#598cf3')
      })
    })
  } else {
    group(315,440,0,()=>{
      oval(0,89,206,68,'#c99af4')
      group(0,0,-.13,()=>{
        pair(k=>path([[54*k,-51],[193*k,-298,159*k,6]],'#ffb558'))
        oval(0,0,173,115+6*b,'#ffb558')
        face(15,70,false,true)
        pair(k=>oval(k*96,96,51,27,'#ffddb0'))
      })
      oval(23,-4,25+10*b,25+10*b,'#defbffac',W,5)
      sparkle(16,-12,9,W)
    })
  }
  c.restore()
}
