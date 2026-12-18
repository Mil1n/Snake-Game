const { test } = require("node:test");
const assert = require("node:assert/strict");
const { create, tick, turn } = require("./engine");
const { modes } = require("./game-core");
test("all modes start, and reverse input is ignored", () => {
  for (const mode of Object.keys(modes)) {
    const g = create(mode);
    turn(g.players[0], 2);
    tick(g);
    assert.equal(g.over, "");
    assert.deepEqual(g.players[0].body[0], { x: 6, y: 10 });
  }
});
test("queued turns and wrap", () => {
  const g = create("zen"),
    p = g.players[0];
  turn(p, 3);
  turn(p, 2);
  tick(g);
  tick(g);
  assert.deepEqual(p.body[0], { x: 4, y: 9 });
  for (let i = 0; i < 5; i++) tick(g);
  assert.equal(p.body[0].x, 19);
});
test("portal exit stays clear on user maps", () => {
  const g = create("portal", "normal", "custom", [[17, 15]]);
  g.players[0].body = [{ x: 1, y: 4 }];
  tick(g);
  assert.deepEqual(g.players[0].body[0], { x: 17, y: 15 });
});
test("duo head-on collision is a draw", () => {
  const g = create("duo");
  g.players[1].body = [{ x: 7, y: 10 }];
  tick(g);
  assert.equal(g.over, "Ничья");
});
test("time limit, survival wall and campaign goals", () => {
  const g = create("time");
  g.time = 59999;
  tick(g);
  assert.equal(g.over, "Время вышло");
  const s = create("survival");
  s.time = 4900;
  tick(s);
  assert.equal(s.walls[0].dx, 1);
  const c = create("campaign");
  for (const n of [2, 7, 14]) {
    c.players[0].eaten = n;
    c.food = [{ x: 6, y: 10, type: "normal" }];
    tick(c);
  }
  assert.equal(c.over, "Кампания пройдена");
});
test("magnet, combo, ghost and expiry", () => {
  const g = create("challenge", "easy", "custom", [
    [9, 10],
    [10, 10],
  ]);
  const p = g.players[0];
  g.food = [
    { type: "magnet", x: 6, y: 10 },
    { type: "ghost", x: 8, y: 10 },
    { type: "normal", x: 17, y: 10 },
  ];
  tick(g);
  tick(g);
  assert.equal(p.combo, 2);
  assert.equal(p.score, 20);
  tick(g);
  tick(g);
  assert.equal(g.over, "");
  g.time = p.ghost;
  tick(g);
  assert.ok(g.over);
});
