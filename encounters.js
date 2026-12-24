// Additional blessings are single unlocks per expedition unless a cap is given.
const powers = [
  ['chain','Lightning','Strike a second monster within two tiles.','⚡',2],
  ['frost','Frost touch','Surviving targets skip the next attack.','❄'],
  ['critical','Keen edge','Every third dash deals double damage.','✦'],
  ['poison','Venom','Hit targets lose 1 HP for two turns.','☠'],
  ['wind','Second wind','Survive one fatal hit with 1 heart.','♥'],
  ['guard','Stone skin','Gain a shield every 20 moves (hold up to 3).','◆'],
  ['thorns','Thorns','Blocking a hit damages the nearest enemy.','✹',2],
  ['leech','Life drain','Recover a heart every 12 kills.','♨'],
  ['vigor','Vitality','Gain a heart and +1 maximum HP.','❤',2],
  ['time','Timekeeper','Start each floor with 5 extra moves.','◷',3],
  ['magnet','Magnet','Collect pickups one tile away.','∪'],
  ['loot','Bounty','Gain 1 gold per rank per monster defeated.','✪',2],
  ['luck','Lucky star','Gain a free reroll every floor.','★'],
  ['momentum','Momentum','Gain 2 moves on your second kill in a dash.','➤'],
  ['ward','Warding','Ignore the first spike hit on each floor.','✧']
];
for (const [id,name,desc,symbol,cap=1] of powers) upgrades.push({id,name,desc,symbol,cap});
function blessingArt(id) {
  const power=upgrades.find(u=>u.id===id);
  return power?.symbol ? '<i class="powerGlyph" aria-hidden="true">'+power.symbol+'</i>' : '<i aria-hidden="true"></i>';
}
function activeLinks() {
  return synergies.filter(([a,b])=>linked(a,b)).map(([, ,name,desc])=>'<p class="blessingInfo"><strong>★ '+name+'</strong>'+desc+'</p>').join('');
}
// Titans (type 5) fill a 2x2 square from their x,y corner. They block dashes like a wall:
// dashing into one stops you beside it and strikes it once.
const TITAN = 5;
const isTitan = e => e.type===TITAN;
const enemyCells = e => isTitan(e) ? [[0,0],[1,0],[0,1],[1,1]].map(([a,b])=>key(e.x+a,e.y+b)) : [key(e.x,e.y)];
const titanHp = () => 8+Math.floor(floor/5);
const titanAt = (x,y) => enemies.find(e=>isTitan(e)&&x>=e.x&&x<e.x+2&&y>=e.y&&y<e.y+2);
// Shield skeletons (type 6) stand like a wall while their shield is up: a dash stops beside
// one and the hit breaks the shield. After that they are ordinary skeletons.
// Spectres (type 7) never block a dash. They are solid only on every third dash of the
// floor; on other dashes every hit and effect passes through them, and so do you.
const GUARD = 6, SPECTRE = 7;
const spectreSolid = n => n%3===0;
// The dash being resolved, or between turns the dash about to be made.
const dashNumber = () => resolvingTurn ? moves : moves+1;
const phased = e => e.type===SPECTRE && !e.dead && !spectreSolid(dashNumber());
const wallAt = (x,y) => titanAt(x,y) || enemies.find(e=>e.guard&&e.x===x&&e.y===y);
// The board a dash slides over: walls, crates, Titans and raised shields all stop it.
function dashBoard() {
  const crateKeys=new Set(crates.keys());
  for (const e of enemies) if (isTitan(e)||e.guard) enemyCells(e).forEach(k=>crateKeys.add(k));
  return {...layout,crateKeys,gatesOpen};
}
// Called before any damage lands. Returns true when the hit is absorbed.
function shrugOff(e) {
  const [x,y]=center(e.x,e.y);
  if (e.guard) {
    e.guard=false;
    burst(x,y,'#b8cde0',26);
    burst(x,y,'#ffffff',8);
    labels.push({x,y,text:'SHIELD BROKEN',life:.8,color:'#c9dcf0'});
    shake=Math.max(shake,6);
    audio(620,.12,'square');
    audio(180,.25,'square');
    vibrate(12);
    return true;
  }
  if (phased(e)) {
    burst(x,y,'#bfe6ff',6);
    labels.push({x,y,text:'PHASED',life:.6,color:'#bfe6ff'});
    audio(1200,.18,'sine');
    return true;
  }
  return false;
}
// Only ordinary skeletons take up shields, and only where every crate and shield state
// keeps the floor clearable and each raised shield can be reached by a dash.
function placeGuards() {
  if (floor<4 || journey.tutorial) return;
  const r=rng((seed^0x2c1b3c6d)>>>0), L=layout;
  if (r()>=.6) return;
  const lead=floor%5===0 ? L.es[0] : null;
  let guards=new Set();
  for (const e of L.es) {
    if (guards.size>=(floor<12?1:2)) break;
    if (e===lead || e.type!==1 || r()>=.5) continue;
    const next=new Set([...guards,key(e.x,e.y)]);
    if (guardsFair(L,next)) {guards=next;e.type=GUARD}
  }
}
function guardsFair(L,guards) {
  const titan=L.es.find(isTitan), body=new Set(titan?enemyCells(titan):[]);
  const blocks=new Set([...L.blocks,...body]), keys=[...(L.crateKeys||[]),...guards];
  let test;
  for (let mask=0;mask<1<<keys.length;mask++) {
    const shut=new Set(keys.filter((_,i)=>mask&1<<i));
    test={...L,blocks,crateKeys:shut,es:L.es.filter(e=>!isTitan(e)&&!shut.has(key(e.x,e.y)))};
    if (!solvable(test)) return false;
    for (const k of guards) if (shut.has(k) && !titanHittable(test,new Set([k]))) return false;
    if (titan && !titanHittable(test,body)) return false;
  }
  // The last mask has every crate and shield up: the safest set of tiles to move onto.
  L.reach=test.reach;
  return true;
}
// Spectres replace a few goblins and slimes. They never block, so the layout stays fair.
function placeSpectres() {
  if (floor<7 || journey.tutorial) return;
  const r=rng((seed^0x7f4a7c15)>>>0);
  const lead=floor%5===0 ? layout.es[0] : null;
  let n=0;
  for (const e of layout.es) {
    if (n>=3) break;
    if (e!==lead && (e.type===0||e.type===2) && r()<.15) {e.type=SPECTRE;n++}
  }
}
// The plain skeleton's chipped iron sword, raised beside it so its outline differs from the shield skeleton.
function drawSkeletonSword() {
  g.save();
  g.translate(18,10);
  g.rotate(.32);
  shape([[-3.5,-6],[-4,-34],[0,-41],[4,-34],[3.5,-6]],'#a9b2bb','#242b39',2);
  shape([[0,-38],[3,-33],[2.6,-7],[0,-7]],'#d7dde2',null);
  shape([[-4,-24],[-1.5,-21],[-4,-18]],'#242b39',null);
  armor(-9,-7,18,4,2,'#8a6a3f');
  armor(-2.5,-3,5,10,2,'#e2d0ad');
  oval(0,8,3,3,'#e2d0ad','#242b39');
  g.restore();
  oval(15,9,4.5,4,'#f0e2c5','#302d3d');
}
// A steel heater shield held in front of a skeleton, in the 60-unit monster space.
function drawTowerShield() {
  shape([[-19,-3],[19,-3],[19,12],[0,25],[-19,12]],'#56708c','#1c2433',3);
  shape([[-15,0],[15,0],[15,10],[0,21],[-15,10]],'#7f9cb8',null);
  rr(-2,0,4,20,1,'#c9d7e4');
  rr(-15,6,30,3,1,'#c9d7e4');
  oval(0,7,4.5,4.5,'#e6edf5','#1c2433');
  for (const [x,y] of [[-15,0],[15,0],[-15,10],[15,10]]) oval(x,y,1.6,1.6,'#e6edf5');
}
// A wisp that is faint while out of phase. Pips count toward its solid dash.
function drawSpectre(e,t) {
  const solid=!phased(e), a0=g.globalAlpha, lit=dashNumber()%3||3;
  const sway=Math.sin(t/300+e.y)*3;
  g.save();
  g.translate(0,-4+Math.sin(t/260+e.x)*2);
  g.globalAlpha=a0*(solid?1:.36+.08*Math.sin(t/120+e.x));
  if (solid && !e.dead) {g.save();g.globalCompositeOperation='lighter';oval(0,-2,27,29,'#8fd8ff26');g.restore()}
  shape([[-21,-2],[-12,-8],[-11,2]],'#c6e3fb','#3a4f6e',2);
  shape([[21,-2],[12,-8],[11,2]],'#c6e3fb','#3a4f6e',2);
  g.beginPath();
  g.moveTo(-15,6);
  g.bezierCurveTo(-17,-28,17,-28,15,6);
  g.quadraticCurveTo(14+sway,22,8,16);
  g.quadraticCurveTo(4,27,0,18);
  g.quadraticCurveTo(-4,27,-8,16);
  g.quadraticCurveTo(-14+sway,22,-15,6);
  g.closePath();
  g.fillStyle='#dcefff';
  g.fill();
  g.strokeStyle='#3a4f6e';
  g.lineWidth=2.5;
  g.stroke();
  oval(-6,-8,4,5.5,'#1d2840');
  oval(6,-8,4,5.5,'#1d2840');
  if (solid && !e.dead) {oval(-6,-8,1.8,2.4,'#7fe0ff');oval(6,-8,1.8,2.4,'#7fe0ff')}
  oval(0,3,3,4,'#1d2840');
  g.restore();
  if (e.dead) return;
  for (let i=0;i<3;i++) oval(-8+i*8,28,2.6,2.6,i<lit?'#9fe6ff':'#1d2b3c','#0c1622');
  if (e.maxHp>1) {rr(-21,-33,42,6,3,'#252332');rr(-20,-32,40*e.hp/e.maxHp,4,2,'#f4b65e')}
}
// The 12 tiles around a Titan's body, hit by its slam.
function titanRing(e) {
  const ring=[];
  for (let x=e.x-1;x<=e.x+2;x++) for (let y=e.y-1;y<=e.y+2;y++)
    if (x<e.x||x>e.x+1||y<e.y||y>e.y+1) ring.push({x,y});
  return ring;
}
// Uses its own random stream, so fixed chapter layouts keep their walls and other monsters.
// In crowded rooms the Titan takes the place of ordinary monsters standing on its square.
function placeTitan() {
  if (floor<6 || floor%10===0 || journey.tutorial) return;
  const r=rng((seed^0x5bd1e995)>>>0);
  if (floor%10!==5 && r()>=.3) return;
  const L=layout;
  const taken=new Set([key(L.start.x,L.start.y),...L.blocks,...(L.mud||[]),...(L.crateKeys||[]),
    ...[...L.items,...(L.spikes||[]),...(L.portals||[]),...(L.gates||[]),...(L.buttons||[])].map(o=>key(o.x,o.y))]);
  const spots=[];
  for (let x=0;x<L.w-1;x++) for (let y=0;y<L.h-1;y++) {
    const cells=enemyCells({type:TITAN,x,y});
    if (cells.every(k=>!taken.has(k))) spots.push({x,y,cells});
  }
  for (let i=spots.length-1;i>0;i--) {const j=Math.floor(r()*(i+1));[spots[i],spots[j]]=[spots[j],spots[i]]}
  for (const spot of spots) {
    const body=new Set(spot.cells);
    const walled={...L,blocks:new Set([...L.blocks,...body]),es:L.es.filter(e=>!body.has(key(e.x,e.y)))};
    if (!allCrateStatesReachable(walled) || !titanHittable(walled,body)) continue;
    L.reach=walled.reach;
    L.es=[...walled.es,{x:spot.x,y:spot.y,type:TITAN}];
    return;
  }
}
// Some reachable dash must end against the Titan's body (not stopped early by mud).
function titanHittable(L,cells) {
  const sk=s=>key(s.x,s.y)+(s.open?'+':'');
  const stops=[{...L.start,open:!!L.gatesOpen}],seen=new Set([sk(stops[0])]);
  for (const s of stops) for (const [dx,dy] of dirs) {
    const path=slide({...L,gatesOpen:s.open},s.x,s.y,dx,dy),end=path.at(-1)||s;
    if (!(path.length&&L.mud?.has(key(end.x,end.y))) && cells.has(key(end.x+dx,end.y+dy))) return true;
    const next={x:end.x,y:end.y,open:path.open};
    if (path.length && !seen.has(sk(next))) {seen.add(sk(next));stops.push(next)}
  }
  return false;
}
// One gate (portcullis tile) and one button (floor plate) per floor. Passing the button flips the gate.
// Gates start shut and always guard something, so the button has to be used.
// Uses its own random stream, so fixed chapter layouts keep everything else.
function placeGates() {
  if (floor<4 || floor%10===0 || journey.tutorial) return;
  const r=rng((seed^0x1b873593)>>>0);
  if (r()>=.35) return;
  const L=layout;
  const taken=new Set([key(L.start.x,L.start.y),...L.blocks,...(L.mud||[]),...(L.crateKeys||[]),
    ...[...L.es,...L.items,...(L.spikes||[]),...(L.portals||[])].map(o=>key(o.x,o.y))]);
  const open=[...(L.reach||[])].filter(k=>!taken.has(k)).map(k=>{const [x,y]=k.split(',').map(Number);return {x,y}});
  if (open.length<3) return;
  const pick=()=>open[Math.floor(r()*open.length)];
  for (let tries=0;tries<80;tries++) {
    const gates=[pick()], buttons=[pick()];
    if (gates[0].x===buttons[0].x && gates[0].y===buttons[0].y) continue;
    const trial={...L,gates,buttons,gatesOpen:false};
    // The gates must matter: kept shut for good, the floor could not be finished.
    if (solvable({...trial,buttons:[]})) continue;
    if (!allCrateStatesReachable(trial)) continue;
    L.gates=gates;
    L.buttons=buttons;
    L.reach=trial.reach;
    return;
  }
}
function pressButton() {
  gatesOpen=!gatesOpen;
  for (const q of layout.gates||[]) {const [x,y]=center(q.x,q.y);burst(x,y,gatesOpen?'#9fe3ff':'#c9cbd8',12)}
  for (const q of layout.buttons||[]) if (q.x===p.x&&q.y===p.y) {const [x,y]=center(q.x,q.y);labels.push({x,y,text:gatesOpen?'GATE OPEN':'GATE SHUT',life:.8,color:'#ffd27a'})}
  shake=Math.max(shake,4);
  audio(gatesOpen?660:240,.18,'square');
  audio(gatesOpen?990:180,.22,'triangle');
}
// Portcullis: bars down when shut, raised into the lintel when open. Buttons glow while gates are open.
function drawGates(t) {
  for (const q of layout.gates||[]) {
    const [x,y]=center(q.x,q.y),z=S*.46;
    rr(x-z,y-z,z*2,S*.14,0,'#4a4f6e');
    g.strokeStyle='#1a1c2e';g.lineWidth=2;g.strokeRect(x-z,y-z,z*2,S*.14);
    for (const side of [-1,1]) rr(x+side*z-(side>0?S*.1:0),y-z,S*.1,z*2,0,'#3b3f5a');
    const drop=gatesOpen?S*.2:z*2-S*.08;
    g.strokeStyle='#9aa0b8';g.lineWidth=Math.max(2,S*.05);
    for (let i=1;i<5;i++) {const bx=x-z+i*z*2/5;g.beginPath();g.moveTo(bx,y-z+S*.12);g.lineTo(bx,y-z+S*.12+drop);g.stroke()}
    if (!gatesOpen) for (const f of [.35,.7]) {g.beginPath();g.moveTo(x-z+S*.1,y-z+z*2*f);g.lineTo(x+z-S*.1,y-z+z*2*f);g.stroke()}
    if (!gatesOpen) {g.fillStyle='#9aa0b8';for (let i=1;i<5;i++) shape([[x-z+i*z*2/5-S*.04,y+z-S*.1],[x-z+i*z*2/5+S*.04,y+z-S*.1],[x-z+i*z*2/5,y+z-S*.02]],'#9aa0b8',null)}
  }
  for (const q of layout.buttons||[]) {
    const [x,y]=center(q.x,q.y),z=S*.3;
    rr(x-z-2,y-z+3,z*2+4,z*2,3,'#0a0f1a77');
    rr(x-z,y-z,z*2,z*2,3,'#5b6079');
    rr(x-z*.7,y-z*.7+(gatesOpen?2:0),z*1.4,z*1.4,2,gatesOpen?'#8fe3ff':'#ffb84d');
    g.save();
    g.globalAlpha=.35+.25*Math.sin(t/300);
    g.globalCompositeOperation='lighter';
    oval(x,y,z*1.1,z*1.1,gatesOpen?'#8fe3ff55':'#ffb84d55');
    g.restore();
    g.strokeStyle='#2a2d44';g.lineWidth=2;g.strokeRect(x-z*.7,y-z*.7+(gatesOpen?2:0),z*1.4,z*1.4);
  }
}
// A moss-covered stone golem, drawn in the same 60-unit space as other monsters (scaled 2x).
function drawTitan(e,t) {
  const slam=!e.dead&&!e.frozen&&threats.some(a=>a.e===e);
  const breathe=e.dead?0:Math.sin(t/420)*.8;
  if (!e.dead) oval(0,24,27,6,'#10172399');
  g.translate(0,breathe);
  armor(-17,12,13,13,4,'#6f6a62');
  armor(4,12,13,13,4,'#6f6a62');
  armor(-29,-9,12,24,6,'#857f74');
  armor(17,-9,12,24,6,'#857f74');
  oval(-23,17,7,5,'#9a9387','#202332');
  oval(23,17,7,5,'#9a9387','#202332');
  shape([[-19,-20],[-8,-27],[9,-27],[20,-19],[22,8],[14,17],[-14,17],[-22,8]],'#a29b8d');
  shape([[-19,-20],[-8,-27],[9,-27],[20,-19],[12,-21],[-2,-18],[-12,-22]],'#6fa05a',null);
  oval(-22,-13,6,4,'#6fa05a');
  oval(23,-11,5,3,'#6fa05a');
  g.strokeStyle='#5d574e';g.lineWidth=2;g.beginPath();
  g.moveTo(-12,0);g.lineTo(-6,6);g.lineTo(-9,12);g.moveTo(11,-4);g.lineTo(6,3);g.stroke();
  rr(-13,-14,26,9,4,'#3a3630');
  const eye=slam?'#ff6a4d':'#ffc96b';
  if (e.dead) for (const x of [-6,6]) {g.save();g.translate(x,-10);g.rotate(Math.PI/4);rr(-4,-1.2,8,2.4,1,'#ffe8b0');g.rotate(Math.PI/2);rr(-4,-1.2,8,2.4,1,'#ffe8b0');g.restore()}
  else {oval(-6,-10,3.2,2.6,eye);oval(6,-10,3.2,2.6,eye);if(slam){g.save();g.globalCompositeOperation='lighter';oval(0,-10,15,7,'#ff6a4d33');g.restore()}}
  if (!e.dead) {rr(-21,-35,42,6,3,'#252332');rr(-20,-34,40*e.hp/e.maxHp,4,2,'#f4b65e')}
}
function setupLayout() {
  if (journey.mode==='campaign') layout.theme=chapterIndex();
  if (challenge()) layout.theme=(floor+Number(journey.day.slice(-2)))%5;
  if (!testMode && journey.mode==='campaign' && floor===1 && !meta.taught && meta.clears===0) {
    // Each enemy lies on the perimeter so a new player can practice simple turns.
    layout={w:7,h:9,theme:0,start:{x:0,y:8},blocks:new Set(['2,2','4,2','2,5','4,5']),
      mud:new Set(),crates:[],crateKeys:new Set(),items:[{x:6,y:4,type:'gold'}],spikes:[],
      es:[{x:3,y:8,type:0},{x:6,y:1,type:1},{x:2,y:0,type:2}]};
    solvable(layout);
    journey.tutorial=true;
  } else journey.tutorial=false;
  if (floor%10===0) layout.es=layout.es.slice(0,5+chapterIndex());
  // Gates go first so the Titan and shield guards are checked against them.
  placeGates();
  placeTitan();
  placeGuards();
  placeSpectres();
}
function setupEncounter() {
  journey.wardUsed=false;
  if (rank('luck')) rerollsLeft++;
  if (heroIs('Jade')&&journey.clears>0&&journey.clears%2===0) hp=Math.min(maxHearts(),hp+1);
  for(const [i,e] of enemies.entries()) {
    if (i%3===1 && floor>=8 && !isTitan(e) && e.type!==SPECTRE) e.hp=e.maxHp+=Math.min(5,Math.floor(floor/8));
    // A spectre can only be hit on one dash in three; a shield costs one extra dash.
    if (e.type===SPECTRE) limit+=3;
    if (e.guard) limit+=2;
    // Each hit needs a dash in and usually one back out, so give two moves per Titan HP.
    if (isTitan(e)) {e.hp=e.maxHp=titanHp();limit+=2*e.hp}
  }
  if (floor%10===0) {
    const guardian=enemies[0];
    guardian.boss=true;
    guardian.type=[1,0,2,1,4][chapterIndex()];
    guardian.charge=0;
    guardian.hp=guardian.maxHp=9+Math.floor(floor/10)*3;
    limit+=25;
  }
}
function bossThreats() {
  const e=enemies.find(m=>m.boss);
  if(!e || e.frozen) return;
  const phase=moves%3;
  for(let x=0;x<W;x++) for(let y=0;y<H;y++) {
    if(!valid(x,y)||(x===e.x&&y===e.y)) continue;
    const dx=Math.abs(x-e.x),dy=Math.abs(y-e.y);
    const pattern=[
      phase===2 ? !dx||!dy : dx+dy===1,
      (x+moves)%4===0,
      dx+dy===phase+1,
      (y+moves)%4===0,
      phase===2 ? dx===dy : (x+y+moves)%5===0
    ];
    if(pattern[chapterIndex()]) threats.push({x,y,e});
  }
}
function enemyBadge(e) {
  if(e.boss) {
    shape([[-21,-27],[-24,-43],[-9,-35],[0,-49],[9,-35],[24,-43],[21,-27]],'#ffcf57');
    oval(0,-35,4,4,theme[4]);
  }
  if(e.frozen||e.poison) oval(0,0,27,27,e.frozen?'#8ceaff55':'#80e35533',e.frozen?'#89faff':'#adf26b');
}
function updateJourneyHud() {
  const boss=enemies.find(e=>e.boss);
  const banner=$('encounter');
  banner.hidden=!boss;
  if(boss) {
    const [,name,pattern]=chapters[chapterIndex()];
    banner.textContent=name+' · '+boss.hp+'/'+boss.maxHp+' HP · '+pattern;
    banner.style.setProperty('--life',100*boss.hp/boss.maxHp+'%');
  }
  if (challenge()) $('info').textContent='Daily · '+floor+'/3';
  if(journey.tutorial && !won) {
    $('hint').hidden=false;
    $('hint').textContent=moves===0?'Swipe right through the goblin →':moves===1 && p.x===6?'Swipe up for gold and a hit ↑':'Dash through monsters. Avoid red landing tiles.';
  } else if(boss && !moves) {
    $('hint').hidden=false;
    $('hint').textContent='Avoid landing on red tiles. Hit the crowned guardian.';
  } else if(layout.gates?.length && !moves) {
    $('hint').hidden=false;
    $('hint').textContent='Dash over the glowing button to open or shut the gate.';
  } else if(enemies.some(isTitan) && !moves) {
    $('hint').hidden=false;
    $('hint').textContent='Dash into the Titan to hit it. Its slam hits every tile around it.';
  } else if(enemies.some(e=>e.guard) && !moves) {
    $('hint').hidden=false;
    $('hint').textContent='Shielded skeletons stop you like a wall. Dash into one to break its shield.';
  } else if(enemies.some(e=>e.type===SPECTRE) && !moves) {
    $('hint').hidden=false;
    $('hint').textContent='Spectres are solid only on every 3rd dash. When all 3 pips glow, strike.';
  }
}
function bladePower() {
  return 1+gear('power')+rank('blade')+(heroIs('Crimson')&&hp*2<=maxHearts()?2:0);
}
function beginTurn() {
  resolvingTurn=true;
  combo=0;
  moves++;
  // Stone skin counts moves for the whole run, not per floor.
  if (rank('guard')) journey.guardMoves=(journey.guardMoves||0)+1;
  if (moves===1) eventCount('first_move');
}
function onKill() {
  journey.kills=(journey.kills||0)+1;
  if (rank('leech')&&journey.kills%12===0&&hp>0) hp=Math.min(maxHearts(),hp+1);
  if (rank('loot')) creditRunGold(rank('loot'));
  if (rank('momentum')&&combo===2) limit+=2;
}
function strike(e) {
  if (phased(e)) return shrugOff(e);
  const extra=linked('critical','frost')&&e.frozen?3:0;
  damage(e,bladePower()*(rank('critical')&&moves%3===0?2:1)+extra);
  if (e.hp>0) {
    if (rank('frost')) e.frozen=2;
    if (rank('poison')) e.poison=2;
  }
  if (rank('chain')) {
    const target=enemies.find(other=>other!==e&&Math.abs(e.x-other.x)+Math.abs(e.y-other.y)<=2);
    if (target) damage(target,rank('chain')+(rank('blast')?2:0));
  }
}
function turnEffects() {
  for(const e of [...enemies]) {
    if(e.frozen) e.frozen--;
    if(e.poison) {e.poison--;damage(e,1)}
  }
  // A floor-clearing dash skips this, so the shield arrives at the end of the next turn.
  if(rank('guard')&&journey.guardMoves>=20) {journey.guardMoves-=20;addShield();}
}
function reflectHit() {
  if(!rank('thorns'))return;
  const dist=e=>Math.abs(e.x-p.x)+Math.abs(e.y-p.y);
  for(let i=0;i<(rank('guard')?2:1)&&enemies.length;i++) damage([...enemies].sort((a,b)=>dist(a)-dist(b))[0],rank('thorns'));
}
function spikeHit() {
  if(rank('ward')&&!journey.wardUsed) {
    journey.wardUsed=true;
    showDashMessage('Spike blocked');
  } else hurt(p.x,p.y);
}