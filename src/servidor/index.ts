import { networkInterfaces } from "node:os";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { WebSocketServer, WebSocket } from "ws";
import { randomInt } from "node:crypto";
import QRCode from "qrcode";
import { Room } from "./sala";
import { load, db, sync, interval } from "../dados";
import { Player } from "../leilao";
function lan() {
  try {
    return Object.values(networkInterfaces())
      .flat()
      .find(
        (v) =>
          v?.family === "IPv4" &&
          !v.internal &&
          /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(v.address),
      )?.address;
  } catch {
    return undefined;
  }
}
const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rooms = new Map<string, Room>();
let data = load();
function fresh() {
  let code = "";
  do {
    code = Array.from({ length: 5 }, () => abc[randomInt(abc.length)]).join("");
  } while (rooms.has(code));
  return new Room(code, data);
}
const site = createServer(async (req, res) => {
  try {
    let u = new URL(req.url || "/", "http://localhost"),
      p = u.pathname;
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    if (
      /^\/midia\/\d+\.webp$/.test(p) &&
      data.cards.some((c) => c.photo === p)
    ) {
      res.setHeader("Content-Type", "image/webp");
      res.end(readFileSync("." + p));
      return;
    }
    if (p === "/qr") {
      let text = u.searchParams.get("link") || "";
      if (text.length > 500) throw Error();
      res.setHeader("Content-Type", "image/png");
      res.end(await QRCode.toBuffer(text, { width: 240, margin: 2 }));
      return;
    }
    if (p === "/clubs") {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          clubs: Array.from(new Set(data.cards.map((x) => x.club))).sort(),
          leagues: Array.from(new Set(data.cards.map((x) => x.league))),
          date: data.date,
          count: data.cards.length,
          lan: /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host || "")
            ? lan()
            : undefined,
        }),
      );
      return;
    }
    if (p === "/edit") {
      if (
        !process.env.ADMIN_TOKEN ||
        req.headers.authorization !== "Bearer " + process.env.ADMIN_TOKEN
      ) {
        res.writeHead(403);
        res.end();
        return;
      }
      if (req.method === "POST") {
        let body = "";
        for await (let chunk of req) {
          body += chunk;
          if (body.length > 1500) throw Error();
        }
        let { id, a } = JSON.parse(body);
        if (
          !data.cards.some((x) => x.id === id) ||
          !Array.isArray(a) ||
          a.length !== 6 ||
          a.some((x) => !Number.isInteger(x) || x < 1 || x > 99)
        )
          throw Error();
        db.prepare("INSERT OR REPLACE INTO edit VALUES(?,?)").run(
          id,
          JSON.stringify(a),
        );
        data = load();
      }
      let q = u.searchParams.get("q")?.toLowerCase() || "";
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify(
          data.cards
            .filter((c) => c.name.toLowerCase().includes(q))
            .slice(0, 25),
        ),
      );
      return;
    }
    let file = {
      "/": "index.html",
      "/app.js": "app.js",
      "/style.css": "style.css",
      "/admin": "admin.html",
    }[p];
    if (!file) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      "Content-Type",
      ({ js: "text/javascript", css: "text/css" }[file.split(".")[1]] ||
        "text/html") + "; charset=utf-8",
    );
    res.end(readFileSync("web/" + file));
  } catch {
    res.writeHead(400);
    res.end();
  }
});
type Peer = { r: Room; id: string; watch: number; stamp: string; seen: number };
const clients = new Map<WebSocket, Peer>();
const ws = new WebSocketServer({
  server: site,
  maxPayload: 2304,
  verifyClient: ({ origin, req }) =>
    !origin ||
    origin === "https://" + req.headers.host ||
    origin === "http://" + req.headers.host,
});
function send(s: WebSocket, b: any) {
  if (s.readyState === 1 && s.bufferedAmount < 150000)
    s.send(JSON.stringify(b));
}
function find(c: Peer) {
  return [...c.r.ps, ...c.r.fans].find((q) => q.id === c.id);
}
function close(s: WebSocket, explicit = false) {
  let c = clients.get(s);
  if (!c) return;
  clients.delete(s);
  let p = find(c);
  if (p) c.r.drop(p, Date.now(), explicit);
  c.r.seq++;
}
ws.on("connection", (s) => {
  let at = Date.now(),
    count = 0,
    lastEmoji = 0,
    alive = true;
  let ping = setInterval(() => {
    if (!alive || !clients.has(s)) return s.terminate();
    alive = false;
    s.ping();
  }, 10000);
  s.on("pong", () => (alive = true));
  s.on("close", () => {
    clearInterval(ping);
    close(s);
  });
  s.on("error", () => s.terminate());
  s.on("message", (raw) => {
    try {
      let t = Date.now();
      if (t - at >= 1000) {
        count = 0;
        at = t;
      }
      if (++count > 55) {
        s.close(1008, "Limite por segundo");
        return;
      }
      let b = JSON.parse(raw.toString()),
        c = clients.get(s);
      if (b.op === "ping") {
        send(s, { pong: b.time, t });
        return;
      }
      if (!c) {
        if (!["join", "create", "train"].includes(b.op))
          throw Error("Entre em uma sala");
        if (b.op === "join" && !/^[A-HJ-NP-Z2-9]{5}$/.test(b.code))
          throw Error("Código inválido");
        if (b.op !== "join" && rooms.size >= 250)
          throw Error("Servidor cheio. Tente mais tarde.");
        let r = b.op === "join" ? rooms.get(b.code) : fresh();
        if (!r) throw Error("Sala inexistente ou expirada");
        let p = r.join(b, t);
        for (let [peer, prev] of clients)
          if (prev.id === p.id) {
            clients.delete(peer);
            peer.close(4001, "Sessão em outro aparelho");
          }
        if (b.op === "train") r.command(p, { op: "bot" }, t);
        r.empty = 0;
        rooms.set(r.code, r);
        r.seq++;
        clients.set(s, { r, id: p.id, watch: 0, stamp: "", seen: t });
        send(s, { welcome: r.code, token: p.token });
        return;
      }
      let { r } = c,
        p = find(c);
      if (!p) return s.close(4001, "Removido");
      if (b.op === "leave") {
        close(s, true);
        s.close(4001, "Saiu");
        return;
      }
      if (b.op === "watch") {
        if (Number.isInteger(b.v) && r.league?.games[b.v]) c.watch = b.v;
        return;
      }
      if (b.op === "move") c.seen = t;
      if (b.op === "emoji") {
        if (t - lastEmoji < 1200) return;
        lastEmoji = t;
      }
      r.command(p, b, t);
      if (b.op !== "move") r.seq++;
    } catch (e) {
      send(s, { error: e instanceof Error ? e.message : "Entrada inválida" });
    }
  });
});
const timer = setInterval(() => {
  let t = Date.now();
  for (let [code, r] of rooms) {
    if (![...r.ps, ...r.fans].some((p) => !p.bot && p.online)) {
      r.empty ||= t;
      if (t - r.empty >= 1800000) {
        rooms.delete(code);
        continue;
      }
    } else r.empty = 0;
    r.tick(t);
  }
  for (let [s, c] of clients) {
    let { r, id } = c,
      p = find(c);
    if (!p) {
      s.close(4001, "Removido da sala");
      continue;
    }
    let stamp = [
      r.seq,
      r.phase,
      r.host,
      r.auction?.round,
      r.auction?.price,
      r.league?.round,
      r.emoji.filter((e) => t - e.t < 3000).length,
    ].join("/");
    if (c.stamp !== stamp && s.bufferedAmount < 150000) {
      send(s, { state: r.state(id, t) });
      c.stamp = stamp;
    }
    if (r.phase === "jogo") {
      let l = r.league!,
        pairs = l.fixtures[l.round],
        i = r.ps.indexOf(p),
        j = pairs.findIndex((x) => x.includes(i)),
        index = j < 0 ? Math.min(c.watch, pairs.length - 1) : j;
      let g = l.games[index];
      if (j >= 0 && t - c.seen > 450)
        g.input(pairs[j].indexOf(i), { x: 0, y: 0 });
      send(s, {
        frame: g.view(),
        index,
        t,
        scores: l.games.map((m) => m.score),
      });
    }
  }
}, 40);
let updating = false,
  nextTry = 0;
async function update() {
  if (
    process.env.SYNC === "off" ||
    updating ||
    Date.now() < nextTry ||
    Date.now() - Date.parse(data.date) < interval()
  )
    return;
  updating = true;
  nextTry = Date.now() + 3600000;
  try {
    await sync();
    data = load();
  } catch (e) {
    console.warn("Base preservada", e);
  } finally {
    updating = false;
  }
}
const cron = setInterval(update, 3600000);
if (require.main === module) {
  site.listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
    console.log(
      "Bate Martelo FC • http://localhost:" +
        (process.env.PORT || 3000) +
        (lan()
          ? " • Na rede http://" + lan() + ":" + (process.env.PORT || 3000)
          : ""),
    ),
  );
  update();
}
export { site, rooms };
export function shutdown() {
  clearInterval(timer);
  clearInterval(cron);
  for (let s of ws.clients) s.terminate();
  ws.close();
  site.close();
}
