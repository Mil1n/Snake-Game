const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
test("scores, private saves and two-seat rooms", async (t) => {
  process.env.SNAKE_DB = ":memory:";
  const server = require("./server");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  async function post(path, payload = {}, status = 200) {
    const res = await fetch(url + "/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(res.status, status, path);
    if (res.ok) return res.json();
  }
  assert.equal((await fetch(url + "/server.js")).status, 404);
  for (const [file, type] of [["adventure.html","text/html"],["adventure.css","text/css"],["adventure.mjs","text/javascript"],["adventure-engine.mjs","text/javascript"],["neon-puzzle.mjs","text/javascript"],["neon-replay.mjs","text/javascript"]]) {
    const response = await fetch(url + "/" + file);
    assert.equal(response.status, 200, file);
    assert.match(response.headers.get("content-type"), new RegExp("^" + type), file);
  }
  assert.equal((await fetch(url + "/test-adventure-engine.mjs")).status, 404);

  const key = "a".repeat(48);
  await post("save", { key, data: "sample" });
  await post("load", { key: "b".repeat(48) }, 400);
  assert.equal((await post("load", { key })).data, "sample");
  for (const score of [10, 100, 20])
    await post("score", { key, score, name: "A", mode: "zen" });
  assert.deepEqual(await post("top"), [{ name: "A", score: 100, mode: "zen" }]);
  const host = await post("create");
  await post("play", { code: host.code }, 400);
  const guest = await post("join", { code: host.code });
  await post("join", { code: host.code }, 400);
  assert.equal((await post("play", guest)).ready, true);
  assert.equal((await post("play", host)).game.players.length, 2);
});
