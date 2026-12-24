const questGoals = [['kills','Monster hunter',25,40], ['clears','Dungeon explorer',5,60], ['runs','Adventurer',3,30]];
const rewardDay = () => (testMode && testTools.date) || new Date().toLocaleDateString('en-CA');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const currencyFormat = new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1});

function updateMenu() {
  $('playerLevel').textContent = 'Lv. ' + (1 + Math.floor(meta.xp/250));
  $('xpFill').style.width = meta.xp%250 / 2.5 + '%';
  $('profile').ariaLabel = (wardrobe.equipped||meta.skin) + ', ' + $('playerLevel').textContent + ', ' + meta.xp%250 + ' / 250 XP. Open collection';
  for (const [id,n] of [['menuGold',meta.coins],['menuGems',meta.gems]]) {
    setCounter(id,n>=10000 ? currencyFormat.format(n) : n);
    $(id).title = String(n);
  }
  $('menuBest').textContent = meta.best;
  const mode = currentMode();
  // Chapters show the stage map with the knight on it; other modes show the big hero art.
  $('stageMap').hidden = mode!=='campaign';
  $('heroPreview').hidden = mode==='campaign';
  if (mode==='campaign') requestAnimationFrame(scrollMapToKnight);
  $('modeSwitch').textContent = 'Mode: ' + (mode==='campaign' ? chapters[(chapterStart()-1)/10][0] : modes[mode]) + ' ⇄';
  $('dailyNav').classList.toggle('ready',meta.daily !== rewardDay());
  $('questsNav').classList.toggle('ready',questGroups.some(groupReady));
  $('resumeRun').hidden = !hasRun || failed;
  $('startRun').classList.toggle('secondary',!$('resumeRun').hidden);
  $('startRun').textContent = $('resumeRun').hidden ? 'Play' : 'New run';

  const old = g;
  g = $('portrait').getContext('2d');
  g.save();
  g.clearRect(0,0,90,90);
  g.translate(45,60);
  const zoom = wardrobe.equipped ? 1.6 : 2;
  g.scale(zoom,zoom);
  hero(0);
  g.restore();
  g = old;
}

let lastLobbyFrame = -Infinity;
function drawMenuArt(t=0) {
  if(t && t-lastLobbyFrame < (reducedMotion.matches ? 1000 : 33)) return;
  lastLobbyFrame = t;
  if (currentMode()==='campaign') return drawStageMap(t);
  const old = g;
  g = $('menuArt').getContext('2d');
  g.clearRect(0,0,480,480);
  const time = reducedMotion.matches ? 0 : t/1000;
  for (let i=0;i<25;i++) {
    const phase = (time*.15+i*.197)%1;
    g.globalAlpha = Math.sin(phase*Math.PI);
    oval(32+(i*137)%415+Math.sin(time+i)*13,445-400*phase,2+i%3,2+i%3,'#fff2ac');
  }
  g.globalAlpha = 1;
  g.save();
  g.translate(190,432);
  g.scale(6.65,6.65+.11*Math.sin(time*2.7));
  g.translate(0,-22);
  hero(time*1000);
  g.restore();
  g = old;
}

// Play on the main screen starts the mode shown on the mode button.
const currentMode = () => modes[meta.mode] ? meta.mode : 'campaign';
// A remembered chapter start, limited to the chapters unlocked so far.
const chapterStart = () => 1+10*Math.min(Math.min(4,meta.chapters||0),Math.floor(((meta.chapterStart||1)-1)/10));
$('modeSwitch').onclick = () => {
  const order = Object.keys(modes);
  meta.mode = order[(order.indexOf(currentMode())+1)%order.length];
  save();
  updateMenu();
};
// The main-screen chapter map: a scrollable dungeon floor plan of all 50 stages, floor 1 at the
// bottom. Corridors turn at right angles, each chapter opens with a door, and the knight walks
// to the floor you are on when you return having progressed.
const WALK_MS = 420;
let mapWalk = null, mapFollow = true, mapCache = null;
function mapTarget() {
  if (hasRun && !failed && journey.mode==='campaign') return floor-1;
  const chapter = (chapterStart()-1)/10;
  for (let k=0;k<10;k++) if (!stageResult(chapter*10+k+1)) return chapter*10+k;
  return chapter*10+9;
}
// World layout in CSS pixels: a polyline through doors, corners and stages, with distances.
function mapLayout(w) {
  if (mapCache?.w===w) return mapCache;
  const gap = Math.min(76,Math.max(56,w*.24)), pad = gap*.9, chapH = 5*gap;
  const height = pad*2+4*chapH+4*gap+gap*.6;
  const col = [w*.2,w*.5,w*.8];
  const line = [], nodes = [], doors = [];
  const add = (x,y,extra={}) => line.push({x,y,...extra});
  for (let c=0;c<5;c++) {
    const base = height-pad-c*chapH, row = r => base-(r+1)*gap;
    add(col[1],base,{door:c}); doors.push({c,x:col[1],y:base});
    add(col[0],base);
    for (let k=0;k<9;k++) {
      const r = Math.floor(k/3), i = k%3, x = col[r%2 ? 2-i : i];
      add(x,row(r),{node:c*10+k});
    }
    add(col[2],row(3));
    add(col[1],row(3),{node:c*10+9});
  }
  let dist = 0;
  line.forEach((q,i) => {if (i) dist += Math.hypot(q.x-line[i-1].x,q.y-line[i-1].y); q.d = dist});
  for (const q of line) if (q.node!==undefined) nodes[q.node] = q;
  mapCache = {w,gap,height,line,nodes,doors,size:gap*.46};
  return mapCache;
}
// The point a given distance along the corridor.
function corridorAt(L,d) {
  for (let i=1;i<L.line.length;i++) {
    const a = L.line[i-1], b = L.line[i];
    if (d<=b.d) {const u = (d-a.d)/((b.d-a.d)||1); return {x:a.x+(b.x-a.x)*u, y:a.y+(b.y-a.y)*u, dx:Math.sign(b.x-a.x)}}
  }
  return L.line.at(-1);
}
function knightPosition(L,target,t) {
  const seen = meta.mapAt;
  const last = typeof seen==='number' ? seen : seen ? seen.chapter*10+seen.node : target;
  if (mapWalk && mapWalk.to!==target) mapWalk = null;
  if (!mapWalk) {
    // A draw without a frame time (opening the menu) shows where the knight last stood.
    if (!t && last<target && !reducedMotion.matches) return {d:L.nodes[last].d, walking:false};
    if (last>=target || reducedMotion.matches) {
      if (seen!==target) {meta.mapAt = target; save()}
      return {d:L.nodes[target].d, walking:false};
    }
    mapWalk = {from:last, to:target, start:t, per:Math.min(WALK_MS,2600/(target-last))};
  }
  // A redraw without a frame time mid-walk keeps the knight where the walk started.
  const pos = mapWalk.from+Math.max(0,(t||mapWalk.start)-mapWalk.start)/mapWalk.per;
  if (pos>=mapWalk.to) {mapWalk = null; meta.mapAt = target; save(); return {d:L.nodes[target].d, walking:false}}
  const i = Math.floor(pos), a = L.nodes[i].d, b = L.nodes[i+1].d;
  return {d:a+(b-a)*(pos-i), walking:true};
}
function chapterLocked(c) {return c>Math.min(4,meta.chapters||0)}
// A dungeon door in a square stone frame. Beaten chapters stand open, locked ones are chained shut.
function drawDoor(x,y,s,state,accent) {
  g.save();
  g.translate(x,y);
  rr(-s*.62,-s*1.1,s*1.24,s*1.18,0,'#4a4f6e');
  for (const [bx,by] of [[-.62,-1.1],[.22,-1.1],[-.62,-.6],[.32,-.6]]) {g.strokeStyle='#2a2d44';g.lineWidth=1.5;g.strokeRect(s*bx,s*by,s*.4,s*.5)}
  g.strokeStyle='#1a1c2e';g.lineWidth=2;g.strokeRect(-s*.62,-s*1.1,s*1.24,s*1.18);
  rr(-s*.42,-s*.92,s*.84,s*1,0,'#0d0c1f');
  if (state==='open') {
    g.globalAlpha=.8;rr(-s*.42,-s*.92,s*.84,s*1,0,accent+'55');g.globalAlpha=1;
    shape([[-s*.42,-s*.92],[-s*.2,-s*.82],[-s*.2,s*.0],[-s*.42,s*.08]],'#7a4a26','#2a1a0c',1.5);
  } else {
    rr(-s*.42,-s*.92,s*.84,s*1,0,state==='locked'?'#4d3a2c':'#8a5a30');
    g.strokeStyle='#3a2513';g.lineWidth=1.5;
    for (const px of [-.14,.14]) {g.beginPath();g.moveTo(s*px,-s*.92);g.lineTo(s*px,s*.08);g.stroke()}
    for (const by of [-.7,-.2]) rr(-s*.42,s*by,s*.84,s*.09,0,'#3b3f52');
    oval(s*.24,-s*.38,s*.07,s*.07,'#1b1d2b');
    g.strokeStyle='#c9cbd8';g.lineWidth=1.5;g.beginPath();g.arc(s*.24,-s*.3,s*.07,0,Math.PI*2);g.stroke();
    if (state==='locked') {
      g.strokeStyle='#9aa0b8';g.lineWidth=2.5;g.beginPath();g.moveTo(-s*.45,-s*.75);g.lineTo(s*.45,-s*.05);g.moveTo(s*.45,-s*.75);g.lineTo(-s*.45,-s*.05);g.stroke();
      g.strokeStyle='#e8c35a';g.lineWidth=2;g.beginPath();g.arc(0,-s*.46,s*.1,Math.PI,0);g.stroke();
      rr(-s*.15,-s*.46,s*.3,s*.24,0,'#e8c35a');
    }
  }
  g.restore();
}
function drawStageMap(t=0) {
  const box = $('stageMap'), canvas = $('stageMapArt'), ratio = devicePixelRatio||1;
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  const L = mapLayout(w);
  $('stageMapSpace').style.height = Math.max(0,L.height-h)+'px';
  if (canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)) {
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
  }
  const target = mapTarget(), knight = knightPosition(L,target,t), at = corridorAt(L,knight.d);
  if (knight.walking && mapFollow) box.scrollTop = at.y-h*.55;
  const old = g;
  g = canvas.getContext('2d');
  g.setTransform(ratio,0,0,ratio,0,-box.scrollTop*ratio);
  g.clearRect(0,box.scrollTop,w,h);
  const s = L.size;
  // Flagstone floor, offset every other row like laid stone.
  g.strokeStyle = '#1d2040'; g.lineWidth = 1;
  const tile = L.gap/2, top = Math.floor(box.scrollTop/tile)*tile;
  for (let y=top;y<box.scrollTop+h+tile;y+=tile) {
    g.beginPath(); g.moveTo(0,y); g.lineTo(w,y);
    for (let x=(y/tile)%2 ? tile/2 : 0;x<w;x+=tile) {g.moveTo(x,y); g.lineTo(x,y+tile)}
    g.stroke();
  }
  // Corridors: a dark stone bed, a worn floor, and a dotted guide line. Square joints keep 90° corners.
  g.lineJoin = 'miter'; g.lineCap = 'square';
  for (const [width,color,dash] of [[s*.95,'#0b0a1acc',[]],[s*.62,'#2b2f4d',[]],[s*.1,'#c9b37a88',[s*.12,s*.3]]]) {
    g.beginPath();
    L.line.forEach((q,i)=>i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y));
    g.lineWidth = width; g.strokeStyle = color; g.setLineDash(dash); g.stroke();
  }
  g.setLineDash([]);
  for (const d of L.doors) {
    const locked = chapterLocked(d.c), accent = themes[d.c][4];
    drawDoor(d.x,d.y+s*.15,s*1.25,locked?'locked':(meta.chapters||0)>d.c?'open':'closed',accent);
    let done = 0;
    for (let k=1;k<=10;k++) if (stageResult(d.c*10+k)) done++;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    const tx = d.x+s*1, name = chapters[d.c][0], room = w-tx-6;
    // Shrink long chapter names to fit beside the door.
    let fontPx = Math.round(s*.42);
    g.font = '800 '+fontPx+'px system-ui';
    while (fontPx>8 && g.measureText(name).width>room) g.font = '800 '+(--fontPx)+'px system-ui';
    g.fillStyle = locked ? '#8d92ad' : '#fff1cb'; g.strokeStyle = '#0b0a1a'; g.lineWidth = 3;
    g.strokeText(name,tx,d.y-s*.55); g.fillText(name,tx,d.y-s*.55);
    g.font = '700 '+Math.round(s*.34)+'px system-ui';
    g.fillStyle = locked ? '#8d92ad' : accent;
    const sub = locked ? 'Locked' : done+'/10';
    g.strokeText(sub,tx,d.y-s*.05); g.fillText(sub,tx,d.y-s*.05);
  }
  for (let n=0;n<50;n++) {
    const q = L.nodes[n], c = Math.floor(n/10), boss = n%10===9, result = stageResult(n+1);
    const locked = chapterLocked(c), here = n===target, half = (boss?s*1.3:s)/2;
    g.globalAlpha = locked ? .45 : 1;
    if (here && !result) {g.globalAlpha = .3+.25*Math.sin(t/260); rr(q.x-half*1.6,q.y-half*1.6,half*3.2,half*3.2,0,themes[c][4]); g.globalAlpha = 1}
    const fill = result===2 ? '#ffd65a' : result ? '#e9b949' : boss ? '#3a2b55' : '#232846';
    const edge = result ? '#fff3c4' : here ? themes[c][4] : boss ? '#9d7bd8' : '#4b5280';
    rr(q.x-half,q.y-half,half*2,half*2,0,fill);
    g.strokeStyle = edge; g.lineWidth = 2.5; g.strokeRect(q.x-half,q.y-half,half*2,half*2);
    g.fillStyle = result ? '#3a2606' : boss ? '#e5c7ff' : '#aeb5dc';
    g.font = '800 '+Math.round(half*(result||boss?1.15:.95))+'px system-ui';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(result===2 ? '★' : result ? '✓' : boss ? '♛' : String(n+1), q.x, q.y+half*.06);
    g.globalAlpha = 1;
  }
  // Soft fade at the top and bottom edges into the panel colour, hinting there is more to scroll.
  for (const [y0,y1] of [[box.scrollTop,box.scrollTop+s],[box.scrollTop+h,box.scrollTop+h-s]]) {
    const fade = g.createLinearGradient(0,y0,0,y1);
    fade.addColorStop(0,'#12142a'); fade.addColorStop(1,'#12142a00');
    g.fillStyle = fade; g.fillRect(0,Math.min(y0,y1),w,s);
  }
  const size = s*1.6/50, hop = knight.walking ? Math.abs(Math.sin(t/WALK_MS*Math.PI*2))*s*.25 : 0;
  g.save();
  g.translate(at.x,at.y-s*.3-hop);
  g.scale(size*(at.dx<0?-1:1),size);
  hero(knight.walking ? t*2 : t);
  g.restore();
  g = old;
}
// Centre the knight when the menu opens; stop following once the player scrolls.
function scrollMapToKnight() {
  const box = $('stageMap');
  if (box.hidden || !box.clientWidth) return;
  const L = mapLayout(box.clientWidth), seen = meta.mapAt;
  const last = typeof seen==='number' ? seen : seen ? seen.chapter*10+seen.node : mapTarget();
  $('stageMapSpace').style.height = Math.max(0,L.height-box.clientHeight)+'px';
  box.scrollTop = L.nodes[Math.min(last,mapTarget())].y-box.clientHeight*.55;
  mapFollow = true;
}
for (const type of ['wheel','pointerdown','keydown']) $('stageMap').addEventListener(type,()=>{mapFollow = false},{passive:true});
// Tapping an unlocked chapter door picks that chapter for Play.
$('stageMap').addEventListener('click',event => {
  const box = $('stageMap'), rect = box.getBoundingClientRect(), L = mapLayout(box.clientWidth);
  const x = event.clientX-rect.left, y = event.clientY-rect.top+box.scrollTop;
  const door = L.doors.find(d=>Math.abs(x-d.x)<L.size*.8 && y<d.y+L.size*.4 && y>d.y-L.size*1.3);
  if (!door || chapterLocked(door.c)) return;
  meta.mode = 'campaign';
  meta.chapterStart = door.c*10+1;
  if (!(hasRun && !failed && journey.mode==='campaign')) mapWalk = null;
  save();
  updateMenu();
  scrollMapToKnight();
});
$('profile').onclick = collection;
$('heroPreview').onclick = heroes;
$('guideNav').onclick = () => {
  modal('Dungeon guide','Swipe up, down, left or right to dash until you hit a wall. Defeat every enemy before your moves run out.',[
    {name:'Return',action:closeModal}
  ]);
  const details = document.createElement('div');
  details.className = 'guideText';
  details.append($('guideContent').content.cloneNode(true));
  $('choices').prepend(details);
  $('modal').dataset.kind = 'guide';
};
$('menu').addEventListener('click',event => {
  if(event.target.closest('button')) audio(620,.065);
});
document.addEventListener('visibilitychange',() => {
  if(inMenu && !document.hidden) updateMenu();
});
