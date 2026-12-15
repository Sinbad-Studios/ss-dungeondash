$('build').onclick = () => {
  if (anim || victoryDelay) return;
  const active = upgrades.filter(u => rank(u.id));
  openHall('This run', `
    <dl class="recordsList">
      <div><dt>Blade damage</dt><dd>${1+meta.power+rank('blade')}</dd></div>
      <div><dt>Shield</dt><dd>${shield?'Ready':'None'}</dd></div>
      <div><dt>Monsters defeated</dt><dd>${initial-enemies.length} / ${initial}</dd></div>
      <div><dt>Blessing rerolls</dt><dd>${rerollsLeft}</dd></div>
    </dl>
    <h3>Active blessings</h3>
    ${active.length ? active.map(u => `<p class="blessingInfo"><strong>${u.name} · Lv. ${rank(u.id)}</strong>${u.desc}</p>`).join('') : '<p>Clear a floor to choose a blessing.</p>'}
    <button class="hallAction" id="returnToFloor">Back to floor</button>`);
  $('returnToFloor').onclick = closeModal;
};

const arena = document.querySelector('#playScreen .arena');
const roomTiles = document.createElement('canvas');
let landedAt = -Infinity, swipe, messageTimeout;

// Paint static details once per room, using a separate random stream from gameplay.
function prepareRoom() {
  swipe = null;
  landedAt = -Infinity;
  roomTiles.width = c.width;
  roomTiles.height = c.height;
  const old = g;
  g = roomTiles.getContext('2d');
  const random = rng(seed ^ 0xbac4);
  try {
    rr(2,2,c.width-4,c.height-4,8,'#574e52');
    rr(5,5,c.width-10,c.height-10,6,'#121424');
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      g.save();
      g.translate(ox+x*S,oy+y*S);
      g.scale(S/60,S/60);
      const wall = layout.blocks.has(key(x,y));
      rr(1,1,58,58,5,theme[(x+y)%2+1]);
      rr(2,2,56,54,5,'#ffffff0c');
      rr(4,2,52,2,1,'#ffffff13');
      if (wall) {
        rr(2,5,56,55,7,'#090e1c');
        rr(2,2,56,53,6,theme[3]);
        rr(2,34,56,21,5,'#10102870');
        rr(3,2,54,40,5,theme[3]);
        rr(6,5,48,5,2,'#ffffff42');
        rr(6,39,48,3,1,'#16162a55');
        const seam = random()>.5?21:39;
        rr(seam,3,2,39,1,'#10132c50');
        rr(4,22,52,2,1,'#10132c50');
        if (random()<.23) {
          const xp = seam===21?40:17;
          shape([[xp,11],[xp+7,21],[xp,31],[xp-7,21]],theme[4],'#17172c99',2);
          oval(xp-1,18,2,3,'#fffce8');
        }
        if (layout.theme===1 || layout.theme===3) {
          for (let j=0;j<4;j++) rr(6+j*12,3,13,4+random()*7,3,layout.theme===1?'#83be68aa':'#c8efffac');
        }
      } else {
        for (let j=0;j<4;j++) rr(6+random()*42,6+random()*44,2+random()*6,2,1,j%2?'#080d2033':'#ffffff16');
        if (random()<.23) {
          g.strokeStyle='#04071c50';
          g.lineWidth=1.8;
          g.beginPath();g.moveTo(1,18);g.lineTo(11,25);g.lineTo(10,32);g.lineTo(17,35);g.stroke();
        }
        if (layout.blocks.has(key(x,y-1))) rr(1,0,58,8,3,'#080c2240');
      }
      g.restore();
    }
  } finally { g = old; }
  arena.dataset.theme = layout.theme;
  if (!inMenu && !reducedMotion.matches) {
    c.animate([{opacity:.45,transform:'scale(.97)'},{opacity:1,transform:'scale(1)'}],{duration:260});
  }
  clearTimeout(messageTimeout);
  $('dashMessage').textContent = '';
  if (!inMenu && floor%5===0) showDashMessage('Elite floor '+floor);
}

function drawKnight(t) {
  const motion = !reducedMotion.matches;
  const land = motion ? Math.max(0,1-(t-landedAt)/145) : 0;
  oval(0,20,28,10,'#26182eaa','#ffdc61',3);
  g.save();
  g.translate(0,19);
  g.scale(1+land*.09,1-land*.14+(motion&&!anim ? Math.sin(t/290)*.02 : 0));
  g.translate(0,-19);
  hero(t);
  g.restore();
}

function swipeDirection(e) {
  const x=e.clientX-swipe.x, y=e.clientY-swipe.y;
  if (Math.max(Math.abs(x),Math.abs(y))<12) return null;
  return Math.abs(x)>Math.abs(y) ? [Math.sign(x),0] : [0,Math.sign(y)];
}
arena.addEventListener('pointerdown',e=>{
  if (swipe || e.button!==0 || anim || inMenu || won || failed || !$('panel').hidden) return;
  swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
  arena.setPointerCapture(e.pointerId);
});
arena.addEventListener('pointermove',e=>{
  if (swipe?.id!==e.pointerId || (debugActive && testTools.isPlacing())) return;
  const dir=swipeDirection(e);
  swipe.path=dir?slide({...layout,crateKeys:crates},p.x,p.y,...dir):null;
});
arena.addEventListener('pointerup',e=>{
  if (swipe?.id!==e.pointerId) return;
  const dir=swipeDirection(e);
  swipe=null;
  if (debugActive && testTools.placeAt(e)) return;
  if (dir) move(...dir);
});
for (const event of ['pointercancel','lostpointercapture']) {
  arena.addEventListener(event,e=>{if(swipe?.id===e.pointerId)swipe=null});
}
function drawSwipePreview() {
  if (!swipe?.path?.length || anim || summon>0) return;
  swipe.path.forEach((cell,i)=>{
    const [x,y]=center(cell.x,cell.y);
    if (i===swipe.path.length-1) oval(x,y,S*.42,S*.42,'#ffe88920','#ffe89f',2);
    else oval(x,y,S*.066,S*.066,'#ffefb5','#492e41',1);
  });
}

function vibrate(pattern) {
  if (meta.haptics && navigator.vibrate) navigator.vibrate(pattern);
}
function showDashMessage(text) {
  const banner=$('dashMessage');
  clearTimeout(messageTimeout);
  banner.textContent=text;
  if (!reducedMotion.matches) banner.animate([{scale:'.85'},{scale:'1.08'},{scale:'1'}],{duration:240});
  messageTimeout=setTimeout(()=>banner.textContent='',850);
}
function celebrateCombo(n) {
  showDashMessage(['Double!','Triple!','Amazing!'][n-2] || 'Rampage!');
  vibrate(16);
}
function flyGold(item) {
  if (reducedMotion.matches) return;
  const [x,y]=center(item.x,item.y);
  const rect=c.getBoundingClientRect(),dest=$('coins').getBoundingClientRect();
  const coin=document.createElement('i');
  coin.className='flyingCoin';
  $('game').append(coin);
  coin.animate([
    {left:rect.left+x*rect.width/c.width+'px',top:rect.top+y*rect.height/c.height+'px'},
    {left:dest.left+'px',top:dest.top+'px',scale:'.65'}
  ],{duration:440,easing:'ease-in'}).onfinish=()=>coin.remove();
}

function updateExpedition() {
  const screen=$('playScreen');
  $('movesLeft').classList.toggle('low',limit-moves<=10);
  screen.classList.toggle('withArrows',!!meta.arrows);
  const tip = floor===1 ? (meta.arrows?'Swipe or tap an arrow':'Swipe anywhere in the dungeon to dash')
    : floor===2 && layout.spikes?.length ? 'Spikes switch after every move'
    : floor===3 && layout.portals ? 'Portals keep your dash going'
    : floor===4 && layout.mud?.size ? 'Mud stops your dash' : '';
  $('hint').hidden=won||moves>=3||!tip;
  $('hint').textContent=tip;
  const strip=$('boons');
  const signature=JSON.stringify(build);
  if (strip.dataset.build===signature) return;
  strip.dataset.build=signature;
  strip.replaceChildren();
  for (const u of upgrades.filter(u=>rank(u.id))) {
    const button=document.createElement('button');
    button.dataset.boon=u.id;
    button.innerHTML='<i></i><span>'+rank(u.id)+'</span>';
    button.setAttribute('aria-label',u.name+' level '+rank(u.id));
    button.onclick=()=>{
      if(anim||victoryDelay) return;
      openHall(u.name,'<p>Level '+rank(u.id)+' · '+u.desc+'</p><button class="hallAction" id="backFromBoon">Back to floor</button>');
      $('backFromBoon').onclick=closeModal;
    };
    strip.append(button);
  }
}

let scoreTarget,scoreFrame;
function updateScore() {
  if (scoreTarget===score) return;
  const field=$('score');
  const from=Number(field.textContent)||0;
  scoreTarget=score;
  cancelAnimationFrame(scoreFrame);
  if (score<=from || reducedMotion.matches || inMenu) {
    field.textContent=score;
    return;
  }
  const start=performance.now();
  pulse(field);
  function count(t) {
    const progress=Math.min(1,Math.max(0,(t-start)/230));
    field.textContent=Math.round(from+(scoreTarget-from)*(1-(1-progress)**3));
    if (progress<1) scoreFrame=requestAnimationFrame(count);
  }
  scoreFrame=requestAnimationFrame(count);
}

// Keep ambient motes behind the opaque canvas and out of the hit targets.
const wall=document.querySelector('.masonry');
for (let i=0;i<20;i++) {
  const mote=document.createElement('i');
  mote.style.left=((i*47+2)%100)+'%';
  mote.style.top=((i*23+5)%100)+'%';
  mote.style.animationDelay=(-i*.57)+'s';
  mote.style.animationDuration=(3+i%5)+'s';
  wall.append(mote);
}
