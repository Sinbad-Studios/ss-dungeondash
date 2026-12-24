const deathColors = ['#b4ea77','#ffedce','#d699ff','#ad91ff','#75ffdf','#c9c0ad','#ffedce','#bfe6ff'];

function launchMonster(e, dx, dy) {
  const final = enemies.length === 0;
  const elite = e.maxHp >= 4;
  const calm = reducedMotion.matches;
  const tier = Math.min(combo, 4);
  const duration = calm ? .14 : final ? .72 : tier === 4 || elite ? .56 : .44;
  fallen.push({
    enemy: {...e,dead:true}, dx, dy, final, elite, tier, duration, age:0,
    spin: Math.random()<.5 ? -1 : 1, seed:Math.random()*Math.PI
  });
  if (!calm) shake = Math.max(shake, final ? 8 : 3+tier);
  audio(280+tier*120,.12,'square');
  if (final || elite || tier===4) audio(final ? 98 : 130,.28,'triangle');
}

// A long slide can outlast part of the finishing animation.
function finishAfterImpact() {
  const lastKill = fallen.find(a=>a.final);
  victoryDelay = lastKill ? Math.max(.001,lastKill.duration-lastKill.age) : .001;
}

function drawDeaths(dt,t) {
  for (const a of fallen) {
    // Titans fall from the middle of their 2x2 block, at double size.
    const tn = isTitan(a.enemy) ? .5 : 0;
    const [x,y] = center(a.enemy.x+tn,a.enemy.y+tn);
    g.save();
    g.translate(x,y);
    g.scale(S/60*(tn?2:1),S/60*(tn?2:1));
    g.globalAlpha = 1;
    if (reducedMotion.matches) {
      a.duration = .14;
      g.globalAlpha = Math.max(0,1-a.age/a.duration);
      oval(0,0,21,21,a.final?'#ffdc79':deathColors[a.enemy.type]);
    } else {
      // Slow the wind-up on finishers, leaving gameplay time untouched.
      const u = a.age/a.duration;
      drawKnockout(a,t,a.final || a.tier===4 ? u*u*.45+u*.55 : u);
    }
    g.restore();
    a.age += dt;
  }
  fallen = fallen.filter(a=>a.age<a.duration);
}

function drawKnockout(a,t,u) {
  const {enemy,dx,dy,spin,tier,final,elite} = a;
  const kind = enemy.type;
  const color = deathColors[kind];
  const gold = final || elite || tier>=3;
  const big = final || elite || tier===4;
  const accent = gold ? '#ffd35c' : '#fff1ca';
  const split = [.55,.30,.26,.42,.44,.5,.30,.5][kind];
  const distance = [1,.55,.27,.8,.34,.18,.55,.6][kind]*(31+6*tier+(big?16:0));
  // Keep the burst visible even when the last hit lands against a wall.
  const edge = (dx<0 && enemy.x===0) || (dx>0 && enemy.x===W-1)
    || (dy<0 && enemy.y===0) || (dy>0 && enemy.y===H-1);
  const reach = edge ? Math.min(distance,19) : distance;
  const travel = v=>reach*(1-(1-v)**2);
  const arc = v=>-Math.sin(v*Math.PI)*(enemy.y===0 ? 7 : big ? 21 : 13);
  const v = Math.min(1,Math.max(0,(u-.09)/.62));
  const d = travel(v);
  if (u<split) {
    g.save();
    g.translate(dx*d,dy*d+arc(v));
    const squash = Math.max(0,1-u/.17);
    const size = kind===4 ? 1-(u/split)**2*.94 : 1-.42*v;
    g.rotate(spin*v*(kind===2?0:big?7:4));
    const stretch = kind===2 ? 1+u*3 : 1+squash*.36;
    g.scale(size*stretch,size/stretch);
    if (u<.085) g.filter='brightness(8)';
    monster(enemy,t);
    g.restore();
  }
  if (u<.35) {
    const k = u/.35;
    g.save();
    g.rotate(Math.atan2(dy,dx));
    g.globalAlpha = 1-k*k;
    g.translate(k*32-15,0);
    shape([[-37,13],[12,-9],[39,-12],[9,0]],accent,null);
    shape([[-26,9],[14,-7],[33,-11],[10,-3]],'#fff',null);
    for(let i=0;i<4+tier;i++){
      g.rotate(2*Math.PI/(4+tier));
      const r = 16+k*(29+4*tier);
      shape([[r,0],[r-14,-2],[r-10,2]],i%2?accent:'#fff',null);
    }
    g.restore();
  }
  if (elite && kind!==TITAN) {
    g.save();
    g.translate(-spin*32*u,-29-33*Math.sin(Math.PI*u)+24*u);
    g.rotate(-spin*u*6);
    g.globalAlpha = Math.min(1,(1-u)*4);
    shape([[-12,6],[-15,-7],[-5,0],[0,-10],[5,0],[15,-7],[12,6]],'#ffdc65','#78422b',2);
    g.restore();
  }
  if (big && u<.65) deathRing(u/.65,final?70:51,accent);
  if (u<split) return;
  const end = (split-.09)/.62;
  g.translate(dx*travel(end),dy*travel(end)+arc(end));
  const f = (u-split)/(1-split);
  if (kind===4) deathRing(f,42,color);
  const count = [6,6,8,7,10,12][kind];
  const total = count+(big?12:0);
  for (let i=0;i<total;i++) {
    const extra = i>=count;
    const angle = a.seed+i*2.4;
    const r = (extra?64:32)*(1-(1-f)**2)*(1-(i%3)*.13);
    const bounce = kind===1 || kind===2;
    g.save();
    g.translate(Math.cos(angle)*r,Math.sin(angle)*r*(bounce ? .45 : 1)
      + (bounce ? 18*f-29*Math.abs(Math.sin(f*5.4))*(1-f) : 14*f*f));
    g.rotate(angle+spin*f*5);
    g.globalAlpha = Math.min(1,(1-f)*2.8);
    const scale = 1-f*.55;
    g.scale(scale,scale);
    if (extra || kind===4) {
      shape([[0,-8],[2,-2],[5,0],[2,2],[0,8],[-2,2],[-5,0],[-2,-2]],extra?'#ffda63':color,null);
    } else if (kind===0) {
      g.globalAlpha *= .76;
      oval(0,0,6+7*f,6+7*f,i%2?color:'#78bd60');
    } else if (kind===1 && i===0) {
      oval(0,0,13,11,color,'#34293b');
      for (const side of [-1,1]) oval(side*5,1,3,4,'#34293b');
      rr(-6,7,12,6,2,color);
    } else if (kind===1) {
      rr(-8,-2,16,4,2,color);
      for (const side of [-8,8]) for(const h of [-2,2]) oval(side,h,3,3,color);
    } else if (kind===TITAN) {
      shape([[-7,-5],[5,-7],[8,3],[-2,7],[-8,2]],i%3?color:'#6fa05a','#3a3630',1.5);
    } else if (kind===2) {
      oval(0,0,6,8,'#b17bd6','#553574');
      oval(-2,-3,2,2,'#f8dfff');
    } else {
      g.scale(1,.25+.75*Math.abs(Math.sin(f*11+i)));
      shape([[-10,-6],[9,-2],[4,1],[6,7],[-4,4]],i%2?color:'#7253aa','#312345',1);
    }
    g.restore();
  }
}

function deathRing(progress,radius,color) {
  g.save();
  g.globalAlpha = (1-progress)*.86;
  g.strokeStyle = color;
  g.lineWidth = 4*(1-progress);
  g.beginPath();
  g.arc(0,0,12+radius*progress,0,Math.PI*2);
  g.stroke();
  g.restore();
}
