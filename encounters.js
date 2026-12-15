// Additional blessings are single unlocks per expedition unless a cap is given.
const powers = [
  ['chain','Lightning','Strike a second monster within two tiles.','⚡',2],
  ['frost','Frost touch','Surviving targets skip the next attack.','❄'],
  ['critical','Keen edge','Every third dash deals double damage.','✦'],
  ['poison','Venom','Hit targets lose 1 HP for two turns.','☠'],
  ['wind','Second wind','Survive one fatal hit with 1 heart.','♥'],
  ['guard','Stone skin','Gain a shield every 12 moves.','◆'],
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
}
function setupEncounter() {
  journey.wardUsed=false;
  if (rank('luck')) rerollsLeft++;
  if (heroIs('Jade')&&journey.clears>0&&journey.clears%2===0) hp=Math.min(maxHearts(),hp+1);
  for(const [i,e] of enemies.entries()) {
    if (i%3===1 && floor>=8) e.hp=e.maxHp+=Math.min(5,Math.floor(floor/8));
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
  }
}
function bladePower() {
  return 1+gear('power')+rank('blade')+(heroIs('Crimson')&&hp*2<=maxHearts()?2:0);
}
function beginTurn() {
  resolvingTurn=true;
  combo=0;
  moves++;
  if (moves===1) eventCount('first_move');
}
function onKill() {
  journey.kills=(journey.kills||0)+1;
  if (rank('leech')&&journey.kills%12===0&&hp>0) hp=Math.min(maxHearts(),hp+1);
  if (rank('loot')) creditRunGold(rank('loot'));
  if (rank('momentum')&&combo===2) limit+=2;
}
function strike(e) {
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
  if(rank('guard')&&moves%12===0) shield=true;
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