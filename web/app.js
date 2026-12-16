"use strict";
const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const link = (url, title) =>
  /^https?:\/\//i.test(url)
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`
    : esc(title);
const num = (n, d = 2) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-IN", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      })
    : "—";
const pct = (x, d = 2) => (Number.isFinite(x) ? num(x * 100, d) + "%" : "—");
const signed = (x, d = 2) =>
  Number.isFinite(x)
    ? `<span class="${x < 0 ? "down" : "up"}">${x > 0 ? "+" : ""}${pct(x, d)}</span>`
    : "—";
const price = (n, s = symbol) =>
  (s.startsWith("^") || !Number.isFinite(n) ? "" : "₹") + num(n);
const fmtDate = (s, year = false) =>
  s
    ? new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        ...(year ? { year: "numeric" } : {}),
      })
    : "—";
const stamp = (s) => (s ? fmtDate(s) + " · " + s.slice(11, 16) : "—");
const err = (e) => `<div class="error">${esc(e.message || e)}</div>`;
const loading = (msg = "Loading data") =>
  `<div class="loading">${esc(msg)}…</div>`;
const icons = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  markets: "M3 19V5M3 19h18M6 14l4-5 4 3 7-8M17 4h4v4",
  news: "M4 6H2v13a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2V3H6v16a2 2 0 0 1-2 2 M10 8h7 M10 12h7 M10 16h4",
  world:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2Q2 12 12 22Q22 12 12 2",
  policy: "M2 8l10-6 10 6H2z M5 11v7M12 11v7M19 11v7M2 21h20",
  flows: "M2 7h19l-5-5 M22 17H3l5 5",
  deals: "M4 4h16v16H4z M8 8h8M8 12h4 M8 16h6",
  options: "M5 2v7M5 16v6M2 9h6v7H2z M18 2v3M15 5h6v8h-6z M18 13v9",
  risk: "M20 14H10V4a9 9 0 1 0 10 10z M14 2v8h8a9 9 0 0 0-8-8z",
  alerts: "M3 17h18c-2-2-3-3-3-8a6 6 0 1 0-12 0c0 5-1 6-3 8M10 21q2 2 4 0",
  chat: "M12 3Q12 12 21 12Q12 12 12 21Q12 12 3 12Q12 12 12 3zM20 2v5M17.5 4.5h5",
  data: "M3 6c0-5 18-5 18 0s-18 5-18 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0",
  star: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  search: "M17 17l5 5M19 10.5a8.5 8.5 0 1 0-17 0 8.5 8.5 0 1 0 17 0",
  menu: "M3 6h18M3 12h18M3 18h18",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14 M5 19L19 5",
  model: "M3 5h18v14H3zM6 13h3l2-4 3 6 2-4h2",
};
function ico(k, size = 18, fill = false) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="${fill ? "currentColor" : "none"}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
}
const pages = {
  overview: "Overview",
  markets: "Stock screener",
  world: "Global markets",
  news: "Company news",
  policy: "Policy watch",
  flows: "FII & DII flows",
  deals: "Bulk & block deals",
  options: "Options chain",
  model: "Model evaluation",
  risk: "Portfolio risk",
  alerts: "Price alerts",
  chat: "Ask StockIntel",
  data: "Data sources",
};
const groups = { overview: "Markets", news: "Research", risk: "Workspace" };
const indices = ["^NSEI", "^BSESN", "^NSEBANK", "^INDIAVIX"];
const stocks = [
  "RELIANCE.NS",
  "TATASTEEL.NS",
  "TCS.NS",
  "HDFCBANK.NS",
  "INFY.NS",
  "ONGC.NS",
  "ICICIBANK.NS",
  "SBIN.NS",
  "ITC.NS",
  "BHARTIARTL.NS",
  "ETERNAL.NS",
  "LT.NS",
  "WIPRO.NS",
  "SUZLON.NS",
  "ADANIPOWER.NS",
];
let page = "overview",
  mode = new URLSearchParams(location.search).has("sample")
    ? "sample"
    : new URLSearchParams(location.search).has("broker")
      ? "broker"
      : "yahoo",
  symbol = localStorage.getItem("si-symbol") || "RELIANCE.NS",
  config = {},
  epoch = 0,
  watch =
    JSON.parse(localStorage.getItem("si-watch") || "null") ||
    stocks.slice(1, 6),
  period = "3M",
  style = "Line",
  tab = "Technicals",
  h = 1,
  stock = null,
  quote = null,
  minute = null,
  plotObserver = null,
  source = "online",
  expiry = "",
  chat = [],
  alertLog = [],
  toastTimer;
const sample = () => mode === "sample";
const session = () => symbol + "-" + mode;
const box = (title, content, extra = "") =>
  `<section class="box"><div class="row between"><h2>${title}</h2>${extra}</div>${content}</section>`;
const stats = (items) =>
  `<div class="stats">${items.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>`;
const cards = (items) =>
  `<div class="grid">${items.map(([k, v]) => `<section class="box"><small>${k}</small><div class="big">${v}</div></section>`).join("")}</div>`;
const table = (heads, rows) =>
  `<div class="scroll"><table><thead><tr>${heads.map((k) => `<th>${k}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const seg = (k, opts, value) =>
  `<div class="seg">${opts.map((x) => `<button class="${x === value ? "active" : ""}" data-${k}="${esc(x)}">${esc(x)}</button>`).join("")}</div>`;
const openStock = (s) =>
  `<button class="link" data-symbol="${esc(s)}">${esc(s)}</button>`;
const action = (id, title) =>
  `<button class="link" data-page="${id}">${title} ${ico("arrow", 15)}</button>`;
const shell = (html) =>
  ($("content").innerHTML = `<div class="stack">${html}</div>`);
function toast(msg) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 5000);
}
async function api(route, args = {}) {
  const r = await fetch("/api/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-StockIntel": "2" },
    body: JSON.stringify({ mode, symbol, ...args }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Local server unavailable.");
  return data;
}
async function mount(id, route, params, render, msg, after, fail) {
  const target = $(id);
  if (!target) return;
  const key = Symbol();
  target.key = key;
  target.innerHTML = loading(msg);
  try {
    const data = await api(route, params);
    if ($(id) !== target || key !== target.key) return;
    target.innerHTML = render(data);
    if (after) after(data);
  } catch (e) {
    if (target === $(id) && key === target.key) {
      target.innerHTML = err(e);
      if (fail) fail(e);
    }
  }
}
$("searchicon").innerHTML = ico("search");
$("hamburger").innerHTML = ico("menu");
$("bell").innerHTML = ico("alerts");
$("hamburger").onclick = () => document.body.classList.toggle("open");
$("veil").onclick = () => document.body.classList.remove("open");
$("feed").value = mode;
function changeFeed(value) {
  mode = value;
  $("feed").value = mode;
  history.replaceState({}, "", "/");
  chat = [];
  alertLog = [];
  source = "online";
  expiry = "";
  go(page);
  checkAlerts(true);
  if (!sample()) refreshDirectory(false);
}
$("feed").onchange = (e) => changeFeed(e.target.value);
function pick(s) {
  symbol = s;
  localStorage.setItem("si-symbol", s);
  $("results").hidden = true;
  $("query").value = "";
  $("query").blur();
  chat = [];
  expiry = "";
  go(
    ["news", "options", "world", "model", "alerts", "chat", "risk"].includes(
      page,
    )
      ? page
      : "overview",
  );
}
let searchId = 0;
async function search() {
  const key = ++searchId,
    q = $("query").value.trim(),
    results = $("results");
  results.hidden = false;
  try {
    const matches = await api("search", { q });
    if (searchId !== key) return;
    results.innerHTML =
      matches
        .map(
          (x) =>
            `<button data-symbol="${esc(x.symbol)}"><b>${esc(x.symbol)}</b><small>${esc(x.name)}</small></button>`,
        )
        .join("") ||
      '<div class="hint">Enter a ticker with .NS or .BO and press Enter.</div>';
  } catch (e) {
    results.innerHTML = err(e);
  }
}
$("query").onfocus = search;
$("query").oninput = search;
$("query").onkeydown = async (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const q = e.target.value.trim().toUpperCase();
    if (/^[A-Z0-9&_.-]+\.(NS|BO)$/.test(q) || indices.includes(q))
      return pick(q);
    try {
      const x = await api("search", { q });
      if (x[0]) pick(x[0].symbol);
      else toast("Enter the exchange suffix, for example TCS.NS.");
    } catch (e) {
      toast(e.message);
    }
  }
};
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
    e.preventDefault();
    $("query").focus();
  }
  if (e.key === "Escape") {
    $("results").hidden = true;
    $("query").blur();
    document.body.classList.remove("open");
  }
});
document.addEventListener("click", (e) => {
  if (!$("searchbox").contains(e.target)) $("results").hidden = true;
  const el = e.target.closest("button");
  if (!el) return;
  const d = el.dataset;
  if (d.page) go(d.page);
  if (d.symbol) pick(d.symbol);
  if (d.feed) changeFeed(d.feed);
  if (d.period) {
    period = d.period;
    renderGraph();
  }
  if (d.style) {
    style = d.style;
    renderGraph();
  }
  if (d.tab) {
    tab = d.tab;
    details();
  }
  if (d.h) {
    h = parseInt(d.h);
    page === "model" ? evaluation() : outlook();
  }
  if (d.watch) toggleWatch(d.watch);
  if (d.remove) removeAlert(d.remove);
  if (d.prompt) {
    $("ask").value = d.prompt;
    $("askForm").requestSubmit();
  }
});
function spark(vals, green = true) {
  let lo = Math.min(...vals),
    hi = Math.max(...vals),
    a = vals.map((v, i) => [
      (i * 100) / (vals.length - 1),
      34 - ((v - lo) / (hi - lo || 1)) * 30,
    ]);
  let points = "M" + a.map((p) => p.join(",")).join(" L"),
    color = green ? "#05a587" : "#eb516e";
  return `<svg class="spark" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true"><path d="${points}V38H0Z" fill="${color}" opacity=".08"/><path d="${points}" fill="none" vector-effect="non-scaling-stroke" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"/></svg>`;
}
function chart(id, rows, candle = false, intra = false) {
  const box = $(id);
  if (!box) return;
  if (!rows?.length) {
    box.innerHTML = err("No chart data.");
    return;
  }
  box.innerHTML =
    '<canvas aria-label="Price and volume history"></canvas><div class="tooltip" hidden></div>';
  const canvas = box.firstChild,
    ctx = canvas.getContext("2d"),
    tip = box.lastChild;
  let w,
    height,
    cursor = null;
  function draw() {
    const scale = window.devicePixelRatio || 1;
    w = box.clientWidth;
    height = box.clientHeight;
    if (!w) return;
    canvas.width = w * scale;
    canvas.height = height * scale;
    ctx.scale(scale, scale);
    const hi = rows.map((r) => (candle && r[2] != null ? r[2] : r[4])),
      lo = rows.map((r) => (candle && r[3] != null ? r[3] : r[4]));
    const max = Math.max(...hi),
      min = Math.min(...lo),
      span = max - min || 0.001 * max || 1;
    const W = w - 67,
      H = height - 76,
      n = rows.length,
      V = Math.max(...rows.map((r) => r[5] || 0), 1),
      X = (i) => 5 + ((W - 10) * i) / (n - 1 || 1),
      Y = (v) => 15 + (H * (max - v)) / span;
    const color = rows[n - 1][4] >= rows[0][4] ? "#00997d" : "#dd4864";
    function line(x, y, b, c, col, lw = 1) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(b, c);
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.font = '11px "Segoe UI",Arial';
    ctx.fillStyle = "#778899";
    for (let i = 0; i <= 4; i++) {
      let y = 15 + (H * i) / 4;
      ctx.setLineDash([4, 4]);
      line(1, y, W, y, "#e2e9ef");
      ctx.setLineDash([]);
      ctx.fillText(num(max - (span * i) / 4, span > 50 ? 0 : 2), W + 8, y + 4);
    }
    let ticks = Math.min(w > 460 ? 6 : 4, n);
    for (let i = 0; i < ticks; i++) {
      let k = Math.round(((n - 1) * i) / (ticks - 1 || 1));
      let label = intra ? rows[k][0].slice(11) : fmtDate(rows[k][0], n > 300);
      ctx.fillText(
        label,
        Math.max(
          1,
          X(k) - (ctx.measureText(label).width * i) / (ticks - 1 || 1),
        ),
        height - 4,
      );
    }
    if (!candle) {
      ctx.beginPath();
      rows.forEach((r, i) =>
        i ? ctx.lineTo(X(i), Y(r[4])) : ctx.moveTo(X(i), Y(r[4])),
      );
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.lineTo(X(n - 1), H + 29);
      ctx.lineTo(5, H + 29);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 8, 0, H + 29);
      grad.addColorStop(0, color + "33");
      grad.addColorStop(1, color + "00");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(X(n - 1), Y(rows[n - 1][4]), 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    const bw = Math.max(0.7, Math.min(12, ((W - 10) / n) * 0.66));
    rows.forEach(([t, o, hi, lo, c, v], i) => {
      let x = X(i),
        col = c >= (o ?? c) ? "#0aa987" : "#e5506b";
      ctx.fillStyle = col + "65";
      ctx.fillRect(x - bw / 2, height - 28, bw, (-(v || 0) / V) * 25);
      if (candle && [o, hi, lo].every(Number.isFinite)) {
        line(x, Y(hi), x, Y(lo), col);
        ctx.fillStyle = col;
        ctx.fillRect(
          x - bw / 2,
          Math.min(Y(o), Y(c)),
          bw,
          Math.max(1, Math.abs(Y(c) - Y(o))),
        );
      }
    });
    if (cursor !== null) {
      const i = Math.max(
          0,
          Math.min(n - 1, Math.round(((cursor - 5) / (W - 10)) * (n - 1))),
        ),
        [t, o, hi, lo, c, v] = rows[i],
        x = X(i);
      ctx.setLineDash([3, 3]);
      line(x, 5, x, height - 26, "#8e9eaa");
      line(3, Y(c), W, Y(c), "#95a3ad");
      tip.hidden = false;
      tip.innerHTML = `<b>${esc(t)}</b><br>Close &nbsp;${num(c)}${o == null ? "" : `<br>Open &nbsp;${num(o)}<br>High &nbsp;${num(hi)}<br>Low &nbsp;${num(lo)}<br>Volume &nbsp;${num(v, 0)}`}`;
      tip.style.left =
        Math.max(
          0,
          Math.min(
            w - tip.offsetWidth,
            x > w * 0.48 ? x - tip.offsetWidth - 10 : x + 14,
          ),
        ) + "px";
    }
  }
  canvas.onpointermove = (e) => {
    cursor = e.offsetX;
    draw();
  };
  canvas.onpointerleave = () => {
    cursor = null;
    tip.hidden = true;
    draw();
  };
  plotObserver?.disconnect();
  plotObserver = new ResizeObserver(draw);
  plotObserver.observe(box);
  draw();
}

function overview() {
  stock = quote = minute = null;
  $("content").innerHTML =
    `<div class="tilegrid" id="tiles"></div><div class="dashboard">
 <div class="stack maincol"><section class="box" id="stock"></section><section class="box" id="details"></section><section class="box"><div class="row between"><h2>Latest headlines</h2>${action("news", "All news")}</div><div id="headlines"></div></section></div>
 <div class="stack rightcol"><section class="box outlook" id="outlook"></section><section class="box watchbox"><div class="row between"><h2>Watchlist</h2>${action("markets", "Compare")}</div><div class="list" id="watch"></div></section></div></div>`;
  mount(
    "tiles",
    "list",
    { symbols: indices },
    (d) =>
      indices
        .map((s, i) => {
          let x = d[s];
          return `<button class="tile" data-symbol="${s}" title="${x ? "Daily close · " + esc(x.asOf) : "No daily history"}"><h3>${["NIFTY 50", "SENSEX", "BANK NIFTY", "INDIA VIX"][i]} <small>· ${fmtDate(x?.asOf)}</small></h3><div class="big">${num(x?.price)}</div><div class="subprice">${x ? signed(x.change) : "Unavailable"}</div>${x ? spark(x.spark, x.change >= 0) : ""}</button>`;
        })
        .join(""),
    "Loading indices",
  );
  mount(
    "stock",
    "snapshot",
    {},
    (x) => {
      stock = x;
      return `<div class="row between"><div class="company grow"><div class="avatar">${esc(x.name[0])}</div><div><h2>${esc(x.name)}</h2><small>${esc(symbol)} · ${symbol.startsWith("^") ? "Index" : symbol.endsWith(".BO") ? "BSE" : "NSE"}</small></div></div><div class="row"><button class="iconbtn" id="star" aria-label="Toggle watchlist" data-watch="${esc(symbol)}">${ico("star", 17, watch.includes(symbol))}</button><button class="smallbtn" data-page="alerts">${ico("alerts", 15)} Set alert</button></div></div>
 <div id="last"></div><div id="controls"></div><div id="graph"></div><div id="ohlc"></div>`;
    },
    "Loading price history",
    () => {
      last();
      renderGraph();
      details();
    },
    () => {
      $("stock").insertAdjacentHTML(
        "afterbegin",
        "<h2>" + esc(symbol) + '</h2><div id="last"></div>',
      );
      last();
      $("stock").insertAdjacentHTML(
        "beforeend",
        '<button data-feed="sample">Explore sample mode</button>',
      );
      $("details").innerHTML =
        '<h3>Intraday price</h3><div id="fallback"></div>';
      mount(
        "fallback",
        "minute",
        {},
        (r) =>
          '<div class="plot" id="minuteFallback"></div><small>One-minute bars · ' +
          esc(r.at(-1)[0]) +
          " IST</small>",
        "Requesting minute bars",
        (r) => chart("minuteFallback", r, false, true),
      );
    },
  );
  refreshQuote();
  watchlist();
  outlook();
  mount(
    "headlines",
    "headlines",
    {},
    (n) => headlines(n, 3),
    "Finding headlines",
  );
}
function watchlist() {
  if (!watch.length) {
    $("watch").innerHTML =
      '<p class="muted">Use the star on a stock to add it here.</p>';
    return;
  }
  mount(
    "watch",
    "list",
    { symbols: watch },
    (d) =>
      watch
        .map((s) => {
          const x = d[s];
          return `<button class="watch" data-symbol="${esc(s)}"><div class="left"><b>${esc(s.split(".")[0])}</b><small>${fmtDate(x?.asOf)} · ${esc(x?.name || s)}</small></div>${x ? spark(x.spark, x.change >= 0) : "<i></i>"}<div class="right"><b>${num(x?.price)}</b><small>${x ? signed(x.change) : "Unavailable"}</small></div></button>`;
        })
        .join(""),
    "Loading watchlist",
  );
}
function toggleWatch(s) {
  if (watch.includes(s)) watch = watch.filter((x) => x !== s);
  else if (watch.length >= 15)
    return toast("Watchlist limit reached. Remove a symbol first.");
  else watch.unshift(s);
  localStorage.setItem("si-watch", JSON.stringify(watch));
  if ($("star")) $("star").innerHTML = ico("star", 17, watch.includes(symbol));
  if (page === "overview") watchlist();
  if (page === "markets") screener();
}
let quoteError = "",
  quoteRequest = 0;
async function refreshQuote() {
  const id = ++quoteRequest;
  if (page !== "overview") return;
  quoteError = "";
  try {
    const q = await api("quote");
    if (id !== quoteRequest) return;
    quote = q;
    if (!q) quoteError = "Minute price unavailable.";
  } catch (e) {
    if (id !== quoteRequest) return;
    quote = null;
    quoteError = e.message;
  }
  last();
}
function last() {
  if (!$("last")) return;
  if (!stock) {
    const q = quote;
    $("last").innerHTML = q
      ? '<div class="big">' +
        price(q.price) +
        "</div><small>" +
        esc(q.source) +
        " · " +
        stamp(q.time) +
        " IST</small>"
      : esc(quoteError || "Waiting for a quote…");
    return;
  }
  const q = quote && quote.time.slice(0, 10) >= stock.asOf ? quote : null,
    px = q?.price ?? stock.price;
  const cp =
    q?.cp ||
    (q && q.time.slice(0, 10) > stock.asOf
      ? stock.price
      : stock.bars.at(-2)[4]);
  const change = px / cp - 1,
    age = q ? (Date.now() - Date.parse(q.time)) / 60000 : Infinity;
  const desc = q
    ? `${esc(q.source)} · ${stamp(q.time)} IST ${!sample() && (age > 3 || !q.trade) ? "· Last available snapshot" : ""}`
    : `Adjusted close · ${fmtDate(stock.asOf, true)}`;
  $("last").innerHTML =
    `<div class="price"><span class="big">${price(px)}</span><span class="${change >= 0 ? "taggreen" : "tagred"}">${change >= 0 ? "↗ +" : "↘ "}${num(px - cp)} (${pct(change)})</span></div><small>${desc} ${quoteError ? "· " + esc(quoteError) : ""}</small>`;
}
let graphId = 0;
async function renderGraph(reload = false) {
  if (!stock || !$("graph")) return;
  const key = ++graphId,
    day = period === "1D",
    box = $("graph");
  $("controls").innerHTML =
    `<div class="row between toolrow">${seg("period", ["1D", "1M", "3M", "6M", "1Y", "5Y"], period)}${seg("style", ["Line", "Candles"], style)}</div>`;
  if (day && (!minute || reload)) {
    if (!minute) box.innerHTML = loading("Requesting minute bars");
    try {
      const d = await api("minute");
      if (key !== graphId || box !== $("graph")) return;
      minute = d;
    } catch (e) {
      if (box === $("graph") && key === graphId) {
        box.innerHTML = err(e);
        $("ohlc").innerHTML = "";
      }
      return;
    }
  }
  const rows = day
    ? minute
    : stock.bars.slice(
        -{ "1M": 22, "3M": 66, "6M": 132, "1Y": 252, "5Y": 1300 }[period],
      );
  box.innerHTML = '<div class="plot" id="chart"></div>';
  chart("chart", rows, style === "Candles", day);
  const r = rows.at(-1);
  $("ohlc").innerHTML =
    `<small>${day ? "1 min · " + esc(r[0]) + " IST" : "Adjusted daily bars · " + fmtDate(rows[0][0], true) + " – " + fmtDate(r[0], true)}${!day && stock.skipped ? " · " + stock.skipped + " invalid or unfinished bars excluded" : ""}</small>` +
    stats([
      ["Open", num(r[1])],
      ["High", num(r[2])],
      ["Low", num(r[3])],
      ["Close", num(r[4])],
      ["Volume", num(r[5], 0)],
    ]);
}
function details() {
  if (!stock || !$("details")) return;
  const x = stock.stats;
  $("details").innerHTML =
    `<div class="tabs">${["Technicals", "Fundamentals", "Model results"].map((t) => `<button data-tab="${t}" class="${t === tab ? "active" : ""}">${t}</button>`).join("")}</div><div id="detailBody"></div>`;
  if (tab === "Technicals")
    $("detailBody").innerHTML =
      `<small>Calculated from completed sessions through ${fmtDate(stock.asOf, true)}</small>` +
      stats([
        ["RSI (14)", num(x.rsi)],
        ["MACD", num(x.macd)],
        ["MACD signal", num(x.signal)],
        ["ATR (14)", num(x.atr)],
        ["20-day volatility¹", pct(x.volatility, 1)],
        ["SMA 20", num(x.sma20)],
        ["SMA 50", num(x.sma50)],
        ["SMA 200", num(x.sma200)],
        ["20-day low", num(x.support)],
        ["20-day high", num(x.resistance)],
        ["Lower band", num(x.lower)],
        ["Upper band", num(x.upper)],
        [
          "Volume / avg.",
          x.volumeRatio == null ? "—" : num(x.volumeRatio) + "×",
        ],
        ["20-day change", signed(x.momentum)],
      ]) +
      `<p class="muted rule">¹ Annualised daily volatility. Bands use two standard deviations around the 20-session mean.</p>`;
  if (tab === "Fundamentals")
    mount(
      "detailBody",
      "fundamentals",
      {},
      (f) => {
        const money = (v) =>
          Number.isFinite(v) ? "₹" + num(v / 1e7, 0) + " Cr" : "—";
        return (
          `<small>Sector · ${esc(f.sector || "Unavailable")}</small>` +
          stats(
            Object.entries(f.metrics).map(([k, v]) => [
              esc(k),
              ["Market cap", "Market cap (estimated)", "EBITDA"].includes(k)
                ? money(v)
                : [
                      "Revenue growth",
                      "Profit growth",
                      "Net margin",
                      "ROE",
                      "Dividend yield",
                    ].includes(k)
                  ? pct(v)
                  : num(v),
            ]),
          ) +
          (f.results.length
            ? table(
                ["Fiscal period", "Revenue", "Net profit"],
                f.results.map((r) => [
                  r.period,
                  money(r.revenue),
                  money(r.profit),
                ]),
              )
            : "") +
          `<p class="muted rule">Annual figures in ₹ crore. A dash indicates unavailable data.</p>`
        );
      },
      "Loading company financials",
    );
  if (tab === "Model results")
    mount(
      "detailBody",
      "forecast",
      { h },
      (f) => summaryModel(f) + action("model", "View walk-forward evaluation"),
      "Evaluating model",
    );
}
function outlook() {
  const el = $("outlook");
  el.innerHTML = `<div class="row between"><h3>${ico("chat")} AI outlook</h3>${seg("h", ["1D", "5D"], h + "D")}</div><div id="prediction"></div>`;
  mount(
    "prediction",
    "forecast",
    { h },
    (f) => {
      const ratio = f.up,
        angle = Math.PI * ratio,
        xx = 100 - 90 * Math.cos(angle),
        yy = 100 - 90 * Math.sin(angle);
      const tone =
        ratio > 0.55
          ? "Upward lean"
          : ratio < 0.45
            ? "Down / flat lean"
            : "No clear direction";
      return `<div class="gauge"><svg viewBox="0 0 200 108"><path d="M10 100A90 90 0 0 1 190 100" fill="none" stroke="#ffffff20" stroke-width="12" stroke-linecap="round"/><path d="M10 100A90 90 0 0 1 190 100" fill="none" stroke="#46dbb9" stroke-width="12" stroke-linecap="round" pathLength="100" stroke-dasharray="${100 * ratio} 100"/><circle cx="${xx}" cy="${yy}" r="6" stroke="#168970" stroke-width="2" fill="#fff"/></svg><div><b>${pct(ratio, 1)}</b><small>Model up score</small></div></div>
 <div class="center"><h3 style="justify-content:center;margin:9px 0 2px">${f.stale ? "Historical score" : tone}</h3><small>${h} session${h === 1 ? "" : "s"} · ${f.combined ? "Price + news" : "Price only"} · ${fmtDate(f.asOf)}</small></div>
 ${stats([
   ["Test accuracy", pct(f.accuracy, 1)],
   ["Baseline", pct(f.benchmark, 1)],
 ])}
 <p>${f.stale ? "Daily bars may be stale. Verify the cutoff. " : ""}${f.accuracy <= f.benchmark ? "Accuracy did not beat the baseline." : "Accuracy exceeded the baseline in this test."} This score is uncalibrated.</p>
 <div class="rule">${action("model", "Model evaluation")}</div>`;
    },
    "Testing later sessions",
  );
}
const summaryModel = (f) =>
  `<div class="hint">${f.combined ? "Using price, volume and timestamped headlines." : "Using price and volume. Insufficient eligible headline history for a combined model."} ${f.stale ? "Daily data may be stale. Verify the cutoff date." : ""} Testing covers ${f.n} decisions from ${fmtDate(f.start, true)} to ${fmtDate(f.end, true)}.</div>` +
  stats([
    ["Up score", pct(f.up, 1)],
    ["Accuracy", pct(f.accuracy, 1)],
    ["Balanced accuracy", pct(f.balanced, 1)],
    ["Majority baseline", pct(f.benchmark, 1)],
    ["Brier score", num(f.brier, 3)],
  ]);
function evaluation() {
  shell(
    box(
      esc(symbol) + " · Direction model",
      '<div id="eval"></div>',
      seg("h", ["1D", "5D"], h + "D"),
    ) + '<div class="stack" id="evalMore"></div>',
  );
  mount(
    "eval",
    "forecast",
    { h },
    (f) =>
      summaryModel(f) +
      table(
        ["Estimator", "Up score", "Test accuracy"],
        [
          ...f.models.map((m) => [
            esc(m.name),
            pct(m.score, 1),
            pct(m.accuracy, 1),
          ]),
          ["Price only", pct(f.priceUp, 1), pct(f.priceOnly, 1)],
          ["Current ensemble", pct(f.up, 1), pct(f.accuracy, 1)],
        ],
      ) +
      `<p class="muted rule">As of ${fmtDate(f.asOf, true)}, the model estimates whether the adjusted close after ${h} trading session(s) will be higher. The alternative includes unchanged prices. All estimators have equal weight. Above 55% shows an upward lean and below 45% shows a downward or flat lean. These display cutoffs are illustrative. Test accuracy uses a 50% boundary. Lower Brier scores indicate smaller squared errors.</p>`,
    "Evaluating forecasts",
    (f) => {
      $("evalMore").innerHTML =
        box(
          "News coverage",
          stats([
            ["Early sessions", f.early + " / 40 needed"],
            ["Test sessions", f.late + " / 10 needed"],
            ["Recent articles", f.recentCount],
          ]) +
            `<p class="muted rule">The combined model requires 40 news days before testing, 10 in testing, and a headline within the last 3 eligible sessions. Each article becomes available at the first 15:30 IST cutoff after it was observed. The app saves headlines when you open a stock. Use a historical CSV for earlier coverage.</p>`,
          action("news", "Import news"),
        ) +
        box(
          "Walk-forward testing",
          table(
            [
              "Last training input",
              "Last known outcome",
              "Test begins",
              "Test ends",
            ],
            f.splits.map((x) => [
              x.trainEnd,
              x.outcomeEnd,
              x.testStart,
              x.testEnd,
            ]),
          ) +
            `<p class="muted rule">Each fold trains on earlier sessions only. The baseline predicts the majority direction in that training fold. The combined and price-only scores use the same test dates. Multiple-session targets overlap. This test excludes costs and does not measure trading returns.</p>`,
        ) +
        box(
          "Recent out-of-sample decisions",
          table(
            ["Forecast date", "Up score", "Actual outcome"],
            f.recent.map((x) => [
              x.date,
              pct(x.score, 1),
              x.actual ? "Up" : "Down / flat",
            ]),
          ),
        );
    },
  );
}
function headlines(n, max = 20) {
  return (
    (n.notice ? `<p class="hint">${esc(n.notice)}</p>` : "") +
    (n.rows.length
      ? n.rows
          .slice(0, max)
          .map(
            (r) =>
              `<div class="article"><div class="row"><span class="${r.score >= 0.05 ? "taggreen" : r.score <= -0.05 ? "tagred" : "tag"}">${r.score > 0 ? "+" : ""}${num(r.score)}</span><small>${esc(r.source)} · ${stamp(r.time)}</small></div><b>${link(r.url, r.title)}</b></div>`,
          )
          .join("")
      : '<p class="hint">No headlines returned for this symbol.</p>')
  );
}
function importer(kind, label = "Import CSV") {
  if (sample())
    return '<p class="muted rule">Switch to Yahoo Finance or Upstox to import your own data.</p>';
  const template = ["bulk", "block"].includes(kind) ? "deals" : kind;
  return `<div class="form"><label>${label}<input type="file" data-upload="${kind}" accept=".csv,text/csv"></label><a href="/${template}.csv" download>CSV template</a></div>`;
}
document.addEventListener("change", async (e) => {
  const el = e.target,
    k = el.dataset.upload;
  if (!k || !el.files.length) return;
  const id = epoch;
  try {
    if (el.files[0].size > 7500000)
      throw new Error("Choose a CSV under 7.5 MB.");
    const text = await el.files[0].text();
    if (id !== epoch) return;
    el.disabled = true;
    const result = await api("import", { kind: k, text });
    if (id !== epoch) return;
    toast("Imported " + result.count + " rows.");
    if (k !== "news") source = "csv";
    go(page);
  } catch (e) {
    toast(e.message);
    el.disabled = false;
    el.value = "";
  }
});
function newsPage() {
  shell(
    box(
      esc(symbol) + " · News sentiment",
      '<div id="newsbody"></div>',
      action("chat", "Ask about news"),
    ) +
      box(
        "Historical headline archive",
        `<p class="muted rule">Use one stock per file. Enter the first time a headline could have been known, with a time zone, such as 2025-08-05T12:20:00+05:30. Imported rows are merged with your local archive. Check the exchange suffix.</p>${importer("news")}`,
        action("model", "Check coverage"),
      ),
  );
  mount(
    "newsbody",
    "headlines",
    {},
    (n) =>
      stats([
        ["Weighted tone", num(n.score)],
        ["Positive", n.rows.filter((r) => r.score >= 0.05).length],
        ["Neutral", n.rows.filter((r) => Math.abs(r.score) < 0.05).length],
        ["Negative", n.rows.filter((r) => r.score <= -0.05).length],
      ]) +
      `<p class="muted rule">English VADER sentiment from titles only. Recent news gets more weight, halving every 3 days. Identical titles are filtered. Distinct coverage of the same event can still appear more than once.</p>${headlines(n)}`,
    "Fetching headlines",
  );
}

function screener() {
  shell(
    box(
      "Compare stocks",
      `<div class="form"><label>Universe<select id="universe"><option>Tracked stocks</option><option>Watchlist</option></select></label><label>Filter<select id="screen"><option>All</option><option>Gainers</option><option>Losers</option><option>RSI below 30</option><option>RSI above 70</option></select></label><label>Sort by<select id="sort"><option value="change">1 day</option><option value="week">5 sessions</option><option value="month">21 sessions</option></select></label></div><div id="screenRows"></div><p class="muted rule">Ranks the starter list and your starred symbols using adjusted daily closes. Add a company through search and the star button. Dates can vary by symbol.</p>`,
    ),
  );
  const all = Array.from(new Set([...watch, ...stocks]));
  mount(
    "screenRows",
    "list",
    { symbols: all },
    () => "",
    "Comparing daily history",
    (data) => {
      function update() {
        const list = $("universe").selectedIndex ? watch : all,
          filter = $("screen").selectedIndex,
          by = $("sort").value;
        const rows = list
          .map((s) => data[s])
          .filter(Boolean)
          .filter(
            (r) =>
              [
                true,
                r[by] > 0,
                r[by] < 0,
                r.rsi != null && r.rsi < 30,
                r.rsi > 70,
              ][filter],
          )
          .sort((a, b) => (filter === 2 ? 1 : -1) * (a[by] - b[by]));
        const unavailable = list.filter((s) => !data[s]);
        $("screenRows").innerHTML =
          `<small>${rows.length} matches · ${unavailable.length} unavailable ${unavailable.map(esc).join(", ")}</small>` +
          table(
            [
              "Company",
              "Close",
              "1 day",
              "5 sessions",
              "21 sessions",
              "RSI",
              "As of",
              "Watch",
            ],
            rows.map((r) => [
              openStock(r.symbol),
              num(r.price),
              signed(r.change),
              signed(r.week),
              signed(r.month),
              num(r.rsi, 1),
              r.asOf,
              `<button class="link" data-watch="${esc(r.symbol)}" aria-label="Toggle watchlist">${ico("star", 16, watch.includes(r.symbol))}</button>`,
            ]),
          );
      }
      for (let id of ["universe", "screen", "sort"]) $(id).onchange = update;
      update();
    },
  );
}
function world() {
  shell(
    box(
      "Global links to " + esc(symbol),
      `<div id="worldTable"></div><p class="muted rule">The table compares daily returns across up to 90 matched dates. Prior-date matching uses the latest earlier close for US markets, oil, gold and USD/INR. Asian indices use the same trading date. A beta of 0.5 means a 1% move in that series was associated with a 0.5% move in the selected stock in this sample. Correlation measures association only. Holidays and market hours affect alignment.</p>`,
    ),
  );
  mount(
    "worldTable",
    "world",
    {},
    (d) =>
      table(
        [
          "Market",
          "Last¹",
          "Change",
          "Correlation",
          "Beta",
          "Days",
          "Match",
          "As of",
        ],
        Object.entries(d).map(([s, r]) =>
          r
            ? [
                esc(r.name),
                num(r.price),
                signed(r.change),
                num(r.corr),
                num(r.beta),
                r.n,
                r.lag ? "Prior" : "Same date",
                r.asOf,
              ]
            : [esc(s), "Unavailable", "—", "—", "—", "—", "—", "—"],
        ),
      ) + "<small>¹ In each instrument’s own units or quote currency.</small>",
    "Aligning global prices",
  );
}
const impacts = (rows) =>
  rows
    .map(
      (x) =>
        `<div class="hint"><b>${esc(x.topic)} · ${esc(x.sectors)}</b><p>${esc(x.check)}</p></div>`,
    )
    .join("");
function policyPage() {
  shell(
    box(
      "Analyse an announcement",
      `<p class="muted rule">Paste a headline or short excerpt. Keyword rules flag sectors and questions to check. Read the release to confirm its scope.</p><form id="policyForm" class="form"><textarea id="policyInput" placeholder="Paste a government or RBI announcement" maxlength="4000" required></textarea><button class="primary">Identify affected sectors</button></form><div id="impact"></div>`,
    ) +
      box(
        "Government and RBI releases",
        '<div id="policyResult"></div>',
        `<div class="row">${link("https://www.rbi.org.in/Scripts/rss.aspx", "RBI")} ${link("https://www.pib.gov.in/ViewRss.aspx?lang=1&reg=1", "PIB")}</div>`,
      ),
  );
  $("policyForm").onsubmit = (e) => {
    e.preventDefault();
    mount("impact", "analyse", { title: $("policyInput").value }, impacts);
  };
  mount(
    "policyResult",
    "policy",
    {},
    (x) =>
      `${x.missing.length ? `<div class="hint">No items from ${esc(x.missing.join(", "))}.</div>` : ""}${x.rows.map((r) => `<article class="article"><small>${esc(r.source)} · ${esc(r.time)}</small><b>${link(r.url, r.title)}</b>${impacts(r.impact)}</article>`).join("")}`,
    "Checking official feeds",
  );
}
function report() {
  const target = page,
    options = target === "options",
    flows = target === "flows",
    name = options ? "Upstox" : "NSE";
  const extra = sample()
    ? '<span class="tagwarn">Simulation</span>'
    : `<select id="reportSrc" aria-label="Report source"><option value="online">${name} feed</option><option value="csv">Imported CSV</option></select>`;
  shell(
    box(
      options
        ? esc(symbol) + " · Options"
        : flows
          ? "Institutional cash flows"
          : "Reported transactions",
      '<div id="reportBody"></div>',
      extra,
    ) +
      (sample()
        ? ""
        : box(
            "Import reports",
            `<p class="muted rule">${options ? "One symbol per file. Use the exact selected ticker and one row per strike and expiry. Implied volatility is in percent." : flows ? "Use daily rows in ₹ crore for one consistent market scope." : "Import one combined file or use separate bulk and block files. Use plain numbers or quoted values with commas."} Imports replace the previous report of the same type. A combined deals file replaces both individual files and vice versa.</p>${importer(target)}${target === "deals" ? importer("bulk", "Bulk only") + importer("block", "Block only") : ""}`,
            options
              ? action("data", "Upstox setup")
              : link(
                  flows
                    ? "https://data.nseindia.com/institutional-investors"
                    : "https://data.nseindia.com/cash-segment",
                  "NSE reports",
                ),
          )),
  );
  if ($("reportSrc")) {
    $("reportSrc").value = source;
    $("reportSrc").onchange = (e) => {
      source = e.target.value;
      expiry = "";
      report();
    };
  }
  mount(
    "reportBody",
    target,
    { source, expiry },
    (r) => {
      if (options)
        return (
          `<div class="form"><label>Expiry<select id="expiry">${r.expiries.map((x) => `<option ${r.expiry === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label><button id="reloadOptions">Refresh chain</button><small>${r.stamp ? "Fetched " + stamp(r.stamp) + " IST · 25 second cache" : sample() ? "Sample strikes" : "Imported snapshot"}</small></div>` +
          stats([
            ["Put / call OI", num(r.pcr)],
            ["Spot", num(r.spot)],
            ["Peak call OI strike", num(r.callOIPeak)],
            ["Peak put OI strike", num(r.putOIPeak)],
            ["Total call OI", num(r.callOI, 0)],
            ["Total put OI", num(r.putOI, 0)],
          ]) +
          `<p class="muted rule">Put / call open interest is total put OI divided by total call OI for the chosen expiry. Peaks identify concentrated positions. ${r.missing ? "Incomplete OI. Totals are partial and the ratio is withheld." : ""}</p>` +
          table(
            [
              "Call OI",
              "Call IV %",
              "Call price",
              "Strike",
              "Put price",
              "Put IV %",
              "Put OI",
            ],
            r.rows.map((x) => [
              num(x.callOI, 0),
              num(x.callIV),
              num(x.callLTP),
              `<b class="taggreen">${num(x.strike)}</b>`,
              num(x.putLTP),
              num(x.putIV),
              num(x.putOI, 0),
            ]),
          )
        );
      if (flows) {
        const summed = (g) => {
          let z = r.filter((x) => x.group === g);
          return z.length ? z.reduce((a, v) => a + v.net, 0) : null;
        };
        const f = summed("FII / FPI"),
          d = summed("DII");
        const cr = (v) =>
          v == null
            ? "—"
            : `<span class="${v < 0 ? "down" : "up"}">${num(v)} Cr</span>`;
        return (
          stats([
            ["FII / FPI net", cr(f)],
            ["DII net", cr(d)],
            ["Dates", new Set(r.map((x) => x.date)).size],
          ]) +
          `<p class="hint">${d != null && f != null ? (d * f < 0 ? "The groups traded in opposite net directions." : d * f > 0 ? "Both groups traded in the same net direction." : "One group was flat.") : "Only one category is available."} Totals cover all loaded rows. Daily cash activity can be revised.</p>` +
          table(
            ["Date", "Category", "Buy ₹ Cr", "Sell ₹ Cr", "Net ₹ Cr"],
            r.map((x) => [x.date, x.group, num(x.buy), num(x.sell), cr(x.net)]),
          )
        );
      }
      return `<div class="form"><label>Search<input id="filterDeals" placeholder="Company or client"></label><label>Deal type<select id="dealKind"><option>All</option><option>Bulk</option><option>Block</option></select></label></div><div id="dealTable"></div>`;
    },
    "Requesting report",
    (r) => {
      if (options) {
        $("expiry").onchange = (e) => {
          expiry = e.target.value;
          report();
        };
        $("reloadOptions").onclick = report;
      }
      if (target === "deals") {
        function update() {
          const q = $("filterDeals").value.trim().toLowerCase(),
            kind = $("dealKind").value,
            rows = r.filter(
              (x) =>
                (kind === "All" || kind === x.kind) &&
                (x.client + " " + x.symbol).toLowerCase().includes(q),
            );
          const side = (k) =>
            rows.filter((x) => x.side === k).reduce((a, x) => a + x.value, 0);
          $("dealTable").innerHTML =
            stats([
              ["Matched records", rows.length],
              ["Buy value", num(side("Buy")) + " Cr"],
              ["Sell value", num(side("Sell")) + " Cr"],
            ]) +
            `<p class="muted rule">Each disclosed side is counted separately. Both sides of a single deal can be listed. Showing up to 500 matching rows.</p>` +
            table(
              [
                "Date",
                "Type",
                "Symbol",
                "Client",
                "Side",
                "Quantity",
                "Price ₹",
                "Value ₹ Cr",
              ],
              rows
                .slice(0, 500)
                .map((x) => [
                  x.date,
                  x.kind,
                  esc(x.symbol),
                  esc(x.client),
                  x.side,
                  num(x.quantity, 0),
                  num(x.price),
                  num(x.value),
                ]),
            );
        }
        $("filterDeals").oninput = update;
        $("dealKind").onchange = update;
        update();
      }
    },
  );
}
function risk() {
  const storage = sample() ? "sample-holdings" : "si-holdings",
    holdings =
      JSON.parse(localStorage.getItem(storage) || "null") ||
      (sample() ? { "TCS.NS": 10, "RELIANCE.NS": 25, "TATASTEEL.NS": 70 } : {});
  shell(
    box(
      "Holdings",
      `<p class="muted rule">Enter quantities of Indian equities. Saved in this browser. Search above to change the suggested ticker.</p><form class="form" id="position"><label>Symbol<input id="ticker" required value="${esc(symbol)}"></label><label>Shares<input id="quantity" type="number" step="1" min="1" max="1000000000" required placeholder="Quantity"></label><button class="primary">Add or update</button></form><div id="held" class="row"></div>`,
    ) + '<div id="riskResults"></div>',
  );
  function render() {
    localStorage.setItem(storage, JSON.stringify(holdings));
    $("held").innerHTML = Object.keys(holdings)
      .map(
        (k) =>
          `<button title="Remove holding" data-holding="${esc(k)}">${esc(k)} × ${num(holdings[k], 0)} ${ico("close", 13)}</button>`,
      )
      .join("");
    $("held").onclick = (e) => {
      const k = e.target.closest("button")?.dataset.holding;
      if (k) {
        delete holdings[k];
        render();
      }
    };
    if (!Object.keys(holdings).length) {
      $("riskResults").key = null;
      $("riskResults").innerHTML =
        '<p class="hint">Add a holding to calculate risk.</p>';
      return;
    }
    mount(
      "riskResults",
      "risk",
      { holdings },
      (d) =>
        `<div class="stack">${cards([
          ["Value at close", "₹" + num(d.value, 0)],
          ["Annual volatility", pct(d.vol, 1)],
          ["Max drawdown", pct(d.drawdown, 1)],
          ["95% daily loss VaR", pct(d.var95, 1)],
        ])}${box("Portfolio history", `<small>${d.n} common sessions through ${fmtDate(d.asOf, true)} · Total change ${signed(d.change)}</small><div class="plot" id="portfolioPlot"></div><p class="muted">Uses today’s quantities throughout the historical window with adjusted closes. Excludes deposits, trading costs and trade dates. Daily VaR uses the fifth percentile of realised returns. Losses can exceed it.</p>`)}${box(
          "Position weights",
          table(
            ["Stock", "Shares", "Close", "Value", "Weight"],
            d.positions.map((x) => [
              openStock(x.symbol),
              num(x.qty, 0),
              price(x.price, x.symbol),
              "₹" + num(x.value),
              pct(x.weight, 1),
            ]),
          ) +
            `<p class="hint">The largest holding accounts for ${pct(d.largest, 1)} of the total value.</p>`,
        )}</div>`,
      "Aligning portfolio histories",
      (d) =>
        chart(
          "portfolioPlot",
          d.series.map(([t, v]) => [t, null, null, null, v, 0]),
        ),
    );
  }
  $("position").onsubmit = (e) => {
    e.preventDefault();
    const k = $("ticker").value.toUpperCase().trim();
    if (!/^[A-Z0-9][A-Z0-9&._-]{0,30}\.(NS|BO)$/.test(k))
      return toast("Use a ticker like TCS.NS.");
    if (Object.keys(holdings).length >= 20 && !holdings[k])
      return toast("Maximum 20 instruments.");
    holdings[k] = +$("quantity").value;
    render();
    $("quantity").value = "";
  };
  render();
}
function renderAlerts() {
  $("bell").innerHTML =
    ico("alerts") +
    (alertLog.some((x) => x.fired) ? '<span class="dot"></span>' : "");
  if (!$("alertTable")) return;
  $("alertTable").innerHTML = alertLog.length
    ? table(
        ["Symbol", "Condition", "Status", "Last", "Quote time", "Fired", ""],
        alertLog.map((a) => [
          openStock(a.symbol),
          esc(a.side) + " " + num(a.level),
          esc(a.state),
          num(a.last),
          stamp(a.stamp),
          stamp(a.fired),
          `<button class="smallbtn" data-remove="${a.id}">Remove</button>`,
        ]),
      )
    : '<p class="hint">No alerts for this feed.</p>';
}
let alertKey = 0;
async function checkAlerts(first = false, params = {}) {
  const key = ++alertKey;
  try {
    const rows = await api("alerts", params);
    if (key !== alertKey) return;
    if (!first)
      for (let x of rows)
        if (x.fired && !alertLog.some((y) => y.id === x.id && y.fired)) {
          const text = `${sample() ? "SAMPLE · " : ""}${x.symbol} reached ${num(x.last)} (${x.side} ${num(x.level)})`;
          toast(text);
          if ("Notification" in window && Notification.permission === "granted")
            try {
              new Notification("StockIntel AI", {
                body: text,
                tag: "si" + x.id,
              });
            } catch {}
        }
    alertLog = rows;
    renderAlerts();
  } catch (e) {
    if (params.action) toast(e.message);
  }
}
function removeAlert(id) {
  checkAlerts(false, { action: "delete", id });
}
function alertsPage() {
  shell(
    box(
      "Create a price alert",
      `<form id="createAlert" class="form"><label>Selected stock<input value="${esc(symbol)}" readonly></label><label>Trigger<select id="side"><option value="above">At or above</option><option value="below">At or below</option></select></label><label>Level<input type="number" id="level" step=".01" min=".01" required></label><button class="primary">Create alert</button></form><p class="muted">Alerts fire once on a fresh price after creation. The local server checks ${mode === "yahoo" ? "Yahoo minute bars about every 45 seconds. Bars over 150 seconds old are ignored." : sample() ? "simulated prices every 8 seconds." : "Upstox quotes about every 8 seconds. Trades over 90 seconds old are ignored."} Keep the terminal running. Browser notifications also need this page open and permission. Delayed or unavailable data can miss a crossing.</p><button id="notify" style="margin-top:15px">Enable browser notifications</button>`,
    ) + box("Alerts for this feed", '<div id="alertTable"></div>'),
  );
  $("notify").onclick = async () => {
    if (!("Notification" in window))
      return toast("Browser notifications unavailable.");
    toast(
      "Notification permission · " + (await Notification.requestPermission()),
    );
  };
  $("createAlert").onsubmit = (e) => {
    e.preventDefault();
    checkAlerts(false, {
      action: "add",
      side: $("side").value,
      level: +$("level").value,
    });
  };
  renderAlerts();
  checkAlerts();
}

function chatPage() {
  const context = session();
  shell(
    box(
      "Ask about " + esc(symbol),
      `<p class="muted rule">${config.llm ? "Local Ollama synthesis with evidence retrieval. Verify generated answers against the sources." : "Local text retrieval ranks stock facts for each question. Enable Ollama in Data sources for conversational AI."} Search above to switch companies.</p><div class="row rule">${["How reliable is the forecast?", "What is the news sentiment?", "Show risk and volatility", "How do global markets relate?"].map((q) => `<button data-prompt="${q}">${q}</button>`).join("")}</div><div class="chat" id="messages"></div><form id="askForm" class="row"><input id="ask" class="grow" aria-label="Question" placeholder="Ask about earnings, news, risk or price trends…" maxlength="1000" required><button class="primary" id="send">Ask ${ico("arrow", 16)}</button></form>`,
      '<button class="link" id="clear">Clear chat</button>',
    ),
  );
  function draw() {
    if (!$("messages")) return;
    $("messages").innerHTML = chat
      .map(
        (m) =>
          `<div class="bubble ${m.role === "user" ? "user" : "assistant"}">${esc(m.content)}${m.facts ? `<small>${esc(m.engine)}<br>${m.facts.map((f, i) => `[${i + 1}] ${link(f.url, f.source)}`).join(" · ")}</small>` : ""}</div>`,
      )
      .join("");
    $("messages").scrollTop = $("messages").scrollHeight;
  }
  draw();
  $("clear").onclick = () => {
    chat = [];
    draw();
  };
  $("askForm").onsubmit = async (e) => {
    e.preventDefault();
    const q = $("ask").value.trim(),
      target = $("send"),
      saved = chat;
    if (!q || target.disabled) return;
    const history = chat
      .slice(-4)
      .map(({ role, content }) => ({ role, content }));
    chat.push({ role: "user", content: q });
    draw();
    $("ask").value = "";
    target.disabled = true;
    target.textContent = "Checking…";
    try {
      let a = await api("ask", { question: q, history });
      if (context === session() && saved === chat)
        chat.push({
          role: "assistant",
          content: a.text,
          facts: a.facts,
          engine: a.engine,
        });
    } catch (e) {
      if (context === session() && saved === chat)
        chat.push({ role: "assistant", content: e.message });
    }
    target.disabled = false;
    target.textContent = "Ask";
    draw();
  };
}
async function refreshDirectory(show) {
  try {
    const d = await api("refresh");
    config.directory = d.count;
    if ($("nSymbols")) $("nSymbols").textContent = num(d.count, 0);
    if (show)
      toast(
        d.failed.length
          ? "Unavailable · " + d.failed.join(", ")
          : "Exchange directory ready.",
      );
  } catch (e) {
    if (show) toast(e.message);
  }
}
function sources() {
  shell(
    box(
      "Connections",
      `<div class="article"><h3>Daily research · Yahoo Finance</h3><p>Daily prices, company news, financials and global history use Yahoo through yfinance. Intraday quotes use one-minute bars and can be delayed. The latest valid close can be older than the intraday price. Daily charts, lists, portfolio and forecasts use adjusted bars through the date shown. Holidays can trigger a stale-data warning.</p></div>
 <div class="article"><h3>Stock search · <span id="nSymbols">${num(config.directory, 0)}</span> instruments</h3><p>The starter list expands using the Upstox NSE and BSE directories. Availability varies by provider. Use .NS or .BO to enter an exact ticker.</p><button id="refreshNames">Refresh directory</button></div>
 <div class="article"><h3>Upstox · ${config.broker ? "Token configured" : "No token configured"}</h3><p>For intraday snapshots and options, run Connect_Upstox.cmd and enter your current access token privately in the local prompt. Switch the feed at the top to Upstox quotes. The app polls snapshots about every 8 seconds. Verify freshness from the timestamp. The token stays in the server process.</p>${link("https://upstox.com/developer/api-documentation/authentication/", "Upstox authentication")}</div>
 <div class="article"><h3>Research assistant · ${config.llm ? "Ollama configured" : "Local text search"}</h3><p>For generative answers, install a model in Ollama and set <code>OLLAMA_MODEL</code> to its exact local name before starting StockIntel. Requests go to 127.0.0.1:11434. Otherwise, the assistant ranks relevant facts by text similarity.</p></div>
 <div class="article"><h3>Models and local storage</h3><p>Logistic regression and random forest are enabled. Optional XGBoost and LightGBM are ${config.boost ? "enabled" : "off"}. See the README for setup. Uploaded reports, headline history, alert records and the directory stay under .stockintel-v2 in your home folder. Watchlists and holdings use browser storage. Clear browser data to remove them.</p></div>
 <div class="article"><h3>Sample data</h3><p>Simulation uses generated prices, fictional news and example reports, including for real company names. Simulated alerts and holdings are separate from your real data.</p><button data-feed="${sample() ? "yahoo" : "sample"}">${sample() ? "Use Yahoo Finance" : "Explore sample data"}</button></div>`,
    ),
  );
  $("refreshNames").onclick = () => refreshDirectory(true);
}
function go(next) {
  if (page !== next) {
    source = "online";
    expiry = "";
  }
  page = next;
  epoch++;
  graphId++;
  quoteRequest++;
  plotObserver?.disconnect();
  document.body.classList.remove("open");
  $("pageName").textContent = pages[page];
  $("nav").innerHTML = Object.entries(pages)
    .map(
      ([id, label]) =>
        `${groups[id] ? `<div class="navtitle">${groups[id]}</div>` : ""}<button data-page="${id}" class="${id === page ? "active" : ""}">${ico(id)}${label}</button>`,
    )
    .join("");
  $("message").innerHTML = sample()
    ? '<div class="banner row between"><b>Sample mode · All prices, news and results are fictional.</b><button class="link" data-feed="yahoo">Use market data</button></div>'
    : mode === "broker" && !config.broker
      ? '<div class="banner">No Upstox token. Broker prices and options are unavailable. Daily data uses Yahoo. <button class="link" data-page="data">Connection guide</button></div>'
      : "";
  const route = {
    overview,
    markets: screener,
    news: newsPage,
    world,
    policy: policyPage,
    options: report,
    flows: report,
    deals: report,
    risk,
    alerts: alertsPage,
    chat: chatPage,
    data: sources,
    model: evaluation,
  };
  route[page]();
  window.scrollTo(0, 0);
}
async function init() {
  try {
    config = await api("setup");
  } catch (e) {
    $("message").innerHTML = err(
      "Start the Python server, then reload this page.",
    );
    return;
  }
  go("overview");
  checkAlerts(true);
  if (!sample()) refreshDirectory(false);
  setInterval(() => checkAlerts(), 6000);
  let lastPoll = Date.now(),
    lastMinute = Date.now();
  setInterval(() => {
    if (page !== "overview" || document.hidden) return;
    if (Date.now() - lastPoll >= (mode === "yahoo" ? 45000 : 8000)) {
      lastPoll = Date.now();
      refreshQuote();
    }
    if (period === "1D" && Date.now() - lastMinute >= 60000) {
      lastMinute = Date.now();
      renderGraph(true);
    }
  }, 1000);
}
init();
