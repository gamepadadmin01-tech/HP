const $=q=>document.querySelector(q)
const main=$('main'),veil=$('#veil'),sheet=$('#sheet'),native=!!window.Device
let s,tab=0,panel='',bonus=1,lastFocus
const time=m=>new Date(2020,1,1,Math.floor(m/60),m%60).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
const total=()=>s.counts.reduce((a,b)=>a+b,0)
const peak=()=>Math.max(0,...s.counts.map((n,i)=>selected(i)?n:0))
const isPaused=i=>!!(s.locks&(1<<i))
const pausedNames=()=>s.names.filter((_,i)=>isPaused(i)).join(', ')
const pauseText=()=> (s.whole?'App break · ':'Short video break · ')+(pausedNames()||'Selected apps')+' until '+time(s.minutes)+'.'
const mood=()=>s.locked?9:Math.min(8,Math.floor(peak()*9/s.limit))
const selected=i=>!!(s.mask&(1<<i))
const positions=['Center','Left','Right','Below camera','Hidden']
const tabs=[
 {id:0,name:'Home',icon:'home',page:home},
 {id:1,name:'Insights',icon:'stats',page:insights},
 {id:3,name:'Music',icon:'music',page:musicPage},
 {id:2,name:'Settings',icon:'gear',page:settingsPage}
]
function preview(){
 bonus=1+Math.floor(Math.random()*10)
 const names=['Instagram','YouTube','TikTok','Facebook','Snapchat','Likee','Moj','Josh','ShareChat','Instagram Lite','TikTok Lite','YouTube Music','Triller']
 s={names,planSet:true,whole:false,counts:names.map((_,i)=>[14,8,2][i]||0),mask:7,limit:40,minutes:420,position:0,days:[32,19,37,28,41,34,24],locked:false,enabled:true}

}
function draw(){
 $('nav').hidden=!!tour
 if(tour)return paintTour()
 const y=main.scrollTop
 $('nav').innerHTML=tabs.map(t=>`<button data-tab="${t.id}" class="${t.id===tab?'on':''}" aria-current="${t.id===tab?'page':'false'}"><span>${icon(t.icon,22)}</span>${t.name}</button>`).join('')
 // Preserve the live SVG timeline through permission and counter refreshes.
 const hero=main.querySelector('.hero')
 if(tab===0 && hero){
   const update=document.createElement('template')
   update.innerHTML=home()
   const incoming=update.content
   const stage=hero.querySelector('.stage')
   if(stage.dataset.face!==String(mood())){
      stage.replaceWith(incoming.querySelector('.stage'))
   }
   hero.querySelector('.pill').replaceWith(incoming.querySelector('.pill'))
   main.querySelector('.dashboard').replaceWith(incoming.querySelector('.dashboard'))
 }else {
   if(tab!==3 || !$('.musicPage')){
      previewVisibility?.disconnect()
      main.innerHTML=tabs.find(t=>t.id===tab).page()
      if(tab===3){
         previewVisibility?.observe($('.musicStage'))
         $('.songStars').addEventListener('animationiteration',shuffleMove)
      }
   }
   if(tab===3)updateMusic()
 }
 main.scrollTop=y
}
function statusName(){
 return {on:'Tracking on',off:'Enable tracking',confirm:'Finish setup',connecting:'Connecting…',reconnect:'Reconnect'}[s.status]||'Enable tracking'
}
function testButton(){
 return s.position===4?'<p>The camera buddy is hidden. Change its position in Settings to see it.</p>':'<button data-action="test" class="chip">'+icon('buddy',18)+' Test camera buddy</button><p class="test-result" role="status"></p>'
}
window.positionResult=shown=>{
 const el=$('.test-result')
 if(el)el.textContent=shown?'Look near your camera for five seconds. This test doesn’t add a view.':'The overlay couldn’t open. Check the connection and try again.'
}
function powerLabel(){
 return {allowed:'Allowed',optimized:'Optimized',restricted:'Restricted',unknown:'Check'}[s.battery]||'Check'
}
function backgroundHelp(){
 return setting('power','Background battery','battery',powerLabel())+
 (s.xiaomi && s.status==='reconnect'?'<p>Check Battery saver and Background autostart if your phone keeps pausing Loopi.</p>':'')
}
function powerDialog(){
 const allowed=s.battery==='allowed'
 const text=allowed?'Android already lets Loopi run without battery optimization.':
 s.battery==='restricted'?'Android restricts Loopi in the background. If counting stops, you can choose Unrestricted in battery settings.':
 s.battery==='optimized'?'Android can pause Loopi to save battery. If counting stops between apps, check the battery settings.':
 'Open Loopi’s app info to check Battery.'
 return ['Background battery',`<div class="checks" role="status"><div class="row reading"><span>Android battery</span><b class="${allowed?'ok':''}">${powerLabel()}</b></div></div>
 <p>${text} Changing this is optional and may use more battery.</p>
 <button class="setting" data-action="details">Open battery settings ${icon('next',18)}</button>
 ${s.xiaomi?`<h3>On this phone</h3><p>Xiaomi, Redmi and POCO have separate controls that Loopi can’t read. If counting stops, choose <b>No restrictions</b> and turn on <b>Background autostart</b> for Loopi.</p>
 <button class="setting" data-action="saver">Battery saver ${icon('next',18)}</button>
 <button class="setting" data-action="autostart">Background autostart ${icon('next',18)}</button>`:''}
 <p>If App info opens, choose Battery or Power. You can change these settings anytime.</p>
 <button class="link donePower" data-action="close">${allowed?'Done':'Keep current settings'}</button>`]
}
function restrictedHelp(){
 if(!s.restrictedHelp || s.status!=='off')return ''
 return `<details class="accessHelp"><summary>Is the switch greyed out?</summary>
 <p>Android may restrict apps installed from a website. If you trust this copy of Loopi, open App info and look for <b>Allow restricted settings</b> in the menu. Then return to Accessibility.</p>
 <button class="chip" data-action="info">Open Loopi app info</button></details>`
}
function healthTip(){
 if(s.status==='confirm')return 'Android access is on. Review how counting works.'
 if(s.status==='connecting')return 'Connecting to Android…'
 if(s.status==='reconnect')return 'Counting is paused. Check the connection.'
 if(s.status==='off' && s.consent)return 'Tap to finish setting up the video counter.'
 return ''
}
function breakName(){return s.whole?'Entire apps':'Short videos only'}
function trackingDialog(){
 const ready=s.status==='confirm'
 const allowed=s.status!=='off'
 const waiting=s.status==='connecting' || s.status==='reconnect'
 const badge=(label,value,ok)=>`<div class="row reading"><span>${label}</span><b class="${ok?'ok':''}">${value}</b></div>`
 const details=`<div class="checks">${badge('Android Accessibility',allowed?'Enabled':'Off',allowed)}
 ${badge('Loopi consent',s.consent?'Given':'Pending',s.consent)}
 ${badge('Video counter',s.enabled?'Connected':waiting?'Waiting':'Paused',s.enabled)}</div>`
 const privacy='<p>Android Accessibility can read screen content and control apps. Here’s how Loopi uses it.</p>'+disclosure(s.whole,s.minutes)
 if(s.enabled){
   const seen=s.seen>=0?s.names[s.seen]:'Waiting for a tracked app'
   const counted=s.counted>=0?s.names[s.counted]:'No clip detected yet'
   return ['Tracking is on',details+`<h3>This connection</h3>${badge('Last app',seen,s.seen>=0)}${badge('Last view',counted,s.counted>=0)}
   <p>${s.locked?pauseText():s.counted>=0?'Open Home to see the totals. Replays change the bunny’s face without using up your limit.':'Open a selected feed and swipe to a new video. If the app appears here without a view, Loopi hasn’t recognized its player yet.'}</p>
   ${testButton()}${backgroundHelp()}${setting('privacy','How Loopi works','spark')}
   <button class="link danger" data-action="stop">Turn off tracking</button>`]
 }
 if(s.status==='off' && s.consent)return ['Finish setting up',details+permissionSteps()+
   `<button class="cta" data-action="enable">Open Accessibility</button>${restrictedHelp()}
   <button class="link donePower" data-action="recheck">Check again</button>
   ${setting('privacy','How Loopi works','lock')}`]
 if(waiting)return [s.status==='connecting'?'Connecting…':'Connection delayed',details+
   `<p>Android has enabled Loopi. Counting will start when the service connects.</p>
   ${s.status==='reconnect'?'<p>If it stays disconnected, switch Loopi video counter off and back on in Accessibility.</p><button class="cta" data-action="settings">Open Accessibility</button>':''}
   <button class="link" data-action="recheck">Check again</button>${s.status==='reconnect'?backgroundHelp():''}`]
 return [ready?'One last step':'Video tracking',
 privacy+permissionSteps()+
 `<button class="cta" data-action="enable">${ready?'Agree &amp; start counting':'Agree &amp; open Accessibility'}</button>
 <button class="link" style="width:100%" data-action="close">Not now</button>${restrictedHelp()}`]
}
window.sync=state=>{
 state.status=state.status||(state.enabled?'on':'off')
 const initial=!s
 if(state.planSet==null)state.planSet=state.introDone!==false || !!state.consent
 if(JSON.stringify(s)===JSON.stringify(state))return
 const justConnected=s && !s.enabled && state.enabled
 s=state
 if(initial && (!state.planSet || state.introDone===false) && !state.enabled)return startTour()
 if(tour===4 && !tourReplay && state.enabled)tour=0
 if(tourReplay && tour && draft.schedule && !s.locked){
   draft.schedule=false
   draft.position=s.position
 }else if(tour===2 && (!s.locked||draft.schedule))return // Keep edits during service updates.
 draw()
 if(panel==='tracking'||panel==='power'||(s.locked && ['mode','apps','limit'].includes(panel)))openSheet(panel)
 if(justConnected && !panel && !tour){
    const el=document.createElement('div')
    el.className='welcome';el.setAttribute('role','status')
    el.innerHTML=icon('check',20)+' Tracking is on'
    $('#shell').appendChild(el)
    setTimeout(()=>el.remove(),3200)
 }
 if(!state.enabled)document.querySelectorAll('.welcome').forEach(el=>el.remove())
}
function home(){
 const multi=s.names.filter((_,i)=>selected(i)).length>1
 const progress=Math.min(peak()/s.limit*100,100)
 const unlock=time(s.minutes)
 return `<div class="hero">
 <header><div class="brand">${icon('buddy',31)}Loopi</div>
 <button data-open="${native?'tracking':'preview'}" class="pill ${native?(s.enabled?'active':'start'):''}">${native?statusName():icon('play',14)+' Preview'}</button>
 </header>
 ${meadow()}<div class="stage" data-face="${mood()}">${bunny(mood())}</div></div>
 <section class="dashboard">${healthTip()?'<button class="note setup" data-open="tracking">'+icon('refresh',19)+healthTip()+icon('next',16)+'</button>':''}<div class="day">
 <div class="row"><h2>${s.locked&&!multi?'Time for a break':'Today’s videos'}</h2>
 <button class="chip" data-open="limit">${icon(s.locked?'lock':'pencil',15)} ${s.locked?'Locked':'Edit limit'}</button></div>
 <div class="row total"><div><strong>${total()}</strong><b>${multi?'total':'/ '+s.limit}</b></div>
 <button class="reset" data-open="limit">${icon(s.locked?'lock':'clock',16)} ${s.locked?'Unlocks':'Resets'} at ${unlock}</button></div>
 <div class="track" role="progressbar" aria-label="Most watched app" aria-valuenow="${Math.round(progress)}">${progress?'<div style="--pct:'+progress+'%"></div>':''}</div></div>
 ${s.locked||peak()>=s.limit?`<div class="note">${icon(s.locked?'lock':'spark')}${s.locked?(s.enabled?pauseText():'Tracking is off. Enable it to enforce this break.'):'Bonus time! Loopi could fall asleep on any clip now.'}</div>`:''}
 <div class="row heading"><h2>By app</h2><button class="link" data-open="apps">Manage ${icon('next',16)}</button></div>
 <div class="card">${s.names.map((name,i)=>!selected(i)&&!s.counts[i]?'':`<div class="item">${logo(i)}<strong>${name}${isPaused(i)?' <small>Paused</small>':selected(i)?'':' <small>Off</small>'}</strong><div class="bar"><i style="width:${Math.min(100,s.counts[i]*100/s.limit)}%;background:${colors[i]||'#a680fa'}"></i></div><b>${s.counts[i]}${multi&&selected(i)?' / '+s.limit:''}</b></div>`).join('')}</div>
 <div class="breakRow">${setting('mode','At my limit','lock',breakName())}</div>
 </section>`
}
function insights(){
 const sum=s.days.reduce((a,b)=>a+b,0), max=Math.max(1,...s.days)
 return `<section class="page"><h1>Insights</h1><p>Last 7 calendar days${native?'':' · Preview data'}</p>
 <div class="card"><h2>${sum} videos</h2><small>${Math.round(sum/7)} per day on average</small>
 <div class="week">${s.days.map((n,i)=>{const d=new Date();d.setDate(d.getDate()+i-6);return `<div>${n}<i style="height:${120*n/max}px"></i>${d.toLocaleDateString('en',{weekday:'short'})}</div>`}).join('')}</div></div>
 <div class="card"><h3>Since your last reset</h3><p>${total()?s.names[s.counts.indexOf(Math.max(...s.counts))]+' has the most views.':'No videos counted yet.'}</p>
 ${s.names.map((name,i)=>s.counts[i]?`<div class="item">${logo(i)}${name}<b>${Math.round(100*s.counts[i]/total())}%</b></div>`:'').join('')}</div>
 <p>Daily bars start at midnight. Each app resets at ${time(s.minutes)}. Counts are estimates. Looping the same clip doesn’t add a view.</p></section>`
}
function setting(k,name,iconName,value=''){
 return `<button class="setting" data-open="${k}">${icon(iconName,20)}${name}<small>${value}</small>${icon('next',17)}</button>`
}
function settingsPage(){
 const tracked=s.names.filter((_,i)=>selected(i))
 const pending=s.nextPlan
 return `<section class="page preferences">
 <h1>Settings</h1>
 <p>Saved on this phone.</p>
 <div class="card schedule">
 <div class="row"><h2>My plan</h2><button class="chip" data-action="plan">${icon('pencil',16)} ${s.locked?'Edit next plan':'Edit plan'}</button></div>
 <div class="scheduleTime">${icon('clock',24)}<div><small>Daily reset &amp; unlock</small><strong>${time(s.minutes)}</strong></div></div>
 <p>${s.limit} ${s.limit===1?'video':'videos'} per app · ${breakName()}</p>
 <p class="chosenApps">${tracked.join(', ')}</p>
 ${pending?`<div class="nextPlan"><strong>Starts at ${time(s.minutes)}</strong>
 <p>${pending.limit} per app · ${pending.whole?'Entire apps':'Short videos only'}</p>
 <p class="chosenApps">${s.names.filter((_,i)=>pending.mask&(1<<i)).join(', ')}</p>
 <p>New reset time · ${time(pending.minutes)}</p>
 <button class="link" data-action="keepPlan">Cancel scheduled changes</button></div>`:
 s.locked?`<p class="note">Changes will start after your break at ${time(s.minutes)}.</p>`:''}
 </div>
 <h2 class="prefGroup">Tracking &amp; display</h2>
 <div class="card options">
 ${setting(native?'tracking':'preview',native?'Video tracking':'Preview controls','play',native?s.enabled?'On':s.status==='off'?'Off':statusName():'')}
 <label class="setting">${icon('buddy',20)} Camera buddy<select id="position">${positions.map((v,i)=>`<option value="${i}" ${s.position===i?'selected':''}>${v}</option>`).join('')}</select></label>
 </div>
 ${native && s.position===4?'<p class="autoHint">Choose a position to bring the bunny back.</p>':''}
 <h2 class="prefGroup">Help &amp; privacy</h2>
 <div class="card options">${native?backgroundHelp():''}${setting('privacy','Privacy & tracking','lock')}${setting('feedback','Feedback','feedback')}</div>
 </section>`
}
const moves=['Shuffle','Sway','Hop','Dream','Party','Hearts']
let beatTaps=[],previewPaused=false
const previewVisibility=window.IntersectionObserver && new IntersectionObserver(entries=>{
 for(const entry of entries)entry.target.classList.toggle('outOfView',!entry.isIntersecting)
},{root:main})
function musicPage(){
 const toggle=(action,heading,description)=>`<button class="setting" data-action="${action}" role="switch" aria-label="${heading}" aria-describedby="${action}Help">
 <span><b>${heading}</b><small id="${action}Help">${description}</small></span><span class="toggle" aria-hidden="true"></span></button>`
 return `<section class="page musicPage">
 <div class="row"><h1>Music</h1><button class="chip" data-action="dance" hidden>${icon('buddy',17)} Try up top</button></div>
 <div class="musicStage">
 ${musicArt()}
 <span class="stageTag">Preview</span>
 <button class="round" data-action="pausePreview"></button>
 </div>
 <div class="card musicSwitches">
 ${toggle('music','Dance to music','Start a song in Spotify or another supported player.')}
 ${toggle('centerDance','Center stage','After 2 seconds without a touch, Loopi gets big. Tap to shrink.')}
 </div>
 <button class="note setup" id="musicSetup" hidden></button>
 <h2>Dance style</h2>
 <div class="movePicker" role="group" aria-label="Dance style">
 ${moves.map((name,i)=>`<button data-style="${i}">${icon(['shuffle','sway','buddy','dream','spark','hearts'][i],18)}${name}</button>`).join('')}
 </div>
 <h2>Tempo</h2>
 <div class="tempo">
 <div class="tempoStep"><button class="round" data-action="tempoDown" aria-label="Decrease tempo">${icon('minus',18)}</button>
 <output id="bpm" aria-label="Tempo"></output>
 <button class="round" data-action="tempoUp" aria-label="Increase tempo">${icon('plus',18)}</button></div>
 <button class="tapBeat" data-action="tapTempo" aria-describedby="tapHint">${icon('tap',20)} Tap tempo</button>
 </div>
 <p id="tapHint">Tap along to set the pace. Loopi uses playback status and touch timing, never your microphone.</p>
 <details class="musicInfo"><summary>Where does Loopi dance?</summary>
 <p>Try Spotify, Apple Music, Amazon Music or YouTube Music. Center stage works in supported players and on your home screen. Pause the song or turn off the screen to end the dance.</p>
 <p>Android reports playback across apps. Other media may keep the dance going. Choose Shuffle for a new move every eight beats.</p>
 <p>This preview needs no access. To see the bunny over other apps, turn on video tracking and choose a visible camera buddy position in Settings.</p></details>
 </section>`
}
function updateMusic(){
 const music=!!s.music, hidden=s.position===4, bpm=s.bpm||120, style=s.danceStyle||0
 const stage=$('.musicStage')
 if(!stage)return
 $('[data-action=music]').setAttribute('aria-checked',music)
 const center=$('[data-action=centerDance]')
 center.disabled=!music
 center.setAttribute('aria-checked',music && s.centerDance!==false)
 const help=$('#musicSetup')
 help.hidden=!music || !native || (s.enabled && !hidden)
 if(!help.hidden){
   help.innerHTML=icon(hidden?'buddy':'lock',18)+(hidden?'Choose a camera position to show the bunny.':'Enable tracking to dance over other apps.')+icon('next',18)
   if(hidden){delete help.dataset.open;help.dataset.action='camera'}
   else{delete help.dataset.action;help.dataset.open='tracking'}
 }
 $('[data-action=dance]').hidden=!native || !s.enabled || hidden
 const pause=$('[data-action=pausePreview]')
 pause.innerHTML=icon(previewPaused?'play':'pause',16)
 pause.setAttribute('aria-label',previewPaused?'Play preview':'Pause preview')
 stage.classList.toggle('paused',previewPaused)
 stage.style.setProperty('--beat',(60/bpm)+'s')
 if(stage.dataset.pick!==String(style)){
    stage.dataset.pick=style
    paintDance(stage,style||1)
 }
 main.querySelectorAll('[data-style]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.style===style))
 $('#bpm').innerHTML=`${bpm} <small>BPM</small>`
 $('[data-action=tempoUp]').disabled=bpm>=220
 $('[data-action=tempoDown]').disabled=bpm<=40
}
function paintDance(stage,move){
 stage.dataset.move=move
 stage.querySelector('.songFace').innerHTML=face([0,0,1,9,13,12][move])
}
function shuffleMove(event){
 if(event.animationName!=='nextMove')return
 const stage=event.target.closest('.musicStage')
 if(stage && stage.dataset.pick==='0')paintDance(stage,1+(+stage.dataset.move+Math.floor(Math.random()*4))%5)
}
function setRhythm(style,bpm,tapped=false){
 if(bpm<40 || bpm>220 || !moves[style])return
 s={...s,danceStyle:style,bpm}
 if(native)Device.rhythm(style,bpm,tapped)
 updateMusic()
}
function tapTempo(now=performance.now()){
 const previous=beatTaps[beatTaps.length-1]
 if(previous!=null){
   if(now-previous<245)return
   if(now-previous>1600)beatTaps=[]
 }
 beatTaps.push(now)
 if(beatTaps.length>7)beatTaps.shift()
 const rate=beatTaps.length<2?(s.bpm||120):Math.round((beatTaps.length-1)*60000/(now-beatTaps[0]))
 setRhythm(s.danceStyle||0,Math.max(40,Math.min(220,rate)),true)
 // Reset just the preview on this downbeat. No polling or animation timer.
 const stage=$('.musicStage')
 if(stage && !previewPaused && stage.getAnimations)
    stage.getAnimations({subtree:true}).forEach(a=>{a.currentTime=0})
}
function showCameraDance(button){
 if(!native || !s.enabled || s.position===4)return
 Device.dance()
 button.disabled=true
 button.textContent='Look up top'
 setTimeout(()=>{
   if(!button.isConnected)return
   button.disabled=false
   button.innerHTML=icon('buddy',17)+' Try up top'
 },6000)
}
let previewFeedback=''
function feedbackDialog(){
 return ['Feedback',`<p id="feedbackInfo">This note stays ${native?'on this phone':'in this preview until you reload'}. Nothing is sent.</p>
 <label for="feedback">What would you change about Loopi?</label>
 <textarea id="feedback" rows="5" maxlength="1000" aria-describedby="feedbackInfo" placeholder="Your thoughts…" autocomplete="off" spellcheck="false"></textarea>
 <div class="row"><button class="link danger" data-action="clearFeedback">Clear text</button><small id="feedbackCount"></small></div>
 <button class="cta" data-action="saveFeedback">Save note</button>
 <p id="noteStatus" role="status"></p>`]
}
function noteChanged(){
 const value=$('#feedback').value
 $('#feedbackCount').textContent=value.length+' / 1000'
 $('#noteStatus').textContent=''
 $('[data-action=clearFeedback]').disabled=!value
 const button=$('[data-action=saveFeedback]')
 const existing=storedNote
 button.disabled=!value.trim()&&!existing
 button.textContent=!value.trim()&&existing?'Delete saved note':'Save note'
}
let storedNote=''
function saveNote(){
 const note=$('#feedback').value.trim()
 if(native&&!Device.saveFeedback(note)){
   $('#noteStatus').textContent='Couldn’t save. Please try again.'
   return
 }
 storedNote=note
 if(!native)previewFeedback=note
 $('#feedback').value=note
 noteChanged()
 $('#noteStatus').textContent=note?(native?'Saved on this phone.':'Saved for this preview.'):'Note deleted.'
}
function dialog(k){
 if(k==='feedback')return feedbackDialog()
 if(k==='power')return powerDialog()
 if(k==='privacy')return ['Privacy & tracking',`${disclosure(s.whole,s.minutes,true)}
 <h3>What Loopi remembers</h3><p>Loopi keeps your settings, counts and any feedback note on this phone. You can edit or delete the note in Settings. The optional app finder saves names and package IDs of supported apps. Player labels are compared in memory and discarded. Loopi skips password and editable fields.</p>
 <h3>How reliable is it?</h3><p>Loopi counts new clips. A replay changes the bunny’s face and leaves the count alone. Leaving the feed and opening it again can count as a new view. Fast swipes, hidden controls and app updates may affect counting or blocking. A video opened from a message can still trigger a break.</p>
 <p>Turn tracking off in Loopi or disable Loopi video counter in Android Accessibility. You can use Loopi without an account.</p>`]
  if(k==='tracking')return trackingDialog()
 if(k==='preview')return ['Try the counter',`<p>This browser preview uses sample data. The Android APK tracks real apps. Add views here to test each app’s limit and random bonus.</p><h2>${total()} / ${s.limit} videos</h2>${s.locked?'<div class="note">Locked until '+time(s.minutes)+'</div>':s.names.map((n,i)=>selected(i)?`<button class="item" data-add="${i}">${logo(i)}${n}<b>${s.counts[i]}</b>${icon('plus',19)}</button>`:'').join('')}
 <button class="cta" data-action="reset">Restore sample data</button>`]
 if(s.locked)return ['Taking a break',`<div class="demo">${bunny(9)}</div><p>${pauseText()} Your break settings stay fixed until then.</p>
 <button class="cta" data-action="plan">Edit next plan</button>`]
 if(k==='mode')return ['Break settings',`${modeOptions(!!s.whole)}
 <p>With short videos only, opening a Reel from a message can still take you back. If a video app has no other screen, Back may leave the app.</p>
 <p>You can change this choice until a break starts.</p>
 <button class="cta" data-action="mode">Save break settings</button>`]
 if(k==='apps')return ['Tracked apps',`<p>Each feed has its own allowance. ${s.whole?'A break locks only the app that reached its limit, including messages.':'Breaks close detected short videos.'} Other feeds beyond Instagram Reels and YouTube Shorts are experimental.</p>
 ${native?'<button class="chip" data-action="discover">Find more video apps</button><p id="found">Scan for installed apps marked Video or Social. Eligible app names are saved on this phone. Only select apps with short-video feeds.</p>':''}
 ${s.names.map((n,i)=>`<label class="item choice">${logo(i)}${n}<input type="checkbox" value="${i}" ${selected(i)?'checked':''}></label>`).join('')}
 <div class="stick"><button class="cta" data-action="apps">Save apps</button></div>`]
 if(k==='limit')return ['Daily limit',`<p>Each tracked app gets this many videos. Reaching the limit in one app leaves the others available.</p>
 <div class="stepper"><button class="round" data-step="-1" aria-label="Decrease">${icon('minus')}</button>
 <input type="number" min="1" max="999" required inputmode="numeric" id="limit" aria-label="Video limit" value="${s.limit}">
 <button class="round" data-step="1" aria-label="Increase">${icon('plus')}</button></div>
 <label class="setting">${icon('clock',19)} Unlock & reset<input type="time" id="time" required value="${String(Math.floor(s.minutes/60)).padStart(2,'0')}:${String(s.minutes%60).padStart(2,'0')}"></label>
 <div class="note">${icon('spark',23)}Loopi secretly picks 1–10 bonus videos each cycle. At the last one, ${s.whole?'selected apps lock':'short videos pause'} until the next reset.</div>
 <p id="warn" hidden>Lowering your limit could lock apps immediately.</p>
 <button class="cta" data-action="limit">Save limit</button>`]
}
function openSheet(k){
 if(!panel)lastFocus=document.activeElement
 panel=k
 const [name,html]=dialog(k)
 veil.hidden=false
 main.inert=true;$('nav').inert=true
 sheet.innerHTML=`<div class="row"><h2 id="title">${name}</h2><button class="round" data-action="close" aria-label="Close">${icon('close')}</button></div>${html}`
 if(k==='feedback'){
   storedNote=native?Device.feedback():previewFeedback
   $('#feedback').value=storedNote
   noteChanged()
 }
 sheet.scrollTop=0
 sheet.querySelector('button').focus({preventScroll:true})
}
window.discovered=count=>{
 if(panel!=='apps')return
 const mask=[...sheet.querySelectorAll('input:checked')].reduce((a,c)=>a|(1<<c.value),0)
 openSheet('apps')
 sheet.querySelectorAll('input').forEach(el=>el.checked=!!(mask&(1<<el.value)))
 sheet.querySelector('[data-action=apps]').disabled=!mask
 $('#found').textContent=count?'Added '+count+' to the list. Select the ones you want to track.':'No other eligible apps found.'
 if(count)sheet.scrollTop=sheet.scrollHeight
}
function closeSheet(){
 panel='';veil.hidden=true;main.inert=false;$('nav').inert=false;sheet.innerHTML=''
 if(lastFocus && lastFocus.isConnected)lastFocus.focus({preventScroll:true})
}
function schedulePlan({limit,minutes,mask,whole}){
 if(native)return Device.nextPlan(limit,minutes,mask,whole)
 if(limit===s.limit&&minutes===s.minutes&&mask===s.mask&&whole===s.whole)delete s.nextPlan
 else s.nextPlan={limit,minutes,mask,whole}
 draw()
}
function save(options){
 const next={...s,...options}
 if(native){
   if(options.planSet)s=next
   Device.save(next.limit,next.minutes,next.mask,next.position,!!next.whole)
 }
 else{s=next;s.locks=s.counts.reduce((bits,n,i)=>selected(i)&&n>=s.limit+bonus?bits|(1<<i):bits,0);s.locked=!!s.locks;draw()}
}
function changeTab(t){
 beatTaps=[]
 tab=t;draw();main.scrollTop=0
}
window.loopiActive=active=>{
 document.body.classList.toggle('away',!active)
 if(!active){beatTaps=[];document.querySelectorAll('.welcome').forEach(el=>el.remove())}
}
document.addEventListener('visibilitychange',()=>window.loopiActive(!document.hidden))
window.goBack=()=>{if(panel)closeSheet();else if(tour){if(tour>1)guideAction('previous');else finishTour()}else if(tab)changeTab(0);else if(native)Device.exit()}
document.addEventListener('keydown',e=>{if(e.key==='Escape')goBack()})
main.addEventListener('change',e=>{
 if(e.target.id==='position'){
    if(native)Device.position(+e.target.value)
    else save({position:+e.target.value})
 }
})
sheet.onchange=e=>{
 if(e.target.type==='checkbox')$('[data-action=apps]').disabled=!sheet.querySelector('input:checked')
}
sheet.oninput=()=>{if(panel==='feedback')return noteChanged();if($('#warn'))$('#warn').hidden=+$('#limit').value>=peak()}
document.addEventListener('click',e=>{
 if(e.target===veil)return closeSheet()
 const btn=e.target.closest('button');if(!btn)return
 const d=btn.dataset
 if(tour)return guideAction(d.action)
 if(d.tab!=null)return changeTab(+d.tab)
 if(d.style!=null){beatTaps=[];return setRhythm(+d.style,s.bpm||120)}
 if(d.open)return openSheet(d.open)
 if(d.step){const n=$('#limit');n.value=Math.max(1,Math.min(999,+n.value+(+d.step)));sheet.oninput();return}
 if(d.add!=null&&!native&&!s.locked){s.counts[+d.add]++;s.days[6]++;save({});openSheet('preview');return}
 switch(d.action){
 case 'plan':if(panel)closeSheet();return startTour('edit')
 case 'keepPlan':return native?Device.cancelNextPlan():schedulePlan(s)
 case 'clearFeedback':$('#feedback').value='';noteChanged();$('#feedback').focus();return
 case 'saveFeedback':return saveNote()
 case 'mode':save({whole:sheet.querySelector('input[name=scope]:checked').value==='1'});break
 case 'music':native?Device.music(!s.music):window.sync({...s,music:!s.music});return
 case 'centerDance':native?Device.centerDance(s.centerDance===false):window.sync({...s,centerDance:s.centerDance===false});return
 case 'dance':return showCameraDance(btn)
 case 'pausePreview':previewPaused=!previewPaused;updateMusic();return
 case 'tapTempo':return tapTempo()
 case 'tempoUp':case 'tempoDown':
   beatTaps=[]
   return setRhythm(s.danceStyle||0,(s.bpm||120)+(d.action==='tempoUp'?1:-1))
 case 'camera':changeTab(2);$('#position').focus();return
 case 'reset':preview();draw();break
 case 'enable':Device.accessibility(true);break
 case 'stop':Device.accessibility(false);break
 case 'test':Device.preview();return
 case 'saver':case 'autostart':case 'details':case 'info':
   Device.openSetting(d.action);return
 case 'settings':Device.settings();return
 case 'recheck':
   btn.disabled=true;btn.textContent='Checking…'
   Device.recheck()
   setTimeout(()=>{if(btn.isConnected){btn.disabled=false;btn.textContent='Check again'}},1600)
   return
 case 'discover':Device.discover();return
 case 'apps':save({mask:[...sheet.querySelectorAll('input:checked')].reduce((a,c)=>a|(1<<c.value),0)});break
 case 'limit':
 if(!$('#limit').reportValidity()||!$('#time').reportValidity())return
 const [h,m]=$('#time').value.split(':').map(Number)
 save({limit:+$('#limit').value,minutes:h*60+m});break
 }
 closeSheet()
})
if(!native){
 preview()
 s.planSet=false
 s.mask=1
 s.counts.fill(0)
 s.days.fill(0)
 startTour()
}
