import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { site, rooms, shutdown } from "../src/servidor";
import { setTimeout as wait } from "node:timers/promises";
test("16 sockets, sala cheia, token, empate, atraso, espectador e sucessão", async () => {
  try {
    await new Promise<void>((ok) => site.listen(0, "127.0.0.1", ok));
    const url = "ws://127.0.0.1:" + (site.address() as any).port;
    async function connect(i, code = "", token = "") {
      let s = new WebSocket(url),
        c: any = { s, errors: [], send: (o) => s.send(JSON.stringify(o)) };
      s.on("message", (buf) => {
        let m = JSON.parse(String(buf));
        if (m.error) c.errors.push(m.error);
        Object.assign(c, m);
      });
      await new Promise<void>((ok) => s.on("open", ok));
      c.send({
        op: code ? "join" : "create",
        code,
        token,
        name: "Tec " + i,
        team: "FC " + i,
        badge: i % 12,
      });
      await until(() => c.errors.length || c.state);
      return c;
    }
    async function until(fn) {
      for (let j = 0; j < 180; j++) {
        if (fn()) return;
        await wait(15);
      }
      throw Error("Tempo de espera excedido");
    }
    let a = await connect(0),
      code = a.welcome;
    assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/);
    let rest = await Promise.all(
      Array.from({ length: 15 }, (_, i) => connect(i + 1, code)),
    );
    let full = await connect(17, code);
    assert.match(full.errors[0], /cheia/);
    full.s.close();
    let b = rest[0],
      id = b.state.id;
    b.s.close();
    await wait(100);
    rest[0] = b = await connect(1, code, b.token);
    assert.equal(b.state.id, id);
    assert.equal(b.state.ps.length, 16);
    for (let c of rest) c.send({ op: "ready" });
    await until(() => a.state.ps.slice(1).every((x) => x.ready));
    a.send({ op: "start" });
    await until(() => a.state.phase === "contagem");
    let r = rooms.get(code)!;
    r.end = Date.now();
    await until(() => b.state.phase === "leilão");
    let bid = { op: "bid", round: 1, value: 5 };
    a.send(bid);
    b.send(bid);
    await until(() => a.errors.length + b.errors.length === 1);
    assert.equal(r.auction?.price, 5);
    let fan = await connect(17, code);
    assert.equal(fan.state.i, -1);
    await wait(180);
    rest[1].send({ ...bid, value: 10 });
    await until(() => r.auction?.price === 10);
    r.auction!.end = Date.now() + 50;
    await wait(200);
    rest[2].send({ ...bid, value: 15 });
    await until(() => rest[2].errors.length > 0);
    assert.equal(r.ps.find((p) => p.id === rest[1].state.id)?.money, 90);
    a.send({ op: "leave" });
    await until(() => r.host !== a.state.id);
    assert.ok(r.host);
  } finally {
    shutdown();
  }
});
