import { Card, layout, order } from "../campo";
import { randomUUID, randomInt } from "node:crypto";
export const defaults = {
  n: 5,
  bench: 0,
  cash: 100,
  time: 10,
  notes: "Visíveis",
  mode: "Mundo",
  leagues: ["Brasil"],
  club: "Flamengo",
  level: 1,
};
export type Config = typeof defaults;
export function person(name: string, team: string, badge: number, bot = false) {
  return {
    id: randomUUID(),
    token: randomUUID(),
    name,
    team,
    badge,
    bot,
    ready: bot,
    online: true,
    last: Date.now(),
    cards: [] as Card[],
    money: 100,
    style: 0,
    cap: 0,
    form: 0,
    kind: randomInt(4),
    pts: 0,
    w: 0,
    gf: 0,
    ga: 0,
  };
}
export type Player = ReturnType<typeof person>;
export function subset(cards: Card[], c: Config) {
  return cards.filter((x) =>
    c.mode === "Clube"
      ? x.club === c.club
      : c.mode === "Ligas"
        ? c.leagues.includes(x.league)
        : c.mode === "Brasileirão"
          ? x.league === "Brasil"
          : c.mode === "Europa"
            ? x.league !== "Brasil"
            : true,
  );
}
export function visible(c: Card | undefined, mode: string, bought = false) {
  if (!c) return;
  if (mode === "Visíveis" || (mode === "Após compra" && bought)) return c;
  let { a, r, ...rest } = c;
  return rest;
}
export class Auction {
  price = 0;
  leader = -1;
  passed = new Set<number>();
  queue: Card[] = [];
  again = new Set<string>();
  end: number;
  history: string[] = [];
  botAt: number[] = [];
  round = 0;
  done = false;
  constructor(
    public ps: Player[],
    public c: Config,
    base: Card[],
    t: number,
  ) {
    const pool = subset(base, c),
      slots = layout(c.n);
    for (let p of ps) p.money = c.cash;
    for (let pos of "GDMF") {
      let group = pool.filter((x) => x.pos === pos);
      for (let j = group.length - 1; j > 0; j--) {
        let i = randomInt(j + 1);
        [group[i], group[j]] = [group[j], group[i]];
      }
      if (c.mode === "Só craques") group.sort((a, b) => b.r - a.r);
      this.queue.push(
        ...group.slice(
          0,
          ps.length *
            (slots.filter((x) => x.pos === pos).length +
              Math.ceil(c.bench / 4)),
        ),
      );
    }
    for (let j = this.queue.length - 1; j > 0; j--) {
      let i = randomInt(j + 1);
      [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
    }
    this.end = t + c.time * 1000;
    this.reset(t);
  }
  reset(t: number) {
    this.price = 0;
    this.leader = -1;
    this.passed.clear();
    this.round++;
    this.end = t + this.c.time * 1000;
    this.botAt = this.ps.map((p, i) => t + 650 + i * 95 + randomInt(450));
  }
  space(p: Player, pos: string) {
    const slots = layout(this.c.n);
    let free =
      slots.filter((s) => s.pos === pos).length -
      p.cards.filter((x) => x.pos === pos).length;
    let filled = Array.from("GDMF").reduce(
      (v, k) =>
        v +
        Math.min(
          slots.filter((x) => x.pos === k).length,
          p.cards.filter((x) => x.pos === k).length,
        ),
      0,
    );
    let reserve = this.c.n - filled - (free > 0 ? 1 : 0);
    return {
      max: p.money - reserve,
      blocked: free <= 0 && p.cards.length - filled >= this.c.bench,
    };
  }
  reason(i: number) {
    let p = this.ps[i];
    if (!p) return "Somente plateia";
    if (i === this.leader) return "Você lidera";
    if (this.passed.has(i)) return "Você passou";
    let s = this.space(p, this.queue[0].pos);
    return s.blocked
      ? "Sem vaga na posição"
      : s.max <= this.price
        ? "Saldo reservado ou insuficiente"
        : "";
  }
  bid(i: number, value: number, round: number, t: number) {
    if (this.done || round !== this.round || t >= this.end)
      throw Error("Lote encerrado");
    let why = this.reason(i);
    if (why) throw Error(why);
    if (value === 0) {
      this.passed.add(i);
      return;
    }
    if (!Number.isSafeInteger(value) || value <= this.price)
      throw Error("Outro lance chegou antes");
    if (value > this.space(this.ps[i], this.queue[0].pos).max)
      throw Error("Reserve R$ 1 por titular restante");
    this.price = value;
    this.leader = i;
    this.end = Math.max(this.end, t + 3000);
    this.history.unshift(
      this.ps[i].name + " • R$ " + value + " · " + this.queue[0].name,
    );
  }
  tick(t: number) {
    if (this.done) return;
    let card = this.queue[0];
    if (t < this.end)
      this.ps.forEach((p, i) => {
        if (!p.bot || t < this.botAt[i] || this.reason(i)) return;
        const seen = this.c.notes === "Visíveis" ? card.r : 68;
        let cap = Math.min(
          this.space(p, card.pos).max,
          Math.ceil(
            ((this.c.cash / (this.c.n + this.c.bench)) *
              [0.72, 1, 1.36, seen >= 75 ? 2 : 0.66][p.kind] *
              seen) /
              68,
          ),
        );
        this.bid(
          i,
          this.price >= cap
            ? 0
            : Math.min(cap, this.price + (p.kind === 2 ? 5 : 1)),
          this.round,
          t,
        );
        this.botAt[i] = t + 900 + randomInt(1300);
      });
    if (t < this.end && this.ps.some((p, i) => !this.reason(i))) return;
    this.queue.shift();
    let winner = this.ps[this.leader];
    if (winner) {
      winner.money -= this.price;
      winner.cards.push({ ...card, paid: this.price });
      this.history.unshift(
        card.name + " → " + winner.name + " · R$ " + this.price,
      );
    } else if (!this.again.has(card.id)) {
      this.again.add(card.id);
      this.queue.push(card);
      this.history.unshift(card.name + " volta à fila");
    } else this.history.unshift(card.name + " • sem comprador");
    while (
      this.queue.length &&
      !this.ps.some((p) => {
        let s = this.space(p, this.queue[0].pos);
        return !s.blocked && s.max > 0;
      })
    )
      this.queue.shift();
    if (!this.queue.length) {
      this.done = true;
      for (let p of this.ps) {
        let missing = layout(this.c.n);
        for (let c of p.cards) {
          let j = missing.findIndex((s) => s.pos === c.pos);
          if (j >= 0) missing.splice(j, 1);
        }
        for (let { pos } of missing)
          p.cards.push({
            id: randomUUID(),
            pos,
            name: "Reserva " + pos,
            club: "Base",
            league: "Local",
            r: 40,
            a: Array(6).fill(40),
            paid: 0,
          });
        p.cards = order(p.cards, this.c.n);
      }
    } else this.reset(t);
  }
}
