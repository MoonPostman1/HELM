/* LZX Lab v3 原型交互。数据全部来自 data.js 的示例，不连接 Agent，不读写真实文件。 */
(function () {
  'use strict'
  const D = window.LZX

  // ---------- 本地偏好（仅原型的浏览器存储，失败时退回内存） ----------
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('simin.v3c.' + key); return v === null ? fallback : JSON.parse(v) } catch (error) { return fallback }
    },
    set(key, value) {
      try { localStorage.setItem('simin.v3c.' + key, JSON.stringify(value)) } catch (error) { /* 存储不可用时只保留内存状态 */ }
    },
  }
  const DEFAULT_TABS = ['home', 'project:cs', 'doc:prd']
  const DEFAULT_PINS = ['inbox', 'meetings', 'radar', 'weekly', 'memory', 'methods', 'doc:prd', 'x:aihot']
  const firstVisit = !store.get('seen', false)
  const S = {
    tabs: store.get('tabs', firstVisit ? [...DEFAULT_TABS, 'journey'] : DEFAULT_TABS), active: store.get('active', firstVisit ? 'journey' : 'home'),
    pins: store.get('pins', DEFAULT_PINS), open: store.get('open', { cs: true }),
    sendMode: store.get('sendMode', 'enter'), reduced: store.get('reduced', false), collapsed: store.get('collapsed', false), confirm: store.get('confirm', 'confirm'),
    memOff: store.get('memOff', false), noMemFor: null, memSuggest: store.get('memSuggest', true), rendered: null, memFocus: null,
    ctx: 'all', effort: 'High', side: {}, editing: {}, issue: null, meeting: 'm2', radarTab: 'all', radarFocus: null, weekly: 'W42', evFilter: 'all', memTab: 'me',
    chatsAll: false, todosAll: false, hist: [], fwd: [], swapOrigin: {}, autoWhy: '', pick: null, cand: {}, pi: 0, drag: null, drawer: false,
    scrollChg: null, slash: null, undo: null, memUndo: null,
  }
  store.set('seen', true)
  const resolved = {}
  let briefTyped = false
  let ringAnim = false

  // ---------- 工具 ----------
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const wait = (ms) => new Promise((r) => setTimeout(r, S.reduced ? Math.min(ms, 20) : ms))
  const plain = (n) => n.replace(/\.(md|txt|html)$/i, '')
  const proj = (id) => D.projects.find((p) => p.id === id)
  const skill = (id) => D.skills.find((k) => k.id === id)
  const decision = (id) => D.decisions.find((d) => d.id === id)
  const proposal = (id) => D.proposals.find((p) => p.id === id)
  const meeting = (id) => D.meetings.find((m) => m.id === id)
  const radarItem = (id) => D.radar.find((r) => r.id === id)
  const pendingOf = (pid) => D.decisions.filter((d) => d.status === 'pending' && (!pid || d.project === pid))
  const findDoc = (id) => { for (const p of D.projects) { const d = (D.docs[p.id] || []).find((x) => x.id === id); if (d) return { d, p } } return null }
  const thread = (pid, tid) => (D.threads[pid] || []).find((t) => t.id === tid)
  const isFinal = (d) => !!d.final || d.status === '已确认' || d.status === '已定稿'
  const editsFor = (doc) => D.proposals.filter((p) => p.doc === doc && p.find)
  const nextVer = (v) => (v || 'v0.1').replace(/(\d+)$/, (n) => String(+n + 1))
  function ensureMain(pid) { if (!thread(pid, 'main')) (D.threads[pid] = D.threads[pid] || []).unshift({ id: 'main', name: '主线', pinned: true, last: '', msgs: [] }); return `thread:${pid}:main` }
  function prefill(ta, text) { if (!ta) return; ta.value = text; ta.closest('.cbox').classList.add('has'); if (!ta.closest('.home')) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px' } ta.focus(); ta.setSelectionRange(text.length, text.length) }
  const todoKey = (t) => t.replace(/PRD|\s/g, '')
  function addTodo(t) { if (D.todos.some((x) => todoKey(x.text) === todoKey(t.text))) return false; D.todos.unshift(t); return true }
  const textOf = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+\n/g, '\n').trim() }
  function save() { ['tabs', 'active', 'pins', 'open', 'sendMode', 'reduced', 'collapsed', 'confirm', 'memOff', 'memSuggest'].forEach((k) => store.set(k, S[k])) }
  const noMem = () => S.memOff || S.noMemFor === S.active
  const memCount = (pid) => (pid ? (D.mem.projects[pid] || []).length : 0) + D.mem.me.length
  const inboxCount = () => D.proposals.filter((pr) => !(pr.kind === 'todos' && D.meetings.some((m) => m.id === pr.meeting && m.status === 'minuted'))).length + pendingOf().length + D.meetings.filter((m) => m.status === 'minuted').length + (D.mem.pending.length ? 1 : 0)

  // 文档元数据：版本与卡片摘要
  for (const p of D.projects) for (const d of D.docs[p.id] || []) { const x = D.docExtra[d.id]; if (x) { d.ver = x[0]; d.preview = x[1] } }
  proposal('p1').html = D.prdHandoffFixed

  // ---------- 图标 ----------
  const P = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
    folderOpen: '<path d="M6 14l1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    brain: '<path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18z"/><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    radar: '<path d="M19.1 4.9A10 10 0 1 0 22 12"/><path d="M16.2 7.8A6 6 0 1 0 18 12"/><circle cx="12" cy="12" r="2"/><path d="M13.4 10.6L19 5"/>',
    report: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    code: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
    layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
    bot: '<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    chevR: '<path d="M9 6l6 6-6 6"/>',
    chevL: '<path d="M15 6l-6 6 6 6"/>',
    chevD: '<path d="M6 9l6 6 6-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    diff: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M6 8.5V16a2 2 0 0 0 2 2h7.5M18 15.5V8a2 2 0 0 0-2-2H8.5"/>',
    zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L20 3M17 6l3 3M14.5 8.5l2 2"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    panelR: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
    list: '<path d="M10 6h11M10 12h11M10 18h11M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
    kanban: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 7v7M12 7v4M16 7v9"/>',
    spark: '<path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9z"/><path d="M19 3v4M17 5h4"/>',
    hash: '<path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18"/>',
    pin: '<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>',
    quote: '<path d="M3 21c3 0 7-1 7-8V5H3v8h4M14 21c3 0 7-1 7-8V5h-7v8h4"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-3-2-5.5-3.5-7-.3 2-1.5 3-2.5 3 .5-3-1-6-4-8 .3 3-1.5 5-3 6.6C4.8 11.8 5 13.4 5 15c0 4 3 7 7 7z"/>',
    ext: '<path d="M15 3h6v6M10 14L21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
    wand: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8l1.4 1.4M17.8 6.2l1.4-1.4M12.2 6.2l-1.4-1.4M3 21l9-9"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    dot: '<circle cx="12" cy="12" r="3"/>',
  }
  const ic = (n, s, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" ${s ? `style="--s:${s}px"` : ''} aria-hidden="true">${P[n] || P.dot}</svg>`
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l2.4 8.1 8.1 2.4-8.1 2.4-2.4 8.1-2.4-8.1-8.1-2.4 8.1-2.4z"/></svg>'
  const orb = (cls = '') => `<span class="orb ${cls}">${STAR}</span>`
  const tag = (t, cls = '') => `<span class="tag ${cls}">${t}</span>`
  const healthTag = (p) => tag(p.healthText, { risk: 'bad', ok: 'good', new: 'info' }[p.health])
  const levelTag = (it) => ({ block: tag('阻塞', 'bad'), major: tag('重要', 'warn'), minor: tag('建议', 'info') }[it.level])
  const srcTone = (s) => ({ 日历: 'info', 妙记: 'accent', 竞品: 'bad', 'AI HOT': 'warn', 项目: 'good' }[s] || '')
  const docTag = (d) => d.dirty ? tag(`${d.ver || ''} · 修改未定稿`, 'warn') : isFinal(d) ? tag(`${d.final ? '已定稿' : d.status} ${d.ver || ''}`, 'good') : tag(`${d.status}${d.ver ? ' ' + d.ver : ''}`, d.tone)

  // ---------- 分页 ----------
  const FIXED = {
    home: { title: '首页', ic: 'sun', color: '#657edb' },
    inbox: { title: '收件箱', ic: 'inbox', color: '#657edb' },
    projects: { title: '项目', ic: 'folder', color: '#27282b' },
    meetings: { title: '会议', ic: 'calendar', color: '#3370ff' },
    radar: { title: '情报', ic: 'radar', color: '#e5484d' },
    weekly: { title: '周报', ic: 'report', color: '#30a46c' },
    memory: { title: '记忆', ic: 'brain', color: '#8e4ec6' },
    methods: { title: '方法', ic: 'layers', color: '#d97706' },
    agent: { title: '自动任务', ic: 'bot', color: '#0b0d19' },
    settings: { title: '设置', ic: 'settings', color: '#60616e' },
    journey: { title: '使用旅程', ic: 'map', color: '#0b0d19' },
    'x:aihot': { title: 'AI HOT', ic: 'flame', color: '#f76b15' },
  }
  const VIEWS = { decisions: ['决策', 'scale'], evidence: ['证据', 'flag'], reqs: ['需求池', 'kanban'], todos: ['待办', 'list'] }
  function tabInfo(key) {
    if (FIXED[key]) return Object.assign({ kind: key }, FIXED[key])
    const [kind, a, b] = key.split(':')
    if (kind === 'project') { const p = proj(a); return p && { kind, title: p.name, emoji: p.emoji, sub: '项目文件夹' } }
    if (kind === 'doc') { const f = findDoc(a); return f && { kind, title: plain(f.d.name), ic: f.d.type === 'html' ? 'code' : 'doc', color: f.d.id === 'prd' ? '#6e56cf' : '#60616e', sub: f.p.name } }
    if (kind === 'thread') { const p = proj(a), th = thread(a, b); return p && th && { kind, title: th.pinned ? `${p.name} · 主线` : th.name, emoji: p.emoji, sub: th.pinned ? '' : '专题 · ' + p.name } }
    if (kind === 'chat') { const c = D.chats[a]; return c && { kind, title: c.title, ic: 'chat', sub: '对话' } }
    if (kind === 'minutes') { const m = meeting(a); return m && m.minutes && { kind, title: '纪要 · ' + m.title, ic: 'mic', color: '#3370ff', sub: proj(m.project) ? proj(m.project).name : '' } }
    if (kind === 'pv') { const p = proj(a); return p && VIEWS[b] && { kind, title: `${VIEWS[b][0]} · ${p.name}`, emoji: p.emoji, sub: '' } }
    return null
  }
  const smallIcon = (t) => t.kind === 'home' ? orb('xs') : t.emoji ? `<span class="em">${t.emoji}</span>` : ic(t.ic)
  const pinIcon = (t) => t.kind === 'home' ? orb('sm') : t.emoji ? `<span style="font-size:18px;line-height:1">${t.emoji}</span>` : `<span class="picon" style="--c:${t.color || '#60616e'}">${ic(t.ic)}</span>`
  function activate(key, push = true) {
    if (!tabInfo(key)) return toast('这个分页已经不存在了')
    if (!S.tabs.includes(key)) {
      const at = S.tabs.indexOf(S.active)
      S.tabs.splice(at < 0 ? S.tabs.length : at + 1, 0, key)
    }
    if (push && key !== S.active) { S.hist.push(S.active); if (S.hist.length > 60) S.hist.shift(); S.fwd = [] }
    S.active = key
    S.drawer = false
    save(); closeLayer(); render(true)
  }
  function addTabs(keys) {
    keys.forEach((k) => { if (tabInfo(k) && !S.tabs.includes(k)) S.tabs.push(k) })
    save(); renderSide()
    keys.forEach((k, i) => { const el = $(`.tabrow[data-k="${CSS.escape(k)}"]`); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); if (i === keys.length - 1) el.scrollIntoView({ block: 'nearest', behavior: S.reduced ? 'auto' : 'smooth' }) } })
  }
  function closeTab(key) {
    const i = S.tabs.indexOf(key); if (i < 0) return
    S.tabs.splice(i, 1)
    if (!S.tabs.length) S.tabs.push('home')
    S.hist = S.hist.filter((k) => k !== key); S.fwd = S.fwd.filter((k) => k !== key)
    if (S.active === key) { S.active = S.tabs[Math.min(i, S.tabs.length - 1)]; save(); render(true) } else { save(); renderSide() }
  }
  function swapTab(key) {
    const i = S.tabs.indexOf(S.active)
    if (S.tabs.includes(key)) return activate(key)
    if (i >= 0) S.tabs[i] = key
    S.swapOrigin[key] = S.active
    S.hist.push(S.active); S.fwd = []; S.active = key; save(); render(false)
  }
  function step(from, to) {
    while (from.length) {
      const k = from.pop()
      if (k === S.active || !tabInfo(k)) continue
      if (S.tabs.includes(k)) { to.push(S.active); S.active = k; save(); return render(true) }
      if (S.swapOrigin[S.active] === k || S.swapOrigin[k] === S.active) { const i = S.tabs.indexOf(S.active); to.push(S.active); S.tabs[i] = k; S.active = k; save(); return render(false) }
    }
    renderTop()
  }
  function back() { step(S.hist, S.fwd) }
  function forward() { step(S.fwd, S.hist) }
  function openProject(pid) { S.open[pid] = true; activate('project:' + pid) }
  function openDoc(id) { const f = findDoc(id); if (f) S.open[f.p.id] = true; activate('doc:' + id) }

  // ---------- 框架 ----------
  function mount() {
    S.tabs = S.tabs.filter((k, i, a) => tabInfo(k) && a.indexOf(k) === i)
    if (!S.tabs.length) S.tabs = ['home']
    if (!S.tabs.includes(S.active)) S.active = S.tabs[0]
    S.pins = S.pins.filter((k) => tabInfo(k))
    document.documentElement.dataset.reduced = String(S.reduced)
    $('#app').innerHTML = '<aside class="side" id="side"></aside><div class="side-mask" data-act="close-drawer"></div><main class="main"><div class="panel"><header class="top" id="top"></header><div class="content" id="content"></div></div></main>'
    render(true)
  }
  function render(anim) {
    $('#app').className = 'app' + (S.collapsed ? ' collapsed' : '') + (S.drawer ? ' drawer' : '')
    renderSide(); renderTop(); renderContent(anim)
  }
  function renderSide() {
    const running = D.automations.filter((a) => a.running !== undefined && a.on).length
    const recent = D.recent.filter((k) => tabInfo(k))
    const pinOn = (k) => k === 'x:aihot' ? S.active === 'radar' && S.radarTab === 'industry' : k === 'radar' ? S.active === 'radar' && S.radarTab !== 'industry' : S.active === k
    const nIn = inboxCount()
    const pins = S.pins.map((k) => { const t = tabInfo(k); return `<button class="pin ${pinOn(k) ? 'on' : ''}" data-act="pin-open" data-k="${k}" title="${esc(t.title)}">${pinIcon(t)}${k === 'inbox' && nIn ? `<span class="badge">${nIn}</span>` : ''}<span class="x" data-act="unpin" data-k="${k}" title="取消固定">${ic('x')}</span></button>` }).join('')
    const folders = D.projects.map((p) => {
      const docs = D.docs[p.id] || [], open = !!S.open[p.id]
      return `<button class="row ${S.active === 'project:' + p.id ? 'on' : ''}" data-act="folder" data-id="${p.id}" title="${esc(p.name)}"><span class="em">${p.emoji}</span><span class="nm">${esc(p.name)}</span><span class="meta">${docs.length}</span>${ic('chevD', 13, 'chev' + (open ? ' open' : ''))}</button>${open ? `<div class="tree"><button class="row ${S.active === 'project:' + p.id ? 'on' : ''}" data-act="open" data-k="project:${p.id}">${ic('folderOpen')}<span class="nm">打开文件夹</span></button><button class="row ${S.active === 'memory' && S.memTab === p.id ? 'on' : ''}" data-act="mem-project" data-id="${p.id}">${ic('brain')}<span class="nm">项目记忆</span><span class="meta">${(D.mem.projects[p.id] || []).length}</span></button>${docs.map((d) => `<button class="row ${S.active === 'doc:' + d.id ? 'on' : ''}" data-act="open" data-k="doc:${d.id}" title="${esc(d.name)}">${ic(d.type === 'html' ? 'code' : 'doc')}<span class="nm">${esc(plain(d.name))}</span>${isFinal(d) ? `<span class="fin" title="已定稿 · 对话默认引用">${ic('check', 11)}</span>` : ''}</button>`).join('')}<button class="row" data-act="new-doc" data-id="${p.id}">${ic('plus')}<span class="nm">新建文档</span></button></div>` : ''}`
    }).join('')
    const chats = recent.slice(0, S.chatsAll ? 99 : 5).map((k) => { const t = tabInfo(k); return `<button class="row ${S.active === k ? 'on' : ''}" data-act="open" data-k="${k}" title="${esc(t.title)}"><span class="nm">${esc(t.title)}</span></button>` }).join('')
    const tabs = S.tabs.map((k) => { const t = tabInfo(k); return `<button class="row tabrow ${S.active === k ? 'on' : ''}" data-act="open" data-k="${k}" title="${esc(t.title)}">${smallIcon(t)}<span class="nm">${esc(t.title)}</span><span class="close" data-act="close-tab" data-k="${k}" title="关闭分页">${ic('x')}</span></button>` }).join('')
    $('#side').innerHTML = `
      <div class="side-top"><div class="lights" aria-hidden="true"><i></i><i></i><i></i></div><span class="sp"></span><button class="ibtn sm" data-act="toggle-side" title="收起侧栏">${ic('sidebar')}</button></div>
      <div class="side-scroll">
        <button class="newchat ${S.active === 'home' ? 'on' : ''}" data-act="go-home">${orb('xs')}<span class="nm">新对话</span><span class="kbd">⌘N</span></button>
        <div class="pins">${pins}<button class="pin add" data-act="pin-add" title="固定当前分页">${ic('plus')}</button></div>
        <div class="sec"><div class="sec-h"><button class="sec-link ${S.active === 'projects' ? 'on' : ''}" data-act="open" data-k="projects">项目</button><span class="sp"></span><button class="ibtn sm" data-act="new-project" title="新建项目">${ic('plus')}</button></div>${folders}</div>
        <div class="sec"><div class="sec-h"><span>对话</span></div>${chats}<button class="row muted-row" data-act="chats-all"><span class="nm">${S.chatsAll ? '收起' : '全部显示'}</span></button></div>
        <div class="sec"><div class="sec-h"><span>分页</span></div>${tabs}</div>
      </div>
      <div class="side-foot"><button class="me" data-act="me-menu" title="思敏"><span class="avatar">思</span>${ic('chevD')}</button><button class="agent-dot" data-act="open" data-k="agent" title="自动任务"><span class="live"></span>${running} 个任务运行中</button><button class="ibtn sm" data-act="palette" title="搜索 ⌘K">${ic('search')}</button></div>`
  }
  function renderTop() {
    const t = tabInfo(S.active)
    $('#top').innerHTML = `<button class="ibtn side-toggle" data-act="toggle-side" title="侧栏">${ic('sidebar')}</button>
      <button class="ibtn" data-act="back" title="后退" ${S.hist.length ? '' : 'disabled'}>${ic('chevL')}</button>
      <button class="ibtn" data-act="fwd" title="前进" ${S.fwd.length ? '' : 'disabled'}>${ic('chevR')}</button>
      <button class="ibtn" data-act="reload" title="刷新">${ic('refresh')}</button>
      <div class="tb-title"><span class="brand">${orb('xs')}LZX</span><span class="bar"></span><span class="ttl"><b>${esc(t.title)}</b>${t.sub ? ' · ' + esc(t.sub) : ''}</span></div>
      <div class="sp"></div>
      <button class="proto ${S.active === 'journey' ? 'on' : ''}" data-act="open" data-k="journey" title="原型说明：思敏的一天">${ic('map')}原型 · 使用旅程</button>
      <button class="sync" data-act="sync" title="第一期只读接入飞书日历、妙记与文档"><span class="live"></span><span class="lbl">飞书只读 · 11:38</span></button>
      <button class="ibtn ${S.pins.includes(S.active) ? 'on' : ''}" data-act="pin-add" title="${S.pins.includes(S.active) ? '已固定到常用' : '固定到常用'}">${ic('pin')}</button>
      <button class="ibtn" data-act="open" data-k="inbox" title="收件箱">${ic('bell')}${inboxCount() ? '<span class="badge-dot"></span>' : ''}</button>`
  }
  const SPLIT = ['doc', 'minutes', 'weekly']
  // 自己编辑中的文档在任何重绘前先存回源文；离开分页时退出编辑
  function captureEdit(leaving) {
    const prev = S.rendered, b = $('#docBody')
    if (!prev || !S.editing[prev] || !b || !b.isContentEditable) return
    const id = prev.split(':')[1]; setDocSrc(id, b.innerHTML)
    const f = findDoc(id); if (f) Object.assign(f.d, { dirty: true, justFinal: false, updated: '刚刚' })
    if (leaving) { S.editing[prev] = false; toast('已保存你的修改') }
  }
  function renderContent(anim) {
    captureEdit(S.rendered !== S.active)
    const el = $('#content'), key = S.active, [kind, a, b] = key.split(':')
    S.rendered = key
    const top = el.scrollTop
    ringAnim = !!anim && !S.reduced
    let html
    if (kind === 'chat' || kind === 'thread') html = pChat(key)
    else if (kind === 'doc') html = pDoc(a)
    else if (kind === 'minutes') html = pMinutes(a)
    else if (kind === 'project') html = pProject(a)
    else if (kind === 'pv') html = pPv(a, b)
    else html = ({ home: pHome, inbox: pInbox, projects: pProjects, meetings: pMeetings, radar: pRadar, weekly: pWeekly, methods: pMethods, memory: pMemory, agent: pAgent, settings: pSettings, journey: pJourney }[kind] || pHome)()
    ringAnim = false
    el.className = 'content' + (['chat', 'thread', 'meetings', ...SPLIT].includes(kind) ? ' fixed' : '') + (kind === 'home' ? ' homec' : '')
    el.innerHTML = html
    if (anim) { void el.offsetWidth; el.classList.add('enter'); el.scrollTop = 0 } else el.scrollTop = top
    after(el, anim)
  }
  function after(root, anim) {
    if (anim) requestAnimationFrame(() => requestAnimationFrame(() => $$('.ring .fg', root).forEach((c) => { c.style.strokeDashoffset = c.dataset.off })))
    const kind = S.active.split(':')[0]
    if (kind === 'home' && !briefTyped) typeBrief()
    if (kind === 'chat' || kind === 'thread') { const s = $('#chatScroll'); if (s) s.scrollTop = s.scrollHeight }
    const ds = $('#dscroll'); if (ds) ds.scrollTop = ds.scrollHeight
    if (kind === 'radar' && S.radarFocus) { const f = $(`[data-feed="${S.radarFocus}"]`); if (f) setTimeout(() => f.scrollIntoView({ block: 'center', behavior: S.reduced ? 'auto' : 'smooth' }), 120) }
    if (kind === 'memory' && S.memFocus) { const f = $(`[data-mem="${S.memFocus}"]`); S.memFocus = null; if (f) setTimeout(() => f.scrollIntoView({ block: 'center', behavior: S.reduced ? 'auto' : 'smooth' }), 80) }
    if (S.scrollChg) { const id = S.scrollChg; S.scrollChg = null; setTimeout(() => flashChg(id), 160) }
    else if (kind === 'doc' && S.issue && sideOf(S.active) === 'review') setTimeout(() => focusIssue(S.issue, 'restore'), 150)
  }
  async function typeBrief() {
    briefTyped = true
    const el = $('#briefLine'); if (!el) return
    const line = briefLine()
    el.classList.add('caret')
    for (let i = 0; i <= line.length; i++) { if (!el.isConnected) return; el.textContent = line.slice(0, i); await wait(24) }
    await wait(900); el.classList.remove('caret')
  }
  const briefLine = () => { const n = inboxCount(); return `今天 4 场会，上午两场已出纪要；${n ? `收件箱有 ${n} 件事等你确认或拍板` : '收件箱已经清空'}${decision('d1').status === 'pending' ? '，「自动退款」要在周四评审前定' : ''}。` }

  // ---------- 通用小部件 ----------
  function ring(pct, size = 44, sw = 3.5, label) {
    const r = (size - sw) / 2, c = 2 * Math.PI * r, off = c * (1 - pct / 100)
    return `<span class="ring" style="width:${size}px;height:${size}px;--sw:${sw}"><svg width="${size}" height="${size}"><circle class="bg" cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle class="fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(ringAnim ? c : off).toFixed(1)}" data-off="${off.toFixed(1)}"/></svg><span>${label ?? pct}</span></span>`
  }
  function diffCount(pr) { return `<span class="pm"><span class="a">+${pr.diff.filter((l) => l[0] === '+').length}</span> <span class="d">−${pr.diff.filter((l) => l[0] === '-').length}</span></span>` }
  function diffLines(lines) { let n = 118; return lines.map(([sg, t]) => `<div class="ln ${sg === '+' ? 'add' : sg === '-' ? 'del' : ''}"><span class="no">${sg === '-' ? '' : ++n}</span><span class="sg">${sg === ' ' ? '' : sg === '-' ? '−' : '+'}</span><span>${esc(t) || ' '}</span></div>`).join('') }
  const opened = (keys) => `<div class="opened">${keys.map((k) => { const t = tabInfo(k); return t ? `<button class="otab" data-act="open" data-k="${k}">${t.emoji ? `<span>${t.emoji}</span>` : ic(t.ic || 'doc')}${esc(t.title)}</button>` : '' }).join('')}</div>`
  const btnRow = (list) => `<div class="act-row">${list.map(([l, act, k, primary]) => `<button class="btn sm ${primary ? 'primary' : ''}" data-act="${act}" data-k="${k}" data-id="${k}" data-q="${k}">${l}</button>`).join('')}</div>`

  // ---------- 输入框 ----------
  const PH = {
    home: '问点什么，或者交给 LZX 去做……  / 调用方法，@ 引用文件或项目',
    chat: '回复，@ 引用文件或项目',
    thread: '在这条线里继续……  / 调用方法，@ 引用文档',
    project: '在这个项目里继续……  比如「起草问题定义卡」',
    doc: '说你想怎么改这篇……',
  }
  function cbar(kind, pid) {
    const fixed = ['thread', 'doc', 'project'].includes(kind) && pid
    const ctx = fixed ? proj(pid).name : S.ctx === 'all' ? '全部项目' : proj(S.ctx).name
    const ro = S.confirm === 'ro'
    return `<div class="cbar" data-kind="${kind}" data-pid="${pid || ''}"><button class="cbtn mode ${ro ? 'ro' : ''}" data-act="mode-menu">${ic(ro ? 'eye' : 'shield')}<span class="lbl">${ro ? '只读，不写入' : '写入前确认'}</span>${ic('chevD', 0, 'chev')}</button>${kind === 'doc' ? '' : `<button class="cbtn ctxb" data-act="${fixed ? 'noop' : 'ctx-menu'}">${ic('folder')}<span class="lbl">${esc(ctx)}</span>${fixed ? '' : ic('chevD', 0, 'chev')}</button>`}<button class="cbtn memb ${noMem() ? 'off' : ''}" data-act="mem-menu" data-pid="${pid || (S.ctx !== 'all' ? S.ctx : '')}">${ic('brain')}<span class="lbl">${noMem() ? '不带记忆' : '记忆 ' + memCount(pid || (S.ctx !== 'all' ? S.ctx : ''))}</span>${ic('chevD', 0, 'chev')}</button><span class="sp"></span>${kind === 'doc' ? '' : `<button class="cbtn modelb" data-act="model-menu">${ic('zap')}<span class="lbl">${D.model}</span> <span class="hint">${S.effort}</span>${ic('chevD', 0, 'chev')}</button>`}</div>`
  }
  function refreshBars() { $$('.cbar').forEach((b) => { b.outerHTML = cbar(b.dataset.kind, b.dataset.pid) }); const tag2 = $('.chat-head .ctx-tag'); if (tag2) tag2.textContent = S.ctx === 'all' ? '全部项目' : proj(S.ctx).name }
  function composer(kind, pid, ph) {
    return `<div class="composer"><div class="slash" hidden></div><div class="cbox" data-kind="${kind}">
      <button class="cplus" data-act="cplus" title="添加文件、截图或会议录音">${ic('plus')}</button>
      <textarea id="in-${kind}" rows="1" placeholder="${ph || PH[kind]}"></textarea>
      <button class="csend" data-act="send" data-kind="${kind}" aria-label="发送或语音输入">${ic('mic', 0, 'mic')}${ic('arrowUp', 0, 'up')}</button></div>
      ${cbar(kind, pid)}</div>`
  }
  // 输入 / 调用方法、@ 引用项目和文档，就地补全
  function slashItems(sym, q) {
    const f = q.toLowerCase()
    if (sym === '/') return D.skills.filter((k) => k.built && (k.cmd + k.name + k.id).toLowerCase().includes(f)).slice(0, 7).map((k) => ({ l: k.name, hint: k.cmd, ins: k.cmd + ' ', i: 'layers' }))
    const items = [...D.projects.map((p) => ({ l: p.emoji + ' ' + p.name, hint: '项目', ins: '@' + p.name + ' ', i: 'folder' })), ...D.projects.flatMap((p) => (D.docs[p.id] || []).map((d) => ({ l: plain(d.name), hint: p.name, ins: '@' + plain(d.name) + ' ', i: 'doc' })))]
    return items.filter((x) => x.l.toLowerCase().includes(f)).slice(0, 7)
  }
  function updateSlash(ta) {
    const box = ta.closest('.composer').querySelector('.slash'), m = /(^|\s)([/@])([^\s/@]*)$/.exec(ta.value.slice(0, ta.selectionStart))
    if (!m) { closeSlash(); return }
    const items = slashItems(m[2], m[3])
    if (!items.length) { closeSlash(); return }
    S.slash = { ta: ta.id, items, i: 0, start: m.index + m[1].length }
    box.hidden = false
    box.innerHTML = `<div class="sl-h">${m[2] === '/' ? '调用方法' : '引用项目或文档'}</div>` + items.map((x, i) => `<button class="sl-i ${i === 0 ? 'on' : ''}" data-act="slash-pick" data-i="${i}">${ic(x.i)}<span>${esc(x.l)}</span><span class="hint">${esc(x.hint)}</span></button>`).join('')
  }
  function closeSlash() { S.slash = null; $$('.slash').forEach((b) => { b.hidden = true; b.innerHTML = '' }) }
  function pickSlash(i) {
    const s = S.slash; if (!s) return
    const ta = $('#' + s.ta), x = s.items[i]; if (!ta || !x) return
    const end = ta.selectionStart, v = ta.value
    ta.value = v.slice(0, s.start) + x.ins + v.slice(end)
    closeSlash(); ta.closest('.cbox').classList.add('has'); ta.focus()
    const pos = s.start + x.ins.length; ta.setSelectionRange(pos, pos)
  }

  // ---------- 首页：只有对话 ----------
  const greet = () => (D.now.hour < 12 ? '上午好' : '下午好')
  const SUGGEST = [['今天要处理什么', 'sun'], ['评审 PRD v0.3', 'shield'], ['准备 14:00 对齐会', 'calendar'], ['打开退款相关文档', 'folder']]
  const suggest = (act = 'ask') => `<div class="suggest">${SUGGEST.map(([t, i]) => `<button class="chip" data-act="${act}" data-q="${t}">${ic(i)}${t}</button>`).join('')}</div>`
  function pHome() {
    const finals = D.projects.reduce((n, p) => n + (D.docs[p.id] || []).filter(isFinal).length, 0)
    return `<div class="home">
      <div class="hero">${orb('xl')}<h1 class="hello">${greet()}，${D.user.name}</h1><button class="brief-line" data-act="open" data-k="inbox" id="briefLine">${briefTyped ? esc(briefLine()) : ''}</button></div>
      ${composer('home')}${suggest()}
      <div class="home-foot">${ic('brain', 13)}<span>记得关于你的 ${D.mem.me.length} 条记忆、${D.projects.length} 个项目的记忆和 ${finals} 篇已定稿文档</span><span class="dotsep"></span>${ic('shield', 13)}<span>写入前都会先给你确认</span></div>
    </div>`
  }

  // ---------- 收件箱 ----------
  function irow({ icon, t, s, act, k = '', id = '', q = '', btn, tone = '' }) {
    return `<button class="irow" data-act="${act}" data-k="${k}" data-id="${id}" data-q="${esc(q)}"><span class="pic ${tone}">${ic(icon)}</span><span class="body"><span class="t1">${esc(t)}</span><span class="t2">${s}</span></span><span class="btn sm">${btn}</span></button>`
  }
  function todoRow(t) {
    const p = proj(t.project)
    return `<div class="todo ${t.done ? 'done' : ''}"><button class="check ${t.done ? 'on' : ''}" data-act="todo" data-id="${t.id}" aria-label="完成"></button><span class="body"><span class="t1">${esc(t.text)}</span><span class="t2">${t.hot && !t.done ? `<span class="hot">${ic('clock')}${esc(t.due)}</span>` : esc(t.due)} · ${p ? esc(p.name) : ''} · 来自${esc(t.src)}</span></span></div>`
  }
  function pInbox() {
    const pn = (pid) => { const p = proj(pid); return p ? `${p.emoji} ${esc(p.name)}` : '产品组' }
    const minuted = D.meetings.filter((m) => m.status === 'minuted')
    const confirm = minuted.map((m) => irow({ icon: 'mic', t: '纪要：' + m.title, s: `${pn(m.project)} · ${m.time} · ${m.minutes.decisions.length + m.minutes.todos.length} 条决策和待办候选，勾选后入库`, act: 'open', k: 'minutes:' + m.id, btn: '去确认' }))
    confirm.push(...D.proposals.filter((pr) => !(pr.kind === 'todos' && minuted.some((m) => m.id === pr.meeting))).map((pr) => pr.doc
      ? irow({ icon: 'diff', t: pr.title, s: `${pn(pr.project)} · 来自${esc(pr.from)} · 修订已写在文档里`, act: 'open-chg', id: pr.id, btn: '看修订' })
      : pr.kind === 'todos' ? irow({ icon: 'list', t: pr.title, s: `${pn(pr.project)} · 来自${esc(pr.from)}`, act: 'open', k: 'minutes:' + pr.meeting, btn: '去确认' })
        : irow({ icon: 'flag', t: pr.title, s: `${pn(pr.project)} · 来自${esc(pr.from)}`, act: 'proposal', id: pr.id, btn: '查看' })))
    if (D.mem.pending.length) confirm.push(irow({ icon: 'brain', t: `${D.mem.pending.length} 条记忆建议`, s: '从今天的对话和会议里提出，你确认后才记住', act: 'open', k: 'memory', btn: '去看', tone: 'mem' }))
    const decide = pendingOf().map((d) => irow({ icon: 'scale', t: d.q, s: `${pn(d.project)} · 截止 ${esc(d.due)}`, act: 'decide', id: d.id, btn: '去拍板', tone: 'warn' }))
    const fresh = [
      ...(D.weekly.W42.state === 'draft' ? [irow({ icon: 'report', t: '第 42 周周报草稿', s: '用本周已确认的决策、纪要和文档版本拼成 · 周五 17:00 定稿', act: 'open', k: 'weekly', btn: '打开' })] : []),
      ...D.radar.filter((r) => r.impact === 'high').map((r) => irow({ icon: 'radar', t: r.title, s: `${esc(r.who)} · ${r.time} · 和「${esc(proj(r.project).name)}」有关`, act: 'radar', id: r.id, btn: '看看' })),
      irow({ icon: 'sun', t: '晨间简报', s: '08:30 · 读了日历、妙记、竞品和 AI HOT · 5 条要点', act: 'ask', q: '今天有什么要我处理的？', btn: '问 LZX' }),
    ]
    const group = (title, n, rows, hint) => rows.length ? `<section class="ig"><div class="ig-h"><b>${title}</b><span class="n">${n}</span><span class="sp"></span><span class="faint">${hint}</span></div><div class="ilist">${rows.join('')}</div></section>` : ''
    const open = D.todos.filter((t) => !t.done)
    const all = confirm.length + decide.length
    return `<div class="inbox"><div class="page-h"><div><h1>收件箱</h1><p>LZX 在后台做完、需要你看一眼的事都在这里。首页只留对话，处理事情来这里。</p></div></div>
      ${all ? '' : `<div class="card empty">${ic('check')}要你确认和拍板的事都处理完了</div>`}
      ${group('等你确认', confirm.length, confirm, '不确认就不会写入')}
      ${group('等你拍板', decide.length, decide, 'AI 只给建议和依据')}
      ${group('新产出', fresh.length, fresh, '自动生成的草稿与情报')}
      <section class="ig"><div class="ig-h"><b>待办</b><span class="n todo-count">${open.length}</span><span class="sp"></span><span class="faint">来自会议、项目与情报</span></div><div class="ilist todos">${D.todos.slice(0, S.todosAll ? 99 : 5).map(todoRow).join('')}${D.todos.length > 5 ? `<button class="more-row" data-act="todos-all">${S.todosAll ? '收起' : `全部 ${D.todos.length} 项`}</button>` : ''}</div></section>
    </div>`
  }

  // ---------- 项目：文件夹 ----------
  const POCKET = 'M.005 .0923 Q.005 .0077 .06 .0077 H.345 Q.385 .0077 .41 .0462 L.495 .1769 Q.52 .2154 .56 .2154 H.94 Q.995 .2154 .995 .3 V.8308 Q.995 .9923 .89 .9923 H.11 Q.005 .9923 .005 .8308 Z'
  function folderArt(p) {
    const docs = D.docs[p.id] || []
    const papers = docs.slice(0, 3).map((d, i) => `<span class="paper paper${i}"><span class="ptitle">${esc(i === 0 ? p.name : plain(d.name))}</span>${i === 0 ? `<span class="pfile">${esc(plain(d.name))}</span>` : ''}</span>`).join('')
    return `<span class="fart"><svg class="fback" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path d="${POCKET}"/></svg><span class="papers">${papers}</span><svg class="pocket" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path d="${POCKET}"/></svg>${docs.length ? '' : `<span class="fempty">${esc(p.name)}</span>`}<span class="fcount">${ic('doc')}${docs.length} 篇文档</span></span>`
  }
  const folderCard = (p) => `<button class="fcard" data-act="folder-open" data-id="${p.id}" title="${esc(p.name)} · ${(D.docs[p.id] || []).length} 篇文档">${folderArt(p)}</button>`
  function pProjects() {
    return `<div class="page"><div class="page-h"><div><h1>项目</h1><p>每个项目是一个文件夹：文档、项目记忆、决策和对话都放在里面，对应磁盘上的 projects/&lt;项目名&gt;/。</p></div><span class="sp"></span><button class="btn primary" data-act="new-project">${ic('plus')}新建项目</button></div>
      <div class="folders big">${D.projects.map((p) => `<div class="fwrap">${folderCard(p)}<div class="fcap"><b>${p.emoji} ${esc(p.name)}</b><small>${p.noStages ? '方法建设' : esc(D.stages[p.stage].name)} · ${esc(p.last)}</small></div></div>`).join('')}
        <div class="fwrap"><button class="fcard" data-act="new-project" title="新建项目"><span class="fart add">${ic('plus', 26)}</span></button><div class="fcap"><b>新建项目</b><small>从一句想法开始</small></div></div></div></div>`
  }
  const STAGE_DOC = [['问题定义卡', 'SK-01'], ['用户研究结论', 'SK-03'], ['竞品分析', 'SK-06'], ['立项报告', 'SK-08'], ['PRD', 'SK-12'], ['评测方案', 'SK-15'], ['上线验收清单', 'SK-16'], ['迭代复盘', 'SK-17']]
  function stageStrip(p) {
    const sd = D.stageDocs[p.id] || []
    return `<div class="strip">${D.stages.map((s, i) => {
      const f = sd[i] && findDoc(sd[i]), st = f ? (isFinal(f.d) ? 'done' : 'doing') : 'none'
      return `<button class="sbtn ${st} ${i === p.stage ? 'cur' : ''}" data-act="stage" data-id="${p.id}" data-i="${i}" title="${f ? '打开 ' + esc(f.d.name) : '和 LZX 一起写「' + STAGE_DOC[i][0] + '」'}"><i></i><span class="sn">${s.name}</span><span class="sd ${f ? '' : 'add'}">${f ? esc(plain(f.d.name)) : '+ 一起写' + STAGE_DOC[i][0]}</span></button>`
    }).join('')}</div>`
  }
  function paperCard(d) {
    return `<button class="paper-card ${isFinal(d) ? 'final' : ''}" data-act="open" data-k="doc:${d.id}"><span class="pc-title">${ic(d.type === 'html' ? 'code' : 'doc', 14)}${esc(plain(d.name))}</span><span class="pc-prev">${esc(d.preview || '')}</span><span class="pc-foot">${docTag(d)}${isFinal(d) && !d.dirty ? `<span class="ref" title="对话默认引用这一版">${ic('spark', 11)}默认引用</span>` : `<span class="sp"></span><span class="faint">${esc(d.updated)}</span>`}</span></button>`
  }
  function pProject(pid) {
    const p = proj(pid), docs = D.docs[pid] || [], mem = D.mem.projects[pid] || [], memPend = D.mem.pending.filter((x) => x.project === pid).length
    const nx = p.next3.find((x) => !(x.act === 'decide' && decision(x.arg) && decision(x.arg).status !== 'pending'))
    const recs = Object.entries(VIEWS).map(([k, [l, i]]) => {
      const n = { decisions: D.decisions.filter((d) => d.project === pid).length, evidence: (D.evidence[pid] || []).length, reqs: (D.reqs[pid] || []).length, todos: D.todos.filter((t) => t.project === pid && !t.done).length }[k]
      const sub = k === 'decisions' && pendingOf(pid).length ? `${pendingOf(pid).length} 个待拍板` : k === 'todos' ? '未完成' : '条'
      return `<button class="rec" data-act="open" data-k="pv:${pid}:${k}"><span class="pic">${ic(i)}</span><span><b>${l} <span class="mono">${n}</span></b><small>${sub}</small></span></button>`
    }).join('')
    const threads = (D.threads[pid] || [])
    return `<div class="proj">
      <div class="ph2"><span class="mini-folder" aria-hidden="true">${folderArt(p)}</span><div class="ph2-b"><div class="eyebrow">项目文件夹 · projects/${esc(p.name)}/</div><h1>${esc(p.name)} ${healthTag(p)}${p.noStages ? '' : tag(D.stages[p.stage].name, 'accent')}</h1><p>${esc(p.goal)}</p>
        ${nx ? `<button class="nextline" data-act="${nx.act}" data-id="${nx.arg}" data-k="${nx.arg}">${ic('zap', 13)}下一步：<b>${esc(nx.text)}</b><span class="faint">${esc(nx.why)}</span>${ic('chevR', 12)}</button>` : ''}</div>
        <div class="p-actions"><button class="btn" data-act="open-thread" data-k="${pid}:main">${ic('chat')}主线对话</button><button class="btn primary" data-act="new-doc" data-id="${pid}">${ic('plus')}新建文档</button></div></div>
      ${p.noStages ? '' : `<div class="sec2-h">${ic('target', 14)}<span>梳理进度</span><span class="faint">每个阶段一份主文档；没写的点一下，和 LZX 边聊边写</span></div>${stageStrip(p)}`}
      <div class="sec2-h">${ic('doc', 14)}<span>文件</span><span class="faint">${docs.length} 篇 · 已定稿 ${docs.filter(isFinal).length} 篇，对话默认引用定稿版本</span></div>
      <div class="papers-grid">
        <button class="paper-card mem" data-act="mem-project" data-id="${pid}"><span class="pc-title">${ic('brain', 14)}项目记忆</span><ul class="pc-mem">${mem.slice(0, 4).map((m) => `<li>${esc(m.text)}</li>`).join('')}</ul><span class="pc-foot"><span>${mem.length} 条</span>${memPend ? tag(memPend + ' 条待确认', 'warn') : ''}<span class="sp"></span><span class="faint">每次对话自动带上</span></span></button>
        ${docs.map(paperCard).join('')}
        <button class="paper-card add" data-act="new-doc" data-id="${pid}">${ic('plus', 18)}<span>新建文档</span></button>
      </div>
      <div class="sec2-h">${ic('list', 14)}<span>记录</span><span class="faint">由会议、对话和情报确认后写入</span></div>
      <div class="recs">${recs}</div>
      <div class="sec2-h">${ic('chat', 14)}<span>对话</span><span class="sp"></span><button class="more" data-act="new-thread" data-id="${pid}">${ic('plus', 11)} 新专题</button></div>
      <div class="threads">${threads.length ? threads.map((t) => `<button class="lrow" data-act="open-thread" data-k="${pid}:${t.id}">${ic(t.pinned ? 'pin' : 'hash', 15)}<span class="body"><span class="t1">${t.pinned ? '主线' : '专题 · ' + esc(t.name)}</span><span class="t2">${t.msgs.length} 条消息${t.last ? ' · ' + esc(t.last) : ''}</span></span>${ic('arrowR', 14, 'go')}</button>`).join('') : '<div class="empty">还没有讨论，从主线开始</div>'}</div>
      <div class="p-composer">${composer('project', pid)}</div>
    </div>`
  }
  function pPv(pid, view) {
    const p = proj(pid)
    return `<div class="page"><div class="page-h"><div><button class="crumb" data-act="open" data-k="project:${pid}">${p.emoji} ${esc(p.name)} ${ic('chevR', 11)}</button><h1>${VIEWS[view][0]}</h1></div></div>${PT[view](p)}</div>`
  }

  // ---------- 记录：证据、决策、需求池、待办 ----------
  const COLS = { eval: '待评估', scope: '本版范围', dev: '开发中', live: '已上线' }
  D.reqs = { cs: [
    { id: 'q1', t: '订单状态查询', pr: 'P0', col: 'scope', src: '9 月数据' }, { id: 'q2', t: '转人工上下文交接', pr: 'P0', col: 'scope', src: '预评审会' },
    { id: 'q3', t: '物流异常安抚话术', pr: 'P1', col: 'scope', src: '访谈 #3' }, { id: 'q4', t: '建议回复一键修改', pr: 'P1', col: 'dev', src: '客服反馈' },
    { id: 'q5', t: 'FAQ 知识检索', pr: 'P0', col: 'live', src: '上一版本' }, { id: 'q6', t: '自动退款', pr: 'P2', col: 'eval', src: '竞品', note: '等待决策' },
    { id: 'q7', t: '多语言回复', pr: 'P2', col: 'eval', src: '销售反馈' }, { id: 'q8', t: '电话渠道', pr: 'P2', col: 'eval', src: '决策：首版不接', note: '已排除' },
  ] }
  const PT = { evidence: tEvidence, decisions: tDecisions, reqs: tReqs, todos: tTodos }
  function tEvidence(p) {
    const ev = D.evidence[p.id] || [], kinds = [['fact', '事实', 'check'], ['infer', '推断', 'bulb'], ['unknown', '未知', 'help']]
    const shown = S.evFilter === 'all' ? kinds : kinds.filter((k) => k[0] === S.evFilter)
    return `<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap"><div class="seg">${[['all', '全部', ev.length], ...kinds.map(([k, l]) => [k, l, ev.filter((e) => e.kind === k).length])].map(([k, l, n]) => `<button class="${S.evFilter === k ? 'on' : ''}" data-act="evf" data-v="${k}">${l}<span class="n">${n}</span></button>`).join('')}</div><span class="faint" style="font-size:12px">AI 在对话、会议和情报里发现的证据，经你确认后才入库</span></div>
      <div class="ev-board" style="${shown.length === 1 ? 'grid-template-columns:minmax(0,1fr)' : ''}">${shown.map(([k, l, i]) => { const list = ev.filter((e) => e.kind === k); return `<div class="ev-col"><h4>${tag(ic(i) + l, k)}${k === 'unknown' ? '<span class="faint" style="font-size:11.5px;font-weight:400">待验证</span>' : ''}<span class="n">${list.length}</span></h4>${list.map((e) => `<div class="ev ${k}"><p>${esc(e.text)}</p><small>${ic(k === 'unknown' ? 'target' : 'doc')}${esc(e.src)}${e.conf ? ` · 置信 ${e.conf}` : ''}</small></div>`).join('') || '<div class="empty" style="padding:20px">暂无</div>'}</div>` }).join('')}</div>`
  }
  function decCard(d) {
    if (d.status === 'pending') return `<div class="card dcard pending"><div class="row1">${tag('待拍板', 'warn')}<span class="faint" style="font-size:11.5px">截止 ${esc(d.due)}</span></div><h4>${esc(d.q)}</h4><div class="opts">${d.options.map((o) => tag(`${o.k} · ${esc(o.t)}${o.rec ? ' · AI 建议' : ''}`, o.rec ? 'accent' : '')).join('')}</div><div style="margin-top:10px"><button class="btn sm primary" data-act="decide" data-id="${d.id}">${ic('scale')}去决定</button></div></div>`
    const over = d.status === 'overturned'
    return `<div class="card dcard ${d.status}"><div class="row1">${tag(over ? '已推翻' : '已决定', over ? '' : 'good')}<span class="faint" style="font-size:11.5px">${esc(d.date)} · 思敏拍板</span></div><h4>${esc(d.q)}</h4><div class="chosen">${ic(over ? 'refresh' : 'check')}<span>${esc(d.chosen)}</span></div><p class="why">理由：${esc(d.why)}</p></div>`
  }
  function tDecisions(p) {
    const order = { pending: 0, decided: 1, overturned: 2 }, list = D.decisions.filter((d) => d.project === p.id).sort((a, b) => order[a.status] - order[b.status])
    return `<p class="faint" style="font-size:12px;margin-bottom:12px">每个关键判断都由你拍板；决定和理由记入日志，同时成为项目记忆。</p>${list.length ? `<div class="dlog">${list.map(decCard).join('')}</div>` : `<div class="card empty">${ic('scale')}还没有决策记录</div>`}`
  }
  function tReqs(p) {
    const reqs = D.reqs[p.id] || []
    return `<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap"><span class="faint" style="font-size:12px">拖动卡片调整状态；来自会议、访谈和竞品的需求先进入「待评估」</span><span class="sp"></span><button class="btn sm" data-act="method" data-id="SK-07">${ic('layers')}用「优先级与版本范围」排序</button></div>
      <div class="kb">${Object.entries(COLS).map(([k, l]) => { const list = reqs.filter((r) => r.col === k); return `<div class="kb-col" data-col="${k}"><h4>${l}<span class="n">${list.length}</span></h4>${list.map((r) => `<div class="kb-card" draggable="true" data-id="${r.id}"><b>${esc(r.t)}</b><div class="row1"><span class="prio ${r.pr}">${r.pr}</span>${tag('来自' + esc(r.src))}${r.note ? tag(esc(r.note), r.note === '已排除' ? '' : 'warn') : ''}</div></div>`).join('')}</div>` }).join('')}</div>`
  }
  function tTodos(p) {
    const list = D.todos.filter((t) => t.project === p.id)
    return `<section class="card" style="max-width:760px"><div class="card-h">${ic('list')}<h3>${esc(p.name)} 的待办</h3><span class="sp"></span><button class="btn sm" data-act="toast" data-msg="原型：添加待办">${ic('plus')}添加</button></div><div class="card-b">${list.length ? list.map(todoRow).join('') : '<div class="empty">没有待办</div>'}</div></section>`
  }

  // ---------- 记忆卡片 ----------
  D.memCards = {}
  function newMemCard(pid, texts, src) { const id = 'mc' + Date.now() + Math.random().toString(36).slice(2, 5); D.memCards[id] = { project: pid, items: texts.map((t) => ({ text: t, on: true })), state: 'pending', src }; return id }
  function memCardHTML(id) {
    const c = D.memCards[id], p = proj(c.project)
    if (c.state === 'saved') return `<div class="memcard done">${ic('brain')}<span>已记入「${p.emoji} ${esc(p.name)}」的项目记忆 · ${c.items.filter((x) => x.on).length} 条</span><button class="lnk" data-act="mem-project" data-id="${p.id}">查看</button></div>`
    if (c.state === 'skipped') return `<div class="memcard done rej">${ic('x')}<span>这次没有记入记忆</span></div>`
    return `<div class="memcard"><div class="mc-h">${ic('brain')}<b>记入「${p.emoji} ${esc(p.name)}」的项目记忆？</b></div>${c.items.map((it, i) => `<button class="mc-it" data-act="mc-toggle" data-id="${id}" data-i="${i}"><span class="check ${it.on ? 'on' : ''}"></span><span>${esc(it.text)}</span></button>`).join('')}<div class="mc-f"><span class="faint src">来源：${esc(c.src)}</span><span class="sp"></span><button class="btn sm ghost" data-act="mc-skip" data-id="${id}">不用</button><button class="btn sm primary" data-act="mc-save" data-id="${id}">${ic('check')}记住</button></div></div>`
  }
  const refreshCard = (id) => $$(`[data-mcw="${id}"]`).forEach((w) => { w.innerHTML = memCardHTML(id) })
  function memNoteHTML(id) {
    const m = D.mem.me.find((x) => x.id === id)
    return m ? `<div class="memnote">${ic('brain')}<span>已记住：${esc(m.text)}</span><button class="lnk" data-act="mem-undo" data-id="${id}">撤销</button></div>` : `<div class="memnote off">${ic('undo')}<span>已撤销，没有记住</span></div>`
  }
  function rememberMe(text) { const id = 'u' + Date.now(); D.mem.me.unshift({ id, kind: '刚记住', text, src: '对话 · 刚刚', fresh: true }); return id }

  // ---------- 对话 ----------
  function msgHTML(m) {
    if (m.role === 'user') return `<div class="msg user"><div class="bubble">${esc(m.text)}</div></div>`
    const k = m.skill ? skill(m.skill) : null
    return `<div class="msg ai">${orb('sm')}<div class="ai-body">${k ? `<span class="skill-badge">${ic('layers')}${k.id} ${esc(k.name)}</span>` : ''}${m.steps ? `<div class="steps">${m.steps.map((s) => `<span class="step ${/^带上记忆|^应用记忆/.test(s) ? 'memstep' : ''}">${ic(/^带上记忆|^应用记忆/.test(s) ? 'brain' : 'check')}${esc(s)}</span>`).join('')}</div>` : ''}<div class="ai-text">${m.html}</div>${tail(m)}</div></div>`
  }
  const tail = (m) => `${m.proposal ? proposalCard(m.proposal) : ''}${m.memCard ? `<div data-mcw="${m.memCard}">${memCardHTML(m.memCard)}</div>` : ''}${m.memNote ? memNoteHTML(m.memNote) : ''}${m.extra || ''}`
  function proposalCard(id) {
    const pr = proposal(id)
    if (!pr) { const rej = resolved[id] === 'rejected'; return `<div class="proposal done ${rej ? 'rej' : ''}"><div class="row1">${ic(rej ? 'x' : 'check', 14)}<b>${rej ? '已拒绝，原文没有改动' : '已接受，写入了文件'}</b></div></div>` }
    const go = pr.doc ? `<button class="btn sm primary" data-act="open-chg" data-id="${pr.id}">${ic('eye')}在文档里看修订</button>` : `<button class="btn sm primary" data-act="proposal" data-id="${pr.id}">${ic('eye')}查看并确认</button>`
    return `<div class="proposal"><div class="row1">${ic('diff', 14)}<b>${esc(pr.title)}</b>${pr.diff ? diffCount(pr) : ''}</div><div class="file">${esc(pr.file || '')} · 需要你确认后才会写入</div><div class="acts">${go}<button class="btn sm ghost" data-act="reject" data-id="${pr.id}">拒绝</button></div></div>`
  }
  const THREAD_SUGGEST = [['这个项目现在最该推进什么', 'target'], ['起草问题定义卡', 'doc'], ['竞品有什么新动作', 'radar']]
  const chatEmpty = (kind) => kind === 'thread'
    ? `<div class="chat-empty">${orb('xl')}<h3>开始这条讨论</h3><p>先聊清楚；要写成文档时说「起草……」，文档会开在旁边，我们边聊边写。</p><div class="suggest">${THREAD_SUGGEST.map(([t, i]) => `<button class="chip" data-act="ask-here" data-q="${t}">${ic(i)}${t}</button>`).join('')}</div></div>`
    : `<div class="chat-empty">${orb('xl')}<h3>想让我做点什么？</h3><p>我能读你的项目、会议和情报，帮你打开文件、整理分页、改设置；写入项目前会先给你确认，对外发送一律不做。</p>${suggest('ask-here')}</div>`
  function pChat(key) {
    const [kind, a, b] = key.split(':')
    let head, msgs, foot
    if (kind === 'thread') {
      const p = proj(a), th = thread(a, b)
      head = `<span>${p.emoji}</span><span class="ttl">${esc(p.name)}</span>${(D.threads[a] || []).map((t) => `<button class="tchip ${t.id === th.id ? 'on' : ''}" data-act="swap" data-k="thread:${a}:${t.id}">${ic(t.pinned ? 'pin' : 'hash')}${t.pinned ? '主线' : esc(t.name)}</button>`).join('')}<button class="tchip" data-act="new-thread" data-id="${a}">${ic('plus')}专题</button><span class="sp"></span><button class="btn sm ghost" data-act="open" data-k="project:${a}">${ic('folderOpen')}项目文件夹</button>`
      msgs = th.msgs; foot = composer('thread', a)
    } else {
      const c = D.chats[a]
      head = `<span class="ttl">${esc(c.title)}</span><span class="tag ctx-tag">${S.ctx === 'all' ? '全部项目' : esc(proj(S.ctx).name)}</span><span class="sp"></span><span class="faint" style="font-size:11.5px">可以让 LZX 找文件、开关分页、改设置、记住偏好</span>`
      msgs = c.msgs; foot = composer('chat')
    }
    return `<div class="chat-page"><div class="chat-head">${head}</div><div class="chat-scroll" id="chatScroll"><div class="chat-col" id="msgs">${msgs.length ? msgs.map(msgHTML).join('') : chatEmpty(kind)}</div></div><div class="chat-foot">${foot}</div></div>`
  }
  async function streamInto(m, boxSel = '#msgs', scrollSel = '#chatScroll') {
    const box = $(boxSel), scroller = $(scrollSel); if (!box) return
    const end = () => { if (scroller) scroller.scrollTop = scroller.scrollHeight }
    const k = m.skill ? skill(m.skill) : null
    const el = document.createElement('div'); el.className = 'msg ai'
    el.innerHTML = `${orb('sm busy')}<div class="ai-body">${k ? `<span class="skill-badge">${ic('layers')}${k.id} ${esc(k.name)}</span>` : ''}<div class="steps"></div><div class="ai-text"><p class="caret"></p></div></div>`
    box.appendChild(el); end()
    const steps = el.querySelector('.steps')
    for (const s of m.steps || []) {
      const mem = /^带上记忆|^应用记忆/.test(s)
      steps.insertAdjacentHTML('beforeend', `<span class="step ${mem ? 'memstep' : ''}"><span class="spin"></span>${esc(s)}</span>`)
      end(); await wait(480)
      const sp = steps.lastElementChild.querySelector('.spin'); if (sp) sp.outerHTML = ic(mem ? 'brain' : 'check')
    }
    for (const op of m.do || []) runOp(op)
    const plainText = textOf(m.html), out = el.querySelector('.caret')
    for (let i = 0; i <= plainText.length; i += 3) { out.textContent = plainText.slice(0, i); if (i % 24 === 0) end(); await wait(14) }
    el.querySelector('.ai-text').innerHTML = m.html
    el.querySelector('.ai-body').insertAdjacentHTML('beforeend', tail(m))
    el.querySelector('.orb').classList.remove('busy'); end()
    if (m.then) { await wait(500); m.then.forEach(runOp) }
  }
  function runOp(op) {
    const [type, a, b] = op
    if (type === 'open') addTabs(a)
    if (type === 'go') activate(a)
    if (type === 'cowrite') cowrite(a, b)
    if (type === 'chg') { const pr = proposal(a); if (pr && pr.doc.startsWith('weekly:')) S.weekly = pr.doc.slice(7); refreshDocMain(); renderSide(); renderTop(); flashChg(a) }
    if (type === 'close-others') { S.tabs = S.tabs.filter((k) => k === 'home' || k === S.active); save(); renderSide() }
    if (type === 'setting') { S.undo = [a, S[a]]; S[a] = b; save(); toast('设置已更新：⌘ + Enter 发送') }
    if (type === 'pin') { if (!S.pins.includes(a)) S.pins.push(a); save(); renderSide(); const el = $(`.pin[data-k="${CSS.escape(a)}"]`); if (el) el.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 420 }) }
  }
  function newChat(text) {
    const cur = S.active.split(':')
    if (cur[0] === 'chat' && D.chats[cur[1]] && !D.chats[cur[1]].msgs.length) { if (text) sendIn('chat', text); else { const ta = $('#in-chat'); if (ta) ta.focus() } return }
    const same = text && Object.keys(D.chats).find((id) => D.chats[id].msgs[0] && D.chats[id].msgs[0].text === text)
    if (same) { activate('chat:' + same); return }
    const spare = S.tabs.find((k) => k.startsWith('chat:') && D.chats[k.slice(5)] && !D.chats[k.slice(5)].msgs.length)
    if (spare) { activate(spare); if (text) setTimeout(() => sendIn('chat', text), S.reduced ? 0 : 200); return }
    const id = 'c' + Date.now()
    D.chats[id] = { title: text ? text.slice(0, 18) : '新对话', msgs: [] }
    D.recent.unshift('chat:' + id)
    activate('chat:' + id)
    if (text) setTimeout(() => sendIn('chat', text), S.reduced ? 0 : 200)
  }
  const splitPid = (key) => { const [k, a] = key.split(':'); if (k === 'doc') { const f = findDoc(a); return f ? f.p.id : '' } if (k === 'minutes') return meeting(a).project || ''; return '' }
  const memStep = (pid) => pid && proj(pid) ? `带上记忆 · ${proj(pid).name} ${(D.mem.projects[pid] || []).length} 条、关于你 ${D.mem.me.length} 条` : `带上记忆 · 关于你 ${D.mem.me.length} 条`
  async function sendIn(kind, given) {
    const ta = $('#in-' + kind), text = (given || (ta ? ta.value : '')).trim()
    if (!text) return
    closeSlash()
    if (ta) { ta.value = ''; ta.style.height = ''; ta.closest('.cbox').classList.remove('has') }
    if (kind === 'home') return newChat(text)
    if (kind === 'project') { const pid = S.active.split(':')[1]; activate(ensureMain(pid)); setTimeout(() => sendIn('thread', text), S.reduced ? 0 : 200); return }
    const [, a, b] = S.active.split(':')
    let list, pid = '', boxSel = '#msgs', scrollSel = '#chatScroll', r
    if (kind === 'doc') { if (S.editing[S.active]) saveEdit(S.active, true); list = D.docChats[S.active] = D.docChats[S.active] || []; pid = splitPid(S.active); boxSel = '#dmsgs'; scrollSel = '#dscroll' }
    else if (kind === 'thread') { list = thread(a, b).msgs; pid = a }
    else {
      list = D.chats[a].msgs; pid = S.ctx !== 'all' ? S.ctx : ''
      if (D.chats[a].title === '新对话') { D.chats[a].title = text.slice(0, 18); renderSide(); renderTop(); const h = $('.chat-head .ttl'); if (h) h.textContent = D.chats[a].title }
    }
    const box = $(boxSel); if (!box) return
    const um = { role: 'user', text }; list.push(um)
    const empty = box.querySelector('.chat-empty, .dempty'); if (empty) empty.remove()
    box.insertAdjacentHTML('beforeend', msgHTML(um))
    const ms = memStep(pid)
    r = kind === 'doc' ? cannedDoc(S.active, text) : kind === 'thread' ? cannedProject(text, proj(a)) : cannedAsk(text)
    r = applyMode(r)
    if (!noMem() && !r.noMem) r.steps = [ms, ...(r.steps || [])]
    if (kind === 'doc' && r.made) { um.ok = true; $$('.dsug .chip').forEach((c) => { if (c.dataset.q === text) c.remove() }); const next = $('.dsug .chip'), din = $('#in-doc'); if (din) din.placeholder = next ? `说你想怎么改，比如：${next.dataset.q}` : PH.doc }
    if (r.memNote || r.made) refreshBars()
    list.push(r)
    if (kind === 'thread') thread(a, b).last = '刚刚'
    await streamInto(r, boxSel, scrollSel)
  }
  function applyMode(r) {
    if (S.confirm === 'ro' && r.proposal) { delete r.proposal; r.html += '<p class="faint">当前是只读模式，所以没有起草写入提案；切回「写入前确认」后我再起草。</p>' }
    return r
  }
  const REMEMBER = /^(记住|记一下|帮我记)[：:，,\s]*/
  function briefCard() {
    const items = [['拍板', 'warn', '「自动退款」要在周四评审前定', 'decide', 'd1'], ['修订', 'accent', 'PRD §4.3 转人工的修改等你接受', 'open-chg', 'p1'], ['纪要', 'accent', '预评审纪要：1 个决策候选、2 条待办', 'open', 'minutes:m2'], ['日历', 'info', '14:00 和陈曦对齐评测口径，材料已备好', 'meeting', 'm3'], ['竞品', 'bad', 'Nimbus Desk 2.0：退款仍需人工确认，支持方案 A', 'radar', 'r1']]
      .filter(([, , , act, id]) => act !== 'open-chg' || proposal(id)).filter(([, , , act, id]) => act !== 'decide' || (decision(id) && decision(id).status === 'pending')).filter(([, , , act, id]) => !String(id).startsWith('minutes:') || meeting(id.slice(8)).status === 'minuted')
    return `<div class="bcard">${items.map(([s, tone, t, act, id]) => `<button class="lrow" data-act="${act}" data-id="${id}" data-k="${id}"><span class="tag srctag ${tone}">${s}</span><span class="body"><span class="t1">${esc(t)}</span></span>${ic('arrowR', 14, 'go')}</button>`).join('')}</div>`
  }
  function cannedAsk(text) {
    const named = D.projects.find((p) => text.includes(p.name))
    if (REMEMBER.test(text) || /以后.*(都|统一|一律)/.test(text)) {
      const what = text.replace(REMEMBER, '')
      if (named) { const cid = newMemCard(named.id, [what], '对话 · 刚刚'); return { role: 'ai', steps: ['判断记忆归属 · 项目'], html: `<p>这条和「${esc(named.name)}」有关，记进项目记忆前先给你确认：</p>`, memCard: cid } }
      return { role: 'ai', steps: ['判断记忆归属 · 关于你'], html: '<p>记住了。这是你的个人偏好，只影响我怎么做事，所以直接记下；不对可以撤销。</p>', memNote: rememberMe(what), extra: btnRow([['查看记忆', 'open', 'memory']]) }
    }
    if (/沉淀|做成方法|变成方法/.test(text)) {
      if (S.confirm === 'ro') return { role: 'ai', steps: ['回看 今天两场会的处理过程'], html: '<p>可以沉淀成「会后纪要整理」方法：输入妙记和项目记忆，产出结论、决策候选和待办候选。当前是只读模式，我先不建草稿。</p>' }
      const id = skillDraft()
      return { role: 'ai', steps: ['回看 今天两场会的处理过程', '对照 方法地图 · 推动落地'], html: '<p>好，我把今天「会后纪要 → 决策和待办 → 入库」的做法起成了方法草稿 SK-19，放在「AI能力建设」里，已经在分页里打开。</p><p>你在文档旁边接着跟我改；定稿后它会出现在方法地图里，任何对话里输入 <b>/aipm-meeting-minutes</b> 就能调用。</p>', do: [['open', ['doc:' + id]]], extra: opened(['doc:' + id]) }
    }
    if (named && /推进|下一步|该做/.test(text)) return { role: 'ai', steps: [`读取 ${named.name} 的梳理进度`, '读取 决策、证据与待办'], html: `<p>「${esc(named.name)}」现在最该推进的事：</p><ol>${named.next3.map((x) => `<li><b>${esc(x.text)}</b>：${esc(x.why)}</li>`).join('')}</ol>`, extra: btnRow([['打开项目文件夹', 'open', 'project:' + named.id, true]]) }
    if (/退款/.test(text) && /打开|找|文档/.test(text)) {
      const keys = ['doc:prd', 'doc:interviews', 'doc:comp']
      return { role: 'ai', steps: ['搜索 5 个项目文件夹', '匹配到 3 篇文档、1 份妙记', '在分页中打开 3 篇文档'], html: '<p>找到 3 篇和「退款」有关的文档，已经在左侧分页里打开：</p><ul><li><b>PRD v0.3</b>：§3 写了不含自动退款，§4.2 流程里还有退款节点</li><li><b>访谈纪要合集</b>：周航说「最怕 AI 自己给用户退钱」</li><li><b>竞品分析</b>：需要按 Nimbus Desk 新版本更新退款部分</li></ul><p>另外，预评审妙记 11:05 也提到了这件事，它还在收件箱里等你拍板。</p>', do: [['open', keys]], extra: opened(keys) + btnRow([['去拍板', 'decide', 'd1']]) }
    }
    if (/发送方式|⌘ ?Enter|回车/i.test(text)) return { role: 'ai', steps: ['修改设置 · 发送方式'], html: '<p>已改为 <b>⌘ + Enter 发送</b>，Enter 换行。这是工作台偏好，不涉及项目文件，所以直接改了；不想要可以撤销。</p>', do: [['setting', 'sendMode', 'mod']], extra: btnRow([['撤销', 'undo-setting', '', false], ['打开设置', 'open', 'settings']]), noMem: true }
    if (/关掉|关闭/.test(text) && /分页/.test(text)) return { role: 'ai', steps: ['整理分页'], html: '<p>已关掉其他分页，只保留首页和当前对话。</p>', do: [['close-others']], noMem: true }
    if (/固定|收藏/.test(text) && S.pins.length >= 11) return { role: 'ai', steps: ['检查常用'], html: '<p>常用已经满 11 个了，先在左上角取消一个，我再帮你固定。</p>', noMem: true }
    if (/固定|收藏/.test(text)) return { role: 'ai', steps: ['固定到常用'], html: '<p>已把「评测口径草案」固定到左上角常用，下次一键打开。</p>', do: [['pin', 'doc:eval']], noMem: true }
    if (/两场会|会议|纪要|待办/.test(text)) return { role: 'ai', steps: ['读取 飞书日历 · 今天 4 场', '读取 飞书妙记 · 2 份就绪', '整理 决策与待办候选'], html: '<p>今天上午两场会都已出纪要：</p><ul><li><b>客服 Agent 小组站会</b>：3 条待办候选（评测口径、交接界面、接口压测）。</li><li><b>PRD v0.3 预评审</b>：3 条结论，1 个决策候选「首版不做自动退款」，2 条待办。</li></ul><p>这些都<b>还没入库</b>。纪要打开后左边是草稿、右边可以接着跟我改，勾选后确认入库。</p>', extra: btnRow([['打开预评审纪要', 'open', 'minutes:m2', true], ['打开站会纪要', 'open', 'minutes:m1']]) }
    if (/今天有什么|今天要处理|简报|要我处理|收件箱/.test(text)) return { role: 'ai', steps: ['读取 晨间简报 08:30', '读取 收件箱 · ' + inboxCount() + ' 件'], html: '<p>今天 4 场会，上午两场已经出纪要。要你处理的事，按紧急程度排：</p>', extra: briefCard() + btnRow([['打开收件箱', 'open', 'inbox', true]]) }
    if (/PRD|评审|审查/i.test(text)) return { role: 'ai', skill: 'SK-12', steps: ['读取 PRD-智能客服Agent.md', '对照审查清单', '交叉检查 妙记与决策'], html: `<p>PRD v0.3 还有 ${D.review.issues.filter((i) => !i.resolved).length} 个问题，<b>${D.review.issues.filter((i) => !i.resolved && i.level === 'block').length} 个阻塞</b>：</p><ol>${D.review.issues.filter((i) => !i.resolved).slice(0, 3).map((i) => `<li><b>${i.where} ${esc(i.title)}</b>：${esc(i.detail)}</li>`).join('')}</ol><p>打开 PRD，右边就是我们的对话，说一句我就在文档里写修订。</p>`, extra: btnRow([['打开 PRD 边聊边改', 'open-doc', 'prd', true], ['去拍板', 'decide', 'd1']]) }
    if (/竞品|资讯|动作|情报|新闻/.test(text)) return { role: 'ai', steps: ['读取 AI HOT 今日精选', '检查 3 个竞品的 12 个来源'], html: '<p>和你相关的有三条：</p><ol><li><b>Nimbus Desk Agent 2.0</b>：退款仍需人工二次确认，支持「自动退款」的方案 A。<span class="tag fact">事实</span></li><li><b>EchoNote</b> 上线会后自动派发待办：会议纪要助手的差异化要换角度。<span class="tag infer">推断</span></li><li><b>新一代推理模型降价约 40%</b>：知识库问答的成本测算可以更新。</li></ol>', extra: btnRow([['打开情报', 'open', 'radar', true]]) }
    if (/周报/.test(text)) return { role: 'ai', steps: ['汇总 本周已入库的 4 份纪要', '汇总 3 个决策与 11 次文档定稿或更新'], html: '<p>本周周报草稿已更新，一句话：<b>智能客服 Agent 完成预评审，本周关键是定评测口径与退款边界，周四正式评审。</b></p><p>草稿只用确认过的内容；打开后可以边聊边改，定稿前不会保存。第一期不发送到飞书。</p>', extra: btnRow([['打开周报', 'open', 'weekly', true]]) }
    if (/访谈/.test(text) && /准备|16:30/.test(text)) return { role: 'ai', skill: 'SK-03', steps: ['读取 飞书日历 · 16:30', '读取 访谈提纲-项目经理.md', '读取 访谈记录 #1-#3.md'], html: '<p>16:30 的访谈 #4 对象是项目经理，提纲已就绪。建议重点验证两件事：</p><ol><li>会后派发待办现在花多久、卡在哪一步？<span class="tag unknown">未知</span></li><li>如果待办自动派发，最担心什么（责任人错、遗漏）？</li></ol><p>前 3 场里「会后派发待办」是最高频诉求，这次请对方讲最近一次真实会议的经过，不要问「你需要吗」。</p>', extra: btnRow([['打开访谈提纲', 'open-doc', 'mn-outline', true]]) }
    if (/准备|下午|14|会前/.test(text)) return { role: 'ai', steps: ['读取 飞书日历 · 14:00', '读取 评测口径草案.md', '读取 妙记 · 预评审 11:21'], html: '<p>14:00 和陈曦对齐评测集口径，建议按三个分歧点走：</p><ol><li><b>样本来源</b>：真实工单抽样还是人工构造？长尾意图怎么覆盖？</li><li><b>判定标准</b>：事实正确，还是「客服无需修改即可发送」？</li><li><b>评测人</b>：客服主管抽检还是算法标注？</li></ol><p>评测体系的方法还没补齐，我不替你定标准；会后我会生成纪要草稿。</p>', extra: btnRow([['打开评测口径草案', 'open-doc', 'eval', true]]) }
    return { role: 'ai', steps: ['理解你的问题', '检索项目、会议与情报'], html: '<p>（原型示例回复）真实版本会调用 DeepSeek，结合你的项目、会议、情报和记忆回答，并标注事实、推断和未知。涉及写入时先给你预览；对外发送一律不做。</p>' }
  }
  function cannedProject(text, p) {
    if (REMEMBER.test(text)) { const cid = newMemCard(p.id, [text.replace(REMEMBER, '')], '主线对话 · 刚刚'); return { role: 'ai', steps: ['判断记忆归属 · 项目'], html: '<p>记进项目记忆前先给你确认：</p>', memCard: cid } }
    if (/起草|写成文档|一起写|问题定义/.test(text) && !p.noStages) {
      const sd = D.stageDocs[p.id] || [], i = /问题定义/.test(text) ? 0 : Math.max(0, sd.findIndex((x) => !x))
      if (sd[i] && findDoc(sd[i])) return { role: 'ai', steps: ['读取 梳理进度'], html: `<p>「${esc(STAGE_DOC[i][0])}」已经有了，我把它打开了，文档旁边就是我们的对话，接着说要改哪里。</p>`, then: [['go', 'doc:' + sd[i]]] }
      if (S.confirm === 'ro') return { role: 'ai', steps: ['读取 梳理进度'], html: `<p>可以按「${esc(skill(STAGE_DOC[i][1]).name)}」方法写「${STAGE_DOC[i][0]}」：${esc(skill(STAGE_DOC[i][1]).q)}</p><p class="faint">当前是只读模式，我不新建文档；切回「写入前确认」后再说一次，我把它打开在对话旁边。</p>` }
      return { role: 'ai', skill: STAGE_DOC[i][1], steps: ['读取 梳理进度', `应用方法 · ${skill(STAGE_DOC[i][1]).name}`], html: `<p>好，我新建「${STAGE_DOC[i][0]}」并打开它，文档旁边就是我们的对话。我先按项目记忆起一版，你看哪里不对直接说。</p>`, then: [['cowrite', p.id, i]] }
    }
    if (/推进|下一步|该做/.test(text)) return { role: 'ai', steps: [`读取 ${p.name} 的梳理进度`, '读取 决策、证据与待办'], html: `<p>「${esc(p.name)}」现在最该推进的事：</p><ol>${p.next3.map((x) => `<li><b>${esc(x.text)}</b>：${esc(x.why)}</li>`).join('')}</ol>` }
    if (/竞品|nimbus|对手/i.test(text)) return { role: 'ai', skill: 'SK-06', steps: ['读取 竞品监控 · 今天 09:00', '读取 竞品分析-客服Agent.md'], html: '<p>今天最相关的是 Nimbus Desk Agent 2.0：退款仍需人工二次确认。<span class="tag fact">事实</span></p><p>对你的影响：支持「自动退款」决策的方案 A；竞品分析里退款与转人工两节需要更新。打开竞品分析，在旁边跟我说「按 Nimbus 2.0 更新」，我直接写修订。</p>', extra: btnRow([['打开竞品分析', 'open-doc', 'comp', true]]) }
    if (/评测|准确率|口径/.test(text)) return { role: 'ai', steps: ['读取 评测口径草案.md', '读取 妙记 · 预评审 11:21'], html: '<p>评测体系的方法还没补齐，我先不替你定标准。</p><p>14:00 建议先定三件事：样本来源、判定标准、评测人。<span class="tag unknown">未知</span> 长尾意图覆盖率需要陈曦给数据。</p>' }
    if (p.id === 'cs' && proposal('p1')) return { role: 'ai', skill: 'SK-12', steps: ['读取 PRD-智能客服Agent.md', '对照审查清单'], html: '<p>§4.3 的修订已经写在 PRD 里了，还在等你接受。接受后我再继续补 §6 的超时兜底。</p>', proposal: 'p1' }
    const finals = (D.docs[p.id] || []).filter(isFinal).map((d) => plain(d.name))
    return { role: 'ai', steps: [finals.length ? `读取 已定稿文档 · ${finals.slice(0, 2).join('、')}${finals.length > 2 ? ' 等' : ''}` : '检索项目文档', '检索证据板'], html: `<p>（原型示例回复）我会先在「${esc(p.name)}」的已定稿文档、项目记忆和证据里找依据，区分事实、推断和未知；需要写成文档时，说「起草……」，文档会开在旁边。</p>` }
  }
  D.chats = {}
  ;[['c1', '今天上午两场会的待办', '今天上午两场会有什么要我处理的？'], ['c2', '找出所有退款相关文档', '帮我找出所有和退款有关的文档，打开它们'], ['c3', '本周周报草稿', '起草本周周报']].forEach(([id, title, q]) => {
    const r = cannedAsk(q); delete r.do
    D.chats[id] = { title, msgs: [{ role: 'user', text: q }, r] }
  })
  D.recent = ['chat:c1', 'thread:cs:main', 'chat:c2', 'thread:cs:comp', 'thread:mn:main', 'chat:c3', 'thread:cs:eval', 'thread:cs:refund']

  // ---------- 文档：边聊边改 ----------
  function docSrc(id) { if (id === 'prd') return D.prd; if (id.startsWith('weekly:')) return D.weekly[id.slice(7)].html; return D.docBodies[id] }
  function setDocSrc(id, html) { if (id === 'prd') D.prd = html; else if (id.startsWith('weekly:')) D.weekly[id.slice(7)].html = html; else D.docBodies[id] = html }
  const placeholderDoc = (d, p) => `<h1>${esc(plain(d.name))}</h1><p class="meta">示例文档</p><p>原型只展示部分文档正文。真实版本读取 projects/${esc(p.name)}/ 里的文件，外部修改约 2 秒内刷新。</p><!--end-->`
  function tracked(id, html) {
    for (const pr of editsFor(id)) {
      const t = pr.block ? 'div' : 'span', del = pr.find.startsWith('<!--') || pr.find.includes('class="ph"') ? '' : pr.find
      html = html.replace(pr.find, `<${t} class="chg ${pr.block ? 'blk' : 'inl'}" data-chg="${pr.id}">${del ? `<${t} class="c-del">${del}</${t}>` : ''}<${t} class="c-ins">${pr.html}</${t}><span class="c-bar"><span class="who">${orb('xs')}LZX · ${esc(pr.from)}</span><button class="c-ok" data-act="accept" data-id="${pr.id}">${ic('check')}接受</button><button class="c-no" data-act="reject" data-id="${pr.id}">${ic('x')}拒绝</button></span></${t}>`)
    }
    return html
  }
  const sideOf = (key) => S.side[key] || (innerWidth > 760 ? 'chat' : 'off')
  const sideBtn = (key) => sideOf(key) === 'off' ? `<button class="btn sm" data-act="side" data-v="chat">${ic('chat')}和 LZX 改</button>` : ''
  function split(key, mainHTML) {
    const side = sideOf(key)
    return `<div class="split ${side === 'off' ? 'noside' : ''}"><div class="doc-main" id="docMain">${mainHTML}</div>${side === 'off' ? '' : `<aside class="dside" id="dside">${sideHTML(key, side)}</aside>`}</div>`
  }
  function sideHTML(key, side) {
    const open = D.review.issues.filter((i) => !i.resolved).length, review = key === 'doc:prd'
    return `<div class="dside-h"><div class="seg sm"><button class="${side === 'chat' ? 'on' : ''}" data-act="side" data-v="chat">${ic('chat')}和 LZX 改</button>${review ? `<button class="${side === 'review' ? 'on' : ''}" data-act="side" data-v="review">${ic('shield')}评审<span class="n" id="revN">${open}</span></button>` : ''}</div><span class="sp"></span><button class="ibtn sm" data-act="side" data-v="off" title="收起">${ic('panelR')}</button></div>${side === 'review' ? reviewPanel() : dchat(key)}`
  }
  const DOC_SUGGEST = { 'doc:prd': ['补上 §6 的模型超时兜底', '给 §7 的指标补上基线', '评审一遍，看还缺什么'], 'doc:sales-s0': ['使用者主要是电话销售', '「高意向」先写成：主动问价格或要方案'], 'doc:ai-sk19': ['步骤里加上：先对齐上次会议的待办', '记住：纪要不对外发送'], weekly: ['风险写具体一点', '记住：以后周报的项目进展用表格'], minutes: ['把王磊的意见单独列出来', '待办都写清责任人和截止日'] }
  const docSuggest = (key) => DOC_SUGGEST[key] || DOC_SUGGEST[key.split(':')[0]] || ['把这篇精简一下', '和已定稿的文档有没有矛盾？']
  function dchat(key) {
    const msgs = D.docChats[key] || [], asked = new Set(msgs.filter((m) => m.role === 'user' && m.ok).map((m) => m.text))
    const left = docSuggest(key).filter((t) => !asked.has(t))
    return `<div class="dchat"><div class="dscroll" id="dscroll"><div id="dmsgs">${msgs.length ? msgs.map(msgHTML).join('') : `<div class="dempty">${orb('lg')}<b>边聊边改这篇</b><p>说你想怎么改，LZX 直接在左边写修订；你接受后才写入，定稿后就是对话默认引用的版本。</p></div>`}</div></div><div class="dfoot">${left.length ? `<div class="dsug">${left.map((t) => `<button class="chip" data-act="doc-ask" data-q="${esc(t)}">${ic('spark')}${esc(t)}</button>`).join('')}</div>` : ''}${composer('doc', splitPid(key), left.length ? `说你想怎么改，比如：${left[0]}` : '')}</div></div>`
  }
  function docMainHTML(key) { const [k, a] = key.split(':'); return k === 'doc' ? docMain(a) : k === 'minutes' ? minutesMain(a) : weeklyMain() }
  function refreshDocMain() { const m = $('#docMain'); if (!m || !SPLIT.includes(S.active.split(':')[0])) return; captureEdit(false); m.innerHTML = docMainHTML(S.active); const n = $('#revN'); if (n) n.textContent = D.review.issues.filter((i) => !i.resolved).length }
  function refreshSide() { const s = $('#dside'); if (!s) return; s.innerHTML = sideHTML(S.active, sideOf(S.active)); const ds = $('#dscroll'); if (ds) ds.scrollTop = ds.scrollHeight }
  function flashChg(id) { const el = $(`[data-chg="${id}"]`); if (!el) return; el.scrollIntoView({ block: innerWidth <= 760 ? 'start' : 'center', behavior: S.reduced ? 'auto' : 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') }
  function banner(id, d) {
    const pend = editsFor(id)
    if (pend.length) return `<div class="doc-banner">${orb('xs')}<span>LZX 提了 <b>${pend.length}</b> 处修改：绿色是新增，红色是删除。接受后才写入文件。</span><span class="sp"></span><button class="btn sm ghost" data-act="reject-all" data-id="${id}">全部拒绝</button><button class="btn sm primary" data-act="accept-all" data-id="${id}">全部接受</button></div>`
    if (d && d.dirty) return `<div class="doc-banner ok">${ic('check')}<span>修改已写入草稿。<b>确认定稿</b>后，之后的对话会默认引用这一版，其中的结论可以记进项目记忆。</span></div>`
    if (d && d.justFinal) return `<div class="doc-banner fin">${ic('spark')}<span>已定稿 ${esc(d.ver || d.label || '')}。之后的对话默认引用这一版，旧版本仍可在历史里查看。</span></div>`
    return ''
  }
  const prdMarks = (html) => { const lv = Object.fromEntries(D.review.issues.map((i) => [i.id, i.level])); return html.replace(/data-issue="(i\d)"/g, (m, id) => `${m} data-level="${lv[id]}"`) }
  function pDoc(id) { return findDoc(id) ? split('doc:' + id, docMain(id)) : '<div class="empty">文档不存在</div>' }
  function docMain(id) {
    const { d, p } = findDoc(id), key = 'doc:' + id, editing = !!S.editing[key], pend = editsFor(id)
    const review = id === 'prd' && sideOf(key) === 'review'
    const fin = d.type === 'html' ? '' : pend.length ? `<button class="btn sm" data-act="finalize" data-id="${id}" title="先处理修订">${ic('check')}确认定稿</button>` : d.final && !d.dirty ? '' : `<button class="btn sm primary ${d.dirty ? 'nudge' : ''}" data-act="finalize" data-id="${id}">${ic('check')}确认定稿</button>`
    const bar = `<div class="doc-bar"><span class="crumbp">${p.emoji}</span><button class="faint crumbp" data-act="open" data-k="project:${p.id}" style="white-space:nowrap">${esc(p.name)}</button>${ic('chevR', 12, 'crumbp')}<span class="nm">${esc(d.name)}</span>${docTag(d)}${isFinal(d) && !d.dirty ? `<span class="ref" title="对话默认引用这一版">${ic('spark', 11)}默认引用</span>` : ''}<span class="sp"></span>${d.type === 'html' ? '' : `<button class="ibtn sm ${editing ? 'on' : ''}" data-act="edit-doc" title="${editing ? '完成编辑' : '自己编辑'}">${ic(editing ? 'check' : 'edit')}</button>`}<button class="ibtn sm" data-act="toast" data-msg="已复制 Markdown 源文" title="复制">${ic('copy')}</button>${fin}${sideBtn(key)}</div>`
    if (d.type === 'html') return bar + `<div class="report"><div class="cover"><small>PROJECT INITIATION · SK-08</small><h2>智能客服 Agent 立项报告</h2>${tag(ic('check') + '建议立项 · 首版聚焦查询、建议与转人工', 'good')}</div><div class="kpis"><div><small>投入</small><b>研发 3 人 × 6 周</b></div><div><small>收益假设</small><b>重复咨询处理时长下降（待验证）</b></div><div><small>主要风险</small><b>评测口径 · 退款边界</b></div></div><div class="rbody">报告由「项目立项论证」方法生成，以单文件 HTML 保存在项目目录。工作台直接渲染 HTML 报告，同时支持 Markdown、图片与 PDF。</div></div>`
    const src = docSrc(id) || placeholderDoc(d, p)
    return bar + banner(id, d) + `<article class="reader ${review ? 'review' : ''} ${editing ? 'editing' : ''}" id="docBody" ${editing ? 'contenteditable="true" spellcheck="false"' : ''}>${editing ? src : id === 'prd' ? prdMarks(tracked(id, src)) : tracked(id, src)}</article>`
  }
  const reviewScores = () => { const n = D.review.issues.filter((i) => i.resolved).length; return D.review.scores.map(([l, v], j) => [l, Math.min(96, v + n * [5, 3, 5, 4][j])]) }
  function reviewPanel() {
    const R = D.review, open = R.issues.filter((i) => !i.resolved && i.level === 'block').length
    const act = (it) => {
      if (it.resolved) return ''
      if (it.fix && proposal(it.fix)) return `<span class="btn sm primary" data-act="open-chg" data-id="${it.fix}">${ic('eye')}看 LZX 写的修订</span>`
      if (it.id === 'i3') return `<span class="btn sm" data-act="doc-ask" data-q="补上 §6 的模型超时兜底">${ic('wand')}让 LZX 起草</span>`
      if (it.id === 'i5') return `<span class="btn sm" data-act="doc-ask" data-q="给 §7 的指标补上基线">${ic('wand')}让 LZX 起草</span>`
      if (it.id === 'i4') return decision('d1').status === 'pending' ? `<span class="btn sm" data-act="decide" data-id="d1">${ic('scale')}去拍板</span>` : `<span class="btn sm" data-act="doc-ask" data-q="按拍板结果改 §4.2 的退款节点">${ic('wand')}按拍板结果改 §4.2</span>`
      if (it.id === 'i2') return `<span class="btn sm" data-act="doc-ask" data-q="§5 先引用评测口径草案">${ic('wand')}先引用口径草案</span><span class="btn sm ghost" data-act="meeting" data-id="m3">${ic('calendar')}14:00 对齐会</span>`
      return ''
    }
    return `<div class="review-panel"><div class="rp-h">${ic('shield')}<h3>按审查清单 · SK-12</h3><span class="sp"></span>${tag('自检 10:58')}</div>
      <div class="scores">${reviewScores().map(([l, v]) => `<div class="score">${ring(v, 46, 4)}<small>${l}</small></div>`).join('')}</div>
      <div class="verdict ${open ? '' : 'ok'}">${ic(open ? 'alert' : 'check')}${open ? `结论：${R.verdict} · ${open} 个阻塞` : '阻塞项已处理，可以进入正式评审'}</div>
      ${R.issues.map((it) => { const a = act(it); return `<button class="rissue ${it.resolved ? 'resolved' : ''} ${S.issue === it.id ? 'on' : ''}" data-act="issue" data-id="${it.id}"><span class="top-row">${levelTag(it)}<span class="faint mono" style="font-size:11px">${it.where}</span>${it.resolved ? tag('已修复', 'good') : ''}${it.decided ? tag(it.decided, 'accent') : ''}</span><b>${esc(it.title)}</b><p>${esc(it.detail)}</p><span class="src">依据：${esc(it.src)}</span>${a ? `<span class="acts">${a}</span>` : ''}</button>` }).join('')}
    </div>`
  }
  function focusIssue(id, from) {
    S.issue = id
    const beh = S.reduced ? 'auto' : 'smooth'
    $$('.rissue').forEach((el) => el.classList.toggle('on', el.dataset.id === id))
    const item = $(`.rissue[data-id="${id}"]`), mark = $(`#docBody mark[data-issue="${id}"]`)
    if (item && from !== 'issue') item.scrollIntoView({ block: 'nearest', behavior: beh })
    if (mark) { if (from !== 'mark') mark.scrollIntoView({ block: 'center', behavior: beh }); mark.classList.remove('flash'); void mark.offsetWidth; mark.classList.add('flash') }
    else if (from === 'issue') toast('这个问题已经修复')
  }
  const EDITS = {
    p4: { doc: 'prd', project: 'cs', issue: 'i3', title: 'PRD §6 模型超时与不可用兜底', file: 'PRD-智能客服Agent.md', from: '对话 · 刚刚',
      find: '<mark class="issue" data-issue="i3">模型超时与不可用：待补充。</mark>',
      html: '模型超时（阈值待与王磊确认）或不可用时：隐藏建议区，只展示查询结果，客服按原流程处理；持续失败时自动通知值班研发。',
      mem: '模型超时或不可用时隐藏建议区，客服按原流程处理' },
    p5: { doc: 'prd', project: 'cs', issue: 'i5', title: 'PRD §7 指标补基线与目标', file: 'PRD-智能客服Agent.md', from: '对话 · 刚刚',
      find: '<mark class="issue" data-issue="i5">建议采纳率、平均处理时长、客户满意度。</mark>',
      html: '<b>建议采纳率</b>（基线：待拉 9 月数据；目标：评审会上定）、<b>平均处理时长</b>（基线：待拉 9 月数据）、<b>客户满意度</b>（不低于上线前）。',
      mem: '§7 三项指标：建议采纳率、平均处理时长、客户满意度（基线待补）' },
    p6: () => ({ doc: 'prd', project: 'cs', issue: 'i4', title: 'PRD §4.2 按拍板结果改退款节点', file: 'PRD-智能客服Agent.md', from: '决策 · 今天',
      find: '<mark class="issue" data-issue="i4">流程节点 6：用户确认后执行退款。</mark>',
      html: decision('d1').choice === 'B' ? '流程节点 6：小额退款（阈值待定）由客服确认后执行，其余退款类意图转人工。' : '流程节点 6：识别为退款类意图时直接转人工，首版不执行退款。',
      mem: decision('d1').choice === 'B' ? '小额退款需客服确认，其余退款转人工' : '退款类意图首版直接转人工' }),
    p7: { doc: 'prd', project: 'cs', issue: 'i2', title: 'PRD §5 引用评测口径', file: 'PRD-智能客服Agent.md', from: '评测口径草案',
      find: '<mark class="issue" data-issue="i2">建议回复准确率 ≥ 90%，上线前完成评测。</mark>',
      html: '建议回复准确率 ≥ 90%。口径（样本来源、判定标准、评测人）见《评测口径草案》，14:00 与陈曦对齐后补入本节。',
      mem: '§5 准确率口径以《评测口径草案》为准，待与陈曦对齐' },
    ps1: { doc: 'sales-s0', project: 'sales', title: '问题定义卡 · 使用者', file: '问题定义卡.md', from: '对话 · 刚刚',
      find: '一线销售（使用）· 销售主管（验收）<span class="tag infer">推断</span>',
      html: '电话销售（使用）· 销售主管（验收）<span class="tag fact">你确认</span>', mem: '使用者是电话销售，验收者是销售主管' },
    ps2: { doc: 'sales-s0', project: 'sales', title: '问题定义卡 · 高意向标准', file: '问题定义卡.md', from: '对话 · 刚刚',
      find: '「高意向」怎么判断？需要和销售总监确认 <span class="tag unknown">未知</span>',
      html: '「高意向」暂定为：客户主动问价格或要方案；和销售总监确认后再细化 <span class="tag infer">暂定</span>', mem: '「高意向」暂定为主动问价格或要方案，待销售总监确认' },
    pw1: { doc: 'weekly:W42', project: '', title: '周报 · 风险写具体', file: '第42周周报.md', from: '对话 · 刚刚',
      find: '评测集标注人力不足：需要算法同学约 2 人日支持。',
      html: '<b>评测集标注人力不足</b>：站会同步的标注进度约 60%，剩余部分需要算法同学约 2 人日；周三前补不上，周四评审只能用部分样本。<b>需要：</b>陈曦所在组排期支持。' },
  }
  function addEdit(tid) { if (proposal(tid) || resolved[tid] === 'accepted') return false; delete resolved[tid]; const e = typeof EDITS[tid] === 'function' ? EDITS[tid]() : EDITS[tid]; D.proposals.push(Object.assign({ id: tid, kind: 'edit', block: false }, e)); return true }
  function appendEdit(docId, text) {
    const f = findDoc(docId)
    if (!docSrc(docId)) setDocSrc(docId, placeholderDoc(f.d, f.p))
    if (!docSrc(docId).includes('<!--end-->')) setDocSrc(docId, docSrc(docId) + '<!--end-->')
    const id = 'pa' + Date.now(), clean = text.replace(/^(帮我|请|把|再)/, '')
    D.proposals.push({ id, kind: 'edit', doc: docId, project: f.p.id, title: `${plain(f.d.name)} · 按对话补充`, file: f.d.name, from: '对话 · 刚刚', find: '<!--end-->', html: `<p>${esc(clean)}</p><!--end-->`, block: true, mem: clean.length <= 40 ? clean : '' })
    return id
  }
  function cannedDoc(key, text) {
    const ro = S.confirm === 'ro', [kind, a] = key.split(':'), pid = splitPid(key)
    const roNote = '<p class="faint">当前是只读模式，我只说怎么改，不写修订；切回「写入前确认」后我再动手。</p>'
    const write = (tid, steps, html, plan, sk) => {
      if (ro) return { role: 'ai', steps, html: `<p>${plan}</p>${roNote}` }
      if (!addEdit(tid)) return proposal(tid) ? { role: 'ai', steps: steps.slice(0, 1), html: '<p>这处修订已经在左边了，还等你接受或拒绝。</p>', do: [['chg', tid]] } : { role: 'ai', steps: steps.slice(0, 1), html: '<p>这一处之前已经处理过了。要换个写法，直接告诉我新的意思。</p>' }
      return { role: 'ai', skill: sk, steps, html, do: [['chg', tid]], made: true }
    }
    if (REMEMBER.test(text) || /以后.*(都|统一|一律)/.test(text)) {
      const what = text.replace(REMEMBER, '')
      if (pid && kind !== 'weekly' && !/周报|我/.test(what)) { const cid = newMemCard(pid, [what], '文档旁的对话 · 刚刚'); return { role: 'ai', steps: ['判断记忆归属 · 项目'], html: '<p>这条和项目有关，记进项目记忆前先给你确认：</p>', memCard: cid } }
      return { role: 'ai', steps: ['判断记忆归属 · 关于你'], html: `<p>记住了${kind === 'weekly' ? '，以后写周报都按这个来' : ''}。这是你的个人偏好，只影响我怎么做事，所以直接记下；不对可以撤销。</p>`, memNote: rememberMe(what), made: true }
    }
    if (key === 'doc:prd') {
      if (/超时|兜底|§6|异常/.test(text)) return write('p4', ['读取 PRD §6 异常与兜底', '对照审查清单 · 异常路径', '应用记忆 · 证据不编造数字'], '<p>§6 的兜底写好了，左边标成了修订：超时或不可用时隐藏建议区，客服按原流程处理；持续失败自动通知值班研发。</p><p>超时阈值我没有替你定，写成了「待与王磊确认」。</p>', '§6 建议写：超时或不可用时隐藏建议区、只展示查询结果，客服按原流程处理；持续失败通知值班研发。阈值待与王磊确认。', 'SK-12')
      if (/指标|基线|§7/.test(text)) return write('p5', ['读取 PRD §7 指标', '应用记忆 · 证据不编造数字'], '<p>§7 补上了基线和目标的位置。按你的规则我<b>没有编数字</b>：基线写成「待拉 9 月数据」，目标留到评审会上定。</p>', '§7 每项指标要写基线和目标；没有数据就写「待拉 9 月数据」，不编数字。', 'SK-12')
      if (/转人工|§4\.3/.test(text)) return proposal('p1') ? { role: 'ai', steps: ['读取 PRD §4.3'], html: '<p>§4.3 的修订已经在左边了，绿色是新增。看一下，没问题就接受。</p>', do: [['chg', 'p1']] } : { role: 'ai', steps: ['读取 PRD §4.3'], html: '<p>§4.3 已经合入正文了。</p>' }
      if (/§4\.2|退款节点|按拍板/.test(text)) { if (decision('d1').status === 'pending') return { role: 'ai', steps: ['读取 决策日志'], html: '<p>§4.2 的退款节点取决于「自动退款」这个决策，还没拍板。先拍板，我再按结果改。</p>', extra: btnRow([['去拍板', 'decide', 'd1', true]]) }; return write('p6', ['读取 决策 · 首版是否支持自动退款', '读取 PRD §4.2'], '<p>按你的拍板结果改了 §4.2 的退款节点，左边标成了修订；改完 §3 和 §4.2 就一致了。</p>', '§4.2 退款节点要按拍板结果改。', 'SK-12') }
      if (/§5|口径|准确率/.test(text)) return write('p7', ['读取 评测口径草案.md', '读取 PRD §5'], '<p>§5 先引用《评测口径草案》，标明 14:00 对齐后补入；这样正式评审前不会留着一个没有口径的数字。</p>', '§5 建议引用《评测口径草案》，对齐后补入口径。', 'SK-12')
      if (/评审|检查|还缺/.test(text)) { const left = D.review.issues.filter((i) => !i.resolved); return { role: 'ai', skill: 'SK-12', steps: ['读取 PRD v0.3', '对照审查清单', '交叉检查 妙记与决策'], html: left.length ? `<p>还有 ${left.length} 个问题没解决：</p><ol>${left.map((i) => `<li><b>${i.where} ${esc(i.title)}</b>：${esc(i.detail)}</li>`).join('')}</ol><p>评审面板里每一条都能定位到正文；能起草的我直接写修订。</p>` : '<p>审查清单上的问题都处理完了，可以确认定稿，进入正式评审。</p>', extra: left.length ? btnRow([['打开评审面板', 'side', 'review', true]]) : '' } }
    }
    if (kind === 'weekly' && /风险|具体/.test(text) && S.weekly !== 'W42') return { role: 'ai', steps: ['读取 周报'], html: `<p>${D.weekly[S.weekly].label}已经定稿了。要改的是本周草稿吗？切到第 42 周后再说一次，我在那里写修订。</p>`, extra: btnRow([['切到第 42 周', 'weekly', 'W42', true]]) }
    if (kind === 'weekly' && /风险|具体/.test(text)) return write('pw1', ['读取 第 42 周草稿', '读取 妙记 · 站会 09:30'], '<p>风险那条写具体了：补了标注进度、缺口、影响，以及需要谁支持。左边标成了修订。</p>', '风险建议写清四件事：标注进度、缺口、影响、需要谁支持。')
    if (kind === 'minutes' && /王磊|意见/.test(text)) return { role: 'ai', steps: ['读取 妙记 · 原话与发言人'], html: `<p>王磊在这场会上提了一点：</p><ul><li>11:02「现在转人工只写了用户主动要求，连续答不上来的情况呢？」→ ${proposal('p1') ? '已经写成 PRD §4.3 的修订，等你接受' : resolved.p1 === 'accepted' ? '已经写进 PRD §4.3' : 'PRD §4.3 的修订被拒绝了，需要的话我重新起草'}。</li></ul><p>站会上他还提到订单接口压测明天出结果，在站会纪要的待办里。</p>`, made: true }
    if (kind === 'minutes' && /责任人|截止/.test(text)) return { role: 'ai', steps: ['应用记忆 · 待办要写清责任人和截止日', '检查 待办候选'], html: '<p>按你说过的「待办要写清责任人和截止日」检查了一遍：这场会的待办都有责任人和截止日，不用补。</p>', made: true }
    if (kind === 'doc' && findDoc(a) && findDoc(a).d.type !== 'html') {
      const pend = editsFor(a)
      if (pend.length) return { role: 'ai', steps: ['检查 未处理的修订'], html: `<p>左边还有 ${pend.length} 处修订没处理。你先看看，接受或拒绝后我再改下一处。</p>`, do: [['chg', pend[0].id]] }
      if (a === 'sales-s0' && /电话销售|使用者/.test(text)) return write('ps1', ['读取 问题定义卡'], '<p>把「谁」改成了电话销售，标成你确认过的事实；左边是修订。</p>', '「谁」改为电话销售。')
      if (a === 'sales-s0' && /高意向/.test(text)) return write('ps2', ['读取 问题定义卡', '应用记忆 · 不编造数字'], '<p>「高意向」先按你的说法暂定，标成「暂定」，等和销售总监确认后再细化。</p>', '「高意向」暂定为主动问价格或要方案。')
      if (ro) return { role: 'ai', steps: ['读取 这篇文档'], html: `<p>我会按你的意思补一段：「${esc(text)}」。</p>${roNote}` }
      const id = appendEdit(a, text)
      return { role: 'ai', steps: ['读取 这篇文档', '对照 项目记忆与已定稿文档'], html: '<p>按你说的补了一段，标成修订放在文末。真实版本里我会改写成文档的语言，放进合适的章节。</p>', do: [['chg', id]], made: true }
    }
    return { role: 'ai', steps: ['读取 这篇文档'], html: '<p>（原型示例回复）我会按你的话修改，改动以修订形式出现在左边，你接受后才写入。</p>' }
  }

  // ---------- 梳理项目：从阶段开始一起写 ----------
  function cowriteFill(pid, i) {
    if (pid === 'sales' && i === 0) return '<table><tr><th>谁</th><td>一线销售（使用）· 销售主管（验收）<span class="tag infer">推断</span></td></tr><tr><th>场景</th><td>通话结束后整理跟进记录、决定下一步找谁</td></tr><tr><th>问题</th><td>高意向客户埋在大量通话里，靠销售自己回忆，跟进不及时</td></tr><tr><th>不是</th><td>「做一个销售 AI 助手」——那是方案</td></tr><tr><th>待验证</th><td>「高意向」怎么判断？需要和销售总监确认 <span class="tag unknown">未知</span></td></tr></table>'
    const k = skill(STAGE_DOC[i][1])
    return `<h2>要回答的问题</h2><p>${esc(k.q)}</p><h2>初稿</h2><ul><li>从项目记忆和已定稿文档里整理出的要点（原型示例）。</li><li>还缺的信息标成「待补」，不编造数字。</li></ul><h2>待你确认</h2><p>哪些结论可以定下来、哪些还要找证据。</p>`
  }
  function cowrite(pid, i) {
    const p = proj(pid), [name, sk] = STAGE_DOC[i], k = skill(sk), id = `${pid}-s${i}`
    if (!findDoc(id) && S.confirm === 'ro') return toast(`只读模式：不会新建「${name}」；切回「写入前确认」后再一起写`)
    if (!findDoc(id)) {
      ;(D.docs[pid] = D.docs[pid] || []).unshift({ id, name: name + '.md', type: 'md', status: '草稿', tone: '', updated: '刚刚', skill: sk, ver: 'v0.1', preview: '和 LZX 边聊边写的初稿' })
      ;(D.stageDocs[pid] = D.stageDocs[pid] || [])[i] = id
      D.docBodies[id] = `<h1>${name}</h1><p class="meta">草稿 v0.1 · 和 LZX 一起写 · ${k.built ? '方法 ' + sk + ' ' + esc(k.name) : '方法待补，先按项目记忆写'}</p><p class="ph">（待填）</p><!--end-->`
      if (S.confirm !== 'ro') D.proposals.push({ id: 'pc-' + id, kind: 'edit', doc: id, project: pid, title: `${name} 初稿`, file: name + '.md', from: k.built ? '方法 ' + sk : '项目记忆', find: '<p class="ph">（待填）</p>', html: cowriteFill(pid, i), block: true, mem: pid === 'sales' && i === 0 ? '问题：高意向客户埋在通话里、跟进不及时；「高意向」标准待和销售总监确认' : `${name}初稿已定稿` })
      const others = (D.docs[pid] || []).filter((d) => d.id !== id).map((d) => plain(d.name)).slice(0, 2)
      D.docChats['doc:' + id] = [{ role: 'ai', skill: k.built ? sk : '', steps: [memStep(pid), `读取 ${others.join('、') || '项目文件夹'}`], html: `<p>我们一起写「${name}」。我先${k.built ? '按「' + esc(k.name) + '」方法' : '按项目记忆'}起了一版，左边绿色是我写的。</p><p>这一步要回答：${esc(k.q)}</p><p>哪里不对直接告诉我，我改完再给你看；接受并定稿后，它就是这个项目的默认版本。</p>` }]
      D.mem.projects[pid] = D.mem.projects[pid] || []
    }
    S.open[pid] = true; S.side['doc:' + id] = innerWidth > 760 ? 'chat' : S.side['doc:' + id]; activate('doc:' + id)
  }
  function skillDraft() {
    const id = 'ai-sk19'
    if (!findDoc(id)) {
      D.docs.ai.unshift({ id, name: 'SK-19-会后纪要整理-草稿.md', type: 'md', status: '草稿', tone: '', updated: '刚刚', skill: '', ver: 'v0.1', preview: '把「会后纪要 → 决策和待办 → 入库」沉淀成可以调用的方法', skillDraft: { id: 'SK-19', stage: 6, name: '会后纪要整理', q: '会议结论、决策和待办怎样在会后 5 分钟内确认入库？', out: '纪要、决策候选、待办候选', cmd: '/aipm-meeting-minutes', built: true } })
      D.docBodies[id] = '<h1>SK-19 会后纪要整理</h1><p class="meta">方法草稿 v0.1 · 来自你今天处理两场会的过程</p><p class="ph">（待填）</p><!--end-->'
      D.proposals.push({ id: 'pc-' + id, kind: 'edit', doc: id, project: 'ai', title: 'SK-19 方法初稿', file: 'SK-19-会后纪要整理-草稿.md', from: '今天的会后流程', find: '<p class="ph">（待填）</p>', block: true, mem: '新方法 SK-19 会后纪要整理：/aipm-meeting-minutes',
        html: '<h2>什么时候用</h2><p>妙记就绪后，把一场会变成可以入库的结论、决策和待办。</p><h2>输入</h2><ul><li>飞书妙记（只读）、会议日程与参会人</li><li>项目记忆与已定稿文档（判断哪些是新结论）</li></ul><h2>步骤</h2><ol><li>按议题分段，提取结论，标注发言人和时间点</li><li>区分「已决定」和「待拍板」，待拍板的进入决策候选</li><li>待办必须有责任人和截止日，缺的标「待补」</li><li>和项目记忆对比，只把新增或变化的内容列为记忆建议</li></ol><h2>确认点</h2><p>入库、记忆、拍板都由你确认；对外发送纪要一律不做。</p>' })
    }
    return id
  }

  // ---------- 写入与定稿 ----------
  function afterWrite() { if (SPLIT.includes(S.active.split(':')[0])) { refreshDocMain(); if (sideOf(S.active) === 'review') refreshSide() } else renderContent(false); renderSide(); renderTop() }
  function docTarget(docId) { if (docId.startsWith('weekly:')) return D.weekly[docId.slice(7)]; const f = findDoc(docId); return f && f.d }
  function accept(id, quiet) {
    const pr = proposal(id); if (!pr) return
    D.proposals = D.proposals.filter((x) => x.id !== id); resolved[id] = 'accepted'
    if (pr.doc) {
      setDocSrc(pr.doc, docSrc(pr.doc).replace(pr.find, pr.html))
      if (pr.html.includes('fixed-flash')) setTimeout(() => setDocSrc(pr.doc, docSrc(pr.doc).replace(/ class="fixed-flash"/g, '')), 2600)
      const t = docTarget(pr.doc)
      if (t) { t.dirty = true; t.justFinal = false; t.updated = '刚刚'; if (pr.mem) (t.memQueue = t.memQueue || []).push(pr.mem) }
      if (pr.issue) { const it = D.review.issues.find((x) => x.id === pr.issue); if (it) it.resolved = true }
      if (id === 'p1') { const t1 = D.todos.find((x) => x.id === 't1'); if (t1) t1.done = true }
      if (!quiet) toast(id === 'p1' ? '已写入 PRD §4.3 · 评审分数已更新，相关待办已完成' : '已写入：' + pr.title)
    } else if (id === 'p2') {
      pr.items.forEach((t, i) => addTodo({ id: 'p2t' + i, text: t.text, project: pr.project, due: t.due, src: '站会', done: false }))
      const m1 = meeting('m1'); if (m1) m1.status = 'filed'
      toast('3 条待办已入库')
    } else {
      pr.items.forEach((e, i) => D.evidence.cs.unshift({ id: 'p3e' + i, kind: e.kind, text: e.text, src: 'Nimbus Desk 更新 · 今天', conf: e.kind === 'fact' ? '高' : '中' }))
      toast('2 条证据已写入证据板')
    }
    closeLayer(); afterWrite()
  }
  function reject(id, quiet) { const pr = proposal(id); if (!pr) return; D.proposals = D.proposals.filter((x) => x.id !== id); resolved[id] = 'rejected'; closeLayer(); if (!quiet) toast('已拒绝，原文没有改动'); afterWrite() }
  function finalize(id, force) {
    const pend = editsFor(id)
    if (pend.length) { flashChg(pend[0].id); return toast(`还有 ${pend.length} 处修订没处理，先接受或拒绝`) }
    const blocks = id === 'prd' ? D.review.issues.filter((i) => !i.resolved && i.level === 'block') : []
    if (blocks.length && !force) return modal({ title: '还有阻塞问题', cls: 'narrow', icon: `<span class="pic warn">${ic('alert')}</span>`, body: `<p>审查清单上还有 ${blocks.length} 个阻塞问题没解决：</p><ul style="margin:8px 0 0;padding-left:18px">${blocks.map((b) => `<li>${b.where} ${esc(b.title)}</li>`).join('')}</ul><p class="faint" style="font-size:12px;margin-top:10px">定稿后这一版会成为对话默认引用的版本。可以先定稿当前进度，之后再改出下一版。</p>`, foot: `<button class="btn" data-act="close">先不定稿</button><button class="btn primary" data-act="finalize-force" data-id="${id}">${ic('check')}仍然定稿</button>` })
    closeLayer()
    if (id.startsWith('weekly:')) {
      const w = D.weekly[id.slice(7)]; Object.assign(w, { state: 'final', note: '已定稿 · 刚刚 · 已保存到 projects/周报/', dirty: false, final: true, justFinal: true })
      toast(`已定稿${w.label} · 保存到 projects/周报/${w.label.replace(/\s/g, '')}.md`); renderContent(false); renderSide(); renderTop(); return
    }
    const key = 'doc:' + id
    if (S.editing[key]) saveEdit(key, true)
    const { d, p } = findDoc(id)
    Object.assign(d, { ver: nextVer(d.ver), status: '已定稿', tone: 'good', final: true, dirty: false, justFinal: true, updated: '刚刚' })
    if (id === 'prd') D.prd = D.prd.replace(/PRD v[\d.]+<\/h1>/, `PRD ${d.ver}</h1>`).replace(/更新于 [^·]+·/, '更新于 刚刚 ·').replace(/状态：[^<]+/, `状态：已定稿 ${d.ver}`)
    else if (docSrc(id)) setDocSrc(id, docSrc(id).replace(/(<p class="meta">)草稿 v[\d.]+/, `$1已定稿 ${d.ver}`))
    setDocSrc(id, (docSrc(id) || '').replace(/ class="fixed-flash"/g, ''))
    const items = (d.memQueue || []).splice(0)
    if (d.skillDraft && !skill(d.skillDraft.id)) { D.skills.push(Object.assign({}, d.skillDraft)); toast(`方法已可用：${d.skillDraft.cmd}，任何对话里都能用 / 调用`) } else toast(`已定稿 ${d.ver} · 之后的对话默认引用这一版`)
    const chat = D.docChats[key] = D.docChats[key] || []
    if (items.length && S.memSuggest) chat.push({ role: 'ai', html: `<p>定稿了，${d.ver} 现在是默认版本。这一版里有 ${items.length} 条结论值得记进项目记忆，之后讨论我会直接用：</p>`, memCard: newMemCard(p.id, items, `${plain(d.name)} ${d.ver} 定稿`) })
    else chat.push({ role: 'ai', html: `<p>定稿了，${d.ver} 现在是默认版本。之后在「${esc(p.name)}」里讨论，我会先读这一版。</p>` })
    if (sideOf(key) !== 'chat' && innerWidth > 760) S.side[key] = 'chat'
    renderContent(false); renderSide()
  }
  function toggleEdit() {
    const key = S.active, id = key.split(':')[1]
    if (!S.editing[key]) {
      if (editsFor(id).length) return toast('先处理 LZX 的修订，再自己编辑')
      S.editing[key] = true; refreshDocMain(); const b = $('#docBody'); if (b) b.focus(); toast('直接在文档里改；你自己的修改不需要确认')
    } else saveEdit(key)
  }
  function saveEdit(key, quiet) {
    const id = key.split(':')[1], b = $('#docBody')
    if (b) { setDocSrc(id, b.innerHTML); const f = findDoc(id); if (f) Object.assign(f.d, { dirty: true, justFinal: false, updated: '刚刚' }) }
    S.editing[key] = false; refreshDocMain(); if (!quiet) toast('已保存你的修改')
  }

  // ---------- 会议与纪要 ----------
  function candSet(m) { if (!S.cand[m.id]) S.cand[m.id] = new Set([...m.minutes.decisions.map((x, i) => 'd' + i), ...m.minutes.todos.map((x, i) => 't' + i)]); return S.cand[m.id] }
  const meetTags = (m) => m.status === 'minuted' ? tag('纪要已生成', 'good') + ((m.minutes.todos.length + m.minutes.decisions.length) ? tag(`${m.minutes.todos.length + m.minutes.decisions.length} 条待确认`, 'warn') : '') : m.status === 'filed' ? tag('已入库') : m.prep ? tag('AI 已备会', 'accent') : tag('即将开始')
  function pMeetings() {
    const m = meeting(S.meeting) || D.meetings[1], days = [...new Set(D.meetings.map((x) => x.day))]
    const list = days.map((day) => `<div class="meet-day">${day}</div>${D.meetings.filter((x) => x.day === day).map((x) => { const p = proj(x.project); return `<button class="mrow ${x.id === m.id ? 'on' : ''}" data-act="meeting" data-id="${x.id}"><span class="tm">${x.time}</span><span class="body"><b>${esc(x.title)}</b><span class="tags">${p ? tag(p.emoji + ' ' + esc(p.name)) : ''}${meetTags(x)}</span></span></button>` }).join('')}`).join('')
    return `<div class="meet"><div class="meet-list"><div class="meet-day" style="display:flex;align-items:center;gap:6px">${ic('calendar', 12)}飞书日历 · 妙记 · 只读</div>${list}</div><div class="meet-detail"><div class="inner">${meetBody(m)}</div></div></div>`
  }
  function meetBody(m) {
    const p = proj(m.project), inSplit = S.active.startsWith('minutes:')
    const head = `<div class="eyebrow">${m.day} ${m.time}–${m.end}${p ? ' · ' + p.emoji + ' ' + esc(p.name) : ''}</div><h2>${esc(m.title)}</h2><div class="mhead-row"><span class="people">${m.people.map((x) => `<span title="${esc(x)}">${esc(x.slice(0, 1))}</span>`).join('')}</span>${m.length ? `<span class="faint" style="font-size:12px">${m.length}</span>` : ''}${tag(m.status === 'upcoming' ? '飞书日历 · 只读' : '飞书妙记 · 只读')}${meetTags(m)}${m.minutes && !inSplit ? `<span class="sp"></span><button class="btn sm" data-act="open" data-k="minutes:${m.id}">${ic('chat')}和 LZX 边聊边改</button>` : ''}</div>`
    if (m.status === 'upcoming') return `${head}<div class="prep">${orb('lg')}<div style="flex:1;min-width:0"><b style="font-weight:500">LZX 已备会</b><div class="muted" style="font-size:12.5px">${esc(m.prep)}；相关的项目记忆和未决问题也整理好了。</div><div class="act-row"><button class="btn sm primary" data-act="open-doc" data-id="${m.project === 'mn' ? 'mn-outline' : 'eval'}">${ic('doc')}查看准备材料</button><button class="btn sm" data-act="ask" data-q="${m.project === 'mn' ? '准备 16:30 的用户访谈' : '准备 14:00 的评测口径对齐会'}">${ic('spark')}和 LZX 过一遍</button></div></div></div><p class="faint" style="font-size:12px;margin-top:14px">会议结束且妙记就绪后，自动生成纪要草稿，放进收件箱；入库前由你确认。</p>`
    if (!m.minutes) return `${head}<div class="sumbox" style="margin-top:18px">纪要已入库，保存在「${p ? esc(p.name) : '产品组'}」的项目文档中，结论已进项目记忆。</div>`
    const M = m.minutes, sel = candSet(m), filed = m.status === 'filed'
    const cand = (key, main, sub) => `<div class="cand ${filed && m.filedSel && !m.filedSel.has(key) ? 'skipped' : ''}">${filed ? (m.filedSel && !m.filedSel.has(key) ? `<span class="skip" title="没有入库">—</span>` : ic('check')) : `<button class="check ${sel.has(key) ? 'on' : ''}" data-act="cand" data-m="${m.id}" data-k="${key}" aria-label="选择"></button>`}<span class="body">${main}<small>${sub}</small></span></div>`
    return `${head}
      <div class="msec"><h4>${ic('spark')}摘要${tag('AI 草稿')}</h4><div class="sumbox">${esc(M.summary)}</div></div>
      <div class="msec"><h4>${ic('check')}关键结论</h4><ul style="margin:0;padding-left:20px">${M.conclusions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
      ${M.decisions.length ? `<div class="msec"><h4>${ic('scale')}决策候选</h4>${M.decisions.map((d, i) => cand('d' + i, esc(d.text), `${esc(d.by)} · 入库后进入收件箱等你拍板`)).join('')}</div>` : ''}
      ${M.todos.length ? `<div class="msec"><h4>${ic('list')}待办候选</h4>${M.todos.map((t, i) => cand('t' + i, esc(t.text), `${esc(t.owner)} · ${esc(t.due)}`)).join('')}</div>` : ''}
      ${M.questions.length ? `<div class="msec"><h4>${ic('help')}待澄清</h4>${M.questions.map((q) => `<div class="risk">${ic('help')}<span>${esc(q)}</span></div>`).join('')}</div>` : ''}
      ${M.quotes.length ? `<div class="msec"><h4>${ic('quote')}原话</h4>${M.quotes.map(([t, w, q]) => `<div class="quote"><span class="tm">${t}</span><span><b>${esc(w)}</b>「${esc(q)}」</span></div>`).join('')}</div>` : ''}
      ${filed ? `<div class="filebar">${ic('check')}<span>已入库到「${esc(p.name)}」</span></div>` : `<div class="filebar"><span>已选 <b>${sel.size}</b> 条 · 入库到「${p.emoji} ${esc(p.name)}」</span><span class="sp"></span><button class="btn primary" data-act="file-meeting" data-id="${m.id}">${ic('check')}确认入库</button></div>`}`
  }
  function pMinutes(mid) { return split('minutes:' + mid, minutesMain(mid)) }
  function minutesMain(mid) {
    const m = meeting(mid), key = 'minutes:' + mid
    return `<div class="doc-bar">${ic('mic', 14)}<span class="nm">纪要 · ${esc(m.title)}</span>${tag(m.status === 'filed' ? '已入库' : 'AI 草稿 · 待确认', m.status === 'filed' ? 'good' : 'warn')}<span class="sp"></span><button class="ibtn sm" data-act="meeting" data-id="${m.id}" title="在会议日程里查看">${ic('calendar')}</button>${sideBtn(key)}</div><div class="minutes">${meetBody(m)}</div>`
  }
  function fileMeeting(id) {
    const m = meeting(id), sel = candSet(m), p = proj(m.project)
    if (!sel.size) return toast('先勾选要入库的决策或待办')
    const todos = m.minutes.todos.filter((t, i) => sel.has('t' + i)), decs = m.minutes.decisions.filter((d, i) => sel.has('d' + i))
    m.filedSel = new Set(sel)
    const waiting = decs.filter((d) => d.link && decision(d.link) && decision(d.link).status === 'pending').length
    todos.forEach((t, i) => addTodo({ id: 'n' + Date.now() + i, text: t.text, project: m.project, due: t.due, src: m.title, done: false }))
    m.status = 'filed'
    if (id === 'm1') { D.proposals = D.proposals.filter((x) => x.id !== 'p2'); resolved.p2 = 'accepted' }
    const items = m.minutes.conclusions.slice(0, 2)
    const key = 'minutes:' + id
    if (S.memSuggest) {
      if (S.active === key) (D.docChats[key] = D.docChats[key] || []).push({ role: 'ai', html: `<p>入库了：${todos.length} 条待办${waiting ? `；决策候选「${esc(decs[0].text)}」已在收件箱等你拍板` : decs.length ? '；决策候选已经拍板过了' : ''}。这场会有 ${items.length} 条结论值得记进项目记忆：</p>`, memCard: newMemCard(m.project, items, '纪要 · ' + m.title) })
      else items.forEach((t, i) => D.mem.pending.push({ id: 'qm' + Date.now() + i, project: m.project, text: t, src: '纪要 · ' + m.title }))
    }
    toast(`已入库到「${p.name}」：${todos.length} 条待办${decs.length ? `、${decs.length} 个决策候选` : ''}`)
    if (S.active === key && sideOf(key) !== 'chat' && innerWidth > 760) S.side[key] = 'chat'
    renderContent(false); renderSide(); renderTop()
  }

  // ---------- 情报 ----------
  function pRadar() {
    const tabs = [['all', '全部', D.radar.length], ['competitor', '竞品动态', D.radar.filter((r) => r.kind === 'competitor').length], ['industry', 'AI 行业', D.radar.filter((r) => r.kind === 'industry').length]]
    const list = D.radar.filter((r) => S.radarTab === 'all' || r.kind === S.radarTab), lv = { high: '影响高', mid: '影响中', low: '影响低' }
    return `<div class="page"><div class="page-h"><div><h1>情报</h1><p>竞品监控与 AI 资讯按你的项目排序。每条写明「和你有什么关系」，可以存为证据或开专题讨论。</p></div><span class="sp"></span><div class="seg">${tabs.map(([k, l, n]) => `<button class="${S.radarTab === k ? 'on' : ''}" data-act="radar-tab" data-v="${k}">${l}<span class="n">${n}</span></button>`).join('')}</div></div>
      <div class="radar"><div>${list.map((r) => { const p = proj(r.project); return `<article class="card feed ${S.radarFocus === r.id ? 'focus' : ''}" data-feed="${r.id}"><div class="meta"><span class="imp" data-l="${r.impact}"><i></i><i></i><i></i></span>${lv[r.impact]} · <b style="color:var(--ink);font-weight:500">${esc(r.who)}</b> · ${esc(r.src)} · ${r.time}${tag(r.kind === 'competitor' ? '竞品' : 'AI HOT', r.kind === 'competitor' ? 'bad' : 'warn')}</div><h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p><div class="impl">${ic('target')}<span><b>和你的关系 · ${p ? p.emoji + ' ' + esc(p.name) : ''}</b><br>${esc(r.implication)}</span></div><div class="acts"><button class="btn sm" data-act="radar-save" data-id="${r.id}">${ic('flag')}存为证据</button><button class="btn sm" data-act="radar-thread" data-id="${r.id}">${ic('hash')}开专题讨论</button><button class="btn sm ghost" data-act="toast" data-msg="原型：在新分页打开原文">${ic('ext')}原文</button><button class="btn sm ghost" data-act="radar-dismiss" data-id="${r.id}">不相关</button></div></article>` }).join('') || `<div class="card empty">${ic('radar')}没有新的情报</div>`}</div>
        <div><section class="card" style="margin-bottom:12px"><div class="card-h">${ic('eye')}<h3>监控对象</h3><span class="sp"></span><button class="more" data-act="toast" data-msg="原型：添加竞品与来源">${ic('plus', 11)} 添加</button></div><div class="card-b">${D.watch.map((w) => `<div class="watch"><span class="wglyph">${esc(w.name.slice(0, 1))}</span><span class="body"><b>${esc(w.name)}</b><small>${esc(w.what)} · ${w.sources} 个来源 · ${w.last}</small></span>${tag(`${w.changes} 条`, w.changes > 1 ? 'warn' : '')}</div>`).join('')}</div></section>
          <section class="card" style="margin-bottom:12px"><div class="card-h">${ic('hash')}<h3>关注关键词</h3><span class="faint" style="font-size:11px">来自你的记忆</span></div><div class="card-b"><div class="kw">${D.keywords.map((k) => tag(esc(k))).join('')}</div></div></section>
          <section class="card"><div class="card-h">${ic('clock')}<h3>扫描计划</h3></div><div class="card-b"><div class="srow">${ic('radar')}竞品监控<b>每天 09:00</b></div><div class="srow">${ic('flame')}AI HOT 精选<b>08:00 / 20:00</b></div><div class="srow">${ic('lock')}对外转发<b style="color:var(--danger)">禁止</b></div></div></section></div></div></div>`
  }
  function radarThread(id) {
    const r = radarItem(id), pid = r.project, name = r.who + ' 动态'
    let th = (D.threads[pid] = D.threads[pid] || [{ id: 'main', name: '主线', pinned: true, last: '', msgs: [] }]).find((t) => t.name === name)
    if (!th) { th = { id: 't' + Date.now(), name, last: '刚刚', msgs: [] }; D.threads[pid].push(th); D.recent.unshift(`thread:${pid}:${th.id}`) }
    activate(`thread:${pid}:${th.id}`)
    prefill($('#in-thread'), `关于「${r.title}」，对我们的影响是什么？需要改哪些文档？`)
    toast(`已在「${proj(pid).name}」开专题：${name}`)
  }

  // ---------- 周报 ----------
  D.docChats.weekly = [{ role: 'ai', steps: ['汇总 本周已入库的 4 份纪要', '汇总 3 个决策与 11 次文档定稿或更新', '应用记忆 · 周报控制在一屏，先写结论'], html: '<p>第 42 周的草稿是用本周<b>已确认</b>的内容拼的：入库的纪要、拍板的决策、定稿的文档。没确认的事只会出现在「待拍板」里。</p><p>想改哪里直接说，我在左边写修订。</p>' }]
  for (const m of D.meetings) if (m.status === 'minuted') D.docChats['minutes:' + m.id] = [{ role: 'ai', steps: [`读取 飞书妙记 · ${m.title} ${m.length}`, memStep(m.project)], html: m.id === 'm2' ? '<p>纪要草稿好了：3 条结论、1 个决策候选、2 条待办。左边勾选后「确认入库」；想调整就直接跟我说。</p><p>和项目记忆对比，<b>「退款类意图直接转人工」</b>是新提法，入库后进收件箱等你拍板。</p>' : '<p>站会纪要草稿好了：3 条待办候选，都有责任人和截止日。勾选后「确认入库」。</p>' }]
  const WSRC = { W42: D.weeklySources, W41: [['会议', 6, 'calendar'], ['决策', 2, 'scale'], ['文档更新', 9, 'doc'], ['待办完成', '17/20', 'list']], W40: [['会议', 3, 'calendar'], ['决策', 1, 'scale'], ['文档更新', 4, 'doc'], ['待办完成', '8/9', 'list']] }
  function pWeekly() { return split('weekly', weeklyMain()) }
  function weeklyMain() {
    const w = D.weekly[S.weekly], wid = 'weekly:' + S.weekly, draft = w.state === 'draft', pend = editsFor(wid)
    const fin = draft || w.dirty ? `<button class="btn sm ${pend.length ? '' : 'primary'} ${w.dirty ? 'nudge' : ''}" data-act="finalize" data-id="${wid}">${ic('check')}确认定稿</button>` : ''
    const bar = `<div class="doc-bar"><div class="seg sm">${Object.entries(D.weekly).map(([k, x]) => `<button class="${k === S.weekly ? 'on' : ''}" data-act="weekly" data-v="${k}">${x.label}</button>`).join('')}</div>${tag(w.dirty && !draft ? '修改未定稿' : draft ? '草稿' : '已定稿', draft || w.dirty ? 'warn' : 'good')}<span class="sp"></span>${draft ? `<button class="ibtn sm" data-act="weekly-regen" title="重新生成">${ic('refresh')}</button>` : ''}<button class="ibtn sm" data-act="weekly-copy" title="复制 Markdown">${ic('copy')}</button><button class="btn sm locked" data-act="locked" data-msg="第一期只读：不会向飞书写入或发送">${ic('lock')}<span class="lbl">发送到飞书</span></button>${fin}${sideBtn('weekly')}</div>`
    const src = `<div class="wsrc">${ic('layers', 13)}<span>只用本周已确认的内容：</span>${(WSRC[S.weekly] || D.weeklySources).map(([l, n]) => `<span><b>${n}</b> ${l}</span>`).join('')}<span class="faint">· ${esc(w.note)}</span></div>`
    return bar + banner(wid, w) + src + `<article class="reader" id="weeklyDoc">${tracked(wid, w.html)}</article>`
  }

  // ---------- 方法 ----------
  function pMethods() {
    const built = D.skills.filter((k) => k.built).length
    return `<div class="page"><div class="page-h"><div><h1>方法</h1><p>${D.skills.length} 个 AI PM 方法按工作阶段排列：已建 ${built} 个，${D.skills.length - built} 个等资料补齐。在任何对话里输入 / 调用；好用的做法可以让 LZX「沉淀成方法」，定稿后出现在这里。</p></div><span class="sp"></span><div class="legend"><span><i style="--c:var(--success)"></i>已建 ${built}</span><span><i class="dash"></i>待补 ${D.skills.length - built}</span></div></div>
      <div class="methods">${D.stages.map((s, i) => `<div class="mcol"><span class="idx">0${i + 1}</span><h4>${s.name}</h4>${D.skills.filter((k) => k.stage === i).map((k) => `<button class="stile ${k.built ? '' : 'gap'}" data-act="method" data-id="${k.id}"><span class="id"><span>${k.id}</span>${k.built ? tag(k.id === 'SK-19' ? '刚沉淀' : '已建', 'good') : tag('待补')}</span><b>${esc(k.name)}</b><p>${esc(k.q)}</p><span class="out">产出：${esc(k.out)}</span></button>`).join('')}</div>`).join('')}</div></div>`
  }
  function methodModal(id) {
    const k = skill(id), st = D.stages[k.stage], cur = S.active.split(':'), pid = ['project', 'thread', 'pv'].includes(cur[0]) ? cur[1] : 'cs'
    const body = `<div class="eyebrow">${k.id} · ${st.name}</div><p style="font-size:14.5px;margin:8px 0 12px">${esc(k.q)}</p><dl class="facts" style="margin:0"><div><dt>产出</dt><dd>${esc(k.out)}</dd></div><div><dt>调用</dt><dd class="mono">${k.cmd || '—'}</dd></div><div><dt>状态</dt><dd>${k.built ? tag('已建 · 已验证', 'good') : tag('方法待补', 'warn')}</dd></div></dl>
      ${k.built ? `<label class="field">在哪个项目使用<select id="methodProject">${D.projects.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${p.emoji} ${esc(p.name)}</option>`).join('')}</select></label><label class="field">从这个问题开始<textarea id="methodPrompt">${esc(k.cmd)} 帮我用这个方法过一遍：</textarea></label>` : `<div class="verdict" style="margin:12px 0 0">${ic('alert')}${esc(k.gap)}。补齐资料后在「AI能力建设」里建设。</div>`}`
    modal({ title: k.name, icon: `<span class="pic">${ic('layers')}</span>`, body, foot: k.built ? `<span class="hint">${ic('shield')}方法只给思路和建议，结论由你确认</span><button class="btn" data-act="close">取消</button><button class="btn primary" data-act="method-go" data-id="${k.id}">${ic('chat')}在主线中使用</button>` : '<button class="btn" data-act="close">知道了</button>' })
  }
  function methodGo(id) {
    const k = skill(id), pid = $('#methodProject').value, text = $('#methodPrompt').value
    activate(ensureMain(pid))
    prefill($('#in-thread'), text)
    toast(`已带入「${proj(pid).name}」主线：${k.name}`)
  }

  // ---------- 记忆 ----------
  function pMemory() {
    if (S.memTab !== 'me' && !proj(S.memTab)) S.memTab = 'me'
    const tabs = [['me', ic('user', 13) + '关于你', D.mem.me.length], ...D.projects.map((p) => [p.id, p.emoji + ' ' + esc(p.name), (D.mem.projects[p.id] || []).length])]
    const cur = S.memTab, list = cur === 'me' ? D.mem.me : (D.mem.projects[cur] || [])
    const ORDER = ['刚记住', '目标与范围', '已确认结论', '约束', '术语', '关键人', '还没定', '写作偏好', '工作规则', '关注范围', '同事'], rank = (k) => (ORDER.indexOf(k) + 1 || 99)
    const kinds = [...new Set(list.map((m) => m.kind))].sort((x, y) => rank(x) - rank(y)), pend = D.mem.pending
    const where = (q) => q.project ? `${proj(q.project).emoji} ${esc(proj(q.project).name)}` : '关于你'
    return `<div class="page mempage"><div class="page-h"><div><h1>记忆</h1><p>确认过的结论、决策和偏好会成为记忆，每次对话自动带上。每条都能看来源、修改或忘掉。</p></div><span class="sp"></span><label class="swl"><span>自动提出记忆建议</span><button class="switch ${S.memSuggest ? 'on' : ''}" data-act="mem-suggest" aria-label="自动提出记忆建议"></button></label></div>
      ${pend.length ? `<section class="card mem-pend"><div class="card-h">${ic('brain')}<h3>等你确认 · ${pend.length}</h3><span class="sp"></span><span class="faint" style="font-size:11.5px">个人偏好直接记、可撤销；项目记忆要你确认</span></div><div class="card-b">${pend.map((q) => `<div class="memrow ${S.memFocus === q.id ? 'focus' : ''}" data-mem="${q.id}"><span class="body"><span class="t1">${esc(q.text)}</span><span class="t2">${where(q)} · ${esc(q.src)}</span></span><span class="acts on"><button class="btn sm ghost" data-act="mem-reject" data-id="${q.id}">不用</button><button class="btn sm primary" data-act="mem-accept" data-id="${q.id}">${ic('check')}记住</button></span></div>`).join('')}</div></section>` : ''}
      <div class="memtabs">${tabs.map(([k, l, n]) => `<button class="${cur === k ? 'on' : ''}" data-act="mem-tab" data-v="${k}">${l}<span class="n">${n}</span></button>`).join('')}</div>
      ${kinds.map((k) => `<div class="memg"><h4>${esc(k)}</h4>${list.filter((m) => m.kind === k).map((m) => `<div class="memrow ${m.fresh ? 'fresh' : ''} ${S.memFocus === m.id ? 'focus' : ''}" data-mem="${m.id}"><span class="body"><span class="t1">${esc(m.text)}</span><span class="t2">${ic('doc', 11)}${esc(m.src)}</span></span><span class="acts"><button class="ibtn sm" data-act="toast" data-msg="原型：直接修改这一条" title="修改">${ic('edit')}</button><button class="ibtn sm" data-act="mem-forget" data-id="${m.id}" title="忘掉">${ic('x')}</button></span></div>`).join('')}</div>`).join('') || `<div class="card empty">${ic('brain')}还没有记忆。定稿文档、入库纪要、拍板决策时会提出建议。</div>`}
      <div class="mem-foot">${ic('lock', 14)}<span>${cur === 'me' ? '关于你的记忆存放在 <span class="mono">~/Library/Application Support/LZX Lab/memory/me.md</span>' : `项目记忆存放在 <span class="mono">projects/${esc(proj(cur).name)}/.simin/memory.md</span>，可以直接打开修改，也会跟着项目进 Git`}。记忆只保存在本机，对话时作为上下文发给 DeepSeek。</span></div></div>`
  }
  function memFind(id) { if (D.mem.me.some((m) => m.id === id)) return D.mem.me; for (const k in D.mem.projects) if (D.mem.projects[k].some((m) => m.id === id)) return D.mem.projects[k]; return null }

  // ---------- 使用旅程（原型说明） ----------
  const PRINCIPLES = [['chat', '一个入口', '首页就是对话。想做什么直接说，LZX 去找文件、开分页、跑方法。'], ['doc', '一个工作面', '文档和对话并排。PRD、纪要、周报、方法都在这里边聊边改。'], ['shield', '一次确认', 'LZX 的修改以修订显示在文档里，你接受才写入；定稿后就是默认版本。'], ['brain', '一份记忆', '确认过的结论、决策和你的偏好都会记住，下次自动带上，随时可查可改。']]
  const JOURNEY = [
    ['08:50', '首页 · 问一句', '打开 LZX，在首页问「今天有什么要我处理的」。', '08:30 已经读完日历、妙记、竞品和 AI HOT，用一条消息回答，每条都能点进去。', '无，只读', 'ask', '今天有什么要我处理的？'],
    ['09:10', '收件箱 · 一处清完', '打开「收件箱」，把要确认、要拍板的事一件件处理掉。', '把修订、拍板、新纪要、周报草稿和记忆建议放在一处，排好先后。', '拍板、接受修订、入库', 'open', 'inbox'],
    ['11:40', '会后 · 纪要边聊边改', '打开预评审纪要，让 LZX 把王磊的意见单独列出来，勾选后入库。', '从妙记起草纪要，列出决策和待办候选；入库后把结论提为项目记忆。', '勾选入库、确认记忆', 'open', 'minutes:m2'],
    ['14:30', '写 PRD · 边聊边改', '在 PRD 旁边说「补上 §6 的模型超时兜底」，接受修订后确认定稿。', '直接在文档里写修订，引用项目记忆里的约束；定稿后提出值得记住的结论。', '逐条接受 → 确认定稿 → 记住结论', 'try-prd', 'prd'],
    ['15:30', '新想法 · 梳理项目', '在「销售线索 Copilot」的梳理进度里点「一起写问题定义卡」。', '按「问题澄清」方法起一版，标出推断和未知，边问边改。', '定稿后结论进项目记忆', 'cowrite', 'sales'],
    ['16:30', '追竞品 · 存证据', '看情报，把和自己项目有关的一条存为证据，或开专题讨论。', '每天盯 3 个竞品和 AI HOT，写明「和你的关系」。', '存为证据要确认', 'open', 'radar'],
    ['周五 17:00', '周报 · 只用确认过的', '打开周报草稿，说「风险写具体一点」，改完定稿。', '只用本周已入库、已拍板、已定稿的内容拼草稿，没定的事不会写成结论。', '定稿保存；发飞书第一期锁定', 'open', 'weekly'],
    ['随时', '记忆与方法 · 越用越懂你', '说「记住：……」，或「把今天的会后流程沉淀成方法」。', '个人偏好直接记、可以撤销；项目记忆先确认；方法定稿后用 / 调用。', '项目记忆、方法定稿要确认', 'open', 'memory'],
  ]
  const IDEAS = [['本版', '首页只留对话，待处理的事集中到「收件箱」'], ['本版', '修订直接写在文档里，不再弹窗看差异'], ['本版', '定稿即默认：对话优先引用定稿版本，旧版本保留可查'], ['本版', '记忆可见：回复里写明用了哪几条；记忆是项目里的 Markdown 文件，能直接改'], ['本版', '在输入框里用 / 调用方法、@ 引用文档，就地补全'], ['本版', '周报只用确认过的内容自动拼装'], ['下期', '随手记：⌥Space 全局唤起，把想法、链接、截图丢给 LZX，自动归到项目'], ['下期', '会前一页纸：会前 30 分钟把相关记忆和未决问题推到收件箱'], ['下期', '记忆体检：每周提示过期或互相矛盾的记忆，由你清理']]
  function pJourney() {
    const loop = [['chat', '说', '在首页、项目或文档旁边'], ['doc', '边聊边改', '修订直接写在文档里'], ['shield', '确认定稿', '接受才写入，定稿成默认'], ['brain', '记住', '结论进记忆，下次自动带上']]
    return `<div class="jr">
      <div class="jr-hero"><div class="eyebrow">原型说明 · 第 3 版 · 2026-10-12</div><h1>思敏的一天</h1><p>界面只常驻三样东西：对话、文档、记忆。其余功能放在收件箱、⌘K 和侧栏里，需要时再出现。每个时刻右边的「试一下」会直接带你到原型里对应的地方。</p></div>
      <div class="loop">${loop.map(([i, t, s], n) => `<div class="lnode"><span class="pic">${ic(i)}</span><span><b>${t}</b><small>${s}</small></span></div>${n < loop.length - 1 ? `<span class="larrow">${ic('arrowR', 16)}</span>` : ''}`).join('')}<span class="lback">${ic('undo', 13)}下次对话自动带上</span></div>
      <div class="princ">${PRINCIPLES.map(([i, t, s]) => `<div class="card"><span class="pic">${ic(i)}</span><b>${t}</b><p>${s}</p></div>`).join('')}</div>
      <h2 class="jr-h">一天里的 8 个时刻</h2>
      <div class="day">${JOURNEY.map(([tm, t, you, sim, conf, act, arg]) => `<article class="card moment"><span class="tm">${tm}</span><div class="mo-h"><h3>${t}</h3><button class="btn sm primary" data-act="${act}" data-k="${arg}" data-q="${esc(arg)}" data-id="${arg}">试一下 ${ic('arrowR', 12)}</button></div><div class="mcols"><div><small>你</small>${esc(you)}</div><div><small>LZX</small>${esc(sim)}</div><div><small>确认点</small>${esc(conf)}</div></div></article>`).join('')}</div>
      <h2 class="jr-h">还能优化的方向</h2>
      <div class="card ideas">${IDEAS.map(([w, t]) => `<div class="idea">${tag(w, w === '本版' ? 'good' : '')}<span>${esc(t)}</span></div>`).join('')}</div>
    </div>`
  }
  function tryPrd() {
    S.side['doc:prd'] = 'chat'; openDoc('prd')
    setTimeout(() => prefill($('#in-doc'), '补上 §6 的模型超时兜底'), S.reduced ? 20 : 160)
  }

  // ---------- 自动任务 ----------
  function pAgent() {
    const B = D.boundary, running = D.automations.filter((a) => a.running !== undefined && a.on).length
    return `<div class="page"><div class="card ahero">${orb('xl')}<div><div class="eyebrow">个人搭档 · ${D.model}</div><h2>自动任务与权限</h2><p>帮你盯日程、会议、竞品和资讯；能自动做的只有读取和起草，写入要你确认，对外发送一律不做。</p></div><div class="meters"><div><b>${running}</b><small>运行中</small></div><div><b>7</b><small>今日已完成</small></div><div><b>${inboxCount()}</b><small>在收件箱</small></div></div></div>
      <div class="bound"><div class="card auto"><h4>${ic('zap')}自动执行</h4><ul>${B.auto.map((x) => `<li>${esc(x)}</li>`).join('')}<li>修改工作台偏好、记住个人偏好（可撤销）</li></ul></div><div class="card confirm"><h4>${ic('shield')}需要你确认</h4><ul>${B.confirm.map((x) => `<li>${esc(x)}</li>`).join('')}<li>写入项目记忆、定稿方法</li></ul></div><div class="card deny"><h4>${ic('lock')}禁止（除非你确认）</h4><ul>${B.deny.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
      <section class="card" style="margin-bottom:14px"><div class="card-h">${ic('clock')}<h3>自动化</h3><span class="faint" style="font-size:11.5px">结果都进收件箱</span><span class="sp"></span><button class="btn sm" data-act="toast" data-msg="原型：用一句话描述新的自动化">${ic('plus')}新建</button></div>
        ${D.automations.map((a) => `<div class="arow" data-row="${a.id}"><span class="ic">${ic(a.icon === 'news' ? 'flame' : a.icon)}</span><span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small><small class="last-inline">上次 ${esc(a.last)}</small><span class="run-slot">${a.running !== undefined && a.on ? `<div class="bar"><i style="--v:${a.running}%"></i></div><small>${esc(a.runningText)} · ${a.running}%</small>` : ''}</span></span><span class="when">${esc(a.when)}<small>下次 ${esc(a.next)}</small></span><span class="last"><small>上次 ${esc(a.last)}</small><small>${a.reads.map(esc).join(' · ')}</small></span><span class="mode">${a.mode === 'auto' ? tag('自动', 'good') : tag('草稿 · 需确认', 'warn')}</span><span class="acts"><button class="btn sm ghost" data-act="auto-run" data-id="${a.id}">${ic('play', 11)}运行</button><button class="switch ${a.on ? 'on' : ''}" data-act="auto-toggle" data-id="${a.id}" aria-label="开关"></button></span></div>`).join('')}
      </section>
      <div class="pgrid"><section class="card c7"><div class="card-h">${ic('plug')}<h3>连接</h3>${tag('第一期全部只读')}</div><div class="card-b"><div class="conns">${D.connections.map((c) => `<div class="conn ${c.ok ? '' : 'off'}"><span class="ic">${ic(c.icon === 'news' ? 'flame' : c.icon)}</span><span><b>${esc(c.name)}</b><small>${esc(c.state)} · ${esc(c.note)}</small></span></div>`).join('')}</div></div></section>
        <section class="card c5"><div class="card-h">${ic('brain')}<h3>记忆</h3><span class="sp"></span><button class="more" data-act="open" data-k="memory">管理 ${ic('chevR', 11)}</button></div><div class="card-b">${D.mem.me.slice(0, 5).map((m) => `<div class="mem">${ic('spark')}<span>${esc(m.text)}</span></div>`).join('')}</div></section>
        <section class="card c12"><div class="card-h">${ic('list')}<h3>今日运行记录</h3></div><div class="card-b">${D.runlog.map(([t, n, r]) => `<div class="log"><span class="tm">${t}</span><span class="nm">${esc(n)}</span><span>${esc(r)}</span></div>`).join('')}</div></section></div></div>`
  }
  function runAuto(id) {
    const a = D.automations.find((x) => x.id === id), slot = $(`[data-row="${id}"] .run-slot`); if (!slot) return
    slot.innerHTML = `<div class="bar"><i style="--v:4%;transition:width 1.6s cubic-bezier(.4,0,.2,1)"></i></div><small>正在运行……</small>`
    requestAnimationFrame(() => requestAnimationFrame(() => { const i = slot.querySelector('.bar i'); if (i) i.style.setProperty('--v', '100%') }))
    setTimeout(() => { a.last = '刚刚 · 手动运行'; delete a.running; D.runlog.unshift([D.now.time, a.name, '手动运行 · 完成（原型示例）', 'ok']); if (S.active === 'agent') renderContent(false); renderSide(); toast(`${a.name} 已完成，见今日运行记录`) }, S.reduced ? 100 : 1900)
  }

  // ---------- 设置 ----------
  function pSettings() {
    const row = (t, s, ctl) => `<div class="srow2"><span class="body"><b>${t}</b><small>${s}</small></span>${ctl}</div>`
    return `<div class="page"><div class="page-h"><div><h1>设置</h1><p>工作台偏好。模型与凭据沿用现有 Agent 设置。也可以直接在对话里说「把发送方式改成 ⌘Enter」。</p></div></div><div class="set">
      <section class="card"><h3>外观</h3>${row('浅色', '沿用 v1 设计基线：白色表面、浅灰画布、黑色主操作', tag('当前'))}${row('减少动态', '关闭打字、呼吸和过渡效果', `<button class="switch ${S.reduced ? 'on' : ''}" data-act="reduced" aria-label="减少动态"></button>`)}${row('收起侧栏', '⌘\\ 也可以切换', `<button class="switch ${S.collapsed ? 'on' : ''}" data-act="toggle-side" aria-label="收起侧栏"></button>`)}</section>
      <section class="card"><h3>对话</h3>${row('发送方式', S.sendMode === 'enter' ? 'Enter 发送，Shift+Enter 换行' : '⌘+Enter 发送，Enter 换行', `<div class="seg"><button class="${S.sendMode === 'enter' ? 'on' : ''}" data-act="sendmode" data-v="enter">Enter</button><button class="${S.sendMode === 'mod' ? 'on' : ''}" data-act="sendmode" data-v="mod">⌘ Enter</button></div>`)}${row('写入方式', S.confirm === 'ro' ? '只读：LZX 只给建议，不写修订' : '写入前确认：修订接受后才写入，定稿由你决定', `<div class="seg"><button class="${S.confirm !== 'ro' ? 'on' : ''}" data-act="confirm" data-v="confirm">写入前确认</button><button class="${S.confirm === 'ro' ? 'on' : ''}" data-act="confirm" data-v="ro">只读</button></div>`)}${row('模型', D.model + ' · 连接正常', '<button class="btn sm" data-act="toast" data-msg="原型：打开现有的模型与连接设置">模型与连接</button>')}${row('自动任务与权限', '定时简报、竞品监控、会后纪要等；权限边界', '<button class="btn sm" data-act="open" data-k="agent">打开</button>')}</section>
      <section class="card"><h3>记忆</h3>${row('对话默认带上记忆', '关闭后，只用你在对话里说的内容；单次对话也可以在输入框下方关闭', `<button class="switch ${S.memOff ? '' : 'on'}" data-act="mem-default" aria-label="带上记忆"></button>`)}${row('自动提出记忆建议', '定稿文档、入库纪要后，提出值得记住的结论', `<button class="switch ${S.memSuggest ? 'on' : ''}" data-act="mem-suggest" aria-label="记忆建议"></button>`)}${row('管理记忆', `关于你 ${D.mem.me.length} 条，项目记忆 ${Object.values(D.mem.projects).reduce((n, l) => n + l.length, 0)} 条`, '<button class="btn sm" data-act="open" data-k="memory">打开</button>')}</section>
      <section class="card"><h3>常用与分页</h3>${row('启动时恢复分页', '重新打开后回到上次的分页和对话', '<button class="switch on" data-act="toast" data-msg="原型：恢复分页设置"></button>')}${row('常用磁贴', `已固定 ${S.pins.length} 个；悬停可以取消固定`, '<button class="btn sm" data-act="reset-pins">恢复默认</button>')}</section>
      <section class="card"><h3>数据</h3>${row('数据目录', '<span class="mono">~/Library/Application Support/LZX Lab</span>', '<button class="btn sm" data-act="toast" data-msg="原型：在访达中显示">在访达中显示</button>')}${row('项目目录', '<span class="mono">~/Desktop/DSH-PM工作台/projects</span>', '')}${row('每日自动备份', '会话、设置、记忆与项目元数据 · 保留 14 天', '<button class="switch on" data-act="toast" data-msg="原型：备份设置"></button>')}</section>
      <section class="card"><h3>快捷键</h3>${[['⌘K', '搜索或执行命令'], ['⌘N', '新对话'], ['⌘T / ⌘W', '新分页 / 关闭分页'], ['⌘[ / ⌘]', '后退 / 前进'], ['⌘\\', '收起侧栏'], ['/ 与 @', '在输入框里调用方法、引用文档'], ['Esc', '关闭弹层']].map(([k, l]) => row(l, '', `<span class="kbd" style="height:22px">${k}</span>`)).join('')}</section></div></div>`
  }

  // ---------- 浮层 ----------
  function modal({ title, body, foot, cls = '', icon = '' }) {
    $('#layer').innerHTML = `<div class="overlay" data-overlay><div class="modal ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-h">${icon}<h2>${esc(title)}</h2><button class="ibtn sm" data-act="close" aria-label="关闭">${ic('x')}</button></div><div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div></div>`
    setTimeout(() => { const f = $('#layer [data-autofocus]'); if (f) f.focus() }, 60)
  }
  function closeLayer() { $('#layer').innerHTML = '' }
  function menu(anchor, html) {
    const r = anchor.getBoundingClientRect()
    $('#layer').innerHTML = `<div class="overlay clear" data-overlay><div class="menu" role="menu">${html}</div></div>`
    const m = $('#layer .menu'), h = m.offsetHeight, w = m.offsetWidth
    m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'
    m.style.top = (r.bottom + 6 + h > innerHeight - 8 ? r.top - 6 - h : r.bottom + 6) + 'px'
  }
  const mi = (act, icon, label, sub, on, extra = '') => `<button class="mi" data-act="${act}" ${extra}>${ic(icon)}<span>${label}${sub ? `<small>${sub}</small>` : ''}</span>${on ? ic('check', 13, 'ck') : ''}</button>`
  function decideModal(id) {
    const d = decision(id)
    if (!d || d.status !== 'pending') return toast('这个决策已经拍板了')
    const p = proj(d.project), rec = d.options.find((o) => o.rec) || d.options[0]
    S.pick = rec.k; S.autoWhy = `选择 ${rec.k}：${rec.why}`
    modal({ title: '拍板', cls: 'wide', icon: `<span class="pic">${ic('scale')}</span>`,
      body: `<div class="eyebrow">${p.emoji} ${esc(p.name)} · 截止 ${esc(d.due)}</div><h3 style="margin:6px 0 14px;font-size:17px;font-weight:500">${esc(d.q)}</h3>${d.options.map((o) => `<button class="opt ${o.k === S.pick ? 'on' : ''}" data-act="pick" data-k="${o.k}"><span class="k">${o.k}</span><span class="body"><b>${esc(o.t)}${o.rec ? tag('AI 建议', 'accent') : ''}</b><p>${esc(o.why)}</p></span></button>`).join('')}<label class="field">你的理由（会和依据一起记入决策日志，并成为项目记忆）<textarea id="whyInput">${esc(S.autoWhy)}</textarea></label>`,
      foot: `<span class="hint">${ic('lock')}这是你的决定，AI 不会替你拍板</span><button class="btn" data-act="close">稍后</button><button class="btn primary" data-act="decide-ok" data-id="${d.id}">${ic('check')}确认决策</button>` })
  }
  function confirmDecision(id) {
    const d = decision(id), o = d.options.find((x) => x.k === S.pick)
    Object.assign(d, { status: 'decided', choice: o.k, chosen: `${o.k} · ${o.t}`, why: $('#whyInput').value.trim() || o.why, date: '今天' })
    if (id === 'd1') { const i4 = D.review.issues.find((x) => x.id === 'i4'); if (i4) i4.decided = o.k === 'A' ? '已拍板 · 待改 §4.2' : '已拍板 · 待改 §3 范围' }
    ;(D.mem.projects[d.project] = D.mem.projects[d.project] || []).unshift({ id: 'dm' + Date.now(), kind: '已确认结论', text: `${d.q.replace(/[？?]$/, '')}：${o.t}`, src: '决策 · 今天', fresh: true })
    closeLayer(); toast(`已记入决策日志和「${proj(d.project).name}」的项目记忆`)
    if (SPLIT.includes(S.active.split(':')[0])) { refreshDocMain(); if (sideOf(S.active) === 'review') refreshSide() } else renderContent(false)
    renderSide(); renderTop()
  }
  function proposalModal(id) {
    const pr = proposal(id); if (!pr) return toast('这个修改已经处理过了')
    if (pr.doc) return openChg(id)
    const p = proj(pr.project)
    let body = `<div class="eyebrow">${p.emoji} ${esc(p.name)} · 来自${esc(pr.from)}</div>`
    if (pr.kind === 'todos') body += `<div style="margin-top:12px">${pr.items.map((t) => `<div class="cand">${ic('list')}<span class="body">${esc(t.text)}<small>${esc(t.owner)} · ${esc(t.due)}</small></span></div>`).join('')}</div>`
    else body += `<div style="margin-top:12px">${pr.items.map((e) => `<div class="ev ${e.kind}"><p>${esc(e.text)}</p><small>${tag({ fact: '事实', infer: '推断', unknown: '未知' }[e.kind], e.kind)} 写入证据板</small></div>`).join('')}</div>`
    modal({ title: pr.kind === 'todos' ? '确认待办入库' : '确认证据入库', cls: 'wide', icon: `<span class="pic">${ic('diff')}</span>`, body,
      foot: `<span class="hint">${ic('shield')}AI 不会自己写入</span><button class="btn" data-act="reject" data-id="${pr.id}">取消，不写入</button><button class="btn primary" data-act="accept" data-id="${pr.id}">${ic('check')}确认写入</button>` })
  }
  function openChg(id) {
    const pr = proposal(id); if (!pr) return toast('这个修改已经处理过了')
    S.scrollChg = id
    if (pr.doc.startsWith('weekly:')) { S.weekly = pr.doc.slice(7); if (S.active === 'weekly') { renderContent(false) } else activate('weekly'); return }
    if (S.active === 'doc:' + pr.doc) { S.scrollChg = null; flashChg(id); return }
    openDoc(pr.doc)
  }
  function newProjectModal() {
    modal({ title: '新建项目', cls: 'narrow', icon: `<span class="pic">${ic('folder')}</span>`,
      body: `<label class="field">项目名<input id="npName" data-autofocus placeholder="例如：AI 销售陪练"></label><label class="field">一句话想法（可选，会作为主线的第一句话）<textarea id="npIdea" placeholder="还没想清楚也没关系，先说一句"></textarea></label><p class="faint" style="font-size:12px">会在 projects/ 下建一个空文件夹和一份空的项目记忆，不预建任何文档。</p>`,
      foot: `<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="new-project-ok">${ic('plus')}创建</button>` })
  }
  async function newProjectOk() {
    const name = $('#npName').value.trim(), idea = $('#npIdea').value.trim()
    if (!name) { $('#npName').focus(); return toast('先给项目起个名字') }
    if (D.projects.some((p) => p.name === name)) return toast('已经有同名项目了')
    const id = 'p' + Date.now()
    D.projects.push({ id, name, emoji: '📁', glyph: name.slice(0, 1), color: '#657edb', stage: 0, stageNote: '刚开始', progress: 0, health: 'new', healthText: '新想法', goal: idea || '还没写目标，先在主线里聊清楚。', next: { label: '把问题聊清楚', when: '现在' }, last: '刚刚', counts: { docs: 0, evidence: 0, todos: 0 }, facts: [], risks: [], skillState: {}, need: [], next3: [{ text: '和 LZX 一起写问题定义卡', why: '先分清问题和方案', act: 'stage', arg: id, icon: 'bulb' }], activity: [['刚刚', '新建项目', '空文件夹 · projects/' + name]] })
    D.docs[id] = []; D.stageDocs[id] = Array(8).fill(null); D.mem.projects[id] = []
    D.threads[id] = [{ id: 'main', name: '主线', pinned: true, last: '刚刚', msgs: [] }]; D.recent.unshift(`thread:${id}:main`); S.open[id] = true
    activate(`thread:${id}:main`); toast(`已创建「${name}」· projects/${name}/`)
    if (idea) {
      const th = D.threads[id][0], um = { role: 'user', text: idea }; th.msgs.push(um)
      $('#msgs').innerHTML = msgHTML(um)
      const r = { role: 'ai', skill: 'SK-01', steps: ['读取 你的想法', '应用方法 · 问题澄清与定义'], html: '<p>好，我们先把问题说清楚，不急着写文档。先确认三件事：</p><ol><li>这件事<b>谁</b>在做、在<b>什么场景</b>下最痛？</li><li>他们现在怎么解决？哪一步最费时间？</li><li>你说的是一个<b>问题</b>，还是已经想好的<b>方案</b>？</li></ol><p>聊得差不多了，说「起草问题定义卡」，我把它开在旁边，我们边聊边写。</p>' }
      th.msgs.push(r); await streamInto(r)
    }
  }
  function newDocModal(pid) {
    modal({ title: '新建文档', cls: 'narrow', icon: `<span class="pic">${ic('doc')}</span>`,
      body: `<label class="field">放进<select id="ndProject">${D.projects.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${p.emoji} ${esc(p.name)}</option>`).join('')}</select></label><label class="field">文件名<input id="ndName" data-autofocus value="未命名.md"></label><label class="field">起点<select><option>空白</option><option>PRD 骨架（审查清单结构）</option><option>竞品分析骨架</option><option>访谈提纲骨架</option></select></label><p class="faint" style="font-size:12px">文档会和对话并排打开；LZX 写的内容以修订显示，你接受后才写入。</p>`,
      foot: `<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="new-doc-ok">${ic('plus')}创建</button>` })
  }
  function newDocOk() {
    const pid = $('#ndProject').value, name = $('#ndName').value.trim() || '未命名.md', file = /\.(md|txt|html)$/i.test(name) ? name : name + '.md'
    if ((D.docs[pid] || []).some((d) => d.name === file)) return toast('同名文件已存在，不会覆盖')
    const id = 'd' + Date.now(); (D.docs[pid] = D.docs[pid] || []).unshift({ id, name: file, type: file.endsWith('.html') ? 'html' : 'md', status: '草稿', tone: '', updated: '刚刚', skill: '', ver: 'v0.1', preview: '新建的空白文档' })
    D.docBodies[id] = `<h1>${esc(plain(file))}</h1><p class="meta">草稿 v0.1</p><!--end-->`
    S.open[pid] = true; activate('doc:' + id); toast(`已创建 ${file}`)
  }
  function newThreadModal(pid) {
    modal({ title: '新专题', cls: 'narrow', icon: `<span class="pic">${ic('hash')}</span>`, body: `<label class="field">专题名<input id="ntName" data-autofocus placeholder="例如：退款动作边界"></label><p class="faint" style="font-size:12px">专题挂在「${esc(proj(pid).name)}」主线下面，结论确认后可以写回文档、记进项目记忆。</p>`,
      foot: `<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="new-thread-ok" data-id="${pid}">${ic('plus')}创建</button>` })
  }
  function newThreadOk(pid) {
    const name = $('#ntName').value.trim(); if (!name) return toast('先起个名字')
    const th = { id: 't' + Date.now(), name, last: '刚刚', msgs: [] }
    ;(D.threads[pid] = D.threads[pid] || [{ id: 'main', name: '主线', pinned: true, last: '', msgs: [] }]).push(th)
    D.recent.unshift(`thread:${pid}:${th.id}`); activate(`thread:${pid}:${th.id}`); toast(`已创建专题：${name}`)
  }
  function radarSaveModal(id) {
    const r = radarItem(id)
    modal({ title: '存为证据', cls: 'narrow', icon: `<span class="pic">${ic('flag')}</span>`,
      body: `<label class="field">项目<select id="rsProject">${D.projects.map((p) => `<option value="${p.id}" ${p.id === r.project ? 'selected' : ''}>${p.emoji} ${esc(p.name)}</option>`).join('')}</select></label><label class="field">类型<select id="rsKind"><option value="fact">事实（有来源）</option><option value="infer">推断</option><option value="unknown">未知 · 待验证</option></select></label><label class="field">内容<textarea id="rsText">${esc(r.title)}</textarea></label><p class="faint" style="font-size:12px">来源记为「${esc(r.who)} · ${esc(r.src)}」。</p>`,
      foot: `<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="radar-save-ok" data-id="${r.id}">${ic('check')}确认入库</button>` })
  }
  function radarSaveOk(id) {
    const r = radarItem(id), pid = $('#rsProject').value
    ;(D.evidence[pid] = D.evidence[pid] || []).unshift({ id: 'r' + Date.now(), kind: $('#rsKind').value, text: $('#rsText').value.trim() || r.title, src: `${r.who} · ${r.src}`, conf: { fact: '高', infer: '中', unknown: '' }[$('#rsKind').value] })
    closeLayer(); toast(`已存入「${proj(pid).name}」的证据板`)
  }

  // ---------- 命令面板 ----------
  let palItems = []
  function buildPalette() {
    const items = []
    ;['home', 'inbox', 'projects', 'meetings', 'radar', 'weekly', 'memory', 'methods', 'agent', 'settings', 'journey'].forEach((k) => items.push({ g: '打开', l: FIXED[k].title, i: FIXED[k].ic, hint: '', run: () => activate(k) }))
    items.push({ g: '操作', l: '新对话', i: 'edit', hint: '⌘N', run: () => goHome() })
    items.push({ g: '操作', l: '新建项目', i: 'plus', hint: '', run: newProjectModal })
    items.push({ g: '操作', l: '固定当前分页到常用', i: 'pin', hint: '', run: pinCurrent })
    D.projects.forEach((p) => items.push({ g: '项目', l: p.emoji + ' ' + p.name, i: 'folder', hint: p.noStages ? '' : D.stages[p.stage].name, at: true, run: () => openProject(p.id) }))
    D.projects.forEach((p) => (D.docs[p.id] || []).forEach((d) => items.push({ g: '文档', l: d.name, i: d.type === 'html' ? 'code' : 'doc', hint: p.name, at: true, s: (d.preview || '') + ' ' + textOf(docSrc(d.id) || ''), run: () => openDoc(d.id) })))
    D.decisions.forEach((d) => items.push({ g: '决策', l: d.q, i: 'scale', hint: d.status === 'pending' ? '待拍板' : d.chosen, run: () => d.status === 'pending' ? decideModal(d.id) : activate(`pv:${d.project}:decisions`) }))
    D.recent.filter((k) => tabInfo(k)).forEach((k) => items.push({ g: '对话', l: tabInfo(k).title, i: 'chat', hint: '', run: () => activate(k) }))
    D.skills.forEach((k) => items.push({ g: '方法', l: `${k.id} ${k.name}`, i: 'layers', hint: k.built ? k.cmd : '待补', slash: true, run: () => methodModal(k.id) }))
    D.meetings.forEach((m) => items.push({ g: '会议', l: m.title, i: 'calendar', hint: `${m.day} ${m.time}`, run: () => { if (m.minutes && m.status === 'minuted') activate('minutes:' + m.id); else { S.meeting = m.id; activate('meetings') } } }))
    const goMem = (tab, id) => { S.memTab = tab; S.memFocus = id; if (S.active === 'memory') renderContent(false); else activate('memory') }
    D.mem.me.forEach((m) => items.push({ g: '记忆', l: m.text, i: 'brain', hint: '关于你', run: () => goMem('me', m.id) }))
    Object.entries(D.mem.projects).forEach(([pid, list]) => proj(pid) && list.forEach((m) => items.push({ g: '记忆', l: m.text, i: 'brain', hint: proj(pid).name, run: () => goMem(pid, m.id) })))
    D.mem.pending.forEach((q) => items.push({ g: '记忆', l: q.text, i: 'brain', hint: '待确认', run: () => goMem(q.project || 'me', q.id) }))
    return items
  }
  function openPalette(q = '') {
    $('#layer').innerHTML = `<div class="overlay atop" data-overlay><div class="palette" role="dialog" aria-label="命令面板"><div class="pal-in">${ic('search')}<input id="palIn" placeholder="搜索项目、文档、对话、会议、方法、记忆……  / 方法  @ 项目与文档" autocomplete="off" value="${esc(q)}"><span class="kbd">Esc</span></div><div class="pal-list" id="palList"></div><div class="pal-f"><span><span class="kbd">↑↓</span>选择</span><span><span class="kbd">↵</span>打开</span><span><span class="kbd">/</span>方法</span><span><span class="kbd">@</span>项目与文档</span></div></div></div>`
    S.pi = 0; filterPalette()
    const inp = $('#palIn'); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length)
    inp.addEventListener('input', () => { S.pi = 0; filterPalette() })
  }
  function filterPalette() {
    const raw = $('#palIn').value, f = raw.replace(/^[/@]/, '').trim().toLowerCase()
    let items = buildPalette()
    if (raw.startsWith('/')) items = items.filter((x) => x.slash); else if (raw.startsWith('@')) items = items.filter((x) => x.at)
    if (f) items = items.filter((x) => (x.l + ' ' + x.hint + ' ' + (x.s || '')).toLowerCase().includes(f)); else items = items.filter((x) => x.g !== '记忆' && x.g !== '决策')
    palItems = items.slice(0, 40)
    let g = '', html = ''
    palItems.forEach((x, i) => { if (x.g !== g) { g = x.g; html += `<div class="pg">${g}</div>` } html += `<button class="pi ${i === S.pi ? 'on' : ''}" data-act="pi" data-i="${i}">${ic(x.i)}<span>${esc(x.l)}</span><span class="hint">${esc(x.hint || '')}</span></button>` })
    const rawq = raw.replace(/^[/@]/, '').trim()
    $('#palList').innerHTML = html || `<div class="empty">没有找到「${esc(rawq)}」<button class="btn sm" data-act="ask" data-q="${esc(rawq)}">${ic('spark')}问 LZX</button></div>`
  }
  function runPalette(i) { const x = palItems[i]; if (!x) { const q = $('#palIn').value.replace(/^[/@]/, '').trim(); if (q) { closeLayer(); newChat(q) } return } closeLayer(); x.run() }

  // ---------- 常用 ----------
  function pinCurrent() {
    if (S.pins.includes(S.active)) return toast('已经在常用里了')
    if (S.pins.length >= 11) return toast('常用最多 11 个，先取消一个')
    S.pins.push(S.active); save(); renderSide(); renderTop(); toast('已固定到常用：' + tabInfo(S.active).title)
  }
  function goHome() { activate('home'); setTimeout(() => { const ta = $('#in-home'); if (ta) ta.focus() }, 30) }
  function setSide(v) {
    const key = S.active; S.side[key] = v
    if (v !== 'review' && key === 'doc:prd') $$('#docBody mark.flash').forEach((m) => m.classList.remove('flash'))
    renderContent(false)
  }

  // ---------- 动作 ----------
  const ACT = {
    open: (el) => activate(el.dataset.k),
    swap: (el) => swapTab(el.dataset.k),
    'close-tab': (el) => closeTab(el.dataset.k),
    'go-home': goHome,
    'new-chat': () => goHome(),
    'chats-all': () => { S.chatsAll = !S.chatsAll; renderSide() },
    'pin-open': (el) => { const k = el.dataset.k; if (k === 'x:aihot' || k === 'radar') { S.radarTab = k === 'x:aihot' ? 'industry' : 'all'; S.radarFocus = null; if (S.active === 'radar') { renderSide(); renderContent(false) } else activate('radar') } else activate(k) },
    unpin: (el) => { S.pins = S.pins.filter((k) => k !== el.dataset.k); save(); renderSide(); renderTop(); toast('已从常用中移除') },
    'pin-add': pinCurrent,
    'reset-pins': () => { S.pins = DEFAULT_PINS.slice(); save(); renderSide(); renderContent(false); toast('常用已恢复默认') },
    folder: (el) => { closeLayer(); S.open[el.dataset.id] = !S.open[el.dataset.id]; save(); renderSide() },
    'folder-open': (el) => openProject(el.dataset.id),
    'open-thread': (el) => { const [pid, tid] = el.dataset.k.split(':'); if (tid === 'main') ensureMain(pid); activate(`thread:${pid}:${tid}`) },
    'open-doc': (el) => openDoc(el.dataset.id),
    'open-chg': (el) => openChg(el.dataset.id),
    tab: (el) => activate(`pv:${S.active.split(':')[1]}:${el.dataset.id}`),
    stage: (el) => { const pid = el.dataset.id, i = el.dataset.i === undefined ? 0 : +el.dataset.i, did = (D.stageDocs[pid] || [])[i]; if (did && findDoc(did)) openDoc(did); else cowrite(pid, i) },
    cowrite: (el) => cowrite(el.dataset.id, 0),
    'try-prd': tryPrd,
    back, fwd: forward,
    reload: () => { renderContent(true); toast('已重新读取项目文件夹与飞书（只读）') },
    sync: () => toast('飞书日历、妙记、文档只读同步于 11:38；第一期不写入飞书'),
    'toggle-side': () => { if (innerWidth <= 980) { S.drawer = !S.drawer; $('#app').classList.toggle('drawer', S.drawer) } else { S.collapsed = !S.collapsed; save(); render(false) } },
    'close-drawer': () => { S.drawer = false; $('#app').classList.remove('drawer') },
    palette: (el) => openPalette(el.dataset.q || ''),
    pi: (el) => runPalette(+el.dataset.i),
    ask: (el) => { closeLayer(); newChat(el.dataset.q || '') },
    'ask-here': (el) => { const kind = S.active.startsWith('thread:') ? 'thread' : 'chat'; sendIn(kind, el.dataset.q) },
    'doc-ask': (el) => { const q = el.dataset.q; if (sideOf(S.active) !== 'chat') { S.side[S.active] = 'chat'; renderContent(false) } setTimeout(() => sendIn('doc', q), 30) },
    send: (el) => { const kind = el.dataset.kind, ta = $('#in-' + kind); if (ta && ta.value.trim()) return sendIn(kind); voice(el, ta) },
    'slash-pick': (el) => pickSlash(+el.dataset.i),
    side: (el) => setSide(el.dataset.v || el.dataset.k),
    'edit-doc': toggleEdit,
    finalize: (el) => finalize(el.dataset.id),
    'finalize-force': (el) => finalize(el.dataset.id, true),
    'accept-all': (el) => { const list = editsFor(el.dataset.id); list.forEach((pr) => accept(pr.id, true)); toast(`已接受 ${list.length} 处修订，写入了文件`) },
    'reject-all': (el) => { const list = editsFor(el.dataset.id); list.forEach((pr) => reject(pr.id, true)); toast('已全部拒绝，原文没有改动') },
    cplus: (el) => menu(el, `${mi('toast', 'doc', '添加文件', '文档、图片、PDF', false, 'data-msg="原型：选择文件"')}${mi('toast', 'mic', '会议录音', '转成纪要草稿', false, 'data-msg="原型：上传录音"')}${mi('toast', 'eye', '当前分页', '把正在看的内容带进对话', false, 'data-msg="已引用当前分页"')}`),
    'mode-menu': (el) => menu(el, `<div class="mh">写入方式</div>${mi('confirm', 'shield', '写入前确认', 'LZX 写修订，你接受后才写入', S.confirm !== 'ro', 'data-v="confirm"')}${mi('confirm', 'eye', '只读，不写入', '只给建议，不写修订', S.confirm === 'ro', 'data-v="ro"')}<div class="msep"></div><div class="mh">没有「跳过确认」：你的规则是写入需确认</div>`),
    'ctx-menu': (el) => menu(el, `<div class="mh">对话可以读取</div>${mi('ctx', 'folder', '全部项目', '', S.ctx === 'all', 'data-v="all"')}${D.projects.map((p) => mi('ctx', 'folder', p.emoji + ' ' + esc(p.name), '', S.ctx === p.id, `data-v="${p.id}"`)).join('')}`),
    'model-menu': (el) => menu(el, `<div class="mh">${D.model} · 沿用现有模型设置</div>${['High', 'Medium', 'Low'].map((x) => mi('effort', 'zap', '推理强度 ' + x, '', S.effort === x, `data-v="${x}"`)).join('')}`),
    'mem-menu': (el) => {
      const pid = el.dataset.pid, finals = (pid ? D.docs[pid] || [] : D.projects.flatMap((p) => D.docs[p.id] || [])).filter(isFinal)
      menu(el, `<div class="mh">这次对话会带上</div>${mi('mem-open', 'user', '关于你', `${D.mem.me.length} 条偏好、规则与同事`, false, 'data-v="me"')}${pid ? mi('mem-open', 'brain', esc(proj(pid).name) + ' · 项目记忆', `${(D.mem.projects[pid] || []).length} 条`, false, `data-v="${pid}"`) : mi('noop', 'brain', '项目记忆', '提到哪个项目就读哪个项目的', false)}${mi('noop', 'doc', '已定稿文档', `${finals.length} 篇 · ${finals.slice(0, 2).map((d) => esc(plain(d.name))).join('、')}${finals.length > 2 ? ' 等' : ''}`, false)}<div class="msep"></div>${mi('nomem', 'eye', '这次不带记忆', S.memOff ? '设置里已关闭记忆' : '只对当前这个对话生效', noMem())}`)
    },
    'mem-open': (el) => { S.memTab = el.dataset.v; activate('memory') },
    nomem: () => { if (S.memOff) { closeLayer(); return toast('设置里关闭了记忆，先在设置里打开') } S.noMemFor = S.noMemFor === S.active ? null : S.active; closeLayer(); refreshBars(); toast(noMem() ? '这个对话不带记忆：只用你在这里说的内容' : '已带上记忆') },
    'mem-default': () => { S.memOff = !S.memOff; save(); renderContent(false); toast(S.memOff ? '对话默认不带记忆' : '对话默认带上记忆') },
    'me-menu': (el) => menu(el, `${mi('open', 'settings', '设置', '', false, 'data-k="settings"')}${mi('open', 'bot', '自动任务与权限', '', false, 'data-k="agent"')}${mi('open', 'brain', '记忆', '', false, 'data-k="memory"')}${mi('open', 'map', '使用旅程', '原型说明', false, 'data-k="journey"')}<div class="msep"></div>${mi('reduced', 'eye', '减少动态', '', S.reduced)}`),
    confirm: (el) => { S.confirm = el.dataset.v; save(); closeLayer(); if (S.active === 'settings') renderContent(false); else refreshBars(); toast(S.confirm === 'ro' ? '已切换为只读：LZX 不会写修订' : '写入前确认') },
    ctx: (el) => { S.ctx = el.dataset.v; closeLayer(); refreshBars() },
    effort: (el) => { S.effort = el.dataset.v; closeLayer(); refreshBars() },
    'undo-setting': () => { if (!S.undo) return toast('没有可以撤销的设置'); S[S.undo[0]] = S.undo[1]; S.undo = null; save(); toast('已撤销：恢复 Enter 发送') },
    decide: (el) => decideModal(el.dataset.id),
    pick: (el) => {
      S.pick = el.dataset.k; $$('.opt').forEach((o) => o.classList.toggle('on', o.dataset.k === S.pick))
      const ta = $('#whyInput'), d = decision($('[data-act="decide-ok"]').dataset.id), o = d.options.find((x) => x.k === S.pick)
      if (ta && (ta.value === S.autoWhy || !ta.value.trim())) { S.autoWhy = `选择 ${o.k}：${o.why}`; ta.value = S.autoWhy }
    },
    'decide-ok': (el) => confirmDecision(el.dataset.id),
    proposal: (el) => proposalModal(el.dataset.id),
    accept: (el) => accept(el.dataset.id),
    reject: (el) => reject(el.dataset.id),
    todo: (el) => { const t = D.todos.find((x) => x.id === el.dataset.id); t.done = !t.done; el.classList.toggle('on', t.done); el.closest('.todo').classList.toggle('done', t.done); const c = $('.todo-count'); if (c) c.textContent = D.todos.filter((x) => !x.done).length; if (t.done) toast('完成：' + t.text) },
    'todos-all': () => { S.todosAll = !S.todosAll; renderContent(false) },
    meeting: (el) => { S.meeting = el.dataset.id; if (S.active === 'meetings' && !$('#layer').innerHTML) { renderContent(false); if (innerWidth <= 980) { const d = $('.meet-detail'); if (d) d.scrollIntoView({ block: 'start', behavior: S.reduced ? 'auto' : 'smooth' }) } } else activate('meetings') },
    cand: (el) => { const set = S.cand[el.dataset.m], k = el.dataset.k; if (set.has(k)) set.delete(k); else set.add(k); if (S.active.startsWith('minutes:')) refreshDocMain(); else renderContent(false) },
    'file-meeting': (el) => fileMeeting(el.dataset.id),
    radar: (el) => { if (!radarItem(el.dataset.id)) toast('这条情报已标记为不相关'); S.radarFocus = el.dataset.id; S.radarTab = 'all'; if (S.active === 'radar' && !$('#layer').innerHTML) renderContent(false); else activate('radar') },
    'radar-tab': (el) => { S.radarTab = el.dataset.v; S.radarFocus = null; renderContent(false); renderSide() },
    'radar-save': (el) => radarSaveModal(el.dataset.id),
    'radar-save-ok': (el) => radarSaveOk(el.dataset.id),
    'radar-thread': (el) => radarThread(el.dataset.id),
    'radar-dismiss': (el) => { const card = el.closest('.feed'); card.style.transition = 'opacity .25s, transform .25s'; card.style.opacity = '0'; card.style.transform = 'translateX(16px)'; setTimeout(() => { D.radar = D.radar.filter((r) => r.id !== el.dataset.id); renderContent(false); renderSide() }, S.reduced ? 0 : 260); toast('已标记不相关，同类资讯会降低权重') },
    weekly: (el) => { S.weekly = el.dataset.v || el.dataset.k; refreshDocMain() },
    'weekly-regen': () => { const d = $('#weeklyDoc'); d.classList.add('regen'); setTimeout(() => { d.classList.remove('regen'); toast('已按本周最新确认的内容重新生成') }, S.reduced ? 50 : 1400) },
    'weekly-copy': () => { const done = () => toast('已复制 Markdown'); try { navigator.clipboard.writeText(textOf(D.weekly[S.weekly].html)).then(done, done) } catch (error) { done() } },
    locked: (el) => toast(el.dataset.msg),
    method: (el) => methodModal(el.dataset.id),
    'method-go': (el) => methodGo(el.dataset.id),
    'new-thread': (el) => newThreadModal(el.dataset.id || S.active.split(':')[1]),
    'new-thread-ok': (el) => newThreadOk(el.dataset.id),
    issue: (el) => focusIssue(el.dataset.id, 'issue'),
    evf: (el) => { S.evFilter = el.dataset.v; renderContent(false) },
    'new-project': newProjectModal,
    'new-project-ok': newProjectOk,
    'new-doc': (el) => newDocModal(el.dataset.id || 'cs'),
    'new-doc-ok': newDocOk,
    'auto-toggle': (el) => { const a = D.automations.find((x) => x.id === el.dataset.id); a.on = !a.on; renderSide(); if (S.active === 'agent') renderContent(false); else el.classList.toggle('on', a.on); toast(`${a.name} 已${a.on ? '开启' : '暂停'}`) },
    'auto-run': (el) => runAuto(el.dataset.id),
    reduced: () => { S.reduced = !S.reduced; document.documentElement.dataset.reduced = String(S.reduced); save(); closeLayer(); if (S.active === 'settings') renderContent(false); toast(S.reduced ? '已减少动态' : '已恢复动态') },
    sendmode: (el) => { S.sendMode = el.dataset.v; save(); renderContent(false) },
    // 记忆
    'mem-project': (el) => { S.memTab = el.dataset.id; if (S.active === 'memory') { renderContent(false); renderSide() } else activate('memory') },
    'mem-tab': (el) => { S.memTab = el.dataset.v; renderContent(false); renderSide() },
    'mem-suggest': () => { S.memSuggest = !S.memSuggest; save(); renderContent(false); toast(S.memSuggest ? '会在定稿和入库后提出记忆建议' : '不再主动提出记忆建议') },
    'mem-accept': (el) => {
      const q = D.mem.pending.find((x) => x.id === el.dataset.id); if (!q) return
      D.mem.pending = D.mem.pending.filter((x) => x !== q)
      if (q.project) (D.mem.projects[q.project] = D.mem.projects[q.project] || []).unshift({ id: 'm' + Date.now(), kind: '已确认结论', text: q.text, src: q.src, fresh: true })
      else D.mem.me.unshift({ id: 'u' + Date.now(), kind: '工作规则', text: q.text, src: q.src, fresh: true })
      S.memTab = q.project || 'me'; renderContent(false); renderSide(); renderTop(); toast('已记住：' + q.text)
    },
    'mem-reject': (el) => { D.mem.pending = D.mem.pending.filter((x) => x.id !== el.dataset.id); renderContent(false); renderSide(); renderTop(); toast('已忽略这条建议') },
    'mem-forget': (el) => { const list = memFind(el.dataset.id); if (!list) return; const i = list.findIndex((m) => m.id === el.dataset.id); S.memUndo = [list, list[i], i]; list.splice(i, 1); renderContent(false); renderSide(); toast('已忘掉这一条', 'mem-restore') },
    'mem-restore': () => { if (!S.memUndo) return; const [list, item, i] = S.memUndo; list.splice(i, 0, item); S.memUndo = null; renderContent(false); renderSide(); toast('已恢复') },
    'mem-undo': (el) => { D.mem.me = D.mem.me.filter((m) => m.id !== el.dataset.id); const n = el.closest('.memnote'); if (n) n.outerHTML = memNoteHTML(el.dataset.id); refreshBars(); toast('已撤销，没有记住') },
    'mc-toggle': (el) => { const c = D.memCards[el.dataset.id]; c.items[+el.dataset.i].on = !c.items[+el.dataset.i].on; refreshCard(el.dataset.id) },
    'mc-save': (el) => {
      const c = D.memCards[el.dataset.id], on = c.items.filter((x) => x.on)
      if (!on.length) return toast('先勾选要记住的条目')
      on.forEach((x, i) => (D.mem.projects[c.project] = D.mem.projects[c.project] || []).unshift({ id: 'mm' + Date.now() + i, kind: '已确认结论', text: x.text, src: c.src, fresh: true }))
      c.state = 'saved'; refreshCard(el.dataset.id); renderSide(); refreshBars(); toast(`已记入「${proj(c.project).name}」的项目记忆 · ${on.length} 条`)
    },
    'mc-skip': (el) => { D.memCards[el.dataset.id].state = 'skipped'; refreshCard(el.dataset.id) },
    toast: (el) => { closeLayer(); toast(el.dataset.msg) },
    close: closeLayer,
    noop: () => {},
  }
  function voice(btn, ta) {
    if (!ta) return
    btn.classList.add('listening'); toast('正在听……（原型）')
    setTimeout(() => { btn.classList.remove('listening'); prefill(ta, ta.id === 'in-doc' ? '补上 §6 的模型超时兜底' : '帮我准备一下 14:00 的评测口径对齐会') }, S.reduced ? 50 : 1500)
  }

  // ---------- 事件 ----------
  document.addEventListener('click', (e) => {
    const ov = e.target.closest('[data-overlay]')
    if (ov && e.target === ov) { closeLayer(); return }
    const mark = e.target.closest && e.target.closest('#docBody.review mark.issue')
    if (mark && S.active === 'doc:prd' && !S.editing['doc:prd'] && !e.target.closest('.chg')) { focusIssue(mark.dataset.issue, 'mark'); return }
    const el = e.target.closest('[data-act]')
    if (!el) { if (S.slash && !e.target.closest('.composer')) closeSlash(); return }
    const fn = ACT[el.dataset.act]
    if (!fn) return
    e.preventDefault(); e.stopPropagation()
    fn(el, e)
  })
  document.addEventListener('input', (e) => {
    if (e.target.matches('.cbox textarea')) {
      const ta = e.target; ta.closest('.cbox').classList.toggle('has', !!ta.value.trim())
      if (!ta.closest('.home')) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px' }
      updateSlash(ta)
    }
  })
  document.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase(), pal = $('#palIn')
    if (S.slash && e.target.id === S.slash.ta) {
      const n = S.slash.items.length
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); S.slash.i = (S.slash.i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; $$('.sl-i').forEach((b) => b.classList.toggle('on', +b.dataset.i === S.slash.i)); return }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); pickSlash(S.slash.i); return }
      if (e.key === 'Escape') { e.preventDefault(); closeSlash(); return }
    }
    if (pal && e.target === pal) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); const n = Math.max(1, palItems.length)
        S.pi = (S.pi + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
        $$('.pi').forEach((b) => b.classList.toggle('on', +b.dataset.i === S.pi)); const on = $('.pi.on'); if (on) on.scrollIntoView({ block: 'nearest' })
        return
      }
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); runPalette(S.pi); return }
    }
    if (mod && key === 'k') { e.preventDefault(); if (pal) closeLayer(); else openPalette(); return }
    if (mod && key === 'n') { e.preventDefault(); goHome(); return }
    if (mod && key === 't') { e.preventDefault(); goHome(); return }
    if (mod && key === 'w') { e.preventDefault(); closeTab(S.active); return }
    if (mod && e.key === '[') { e.preventDefault(); back(); return }
    if (mod && e.key === ']') { e.preventDefault(); forward(); return }
    if (mod && e.key === '\\') { e.preventDefault(); ACT['toggle-side'](); return }
    if (e.key === 'Escape') { if ($('#layer').innerHTML) closeLayer(); else if (S.drawer) ACT['close-drawer'](); return }
    const m = /^in-(home|chat|thread|doc|project)$/.exec(e.target.id || '')
    if (m && e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      const send = S.sendMode === 'enter' ? !e.shiftKey && !mod : mod
      if (send) { e.preventDefault(); sendIn(m[1]) }
    }
    if (e.key === 'Enter' && e.target.id === 'npName') { e.preventDefault(); newProjectOk() }
    if (e.key === 'Enter' && e.target.id === 'ntName') { e.preventDefault(); const b = $('[data-act="new-thread-ok"]'); if (b) newThreadOk(b.dataset.id) }
  })
  document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('.kb-card'); if (!c) return; S.drag = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.id) })
  document.addEventListener('dragend', () => { $$('.kb-card.dragging').forEach((x) => x.classList.remove('dragging')); $$('.kb-col.over').forEach((x) => x.classList.remove('over')) })
  document.addEventListener('dragover', (e) => { const col = e.target.closest && e.target.closest('.kb-col'); if (!col || !S.drag) return; e.preventDefault(); $$('.kb-col.over').forEach((x) => { if (x !== col) x.classList.remove('over') }); col.classList.add('over') })
  document.addEventListener('drop', (e) => {
    const col = e.target.closest && e.target.closest('.kb-col'); if (!col || !S.drag) return
    e.preventDefault()
    const r = (D.reqs[S.active.split(':')[1]] || []).find((x) => x.id === S.drag)
    if (r && r.col !== col.dataset.col) { r.col = col.dataset.col; toast(`「${r.t}」移到${COLS[r.col]} · 已记入需求变更`) }
    S.drag = null; renderContent(false)
  })
  let resizeTimer
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (SPLIT.includes(S.active.split(':')[0]) && !S.side[S.active]) renderContent(false) }, 200) })

  let toastTimer
  function toast(msg, act) {
    const t = $('#toast')
    t.innerHTML = `<span class="ti">${ic('check')}</span><span>${esc(msg)}</span>${act ? `<button class="tbtn" data-act="${act}">撤销</button>` : ''}`
    t.classList.toggle('act', !!act)
    t.classList.remove('show'); requestAnimationFrame(() => t.classList.add('show'))
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), act ? 4200 : 2600)
  }

  mount()
})()
