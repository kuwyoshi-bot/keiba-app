(() => {
  const D = window.KEIBA_DATA;
  const $view = document.getElementById("view");
  const TYPE_COLOR = { 日: "var(--jp)", 米: "var(--us)", 欧: "var(--eu)" };
  const TYPE_NAME = { 日: "日本型", 米: "米国型", 欧: "欧州型" };
  // 大系統：netkeibaの血統表と同じ分け方・同じ色。小系統（s.line）から決める
  const BIG_LINES = [
    { name: "サンデーサイレンス系", short: "サンデー", tag: "サンデー", bg: "#c8f0f8", fg: "#0b4a57", re: /サンデー|ディープ/ },
    { name: "ターントゥ系", short: "ターントゥ", tag: "ターントゥ", bg: "#ccf5a6", fg: "#2c4a0c", re: /ロベルト|ターントゥ|ヘイルトゥリーズン/ },
    { name: "ノーザンダンサー系", short: "ノーザンダンサー", tag: "ノーザン", bg: "#e0c6f8", fg: "#432066", re: /ノーザンダンサー|ダンチヒ|サドラー|ストームバード|ヴァイスリージェント|ニジンスキー|リファール|ヌレイエフ/ },
    { name: "ナスルーラ系", short: "ナスルーラ", tag: "ナスルーラ", bg: "#f8a8d8", fg: "#5e1240", re: /ナスルーラ|プリンスリーギフト|エーピーインディ|グレイソヴリン|ネヴァーベンド|ボールドルーラー/ },
    { name: "ネイティヴダンサー系", short: "ネイティヴダンサー", tag: "ネイティヴ", bg: "#f8d098", fg: "#5c3a08", re: /ミスプロ|キングマンボ|フォーティナイナー|ファピアノ|ゴーンウェスト|ネイティヴ/ },
    { name: "ハンプトン系", short: "ハンプトン", tag: "ハンプトン", bg: "#e8c4a8", fg: "#5a3214", re: /ハンプトン/ },
    { name: "セントサイモン系", short: "セントサイモン", tag: "セントサイモン", bg: "#fafa98", fg: "#55550a", re: /セントサイモン/ },
    { name: "その他", short: "その他", tag: "その他", bg: "#dddddd", fg: "#333333", re: /./ },
  ];
  const bigLine = (s) => BIG_LINES.find((b) => b.re.test(s.line || "")) || BIG_LINES[BIG_LINES.length - 1];

  // ---------- state ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("turfnote:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("turfnote:" + k, JSON.stringify(v)); } catch {} },
  };
  const state = Object.assign({ route: "course", venue: "東京", surface: "芝", label: "芝1600", skin: "midnight", zukan: "all" }, store.get("state", {}));
  const save = () => store.set("state", state);

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SIRE = Object.fromEntries((D.sires || []).map((s) => [s.name, s]));
  const reEsc = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sireNames = [...new Set([...Object.keys(D.sireType), ...Object.keys(SIRE)])].sort((a, b) => b.length - a.length);
  const sireRe = new RegExp("(" + sireNames.map(reEsc).join("|") + ")", "g");
  // 名前はそのまま入れる（%で符号化すると、数字の%を飾る処理とぶつかる）
  const sireHref = (n) => "#sire/" + n;
  const sireTag = (m) => SIRE[m]
    ? `<a class="sire t-${D.sireType[m]}" href="${sireHref(m)}">${m}</a>`
    : `<span class="sire t-${D.sireType[m] || ""}">${m}</span>`;
  // 図鑑・レッスンの中だけ、型や系統の言葉をレッスンへのリンクにする
  const TERMS = [
    [/(日本型|米国型|欧州型)/g, 2],
    [/(ディープ系|[PTDL]サンデー系)/g, 3],
    [/(根幹距離|非根幹距離)/g, 4],
  ];
  const rich = (s, opt = {}) => {
    let h = esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
    if (opt.terms) TERMS.forEach(([re, n]) => { h = h.replace(re, `<a class="term" href="#lesson/${n}">$1</a>`); });
    h = h.replace(/\[\[(\d+)\]\]/g, (_, n) => { const l = D.lessons.find((x) => x.n === +n); return `<a class="term" href="#lesson/${n}">レッスン${n}${l ? "「" + esc(l.title) + "」" : ""}</a>`; });
    return h
      .replace(sireRe, sireTag)
      .replace(/(\d+(?:\.\d+)?%)/g, '<span class="num">$1</span>');
  };
  const ckey = (c) => `${c.venue}|${c.label}`;
  // コース名。内回りと外回りがある競馬場の芝は「内」「外」を必ず付ける（例：京都 芝1400内／京都 芝1400外）
  const cname = (k) => {
    const [v, l] = k.split("|");
    const two = ["中山", "阪神", "京都", "新潟"].includes(v) && l.startsWith("芝") && !l.endsWith("外") && !(v === "新潟" && l === "芝1000");
    return `${v} ${l}${two ? "内" : ""}`;
  };
  // 「よく来る」（複勝率＝結果）と「妙味」（過去の回収率）を分けて判定する
  const isGood = (r) => r.n >= 20 && r.p >= r.avg * 1.2;
  const isValue = (r) => r.n >= 20 && r.p >= r.avg * 0.85 && (r.f >= 100 || (r.t >= 120 && r.f >= 90));
  const isWeak = (r) => r.n >= 20 && r.p <= r.avg * 0.75;
  const labels = (r) => [
    isGood(r) ? '<span class="lab good">よく来る</span>' : "",
    isValue(r) ? '<span class="lab value">妙味</span>' : "",
    isWeak(r) ? '<span class="lab weak">来ていない</span>' : "",
    isFew(r) ? `<span class="lab few">参考・${r.n}走</span>` : "",
  ].join("");
  // 走数が少ない数字は「参考」。たまたまの当たり外れで大きく動くので、見た目でも薄くする
  const FEW = 50;
  const isFew = (r) => r.n < FEW;
  const factLine = (r) => `<span class="num">${r.n}</span>走・複勝率 <b class="num">${r.p}%</b><span class="muted">（平均${r.avg}%）</span>・単回<span class="num">${r.t}</span>／複回<span class="num">${r.f}</span>`;
  const rowFor = (name, k) => (SIRE[name]?.rows || []).find((r) => r.k === k);
  const coursesOf = (v, s) => D.courses.filter((c) => c.venue === v && c.surface === s);
  const find = () => D.courses.find((c) => c.venue === state.venue && c.label === state.label);
  const venueInfo = (v) => D.venues.find((x) => x.name === v);
  const pct = (s) => { const m = String(s || "").match(/(\d+)%/); return m ? +m[1] : null; };

  function ensureValid() {
    let list = coursesOf(state.venue, state.surface);
    if (!list.length) { state.surface = state.surface === "芝" ? "ダート" : "芝"; list = coursesOf(state.venue, state.surface); }
    if (!list.find((c) => c.label === state.label)) state.label = list[0]?.label;
  }

  // 芝に内回りと外回りの2つのコースがある競馬場。ここでは「外」と付いていない芝は内回り
  const TWO_LOOPS = ["中山", "阪神", "京都", "新潟"];
  const loopOf = (c) => {
    if (c.surface !== "芝") return "";
    if (c.venue === "新潟" && c.label === "芝1000") return "直線";
    if (!TWO_LOOPS.includes(c.venue)) return "";
    return c.label.endsWith("外") ? "外回り" : "内回り";
  };
  const leanText = (l) => (l.strong ? "かなり" : "") + l.side;
  const labelParts = (c) => ({ surf: c.surface === "芝" ? "芝" : "ダート", dist: c.dist, tag: loopOf(c) });

  // 画面だけで使う一時的な状態（保存しない）
  const ui = { meetEdit: false, meetDraft: [], showAll: false, favEdit: false };
  // 画面の下に一言だけ出す
  let toastTimer;
  function toast(msg) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ---------- course view ----------
  // 今週の開催：今日以降でいちばん近い開催日から、続けて開催する日（土日・月曜の祝日など）をひとまとまりにする
  function weekInfo() {
    const S = D.schedule; if (!S) return null;
    const pad = (n) => String(n).padStart(2, "0");
    const t = new Date(); const q = new URLSearchParams(location.search).get("today");
    const today = q || `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
    const all = Object.keys(S.days).sort();
    const i0 = all.findIndex((d) => d >= today); if (i0 < 0) return null;
    const days = [all[i0]];
    for (let i = i0 + 1; i < all.length; i++) {
      const gap = (new Date(all[i]) - new Date(days[days.length - 1])) / 864e5;
      if (gap > 2) break; days.push(all[i]);
    }
    const venues = D.venues.map((x) => x.name).filter((n) => days.some((d) => S.days[d].includes(n)));
    const rank = { G1: 0, G2: 1, G3: 2 };
    const races = S.races.filter((r) => days.includes(r.d)).sort((a, b) => (rank[a.g] ?? 3) - (rank[b.g] ?? 3) || a.d.localeCompare(b.d));
    return { days, venues, races, isToday: days[0] === today };
  }

  function renderCourse() {
    ensureValid();
    const v = venueInfo(state.venue);
    const c = find();
    const list = coursesOf(state.venue, state.surface);
    const lp = labelParts(c);

    // 今週の開催（選んだ競馬場だけを並べ、ほかはたたむ）
    const meet = state.meet || [];
    const vbtn = (x) => `
      <button class="venue ${x.name === state.venue ? "is-active" : ""}" data-venue="${x.name}">
        <span class="v-jp">${x.name}</span>
      </button>`;
    let venueBlock;
    if (ui.meetEdit) {
      venueBlock = `
        <div class="meet-edit">
          <p class="meet-h">今週の開催を選ぶ（いくつでも）</p>
          <div class="meet-grid">${D.venues.map((x) => `<button class="venue ${ui.meetDraft.includes(x.name) ? "is-picked" : ""}" data-mpick="${x.name}"><span class="v-jp">${x.name}</span></button>`).join("")}</div>
          <div class="meet-btns">
            <button class="btn-pri" data-mok>決定</button>
            ${meet.length ? '<button class="btn" data-mclear>解除</button>' : ""}
            <button class="btn" data-mcancel>やめる</button>
          </div>
        </div>`;
    } else {
      const locked = meet.length > 0;
      const shown = locked && !ui.showAll ? D.venues.filter((x) => meet.includes(x.name)) : D.venues;
      const more = locked ? `<button class="venue more" data-more>${ui.showAll ? "閉じる" : "ほか ▸"}</button>` : "";
      venueBlock = `
        <div class="vhead">
          <p class="label-sm" style="margin:0">${locked ? "今週の開催" : "競馬場"}</p>
          <button class="meet-btn ${locked ? "on" : ""}" data-medit>${locked ? "開催を変える" : "今週の開催を選ぶ"}</button>
        </div>
        <div class="scroller ${locked && !ui.showAll ? "meetrow" : ""}">${shown.map(vbtn).join("")}${more}</div>`;
    }
    const dists = list.map((x) => {
      const lp2 = loopOf(x);
      const t = lp2 === "外回り" ? '<small class="lo">外</small>' : lp2 === "内回り" ? '<small class="li">内</small>' : lp2 === "直線" ? "<small>直</small>" : "";
      return `<button class="dist ${x.label === state.label ? "is-active" : ""}" data-label="${x.label}">${x.dist}${t}</button>`;
    }).join("");

    const startPill = c.surface === "ダート"
      ? (c.turfStart ? `<span class="pill pill-turf">芝スタート</span>` : `<span class="pill">ダートスタート</span>`)
      : "";
    const wet = state.going === "重";
    const pills = [
      lp.tag ? `<span class="pill pill-loop ${lp.tag === "内回り" ? "li" : lp.tag === "外回り" ? "lo" : ""}">${lp.tag}</span>` : "",
      c.lean ? `<span class="pill pill-lean ${c.lean.side === "先行寄り" ? "fw" : c.lean.side === "差し寄り" ? "cl" : ""}${c.lean.strong ? " strong" : ""}">${leanText(c.lean)}</span>` : "",
      wet ? `<span class="pill pill-wet">☂ 重・不良</span>` : "",
      startPill,
      `<span class="pill">${v.turn}</span>`,
    ].join("");

    // お気に入り（★を付けたコースを上にまとめる）
    const favs = state.favs || [];
    const key = ckey(c);
    const isFav = favs.includes(key);
    // ☆は付けるだけ。外すのは「編集」から（誤タップで消えないように）
    if (!favs.length) ui.favEdit = false;
    const favRow = !favs.length ? "" : ui.favEdit ? `
        <div class="favs editing">
          <div class="favs-chips">${favs.map((k) => `<button class="fav del" data-fdel="${esc(k)}">${esc(cname(k))}<b>×</b></button>`).join("")}</div>
          <div class="meet-btns">
            <button class="btn danger" data-fclear>全部外す</button>
            <button class="btn-pri" data-fdone>完了</button>
          </div>
        </div>` : `
        <div class="favs">
          <span class="favs-l">★</span>
          <div class="scroller favs-s">${favs.map((k) => `<button class="fav ${k === key ? "is-active" : ""}" data-fav="${esc(k)}">${esc(cname(k))}</button>`).join("")}</div>
          <button class="favedit" data-fedit>編集</button>
        </div>`;

    // 今週の開催と重賞（JRAの日程から、今日の日付で決める。競馬場は自分で押して選ぶ）
    const wk = weekInfo();
    const wd = (iso) => { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}/${d.getDate()}(${"日月火水木金土"[d.getDay()]})`; };
    const weekRow = !wk ? "" : `
        <div class="week">
          <div class="week-h"><span class="week-t">${wk.isToday ? "今日から" : "今週"}</span><span class="week-d">${wk.days.map(wd).join("・")}</span>
            <span class="week-v">${wk.venues.map((n) => `<button class="wv ${n === state.venue ? "is-active" : ""}" data-wv="${n}">${n}</button>`).join("")}</span></div>
          ${wk.races.length ? `<div class="scroller week-r">${wk.races.map((r, i) => `<button class="wr ${r.label && r.venue === state.venue && r.label === state.label ? "is-active" : ""}" data-wr="${i}" ${r.label ? "" : "disabled"}>
              <b class="gr ${r.g.toLowerCase()}">${r.g}</b><span class="wr-n">${esc(r.name)}</span><span class="wr-c">${r.venue}${r.s}${r.dist}</span></button>`).join("")}</div>` : ""}
        </div>`;

    $view.innerHTML = `
      <section class="picker">
        ${weekRow}
        ${favRow}
        ${venueBlock}
        <div class="row2">
          <div class="seg">
            <button data-s="芝" class="${state.surface === "芝" ? "is-active" : ""}">芝</button>
            <button data-s="ダート" class="${state.surface === "ダート" ? "is-active" : ""}">ダート</button>
          </div>
          <div class="scroller dists">${dists}</div>
        </div>
        <div class="row3">
          <span class="label-sm" style="margin:0">馬場</span>
          <div class="seg going">
            <button data-g="良" class="${!wet ? "is-active" : ""}">良</button>
            <button data-g="重" class="${wet ? "is-active" : ""}">☂ 重・不良</button>
          </div>
        </div>
      </section>

      <article class="fade ${wet ? "is-wet" : ""}" id="course">
        <section class="hero">
          <img src="img/${v.slug}-3d.jpg" alt="${v.name}競馬場の立体図（JRA）">
          <button class="favstar ${isFav ? "on" : ""}" data-star aria-label="${isFav ? "お気に入りに入っている" : "お気に入りに入れる"}">${isFav ? "★" : "☆"}</button>
          <div class="hero-in">
            <div class="hero-en">${v.en} RACECOURSE</div>
            <div class="hero-title">
              <span class="surf ${lp.surf === "ダート" ? "dirt" : ""}">${lp.surf}</span>
              <span class="d">${lp.dist}<small>m</small></span>
            </div>
            <div class="pills">${pills}</div>
          </div>
        </section>

        <p class="sechint">↔ 長押しで並べ替え</p>
        <nav class="secnav" aria-label="このページの見出し"></nav>
        ${wet ? renderWet(c) : ""}
        ${renderMap(v, c)}
        ${renderBuyAvoid(c)}
        ${renderPoints(c)}
        ${renderWhy(v, c)}
        ${renderSires(c)}
        ${renderTypes(c)}
        ${renderRace(c)}
        ${renderCaution(c)}
        ${renderMeet(v, c)}
        ${renderJockeyCard(c)}
        ${renderTrainerCard(c)}
        ${renderPeople(c)}
        ${wet ? "" : renderRain(c)}
        ${renderSimilar(c)}
        ${renderTrack(v, c)}
        <p class="foot">血統・枠・人気・騎手・母父：スマート出馬表 5年集計（2021.11〜2026.11）<br>脚質：うまめし（2023年〜）／コース図：JRA<br>自分用のメモ。数字は過去の集計で、走数が少ないものは参考程度。</p>
      </article>`;

    $view.querySelectorAll("[data-g]").forEach((b) => b.onclick = () => { state.going = b.dataset.g; save(); renderCourse(); });
    $view.querySelectorAll(".sim").forEach((b) => b.addEventListener("click", () => window.scrollTo(0, 0)));
    $view.querySelectorAll("[data-fav]").forEach((b) => b.onclick = () => {
      const [fv, fl] = b.dataset.fav.split("|");
      state.venue = fv; state.label = fl; state.surface = fl.startsWith("芝") ? "芝" : "ダート"; save(); renderCourse();
    });
    const star = $view.querySelector("[data-star]");
    if (star) star.onclick = () => {
      const f = state.favs || [];
      if (f.includes(key)) { toast("お気に入りから外すときは、いちばん上の★の列の「編集」から"); return; }
      state.favs = [...f, key]; save(); renderCourse();
      toast("★ お気に入りに入れました");
    };
    const on = (sel, fn) => $view.querySelectorAll(sel).forEach((b) => b.onclick = () => fn(b));
    on("[data-fedit]", () => { ui.favEdit = true; renderCourse(); });
    on("[data-fdone]", () => { ui.favEdit = false; renderCourse(); });
    on("[data-fdel]", (b) => { state.favs = (state.favs || []).filter((x) => x !== b.dataset.fdel); save(); renderCourse(); });
    on("[data-fclear]", () => { if (confirm("お気に入りを全部外しますか？")) { state.favs = []; ui.favEdit = false; save(); renderCourse(); } });
    on("[data-medit]", () => { ui.meetEdit = true; ui.meetDraft = [...(state.meet || [])]; renderCourse(); });
    on("[data-mpick]", (b) => { const n = b.dataset.mpick; ui.meetDraft = ui.meetDraft.includes(n) ? ui.meetDraft.filter((x) => x !== n) : [...ui.meetDraft, n]; renderCourse(); });
    on("[data-mok]", () => {
      // 10場の並び順のまま保存。今のコースが外れたら、選んだ最初の競馬場へ
      state.meet = D.venues.map((x) => x.name).filter((n) => ui.meetDraft.includes(n));
      if (state.meet.length && !state.meet.includes(state.venue)) { state.venue = state.meet[0]; state.label = null; }
      ui.meetEdit = false; ui.showAll = false; save(); renderCourse();
    });
    on("[data-mclear]", () => { state.meet = []; ui.meetEdit = false; ui.showAll = false; save(); renderCourse(); });
    on("[data-mcancel]", () => { ui.meetEdit = false; renderCourse(); });
    on("[data-more]", () => { ui.showAll = !ui.showAll; renderCourse(); });
    $view.querySelectorAll("[data-venue]").forEach((b) => b.onclick = () => { state.venue = b.dataset.venue; state.label = null; save(); renderCourse(); });
    $view.querySelectorAll("[data-wv]").forEach((b) => b.onclick = () => { state.venue = b.dataset.wv; state.label = null; save(); renderCourse(); });
    $view.querySelectorAll("[data-wr]").forEach((b) => b.onclick = () => {
      const r = wk.races[+b.dataset.wr]; if (!r || !r.label) return;
      state.venue = r.venue; state.surface = r.s === "ダ" ? "ダート" : "芝"; state.label = r.label; save(); renderCourse();
      window.scrollTo({ top: 0 });
    });
    $view.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => { state.surface = b.dataset.s; state.label = null; save(); renderCourse(); });
    $view.querySelectorAll("[data-label]").forEach((b) => b.onclick = () => { state.label = b.dataset.label; save(); renderCourse(); });
    // 見出しボタン：画面にあるカードの見出しから作る
    const SEC = [["重・不良のとき", "☂ 雨"], ["スタートからゴールまで", "構図"], ["注目ポイント", "注目"], ["このコースの種牡馬", "種牡馬"],
      ["父の型と複勝率", "父の型"], ["枠・人気・展開", "枠・展開"], ["このコースの騎手", "騎手"], ["このコースの厩舎", "厩舎"], ["母父（このコース）", "母父"], ["雨の日（重・不良）", "雨の日"], ["競馬場のクセ", "競馬場"]];
    const secs = [];
    const bs = $view.querySelector("#course > .bs");
    $view.querySelectorAll("#course > section.card, #course > .bs").forEach((el, i) => {
      let nm = null;
      if (el === bs) nm = "買い・消し";
      else { const h = el.querySelector(".card-h h2")?.textContent || ""; const hit = SEC.find(([t]) => h.includes(t)); nm = hit && hit[1]; }
      if (!nm) return;
      el.dataset.sec = String(i);
      secs.push({ el, nm, i });
    });
    // 並び順：保存した順（state.secOrder）を先に、残りは元の順。カードの場所（枠）は変えず、中身を入れ替える
    const ordered = (names) => {
      const pos = (s) => { const k = names.indexOf(s.nm); return k < 0 ? 1000 + s.i : k; };
      return [...secs].sort((a, b) => pos(a) - pos(b));
    };
    const placeSecs = (list) => {
      const marks = secs.map((s) => { const m = document.createComment(""); s.el.before(m); return m; });
      marks.forEach((m, k) => { m.replaceWith(list[k].el); });
    };
    const order = state.secOrder || [];
    if (order.length) placeSecs(ordered(order));
    const nav = $view.querySelector(".secnav");
    nav.innerHTML = ordered(order).map((s) => `<button data-go-sec="${s.i}" data-nm="${s.nm}">${s.nm}</button>`).join("")
      + (order.length ? `<button class="secreset" data-secreset>↺ 元の順</button>` : "");
    nav.querySelector("[data-secreset]")?.addEventListener("click", () => {
      delete state.secOrder; save(); placeSecs(ordered([])); renderSecReset(); toast("元の順番に戻しました");
    });
    function renderSecReset() {
      // 元の順のボタンを並べ直す（画面を作り直さずに）
      const chips = ordered(state.secOrder || []).map((s) => nav.querySelector(`[data-nm="${s.nm}"]`));
      chips.forEach((b) => nav.appendChild(b));
      const r = nav.querySelector("[data-secreset]");
      if (state.secOrder && !r) nav.insertAdjacentHTML("beforeend", `<button class="secreset" data-secreset>↺ 元の順</button>`);
      if (!state.secOrder && r) r.remove();
      nav.querySelector("[data-secreset]")?.addEventListener("click", () => {
        delete state.secOrder; save(); placeSecs(ordered([])); renderSecReset(); toast("元の順番に戻しました");
      });
    }
    let dragged = false;
    nav.querySelectorAll("[data-go-sec]").forEach((b) => {
      b.onclick = () => {
        if (dragged) { dragged = false; return; }
        nav.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
        $view.querySelector(`[data-sec="${b.dataset.goSec}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      b.oncontextmenu = (e) => e.preventDefault();
      // 長押し（0.3秒）で持ち上げ → 左右に動かす → 離すと並び替え。指がすぐ動いたら横スクロールとみなす
      b.addEventListener("pointerdown", (e) => {
        if (e.button && e.button !== 0) return;
        const x0 = e.clientX, y0 = e.clientY;
        let lifted = false, grab = 0, px = x0;
        const place = () => {
          b.style.transform = "";
          const left = b.getBoundingClientRect().left;
          b.style.transform = `translateX(${px - grab - left}px)`;
        };
        const timer = setTimeout(() => {
          lifted = true; dragged = true;
          grab = x0 - b.getBoundingClientRect().left;
          b.classList.add("lifted"); nav.classList.add("dragging");
          try { b.setPointerCapture(e.pointerId); } catch (_) {}
          navigator.vibrate?.(10);
        }, 300);
        const move = (ev) => {
          if (!lifted) {
            if (Math.abs(ev.clientX - x0) > 8 || Math.abs(ev.clientY - y0) > 8) end(null);
            return;
          }
          px = ev.clientX;
          // 端に近づいたら横に送る
          const nr = nav.getBoundingClientRect();
          if (px < nr.left + 28) nav.scrollLeft -= 8; else if (px > nr.right - 28) nav.scrollLeft += 8;
          const mid = px - grab + b.offsetWidth / 2;
          const prev = b.previousElementSibling, next = b.nextElementSibling;
          if (prev && prev.dataset.nm) { const r = prev.getBoundingClientRect(); if (mid < r.left + r.width / 2) nav.insertBefore(b, prev); }
          if (next && next.dataset.nm) { const r = next.getBoundingClientRect(); if (mid > r.left + r.width / 2) nav.insertBefore(next, b); }
          place();
        };
        const end = (ev) => {
          clearTimeout(timer);
          b.removeEventListener("pointermove", move); b.removeEventListener("pointerup", end); b.removeEventListener("pointercancel", end);
          if (!lifted) return;
          b.classList.remove("lifted"); nav.classList.remove("dragging"); b.style.transform = "";
          const names = [...nav.querySelectorAll("[data-nm]")].map((x) => x.dataset.nm);
          const same = names.join() === ordered([]).map((s) => s.nm).join();
          if (same) delete state.secOrder; else state.secOrder = names;
          save(); placeSecs(ordered(names)); renderSecReset();
          toast(same ? "元の順番です" : names[0] === b.dataset.nm ? `「${names[0]}」をいちばん上にしました` : "順番を保存しました");
          setTimeout(() => { dragged = false; }, 50);
        };
        b.addEventListener("pointermove", move); b.addEventListener("pointerup", end); b.addEventListener("pointercancel", end);
      });
    });
    // 持ち上げている間は、画面のスクロールを止める（iPhone）
    nav.addEventListener("touchmove", (e) => { if (nav.classList.contains("dragging")) e.preventDefault(); }, { passive: false });
    const act = $view.querySelector(".venue.is-active"); if (act) act.scrollIntoView({ inline: "center", block: "nearest" });
    const actd = $view.querySelector(".dist.is-active"); if (actd) actd.scrollIntoView({ inline: "center", block: "nearest" });
  }

  // ---------- コースの構図（スタート→ゴールの模式図） ----------
  // 1周の長さと最後の直線の長さ（m、JRAのコース紹介より。芝はAコース）
  const LOOPS = {
    東京: { 芝: [2083.1, 525.9], ダ: [1899, 501.6] },
    中山: { 芝内: [1667.1, 310], 芝外: [1839.7, 310], ダ: [1493, 308] },
    阪神: { 芝内: [1689, 356.5], 芝外: [2089, 473.6], ダ: [1517.6, 352.7] },
    京都: { 芝内: [1782.8, 328.4], 芝外: [1894.3, 403.7], ダ: [1607.6, 329.1] },
    中京: { 芝: [1705.9, 412.5], ダ: [1530, 410.7] },
    新潟: { 芝内: [1623, 358.7], 芝外: [2223, 658.7], ダ: [1472.5, 353.9] },
    札幌: { 芝: [1640.9, 266.1], ダ: [1487, 264.3] },
    函館: { 芝: [1626.6, 262.1], ダ: [1475.8, 260.3] },
    福島: { 芝: [1600, 292], ダ: [1444.6, 295.7] },
    小倉: { 芝: [1615.1, 293], ダ: [1445.4, 291.3] },
  };
  // ゴール前の坂（ゴールまでの残り距離のあたり）。京都は3コーナーの丘
  const SLOPE = { 東京: 400, 中山: 130, 阪神: 150, 中京: 340 };

  function renderMap(v, c) {
    const loop = loopOf(c);
    const k0 = c.surface === "芝" ? (loop === "外回り" ? "芝外" : loop === "内回り" ? "芝内" : "芝") : "ダ";
    const L0 = LOOPS[c.venue] && LOOPS[c.venue][k0];
    const left = v.turn === "左回り";
    const W = 340;
    let svg = "", lapNote = "";
    const accent = "var(--accent)";

    if (loop === "直線") {
      // 新潟芝1000：まっすぐ1本
      svg = `<svg viewBox="0 0 ${W} 90" class="cmap" role="img" aria-label="直線1000mの図">
        <rect x="20" y="30" width="300" height="26" rx="13" class="cm-track"/>
        <line x1="34" y1="43" x2="300" y2="43" stroke="${accent}" stroke-width="6" stroke-linecap="round"/>
        <polygon points="300,35 314,43 300,51" fill="${accent}"/>
        <circle cx="34" cy="43" r="9" class="cm-start"/><text x="34" y="47" class="cm-s">S</text>
        <line x1="314" y1="24" x2="314" y2="62" class="cm-goal"/><text x="314" y="80" class="cm-lbl" text-anchor="end">ゴール</text>
        <text x="34" y="80" class="cm-lbl">スタート</text>
        <text x="170" y="22" class="cm-dim" text-anchor="middle">1000m まっすぐ。コーナーなし</text>
      </svg>`;
    } else if (L0) {
      const [L, H] = L0;
      const S = H * 1.25;                    // 直線の長さ（両側とも同じにして単純化）
      const r = (L - 2 * S) / (2 * Math.PI);  // コーナーの半径
      const k = 288 / (S + 2 * r);            // 1mあたりのpx
      const R = r * k, cy = 34 + R, cxL = 26 + R, cxR = cxL + S * k, xg = cxR - H * k;
      const a = S - H, half = Math.PI * r;
      const ent = { 1: a, 2: a + half / 2, 3: a + half + S, 4: a + half + S + half / 2 };
      const mx = (x) => (left ? W - x : x);
      // dr：コースの線を内外にずらす（ダートの外側に芝、芝の内側にダートを薄く描く）
      const pt = (s0, dr = 0) => {
        let s = ((s0 % L) + L) % L, x, y;
        const Rr = R + dr;
        if (s < a) { x = xg - s * k; y = cy + Rr; }
        else if (s < a + half) { const t = Math.PI / 2 + (s - a) / r; x = cxL + Rr * Math.cos(t); y = cy + Rr * Math.sin(t); }
        else if (s < a + half + S) { x = cxL + (s - a - half) * k; y = cy - Rr; }
        else if (s < L - H) { const t = -Math.PI / 2 + (s - a - half - S) / r; x = cxR + Rr * Math.cos(t); y = cy + Rr * Math.sin(t); }
        else { x = cxR - (s - (L - H)) * k; y = cy + Rr; }
        return [mx(x), y];
      };
      const P = (p) => p[0].toFixed(1) + " " + p[1].toFixed(1);
      const loopPath = (dr) => { const q = []; for (let s = 0; s <= L; s += 8) q.push(pt(s, dr)); return q.map((p, i) => (i ? "L" : "M") + P(p)).join("") + "Z"; };

      // スタートの位置：「最初のコーナーまで◯m」が分かればそこから逆算。分からなければ距離から計算
      // ポケット・引き込み線・芝スタートは、コースから外に飛び出した「まっすぐの線」の先にスタートがある
      const D = c.dist;
      const cn = +((c.corner || "").match(/^(\d)コーナー/) || [])[1];
      const T = +(((c.toCorner || "").match(/(\d+)m/) || [])[1]);
      const off = /ポケット|引き込み|奥|\*\*芝\*\*/.test(c.start || "") || !!c.turfStart;
      let sJoin = ((-D % L) + L) % L, chute = 0;
      if (cn && T) {
        const straightBefore = cn === 1 || cn === 3 ? S : 0;   // そのコーナーの手前にある直線の長さ
        let onLoop;
        if (straightBefore === 0) { chute = off ? T : 0; onLoop = T - chute; }
        else if (off) {
          // ポケットはその直線をまっすぐ後ろへ延ばした先にある。直線の始まりでコースに合流させ、外に飛び出して見えるようにする
          onLoop = Math.min(T, straightBefore * 0.95);
          chute = Math.max(T - onLoop, 140, r * 1.6);
        } else { onLoop = Math.min(T, straightBefore); chute = T - onLoop; }
        sJoin = (((ent[cn] - onLoop) % L) + L) % L;
      }
      const J = pt(sJoin), J2 = pt(sJoin + 4);
      const dl = Math.hypot(J2[0] - J[0], J2[1] - J[1]) || 1;
      const dir = [(J2[0] - J[0]) / dl, (J2[1] - J[1]) / dl];
      const sp = [J[0] - dir[0] * chute * k, J[1] - dir[1] * chute * k];   // スタート地点
      const toGoal = (L - sJoin) % L;
      const laps = Math.max(0, Math.round((D - chute - toGoal) / L));
      const run = toGoal + laps * L;
      if (laps > 0) lapNote = `コースを${laps === 1 ? "1周" : laps + "周"}以上回る（スタートの前を一度通る）`;
      const pts = [];
      for (let t = 0; t <= run; t += 8) pts.push(pt(sJoin + t));
      pts.push(pt(L));
      const d = pts.map((p, i) => (i ? "L" : "M") + P(p)).join("");
      const ld = loopPath(0);
      const other = c.surface === "芝" ? loopPath(-13) : loopPath(13);   // もう一方のコース（薄く）
      // 進む向きの矢印
      const arrows = [0.3, 0.6, 0.85].map((f) => {
        const s = sJoin + run * f, p = pt(s), q = pt(s + 6);
        const ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
        return `<polygon points="-5,-5 5,0 -5,5" transform="translate(${P(p)}) rotate(${ang.toFixed(0)})" class="cm-arrow${c.surface === "芝" ? "" : " dirt"}"/>`;
      }).join("");
      // コースから飛び出したスタートの線（ポケット・引き込み線・芝スタート）
      const chuteSvg = chute > 0 ? `
        <line x1="${sp[0].toFixed(1)}" y1="${sp[1].toFixed(1)}" x2="${J[0].toFixed(1)}" y2="${J[1].toFixed(1)}" class="cm-chute-bg"/>
        <line x1="${sp[0].toFixed(1)}" y1="${sp[1].toFixed(1)}" x2="${J[0].toFixed(1)}" y2="${J[1].toFixed(1)}" class="cm-run${c.turfStart || c.surface === "芝" ? "" : " dirt"}"/>` : "";
      // コーナーの番号（外側に置く）
      const cl = [1, 2, 3, 4].map((n) => {
        const s = ent[n] + half / 4;
        const p = pt(s);
        const cx = mx(n <= 2 ? cxL : cxR);
        const dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1;
        return `<text x="${(p[0] + (dx / len) * 13).toFixed(1)}" y="${(p[1] + (dy / len) * 13 + 4).toFixed(1)}" class="cm-cn${n === cn ? " on" : ""}">${n}</text>`;
      }).join("");
      const gp = pt(0);
      const goalY = cy + R;
      // 坂
      let slope = "";
      if (SLOPE[c.venue] && SLOPE[c.venue] < H) {
        const p = pt(L - SLOPE[c.venue]);
        slope = `<g transform="translate(${p[0].toFixed(1)} ${(goalY + 15).toFixed(1)})"><rect x="-13" y="-8" width="26" height="16" rx="8" class="cm-slope"/><text y="4" class="cm-st">坂</text></g>`;
      } else if (c.venue === "京都") {
        const p = pt(ent[3] + half / 4);
        slope = `<g transform="translate(${p[0].toFixed(1)} ${(p[1] - 20).toFixed(1)})"><rect x="-13" y="-8" width="26" height="16" rx="8" class="cm-slope"/><text y="4" class="cm-st">丘</text></g>`;
      }
      // スタートの文字は、コースの中心から離れる向きに置く
      const ccx = W / 2, vx = sp[0] - ccx, vy = sp[1] - cy, vl = Math.hypot(vx, vy) || 1;
      // 上半分なら印の上、下半分なら印の下に書く（横に書くと印と重なる）
      const lx = sp[0] + (vx / vl) * 6, ly = vy < 0 ? sp[1] - 15 : sp[1] + 25;
      const turfLbl = "";
      // 図の大きさは、描いたものがすべて入るように決める
      const xs = [26 - 22, W - 26 + 22, sp[0] - 34, sp[0] + 34, lx - 40, lx + 40];
      const ys = [cy - R - 24, goalY + 40, sp[1] - 16, sp[1] + 16, ly - 14, ly + 6];
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      svg = `<svg viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${(x1 - x0).toFixed(0)} ${(y1 - y0).toFixed(0)}" class="cmap" role="img" aria-label="スタートからゴールまでの模式図">
        <path d="${other}" class="cm-other ${c.surface === "芝" ? "dirt" : "turf"}"/>
        <path d="${ld}" class="cm-track"/>
        <path d="${ld}" class="cm-rail"/>
        ${chuteSvg}
        <path d="${d}" class="cm-run${c.surface === "芝" ? "" : " dirt"}"/>
        ${arrows}
        ${turfLbl}
        ${cl}
        <line x1="${gp[0].toFixed(1)}" y1="${(goalY - 11).toFixed(1)}" x2="${gp[0].toFixed(1)}" y2="${(goalY + 11).toFixed(1)}" class="cm-goal"/>
        <text x="${gp[0].toFixed(1)}" y="${(goalY + 30).toFixed(1)}" class="cm-lbl" text-anchor="middle">ゴール</text>
        ${slope}
        <circle cx="${sp[0].toFixed(1)}" cy="${sp[1].toFixed(1)}" r="9" class="cm-start${c.surface !== "芝" && !c.turfStart ? " dirt" : ""}"/>
        <text x="${sp[0].toFixed(1)}" y="${(sp[1] + 4).toFixed(1)}" class="cm-s">S</text>
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" class="cm-lbl" text-anchor="middle">スタート${c.turfStart ? "（芝）" : ""}</text>
        <text x="${W / 2}" y="${(cy + 4).toFixed(1)}" class="cm-mid" text-anchor="middle">${v.turn}${loop ? "・" + loop : ""}</text>
      </svg>`;
    } else return "";

    const lastStraight = L0 ? `${L0[1]}m` : "—";
    const T = (c.toCorner || "").replace(/\*/g, "");
    return `<section class="card cmapcard"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">→</span><h2>スタートからゴールまで</h2><span class="en">Course map</span></div>
      ${svg}
      <div class="cm-steps">
        <div class="st"><span class="n">1</span><div><b>スタート</b>：${esc((c.start || "—").replace(/\*\*/g, ""))}${c.turfStart ? '<span class="lab good">芝からスタート</span>' : ""}</div></div>
        ${c.corner && !/なし/.test(c.corner) ? `<div class="st"><span class="n">2</span><div><b>最初のコーナー</b>：${esc(c.corner)}まで <b class="num">${esc(T || "—")}</b></div></div>` : ""}
        <div class="st"><span class="n">${c.corner && !/なし/.test(c.corner) ? 3 : 2}</span><div><b>最後の直線</b>：<b class="num">${lastStraight}</b>${SLOPE[c.venue] ? "。ゴール前に坂" : c.venue === "京都" ? "。3コーナーに丘（上って下る）" : "。平坦に近い"}</div></div>
        ${lapNote ? `<div class="st"><span class="n">!</span><div>${lapNote}</div></div>` : ""}
      </div>
      <p class="note">形は楕円に単純化した模式図（長さの比はだいたい）。スタートの位置は「最初のコーナーまでの距離」から逆算。ポケットや引き込み線からのスタートは、コースから飛び出した線で描いている。${c.surface === "芝" ? "内側の薄い線はダートコース" : "外側の薄い緑は芝コース"}。</p>
    </section>`;
  }

  // ---------- 重・不良のとき ----------
  const wetFor = (name, k) => (SIRE[name]?.wet || []).find((w) => w.k === k);
  const wetBadge = (w) => !w ? "" : w.d === "up"
    ? `<span class="lab wetup">☂↑ ${esc(w.x)}</span>`
    : `<span class="lab wetdown">☂↓ ${esc(w.x)}</span>`;
  // 図鑑の「雨」の文から、理由（→の右）だけを取り出す
  const wetWhy = (s) => { const t = s?.rain || ""; const i = t.indexOf("→"); return i >= 0 ? t.slice(i + 1).trim() : ""; };

  function renderWet(c) {
    const k = ckey(c);
    const turf = c.surface === "芝";
    const principle = turf
      ? "芝は水を含んで走りにくくなり、時計がかかる。直線のキレより、最後まで止まらない<b>馬力とスタミナ</b>の勝負になる"
      : "ダートは砂が締まって脚抜きがよくなり、時計が速くなる。前に行く<b>スピード</b>がそのまま生きる。スタミナ型は持ち味が消えやすい";
    const names = (txt) => [...new Set((txt || "").match(sireRe) || [])].filter((n) => SIRE[n]);
    const whyList = (txt) => names(txt).map((n) => { const w = wetWhy(SIRE[n]); return w ? `<div class="sn-l"><span class="tg w">理屈</span><span>${sireTag(n)}：${rich(w)}</span></div>` : ""; }).join("");
    const body = c.heavy ? `
      <div class="kv">
        <div class="r"><span class="k up">浮上</span><span>${c.heavy.up ? rich(c.heavy.up) : "—"}</span></div>
        <div class="r"><span class="k down">沈む</span><span>${c.heavy.down ? rich(c.heavy.down) : "—"}</span></div>
      </div>
      <div class="wet-why">${whyList(c.heavy.up)}${whyList(c.heavy.down)}</div>`
      : `<p class="note" style="margin:0 0 8px">このコースは重・不良のレースが少なく、目立って浮上・沈む種牡馬は見つからなかった。どのコースでも雨で動きやすい種牡馬：</p>
      <div class="hg">${D.heavyGlobal.map((h) => `<div class="row"><div>${rich(h.sire)} <span class="muted small">— ${esc(h.trend.replace(/[★⚠]/g, "").replace(/\*\*/g, "").trim())}</span></div></div>`).join("")}</div>`;
    return `<section class="card rain wetcard"><div class="card-h"><span class="ico">☂</span><h2>重・不良のとき</h2><span class="en">Wet track</span></div>
      <div class="sn-l" style="margin-bottom:10px"><span class="tg w">理屈</span><span>${principle}</span></div>
      ${c.heavy ? `<div class="sn-l" style="margin-bottom:6px"><span class="tg f">数字</span><span class="muted small">ふだん（良）と比べた「3着以内に入る割合」の倍率</span></div>` : ""}
      ${body}
      <p class="note">重・不良のレースは数が少ないので参考程度。芝とダートで逆になる理由は<a class="term" href="#lesson/7">レッスン7</a></p>
    </section>`;
  }

  // 買い・消しの項目に出てくる種牡馬について、このコースの数字と理屈を1行ずつ添える
  function sireNotes(text, k, buy) {
    // 「母父〇〇」は母の父としての話なので、父としての数字は出さない
    const names = [...new Set(text.match(sireRe) || [])].filter((n) => SIRE[n] && !text.includes("母父" + n));
    return names.map((n) => {
      const s = SIRE[n];
      const r = rowFor(n, k);
      const fact = r ? `<div class="sn-l"><span class="tg f">数字</span><span>${labels(r)} ${factLine(r)}</span></div>` : "";
      const why = buy ? `<div class="sn-l"><span class="tg w">理屈</span><span>${esc(s.tagline)}</span></div>` : "";
      if (!fact && !why) return "";
      const wb = state.going === "重" ? wetBadge(wetFor(n, k)) : "";
      return `<div class="sn"><div class="sn-n"><span>${sireTag(n)} ${wb}</span><span class="sn-go">図鑑 ›</span></div>${fact}${why}</div>`;
    }).join("");
  }

  function renderBuyAvoid(c) {
    if (!c.buy && !c.avoid) return "";
    const k = ckey(c);
    const li = (arr, mk, buy) => (arr || []).map((x) => `<li><span class="mk">${mk}</span><div class="li-b"><span>${rich(x)}</span>${sireNotes(x, k, buy)}</div></li>`).join("") || `<li class="empty">特になし</li>`;
    return `
      <div class="bs">
        <section class="card buy"><div class="card-h"><span class="ico">◎</span><h2>買い</h2><span class="en">Buy</span></div><ul class="list">${li(c.buy, "✓", true)}</ul></section>
        <section class="card avoid"><div class="card-h"><span class="ico">✕</span><h2>消し</h2><span class="en">Fade</span></div><ul class="list">${li(c.avoid, "✕", false)}</ul></section>
      </div>
      ${legend()}`;
  }

  function legend() {
    return `<div class="legend">
      <div><span class="lab good">よく来る</span>複勝率がコース平均の1.2倍以上（結果）</div>
      <div><span class="lab value">妙味</span>人気のわりに来た（過去の回収率が高い）</div>
      <div><span class="lab few">参考</span>${FEW}走未満。数が少なく、たまたまで大きく動くので薄く表示</div>
      <div class="muted">どちらも過去5年の集計で、<b>今日のオッズの妙味ではない</b>。人気になっていれば妙味は消えている。<a class="term" href="#lesson/8">レッスン8</a></div>
    </div>`;
  }

  // このコースで目立つ種牡馬（図鑑の種牡馬から）
  function renderSires(c) {
    const k = ckey(c);
    const list = Object.values(SIRE).map((s) => ({ s, r: rowFor(s.name, k) })).filter((x) => x.r && x.r.n >= 20);
    if (!list.length) return "";
    list.sort((a, b) => b.r.p - a.r.p);
    const avg = D.courseAvg[k];
    // 一押し：騎手と同じ考え方。種牡馬の「ふだん」は、同じ距離帯（芝短・ダ中など）での複勝率
    const bandKey = (c.surface === "芝" ? "芝" : "ダ") + (c.surface === "芝"
      ? (c.dist <= 1400 ? "短" : c.dist <= 1800 ? "マ" : c.dist <= 2200 ? "中" : "長")
      : (c.dist <= 1400 ? "短" : c.dist <= 1900 ? "中" : "長"));
    let pick = null;
    for (const x of list) {
      const r = x.r, band = (x.s.bands || {})[bandKey];
      if (r.n < 30) continue;
      const a = Math.min(r.p / avg, 2);
      const b = band && band[2] ? r.p / band[2] : 1;
      const cc = (r.f / 85 + Math.min(r.t, 300) / 170) / 2;
      const score = 1 + (0.35 * a + 0.35 * b + 0.3 * cc - 1) * (r.n / (r.n + 60));
      if (!pick || score > pick.score) pick = { x, score, b };
    }
    if (pick && pick.score < 1.05) pick = null;
    if (pick) { list.splice(list.indexOf(pick.x), 1); list.unshift(pick.x); }
    const one = (x) => {
      const { s, r } = x;
      const isPick = pick && pick.x === x;
      return `
      <a class="srow${isFew(r) ? " few" : ""}${isPick ? " pick" : ""}" href="${sireHref(s.name)}">
        <span class="srow-n">${isPick ? '<span class="pickmark">一押し</span>' : ""}<span class="sire t-${s.type}">${s.name}</span><span class="srow-l">${labels(r)}${state.going === "重" ? wetBadge(wetFor(s.name, k)) : ""}</span></span>
        <span class="srow-p num">${r.p}<small>%</small></span>
        <span class="srow-d">${r.n}走・単回${r.t}／複回${r.f}</span>
        ${isPick ? `<span class="pickwhy">複勝率はコース平均の${(r.p / avg).toFixed(1)}倍、この距離帯でのふだんの${pick.b.toFixed(1)}倍。複勝回収率${r.f}%</span>` : ""}
      </a>`;
    };
    // 多すぎると見にくいので、上の8頭だけ出して残りはたたむ
    const top = list.slice(0, 8).map(one).join("");
    const rest = list.slice(8);
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--eu-soft);color:var(--eu)">種</span><h2>このコースの種牡馬</h2><span class="en">Sires here</span></div>
      <p class="note" style="margin:0 0 8px">図鑑の種牡馬のうち、このコースで20走以上あるもの（複勝率の高い順）。コース平均は <b class="num">${avg}%</b>。タップで図鑑へ。</p>
      <div class="srows">${top}</div>
      ${rest.length ? `<details class="more"><summary>もっと見る（あと${rest.length}頭）</summary><div class="srows">${rest.map(one).join("")}</div></details>` : ""}
      ${pick ? '<p class="note"><b>一押し</b>：複勝率（コース平均と比べて）・その種牡馬のふだん（同じ距離帯）の何倍・回収率を合わせて、いちばん点の高い種牡馬（30走以上）。過去5年の集計で、今日のオッズの妙味ではない。</p>' : ""}</section>`;
  }

  function renderPoints(c) {
    if (!c.points) return "";
    const kinds = { "🧬": ["blood", "血統"], "🔢": ["waku", "枠"], "🏇": ["style", "脚質"], "💰": ["", "回収"] };
    const parts = c.points.split(/(?=🧬|🔢|🏇|💰)/u).map((s) => s.trim()).filter(Boolean);
    const items = parts.map((p) => {
      const e = [...p][0];
      const k = kinds[e];
      let body = k ? p.slice(e.length) : p;
      const star = body.includes("★");
      body = body.replace(/★+/g, "").trim();
      return `<div class="pt">${k ? `<span class="k ${k[0]}">${k[1]}</span>` : ""}<div>${star ? '<span class="star">★ </span>' : ""}${rich(body)}</div></div>`;
    }).join("");
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">!</span><h2>注目ポイント</h2><span class="en">Highlights</span></div><div class="points">${items}</div></section>`;
  }

  function renderTypes(c) {
    if (!c.types) return "";
    const r = c.types.rate;
    const max = Math.max(...Object.values(r), 1);
    const bars = ["日", "米", "欧"].filter((t) => r[t] != null).map((t) => `
      <div class="tbar ${c.types.best === t ? "best" : ""}">
        <span class="nm"><i class="dot" style="background:${TYPE_COLOR[t]}"></i>${TYPE_NAME[t]}</span>
        <div class="track"><div class="fill" style="width:${(r[t] / max) * 100}%;background:${TYPE_COLOR[t]}"></div></div>
        <span class="v">${r[t]}%</span>
      </div>`).join("");
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--eu-soft);color:var(--eu)">父</span><h2>父の型と複勝率</h2><span class="en">Sire type</span></div>
      <div class="types">${bars}</div>
      <p class="note">5年・<span class="num">${c.types.runs.toLocaleString()}</span>走。日本型＝サンデー系（瞬発力）、米国型＝スピードの持続、欧州型＝スタミナと馬力。<a class="term" href="#lesson/2">レッスン2</a></p></section>`;
  }

  function renderRace(c) {
    const e = c.extra;
    if (!e) return "";
    const m = e.waku.match(/内(\d+)%・外(\d+)%/);
    const inn = m ? +m[1] : null, out = m ? +m[2] : null;
    const tag = e.waku.replace(/（.*$/, "").replace(/\*/g, "");
    const tagCls = /内有利|外有利/.test(tag) ? "good" : /やや/.test(tag) ? "mid" : "mid";
    const fav = pct(e.fav);
    const favTag = /堅い/.test(e.fav) ? '<span class="badge good">堅い</span>' : /荒れ/.test(e.fav) ? '<span class="badge warn">荒れ</span>' : "";
    const favNote = (e.fav.match(/人気薄の単回\d+%/) || [""])[0];
    const sm = e.style.match(/(\d+)%\s*\/\s*(\d+)%/);
    const lead = sm ? +sm[1] : null, late = sm ? +sm[2] : null;
    // 判定は全コースの平均と比べたもの（build_data.py の lean）
    const styleTag = c.lean ? leanText(c.lean) + (c.lean.nige ? `（逃げの複勝率${c.lean.nige}%）` : "") : "";
    const tot = (inn || 0) + (out || 0) || 1;
    const startStat = c.surface === "ダート" ? `
        <div class="stat wide ${c.turfStart ? "turfstart" : ""}">
          <div class="s-l">スタート</div>
          <div class="s-v" style="font-size:18px">${c.turfStart ? "芝スタート" : "ダートスタート"}</div>
          <div class="s-d">${esc(c.startNote)}${c.turfStart ? "。外の枠ほど芝を長く走れて加速しやすい" : ""}</div>
        </div>` : "";
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--us-soft);color:var(--us)">枠</span><h2>枠・人気・展開</h2><span class="en">Gate & pace</span></div>
      <div class="stats">${startStat}
        <div class="stat wide">
          <div class="s-l">枠の内外（複勝率）<span class="badge ${tagCls}">${esc(tag)}</span></div>
          <div class="duo"><span>内1-3枠 <b>${inn}%</b></span>
            <div class="track"><div class="l" style="width:${(inn / tot) * 100}%"></div><div class="r" style="width:${(out / tot) * 100}%"></div></div>
            <span>外6-8枠 <b>${out}%</b></span></div>
          <div class="s-d">最良／最低：${esc(e.wakuBest)}</div>
        </div>
        <div class="stat">
          <div class="s-l">1番人気級の複勝率</div>
          <div class="s-v">${fav ?? "-"}<small>%</small>${favTag}</div>
          <div class="s-d">${esc(favNote ? favNote.replace("単回", "単勝回収率") : "")}${/走のみ/.test(e.fav) ? "（走数が少ない）" : ""}</div>
        </div>
        <div class="stat">
          <div class="s-l">先行型 / 差し型 <span class="muted">（最近、前半が速かった馬 / 上がりが速かった馬）</span></div>
          <div class="s-v">${lead ?? "-"}<small>/</small> ${late ?? "-"}<small>%</small></div>
          <div class="s-d">${styleTag}</div>
        </div>
      </div></section>`;
  }

  function renderPeople(c) {
    const e = c.extra;
    if (!e || !e.damsire) return "";
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--gold-soft);color:var(--gold)">母</span><h2>母父（このコース）</h2><span class="en">Damsire</span></div>
      <div class="kv">
        <div class="r"><span class="k">母父</span><span>${rich(e.damsire)}</span></div>
      </div></section>`;
  }

  // ---------- 騎手 ----------
  const JOCK = D.jockeys || [];
  const JBY = Object.fromEntries(JOCK.map((j, i) => [j.name, i]));
  const jockHref = (n) => "#jockey/" + n;
  // 騎手のコース成績に付ける印。「ふだん」＝その騎手の88コース合計の複勝率
  const jLift = (r) => (JOCK[r.j] && JOCK[r.j].p ? r.p / JOCK[r.j].p : 0);
  const jLabels = (r, avg, regular) => [
    r.n >= 20 && r.p >= avg * 1.2 ? '<span class="lab good">よく来る</span>' : "",
    r.n >= 20 && jLift(r) >= 1.3 ? `<span class="lab lift">ふだんの${jLift(r).toFixed(1)}倍</span>` : "",
    regular ? '<span class="lab reg">常連</span>' : "",
    isValue({ ...r, avg }) ? '<span class="lab value">妙味</span>' : "",
    isFew(r) ? `<span class="lab few">参考・${r.n}騎乗</span>` : "",
  ].join("");
  const notesFor = (pred) => (D.jockeyNotes || []).filter(pred);
  const noteHtml = (n, showCourse) => `<div class="sn-l"><span class="tg rep">評判</span><span>${showCourse ? `<b>${esc(n.k.includes("|") ? cname(n.k) : n.k)}</b>：` : `<a class="jname" href="${jockHref(n.name)}">${esc(n.name)}</a>：`}${esc(n.text)}<span class="muted small">（${esc(n.src)}）</span></span></div>`;

  // 一押しの騎手：複勝率（コース平均と比べて）・ふだんの何倍・回収率を合わせた点数がいちばん高い人。
  // 騎乗数が少ないと点数を割り引く（たまたまの当たりで上に来ないように）。30騎乗未満は対象外
  function jPick(jc) {
    let best = null;
    for (const r of jc.rows) {
      if (r.n < 30 || !JOCK[r.j]) continue;
      const a = Math.min(r.p / jc.avg, 2);                           // コース平均の何倍来るか（トップ騎手ばかりにならないよう2倍で頭打ち）
      const b = jLift(r);                                            // ふだんの何倍走るか
      const c = (r.f / 85 + Math.min(r.t, 300) / 170) / 2;          // 回収率（単勝の大穴は300%で頭打ち）
      const raw = 0.35 * a + 0.35 * b + 0.3 * c;
      const score = 1 + (raw - 1) * (r.n / (r.n + 60));
      if (!best || score > best.score) best = { r, score };
    }
    return best && best.score >= 1.05 ? best : null;
  }

  function renderJockeyCard(c) {
    const k = ckey(c);
    const jc = (D.jockeyCourse || {})[k];
    if (!jc || !jc.rows.length) return "";
    const regulars = new Set(jc.rows.slice().sort((a, b) => b.n - a.n).slice(0, 2).map((r) => r.j));
    const pick = jPick(jc);
    // 一押しをいちばん上に
    const ordered = pick ? [pick.r, ...jc.rows.filter((r) => r !== pick.r)] : jc.rows;
    const rows = ordered.map((r) => {
      const j = JOCK[r.j];
      const isPick = pick && r === pick.r;
      return `<a class="srow${isFew(r) ? " few" : ""}${isPick ? " pick" : ""}" href="${jockHref(j.name)}">
        <span class="srow-n">${isPick ? '<span class="pickmark">一押し</span>' : ""}<b>${esc(j.name)}</b>${j.prof && j.prof["状態"] ? `<span class="lab out">${esc(j.prof["状態"].replace(/（.*$/, ""))}</span>` : ""}<span class="srow-l">${jLabels(r, jc.avg, regulars.has(r.j))}</span></span>
        <span class="srow-p num">${r.p}<small>%</small></span>
        <span class="srow-d">${r.n}騎乗・ふだん${j.p}%・単回${r.t}／複回${r.f}</span>
        ${isPick ? `<span class="pickwhy">複勝率はコース平均の${(r.p / jc.avg).toFixed(1)}倍、ふだんの${jLift(r).toFixed(1)}倍。複勝回収率${r.f}%</span>` : ""}
      </a>`;
    }).join("");
    // そのコースの評判と、その競馬場全体の評判
    const notes = notesFor((n) => n.k === k || n.k === c.venue).map((n) => noteHtml(n, false)).join("");
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--gold-soft);color:var(--gold)">騎</span><h2>このコースの騎手</h2><span class="en">Jockeys</span></div>
      <p class="note" style="margin:0 0 8px">20騎乗以上の騎手から、複勝率の高い人・騎乗数の多い人（常連）・ふだんよりこのコースで走る人を選んだ。コース平均は <b class="num">${jc.avg}%</b>。</p>
      <div class="srows">${rows}</div>
      ${notes ? `<div class="jnotes">${notes}</div>` : ""}
      <p class="note">「ふだん」はその騎手の5年間・88コース合計の複勝率。強い馬に乗る騎手は複勝率が高く出るので、<b>ふだんより何倍走るか</b>のほうが「そのコースが上手いか」に近い。</p>
      <p class="note"><b>一押し</b>：複勝率（コース平均と比べて）・ふだんの何倍・回収率を合わせて、いちばん点の高い騎手（30騎乗以上）。騎乗数が少ないほど割り引いている。過去5年の集計で、今日のオッズの妙味ではない。</p>
    </section>`;
  }

  // 騎手ごとに、選ばれているコースを集める
  function jockeyCourses(i) {
    const out = [];
    for (const [k, jc] of Object.entries(D.jockeyCourse || {})) {
      const r = jc.rows.find((x) => x.j === i);
      if (r) out.push({ ...r, k, avg: jc.avg, regular: jc.rows.slice().sort((a, b) => b.n - a.n).slice(0, 2).some((x) => x.j === i) });
    }
    return out;
  }


  // ---------- 騎手のプロフィール（評判）と競馬場別の数字 ----------
  const pf = (j) => j.prof || {};
  const jTagLine = (j) => {
    const p = pf(j);
    return [
      p["状態"] ? `<span class="jout">${esc(p["状態"].replace(/（.*$/, ""))}</span>` : "",
      j.lead ? `<span class="jlead t-${j.lead.tier}">${j.lead.tier}・今年${j.lead.rank}位</span>` : "",
      (p["異名"] || [])[0] ? `<b>${esc(p["異名"][0].text)}</b>` : p["短く"] ? `<b>${esc(p["短く"])}</b>` : "",
      p["型"] ? esc(p["型"]) : "",
      p["所属"] ? esc(p["所属"].replace(/（.*$/, "")) : "",
      p["減量"] ? esc(p["減量"]) : "",
    ].filter(Boolean).join("／");
  };
  const jChips = (j) => {
    const p = pf(j);
    const chips = [
      p["状態"] ? `<span class="pill jout-pill">${esc(p["状態"])}</span>` : "",
      j.lead ? `<span class="pill jlead-pill t-${j.lead.tier}">${j.lead.tier}：${j.lead.year}年 ${j.lead.rank}位（${j.lead.wins}勝）</span>` : "",
      ...(p["異名"] || []).map((a) => `<span class="pill jnick">「${esc(a.text)}」</span>`),
      p["型"] ? `<span class="pill pill-lean ${p["型"] === "先行寄り" ? "fw" : p["型"] === "差し寄り" ? "cl" : ""}">${esc(p["型"])}</span>` : "",
      p["所属"] ? `<span class="pill">${esc(p["所属"])}</span>` : "",
      p["減量"] ? `<span class="pill jgen">減量 ${esc(p["減量"])}</span>` : "",
    ].join("");
    // 家族（兄弟・親子）：アプリに載っている騎手の名前は、押すとその騎手のページへ
    const names = D.jockeys.map((x) => x.name).filter((n) => n !== j.name).sort((a, b) => b.length - a.length);
    const linkNames = (t) => {
      let h = esc(t);
      names.forEach((n) => { if (h.includes(n)) h = h.split(n).join(`\u0000${n}\u0001`); });
      return h.replace(/\u0000([^\u0001]+)\u0001/g, (_, n) => `<a href="#jockey/${n}">${n}</a>`);
    };
    const fam = (p["家族"] || []).map((f) => `<p class="jfam"><span class="k">家族</span><span>${linkNames(f.text)}</span></p>`).join("");
    return (chips ? `<div class="pills" style="margin:0 0 10px">${chips}</div>` : "") + fam;
  };
  // エピソード（有名な話）：騎手・厩舎共通。出典つき
  function epiCard(p) {
    const rows = (arr, ico) => (arr || []).map((x) => `<div class="epi"><span class="epi-i">${ico}</span><span>${esc(x.text)}${x.src ? `<span class="muted small">（${esc(x.src)}）</span>` : ""}</span></div>`).join("");
    const a = rows(p["人柄"], "●"), b = rows(p["話"], "★");
    if (!a && !b) return "";
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--gold-soft, rgba(212,175,55,.15));color:var(--gold)">★</span><h2>エピソード</h2><span class="en">Story</span></div>
      ${a ? `<h4 class="sub" style="margin-top:0">人となり</h4><div class="epis">${a}</div>` : ""}
      ${b ? `<h4 class="sub"${a ? "" : ' style="margin-top:0"'}>名場面・記録</h4><div class="epis">${b}</div>` : ""}
    </section>`;
  }
  function jRepCard(j, notes) {
    const p = pf(j);
    const block = (title, cls, arr) => arr && arr.length ? `<h4 class="sub ${cls}">${title}</h4>${arr.map((x) => `<div class="sn-l"><span class="tg rep">評判</span><span>${esc(x.text)}${x.src ? `<span class="muted small">（${esc(x.src)}）</span>` : ""}</span></div>`).join("")}` : "";
    const body = block("得意", "good", p["得意"]) + block("弱点", "bad", p["弱点"]) + block("ネタ", "", p["ネタ"]) + (notes ? `<h4 class="sub">コースごとの評判</h4>${notes}` : "");
    if (!body) return "";
    return `<section class="card"><div class="card-h"><span class="tg rep big">評判</span><h2>言われていること（主観）</h2><span class="en">Reputation</span></div>
      <div class="jrep">${body}</div>
      <p class="note">数字ではなく評判。下の数字と比べて、評判どおりか確かめる。</p></section>`;
  }
  const VEN = ["東京", "中山", "阪神", "京都", "中京", "新潟", "札幌", "函館", "福島", "小倉"];
  function jVenueCard(j) {
    const g = j.venue;
    if (!g) return "";
    const bar = (key) => {
      const v = g[key];
      if (!v) return "";
      const [n, p] = v;
      const lift = j.p ? p / j.p : 0;
      const cls = lift >= 1.15 ? "hi" : lift <= 0.85 ? "lo" : "";
      return `<div class="bband ${cls}${n < 100 ? " few" : ""}">
        <span class="bn">${key === "芝" ? "芝" : key === "ダ" ? "ダート" : key}</span>
        <div class="btrack"><div class="bfill" style="width:${Math.min(lift / 2, 1) * 100}%"></div><i class="bavg" style="left:50%"></i></div>
        <span class="bv num">${lift.toFixed(1)}倍</span>
        <span class="bd">${n}騎乗・複勝率${p}%</span>
      </div>`;
    };
    return `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>競馬場別・芝ダート別</h2><span class="en">By course</span></div>
      <p class="note" style="margin:0 0 8px">ふだん（複勝率${j.p}%）の何倍走っているか。縦線が1.0倍。<span class="hi-t">緑</span>は得意、<span class="lo-t">赤</span>は苦手の目安</p>
      <h4 class="sub" style="margin-top:0">芝・ダート</h4><div class="bbands">${bar("芝")}${bar("ダ")}</div>
      <h4 class="sub">競馬場</h4><div class="bbands">${VEN.map(bar).join("")}</div>
      <p class="note">30騎乗未満の競馬場は出していない。100騎乗未満は薄く表示。</p>
    </section>`;
  }

  function renderJockeys() {
    const sort = state.jsort === "p" ? "p" : "n";
    const list = JOCK.map((j, i) => ({ j, i, best: jockeyCourses(i).filter((r) => r.n >= 30).sort((a, b) => jLift(b) - jLift(a))[0] }))
      .sort((a, b) => (sort === "p" ? b.j.p - a.j.p : b.j.n - a.j.n));
    const cards = list.map(({ j, best }) => `
      <a class="zcard jcard" href="${jockHref(j.name)}" data-q="${esc(j.name)}" style="--c:var(--gold)">
        <span class="zc-line">${j.n}騎乗・複勝率 ${j.p}%</span>
        <span class="zc-name">${esc(j.name)}</span>
        ${jTagLine(j) ? `<span class="jtagline">${jTagLine(j)}</span>` : ""}
        <span class="zc-kw">${best ? `<span class="kw">得意 ${esc(cname(best.k))}</span>` : ""}</span>
      </a>`).join("");
    $view.innerHTML = `
      <div class="fade">
        <div class="page-h"><h1>騎手</h1></div>
        <section class="card">
          <div class="zbar">
            <div class="zsearch"><input id="jq" type="search" placeholder="名前で探す" autocomplete="off"></div>
            <div class="seg zview">
              <button data-js="n" class="${sort === "n" ? "is-active" : ""}">騎乗数</button>
              <button data-js="p" class="${sort === "p" ? "is-active" : ""}">複勝率</button>
            </div>
          </div>
          <div class="zgrid">${cards}</div>
          <p class="empty jnone" hidden>見つからない</p>
        </section>
        <p class="foot">数字：スマート出馬表 5年集計（2021.11〜2026.11）。アプリの88コースの合計なので、JRA全体の数字より少し小さい</p>
      </div>`;
    $view.querySelectorAll("[data-js]").forEach((b) => b.onclick = () => { state.jsort = b.dataset.js; save(); renderJockeys(); });
    const toKata = (s) => s.replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
    const qi = $view.querySelector("#jq");
    qi.value = ui.jq || "";
    const apply = () => {
      ui.jq = qi.value; const q = toKata(qi.value.trim()); let hits = 0;
      $view.querySelectorAll(".jcard").forEach((el) => { const ok = !q || el.dataset.q.includes(q) || el.dataset.q.includes(qi.value.trim()); el.hidden = !ok; if (ok) hits++; });
      $view.querySelector(".jnone").hidden = hits > 0;
    };
    qi.oninput = apply; if (qi.value) apply();
  }

  function renderJockey(name) {
    const i = JBY[name];
    const j = JOCK[i];
    if (!j) { $view.innerHTML = `<div class="fade"><p class="empty">「${esc(name)}」はまだ載っていない。</p></div>`; return; }
    const cs = jockeyCourses(i);
    const row = (r) => `
      <a class="crow${isFew(r) ? " few" : ""}" href="#course" data-course="${esc(r.k)}">
        <span class="crow-k">${esc(cname(r.k))}<span class="crow-l">${jLabels(r, r.avg, r.regular)}</span></span>
        <span class="crow-p num">${r.p}<small>%</small></span>
        <span class="crow-d">${r.n}騎乗・平均${r.avg}%・単回${r.t}／複回${r.f}</span>
      </a>`;
    const lift = cs.filter((r) => r.n >= 20 && jLift(r) >= 1.15).sort((a, b) => jLift(b) - jLift(a)).slice(0, 8);
    const regular = cs.filter((r) => r.regular).sort((a, b) => b.n - a.n);
    const value = cs.filter((r) => isValue(r)).sort((a, b) => b.f - a.f).slice(0, 6);
    const notes = notesFor((n) => n.name === j.name).map((n) => noteHtml(n, true)).join("");
    const sec = (title, note, arr) => arr.length ? `<h4 class="sub">${title}</h4>${note ? `<p class="note" style="margin:-4px 0 6px">${note}</p>` : ""}<div class="crows">${arr.map(row).join("")}</div>` : "";
    $view.innerHTML = `
      <div class="fade">
        <section class="shero" style="--c:var(--gold)">
          <div class="shero-en">JOCKEY</div>
          <h1>${esc(j.name)}</h1>
          ${jChips(j)}
          <div class="jstats">
            <div><span>騎乗</span><b class="num">${j.n}</b></div>
            <div><span>勝率</span><b class="num">${j.w}%</b></div>
            <div><span>複勝率</span><b class="num">${j.p}%</b></div>
            <div><span>単回／複回</span><b class="num">${j.t}／${j.f}</b></div>
          </div>
          <p class="note" style="margin:8px 0 0">5年間・88コースの合計＝この騎手の「ふだん」</p>
        </section>
        ${epiCard(pf(j))}
        ${jRepCard(j, notes)}
        ${comboCard((D.combos || []).filter((c) => c.j === j.name), "jockey")}
        ${jVenueCard(j)}
        ${jRpCard(j)}
        <section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>コースごとの成績</h2><span class="en">Data</span></div>
          ${sec("ふだんより走るコース", "この騎手のふだんの複勝率と比べて、何倍走っているか（＝そのコースが上手い可能性）", lift)}
          ${sec("常連のコース", "そのコースで騎乗数が多い（上位2人）。依頼が集まるのは、得意と見られている証拠でもある", regular)}
          ${sec("人気のわりに来たコース", "過去の回収率が高い（＝妙味）。今日のオッズの妙味ではない", value)}
          ${!lift.length && !regular.length && !value.length ? '<p class="note">目立つコースはまだない。</p>' : ""}
          <p class="note">各コースで「複勝率の高い人・常連・ふだんより走る人」に選ばれた所だけが出る。</p>
        </section>
        <p class="foot">数字：スマート出馬表 5年集計（2021.11〜2026.11）</p>
      </div>`;
  }

  // ---------- 勝負コンビ（厩舎×騎手。他サイトの集計の引用） ----------
  const COND_ORDER = { 総合: 0, 芝: 1, ダート: 2, 新馬戦: 3, 重賞: 4 };
  function comboCard(list, side) {
    if (!list.length) return "";
    const rows = list.slice().sort((a, b) => (COND_ORDER[a.cond] ?? 9) - (COND_ORDER[b.cond] ?? 9) || (b.w || 0) - (a.w || 0)).map((c) => {
      const other = side === "trainer" ? c.j : c.t;
      const href = side === "trainer" ? (JBY[c.j] !== undefined ? jockHref(c.j) : "") : trHref(c.t);
      const few = c.n && c.n < 30;
      return `<div class="combo${few ? " few" : ""}">
        <div class="combo-h">${href ? `<a class="jname" href="${href}">${esc(other)}</a>` : `<b>${esc(other)}</b>`}<span class="lab reg">${esc(c.cond)}</span>${few ? `<span class="lab few">参考・${c.n}走</span>` : ""}
          ${c.w != null ? `<span class="combo-n num">勝率${c.w}%・複勝率${c.p}%</span>` : ""}</div>
        <div class="combo-d">${c.n ? `${esc(c.rec)}　` : ""}${esc(c.note)}<span class="muted small">（${esc(c.src)}）</span></div>
      </div>`;
    }).join("");
    return `<section class="card"><div class="card-h"><span class="tg rep big">引用</span><h2>勝負コンビ</h2><span class="en">${side === "trainer" ? "Jockeys" : "Trainers"}</span></div>
      <p class="note" style="margin:0 0 8px">${side === "trainer" ? "この厩舎がよく結果を出している騎手" : "この騎手がよく結果を出している厩舎"}。他サイトの集計を出典付きで写したもの（総合・芝・ダートは単勝20倍以下の馬だけ）。</p>
      <div class="combos">${rows}</div>
      <p class="note">回収率は載っていない。強い馬ほど上手い騎手に頼むので、数字が高い＝妙味、ではない。<b>この組み合わせで出てきたら陣営は本気</b>、の目安として使う。</p>
    </section>`;
  }

  // ---------- 厩舎（調教師） ----------
  const TR = D.trainers || [];
  const TBY = Object.fromEntries(TR.map((t, i) => [t.name, i]));
  const trHref = (n) => "#trainer/" + n;
  const tLift = (r) => (TR[r.j] && TR[r.j].p ? r.p / TR[r.j].p : 0);
  const tLabels = (r, avg, regular) => [
    r.n >= 20 && r.p >= avg * 1.2 ? '<span class="lab good">よく来る</span>' : "",
    r.n >= 20 && tLift(r) >= 1.3 ? `<span class="lab lift">ふだんの${tLift(r).toFixed(1)}倍</span>` : "",
    regular ? '<span class="lab reg">常連</span>' : "",
    isValue({ ...r, avg }) ? '<span class="lab value">妙味</span>' : "",
    isFew(r) ? `<span class="lab few">参考・${r.n}走</span>` : "",
  ].join("");
  const KANTO = ["東京", "中山", "新潟", "福島"], KANSAI = ["阪神", "京都", "中京", "小倉"];
  // 遠征：美浦の厩舎が関西（阪神・京都・中京・小倉）で、栗東の厩舎が関東（東京・中山・新潟・福島）で走ったとき。北海道は除く
  function tAway(t) {
    if (!t.venue || !t.aff) return null;
    const sum = (vs) => vs.reduce((a, v) => { const x = t.venue[v]; if (x) { a.n += x[0]; a.r += x[0] * x[1] / 100; } return a; }, { n: 0, r: 0 });
    const home = sum(t.aff === "美浦" ? KANTO : KANSAI), away = sum(t.aff === "美浦" ? KANSAI : KANTO);
    if (!home.n) return null;
    return { home: { n: home.n, p: Math.round(home.r / home.n * 100) }, away: away.n >= 40 ? { n: away.n, p: Math.round(away.r / away.n * 100) } : null, awayName: t.aff === "美浦" ? "関西" : "関東" };
  }
  // 厩舎の色：数字から自動で付ける短い札
  function tTags(t) {
    const v = t.venue || {}, tags = [];
    const s = v["芝"], d = v["ダ"];
    if (s && d) {
      const share = s[0] / (s[0] + d[0]);
      if (share >= 0.7) tags.push("芝の厩舎"); else if (share <= 0.3) tags.push("ダートの厩舎");
      else if (s[1] >= d[1] + 5) tags.push("芝で走る"); else if (d[1] >= s[1] + 5) tags.push("ダートで走る");
    }
    const cd = tCond(t);
    if (cd) { for (const x of cd.good.filter((x) => !VEN.includes(x.k)).slice(0, 3)) tags.push(cShort(x) + "が得意"); }
    else { const a = tAway(t); if (a && a.away && a.away.n >= 60 && a.away.p >= a.home.p * 1.15) tags.push("遠征で走る"); }
    if (t.f >= 95 || t.t >= 120) tags.push("人気薄で来る");
    const pk = tPatterns(t);
    for (const k of cd ? ["中穴で来る", "人気で危ない"] : ["中穴で来る", "人気で危ない", "2・3歳戦で走る", "古馬で走る"]) if ([...pk.buy, ...pk.avoid].some((x) => x.k === k)) tags.push(k);
    return [...new Set(tags)];
  }
  function trainerCourses(i) {
    const out = [];
    for (const [k, tc] of Object.entries(D.trainerCourse || {})) {
      const r = tc.rows.find((x) => x.j === i);
      if (r) out.push({ ...r, k, avg: tc.avg, regular: tc.rows.slice().sort((a, b) => b.n - a.n).slice(0, 2).some((x) => x.j === i) });
    }
    return out;
  }
  function renderTrainerCard(c) {
    const tc = (D.trainerCourse || {})[ckey(c)];
    if (!tc || !tc.rows.length) return "";
    const regulars = new Set(tc.rows.slice().sort((a, b) => b.n - a.n).slice(0, 2).map((r) => r.j));
    const rows = tc.rows.map((r) => {
      const t = TR[r.j];
      return `<a class="srow${isFew(r) ? " few" : ""}" href="${trHref(t.name)}">
        <span class="srow-n"><b>${esc(t.name)}</b>${t.aff ? `<span class="lab reg">${t.aff}</span>` : ""}<span class="srow-l">${tLabels(r, tc.avg, regulars.has(r.j))}</span></span>
        <span class="srow-p num">${r.p}<small>%</small></span>
        <span class="srow-d">${r.n}走・ふだん${t.p}%・単回${r.t}／複回${r.f}</span>
      </a>`;
    }).join("");
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">厩</span><h2>このコースの厩舎</h2><span class="en">Trainers</span></div>
      <p class="note" style="margin:0 0 8px">20走以上の厩舎から、複勝率の高い所・走数の多い所（常連）・ふだんよりこのコースで走る所を選んだ。コース平均は <b class="num">${tc.avg}%</b>。</p>
      <div class="srows">${rows}</div>
      <p class="note">「ふだん」はその厩舎の5年間・88コース合計の複勝率。強い馬を多く預かる厩舎は高く出るので、<b>ふだんより何倍走るか</b>も見る。</p>
    </section>`;
  }
  // 得意条件：区分ごとの期待比（そのコースのふつうの3着内率と比べて）を、厩舎全体の期待比で割った「ふだんの何倍」
  const CLAB = { 芝: "芝", ダ: "ダート", 芝短: "芝の短距離", 芝マ: "芝のマイル", 芝中: "芝の中距離", 芝長: "芝の長距離", ダ短: "ダートの短距離", ダ中: "ダートの中距離", ダ長: "ダートの長距離", 若駒: "2・3歳戦", 古馬: "古馬のレース", 遠征: "遠征" };
  const CSUB = { 芝短: "〜1400m", 芝マ: "1500〜1800m", 芝中: "1900〜2200m", 芝長: "2300m〜", ダ短: "〜1400m", ダ中: "1500〜1900m", ダ長: "2000m〜", 若駒: "2歳戦・3歳限定戦", 古馬: "3歳以上・4歳以上" };
  function tCond(t) {
    const c = t.cond;
    if (!c || !c.all) return null;
    const base = c.all[1];
    const rows = {};
    for (const [k, [n, r]] of Object.entries(c)) if (k !== "all") rows[k] = { k, n, r, rel: r / base };
    // 遠征：美浦なら関西、栗東なら関東で走ったとき。地元と比べる（北海道は除く）
    if (t.aff) {
      const grp = (vs) => vs.reduce((a, v) => { const x = c[v]; if (x) { a.n += x[0]; a.s += x[0] * x[1]; } return a; }, { n: 0, s: 0 });
      const home = grp(t.aff === "美浦" ? KANTO : KANSAI), away = grp(t.aff === "美浦" ? KANSAI : KANTO);
      if (home.n && away.n >= 40) rows["遠征"] = { k: "遠征", n: away.n, r: away.s / away.n, rel: (away.s / away.n) / (home.s / home.n), home: home.n, awayName: t.aff === "美浦" ? "関西" : "関東" };
    }
    const GOOD = 1.12, BAD = 0.88;
    const judge = (x, isVen) => {
      const min = isVen ? 80 : 100, hi = isVen ? 1.15 : GOOD, lo = isVen ? 0.85 : BAD;
      return x.n >= min ? (x.rel >= hi ? "good" : x.rel <= lo ? "bad" : "") : "";
    };
    const all = Object.values(rows).map((x) => ({ ...x, j: judge(x, VEN.includes(x.k)) }));
    const good = all.filter((x) => x.j === "good").sort((a, b) => b.rel - a.rel);
    const bad = all.filter((x) => x.j === "bad").sort((a, b) => a.rel - b.rel);
    return { rows, good, bad, base };
  }
  const cShort = (x) => x.k === "遠征" ? `遠征（${x.awayName}）` : VEN.includes(x.k) ? x.k : CLAB[x.k] || x.k;
  function tCondCard(t) {
    const cd = tCond(t);
    if (!cd) return tVenueCard(t);
    const R = cd.rows;
    const bar = (k, label, sub) => {
      const x = R[k];
      if (!x) return "";
      const cls = x.rel >= 1.12 ? "hi" : x.rel <= 0.88 ? "lo" : "";
      return `<div class="bband cband ${cls}${x.n < 100 ? " few" : ""}">
        <span class="bn">${label || cShort(x)}</span>
        <div class="btrack"><div class="bfill" style="width:${Math.min(x.rel / 2, 1) * 100}%"></div><i class="bavg" style="left:50%"></i></div>
        <span class="bv num">${x.rel.toFixed(2)}倍</span>
        <span class="bd">${sub ? sub + "・" : ""}${x.n}走</span>
      </div>`;
    };
    const chips = (arr, cls) => arr.slice(0, 5).map((x) => `<span class="pill ${cls}">${esc(cShort(x))}<small class="num"> ${x.rel.toFixed(2)}倍</small></span>`).join("");
    const g = chips(cd.good, "cgood"), b = chips(cd.bad, "cbad");
    const a = R["遠征"];
    return `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>得意条件</h2><span class="en">Strengths</span></div>
      <p class="note" style="margin:0 0 8px">同じコースのふつうの馬と比べて3着以内に来た数を、この厩舎の<b>ふだん</b>（全体）と比べたもの。1.00倍＝ふだん通り、縦線が1.0倍。強い厩舎も弱い厩舎も「その中で何が得意か」が見える</p>
      ${g ? `<h4 class="sub good" style="margin-top:0">得意</h4><div class="pills">${g}</div>` : ""}
      ${b ? `<h4 class="sub bad">苦手</h4><div class="pills">${b}</div>` : ""}
      ${!g && !b ? '<p class="note">ふだんと大きく違う条件はない（どこでも同じくらい走る厩舎）。</p>' : ""}
      <h4 class="sub">芝・ダート</h4><div class="bbands">${bar("芝")}${bar("ダ")}</div>
      <h4 class="sub">距離</h4><div class="bbands">${["芝短", "芝マ", "芝中", "芝長", "ダ短", "ダ中", "ダ長"].map((k) => bar(k, CLAB[k], CSUB[k])).join("")}</div>
      <h4 class="sub">年齢</h4><div class="bbands">${bar("若駒", null, CSUB["若駒"])}${bar("古馬", null, CSUB["古馬"])}</div>
      ${a ? `<h4 class="sub">遠征</h4><div class="bbands">${bar("遠征", null, "地元と比べて")}</div><p class="note" style="margin:4px 0 0">遠征だけは<b>地元（${t.aff === "美浦" ? "関東" : "関西"}）と比べて</b>何倍か。わざわざ遠くへ連れて行くときは勝負気配、と言われる。北海道は除いた。</p>` : ""}
      <h4 class="sub">競馬場</h4><div class="bbands">${VEN.map((k) => bar(k)).join("")}</div>
      <p class="note">得意・苦手に出すのは100走以上で ふだんの1.12倍以上／0.88倍以下（競馬場は80走以上で1.15倍／0.85倍）。40走未満は出さず、100走未満は薄く表示。スマート出馬表は1コース上位100厩舎までなので、小さい厩舎は数がもれることがある。</p>
    </section>`;
  }
  // 叩き・乗り替わり（netkeiba のレース結果から数えた）。rows の値は [走数, ふだんの何倍]
  const RPL = { 初出走: "初出走", 休明1: "休み明け1戦目", 休明2: "休み明け2戦目", 休明3: "休み明け3戦目", 使い4: "4戦目以降", 連闘: "連闘", "中1-2週": "中1〜2週", "中3-5週": "中3〜5週", "中6-9週": "中6〜9週", 継続: "同じ騎手で続戦", 替わり: "乗り替わり", 上位へ: "上位騎手へ替えた", 替わり休明: "休み明けで乗り替わり" };
  const RPS = { 初出走: "新馬、または地方・海外から", 休明1: "前走から10週以上あいた", 休明2: "休み明けから2走目", 休明3: "休み明けから3走目", 使い4: "続けて使って4走目〜", 連闘: "前走から1週", "中1-2週": "8〜21日", "中3-5週": "22〜42日", "中6-9週": "43〜69日", 継続: "前走と同じ騎手", 替わり: "前走と違う騎手", 上位へ: "勝ち数上位20人以外→上位20人", 替わり休明: "休み明けで、前走と違う騎手" };
  function rpJudge(rp, keys) {
    const R = rp.rows, out = { good: [], bad: [] };
    for (const k of keys) {
      const x = R[k];
      if (!x || x[0] < 100) continue;
      if (x[1] >= 1.12) out.good.push(k);
      else if (x[1] <= 0.88) out.bad.push(k);
    }
    out.good.sort((a, b) => R[b][1] - R[a][1]);
    out.bad.sort((a, b) => R[a][1] - R[b][1]);
    return out;
  }
  // 厩舎の使い方を一言で
  function rpType(rp) {
    const R = rp.rows, v = (k) => (R[k] && R[k][0] >= 100 ? R[k][1] : null);
    const a = v("休明1"), b = Math.max(v("休明2") || 0, v("休明3") || 0) || null;
    const out = [];
    if (a != null && b != null) {
      if (a >= 1.08 && a - b >= 0.08) out.push("休み明けから仕上げてくる");
      else if (b >= 1.05 && b - a >= 0.1) out.push("休み明けは叩き台。2〜3戦目で上向く");
    }
    const all = D.rpAll;
    if (all && rp["頭年"]) {
      const r = rp["頭年"] / all["頭年"];
      if (r >= 1.12) out.push("どんどん使う");
      else if (r <= 0.88) out.push("間隔をあけて大事に使う");
    }
    return out;
  }
  function rpBar(rp, k) {
    const x = rp.rows[k];
    if (!x || x[0] < 30) return "";
    const [n, rel] = x;
    const cls = n >= 100 ? (rel >= 1.12 ? "hi" : rel <= 0.88 ? "lo" : "") : "";
    return `<div class="bband cband ${cls}${n < 100 ? " few" : ""}">
      <span class="bn">${RPL[k] || k}</span>
      <div class="btrack"><div class="bfill" style="width:${Math.min(rel / 2, 1) * 100}%"></div><i class="bavg" style="left:50%"></i></div>
      <span class="bv num">${rel.toFixed(2)}倍</span>
      <span class="bd">${RPS[k] ? RPS[k] + "・" : ""}${n}走</span>
    </div>`;
  }
  const rpChips = (rp, arr, cls) => arr.slice(0, 4).map((k) => `<span class="pill ${cls}">${esc(RPL[k] || k)}<small class="num"> ${rp.rows[k][1].toFixed(2)}倍</small></span>`).join("");
  const RP_NOTE = "人気から見て、ふつうなら何回3着以内に来るか（期待）と比べた数を、さらにその人の<b>ふだん</b>と比べたもの。1.00倍＝ふだん通り、縦線が1.0倍。人気の馬ばかりでも、人気どおりなら1.0倍に近くなる";
  function tRpCard(t) {
    const rp = t.rp;
    if (!rp) return "";
    const keys = ["初出走", "休明1", "休明2", "休明3", "使い4", "連闘", "中1-2週", "中3-5週", "中6-9週", "替わり", "継続", "上位へ"];
    const jd = rpJudge(rp, keys), ty = rpType(rp), all = D.rpAll || {};
    const g = rpChips(rp, jd.good, "cgood"), b = rpChips(rp, jd.bad, "cbad");
    return `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>使い方（叩き・間隔）</h2><span class="en">Rotation</span></div>
      <p class="note" style="margin:0 0 8px">${RP_NOTE}</p>
      ${ty.length ? `<div class="pills">${ty.map((x) => `<span class="pill">${esc(x)}</span>`).join("")}</div>` : ""}
      ${g ? `<h4 class="sub good">走るとき</h4><div class="pills">${g}</div>` : ""}
      ${b ? `<h4 class="sub bad">走らないとき</h4><div class="pills">${b}</div>` : ""}
      <div class="jstats" style="margin-top:10px">
        <div><span>1頭あたり年間</span><b class="num">${rp["頭年"] ? rp["頭年"].toFixed(1) : "-"}走</b></div>
        <div><span>全体</span><b class="num">${all["頭年"] ? all["頭年"].toFixed(1) : "-"}走</b></div>
        <div><span>前走からの間隔</span><b class="num">${rp["間隔"] != null ? rp["間隔"] : "-"}日</b></div>
        <div><span>全体</span><b class="num">${all["間隔"] != null ? all["間隔"] : "-"}日</b></div>
      </div>
      <p class="note" style="margin:4px 0 0">間隔は、前走からの日数のまん中の値（中央値）。</p>
      <h4 class="sub">休み明けから何戦目</h4><div class="bbands">${["初出走", "休明1", "休明2", "休明3", "使い4"].map((k) => rpBar(rp, k)).join("")}</div>
      <h4 class="sub">前走からの間隔</h4><div class="bbands">${["連闘", "中1-2週", "中3-5週", "中6-9週"].map((k) => rpBar(rp, k)).join("")}</div>
      <h4 class="sub">騎手を替えたとき</h4><div class="bbands">${["継続", "替わり", "上位へ"].map((k) => rpBar(rp, k)).join("")}</div>
      <p class="note">「走るとき・走らないとき」に出すのは100走以上で ふだんの1.12倍以上／0.88倍以下。30走未満は出さず、100走未満は薄く表示。netkeiba のレース結果（JRA、約5年）から数えた。</p>
    </section>`;
  }
  function jRpCard(j) {
    const rp = j.rp;
    if (!rp) return "";
    const R = rp.rows, v = (k) => (R[k] && R[k][0] >= 100 ? R[k][1] : null);
    const a = v("替わり"), c = v("継続");
    let msg = "";
    if (a != null && c != null) {
      if (a - c >= 0.1) msg = "乗り替わりで乗ったときの方が走る（初めての馬でも乗りこなす）";
      else if (c - a >= 0.1) msg = "続けて乗っている馬の方が走る（馬をつかんでから強い）";
      else msg = "乗り替わりでも続戦でも、あまり変わらない";
    }
    return `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>乗り替わり</h2><span class="en">Rider change</span></div>
      <p class="note" style="margin:0 0 8px">${RP_NOTE}</p>
      ${msg ? `<div class="pills"><span class="pill">${esc(msg)}</span></div>` : ""}
      <div class="bbands">${["継続", "替わり", "替わり休明"].map((k) => rpBar(rp, k)).join("")}</div>
      <p class="note">netkeiba のレース結果（JRA、約5年）から数えた。30走未満は出さず、100走未満は薄く表示。</p>
    </section>`;
  }
  function tVenueCard(t) {
    const g = t.venue;
    if (!g) return "";
    const bar = (key, v, label) => {
      if (!v) return "";
      const [n, p] = v;
      const lift = t.p ? p / t.p : 0;
      const cls = lift >= 1.15 ? "hi" : lift <= 0.85 ? "lo" : "";
      return `<div class="bband ${cls}${n < 100 ? " few" : ""}">
        <span class="bn">${label || (key === "芝" ? "芝" : key === "ダ" ? "ダート" : key)}</span>
        <div class="btrack"><div class="bfill" style="width:${Math.min(lift / 2, 1) * 100}%"></div><i class="bavg" style="left:50%"></i></div>
        <span class="bv num">${lift.toFixed(1)}倍</span>
        <span class="bd">${n}走・複勝率${p}%</span>
      </div>`;
    };
    const a = tAway(t);
    const awayHtml = a ? `<h4 class="sub">遠征</h4>
      <div class="bbands">${bar("", [a.home.n, a.home.p], `地元（${t.aff === "美浦" ? "関東" : "関西"}）`)}${a.away ? bar("", [a.away.n, a.away.p], `遠征（${a.awayName}）`) : ""}</div>
      <p class="note" style="margin:4px 0 0">${a.away ? `わざわざ遠くへ連れて行くときは勝負気配、と言われる。${a.away.p >= a.home.p * 1.15 ? "この厩舎は遠征の方が走っている。" : a.away.p <= a.home.p * 0.85 ? "この厩舎は遠征だと成績が落ちる。" : "この厩舎は地元と遠征で大きな差はない。"}` : `${a.awayName}への遠征は40走未満で少ない。`}北海道（札幌・函館）は除いた。</p>` : "";
    return `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>競馬場別・芝ダート別</h2><span class="en">By course</span></div>
      <p class="note" style="margin:0 0 8px">ふだん（複勝率${t.p}%）の何倍走っているか。縦線が1.0倍</p>
      <h4 class="sub" style="margin-top:0">芝・ダート</h4><div class="bbands">${bar("芝", g["芝"])}${bar("ダ", g["ダ"])}</div>
      ${awayHtml}
      <h4 class="sub">競馬場</h4><div class="bbands">${VEN.map((k) => bar(k, g[k])).join("")}</div>
      <p class="note">40走未満の競馬場は出していない。100走未満は薄く表示。</p>
    </section>`;
  }
  // 買い・消し（数字から）：人気ランク別・年齢別の「期待比」（実際の3着内÷ふつうなら来る数）で判定
  function tPatterns(t) {
    const p = t.pat, buy = [], avoid = [];
    if (!p) return { buy, avoid };
    const x = (v) => v.toFixed(2);
    const [abn, ab] = p.ab, [cdn, cd] = p.cd, [en, e] = p.e, [yn, y] = p.y, [on, o] = p.o;
    if (abn >= 80 && ab >= 1.12) buy.push({ k: "人気でも堅い", d: `人気（ランクA・B）のとき、ふつうの${x(ab)}倍 3着以内に来ている（${abn}走）` });
    if (abn >= 80 && ab <= 0.9) avoid.push({ k: "人気で危ない", d: `人気（ランクA・B）のとき、ふつうの${x(ab)}倍しか来ていない（${abn}走）。人気なら疑う` });
    if (cdn >= 300 && cd >= 1.2) buy.push({ k: "中穴で来る", d: `中位〜人気薄（ランクC・D）のとき、ふつうの${x(cd)}倍来ている（${cdn}走）。ヒモに入れたい` });
    if (cdn >= 300 && cd <= 0.92) avoid.push({ k: "中穴は来にくい", d: `中位〜人気薄（ランクC・D）のとき、ふつうの${x(cd)}倍（${cdn}走）。人気がないときは軽視` });
    if (en >= 200 && e >= 2) buy.push({ k: "大穴あり", d: `大穴（ランクE）でも、ふつうの${x(e)}倍来ている（${en}走）。もとの確率が低いので参考` });
    if (en >= 200 && e <= 0.6) avoid.push({ k: "大穴は来ない", d: `大穴（ランクE）はふつうの${x(e)}倍（${en}走）。人気薄は消してよい` });
    if (yn >= 200 && on >= 200) {
      const r = y / o;
      if (r >= 1.25) buy.push({ k: "2・3歳戦で走る", d: `2歳戦・3歳限定戦の走りが、古馬のレースの${r.toFixed(1)}倍（若駒${yn}走・古馬${on}走）` });
      if (r <= 0.8) { buy.push({ k: "古馬で走る", d: `古馬のレースの走りが、2・3歳戦の${(1 / r).toFixed(1)}倍（古馬${on}走・若駒${yn}走）` }); avoid.push({ k: "2・3歳戦は割引", d: "若駒のうちは走りきれていない。上と同じ数字" }); }
    }
    const a = tAway(t);
    if (a && a.away && a.away.n >= 60) {
      if (a.away.p >= a.home.p * 1.15) buy.push({ k: "遠征で走る", d: `${a.awayName}への遠征で複勝率${a.away.p}%（地元${a.home.p}%、遠征${a.away.n}走）` });
      if (a.away.p <= a.home.p * 0.8) avoid.push({ k: "遠征は割引", d: `${a.awayName}への遠征で複勝率${a.away.p}%（地元${a.home.p}%、遠征${a.away.n}走）` });
    }
    return { buy, avoid };
  }
  function tPatternCard(t) {
    const { buy, avoid } = tPatterns(t);
    const p = t.prof || {};
    const said = (arr, cls) => (arr || []).map((x) => `<div class="sn-l"><span class="tg rep">記事</span><span>${esc(x.text)}${x.src ? `<span class="muted small">（${esc(x.src)}）</span>` : ""}</span></div>`).join("");
    const num = (arr) => arr.map((x) => `<div class="sn-l"><span class="tg f">数字</span><span><b>${esc(x.k)}</b>：${esc(x.d)}</span></div>`).join("");
    const b = num(buy) + said(p["買い"]), v = num(avoid) + said(p["消し"]);
    // 妙味（回収率が高い条件）：100走以上を先に、複勝回収率の高い順
    const VNAME = { 人気: "人気（ランクA・B）のとき", 中穴: "中位〜人気薄（ランクC・D）のとき", 大穴: "大穴（ランクE）のとき", 芝: "芝", ダ: "ダート", 若駒: "2歳戦・3歳限定戦", 古馬: "古馬のレース", 遠征: "遠征（ふだんと逆の地域）" };
    const vals = (t.val || []).slice().sort((a, b2) => (b2[1] >= 100) - (a[1] >= 100) || b2[3] - a[3]).slice(0, 6);
    const vHtml = vals.map(([k, n, tn, fu]) => `<div class="sn-l${n < 100 ? " few" : ""}"><span class="tg ${n >= 100 ? "f" : "rep"}">${n >= 100 ? "妙味" : "参考"}</span><span><b>${esc(VNAME[k] || k)}</b>：複回<b class="num">${fu}</b>・単回${tn}（${n}走）</span></div>`).join("");
    if (!b && !v && !vHtml) return "";
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">買</span><h2>買い・消しのパターン</h2><span class="en">Patterns</span></div>
      ${vHtml ? `<h4 class="sub good" style="margin-top:0">妙味（回収率が高い条件）</h4>${vHtml}<p class="note" style="margin:4px 0 8px">複勝回収率100%以上、または単勝回収率130%以上。100走未満は「参考」。単勝は1頭の大穴で跳ねるので、複勝の数字を重く見る。コースごとの妙味は下の「人気のわりに来たコース」</p>` : ""}
      ${b ? `<h4 class="sub good">買い</h4>${b}` : ""}
      ${v ? `<h4 class="sub bad">消し</h4>${v}` : ""}
      <p class="note">「数字」はスマート出馬表の5年集計から自動で判定（人気ランクA＝断然人気〜E＝大穴。ふつう＝同じコース・同じ人気ランクの馬の平均）。「記事」は他サイトの記事で言われていることで、コースや騎手を限った話が多い。</p>
    </section>`;
  }
  const tTagLine = (t) => [
    t.lead ? `<span class="jlead t-${t.lead.tier}">${t.lead.tier}・今年${t.lead.rank}位</span>` : "",
    t.aff || "",
    tTags(t).filter((x) => !x.endsWith("が得意")).join("・"),
  ].filter(Boolean).join("／");

  function renderTrainers() {
    const sort = ["n", "p", "r"].includes(state.tsort) ? state.tsort : "r";
    const aff = state.taff || "all";
    const list = TR.map((t, i) => ({ t, i, best: trainerCourses(i).filter((r) => r.n >= 30).sort((a, b) => tLift(b) - tLift(a))[0] }))
      .filter(({ t }) => aff === "all" || t.aff === aff)
      .sort((a, b) => sort === "p" ? b.t.p - a.t.p : sort === "n" ? b.t.n - a.t.n : (a.t.lead ? a.t.lead.rank : 999) - (b.t.lead ? b.t.lead.rank : 999));
    const cards = list.map(({ t, best }) => `
      <a class="zcard jcard" href="${trHref(t.name)}" data-q="${esc(t.name)}" style="--c:var(--accent)">
        <span class="zc-line">${t.n}走・複勝率 ${t.p}%</span>
        <span class="zc-name">${esc(t.name)}</span>
        <span class="jtagline">${tTagLine(t)}</span>
        <span class="zc-kw">${(() => { const cd = tCond(t); const g = cd ? cd.good.slice(0, 3) : []; return g.length ? g.map((x) => `<span class="kw">得意 ${esc(cShort(x))}</span>`).join("") : best ? `<span class="kw">得意 ${esc(cname(best.k))}</span>` : ""; })()}</span>
      </a>`).join("");
    $view.innerHTML = `
      <div class="fade">
        <div class="page-h"><h1>厩舎</h1></div>
        <section class="card">
          <div class="zbar">
            <div class="zsearch"><input id="tq" type="search" placeholder="名前で探す" autocomplete="off"></div>
            <div class="seg zview">
              <button data-ts="r" class="${sort === "r" ? "is-active" : ""}">今年</button>
              <button data-ts="n" class="${sort === "n" ? "is-active" : ""}">走数</button>
              <button data-ts="p" class="${sort === "p" ? "is-active" : ""}">複勝率</button>
            </div>
          </div>
          <div class="seg zseg">${[["all", "全部"], ["美浦", "美浦"], ["栗東", "栗東"]].map(([id, nm]) => `<button data-ta="${id}" class="${aff === id ? "is-active" : ""}">${nm}</button>`).join("")}</div>
          <div class="zgrid">${cards}</div>
          <p class="empty jnone" hidden>見つからない</p>
        </section>
        <p class="foot">数字：スマート出馬表 5年集計（2021.11〜2026.11）。5年で300走以上の、今も厩舎を開いている調教師<br>今年の順位・所属：JRA 調教師リーディング（2026年11月23日現在）</p>
      </div>`;
    $view.querySelectorAll("[data-ts]").forEach((b) => b.onclick = () => { state.tsort = b.dataset.ts; save(); renderTrainers(); });
    $view.querySelectorAll("[data-ta]").forEach((b) => b.onclick = () => { state.taff = b.dataset.ta; save(); renderTrainers(); });
    const qi = $view.querySelector("#tq");
    qi.value = ui.tq || "";
    const apply = () => {
      ui.tq = qi.value; const q = qi.value.trim(); let hits = 0;
      $view.querySelectorAll(".jcard").forEach((el) => { const ok = !q || el.dataset.q.includes(q); el.hidden = !ok; if (ok) hits++; });
      $view.querySelector(".jnone").hidden = hits > 0;
    };
    qi.oninput = apply; if (qi.value) apply();
  }

  function renderTrainer(name) {
    const i = TBY[name];
    const t = TR[i];
    if (!t) { $view.innerHTML = `<div class="fade"><p class="empty">「${esc(name)}」はまだ載っていない。</p></div>`; return; }
    const cs = trainerCourses(i);
    const row = (r) => `
      <a class="crow${isFew(r) ? " few" : ""}" href="#course" data-course="${esc(r.k)}">
        <span class="crow-k">${esc(cname(r.k))}<span class="crow-l">${tLabels(r, r.avg, r.regular)}</span></span>
        <span class="crow-p num">${r.p}<small>%</small></span>
        <span class="crow-d">${r.n}走・平均${r.avg}%・単回${r.t}／複回${r.f}</span>
      </a>`;
    const lift = cs.filter((r) => r.n >= 20 && tLift(r) >= 1.15).sort((a, b) => tLift(b) - tLift(a)).slice(0, 8);
    const regular = cs.filter((r) => r.regular).sort((a, b) => b.n - a.n);
    const value = cs.filter((r) => isValue(r)).sort((a, b) => b.f - a.f).slice(0, 6);
    const sec = (title, note, arr) => arr.length ? `<h4 class="sub">${title}</h4>${note ? `<p class="note" style="margin:-4px 0 6px">${note}</p>` : ""}<div class="crows">${arr.map(row).join("")}</div>` : "";
    const p = t.prof || {};
    const block = (title, arr) => arr && arr.length ? `<h4 class="sub">${title}</h4>${arr.map((x) => `<div class="sn-l"><span class="tg rep">メモ</span><span>${esc(x.text)}${x.src ? `<span class="muted small">（${esc(x.src)}）</span>` : ""}</span></div>`).join("")}` : "";
    const memo = block("代表馬", p["代表馬"]) + block("特徴", p["メモ"]) + block("調教（勝ったときの追い切りの形）", p["調教"]);
    const tags = tTags(t);
    $view.innerHTML = `
      <div class="fade">
        <section class="shero" style="--c:var(--accent)">
          <div class="shero-en">TRAINER</div>
          <h1>${esc(t.name)}</h1>
          <div class="pills" style="margin:0 0 10px">
            ${t.lead ? `<span class="pill jlead-pill t-${t.lead.tier}">${t.lead.tier}：${t.lead.year}年 ${t.lead.rank}位（${t.lead.wins}勝）</span>` : ""}
            ${t.aff ? `<span class="pill">${t.aff}</span>` : ""}
            ${tags.map((x) => `<span class="pill">${esc(x)}</span>`).join("")}
          </div>
          <div class="jstats">
            <div><span>出走</span><b class="num">${t.n}</b></div>
            <div><span>勝率</span><b class="num">${t.w}%</b></div>
            <div><span>複勝率</span><b class="num">${t.p}%</b></div>
            <div><span>単回／複回</span><b class="num">${t.t}／${t.f}</b></div>
          </div>
          <p class="note" style="margin:8px 0 0">5年間・88コースの合計＝この厩舎の「ふだん」</p>
        </section>
        ${epiCard(p)}
        ${tCondCard(t)}
        ${tRpCard(t)}
        ${memo ? `<section class="card"><div class="card-h"><span class="tg rep big">メモ</span><h2>どんな厩舎か</h2><span class="en">Profile</span></div><div class="jrep">${memo}</div>
          <p class="note">数字ではなく、言われていること。下の数字と比べて確かめる。${p["調教"] ? "調教の形は、追い切りの時計（競馬新聞やJRA-VANなど）と見比べて使う。" : ""}</p></section>` : ""}
        ${tPatternCard(t)}
        ${comboCard((D.combos || []).filter((c) => c.t === t.name), "trainer")}
        <section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>コースごとの成績</h2><span class="en">Data</span></div>
          ${sec("ふだんより走るコース", "この厩舎のふだんの複勝率と比べて、何倍走っているか", lift)}
          ${sec("常連のコース", "そのコースで走数が多い（上位2つ）。よく使う＝得意と見ているコース", regular)}
          ${sec("人気のわりに来たコース", "過去の回収率が高い（＝妙味）。今日のオッズの妙味ではない", value)}
          ${!lift.length && !regular.length && !value.length ? '<p class="note">目立つコースはまだない。</p>' : ""}
          <p class="note">各コースで「複勝率の高い所・常連・ふだんより走る所」に選ばれたコースだけが出る。</p>
        </section>
        <p class="foot">数字：スマート出馬表 5年集計（2021.11〜2026.11）／順位・所属：JRA</p>
      </div>`;
  }

  function renderRain(c) {
    if (!c.heavy) return "";
    return `<section class="card rain"><div class="card-h"><span class="ico">☂</span><h2>雨の日（重・不良）</h2><span class="en">Wet track</span></div>
      <div class="kv">
        <div class="r"><span class="k">浮上</span><span>${c.heavy.up ? rich(c.heavy.up) : "—"}</span></div>
        <div class="r"><span class="k">沈む</span><span>${c.heavy.down ? rich(c.heavy.down) : "—"}</span></div>
      </div>
      <p class="note">ふだんと比べた「3着以内に入る割合」の倍率。回数が少ないので参考程度。芝とダートで逆になる理由は<a class="term" href="#lesson/7">レッスン7</a></p></section>`;
  }

  // ---------- 勉強用：なぜそうなる？・人気馬の注意・開催の進み方・似ているコース ----------
  const SLOPE_TXT = { 中山: "ゴール前に急坂", 阪神: "ゴール前に急坂", 中京: "直線の入口に急坂", 東京: "直線にゆるい坂", 函館: "ゴール前にゆるい上り", 福島: "小さな起伏" };
  function renderWhy(v, c) {
    const sh = c.shape || {};
    const chips = [
      sh.toCorner ? `最初のコーナーまで 約${sh.toCorner}m` : "",
      c.label === "芝1000" ? "直線1000m（コーナーなし）" : sh.straight ? `直線 ${sh.straight}m` : "",
      SLOPE_TXT[v.name] || "ほぼ平坦",
      v.turn,
    ].filter(Boolean).map((x) => `<span class="pill">${esc(x)}</span>`).join("");
    const items = (c.why || []).map(([r, w]) => `<div class="why"><b>${esc(r)}</b><span>${esc(w)}</span></div>`).join("");
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">?</span><h2>なぜそうなる？</h2><span class="en">Why</span></div>
      <div class="pills" style="margin-bottom:10px">${chips}</div>
      ${items || '<p style="margin:0;font-size:14px">枠も脚質も、はっきりしたクセがないコース。コースの形より、馬の力や人気どおりに決まりやすい。</p>'}
      <p class="note">上の数字（コースの形）と、下の結果（枠・脚質の集計）を結びつけた説明。説明は一般的な理屈で、数字で確かめたものではない。</p></section>`;
  }

  const SIDE_NM = { in: "内（1〜4番）", mid: "真ん中（5〜8番）", out: "外（9番〜）" };
  const sig = (x) => (x && x[2] >= 40 ? 1.3 / Math.sqrt(x[2]) : null); // ぶれ幅のめやす
  function renderCaution(c) {
    const fd = c.favDraw;
    if (!fd) return "";
    const tc = (c.shape || {}).toCorner;
    const dirt = c.surface === "ダート";
    const bad = [], good = [];
    for (const k of ["in", "mid", "out"]) {
      const x = fd[k], s = sig(x);
      if (!s) continue;
      if (x[1] <= 1 - s) bad.push([k, x]);
      else if (x[1] >= 1 + s) good.push([k, x]);
    }
    const reason = (k) => k === "out" && tc && tc <= 300 ? `最初のコーナーまで約${tc}mと短く、外を回らされやすい。`
      : k === "out" ? "外を回る分、距離をよけいに走る。"
      : k === "in" && dirt ? "内で前の馬の砂をかぶると、嫌がって走るのをやめる馬がいる。"
      : k === "in" ? "内で前と横をふさがれ、動きたいときに動けないことがある。" : "";
    const line = (k, x, b) => `<div class="why ${b ? "bad" : "good"}"><b>人気馬が${SIDE_NM[k]}${b ? "だと、人気ほど走れていない" : "なら、人気以上に走れている"}<span class="num"> ${x[1].toFixed(2)}倍</span></b><span>${b ? reason(k) : ""}${x[0]}走のうち。</span></div>`;
    const all = ["in", "mid", "out"].filter((k) => fd[k]);
    const allLow = all.length >= 2 && all.every((k) => fd[k][1] < 0.95);
    const rows = bad.map(([k, x]) => line(k, x, true)).join("") + good.map(([k, x]) => line(k, x, false)).join("");
    const theory = (tc && tc <= 300) || (c.lean && c.lean.side === "先行寄り")
      ? `<div class="why theory"><b>理屈の上での注意（データはまだ）</b><span>スタートが遅い馬や後ろから行く馬が内枠に入ると、前と外をふさがれて外に出せないまま終わることがある。${tc && tc <= 300 ? "最初のコーナーまで短いこのコースでは、とくに起きやすい。" : "前の馬が残りやすいこのコースでは、後ろからだと届かないことも多い。"}</span></div>` : "";
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--red-soft);color:var(--red)">注</span><h2>人気馬の注意ケース</h2><span class="en">Caution</span></div>
      ${rows || `<p style="margin:0 0 8px;font-size:14px">人気馬（1〜3番人気）は、どの馬番でも${allLow ? "少し人気を下回るが、馬番による差ははっきりしない" : "ほぼ人気どおり。馬番で割り引く必要は小さい"}。</p>`}
      ${allLow && rows ? '<p style="margin:6px 0 0;font-size:13px">このコースは、人気馬が全体に人気ほど走れていない。</p>' : ""}
      ${theory}
      <p class="note">1〜3番人気の馬だけを、馬番で分けて数えたもの。1.00倍＝人気どおり（その人気なら普通は何回3着以内に来るか、と比べた数）。走数が少なくて、たまたまの差かもしれないものは出していない。${fd.merged ? "内回りと外回りを区別できないので、同じ距離の両方を合わせた数字。" : ""}出典：netkeibaのレース結果（2021.12〜2026.11）。</p></section>`;
  }

  function renderMeet(v, c) {
    const m = c.meetDraw;
    if (!m) return "";
    const B = [["d12", "1〜2日目"], ["d36", "3〜6日目"], ["d7", "7日目〜"]].filter(([b]) => m[b + "_in"] && m[b + "_out"]);
    if (B.length < 2) return "";
    const cell = (x) => {
      const s = 1.3 / Math.sqrt(x[2]);
      const cls = x[1] >= 1 + s ? "hi" : x[1] <= 1 - s ? "lo" : "";
      return `<td class="num ${cls}${x[2] < 100 ? " few" : ""}">${x[1].toFixed(2)}</td>`;
    };
    const gaps = B.map(([b]) => m[b + "_in"][1] - m[b + "_out"][1]);
    const d = gaps[gaps.length - 1] - gaps[0];
    const sum = gaps.every((g) => g >= 0.08) ? "開催を通して、内の馬番が有利" : gaps.every((g) => g <= -0.08) ? "開催を通して、外の馬番が有利"
      : d <= -0.15 ? "開催が進むと、内が不利になり外が伸びてくる" : d >= 0.15 ? "開催の後半ほど、内の馬番が有利になる" : "開催の進み方による内外の差は、はっきりしない";
    const turf = c.surface === "芝";
    return `<section class="card"><div class="card-h"><span class="ico">週</span><h2>開催の前半・後半</h2><span class="en">Meeting</span></div>
      <p style="margin:0 0 10px;font-size:15px"><b>${sum}</b></p>
      <table class="meet-t"><thead><tr><th></th><th>内（1〜4番）</th><th>外（9番〜）</th></tr></thead>
        <tbody>${B.map(([b, nm]) => `<tr><th>${nm}</th>${cell(m[b + "_in"])}${cell(m[b + "_out"])}</tr>`).join("")}</tbody></table>
      <p class="note">${turf ? "芝は、開催が進むとたくさん走られる内側が傷みやすい。だから「開催の後半は外が伸びる」とよく言われる。ただ、途中で仮柵を外へ動かして（A→B→Cコース）傷んだ所を隠すので、いつも外とは限らない。" : "ダートは芝ほど傷まない。開催の進み方より、雨で砂が締まるか、乾いて深いかの方が効く。"}</p>
      <p class="note">${v.name}の${turf ? "芝" : "ダート"}の全距離を合わせた数字（1つのコースだけだと走数が足りない）。1.00倍＝人気どおり。緑・赤はたまたまでは出にくい差、薄い字は走数が少なく参考。開催何日目かは、その開催（例：5回中山）の何日目か。出典：netkeibaのレース結果。</p></section>`;
  }

  function renderSimilar(c) {
    const s = c.similar || [];
    if (!s.length) return "";
    return `<section class="card"><div class="card-h"><span class="ico">似</span><h2>似ているコース</h2><span class="en">Similar</span></div>
      <div class="sims">${s.map((x) => `<button class="sim" data-fav="${esc(x.venue + "|" + x.label)}"><b>${esc(x.venue)} ${esc(x.label)}</b><span class="pills">${x.common.map((t) => `<span class="pill">${esc(t)}</span>`).join("")}</span></button>`).join("")}</div>
      <p class="note">ほかの競馬場で、性格（コースの形・枠・脚質・強い父の型・荒れ方）がいくつも重なるコース。似ているコースは、得意な馬も重なりやすい。1つ覚えると、ほかのコースにも当てはめられる。</p></section>`;
  }

  function renderTrack(v, c) {
    return `<section class="card"><div class="card-h"><span class="ico">場</span><h2>${v.name}競馬場のクセ</h2><span class="en">Course</span></div>
      <p style="margin:0 0 12px;font-size:14px">${esc(v.note)}</p>
      <div class="kv">
        <div class="r"><span class="k">芝</span><span>${esc(v.turf)}</span></div>
        <div class="r"><span class="k">ダート</span><span>${esc(v.dirt)}</span></div>
        <div class="r"><span class="k">芝の種類</span><span>${esc(v.grass)}</span></div>
      </div></section>`;
  }

  // ---------- blood home（レッスンの目次＋種牡馬図鑑） ----------
  const TYPE_EN = { 日: "JAPAN", 米: "AMERICA", 欧: "EUROPE" };
  const TYPE_SHORT = {
    日: "サンデー系だけ。直線で一気に加速する瞬発力",
    欧: "スタミナと馬力。時計のかかる馬場や長い距離。いまは芝マイルの主役も",
    米: "スピードの持続。ダートの1800mまでと、芝の短距離",
  };

  function renderBloodHome() {
    const ls = D.lessons.map((l) => `
      <a class="lrow" href="#lesson/${l.n}">
        <span class="ln num">${String(l.n).padStart(2, "0")}</span>
        <span class="lt"><b>${esc(l.title)}</b><span>${esc(l.summary)}</span></span>
        <span class="chev">›</span>
      </a>`).join("");
    const f = state.zukan;
    const view = state.zview === "tree" ? "tree" : "card";
    const filters = [["all", "全部"], ["日", "日本型"], ["欧", "欧州型"], ["米", "米国型"]]
      .map(([id, nm]) => `<button data-z="${id}" class="${f === id ? "is-active" : ""}">${nm}</button>`).join("");
    const kwChips = (s) => (s.kw || []).map((k) => `<span class="kw">${esc(k)}</span>`).join("");
    // カード：名前・系統・キーワード2つだけ。文章は図鑑のページに任せる
    const card = (s) => `
      <a class="zcard" href="${sireHref(s.name)}" data-q="${esc(s.name)}" style="--c:${TYPE_COLOR[s.type]}">
        <span class="zc-line"><i class="btag" style="--pb:${bigLine(s).bg};--pf:${bigLine(s).fg}">${bigLine(s).tag}</i>${esc(s.line)}${s.rows ? "" : s.mf ? "・母父" : "・祖先"}</span>
        <span class="zc-name">${esc(s.name)}</span>
        <span class="zc-kw">${kwChips(s)}</span>
      </a>`;
    let body;
    if (view === "card") {
      body = ["日", "欧", "米"].filter((t) => f === "all" || f === t).map((t) => `
        <section class="zgroup2" style="--c:${TYPE_COLOR[t]}">
          <div class="zhead"><h3>${TYPE_NAME[t]}<span class="en">${TYPE_EN[t]}</span></h3><p>${TYPE_SHORT[t]}</p></div>
          <div class="zgrid">${D.sires.filter((s) => s.type === t).map(card).join("")}</div>
        </section>`).join("");
    } else {
      // 系統図：父→子を線でつなぐ。父が図鑑にいない馬を根にする
      const kids = (n) => D.sires.filter((s) => s.sire === n);
      const node = (s) => {
        const ch = kids(s.name);
        return `<li data-q="${esc(s.name)}"><a class="tnode" href="${sireHref(s.name)}" style="--c:${TYPE_COLOR[s.type]}"><i></i><b>${esc(s.name)}</b><span class="tk">${(s.kw || []).join("・")}</span></a>${ch.length ? `<ul>${ch.map(node).join("")}</ul>` : ""}</li>`;
      };
      const roots = D.sires.filter((s) => !SIRE[s.sire]);
      const families = roots.filter((s) => kids(s.name).length);
      const singles = roots.filter((s) => !kids(s.name).length);
      body = `
        <div class="tlegend"><span><i style="background:var(--jp)"></i>日本型</span><span><i style="background:var(--eu)"></i>欧州型</span><span><i style="background:var(--us)"></i>米国型</span></div>
        <ul class="tree2">${families.map(node).join("")}</ul>
        <h4 class="sub">父が図鑑にいない種牡馬</h4>
        <ul class="tree2 flat">${singles.map((s) => `<li data-q="${esc(s.name)}"><a class="tnode" href="${sireHref(s.name)}" style="--c:${TYPE_COLOR[s.type]}"><i></i><b>${esc(s.name)}</b><span class="tk">父 ${esc((s.sire || "").replace(/（.*$/, ""))}</span></a></li>`).join("")}</ul>`;
    }
    const groups = `
      <div class="zbar">
        <div class="zsearch"><input id="zq" type="search" placeholder="名前で探す" autocomplete="off"></div>
        <div class="seg zview">
          <button data-zv="card" class="${view === "card" ? "is-active" : ""}">カード</button>
          <button data-zv="tree" class="${view === "tree" ? "is-active" : ""}">系統図</button>
        </div>
      </div>
      ${view === "card" ? `<div class="seg zseg">${filters}</div>` : ""}
      <p class="empty znone" hidden>見つからない。図鑑にない種牡馬かもしれない</p>
      ${body}`;
    // 上の切り替え：学ぶ（レッスン・読み物）／図鑑／比べる
    const bt = ["learn", "zukan", "compare"].includes(state.btab) ? state.btab : "learn";
    const st = D.study || { reads: [], history: null };
    const learn = `
        <section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">学</span><h2>レッスン</h2><span class="en">Lessons</span></div>
          <div class="lrows">${ls}</div></section>
        ${st.history ? `<section class="card"><div class="card-h"><span class="ico">史</span><h2>読み物</h2><span class="en">Reading</span></div>
          <div class="lrows"><a class="lrow" href="#history"><span class="ln">年表</span><span class="lt"><b>${esc(st.history.title)}</b><span>サンデーサイレンスから今まで。今の種牡馬がどこから来たか</span></span><span class="chev">›</span></a></div></section>` : ""}
        ${st.reads.length ? `<section class="card"><div class="card-h"><span class="ico">表</span><h2>血統表を読む練習</h2><span class="en">${st.reads.length} horses</span></div>
          <div class="lrows">${st.reads.map((r, i) => `<a class="lrow" href="#read/${esc(r.n)}"><span class="ln num">${String(i + 1).padStart(2, "0")}</span><span class="lt"><b>${esc(r.n)}</b><span>${esc(r.lead)}</span></span><span class="chev">›</span></a>`).join("")}</div>
          <p class="note">有名な馬の血統表を、父 → 母父 → 母の側の順に読む。</p></section>` : ""}`;
    const zukan = `<section class="card"><div class="card-h"><span class="ico" style="background:var(--eu-soft);color:var(--eu)">図</span><h2>種牡馬図鑑</h2><span class="en">${D.sires.length} sires</span></div>
          ${groups}
        </section>`;
    $view.innerHTML = `
      <div class="fade">
        <div class="page-h"><h1>血統</h1></div>
        <div class="seg btab">${[["learn", "学ぶ"], ["zukan", "図鑑"], ["compare", "比べる"]].map(([k, nm]) => `<button data-bt="${k}" class="${bt === k ? "is-active" : ""}">${nm}</button>`).join("")}</div>
        ${bt === "learn" ? learn : bt === "zukan" ? zukan : renderCompare()}
        <p class="foot">型・系統：血統ビーム公式サイト、スマート出馬表の出馬表<br>数字：スマート出馬表 5年集計（2021.11〜2026.11）</p>
      </div>`;
    $view.querySelectorAll("[data-bt]").forEach((b) => b.onclick = () => { state.btab = b.dataset.bt; save(); renderBloodHome(); });
    $view.querySelectorAll("[data-cmp]").forEach((el) => el.onchange = () => { state["cmp" + el.dataset.cmp] = el.value; save(); renderBloodHome(); });
    $view.querySelectorAll("[data-pair]").forEach((b) => b.onclick = () => { [state.cmpA, state.cmpB] = b.dataset.pair.split("|"); save(); renderBloodHome(); });
    $view.querySelectorAll("[data-swap]").forEach((b) => b.onclick = () => { [state.cmpA, state.cmpB] = [state.cmpB, state.cmpA]; save(); renderBloodHome(); });
    $view.querySelectorAll("[data-z]").forEach((b) => b.onclick = () => { state.zukan = b.dataset.z; save(); renderBloodHome(); });
    $view.querySelectorAll("[data-zv]").forEach((b) => b.onclick = () => { state.zview = b.dataset.zv; save(); renderBloodHome(); });
    // 検索：ひらがなもカタカナに直して、名前に含むものだけ残す（画面は作り直さず、隠すだけ）
    const toKata = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
    const qi = $view.querySelector("#zq");
    if (qi) {
      qi.value = ui.zq || "";
      const apply = () => {
        ui.zq = qi.value;
        const q = toKata(qi.value.trim());
        let hits = 0;
        $view.querySelectorAll(".zcard").forEach((el) => { const ok = !q || el.dataset.q.includes(q); el.hidden = !ok; if (ok) hits++; });
        // 系統図：自分か子孫が当たれば残す
        const walk = (li) => {
          const childHit = [...li.querySelectorAll(":scope > ul > li")].map(walk).some(Boolean);
          const self = !q || li.dataset.q.includes(q);
          li.hidden = !(self || childHit);
          li.classList.toggle("hit", !!q && self);
          if (self) hits++;
          return self || childHit;
        };
        $view.querySelectorAll(".tree2 > li").forEach(walk);
        $view.querySelectorAll(".zgroup2").forEach((g) => { g.hidden = ![...g.querySelectorAll(".zcard")].some((c) => !c.hidden); });
        const none = $view.querySelector(".znone"); if (none) none.hidden = hits > 0;
      };
      qi.oninput = apply;
      if (qi.value) apply();
    }
  }

  // ---------- sire page ----------
  const BAND_NAME = { 芝短: "芝 〜1400", 芝マ: "芝 1500〜1800", 芝中: "芝 2000〜2200", 芝長: "芝 2300〜", ダ短: "ダ 〜1400", ダ中: "ダ 1500〜1900", ダ長: "ダ 2000〜" };
  const nameLink = (n) => {
    if (!n) return "—";
    const base = n.replace(/（.*$/, "");
    const rest = n.slice(base.length);
    return SIRE[base] ? `${sireTag(base)}<span class="muted small">${esc(rest)}</span>` : `<span>${esc(base)}</span><span class="muted small">${esc(rest)}</span>`;
  };

  // 血統表（4代）：左が親、右へ行くほど昔。上半分が父の血、下半分が母の血。図鑑に載っている馬は押すとそのページへ
  function pedCard(name) {
    const P = (D.pedigrees || {})[name];
    if (!P) return "";
    const alias = D.pedAlias || {};
    const inZukan = (n) => SIRE[n] ? n : SIRE[alias[n]] ? alias[n] : null;
    // 4代までに2回以上出てくる馬（クロス）。表記は「何代目×何代目」（父の側を先に）
    const seen = {};
    P.g.forEach((gen, gi) => gen.forEach((h, i) => {
      const side = i < gen.length / 2 ? 0 : 1;
      (seen[h.n] = seen[h.n] || []).push({ gen: gi + 1, side });
    }));
    const cross = Object.entries(seen).filter(([, a]) => a.length > 1)
      .map(([n, a]) => ({ n, a: a.sort((x, y) => x.side - y.side || x.gen - y.gen), min: Math.min(...a.map((x) => x.gen)) }))
      .sort((x, y) => x.min - y.min);
    const crossSet = new Set(cross.map((c) => c.n));
    const span = [8, 4, 2, 1];
    const cells = [];
    P.g.forEach((gen, gi) => gen.forEach((h, i) => {
      const row = i * span[gi] + 1;
      const male = i % 2 === 0;
      const z = inZukan(h.n);
      const label = `${esc(h.n)}${h.c ? `<small>${esc(h.c)}</small>` : ""}`;
      const inner = z ? `<a href="${sireHref(z)}">${label}${z !== h.n ? `<i>${esc(z)}</i>` : ""}</a>` : `<span>${label}</span>`;
      cells.push(`<div class="pc g${gi + 1} ${male ? "m" : "f"}${z ? " z" : ""}${crossSet.has(h.n) ? " x" : ""}" style="grid-column:${gi + 1};grid-row:${row} / span ${span[gi]}">${inner}</div>`);
    }));
    const crossTxt = cross.length ? `<div class="pcross"><span class="k">クロス</span>${cross.map((c) => `<span class="cx"><b>${esc(c.n)}</b> ${c.a.map((x) => x.gen).join("×")}</span>`).join("")}</div>` : "";
    return `<section class="card ped"><div class="card-h"><span class="ico">表</span><h2>血統表（4代）</h2><span class="en">Pedigree</span></div>
      <div class="ped-head"><span>父・母</span><span>祖父母</span><span>曾祖父母</span><span>その親</span></div>
      <div class="pgrid">${cells.join("")}</div>
      ${crossTxt}
      <p class="note">上半分が父の血、下半分が母の血。<span class="pz">色の濃い名前</span>は図鑑に載っていて、押すとそのページへ。${cross.length ? "クロスは、同じ馬が2回以上出てくること（数字はこの馬から数えて何代前か）。" : ""}出典：netkeiba 5代血統表</p>
    </section>`;
  }

  function renderSire(name) {
    const s = SIRE[name];
    if (!s) { $view.innerHTML = `<div class="fade">${backBtn()}<p class="empty">「${esc(name)}」は図鑑にありません。</p></div>`; return; }
    const father = SIRE[s.sire];
    const tree = `
      <div class="tree">
        ${father && father.sire ? `<div class="tr"><span class="k">父の父</span><span>${nameLink(father.sire)}</span></div>` : ""}
        <div class="tr"><span class="k">父</span><span>${nameLink(s.sire)}</span></div>
        <div class="tr me"><span class="k">この馬</span><span><b>${esc(s.name)}</b></span></div>
        <div class="tr"><span class="k">子</span><span>${s.children.length ? `<span class="chips">${s.children.map((c) => `<a class="chip" href="${sireHref(c)}">${esc(c)}</a>`).join("")}</span>` : '<span class="muted small">図鑑に載っている子はいない</span>'}</span></div>
        <div class="tr dam"><span class="k"><a class="term" href="#lesson/1">母父</a></span><span>${nameLink(s.damsire)}</span></div>
      </div>`;

    const reasons = (arr) => arr.map((x) => `
      <div class="rs"><div class="rs-c">${rich(x.cond, { terms: true })}</div>${x.why ? `<div class="rs-w"><span class="tg w">なぜ</span><span>${rich(x.why, { terms: true })}</span></div>` : ""}</div>`).join("");
    const theory = `<section class="card ip"><div class="card-h"><span class="tg w big">理屈</span><h2>解釈：どんな馬か</h2><span class="en">Why</span></div>
      ${s.desc ? `<p class="desc">${rich(s.desc, { terms: true })}</p>` : ""}
      ${s.good.length ? `<h4 class="sub good">得意</h4>${reasons(s.good)}` : ""}
      ${s.bad.length ? `<h4 class="sub bad">苦手</h4>${reasons(s.bad)}` : ""}
      ${s.notes.length ? `<h4 class="sub">ほかに</h4>${s.notes.map((n) => `<p class="desc">${rich(n, { terms: true })}</p>`).join("")}` : ""}
    </section>`;

    const bandBars = (B) => Object.keys(BAND_NAME).filter((b) => B[b]).map((b) => {
        const [n, w, p, t, fu] = B[b];
        const avg = D.bandAvg[b];
        const cls = p >= avg * 1.15 ? "hi" : p <= avg * 0.85 ? "lo" : "";
        return `<div class="bband ${cls}${n < 100 ? " few" : ""}">
          <span class="bn">${BAND_NAME[b]}</span>
          <div class="btrack"><div class="bfill" style="width:${Math.min(p / 50, 1) * 100}%"></div><i class="bavg" style="left:${(avg / 50) * 100}%"></i></div>
          <span class="bv num">${p}%</span>
          <span class="bd">${n}走・勝率${w}%・単回${t}／複回${fu}</span>
        </div>`;
      }).join("");
    const courseRows = (rows) => `<div class="crows">${rows.map((r) => `
            <a class="crow${isFew(r) ? " few" : ""}" href="#course" data-course="${esc(r.k)}">
              <span class="crow-k">${esc(cname(r.k))}<span class="crow-l">${labels(r)}</span></span>
              <span class="crow-p num">${r.p}<small>%</small></span>
              <span class="crow-d">${r.n}走・平均${r.avg}%・単回${r.t}／複回${r.f}</span>
            </a>`).join("")}</div>`;
    let facts = "";
    if (s.rows) {
      const bands = bandBars(s.bands);
      // 「得」「妙」「苦」は集計のときに選んだ行。買い／消しやコース上位から来た行（買・主）も、条件に合えば足す
      const extra = (r) => r.tag === "買" || r.tag === "主";
      const pick = {
        得: (r) => r.tag === "得" || (extra(r) && isGood(r)),
        妙: (r) => r.tag === "妙" || (extra(r) && !isGood(r) && isValue(r)),
        苦: (r) => r.tag === "苦" || (extra(r) && isWeak(r)),
      };
      const sorter = { 得: (a, b) => b.p / b.avg - a.p / a.avg, 妙: (a, b) => b.f - a.f, 苦: (a, b) => a.p / a.avg - b.p / b.avg };
      const table = (tag, title, note) => {
        const rows = s.rows.filter(pick[tag]).sort(sorter[tag]).slice(0, 8);
        if (!rows.length) return "";
        return `<h4 class="sub">${title}</h4>${note ? `<p class="note" style="margin:-4px 0 6px">${note}</p>` : ""}
          ${courseRows(rows)}`;
      };
      facts = `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>事実：5年間の成績</h2><span class="en">Data</span></div>
        <h4 class="sub" style="margin-top:0">距離ごとの複勝率</h4>
        <p class="note" style="margin:-4px 0 8px">棒の縦線は、その距離帯全体の平均。<span class="hi-t">緑</span>は平均より高く、<span class="lo-t">赤</span>は低い</p>
        <div class="bbands">${bands}</div>
        ${table("得", "よく来るコース", "複勝率がコース平均より高い順（＝結果）")}
        ${table("妙", "人気のわりに来たコース", "過去の回収率が高い（＝妙味）。今日のオッズの妙味ではない")}
        ${table("苦", "来ていないコース", "")}
        <p class="note">複勝率＝3着以内に入った割合。単回・複回＝単勝・複勝の回収率（100%超で、買い続けたらプラス）。<a class="term" href="#lesson/8">レッスン8</a></p>
      </section>`;
    } else if (!s.mf) {
      facts = `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>事実</h2><span class="en">Data</span></div>
        <p class="note" style="margin:0">本人の産駒はいまほとんど走っていないので、成績は載せていない。子どもたちのページを見てほしい。</p></section>`;
    }

    // 母父に入ったとき（この馬が「母の父」にいる馬の成績）
    let mfSec = "";
    if (s.mf) {
      const mt = (tag, title, note) => {
        const sorter = { 得: (a, b) => b.p / b.avg - a.p / a.avg, 妙: (a, b) => b.f - a.f, 苦: (a, b) => a.p / a.avg - b.p / b.avg };
        const rows = s.mf.rows.filter((r) => r.tag === tag).sort(sorter[tag]);
        return rows.length ? `<h4 class="sub">${title}</h4>${note ? `<p class="note" style="margin:-4px 0 6px">${note}</p>` : ""}${courseRows(rows)}` : "";
      };
      mfSec = `<section class="card fx"><div class="card-h"><span class="tg f big">数字</span><h2>母父に入ったとき</h2><span class="en">As damsire</span></div>
        <p class="note" style="margin:0 0 8px">出馬表の「母父」の欄にこの馬がいるときの成績（5年）${s.rows ? "" : "。父としての産駒はいまほとんど走っていないので、父の成績は載せていない"}</p>
        ${s.mfNote ? `<div class="sn-l" style="margin:0 0 12px"><span class="tg w">理屈</span><span>${rich(s.mfNote, { terms: true })}</span></div>` : ""}
        <h4 class="sub" style="margin-top:0">距離ごとの複勝率</h4>
        <div class="bbands">${bandBars(s.mf.bands)}</div>
        ${mt("得", "よく来るコース", "")}
        ${mt("妙", "人気のわりに来たコース", "")}
        ${mt("苦", "来ていないコース", "")}
      </section>`;
    }

    const wet = s.wet || [];
    const up = wet.filter((w) => w.d === "up"), down = wet.filter((w) => w.d === "down");
    const wetList = (arr) => arr.map((w) => `<a class="wchip" href="#course" data-course="${esc(w.k)}">${esc(cname(w.k))} <b class="num">${esc(w.x)}</b></a>`).join("");
    const rain = (s.rain || wet.length) ? `<section class="card rain"><div class="card-h"><span class="ico">☂</span><h2>雨の日（重・不良）</h2><span class="en">Wet track</span></div>
      ${wet.length ? `<div class="sn-l" style="margin-bottom:8px"><span class="tg f">数字</span><span class="muted small">ふだんと比べた「3着以内に入る割合」の倍率</span></div>
        ${up.length ? `<div class="wrow"><span class="k up">浮上</span><div class="wchips">${wetList(up)}</div></div>` : ""}
        ${down.length ? `<div class="wrow"><span class="k down">沈む</span><div class="wchips">${wetList(down)}</div></div>` : ""}` : ""}
      ${s.rain ? `<div class="sn-l" style="margin-top:10px"><span class="tg w">理屈</span><span>${rich(s.rain, { terms: true })}</span></div>` : ""}
      <p class="note">芝の重とダートの重は逆になる。<a class="term" href="#lesson/7">レッスン7</a></p>
    </section>` : "";

    $view.innerHTML = `
      <div class="fade">
        ${backBtn()}
        <section class="shero" style="--c:${TYPE_COLOR[s.type]}">
          <div class="shero-en">${TYPE_EN[s.type]} TYPE SIRE</div>
          <h1>${esc(s.name)}</h1>
          <div class="pills">
            <a class="pill ptype" href="#lesson/2">${TYPE_NAME[s.type]}${s.typeSure ? "" : "（推定）"}</a>
            <span class="pill pbig" style="--pb:${bigLine(s).bg};--pf:${bigLine(s).fg}">${bigLine(s).name}</span>
            ${s.line !== bigLine(s).name ? `<a class="pill" href="#lesson/3">${esc(s.line)}${s.lineGuess ? "（推定）" : ""}</a>` : ""}
          </div>
          <p class="tagline">${rich(s.tagline)}</p>
          ${s.rows ? `<button class="btn cmp-go" data-cmpgo="${esc(s.name)}">ほかの馬と比べる ›</button>` : ""}
        </section>
        ${sireMapCard(s)}
        <section class="card"><div class="card-h"><span class="ico">系</span><h2>血のつながり</h2><span class="en">Family</span></div>${tree}</section>
        ${pedCard(s.name)}
        ${theory}
        ${facts}
        ${mfSec}
        ${rain}
        <p class="foot">数字：スマート出馬表 5年集計（2021.11〜2026.11）。雨：同じ集計の重・不良<br>理屈は一般的な考え方と亀谷敬正さんの公開情報をもとにした自分用の解釈。「推定」は未確認</p>
      </div>`;
  }

  // ---------- 得意コース地図（競馬場×距離帯のマス目） ----------
  const BANDS = ["芝短", "芝マ", "芝中", "芝長", "ダ短", "ダ中", "ダ長"];
  const BAND_HEAD = { 芝短: "短", 芝マ: "マ", 芝中: "中", 芝長: "長", ダ短: "短", ダ中: "中", ダ長: "長" };
  const bandOfKey = (k) => {
    const l = k.split("|")[1] || "";
    const d = +(l.match(/\d+/) || [0])[0];
    return l.startsWith("芝") ? (d <= 1400 ? "芝短" : d <= 1800 ? "芝マ" : d <= 2200 ? "芝中" : "芝長") : (d <= 1400 ? "ダ短" : d <= 1900 ? "ダ中" : "ダ長");
  };
  const heat = (x) => x == null ? "" : x >= 1.25 ? "g2" : x >= 1.08 ? "g1" : x <= 0.8 ? "r2" : x <= 0.92 ? "r1" : "n";
  function sireGrid(s, small) {
    if (!s.rows || !s.bands) return "";
    const cell = {};
    s.rows.filter((r) => r.n >= 20).forEach((r) => {
      const key = r.k.split("|")[0] + "|" + bandOfKey(r.k);
      const c = (cell[key] = cell[key] || { pn: 0, an: 0, best: null });
      c.pn += r.p * r.n; c.an += r.avg * r.n;
      if (!c.best || r.p / r.avg > c.best.p / c.best.avg) c.best = r;
    });
    const top = BANDS.map((b) => {
      const B = s.bands[b];
      const x = B && B[0] >= 100 ? B[2] / D.bandAvg[b] : null;
      return `<td class="${heat(x)}${B && B[0] < 100 ? " few" : ""}">${x ? `<span class="num">${B[2]}</span>` : ""}</td>`;
    }).join("");
    const rows = D.venues.map((v) => `<tr><th>${v.name}</th>${BANDS.map((b) => {
      const c = cell[v.name + "|" + b];
      if (!c) return "<td></td>";
      const x = c.pn / c.an;
      return `<td class="${heat(x)}"><a href="#course" data-course="${esc(c.best.k)}" aria-label="${esc(cname(c.best.k))}">${small ? "" : `<span class="num">${c.best.p}</span>`}</a></td>`;
    }).join("")}</tr>`).join("");
    return `<table class="sgrid${small ? " small" : ""}"><thead><tr><th></th><th colspan="4">芝</th><th colspan="3">ダート</th></tr>
      <tr><th></th>${BANDS.map((b) => `<th>${BAND_HEAD[b]}</th>`).join("")}</tr></thead>
      <tbody><tr class="all"><th>全体</th>${top}</tr>${rows}</tbody></table>`;
  }
  function sireMapCard(s) {
    const g = sireGrid(s);
    if (!g) return "";
    return `<section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">地</span><h2>得意コース地図</h2><span class="en">Map</span></div>
      ${g}
      <div class="sg-leg"><span><i class="g2"></i>かなり得意</span><span><i class="g1"></i>得意</span><span><i class="n"></i>ふつう</span><span><i class="r1"></i>苦手</span><span><i class="r2"></i>かなり苦手</span></div>
      <p class="note">数字は複勝率（%）で、色はその距離・コースの平均と比べたもの。「全体」の行は全国の合計（100走以上）。下の行は競馬場ごとで、目立って良い・悪いコースだけを数えているので、色のないマスは「目立った数字がない」か「走数が少ない」ところ。マスを押すとそのコースへ。短＝〜1400、マ＝1500〜1800、中＝芝2000〜2200／ダ1500〜1900、長＝それより長い。</p></section>`;
  }

  // ---------- 2頭を並べて比べる ----------
  function renderCompare() {
    const list = D.sires.filter((s) => s.rows && s.bands).sort((a, b) => "日欧米".indexOf(a.type) - "日欧米".indexOf(b.type) || a.name.localeCompare(b.name, "ja"));
    const A = SIRE[state.cmpA] && SIRE[state.cmpA].rows ? SIRE[state.cmpA] : null;
    const B = SIRE[state.cmpB] && SIRE[state.cmpB].rows ? SIRE[state.cmpB] : null;
    const sel = (k, cur) => `<select data-cmp="${k}"><option value="">選ぶ</option>${["日", "欧", "米"].map((t) => `<optgroup label="${TYPE_NAME[t]}">${list.filter((s) => s.type === t).map((s) => `<option ${cur && cur.name === s.name ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</optgroup>`).join("")}</select>`;
    const pairs = ((D.study || {}).pairs || []).filter(([a, b]) => SIRE[a] && SIRE[b]);
    const pick = `<section class="card"><div class="card-h"><span class="ico">比</span><h2>2頭を並べて比べる</h2><span class="en">Compare</span></div>
      <div class="cmp-sel">${sel("A", A)}<button class="btn" data-swap aria-label="入れ替える">⇄</button>${sel("B", B)}</div>
      ${pairs.length ? `<p class="note" style="margin:10px 0 6px">迷いやすい組み合わせ</p><div class="pills">${pairs.map(([a, b]) => `<button class="pill" data-pair="${esc(a + "|" + b)}">${esc(a)} と ${esc(b)}</button>`).join("")}</div>` : ""}</section>`;
    if (!A || !B) return pick + `<p class="empty">2頭を選ぶと、ここに並びます。種牡馬のページの「ほかの馬と比べる」からも来られます。</p>`;
    const head = (s, cls) => `<a class="cmp-h ${cls}" href="${sireHref(s.name)}" style="--c:${TYPE_COLOR[s.type]}"><b>${esc(s.name)}</b><span>${TYPE_NAME[s.type]}・${esc(s.line)}</span><span class="muted small">${rich(s.tagline)}</span></a>`;
    // 距離帯：両方100走以上で3ポイント以上の差があるところを言葉にする
    const diffs = [];
    const bands = BANDS.map((b) => {
      const a = A.bands[b], c = B.bands[b];
      if (!a && !c) return "";
      const pa = a ? a[2] : null, pc = c ? c[2] : null;
      if (a && c && a[0] >= 100 && c[0] >= 100 && Math.abs(pa - pc) >= 3) diffs.push([Math.abs(pa - pc), `${BAND_NAME[b]}は${pa > pc ? A.name : B.name}（${Math.max(pa, pc)}%）の方が上`]);
      const bar = (p, n, cls) => p == null ? `<div class="cb ${cls}"><span class="muted small">—</span></div>` : `<div class="cb ${cls}${n < 100 ? " few" : ""}"><div class="btrack"><div class="bfill" style="width:${Math.min(p / 50, 1) * 100}%"></div><i class="bavg" style="left:${(D.bandAvg[b] / 50) * 100}%"></i></div><span class="num">${p}%</span></div>`;
      return `<div class="cmp-b"><span class="bn">${BAND_NAME[b]}</span>${bar(pa, a && a[0], "a")}${bar(pc, c && c[0], "b")}</div>`;
    }).join("");
    diffs.sort((x, y) => y[0] - x[0]);
    const good = (s) => s.rows.filter((r) => r.n >= 20 && r.p > r.avg).sort((x, y) => y.p / y.avg - x.p / x.avg).slice(0, 5)
      .map((r) => `<a class="wchip" href="#course" data-course="${esc(r.k)}">${esc(cname(r.k))} <b class="num">${r.p}%</b></a>`).join("") || '<span class="muted small">—</span>';
    const wet = (s) => { const w = s.wet || []; const u = w.filter((x) => x.d === "up").length, d = w.filter((x) => x.d === "down").length; return w.length ? `浮上 ${u}・沈む ${d}` : "—"; };
    const mf = (s) => { if (!s.mf) return "—"; const b = BANDS.filter((k) => s.mf.bands[k] && s.mf.bands[k][0] >= 100).sort((x, y) => s.mf.bands[y][2] / D.bandAvg[y] - s.mf.bands[x][2] / D.bandAvg[x])[0]; return b ? `いちばん良いのは${BAND_NAME[b]}（${s.mf.bands[b][2]}%）` : "走数が少ない"; };
    return pick + `
      <section class="card cmp"><div class="cmp-heads">${head(A, "a")}${head(B, "b")}</div>
        ${diffs.length ? `<div class="cmp-sum">${diffs.slice(0, 3).map((d) => `<p>・${esc(d[1])}</p>`).join("")}</div>` : '<div class="cmp-sum"><p>距離ごとの成績は、大きな差がない（どれも3ポイント未満）。</p></div>'}
        <h4 class="sub">距離ごとの複勝率</h4>
        <div class="cmp-leg"><span class="a">${esc(A.name)}</span><span class="b">${esc(B.name)}</span></div>
        <div class="cmp-bs">${bands}</div>
        <p class="note">棒の縦線は、その距離帯全体の平均。薄い棒は100走未満で参考。</p>
        <h4 class="sub">得意コース地図</h4>
        <div class="cmp-maps"><div><p class="cmp-n a">${esc(A.name)}</p>${sireGrid(A, true)}</div><div><p class="cmp-n b">${esc(B.name)}</p>${sireGrid(B, true)}</div></div>
        <h4 class="sub">よく来るコース</h4>
        <div class="cmp-2"><div class="wchips">${good(A)}</div><div class="wchips">${good(B)}</div></div>
        <h4 class="sub">雨の日（重・不良で浮上／沈むコースの数）</h4>
        <div class="cmp-2"><p>${wet(A)}</p><p>${wet(B)}</p></div>
        <h4 class="sub">母父に入ったとき</h4>
        <div class="cmp-2"><p>${mf(A)}</p><p>${mf(B)}</p></div>
      </section>`;
  }

  // ---------- 読み物：系統の移り変わり ----------
  function renderHistory() {
    const h = (D.study || {}).history;
    if (!h) { go("#blood"); return; }
    $view.innerHTML = `
      <div class="fade">
        ${backBtn()}
        <section class="lhero"><div class="lnum">READING<span>History</span></div><h1>${esc(h.title)}</h1><p>${esc(h.lead)}</p></section>
        <section class="card"><ol class="tl">${h.items.map((x) => `
          <li><span class="tl-y num">${esc(x.y)}</span><div class="tl-b"><b>${esc(x.h)}</b><p>${esc(x.t)}</p>
            ${x.s.length ? `<div class="chips">${x.s.filter((n) => SIRE[n]).map((n) => `<a class="chip" href="${sireHref(n)}" style="--c:${TYPE_COLOR[SIRE[n].type]}">${esc(n)}</a>`).join("")}</div>` : ""}</div></li>`).join("")}</ol></section>
        <section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">!</span><h2>なぜこう移ったか</h2><span class="en">Point</span></div><p style="margin:0;font-size:14px;line-height:1.7">${esc(h.point)}</p><p class="note">${esc(h.note)}</p></section>
      </div>`;
  }

  // ---------- 読み物：血統表を読む練習 ----------
  function renderRead(name) {
    const R = (D.study || {}).reads || [];
    const i = R.findIndex((r) => r.n === name);
    if (i < 0) { go("#blood"); return; }
    const r = R[i], s = SIRE[r.n];
    const prev = R[i - 1], next = R[i + 1];
    $view.innerHTML = `
      <div class="fade">
        ${backBtn()}
        <section class="lhero"><div class="lnum num">PEDIGREE ${String(i + 1).padStart(2, "0")}<span>Reading</span></div><h1>${esc(r.n)}</h1><p>${esc(r.lead)}</p></section>
        ${pedCard(r.n)}
        <section class="card"><div class="card-h"><span class="ico">読</span><h2>順番に読む</h2><span class="en">Step by step</span></div>
          <ol class="rsteps">${r.steps.map((x) => `<li><span class="tg w">${esc(x.k)}</span><p>${rich(x.t, { terms: true })}</p></li>`).join("")}</ol>
          ${s ? `<p class="note"><a class="term" href="${sireHref(s.name)}">${esc(s.name)}の図鑑ページへ</a>（父になってからの成績）</p>` : ""}</section>
        <nav class="lnav">
          ${prev ? `<a href="#read/${esc(prev.n)}" class="lprev"><span>‹ 前</span>${esc(prev.n)}</a>` : "<span></span>"}
          ${next ? `<a href="#read/${esc(next.n)}" class="lnext"><span>次 ›</span>${esc(next.n)}</a>` : "<span></span>"}
        </nav>
      </div>`;
  }

  // ---------- lesson page ----------
  function renderLesson(n) {
    const l = D.lessons.find((x) => x.n === n);
    if (!l) { go("#blood"); return; }
    const body = l.blocks.map((b) => {
      if (b.t === "h") return `<h3 class="lh">${esc(b.text)}</h3>`;
      if (b.t === "p") return `<p>${rich(b.text)}</p>`;
      if (b.t === "ul") return `<ul class="lul">${b.items.map((i) => `<li class="${i.sub ? "sub" : ""}">${rich(i.text)}</li>`).join("")}</ul>`;
      return "";
    }).join("");
    const ex = l.blocks.filter((b) => b.t === "ex").map((b) => `
      <div class="ex">
        <a class="ex-k" href="#course" data-course="${esc(b.k)}">${esc(cname(b.k))}<span class="chev">›</span></a>
        <span class="ex-t">${rich(b.text)}</span>
      </div>`).join("");
    const prev = D.lessons.find((x) => x.n === n - 1), next = D.lessons.find((x) => x.n === n + 1);
    $view.innerHTML = `
      <div class="fade">
        ${backBtn()}
        <section class="lhero">
          <div class="lnum num">LESSON ${String(n).padStart(2, "0")}<span>${esc(l.en)}</span></div>
          <h1>${esc(l.title)}</h1>
          <p>${esc(l.summary)}</p>
        </section>
        <article class="card lbody">${body}</article>
        ${ex ? `<section class="card"><div class="card-h"><span class="ico" style="background:var(--accent-soft);color:var(--accent)">例</span><h2>実際のコースで見る</h2><span class="en">Examples</span></div>
          <div class="exs">${ex}</div><p class="note">数字はスマート出馬表の5年集計。タップでそのコースの画面へ。</p></section>` : ""}
        <nav class="lnav">
          ${prev ? `<a href="#lesson/${prev.n}" class="lprev"><span>‹ ${String(prev.n).padStart(2, "0")}</span>${esc(prev.title)}</a>` : "<span></span>"}
          ${next ? `<a href="#lesson/${next.n}" class="lnext"><span>${String(next.n).padStart(2, "0")} ›</span>${esc(next.title)}</a>` : "<span></span>"}
        </nav>
      </div>`;
  }

  const backBtn = () => "";  // 戻るボタンは上の帯に移した

  // ---------- skins ----------
  const SKINS = [
    { id: "midnight", name: "Midnight" },
    { id: "daylight", name: "Daylight" },
    { id: "paddock", name: "Paddock" },
  ];
  function applySkin() {
    const s = SKINS.find((x) => x.id === state.skin) || SKINS[0];
    document.documentElement.dataset.skin = s.id;
    const b = document.getElementById("skin");
    if (b) b.querySelector("span").textContent = s.name;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#0b0f0d";
  }
  const skinBtn = document.getElementById("skin");
  if (skinBtn) skinBtn.onclick = () => {
    const i = SKINS.findIndex((x) => x.id === state.skin);
    state.skin = SKINS[(i + 1) % SKINS.length].id; save(); applySkin();
  };
  applySkin();

  // ---------- routing（#course / #blood / #sire/名前 / #lesson/番号） ----------
  // iPhoneのホーム画面版には戻るボタンがないので、画面の中に「戻る」を置く。
  const scrollMem = {};
  let depth = 0;
  const curHash = () => { try { return decodeURIComponent(location.hash || "#course"); } catch { return location.hash; } };
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function go(hash, keep) {
    if (hash === curHash()) { render(); return; }
    scrollMem[curHash()] = window.scrollY;
    if (!keep) delete scrollMem[hash];
    depth++;
    location.hash = hash;
  }
  function back() {
    if (depth > 0) { depth--; history.back(); }
    else go(/^#sire|^#lesson|^#history|^#read/.test(curHash()) ? "#blood" : /^#jockey\//.test(curHash()) ? "#jockeys" : /^#trainer\//.test(curHash()) ? "#trainers" : "#course");
  }

  function render() {
    const h = curHash().slice(1);
    const [r, arg] = [h.split("/")[0], h.slice(h.indexOf("/") + 1)];
    const tab = r === "jockeys" || r === "jockey" ? "jockeys" : r === "trainers" || r === "trainer" ? "trainers" : r === "course" || !r ? "course" : "blood";
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.tab === tab));
    // 図鑑・レッスン・騎手・厩舎のページでは、上の帯に「戻る」を出す
    document.querySelector(".topbar")?.classList.toggle("sub", r === "sire" || r === "lesson" || r === "history" || r === "read" || r === "jockey" || r === "trainer");
    if (r === "sire") renderSire(arg);
    else if (r === "history") renderHistory();
    else if (r === "read") renderRead(arg);
    else if (r === "lesson") renderLesson(+arg);
    else if (r === "blood") renderBlood();
    else if (r === "jockeys") renderJockeys();
    else if (r === "jockey") renderJockey(arg);
    else if (r === "trainers") renderTrainers();
    else if (r === "trainer") renderTrainer(arg);
    else renderCourse();
    state.route = h || "course"; save();
    restoreScroll(scrollMem[curHash()] || 0);
  }
  // 画像の読み込み前はページが短く、目的の位置まで下がれないことがある。届くまで少しの間やり直す
  let restoreTimer = 0;
  function restoreScroll(y) {
    clearInterval(restoreTimer);
    window.scrollTo({ top: y });
    if (!y) return;
    const t0 = Date.now();
    restoreTimer = setInterval(() => {
      if (Math.abs(window.scrollY - y) < 2 || Date.now() - t0 > 1500) { clearInterval(restoreTimer); return; }
      window.scrollTo({ top: y });
    }, 50);
    // 指で動かしたらやり直しをやめる
    const stop = () => { clearInterval(restoreTimer); window.removeEventListener("touchstart", stop); window.removeEventListener("wheel", stop); };
    window.addEventListener("touchstart", stop, { passive: true }); window.addEventListener("wheel", stop, { passive: true });
  }
  const renderBlood = renderBloodHome;

  window.addEventListener("hashchange", render);
  // リンクのタップをまとめて受ける（コースへのリンクは、選んでいるコースを切り替えてから移る）
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-back]");
    if (b) { e.preventDefault(); back(); return; }
    const cg = e.target.closest("[data-cmpgo]");
    if (cg) {
      const n = cg.dataset.cmpgo;
      if (state.cmpA !== n) { state.cmpB = state.cmpA && state.cmpA !== n ? state.cmpA : state.cmpB === n ? "" : state.cmpB; state.cmpA = n; }
      state.btab = "compare"; save(); go("#blood"); return;
    }
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const ck = a.dataset.course;
    if (ck) {
      const [v, l] = ck.split("|");
      state.venue = v; state.label = l; state.surface = l.startsWith("芝") ? "芝" : "ダート"; save();
    }
    go(a.getAttribute("href"));
  });
  // 一番上へ「シュッ」と戻す（0.35秒、最後にゆっくり止まる）。途中で指が触れたら止める
  function swooshTop() {
    const y0 = window.scrollY; if (y0 < 2) return;
    const t0 = performance.now(), dur = 350;
    let stopped = false;
    const stop = () => { stopped = true; };
    window.addEventListener("touchstart", stop, { passive: true, once: true });
    const step = (now) => {
      if (stopped) return;
      const k = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, y0 * Math.pow(1 - k, 3));
      if (k < 1) requestAnimationFrame(step); else window.removeEventListener("touchstart", stop);
    };
    requestAnimationFrame(step);
  }
  // 下のタブ：別のタブへは前に見ていた位置で開く。いま開いているタブの一覧をもう一度押すと一番上へ
  document.querySelectorAll(".tab").forEach((t) => t.onclick = () => {
    depth = 0;
    const to = "#" + t.dataset.tab;
    if (curHash() === to) { scrollMem[to] = 0; clearInterval(restoreTimer); swooshTop(); return; }
    go(to, true);
  });

  if (!location.hash && state.route) history.replaceState(null, "", "#" + state.route);
  render();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !window.TURFNOTE_NO_SW) {
    // 新しい版が公開されたら、上に「アップデートがあります」を出す。開いたとき・アプリに戻ってきたときに確かめる
    let hadCtrl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadCtrl) showUpdate(); hadCtrl = true; });
    navigator.serviceWorker.register("sw.js").then((reg) => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
      setInterval(check, 30 * 60 * 1000);
    }).catch(() => {});
  }
  function showUpdate() {
    if (document.querySelector(".updbar")) return;
    const bar = document.createElement("div");
    bar.className = "updbar";
    bar.innerHTML = `<span>アップデートがあります</span><button>更新する</button>`;
    bar.querySelector("button").onclick = () => location.reload();
    document.body.appendChild(bar);
  }
})();
