"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Room = void 0;
exports.clean = clean;
exports.config = config;
const leilao_1 = require("../leilao");
const campo_1 = require("../campo");
const campeonato_1 = require("../campeonato");
const dados_1 = require("../dados");
function ok(b, msg = "Comando inválido") {
    if (!b)
        throw Error(msg);
}
const number = (v, max) => Number.isInteger(v) && v >= 0 && v < max;
function clean(s) {
    ok(typeof s === "string");
    let name = s.normalize("NFKC").trim().replace(/\s+/g, " ");
    ok(/^[\p{L}\p{M}0-9 ._-]{2,16}$/u.test(name) &&
        /[\p{L}0-9]/u.test(name) &&
        !/(porra|caralho|merda|buceta|viado|nazista|puta|admin)/i.test(name.normalize("NFD").replace(/[^a-z0-9]/gi, "")), "Use um nome válido de 2 a 16 caracteres");
    return name;
}
function config(c) {
    ok([5, 7, 11].includes(c.n) &&
        number(c.bench, 4) &&
        [50, 100, 200].includes(c.cash) &&
        [5, 10, 15].includes(c.time) &&
        number(c.level, 3));
    ok(["Visíveis", "Ocultas", "Após compra"].includes(c.notes) &&
        [
            "Brasileirão",
            "Europa",
            "Mundo",
            "Só craques",
            "Clube",
            "Ligas",
        ].includes(c.mode));
    ok(Array.isArray(c.leagues) &&
        c.leagues.length <= 8 &&
        c.leagues.every((l) => Object.values(dados_1.leagues).includes(l)) &&
        typeof c.club === "string" &&
        c.club.length < 100);
    return Object.fromEntries(Object.keys(leilao_1.defaults).map((k) => [k, c[k]]));
}
class Room {
    code;
    data;
    ps = [];
    fans = [];
    host = "";
    c = { ...leilao_1.defaults };
    phase = "sala";
    end = 0;
    auction;
    league;
    emoji = [];
    empty = 0;
    lastTick = 0;
    seq = 0;
    constructor(code, data) {
        this.code = code;
        this.data = data;
    }
    join(b, t) {
        let p = [...this.ps, ...this.fans].find((p) => p.token === b.token);
        if (p) {
            p.online = true;
            p.last = t;
            if (!this.host && this.ps.includes(p))
                this.host = p.id;
            return p;
        }
        if (this.phase === "sala")
            ok(this.ps.length < 16, "Sala cheia • 16 técnicos");
        else
            ok(this.fans.length < 32, "Arquibancada cheia");
        let name = clean(b.name), team = clean(b.team);
        ok(number(b.badge, 12));
        ok(![...this.ps, ...this.fans].some((p) => p.name.toLowerCase() === name.toLowerCase()), "Apelido em uso");
        p = (0, leilao_1.person)(name, team, b.badge);
        if (this.phase === "sala") {
            this.ps.push(p);
            if (!this.host)
                this.host = p.id;
        }
        else
            this.fans.push(p);
        return p;
    }
    transfer(t) {
        let h = this.ps.find((p) => p.id === this.host);
        if (!h || (!h.online && t - h.last >= 12000))
            this.host = this.ps.find((p) => p.online && !p.bot)?.id || "";
    }
    drop(p, t, explicit = false) {
        p.online = false;
        p.last = t;
        if (!p.bot)
            p.ready = false;
        if (explicit) {
            this.fans = this.fans.filter((x) => x !== p);
            if (this.phase === "sala")
                this.ps = this.ps.filter((x) => x !== p);
            if (this.host === p.id)
                this.host = "";
            this.transfer(t);
        }
    }
    command(p, b, t) {
        let i = this.ps.indexOf(p), host = this.host === p.id, op = b.op;
        if (op === "emoji") {
            ok(["🔥", "⚽", "👏", "😂", "🤝"].includes(b.v));
            this.emoji = [{ text: p.name + " " + b.v, t }, ...this.emoji].slice(0, 4);
            return;
        }
        ok(i >= 0, "Você está assistindo");
        if (op === "rematch" && host && this.phase === "fim") {
            this.ps = this.ps
                .filter((x) => x.online)
                .map((x) => ({
                ...(0, leilao_1.person)(x.name, x.team, x.badge, x.bot),
                id: x.id,
                token: x.token,
            }));
            this.phase = "sala";
            this.auction = undefined;
            this.league = undefined;
            return;
        }
        if (this.phase === "sala") {
            if (op === "ready") {
                p.ready = !p.ready;
                return;
            }
            ok(host, "Só o anfitrião pode configurar");
            if (op === "config") {
                this.c = config(b.c);
                this.ps.forEach((q) => (q.ready = q.bot));
                return;
            }
            if (op === "bot") {
                ok(this.ps.length < 16, "Sala cheia");
                let j = 1;
                while (this.ps.some((q) => q.name === "Bot " + j))
                    j++;
                let bot = (0, leilao_1.person)("Bot " + j, ["Raiz", "Boleiros", "Foguete", "Estrela"][j % 4] + " " + j, j % 12, true);
                bot.kind = number(b.kind, 4) ? b.kind : (j - 1) % 4;
                this.ps.push(bot);
                return;
            }
            if (op === "kick") {
                let q = this.ps.find((q) => q.id === b.id);
                ok(q && q !== p);
                this.drop(q, t, true);
                return;
            }
            if (op === "start") {
                ok(this.ps.length >= 2 &&
                    this.ps.every((q) => q === p || (q.ready && q.online)), "Aguardando técnicos prontos");
                ok((0, leilao_1.subset)(this.data.cards, this.c).length, "Escolha uma liga ou clube");
                this.phase = "contagem";
                this.end = t + 3000;
                return;
            }
        }
        if (op === "bid" && this.phase === "leilão") {
            this.auction.bid(i, b.value, b.round, t);
            return;
        }
        if (this.phase === "escalação" && t < this.end) {
            if (op === "form") {
                ok(number(b.v, 2));
                p.form = b.v;
                p.cards = (0, campo_1.order)(p.cards, this.c.n, p.form);
                p.cap = 0;
                return;
            }
            if (op === "style") {
                ok([-1, 0, 1].includes(b.v));
                p.style = b.v;
                return;
            }
            if (op === "cap") {
                ok(number(b.v, this.c.n));
                p.cap = b.v;
                return;
            }
            if (op === "swap") {
                ok(number(b.a, p.cards.length) && number(b.b, p.cards.length));
                [p.cards[b.a], p.cards[b.b]] = [p.cards[b.b], p.cards[b.a]];
                return;
            }
        }
        if (op === "move" && this.phase === "jogo") {
            let l = this.league, pairs = l.fixtures[l.round], j = pairs.findIndex((x) => x.includes(i));
            if (j < 0)
                return;
            ok([undefined, "passe", "chute", "drible", "desarme", "troca"].includes(b.key));
            l.games[j].input(pairs[j].indexOf(i), {
                x: b.x,
                y: b.y,
                key: b.key,
                power: b.power,
            });
            return;
        }
        throw Error("Fase encerrada");
    }
    tick(t) {
        this.transfer(t);
        if (this.fans.some((x) => !x.online && t - x.last > 30000))
            this.fans = this.fans.filter((x) => x.online || t - x.last <= 30000);
        if (this.phase === "contagem" && t >= this.end) {
            this.auction = new leilao_1.Auction(this.ps, this.c, this.data.cards, t);
            this.phase = "leilão";
        }
        if (this.phase === "leilão") {
            this.auction.tick(t);
            this.end = this.auction.end;
            if (this.auction.done) {
                this.phase = "escalação";
                this.end = t + 30000;
                this.league = new campeonato_1.League(this.ps, this.c);
            }
        }
        if (["escalação", "pausa"].includes(this.phase) && t >= this.end) {
            this.phase = "jogo";
            this.league.start();
            this.lastTick = t;
            this.end = t + 240000;
        }
        if (this.phase === "jogo") {
            let l = this.league;
            for (let j = 0; j < 10 && t - this.lastTick >= 40; j++) {
                this.lastTick += 40;
                l.games.forEach((g, index) => {
                    l.fixtures[l.round][index].forEach((id, k) => (g.sides[k].bot = this.ps[id].bot || !this.ps[id].online));
                    g.step();
                });
                if (l.games[0].tick >= 6000) {
                    this.phase = l.finish() ? "fim" : "pausa";
                    this.end = t + 10000;
                    break;
                }
            }
        }
    }
    state(id, t) {
        let i = this.ps.findIndex((x) => x.id === id), a = this.auction, l = this.league, c = this.c;
        return {
            code: this.code,
            i,
            host: this.host,
            id,
            c,
            phase: this.phase,
            t,
            end: this.end,
            date: this.data.date,
            emoji: this.emoji.filter((x) => t - x.t < 3000),
            fans: this.fans.filter((p) => p.online).length,
            ps: this.ps.map(({ token, last, kind, cards, ...p }) => ({
                ...p,
                cards: cards.map((x) => (0, leilao_1.visible)(x, c.notes, true)),
            })),
            auction: a && this.phase === "leilão"
                ? {
                    price: a.price,
                    leader: a.leader,
                    round: a.round,
                    queue: a.queue.slice(0, 3).map((x) => (0, leilao_1.visible)(x, c.notes)),
                    reason: a.reason(i),
                    max: i >= 0 ? a.space(this.ps[i], a.queue[0].pos).max : 0,
                    history: a.history.slice(0, 30),
                }
                : null,
            history: a?.history.filter((x) => x.includes("→")),
            layout: (0, campo_1.layout)(c.n, this.ps[i]?.form),
            round: l?.round,
            pairs: l?.fixtures[l.round],
            results: l?.history,
            table: l?.table(),
            awards: this.phase === "fim" ? l.awards() : null,
        };
    }
}
exports.Room = Room;
