/* 지도에서 학교 찾기 (카카오맵) */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const LEVEL_NAME = { "초": "초등학교", "중": "중학교", "고": "고등학교", "특": "특수학교", "각": "각종학교" };
  const LEVEL_ORDER = ["초", "중", "고", "특", "각"];
  const DARK_TEXT = new Set(["특"]);            // 노란 배경 위 글자는 검정
  const SEJONG = { lat: 36.4800, lng: 127.2890 };  // 세종시청 부근
  const MAP_LEVEL = 7;                             // 카카오맵 레벨 7 = 축척 막대 1km
  const GEO_KEY = "geo:v1";

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (n) => (n == null ? "-" : Number(n).toLocaleString("ko-KR"));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const lvBadge = (lv, cls = "lv") => `<span class="${cls}${DARK_TEXT.has(lv) ? " dark-text" : ""}" style="--c:var(--lv-${lv})">${lv}</span>`;
  const dashUrl = (s) => `index.html?school=${encodeURIComponent(s.id)}`;

  const state = { schools: [], level: "", kw: "", map: null, card: null, pins: {}, active: null, pinned: false, hideT: 0 };

  /* ---------- 테마 ---------- */
  function isDark() {
    const r = document.documentElement;
    return r.dataset.theme ? r.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function updateThemeBtn() { $("#themeIcon").textContent = isDark() ? "☀️" : "🌙"; $("#themeLabel").textContent = isDark() ? "라이트 모드" : "다크 모드"; }
  $("#themeBtn").addEventListener("click", () => {
    document.documentElement.dataset.theme = isDark() ? "light" : "dark";
    store.set("theme", document.documentElement.dataset.theme); updateThemeBtn();
  });
  updateThemeBtn();

  /* ---------- 목록·필터 ---------- */
  const visible = (s) => (!state.level || s.level === state.level) &&
    (!state.kw || (s.name + s.dong + s.address + (s.kind || "")).replace(/\s+/g, "").includes(state.kw));

  function renderList() {
    const list = state.schools.filter(visible);
    $("#sideCount").textContent = `${list.length}곳` + (state.map ? ` · 지도에 표시 ${list.filter((s) => s.lat).length}곳` : "");
    $("#schoolList").innerHTML = list.map((s) => `<li><button type="button" data-id="${s.id}">
        ${lvBadge(s.level)}<span><span class="nm">${esc(s.name)}</span><span class="ad">${esc(s.address)}</span></span>
        ${state.map && !s.lat ? `<span class="nopos">위치 없음</span>` : ""}</button></li>`).join("");
    document.querySelectorAll("#levelSeg button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.lv === state.level)));
    if (state.map) {
      for (const s of state.schools) state.pins[s.id]?.setMap(visible(s) ? state.map : null);
      if (state.active && !visible(state.active)) hideCard(true);
    }
  }

  $("#schoolList").addEventListener("mouseover", (e) => {
    const b = e.target.closest("button[data-id]"); if (!b || !state.map) return;
    const s = byId(b.dataset.id); if (s?.lat && !(state.pinned && state.active === s)) showCard(s, false);
  });
  $("#schoolList").addEventListener("mouseleave", () => { if (!state.pinned) scheduleHide(); });
  $("#schoolList").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-id]"); if (!b) return;
    const s = byId(b.dataset.id);
    if (!state.map || !s.lat) { location.href = dashUrl(s); return; }   // 지도/좌표가 없으면 바로 대시보드로
    state.map.panTo(new kakao.maps.LatLng(s.lat, s.lng));
    if (state.map.getLevel() > MAP_LEVEL) state.map.setLevel(MAP_LEVEL);
    showCard(s, true);
    if (window.innerWidth <= 860) $("#map").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.querySelectorAll("#levelSeg button").forEach((b) => b.addEventListener("click", () => {
    state.level = b.dataset.lv; store.set("level", state.level); renderList(); fitVisible();
  }));
  $("#search").addEventListener("input", (e) => { state.kw = e.target.value.replace(/\s+/g, ""); renderList(); });

  const byId = (id) => state.schools.find((s) => s.id === id);

  /* ---------- 정보 카드 ---------- */
  const srcTag = (src, yr) => src === "NEIS" ? `<span class="st neis">NEIS</span>`
    : src === "schoolinfo" ? `<span class="st neis" title="학교알리미 정보공시">학교알리미${yr ? ` ${yr}` : ""}</span>`
    : src === "school" ? `<span class="st neis">학교 자료</span>` : `<span class="st virtual">가상</span>`;
  const shortName = (n) => n.replace(/초등학교$/, "초").replace(/중학교$/, "중").replace(/고등학교$/, "고");

  function cardHtml(s) {
    const real = s.statsSource && s.statsSource !== "virtual";   // 가상 추정값은 지도에 표시하지 않음
    const rows = [
      ["주소", esc(s.address)],
      ["전화번호", s.tel ? esc(s.tel) : "-"],
      ["학급수", s.classes ? `${fmt(s.classes)}학급 ${srcTag("NEIS")}` : "-"],
      ["학생수", real && s.students ? `${fmt(s.students)}명 ${srcTag(s.statsSource, s.statsYear)}` : "-"],
      ["교직원수", real && s.staff ? `${fmt(s.staff)}명${s.teachers != null ? ` <span class="sub">(교원 ${fmt(s.teachers)}·직원 ${fmt(s.staffs || 0)})</span>` : ""} ${srcTag(s.statsSource, s.statsYear)}` : "-"],
      ["급식인원", s.avgServed ? `하루 평균 ${fmt(s.avgServed)}명 ${srcTag("NEIS")}` : "-"],
      ["급식일수", s.mealDays ? `${fmt(s.mealDays)}일 (학년도)` : "-"],
      ["구분", [s.found, s.coedu].filter(Boolean).map(esc).join(" · ") || "-"],
    ].filter(Boolean);
    return `<div class="info-card" style="--c:var(--lv-${s.level})">
      <button type="button" class="close" aria-label="닫기">×</button>
      <div class="ic-top"><span class="kind${DARK_TEXT.has(s.level) ? " dark-text" : ""}">${esc(s.kind || LEVEL_NAME[s.level])}</span></div>
      <h3>${esc(s.name)}</h3>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      <div class="ic-actions">
        <a class="btn primary" href="${dashUrl(s)}">정보 보기 →</a>
        ${s.homepage ? `<a class="btn outline" href="${esc(/^https?:/i.test(s.homepage) ? s.homepage : "http://" + s.homepage)}" target="_blank" rel="noopener">홈페이지</a>` : ""}
      </div></div>`;
  }

  function showCard(s, pinned) {
    clearTimeout(state.hideT);
    if (state.active) state.pins[state.active.id]?.getContent().classList.remove("on");
    state.active = s; state.pinned = pinned;
    state.pins[s.id]?.getContent().classList.add("on");
    // 카드와 핀 사이 여백(.ic-wrap)은 마우스를 통과시켜 아래 핀을 계속 누를 수 있게 함
    const wrap = document.createElement("div");
    wrap.className = "ic-wrap";
    wrap.innerHTML = cardHtml(s);
    const card = wrap.firstElementChild;
    card.addEventListener("mouseenter", () => clearTimeout(state.hideT));
    card.addEventListener("mouseleave", () => { if (!state.pinned) scheduleHide(); });
    card.querySelector(".close").addEventListener("click", () => hideCard(true));
    ["mousedown", "touchstart", "dblclick", "wheel"].forEach((ev) => card.addEventListener(ev, (e) => e.stopPropagation()));
    // 지도 가장자리에서 카드가 잘리지 않도록 위/아래·좌우 위치 조정
    const ll = new kakao.maps.LatLng(s.lat, s.lng);
    let xA = 0.5, below = false;
    const proj = state.map.getProjection?.();
    if (proj) {
      const pt = proj.containerPointFromCoords(ll), W = $("#map").clientWidth, CW = 280;
      below = pt.y < 330;
      if (pt.x < CW / 2 + 12) xA = Math.max(0.08, (pt.x - 12) / CW);
      else if (pt.x > W - CW / 2 - 12) xA = Math.min(0.92, 1 - (W - pt.x - 12) / CW);
    }
    wrap.classList.toggle("below", below);
    wrap.style.setProperty("--ax", `${xA * 100}%`);
    state.card?.setMap(null);
    state.card = new kakao.maps.CustomOverlay({ content: wrap, position: ll, xAnchor: xA, yAnchor: below ? 0 : 1, clickable: true, zIndex: 10 });
    state.card.setMap(state.map);
    if (wrap.parentElement) wrap.parentElement.style.pointerEvents = "none";
    document.querySelectorAll("#schoolList button.on").forEach((b) => b.classList.remove("on"));
    document.querySelector(`#schoolList button[data-id="${s.id}"]`)?.classList.add("on");
  }
  function scheduleHide() { clearTimeout(state.hideT); state.hideT = setTimeout(() => hideCard(false), 250); }
  function hideCard(force) {
    if (state.pinned && !force) return;
    if (state.active) state.pins[state.active.id]?.getContent().classList.remove("on");
    document.querySelectorAll("#schoolList button.on").forEach((b) => b.classList.remove("on"));
    state.card?.setMap(null); state.active = null; state.pinned = false;
  }

  /* ---------- 지도 ---------- */
  function notice(html) { const n = $("#mapNotice"); n.hidden = false; n.innerHTML = `<div class="box">${html}</div>`; }

  function loadKakao(key) {
    return new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services&autoload=false`;
      sc.onload = () => (window.kakao?.maps ? kakao.maps.load(resolve) : reject(new Error("SDK 초기화 실패")));
      sc.onerror = () => reject(new Error("SDK를 불러오지 못했습니다"));
      document.head.append(sc);
    });
  }

  async function geocodeMissing() {
    let cache = {};
    try { cache = JSON.parse(store.get(GEO_KEY) || "{}"); } catch (e) {}
    const todo = [];
    for (const s of state.schools) {
      if (s.lat) continue;
      const c = cache[s.id];
      if (c && c.address === s.address) { s.lat = c.lat; s.lng = c.lng; } else if (s.address) todo.push(s);
    }
    if (!todo.length) return;
    const geocoder = new kakao.maps.services.Geocoder();
    const one = (s) => new Promise((res) => geocoder.addressSearch(s.address, (r, status) => {
      if (status === kakao.maps.services.Status.OK && r[0]) {
        s.lat = +(+r[0].y).toFixed(6); s.lng = +(+r[0].x).toFixed(6);
        cache[s.id] = { address: s.address, lat: s.lat, lng: s.lng };
      }
      res();
    }));
    for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map(one));
    store.set(GEO_KEY, JSON.stringify(cache));
  }

  function makePins() {
    for (const s of state.schools) {
      if (!s.lat) continue;
      const el = document.createElement("div");
      el.className = "pin";
      el.innerHTML = lvBadge(s.level) + `<span class="pin-name">${esc(shortName(s.name))}</span>`;
      el.title = s.name;
      el.setAttribute("role", "button"); el.setAttribute("aria-label", `${s.name} 정보`);
      el.addEventListener("mouseenter", () => { state.pins[s.id].setZIndex?.(6); if (!(state.pinned && state.active === s)) showCard(s, false); });
      el.addEventListener("mouseleave", () => { state.pins[s.id].setZIndex?.(3); if (!state.pinned) scheduleHide(); });
      el.addEventListener("click", (e) => { e.stopPropagation(); showCard(s, true); });
      state.pins[s.id] = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(s.lat, s.lng), content: el, yAnchor: 1, clickable: true, zIndex: 3 });
    }
  }

  function fitVisible() {
    if (!state.map) return;
    const pts = state.schools.filter((s) => visible(s) && s.lat);
    if (!pts.length) return;
    state.map.relayout();   // 지도 영역 크기를 먼저 확정
    // 학교 1곳이면 1km 축척으로 그 학교 중심
    if (pts.length === 1) { state.map.setLevel(MAP_LEVEL); state.map.setCenter(new kakao.maps.LatLng(pts[0].lat, pts[0].lng)); return; }
    const lls = pts.map((s) => new kakao.maps.LatLng(s.lat, s.lng));
    const b = new kakao.maps.LatLngBounds();
    lls.forEach((ll) => b.extend(ll));
    // 위: 핀 높이·카드, 오른쪽: 학교명 이름표 공간
    state.map.setBounds(b, 60, 110, 40, 40);
    // 실제로 모든 학교가 화면 안에 들어왔는지 확인하고, 아니면 한 단계씩 축소 (최대 3단계)
    const check = (tries) => {
      const view = state.map.getBounds?.();
      if (!view || !view.contain) return;
      const out = lls.some((ll) => !view.contain(ll));
      if (out && tries > 0) { state.map.setLevel(state.map.getLevel() + 1); state.map.setCenter(b.getCenter ? b.getCenter() : lls[0]); setTimeout(() => check(tries - 1), 250); }
    };
    setTimeout(() => check(3), 250);
  }

  async function initMap() {
    const key = (window.APP_CONFIG || {}).kakaoJsKey;
    if (!key) {
      notice(`<h2>카카오맵 키가 아직 설정되지 않았습니다</h2>
        <code>js/config.js</code> 의 <code>kakaoJsKey</code>에 카카오 디벨로퍼스의 <b>JavaScript 키</b>를 넣으면 지도가 표시됩니다.<br>
        학교 목록에서 학교를 누르면 바로 급식 대시보드로 이동합니다.`);
      return;
    }
    try { await loadKakao(key); } catch (e) {
      notice(`<h2>카카오맵을 불러오지 못했습니다</h2>
        카카오 디벨로퍼스에서 <b>JavaScript 키</b>가 맞는지, <b>[플랫폼 → Web]</b>에 이 사이트 주소(<code>${esc(location.origin)}</code>)가 등록되어 있는지,
        <b>카카오맵</b> 사용 설정이 켜져 있는지 확인해 주세요.<br><small>${esc(e.message)}</small>`);
      return;
    }
    state.map = new kakao.maps.Map($("#map"), { center: new kakao.maps.LatLng(SEJONG.lat, SEJONG.lng), level: MAP_LEVEL });
    state.map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
    $("#fitAll").hidden = false;
    $("#fitAll").addEventListener("click", () => { hideCard(true); fitVisible(); });
    kakao.maps.event.addListener(state.map, "click", () => hideCard(true));
    await geocodeMissing();
    makePins();
    renderList();
    fitVisible();
    window.addEventListener("resize", () => state.map.relayout());
  }

  /* ---------- 시작 ---------- */
  (async () => {
    const idx = await (await fetch("data/schools.json", { cache: "no-cache" })).json();
    state.schools = idx.schools;
    const qLv = new URLSearchParams(location.search).get("level");
    state.level = qLv != null ? qLv : (store.get("level") || "");
    if (!LEVEL_ORDER.includes(state.level)) state.level = "";
    $("#legend").innerHTML = LEVEL_ORDER.filter((lv) => state.schools.some((s) => s.level === lv))
      .map((lv) => `<span>${lvBadge(lv)}${LEVEL_NAME[lv]}</span>`).join("");
    renderList();
    await initMap();
  })().catch((e) => notice(`<h2>학교 목록을 불러오지 못했습니다</h2>${esc(e.message)}`));
})();
