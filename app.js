/* ================= helpers ================= */
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
    const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pad = n => String(n).padStart(2, '0');
    const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
    const fmtDate = k => parseKey(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const mondayOf = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
    const refreshIcons = () => { try { lucide.createIcons() } catch (e) { } };

    /* ================= storage ================= */
    const DB_KEY = 'aurum.v1';
    const freshDB = () => ({ xp: 0, tasks: { date: dkey(), items: [] }, habits: [], projects: [], challenges: [], links: [], contacts: [], accounts: [] });
    let db = freshDB();
    function save(skipCloud = false) {
      try { localStorage.setItem(DB_KEY, JSON.stringify(db)) } catch (e) { }
      if (!skipCloud && window.AurumCloud && window.AurumCloud.getUser()) {
        window.AurumCloud.scheduleSync(db);
      }
    }
    function load() {
      try { const r = localStorage.getItem(DB_KEY); if (r) db = Object.assign(freshDB(), JSON.parse(r)) } catch (e) { }
      if (db.tasks.date !== dkey()) { db.tasks.items.forEach(t => { t.done = false; t.xpGiven = false }); db.tasks.date = dkey(); save(); }
    }

    /* ================= XP / levels ================= */
    const RANKS = ['Novice', 'Apprentice', 'Adept', 'Artisan', 'Specialist', 'Expert', 'Master', 'Grandmaster', 'Luminary', 'Sovereign'];
    function levelInfo(xp) {
      let L = 1; while (xp >= 50 * L * (L + 1)) L++;
      const base = 50 * (L - 1) * L, next = 50 * L * (L + 1);
      return { level: L, rank: RANKS[Math.min(L - 1, RANKS.length - 1)], base, next, pct: (xp - base) / (next - base) };
    }
    function ring(pct, size, stroke, inner = '', color = '#d4af37') {
      const r = (size - stroke) / 2, c = 2 * Math.PI * r, cx = size / 2;
      return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="#292315" stroke-width="${stroke}"/>
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.min(Math.max(pct, 0), 1))).toFixed(1)}"
      transform="rotate(-90 ${cx} ${cx})" style="transition:stroke-dashoffset .8s cubic-bezier(.22,1,.36,1)"/>
    ${inner}</svg>`;
    }
    function renderXP() {
      const li = levelInfo(db.xp);
      $('#levelRing').innerHTML = ring(li.pct, 54, 4,
        `<text x="27" y="32" text-anchor="middle" class="ring-big" font-size="17">${li.level}</text>
     <text x="27" y="44" text-anchor="middle" class="ring-cap" font-size="5.5">LEVEL</text>`);
      $('#levelRank').textContent = li.rank;
      $('#levelXp').textContent = db.xp.toLocaleString() + ' XP';
      $('#levelFill').style.width = (li.pct * 100) + '%';
    }
    function gainXP(n) {
      const before = levelInfo(db.xp).level;
      db.xp += n; save(); renderXP();
      const after = levelInfo(db.xp);
      if (after.level > before) { toast(`Level up â€” ${after.rank}`, { icon: 'crown', xp: 'LV ' + after.level }); celebrate(1.5); }
    }
    function award(n, msg, icon = 'sparkles') { toast(msg, { icon, xp: '+' + n }); gainXP(n); }

    /* ================= toasts / confetti ================= */
    function toast(msg, { icon = 'sparkles', xp } = {}) {
      const el = document.createElement('div'); el.className = 'toast';
      el.innerHTML = `<i data-lucide="${icon}"></i><span>${esc(msg)}</span>${xp ? `<b class="xp">${esc(xp)}</b>` : ''}`;
      $('#toasts').appendChild(el); refreshIcons();
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320) }, 3000);
    }
    let fxRunning = false, fxParts = [];
    function celebrate(mult = 1) {
      const cv = $('#fx'), ctx = cv.getContext('2d');
      cv.width = innerWidth; cv.height = innerHeight;
      const colors = ['#d4af37', '#f0d98c', '#b4891f', '#ede6d6', '#8a6d2a'];
      const N = Math.round(90 * mult);
      for (let i = 0; i < N; i++)fxParts.push({
        x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .45,
        vx: (Math.random() - .5) * 1.6, vy: 2 + Math.random() * 3.2,
        s: 4 + Math.random() * 6, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .22,
        c: colors[i % colors.length], sh: i % 3, o: 1
      });
      if (fxRunning) return; fxRunning = true;
      (function step() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        fxParts = fxParts.filter(p => p.y < cv.height + 30 && p.o > 0);
        if (!fxParts.length) { fxRunning = false; return; }
        for (const p of fxParts) {
          p.x += p.vx; p.y += p.vy; p.vy += .03; p.r += p.vr;
          if (p.y > cv.height * .7) p.o -= .016;
          ctx.save(); ctx.globalAlpha = Math.max(p.o, 0); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
          if (p.sh === 0) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
          else if (p.sh === 1) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.4, 0, 7); ctx.fill(); }
          else { ctx.beginPath(); ctx.moveTo(0, -p.s / 2); ctx.lineTo(p.s / 2, 0); ctx.lineTo(0, p.s / 2); ctx.lineTo(-p.s / 2, 0); ctx.closePath(); ctx.fill(); }
          ctx.restore();
        }
        requestAnimationFrame(step);
      })();
    }

    /* ================= modal system ================= */
    function openModal({ title, sub = '', body, submitText = 'Save', onSubmit, danger = false }) {
      $('#modalRoot').innerHTML = `<div class="modal-back" data-action="modal-close">
    <div class="modal deco-card">
      <div class="modal-head">
        <div><div class="overline">${esc(sub)}</div><h3>${esc(title)}</h3></div>
        <button class="icon-btn" type="button" data-action="modal-close"><i data-lucide="x"></i></button>
      </div>
      <form id="modalForm">${body}
        <div class="modal-foot">
          <button type="button" class="btn-ghost" data-action="modal-close">Cancel</button>
          <button type="submit" class="${danger ? 'btn-danger' : 'btn-gold'}">${esc(submitText)}</button>
        </div>
      </form>
    </div></div>`;
      $('#modalForm').addEventListener('submit', e => {
        e.preventDefault();
        onSubmit(Object.fromEntries(new FormData(e.target).entries()));
      });
      refreshIcons();
    }
    function closeModal() { $('#modalRoot').innerHTML = ''; }
    function confirmModal(msg, onYes) {
      openModal({
        title: 'Please confirm', sub: 'This action cannot be undone',
        body: `<p class="confirm-msg">${esc(msg)}</p>`, submitText: 'Delete', danger: true,
        onSubmit: () => { closeModal(); onYes(); }
      });
    }

    /* form field builders */
    const F = {
      text: (n, l, req = false, v = '', ph = '', type = 'text') => `<label class="field"><span>${l}${req ? ' *' : ''}</span><input type="${type}" name="${n}" value="${esc(v)}" placeholder="${esc(ph)}" ${req ? 'required' : ''} autocomplete="off"></label>`,
      area: (n, l, v = '', ph = '') => `<label class="field"><span>${l}</span><textarea name="${n}" rows="2" placeholder="${esc(ph)}">${esc(v)}</textarea></label>`,
      date: (n, l, v = '') => `<label class="field"><span>${l}</span><input type="date" name="${n}" value="${esc(v)}"></label>`,
    };
    const imgSrc = (seed, w = 280, h = 160) => `https://picsum.photos/seed/${seed}/${w}/${h}.jpg`;
    const newSeed = () => uid();
    const imgPick = seed => `<div class="field"><span>Cover image</span>
  <div class="img-pick"><img id="seedImg" src="${imgSrc(seed)}" alt="Cover preview">
  <input type="hidden" name="seed" value="${seed}">
  <button type="button" class="btn-ghost sm" data-action="shuffle-seed"><i data-lucide="shuffle"></i>Shuffle</button></div></div>`;
    const ORN = `<svg class="orn" width="120" height="60" viewBox="0 0 120 60">
  <line x1="0" y1="30" x2="36" y2="30" stroke="#8a6d2a" stroke-width="1"/>
  <line x1="84" y1="30" x2="120" y2="30" stroke="#8a6d2a" stroke-width="1"/>
  <rect x="45" y="15" width="30" height="30" fill="none" stroke="#d4af37" stroke-width="1.2" transform="rotate(45 60 30)"/>
  <rect x="52" y="22" width="16" height="16" fill="none" stroke="#8a6d2a" stroke-width="1" transform="rotate(45 60 30)"/>
  <circle cx="60" cy="30" r="2.5" fill="#d4af37"/></svg>`;
    const emptyBlock = (t, s) => `<div class="empty">${ORN}<p class="e-title">${esc(t)}</p><p class="e-sub">${esc(s)}</p></div>`;
    const miniEmpty = s => `<div class="mini-empty">${esc(s)}</div>`;

    /* ================= constants ================= */
    const PAGES = {
      today: { title: 'Today', over: 'Chapter I â€” The Daily Route' },
      habits: { title: 'Habits', over: 'Chapter II â€” The Monthly Practice' },
      ventures: { title: 'Ventures', over: 'Chapter III â€” Projects & Challenges' },
      library: { title: 'Library', over: 'Chapter IV â€” The Link Archive' },
      vault: { title: 'Vault', over: 'Chapter V â€” Contacts & Accounts' },
    };
    const PRI = {
      low: { label: 'Low', c: '#98a08a' }, medium: { label: 'Medium', c: '#d4af37' },
      high: { label: 'High', c: '#e08b3a' }, critical: { label: 'Critical', c: '#d0604f' }
    };
    const CATS = ['Video', 'Website', 'Learning', 'Tools', 'Other'];
    const QUOTES = [
      ["The secret of getting ahead is getting started.", "Mark Twain"],
      ["It is not that we have a short time to live, but that we waste much of it.", "Seneca"],
      ["Well done is better than well said.", "Benjamin Franklin"],
      ["You do not rise to the level of your goals; you fall to the level of your systems.", "James Clear"],
      ["Simplicity is the ultimate sophistication.", "Leonardo da Vinci"],
      ["What gets measured gets managed.", "Peter Drucker"],
      ["Discipline is choosing between what you want now and what you want most.", "Abraham Lincoln"],
      ["Small deeds done are better than great deeds planned.", "Peter Marshall"],
      ["The best way to predict the future is to create it.", "Peter Drucker"],
      ["Lost time is never found again.", "Benjamin Franklin"],
      ["Energy and persistence conquer all things.", "Benjamin Franklin"],
      ["Do the hard jobs first. The easy jobs will take care of themselves.", "Dale Carnegie"],
      ["Action is the foundational key to all success.", "Pablo Picasso"],
      ["Motivation gets you going; habit keeps you growing.", "John C. Maxwell"],
      ["A year from now you may wish you had started today.", "Karen Lamb"],
      ["The way to get started is to quit talking and begin doing.", "Walt Disney"],
      ["Focus is a matter of deciding what things you are not going to do.", "John Carmack"],
      ["Order and simplification are the first steps toward the mastery of any subject.", "Thomas Mann"],
      ["Perfection is achieved when there is nothing left to take away.", "Antoine de Saint-Exupأ©ry"],
      ["Either you run the day, or the day runs you.", "Jim Rohn"],
    ];

    /* ================= view state ================= */
    let currentPage = 'today';
    let ventureTab = 'projects';
    let libView = { q: '', cat: 'all', hideVisited: false };
    let vaultQ = '';
    let revealed = new Set();
    const now0 = new Date();
    let habitsMonth = { y: now0.getFullYear(), m: now0.getMonth() };

    /* ================= router ================= */
    function go(page) {
      currentPage = page;
      $$('.nav-item, .mnav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
      $$('.page').forEach(p => p.classList.toggle('active', p.dataset.page === page));
      $('#pageTitle').textContent = PAGES[page].title;
      $('#pageOver').textContent = PAGES[page].over;
      renderPage(page);
    }
    function renderPage(p) {
      ({ today: renderToday, habits: renderHabits, ventures: renderVentures, library: renderLibrary, vault: renderVault })[p]();
      refreshIcons();
    }

    /* ================= TODAY ================= */
    const ROUTE_D = 'M 24 118 C 110 28, 205 168, 318 96 C 420 32, 505 30, 590 84 C 680 142, 745 44, 838 66 C 905 82, 945 132, 976 58';
    function renderToday() {
      const items = db.tasks.items;
      const done = items.filter(i => i.done).length;
      const pct = items.length ? done / items.length : 0;
      $('#todayRing').innerHTML = ring(pct, 118, 9,
        `<text x="59" y="68" text-anchor="middle" class="ring-big" font-size="27">${Math.round(pct * 100)}%</text>
     <text x="59" y="86" text-anchor="middle" class="ring-cap" font-size="8">CLEARED</text>`);
      $('#routeMeta').innerHTML = `<b>${done}</b> of <b>${items.length}</b> stations cleared`;
      $('#todayEmpty').style.display = items.length ? 'none' : 'block';
      $('#taskList').innerHTML = items.map(t => `
    <div class="task ${t.done ? 'done' : ''}">
      <button class="cb" data-action="task-toggle" data-id="${t.id}" title="Toggle">
        <i data-lucide="check"></i></button>
      <div class="t-body">
        <div class="t-title">${esc(t.title)}</div>
        ${t.desc ? `<div class="t-desc">${esc(t.desc)}</div>` : ''}
      </div>
      <div class="ops">
        <button class="icon-btn" data-action="task-edit" data-id="${t.id}"><i data-lucide="pencil"></i></button>
        <button class="icon-btn" data-action="task-del" data-id="${t.id}"><i data-lucide="trash-2"></i></button>
      </div>
    </div>`).join('');
      buildRoute(items);
      refreshIcons();
    }
    function buildRoute(items) {
      const pct = items.length ? items.filter(i => i.done).length / items.length : 0;
      $('#routeHost').innerHTML = `<svg id="routeSvg" viewBox="0 0 1000 205" preserveAspectRatio="xMidYMid meet">
    <path id="rMeasure" d="${ROUTE_D}" fill="none" stroke="none"/>
    <path class="route-base" d="${ROUTE_D}" pathLength="100"/>
    <path class="route-prog" d="${ROUTE_D}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - pct * 100).toFixed(2)}"/>
    <g id="rFlags"></g><g id="rStations"></g>
    ${items.length ? '' : '<text x="500" y="105" text-anchor="middle" class="route-empty">Add your first task to chart todayâ€™s routeâ€¦</text>'}
    <g id="rMarker" style="transform:translate(-100px,-100px)"><g class="pulse">
      <rect x="-7" y="-7" width="14" height="14" transform="rotate(45)" fill="#f0d98c" stroke="#0b0a08" stroke-width="1.5"/></g></g>
  </svg>`;
      const path = $('#rMeasure'), L = path.getTotalLength();
      const P = f => path.getPointAtLength(L * (.03 + .94 * f));
      const a = path.getPointAtLength(0), b = path.getPointAtLength(L);
      $('#rFlags').innerHTML = `
    <g class="flag"><rect x="${a.x - 3}" y="${a.y - 3}" width="6" height="6" transform="rotate(45 ${a.x} ${a.y})" fill="#8a6d2a"/>
      <text x="${a.x}" y="${a.y + 30}">START</text></g>
    <g class="flag"><rect x="${b.x - 3}" y="${b.y - 3}" width="6" height="6" transform="rotate(45 ${b.x} ${b.y})" fill="#d4af37"/>
      <text x="${b.x}" y="${b.y + 32}" text-anchor="end">FINISH</text></g>`;
      $('#rStations').innerHTML = items.map((it, i) => {
        const p = P(items.length === 1 ? .5 : i / (items.length - 1));
        return `<g class="station ${it.done ? 'done' : ''}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})" data-action="task-toggle" data-id="${it.id}">
      <title>${esc(it.title)}</title>
      <circle r="17" fill="transparent"/>
      <circle class="core" r="10"/>
      ${it.done ? '<path class="chk" d="M -4.5 .5 L -1.5 3.5 L 5 -4"/>' : '<circle r="3.4" fill="#e8c22e"/>'}
      <text class="num" y="28">${i + 1}</text></g>`;
      }).join('');
      const m = P(pct);
      requestAnimationFrame(() => { $('#rMarker').style.transform = `translate(${m.x}px,${m.y}px)`; });
    }
    function toggleTask(id) {
      const t = db.tasks.items.find(x => x.id === id); if (!t) return;
      const wasAll = db.tasks.items.length && db.tasks.items.every(x => x.done);
      t.done = !t.done;
      if (t.done && !t.xpGiven) {
        t.xpGiven = true; save(); renderToday();
        award(5, 'Station cleared', 'check');
        if (!wasAll && db.tasks.items.every(x => x.done)) { celebrate(.9); toast('Route complete â€” a gilded day', { icon: 'crown' }); }
      } else { save(); renderToday(); }
    }
    function taskModal(t) {
      openModal({
        title: t ? 'Edit Task' : 'New Task', sub: 'Daily Route',
        body: F.text('title', 'Task title', true, t?.title, 'e.g. Review the weekly report') +
          F.area('desc', 'Description (optional)', t?.desc, 'Any useful detailâ€¦'),
        submitText: t ? 'Save Task' : 'Add Task',
        onSubmit: d => {
          if (t) { t.title = d.title.trim(); t.desc = (d.desc || '').trim(); }
          else db.tasks.items.push({ id: uid(), title: d.title.trim(), desc: (d.desc || '').trim(), done: false, xpGiven: false });
          save(); closeModal(); renderToday();
        }
      });
    }

    /* ================= HABITS ================= */
    function habitStreak(h) {
      const set = new Set(Object.keys(h.done).filter(k => h.done[k]));
      if (!set.size) return 0;
      if (h.freq === 'daily') {
        let d = new Date();
        if (!set.has(dkey(d))) d.setDate(d.getDate() - 1);
        let s = 0; while (set.has(dkey(d))) { s++; d.setDate(d.getDate() - 1); }
        return s;
      }
      const weekHas = w => { for (let i = 0; i < 7; i++)if (set.has(dkey(addDays(w, i)))) return true; return false; };
      let w = mondayOf(new Date());
      if (!weekHas(w)) w = addDays(w, -7);
      let s = 0; while (weekHas(w)) { s++; w = addDays(w, -7); }
      return s;
    }
    function habitBest(h) {
      const keys = Object.keys(h.done).filter(k => h.done[k]).sort();
      if (!keys.length) return 0;
      if (h.freq === 'daily') {
        let best = 1, cur = 1;
        for (let i = 1; i < keys.length; i++) {
          cur = dkey(addDays(parseKey(keys[i - 1]), 1)) === keys[i] ? cur + 1 : 1;
          best = Math.max(best, cur);
        } return best;
      }
      const mon = [...new Set(keys.map(k => dkey(mondayOf(parseKey(k)))))].sort();
      let best = 1, cur = 1;
      for (let i = 1; i < mon.length; i++) {
        cur = dkey(addDays(parseKey(mon[i - 1]), 7)) === mon[i] ? cur + 1 : 1;
        best = Math.max(best, cur);
      } return best;
    }
    function calCells(h) {
      const { y, m } = habitsMonth;
      const off = (new Date(y, m, 1).getDay() + 6) % 7;
      const days = new Date(y, m + 1, 0).getDate();
      const tk = dkey();
      let html = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="cal-dow">${d}</div>`).join('');
      html += '<div></div>'.repeat(off);
      for (let d = 1; d <= days; d++) {
        const k = `${y}-${pad(m + 1)}-${pad(d)}`;
        html += `<button class="cal-cell ${h.done[k] ? 'is-done' : ''} ${k === tk ? 'is-today' : ''}"
      data-action="habit-day" data-id="${h.id}" data-date="${k}" ${k > tk ? 'disabled' : ''}>${d}</button>`;
      }
      return html;
    }
    function habitCard(h) {
      const s = habitStreak(h), best = habitBest(h);
      return `<div class="card habit-card">
    <div class="habit-head">
      <div class="h-name">${esc(h.name)}<span class="freq-badge">${h.freq}</span></div>
      <div class="streak ${s > 0 ? 'lit' : ''}" title="Current streak"><i data-lucide="flame"></i><b>${s}</b></div>
    </div>
    ${h.desc ? `<p class="h-desc">${esc(h.desc)}</p>` : ''}
    <div class="habit-stats">
      <span>Current<b>${s}</b></span><span>Best<b>${best}</b></span><span class="grow"></span>
      <button class="icon-btn s" data-action="habit-edit" data-id="${h.id}"><i data-lucide="pencil"></i></button>
      <button class="icon-btn s" data-action="habit-del" data-id="${h.id}"><i data-lucide="trash-2"></i></button>
    </div>
    <div class="cal">${calCells(h)}</div>
  </div>`;
    }
    function renderHabits() {
      const { y, m } = habitsMonth;
      $('#monthLabel').textContent = new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const n = new Date();
      $('#monthNext').disabled = (y * 12 + m) >= (n.getFullYear() * 12 + n.getMonth());
      const daily = db.habits.filter(h => h.freq === 'daily');
      const weekly = db.habits.filter(h => h.freq === 'weekly');
      $('#habitDaily').innerHTML = daily.map(habitCard).join('') || miniEmpty('No daily habits yet â€” begin with one small ritual.');
      $('#habitWeekly').innerHTML = weekly.map(habitCard).join('') || miniEmpty('No weekly habits yet â€” think in weeks, win in months.');
      refreshIcons();
    }
    function toggleHabitDay(id, k) {
      const h = db.habits.find(x => x.id === id); if (!h) return;
      const was = !!h.done[k];
      if (was) delete h.done[k]; else h.done[k] = true;
      if (!was && k === dkey()) {
        const s = habitStreak(h); let xp = 3, msg = 'Habit kept for today';
        if (s > 0 && s % 10 === 0 && s > (h.streakAwarded || 0)) { h.streakAwarded = s; xp += 25; msg = `${s}-${h.freq === 'daily' ? 'day' : 'week'} streak â€” bonus!`; }
        save(); renderHabits(); award(xp, msg, 'flame');
      } else { save(); renderHabits(); }
    }
    function habitModal(h) {
      const freqSel = v => `<div class="field"><span>Frequency</span><div class="freqs">
    <label><input type="radio" name="freq" value="daily" ${v === 'daily' ? 'checked' : ''}><span>Daily</span></label>
    <label><input type="radio" name="freq" value="weekly" ${v === 'weekly' ? 'checked' : ''}><span>Weekly</span></label>
  </div></div>`;
      openModal({
        title: h ? 'Edit Habit' : 'New Habit', sub: 'Monthly Tracker',
        body: F.text('name', 'Habit name', true, h?.name, 'e.g. Read 20 pages') +
          freqSel(h?.freq || 'daily') +
          F.area('desc', 'Description (optional)', h?.desc, 'Why does this ritual matter?'),
        submitText: h ? 'Save Habit' : 'Create Habit',
        onSubmit: d => {
          if (h) { h.name = d.name.trim(); h.desc = (d.desc || '').trim(); h.freq = d.freq; }
          else db.habits.push({ id: uid(), name: d.name.trim(), desc: (d.desc || '').trim(), freq: d.freq, done: {}, createdAt: Date.now(), streakAwarded: 0 });
          save(); closeModal(); renderHabits();
        }
      });
    }

    /* ================= VENTURES ================= */
    function dlChip(p) {
      if (!p.deadline) return '';
      const dl = parseKey(p.deadline), t = parseKey(dkey());
      const days = Math.round((dl - t) / 864e5);
      let cls = 'ok', txt;
      if (days < 0) { cls = 'over'; txt = `${-days}d overdue`; }
      else if (days === 0) { cls = 'soon'; txt = 'Due today'; }
      else if (days <= 7) { cls = 'soon'; txt = `Due in ${days}d`; }
      else { txt = dl.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
      return `<span class="chip-dl ${cls}"><i data-lucide="calendar"></i>${txt}</span>`;
    }
    function projectCard(p) {
      const pri = PRI[p.priority] || PRI.medium;
      const done = p.milestones.filter(m => m.done).length, tot = p.milestones.length;
      const pct = tot ? done / tot : 0;
      return `<div class="card venture ${p.completedAt ? 'completed' : ''}">
    <div class="venture-img">
      <img src="${imgSrc(p.seed, 640, 360)}" alt="" loading="lazy">
      <span class="chip-pri" style="--c:${pri.c}"><i class="pip"></i>${pri.label}</span>
      ${p.completedAt ? `<span class="seal"><i data-lucide="award"></i>Completed</span>` : dlChip(p)}
    </div>
    <div class="v-head"><h3>${esc(p.title)}</h3>
      <div class="ops">
        <button class="icon-btn" data-action="project-edit" data-id="${p.id}"><i data-lucide="pencil"></i></button>
        <button class="icon-btn" data-action="project-del" data-id="${p.id}"><i data-lucide="trash-2"></i></button>
      </div></div>
    ${p.desc ? `<p class="v-desc">${esc(p.desc)}</p>` : ''}
    <div class="ms-bar"><div class="bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
      <span class="ms-count">${done}/${tot} milestones</span></div>
    <div class="ms-list">${p.milestones.map(m => `
      <div class="ms ${m.done ? 'done' : ''}">
        <button class="dia" data-action="ms-toggle" data-pid="${p.id}" data-id="${m.id}" title="Toggle milestone"></button>
        <span class="m-text">${esc(m.text)}</span>
        <button class="icon-btn s" data-action="ms-del" data-pid="${p.id}" data-id="${m.id}" title="Remove"><i data-lucide="x"></i></button>
      </div>`).join('') || '<p class="hint" style="padding:5px 0 9px">No milestones yet â€” chart the first step below.</p>'}
    </div>
    <form class="ms-add" data-action="ms-add" data-id="${p.id}">
      <input name="text" placeholder="Add a milestoneâ€¦" maxlength="90" autocomplete="off">
      <button class="icon-btn" type="submit" title="Add milestone"><i data-lucide="plus"></i></button>
    </form>
    <div class="v-foot">
      <label class="pri-inline"><span>Priority</span>
        <select data-action="pri-change" data-id="${p.id}">
          ${Object.entries(PRI).map(([k, o]) => `<option value="${k}" ${p.priority === k ? 'selected' : ''}>${o.label}</option>`).join('')}
        </select></label>
      ${p.completedAt
          ? `<span class="done-note"><i data-lucide="check"></i>${fmtDate(p.completedAt)}</span>`
          : '<span class="hint">All milestones done = victory</span>'}
    </div>
  </div>`;
    }
    function challengeCard(c) {
      return `<div class="card venture ${c.completedAt ? 'completed' : ''}">
    <div class="venture-img">
      <img src="${imgSrc(c.seed, 640, 360)}" alt="" loading="lazy">
      ${c.completedAt ? `<span class="seal"><i data-lucide="award"></i>Completed</span>` : ''}
    </div>
    <div class="v-head"><h3>${esc(c.title)}</h3>
      <div class="ops">
        <button class="icon-btn" data-action="challenge-edit" data-id="${c.id}"><i data-lucide="pencil"></i></button>
        <button class="icon-btn" data-action="challenge-del" data-id="${c.id}"><i data-lucide="trash-2"></i></button>
      </div></div>
    ${c.desc ? `<p class="v-desc">${esc(c.desc)}</p>` : ''}
    <div class="ch-body">
      ${ring(c.progress / 100, 92, 8,
        `<text x="46" y="53" text-anchor="middle" class="ring-big" font-size="23">${c.progress}</text>
         <text x="46" y="69" text-anchor="middle" class="ring-cap" font-size="7.5">OF 100</text>`)}
      <div class="ch-ops">
        ${c.completedAt
          ? `<span class="done-note"><i data-lucide="check"></i>Finished ${fmtDate(c.completedAt)}</span>
            <button class="btn-ghost sm" data-action="challenge-restart" data-id="${c.id}"><i data-lucide="rotate-ccw"></i>Restart</button>`
          : `<button class="btn-gold" data-action="challenge-advance" data-id="${c.id}">Advance +10</button>
            <span class="hint">Ten points at a time â€” steady wins.</span>`}
      </div>
    </div>
  </div>`;
    }
    function renderVentures() {
      $('#cProj').textContent = db.projects.filter(p => !p.completedAt).length;
      $('#cChal').textContent = db.challenges.filter(c => !c.completedAt).length;
      $('#vAddLabel').textContent = ventureTab === 'projects' ? 'New Project' : 'New Challenge';
      $$('.vtab').forEach(b => b.classList.toggle('active', b.dataset.tab === ventureTab));
      const host = $('#ventureBody');
      if (ventureTab === 'projects') {
        const act = db.projects.filter(p => !p.completedAt);
        const comp = db.projects.filter(p => p.completedAt);
        host.innerHTML = (act.length ? `<div class="grid">${act.map(projectCard).join('')}</div>`
          : emptyBlock('No active projects', 'Chart a new venture, set a deadline, and break it into milestones.')) +
          (comp.length ? `<div class="sec-label">Completed</div><div class="grid">${comp.map(projectCard).join('')}</div>` : '');
      } else {
        const act = db.challenges.filter(c => !c.completedAt);
        const comp = db.challenges.filter(c => c.completedAt);
        host.innerHTML = (act.length ? `<div class="grid">${act.map(challengeCard).join('')}</div>`
          : emptyBlock('No active challenges', 'A challenge is a slow burn â€” 100 points, ten at a time.')) +
          (comp.length ? `<div class="sec-label">Completed</div><div class="grid">${comp.map(challengeCard).join('')}</div>` : '');
      }
      refreshIcons();
    }
    function toggleMilestone(pid, mid) {
      const p = db.projects.find(x => x.id === pid); if (!p) return;
      const m = p.milestones.find(x => x.id === mid); if (!m) return;
      m.done = !m.done;
      const all = p.milestones.length && p.milestones.every(x => x.done);
      if (all && !p.completedAt) {
        p.completedAt = dkey(); save(); renderVentures();
        award(50, 'Project completed', 'trophy'); celebrate(1.3);
      } else {
        if (!all && p.completedAt) p.completedAt = null;
        save(); renderVentures();
      }
    }
    const priSelectHtml = v => Object.entries(PRI).map(([k, o]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${o.label}</option>`).join('');
    function projectModal(p) {
      openModal({
        title: p ? 'Edit Project' : 'New Project', sub: 'Ventures آ· Projects',
        body: F.text('title', 'Project title', true, p?.title, 'e.g. Redesign portfolio') +
          F.area('desc', 'Description (optional)', p?.desc, 'What is this venture about?') +
          `<div class="frow">${F.date('deadline', 'Deadline (optional)', p?.deadline)}
          <label class="field"><span>Priority</span><select name="priority">${priSelectHtml(p?.priority || 'medium')}</select></label></div>` +
          imgPick(p?.seed || newSeed()),
        submitText: p ? 'Save Project' : 'Create Project',
        onSubmit: d => {
          if (p) { Object.assign(p, { title: d.title.trim(), desc: (d.desc || '').trim(), deadline: d.deadline || '', priority: d.priority, seed: d.seed }); }
          else db.projects.push({ id: uid(), title: d.title.trim(), desc: (d.desc || '').trim(), seed: d.seed, deadline: d.deadline || '', priority: d.priority, milestones: [], createdAt: Date.now(), completedAt: null });
          save(); closeModal(); renderVentures();
        }
      });
    }
    function challengeModal(c) {
      openModal({
        title: c ? 'Edit Challenge' : 'New Challenge', sub: 'Ventures آ· Challenges',
        body: F.text('title', 'Challenge title', true, c?.title, 'e.g. 100 km of running') +
          F.area('desc', 'Description (optional)', c?.desc, 'Define the rules of the game.') +
          imgPick(c?.seed || newSeed()),
        submitText: c ? 'Save Challenge' : 'Create Challenge',
        onSubmit: d => {
          if (c) { Object.assign(c, { title: d.title.trim(), desc: (d.desc || '').trim(), seed: d.seed }); }
          else db.challenges.push({ id: uid(), title: d.title.trim(), desc: (d.desc || '').trim(), seed: d.seed, progress: 0, createdAt: Date.now(), completedAt: null });
          save(); closeModal(); renderVentures();
        }
      });
    }

    /* ================= LIBRARY ================= */
    function linkCard(l) {
      let dom = l.url; try { dom = new URL(l.url).hostname.replace(/^www\./, '') } catch (e) { }
      const letter = esc((l.title || '#').trim()[0] || '#').toUpperCase();
      return `<div class="card link-card ${l.visited ? 'visited' : ''}">
    <div class="link-top">
      <span class="fav"><i>${letter}</i><img src="https://icons.duckduckgo.com/ip3/${esc(dom)}.ico" alt="" loading="lazy"
        onerror="this.closest('.fav').classList.add('noimg')"></span>
      <div class="link-tt">
        <a href="${esc(l.url)}" target="_blank" rel="noopener" data-action="link-open" data-id="${l.id}">${esc(l.title)}</a>
        <span class="domain"><i data-lucide="external-link"></i>${esc(dom)}</span>
      </div>
      <span class="cat-badge">${esc(l.cat)}</span>
    </div>
    ${l.desc ? `<p class="l-desc">${esc(l.desc)}</p>` : ''}
    <div class="link-foot">
      <label class="check"><input type="checkbox" data-action="link-visited" data-id="${l.id}" ${l.visited ? 'checked' : ''}><span class="box"></span>Visited</label>
      <div class="ops">
        <button class="icon-btn s" data-action="link-edit" data-id="${l.id}"><i data-lucide="pencil"></i></button>
        <button class="icon-btn s" data-action="link-del" data-id="${l.id}"><i data-lucide="trash-2"></i></button>
      </div>
    </div>
  </div>`;
    }
    function renderChips() {
      const counts = { all: db.links.length };
      CATS.forEach(c => counts[c] = db.links.filter(l => l.cat === c).length);
      $('#libChips').innerHTML =
        `<button class="chip ${libView.cat === 'all' ? 'active' : ''}" data-action="chip" data-cat="all">All آ· ${counts.all}</button>` +
        CATS.map(c => `<button class="chip ${libView.cat === c ? 'active' : ''}" data-action="chip" data-cat="${c}">${c} آ· ${counts[c]}</button>`).join('');
    }
    function renderLinkGrid() {
      const q = libView.q.trim().toLowerCase();
      const list = [...db.links].sort((a, b) => b.createdAt - a.createdAt).filter(l => {
        if (libView.cat !== 'all' && l.cat !== libView.cat) return false;
        if (libView.hideVisited && l.visited) return false;
        if (q && !(l.title + ' ' + (l.desc || '') + ' ' + l.url).toLowerCase().includes(q)) return false;
        return true;
      });
      const host = $('#linkGrid');
      if (!db.links.length) host.innerHTML = emptyBlock('The library is empty', 'Save your first link â€” videos, tools, learning resources, anything worth returning to.');
      else if (!list.length) host.innerHTML = emptyBlock('No matches', 'No links match the current search or filters.');
      else host.innerHTML = list.map(linkCard).join('');
      $('#libCount').textContent = `${list.length} of ${db.links.length} links`;
      refreshIcons();
    }
    function renderLibrary() { renderChips(); renderLinkGrid(); }
    function linkModal(l) {
      openModal({
        title: l ? 'Edit Link' : 'Save a Link', sub: 'The Link Archive',
        body: F.text('url', 'URL', true, l?.url, 'https://â€¦', 'url') +
          F.text('title', 'Title', true, l?.title, 'e.g. The best CSS guide ever') +
          `<label class="field"><span>Category</span><select name="cat">
            ${CATS.map(c => `<option ${l?.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>` +
          F.area('desc', 'Description (optional)', l?.desc, 'Why is this link worth keeping?'),
        submitText: l ? 'Save Link' : 'Add to Library',
        onSubmit: d => {
          let url = d.url.trim();
          if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
          if (l) { Object.assign(l, { url, title: d.title.trim(), cat: d.cat, desc: (d.desc || '').trim() }); }
          else db.links.push({ id: uid(), url, title: d.title.trim(), cat: d.cat, desc: (d.desc || '').trim(), visited: false, createdAt: Date.now() });
          save(); closeModal(); renderLibrary();
        }
      });
    }

    /* ================= VAULT ================= */
    const vrow = (k, html, copyVal) => `<div class="vrow"><span class="k">${k}</span><span class="v">${html}</span>
  ${copyVal ? `<button class="icon-btn s" data-action="copy" data-copy="${esc(copyVal)}" title="Copy"><i data-lucide="copy"></i></button>` : '<span class="sp"></span>'}</div>`;
    function contactCard(c) {
      const initial = esc((c.name || '?').trim()[0] || '?').toUpperCase();
      return `<div class="card vault-card">
    <div class="v-top"><span class="ava"><i>${initial}</i></span>
      <div class="v-name"><h4>${esc(c.name)}</h4></div>
      <div class="ops">
        <button class="icon-btn s" data-action="contact-edit" data-id="${c.id}"><i data-lucide="pencil"></i></button>
        <button class="icon-btn s" data-action="contact-del" data-id="${c.id}"><i data-lucide="trash-2"></i></button>
      </div></div>
    <div class="vrows">
      ${c.phone ? vrow('Phone', esc(c.phone), c.phone) : ''}
      ${c.email ? vrow('Email', esc(c.email), c.email) : ''}
      ${c.other ? vrow('Note', esc(c.other), c.other) : ''}
    </div></div>`;
    }
    function accountCard(a) {
      const show = revealed.has(a.id);
      const pw = show ? esc(a.password) : 'â€¢'.repeat(Math.min(a.password.length, 18));
      return `<div class="card vault-card">
    <div class="v-top"><span class="ava"><i data-lucide="key"></i></span>
      <div class="v-name"><h4>${esc(a.platform)}</h4><span class="hint">${esc(a.username)}</span></div>
      <div class="ops">
        <button class="icon-btn s" data-action="account-edit" data-id="${a.id}"><i data-lucide="pencil"></i></button>
        <button class="icon-btn s" data-action="account-del" data-id="${a.id}"><i data-lucide="trash-2"></i></button>
      </div></div>
    <div class="vrows">
      ${vrow('Username', esc(a.username), a.username)}
      ${a.contact ? vrow('Email / Phone', esc(a.contact), a.contact) : ''}
      <div class="vrow"><span class="k">Password</span><span class="v mono">${pw}</span>
        <button class="icon-btn s" data-action="pw-toggle" data-id="${a.id}" title="${show ? 'Hide' : 'Show'}"><i data-lucide="${show ? 'eye-off' : 'eye'}"></i></button>
        <button class="icon-btn s" data-action="copy" data-copy="${esc(a.password)}" title="Copy"><i data-lucide="copy"></i></button>
      </div>
    </div></div>`;
    }
    function renderVaultLists() {
      const q = vaultQ.trim().toLowerCase();
      const match = (...f) => !q || f.join(' ').toLowerCase().includes(q);
      $('#contactGrid').innerHTML = db.contacts.filter(c => match(c.name, c.phone, c.email, c.other)).map(contactCard).join('')
        || miniEmpty(q ? 'No contacts match your search.' : 'No contacts saved yet.');
      $('#accountGrid').innerHTML = db.accounts.filter(a => match(a.platform, a.username, a.contact)).map(accountCard).join('')
        || miniEmpty(q ? 'No accounts match your search.' : 'No accounts saved yet â€” keep your credentials close.');
      refreshIcons();
    }
    function renderVault() { renderVaultLists(); }
    function contactModal(c) {
      openModal({
        title: c ? 'Edit Contact' : 'New Contact', sub: 'Vault آ· Contacts',
        body: F.text('name', 'Name', true, c?.name, 'e.g. Amara Okafor') +
          `<div class="frow">${F.text('phone', 'Phone', false, c?.phone, '+1 â€¦', 'tel')}
          ${F.text('email', 'Email', false, c?.email, 'name@mail.com', 'email')}</div>` +
          F.area('other', 'Other (optional)', c?.other, 'Company, address, a noteâ€¦'),
        submitText: c ? 'Save Contact' : 'Add Contact',
        onSubmit: d => {
          if (c) { Object.assign(c, { name: d.name.trim(), phone: d.phone.trim(), email: d.email.trim(), other: (d.other || '').trim() }); }
          else db.contacts.push({ id: uid(), name: d.name.trim(), phone: d.phone.trim(), email: d.email.trim(), other: (d.other || '').trim() });
          save(); closeModal(); renderVaultLists();
        }
      });
    }
    function accountModal(a) {
      openModal({
        title: a ? 'Edit Account' : 'New Account', sub: 'Vault آ· Accounts',
        body: F.text('platform', 'Platform / service', true, a?.platform, 'e.g. GitHub') +
          F.text('username', 'Username', true, a?.username, 'your handle') +
          F.text('contact', 'Email or phone (optional)', false, a?.contact, 'used for this account') +
          F.text('password', 'Password', true, a?.password, 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢'),
        submitText: a ? 'Save Account' : 'Add Account',
        onSubmit: d => {
          if (a) { Object.assign(a, { platform: d.platform.trim(), username: d.username.trim(), contact: (d.contact || '').trim(), password: d.password }); }
          else db.accounts.push({ id: uid(), platform: d.platform.trim(), username: d.username.trim(), contact: (d.contact || '').trim(), password: d.password });
          save(); closeModal(); renderVaultLists();
        }
      });
    }
    function copyText(t) {
      const done = () => toast('Copied to clipboard', { icon: 'copy' });
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(done).catch(() => fallbackCopy(t, done));
      } else fallbackCopy(t, done);
    }
    function fallbackCopy(t, done) {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { }
      ta.remove();
    }

    /* ================= events ================= */
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-action]'); if (!el) return;
      const a = el.dataset.action, id = el.dataset.id;
      if (a === 'modal-close') { if (el.classList.contains('modal-back') && e.target !== el) return; closeModal(); return; }
      switch (a) {
        case 'nav': go(el.dataset.page); break;
        case 'pwa-install': {
          if (deferredPwaPrompt) {
            deferredPwaPrompt.prompt();
            deferredPwaPrompt.userChoice.finally(() => {
              deferredPwaPrompt = null;
              const b = $('#pwaInstallBtn');
              if (b) b.hidden = true;
            });
          }
          break;
        }
        case 'logout': {
          if (window.AurumCloud) {
            window.AurumCloud.signOut().finally(() => {
              window.location.replace('login.html');
            });
          }
          break;
        }
        case 'shuffle-seed': {
          const pick = el.closest('.img-pick'), ns = newSeed();
          pick.querySelector('[name=seed]').value = ns;
          $('#seedImg').src = imgSrc(ns); break;
        }
        case 'export': {
          const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
          const u = URL.createObjectURL(blob);
          const an = Object.assign(document.createElement('a'), { href: u, download: 'aurum-backup.json' });
          an.click(); URL.revokeObjectURL(u);
          toast('Backup exported', { icon: 'download' }); break;
        }
        case 'import': $('#importFile').click(); break;
        case 'reset':
          confirmModal('This will permanently erase every task, habit, project, challenge, link and credential stored in this browser.', () => {
            try { localStorage.removeItem(DB_KEY) } catch (err) { }
            db = freshDB(); revealed.clear(); libView = { q: '', cat: 'all', hideVisited: false }; vaultQ = '';
            $('#libSearch').value = ''; $('#vaultSearch').value = ''; $('#libHideVisited').checked = false;
            const u = window.AurumCloud?.getUser();
            if (u && window.AurumCloud) {
              window.AurumCloud.eraseAll(u.id).catch(err => console.error(err));
            }
            renderXP(); go(currentPage); toast('All data erased', { icon: 'rotate-ccw' });
          }); break;
        case 'qa-desc': el.closest('.quick-add').classList.toggle('open'); break;
        case 'task-toggle': toggleTask(id); break;
        case 'task-edit': taskModal(db.tasks.items.find(x => x.id === id)); break;
        case 'task-del':
          db.tasks.items = db.tasks.items.filter(x => x.id !== id);
          save(); renderToday(); toast('Task removed', { icon: 'trash-2' }); break;
        case 'month-prev': habitsMonth.m--; if (habitsMonth.m < 0) { habitsMonth.m = 11; habitsMonth.y--; } renderHabits(); break;
        case 'month-next': {
          const n = new Date();
          if (habitsMonth.y * 12 + habitsMonth.m < n.getFullYear() * 12 + n.getMonth()) {
            habitsMonth.m++; if (habitsMonth.m > 11) { habitsMonth.m = 0; habitsMonth.y++; } renderHabits();
          } break;
        }
        case 'month-today': { const n = new Date(); habitsMonth = { y: n.getFullYear(), m: n.getMonth() }; renderHabits(); break; }
        case 'habit-new': habitModal(null); break;
        case 'habit-day': toggleHabitDay(id, el.dataset.date); break;
        case 'habit-edit': habitModal(db.habits.find(h => h.id === id)); break;
        case 'habit-del': {
          const h = db.habits.find(x => x.id === id);
          confirmModal(`Delete â€œ${h.name}â€‌ and its entire streak history?`, () => {
            db.habits = db.habits.filter(x => x.id !== id); save(); renderHabits(); toast('Habit removed', { icon: 'trash-2' });
          }); break;
        }
        case 'vtab': ventureTab = el.dataset.tab; renderVentures(); break;
        case 'v-add': ventureTab === 'projects' ? projectModal(null) : challengeModal(null); break;
        case 'project-edit': projectModal(db.projects.find(p => p.id === id)); break;
        case 'project-del': {
          const p = db.projects.find(x => x.id === id);
          confirmModal(`Delete project â€œ${p.title}â€‌ and all of its milestones?`, () => {
            db.projects = db.projects.filter(x => x.id !== id); save(); renderVentures(); toast('Project removed', { icon: 'trash-2' });
          }); break;
        }
        case 'ms-toggle': toggleMilestone(el.dataset.pid, id); break;
        case 'ms-del': {
          const p = db.projects.find(x => x.id === el.dataset.pid);
          p.milestones = p.milestones.filter(m => m.id !== id);
          if (p.completedAt && !(p.milestones.length && p.milestones.every(m => m.done))) p.completedAt = null;
          save(); renderVentures(); break;
        }
        case 'challenge-advance': {
          const c = db.challenges.find(x => x.id === id); if (!c || c.completedAt) break;
          c.progress = Math.min(100, c.progress + 10);
          if (c.progress >= 100) { c.completedAt = dkey(); save(); renderVentures(); award(50, 'Challenge completed', 'trophy'); celebrate(1.2); }
          else { save(); renderVentures(); toast('+10 progress', { icon: 'chevrons-up' }); }
          break;
        }
        case 'challenge-restart': {
          const c = db.challenges.find(x => x.id === id);
          c.progress = 0; c.completedAt = null; save(); renderVentures();
          toast('Challenge restarted', { icon: 'rotate-ccw' }); break;
        }
        case 'challenge-edit': challengeModal(db.challenges.find(c => c.id === id)); break;
        case 'challenge-del': {
          const c = db.challenges.find(x => x.id === id);
          confirmModal(`Delete challenge â€œ${c.title}â€‌?`, () => {
            db.challenges = db.challenges.filter(x => x.id !== id); save(); renderVentures(); toast('Challenge removed', { icon: 'trash-2' });
          }); break;
        }
        case 'chip': libView.cat = el.dataset.cat; renderLibrary(); break;
        case 'link-new': linkModal(null); break;
        case 'link-edit': linkModal(db.links.find(l => l.id === id)); break;
        case 'link-del':
          db.links = db.links.filter(x => x.id !== id); save(); renderLibrary(); toast('Link removed', { icon: 'trash-2' }); break;
        case 'link-open': {
          const l = db.links.find(x => x.id === id);
          if (l && !l.visited) { l.visited = true; save(); renderLinkGrid(); }
          break;
        }
        case 'contact-new': contactModal(null); break;
        case 'contact-edit': contactModal(db.contacts.find(c => c.id === id)); break;
        case 'contact-del':
          db.contacts = db.contacts.filter(x => x.id !== id); save(); renderVaultLists(); toast('Contact removed', { icon: 'trash-2' }); break;
        case 'account-new': accountModal(null); break;
        case 'account-edit': accountModal(db.accounts.find(x => x.id === id)); break;
        case 'account-del': {
          const acc = db.accounts.find(x => x.id === id);
          confirmModal(`Delete the â€œ${acc.platform}â€‌ account record?`, () => {
            db.accounts = db.accounts.filter(x => x.id !== id); save(); renderVaultLists(); toast('Account removed', { icon: 'trash-2' });
          }); break;
        }
        case 'copy': copyText(el.dataset.copy); break;
        case 'pw-toggle':
          revealed.has(id) ? revealed.delete(id) : revealed.add(id);
          renderVaultLists(); break;
      }
    });
    document.addEventListener('change', e => {
      const el = e.target.closest('[data-action]'); if (!el) return;
      if (el.dataset.action === 'link-visited') {
        const l = db.links.find(x => x.id === el.dataset.id); if (l) { l.visited = el.checked; save(); renderLinkGrid(); }
      }
      if (el.dataset.action === 'pri-change') {
        const p = db.projects.find(x => x.id === el.dataset.id); if (p) { p.priority = el.value; save(); renderVentures(); }
      }
    });
    document.addEventListener('submit', e => {
      const f = e.target;
      if (f.dataset.action === 'task-add') {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(f));
        const title = (d.title || '').trim(); if (!title) return;
        db.tasks.items.push({ id: uid(), title, desc: (d.desc || '').trim(), done: false, xpGiven: false });
        f.reset(); f.classList.remove('open'); save(); renderToday(); return;
      }
      if (f.dataset.action === 'ms-add') {
        e.preventDefault();
        const p = db.projects.find(x => x.id === f.dataset.id); if (!p) return;
        const t = (new FormData(f).get('text') || '').trim(); if (!t) return;
        p.milestones.push({ id: uid(), text: t, done: false });
        if (p.completedAt) p.completedAt = null;
        save(); renderVentures(); return;
      }
    });
    $('#libSearch').addEventListener('input', e => { libView.q = e.target.value; renderLinkGrid(); });
    $('#vaultSearch').addEventListener('input', e => { vaultQ = e.target.value; renderVaultLists(); });
    $('#libHideVisited').addEventListener('change', e => { libView.hideVisited = e.target.checked; renderLinkGrid(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
    $('#importFile').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const data = JSON.parse(r.result);
          if (typeof data !== 'object' || data === null || !('xp' in data)) throw 0;
          db = Object.assign(freshDB(), data); save();
          renderXP(); go(currentPage); toast('Backup imported', { icon: 'download' });
        } catch (err) { toast('Invalid backup file', { icon: 'x' }); }
        e.target.value = '';
      };
      r.readAsText(f);
    });

    /* ================= init ================= */
    function setQuote() {
      const n = new Date();
      const doy = Math.floor((n - new Date(n.getFullYear(), 0, 0)) / 864e5);
      const [q, w] = QUOTES[doy % QUOTES.length];
      $('#dailyQuote').textContent = q;
      $('#quoteWho').textContent = 'â€” ' + w;
      document.title = `â€œ${q}â€‌ â€” AURUM`;
    }
    let deferredPwaPrompt = null;
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredPwaPrompt = e;
      const btn = $('#pwaInstallBtn');
      if (btn) btn.hidden = false;
    });
    window.addEventListener('appinstalled', () => {
      deferredPwaPrompt = null;
      const btn = $('#pwaInstallBtn');
      if (btn) btn.hidden = true;
      toast('AURUM installed', { icon: 'smartphone' });
    });

    function renderAccountBar(user) {
      const bar = $('#accountBar');
      if (!bar || !user) return;
      const meta = user.user_metadata || {};
      const name = meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : 'Account');
      $('#accName').textContent = name;
      $('#accEmail').textContent = user.email || '';
      const av = $('#accAvatar');
      if (meta.avatar_url) {
        av.src = meta.avatar_url;
        av.hidden = false;
      } else {
        av.hidden = true;
      }
      bar.hidden = false;
    }

    async function hydrateCloud(user) {
      if (!window.AurumCloud || !user) return;
      const localSnapshot = JSON.parse(JSON.stringify(db));
      try {
        const { data: remote, isEmpty } = await window.AurumCloud.loadAll(user.id, dkey());
        if (isEmpty && window.AurumCloud.hasLocalData(localSnapshot)) {
          await window.AurumCloud.pushNow(localSnapshot);
          toast('Local data synced to cloud', { icon: 'cloud-upload' });
        } else if (!isEmpty) {
          db = Object.assign(freshDB(), remote);
          if (db.tasks.date !== dkey()) {
            db.tasks.items.forEach(t => { t.done = false; t.xpGiven = false; });
            db.tasks.date = dkey();
            save();
          } else {
            save(true);
          }
          renderXP();
          go(currentPage);
        }
      } catch (err) {
        console.error('[AURUM] Failed to load cloud state:', err);
        toast('Running with local cache', { icon: 'wifi-off' });
      }
    }

    (async function init() {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(() => { });
      }

      load();
      const n = new Date();
      $('#hdDay').textContent = n.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
      $('#hdDate').textContent = n.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      setQuote();

      if (window.AurumCloud) {
        try {
          const session = await window.AurumCloud.getSession();
          if (!session) {
            window.location.replace('login.html');
            return;
          }
          renderAccountBar(session.user);
          window.AurumCloud.onAuthStateChange((event, nextSession) => {
            if (event === 'SIGNED_OUT' || !nextSession) {
              window.location.replace('login.html');
            }
          });
          renderXP();
          go('today');
          await hydrateCloud(session.user);
          return;
        } catch (err) {
          console.error('[AURUM] Auth check error:', err);
        }
      }

      renderXP();
      go('today');
    })();
