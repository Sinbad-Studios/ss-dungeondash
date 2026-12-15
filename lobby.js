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
