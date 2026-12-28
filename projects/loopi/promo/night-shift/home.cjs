/** Product textures from the installed app's WebView assets. Run in this folder with node home.cjs. */
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('../../build/node_modules/playwright-core')
const url = pathToFileURL(path.resolve(__dirname,'../../app/src/main/assets/index.html')).href

async function render() {
 const engine=await chromium.launch({executablePath:process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe'})
 try {
  const p=await engine.newPage({viewport:{width:432,height:936},deviceScaleFactor:2.5,locale:'en-US'})
  p.on('pageerror',e=>{throw e})
  await p.addInitScript(()=>{window.Device={}})
  await p.goto(url)
  await p.addStyleTag({content:`
    #shell{height:854px;margin-top:64px}
    body{background:white}
    .status{height:64px;position:fixed;top:0;inset-inline:0;background:#c8c3ff;display:flex;align-items:center;justify-content:space-between;padding:17.6px 31px 0;color:#201930;font-size:16px;font-weight:950;line-height:1}
    .camera{position:absolute;left:50%;top:40.8px;background:#121120;width:22px;height:22px;border-radius:100%;transform:translate(-50%,-50%);border:1px solid #343147;box-shadow:inset 0 0 0 4px #080913,inset 0 0 0 5px #191929}
    .camera:after{content:'';display:block;border-radius:100%;background:#272945;width:4px;height:4px;position:absolute;top:7px;left:6px;}
    .gesture{width:130px;height:5px;background:#201930;border-radius:8px;position:fixed;left:50%;transform:translateX(-50%);bottom:9px}
    .hero{height:350px}
    .dashboard{min-height:calc(100% - 321px);padding-bottom:10px}


    .sleep .item{min-height:60px}
    .sleep .heading{margin-top:15px}
    .sleep .breakRow{margin-top:4px}
    .sleep .item strong small{display:block}
  `})
  await p.evaluate(()=>{
    document.body.insertAdjacentHTML('beforeend',`<div class="status"><span>1:00</span><i class="camera"></i>
     <svg width="74" height="18" viewBox="0 0 74 18" fill="currentColor">
      <g><rect x="0" y="11" width="3" height="5" rx="1"/><rect x="4.5" y="8" width="3" height="8" rx="1"/><rect x="9" y="5" width="3" height="11" rx="1"/><rect x="13.5" y="2" width="3" height="14" rx="1"/></g>
      <g stroke="currentColor" stroke-linecap="round" stroke-width="2.25" fill="none"><path d="M23 5Q31-1 39 5M26 8.5Q31 4.4 36 8.5M29 11.5Q31 10 33 11.5"/></g><circle cx="31" cy="15" r="1.3"/>
      <rect x="46" y="3" width="24" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="48" y="5" width="18" height="8" rx="2"/><rect x="71.4" y="6.5" width="2" height="5" rx="1"/>
     </svg></div><div class="gesture"></div>`)
  })
  for(const locked of [false,true]){
   const fit=await p.evaluate(async locked=>{
     document.body.classList.toggle('sleep',locked)
     window.sync({enabled:true,consent:true,status:'on',introDone:true,planSet:true,names:['Instagram','YouTube'],counts:[locked?12:0,0],days:[0,0,0,0,0,0,locked?12:0],mask:3,position:0,minutes:420,whole:false,locks:locked?1:0,locked,limit:10})
     await document.fonts.ready
     document.getAnimations().forEach(a=>{a.pause();a.currentTime=locked?1080:440})
     await new Promise(resolve=>requestAnimationFrame(resolve))
     return [main.scrollHeight,main.clientHeight,main.querySelector('.breakRow').getBoundingClientRect().bottom,document.querySelector('nav').getBoundingClientRect().top]
   },locked)
   const file=locked?'nap.png':'home.png'
   const png=await p.screenshot({path:path.join(__dirname,file)})
   console.log(file,png.readUInt32BE(16),png.readUInt32BE(20),'main height, viewport, last row, navigation',fit)
  }
 }finally{await engine.close()}
}
render().catch(e=>{console.error(e);process.exitCode=1})

