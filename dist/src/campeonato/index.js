"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.League = void 0;
exports.schedule = schedule;
const campo_1 = require("../campo");
function schedule(n) {
    if (n === 2)
        return [[[0, 1]], [[1, 0]]];
    let ids = Array.from({ length: n }, (_, i) => i);
    if (n % 2)
        ids.push(-1);
    return ids.slice(1).map((_, r) => {
        let games = ids
            .slice(0, ids.length / 2)
            .map((x, i) => [x, ids[ids.length - i - 1]])
            .filter((x) => !x.includes(-1));
        ids.splice(1, 0, ids.pop());
        return games.map((x, i) => ((r + i) % 2 ? x.reverse() : x));
    });
}
class League {
    ps;
    c;
    fixtures;
    round = 0;
    games = [];
    history = [];
    scorers = new Map();
    constructor(ps, c) {
        this.ps = ps;
        this.c = c;
        this.fixtures = schedule(ps.length);
    }
    start() {
        this.games = this.fixtures[this.round].map((pair) => new campo_1.Match(pair.map((i) => ({ ...this.ps[i], level: this.c.level })), this.c.n));
    }
    finish() {
        this.games.forEach((g, i) => {
            let [a, b] = this.fixtures[this.round][i], [x, y] = g.score, p = this.ps[a], q = this.ps[b];
            this.history.push([a, b, x, y]);
            p.gf += x;
            q.gf += y;
            p.ga += y;
            q.ga += x;
            if (x === y) {
                p.pts++;
                q.pts++;
            }
            else {
                let w = x > y ? p : q;
                w.w++;
                w.pts += 3;
            }
            for (let id of g.goals)
                this.scorers.set(id, (this.scorers.get(id) || 0) + 1);
        });
        this.games = [];
        return ++this.round >= this.fixtures.length;
    }
    table() {
        let base = (p) => [p.pts, p.w, p.gf - p.ga, p.gf].join(",");
        let rows = this.ps.map((p, i) => {
            let direct = 0;
            for (let [a, b, x, y] of this.history)
                if ((a === i || b === i) && base(this.ps[a]) === base(this.ps[b]))
                    direct += x === y ? 1 : (a === i ? x > y : y > x) ? 3 : 0;
            return {
                i,
                direct,
                pos: 0,
                ...{ pts: p.pts, w: p.w, gd: p.gf - p.ga, gf: p.gf, money: p.money },
            };
        });
        const cmp = (a, b) => b.pts - a.pts ||
            b.w - a.w ||
            b.gd - a.gd ||
            b.gf - a.gf ||
            b.direct - a.direct ||
            b.money - a.money;
        rows
            .sort(cmp)
            .forEach((r, i) => (r.pos = i && !cmp(r, rows[i - 1]) ? rows[i - 1].pos : i + 1));
        return rows;
    }
    awards() {
        let cards = this.ps.flatMap((p) => p.cards.map((c) => ({ ...c, team: p.team })));
        let goals = (c) => this.scorers.get(c.id) || 0;
        let market = cards
            .filter((c) => c.paid)
            .sort((a, b) => (goals(b) + 1) / b.paid - (goals(a) + 1) / a.paid);
        let top = Math.max(...cards.map(goals)), cash = this.ps.map((p) => p.money);
        let names = (v) => this.ps
            .filter((p) => p.money === v)
            .map((p) => p.team)
            .join(", ");
        let buy = (c) => c ? c.name + " • " + c.team + " · R$ " + c.paid : "Sem compras";
        return {
            Campeão: this.table()
                .filter((x) => x.pos === 1)
                .map((x) => this.ps[x.i].team)
                .join(", "),
            Artilharia: top
                ? cards
                    .filter((x) => goals(x) === top)
                    .map((c) => c.name)
                    .join(", ") +
                    " • " +
                    top
                : "Sem gols",
            "Melhor compra": buy(market[0]),
            "Pior compra": buy(market.at(-1)),
            "Mais gastador": names(Math.min(...cash)),
            "Mais econômico": names(Math.max(...cash)),
        };
    }
}
exports.League = League;
