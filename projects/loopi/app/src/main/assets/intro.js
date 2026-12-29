// The tour is local. Sample playback never reaches the tracking service.
let tour=0, tourReplay=false, sample=1, repeat=1, demoClip=0, draft
function startTour(again=false){
 tourReplay=again==='edit'
 sample=repeat=1
 demoClip=0
 const plan=tourReplay && s.locked && s.nextPlan || s
 draft={whole:!!plan.whole,limit:plan.limit,minutes:s.planSet?plan.minutes:null,
        position:s.position,mask:plan.mask,more:!!(plan.mask>>3),schedule:tourReplay && s.locked}
 goStep(tourReplay?2:1)
}
function goStep(step){
 tour=step
 draw()
 main.scrollTop=0
 const heading=main.querySelector('h1')
 if(heading)heading.focus({preventScroll:true})
}
function finishTour(agree=false){
 // Back on the first screen leaves setup unfinished. Only the permission
 // screen can complete first launch, including "Continue without tracking".
 if(!tourReplay && (tour!==4 || !s.planSet)){
    if(native)Device.exit()
    return
 }
 tour=0
 tab=tourReplay && draft.schedule?2:0
 if(native && !tourReplay){
    if(agree)Device.accessibility(true)
    else Device.finishIntro()
 }
 draw()
 main.scrollTop=0
}
function clockValue(minutes){
 return [Math.floor(minutes/60),minutes%60].map(v=>String(v).padStart(2,'0')).join(':')
}
function modeOptions(whole){
 return `<fieldset class="modes"><legend>What should pause?</legend>
 ${['Short videos only','Entire apps'].map((name,i)=>`<label><input type="radio" name="scope" value="${i}" ${i===Number(whole)?'checked':''}>
 <span class="modeArt">${icon(i?'lock':'play',20)}</span><span><b>${name}</b>
 <small>${i?'Leave the app at its limit, even in messages.':'Keep messages and posts available.'}</small></span></label>`).join('')}</fieldset>`
}
function scopeInfo(whole,minutes){
 return `After your limit plus 1–10 clips, Loopi uses ${whole?'Home to block the app that reached its limit, including messages':'Back to exit short videos'} until ${time(minutes)}.`
}
function disclosure(whole,minutes,includeMusic=!!s.music){
 const row=(glyph,title,copy)=>`<div class="promise"><span>${icon(glyph,20)}</span><div><b>${title}</b><p>${copy}</p></div></div>`
 return `<div class="promises">`+
 row('play','Count short videos','Loopi checks the active app. In chosen apps, scrolls, controls and captions help count videos and replays.')+
 row('clock','Take a break',scopeInfo(whole,minutes))+
 (includeMusic?row('music','Optional music dance','Loopi uses playback status and touch timing, never your microphone. You can turn this off in Music.'):'')+
 row('lock','Stay private','Counts stay on this phone. No internet, camera, account or ads. Turn off access anytime.')+'</div>'
}
function permissionSteps(){
 return s.status==='confirm'?'<p class="instruction">Android access is already on. You decide whether to start counting.</p>':
 '<p class="instruction">Turn on <b>Loopi video counter</b>. If a list opens, look under Installed or Downloaded apps. Come back here to check.</p>'
}
function sampleFace(){
 return repeat>2?11:repeat===2?10:[14,1,12,2,6,8,9][Math.min(6,sample-1)]
}
function miniMovie(n){
 const paint=['#fee4ab','#b7e7fb','#d3c8ff'][n]
 const skyline=['#f7ac88','#6cc5bf','#9c88e9'][n]
 const object=[
 '<path d="M-3 -4q-10 -18 -16 -10q-4 7 16 10M1 -6q0 -18 8 -15q6 4 -8 15" fill="#89c575"/><path d="M-12 -8Q-30 -6 0 26Q28 -6 12 -8Z" fill="#ff9b55"/>',
 '<circle r="14" fill="#ffe070"/><path d="M-11 -14l-4 -6M0 -18v-6M11 -14l4 -6M-18 0h-6M18 0h6" stroke-width="3" stroke="#fffcdb"/>',
 '<path d="M-17 9Q-29 -6 -12 -8Q-7 -24 8 -11Q19 -13 18 -3Q31 11 11 11H-10Z" fill="#fff"/>'
 ][n]
 return `<svg viewBox="0 0 68 78" aria-hidden="true" class="movie"><rect width="68" height="78" fill="${paint}"/>
 <path d="M0 58Q15 44 36 55T68 46V80H0" fill="${skyline}"/>
 <path d="M0 70Q20 56 38 65T68 59V80H0" fill="#fff" opacity=".45"/>
 ${star(9,18,.45,'white')}${star(57,29,.53,'white')}
 <g transform="translate(34,36)" stroke-linejoin="round" stroke-linecap="round"><g class="float"><g stroke="#563557" stroke-width="2">${object}</g>
 <g fill="#513149"><circle cx="-5" r="1.8"/><circle cx="5" r="1.8"/></g><path d="M-2 3Q0 6 2 3" stroke="#513149" fill="none" stroke-width="1.5"/>
 </g></g></svg>`
}
function demoMessage(){
 return repeat>=3?'Again? I know this one by heart.':repeat===2?'Ooh, let’s watch that again!':
 ['Swipe up on me or tap Next clip.','One more little hop!','I love this one.','Wait… how many was that?','My ears are getting heavy.','Just one tiny yawn…','Time for a nap.'][Math.min(6,sample-1)]
}
function scene(){
 const face=sample===7?9:sampleFace()
 return `<div class="island" aria-label="Sample count ${sample}"><span>${bunny(face,true).replace('0 0 300 280','37 9 226 202')}</span><b>${sample}</b><i></i></div>
 <button class="stage" data-action="tryNext" aria-label="Play next sample clip">${bunny(face)}</button>`
}
function tryClip(again){
 if(sample>=7){sample=repeat=1;demoClip=0}
 else{
   if(again)repeat++
   else{sample++;repeat=1;demoClip=(demoClip+1)%3}
 }
 const old=document.activeElement?.dataset.action
 paintTour()
 if(old)main.querySelector('[data-action="'+old+'"]')?.focus({preventScroll:true})
}
function planForm(){
 const apps=s.names.map((n,i)=>`<label class="appPick">${logo(i)}<span>${n}</span>
  <input name="tourApp" type="checkbox" value="${i}" ${draft.mask&(1<<i)?'checked':''}></label>`)
 return `<h1 tabindex="-1">${draft.schedule?'Your next plan':'Make Loopi yours'}</h1>
 <p class="sub">${draft.schedule?'Your current break ends at '+time(s.minutes)+'. These changes start then.':'Each app gets its own count. Your reset time clears the counts and ends any breaks.'}</p>
 <div class="plan">
  <label>Videos per app<input type="number" id="tourLimit" required min="1" max="999" step="1" inputmode="numeric" value="${draft.limit}"></label>
  <label>Reset &amp; unlock<input type="time" id="tourTime" required value="${draft.minutes===null?'':clockValue(draft.minutes)}"></label>
 </div>
 <p id="planError" role="alert" hidden></p>
 <fieldset class="planApps"><legend>Which apps should I count?</legend>
 <div class="planTop">${apps.slice(0,3).join('')}</div>
 ${apps.length>3?`<details id="tourMore" ${draft.more?'open':''}><summary>More apps</summary>
  <div class="planOthers">${apps.slice(3).join('')}</div></details>`:''}
 <p id="appError" role="alert" hidden>Pick at least one app to count.</p>
 </fieldset>
 ${modeOptions(draft.whole)}
 <label class="setting planPosition" ${draft.schedule?'hidden':''}>${icon('buddy',20)}Camera buddy
  <select id="tourPosition">${positions.map((name,i)=>`<option value="${i}" ${i===draft.position?'selected':''}>${name}</option>`).join('')}</select>
 </label>`
}
function planReview(){
 const apps=s.names.filter((_,i)=>draft.mask&(1<<i))
 const detail=(glyph,label,value)=>`<div><dt>${icon(glyph,19)}${label}</dt><dd>${value}</dd></div>`
 const risk=s.counts.some((n,i)=>(draft.mask&(1<<i))&&n>draft.limit)
 return `<h1 tabindex="-1">Here’s your plan</h1>
 <p class="sub">${draft.schedule?'Starts at the next reset, '+time(s.minutes)+'. Your current break stays in place.':'You can update this plan in Settings.'}</p>
 <dl class="planSummary">
 ${detail('buddy','Apps',apps.join(', '))}
 ${detail('play','Daily limit',draft.limit+(draft.limit===1?' video':' videos')+' per app')}
 ${detail('clock','Reset &amp; unlock',time(draft.minutes))}
 ${detail('lock','Pause',draft.whole?'Entire apps':'Short videos only')}
 ${draft.schedule?'':detail('spark','Camera buddy',positions[draft.position])}
 </dl>
 <p class="bonusHint">${icon('spark',18)}I’ll add 1–10 surprise videos before each app’s break. Other apps keep their own counts.</p>
 ${risk&&!draft.schedule?'<p class="instruction">Some counts already exceed this limit. Saving could start a break right away.</p>':''}`
}
// Drafts stay local to the guide until the review screen is confirmed.
function rememberPlan(){
 const limit=$('#tourLimit')
 if(!limit)return
 const reset=$('#tourTime')
 const [h,m]=reset.value.split(':').map(Number)
 draft.limit=limit.value
 draft.minutes=reset.value?h*60+m:null
 draft.mask=[...main.querySelectorAll('[name=tourApp]:checked')].reduce((bits,el)=>bits|(1<<el.value),0)
 draft.whole=main.querySelector('[name=scope]:checked').value==='1'
 draft.position=+$('#tourPosition').value
 draft.more=!!$('#tourMore')?.open
}
function planInput(){
 if(tour!==2 || !$('#tourLimit'))return
 rememberPlan()
 $('#planError').hidden=true
 $('#appError').hidden=!!draft.mask
}
document.addEventListener('input',planInput)
document.addEventListener('change',planInput)
document.addEventListener('toggle',ev=>{
 if(ev.target.id==='tourMore' && ev.target.isConnected)draft.more=ev.target.open
},true)
function reviewPlan(){
 rememberPlan()
 const limit=$('#tourLimit'),reset=$('#tourTime')
 const badLimit=!limit.validity.valid || !Number.isInteger(+draft.limit)
 const badTime=!reset.validity.valid || draft.minutes===null
 const invalid=badLimit?limit:badTime?reset:!draft.mask?main.querySelector('[name=tourApp]'):null
 if(invalid){
    const error=$('#planError')
    error.textContent=badLimit?'Choose a whole number from 1 to 999.':badTime?'Choose a daily reset time to continue.':''
    error.hidden=!error.textContent
    $('#appError').hidden=!!draft.mask
    invalid.focus()
    invalid.scrollIntoView({block:'center'})
    return
 }
 draft.limit=+draft.limit
 goStep(3)
}
function paintTour(){
 const first=tour===1
 const edit=tourReplay,locked=s.locked&&!draft.schedule&&(tour===2||tour===3)
 const steps=edit?2:4
 const current=edit?tour-1:tour
 const close=edit?'Cancel':tour===4?'Not now':''
 const head=`<div class="sky">
   <div class="guideNav">
   ${first?`<div class="brand">${icon('buddy',26)}Loopi</div>`:`<button class="round" data-action="previous" aria-label="Previous step">${icon('next',18)}</button>`}
   <span class="dots" role="img" aria-label="Step ${current} of ${steps}">${[1,2,3,4].slice(0,steps).map(i=>`<i class="${current===i?'current':''}"></i>`).join('')}</span>
   ${close?`<button class="skip" data-action="later">${close}</button>`:''}</div>
   ${meadow()}
   ${first?scene():`<div class="stage">${bunny(tour===2?2:12)}</div>`}</div>`
 let body='', actions=''
 if(first){
   body=`<h1 tabindex="-1">Hi, I’m Loopi!</h1>
   <p class="sub">I show your count beside the camera.<br>Watch my ears droop as you scroll.</p>
   <div class="playbox">${miniMovie(demoClip)}
    <div><small>${repeat>1?'Replay · count stays at '+sample:'Sample clip · '+sample+' / 7'}</small><b role="status">${sample===7?'Nap time. Let’s take a break.':demoMessage()}</b></div>
   </div>
   <div class="tryRow">${sample===7?`<button data-action="tryNext">${icon('refresh',17)} Play again</button>`:
   `<button data-action="tryReplay">${icon('refresh',17)} Replay</button><button data-action="tryNext">${icon('play',17)} Next clip</button>`}</div>`
   actions=`<button class="cta" data-action="choose">Set up Loopi ${icon('next',18)}</button>
   <small>Just a demo. No access needed.</small>`
 }else if(locked){
   body=`<h1 tabindex="-1">Taking a break</h1><p class="sub">A break just started. Your plan stays fixed until ${time(s.minutes)}. You can schedule changes in Settings.</p>`
   actions=`<button class="cta" data-action="${edit?'later':'previous'}">${edit?'Done':'Back'}</button>`
 }else if(tour===2){
   body=planForm()
   actions=`<button class="cta" data-action="review">Review my plan ${icon('next',18)}</button>`
 }else if(tour===3){
   body=planReview()
   actions=`<button class="cta" data-action="confirmPlan">${draft.schedule?'Save for next reset':edit?'Save changes':'Save &amp; continue'} ${icon('check',18)}</button>
   <button class="link" data-action="previous">Edit choices</button>`
 }else{
   body=`<h1 tabindex="-1">One permission</h1>
   <p class="sub">Accessibility can read your screen and control apps. Here’s how Loopi uses it.</p>
   ${disclosure(draft.whole,draft.minutes)}
   ${native?permissionSteps():'<p class="instruction">This is a browser preview. Accessibility is only available in the Android app.</p>'}`
   actions=`<button class="cta" data-action="${native?'agreeTour':'later'}">${native?(s.status==='confirm'?'Agree &amp; start counting':'Agree &amp; open Accessibility'):'Explore sample dashboard'} ${icon('next',18)}</button>
   ${native?'<button class="link" data-action="later">Continue without tracking</button>':'<small>No device access in this preview.</small>'}`
 }
 main.innerHTML=`<section class="guide step${tour} ${first && sample>4?'dusk':''}">${head}<div class="guideBody">${body}<footer>${actions}</footer></div></section>`
}
let swipeOrigin
document.addEventListener('pointerdown',e=>{
 swipeOrigin=tour===1 && e.target.closest('.sky .stage')?[e.clientX,e.clientY]:null
})
document.addEventListener('pointercancel',()=>{swipeOrigin=null})
document.addEventListener('pointerup',e=>{
 if(swipeOrigin && tour===1 && swipeOrigin[1]-e.clientY>42 && Math.abs(e.clientX-swipeOrigin[0])<65) {
    // Replacing the stage also removes the original tap target.
    tryClip(false)
 }
 swipeOrigin=null
})
function guideAction(action){
 switch(action){
 case 'tryNext':return tryClip(false)
 case 'tryReplay':return tryClip(true)
 case 'later':return finishTour()
 case 'choose':return goStep(2)
 case 'previous':
   if(tourReplay && (tour===2 || s.locked&&!draft.schedule))return finishTour()
   if(tour===2)rememberPlan()
   return goStep(s.locked&&!draft.schedule?1:tour===4?2:tour-1)
 case 'review':if((!s.locked||draft.schedule) && tour===2)return reviewPlan();return
 case 'confirmPlan':{
   if((s.locked&&!draft.schedule) || tour!==3)return
   const {limit,minutes,mask,position,whole}=draft
   if(draft.schedule)schedulePlan({limit,minutes,mask,whole})
   else save({limit,minutes,mask,position,whole,planSet:true})
   if(tourReplay)return finishTour()
   goStep(4)
   return
 }
 case 'agreeTour':return finishTour(true)
 }
}
