import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILT_INS,createState,movePuzzle,validateMap,encodeMap,decodeMap,patrolAt,dailyPuzzle} from './neon-puzzle.mjs';
const go=(map,dirs)=>{let s=createState(map);for(const d of dirs)s=movePuzzle(map,s,d);return s;};
test('all hand-designed levels have a verified solution inside their move limit',()=>{
 const paths=[
 ['right','right','right','right','down','down'],
 ['right','right','right','right','down','down'],
 ['right','right','up','up'],
 ['right','up','right','right','down','right','up','up'],
 ['right','right','right','right','up','right','up']
 ];
 BUILT_INS.forEach((map,i)=>{const s=go(map,paths[i]);assert.equal(s.status,'won',map.title+': '+s.message);assert.equal(s.nextFood,map.food.length);assert.ok(s.steps<=map.limit);});
});
test('ordered food, growth, gate switch and portal traversal are deterministic',()=>{
 const m=BUILT_INS[1];const before=createState(m);const after=movePuzzle(m,before,'right');assert.equal(after.gatesOpen,true);assert.equal(before.gatesOpen,false);
 assert.equal(go(m,['right','right','right']).body.length,2);
 const p=go(BUILT_INS[2],['right']);assert.deepEqual(p.body[0],[5,4]);assert.equal(p.steps,1);
 const wrong=validateMap({...BUILT_INS[0],food:[[5,3],[3,3]]});assert.equal(go(wrong,['right','right']).status,'lost');
});
test('patrol advances with predictable ping-pong and blocks current and next position',()=>{
 const m=BUILT_INS[3];assert.deepEqual([0,1,2,3,4,5].map(i=>patrolAt(m,i)),[[3,2],[3,3],[3,4],[3,3],[3,2],[3,3]]);
 assert.equal(go(m,['right','right']).status,'lost');
 const map=validateMap({...BUILT_INS[3],start:[2,3],food:[[4,3]]});assert.equal(go(map,['right']).status,'lost');
});
test('move limit and collision outcomes, immutable snapshots enable undo',()=>{
 const m=validateMap({...BUILT_INS[0],limit:3});
 const s=createState(m),a=movePuzzle(m,s,'right'),b=movePuzzle(m,a,'right');
 assert.deepEqual(s.body,[[1,3]]);assert.equal(b.body.length,2);
 assert.equal(movePuzzle(m,b,'right').status,'lost');
 assert.equal(movePuzzle(m,movePuzzle(m,s,'left'),'left').status,'lost');
 assert.deepEqual(movePuzzle(m,a,'unknown'),a);
});
test('portable map validation rejects malformed, overlap, missing pair, discontinuous patrol, unreasonable size',()=>{
 for(const bad of ['','NSP1:{','NSP1:null','NSP2:{}','NSP1:'+JSON.stringify({...BUILT_INS[0],width:1000}),'NSP1:'+JSON.stringify({...BUILT_INS[0],food:[[1,3]]}),'NSP1:'+JSON.stringify({...BUILT_INS[0],portals:[[[4,4],null]]}),'NSP1:'+JSON.stringify({...BUILT_INS[0],patrol:[[0,0],[4,4]]})])assert.throws(()=>decodeMap(bad));
 for(const m of BUILT_INS)assert.deepEqual(decodeMap(encodeMap(m)),m);
});
test('daily rotation is deterministic and does not mutate built-in map',()=>{
 const date=new Date('2027-01-03T11:00:00Z');const d=dailyPuzzle(date);assert.deepEqual(d,dailyPuzzle(new Date('2027-01-03T23:59:59Z')));d.title='changed';assert.notEqual(dailyPuzzle(date).title,'changed');
});
