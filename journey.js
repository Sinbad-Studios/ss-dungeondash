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
// Chapter floors always use these seeds, so each floor has the same layout every run.
// Swap a seed to change one floor. Endless floors stay random.
const chapterSeeds = [
  3249345829, 3075771496, 2891659498, 4191306703, 1845962488, 2385283999, 640410019, 991555865, 12055937, 3732189484,  // Forgotten Crypt
  1633248752, 2152081587, 307489220, 1706197, 876581572, 665337768, 9205230, 905288257, 2365531398, 2962344653,  // Moss Ruins
  2815879010, 351004825, 1286362869, 13070806, 4288526431, 2878061627, 3574825667, 2244696195, 3359134944, 1764831994,  // Ember Vault
  1073071417, 72718783, 3745463046, 805897778, 1856469644, 2163692953, 865749396, 4232751003, 214044054, 3630016574,  // Frozen Keep
  517306579, 1005974826, 345858375, 4057535077, 2723113952, 2210321366, 3328599799, 4167651725, 1973379550, 3947420515  // Amethyst Temple
];
const modes = {campaign:'Chapters',endless:'Endless',daily:'Daily'};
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
// Best clear of a chapter floor: 0 none, 1 cleared, 2 flawless.
// Chapters beaten before stages were tracked count as cleared.
function stageResult(n) {
  return meta.stages?.[n] || (n<=(meta.chapters||0)*10 ? 1 : 0);
}
function stageNodes(i,locked) {
  const here=hasRun&&!failed&&journey.mode==='campaign'?floor:0;
  let nodes='';
  for (let n=i*10+1;n<=i*10+10;n++) {
    const result=locked?0:stageResult(n);
    const state=n===here?'current':result===2?'flawless':result?'cleared':'open';
    const mark=n===here?'⚔':result===2?'★':result?'✓':n%10===0?'♛':n%10;
    const label='Floor '+n+(n%10===0?', guardian':'')+': '+(n===here?'current run':result===2?'cleared flawless':result?'cleared':locked?'locked':'not cleared');
    nodes+=`<li class="stage ${state}${n%10===0?' guardian':''}" title="${label}" aria-label="${label}">${mark}</li>`;
  }
  return nodes;
}
function journeyMap() {
  const unlocked=Math.min(4,meta.chapters||0);
  openHall('Dungeon map',`
    <p>Start a chapter with fresh blessings. Defeat its guardian to unlock the next start.</p>
    <div class="chapterList">${chapters.map(([name,boss],i)=>{
      const locked=i>unlocked;
      let done=0;
      for (let n=i*10+1;n<=i*10+10;n++) if (!locked && stageResult(n)) done++;
      return `<section class="chapterMap${locked?' locked':''}">
        <button data-path="${i}" ${locked?'disabled':''}><i></i><span>${name}<small>Floors ${i*10+1}–${i*10+10} · ${boss}</small></span>${locked?'Locked':done+'/10 ›'}</button>
        <ol class="stageTrack" aria-label="${name} stages">${stageNodes(i,locked)}</ol>
      </section>`;
    }).join('')}
      <button id="endlessPath"><i></i><span>Endless descent<small>Random realms · Best floor ${meta.best}</small></span>›</button>
      <button id="dailyPath"><i></i><span>Daily challenge<small>3 floors · Starter gear · ${meta.challengeDay===rewardDay()?'Reward collected':'+100 gold and 5 gems'}</small></span>›</button>
    </div>`);
  $('hall').querySelectorAll('[data-path]').forEach(b=>b.onclick=()=>pickMode('campaign',1+10*Number(b.dataset.path)));
  $('endlessPath').onclick=()=>pickMode('endless');
  $('dailyPath').onclick=()=>pickMode('daily');
}
// Remembers the choice so Play on the main screen starts the same mode next time.
function pickMode(mode,start=1) {
  meta.mode=mode;
  if (mode==='campaign') meta.chapterStart=start;
  save();
  requestRun(mode,start);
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
  // Chapter stages remember their best clear: 1 = cleared, 2 = flawless.
  if (journey.mode==='campaign') {
    meta.stages ??= {};
    meta.stages[floor]=Math.max(meta.stages[floor]||0,lostHeart?1:2);
  }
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
        floor,hp,shield,gatesOpen,score,base,combo,moves,limit,build,initial,earned,won,failed,lostHeart,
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
      ({shield,gatesOpen,score,base,combo,moves,limit,initial,earned,won,lostHeart,p,enemies,items,rerollsLeft}=a);
      gatesOpen=!!gatesOpen;
      shield=Math.min(maxShields,Number(shield)||0);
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