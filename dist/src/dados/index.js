"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = exports.leagues = void 0;
exports.save = save;
exports.load = load;
exports.rating = rating;
exports.sync = sync;
exports.interval = interval;
const node_sqlite_1 = require("node:sqlite");
const node_fs_1 = require("node:fs");
exports.leagues = {
    "bra.1": "Brasil",
    "eng.1": "Inglaterra",
    "esp.1": "Espanha",
    "ita.1": "Itália",
    "ger.1": "Alemanha",
    "fra.1": "França",
    "por.1": "Portugal",
    "ned.1": "Holanda",
};
const adjustments = [0, 3, 2, 2, 2, 1, 0, 0];
exports.db = new node_sqlite_1.DatabaseSync(process.env.DB_FILE || "martelo.sqlite");
exports.db.exec("CREATE TABLE IF NOT EXISTS base(id INTEGER PRIMARY KEY, stamp TEXT, data TEXT); CREATE TABLE IF NOT EXISTS edit(id TEXT PRIMARY KEY, a TEXT)");
function save(data) {
    if (data.cards.length < 2000)
        throw Error("Base incompleta");
    exports.db.prepare("INSERT OR REPLACE INTO base VALUES(1,?,?)").run(data.date, JSON.stringify(data.cards));
}
function load() {
    let row = exports.db.prepare("SELECT * FROM base").get();
    if (!row) {
        save(JSON.parse((0, node_fs_1.readFileSync)("elencos.json", "utf8")));
        return load();
    }
    let cards = JSON.parse(String(row.data));
    let changes = new Map(exports.db
        .prepare("SELECT * FROM edit")
        .all()
        .map((r) => [r.id, r.a]));
    if ((0, node_fs_1.existsSync)("midia.json")) {
        const files = JSON.parse((0, node_fs_1.readFileSync)("midia.json", "utf8"));
        for (let c of cards)
            if (files[c.id]?.autorizacao &&
                /^\d+$/.test(c.id) &&
                (0, node_fs_1.existsSync)("midia/" + c.id + ".webp"))
                c.photo = "/midia/" + c.id + ".webp";
    }
    for (let c of cards)
        if (changes.has(c.id)) {
            c.a = JSON.parse(String(changes.get(c.id)));
            c.r = rating(c);
        }
    return { date: String(row.stamp), cards };
}
function rating(c) {
    const weights = {
        G: [1, 1, 0, 1, 1, 6],
        D: [2, 1, 0, 4, 3, 0],
        M: [2, 4, 2, 1, 1, 0],
        F: [2, 2, 5, 0, 1, 0],
    }[c.pos];
    return Math.round(c.a.reduce((s, v, i) => s + v * weights[i], 0) / 10);
}
async function fetchData(k) {
    if (process.env.SOURCE_CACHE)
        return JSON.parse((0, node_fs_1.readFileSync)(process.env.SOURCE_CACHE + "/" + k.replaceAll("/", "_"), "utf8"));
    let res = await fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/" + k, { signal: AbortSignal.timeout(30000) });
    if (!res.ok)
        throw Error(k + " " + res.status);
    return (await res.json());
}
const limit = (x) => Math.max(1, Math.min(99, Math.round(x)));
async function sync() {
    const stats = new Map(), pool = new Map();
    let date = "";
    for (let [l, league] of Object.entries(exports.leagues)) {
        let list = (await fetchData(l + "/teams?limit=100")).sports[0].leagues[0], year = Number(list.season.year);
        if (!year || list.teams.length < 16)
            throw Error(l);
        const previous = (await fetchData(l + "/teams?season=" + (year - 1) + "&limit=100")).sports[0].leagues[0];
        for (let yearNum of [year, year - 1])
            for (let { team } of (yearNum === year ? list : previous).teams) {
                let t = await fetchData(l + "/teams/" + team.id + "/roster?season=" + yearNum);
                if (yearNum === year &&
                    (!t.athletes?.length || +t.season.year !== year))
                    throw Error(team.displayName);
                if (t.season?.year != yearNum)
                    continue;
                if (yearNum === year && t.timestamp > date)
                    date = t.timestamp;
                for (let p of t.athletes || []) {
                    let id = String(p.id), pos = p.position?.abbreviation;
                    if (!["G", "D", "M", "F"].includes(pos))
                        continue;
                    let s = Object.fromEntries((p.statistics?.splits?.categories || []).flatMap((c) => c.stats.map((x) => [x.name, +x.value || 0])));
                    let minutes = s.minutesPlayed ??
                        s.minutes ??
                        Math.max(0, (s.appearances || 0) * 78 - (s.subIns || 0) * 54);
                    let key = id + "-" + yearNum;
                    let st = {
                        minutes,
                        estimated: s.minutesPlayed == null && s.minutes == null,
                        g: s.totalGoals || 0,
                        ass: s.goalAssists || 0,
                        apps: s.appearances || 0,
                        saves: s.saves || 0,
                        against: s.goalsConceded || 0,
                        f: s.foulsSuffered || 0,
                        shots: s.shotsOnTarget || 0,
                    };
                    if (!stats.has(key) || stats.get(key).minutes < minutes)
                        stats.set(key, st);
                    if (yearNum === year && (!pool.has(id) || pool.get(id).m < minutes))
                        pool.set(id, {
                            id,
                            name: p.displayName,
                            age: p.age,
                            num: p.jersey,
                            pos,
                            league,
                            club: team.displayName,
                            m: minutes,
                            year,
                        });
                }
            }
    }
    let cards = Array.from(pool.values()).map(({ year, m, ...c }) => {
        let now = stats.get(c.id + "-" + year), prev = stats.get(c.id + "-" + (year - 1));
        let sum = (k) => now[k] + (prev?.[k] || 0), minutes = sum("minutes"), per = (k) => (90 * sum(k)) / Math.max(90, minutes);
        let conceded = per("against"), bias = adjustments[Object.values(exports.leagues).indexOf(c.league)] -
            Math.min(4, Math.abs((c.age || 26) - 26) * 0.32);
        let raw = [
            62 + per("f") * 6 + per("shots") * 5,
            62 + per("ass") * 55 + per("f") * 3,
            54 + per("g") * 36 + per("shots") * 10,
            82 - conceded * 9,
            58 + minutes / 240,
            47 +
                (39 * sum("saves")) / Math.max(1, sum("saves") + sum("against")) +
                per("saves") * 2,
        ];
        let core = {
            G: [48, 57, 18, 56, 68, 68],
            D: [67, 64, 43, 70, 72, 12],
            M: [69, 70, 60, 60, 67, 11],
            F: [72, 64, 69, 40, 66, 10],
        }[c.pos];
        let a = raw.map((x, i) => limit(core[i] +
            (((Math.min(102, x) - 66 + bias) * minutes) / (minutes + 720)) *
                (core[i] < 45 ? 0.35 : 1)));
        let card = { ...c, a, stats: { year, now, prev, minutes }, r: 0 };
        card.r = rating(card);
        return card;
    });
    if (!date || cards.length < 2000)
        throw Error("Importação incompleta");
    let data = { date, cards };
    if (process.env.EXPORT_SEED)
        (0, node_fs_1.writeFileSync)("elencos.json", JSON.stringify(data));
    save(data);
    return data;
}
function interval() {
    const d = new Date(), mmdd = d.toISOString().slice(5, 10);
    const window = (process.env.JANELAS || "01-01:03-31,06-01:09-15")
        .split(",")
        .some((x) => {
        let [a, b] = x.split(":");
        return a <= mmdd && mmdd <= b;
    });
    return 86400000 * (window ? 1 : 7);
}
if (require.main === module)
    sync()
        .then((d) => console.log(d.date, d.cards.length))
        .catch((e) => {
        console.error(e);
        process.exitCode = 1;
    });
