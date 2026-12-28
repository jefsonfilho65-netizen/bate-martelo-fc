function invite() {
  let u = new URL(location.href);
  if (info?.lan && ["localhost", "127.0.0.1"].includes(u.hostname))
    u.hostname = info.lan;
  return u.href;
}
const $ = (s) => document.querySelector(s),
  root = $("#root"),
  modal = $("#modal"),
  ls = localStorage;
let state,
  me,
  ws,
  info,
  frame,
  offset = 0,
  lag = 0,
  mode = "create",
  muted = ls.mute === "1",
  audio,
  timeout,
  attempt = 0,
  swap = -1,
  selected,
  prevFrame,
  recv = 0,
  viewIndex = 0,
  points = [],
  manual = false;
let profile = JSON.parse(ls.profile || '{"name":"","team":"","badge":0}'),
  code = new URLSearchParams(location.search).get("sala") || "";
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (x) => "&#" + x.charCodeAt(0) + ";");
const colors = [
  "#d04f39",
  "#273d97",
  "#087048",
  "#93277a",
  "#935123",
  "#4b304f",
  "#157294",
  "#741b22",
  "#34352a",
  "#404486",
  "#ab4535",
  "#245555",
];
const badge = (i) =>
  '<span class="badge" style="--b:' +
  colors[i] +
  '">' +
  ["★", "◆", "M", "B", "V", "S", "▲", "☀", "♠", "✚", "●", "X"][i] +
  "</span>";
const btn = (op, label, cl = "", v = "", off = false) =>
  '<button class="' +
  cl +
  '" data-do="' +
  op +
  '" data-v="' +
  esc(v) +
  '" ' +
  (off ? "disabled" : "") +
  ">" +
  label +
  "</button>";
const pos = { G: "Goleiro", D: "Defensor", M: "Meia", F: "Atacante" };
const date = (s) => new Date(s).toLocaleDateString("pt-BR");
const money = (x) => "R$ " + x;
const row = (x, y) =>
  '<div class="between item"><div>' + x + "</div><b>" + y + "</b></div>";
function sound(f = 570) {
  if (muted) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    let o = audio.createOscillator(),
      v = audio.createGain();
    o.frequency.value = f;
    o.connect(v);
    v.connect(audio.destination);
    v.gain.setValueAtTime(0.08, audio.currentTime);
    v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.16);
    o.start();
    o.stop(audio.currentTime + 0.17);
  } catch {}
}
function theme() {
  document.documentElement.classList.toggle("light", ls.theme === "light");
  $("#sound").textContent = muted ? "Mudo" : "Som";
}
theme();
function toast(s) {
  clearTimeout(timeout);
  $("#toast").textContent = s;
  timeout = setTimeout(() => ($("#toast").textContent = ""), 3100);
}
function popup(title, body) {
  modal.dataset.live = title === "Técnicos" ? "rivals" : "";
  modal.innerHTML =
    '<div class="between"><h2>' +
    title +
    "</h2>" +
    btn("close", "Fechar", "flat") +
    "</div>" +
    body;
  if (!modal.open) modal.showModal();
}
function tutorial(first = false) {
  popup(
    "Como jogar",
    '<h3>01 / Bata o martelo</h3><p>Use +1, +5 e +10 ou digite o total. Passar vale só para o lote atual. Nos últimos 3 s, um lance repõe o relógio em 3 s. Reserve R$ 1 por titular. Tudo aqui é virtual.</p><h3>02 / Monte o time</h3><p>Toque em dois nomes para trocar. Fora da posição, o atleta perde 20%. Escolha a formação e o capitão em 30 s.</p><h3>03 / Ataque para cima</h3><p>Arraste o direcional. Segure passe ou chute para dar força e solte mirando. Sem direção, a mira é automática. Drible perto do marcador para a finta especial de nota 85+. Desarme de perto. Troca seleciona outro atleta próximo.</p><p>Teclado • WASD ou setas, J passe, K chute, L drible, espaço desarme, Q troca. Duas etapas de 2 min. Vence quem somar mais pontos.</p><div class="row">' +
      (first ? btn("skip", "Pular") : "") +
      btn("skip", "Entendi", "primary grow") +
      "</div>",
  );
}
async function home() {
  state = me = frame = null;
  document.body.className = "";
  root.className = "";
  try {
    info = await (await fetch("/clubs")).json();
  } catch {
    return (root.innerHTML = btn("home", "Sem conexão • tentar novamente"));
  }
  root.innerHTML =
    '<section class="hero"><div class="kicker">Futebol de várzea • Ao vivo</div><svg viewBox="0 0 230 260"><path fill="none" stroke="#e0ffa0" stroke-width="3" opacity=".4" d="M8 250V10H220V250ZM8 130H220M52 10V55H174V10"/><circle cx="113" cy="130" r="36" fill="none" stroke="#fff6" stroke-width="3"/><g transform="rotate(47 146 145)" fill="#e0ff65"><path d="M136 100h19v145h-19zM81 63h130v60H81z"/><path d="M87 52v82M205 52v82" stroke="#12392c" stroke-width="6"/></g></svg><h1>BATE<br><span>MARTELO</span><br>FC</h1><small>Seu lance. Seu time. Seu jogo.</small></section><div class="stack">' +
    btn("create", "Criar sala", "primary big") +
    btn("join", "Entrar com código", "big") +
    btn("train", "Treinar contra bots", "big") +
    btn("help", "Como jogar", "flat") +
    '</div><div class="center sub">' +
    info.count +
    " atletas • " +
    info.clubs.length +
    " clubes • " +
    date(info.date) +
    "<br>Moedas virtuais · Sem apostas</div>";
  if (code) {
    if (ls["token" + code] && ls.active === code) connect("join");
    else form("join");
  }
}
function form(op) {
  mode = op;
  root.innerHTML =
    "<h2>" +
    { join: "Entrar na sala", create: "Criar sala", train: "Treino com bots" }[
      op
    ] +
    '</h2><form class="box">' +
    (op === "join"
      ? '<label>Código da sala<input id="code" maxlength="5" value="' +
        esc(code) +
        '" placeholder="ABCDE" required></label>'
      : "") +
    '<label>Apelido<input id="nick" minlength="2" maxlength="16" required value="' +
    esc(profile.name) +
    '"></label><label>Nome do time<input id="team" minlength="2" maxlength="16" required value="' +
    esc(profile.team) +
    '"></label><h3>Escudo</h3><div class="row wrap" id="badges">' +
    colors
      .map((x, i) =>
        btn("badge", badge(i), profile.badge === i ? "active" : "", i),
      )
      .join("") +
    '</div><div class="stack"><button class="primary">Continuar →</button>' +
    btn("home", "Voltar", "flat") +
    "</div></form>";
  $("form").onsubmit = (e) => {
    e.preventDefault();
    code = $("#code")?.value.trim().toUpperCase() || "";
    profile.name = $("#nick").value.trim();
    profile.team = $("#team").value.trim();
    ls.profile = JSON.stringify(profile);
    if (!ls.tut) tutorial(true);
    else connect(mode);
  };
}
function send(op, b = {}) {
  if (ws?.readyState === 1) ws.send(JSON.stringify({ op, ...b }));
}
function connect(op) {
  document.body.className = "";
  root.className = "";
  manual = false;
  root.innerHTML = '<div class="box">Conectando à sala…</div>';
  let s = (ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") + location.host,
  ));
  s.onopen = () => {
    send(op, {
      ...profile,
      code,
      token: op === "join" ? ls["token" + code] : undefined,
    });
    send("ping", { time: Date.now() });
  };
  s.onmessage = (e) => {
    if (ws !== s) return;
    let m = JSON.parse(e.data);
    if (m.error) {
      if (modal.open) modal.close();
      toast(m.error);
      if (!state) {
        manual = true;
        s.close();
        form(op);
      }
      return;
    }
    if (m.pong) {
      lag = (Date.now() - m.pong) / 2;
      offset = m.t + lag - Date.now();
      return;
    }
    if (m.welcome) {
      code = ls.active = m.welcome;
      ls["token" + code] = m.token;
      history.replaceState(null, "", "/?sala=" + code);
      attempt = 0;
      return;
    }
    if (m.frame) {
      if (state?.phase !== "jogo") return;
      if (frame && points.join() != m.frame.score.join()) sound(1150);
      prevFrame = viewIndex === m.index ? frame : null;
      frame = m.frame;
      points = frame.score;
      viewIndex = m.index;
      recv = performance.now();
      showScore(m);
      return;
    }
    if (!m.state) return;
    let old = state;
    state = m.state;
    me = state.ps[state.i];
    if (!old) offset = state.t - Date.now();
    if (old?.phase !== state.phase) {
      modal.close();
      swap = -1;
      frame = null;
      prevFrame = null;
      viewIndex = Math.max(
        0,
        state.pairs?.findIndex((pair) => pair.includes(state.i)) ?? 0,
      );
      sound(810);
      window.scrollTo(0, 0);
    }
    if (old?.auction?.round !== state.auction?.round && $("#value"))
      $("#value").value = "";
    if (old?.auction?.price !== state.auction?.price && state.auction)
      sound(680);
    if (
      old?.emoji[0]?.t !== state.emoji[0]?.t &&
      state.emoji[0] &&
      ls.silent !== "1"
    )
      toast(state.emoji[0].text);
    if (state.phase !== "jogo" || !$("#field")) draw();
    if (
      old?.phase === state.phase &&
      state.phase === "leilão" &&
      modal.open &&
      modal.dataset.live === "rivals"
    )
      popup("Técnicos", rivals());
  };
  s.onclose = (e) => {
    if (s !== ws || manual) return;
    if (e.code === 4001 || !code || attempt++ > 6) {
      toast(e.reason || "Não foi possível conectar");
      leave();
      return;
    }
    toast("Reconectando…");
    setTimeout(
      () => {
        if (s === ws && !manual) {
          state = null;
          connect("join");
        }
      },
      Math.min(4000, 400 * attempt),
    );
  };
}
function leave() {
  manual = true;
  send("leave");
  ws?.close();
  code = ls.active = "";
  history.replaceState(null, "", "/");
  modal.close();
  home();
}
setInterval(() => send("ping", { time: Date.now() }), 3000);
const select = (key, title, values, labels = values) =>
  "<label>" +
  title +
  '<select id="' +
  key +
  '">' +
  values
    .map(
      (v, i) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (state.c[key] === v ? "selected" : "") +
        ">" +
        esc(labels[i]) +
        "</option>",
    )
    .join("") +
  "</select></label>";
function settings() {
  let c = state.c;
  popup(
    "Regras",
    '<div class="grid">' +
      select("n", "Titulares", [5, 7, 11]) +
      select("bench", "Reservas", [0, 1, 2, 3]) +
      select("cash", "Orçamento", [50, 100, 200]) +
      select("time", "Segundos", [5, 10, 15]) +
      select("notes", "Notas", ["Visíveis", "Ocultas", "Após compra"]) +
      select(
        "level",
        "Bots em campo",
        [0, 1, 2],
        ["Fácil", "Médio", "Difícil"],
      ) +
      "</div>" +
      select("mode", "Mercado", [
        "Mundo",
        "Brasileirão",
        "Europa",
        "Só craques",
        "Ligas",
        "Clube",
      ]) +
      select("club", "Para o modo Clube", info.clubs) +
      '<small>Para o modo Ligas</small><div class="grid">' +
      info.leagues
        .map(
          (l) =>
            '<label class="row"><input style="width:44px" type="checkbox" value="' +
            l +
            '" ' +
            (c.leagues.includes(l) ? "checked" : "") +
            ">" +
            l +
            "</label>",
        )
        .join("") +
      "</div>" +
      btn("save", "Aplicar regras", "primary wide"),
  );
}
const botNames = ["Econômico", "Equilibrado", "Gastador", "Caçador de craques"];
function lobby() {
  let { ps, c, id, host } = state,
    boss = id === host;
  return (
    '<div class="between"><div><small>Código da sala</small><div class="num">' +
    code +
    "</div></div>" +
    btn("share", "Convidar + QR", "primary") +
    '</div><div class="box"><div class="between"><h3>' +
    esc(c.mode === "Clube" ? c.club : c.mode) +
    "</h3>" +
    (boss ? btn("config", "Configurar") : "") +
    "</div>" +
    c.n +
    " titulares + " +
    c.bench +
    " reservas • " +
    money(c.cash) +
    " • " +
    c.time +
    " s<br><small>Notas " +
    c.notes.toLowerCase() +
    " · Base de " +
    date(state.date) +
    '</small></div><div class="between"><h3>Técnicos · ' +
    ps.length +
    "/16</h3>" +
    (boss ? btn("bots", "+ Bot", "", "", ps.length >= 16) : "") +
    "</div>" +
    ps
      .map(
        (p) =>
          '<div class="row item">' +
          badge(p.badge) +
          '<div class="grow">' +
          esc(p.name) +
          (p.id === host ? " ★" : "") +
          "<small>" +
          esc(p.team) +
          " · " +
          (p.bot ? "Bot" : p.online ? "Online" : "Desconectado") +
          "</small></div><small>" +
          (p.id === host ? "Anfitrião" : p.ready ? "Pronto" : "Aguarde") +
          "</small>" +
          (boss && p.id !== id ? btn("kick", "Tirar", "flat", p.id) : "") +
          "</div>",
      )
      .join("") +
    '<div class="stack">' +
    (boss
      ? btn(
          "start",
          "Começar leilão",
          "primary big",
          "",
          ps.length < 2 ||
            ps.some((p) => p.id !== id && (!p.ready || !p.online)),
        )
      : me
        ? btn("ready", me.ready ? "Cancelar pronto" : "Estou pronto", "primary")
        : "Plateia") +
    btn("exit", "Sair da sala", "flat") +
    "</div>"
  );
}
function rivals() {
  return state.ps
    .map(
      (p, i) =>
        '<div class="row item">' +
        badge(p.badge) +
        '<div class="grow">' +
        esc(p.name) +
        "<small>" +
        esc(p.team) +
        " • " +
        p.cards.length +
        " atletas</small></div>" +
        btn("roster", money(p.money), "", i) +
        "</div>",
    )
    .join("");
}
function details(c) {
  let s = c.stats;
  popup(
    esc(c.name),
    "<p>" +
      esc(c.club) +
      " • " +
      pos[c.pos] +
      "</p>" +
      (c.a
        ? ["Velocidade", "Passe", "Ataque", "Defesa", "Físico", "Goleiro"]
            .map((k, i) => row(k, c.a[i]))
            .join("")
        : "Notas protegidas") +
      (s
        ? [s.now, s.prev]
            .map((x, i) =>
              x
                ? "<h3>" +
                  (s.year - i) +
                  "</h3>" +
                  x.apps +
                  " jogos • " +
                  x.g +
                  " gols • " +
                  x.ass +
                  " assistências • " +
                  x.saves +
                  " defesas • " +
                  x.minutes +
                  " min" +
                  (x.estimated ? " (estimativa)" : "")
                : "",
            )
            .join("")
        : ""),
  );
}
function auction() {
  let { auction: a, ps } = state,
    c = a.queue[0],
    p = ps[a.leader],
    off = !!a.reason;
  return (
    '<div><div class="between"><div><small>Lote ' +
    a.round +
    ' • <span id="clock"></span></small></div><b>' +
    (me ? "Saldo " + money(me.money) : "Assistindo") +
    "</b>" +
    btn("rivals", "Rivais") +
    '</div><div class="clockbar"><div id="bar"></div></div><div class="card"><div class="rating num">' +
    (c.r ?? "?") +
    "</div>" +
    btn("details", "Ficha", "flat") +
    (c.photo
      ? '<img class="face" alt="' +
        esc(c.name) +
        '" src="' +
        esc(c.photo) +
        '">'
      : '<div class="face">' +
        esc(
          c.name
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join(""),
        ) +
        "</div>") +
    "<h2>" +
    esc(c.name) +
    "</h2><small>" +
    esc(c.club) +
    " · " +
    pos[c.pos] +
    " · " +
    (c.age || "—") +
    " anos · #" +
    esc(c.num || "—") +
    '</small></div><div class="next">A seguir · ' +
    a.queue
      .slice(1)
      .map((x) => esc(x.name))
      .join(" / ") +
    '</div><div class="between"><div><small>Maior lance</small><div class="num">' +
    money(a.price) +
    "</div></div><b>" +
    esc(p?.name || "Aberto") +
    '</b></div><div class="leader">' +
    (a.reason || "Seu limite neste lote • " + money(a.max)) +
    '</div><div class="row bids">' +
    [1, 5, 10]
      .map((x, i) =>
        btn(
          "bid",
          "+" + x + "<small>" + money(a.price + x) + "</small>",
          ["primary", "blue", "gold"][i],
          x + a.price,
          off || x + a.price > a.max,
        ),
      )
      .join("") +
    '</div><div class="row" style="margin:9px 0"><input inputmode="numeric" type="number" class="grow" placeholder="Valor total" id="value">' +
    btn("custom", "Lançar", "", "", off) +
    btn("bid", "Passar", "", 0, off) +
    '</div><div class="row wrap">' +
    (me ? btn("roster", "Meu time · " + me.cards.length, "", state.i) : "") +
    btn("log", "Histórico") +
    btn("emoji", "Emojis") +
    "</div><p>" +
    esc(a.history[0] || "Aguardando o primeiro lance") +
    '</p></div><div style="display:none" class="desk box"><h3>Rivais</h3>' +
    rivals() +
    "</div>"
  );
}
function lineup() {
  if (!me) return '<h2>Escalação • <span id="clock"></span></h2>' + rivals();
  let { layout, c } = state;
  function slot(i) {
    let x = me.cards[i],
      wrong = layout[i] && layout[i].pos !== x.pos;
    return btn(
      "swap",
      esc(x.name.split(" ").at(-1)) +
        "<br>" +
        x.pos +
        " " +
        (x.r ?? "?") +
        (wrong ? " −20%" : "") +
        (me.cap === i ? " C" : ""),
      swap === i ? "active" : wrong ? "gold" : "",
      i,
    );
  }
  return (
    '<div class="between"><h2>Escalação</h2><b id="clock"></b></div><small>Toque em dois nomes para trocar. G • D • M • F</small><div class="row">' +
    { 5: ["2-1-1", "1-1-2"], 7: ["2-3-1", "3-1-2"], 11: ["4-4-2", "4-3-3"] }[
      c.n
    ]
      .map((x, i) => btn("form", x, me.form === i ? "active" : "", i))
      .join("") +
    btn("captain", "Capitão") +
    '</div><div class="pitch">' +
    layout
      .map((x, i) =>
        slot(i).replace(
          "<button",
          '<button style="left:' +
            x.x / 6 +
            "%;top:" +
            Math.min(91, (x.y - 400) / 5) +
            '%"',
        ),
      )
      .join("") +
    '</div><div class="row wrap">' +
    me.cards
      .slice(c.n)
      .map((x, i) => slot(i + c.n))
      .join("") +
    '</div><div class="row wrap">' +
    ["Defensiva", "Equilibrada", "Ofensiva"]
      .map((x, i) => btn("style", x, me.style === i - 1 ? "active" : "", i - 1))
      .join("") +
    "</div>"
  );
}
function table() {
  return (
    "<table><tr><th>#</th><th>Time</th><th>V</th><th>SG</th><th>GP</th><th>Pts</th></tr>" +
    state.table
      .map(
        (r) =>
          "<tr><td>" +
          r.pos +
          "</td><td>" +
          esc(state.ps[r.i].team) +
          "</td><td>" +
          r.w +
          "</td><td>" +
          r.gd +
          "</td><td>" +
          r.gf +
          "</td><th>" +
          r.pts +
          "</th></tr>",
      )
      .join("") +
    "</table>"
  );
}
function final() {
  let { awards: a, ps, results } = state;
  return (
    (a
      ? '<div class="hero"><div class="kicker">Bate Martelo FC · Campeão</div><h2>' +
        esc(a["Campeão"]) +
        "</h2>" +
        btn("image", "Compartilhar resultado", "primary") +
        "</div>" +
        Object.entries(a)
          .slice(1)
          .map(([k, v]) => row(k, esc(v)))
          .join("")
      : '<h2>Próxima rodada · <span id="clock"></span></h2>') +
    table() +
    (a && state.id === state.host
      ? btn("rematch", "Revanche", "primary wide")
      : "") +
    btn("log", "Compras") +
    btn("exit", "Sair") +
    "<h3>Resultados</h3>" +
    results
      .map(([i, j, x, y]) =>
        row(esc(ps[i].team) + " × " + esc(ps[j].team), x + " – " + y),
      )
      .join("")
  );
}
function draw() {
  let phase = state.phase,
    game = phase === "jogo";
  document.body.className = game ? "play" : "";
  root.className = phase === "leilão" ? "auction" : "";
  let value = $("#value"),
    focus = value && document.activeElement === value,
    prev = value?.value;
  root.innerHTML = {
    sala: lobby,
    contagem: () =>
      '<div class="hero center"><h2>Prepare seu lance</h2><h1 id="clock"></h1><small>Moedas virtuais</small></div>',
    leilão: auction,
    escalação: lineup,
    jogo: arena,
    pausa: final,
    fim: final,
  }[phase]();
  if (game) controls();
  if ($("#value") && prev) {
    $("#value").value = prev;
    if (focus) $("#value").focus();
  }
  clock();
}
let oldClock;
function clock() {
  if (!state || !$("#clock")) return;
  let t = Math.max(0, (state.end - Date.now() - offset) / 1000),
    bar = $("#bar");
  $("#clock").textContent = bar
    ? t.toFixed(1).replace(".", ",") + " s"
    : Math.ceil(t) + (state.phase === "contagem" ? "" : " s");
  if (bar) {
    bar.style.width = Math.min(100, (100 * t) / state.c.time) + "%";
    bar.style.background = t <= 3 ? "#ff765e" : t <= 5 ? "#ffbd4a" : "#70d991";
  }
  if (t <= 3 && oldClock !== Math.ceil(t)) sound(340);
  oldClock = Math.ceil(t);
}
setInterval(clock, 70);
function shareImage() {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1350;
  let g = c.getContext("2d");
  g.fillStyle = "#11392b";
  g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = "#dcff62";
  g.font = "bold 60px sans-serif";
  g.fillText("BATE MARTELO FC", 60, 110);
  Object.entries(state.awards).forEach(([k, v], i) => {
    g.font = "bold 29px sans-serif";
    g.fillStyle = "#b1d4bb";
    g.fillText(k.toUpperCase(), 60, 240 + 175 * i);
    g.fillStyle = i ? "#fff" : "#dcff62";
    g.font = "bold 58px sans-serif";
    g.fillText(v, 60, 315 + 175 * i, 960);
  });
  c.toBlob(async (b) => {
    let files = [new File([b], "Campeonato.png", { type: b.type })];
    if (navigator.canShare?.({ files }))
      try {
        await navigator.share({ files });
        return;
      } catch {}
    let a = document.createElement("a");
    a.download = "Campeonato.png";
    a.href = URL.createObjectURL(b);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
}
document.addEventListener("click", async (e) => {
  let b = e.target.closest("[data-do]");
  if (!b) return;
  e.preventDefault();
  let { do: op, v } = b.dataset,
    n = Number(v);
  if (op !== "sound") sound();
  switch (op) {
    case "home":
      if (state) popup("Sair da sala?", btn("exit", "Confirmar saída", "gold"));
      else {
        code = "";
        home();
      }
      break;
    case "exit":
      leave();
      break;
    case "help":
      tutorial();
      break;
    case "close":
      modal.close();
      break;
    case "skip":
      modal.close();
      if (!ls.tut && $("form")) connect(mode);
      ls.tut = "1";
      break;
    case "theme":
      ls.theme = ls.theme === "light" ? "dark" : "light";
      theme();
      break;
    case "sound":
      muted = !muted;
      ls.mute = +muted;
      theme();
      break;
    case "create":
    case "join":
    case "train":
      form(op);
      break;
    case "badge":
      profile.badge = n;
      document
        .querySelectorAll("#badges button")
        .forEach((x) => x.classList.toggle("active", x === b));
      break;
    case "config":
      settings();
      break;
    case "save": {
      let c = {};
      for (let k in state.c)
        if (k !== "leagues")
          c[k] =
            typeof state.c[k] === "number"
              ? +$("#" + k).value
              : $("#" + k).value;
      c.leagues = Array.from(modal.querySelectorAll("input:checked")).map(
        (x) => x.value,
      );
      if (c.mode === "Ligas" && !c.leagues.length)
        return alert("Marque uma liga");
      send("config", { c });
      modal.close();
      break;
    }
    case "bots":
      popup(
        "Perfil do bot",
        '<div class="stack">' +
          botNames.map((x, i) => btn("bot", x, "", i)).join("") +
          "</div>",
      );
      break;
    case "bot":
      send(op, { kind: n });
      modal.close();
      break;
    case "kick":
      send(op, { id: v });
      break;
    case "share":
      popup(
        "Convide a galera",
        '<div class="center"><h2>' +
          code +
          '</h2><img alt="QR da sala" src="/qr?link=' +
          encodeURIComponent(invite()) +
          '"><input readonly value="' +
          esc(invite()) +
          '">' +
          btn("copy", "Compartilhar", "primary wide") +
          "</div>",
      );
      break;
    case "copy":
      try {
        if (navigator.share) await navigator.share({ url: invite() });
        else {
          await navigator.clipboard.writeText(invite());
          b.textContent = "Copiado";
        }
      } catch {
        modal.querySelector("input").select();
      }
      break;
    case "bid":
    case "custom": {
      let value = op === "bid" ? n : +$("#value").value;
      if (op === "custom" && value <= 0) return toast("Digite o valor total");
      send("bid", { round: state.auction.round, value });
      $("#value").value = "";
      break;
    }
    case "details":
      details(state.auction.queue[0]);
      break;
    case "rivals":
      popup("Técnicos", rivals());
      break;
    case "roster":
      selected = state.ps[n];
      popup(
        esc(selected.team),
        selected.cards
          .map((x, i) =>
            btn(
              "card",
              esc(x.name) + " · " + x.pos + " · " + (x.r ?? "?"),
              "wide",
              i,
            ),
          )
          .join("") || "<p>Nenhuma compra</p>",
      );
      break;
    case "card":
      details(selected.cards[n]);
      break;
    case "log":
      popup(
        "Histórico",
        [...(state.auction?.history || []), ...(state.history || [])]
          .filter((x, i, a) => a.indexOf(x) === i)
          .map((x) => "<p>" + esc(x) + "</p>")
          .join("") || "Sem lances",
      );
      break;
    case "emoji":
      popup(
        "Torcida",
        '<div class="row wrap">' +
          ["🔥", "⚽", "👏", "😂", "🤝"]
            .map((x) => btn("react", x, "", x))
            .join("") +
          btn(
            "silence",
            ls.silent === "1" ? "Ouvir torcida" : "Silenciar emojis",
          ) +
          "</div>",
      );
      break;
    case "react":
      send("emoji", { v });
      modal.close();
      break;
    case "silence":
      ls.silent = ls.silent === "1" ? "0" : "1";
      modal.close();
      break;
    case "swap":
      if (swap < 0) swap = n;
      else {
        send("swap", { a: swap, b: n });
        swap = -1;
      }
      draw();
      break;
    case "captain":
      popup(
        "Capitão",
        me.cards
          .slice(0, state.c.n)
          .map((x, i) => btn("cap", esc(x.name), "wide", i))
          .join(""),
      );
      break;
    case "form":
    case "cap":
    case "style":
    case "watch":
      swap = -1;
      send(op, { v: n });
      modal.close();
      break;
    case "menu":
      popup(
        "Rodada " + (state.round + 1),
        table() +
          '<div class="stack">' +
          state.pairs
            .map(([i, j], k) =>
              btn(
                "watch",
                esc(state.ps[i].team) +
                  " " +
                  (scores[k]?.join(" × ") || "×") +
                  " " +
                  esc(state.ps[j].team),
                "",
                k,
                playing(),
              ),
            )
            .join("") +
          btn("sound", "Alternar som") +
          btn("help", "Como jogar") +
          btn("exit", "Sair") +
          "</div>",
      );
      break;
    case "image":
      shareImage();
      break;
    default:
      send(op);
  }
});
let dir = [0, 0],
  keys = new Set(),
  held = {},
  scores = [];
const playing = () => state?.pairs?.some((x) => x.includes(state.i));
function arena() {
  return (
    '<div class="arena"><div class="row score"><span class="grow" id="a"></span><div><strong id="goals">0 × 0</strong><br><small id="time"></small></div><span class="grow" id="b"></span>' +
    btn("menu", "Jogos") +
    '</div><canvas id="field" width="600" height="900"></canvas>' +
    (playing()
      ? '<div class="pad"><div class="stick"><i></i></div><div class="actions">' +
        ["Passe", "Chute", "Drible", "Desarme", "Troca"]
          .map(
            (x, i) =>
              '<button data-key="' +
              x.toLowerCase() +
              '" class="' +
              ["blue", "primary", "gold", "", ""][i] +
              '">' +
              x +
              "</button>",
          )
          .join("") +
        "</div></div>"
      : '<div class="sub">Arquibancada · Jogos para trocar de jogo</div>') +
    "</div>"
  );
}
function showScore(m) {
  scores = m.scores;
  let [i, j] = state.pairs[m.index];
  $("#a").textContent = "● " + state.ps[i].team;
  $("#b").textContent = state.ps[j].team + " ◆";
  $("#a").style.color = document.documentElement.className
    ? "#076b76"
    : "#6ceafa";
  $("#b").style.color = document.documentElement.className
    ? "#ad4121"
    : "#ffa479";
  $("#goals").textContent = frame.score.join(" × ");
  let t = Math.ceil((3000 - (Math.max(0, frame.tick - 1) % 3000) - 1) / 25);
  $("#time").textContent =
    (frame.tick > 3000 ? "2º" : "1º") +
    " • " +
    Math.floor(t / 60) +
    ":" +
    String(t % 60).padStart(2, "0");
}
function flip() {
  return state?.i >= 0 && state.pairs?.[viewIndex]?.[1] === state.i ? -1 : 1;
}
function move(key, power) {
  if (state?.phase !== "jogo" || !playing()) return;
  let [x, y] = dir,
    k = flip() / Math.max(1, Math.hypot(x, y));
  send("move", { x: x * k, y: y * k, key, power });
}
setInterval(() => {
  if (dir[0] || dir[1]) move();
}, 100);
function action(key, down) {
  if (down) {
    held[key] = performance.now();
    if (!["chute", "passe"].includes(key)) move(key);
  } else if (held[key] != null) {
    if (["chute", "passe"].includes(key)) {
      move(key, Math.min(1, (performance.now() - held[key]) / 750));
      sound(270);
    }
    delete held[key];
  }
}
function controls() {
  dir = [0, 0];
  held = {};
  keys.clear();
  let pad = $(".stick");
  if (!pad) return;
  let pointer,
    lastMove = 0;
  function update(e) {
    if (pointer !== e.pointerId) return;
    let r = pad.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2,
      d = Math.max(37, Math.hypot(x, y));
    dir = [x / d, y / d];
    pad.firstChild.style.transform =
      "translate(" + (37 * x) / d + "px," + (37 * y) / d + "px)";
    if (performance.now() - lastMove >= 45) {
      move();
      lastMove = performance.now();
    }
  }
  pad.onpointerdown = (e) => {
    pointer = e.pointerId;
    pad.setPointerCapture(pointer);
    update(e);
  };
  pad.onpointermove = update;
  pad.onlostpointercapture = () => {
    pointer = null;
    dir = [0, 0];
    pad.firstChild.style.transform = "";
    move();
  };
  document.querySelectorAll("[data-key]").forEach((el) => {
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      el.classList.add("held");
      action(el.dataset.key, true);
    };
    el.onlostpointercapture = () => {
      el.classList.remove("held");
      action(el.dataset.key, false);
    };
  });
}
window.onkeydown = window.onkeyup = (e) => {
  if (state?.phase !== "jogo" || modal.open || e.repeat) return;
  let down = e.type === "keydown",
    k = e.key.toLowerCase(),
    a = { j: "passe", k: "chute", l: "drible", " ": "desarme", q: "troca" }[k];
  if (a) {
    e.preventDefault();
    action(a, down);
    return;
  }
  if (
    ![
      "a",
      "s",
      "d",
      "w",
      "arrowup",
      "arrowdown",
      "arrowright",
      "arrowleft",
    ].includes(k)
  )
    return;
  e.preventDefault();
  down ? keys.add(k) : keys.delete(k);
  const has = (a, b) => Number(keys.has(a) || keys.has(b));
  dir = [
    has("d", "arrowright") - has("a", "arrowleft"),
    has("s", "arrowdown") - has("w", "arrowup"),
  ];
  move();
};
window.onblur = () => {
  dir = [0, 0];
  keys.clear();
  held = {};
  move();
};
function paint(now) {
  requestAnimationFrame(paint);
  let field = $("#field");
  if (!field || !frame) return;
  let ctx = field.getContext("2d"),
    pair = state.pairs[viewIndex],
    n = state.c.n;
  if (!pair) return;
  const circle = (x, y, r, fill, stroke) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  };
  let mirror = flip() === -1;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fff9";
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? "#207647" : "#217e4e";
    ctx.fillRect(0, 75 * i, 600, 75);
  }
  ctx.strokeRect(2, 2, 596, 896);
  ctx.strokeRect(0, 450, 600, 1);
  circle(300, 450, 81, null, "#fff9");
  for (let y of [0, 900]) {
    let d = y ? -1 : 1;
    ctx.strokeRect(130, y, 340, 145 * d);
    ctx.strokeRect(215, y, 170, 49 * d);
    ctx.fillStyle = "white";
    ctx.fillRect(215, y, 170, 9 * d);
    circle(300, y + 105 * d, 4, "white");
  }
  let dt = Math.min(1, (now - recv) / 40),
    predict = Math.min(1.6, lag / 40);
  const lerp = (a, b) =>
    b + Math.max(-10, Math.min(10, (b - a) * (dt - 1 + predict)));
  frame.units.forEach(([x, y, dash], i) => {
    let a = prevFrame?.units[i];
    if (a && !frame.freeze) {
      x = lerp(a[0], x);
      y = lerp(a[1], y);
    }
    if (mirror) {
      x = 600 - x;
      y = 900 - y;
    }
    let side = +(i >= n),
      team = state.ps[pair[side]],
      idx = i % n,
      c = team.cards[idx],
      active = frame.sel[side] === i && pair[side] === state.i;
    if (active || dash) circle(x, y, 23, null, dash ? "#ffd878" : "#efff54");
    circle(x, y + 4, 18, "#0b291c77");
    circle(
      x,
      y,
      16,
      idx === 0 ? (side ? "#ffa358" : "#70a2ff") : side ? "#ff9463" : "#6ceafa",
      "#123635",
    );
    ctx.textAlign = "center";
    ctx.font = "bold 18px system-ui";
    ctx.fillStyle = "#13232a";
    ctx.fillText(
      (team.cap === idx ? "C" : "") + (c.num || idx + 1),
      x,
      y + 6,
      29,
    );
    if (active || frame.owner === i) {
      ctx.font = "bold 19px system-ui";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#102c20";
      let label = c.name.split(" ").at(-1);
      let xx = Math.max(65, Math.min(535, x)),
        yy = y < 50 ? y + 40 : y - 27;
      ctx.strokeText(label, xx, yy, 130);
      ctx.fillStyle = "white";
      ctx.fillText(label, xx, yy, 130);
      ctx.lineWidth = 3;
    }
  });
  let { x, y } = frame.ball;
  if (prevFrame && !frame.freeze) {
    x = lerp(prevFrame.ball.x, x);
    y = lerp(prevFrame.ball.y, y);
  }
  if (mirror) {
    x = 600 - x;
    y = 900 - y;
  }
  circle(x, y, 10, "white", "#17261f");
  circle(x, y, 4, "#152e25");
  if (frame.freeze) {
    ctx.fillStyle = "#10281ee8";
    ctx.fillRect(90, 379, 420, 58);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 28px system-ui";
    ctx.fillText(
      frame.tick <= 20
        ? "Bola em jogo"
        : frame.tick >= 3001 && frame.tick < 3042
          ? "2º tempo"
          : "GOL!",
      300,
      417,
    );
  }
  let charge = held.chute ?? held.passe;
  if (charge) {
    ctx.fillStyle = "#dcff62";
    ctx.fillRect(100, 870, 400 * Math.min(1, (now - charge) / 750), 10);
  }
}
requestAnimationFrame(paint);
home();
