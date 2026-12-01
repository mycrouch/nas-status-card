/* NAS Status Card v1.0.0 — https://github.com/mycrouch/nas-status-card */
const NSC_VERSION = "1.0.0";
const NSC_OK = ["good", "normal", "ok", "healthy", "ready"];
const NSC_ETH = "M7 15h2v3h2v-3h2v3h2v-3h2v-5H7m-2-2h14v14H5z M10 4h4v3h-4z";
const NSC_BYTES = { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824, tib: 1099511627776 };

function nscTB(bytes) { const t = bytes / 1e12; return t >= 10 ? t.toFixed(1) : t.toFixed(2); }
function nscGB(bytes) { const g = bytes / 1e9; return g >= 100 ? Math.round(g) : g.toFixed(1); }
function nscSize(bytes) { return bytes >= 1e12 ? `${nscTB(bytes)} TB` : `${nscGB(bytes)} GB`; }
function nscTime(d) {
  const h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()}/${d.getMonth() + 1} ${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

class NasStatusCard extends HTMLElement {
  static getConfigElement() { return document.createElement("nas-status-card-editor"); }
  static getStubConfig() { return { title: "NAS", drives: [], networks: [] }; }
  setConfig(config) {
    this._config = { warn_temp: 55, trend_days: 30, bays: 4, ...config };
    this._built = false;
    this._lastKey = null;
    if (this._hass) this.hass = this._hass;
  }
  getCardSize() { return 10; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _st(id) { return id && this._hass ? this._hass.states[id] : undefined; }
  _num(id) { const s = this._st(id); if (!s) return null; const v = parseFloat(s.state); return isNaN(v) ? null : v; }
  _bytes(id) {
    const s = this._st(id), v = this._num(id);
    if (v === null) return null;
    const u = String(s.attributes.unit_of_measurement || "B").toLowerCase().replace("bytes", "b");
    return v * (NSC_BYTES[u] || 1);
  }
  _mbps(id) {
    const s = this._st(id), v = this._num(id);
    if (v === null) return null;
    const u = String(s.attributes.unit_of_measurement || "").toLowerCase();
    const f = { "bit/s": 1e-6, "kbit/s": 1e-3, "mbit/s": 1, "gbit/s": 1000, "b/s": 8e-6, "kb/s": 8e-3, "mb/s": 8, "kib/s": 8 * 1024 / 1e6, "mib/s": 8 * 1048576 / 1e6 }[u];
    return f === undefined ? v : v * f;
  }
  _more(id) {
    if (!id) return;
    const ev = new Event("hass-more-info", { bubbles: true, composed: true });
    ev.detail = { entityId: id };
    this.dispatchEvent(ev);
  }
  _device() {
    const c = this._config, h = this._hass;
    const id = c.status || c.cpu;
    if (!h || !h.entities || !h.devices || !id || !h.entities[id]) return null;
    return h.devices[h.entities[id].device_id] || null;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (!this._built) { this._build(); this._built = true; }
    const c = this._config, v = c.volume || {};
    const ids = [c.status, c.uptime, c.cpu, c.cpu_temp, c.memory, c.memory_size, c.memory_used, c.system_temp, v.percent, v.size, v.used, v.free];
    (c.drives || []).forEach(d => ids.push(d.status, d.temperature));
    (c.networks || []).forEach(n => ids.push(n.link, n.download, n.upload));
    const key = JSON.stringify(ids.map(id => { const s = this._st(id); return s ? s.state : null; }));
    if (key !== this._lastKey) { this._lastKey = key; this._render(); }
    if (Date.now() - (this._fetchedAt || 0) > 30 * 60 * 1000) this._fetch();
  }

  async _fetch() {
    this._fetchedAt = Date.now();
    const v = this._config.volume || {};
    const id = v.used || v.percent;
    if (!id) return;
    try {
      const r = await this._hass.callWS({ type: "recorder/statistics_during_period",
        start_time: new Date(Date.now() - this._config.trend_days * 86400000).toISOString(),
        statistic_ids: [id], period: "day", types: ["mean"] });
      this._trend = (r[id] || []).filter(p => typeof p.mean === "number").map(p => p.mean);
      this._trendId = id;
    } catch (e) { this._trend = []; }
    this._render();
  }

  _build() {
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    const c = this._config;
    const bays = Math.max(1, Math.min(8, c.bays || (c.drives || []).length || 4));
    const w = 52 + bays * 33 + 4;
    const art = `<svg class="nas" viewBox="0 0 ${w} 120">
      <defs><linearGradient id="nscch" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3a3f46"/><stop offset="1" stop-color="#22262b"/></linearGradient></defs>
      <rect x="4" y="6" width="${w - 8}" height="108" rx="10" fill="url(#nscch)"/>
      <rect x="12" y="14" width="34" height="92" rx="5" fill="#1a1d21"/>
      <circle cx="29" cy="28" r="5" fill="#2b3036" stroke="#4a5058"/><circle class="pled" cx="29" cy="28" r="1.6" fill="#3dd17a"/>
      ${[0, 1, 2, 3].map(i => `<rect class="sled" x="20" y="${44 + i * 14}" width="18" height="3" rx="1.5" fill="#3dd17a"/>`).join("")}
      <text x="29" y="102" font-size="6" text-anchor="middle" fill="#8a929c" font-family="system-ui,sans-serif">${(c.brand || "QNAP").replace(/[<&>]/g, "")}</text>
      ${[...Array(bays)].map((_, i) => `<g transform="translate(${52 + i * 33},14)"><rect width="29" height="92" rx="4" fill="#2c3137" stroke="#3c424a"/>
        ${[...Array(9)].map((__, k) => `<rect x="6" y="${12 + k * 7}" width="17" height="2.4" rx="1.2" fill="#1d2025"/>`).join("")}
        <circle class="bled" cx="14.5" cy="84" r="2.2" fill="#3dd17a"/><text x="14.5" y="8" font-size="5.5" text-anchor="middle" fill="#8a929c" font-family="system-ui,sans-serif">${i + 1}</text></g>`).join("")}
    </svg>`;
    root.innerHTML = `<style>
      :host{display:block}
      ha-card{display:block;container-type:inline-size;padding:14px 16px 16px;color:var(--primary-text-color,#212121)}
      button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .head{display:flex;justify-content:space-between;align-items:center;gap:8px}
      .t{font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.t small{font-size:12px;color:var(--secondary-text-color,#727272);margin-left:6px}
      .pill{font-size:11px;padding:3px 9px;border-radius:999px;white-space:nowrap}
      .pill.ok{background:rgba(46,157,91,.12);color:#1f7a45}.pill.warn{background:rgba(240,164,0,.15);color:#8a5a00}.pill.bad{background:rgba(229,83,61,.12);color:#b8392a}
      .top{display:grid;grid-template-columns:minmax(0,38%) minmax(0,1fr);gap:16px;align-items:center;margin-top:12px}
      .nas{width:100%;display:block}
      .vol{display:block;min-width:0}
      .vol .k{font-size:12px;color:var(--secondary-text-color,#727272);display:flex;justify-content:space-between;gap:8px}
      .vol .big{font-size:26px;margin-top:2px}.vol .big small{font-size:13px;color:var(--secondary-text-color,#727272);margin-left:4px}
      .bar{height:10px;border-radius:5px;background:rgba(127,127,127,.15);margin-top:8px;overflow:hidden}
      .bar b{display:block;height:100%;background:linear-gradient(90deg,#2e9d5b,#47b06f);transition:width .6s}
      .bar.warn b{background:linear-gradient(90deg,#d98f00,#f0a400)}.bar.bad b{background:linear-gradient(90deg,#c63a2a,#e5533d)}
      .vol .sub{font-size:12px;color:var(--secondary-text-color,#727272);margin-top:6px;display:flex;justify-content:space-between;gap:8px}
      .vol .sub span:last-child{text-align:right}
      .spark{width:100%;height:36px;display:block;margin-top:8px}
      .lbl{font-size:12px;color:var(--secondary-text-color,#727272);margin:14px 2px 6px;display:flex;justify-content:space-between}
      .drives{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
      .drv{min-width:0;background:rgba(127,127,127,.06);border-radius:12px;padding:9px 10px}
      .drv .n{font-size:12px;color:var(--secondary-text-color,#727272);display:flex;justify-content:space-between;align-items:center;gap:6px}
      .drv .n span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .drv .n b{width:8px;height:8px;border-radius:50%;background:#2e9d5b;flex:none}
      .drv .n b.bad{background:#e5533d}.drv .n b.unk{background:#9aa0a6}
      .drv .tmp{font-size:19px;margin-top:3px}.drv .tmp small{font-size:12px;color:var(--secondary-text-color,#727272)}
      .drv .th{height:4px;border-radius:2px;background:rgba(127,127,127,.15);margin-top:6px;position:relative}
      .drv .th i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:#f0a400}
      .drv .th i.hot{background:#e5533d}
      .drv .th u{position:absolute;top:-2px;bottom:-2px;width:1.5px;background:#e5533d;opacity:.6}
      .drv .m{font-size:10.5px;color:var(--secondary-text-color,#999);margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .drv .m.bad{color:#d0392b}
      .sys{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
      .st{min-width:0;background:rgba(127,127,127,.06);border-radius:12px;padding:9px 11px}
      .st .k{font-size:11.5px;color:var(--secondary-text-color,#727272)}.st .v{font-size:17px;margin-top:2px;white-space:nowrap}.st .v small{font-size:11.5px;color:var(--secondary-text-color,#727272);margin-left:2px}
      .mbar{height:5px;border-radius:3px;background:rgba(127,127,127,.15);margin-top:7px;overflow:hidden}.mbar b{display:block;height:100%;transition:width .6s}
      .st .s{font-size:11px;color:var(--secondary-text-color,#999);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .nets{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px}
      .net{background:rgba(127,127,127,.06);border-radius:12px;padding:9px 11px;display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:10px;align-items:center}
      .net .ic{width:30px;height:30px;border-radius:9px;background:rgba(46,157,91,.12);color:#2e9d5b;display:flex;align-items:center;justify-content:center}
      .net .ic.down{background:rgba(229,83,61,.12);color:#d0392b}
      .net svg{width:17px;height:17px}
      .net .n{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.net .s{font-size:11.5px;color:var(--secondary-text-color,#727272);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .net .r{text-align:right;font-size:11.5px;color:var(--secondary-text-color,#555);line-height:1.5;white-space:nowrap}
      [hidden]{display:none!important}
      @container (max-width:460px){.top{grid-template-columns:1fr}.nas{max-width:240px;margin:0 auto}.drives,.sys{grid-template-columns:1fr 1fr}}
    </style>
    <ha-card>
      <div class="head"><span class="t" id="title"></span><button class="pill ok" id="pill"></button></div>
      <div class="top"><button id="art">${art}</button>
        <button class="vol" id="vol"><div class="k"><span id="vname"></span><span id="vraid"></span></div>
          <div class="big" id="vbig"></div><div class="bar" id="vbar"><b id="vb"></b></div>
          <div class="sub"><span id="vfree"></span><span id="vdelta"></span></div>
          <svg class="spark" id="spark" viewBox="0 0 300 36" preserveAspectRatio="none"></svg>
          <div class="sub"><span id="vproj"></span><span id="vdays"></span></div></button></div>
      <div id="dsec"><div class="lbl"><span>Drives</span><span id="warn"></span></div><div class="drives" id="drives"></div></div>
      <div class="lbl"><span>System</span><span id="fw"></span></div>
      <div class="sys" id="sys"></div>
      <div id="nsec"><div class="lbl"><span>Network</span></div><div class="nets" id="nets"></div></div>
    </ha-card>`;
    this._root = root;
    const $ = (id) => root.getElementById(id);
    this._$ = $;
    const v = c.volume || {};
    $("pill").addEventListener("click", () => this._more(c.status));
    $("art").addEventListener("click", () => this._more(c.status));
    $("vol").addEventListener("click", () => this._more(v.used || v.percent));
    $("vname").textContent = v.name || "Volume 1";
    $("vraid").textContent = v.label || "";
    $("warn").textContent = `warning at ${c.warn_temp} °C`;
    $("vdays").textContent = `${c.trend_days} days`;

    const drives = $("drives");
    this._drv = (c.drives || []).map((d, i) => {
      const el = document.createElement("button");
      el.className = "drv";
      el.innerHTML = `<div class="n"><span></span><b></b></div><div class="tmp"></div><div class="th"><i></i><u style="left:${Math.min(98, c.warn_temp / (c.warn_temp + 5) * 100)}%"></u></div><div class="m"></div>`;
      el.querySelector(".n span").textContent = d.name || `Bay ${i + 1}`;
      el.addEventListener("click", () => this._more(d.temperature || d.status));
      drives.appendChild(el);
      return [d, el];
    });
    $("dsec").hidden = !this._drv.length;

    const sys = $("sys");
    const box = (k, id, more) => {
      const el = document.createElement("button");
      el.className = "st";
      el.innerHTML = `<div class="k">${k}</div><div class="v" id="${id}v"></div><div id="${id}x"></div><div class="s" id="${id}s"></div>`;
      el.addEventListener("click", () => this._more(more));
      sys.appendChild(el);
    };
    if (c.cpu) box("CPU", "cpu", c.cpu);
    if (c.memory) box("Memory", "mem", c.memory);
    if (c.system_temp || c.cpu_temp) box(c.system_temp ? "System temp" : "CPU temp", "tmp", c.system_temp || c.cpu_temp);
    if (c.uptime) box("Uptime", "up", c.uptime);

    const nets = $("nets");
    this._nets = (c.networks || []).map(n => {
      const el = document.createElement("button");
      el.className = "net";
      el.innerHTML = `<span class="ic"><svg viewBox="0 0 24 24"><path fill="currentColor" d="${NSC_ETH}"/></svg></span><div style="min-width:0"><div class="n"></div><div class="s"></div></div><div class="r"></div>`;
      el.querySelector(".n").textContent = n.name || "eth";
      el.querySelector(".s").textContent = n.label || "";
      el.addEventListener("click", () => this._more(n.download || n.link));
      nets.appendChild(el);
      return [n, el];
    });
    $("nsec").hidden = !this._nets.length;
  }

  _render() {
    if (!this._root) return;
    const $ = this._$, c = this._config, v = c.volume || {};
    const dev = this._device();
    $("title").innerHTML = "";
    $("title").append(c.title || "NAS");
    const sm = document.createElement("small");
    sm.textContent = c.subtitle || [dev && dev.model, dev && (dev.name_by_user || dev.name)].filter(Boolean).join(" · ");
    $("title").appendChild(sm);
    $("fw").textContent = c.firmware || (dev && dev.sw_version ? `${c.os || "QTS"} ${dev.sw_version}` : "");

    // drives
    let ok = 0, bad = 0, hot = 0;
    (this._drv || []).forEach(([d, el]) => {
      const s = this._st(d.status), t = this._num(d.temperature);
      const st = s ? String(s.state).toLowerCase() : null;
      const good = st && NSC_OK.includes(st), unk = !s || ["unavailable", "unknown"].includes(st);
      if (good) ok++; else if (!unk) bad++;
      if (t !== null && t >= c.warn_temp) hot++;
      el.querySelector(".n b").className = good ? "" : unk ? "unk" : "bad";
      el.querySelector(".tmp").innerHTML = t === null ? "—" : `${Math.round(t)}<small> °C</small>`;
      const bar = el.querySelector(".th i");
      bar.style.width = `${t === null ? 0 : Math.min(100, t / (c.warn_temp + 5) * 100)}%`;
      bar.classList.toggle("hot", t !== null && t >= c.warn_temp);
      const m = el.querySelector(".m");
      m.textContent = unk ? (d.status ? "No SMART data" : d.model || "") : good ? "SMART OK" : `SMART ${s.state}`;
      m.classList.toggle("bad", !good && !unk);
    });
    const bleds = this._root.querySelectorAll(".bled");
    (this._drv || []).forEach(([d], i) => {
      const s = this._st(d.status), st = s ? String(s.state).toLowerCase() : "";
      if (bleds[i]) bleds[i].setAttribute("fill", NSC_OK.includes(st) ? "#3dd17a" : ["", "unavailable", "unknown"].includes(st) ? "#6b7078" : "#e5533d");
    });

    // pill
    const sysS = this._st(c.status);
    const sysOk = !sysS || NSC_OK.includes(String(sysS.state).toLowerCase());
    const offline = sysS && ["unavailable", "unknown"].includes(sysS.state);
    const pct = this._num(v.percent);
    const n = (this._drv || []).length;
    const pill = $("pill");
    let cls = "ok", txt;
    if (offline) { cls = "bad"; txt = "Offline"; }
    else if (bad) { cls = "bad"; txt = `${bad} drive${bad > 1 ? "s" : ""} failing`; }
    else if (!sysOk) { cls = "warn"; txt = `Status ${sysS.state}`; }
    else if (hot) { cls = "warn"; txt = `${hot} drive${hot > 1 ? "s" : ""} hot`; }
    else if (pct !== null && pct >= (c.volume_warn || 90)) { cls = "warn"; txt = `Volume ${Math.round(pct)}% full`; }
    else txt = n ? `Healthy · ${ok} of ${n} drives OK` : "Healthy";
    pill.className = `pill ${cls}`;
    pill.textContent = txt;
    this._root.querySelector(".pled").setAttribute("fill", cls === "ok" ? "#3dd17a" : cls === "warn" ? "#f0a400" : "#e5533d");

    // volume
    let size = this._bytes(v.size), used = this._bytes(v.used), free = this._bytes(v.free);
    if (size === null && used !== null && free !== null) size = used + free;
    if (used === null && size !== null && pct !== null) used = size * pct / 100;
    if (free === null && size !== null && used !== null) free = size - used;
    const p = pct !== null ? pct : (size && used !== null ? used / size * 100 : null);
    $("vbig").innerHTML = used !== null && size ? `${nscTB(used)}<small>of ${nscTB(size)} TB</small>` : p !== null ? `${Math.round(p)}<small>% used</small>` : "—";
    $("vb").style.width = `${p === null ? 0 : Math.min(100, p)}%`;
    $("vbar").className = `bar ${p !== null && p >= (c.volume_warn || 90) ? "bad" : p !== null && p >= 80 ? "warn" : ""}`;
    $("vfree").textContent = p === null ? "" : `${Math.round(p)}% used${free !== null ? ` · ${nscSize(free)} free` : ""}`;

    // trend + projection
    const tr = this._trend || [];
    const spark = $("spark");
    if (tr.length > 1) {
      // trend values in the statistic's unit: percent, or a size unit
      const isPct = this._trendId === v.percent && !v.used;
      const unitS = this._st(this._trendId);
      const u = String((unitS && unitS.attributes.unit_of_measurement) || "B").toLowerCase().replace("bytes", "b");
      const toBytes = (x) => isPct ? (size ? size * x / 100 : x) : x * (NSC_BYTES[u] || 1);
      const series = tr.map(toBytes);
      if (used !== null) series.push(used);
      const mn = Math.min(...series), mx = Math.max(...series), rg = (mx - mn) || 1;
      const pts = series.map((x, i) => `${(i / (series.length - 1) * 300).toFixed(1)},${(34 - (x - mn) / rg * 30).toFixed(1)}`).join(" ");
      spark.innerHTML = `<polygon points="0,36 ${pts} 300,36" fill="rgba(46,157,91,.12)"/><polyline points="${pts}" fill="none" stroke="#2e9d5b" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
      const delta = series[series.length - 1] - series[0];
      const days = Math.max(1, tr.length);
      const sign = delta >= 0 ? "+" : "−";
      $("vdelta").textContent = isPct && !size ? `${sign}${Math.abs(delta).toFixed(1)}% in ${days} days` : `${sign}${nscSize(Math.abs(delta))} in ${days} days`;
      const perDay = delta / days;
      let proj = "";
      if (free !== null && perDay > 0) {
        const d = free / perDay;
        proj = d < 45 ? `At this rate full in about ${Math.max(1, Math.round(d))} days`
          : d < 540 ? `At this rate full in about ${Math.round(d / 30.4)} months`
          : `At this rate full in about ${Math.round(d / 365)} years`;
      } else if (perDay <= 0) proj = "Not growing";
      $("vproj").textContent = proj;
      spark.hidden = false;
    } else {
      spark.hidden = !this._trend;
      spark.innerHTML = "";
      $("vdelta").textContent = "";
      $("vproj").textContent = this._trend ? "Trend builds as history is recorded" : "";
    }

    // system
    const g = (id) => this._root.getElementById(id);
    if (g("cpuv")) {
      const cpu = this._num(c.cpu);
      g("cpuv").innerHTML = cpu === null ? "—" : `${Math.round(cpu)}<small>%</small>`;
      g("cpux").innerHTML = `<div class="mbar"><b style="width:${cpu || 0}%;background:${cpu > 85 ? "#e5533d" : "#3d7fd9"}"></b></div>`;
    }
    if (g("memv")) {
      const m = this._num(c.memory);
      g("memv").innerHTML = m === null ? "—" : `${Math.round(m)}<small>%</small>`;
      g("memx").innerHTML = `<div class="mbar"><b style="width:${m || 0}%;background:${m > 90 ? "#e5533d" : "#8e44ad"}"></b></div>`;
      const ms = this._bytes(c.memory_size), mu = this._bytes(c.memory_used);
      g("mems").textContent = ms ? `${mu !== null ? (mu / 1e9).toFixed(1) : (ms * (m || 0) / 100 / 1e9).toFixed(1)} of ${(ms / 1e9).toFixed(1)} GB` : "";
    }
    if (g("tmpv")) {
      const t = this._num(c.system_temp || c.cpu_temp);
      g("tmpv").innerHTML = t === null ? "—" : `${Math.round(t)}<small>°C</small>`;
      const ct = this._num(c.cpu_temp);
      g("tmps").textContent = c.system_temp && ct !== null ? `CPU ${Math.round(ct)} °C` : "";
    }
    if (g("upv")) {
      const s = this._st(c.uptime);
      const t = s ? Date.parse(s.state) : NaN;
      if (isNaN(t)) { g("upv").textContent = "—"; g("ups").textContent = ""; }
      else {
        const mins = Math.max(0, (Date.now() - t) / 60000), d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), mm = Math.floor(mins % 60);
        g("upv").innerHTML = d ? `${d}<small>d</small> ${h}<small>h</small>` : h ? `${h}<small>h</small> ${mm}<small>m</small>` : `${mm}<small>m</small>`;
        g("ups").textContent = `since ${nscTime(new Date(t))}`;
      }
    }

    // network
    (this._nets || []).forEach(([n, el]) => {
      const l = this._st(n.link);
      const up = !l || ["up", "on", "connected"].includes(String(l.state).toLowerCase());
      el.querySelector(".ic").classList.toggle("down", !up);
      const dn = this._mbps(n.download), upl = this._mbps(n.upload);
      const f = (x) => x === null ? "—" : x >= 100 ? Math.round(x) : x >= 10 ? x.toFixed(0) : x.toFixed(1);
      el.querySelector(".r").innerHTML = !up ? `<span style="color:#d0392b">Link down</span>` : (n.download || n.upload) ? `↓ ${f(dn)} Mb/s<br>↑ ${f(upl)} Mb/s` : "Link up";
    });
  }
}

const NSC_LABELS = { title: "Title", subtitle: "Subtitle", brand: "Brand on front panel", bays: "Bays drawn", os: "OS name", warn_temp: "Drive warning (°C)", trend_days: "Trend days",
  status: "Status sensor", uptime: "Uptime sensor", cpu: "CPU usage", cpu_temp: "CPU temperature", memory: "Memory usage (%)", memory_size: "Memory size", memory_used: "Memory used", system_temp: "System temperature",
  name: "Name", label: "Label", percent: "Used (%)", size: "Size", used: "Used space", free: "Free space", temperature: "Temperature", link: "Link status", download: "Download", upload: "Upload" };

class NasStatusCardEditor extends HTMLElement {
  setConfig(config) {
    const norm = JSON.stringify({ ...config, type: undefined });
    if (norm === this._norm) return;
    this._norm = norm;
    this._config = { ...config };
    this._render();
  }
  set hass(hass) { this._hass = hass; (this._forms || []).forEach(f => (f.hass = hass)); }
  _emit() {
    const out = { ...this._config, type: this._config.type || "custom:nas-status-card" };
    this._norm = JSON.stringify({ ...out, type: undefined });
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: out }, bubbles: true, composed: true }));
  }
  _clean(o) { const n = { ...o }; Object.keys(n).forEach(k => { if (n[k] === "" || n[k] == null) delete n[k]; }); return n; }
  _form(schema, data, cb) {
    const f = document.createElement("ha-form");
    f.computeLabel = (s) => NSC_LABELS[s.name] || s.name;
    f.schema = schema; f.data = data; f.hass = this._hass;
    f.addEventListener("value-changed", (e) => cb(this._clean(e.detail.value)));
    this._forms.push(f);
    return f;
  }
  _box(title, body, ctl) {
    const box = document.createElement("details");
    box.style.cssText = "border:1px solid var(--divider-color);border-radius:12px;padding:8px 12px;margin-top:10px";
    const s = document.createElement("summary");
    s.style.cssText = "cursor:pointer;display:flex;justify-content:space-between;align-items:center";
    const t = document.createElement("span"); t.textContent = title; s.appendChild(t);
    if (ctl) s.appendChild(ctl);
    box.appendChild(s); box.appendChild(body);
    return box;
  }
  _list(key, title, schema, addLabel) {
    (this._config[key] || []).forEach((it, i) => {
      const ctl = document.createElement("mwc-button");
      ctl.textContent = "Remove";
      ctl.addEventListener("click", (e) => { e.preventDefault(); this._config[key] = this._config[key].filter((_, j) => j !== i); this._emit(); this._render(); });
      this.appendChild(this._box(it.name || `${title} ${i + 1}`, this._form(schema, it, (v) => { this._config[key] = this._config[key].map((x, j) => (j === i ? v : x)); this._emit(); }), ctl));
    });
    const add = document.createElement("mwc-button");
    add.textContent = addLabel; add.style.marginTop = "8px";
    add.addEventListener("click", () => { this._config[key] = [...(this._config[key] || []), {}]; this._emit(); this._render(); });
    this.appendChild(add);
  }
  _render() {
    this.innerHTML = ""; this._forms = [];
    const S = { entity: { domain: "sensor" } };
    this.appendChild(this._form([{ name: "", type: "grid", schema: [
      { name: "title", selector: { text: {} } }, { name: "subtitle", selector: { text: {} } },
      { name: "brand", selector: { text: {} } }, { name: "bays", selector: { number: { mode: "box", min: 1, max: 8 } } },
      { name: "warn_temp", selector: { number: { mode: "box", min: 30, max: 80 } } }, { name: "trend_days", selector: { number: { mode: "box", min: 2, max: 365 } } }] }],
      { warn_temp: 55, trend_days: 30, bays: 4, ...this._config }, (v) => { this._config = { ...this._config, ...v }; this._emit(); }));
    this.appendChild(this._box("System", this._form([{ name: "", type: "grid", schema:
      ["status", "uptime", "cpu", "cpu_temp", "memory", "memory_size", "memory_used", "system_temp"].map(n => ({ name: n, selector: S })) }],
      this._config, (v) => { this._config = { ...this._config, ...v }; this._emit(); })));
    this.appendChild(this._box("Volume", this._form([{ name: "", type: "grid", schema: [
      { name: "name", selector: { text: {} } }, { name: "label", selector: { text: {} } },
      ...["percent", "size", "used", "free"].map(n => ({ name: n, selector: S }))] }],
      this._config.volume || {}, (v) => { this._config.volume = v; this._emit(); })));
    this._list("drives", "Drive", [{ name: "", type: "grid", schema: [{ name: "name", selector: { text: {} } }, { name: "status", selector: S }, { name: "temperature", selector: S }] }], "Add drive");
    this._list("networks", "Interface", [{ name: "", type: "grid", schema: [{ name: "name", selector: { text: {} } }, { name: "label", selector: { text: {} } },
      { name: "link", selector: S }, { name: "download", selector: S }, { name: "upload", selector: S }] }], "Add interface");
  }
}

if (!customElements.get("nas-status-card")) customElements.define("nas-status-card", NasStatusCard);
if (!customElements.get("nas-status-card-editor")) customElements.define("nas-status-card-editor", NasStatusCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.find(c => c.type === "nas-status-card")) {
  window.customCards.push({
    type: "nas-status-card",
    name: "NAS Status Card",
    description: "NAS at a glance: drawn front panel, volume use with trend and fill projection, drive health and temps, system stats and network.",
    preview: false,
    documentationURL: "https://github.com/mycrouch/nas-status-card",
  });
}
console.info(`%c NAS-STATUS-CARD %c v${NSC_VERSION} `, "background:#22262b;color:#fff", "background:#2e9d5b;color:#fff");
