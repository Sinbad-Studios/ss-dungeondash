// Permanent equipment is normalized only in the seeded challenge.
const chapters = [
  ['Forgotten Crypt','Bone Regent','Cross'],
  ['Moss Ruins','Rootwarden','Vines'],
  ['Ember Vault','Cinder Giant','Embers'],
  ['Frozen Keep','Frostfang','Frost'],
  ['Amethyst Temple','Prism Queen','Prism']
];
const traits = {
  Knight:'Start each run with an extra heart.',
  Crimson:'Deal +2 damage at half health or below.',
  Jade:'Recover one heart after every two floors.',
  Royal:'Earn 20% more dungeon gold.'
};
let journey = {clears:0,kills:0};
const challenge = () => journey.mode==='daily';
const gear = id => challenge()?0:meta[id];
const chapterIndex = () => Math.floor((floor-1)/10)%chapters.length;
const heroIs = name => journey.hero===name;
const synergies = [
  ['blast','chain','Stormfire','Chain hits deal +2 damage.'],
  ['frost','critical','Shatter','Deal +3 damage to frozen enemies.'],
  ['guard','thorns','Mirror guard','Blocks trigger a second thorn hit.'],
  ['fortune','magnet','Treasure pull','Gold pouches give +5 gold.']
];
const linked = (a,b) => rank(a)>0 && rank(b)>0;
function eventCount(name) {
  meta.events ??= {};
  meta.events[name]=(meta.events[name]||0)+1;
}
function beginJourney(mode='campaign',start=1) {
  journey={mode,start,hero:mode==='daily'?'Knight':meta.skin,day:rewardDay(),kills:0,clears:0,bonus:'',usedLife:false};
  if (challenge()) journey.random=Number(journey.day.replaceAll('-',''));
  eventCount('start_'+mode);
}
function dailyRandom() {
  journey.random=(Math.imul(journey.random,1664525)+1013904223)>>>0;
  return journey.random/4294967296;
}
function journeyMap() {
  const unlocked=Math.min(4,meta.chapters||0);
  openHall('Expeditions',`
    <p>Start a chapter with fresh blessings. Defeat its guardian to unlock the next start.</p>
    <div class="chapterList">${chapters.map(([name,boss],i)=>`
      <button data-path="${i}" ${i>unlocked?'disabled':''}><i></i><span>${name}<small>${i*10+1}–${i*10+10} · ${boss}</small></span>${i>unlocked?'Locked':(meta.chapters||0)>i?'✓':'›'}</button>`).join('')}
      <button id="endlessPath"><i></i><span>Endless descent<small>Random realms · Best floor ${meta.best}</small></span>›</button>
      <button id="dailyPath"><i></i><span>Daily challenge<small>3 floors · Starter gear · ${meta.challengeDay===rewardDay()?'Reward collected':'+100 gold and 5 gems'}</small></span>›</button>
    </div>`);
  $('hall').querySelectorAll('[data-path]').forEach(b=>b.onclick=()=>requestRun('campaign',1+10*Number(b.dataset.path)));
  $('endlessPath').onclick=()=>requestRun('endless');
  $('dailyPath').onclick=()=>requestRun('daily');
}
function requestRun(mode='campaign',start=1) {
  if (!hasRun||failed) return newRun(mode,start);
  modal('Replace expedition?','Your current run on floor '+floor+' will end. Permanent progress stays.',[
    {name:'Start new expedition',action:()=>newRun(mode,start)},
    {name:'Cancel',action:closeModal}
  ]);
}
function creditMilestones() {
  const level=1+Math.floor(meta.xp/250);
  const gained=level-(meta.rewardLevel||1);
  const notices=[];
  if (gained>0) {
    const gems=2*(Math.floor(level/5)-Math.floor((meta.rewardLevel||1)/5));
    meta.rewardLevel=level;
    meta.coins+=gained*25;
    meta.gems+=gems;
    notices.push('Lv. '+level+' · +'+gained*25+' gold'+(gems?' · +'+gems+' gems':''));
  }
  journey.clears++;
  if (journey.clears===1) meta.qualifiedRuns=(meta.qualifiedRuns||0)+1;
  if (journey.mode==='campaign' && floor%10===0 && (meta.chapters||0)<floor/10) {
    meta.chapters=floor/10;
    meta.gems+=5;
    notices.push(chapters[chapterIndex()][0]+' cleared · +5 gems');
  }
  if (challenge() && floor===3 && meta.challengeDay!==journey.day) {
    meta.challengeDay=journey.day;
    meta.coins+=100;
    meta.gems+=5;
    notices.push('Daily victory · +100 gold · +5 gems');
  }
  journey.bonus=notices.join(' · ');
  eventCount('floor_'+floor+'_clear');
}
function finishJourney() {
  failed=true;
  won=false;
  runRewards.ended=true;
  save();
  openHall(challenge()?'Challenge cleared':'Campaign cleared',`
    <p>${journey.clears} floors · ${score.toLocaleString()} points · ${runRewards.gold} dungeon gold</p>
    <div class="rewardBox"><strong>${journey.bonus||'Expedition complete'}</strong></div>
    <button class="hallAction" id="backHome">Main menu</button>`,{mandatory:true});
  $('backHome').onclick=showMenu;
}

// The profile and checkpoint are committed together. Incomplete dashes roll back.
function save() {
  if (restoring || anim || victoryDelay || resolvingTurn) return;
  try {
    let active=null;
    if (!testMode && hasRun && !runRewards.ended) {
      active={version:1,journey,runRewards,seed,layout:{...layout,blocks:[...layout.blocks],mud:[...(layout.mud||[])],
        crateKeys:[...(layout.crateKeys||[])],reach:[...(layout.reach||[])]},
        floor,hp,shield,score,base,combo,moves,limit,build,initial,earned,won,failed,lostHeart,
        p,enemies,items,crates:[...crates],rerollsLeft,
        offer:blessingDraft?.offer.map(u=>u.id),selected:blessingDraft?.selected?.id};
    }
    localStorage.setItem(SAVE,JSON.stringify({...meta,active}));
  } catch {
    if (!$('storageWarning')) {
      const note=document.createElement('div');
      note.id='storageWarning';
      note.textContent='Storage unavailable. Progress may be lost on reload.';
      $('game').append(note);
    }
  }
}
let restoring=false,resolvingTurn=false;
function bootJourney() {
  const snapshot=meta.active;
  delete meta.active;
  meta.qualifiedRuns ??= meta.runs;
  meta.rewardLevel ??= 1+Math.floor(meta.xp/250);
  if (!testMode && snapshot?.version===1) {
    try {
      restoring=true;
      const a=snapshot;
      if (!a.layout || !a.journey || !Array.isArray(a.enemies) || !a.p || !a.runRewards) throw Error('Incomplete checkpoint');
      journey=a.journey;
      runRewards=a.runRewards;
      layout=a.layout;
      for(const field of ['blocks','mud','crateKeys','reach']) layout[field]=new Set(layout[field]);
      floor=a.floor;
      seed=a.seed;
      hp=a.hp;
      build=a.build;
      load(false);
      ({shield,score,base,combo,moves,limit,initial,earned,won,lostHeart,p,enemies,items,rerollsLeft}=a);
      crates=new Map(a.crates);
      summon=0;
      hasRun=true;
      claimed=won;
      warn();
      restoring=false;
      hud();
      if (won||a.failed) {
        resumeJourney();
        if (a.failed) return endRun(hp?'You ran out of moves.':'You lost all hearts.');
        const choices=[...upgrades,{id:'heal',name:'Healing light'}];
        const offer=a.offer?.map(id=>choices.find(u=>u.id===id));
        if (offer?.length===3 && offer.every(Boolean)) blessingDraft={offer,selected:offer.find(u=>u.id===a.selected)||null};
        return nextFloor();
      }
      showMenu();
      return;
    } catch (error) {
      console.warn('Unable to recover expedition',error);
      restoring=false;
      hasRun=false;
      journey={};
      runRewards=freshRunRewards();
      floor=1;build={};hp=3;
    }
  }
  load(true);
  showMenu();
}
function resumeJourney() {
  inMenu=false;
  $('menu').hidden=true;
  $('playScreen').hidden=false;
  hud();
}
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden||inMenu||won||failed||!$('panel').hidden) return;
  if (anim||victoryDelay) journey.pauseAfterTurn=true;
  else settingsMenu();
});