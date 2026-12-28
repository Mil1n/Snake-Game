const assert = require("assert");
const core = require("./game-core");

assert.strictEqual(core.currentLevel(0), 1);
assert.strictEqual(core.currentLevel(49), 1);
assert.strictEqual(core.currentLevel(50), 2);
assert.strictEqual(core.formatTime(90000), "01:30");
assert.deepStrictEqual(
  core.sortLeaders([{ score: 3 }, { score: 10 }, { score: 7 }]),
  [{ score: 10 }, { score: 7 }, { score: 3 }],
);
assert.deepStrictEqual(
  core.nextCell({ x: 0, y: 0 }, { x: -1, y: 0 }, 20, true),
  { x: 19, y: 0 },
);
assert.strictEqual(
  core.collides({ x: 1, y: 1 }, [{ x: 1, y: 1 }], [], 20).body,
  true,
);
assert.strictEqual(
  core.collides({ x: 1, y: 1 }, [{ x: 1, y: 1 }], [], 20, true).body,
  false,
);
assert.ok(core.missionForDate(new Date("2026-07-12")).text.length > 0);
console.log("core tests passed");

assert.deepStrictEqual(core.decodeMap(core.encodeMap([[0,0],[19,19],[15,10]])),[[0,0],[19,19],[15,10]]);
assert.deepStrictEqual(core.decodeMap('NEON-MAP/1:'),[]);
for(const raw of ['bad','NEON-MAP/1:20.0','NEON-MAP/1:0.0,0.0','NEON-MAP/1:5.10']) assert.throws(()=>core.decodeMap(raw));

assert.deepStrictEqual(core.analyseMap([]),{walls:0,free:400,reachable:400,isolated:0});
assert.equal(core.analyseMap(Array.from({length:20},(_,y)=>[9,y])).isolated,200);
for(const id of ['maze','rings','islands','blank']) assert.ok(core.analyseMap(core.editorTemplate(id)).walls<=100);
