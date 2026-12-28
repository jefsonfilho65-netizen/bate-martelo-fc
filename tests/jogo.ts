import { test } from "node:test";
import assert from "node:assert/strict";
import { Match, layout } from "../src/campo";
import { defaults, Auction, person, visible } from "../src/leilao";
import { schedule, League } from "../src/campeonato";
import { Room } from "../src/servidor/sala";
import { load } from "../src/dados";
const data = load(),
  pair = () => [person("Leo", "ABC", 0), person("Bia", "DEF", 1)];
test("base, cobertura e sigilo", () => {
  assert.equal(new Set(data.cards.map((c) => c.id)).size, data.cards.length);
  assert.equal(new Set(data.cards.map((c) => c.league)).size, 8);
  assert.equal(new Set(data.cards.map((c) => c.club)).size, 152);
  assert.ok(data.cards.every((c) => c.a.every((v) => v >= 1 && v <= 99)));
  assert.ok(!("r" in visible(data.cards[0], "Ocultas", true)!));
});
test("limite, empate, prorrogação, posição e cobrança única", () => {
  for (let cash of [50, 100, 200])
    for (let n of [5, 7, 11]) {
      let ps = pair(),
        a = new Auction(ps, { ...defaults, n, cash }, data.cards, 0);
      let max = cash - n + 1;
      assert.throws(() => a.bid(0, max + 1, 1, 1));
      a.bid(0, 1, 1, 8000);
      assert.equal(a.end, 11000);
      assert.throws(() => a.bid(1, 1, 1, 8000));
      assert.throws(() => a.bid(0, 2, 1, 8050));
      a.bid(1, max, 1, 10999);
      assert.equal(a.end, 13999);
      assert.throws(() => a.bid(0, max + 1, 1, a.end));
      a.tick(a.end);
      assert.equal(ps[1].money, n - 1);
      assert.equal(ps[0].money, cash);
      ps[0].cards = [data.cards.find((x) => x.pos === "G")!];
      assert.ok(a.space(ps[0], "G").blocked);
    }
});
test("todos passam, segunda chance única e reservas 40", () => {
  let ps = pair(),
    a = new Auction(ps, defaults, data.cards, 0),
    size = a.queue.length;
  while (!a.done) {
    for (let i = 0; i < 2; i++) a.bid(i, 0, a.round, 0);
    a.tick(1);
  }
  assert.equal(a.round, size * 2);
  assert.ok(
    ps.every((p) => p.cards.length === 5 && p.cards.every((x) => x.r === 40)),
  );
});
test("calendário de 2 até 16 e distribuição de folgas", () => {
  for (let n = 2; n <= 16; n++) {
    let rounds = schedule(n);
    assert.equal(rounds.flat().length, n === 2 ? 2 : (n * (n - 1)) / 2);
    for (let r of rounds)
      assert.equal(new Set(r.flat()).size, 2 * Math.floor(n / 2));
    assert.equal(
      new Set(rounds.flat().map((x) => [...x].sort().join("-"))).size,
      (n * (n - 1)) / 2,
    );
  }
});
test("campo determinístico, dois tempos, gols e vantagem 30%", () => {
  let sides = pair().map((p, i) => ({
    ...p,
    bot: true,
    level: 1,
    cards: layout(5).map((x, j) => ({
      ...data.cards[j],
      pos: x.pos,
      a: Array(6).fill(i ? 60 : 90),
    })),
  }));
  let a = new Match(sides, 5),
    b = new Match(sides, 5);
  assert.equal(a.units[0].skill(0) / a.units[5].skill(0), 1.3);
  for (let i = 0; i < 6000; i++) {
    a.step();
    b.step();
  }
  assert.deepEqual(a.view(), b.view());
  assert.equal(a.tick, 6000);
  console.log("Placar dos bots", a.score);
  let m = new Match(sides, 5);
  m.freeze = 0;
  m.owner = -1;
  m.ball = { x: 300, y: 3, vx: 0, vy: -10 };
  m.step();
  assert.equal(m.score[0], 1);
});
test("16 técnicos, 8 partidas simultâneas e fim do torneio", () => {
  let ps = Array.from({ length: 16 }, (_, i) =>
    person("Bot " + i, "Time " + i, 1, true),
  );
  let r = new Room("ABCDE", data);
  r.ps = ps;
  r.host = ps[0].id;
  r.command(ps[0], { op: "start" }, 0);
  let t = 3000;
  for (; t < 1800000 && r.phase !== "escalação"; t += 500) r.tick(t);
  assert.equal(r.phase, "escalação");
  r.tick((t += 30000));
  assert.equal(r.league?.games.length, 8);
  let l = r.league!;
  for (let round = 0; round < 15; round++) {
    if (round) l.start();
    for (let g of l.games) for (let i = 0; i < 6000; i++) g.step();
    assert.equal(l.finish(), round === 14);
  }
  assert.equal(l.history.length, 120);
  assert.ok(l.awards().Campeão);
  console.log(
    "Gols em 120 jogos",
    ps.reduce((s, p) => s + p.gf, 0),
  );
});
test("formações e atributo fora de posição", () => {
  for (let n of [5, 7, 11])
    for (let f of [0, 1]) {
      let sides = pair().map((p) => ({
        ...p,
        form: f,
        level: 1,
        cards: layout(n, f).map((x, j) => ({
          ...data.cards[j],
          pos: j ? "G" : "D",
        })),
      }));
      let m = new Match(sides, n);
      assert.equal(m.units.length, 2 * n);
      assert.ok(m.units.every((x) => x.fit === 0.8));
    }
});
test("revanche, desempate por gasto, empate total e confronto direto", () => {
  let ps = pair(),
    l = new League(ps, defaults);
  assert.deepEqual(
    l.table().map((x) => x.pos),
    [1, 1],
  );
  ps[1].money = 72;
  assert.equal(l.table()[0].i, 0);
  l.history.push([0, 1, 1, 3]);
  assert.equal(l.table()[0].i, 1);
  let r = new Room("ABCDE", data);
  r.ps = ps;
  r.host = ps[0].id;
  r.phase = "fim";
  r.league = l;
  r.command(ps[0], { op: "rematch" }, 1);
  assert.equal(r.phase, "sala");
  assert.equal(r.ps[1].money, 100);
  assert.equal(r.ps[1].token, ps[1].token);
});
test("entrada malformada, filtro de nomes, limite e partidas com controle manual", () => {
  let r = new Room("ABCDE", data);
  assert.throws(() => r.join({ name: "A", team: "Equipe", badge: 0 }, 0));
  assert.throws(() =>
    r.join({ name: "<script>", team: "Equipe", badge: 0 }, 0),
  );
  let p = r.join({ name: "Técnico", team: "Equipe", badge: 0 }, 0);
  assert.throws(() =>
    r.command(p, { op: "config", c: { ...defaults, bench: 7 } }, 0),
  );
  let s = pair().map((p) => ({
    ...p,
    level: 1,
    cards: layout(5).map((x, i) => ({ ...data.cards[i], pos: x.pos })),
  }));
  let m = new Match(s, 5);
  m.freeze = 0;
  let u = m.units[m.owner],
    y = u.y;
  m.input(0, { x: 0, y: -1 });
  m.step();
  assert.ok(u.y < y);
  m.input(0, { x: 0, y: -1, key: "chute", power: 1 });
  m.step();
  assert.ok(m.ball.vy < 0);
  m.input(0, { x: NaN, y: 1 });
  assert.equal(m.controls[0].x, 0);
});
