import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRecorder,capture,finish,validateReplay,saveArchive,loadArchive,
  mergeArchive,bestReplay,ghostAt,REPLAY_STORAGE_KEY,REPLAY_LIMITS
} from './neon-replay.mjs';

const run=(seed=123,mode='campaign')=>({mode,seed,width:20,height:20,stage:1,tick:0,score:0,body:[{x:5,y:10},{x:4,y:10}],walls:[{x:9,y:2}],food:{x:1,y:2},boss:null,hazards:[],warnings:[],phase:'playing',biome:{name:'Неоновый город'},dir:0,collected:0,goal:4,reason:''});
function record(seed,score=0,mode='campaign',tick=1) {
  const state=run(seed,mode);const rec=createRecorder(state);
  state.tick=tick;state.score=score;state.phase='lost';state.reason='Граница';
  return finish(rec,state);
}
function memory() {
  const map=new Map();
  return {map,getItem(k){return map.get(k)??null;},setItem(k,v){map.set(k,v);}};
}

test('capture clones mutable positions; same-tick terminal snapshot updates phase',()=>{
  const state=run(),rec=createRecorder(state);
  state.body[0].x=6;state.tick=1;capture(rec,state);
  assert.equal(rec.frames[0].body[0],205);
  assert.equal(rec.frames[1].body[0],206);
  state.phase='lost';state.reason='Граница';
  const replay=finish(rec,state);
  assert.equal(replay.frames.length,2);
  assert.equal(replay.frames[1].phase,'lost');
  assert.equal(replay.frames[1].biome,'Неоновый город');
  assert.equal(replay.seed,'123');
  assert.equal(replay.score,0);
  assert.deepEqual(validateReplay(JSON.stringify(replay)),replay);
});

test('same-mode seed + exact stage tick ghost; false matches rejected',()=>{
  const state=run(),rec=createRecorder(state);
  state.body[0].x=6;state.stage=2;state.tick=3;capture(rec,state);const replay=finish(rec,state);
  assert.deepEqual(ghostAt(replay,state)[0],{x:6,y:10});
  assert.equal(ghostAt(replay,{...state,tick:2}).length,0);
  assert.equal(ghostAt(replay,{...state,mode:'daily'}).length,0);
  assert.equal(ghostAt(replay,{...state,seed:456}).length,0);
  assert.equal(ghostAt(replay,{...state,width:21}).length,0);
  assert.equal(ghostAt(replay,{...state,stage:1}).length,0);
  assert.equal(bestReplay([replay],state).id,replay.id);
  assert.equal(bestReplay([replay],{...state,seed:456}),null);
});

test('frame and byte caps mark truncation and keep terminal score',()=>{
  const state=run(),rec=createRecorder(state);
  for(let i=1;i<2000;i++){
    state.tick=i;state.score=i;capture(rec,state);
  }
  assert.ok(rec.truncated);
  const replay=finish(rec,state);
  assert.equal(replay.score,1999);
  assert.ok(replay.frames.length<=REPLAY_LIMITS.frames);
  assert.ok(JSON.stringify(replay).length<=REPLAY_LIMITS.replayChars);
  assert.strictEqual(replay.truncated,true);
  assert.ok(replay.frames.at(-1).tick<replay.tick);
});

test('archive saves zero-score records; improves only same-mode same-seed best, preserves old profile',()=>{
  const storage=memory();storage.map.set('snakeProfile','original');
  assert.equal(saveArchive(record(1,0),storage).length,1);
  saveArchive(record(1,10),storage);
  saveArchive(record(1,5),storage);
  saveArchive(record(1,20,'daily'),storage);
  const result=loadArchive(storage);
  assert.equal(result.length,2);
  assert.equal(bestReplay(result,run(1,'campaign')).score,10);
  assert.equal(bestReplay(result,run(1,'daily')).score,20);
  assert.equal(storage.map.get('snakeProfile'),'original');
  for(let i=2;i<12;i++)saveArchive(record(i,10),storage);
  assert.ok(loadArchive(storage).length<=REPLAY_LIMITS.runs);
  assert.ok(storage.map.get(REPLAY_STORAGE_KEY).length<=REPLAY_LIMITS.archiveChars);
});

test('invalid/corrupt imports are rejected, storage failure is non-fatal',()=>{
  const replay=record(10,8);
  assert.throws(()=>validateReplay({...replay,version:2}),/формат/);
  const malformed=structuredClone(replay);malformed.frames[0].body=[-1];assert.throws(()=>validateReplay(malformed),/координата/);
  assert.throws(()=>validateReplay({...replay,score:999}),/итог/i);
  assert.throws(()=>validateReplay({...replay,frames:[replay.frames[1],replay.frames[0]]}),/порядку/);
  assert.throws(()=>validateReplay('x'.repeat(REPLAY_LIMITS.replayChars+1)),/большой/);
  const storage=memory();storage.map.set(REPLAY_STORAGE_KEY,'{broken');
  assert.deepEqual(loadArchive(storage),[]);
  assert.equal(mergeArchive([],replay).length,1);
  const failed=saveArchive(replay,{getItem(){return null;},setItem(){throw Error('quota');}});
  assert.equal(failed.length,1);assert.equal(failed.storageFailed,true);
});
