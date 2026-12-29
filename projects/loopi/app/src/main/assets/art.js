const icons={
 music:'<path d="M8.5 17V5.5L21 3v11"/><ellipse cx="5.5" cy="18" rx="3.2" ry="2.6"/><ellipse cx="18" cy="15" rx="3.2" ry="2.6"/>',
 pause:'<path stroke-width="4" d="M8 6v12M16 6v12"/>',
 shuffle:'<path d="M3 6h2q3 0 5 4l3 5q1.7 3 5 3h3m-3-3 3 3-3 3M3 18h2q3 0 5-4M14 8q1-2 4-2h3m-3-3 3 3-3 3"/>',
 sway:'<path d="M3 16V8m4 12V4m5 12V8m5 13V3m4 13V8"/>',
 dream:'<path d="M21 14A9.4 9.4 0 0 1 10 3a9.3 9.3 0 1 0 11 11Z"/>',
 hearts:'<path d="M12 21S2 14 2 8.8C2 3 9 1 12 6.5 15 1 22 3 22 8.8 22 14 12 21 12 21Z"/>',
 tap:'<path d="M8.5 15V7a1.8 1.8 0 0 1 3.6 0v4.1l5.3 1.2q2.6.6 2.1 3.5L18 21.5H9l-5-6a1.8 1.8 0 0 1 2.7-2.4L8.5 15ZM4.6 8a5.8 5.8 0 1 1 11.6 0"/>',
 battery:'<rect x="2" y="6.5" width="18" height="11" rx="3"/><path d="M22.5 10v4M11.8 8.5l-3 4h4.5l-2.4 3"/>',
 feedback:'<path d="M20.5 11.4c0 4.8-3.8 8.3-8.7 8.3a10 10 0 0 1-4.2-.9l-4.4 1.6 1.3-4.3a8 8 0 0 1-1.5-4.7c0-4.7 3.8-8.2 8.8-8.2s8.7 3.5 8.7 8.2zM8 11.5h.1m3.6 0h.1m3.6 0h.1"/>',
 home:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-7h-5v7H4a1 1 0 0 1-1-1z"/>',
 stats:'<rect x="3" y="11" width="4.2" height="10" rx="2"/><rect x="10" y="3" width="4.2" height="18" rx="2"/><rect x="17" y="7" width="4.2" height="14" rx="2"/>',
 buddy:'<path d="M5 11C0-1 9 0 10 9h4c1-9 10-10 5 2 6 5 2 11-7 11S-1 16 5 11Z"/><path d="M9 15v1m6-1v1" stroke="var(--eyes,currentColor)"/>',
 gear:'<path d="m10 2-.7 2.4-2 .9-2.4-.8-2.1 3.7 1.9 1.7v3.9l-1.9 1.8L5 19.4l2.3-.8 2 .9.7 2.5h4l.7-2.5 2-.9 2.3.8 2.2-3.8-1.9-1.8V10l1.9-1.8-2.1-3.7-2.4.8-2-.9L14 2z"/><circle cx="12" cy="12" r="3.4"/>',
 pencil:'<path d="m4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>',
 clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
 lock:'<rect x="4.5" y="10" width="15" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/>',
 next:'<path d="m9 6 6 6-6 6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
 refresh:'<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
 check:'<path d="M4 12.5 9 18 20 6"/>',
 play:'<path d="m7 4 13 8-13 8z"/>',
 spark:'<path d="M10 4q0 9 8 9-8 0-8 9 0-9-8-9 8 0 8-9ZM19 2v6m-3-3h6"/>'
}
function icon(k,w=22){return `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icons[k]}</svg>`}
function logo(i){
 if(i===9)i=0;if(i===10)i=2;
 let art=[
 '<rect width="40" height="40" rx="12" fill="url(#insta)"/><rect x="7.7" y="7.7" width="24.6" height="24.6" rx="7" stroke="#fff" stroke-width="2.7" fill="none"/><circle cx="20" cy="20" r="6" fill="none" stroke="#fff" stroke-width="2.6"/><circle cx="27.5" cy="12.7" r="1.7" fill="#fff"/>',
 '<rect width="40" height="40" rx="12" fill="#ffebef"/><rect x="4.5" y="9" width="31" height="22" rx="6.3" fill="#ff1122"/><path d="m17 15 9 5-9 5Z" fill="white"/>',
 '<rect width="40" height="40" rx="12" fill="#14131a"/>'+['#ff2550','#28f8ee','white'].map((c,k)=>`<path transform="translate(${[1.2,-1.2,0][k]} ${[1.2,-1,0][k]})" d="M21 6h4a7 7 0 0 0 7 7v5a12 12 0 0 1-7-2.5V26a8.5 8.5 0 1 1-10-8.5v5a3.7 3.7 0 1 0 5 3.5V6Z" fill="${c}"/>`).join('')
 ][i]
 return art?`<svg viewBox="0 0 40 40" class="appicon" aria-hidden="true">${art}</svg>`:`<span class="appicon letter" style="background:${colors[i]||'#8664da'}">${s.names[i][0]}</span>`
}
const colors=['#fd699a','#ff5361','#3ccbc6','#3375ec','#e5bb17','#ef5084','#df9327','#674dfc','#e57351','#cf58bc','#17a59c','#f34445','#473d60']
const moods=['Bright-eyed','Delighted','Curious','Surprised','Focused','Worried','Drowsy','Fading','Yawning','Asleep','Intrigued','Bored','Smitten','Giggles','Hello','Shy','Dizzy','Wink']
const star=(x,y,z,c='#ffdf76')=>`<path transform="translate(${x} ${y}) scale(${z})" fill="${c}" d="M0-12Q2-2 10 0Q2 2 0 12Q-2 2-10 0Q-2-2 0-12"/>`
const heart=(x,y,z,c='#ff6892')=>`<g transform="translate(${x} ${y}) scale(${z})" stroke="none"><path d="M0 14C-28-3-11-20 0-10C12-20 27-3 0 14" fill="${c}"/><ellipse cx="-8" cy="-6" rx="3.6" ry="2.4" fill="#fff" opacity=".7" transform="rotate(-40 -8 -6)"/></g>`
function eyes(m,k){
 const happy=[1,13,15].includes(m)||m===17&&k===1
 const closed=[8,9].includes(m)||m===7&&k===-1
 let e=''
 if(m===12)e=heart(0,0,1.15)
 else if(m===16)e='<path d="M-10 -9L10 9M-10 9L10-9" stroke="#4d334e" stroke-width="6"/>'
 else if(happy||closed)e=`<path d="M-12 1Q0 ${happy?-17:12} 12 1" stroke="#432c45" stroke-width="5.7" fill="none"/>`
 else if(m===11||m===6||m===7)e=`<ellipse rx="9" ry="${m===11?5:7}" fill="url(#iris)" cy="2"/><path d="M-12 -3H12" stroke="#432c45" stroke-width="4.5"/><circle cx="-3" cy="1" r="2.3" fill="white"/>`
 else {
 let r=m===10?18:m===2||m===3?16:14
 e=`<ellipse rx="${r}" ry="${r+2}" fill="url(#iris)" stroke="#34233b" stroke-width="2"/>
 <path d="M-8 10Q0 16 8 10" stroke="#f7b2bf" opacity=".82" fill="none" stroke-width="2.6"/>
 ${m===10?star(-1,-2,1.32):'<circle cx="-5" cy="-6" r="5.4" fill="white"/><circle class="glint" cx="6" cy="4" r="2.5" fill="white"/>'}
 <circle cx="5" cy="-10" r="1.75" fill="#fff" opacity=".75"/>`
 }
 const brow=[2,4,5,7,10,11].includes(m)?`<path d="M-7 0Q0-4 7 0" transform="translate(0 ${m===11?-15:-24}) rotate(${k*(m===4?-17:m===11?0:18)})" fill="none" stroke="#50354d" stroke-width="4"/>`:''
 return `<g transform="translate(${k*43} 0)"><g class="blink">${e}</g>${brow}</g>`
}
function face(m){
 const open=[1,3,8,10,13].includes(m)
 const mouth=open?`<g class="mouth"><ellipse cy="12" rx="${[1,13].includes(m)?11:7.2}" ry="${m===8?12:8.6}" fill="#532d45"/><ellipse cy="16" rx="5.5" ry="3.7" fill="#ff93a4"/></g>`:
 '<path stroke="#482c40" fill="none" stroke-width="4" d="'+([5,7,16].includes(m)?'M-7 12q7-9 14 0':m===11||m===4?'M-7 10h14':[6,9].includes(m)?'M-7 8q7 6 14 0':'M-11 7q5 10 11 0q6 10 11 0')+'"/>'
 return `<g stroke="none">
 ${[-1,1].map(k=>`<g transform="translate(${k*65} 16)"><ellipse class="blush" rx="${m===15?35:26}" ry="16" fill="url(#cheek)"/><path d="M-9-3l-4 7M1-3l-4 7M11-3l-4 7" stroke="#f77b98" stroke-width="2.9"/><ellipse cx="-13" cy="-6" rx="4" ry="2.3" fill="white" opacity=".9"/></g>`).join('')}
 <g class="gaze">${eyes(m,-1)}${eyes(m,1)}</g>
 <path d="M-4 0Q0-3 4 0Q4 4 0 4Q-4 4-4 0" fill="#ea8395"/>${mouth}
 </g>`
}
function effects(m){
 if([7,8,9].includes(m))return [0,1,2].map(i=>`<text class="zzz" style="animation-delay:-${i}s" x="226" y="92" fill="#7856b5" font-size="${21+i*4}" font-weight="1000">z</text>`).join('')
 if([12,13,15,17].includes(m))return `<g class="love">${heart(45,94,.92)}${heart(264,118,.66)}${heart(241,56,.5)}</g>`
 if(m===5)return '<path class="drop" d="M234 94Q209 122 233 124Q255 122 234 94Z" stroke="white" stroke-width="3" fill="#83d9ff"/>'
 if([10,1,14,16].includes(m))return `<g class="twinkle">${star(52,100,1.3)}${star(247,91,1.65)}${star(266,113,.72,'white')}</g>`
 return `<text class="float" x="234" y="98" fill="#725799" font-weight="1000" font-size="42">${m===11?'…':m===2?'?':m===3?'!':''}</text>`
}
function bunny(m,mini=false){
 const tired=m>=6&&m<=9||m===11
 const tilt=[-2,0,-8,2,0,3,6,8,4,8,-5,4,0,0,-6,-2,4,-3][m]
 const ears=[-1,1].map(k=>`<g transform="translate(${150+k*48} 93) scale(${k} 1) rotate(${tired?55:k===1?20:11})">
 <g class="ear ear${k}"><path d="M-25 1C-35-113 38-91 24-25Q21-9 19 1Z" fill="url(#fur)"/>
 <path d="M-12-5C-21-92 24-78 9-10Z" stroke="none" fill="url(#pink)"/>
 <path d="M-11-48Q-10-58-5-61" stroke="white" opacity=".8" stroke-width="3.5" fill="none"/></g></g>`).join('')
 return `<svg class="bunny ${mini?'mini':''} m${m}" viewBox="0 0 300 280" aria-label="Loopi is ${moods[m].toLowerCase()}" role="img">
 <ellipse cx="150" cy="256" rx="103" ry="13" fill="#584084" opacity=".19"/>
 <g stroke="#493049" stroke-width="4.8" stroke-linejoin="round" stroke-linecap="round" fill="url(#fur)">
 <g class="hop">
 <circle cx="226" cy="215" r="22"/><ellipse cx="150" cy="212" rx="83" ry="46" fill="#ffe7e3"/>
 <g class="breath">
 <g transform="rotate(${tilt} 150 154)"><g class="nod">${ears}
 <path d="M149 68C211 68 238 101 246 128C276 172 250 208 198 211Q148 219 101 211C48 208 23 175 54 128C62 99 89 68 149 68Z"/>
 <path fill="none" stroke="white" stroke-width="7" d="M73 119Q83 99 105 91"/>
 <g transform="translate(150 142)">${face(m)}</g>
 <g class="sprout" stroke-width="4"><path d="M150 68Q151 55 146 48" fill="none"/><path fill="#b2de7b" d="M149 56Q120 59 118 35Q146 32 149 56ZM151 55Q150 28 181 26Q181 53 151 55Z"/>
 <path d="M159 43q4-7 12-9M129 42l6 4" stroke="#efffb5" stroke-width="4"/></g>
 </g></g>
 <g class="phone"><g transform="rotate(6 150 216)">
 <rect x="117" y="180" width="68" height="78" rx="14" fill="#a28ae5"/>
 <rect x="122" y="180" width="63" height="74" rx="12" fill="url(#handset)" stroke-width="3.3"/>
 <rect x="129" y="186" width="18" height="17" rx="6" stroke="none" fill="#9478dc"/><circle cx="138" cy="194" r="5.3" fill="#4b375e" stroke-width="2"/>
 <circle cx="137" cy="193" r="1.75" fill="#fff" stroke="none"/><path d="M154 186h19" stroke="#efe8ff" stroke-width="3"/>
 ${heart(154,224,.97,'#fff')}${heart(154,224,.68,'#ff91b3')}</g>
 <ellipse cx="111" cy="214" rx="19.5" ry="15.5" transform="rotate(32 111 214)"/>
 <g class="swipe"><ellipse cx="191" cy="214" rx="19.5" ry="15.5" transform="rotate(-30 191 214)"/>${m===14?heart(191,214,.56,'#ffa7b8'):''}</g>
 </g></g>
 ${[-1,1].map(k=>`<g transform="translate(${150+69*k} 236) rotate(${24*k})"><g class="toe toe${k}"><ellipse rx="25" ry="29"/>${heart(0,7,.79,'#ffaab9')}<g fill="#ffabbc" stroke="none"><circle cx="-11" cy="-7" r="4.5"/><circle cy="-12" r="4.5"/><circle cx="11" cy="-7" r="4.5"/></g></g></g>`).join('')}
 </g></g>${effects(m)}</svg>`
}
function meadow(){
 const flower=(x,y,z,c)=>`<g transform="translate(${x} ${y}) scale(${z})"><path d="M0 22V0M0 17Q-15 18 -15 8Q-4 8 0 17M0 21Q5 10 14 12Q13 21 0 21" stroke="#8373bf" stroke-width="2" fill="#8373bf"/>${[0,72,144,216,288].map(n=>`<circle transform="rotate(${n})" cy="-7" r="5.5" fill="${c}"/>`).join('')}<circle r="4.5" fill="#ffcf59"/></g>`
 return `<svg class="meadow" viewBox="0 0 400 294" preserveAspectRatio="none" aria-hidden="true">
 <g class="cloud" fill="white" opacity=".63"><path d="M-12 67Q9 37 29 64Q54 58 58 80Q78 79 80 92H-12ZM300 115Q303 97 325 99Q334 73 357 87Q375 57 408 81V115Z"/><rect x="65" y="44" rx="3" width="24" height="5"/><rect x="313" y="124" width="37" height="5" rx="3"/></g>
 <path d="M0 182Q50 139 147 212T400 163V294H0" fill="#c9baf8"/>
 <path d="M0 165Q42 176 87 210Q162 253 263 203Q339 169 400 207V294H0" fill="#b4a3ef"/>
 <path d="M0 234Q185 194 400 234V294H0" fill="#a697e4"/>
 <path d="M0 235Q180 203 400 231V294H0" fill="#c0affc"/>
 <path d="M0 256Q77 235 161 260T400 239V294H0" fill="#ac98ef"/>
 ${flower(36,217,.86,'#fffdf7')}${flower(67,230,.52,'#ffe2ef')}${flower(334,227,.78,'#fffaf6')}${flower(370,207,.61,'#ffe889')}${flower(305,248,.48,'#fdecff')}
 <path d="M14 243l-3-5m9 5 3-6m67-20-3-5m9 5 4-7m211 6-2-5m7 4 3-6m41 32 4-6" stroke="#9380d9" stroke-linecap="round" stroke-width="3"/>
 <g class="shine">${star(101,96,1.13,'#fff')}${star(306,145,.9,'#fff')}${star(336,46,1.2)}${star(67,148,.84)}${star(263,34,.7,'#fff')}${star(49,119,.4,'#fff')}${star(107,116,.5)}</g>
 <g class="float"><path d="M286 89Q263 66 276 62Q284 61 286 70Q301 53 306 67Q309 76 286 89Z" fill="#ff8fa8" stroke="#fff" stroke-width="2.5"/><path d="M110 58Q84 46 94 38Q100 34 105 42Q111 30 117 39Q119 46 110 58" fill="#fff4fa"/></g></svg>`
}

// Headphones, ears and paws use separate joints so the preview can follow the chosen tempo.
function musicArt(){
 const both=render=>[-1,1].map(render).join('')
 const bars=both(k=>`<g transform="translate(${180+k*92} 105) scale(${k} 1)">
  ${[17,29,42,23,34,22,16,9].map((h,i)=>`<rect x="${i*9}" y="${-h/2}" rx="2.8" width="5.5" height="${h}" class="eqBar" style="--delay:${-i/8}" fill="${['#ffd489','#ffc0da','#b69aff','#fe99b9','#8ae4e3'][i%5]}"/>`).join('')}
 </g>`)
 const ears=both(k=>`<g transform="translate(${150+k*46} 91) scale(${k} 1) rotate(17)">
  <g class="musicEar"><path d="M-22 7C-36-124 41-98 24-22L17 7Z"/>
  <path d="M-10 0C-20-98 21-84 11-12L8 0Z" fill="url(#pink)" stroke="none"/>
  <path d="M-10-44q1-8 5-13" fill="none" stroke="#fff" stroke-width="4"/></g></g>`)
 const phones=both(k=>`<g transform="translate(${150+k*99} 145) scale(${k} 1) rotate(6)">
  <rect x="-15" y="-35" rx="15" width="32" height="68" fill="var(--accent)"/>
  <rect x="3" y="-24" rx="9" width="19" height="49" fill="#8865d1"/>
  <path d="M-4-22v10" stroke="#fff" stroke-width="5"/></g>`)
 const paws=both(k=>`<g transform="translate(${150+k*54} 208) scale(${k} 1)">
  <g class="beatPaw paw${k}"><ellipse rx="25" ry="24"/>
  <g stroke="none" fill="#ff9bae"><ellipse rx="11" ry="8" cy="5"/><circle r="3.6" cx="-10" cy="-7"/><circle r="4" cy="-11"/><circle r="3.6" cx="10" cy="-7"/></g></g></g>`)
 return `<svg class="concert" viewBox="0 0 360 185" aria-hidden="true">
 <ellipse cx="180" cy="160" rx="114" ry="16" fill="#331955" opacity=".26"/>
 <ellipse cx="180" cy="157" rx="113" ry="15" fill="#b38aff" opacity=".65" stroke="#eccaff" stroke-width="2"/>
 <ellipse cx="180" cy="157" rx="75" ry="10" fill="#6648aa" opacity=".65"/>
 <g class="songStars">${star(75,67,1,'#ffeb8c')}${star(260,39,.85,'#fff')}${star(38,134,.55,'#fff')}${star(302,76,.76,'#ffe69f')}${star(98,30,.53,'white')}</g>
 <g fill="#ffd58f" class="songNotes"><path d="M56 55V34l16-3v6l-12 2v15a7 5 0 1 1-4-4Z"/>
 <path transform="translate(276 52) rotate(14) scale(.77)" d="M0 2v-22l20-4V0a7 5 0 1 1-4-4v-13L4-15V2a7 5 0 1 1-4-4Z" fill="#ffacde"/></g>
 ${bars}
 <g transform="translate(90 18) scale(.6)" stroke="#472d50" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="url(#fur)">
  <g class="beatHead">${ears}
   <path d="M51 142C52 18 248 18 249 142" stroke-width="20" stroke="#493158" fill="none"/>
   <path d="M51 142C52 18 248 18 249 142" stroke-width="11" stroke="var(--accent)" fill="none"/>
   <path d="M150 70C214 70 247 104 249 135C273 186 224 213 150 213C76 213 27 186 51 135C53 104 86 70 150 70Z"/>
   <path d="M72 117q9-16 27-23" stroke-width="6" stroke="#fff" fill="none"/>
   <g class="songFace" transform="translate(150 140)"></g>${phones}${paws}
  </g>
 </g></svg>`
}
