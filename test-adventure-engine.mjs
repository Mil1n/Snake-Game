import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,step,chooseUpgrade,dailySeed,speed,snapshot} from './adventure-engine.mjs';
const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
const pointKey=p=>p.x+','+p.y;
function reachable(run){
  const blocked=new Set([...run.walls,...(run.boss?[run.boss]:[]),...run.body.slice(1,-1)].map(pointKey));
  const queue=[run.body[0]],seen=new Set(queue.map(pointKey));
  for(let i=0;i<queue.length;i++)for(const [dx,dy] of dirs){
    const p={x:queue[i].x+dx,y:queue[i].y+dy},k=pointKey(p);
    if(p.x<0||p.y<0||p.x>=run.width||p.y>=run.height||seen.has(k)||blocked.has(k))continue;
    seen.add(k);queue.push(p);
  }
  return seen;
}
function feed(run){
  // Controlled fixture for testing state transitions, not a bypass exposed to UI.
  run.walls=[];run.hazards=[];run.warnings=[];run.body=[{x:5,y:10},{x:4,y:10},{x:3,y:10}];run.dir=0;run.food={x:6,y:10};
  step(run,0);
}
function advance(run){while(run.phase==='playing'&&run.collected<run.goal-1)feed(run);feed(run);}
test('UTC daily challenge and snapshots deterministic',()=>{
  const seed=dailySeed('2026-12-28T23:59:00Z');
  assert.equal(seed,dailySeed('2026-12-28T00:01:00Z'));
  assert.notEqual(seed,dailySeed('2026-12-29T00:01:00Z'));
  const a=createRun({mode:'daily',seed}),b=createRun({mode:'daily',seed:String(seed)});
  assert.deepEqual(a,b);for(const d of [0,0,1,1,2,2,3,3]){step(a,d);step(b,d);assert.deepEqual(a,b);}
  const copy=snapshot(a);copy.body[0].x=0;assert.notEqual(a.body[0].x,copy.body[0].x);
});
test('all generated initial stages have reachable spheres and clear starting corridor',()=>{
  for(let seed=0;seed<70;seed++){
    const run=createRun({seed});
    assert.ok(reachable(run).has(pointKey(run.food)));
    assert.ok(!run.body.some(p=>run.walls.some(w=>pointKey(w)===pointKey(p))));
    assert.ok(!run.walls.some(p=>p.x===6&&p.y===10));
  }
});
test('campaign progresses through six distinct biomes and wins with monotonic ticks',()=>{
  const run=createRun({seed:42});const biomes=[];
  for(let stage=1;stage<=6;stage++){
    assert.equal(run.stage,stage);assert.ok(reachable(run).has(pointKey(run.food)));
    biomes.push(run.biome.name);const before=run.tick;
    if(stage%3===0){assert.equal(run.boss.hp,run.goal);feed(run);assert.equal(run.boss.hp,run.goal-1);}
    advance(run);assert.ok(run.tick>before);
  }
  assert.equal(new Set(biomes).size,6);assert.equal(run.phase,'won');assert.equal(run.boss,null);
});
test('boss warnings activate on the next step; shield saves a collision',()=>{
  const run=createRun({seed:2});advance(run);advance(run);
  assert.equal(run.stage,3);
  run.walls=[];run.food={x:18,y:19};run.stageTick=6;run.body=[{x:5,y:10},{x:4,y:10},{x:3,y:10}];
  step(run,0);assert.ok(run.warnings.length>0);const warns=run.warnings.map(pointKey);
  step(run,0);assert.deepEqual(run.hazards.map(pointKey),warns);
  const a=createRun({seed:2}),b=createRun({seed:2});advance(a);advance(a);advance(b);advance(b);
  for(const r of [a,b]){r.walls=[];r.food={x:19,y:19};r.warnings=[{x:6,y:10}];}
  b.upgrades.shield=1;step(a,0);step(b,0);
  assert.equal(a.phase,'lost');assert.equal(b.phase,'playing');assert.equal(b.upgrades.shield,0);
});
test('roguelike transitions only after legal selection; choices impact gameplay',()=>{
  for(const id of ['shield','slow','bonus','compact']){
    let run;
    for(let seed=0;seed<40;seed++){
      run=createRun({mode:'roguelike',seed});advance(run);
      assert.equal(run.phase,'choice');assert.equal(run.choices.length,3);assert.equal(new Set(run.choices.map(c=>c.id)).size,3);
      if(run.choices.some(c=>c.id===id))break;
    }
    const before=run.tick, score=run.score;
    assert.throws(()=>chooseUpgrade(run,'invalid'));step(run,0);assert.equal(run.tick,before);
    chooseUpgrade(run,id);assert.equal(run.stage,2);assert.equal(run.phase,'playing');assert.equal(run.upgrades[id],1);
    if(id==='compact')assert.equal(run.body.length,2);
    if(id==='slow')assert.ok(speed(run)>speed({...run,upgrades:{...run.upgrades,slow:0}}));
    if(id==='bonus'){feed(run);assert.equal(run.score,score+15);}
  }
});
test('movement rejects reversal, detects wall and border, terminal steps no-op',()=>{
  const run=createRun({seed:1});run.walls=[];run.food={x:19,y:19};step(run,2);assert.equal(run.body[0].x,6);assert.equal(run.dir,0);
  run.walls=[{x:7,y:10}];step(run,0);assert.equal(run.phase,'lost');assert.match(run.reason,/препятствием/);
  const snap=snapshot(run);step(run,1);assert.deepEqual(run,snap);
  const edge=createRun({seed:0});edge.body=[{x:19,y:10},{x:18,y:10}];step(edge,0);assert.equal(edge.phase,'lost');
});
test('invalid inputs rejected without changing game state',()=>{
  assert.throws(()=>createRun({mode:'invalid'}));assert.throws(()=>createRun({seed:-1}));assert.throws(()=>createRun({seed:2**32}));
  assert.throws(()=>dailySeed('invalid'));assert.throws(()=>chooseUpgrade(createRun({seed:1}),'shield'));
});
test('complete generated default campaign through ordinary moves',()=>{
  const run=createRun();
  function next(){
    const blocked=new Set([...run.walls,...(run.boss?[run.boss]:[]),...run.body.slice(1,-1),...run.warnings].map(pointKey));
    const q=[{...run.body[0],dir:-1}],seen=new Set(q.map(pointKey));let first=null;
    for(let i=0;i<q.length;i++)for(let d=0;d<4;d++){
      if(i===0&&(d+2)%4===run.dir)continue;
      const p={x:q[i].x+dirs[d][0],y:q[i].y+dirs[d][1],dir:i===0?d:q[i].dir};
      const k=pointKey(p);
      if(p.x<0||p.y<0||p.x>=run.width||p.y>=run.height||seen.has(k)||blocked.has(k))continue;
      if(i===0&&first===null)first=d;
      if(k===pointKey(run.food))return p.dir;
      q.push(p);seen.add(k);
    }
    return first??run.dir;
  }
  for(let i=0;i<5000&&run.phase==='playing';i++)step(run,next());
  assert.equal(run.phase,'won');assert.equal(run.stage,6);assert.ok(run.score>=1500);
});

test('distinct biome motifs remain dominant while every generated board is connected',()=>{
  const motif=(p,pattern)=>{
    const {x,y}=p,dist=(a,b)=>Math.abs(x-a)+Math.abs(y-b);
    switch(pattern){
      case 'city':return [3,4,11,12,16,17].includes(x)&&[3,4,14,15].includes(y);
      case 'caves':return [[5,4],[13,5],[5,15],[15,15]].some(([cx,cy])=>dist(cx,cy)<=2&&dist(cx,cy)>0);
      case 'reactor':return [3,6].includes(Math.max(Math.abs(x-12),Math.abs(y-10)))&&x!==12&&y!==10;
      case 'garden':return [[4,4],[14,5],[5,15],[15,15]].some(([cx,cy])=>Math.abs(x-cx)<=2&&Math.abs(y-cy)<=1&&(x!==cx||y!==cy));
      case 'cosmos':return (x+y)%2===0;
      case 'core':return (x===12&&y%4!==0)||(y===10&&x%4!==0)||(x===16&&y%4===2);
    }
  };
  const patterns=[];
  const run=createRun({mode:'daily',seed:1234}), replica=createRun({mode:'daily',seed:1234});
  for(let stage=1;stage<=6;stage++){
    assert.deepEqual(run,replica);
    patterns.push(run.biome.pattern);
    const matches=run.walls.filter(p=>motif(p,run.biome.pattern)).length;
    assert.ok(matches>=run.walls.length*.7,run.biome.pattern+' motif coverage '+matches);
    assert.ok(reachable(run).has(pointKey(run.food)));
    // No walls in starting corridor.
    assert.ok(run.walls.every(p=>!(p.x<=8&&p.y>=8&&p.y<=12)));
    advance(run);advance(replica);
  }
  assert.equal(new Set(patterns).size,6);
});
