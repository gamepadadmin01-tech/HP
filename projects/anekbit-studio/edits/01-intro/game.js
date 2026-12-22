// The made-up racing game (no real game), copied from gamepados/marketing/video-2.0/scene.html
const GW = 2240, GH = 1260; const gameCanvas = document.createElement('canvas'); gameCanvas.width = GW; gameCanvas.height = GH; const g = gameCanvas.getContext('2d');
function drawGame(t, cars, boost, dist) {
  const hz = GH * 0.46;
  const sky = g.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, '#0f0812'); sky.addColorStop(1, '#3a1410');
  g.fillStyle = sky; g.fillRect(0, 0, GW, hz);
  // sun with bands
  const sx = GW / 2, sy = hz - 30, sr = GH * 0.2;
  const sun = g.createLinearGradient(0, sy - sr, 0, sy + sr * 0.2);
  sun.addColorStop(0, '#ffb070'); sun.addColorStop(1, '#FF5500');
  g.save(); g.beginPath(); g.arc(sx, sy, sr, Math.PI, 0); g.closePath(); g.clip();
  g.fillStyle = sun; g.fillRect(sx - sr, sy - sr, sr * 2, sr);
  g.fillStyle = '#2a1010';
  for (let i = 0; i < 6; i++) { const yy = sy - sr * 0.08 - i * sr * 0.12; g.fillRect(sx - sr, yy, sr * 2, 4 + (5 - i) * 2.2); }
  g.restore();
  // mountains
  g.fillStyle = '#1b0c0d'; g.beginPath(); g.moveTo(0, hz);
  const mt = [0, .12, .2, .3, .38, .5, .62, .7, .8, .9, 1], mh = [.0, .09, .05, .12, .06, .02, .07, .13, .05, .1, 0];
  for (let i = 0; i < mt.length; i++) g.lineTo(mt[i] * GW, hz - mh[i] * GH);
  g.lineTo(GW, hz); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,85,0,0.45)'; g.lineWidth = 3; g.stroke();
  // ground
  g.fillStyle = '#0c0607'; g.fillRect(0, hz, GW, GH - hz);
  const ph = dist % 1;
  g.strokeStyle = 'rgba(255,85,0,0.22)'; g.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const z = 14 - i - ph; if (z <= 0.2) continue;
    const y = hz + (GH - hz) * (1 / z) * 1.1; if (y > GH) continue;
    g.beginPath(); g.moveTo(0, y); g.lineTo(GW, y); g.stroke();
  }
  for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(GW / 2 + i * 26, hz); g.lineTo(GW / 2 + i * 380, GH); g.stroke(); }
  // road
  const rTop = 40, rBot = GW * 0.42;
  g.fillStyle = '#140b0b'; g.beginPath();
  g.moveTo(GW / 2 - rTop, hz); g.lineTo(GW / 2 + rTop, hz); g.lineTo(GW / 2 + rBot, GH); g.lineTo(GW / 2 - rBot, GH); g.closePath(); g.fill();
  g.save(); g.shadowColor = '#FF5500'; g.shadowBlur = 24; g.strokeStyle = '#FF6a1a'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(GW / 2 - rTop, hz); g.lineTo(GW / 2 - rBot, GH); g.moveTo(GW / 2 + rTop, hz); g.lineTo(GW / 2 + rBot, GH); g.stroke(); g.restore();
  // lane dashes
  g.fillStyle = 'rgba(246,237,233,0.75)';
  for (const lane of [-1 / 3, 1 / 3]) {
    for (let i = 0; i < 10; i++) {
      const z0 = 10 - i - ph * 2 % 1 - (i % 1), z1 = z0 - 0.45; if (z1 <= 0.25) continue;
      const y0 = hz + (GH - hz) * (1.1 / z0), y1 = hz + (GH - hz) * (1.1 / z1); if (y0 > GH) continue;
      const w0 = rTop + (rBot - rTop) * ((y0 - hz) / (GH - hz)), w1 = rTop + (rBot - rTop) * ((Math.min(y1, GH) - hz) / (GH - hz));
      g.beginPath(); g.moveTo(GW / 2 + lane * w0 - 3, y0); g.lineTo(GW / 2 + lane * w0 + 3, y0);
      g.lineTo(GW / 2 + lane * w1 + 7, Math.min(y1, GH)); g.lineTo(GW / 2 + lane * w1 - 7, Math.min(y1, GH)); g.fill();
    }
  }
  // speed streaks when boosting
  if (boost > 0.01) {
    g.strokeStyle = `rgba(255,170,110,${0.35 * boost})`; g.lineWidth = 4;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, k = ((t * 3 + i * 0.37) % 1);
      const r0 = 300 + k * 900, r1 = r0 + 160;
      g.beginPath(); g.moveTo(GW / 2 + Math.cos(a) * r0, hz + Math.sin(a) * r0 * 0.6); g.lineTo(GW / 2 + Math.cos(a) * r1, hz + Math.sin(a) * r1 * 0.6); g.stroke();
    }
  }
  // cars: {x: -1..1 across the road, y: 0..1 depth (1 = nearest), label}
  for (const c of [...cars].sort((a, b) => a.y - b.y)) drawCar(c, hz, rTop, rBot);
}
function drawCar(c, hz, rTop, rBot) {
  const y = hz + (GH - hz) * (0.55 + 0.4 * c.y);
  const roadW = rTop + (rBot - rTop) * ((y - hz) / (GH - hz));
  const x = GW / 2 + c.x * roadW * 0.62;
  const s = 0.55 + 0.5 * c.y;
  g.save(); g.translate(x, y); g.rotate((c.lean || 0) * 0.12); g.scale(s, s);
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(0, 18, 230, 30, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0a0606'; rr(-205, -40, 70, 70, 14); rr(135, -40, 70, 70, 14);          // tyres
  const body = g.createLinearGradient(0, -170, 0, 20); body.addColorStop(0, '#3a2620'); body.addColorStop(1, '#1d1210');
  g.fillStyle = body; rr(-190, -120, 380, 130, 34);                                         // body
  g.fillStyle = '#26170f'; rr(-120, -190, 240, 90, 30);                                     // cabin
  g.fillStyle = 'rgba(255,140,80,0.25)'; rr(-100, -175, 200, 55, 18);                       // window glow
  g.save(); g.shadowColor = '#FF3b00'; g.shadowBlur = 40; g.fillStyle = '#FF4a10';
  rr(-175, -88, 110, 26, 12); rr(65, -88, 110, 26, 12); g.restore();                       // tail lights
  g.fillStyle = '#FF5500'; rr(-190, -124, 380, 8, 4);                                       // accent line
  if (c.label) {
    g.font = '700 70px "Space Grotesk"'; g.textAlign = 'center';
    g.fillStyle = '#FF5500'; rr(-80, -320, 160, 96, 48);
    g.fillStyle = '#140D0B'; g.fillText(c.label, 0, -248);
  }
  g.restore();
}
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
