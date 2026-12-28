"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Match = void 0;
exports.layout = layout;
exports.order = order;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function layout(n, form = 0) {
    const rows = n === 5
        ? form
            ? [1, 1, 2]
            : [2, 1, 1]
        : n === 7
            ? form
                ? [3, 1, 2]
                : [2, 3, 1]
            : form
                ? [4, 3, 3]
                : [4, 4, 2];
    const out = [{ x: 300, y: 854, pos: "G" }];
    rows.forEach((k, i) => {
        for (let j = 1; j <= k; j++)
            out.push({
                x: (600 * j) / (k + 1),
                y: [704, 585, 480][i],
                pos: "DMF"[i],
            });
    });
    return out;
}
function order(cards, n, form = 0) {
    const rest = [...cards].sort((a, b) => b.r - a.r);
    const slots = layout(n, form).map((s) => {
        let i = rest.findIndex((c) => c.pos === s.pos);
        return i < 0 ? null : rest.splice(i, 1)[0];
    });
    return [...slots.map((c) => c || rest.shift()), ...rest];
}
class Unit {
    home;
    side;
    id;
    card;
    fit;
    x;
    y;
    cool = 0;
    dash = 0;
    stun = 0;
    constructor(home, side, id, card, fit) {
        this.home = home;
        this.side = side;
        this.id = id;
        this.card = card;
        this.fit = fit;
        this.x = home.x;
        this.y = home.y;
    }
    skill(i) {
        return 0.4 + (this.card.a[i] * this.fit) / 100;
    }
    move(dx, dy, v) {
        let d = Math.hypot(dx, dy);
        if (!d || this.stun)
            return;
        let step = Math.min(d, v * this.skill(0) * (this.dash ? 1.7 : 1));
        this.x = clamp(this.x + (dx / d) * step, 12, 588);
        this.y = clamp(this.y + (dy / d) * step, 10, 890);
    }
}
class Match {
    sides;
    n;
    units = [];
    ball = { x: 300, y: 450, vx: 0, vy: 0 };
    owner = -1;
    last = -1;
    tick = 0;
    score = [0, 0];
    sel = [0, 0];
    controls = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
    ];
    goals = [];
    freeze = 0;
    free = 0;
    events = ["", ""];
    constructor(sides, n) {
        this.sides = sides;
        this.n = n;
        sides.forEach((s, k) => layout(n, s.form).forEach(({ x, y, pos }, j) => {
            let c = s.cards[j];
            this.units.push(new Unit(k ? { x: 600 - x, y: 900 - y } : { x, y }, k, k * n + j, c, pos === c.pos ? 1 : 0.8));
        }));
        this.reset(0);
    }
    reset(k) {
        this.units.forEach((u) => {
            Object.assign(u, u.home);
            u.dash = u.stun = u.cool = 0;
        });
        this.controls = [
            { x: 0, y: 0 },
            { x: 0, y: 0 },
        ];
        this.sel = [this.n - 1, 2 * this.n - 1];
        this.owner = this.sel[k];
        this.last = this.owner;
        Object.assign(this.units[this.owner], { x: 300, y: k ? 440 : 460 });
        this.ball = { x: 300, y: 450, vx: 0, vy: 0 };
        this.freeze = this.tick ? 44 : 20;
        this.free = 0;
    }
    nearest(k, p, except = -1) {
        return this.units
            .filter((u) => u.side === k && u.id % this.n && u.id !== except)
            .sort((a, b) => dist(a, p) - dist(b, p))[0];
    }
    input(k, d) {
        if (![d.x, d.y, d.power ?? 0].every((x) => Number.isFinite(x) && Math.abs(x) <= 1))
            return;
        if (d.key === "troca" && !this.freeze) {
            this.sel[k] = this.nearest(k, this.ball, this.sel[k]).id;
        }
        this.controls[k] = {
            ...d,
            key: d.key || this.controls[k].key,
            power: d.power ?? this.controls[k].power,
        };
    }
    kick(u, d, shot) {
        let { x, y } = d, dir = u.side ? 1 : -1;
        if (!x && !y) {
            let target = shot
                ? {
                    x: this.units[(1 - u.side) * this.n].x >= 300 ? 244 : 356,
                    y: dir > 0 ? 900 : 0,
                }
                : this.units
                    .filter((v) => v.side === u.side && v !== u && v.id % this.n)
                    .sort((a, b) => dist(a, u) - dist(b, u) - dir * (a.y - b.y) * 0.65)[0];
            x = target.x - u.x;
            y = target.y - u.y;
        }
        let v = ((shot ? 12 : 7) *
            (1 + clamp(d.power ?? 0.6, 0, 1) * 0.8) *
            u.skill(shot ? 2 : 1)) /
            (Math.hypot(x, y) || 1);
        this.ball = { x: u.x, y: u.y, vx: x * v, vy: y * v };
        this.owner = -1;
        this.last = u.id;
        this.free = 3;
        if (!shot)
            this.sel[u.side] = this.nearest(u.side, { x: u.x + x * v * 14, y: u.y + y * v * 14 }, u.id).id;
    }
    step() {
        if (this.tick >= 6000)
            return;
        this.tick++;
        if (this.tick === 3001) {
            this.reset(1);
            this.freeze = 40;
        }
        if (this.freeze) {
            this.freeze--;
            return;
        }
        let b = this.ball, holder = this.units[this.owner];
        for (let k = 0; k < 2; k++) {
            const side = this.sides[k], dir = k ? 1 : -1, near = this.nearest(k, b), level = side.level;
            if (side.bot)
                this.sel[k] =
                    holder?.side === k && holder.id % this.n ? holder.id : near.id;
            for (let u of this.units.slice(k * this.n, (k + 1) * this.n)) {
                u.cool = Math.max(0, u.cool - 1);
                u.dash = Math.max(0, u.dash - 1);
                u.stun = Math.max(0, u.stun - 1);
                if (!(u.id % this.n)) {
                    if (this.owner === u.id)
                        this.kick(u, { x: 0, y: 0, power: 0.95 }, false);
                    else
                        u.move(clamp(300 + (b.x - 300) * 0.62 + b.vx * 4, 229, 371) - u.x, u.home.y - u.y, (5.5 * u.skill(5)) / u.skill(0));
                    continue;
                }
                let user = !side.bot && u.id === this.sel[k], d = this.controls[k], own = this.owner === u.id;
                if (!user) {
                    let pressing = near === u && holder?.side !== k, attack = holder?.side === k;
                    let tx = own
                        ? 300 + Math.sin(this.tick * 0.028 + (u.id % this.n)) * 118
                        : pressing
                            ? b.x
                            : clamp(u.home.x + (b.x - 300) * 0.35, 35, 565);
                    let ty = own
                        ? k
                            ? 895
                            : 5
                        : pressing
                            ? b.y
                            : clamp(u.home.y +
                                (b.y - 450) * 0.48 +
                                dir * ((attack ? 192 : 50) + side.style * 65), 50, 850);
                    let key = own && Math.abs(ty - u.y) < 160 + level * 24
                        ? "chute"
                        : pressing && dist(u, b) < 31 && this.tick % (8 - level * 3) === 0
                            ? "desarme"
                            : "";
                    if (own && !key && this.tick % 11 === 0) {
                        const blocked = this.units.some((v) => v.side !== k && dist(v, u) < 65 && dir * (v.y - u.y) > 0);
                        if (blocked)
                            key = this.tick % 3 === 0 ? "drible" : "passe";
                    }
                    d =
                        key === "chute"
                            ? {
                                x: 300 +
                                    (this.units[(1 - k) * this.n].x >= 300 ? -1 : 1) *
                                        (32 + 33 * Math.sin(this.tick * 0.12)) -
                                    u.x,
                                y: ty - u.y,
                                key,
                                power: 0.45 + 0.23 * level,
                            }
                            : key === "passe"
                                ? { x: 0, y: 0, key, power: 0.75 }
                                : { x: tx - u.x, y: ty - u.y, key };
                }
                if (!u.stun) {
                    if (own && ["chute", "passe"].includes(d.key || ""))
                        this.kick(u, d, d.key === "chute");
                    else if (!u.cool && own && d.key === "drible") {
                        let special = u.card.r * u.fit >= 85 &&
                            this.units.some((v) => v.side !== k && dist(u, v) < 55);
                        u.dash = special ? 11 : 5;
                        u.cool = 29;
                        if (special)
                            this.events[k] = "Finta de craque";
                    }
                    else if (!u.cool && !own && d.key === "desarme") {
                        u.cool = 16;
                        let h = this.units[this.owner];
                        if (h &&
                            h.side !== k &&
                            h.id % this.n &&
                            !h.dash &&
                            dist(h, u) < (31 * u.skill(3)) / Math.sqrt(h.skill(4))) {
                            h.stun = 6;
                            this.take(u);
                        }
                    }
                    u.move(d.x * (user ? 10 : 1), d.y * (user ? 10 : 1), (user ? 4.6 : side.bot ? 3.15 + level * 0.65 : 3.85) *
                        (own ? 0.83 : 1));
                }
            }
            this.controls[k] = { x: this.controls[k].x, y: this.controls[k].y };
        }
        for (let i = 0; i < this.units.length; i++)
            for (let j = i + 1; j < this.units.length; j++) {
                let a = this.units[i], z = this.units[j], r = dist(a, z);
                if (r >= 26 || a.dash || z.dash)
                    continue;
                let dx = (((z.x - a.x || 0.01) / Math.max(0.01, r)) * (26 - r)) / 2, dy = (((z.y - a.y) / Math.max(0.01, r)) * (26 - r)) / 2;
                if (i % this.n) {
                    a.x = clamp(a.x - dx, 12, 588);
                    a.y = clamp(a.y - dy, 10, 890);
                }
                if (j % this.n) {
                    z.x = clamp(z.x + dx, 12, 588);
                    z.y = clamp(z.y + dy, 10, 890);
                }
            }
        if (this.owner >= 0) {
            let h = this.units[this.owner];
            b = this.ball = { x: h.x, y: h.y + (h.side ? 10 : -10), vx: 0, vy: 0 };
        }
        else {
            b = this.ball;
            b.x += b.vx;
            b.y += b.vy;
            b.vx *= 0.973;
            b.vy *= 0.973;
            if (this.free)
                this.free--;
            else
                for (let u of [...this.units].sort((a, c) => dist(a, b) - dist(c, b))) {
                    if (u.stun || dist(u, b) > (u.id % this.n ? 14 : 23 * u.skill(5)))
                        continue;
                    this.take(u);
                    break;
                }
        }
        if (b.x < 0 || b.x > 600) {
            b.vx *= -0.78;
            b.x = clamp(b.x, 0, 600);
        }
        if (b.y <= 0 || b.y >= 900) {
            if (Math.abs(b.x - 300) < 85) {
                let k = b.y <= 0 ? 0 : 1;
                this.score[k]++;
                let h = this.units[this.last];
                if (h?.side === k)
                    this.goals.push(h.card.id);
                this.reset(1 - k);
            }
            else {
                b.y = clamp(b.y, 1, 899);
                b.vy *= -0.78;
            }
        }
    }
    take(u) {
        this.owner = this.last = u.id;
        if (u.id % this.n)
            this.sel[u.side] = u.id;
    }
    view() {
        return {
            tick: this.tick,
            score: this.score,
            ball: this.ball,
            sel: this.sel,
            owner: this.owner,
            units: this.units.map((u) => [Math.round(u.x), Math.round(u.y), u.dash]),
            freeze: this.freeze,
            events: this.events,
        };
    }
}
exports.Match = Match;
