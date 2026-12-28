const http = require("node:http");
const { readFile } = require("node:fs/promises");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const engine = require("./engine");
const { modes } = require("./game-core");
const db = new DatabaseSync(
  process.env.SNAKE_DB ||
    require("node:path").join(__dirname, "..", "neon-snake.sqlite"),
);
db.exec(
  "CREATE TABLE IF NOT EXISTS saves(id TEXT PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS scores(id TEXT PRIMARY KEY,name TEXT,score INTEGER,mode TEXT)",
);
const rooms = new Map();
const token = () => crypto.randomBytes(24).toString("hex");
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const timer = setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (now - r.active > 120000) {
      rooms.delete(code);
      continue;
    }
    if (!r.ready || r.game.over || now < r.next) continue;
    engine.tick(r.game);
    r.next = now + engine.delay(r.game);
  }
}, 16);
function api(route, x) {
  if (route === "top")
    return db
      .prepare(
        "SELECT name,score,mode FROM scores ORDER BY score DESC LIMIT 10",
      )
      .all();
  if (route === "create") {
    if (rooms.size >= 200) throw Error();
    const code = crypto.randomBytes(4).toString("hex");
    const key = token();
    rooms.set(code, {
      keys: [key],
      active: Date.now(),
      game: engine.create("duo"),
    });
    return { code, key, index: 0 };
  }
  if (route === "join" || route === "play") {
    const r = rooms.get(x.code);
    if (!r) throw Error();
    if (route === "join") {
      if (r.ready) throw Error();
      r.ready = true;
      r.next = Date.now() + 2000;
      r.active = Date.now();
      r.keys.push(token());
      return { key: r.keys[1], code: x.code, index: 1 };
    }
    const i = r.keys.indexOf(x.key);
    if (i < 0) throw Error();
    r.active = Date.now();
    if (Number.isInteger(x.dir) && x.dir >= 0 && x.dir < 4)
      engine.turn(r.game.players[i], x.dir);
    return { game: r.game, ready: !!r.ready };
  }
  if (!/^[a-f0-9]{48}$/.test(x.key)) throw Error();
  const id = hash(x.key);
  if (route === "save" && typeof x.data === "string") {
    db.prepare("INSERT OR REPLACE INTO saves VALUES(?,?)").run(id, x.data);
    return { ok: true };
  }
  if (route === "load") {
    const row = db.prepare("SELECT data FROM saves WHERE id=?").get(id);
    if (row) return row;
  }
  if (
    route === "score" &&
    Number.isSafeInteger(x.score) &&
    x.score > 0 &&
    x.score <= 1000000 &&
    Object.hasOwn(modes, x.mode) &&
    typeof x.name === "string"
  ) {
    db.prepare(
      "INSERT INTO scores VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,score=excluded.score,mode=excluded.mode WHERE excluded.score>scores.score",
    ).run(id, x.name.slice(0, 20), x.score, x.mode);
    return { ok: true };
  }
  throw Error();
}
const assets = {
  "index.html": "text/html",
  "adventure.html": "text/html",
  "adventure.css": "text/css",
  "adventure.mjs": "text/javascript",
  "adventure-engine.mjs": "text/javascript",
  "neon-puzzle.mjs": "text/javascript",
  "neon-replay.mjs": "text/javascript",
  "styles.css": "text/css",
  "manifest.webmanifest": "application/manifest+json",
  "192.png": "image/png",
  "512.png": "image/png",
};
for (const name of ["script", "engine", "profile", "game-core", "audio", "sw"])
  assets[name + ".js"] = "text/javascript";
const server = http.createServer(async (req, res) => {
  try {
    const path = req.url.split("?")[0].slice(1) || "index.html";
    if (req.method === "GET" && Object.hasOwn(assets, path)) {
      const body = await readFile(__dirname + "/" + path);
      res.writeHead(200, { "Content-Type": assets[path] });
      return res.end(body);
    }
    if (
      req.method !== "POST" ||
      !path.startsWith("api/") ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(404);
      return res.end();
    }
    let data = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      data += part;
      if (data.length > 32768) throw Error();
    }
    const result = api(path.slice(4), JSON.parse(data));
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(result));
  } catch {
    res.writeHead(400);
    res.end();
  }
});
server.on("close", () => {
  clearInterval(timer);
  db.close();
});
module.exports = server;
if (require.main === module)
  server.listen(
    Number(process.env.PORT || 8080),
    process.env.HOST || "127.0.0.1",
  );
