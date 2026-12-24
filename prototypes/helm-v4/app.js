/* v4 原型交互：记忆、统一上下文、Skill。数据全部来自 data.js 的示例，不连接 Agent，不读写真实文件。 */
(function () {
  'use strict'
  const D = window.PROTO

  // ---------- 本地偏好（仅原型的浏览器存储，失败时退回内存） ----------
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('ctx.v4.' + key); return v === null ? fallback : JSON.parse(v) } catch (error) { return fallback }
    },
    set(key, value) {
      try { localStorage.setItem('ctx.v4.' + key, JSON.stringify(value)) } catch (error) { /* 存储不可用时只保留内存状态 */ }
    },
  }
  const DEFAULT_TABS = ['home', 'project:cs', 'doc:prd']
  const DEFAULT_PINS = []
  const firstVisit = !store.get('seen', false)
  const S = {
    tabs: store.get('tabs', firstVisit ? [...DEFAULT_TABS, 'journey'] : DEFAULT_TABS), active: store.get('active', firstVisit ? 'journey' : 'home'),
    pins: store.get('pins', DEFAULT_PINS), open: store.get('open', { cs: true }),
    sendMode: store.get('sendMode', 'enter'), reduced: store.get('reduced', false), collapsed: store.get('collapsed', false), confirm: store.get('confirm', 'confirm'),
    memOff: store.get('memOff', false), noMemFor: null, memSuggest: store.get('memSuggest', true), rendered: null, memFocus: null,
    ctx: 'all', effort: 'High', side: {}, editing: {}, issue: null, meeting: 'm2', radarTab: 'all', radarFocus: null, weekly: 'W42', evFilter: 'all', memTab: 'me',
    chatsAll: false, todosAll: false, hist: [], fwd: [], swapOrigin: {}, autoWhy: '', pick: null, cand: {}, pi: 0, drag: null, drawer: false,
    scrollChg: null, slash: null, undo: null, memUndo: null,
    brand: store.get('brand', 'mailuo'), ctxFilter: 'all', secOpen: { 决策: true, 问题: true }, showStale: false, fileTab: 'docs', moreOpen: store.get('moreOpen', false), autoOff: {}, skillSrc: 'all', tk: { step: 'pick', read: {} }, ho: null, secFocus: null,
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
  function save() { ['tabs', 'active', 'pins', 'open', 'sendMode', 'reduced', 'collapsed', 'confirm', 'memOff', 'memSuggest', 'brand', 'moreOpen'].forEach((k) => store.set(k, S[k])) }
  const noMem = () => S.memOff || S.noMemFor === S.active
  // 项目记忆（上下文条目）与三层记忆的计数
  const PJ = () => D.projects.filter((p) => !p.hidden)
  const ctxOf = (pid) => D.ctx[pid] || (D.ctx[pid] = [])
  const live = (pid) => ctxOf(pid).filter((c) => c.st !== 'stale' && !c.done)
  const ctxN = (pid) => { const l = live(pid); return { ok: l.filter((c) => c.st === 'ok').length, infer: l.filter((c) => c.st === 'infer').length, conflict: l.filter((c) => c.st === 'conflict').length, all: l.length } }
  const conflictsOf = (pid) => PJ().filter((p) => !pid || p.id === pid).flatMap((p) => live(p.id).filter((c) => c.st === 'conflict').map((c) => ({ c, p })))
  const memCount = (pid) => (pid ? live(pid).length : 0) + D.mem.me.length + D.mem.team.length
  const builtSkills = () => D.skills.filter((k) => k.built)
  // 收件箱「要你处理」的条数，和收件箱列表一一对应
  const inboxCount = () => conflictsOf().length + pendingOf().length + D.proposals.filter((pr) => pr.doc || pr.kind !== 'todos').length + D.meetings.filter((m) => m.status === 'minuted').length + PJ().filter((p) => ctxN(p.id).infer).length + (D.mem.pending.length ? 1 : 0)

  // ---------- 名字候选：文案里的 {{AI}} 渲染后换成当前名字 ----------
  const brand = () => D.brands.find((b) => b.id === S.brand) || D.brands[0]
  const AI_TOKEN = /\{\{AI\}\}/g
  function rebrandText(node) { if (node.nodeValue && node.nodeValue.includes('{{AI}}')) node.nodeValue = node.nodeValue.replace(AI_TOKEN, brand().name) }
  function rebrand(root) {
    if (root.nodeType === 3) return rebrandText(root)
    if (root.nodeType !== 1) return
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) rebrandText(n)
    for (const el of [root, ...root.querySelectorAll('[title],[placeholder],[aria-label]')]) for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute && el.getAttribute(a); if (v && v.includes('{{AI}}')) el.setAttribute(a, v.replace(AI_TOKEN, brand().name)) }
  }
  new MutationObserver((list) => { for (const m of list) { if (m.type === 'characterData') rebrandText(m.target); else m.addedNodes.forEach(rebrand) } }).observe(document.body, { childList: true, subtree: true, characterData: true })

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
    dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M4 21h16"/>',
    link: '<path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.2 1.2M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.2-1.2"/>',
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
    skills: { title: 'Skill', ic: 'layers', color: '#d97706' },
    settings: { title: '设置', ic: 'settings', color: '#60616e' },
    journey: { title: '使用旅程', ic: 'map', color: '#0b0d19' },
    takeover: { title: '接手一个项目', ic: 'download', color: '#507965' },
    'x:aihot': { title: 'AI HOT', ic: 'flame', color: '#f76b15' },
  }
  const VIEWS = { sources: ['资料', 'folder'], decisions: ['决策', 'scale'], reqs: ['需求池', 'kanban'], todos: ['待办', 'list'] }
  function tabInfo(key) {
    if (FIXED[key]) return Object.assign({ kind: key }, FIXED[key])
    const [kind, a, b] = key.split(':')
    if (kind === 'project') { const p = proj(a); return p && !p.hidden && { kind, title: p.name, emoji: p.emoji, sub: '项目' } }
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
  // 侧栏参考 WorkBuddy：一竖列主入口，低频的收进「更多」；项目下面直接列出对话
  const NAV = [['inbox', '收件箱', 'inbox'], ['projects', '项目', 'folder'], ['memory', '记忆', 'brain'], ['skills', 'Skill', 'layers']]
  const MORE = [['meetings', '会议', 'calendar'], ['weekly', '周报', 'report'], ['radar', '情报', 'radar']]
  function renderSide() {
    const running = D.skills.filter((k) => k.auto && !S.autoOff[k.id]).length
    const nIn = inboxCount()
    const navRow = ([k, l, i], sub) => `<button class="row nav ${sub ? 'sub' : ''} ${S.active === k ? 'on' : ''}" data-act="open" data-k="${k}">${ic(i)}<span class="nm">${l}</span>${k === 'inbox' && nIn ? `<span class="cnt">${nIn}</span>` : ''}</button>`
    const moreOn = MORE.some(([k]) => S.active === k)
    const nav = NAV.map((x) => navRow(x)).join('') + `<button class="row nav ${moreOn && !S.moreOpen ? 'on' : ''}" data-act="more">${ic('chevR', 14, 'chev' + (S.moreOpen ? ' open' : ''))}<span class="nm">更多</span></button>${S.moreOpen ? MORE.map((x) => navRow(x, true)).join('') : ''}`
    const folders = PJ().map((p) => {
      const open = !!S.open[p.id], n = ctxN(p.id), threads = D.threads[p.id] || []
      const onProj = S.active === 'project:' + p.id
      return `<div class="pgroup"><div class="row prow ${onProj ? 'on' : ''}"><button class="pmain" data-act="open" data-k="project:${p.id}" title="${esc(p.name)}"><span class="em">${p.emoji}</span><span class="nm">${esc(p.name)}</span>${n.conflict ? `<span class="cdot conflict" title="${n.conflict} 处冲突"></span>` : ''}</button><button class="ibtn sm pchev" data-act="folder" data-id="${p.id}" title="${open ? '收起对话' : '展开对话'}">${ic('chevD', 13, 'chev' + (open ? ' open' : ''))}</button></div>${open ? `<div class="tree">${threads.map((t) => `<button class="row ${S.active === `thread:${p.id}:${t.id}` ? 'on' : ''}" data-act="open-thread" data-k="${p.id}:${t.id}">${ic(t.pinned ? 'pin' : 'chat')}<span class="nm">${t.pinned ? '主线' : esc(t.name)}</span></button>`).join('')}<button class="row muted-row" data-act="new-thread" data-id="${p.id}">${ic('plus')}<span class="nm">新对话</span></button></div>` : ''}</div>`
    }).join('')
    const chats = D.recent.filter((k) => k.startsWith('chat:') && tabInfo(k)).slice(0, S.chatsAll ? 99 : 4).map((k) => { const t = tabInfo(k); return `<button class="row ${S.active === k ? 'on' : ''}" data-act="open" data-k="${k}" title="${esc(t.title)}">${ic('chat')}<span class="nm">${esc(t.title)}</span></button>` }).join('')
    $('#side').innerHTML = `
      <div class="side-top"><div class="lights" aria-hidden="true"><i></i><i></i><i></i></div><span class="sp"></span><button class="ibtn sm" data-act="toggle-side" title="收起侧栏">${ic('sidebar')}</button></div>
      <div class="side-scroll">
        <button class="newchat ${S.active === 'home' ? 'on' : ''}" data-act="go-home">${orb('xs')}<span class="nm">新对话</span><span class="kbd">⌘N</span></button>
        <div class="navlist">${nav}</div>
        <div class="sec"><div class="sec-h"><span>项目</span><span class="sp"></span><button class="ibtn sm" data-act="new-project" title="新建、接手或导入项目">${ic('plus')}</button></div>${folders}</div>
        <div class="sec"><div class="sec-h"><span>对话</span></div>${chats || '<div class="faint pad">还没有独立对话</div>'}</div>
      </div>
      <div class="side-foot"><button class="me" data-act="me-menu" title="${esc(D.user.name)}"><span class="avatar">${esc(D.user.name.slice(0, 1))}</span>${ic('chevD')}</button><button class="agent-dot" data-act="skill-auto" title="会自动运行的 Skill"><span class="live"></span>${running} 个 Skill 自动运行</button><button class="ibtn sm" data-act="palette" title="搜索 ⌘K">${ic('search')}</button></div>`
  }
  function renderTop() {
    const t = tabInfo(S.active)
    document.title = brand().name
    $('#top').innerHTML = `<button class="ibtn side-toggle" data-act="toggle-side" title="侧栏">${ic('sidebar')}</button>
      <button class="ibtn" data-act="back" title="后退" ${S.hist.length ? '' : 'disabled'}>${ic('chevL')}</button>
      <button class="ibtn" data-act="fwd" title="前进" ${S.fwd.length ? '' : 'disabled'}>${ic('chevR')}</button>
      <div class="tb-title"><span class="brand">${orb('xs')}${esc(brand().name)}</span><span class="bar"></span><span class="ttl"><b>${esc(t.title)}</b>${t.sub ? ' · ' + esc(t.sub) : ''}</span></div>
      <div class="sp"></div>
      <button class="proto namec" data-act="brand-menu" title="原型：切换名字候选">${ic('spark')}名字候选 · ${esc(brand().name)}</button>
      <button class="proto ${S.active === 'journey' ? 'on' : ''}" data-act="open" data-k="journey" title="原型说明：周宁的第一周">${ic('map')}原型 · 使用旅程</button>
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
    else html = ({ home: pHome, inbox: pInbox, projects: pProjects, meetings: pMeetings, radar: pRadar, weekly: pWeekly, skills: pSkills, memory: pMemory, settings: pSettings, journey: pJourney, takeover: pTakeover }[kind] || pHome)()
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
    if (kind === 'project' && S.secFocus) { const f = $(`[data-sec="${S.secFocus}"]`); S.secFocus = null; if (f) setTimeout(() => f.scrollIntoView({ block: 'start', behavior: S.reduced ? 'auto' : 'smooth' }), 80) }
    if (kind === 'memory' && S.memFocus) { const f = $(`[data-mem="${S.memFocus}"], [data-item="${S.memFocus}"]`); if (f) f.classList.add('focus'); S.memFocus = null; if (f) setTimeout(() => f.scrollIntoView({ block: 'center', behavior: S.reduced ? 'auto' : 'smooth' }), 80) }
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
  const briefLine = () => { const n = inboxCount(), c = conflictsOf().length; return `今天 4 场会，上午两场已出纪要；${n ? `收件箱有 ${n} 件事等你处理${c ? `，其中 ${c} 处上下文冲突` : ''}` : '收件箱已经清空'}${decision('d1').status === 'pending' ? '；「自动退款」要在周四评审前定' : ''}。` }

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
    home: '问点什么，或者交给 {{AI}} 去做……  / 调用 Skill，@ 引用项目或文档',
    chat: '回复，@ 引用文件或项目',
    thread: '在这条线里继续……  / 调用 Skill，@ 引用文档',
    project: '在这个项目里问……  回答会写明依据和出处；/ 调用 Skill',
    doc: '说你想怎么改这篇……',
  }
  function cbar(kind, pid) {
    const fixed = ['thread', 'doc', 'project'].includes(kind) && pid
    const ctx = fixed ? proj(pid).name : S.ctx === 'all' ? '全部项目' : proj(S.ctx).name
    const ro = S.confirm === 'ro'
    return `<div class="cbar" data-kind="${kind}" data-pid="${pid || ''}">${ro ? `<button class="cbtn mode ro" data-act="mode-menu" title="设置里切换">${ic('eye')}<span class="lbl">只读</span></button>` : ''}${kind === 'doc' ? '' : `<button class="cbtn ctxb" data-act="${fixed ? 'noop' : 'ctx-menu'}">${ic('folder')}<span class="lbl">${esc(ctx)}</span>${fixed ? '' : ic('chevD', 0, 'chev')}</button>`}<button class="cbtn memb ${noMem() ? 'off' : ''}" data-act="mem-menu" data-pid="${pid || (S.ctx !== 'all' ? S.ctx : '')}" title="这次对话带上的上下文">${ic('brain')}<span class="lbl">${noMem() ? '不带上下文' : '上下文 ' + memCount(pid || (S.ctx !== 'all' ? S.ctx : ''))}</span>${ic('chevD', 0, 'chev')}</button><span class="sp"></span>${kind === 'doc' ? '' : `<button class="cbtn modelb" data-act="model-menu">${ic('zap')}<span class="lbl">${D.model}</span> <span class="hint">${S.effort}</span>${ic('chevD', 0, 'chev')}</button>`}</div>`
  }
  function refreshBars() { $$('.cbar').forEach((b) => { b.outerHTML = cbar(b.dataset.kind, b.dataset.pid) }); const tag2 = $('.chat-head .ctx-tag'); if (tag2) tag2.textContent = S.ctx === 'all' ? '全部项目' : proj(S.ctx).name }
  function composer(kind, pid, ph) {
    return `<div class="composer"><div class="slash" hidden></div><div class="cbox" data-kind="${kind}">
      <button class="cplus" data-act="cplus" title="添加资料：文件、截图、聊天记录、飞书链接">${ic('plus')}</button>
      <textarea id="in-${kind}" rows="1" placeholder="${ph || PH[kind]}"></textarea>
      <button class="csend" data-act="send" data-kind="${kind}" aria-label="发送或语音输入">${ic('mic', 0, 'mic')}${ic('arrowUp', 0, 'up')}</button></div>
      ${cbar(kind, pid)}</div>`
  }
  // 输入 / 调用 Skill、@ 引用项目、文档和资料，就地补全
  function slashItems(sym, q) {
    const f = q.toLowerCase()
    if (sym === '/') return builtSkills().filter((k) => (k.cmd + k.name + k.id).toLowerCase().includes(f)).slice(0, 7).map((k) => ({ l: k.name, hint: k.cmd + ' · ' + SRC[k.src], ins: k.cmd + ' ', i: 'layers' }))
    const items = [...PJ().map((p) => ({ l: p.emoji + ' ' + p.name, hint: '项目', ins: '@' + p.name + ' ', i: 'folder' })), ...PJ().flatMap((p) => (D.docs[p.id] || []).map((d) => ({ l: plain(d.name), hint: p.name, ins: '@' + plain(d.name) + ' ', i: 'doc' }))), ...PJ().flatMap((p) => (D.sources[p.id] || []).map((x) => ({ l: x.title, hint: '资料 · ' + p.name, ins: '@' + x.title + ' ', i: 'folder' })))]
    return items.filter((x) => x.l.toLowerCase().includes(f)).slice(0, 7)
  }
  function updateSlash(ta) {
    const box = ta.closest('.composer').querySelector('.slash'), m = /(^|\s)([/@])([^\s/@]*)$/.exec(ta.value.slice(0, ta.selectionStart))
    if (!m) { closeSlash(); return }
    const items = slashItems(m[2], m[3])
    if (!items.length) { closeSlash(); return }
    S.slash = { ta: ta.id, items, i: 0, start: m.index + m[1].length }
    box.hidden = false
    box.innerHTML = `<div class="sl-h">${m[2] === '/' ? '调用 Skill' : '引用项目、文档或资料'}</div>` + items.map((x, i) => `<button class="sl-i ${i === 0 ? 'on' : ''}" data-act="slash-pick" data-i="${i}">${ic(x.i)}<span>${esc(x.l)}</span><span class="hint">${esc(x.hint)}</span></button>`).join('')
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
  const SRC = { builtin: '内置', team: '团队', mine: '我的' }
  const SUGGEST = [['接手一个项目', 'download', 'open', 'takeover'], ['今天各项目有什么变化', 'trend'], ['为什么首版不接电话', 'help']]
  const suggest = (act = 'ask') => `<div class="suggest">${SUGGEST.map(([t, i, a, k]) => `<button class="chip" data-act="${a || act}" data-k="${k || ''}" data-q="${t}">${ic(i)}${t}</button>`).join('')}</div>`
  function pHome() {
    const items = PJ().reduce((n, p) => n + live(p.id).length, 0)
    return `<div class="home">
      <div class="hero">${orb('xl')}<h1 class="hello">${greet()}，${D.user.name}</h1><button class="brief-line" data-act="open" data-k="inbox" id="briefLine">${briefTyped ? esc(briefLine()) : ''}</button></div>
      ${composer('home')}${suggest()}
      <div class="home-foot"><button class="hf" data-act="open" data-k="memory">${ic('brain', 13)}<span>记得 ${PJ().length} 个项目的 ${items} 条事实和你的 ${D.mem.me.length} 条偏好</span></button><span class="dotsep"></span><span>写入前先给你确认</span></div>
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
    const todo = [
      ...conflictsOf().map(({ c, p }) => irow({ icon: 'alert', t: `冲突：${c.text} vs ${c.vs.text}`, s: `${pn(p.id)} · ${esc(c.vs.src)}`, act: 'conflict', id: p.id, btn: '处理', tone: 'bad' })),
      ...pendingOf().map((d) => irow({ icon: 'scale', t: d.q, s: `${pn(d.project)} · 拍板 · 截止 ${esc(d.due)}`, act: 'decide', id: d.id, btn: '去拍板', tone: 'warn' })),
      ...D.proposals.filter((pr) => pr.doc).map((pr) => irow({ icon: 'diff', t: pr.title, s: `${pn(pr.project)} · 修订已写在文档里`, act: 'open-chg', id: pr.id, btn: '看修订' })),
      ...minuted.map((m) => irow({ icon: 'mic', t: '纪要：' + m.title, s: `${pn(m.project)} · ${m.minutes.decisions.length + m.minutes.todos.length} 条决策和待办候选`, act: 'open', k: 'minutes:' + m.id, btn: '去确认' })),
      ...PJ().filter((p) => ctxN(p.id).infer).map((p) => irow({ icon: 'brain', t: `${ctxN(p.id).infer} 条待确认的记忆`, s: `${pn(p.id)} · 从资料、纪要和对话里读出来的`, act: 'ctx-filter', id: p.id, k: 'pending', btn: '逐条看', tone: 'mem' })),
      ...D.proposals.filter((pr) => !pr.doc && pr.kind !== 'todos').map((pr) => irow({ icon: 'flag', t: pr.title, s: `${pn(pr.project)} · 来自${esc(pr.from)}`, act: 'proposal', id: pr.id, btn: '查看' })),
      ...(D.mem.pending.length ? [irow({ icon: 'brain', t: `${D.mem.pending.length} 条记忆建议`, s: '从定稿文档和会议里提出', act: 'open', k: 'memory', btn: '去看', tone: 'mem' })] : []),
    ]
    const fresh = [
      irow({ icon: 'clock', t: '会前一页纸：14:00 与算法对齐评测集口径', s: 'Skill · 会前一页纸 · 13:30', act: 'meeting', id: 'm3', btn: '看看' }),
      ...(D.weekly.W42.state === 'draft' ? [irow({ icon: 'report', t: '第 42 周周报草稿', s: 'Skill · 周报 · 只用本周已确认的变化', act: 'open', k: 'weekly', btn: '打开' })] : []),
    ]
    const group = (title, n, rows, hint) => rows.length ? `<section class="ig"><div class="ig-h"><b>${title}</b><span class="n">${n}</span><span class="sp"></span><span class="faint">${hint}</span></div><div class="ilist">${rows.join('')}</div></section>` : ''
    const open = D.todos.filter((t) => !t.done)
    return `<div class="inbox"><div class="page-h"><div><h1>收件箱</h1><p>要你处理的事都在这里，带颜色的先处理。</p></div></div>
      ${todo.length ? '' : `<div class="card empty">${ic('check')}要你处理的事都处理完了</div>`}
      ${group('要你处理', todo.length, todo, '不确认就不会写入')}
      ${group('Skill 新产出', fresh.length, fresh, '自动运行的结果')}
      <section class="ig"><div class="ig-h"><b>待办</b><span class="n todo-count">${open.length}</span></div><div class="ilist todos">${D.todos.slice(0, S.todosAll ? 99 : 4).map(todoRow).join('')}${D.todos.length > 4 ? `<button class="more-row" data-act="todos-all">${S.todosAll ? '收起' : `全部 ${D.todos.length} 项`}</button>` : ''}</div></section>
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
  const KN = { pack: '交接包', doc: '文档', minutes: '妙记', chat: '群消息', file: '本地文件', image: '截图', web: '网页' }
  const SRC_IC = { pack: 'download', doc: 'doc', minutes: 'mic', chat: 'users', file: 'folder', image: 'eye', web: 'ext' }
  function pProjects() {
    return `<div class="page"><div class="page-h"><div><h1>项目</h1><p>每个项目有自己的记忆、资料、文档和对话，对应磁盘上的 projects/&lt;项目名&gt;/。接手别人的项目、从交接包导入、从零开始，都从这里进。</p></div><span class="sp"></span><button class="btn" data-act="open" data-k="takeover">${ic('download')}接手一个项目</button><button class="btn primary" data-act="new-project">${ic('plus')}新建项目</button></div>
      <div class="folders big">${PJ().map((p) => { const n = ctxN(p.id); return `<div class="fwrap">${folderCard(p)}<div class="fcap"><b>${p.emoji} ${esc(p.name)}</b><small>${p.stage + 1} ${esc(D.stages[p.stage].name)} · ${n.all} 条记忆${n.conflict ? ` · <span class="bad-t">${n.conflict} 处冲突</span>` : ''}</small></div></div>` }).join('')}
        <div class="fwrap"><button class="fcard" data-act="new-project" title="新建或接手项目"><span class="fart add">${ic('plus', 26)}</span></button><div class="fcap"><b>新建或接手</b><small>接手、交接包导入、从零开始</small></div></div></div></div>`
  }
  // 阶段：一行，压进项目标题区
  function stageStrip(p) {
    const sd = D.stageDocs[p.id] || []
    return `<div class="stepper">${D.stages.map((s, i) => {
      const f = sd[i] && findDoc(sd[i]), st = f ? (isFinal(f.d) ? 'done' : 'doing') : 'none'
      return `<button class="stp ${st} ${i === p.stage ? 'cur' : ''}" data-act="stage" data-id="${p.id}" data-i="${i}" title="${f ? '打开 ' + esc(plain(f.d.name)) : '和 {{AI}} 一起写「' + s.doc + '」'}"><i>${st === 'done' ? ic('check', 10) : i + 1}</i><span>${s.name}</span></button>`
    }).join('<b></b>')}</div>`
  }
  function paperCard(d) {
    return `<button class="paper-card ${isFinal(d) ? 'final' : ''}" data-act="open" data-k="doc:${d.id}"><span class="pc-title">${ic(d.type === 'html' ? 'code' : 'doc', 14)}${esc(plain(d.name))}</span><span class="pc-prev">${esc(d.preview || '')}</span><span class="pc-foot">${docTag(d)}${isFinal(d) && !d.dirty ? `<span class="ref" title="对话默认引用这一版">${ic('spark', 11)}默认引用</span>` : `<span class="sp"></span><span class="faint">${esc(d.updated)}</span>`}</span></button>`
  }

  // ---------- 项目记忆：数据按 10 个分区存，界面并成 5 组、只分「已确认 / 待确认」 ----------
  const ST = { ok: ['已确认', 'good'], infer: ['待确认', 'infer'], conflict: ['待确认 · 两种说法', 'bad'], stale: ['已过时', ''] }
  const GROUPS = [['概况', ['概览', '目标与范围', '术语']], ['人', ['人']], ['决策', ['决策', '约束与假设']], ['问题', ['待澄清', '风险']], ['进展', ['时间线', '待办']]]
  const groupOf = (sec) => (GROUPS.find(([, l]) => l.includes(sec)) || GROUPS[0])[0]
  const pendingN = (pid) => { const n = ctxN(pid); return n.infer + n.conflict }
  const srcChip = (pid, c) => `<button class="srcchip" data-act="src" data-id="${c.sid || ''}" data-pid="${pid}" data-q="${esc(c.src)}" title="查看出处">${ic('link', 11)}${esc(c.src)}</button>`
  function itemRow(pid, c) {
    const st = c.done || c.st === 'stale' ? 'stale' : c.st === 'ok' ? 'ok' : 'infer'
    const sub = c.sec !== groupOf(c.sec) ? `<span class="subsec">${esc(c.sec)}</span>` : ''
    const extra = c.sec === '待澄清' && c.ask && !c.done ? `<span class="ask">${ic('user', 11)}问 ${esc(c.ask)}</span>${c.block ? `<span class="blk">${esc(c.block)}</span>` : ''}` : ''
    const pendingDecision = c.decide && decision(c.decide) && decision(c.decide).status === 'pending'
    const acts = st === 'stale' ? '' : [
      c.st === 'infer' ? `<button class="btn sm" data-act="ctx-ok" data-id="${c.id}" data-pid="${pid}">${ic('check')}确认</button>` : '',
      c.st === 'conflict' ? `<button class="btn sm primary" data-act="conflict" data-id="${pid}">选一种</button>` : '',
      pendingDecision ? `<button class="btn sm" data-act="decide" data-id="${c.decide}">${ic('scale')}去拍板</button>` : '',
      c.sec === '待澄清' && !c.decide ? `<button class="btn sm ghost" data-act="ask-q" data-id="${c.id}" data-pid="${pid}">${ic('copy')}生成问题</button>` : '',
      `<button class="ibtn sm" data-act="ctx-talk" data-id="${c.id}" data-pid="${pid}" title="在对话里讨论">${ic('chat')}</button>`,
    ].join('')
    return `<div class="citem ${st}" data-item="${c.id}"><span class="cdot ${st}" title="${st === 'stale' ? '已过时' : ST[c.st][0]}"></span><span class="body"><span class="t1">${esc(c.text)}${c.done ? ' ' + tag('已拍板', 'good') : ''}</span>${c.vs ? `<span class="vs">${ic('alert', 11)}另一种说法：${esc(c.vs.text)}</span>` : ''}<span class="t2">${sub}${srcChip(pid, c)}${c.vs ? srcChip(pid, c.vs) : ''}${extra}</span></span><span class="acts">${acts}</span></div>`
  }
  function ctxBoard(pid) {
    const list = ctxOf(pid), only = S.ctxFilter === 'pending', pend = pendingN(pid)
    const shown = (c) => (c.st === 'stale' || c.done) ? S.showStale && !only : !only || c.st !== 'ok'
    const hidden = list.filter((c) => c.st === 'stale' || c.done).length
    const todos = only ? [] : D.todos.filter((t) => t.project === pid && !t.done)
    const groups = GROUPS.map(([g, secs]) => {
      const items = list.filter((c) => secs.includes(c.sec) && shown(c)), extra = g === '进展' ? todos.length : 0
      if (!items.length && !extra && only) return ''
      const open = only || !!S.secOpen[g], waiting = items.filter((c) => c.st !== 'ok' && c.st !== 'stale' && !c.done).length
      const body = items.map((c) => itemRow(pid, c)).join('') + (extra ? `<div class="subhead">待办 ${extra}</div>${todos.map(todoRow).join('')}` : '') || '<div class="faint pad">还没有条目</div>'
      return `<div class="csec ${open ? 'open' : ''}" data-sec="${g}"><button class="csec-h" data-act="ctx-sec" data-v="${g}">${ic('chevR', 12, 'chev')}<b>${g}</b><span class="n">${items.length + extra}</span>${waiting ? tag(waiting + ' 待确认', 'infer') : ''}</button>${open ? `<div class="csec-b">${body}</div>` : ''}</div>`
    }).join('')
    return `<div class="ctx-tools" data-sec="__board"><button class="chip ${only ? 'on' : ''}" data-act="ctx-f" data-v="${only ? 'all' : 'pending'}">${ic(only ? 'x' : 'brain')}${only ? '看全部' : `只看待确认 <b>${pend}</b>`}</button><span class="sp"></span><span class="legend2"><i class="cdot ok"></i>已确认<i class="cdot infer"></i>待确认<span class="faint">· 每条都有出处</span></span></div><div class="cboard">${groups || '<div class="empty">没有待确认的条目</div>'}${hidden && !only ? `<button class="more-row stale-row" data-act="ctx-stale">${S.showStale ? '收起' : '显示'}已过时的 ${hidden} 条</button>` : ''}</div>`
  }
  function activityCard(p) {
    const rows = [
      ...conflictsOf(p.id).map(({ c }) => ['两种说法', 'bad', `${c.text} vs ${c.vs.text}`, c.vs.src, 'conflict', p.id, '']),
      ...pendingOf(p.id).map((d) => ['拍板', 'warn', d.q, '截止 ' + d.due, 'decide', d.id, '']),
      ...(ctxN(p.id).infer ? [['待确认', 'infer', `${ctxN(p.id).infer} 条记忆`, '从资料、纪要和对话里读出来的', 'ctx-f', '', 'pending']] : []),
      ...D.proposals.filter((x) => x.project === p.id && x.doc).map((x) => ['修订', 'accent', x.title, x.from, 'open-chg', x.id, '']),
      ...(D.changes[p.id] || []).filter((x) => x.op !== '!').slice(0, 2).map((x) => [x.op === '+' ? '新增' : '修改', x.op === '+' ? 'good' : '', `${x.sec} · ${x.text}`, x.src, 'ctx-sec-go', p.id, x.sec]),
    ]
    return `<section class="card activity"><div class="card-h">${ic('clock')}<h3>动态</h3><span class="faint">${p.since === '刚刚' ? '刚建好' : `自 ${esc(p.since || '上次')} 以来`} · 带颜色的要你处理</span></div><div class="card-b">${rows.length ? rows.map(([l, tone, t, sub, act, id, v]) => `<button class="lrow" data-act="${act}" data-id="${id}" data-v="${v}"><span class="tag ${tone}">${l}</span><span class="body"><span class="t1">${esc(t)}</span><span class="t2">${esc(sub)}</span></span>${ic('arrowR', 14, 'go')}</button>`).join('') : '<div class="faint pad">没有新变化</div>'}</div></section>`
  }
  function pProject(pid) {
    const p = proj(pid), docs = D.docs[pid] || [], srcs = D.sources[pid] || [], threads = D.threads[pid] || []
    const nx = p.next3.find((x) => !(x.act === 'decide' && decision(x.arg) && decision(x.arg).status !== 'pending') && !(x.act === 'conflict' && !conflictsOf(pid).length))
    const files = S.fileTab === 'sources'
      ? `<div class="ilist">${srcs.map((x) => `<button class="irow" data-act="src" data-id="${x.id}" data-pid="${pid}"><span class="pic">${ic(SRC_IC[x.kind] || 'doc')}</span><span class="body"><span class="t1">${esc(x.title)}</span><span class="t2">${esc(KN[x.kind] || '')} · ${esc(x.meta)}</span></span>${x.refs ? tag('被引用 ' + x.refs, 'accent') : ''}</button>`).join('') || `<div class="empty">${ic('folder')}还没有资料</div>`}</div>`
      : `<div class="papers-grid">${docs.map(paperCard).join('')}<button class="paper-card add" data-act="new-doc" data-id="${pid}">${ic('plus', 18)}<span>新建文档</span></button></div>`
    return `<div class="proj">
      <div class="ph2"><span class="mini-folder" aria-hidden="true">${folderArt(p)}</span><div class="ph2-b"><div class="eyebrow">负责人 ${esc(p.owner || D.user.name)}${p.took ? ' · ' + esc(p.took) : ''}</div><h1>${esc(p.name)} ${healthTag(p)}</h1><p>${esc(p.goal)}</p>${stageStrip(p)}
        ${nx ? `<button class="nextline" data-act="${nx.act}" data-id="${nx.arg}" data-k="${nx.arg}">${ic('zap', 13)}下一步：<b>${esc(nx.text)}</b><span class="faint">${esc(nx.why)}</span>${ic('chevR', 12)}</button>` : ''}</div>
        <div class="p-actions"><button class="btn" data-act="open-thread" data-k="${pid}:main">${ic('chat')}主线对话</button><button class="ibtn" data-act="proj-menu" data-id="${pid}" title="更多">${ic('dots')}</button></div></div>
      ${activityCard(p)}
      <div class="sec2-h">${ic('brain', 14)}<span>项目记忆</span><span class="faint">对话、文档和 Skill 都从这里读</span></div>
      ${ctxBoard(pid)}
      <div class="sec2-h">${ic('doc', 14)}<span>文件</span><div class="seg sm"><button class="${S.fileTab !== 'sources' ? 'on' : ''}" data-act="file-tab" data-v="docs">文档<span class="n">${docs.length}</span></button><button class="${S.fileTab === 'sources' ? 'on' : ''}" data-act="file-tab" data-v="sources">资料<span class="n">${srcs.length}</span></button></div><span class="sp"></span><button class="more" data-act="cplus">${ic('plus', 11)} 添加资料</button></div>
      ${files}
      ${threads.length > 1 ? `<div class="sec2-h">${ic('chat', 14)}<span>对话</span><span class="sp"></span><button class="more" data-act="new-thread" data-id="${pid}">${ic('plus', 11)} 新对话</button></div><div class="threads">${threads.map((t) => `<button class="lrow" data-act="open-thread" data-k="${pid}:${t.id}">${ic(t.pinned ? 'pin' : 'hash', 15)}<span class="body"><span class="t1">${t.pinned ? '主线' : esc(t.name)}</span><span class="t2">${t.msgs.length} 条消息${t.last ? ' · ' + esc(t.last) : ''}</span></span>${ic('arrowR', 14, 'go')}</button>`).join('')}</div>` : ''}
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
  const PT = { sources: tSources, decisions: tDecisions, reqs: tReqs, todos: tTodos }
  function tSources(p) {
    const list = D.sources[p.id] || []
    return `<p class="faint" style="font-size:12px;margin-bottom:12px">导入的原始资料，只读不改。项目记忆里的每条出处都指向这里；被引用越多，越是这个项目的关键资料。</p>
      <div class="ilist">${list.length ? list.map((x) => `<button class="irow" data-act="src" data-id="${x.id}" data-pid="${p.id}"><span class="pic">${ic(SRC_IC[x.kind] || 'doc')}</span><span class="body"><span class="t1">${esc(x.title)}</span><span class="t2">${esc(KN[x.kind] || '')} · ${esc(x.meta)}</span></span>${tag('被引用 ' + x.refs, x.refs ? 'accent' : '')}</button>`).join('') : `<div class="empty">${ic('folder')}还没有资料。输入框里的「+」或直接拖进来就能导入。</div>`}</div>`
  }
  function decCard(d) {
    if (d.status === 'pending') return `<div class="card dcard pending"><div class="row1">${tag('待拍板', 'warn')}<span class="faint" style="font-size:11.5px">截止 ${esc(d.due)}</span></div><h4>${esc(d.q)}</h4><div class="opts">${d.options.map((o) => tag(`${o.k} · ${esc(o.t)}${o.rec ? ' · AI 建议' : ''}`, o.rec ? 'accent' : '')).join('')}</div><div style="margin-top:10px"><button class="btn sm primary" data-act="decide" data-id="${d.id}">${ic('scale')}去决定</button></div></div>`
    const over = d.status === 'overturned'
    return `<div class="card dcard ${d.status}"><div class="row1">${tag(over ? '已推翻' : '已决定', over ? '' : 'good')}<span class="faint" style="font-size:11.5px">${esc(d.date)} · ${esc(D.user.name)}拍板</span></div><h4>${esc(d.q)}</h4><div class="chosen">${ic(over ? 'refresh' : 'check')}<span>${esc(d.chosen)}</span></div><p class="why">理由：${esc(d.why)}</p></div>`
  }
  function tDecisions(p) {
    const order = { pending: 0, decided: 1, overturned: 2 }, list = D.decisions.filter((d) => d.project === p.id).sort((a, b) => order[a.status] - order[b.status])
    return `<p class="faint" style="font-size:12px;margin-bottom:12px">每个关键判断都由你拍板；决定和理由记入决策日志，同时写进项目记忆的「决策」分区。</p>${list.length ? `<div class="dlog">${list.map(decCard).join('')}</div>` : `<div class="card empty">${ic('scale')}还没有决策记录</div>`}`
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
    if (c.state === 'saved') return `<div class="memcard done">${ic('brain')}<span>已记入「${p.emoji} ${esc(p.name)}」的项目记忆 · 决策 · ${c.items.filter((x) => x.on).length} 条，之后的对话和 Skill 都会带上</span><button class="lnk" data-act="mem-project" data-id="${p.id}">查看</button></div>`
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
  const isCtxStep = (s) => /^带上上下文|^应用上下文|^应用记忆/.test(s)
  const stepHTML = (s) => /^带上上下文/.test(s)
    ? `<button class="step memstep rcpt" data-act="ctx-receipt" title="看这次带上了哪些上下文">${ic('brain')}${esc(s)}${ic('chevR', 11)}</button>`
    : `<span class="step ${isCtxStep(s) ? 'memstep' : ''}">${ic(isCtxStep(s) ? 'brain' : 'check')}${esc(s)}</span>`
  const skillBadge = (k) => k ? `<button class="skill-badge" data-act="method" data-id="${k.id}" title="查看这个 Skill">${ic('layers')}Skill · ${esc(k.name)}</button>` : ''
  function msgHTML(m) {
    if (m.role === 'user') return `<div class="msg user"><div class="bubble">${esc(m.text)}</div></div>`
    const k = m.skill ? skill(m.skill) : null
    return `<div class="msg ai">${orb('sm')}<div class="ai-body">${skillBadge(k)}${m.steps ? `<div class="steps">${m.steps.map(stepHTML).join('')}</div>` : ''}<div class="ai-text">${m.html}</div>${tail(m)}</div></div>`
  }
  const tail = (m) => `${m.proposal ? proposalCard(m.proposal) : ''}${m.memCard ? `<div data-mcw="${m.memCard}">${memCardHTML(m.memCard)}</div>` : ''}${m.memNote ? memNoteHTML(m.memNote) : ''}${m.extra || ''}`
  function proposalCard(id) {
    const pr = proposal(id)
    if (!pr) { const rej = resolved[id] === 'rejected'; return `<div class="proposal done ${rej ? 'rej' : ''}"><div class="row1">${ic(rej ? 'x' : 'check', 14)}<b>${rej ? '已拒绝，原文没有改动' : '已接受，写入了文件'}</b></div></div>` }
    const go = pr.doc ? `<button class="btn sm primary" data-act="open-chg" data-id="${pr.id}">${ic('eye')}在文档里看修订</button>` : `<button class="btn sm primary" data-act="proposal" data-id="${pr.id}">${ic('eye')}查看并确认</button>`
    return `<div class="proposal"><div class="row1">${ic('diff', 14)}<b>${esc(pr.title)}</b>${pr.diff ? diffCount(pr) : ''}</div><div class="file">${esc(pr.file || '')} · 需要你确认后才会写入</div><div class="acts">${go}<button class="btn sm ghost" data-act="reject" data-id="${pr.id}">拒绝</button></div></div>`
  }
  const THREAD_SUGGEST = [['这个项目现在最该推进什么', 'target'], ['为什么首版不接电话', 'help'], ['起草目标与范围说明', 'doc']]
  const chatEmpty = (kind) => kind === 'thread'
    ? `<div class="chat-empty">${orb('xl')}<h3>开始这条讨论</h3><p>先聊清楚；要写成文档时说「起草……」，文档会开在旁边，我们边聊边写。</p><div class="suggest">${THREAD_SUGGEST.map(([t, i]) => `<button class="chip" data-act="ask-here" data-q="${t}">${ic(i)}${t}</button>`).join('')}</div></div>`
    : `<div class="chat-empty">${orb('xl')}<h3>想让我做点什么？</h3><p>我会带上你的记忆和项目上下文回答，能调用 Skill、打开文件、整理分页、改设置；写入项目前先给你确认，对外发送一律不做。</p>${suggest('ask-here')}</div>`
  function pChat(key) {
    const [kind, a, b] = key.split(':')
    let head, msgs, foot
    if (kind === 'thread') {
      const p = proj(a), th = thread(a, b)
      head = `<span>${p.emoji}</span><span class="ttl">${esc(p.name)}</span>${(D.threads[a] || []).map((t) => `<button class="tchip ${t.id === th.id ? 'on' : ''}" data-act="swap" data-k="thread:${a}:${t.id}">${ic(t.pinned ? 'pin' : 'hash')}${t.pinned ? '主线' : esc(t.name)}</button>`).join('')}<button class="tchip" data-act="new-thread" data-id="${a}">${ic('plus')}新对话</button><span class="sp"></span><button class="btn sm ghost" data-act="open" data-k="project:${a}">${ic('folderOpen')}打开项目</button>`
      msgs = th.msgs; foot = composer('thread', a)
    } else {
      const c = D.chats[a]
      head = `<span class="ttl">${esc(c.title)}</span><span class="tag ctx-tag">${S.ctx === 'all' ? '全部项目' : esc(proj(S.ctx).name)}</span><span class="sp"></span><span class="faint" style="font-size:11.5px">可以让 {{AI}} 找文件、开关分页、改设置、记住偏好</span>`
      msgs = c.msgs; foot = composer('chat')
    }
    return `<div class="chat-page"><div class="chat-head">${head}</div><div class="chat-scroll" id="chatScroll"><div class="chat-col" id="msgs">${msgs.length ? msgs.map(msgHTML).join('') : chatEmpty(kind)}</div></div><div class="chat-foot">${foot}</div></div>`
  }
  async function streamInto(m, boxSel = '#msgs', scrollSel = '#chatScroll') {
    const box = $(boxSel), scroller = $(scrollSel); if (!box) return
    const end = () => { if (scroller) scroller.scrollTop = scroller.scrollHeight }
    const k = m.skill ? skill(m.skill) : null
    const el = document.createElement('div'); el.className = 'msg ai'
    el.innerHTML = `${orb('sm busy')}<div class="ai-body">${skillBadge(k)}<div class="steps"></div><div class="ai-text"><p class="caret"></p></div></div>`
    box.appendChild(el); end()
    const steps = el.querySelector('.steps')
    for (const s of m.steps || []) {
      steps.insertAdjacentHTML('beforeend', `<span class="step ${isCtxStep(s) ? 'memstep' : ''}"><span class="spin"></span>${esc(s)}</span>`)
      end(); await wait(480)
      steps.lastElementChild.outerHTML = stepHTML(s)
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
  const memStep = (pid) => { const p = pid && proj(pid); if (!p || p.hidden) return `带上上下文 · 关于我 ${D.mem.me.length} · 团队 ${D.mem.team.length}`; const n = ctxN(pid); return `带上上下文 · ${p.name} 已确认 ${n.ok}、待确认 ${n.infer + n.conflict} · 团队 ${D.mem.team.length} · 关于我 ${D.mem.me.length}` }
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
    if (!noMem() && !r.noMem && !(r.steps || []).some((x) => /^带上上下文/.test(x))) r.steps = [ms, ...(r.steps || [])]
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
    const items = [['冲突', 'bad', '上线时间：立项报告写 11/28，王磊在群里说 12/05', 'conflict', 'cs'], ['拍板', 'warn', '「自动退款」要在周四评审前定', 'decide', 'd1'], ['修订', 'accent', 'PRD §4.3 转人工的修改等你接受', 'open-chg', 'p1'], ['纪要', 'accent', '预评审纪要：1 个决策候选、2 条待办', 'open', 'minutes:m2'], ['日历', 'info', '14:00 和陈曦对齐评测口径，会前一页纸已备好', 'meeting', 'm3']]
      .filter(([, , , act, id]) => act !== 'conflict' || conflictsOf(id).length).filter(([, , , act, id]) => act !== 'open-chg' || proposal(id)).filter(([, , , act, id]) => act !== 'decide' || (decision(id) && decision(id).status === 'pending')).filter(([, , , act, id]) => !String(id).startsWith('minutes:') || meeting(id.slice(8)).status === 'minuted')
    return `<div class="bcard">${items.map(([s, tone, t, act, id]) => `<button class="lrow" data-act="${act}" data-id="${id}" data-k="${id}"><span class="tag srctag ${tone}">${s}</span><span class="body"><span class="t1">${esc(t)}</span></span>${ic('arrowR', 14, 'go')}</button>`).join('')}</div>`
  }
  const cite = (sec, text, st, src) => `<p class="cite">${ic('link', 12)}<span>依据：项目记忆 · ${esc(sec)}「${esc(text)}」${tag(ST[st][0], ST[st][1])} · 出处：${esc(src)}</span></p>`
  function whyPhone(p) {
    const c = ctxOf('cs').find((x) => x.id === 'c-g1')
    return { role: 'ai', steps: [memStep('cs'), '检索 项目记忆 · 目标与范围、决策', '读取 资料 · 交接包 · 李然 10/12'], html: `<p>首版不接电话，是 <b>10/09</b> 定下的：电话渠道需要语音能力，不在首版要验证的范围里；首版只接 Web 与 App 内 IM。</p>${cite(c.sec, c.text, c.st, c.src)}<p>${p ? '' : '这是「智能客服 Agent」的事。'}如果要重新讨论，先补一个数：9 月数据里电话渠道的咨询没有单独统计。<span class="tag unknown">未知</span></p>`, extra: btnRow([['看出处', 'src', 's-hand', true], ['打开项目', 'open', 'project:cs']]) }
  }
  function changesReply() {
    const op = { '+': '新增', '~': '修改', '!': '冲突' }
    const rows = PJ().filter((p) => (D.changes[p.id] || []).length).map((p) => `<li><b>${esc(p.name)}</b>（${esc(p.since)} 以来）：${D.changes[p.id].slice(0, 3).map((x) => `${op[x.op]} · ${esc(x.sec)} · ${esc(x.text)}`).join('；')}</li>`).join('')
    return { role: 'ai', steps: ['读取 3 个项目的变化日志', '读取 资料同步 · 今天 08:30 新增 9 条'], html: `<p>按项目列出你上次打开以后的变化：</p><ul>${rows}</ul><p>其中<b>上线时间</b>是冲突：立项报告写 11/28，王磊在群里说 12/05。我没有替你改，两种说法都放在收件箱里了。</p>`, extra: btnRow([['处理冲突', 'conflict', 'cs', true], ['打开收件箱', 'open', 'inbox']]) }
  }
  const takeoverReply = () => ({ role: 'ai', skill: 'SK-H1', steps: ['检查 可以导入的资料来源'], html: '<p>接手分三步：把资料一次导进来 → 我按「接手梳理」生成接手简报、项目记忆初稿和待澄清清单 → 你逐节确认。</p><p>资料可以是本地文件夹、粘贴的聊天记录和截图、飞书文档、妙记、日历和群消息，飞书全部只读。我已经打开了「接手一个项目」。</p>', do: [['open', ['takeover']]], extra: btnRow([['打开接手', 'open', 'takeover', true]]) })
  const handoverReply = (pid) => ({ role: 'ai', skill: 'SK-X1', steps: [memStep(pid), '整理 定稿文档与资料清单'], html: '<p>交接包从项目记忆、定稿文档和资料生成：一页纸交接简报、全部条目和出处、定稿文档、资料原件、变化日志。</p><p>导出前你先勾选；群消息摘录和对话记录默认不带，「关于我」永远不带。导出后由你自己发给下一个人。</p>', extra: btnRow([['预览交接包', 'handover', pid, true]]) })
  function cannedAsk(text) {
    const named = PJ().find((p) => text.includes(p.name))
    if (REMEMBER.test(text) || /以后.*(都|统一|一律)/.test(text)) {
      const what = text.replace(REMEMBER, '')
      if (named) { const cid = newMemCard(named.id, [what], '对话 · 刚刚'); return { role: 'ai', steps: ['判断记忆归属 · 项目'], html: `<p>这条和「${esc(named.name)}」有关，记进项目记忆前先给你确认：</p>`, memCard: cid } }
      return { role: 'ai', steps: ['判断记忆归属 · 关于我'], html: '<p>记住了。这是你的个人偏好，只影响我怎么做事，所以直接记下；不对可以撤销。它只存在你这台电脑上，不会进交接包。</p>', memNote: rememberMe(what), extra: btnRow([['查看记忆', 'open', 'memory']]) }
    }
    if (/沉淀|做成 ?(Skill|方法)|变成 ?(Skill|方法)/i.test(text)) {
      if (S.confirm === 'ro') return { role: 'ai', steps: ['回看 今天处理评审意见的过程'], html: '<p>可以沉淀成「评审意见跟进」：读评审纪要和项目记忆，产出 PRD 修订和待澄清。当前是只读模式，我先不建草稿。</p>' }
      const id = skillDraft()
      return { role: 'ai', steps: ['回看 今天处理评审意见的过程', '对照 Skill 格式 · 读取的上下文、步骤、产出与写回'], html: '<p>好，我把今天「评审意见 → PRD 修订 → 待澄清」的做法起成了 Skill 草稿「评审意见跟进」，已经在分页里打开。</p><p>你在旁边接着跟我改；定稿后它会出现在 Skill 页的「我的」里，任何对话里输入 <b>/review-followup</b> 就能调用，也可以分享给团队。</p>', do: [['open', ['doc:' + id]]], extra: opened(['doc:' + id]) }
    }
    if (/接手/.test(text) && !/交接包/.test(text)) return takeoverReply()
    if (/交接包|交给下一个|交接给/.test(text)) return handoverReply(named ? named.id : 'cs')
    if (/为什么/.test(text) && /电话/.test(text)) return whyPhone(null)
    if (/各项目|有什么变化|哪些变化|变了什么/.test(text)) return changesReply()
    if (named && /推进|下一步|该做/.test(text)) return { role: 'ai', steps: [memStep(named.id), `读取 ${named.name} 的阶段与等你处理的事`], html: `<p>「${esc(named.name)}」现在最该推进的事：</p><ol>${named.next3.map((x) => `<li><b>${esc(x.text)}</b>：${esc(x.why)}</li>`).join('')}</ol>`, extra: btnRow([['打开项目', 'open', 'project:' + named.id, true]]) }
    if (/退款/.test(text) && /打开|找|文档/.test(text)) {
      const keys = ['doc:prd', 'doc:interviews', 'doc:comp']
      return { role: 'ai', steps: ['检索 4 个项目的文档、资料和项目记忆', '匹配到 3 篇文档、1 份妙记、1 条待澄清', '在分页中打开 3 篇文档'], html: '<p>找到 3 篇和「退款」有关的文档，已经在左侧分页里打开：</p><ul><li><b>PRD v0.3</b>：§3 写了不含自动退款，§4.2 流程里还有退款节点</li><li><b>访谈纪要合集</b>：周航说「最怕 AI 自己给用户退钱」</li><li><b>竞品分析</b>：需要按 Nimbus Desk 新版本更新退款部分</li></ul><p>项目记忆里「首版是否支持自动退款」还在待澄清，等你拍板。</p>', do: [['open', keys]], extra: opened(keys) + btnRow([['去拍板', 'decide', 'd1']]) }
    }
    if (/发送方式|⌘ ?Enter|回车/i.test(text)) return { role: 'ai', steps: ['修改设置 · 发送方式'], html: '<p>已改为 <b>⌘ + Enter 发送</b>，Enter 换行。这是工作台偏好，不涉及项目文件，所以直接改了；不想要可以撤销。</p>', do: [['setting', 'sendMode', 'mod']], extra: btnRow([['撤销', 'undo-setting', '', false], ['打开设置', 'open', 'settings']]), noMem: true }
    if (/两场会|会议|纪要|待办/.test(text)) return { role: 'ai', skill: 'SK-T3', steps: ['读取 飞书日历 · 今天 4 场', '读取 飞书妙记 · 2 份就绪', '对比 项目记忆 · 找新变化和冲突'], html: '<p>今天上午两场会都已出纪要：</p><ul><li><b>客服 Agent 小组站会</b>：3 条待办候选（评测口径、交接界面、接口压测）。</li><li><b>PRD v0.3 预评审</b>：3 条结论，1 个决策候选「首版不做自动退款」，2 条待办；还有 1 条新的待澄清已经写进项目记忆（待确认）。</li></ul><p>决策和待办<b>还没入库</b>。纪要打开后左边是草稿、右边可以接着跟我改，勾选后确认入库。</p>', extra: btnRow([['打开预评审纪要', 'open', 'minutes:m2', true], ['打开站会纪要', 'open', 'minutes:m1']]) }
    if (/今天有什么|今天要处理|简报|要我处理|收件箱/.test(text)) return { role: 'ai', steps: ['读取 收件箱 · ' + inboxCount() + ' 件', '读取 各项目自上次以来的变化'], html: '<p>今天 4 场会，上午两场已经出纪要。要你处理的事，按紧急程度排：</p>', extra: briefCard() + btnRow([['打开收件箱', 'open', 'inbox', true]]) }
    if (/PRD|评审|审查/i.test(text)) return { role: 'ai', skill: 'SK-12', steps: ['读取 PRD-智能客服Agent.md', '对照 团队 · PRD 评审清单（产品组版）', '对照 项目记忆 · 决策与约束'], html: `<p>PRD v0.3 还有 ${D.review.issues.filter((i) => !i.resolved).length} 个问题，<b>${D.review.issues.filter((i) => !i.resolved && i.level === 'block').length} 个阻塞</b>：</p><ol>${D.review.issues.filter((i) => !i.resolved).slice(0, 3).map((i) => `<li><b>${i.where} ${esc(i.title)}</b>：${esc(i.detail)}</li>`).join('')}</ol><p>打开 PRD，右边就是我们的对话，说一句我就在文档里写修订。</p>`, extra: btnRow([['打开 PRD 边聊边改', 'open-doc', 'prd', true], ['去拍板', 'decide', 'd1']]) }
    if (/竞品|资讯|动作|情报|新闻/.test(text)) return { role: 'ai', steps: ['读取 资料 · 公开网页 3 个竞品', '对照 项目记忆'], html: '<p>和你的项目相关的有两条：</p><ol><li><b>Nimbus Desk Agent 2.0</b>：退款仍需人工二次确认，和「智能客服 Agent」的约束「涉及金额的动作必须有人工确认」一致。<span class="tag fact">事实</span></li><li><b>EchoNote</b> 上线会后自动派发待办：会议纪要助手的差异化要换角度。<span class="tag infer">推断</span></li></ol><p>要的话，我把它们作为资料存进对应项目，出处会记下来。</p>', extra: btnRow([['打开情报', 'open', 'radar', true]]) }
    if (/周报/.test(text)) return { role: 'ai', skill: 'SK-P3', steps: ['汇总 本周已确认的变化 · 3 个项目', '应用 团队 · 周报格式'], html: '<p>本周周报草稿已更新，一句话：<b>智能客服 Agent 完成预评审，本周关键是定评测口径与退款边界，周四正式评审。</b></p><p>草稿只用确认过的内容；待确认的事不会写成结论。打开后可以边聊边改，定稿前不会保存。不会发送到飞书。</p>', extra: btnRow([['打开周报', 'open', 'weekly', true]]) }
    if (/访谈/.test(text) && /准备|16:30/.test(text)) return { role: 'ai', skill: 'SK-03', steps: ['读取 飞书日历 · 16:30', '读取 访谈提纲-项目经理.md', '读取 项目记忆 · 待澄清'], html: '<p>16:30 的访谈 #4 对象是项目经理，提纲已就绪。建议重点验证两件事：</p><ol><li>会后派发待办现在花多久、卡在哪一步？<span class="tag unknown">未知</span></li><li>如果待办自动派发，最担心什么（责任人错、遗漏）？</li></ol><p>前 3 场里「会后派发待办」是最高频诉求，这次请对方讲最近一次真实会议的经过，不要问「你需要吗」。</p>', extra: btnRow([['打开访谈提纲', 'open-doc', 'mn-outline', true]]) }
    if (/准备|下午|14|会前/.test(text)) return { role: 'ai', skill: 'SK-P1', steps: [memStep('cs'), '读取 飞书日历 · 14:00 · 参会人 陈曦', '读取 评测口径草案.md'], html: '<p>14:00 和陈曦对齐评测集口径。会前一页纸：</p><ol><li><b>样本来源</b>：真实工单抽样还是人工构造？长尾意图怎么覆盖？</li><li><b>判定标准</b>：事实正确，还是「客服无需修改即可发送」？</li><li><b>评测人</b>：客服主管抽检还是算法标注？</li></ol><p>和陈曦相关的还有：项目记忆里「标注人力缺约 2 人日」还是待确认（只来自群消息），可以当面确认。会后我会生成纪要草稿。</p>', extra: btnRow([['打开评测口径草案', 'open-doc', 'eval', true]]) }
    return { role: 'ai', steps: ['理解你的问题', '检索 项目记忆、资料与文档'], html: '<p>（原型示例回复）真实版本会调用 DeepSeek，带上你的记忆和项目上下文回答，写明依据和出处，分清已确认、推断和未知；用到 Skill 时会标出来。涉及写入时先给你预览；对外发送一律不做。</p>' }
  }
  function cannedProject(text, p) {
    if (REMEMBER.test(text)) { const cid = newMemCard(p.id, [text.replace(REMEMBER, '')], '主线对话 · 刚刚'); return { role: 'ai', steps: ['判断记忆归属 · 项目'], html: '<p>记进项目记忆前先给你确认：</p>', memCard: cid } }
    if (/起草|写成文档|一起写|目标与范围|接手简报|项目起点|验收清单/.test(text)) {
      const sd = D.stageDocs[p.id] || [], i = /目标与范围/.test(text) ? 1 : /接手简报|项目起点/.test(text) ? 0 : /验收/.test(text) ? 4 : Math.max(0, sd.findIndex((x) => !x))
      const st = D.stages[i], k = skill(st.skill)
      if (sd[i] && findDoc(sd[i])) return { role: 'ai', steps: ['读取 阶段'], html: `<p>「${esc(st.doc)}」已经有了，我把它打开了，文档旁边就是我们的对话，接着说要改哪里。</p>`, then: [['go', 'doc:' + sd[i]]] }
      if (S.confirm === 'ro') return { role: 'ai', steps: ['读取 阶段'], html: `<p>可以用「${esc(k.name)}」写「${esc(st.doc)}」：${esc(st.q)}</p><p class="faint">当前是只读模式，我不新建文档；切回「写入前确认」后再说一次，我把它打开在对话旁边。</p>` }
      return { role: 'ai', skill: st.skill, steps: [memStep(p.id), `应用 Skill · ${k.name}`], html: `<p>好，我新建「${esc(st.doc)}」并打开它，文档旁边就是我们的对话。我先按项目记忆里已确认的条目起一版，用到待确认的内容会标出来。</p>`, then: [['cowrite', p.id, i]] }
    }
    if (/为什么/.test(text) && /电话/.test(text)) return whyPhone(p)
    if (/交接/.test(text)) return handoverReply(p.id)
    if (/推进|下一步|该做/.test(text)) return { role: 'ai', steps: [memStep(p.id), '读取 阶段与等你处理的事'], html: `<p>「${esc(p.name)}」现在最该推进的事：</p><ol>${p.next3.map((x) => `<li><b>${esc(x.text)}</b>：${esc(x.why)}</li>`).join('')}</ol>` }
    if (/竞品|nimbus|对手/i.test(text)) return { role: 'ai', skill: 'SK-06', steps: ['读取 资料 · Nimbus Desk 更新日志', '读取 竞品分析-客服Agent.md'], html: '<p>今天最相关的是 Nimbus Desk Agent 2.0：退款仍需人工二次确认。<span class="tag fact">事实</span></p><p>对你的影响：支持「自动退款」决策的方案 A；竞品分析里退款与转人工两节需要更新。打开竞品分析，在旁边跟我说「按 Nimbus 2.0 更新」，我直接写修订。</p>', extra: btnRow([['打开竞品分析', 'open-doc', 'comp', true]]) }
    if (/评测|准确率|口径/.test(text)) return { role: 'ai', steps: ['读取 评测口径草案.md', '读取 项目记忆 · 待澄清'], html: '<p>「AI 评测方案」这个 Skill 还没补齐，我先不替你定标准。</p><p>14:00 建议先定三件事：样本来源、判定标准、评测人。<span class="tag unknown">未知</span> 长尾意图覆盖率需要陈曦给数据。</p>' }
    if (p.id === 'cs' && proposal('p1')) return { role: 'ai', skill: 'SK-12', steps: ['读取 PRD-智能客服Agent.md', '对照 团队 · PRD 评审清单'], html: '<p>§4.3 的修订已经写在 PRD 里了，还在等你接受。接受后我再继续补 §6 的超时兜底。</p>', proposal: 'p1' }
    const finals = (D.docs[p.id] || []).filter(isFinal).map((d) => plain(d.name))
    return { role: 'ai', steps: [finals.length ? `读取 已定稿文档 · ${finals.slice(0, 2).join('、')}${finals.length > 2 ? ' 等' : ''}` : '检索 项目文档', '检索 项目记忆与资料'], html: `<p>（原型示例回复）我会先在「${esc(p.name)}」的项目记忆、已定稿文档和资料里找依据，回答写明出处，分清已确认、推断和未知；需要写成文档时，说「起草……」，文档会开在旁边。</p>` }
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
      html = html.replace(pr.find, `<${t} class="chg ${pr.block ? 'blk' : 'inl'}" data-chg="${pr.id}">${del ? `<${t} class="c-del">${del}</${t}>` : ''}<${t} class="c-ins">${pr.html}</${t}><span class="c-bar"><span class="who">${orb('xs')}{{AI}} · ${esc(pr.from)}</span><button class="c-ok" data-act="accept" data-id="${pr.id}">${ic('check')}接受</button><button class="c-no" data-act="reject" data-id="${pr.id}">${ic('x')}拒绝</button></span></${t}>`)
    }
    return html
  }
  const sideOf = (key) => S.side[key] || (innerWidth > 760 ? 'chat' : 'off')
  const sideBtn = (key) => sideOf(key) === 'off' ? `<button class="btn sm" data-act="side" data-v="chat">${ic('chat')}和 {{AI}} 改</button>` : ''
  function split(key, mainHTML) {
    const side = sideOf(key)
    return `<div class="split ${side === 'off' ? 'noside' : ''}"><div class="doc-main" id="docMain">${mainHTML}</div>${side === 'off' ? '' : `<aside class="dside" id="dside">${sideHTML(key, side)}</aside>`}</div>`
  }
  function sideHTML(key, side) {
    const open = D.review.issues.filter((i) => !i.resolved).length, review = key === 'doc:prd'
    return `<div class="dside-h"><div class="seg sm"><button class="${side === 'chat' ? 'on' : ''}" data-act="side" data-v="chat">${ic('chat')}和 {{AI}} 改</button>${review ? `<button class="${side === 'review' ? 'on' : ''}" data-act="side" data-v="review">${ic('shield')}评审<span class="n" id="revN">${open}</span></button>` : ''}</div><span class="sp"></span><button class="ibtn sm" data-act="side" data-v="off" title="收起">${ic('panelR')}</button></div>${side === 'review' ? reviewPanel() : dchat(key)}`
  }
  const DOC_SUGGEST = { 'doc:prd': ['补上 §6 的模型超时兜底', '给 §7 的指标补上基线', '评审一遍，看还缺什么'], 'doc:sales-s0': ['使用者主要是电话销售', '「高意向」先写成：主动问价格或要方案'], 'doc:sk-m1': ['步骤里加上：先对齐上次评审的待办', '读取的上下文里加上「风险」'], weekly: ['风险写具体一点', '记住：以后周报的项目进展用表格'], minutes: ['把王磊的意见单独列出来', '待办都写清责任人和截止日'] }
  const docSuggest = (key) => DOC_SUGGEST[key] || DOC_SUGGEST[key.split(':')[0]] || ['把这篇精简一下', '和已定稿的文档有没有矛盾？']
  function dchat(key) {
    const msgs = D.docChats[key] || [], asked = new Set(msgs.filter((m) => m.role === 'user' && m.ok).map((m) => m.text))
    const left = docSuggest(key).filter((t) => !asked.has(t))
    return `<div class="dchat"><div class="dscroll" id="dscroll"><div id="dmsgs">${msgs.length ? msgs.map(msgHTML).join('') : `<div class="dempty">${orb('lg')}<b>边聊边改这篇</b><p>说你想怎么改，{{AI}} 直接在左边写修订；你接受后才写入，定稿后就是对话默认引用的版本。</p></div>`}</div></div><div class="dfoot">${left.length ? `<div class="dsug">${left.map((t) => `<button class="chip" data-act="doc-ask" data-q="${esc(t)}">${ic('spark')}${esc(t)}</button>`).join('')}</div>` : ''}${composer('doc', splitPid(key), left.length ? `说你想怎么改，比如：${left[0]}` : '')}</div></div>`
  }
  function docMainHTML(key) { const [k, a] = key.split(':'); return k === 'doc' ? docMain(a) : k === 'minutes' ? minutesMain(a) : weeklyMain() }
  function refreshDocMain() { const m = $('#docMain'); if (!m || !SPLIT.includes(S.active.split(':')[0])) return; captureEdit(false); m.innerHTML = docMainHTML(S.active); const n = $('#revN'); if (n) n.textContent = D.review.issues.filter((i) => !i.resolved).length }
  function refreshSide() { const s = $('#dside'); if (!s) return; s.innerHTML = sideHTML(S.active, sideOf(S.active)); const ds = $('#dscroll'); if (ds) ds.scrollTop = ds.scrollHeight }
  function flashChg(id) { const el = $(`[data-chg="${id}"]`); if (!el) return; el.scrollIntoView({ block: innerWidth <= 760 ? 'start' : 'center', behavior: S.reduced ? 'auto' : 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') }
  function banner(id, d) {
    const pend = editsFor(id)
    if (pend.length) return `<div class="doc-banner">${orb('xs')}<span>{{AI}} 提了 <b>${pend.length}</b> 处修改：绿色是新增，红色是删除。接受后才写入文件。</span><span class="sp"></span><button class="btn sm ghost" data-act="reject-all" data-id="${id}">全部拒绝</button><button class="btn sm primary" data-act="accept-all" data-id="${id}">全部接受</button></div>`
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
    const bar = `<div class="doc-bar"><span class="crumbp">${p.emoji}</span><button class="faint crumbp" data-act="open" data-k="${p.hidden ? 'skills' : 'project:' + p.id}" style="white-space:nowrap">${esc(p.name)}</button>${ic('chevR', 12, 'crumbp')}<span class="nm">${esc(d.name)}</span>${docTag(d)}${isFinal(d) && !d.dirty ? `<span class="ref" title="对话默认引用这一版">${ic('spark', 11)}默认引用</span>` : ''}<span class="sp"></span>${d.type === 'html' ? '' : `<button class="ibtn sm ${editing ? 'on' : ''}" data-act="edit-doc" title="${editing ? '完成编辑' : '自己编辑'}">${ic(editing ? 'check' : 'edit')}</button>`}<button class="ibtn sm" data-act="toast" data-msg="已复制 Markdown 源文" title="复制">${ic('copy')}</button>${fin}${sideBtn(key)}</div>`
    if (d.type === 'html') return bar + `<div class="report"><div class="cover"><small>PROJECT INITIATION · SK-08</small><h2>智能客服 Agent 立项报告</h2>${tag(ic('check') + '建议立项 · 首版聚焦查询、建议与转人工', 'good')}</div><div class="kpis"><div><small>投入</small><b>研发 3 人 × 6 周</b></div><div><small>收益假设</small><b>重复咨询处理时长下降（待验证）</b></div><div><small>主要风险</small><b>评测口径 · 退款边界</b></div></div><div class="rbody">报告由「项目立项论证」Skill 生成，以单文件 HTML 保存在项目目录。工作台直接渲染 HTML 报告，同时支持 Markdown、图片与 PDF。</div></div>`
    const src = docSrc(id) || placeholderDoc(d, p)
    return bar + banner(id, d) + `<article class="reader ${review ? 'review' : ''} ${editing ? 'editing' : ''}" id="docBody" ${editing ? 'contenteditable="true" spellcheck="false"' : ''}>${editing ? src : id === 'prd' ? prdMarks(tracked(id, src)) : tracked(id, src)}</article>`
  }
  const reviewScores = () => { const n = D.review.issues.filter((i) => i.resolved).length; return D.review.scores.map(([l, v], j) => [l, Math.min(96, v + n * [5, 3, 5, 4][j])]) }
  function reviewPanel() {
    const R = D.review, open = R.issues.filter((i) => !i.resolved && i.level === 'block').length
    const act = (it) => {
      if (it.resolved) return ''
      if (it.fix && proposal(it.fix)) return `<span class="btn sm primary" data-act="open-chg" data-id="${it.fix}">${ic('eye')}看 {{AI}} 写的修订</span>`
      if (it.id === 'i3') return `<span class="btn sm" data-act="doc-ask" data-q="补上 §6 的模型超时兜底">${ic('wand')}让 {{AI}} 起草</span>`
      if (it.id === 'i5') return `<span class="btn sm" data-act="doc-ask" data-q="给 §7 的指标补上基线">${ic('wand')}让 {{AI}} 起草</span>`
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
      return { role: 'ai', steps: ['判断记忆归属 · 关于我'], html: `<p>记住了${kind === 'weekly' ? '，以后写周报都按这个来' : ''}。这是你的个人偏好，只影响我怎么做事，所以直接记下；不对可以撤销。</p>`, memNote: rememberMe(what), made: true }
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

  // ---------- 阶段：从阶段开始一起写 ----------
  function cowriteFill(pid, i) {
    if (pid === 'sales' && i === 0) return '<p>从零开始的项目，接手简报就是项目起点：先写清谁提的、为什么、已知的约束。</p><table><tr><th>谁</th><td>一线销售（使用）· 销售主管（验收）<span class="tag infer">推断</span></td></tr><tr><th>场景</th><td>通话结束后整理跟进记录、决定下一步找谁</td></tr><tr><th>问题</th><td>高意向客户埋在大量通话里，靠销售自己回忆，跟进不及时</td></tr><tr><th>不是</th><td>「做一个销售 AI 助手」——那是方案</td></tr><tr><th>待验证</th><td>「高意向」怎么判断？需要和销售总监确认 <span class="tag unknown">未知</span></td></tr></table>'
    const st = D.stages[i], n = ctxN(pid)
    return `<h2>要回答的问题</h2><p>${esc(st.q)}</p><h2>初稿</h2><ul><li>从项目记忆里 ${n.ok} 条已确认的条目整理出的要点（原型示例）。</li><li>用到待确认条目的地方标成「待确认」，缺的信息标成「待补」，不编造数字。</li></ul><h2>待你确认</h2><p>哪些结论可以定下来、哪些还要找证据；定稿后，其中的结论会提为项目记忆。</p>`
  }
  function cowrite(pid, i) {
    const p = proj(pid), st = D.stages[i], name = st.doc, sk = st.skill, k = skill(sk), id = `${pid}-s${i}`
    if (!findDoc(id) && S.confirm === 'ro') return toast(`只读模式：不会新建「${name}」；切回「写入前确认」后再一起写`)
    if (!findDoc(id)) {
      ;(D.docs[pid] = D.docs[pid] || []).unshift({ id, name: name + '.md', type: 'md', status: '草稿', tone: '', updated: '刚刚', skill: sk, ver: 'v0.1', preview: '和 {{AI}} 边聊边写的初稿' })
      ;(D.stageDocs[pid] = D.stageDocs[pid] || Array(6).fill(null))[i] = id
      D.docBodies[id] = `<h1>${name}</h1><p class="meta">草稿 v0.1 · 和 {{AI}} 一起写 · Skill「${esc(k.name)}」</p><p class="ph">（待填）</p><!--end-->`
      if (S.confirm !== 'ro') D.proposals.push({ id: 'pc-' + id, kind: 'edit', doc: id, project: pid, title: `${name} 初稿`, file: name + '.md', from: 'Skill · ' + k.name, find: '<p class="ph">（待填）</p>', html: cowriteFill(pid, i), block: true, mem: pid === 'sales' && i === 0 ? '问题：高意向客户埋在通话里、跟进不及时；「高意向」标准待和销售总监确认' : `${name}初稿已定稿` })
      const others = (D.docs[pid] || []).filter((d) => d.id !== id).map((d) => plain(d.name)).slice(0, 2)
      D.docChats['doc:' + id] = [{ role: 'ai', skill: sk, steps: [memStep(pid), `读取 ${others.join('、') || '项目资料'}`], html: `<p>我们一起写「${name}」。我按「${esc(k.name)}」起了一版，左边绿色是我写的。</p><p>这一步要回答：${esc(st.q)}</p><p>哪里不对直接告诉我，我改完再给你看；接受并定稿后，它就是这个项目的默认版本，里面的结论会提为项目记忆。</p>` }]
    }
    S.open[pid] = true; S.side['doc:' + id] = innerWidth > 760 ? 'chat' : S.side['doc:' + id]; activate('doc:' + id)
  }
  function skillDraft() {
    const id = 'sk-m1'
    if (!findDoc(id)) {
      D.docs.skills.unshift({ id, name: '评审意见跟进.SKILL.md', type: 'md', status: '草稿', tone: '', updated: '刚刚', skill: '', ver: 'v0.1', preview: '把「评审意见 → PRD 修订 → 待澄清」沉淀成可以调用的 Skill',
        skillDraft: { id: 'SK-M1', stage: 2, src: 'mine', by: D.user.name, ver: 'v1', name: '评审意见跟进', cmd: '/review-followup', q: '评审会后，把每条意见变成 PRD 修订或待澄清，不漏一条。', out: 'PRD 修订、待澄清、记忆建议', reads: [['资料', '评审会妙记'], ['文档', 'PRD 当前版本'], ['项目', '决策、约束与假设、待澄清'], ['团队', 'PRD 评审清单']], writes: '文档修订、项目记忆 · 待澄清（待确认）', steps: ['从妙记里按发言人列出每条评审意见', '对照项目记忆：已经定过的标出依据，新的变成待澄清', '能直接改的写成 PRD 修订', '列出需要谁拍板'], built: true, runs: 0 } })
      D.docBodies[id] = '<h1>Skill · 评审意见跟进</h1><p class="meta">草稿 v0.1 · 来自你今天处理预评审意见的过程 · 存为 skills/评审意见跟进/SKILL.md</p><p class="ph">（待填）</p><!--end-->'
      D.proposals.push({ id: 'pc-' + id, kind: 'edit', doc: id, project: 'skills', title: 'Skill 初稿 · 评审意见跟进', file: '评审意见跟进.SKILL.md', from: '今天的评审流程', find: '<p class="ph">（待填）</p>', block: true, mem: '',
        html: '<h2>什么时候用</h2><p>评审会结束、妙记就绪后，把每条评审意见变成 PRD 修订或待澄清。调用：<b>/review-followup</b></p><h2>读取的上下文</h2><ul><li>资料：评审会妙记（只读）</li><li>文档：PRD 当前版本</li><li>项目记忆：决策、约束与假设、待澄清</li><li>团队记忆：PRD 评审清单（产品组版）</li></ul><h2>步骤</h2><ol><li>按发言人列出每条评审意见，标注时间点</li><li>对照项目记忆：已经定过的写明依据，新的变成待澄清（待确认）</li><li>能直接改的写成 PRD 修订</li><li>列出需要谁拍板</li></ol><h2>产出与写回</h2><p>PRD 修订（接受后写入）、待澄清（待确认，确认后才算事实）、记忆建议。</p><h2>确认点</h2><p>修订、记忆、拍板都由使用者确认；不发送任何消息。</p>' })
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
      pr.items.forEach((e, i) => ctxOf('cs').unshift({ id: 'p3e' + i, sec: '约束与假设', st: e.kind === 'fact' ? 'ok' : 'infer', text: e.text, src: 'Nimbus Desk 更新日志 · 今天', sid: 's-nimbus', fresh: true }))
      toast('2 条已写入项目记忆 · 约束与假设')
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
    if (d.skillDraft && !skill(d.skillDraft.id)) { D.skills.push(Object.assign({}, d.skillDraft)); S.skillSrc = 'all'; toast(`Skill 已可用：${d.skillDraft.cmd}，任何对话里都能用 / 调用`) } else toast(`已定稿 ${d.ver} · 之后的对话默认引用这一版`)
    const chat = D.docChats[key] = D.docChats[key] || []
    if (d.skillDraft) chat.push({ role: 'ai', html: `<p>定稿了，「${esc(d.skillDraft.name)}」现在在 Skill 页的「我的」里。任何对话里输入 <b>${esc(d.skillDraft.cmd)}</b> 就能调用；想给同事用，在 Skill 详情里点「分享给团队」，导出一个文件发给他们。</p>`, extra: btnRow([['打开 Skill', 'method', d.skillDraft.id, true]]) })
    else if (items.length && S.memSuggest) chat.push({ role: 'ai', html: `<p>定稿了，${d.ver} 现在是默认版本。这一版里有 ${items.length} 条结论值得记进项目记忆，之后讨论我会直接用：</p>`, memCard: newMemCard(p.id, items, `${plain(d.name)} ${d.ver} 定稿`) })
    else chat.push({ role: 'ai', html: `<p>定稿了，${d.ver} 现在是默认版本。之后在「${esc(p.name)}」里讨论，我会先读这一版。</p>` })
    if (sideOf(key) !== 'chat' && innerWidth > 760) S.side[key] = 'chat'
    renderContent(false); renderSide()
  }
  function toggleEdit() {
    const key = S.active, id = key.split(':')[1]
    if (!S.editing[key]) {
      if (editsFor(id).length) return toast('先处理 {{AI}} 的修订，再自己编辑')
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
    const head = `<div class="eyebrow">${m.day} ${m.time}–${m.end}${p ? ' · ' + p.emoji + ' ' + esc(p.name) : ''}</div><h2>${esc(m.title)}</h2><div class="mhead-row"><span class="people">${m.people.map((x) => `<span title="${esc(x)}">${esc(x.slice(0, 1))}</span>`).join('')}</span>${m.length ? `<span class="faint" style="font-size:12px">${m.length}</span>` : ''}${tag(m.status === 'upcoming' ? '飞书日历 · 只读' : '飞书妙记 · 只读')}${meetTags(m)}${m.minutes && !inSplit ? `<span class="sp"></span><button class="btn sm" data-act="open" data-k="minutes:${m.id}">${ic('chat')}和 {{AI}} 边聊边改</button>` : ''}</div>`
    if (m.status === 'upcoming') return `${head}<div class="prep">${orb('lg')}<div style="flex:1;min-width:0"><b style="font-weight:500">{{AI}} 已备会</b><div class="muted" style="font-size:12.5px">${esc(m.prep)}；相关的项目记忆和未决问题也整理好了。</div><div class="act-row"><button class="btn sm primary" data-act="open-doc" data-id="${m.project === 'mn' ? 'mn-outline' : 'eval'}">${ic('doc')}查看准备材料</button><button class="btn sm" data-act="ask" data-q="${m.project === 'mn' ? '准备 16:30 的用户访谈' : '准备 14:00 的评测口径对齐会'}">${ic('spark')}和 {{AI}} 过一遍</button></div></div></div><p class="faint" style="font-size:12px;margin-top:14px">会议结束且妙记就绪后，自动生成纪要草稿，放进收件箱；入库前由你确认。</p>`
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
    return `<div class="page"><div class="page-h"><div><h1>情报</h1><p>竞品监控与 AI 资讯按你的项目排序。每条写明「和你有什么关系」，可以存为项目资料或开专题讨论。</p></div><span class="sp"></span><div class="seg">${tabs.map(([k, l, n]) => `<button class="${S.radarTab === k ? 'on' : ''}" data-act="radar-tab" data-v="${k}">${l}<span class="n">${n}</span></button>`).join('')}</div></div>
      <div class="radar"><div>${list.map((r) => { const p = proj(r.project); return `<article class="card feed ${S.radarFocus === r.id ? 'focus' : ''}" data-feed="${r.id}"><div class="meta"><span class="imp" data-l="${r.impact}"><i></i><i></i><i></i></span>${lv[r.impact]} · <b style="color:var(--ink);font-weight:500">${esc(r.who)}</b> · ${esc(r.src)} · ${r.time}${tag(r.kind === 'competitor' ? '竞品' : 'AI HOT', r.kind === 'competitor' ? 'bad' : 'warn')}</div><h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p><div class="impl">${ic('target')}<span><b>和你的关系 · ${p ? p.emoji + ' ' + esc(p.name) : ''}</b><br>${esc(r.implication)}</span></div><div class="acts"><button class="btn sm" data-act="radar-save" data-id="${r.id}">${ic('flag')}存为资料</button><button class="btn sm" data-act="radar-thread" data-id="${r.id}">${ic('hash')}开专题讨论</button><button class="btn sm ghost" data-act="toast" data-msg="原型：在新分页打开原文">${ic('ext')}原文</button><button class="btn sm ghost" data-act="radar-dismiss" data-id="${r.id}">不相关</button></div></article>` }).join('') || `<div class="card empty">${ic('radar')}没有新的情报</div>`}</div>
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

  // ---------- Skill ----------
  const LAYER = { 我: 'l-me', 团队: 'l-team', 项目: 'l-proj', 文档: 'l-doc', 资料: 'l-src' }
  const readChips = (k) => (k.reads || []).map(([l, w]) => `<span class="rchip ${LAYER[l] || ''}" title="${esc(l)} · ${esc(w)}">${esc(l)}</span>`).join('')
  function skillTile(k) {
    const src = k.id === 'SK-M1' ? tag('刚沉淀', 'good') : tag(SRC[k.src], k.src === 'team' ? 'warn' : k.src === 'mine' ? 'good' : '')
    return `<button class="stile" data-act="method" data-id="${k.id}"><b>${esc(k.name)}</b><p>${esc(k.q)}</p><span class="sfoot">${src}${k.auto ? `<span class="auto ${S.autoOff[k.id] ? 'off' : ''}">${ic('clock', 11)}${esc(k.auto)}</span>` : ''}<span class="sp"></span><span class="mono faint">${esc(k.cmd)}</span></span></button>`
  }
  function pSkills() {
    const list = D.skills.filter((k) => k.built && (S.skillSrc === 'all' || (S.skillSrc === 'auto' ? k.auto : k.src === S.skillSrc)))
    const gaps = D.skills.filter((k) => !k.built), n = (f) => D.skills.filter((k) => k.built && f(k)).length
    const tabs = [['all', '全部', n(() => true)], ['builtin', '内置', n((k) => k.src === 'builtin')], ['team', '团队', n((k) => k.src === 'team')], ['mine', '我的', n((k) => k.src === 'mine')], ['auto', '自动运行', n((k) => k.auto)]]
    return `<div class="page"><div class="page-h"><div><h1>Skill</h1><p>可以复用的做法。任何对话里输入 / 调用；打开一个 Skill 可以看它读哪些上下文、写回哪里，也可以设成自动运行。</p></div><span class="sp"></span><button class="btn primary" data-act="ask" data-q="把今天处理评审意见的做法沉淀成 Skill">${ic('wand')}沉淀一个 Skill</button></div>
      <div class="sk-legend"><div class="seg">${tabs.map(([k, l, c]) => `<button class="${S.skillSrc === k ? 'on' : ''}" data-act="skill-src" data-v="${k}">${l}<span class="n">${c}</span></button>`).join('')}</div></div>
      ${D.stages.map((st, i) => { const ks = list.filter((k) => k.stage === i); return ks.length ? `<div class="sk-stage"><h4><span class="idx">${i + 1}</span>${st.name}</h4><div class="sk-grid">${ks.map(skillTile).join('')}</div></div>` : '' }).join('') || `<div class="card empty">${ic('layers')}这一类还没有 Skill</div>`}
      ${S.skillSrc === 'all' && gaps.length ? `<p class="faint pad">还有 ${gaps.length} 个 Skill 等方法补齐：${gaps.map((k) => esc(k.name)).join('、')}</p>` : ''}</div>`
  }
  function methodModal(id) {
    const k = skill(id); if (!k) return toast('这个 Skill 还没定稿')
    const st = D.stages[k.stage], cur = S.active.split(':'), pid = ['project', 'thread', 'pv'].includes(cur[0]) && proj(cur[1]) && !proj(cur[1]).hidden ? cur[1] : 'cs'
    const src = k.src === 'team' ? `团队 · ${esc(k.by)} · ${esc(k.ver)}` : k.src === 'mine' ? `我的 · ${esc(k.ver || 'v1')}` : `内置${k.fresh ? ' · 新' : ''}`
    const body = k.built ? `<div class="eyebrow">${st.name} · ${src}${k.runs !== undefined ? ` · 用过 ${k.runs} 次` : ''}</div><p style="font-size:14.5px;margin:8px 0 12px">${esc(k.q)}</p>
      <div class="skd"><h5>读取的上下文</h5><div class="rlist">${(k.reads || []).map(([l, w]) => `<div><span class="rchip ${LAYER[l] || ''}">${esc(l)}</span>${esc(w)}</div>`).join('')}</div>
      <h5>步骤</h5><ol>${(k.steps || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <h5>产出与写回</h5><p>${esc(k.out)} → <b>${esc(k.writes)}</b></p>
      <h5>触发</h5>${k.auto ? `<div class="autorow"><span>自动运行：${esc(k.auto)}，结果进收件箱</span><button class="switch ${S.autoOff[k.id] ? '' : 'on'}" data-act="auto-skill" data-id="${k.id}" aria-label="自动运行"></button></div>` : `<p>手动：输入 <span class="mono">${esc(k.cmd)}</span>，或在项目阶段里点「一起写」</p>`}</div>
      <label class="field">在哪个项目使用<select id="methodProject">${PJ().map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${p.emoji} ${esc(p.name)}</option>`).join('')}</select></label><label class="field">从这句话开始<textarea id="methodPrompt">${esc(k.cmd)} </textarea></label>`
      : `<div class="eyebrow">${st.name}</div><p style="font-size:14.5px;margin:8px 0 12px">${esc(k.q)}</p><div class="verdict" style="margin:12px 0 0">${ic('alert')}${esc(k.gap)}。可以让同事分享一个，或者把你的做法沉淀成 Skill。</div>`
    modal({ title: k.name, cls: 'wide', icon: `<span class="pic">${ic('layers')}</span>`, body, foot: k.built ? `<button class="btn ghost" data-act="toast" data-msg="已复制为「我的」Skill，可以改成你的做法（原型）">${ic('copy')}复制为我的</button><button class="btn ghost" data-act="toast" data-msg="已导出 ${esc(k.name)}.skill.zip，发给同事导入即可（原型；不会替你发送）">${ic('upload')}分享给团队</button><span class="sp"></span><button class="btn" data-act="close">取消</button><button class="btn primary" data-act="method-go" data-id="${k.id}">${ic('chat')}在主线中使用</button>` : '<button class="btn" data-act="close">知道了</button>' })
  }
  function methodGo(id) {
    const k = skill(id), pid = $('#methodProject').value, text = $('#methodPrompt').value
    activate(ensureMain(pid))
    prefill($('#in-thread'), text)
    toast(`已带入「${proj(pid).name}」主线：${k.name}`)
  }

  // ---------- 记忆 ----------
  function pMemory() {
    if (!['me', 'team'].includes(S.memTab) && !(proj(S.memTab) && !proj(S.memTab).hidden)) S.memTab = 'me'
    const tabs = [['me', ic('user', 13) + '关于我', D.mem.me.length], ['team', ic('users', 13) + '团队 · ' + esc(D.user.team), D.mem.team.length], ...PJ().map((p) => [p.id, p.emoji + ' ' + esc(p.name), live(p.id).length])]
    const cur = S.memTab, pend = D.mem.pending
    const where = (q) => q.project ? `${proj(q.project).emoji} ${esc(proj(q.project).name)} · ${esc(q.sec || '决策')}` : '关于我'
    const layer = { me: ['只在你这台电脑上', '直接记、可以撤销；永远不进交接包', '~/Library/Application Support/{{AI}}/memory/me.md'], team: ['团队包 · 产品组 v3', '同事之间共享；由团队维护人更新，你可以提修改建议', '~/Library/Application Support/{{AI}}/team/产品组/'] }
    const flat = (list) => { const kinds = [...new Set(list.map((m) => m.kind))]; return kinds.map((k) => `<div class="memg"><h4>${esc(k)}</h4>${list.filter((m) => m.kind === k).map((m) => `<div class="memrow ${m.fresh ? 'fresh' : ''} ${S.memFocus === m.id ? 'focus' : ''}" data-mem="${m.id}"><span class="body"><span class="t1">${esc(m.text)}</span><span class="t2">${ic('doc', 11)}${esc(m.src)}</span></span><span class="acts"><button class="ibtn sm" data-act="toast" data-msg="${cur === 'team' ? '原型：向团队维护人提修改建议' : '原型：直接修改这一条'}" title="修改">${ic('edit')}</button>${cur === 'me' ? `<button class="ibtn sm" data-act="mem-forget" data-id="${m.id}" title="忘掉">${ic('x')}</button>` : ''}</span></div>`).join('')}</div>`).join('') }
    let body
    if (cur === 'me' || cur === 'team') {
      const list = cur === 'me' ? D.mem.me : D.mem.team, [h, s1, path] = layer[cur]
      body = `<div class="layer-note">${ic(cur === 'me' ? 'lock' : 'users', 14)}<span><b>${h}</b> · ${s1}</span>${cur === 'team' ? `<span class="sp"></span><button class="btn sm" data-act="toast" data-msg="原型：检查团队包更新（团队包是同事之间共享的一个文件夹）">${ic('refresh')}检查更新</button>` : ''}</div>${flat(list)}<div class="mem-foot">${ic('lock', 14)}<span>存放在 <span class="mono">${path}</span>。对话和 Skill 运行时，用到的条目作为上下文发给模型，并记进会话日志。</span></div>`
    } else {
      const p = proj(cur), n = ctxN(cur)
      body = `<div class="layer-note">${ic('brain', 14)}<span><b>项目记忆</b> · 已确认 ${n.ok} · 待确认 ${n.infer + n.conflict}。从资料里读出来的先标「待确认」，你点确认后才算事实</span><span class="sp"></span><button class="btn sm" data-act="open" data-k="project:${cur}">${ic('folderOpen')}打开项目</button></div>${ctxBoard(cur)}<div class="mem-foot">${ic('lock', 14)}<span>存放在 <span class="mono">projects/${esc(p.name)}/.ctx/context.json</span>，同时生成可读的 <span class="mono">项目上下文.md</span>。会跟着交接包交给下一个 PM。</span></div>`
    }
    return `<div class="page mempage"><div class="page-h"><div><h1>记忆</h1><p>记忆分三层：关于我、团队、项目。确认过的结论、决策和偏好都在这里，每条都写明出处；对话、文档和 Skill 用同一份记忆组装上下文。</p></div><span class="sp"></span><label class="swl"><span>自动提出记忆建议</span><button class="switch ${S.memSuggest ? 'on' : ''}" data-act="mem-suggest" aria-label="自动提出记忆建议"></button></label></div>
      ${pend.length ? `<section class="card mem-pend"><div class="card-h">${ic('brain')}<h3>等你确认 · ${pend.length}</h3><span class="sp"></span><span class="faint" style="font-size:11.5px">个人偏好直接记、可撤销；项目记忆要你确认</span></div><div class="card-b">${pend.map((q) => `<div class="memrow ${S.memFocus === q.id ? 'focus' : ''}" data-mem="${q.id}"><span class="body"><span class="t1">${esc(q.text)}</span><span class="t2">${where(q)} · ${esc(q.src)}</span></span><span class="acts on"><button class="btn sm ghost" data-act="mem-reject" data-id="${q.id}">不用</button><button class="btn sm primary" data-act="mem-accept" data-id="${q.id}">${ic('check')}记住</button></span></div>`).join('')}</div></section>` : ''}
      <div class="memtabs">${tabs.map(([k, l, n]) => `<button class="${cur === k ? 'on' : ''}" data-act="mem-tab" data-v="${k}">${l}<span class="n">${n}</span></button>`).join('')}</div>
      ${body}</div>`
  }
  function memFind(id) { if (D.mem.me.some((m) => m.id === id)) return D.mem.me; for (const k in D.ctx) if (D.ctx[k].some((m) => m.id === id)) return D.ctx[k]; return null }

  // ---------- 使用旅程（原型说明） ----------
  const PRINCIPLES = [['brain', '记忆 · 存什么', '三层：关于我、团队、项目。项目记忆分概况、人、决策、问题、进展 5 组，每条都有出处，分已确认和待确认。'], ['link', '上下文 · 每次用什么', '对话、文档旁的对话、Skill、自动运行，都按同一套规则从记忆里取上下文；每次回复都能点开看带上了什么。'], ['layers', 'Skill · 怎么做', '可以复用的做法：写明读哪些上下文、按什么步骤、产出什么、写回哪里。内置、团队共享、自己沉淀。'], ['shield', '确认 · 谁说了算', '读出来的先标待确认，你点了才算事实；两种说法不自动覆盖；对外发送一律不做。']]
  const JOURNEY = [
    ['周一 10:00', '接手 · 把资料一次导进来', '选「接手一个项目」，勾上本地文件夹、飞书文件夹、妙记、项目群和李然的微信截图。', '先估量字数，再逐份读；按「接手梳理」Skill 生成接手简报、项目记忆初稿和待澄清清单。', '绑定群聊要确认；逐节确认初稿', 'open', 'takeover'],
    ['周一 11:30', '待澄清 · 该问谁、问什么', '看按人分组的问题，3 个标了阻塞；复制给孟楠的那段话，自己发。', '把问题整理成可以直接发的话；不替你发。', '复制后自己发', 'open', 'takeover'],
    ['每天 09:00', '切回项目 · 先看自上次以来', '打开「智能客服 Agent」，先看变化和等你处理的事。', '列出新增和修改的条目；上线时间两种说法摆在一起，不替你选。', '处理冲突', 'open', 'project:cs'],
    ['随时', '问一句 · 回答写明依据', '在首页问「为什么首版不接电话」。', '带上项目记忆回答，写明依据条目、可信度和出处；点「带上上下文」能看到这次用了哪些条目。', '无，只读', 'ask', '为什么首版不接电话'],
    ['周二 11:40', '会后 · 纪要和记忆对一遍', '打开预评审纪要，勾选决策和待办入库。', '「会后纪要（产品组版）」Skill 起草纪要，和项目记忆对比，只提新增、变化和冲突。', '勾选入库、确认记忆', 'open', 'minutes:m2'],
    ['周二 14:30', '写 PRD · Skill 读上下文', '在 PRD 旁边说「补上 §6 的模型超时兜底」，接受修订后确认定稿。', '「PRD 撰写与审查」读已确认的约束和团队评审清单，直接在文档里写修订。', '逐条接受 → 确认定稿 → 记住结论', 'try-prd', 'prd'],
    ['周三', '沉淀 · 做法变成 Skill', '说「把今天处理评审意见的做法沉淀成 Skill」。', '起一份 Skill 草稿：读取的上下文、步骤、产出与写回；定稿后出现在「我的」，可以分享给团队。', 'Skill 定稿要确认', 'ask', '把今天处理评审意见的做法沉淀成 Skill'],
    ['周五 17:00', '周报 · 只用确认过的变化', '打开周报草稿，说「风险写具体一点」，改完定稿。', '「周报（产品组格式）」只取本周已确认的变化；待确认的事不写成结论。', '定稿保存；不发送', 'open', 'weekly'],
    ['交付时', '交接 · 一键成包', '在项目里点「导出交接包」，勾选要带的内容。', '从项目记忆生成交接简报，打包定稿文档、资料和变化日志；下一个 PM 导入后从接手简报开始。', '确认内容后导出', 'handover', 'cs'],
  ]
  const IDEAS = [['本版', '精简：侧栏一竖列入口（参考 WorkBuddy），会议、周报、情报收进「更多」；去掉常用磁贴、分页列表和自动运行页'], ['本版', '项目页 4 块：标题（阶段压成一行）、动态、项目记忆、文件；项目记忆界面上并成 5 组，只分已确认和待确认'], ['本版', '名字候选：右上角切换脉络、前情、知底、海马、接力，在真实界面里比较'], ['本版', '三层记忆：关于我、团队、项目；项目记忆按 10 个分区，每条有可信度和出处'], ['本版', '统一上下文：每次回复的「带上上下文」能点开，看到这次用了哪些条目'], ['本版', 'Skill：内置、团队、我的；读取的上下文和写回位置写在 Skill 里；自动运行 = Skill + 触发条件'], ['本版', '接手流程、冲突处理、交接包导出'], ['下期', '团队包同步：同事之间共享团队记忆和 Skill 的文件夹，带版本'], ['下期', 'Skill 试运行：定稿前在一个项目上跑一遍，对比产出'], ['下期', '随手记：⌥Space 全局唤起，把想法、链接、截图丢进来，自动归到项目资料']]
  function pJourney() {
    const loop = [['folder', '资料', '文件、聊天、飞书，只读'], ['brain', '记忆', '待确认 → 你确认 → 已确认'], ['link', '上下文', '每次按同一规则组装'], ['layers', 'Skill', '读上下文，按步骤做'], ['check', '产出', '修订、纪要、周报、交接包']]
    return `<div class="jr">
      <div class="jr-hero"><div class="eyebrow">原型说明 · v4 第 3 版（精简，界面骨架参考 WorkBuddy）· 2026-11-01 · 名字暂用「{{AI}}」</div><h1>周宁的第一周：从接手到推进</h1><p>给团队里 PM 用的项目上下文工具，主打三件事：<b>记忆</b>记住每个项目，<b>统一的上下文</b>让对话、文档和 Skill 读同一份事实，<b>Skill</b> 把做法变成可以复用、可以分享的步骤。每个时刻右边的「试一下」会带你到原型里对应的地方。</p></div>
      <div class="loop">${loop.map(([i, t, s], n) => `<div class="lnode"><span class="pic">${ic(i)}</span><span><b>${t}</b><small>${s}</small></span></div>${n < loop.length - 1 ? `<span class="larrow">${ic('arrowR', 16)}</span>` : ''}`).join('')}<span class="lback">${ic('undo', 13)}产出确认后写回记忆</span></div>
      <div class="princ">${PRINCIPLES.map(([i, t, s]) => `<div class="card"><span class="pic">${ic(i)}</span><b>${t}</b><p>${s}</p></div>`).join('')}</div>
      <h2 class="jr-h">名字候选</h2>
      <div class="names">${D.brands.map((b) => `<button class="card name ${b.id === S.brand ? 'on' : ''}" data-act="brand" data-v="${b.id}"><span class="nm-h"><b>${esc(b.name)}</b><span class="faint mono">${esc(b.en)}</span>${b.id === 'mailuo' ? tag('推荐', 'accent') : ''}${b.id === S.brand ? tag('当前', 'good') : ''}</span><span class="nm-line">${esc(b.line)}</span><small>主打：${esc(b.pillar)} · ${esc(b.why)}</small></button>`).join('')}</div>
      <h2 class="jr-h">一周里的 9 个时刻</h2>
      <div class="day">${JOURNEY.map(([tm, t, you, sim, conf, act, arg]) => `<article class="card moment"><span class="tm">${tm}</span><div class="mo-h"><h3>${t}</h3><button class="btn sm primary" data-act="${act}" data-k="${arg}" data-q="${esc(arg)}" data-id="${arg}">试一下 ${ic('arrowR', 12)}</button></div><div class="mcols"><div><small>周宁</small>${esc(you)}</div><div><small>{{AI}}</small>${esc(sim)}</div><div><small>确认点</small>${esc(conf)}</div></div></article>`).join('')}</div>
      <h2 class="jr-h">本版做了什么，下期做什么</h2>
      <div class="card ideas">${IDEAS.map(([w, t]) => `<div class="idea">${tag(w, w === '本版' ? 'good' : '')}<span>${esc(t)}</span></div>`).join('')}</div>
    </div>`
  }
  function tryPrd() {
    S.side['doc:prd'] = 'chat'; openDoc('prd')
    setTimeout(() => prefill($('#in-doc'), '补上 §6 的模型超时兜底'), S.reduced ? 20 : 160)
  }

  // ---------- 自动任务 ----------
  // ---------- 设置 ----------
  function pSettings() {
    const row = (t, s, ctl) => `<div class="srow2"><span class="body"><b>${t}</b><small>${s}</small></span>${ctl}</div>`
    return `<div class="page"><div class="page-h"><div><h1>设置</h1><p>工作台偏好。也可以直接在对话里说「把发送方式改成 ⌘Enter」。</p></div></div><div class="set">
      <section class="card"><h3>你和团队</h3>${row('名字', `${esc(D.user.name)} · ${esc(D.user.team)}；界面和周报里用这个名字`, '<button class="btn sm" data-act="toast" data-msg="原型：修改名字">修改</button>')}${row('助手名', `当前「${esc(brand().name)}」；默认和产品名相同，可以自己起`, '<button class="btn sm" data-act="brand-menu">名字候选</button>')}${row('团队包', '产品组 v3 · 团队记忆 ' + D.mem.team.length + ' 条、团队 Skill ' + D.skills.filter((k) => k.src === 'team').length + ' 个', '<button class="btn sm" data-act="toast" data-msg="原型：选择团队共享的文件夹或导入团队包">导入或更新</button>')}${row('使用引导', '重新走一遍：填名字、连模型、登录飞书只读、接手第一个项目', '<button class="btn sm" data-act="open" data-k="journey">打开</button>')}</section>
      <section class="card"><h3>外观</h3>${row('浅色', '沿用 v1 设计基线：白色表面、浅灰画布、黑色主操作', tag('当前'))}${row('减少动态', '关闭打字、呼吸和过渡效果', `<button class="switch ${S.reduced ? 'on' : ''}" data-act="reduced" aria-label="减少动态"></button>`)}${row('收起侧栏', '⌘\\ 也可以切换', `<button class="switch ${S.collapsed ? 'on' : ''}" data-act="toggle-side" aria-label="收起侧栏"></button>`)}</section>
      <section class="card"><h3>对话</h3>${row('发送方式', S.sendMode === 'enter' ? 'Enter 发送，Shift+Enter 换行' : '⌘+Enter 发送，Enter 换行', `<div class="seg"><button class="${S.sendMode === 'enter' ? 'on' : ''}" data-act="sendmode" data-v="enter">Enter</button><button class="${S.sendMode === 'mod' ? 'on' : ''}" data-act="sendmode" data-v="mod">⌘ Enter</button></div>`)}${row('写入方式', S.confirm === 'ro' ? '只读：{{AI}} 只给建议，不写修订' : '写入前确认：修订接受后才写入，定稿由你决定', `<div class="seg"><button class="${S.confirm !== 'ro' ? 'on' : ''}" data-act="confirm" data-v="confirm">写入前确认</button><button class="${S.confirm === 'ro' ? 'on' : ''}" data-act="confirm" data-v="ro">只读</button></div>`)}${row('模型', D.model + ' · 连接正常', '<button class="btn sm" data-act="toast" data-msg="原型：打开现有的模型与连接设置">模型与连接</button>')}${row('自动运行的 Skill', `${D.skills.filter((k) => k.auto && !S.autoOff[k.id]).length} 个：会前一页纸、会后纪要、周报、上下文体检`, '<button class="btn sm" data-act="skill-auto">管理</button>')}</section>
      <section class="card"><h3>权限与数据源</h3>${row('自动执行', D.boundary.auto.join('；'), tag('自动', 'good'))}${row('需要你确认', D.boundary.confirm.join('；'), tag('确认', 'warn'))}${row('禁止', D.boundary.deny.join('；'), tag('禁止', 'bad'))}${D.connections.map((c) => row(c.name, `${esc(c.state)} · ${esc(c.note)}`, c.ok ? tag('已连接', 'good') : tag('不开启'))).join('')}</section>
      <section class="card"><h3>记忆与上下文</h3>${row('对话默认带上上下文', '关闭后，只用你在对话里说的内容；单次对话也可以在输入框下方关闭', `<button class="switch ${S.memOff ? '' : 'on'}" data-act="mem-default" aria-label="带上上下文"></button>`)}${row('带上待确认的条目', '带上时在回答里标明「待确认」；关掉后只用已确认的条目', '<button class="switch on" data-act="toast" data-msg="原型：只用已确认的条目"></button>')}${row('上下文预算', '超过时按分区摘要，再按需检索具体条目和资料原文', '<button class="btn sm" data-act="toast" data-msg="原型：调整上下文预算">约 8,000 字</button>')}${row('自动提出记忆建议', '定稿文档、入库纪要后，提出值得记住的结论', `<button class="switch ${S.memSuggest ? 'on' : ''}" data-act="mem-suggest" aria-label="记忆建议"></button>`)}${row('导入确认阈值', '一次导入超过这个字数先问你，因为读取会消耗模型额度', '<button class="btn sm" data-act="toast" data-msg="原型：调整阈值">20 万字</button>')}${row('管理记忆', `关于我 ${D.mem.me.length} 条，团队 ${D.mem.team.length} 条，项目记忆 ${PJ().reduce((n, p) => n + live(p.id).length, 0)} 条`, '<button class="btn sm" data-act="open" data-k="memory">打开</button>')}</section>

      <section class="card"><h3>数据</h3>${row('数据目录', '<span class="mono">~/Library/Application Support/{{AI}}</span>', '<button class="btn sm" data-act="toast" data-msg="原型：在访达中显示">在访达中显示</button>')}${row('项目目录', '<span class="mono">~/Documents/{{AI}}/projects</span>', '')}${row('每日自动备份', '会话、设置、记忆与项目元数据 · 保留 14 天', '<button class="switch on" data-act="toast" data-msg="原型：备份设置"></button>')}${row('导入交接包', '同事导出的 .zip；导入后从接手简报开始', '<button class="btn sm" data-act="new-project">导入</button>')}</section>
      <section class="card"><h3>快捷键</h3>${[['⌘K', '搜索或执行命令（也搜记忆和资料）'], ['⌘N', '新对话'], ['⌘T / ⌘W', '新分页 / 关闭分页'], ['⌘[ / ⌘]', '后退 / 前进'], ['⌘\\', '收起侧栏'], ['/ 与 @', '在输入框里调用 Skill、引用文档和资料'], ['Esc', '关闭弹层']].map(([k, l]) => row(l, '', `<span class="kbd" style="height:22px">${k}</span>`)).join('')}</section></div></div>`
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
      body: `<div class="eyebrow">${p.emoji} ${esc(p.name)} · 截止 ${esc(d.due)}</div><h3 style="margin:6px 0 14px;font-size:17px;font-weight:500">${esc(d.q)}</h3>${d.options.map((o) => `<button class="opt ${o.k === S.pick ? 'on' : ''}" data-act="pick" data-k="${o.k}"><span class="k">${o.k}</span><span class="body"><b>${esc(o.t)}${o.rec ? tag('AI 建议', 'accent') : ''}</b><p>${esc(o.why)}</p></span></button>`).join('')}<label class="field">你的理由（会和依据一起记入决策日志，并写进项目记忆的「决策」分区）<textarea id="whyInput">${esc(S.autoWhy)}</textarea></label>`,
      foot: `<span class="hint">${ic('lock')}这是你的决定，AI 不会替你拍板</span><button class="btn" data-act="close">稍后</button><button class="btn primary" data-act="decide-ok" data-id="${d.id}">${ic('check')}确认决策</button>` })
  }
  function confirmDecision(id) {
    const d = decision(id), o = d.options.find((x) => x.k === S.pick)
    Object.assign(d, { status: 'decided', choice: o.k, chosen: `${o.k} · ${o.t}`, why: $('#whyInput').value.trim() || o.why, date: '今天' })
    if (id === 'd1') { const i4 = D.review.issues.find((x) => x.id === 'i4'); if (i4) i4.decided = o.k === 'A' ? '已拍板 · 待改 §4.2' : '已拍板 · 待改 §3 范围' }
    ctxOf(d.project).unshift({ id: 'dm' + Date.now(), sec: '决策', st: 'ok', text: `${d.q.replace(/[？?「」]/g, '')}：${o.t}`, src: `你拍板 · 今天 · 理由：${d.why}`, fresh: true })
    ctxOf(d.project).filter((c) => c.decide === id).forEach((c) => { c.done = true })
    ;(D.changes[d.project] = D.changes[d.project] || []).unshift({ op: '+', sec: '决策', text: `${o.t}（你拍板）`, src: '刚刚' })
    closeLayer(); toast(`已记入决策日志和「${proj(d.project).name}」的项目记忆 · 对应的待澄清已关闭`)
    if (SPLIT.includes(S.active.split(':')[0])) { refreshDocMain(); if (sideOf(S.active) === 'review') refreshSide() } else renderContent(false)
    renderSide(); renderTop()
  }
  function proposalModal(id) {
    const pr = proposal(id); if (!pr) return toast('这个修改已经处理过了')
    if (pr.doc) return openChg(id)
    const p = proj(pr.project)
    let body = `<div class="eyebrow">${p.emoji} ${esc(p.name)} · 来自${esc(pr.from)}</div>`
    if (pr.kind === 'todos') body += `<div style="margin-top:12px">${pr.items.map((t) => `<div class="cand">${ic('list')}<span class="body">${esc(t.text)}<small>${esc(t.owner)} · ${esc(t.due)}</small></span></div>`).join('')}</div>`
    else body += `<div style="margin-top:12px">${pr.items.map((e) => `<div class="ev ${e.kind}"><p>${esc(e.text)}</p><small>${tag(e.kind === 'fact' ? '已确认' : '待确认', e.kind === 'fact' ? 'good' : 'infer')} 写入项目记忆 · 约束与假设 · 出处：Nimbus Desk 更新日志</small></div>`).join('')}</div>`
    modal({ title: pr.kind === 'todos' ? '确认待办入库' : '确认写入项目记忆', cls: 'wide', icon: `<span class="pic">${ic('diff')}</span>`, body,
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
    const opt = (act, icon, t, d) => `<button class="opt" data-act="${act}"><span class="k">${ic(icon)}</span><span class="body"><b>${t}</b><p>${d}</p></span></button>`
    modal({ title: '新建项目', cls: 'narrow', icon: `<span class="pic">${ic('folder')}</span>`,
      body: `${opt('np-takeover', 'download', '接手一个项目', '别人做了一半的项目：把文件夹、飞书文档、妙记、群消息、聊天截图一次导进来，生成接手简报和项目记忆初稿。')}${opt('np-pack', 'upload', '从交接包导入', '同事导出的交接包：项目记忆、定稿文档和资料原样带进来，前任确认过的条目标为「前任已确认」。')}${opt('np-blank', 'plus', '从零开始', '一个新想法：先建空项目，接手简报就是项目起点。')}`,
      foot: '<button class="btn" data-act="close">取消</button>' })
  }
  function blankProjectModal() {
    modal({ title: '从零开始', cls: 'narrow', icon: `<span class="pic">${ic('folder')}</span>`,
      body: `<label class="field">项目名<input id="npName" data-autofocus placeholder="例如：AI 销售陪练"></label><label class="field">一句话想法（可选，会作为主线的第一句话）<textarea id="npIdea" placeholder="还没想清楚也没关系，先说一句"></textarea></label><p class="faint" style="font-size:12px">会在 projects/ 下建一个空文件夹和一份空的项目记忆，不预建任何文档。</p>`,
      foot: `<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="new-project-ok">${ic('plus')}创建</button>` })
  }
  async function newProjectOk() {
    const name = $('#npName').value.trim(), idea = $('#npIdea').value.trim()
    if (!name) { $('#npName').focus(); return toast('先给项目起个名字') }
    if (D.projects.some((p) => p.name === name)) return toast('已经有同名项目了')
    const id = 'p' + Date.now()
    D.projects.push({ id, name, emoji: '📁', glyph: name.slice(0, 1), color: '#657edb', stage: 0, stageNote: '刚开始', progress: 0, owner: D.user.name, took: '今天新建', since: '刚刚', health: 'new', healthText: '新想法', goal: idea || '还没写目标，先在主线里聊清楚。', next: { label: '把问题聊清楚', when: '现在' }, last: '刚刚', counts: { docs: 0, evidence: 0, todos: 0 }, facts: [], risks: [], skillState: {}, need: [], next3: [{ text: '写项目起点（接手简报）', why: '从零开始的项目，接手简报就是起点', act: 'stage', arg: id, icon: 'bulb' }], activity: [] })
    D.docs[id] = []; D.stageDocs[id] = Array(6).fill(null); D.ctx[id] = []; D.sources[id] = []; D.changes[id] = []
    D.threads[id] = [{ id: 'main', name: '主线', pinned: true, last: '刚刚', msgs: [] }]; D.recent.unshift(`thread:${id}:main`); S.open[id] = true
    activate(`thread:${id}:main`); toast(`已创建「${name}」· projects/${name}/`)
    if (idea) {
      const th = D.threads[id][0], um = { role: 'user', text: idea }; th.msgs.push(um)
      $('#msgs').innerHTML = msgHTML(um)
      const r = { role: 'ai', skill: 'SK-01', steps: ['读取 你的想法', '应用 Skill · 问题澄清与定义'], html: '<p>好，我们先把问题说清楚，不急着写文档。先确认三件事：</p><ol><li>这件事<b>谁</b>在做、在<b>什么场景</b>下最痛？</li><li>他们现在怎么解决？哪一步最费时间？</li><li>你说的是一个<b>问题</b>，还是已经想好的<b>方案</b>？</li></ol><p>聊得差不多了，说「起草接手简报」，我把它开在旁边，我们边聊边写；你确认的结论会进这个项目的记忆。</p>' }
      th.msgs.push(r); await streamInto(r)
    }
  }
  function newDocModal(pid) {
    modal({ title: '新建文档', cls: 'narrow', icon: `<span class="pic">${ic('doc')}</span>`,
      body: `<label class="field">放进<select id="ndProject">${PJ().map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${p.emoji} ${esc(p.name)}</option>`).join('')}</select></label><label class="field">文件名<input id="ndName" data-autofocus value="未命名.md"></label><label class="field">起点<select><option>空白</option><option>PRD 骨架（审查清单结构）</option><option>竞品分析骨架</option><option>访谈提纲骨架</option></select></label><p class="faint" style="font-size:12px">文档会和对话并排打开；{{AI}} 写的内容以修订显示，你接受后才写入。</p>`,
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
    modal({ title: '存为资料', cls: 'narrow', icon: `<span class="pic">${ic('flag')}</span>`,
      body: `<label class="field">项目<select id="rsProject">${PJ().map((p) => `<option value="${p.id}" ${p.id === r.project ? 'selected' : ''}>${p.emoji} ${esc(p.name)}</option>`).join('')}</select></label><label class="field">提出的条目（待确认，你确认后才算事实）<textarea id="rsText">${esc(r.title)}</textarea></label><input type="hidden" id="rsKind" value="infer"><p class="faint" style="font-size:12px">资料记为「${esc(r.who)} · ${esc(r.src)}」，条目的出处指向它。</p>`,
      foot: `<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="radar-save-ok" data-id="${r.id}">${ic('check')}确认入库</button>` })
  }
  function radarSaveOk(id) {
    const r = radarItem(id), pid = $('#rsProject').value
    const sid = 'sr' + Date.now()
    ;(D.sources[pid] = D.sources[pid] || []).unshift({ id: sid, kind: 'web', title: `${r.who} · ${r.src}`, meta: '公开网页 · ' + r.time, quote: r.summary, at: r.time, refs: 1 })
    ctxOf(pid).unshift({ id: 'rc' + Date.now(), sec: '约束与假设', st: 'infer', text: $('#rsText').value.trim() || r.title, src: `${r.who} · ${r.src}`, sid, fresh: true })
    closeLayer(); toast(`已存为「${proj(pid).name}」的资料，并提出 1 条待确认的记忆`)
  }

  // ---------- 出处、冲突、上下文清单、交接包 ----------
  function afterCtx() { if (SPLIT.includes(S.active.split(':')[0])) refreshDocMain(); else renderContent(false); renderSide(); renderTop() }
  function srcFind(sid, pid) {
    if (!sid) return null
    if (pid && (D.sources[pid] || []).some((x) => x.id === sid)) return { x: D.sources[pid].find((y) => y.id === sid), pid }
    for (const k in D.sources) { const x = D.sources[k].find((y) => y.id === sid); if (x) return { x, pid: k } }
    return null
  }
  function srcModal(sid, pid, label) {
    const f = srcFind(sid, pid)
    if (!f) return toast(`出处：${label || '对话或手写'}（原型里没有这份资料的原文）`)
    const { x } = f, users = ctxOf(f.pid).filter((c) => c.sid === sid || (c.vs && c.vs.sid === sid))
    modal({ title: x.title, cls: 'wide', icon: `<span class="pic">${ic(SRC_IC[x.kind] || 'doc')}</span>`,
      body: `<div class="eyebrow">${esc(KN[x.kind] || '')} · ${esc(x.meta)}</div><div class="srcq"><small>${esc(x.at || '')}</small><blockquote><mark>${esc(x.quote)}</mark></blockquote><p class="faint">原型只展示被引用的片段；真实版本打开原文并定位到这一处。</p></div><h5 class="h5">引用这份资料的项目记忆 · ${users.length}</h5>${users.map((c) => itemRow(f.pid, c)).join('') || '<div class="faint pad">还没有条目引用它</div>'}`,
      foot: `<span class="hint">${ic('lock')}资料只读，不会被修改</span><button class="btn" data-act="toast" data-msg="原型：打开原文${x.kind === 'chat' ? '（飞书消息链接）' : ''}">${ic('ext')}打开原文</button><button class="btn primary" data-act="close">好的</button>` })
  }
  function conflictModal(pid) {
    const hit = conflictsOf(pid)[0]; if (!hit) return toast('没有待处理的冲突')
    const { c, p } = hit
    modal({ title: '处理冲突', cls: 'wide', icon: `<span class="pic warn">${ic('alert')}</span>`,
      body: `<div class="eyebrow">${p.emoji} ${esc(p.name)} · ${esc(c.sec)}</div><p style="margin:6px 0 12px">新资料和一条已确认的条目说法不一致。原条目没有被覆盖，两种说法和各自的出处都在这里，由你来定。</p>
        <div class="vsgrid"><div class="vscol"><small>原条目 · 已确认</small><b>${esc(c.text)}</b>${srcChip(p.id, c)}</div><div class="vscol new"><small>新说法 · 待确认</small><b>${esc(c.vs.text)}</b>${srcChip(p.id, c.vs)}</div></div>
        <label class="field">处理说明（会记进变化日志）<textarea id="cfNote">${p.id === 'cs' ? '已和王磊确认：接口改造排到 12/05，灰度顺延到 12/05。' : ''}</textarea></label>`,
      foot: `<button class="btn ghost" data-act="toast" data-msg="原型：手动合并两种说法">手动合并</button><span class="sp"></span><button class="btn" data-act="cf-keep" data-id="${p.id}">保留原条目</button><button class="btn primary" data-act="cf-replace" data-id="${p.id}">${ic('check')}用新说法替换</button>` })
  }
  function resolveConflict(pid, replace) {
    const hit = conflictsOf(pid)[0]; if (!hit) return
    const { c } = hit, vs = c.vs, note = ($('#cfNote') && $('#cfNote').value.trim()) || ''
    if (replace) { c.st = 'stale'; c.src += ' · 已被替换'; delete c.vs; ctxOf(pid).splice(ctxOf(pid).indexOf(c), 0, { id: c.id + 'n', sec: c.sec, st: 'ok', text: vs.text, src: vs.src + (note ? ' · ' + note : ''), sid: vs.sid, fresh: true }) }
    else { c.st = 'ok'; delete c.vs }
    D.changes[pid] = (D.changes[pid] || []).filter((x) => x.op !== '!')
    D.changes[pid].unshift({ op: '~', sec: c.sec, text: replace ? `改为「${vs.text}」` : `保留「${c.text}」`, src: '你处理冲突 · 刚刚' })
    closeLayer(); toast(replace ? '已替换：原条目标为已过时，留着可查' : '已保留原条目；新说法记为已处理'); afterCtx()
  }
  function receiptModal(stepText) {
    const named = PJ().find((x) => (stepText || '').includes(x.name))
    const [k, a] = S.active.split(':'), raw = named ? named.id : k === 'thread' || k === 'project' ? a : k === 'doc' || k === 'minutes' ? splitPid(S.active) : S.ctx !== 'all' ? S.ctx : ''
    const p = raw && proj(raw) && !proj(raw).hidden ? proj(raw) : null
    const li = (arr) => arr.map((x) => `<li>${x}</li>`).join('')
    const row = (c) => `${esc(c.text)} <span class="faint">· ${esc(c.src)}</span>`
    let projHTML = `<div class="rc"><h5>${ic('brain')}项目记忆</h5><p class="faint">这个对话没有固定项目；提到哪个项目就读哪个项目的。</p></div>`
    if (p) {
      const n = ctxN(p.id), ok = live(p.id).filter((c) => c.st === 'ok'), inf = live(p.id).filter((c) => c.st === 'infer'), finals = (D.docs[p.id] || []).filter(isFinal)
      projHTML = `<div class="rc"><h5>${ic('brain')}${esc(p.name)} · 已确认 ${n.ok}</h5><ul>${li(ok.slice(0, 5).map(row))}${ok.length > 5 ? `<li class="faint">还有 ${ok.length - 5} 条</li>` : ''}</ul></div>
        <div class="rc"><h5>${ic('bulb')}待确认 ${n.infer} · 回答里用到时会标明「待确认」</h5><ul>${li(inf.slice(0, 3).map(row))}</ul></div>
        <div class="rc"><h5>${ic('doc')}定稿文档 · ${finals.length}</h5><ul>${li(finals.map((d) => `${esc(plain(d.name))} <span class="faint">${esc(d.ver || '')}</span>`))}</ul></div>
        <div class="rc"><h5>${ic('folder')}资料 · ${(D.sources[p.id] || []).length} 份，按需检索</h5><p class="faint">不整份带上；需要原文时按出处读取对应片段。</p></div>`
    }
    modal({ title: '这次带上的上下文', cls: 'wide', icon: `<span class="pic mem">${ic('brain')}</span>`,
      body: `<p class="faint" style="margin-bottom:10px">对话、文档旁的对话和 Skill 都按同一套规则组装上下文：关于我 → 团队 → 项目记忆 → 定稿文档 → 按需检索资料。这一轮带上的内容记进了会话日志，之后可以回看。</p>
        <div class="rcgrid"><div class="rc"><h5>${ic('user')}关于我 · ${D.mem.me.length}</h5><ul>${li(D.mem.me.slice(0, 3).map((m) => esc(m.text)))}</ul></div><div class="rc"><h5>${ic('users')}团队 · ${D.mem.team.length}</h5><ul>${li(D.mem.team.filter((m) => m.kind !== '同事').slice(0, 3).map((m) => esc(m.text)))}</ul></div>${projHTML}</div>`,
      foot: `<span class="hint">上下文预算约 8,000 字；超过时按分区摘要</span><button class="btn" data-act="mem-open" data-v="${p ? p.id : 'me'}">${ic('brain')}打开记忆</button><button class="btn primary" data-act="close">好的</button>` })
  }
  function handoverModal(pid) {
    const p = proj(pid) && !proj(pid).hidden ? proj(pid) : proj('cs')
    if (!S.ho || S.ho.pid !== p.id) S.ho = { pid: p.id, on: D.handover.map((h) => h[2]) }
    const rows = D.handover.map(([t, d, , i, locked], j) => `<button class="ho-row ${locked ? 'locked' : ''}" data-act="${locked ? 'noop' : 'ho-toggle'}" data-i="${j}"><span class="check ${S.ho.on[j] ? 'on' : ''}"></span><span class="pic sm">${ic(i)}</span><span class="body"><b>${t}</b><small>${d}</small></span>${locked ? tag('不可选') : ''}</button>`).join('')
    const asks = live(p.id).filter((c) => c.sec === '待澄清'), people = live(p.id).filter((c) => c.sec === '人' && c.st === 'ok')
    modal({ title: '导出交接包', cls: 'wide', icon: `<span class="pic">${ic('upload')}</span>`,
      body: `<div class="eyebrow">${p.emoji} ${esc(p.name)} · Skill · 交接包</div><p style="margin:6px 0 12px">下一个 PM 选「从交接包导入」，项目从「接手」开始，交接简报已经生成；你确认过的条目标为「前任已确认（${esc(D.user.name)}）」，未答的待澄清原样带过去。</p><div class="ho-list">${rows}</div>
        <div class="ho-prev"><h5>交接简报预览</h5><p><b>现状</b>：${esc(p.goal)}</p><p><b>未决</b>：${asks.map((c) => esc(c.text.replace(/[？?]$/, ''))).join('；') || '无'}</p><p><b>关键人</b>：${people.map((c) => esc(c.text.split('：')[0])).join('、') || '—'}</p><p><b>第一周建议</b>：先读这份简报和「决策」分区，再按待澄清约人。</p></div>`,
      foot: `<span class="hint">${ic('lock')}只导出到你选的位置，不会替你发送</span><button class="btn" data-act="close">取消</button><button class="btn primary" data-act="ho-ok">${ic('upload')}导出</button>` })
  }
  function askText(c) { return `${c.ask ? c.ask.replace(/（.*）/, '') + '，' : ''}想跟你确认一件事：${c.text.replace(/[？?]$/, '')}？${c.block ? `这件事${c.block.replace('阻塞', '卡着')}，` : ''}方便的话今天给我个答复，我更新到项目里。—— ${D.user.name}` }
  function askQModal(id, pid) {
    const c = ctxOf(pid).find((x) => x.id === id); if (!c) return
    modal({ title: '生成问题', cls: 'narrow', icon: `<span class="pic warn">${ic('help')}</span>`, body: `<div class="eyebrow">问 ${esc(c.ask || '相关的人')} · 出处 ${esc(c.src)}</div><label class="field">可以直接复制发出去（不会替你发送）<textarea id="askText">${esc(askText(c))}</textarea></label><p class="faint" style="font-size:12px">对方回答后，把回复贴进项目对话，或导入会议妙记，这条待澄清会更新。</p>`,
      foot: `<button class="btn" data-act="close">取消</button><button class="btn primary" data-act="ask-copy">${ic('copy')}复制</button>` })
  }
  function copyText(text, msg) { const done = () => toast(msg); try { navigator.clipboard.writeText(text).then(done, done) } catch (error) { done() } }

  // ---------- 接手一个项目 ----------
  function pTakeover() {
    const T = D.takeover, st = S.tk
    if (!st.sel) st.sel = Object.fromEntries(T.sources.map((x) => [x.id, x.on]))
    if (!st.ok) st.ok = {}
    const steps = [['pick', '选资料'], ['reading', '读取'], ['brief', '接手简报与确认']], cur = steps.findIndex((x) => x[0] === st.step)
    const head = `<div class="page-h"><div><div class="eyebrow">Skill · 接手梳理 · /handover-intake</div><h1>接手一个项目</h1><p>把散落的资料一次导进来：本地文件、聊天记录和截图、飞书文档、妙记、日历和群消息（飞书全部只读）。读完给你一页纸接手简报、项目记忆初稿和「该问谁、问什么」。</p></div></div><div class="tk-steps">${steps.map(([, l], i) => `<span class="${i < cur ? 'done' : i === cur ? 'on' : ''}"><i>${i < cur ? ic('check', 11) : i + 1}</i>${l}</span>`).join('<b></b>')}</div>`
    const chosen = T.sources.filter((x) => st.sel[x.id])
    if (st.step === 'pick') return `<div class="page tk">${head}
      <div class="tk-form"><label class="field">项目名<input id="tkName" value="${esc(T.name)}"></label><label class="field">前任 PM（可选）<input value="${esc(T.from)}"><small class="faint">${esc(T.fromNote)}</small></label></div>
      <div class="ilist tk-src">${T.sources.map((x) => `<button class="irow" data-act="tk-toggle" data-id="${x.id}"><span class="check ${st.sel[x.id] ? 'on' : ''}"></span><span class="pic">${ic(x.icon)}</span><span class="body"><span class="t1">${esc(x.title)}</span><span class="t2">${esc(x.meta)}</span></span>${x.bind ? tag('绑定群聊要确认', 'warn') : tag('只读')}</button>`).join('')}</div>
      <div class="tk-add">${[['folder', '拖入文件或文件夹'], ['chat', '粘贴聊天记录或截图'], ['link', '贴飞书链接'], ['mic', '按时间选妙记'], ['users', '绑定飞书群'], ['calendar', '匹配日历'], ['upload', '导入交接包']].map(([i, l]) => `<button class="chip" data-act="toast" data-msg="原型：${l}">${ic(i)}${l}</button>`).join('')}</div>
      <div class="tk-bar"><span>${ic('target', 14)}已选 <b>${chosen.length}</b> 个来源 · ${esc(T.estimate)}</span><span class="sp"></span><button class="btn primary" data-act="tk-start">${ic('play')}开始读取</button></div></div>`
    if (st.step === 'reading') return `<div class="page tk">${head}<div class="ilist tk-src">${chosen.map((x) => `<div class="irow" data-read="${x.id}"><span class="pic">${ic(x.icon)}</span><span class="body"><span class="t1">${esc(x.title)}</span><span class="t2 rd">${st.read[x.id] ? '已读完' : '等待中'}</span><span class="bar"><i style="--v:${st.read[x.id] ? 100 : 0}%"></i></span></span></div>`).join('')}</div><p class="faint pad">读完的资料复制到项目的 资料/ 里；飞书来源保存原链接和抓取时间；每条信息都记下出处位置。</p></div>`
    const bySec = GROUPS.map(([g, secs]) => [g, T.draft.filter((d) => secs.includes(d.sec))]).filter(([, l]) => l.length), okN = bySec.filter(([sec]) => st.ok[sec]).length
    const li = (x) => `<li>${esc(x)}</li>`
    return `<div class="page tk">${head}
      <section class="card tk-brief"><div class="card-h">${ic('doc')}<h3>接手简报 · ${esc(T.name)}</h3><span class="faint">${chosen.length} 个来源 · 约 58 万字</span><span class="sp"></span>${tag('一页纸')}</div><div class="card-b"><dl class="bf">${T.brief.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}<div><dt>已经定下的</dt><dd><ul>${T.decisions.map(li).join('')}</ul></dd></div><div><dt>风险</dt><dd><ul>${T.risks.map(li).join('')}</ul></dd></div><div><dt>说法矛盾</dt><dd>${T.conflicts.map(([t, x, y]) => `<div class="vs">${ic('alert', 11)}<b>${esc(t)}</b>：${esc(x)}；${esc(y)}</div>`).join('')}</dd></div></dl></div></section>
      <div class="sec2-h">${ic('brain', 14)}<span>项目记忆初稿</span><span class="faint">全部是待确认；一组一组看，对的点「确认这一组」</span></div>
      <div class="cboard">${bySec.map(([sec, list]) => `<div class="csec open"><div class="csec-h static"><b>${sec}</b><span class="n">${list.length}</span>${st.ok[sec] ? tag('已确认', 'good') : tag('待确认', 'infer')}<span class="sp"></span>${st.ok[sec] ? '' : `<button class="btn sm" data-act="tk-sec-ok" data-v="${sec}">${ic('check')}确认这一组</button>`}</div><div class="csec-b">${list.map((d) => `<div class="citem"><span class="cdot ${st.ok[sec] ? 'ok' : 'infer'}"></span><span class="body"><span class="t1">${esc(d.text)}</span><span class="t2"><span class="srcchip">${ic('link', 11)}${esc(d.src)}</span></span></span></div>`).join('')}</div></div>`).join('')}</div>
      <div class="sec2-h">${ic('help', 14)}<span>待澄清 · 该问谁、问什么</span><span class="faint">按人整理好，复制后自己发；不替你发</span></div>
      <div class="tk-q">${T.questions.map((q, i) => `<section class="card"><div class="card-h">${ic('user')}<h3>${esc(q.who)}</h3><span class="sp"></span><button class="btn sm" data-act="tk-copy" data-i="${i}">${ic('copy')}复制这段话</button></div><div class="card-b"><ol>${q.items.map(([t, b]) => `<li>${esc(t)}${b ? ' ' + tag('阻塞', 'bad') : ''}</li>`).join('')}</ol></div></section>`).join('')}</div>
      <div class="tk-bar"><span>${ic('brain', 14)}已确认 <b>${okN}</b> / ${bySec.length} 组；没确认的条目以「待确认」进项目记忆</span><span class="sp"></span><button class="btn ghost" data-act="tk-reset">重新选资料</button><button class="btn primary" data-act="tk-done">${ic('check')}完成接手，建项目</button></div></div>`
  }
  async function tkRun() {
    const list = D.takeover.sources.filter((x) => S.tk.sel[x.id])
    S.tk.step = 'reading'; S.tk.read = {}; renderContent(false)
    for (const x of list) {
      const row = $(`[data-read="${x.id}"]`); if (!row || S.active !== 'takeover') return
      const bar = row.querySelector('.bar i'), t = row.querySelector('.rd')
      t.textContent = '正在读取……'; bar.style.transition = `width ${S.reduced ? 0.05 : 0.7}s linear`; requestAnimationFrame(() => bar.style.setProperty('--v', '100%'))
      await wait(760)
      S.tk.read[x.id] = true; t.textContent = x.id === 'k1' ? '已读 16 份 · 跳过 2 份（.sketch 格式不支持）' : x.id === 'k4' ? '已读 · 存下 214 条与项目相关的摘录' : x.id === 'k6' ? '已读 · 本机文字识别 4 张' : '已读完'
    }
    await wait(500)
    if (S.active !== 'takeover') return
    S.tk.step = 'brief'; renderContent(true); toast(`接手简报好了：${D.takeover.draft.length} 条待确认的记忆、2 处矛盾、6 个要问的问题`)
  }
  function tkDone() {
    const T = D.takeover, id = 'tk'
    if (!proj(id)) {
      const ok = S.tk.ok || {}
      D.projects.push({ id, name: T.name, emoji: '🗂️', glyph: '派', color: '#507965', stage: 0, stageNote: '接手中', progress: 8, owner: D.user.name, took: `今天从${T.from}接手`, since: '刚刚', health: 'new', healthText: '接手中', goal: T.brief[0][1], next: { label: '问孟楠灰度比例', when: '本周' }, last: '刚刚', counts: {}, facts: [], risks: [], skillState: {}, need: [], next3: [{ text: '问孟楠：灰度先 5% 还是 10%', why: 'PRD 和群消息说法不一致，阻塞灰度方案', act: 'ctx-sec-go', arg: 'tk', icon: 'help' }], activity: [] })
      D.ctx[id] = [
        ...T.draft.map((d, i) => ({ id: 'tkc' + i, sec: d.sec, st: ok[groupOf(d.sec)] ? 'ok' : 'infer', text: d.text, src: d.src })),
        ...T.questions.flatMap((q, i) => q.items.map(([t, b], j) => ({ id: `tkq${i}${j}`, sec: '待澄清', st: 'ok', text: t, ask: q.who.replace(/（.*）/, ''), block: b ? '阻塞' : '', src: '接手梳理 · 刚刚' }))),
        { id: 'tkx1', sec: '目标与范围', st: 'conflict', text: '灰度比例 10%', src: 'PRD v1.3', vs: { text: '先灰度 5%', src: '群消息 · 09/30 孟楠' } },
      ]
      D.docs[id] = [{ id: 'tk-brief', name: '接手简报.md', type: 'md', status: '已定稿', tone: 'good', updated: '刚刚', skill: 'SK-H1', ver: 'v1.0', preview: T.brief[2][1] }]
      D.docBodies['tk-brief'] = `<h1>接手简报 · ${esc(T.name)}</h1><p class="meta">已定稿 v1.0 · 由「接手梳理」生成，${esc(D.user.name)}确认</p>${T.brief.map(([k, v]) => `<h2>${k}</h2><p>${esc(v)}</p>`).join('')}<h2>已经定下的</h2><ul>${T.decisions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><h2>风险</h2><ul>${T.risks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
      D.stageDocs[id] = ['tk-brief', null, null, null, null, null]
      D.sources[id] = T.sources.filter((x) => S.tk.sel[x.id]).map((x) => ({ id: 't' + x.id, kind: x.icon === 'users' ? 'chat' : x.icon === 'mic' ? 'minutes' : x.icon === 'chat' ? 'image' : x.icon === 'folder' ? 'file' : 'doc', title: x.title, meta: x.meta, quote: '（原型示例：这份资料的片段）', refs: 2 }))
      D.changes[id] = [{ op: '+', sec: '概览', text: `接手：${T.draft.length} 条项目记忆、6 个待澄清`, src: 'Skill · 接手梳理 · 刚刚' }, { op: '!', sec: '目标与范围', text: '灰度比例两种说法：10% vs 5%', src: 'PRD v1.3 / 群消息 09/30', act: 'conflict' }]
      D.threads[id] = [{ id: 'main', name: '主线', pinned: true, last: '刚刚', msgs: [] }]
      D.recent.unshift(`thread:${id}:main`)
    }
    S.tk = { step: 'pick', read: {} }
    S.tabs = S.tabs.filter((k) => k !== 'takeover')
    openProject(id); toast(`已建好「${T.name}」：项目记忆、接手简报和待澄清都在里面`)
  }

  // ---------- 命令面板 ----------
  let palItems = []
  function buildPalette() {
    const items = []
    ;['home', 'inbox', 'projects', 'takeover', 'memory', 'skills', 'meetings', 'weekly', 'radar', 'settings', 'journey'].forEach((k) => items.push({ g: '打开', l: FIXED[k].title, i: FIXED[k].ic, hint: '', run: () => activate(k) }))
    items.push({ g: '操作', l: '新对话', i: 'edit', hint: '⌘N', run: () => goHome() })
    items.push({ g: '操作', l: '新建或接手项目', i: 'plus', hint: '', run: newProjectModal })
    items.push({ g: '操作', l: '切换名字候选', i: 'spark', hint: brand().name, run: () => { closeLayer(); setTimeout(() => ACT['brand-menu']($('.namec')), 30) } })
    PJ().forEach((p) => items.push({ g: '项目', l: p.emoji + ' ' + p.name, i: 'folder', hint: D.stages[p.stage].name, at: true, run: () => openProject(p.id) }))
    PJ().forEach((p) => (D.docs[p.id] || []).forEach((d) => items.push({ g: '文档', l: d.name, i: d.type === 'html' ? 'code' : 'doc', hint: p.name, at: true, s: (d.preview || '') + ' ' + textOf(docSrc(d.id) || ''), run: () => openDoc(d.id) })))
    D.decisions.forEach((d) => items.push({ g: '决策', l: d.q, i: 'scale', hint: d.status === 'pending' ? '待拍板' : d.chosen, run: () => d.status === 'pending' ? decideModal(d.id) : activate(`pv:${d.project}:decisions`) }))
    D.recent.filter((k) => tabInfo(k)).forEach((k) => items.push({ g: '对话', l: tabInfo(k).title, i: 'chat', hint: '', run: () => activate(k) }))
    D.skills.forEach((k) => items.push({ g: 'Skill', l: k.name, i: 'layers', hint: k.built ? `${k.cmd} · ${SRC[k.src]}` : '待补', slash: true, run: () => methodModal(k.id) }))
    PJ().forEach((p) => (D.sources[p.id] || []).forEach((x) => items.push({ g: '资料', l: x.title, i: SRC_IC[x.kind] || 'doc', hint: p.name, at: true, s: x.quote, run: () => srcModal(x.id, p.id) })))
    D.meetings.forEach((m) => items.push({ g: '会议', l: m.title, i: 'calendar', hint: `${m.day} ${m.time}`, run: () => { if (m.minutes && m.status === 'minuted') activate('minutes:' + m.id); else { S.meeting = m.id; activate('meetings') } } }))
    const goMem = (tab, id) => { S.memTab = tab; S.memFocus = id; if (S.active === 'memory') renderContent(false); else activate('memory') }
    D.mem.me.forEach((m) => items.push({ g: '记忆', l: m.text, i: 'brain', hint: '关于我', run: () => goMem('me', m.id) }))
    D.mem.team.forEach((m) => items.push({ g: '记忆', l: m.text, i: 'users', hint: '团队', run: () => goMem('team', m.id) }))
    PJ().forEach((p) => live(p.id).forEach((c) => items.push({ g: '记忆', l: c.text, i: 'brain', hint: `${p.name} · ${c.sec} · ${ST[c.st][0]}`, s: c.src, run: () => { S.secOpen[groupOf(c.sec)] = true; S.ctxFilter = 'all'; goMem(p.id, c.id) } })))
    D.mem.pending.forEach((q) => items.push({ g: '记忆', l: q.text, i: 'brain', hint: '待确认', run: () => goMem(q.project || 'me', q.id) }))
    return items
  }
  function openPalette(q = '') {
    $('#layer').innerHTML = `<div class="overlay atop" data-overlay><div class="palette" role="dialog" aria-label="命令面板"><div class="pal-in">${ic('search')}<input id="palIn" placeholder="搜索项目、记忆、资料、文档、对话、Skill……  / Skill  @ 项目、文档与资料" autocomplete="off" value="${esc(q)}"><span class="kbd">Esc</span></div><div class="pal-list" id="palList"></div><div class="pal-f"><span><span class="kbd">↑↓</span>选择</span><span><span class="kbd">↵</span>打开</span><span><span class="kbd">/</span>Skill</span><span><span class="kbd">@</span>项目、文档与资料</span></div></div></div>`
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
    $('#palList').innerHTML = html || `<div class="empty">没有找到「${esc(rawq)}」<button class="btn sm" data-act="ask" data-q="${esc(rawq)}">${ic('spark')}问 {{AI}}</button></div>`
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
    reload: () => { renderContent(true); toast('已重新读取项目资料与飞书（只读）') },
    sync: () => toast('飞书文档、妙记、日历、群消息只读同步于 11:38；不写入飞书'),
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
    cplus: (el) => menu(el, `<div class="mh">添加资料 · 原件存进项目的 资料/</div>${mi('toast', 'folder', '文件或文件夹', 'Word、PDF、Excel、PPT、图片', false, 'data-msg="原型：选择文件"')}${mi('toast', 'chat', '粘贴聊天记录或截图', '截图在本机识别文字', false, 'data-msg="原型：粘贴聊天记录"')}${mi('toast', 'link', '飞书文档或妙记链接', '只读，保存快照和原链接', false, 'data-msg="原型：贴飞书链接"')}${mi('toast', 'mic', '会议录音', '转成纪要草稿', false, 'data-msg="原型：上传录音"')}${mi('toast', 'eye', '当前分页', '把正在看的内容带进对话', false, 'data-msg="已引用当前分页"')}`),
    'mode-menu': (el) => menu(el, `<div class="mh">写入方式</div>${mi('confirm', 'shield', '写入前确认', '{{AI}} 写修订，你接受后才写入', S.confirm !== 'ro', 'data-v="confirm"')}${mi('confirm', 'eye', '只读，不写入', '只给建议，不写修订', S.confirm === 'ro', 'data-v="ro"')}<div class="msep"></div><div class="mh">没有「跳过确认」：你的规则是写入需确认</div>`),
    'ctx-menu': (el) => menu(el, `<div class="mh">对话可以读取</div>${mi('ctx', 'folder', '全部项目', '', S.ctx === 'all', 'data-v="all"')}${PJ().map((p) => mi('ctx', 'folder', p.emoji + ' ' + esc(p.name), '', S.ctx === p.id, `data-v="${p.id}"`)).join('')}`),
    'model-menu': (el) => menu(el, `<div class="mh">${D.model} · 沿用现有模型设置</div>${['High', 'Medium', 'Low'].map((x) => mi('effort', 'zap', '推理强度 ' + x, '', S.effort === x, `data-v="${x}"`)).join('')}`),
    'mem-menu': (el) => {
      const pid = el.dataset.pid && proj(el.dataset.pid) && !proj(el.dataset.pid).hidden ? el.dataset.pid : '', n = pid ? ctxN(pid) : null, finals = (pid ? D.docs[pid] || [] : PJ().flatMap((p) => D.docs[p.id] || [])).filter(isFinal)
      menu(el, `<div class="mh">这次对话会带上 · 和 Skill 用同一套规则</div>${mi('mem-open', 'user', '关于我', `${D.mem.me.length} 条偏好与规则`, false, 'data-v="me"')}${mi('mem-open', 'users', '团队 · ' + esc(D.user.team), `${D.mem.team.length} 条同事、规范、术语`, false, 'data-v="team"')}${pid ? mi('mem-open', 'brain', esc(proj(pid).name) + ' · 项目记忆', `已确认 ${n.ok} · 待确认 ${n.infer + n.conflict}（标明后带上）`, false, `data-v="${pid}"`) : mi('noop', 'brain', '项目记忆', '提到哪个项目就读哪个项目的', false)}${mi('noop', 'doc', '定稿文档', `${finals.length} 篇 · ${finals.slice(0, 2).map((d) => esc(plain(d.name))).join('、')}${finals.length > 2 ? ' 等' : ''}`, false)}${mi('noop', 'folder', '资料', '按需检索，不整份带上', false)}<div class="msep"></div>${mi('nomem', 'eye', '这次不带上下文', S.memOff ? '设置里已关闭' : '只对当前这个对话生效', noMem())}`)
    },
    'mem-open': (el) => { S.memTab = el.dataset.v; activate('memory') },
    nomem: () => { if (S.memOff) { closeLayer(); return toast('设置里关闭了上下文，先在设置里打开') } S.noMemFor = S.noMemFor === S.active ? null : S.active; closeLayer(); refreshBars(); toast(noMem() ? '这个对话不带上下文：只用你在这里说的内容' : '已带上上下文') },
    'mem-default': () => { S.memOff = !S.memOff; save(); renderContent(false); toast(S.memOff ? '对话默认不带上下文' : '对话默认带上上下文') },
    'me-menu': (el) => menu(el, `<div class="mh">${esc(D.user.name)} · ${esc(D.user.team)}</div>${mi('open', 'settings', '设置', '', false, 'data-k="settings"')}${mi('open', 'brain', '记忆', '关于我、团队、项目', false, 'data-k="memory"')}${mi('open', 'layers', 'Skill', '', false, 'data-k="skills"')}${mi('new-project', 'upload', '导入交接包', '', false)}${mi('open', 'map', '使用旅程', '原型说明', false, 'data-k="journey"')}<div class="msep"></div>${mi('reduced', 'eye', '减少动态', '', S.reduced)}`),
    confirm: (el) => { S.confirm = el.dataset.v; save(); closeLayer(); if (S.active === 'settings') renderContent(false); else refreshBars(); toast(S.confirm === 'ro' ? '已切换为只读：{{AI}} 不会写修订' : '写入前确认') },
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
    reduced: () => { S.reduced = !S.reduced; document.documentElement.dataset.reduced = String(S.reduced); save(); closeLayer(); if (S.active === 'settings') renderContent(false); toast(S.reduced ? '已减少动态' : '已恢复动态') },
    sendmode: (el) => { S.sendMode = el.dataset.v; save(); renderContent(false) },
    // 记忆
    'mem-project': (el) => { S.memTab = el.dataset.id; if (S.active === 'memory') { renderContent(false); renderSide() } else activate('memory') },
    'mem-tab': (el) => { S.memTab = el.dataset.v; renderContent(false); renderSide() },
    'mem-suggest': () => { S.memSuggest = !S.memSuggest; save(); renderContent(false); toast(S.memSuggest ? '会在定稿和入库后提出记忆建议' : '不再主动提出记忆建议') },
    'mem-accept': (el) => {
      const q = D.mem.pending.find((x) => x.id === el.dataset.id); if (!q) return
      D.mem.pending = D.mem.pending.filter((x) => x !== q)
      if (q.project) { ctxOf(q.project).unshift({ id: 'm' + Date.now(), sec: q.sec || '决策', st: 'ok', text: q.text, src: q.src, fresh: true }); S.secOpen[groupOf(q.sec || '决策')] = true }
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
      on.forEach((x, i) => ctxOf(c.project).unshift({ id: 'mm' + Date.now() + i, sec: '决策', st: 'ok', text: x.text, src: c.src, fresh: true }))
      c.state = 'saved'; refreshCard(el.dataset.id); renderSide(); refreshBars(); toast(`已记入「${proj(c.project).name}」的项目记忆 · ${on.length} 条`)
    },
    'mc-skip': (el) => { D.memCards[el.dataset.id].state = 'skipped'; refreshCard(el.dataset.id) },
    toast: (el) => { closeLayer(); toast(el.dataset.msg) },
    // 名字候选
    'brand-menu': (el) => menu(el, `<div class="mh">名字候选 · 产品名和助手名默认相同</div>${D.brands.map((b) => mi('brand', b.id === 'mailuo' ? 'spark' : 'dot', `${esc(b.name)} <span class="faint">${esc(b.en)}${b.id === 'mailuo' ? ' · 推荐' : ''}</span>`, esc(b.line), b.id === S.brand, `data-v="${b.id}"`)).join('')}<div class="msep"></div>${mi('open', 'map', '每个名字的理由', '使用旅程 · 名字候选', false, 'data-k="journey"')}`),
    brand: (el) => { S.brand = el.dataset.v; save(); closeLayer(); render(false); toast(`已换成「${brand().name}」：${brand().line}`) },
    // 项目记忆与上下文
    'ctx-f': (el) => { S.ctxFilter = el.dataset.v || 'pending'; if (S.active.startsWith('project:')) S.secFocus = '__board'; renderContent(false) },
    'ctx-filter': (el) => { S.ctxFilter = 'pending'; S.secFocus = '__board'; if (S.active === 'project:' + el.dataset.id) renderContent(false); else openProject(el.dataset.id) },
    'ctx-sec': (el) => { const v = el.dataset.v; S.secOpen[v] = !S.secOpen[v]; renderContent(false) },
    'ctx-sec-go': (el) => { const pid = el.dataset.id, g = groupOf(D.secs.includes(el.dataset.v) ? el.dataset.v : '待澄清'); S.ctxFilter = 'all'; S.secOpen[g] = true; S.secFocus = g; if (S.active === 'project:' + pid) renderContent(false); else openProject(pid) },
    'ctx-stale': () => { S.showStale = !S.showStale; renderContent(false) },
    'file-tab': (el) => { S.fileTab = el.dataset.v; renderContent(false) },
    more: () => { S.moreOpen = !S.moreOpen; save(); renderSide() },
    'skill-auto': () => { S.skillSrc = 'auto'; if (S.active === 'skills') renderContent(false); else activate('skills') },
    'auto-skill': (el) => { const id = el.dataset.id; S.autoOff[id] = !S.autoOff[id]; el.classList.toggle('on', !S.autoOff[id]); renderSide(); if (S.active === 'skills') renderContent(false); toast(`${skill(id).name}：${S.autoOff[id] ? '已停止自动运行' : `会在「${skill(id).auto}」时自动运行，结果进收件箱`}`) },
    'proj-menu': (el) => { const pid = el.dataset.id; menu(el, `${mi('handover', 'upload', '导出交接包', '交给下一个 PM', false, `data-id="${pid}"`)}${mi('cplus', 'plus', '添加资料', '文件、聊天、飞书', false)}${mi('mem-project', 'brain', '在记忆页查看', '', false, `data-id="${pid}"`)}${mi('new-thread', 'chat', '新对话', '', false, `data-id="${pid}"`)}`) },
    'ctx-ok': (el) => { const c = ctxOf(el.dataset.pid).find((x) => x.id === el.dataset.id); if (!c) return; c.st = 'ok'; c.src += ' · 你确认'; closeLayer(); toast('已确认：' + c.text); afterCtx() },
    'ctx-talk': (el) => { const pid = el.dataset.pid, c = ctxOf(pid).find((x) => x.id === el.dataset.id); closeLayer(); activate(ensureMain(pid)); setTimeout(() => prefill($('#in-thread'), `关于「${c.text}」（${c.sec} · ${ST[c.st][0]}）：`), 30) },
    'ctx-receipt': (el) => receiptModal(el.textContent),
    'ask-q': (el) => askQModal(el.dataset.id, el.dataset.pid),
    'ask-copy': () => { const t = $('#askText'); closeLayer(); copyText(t ? t.value : '', '已复制，自己发给对方即可') },
    src: (el) => srcModal(el.dataset.id || el.dataset.k, el.dataset.pid, el.dataset.q),
    conflict: (el) => conflictModal(el.dataset.id || el.dataset.k),
    'cf-keep': (el) => resolveConflict(el.dataset.id, false),
    'cf-replace': (el) => resolveConflict(el.dataset.id, true),
    handover: (el) => handoverModal(el.dataset.id || el.dataset.k),
    'ho-toggle': (el) => { const j = +el.dataset.i; S.ho.on[j] = !S.ho.on[j]; handoverModal(S.ho.pid) },
    'ho-ok': () => { const p = proj(S.ho.pid); closeLayer(); toast(`已导出 ${p.name.replace(/\s/g, '')}-交接包-1101.zip · ${S.ho.on.filter(Boolean).length} 项内容（原型）`) },
    // 新建与接手
    'np-takeover': () => { closeLayer(); activate('takeover') },
    'np-pack': () => { closeLayer(); toast('原型：选择同事导出的交接包 .zip；导入后从接手简报开始，前任确认过的条目标为「前任已确认」') },
    'np-blank': () => blankProjectModal(),
    'tk-toggle': (el) => { const x = D.takeover.sources.find((y) => y.id === el.dataset.id); S.tk.sel[x.id] = !S.tk.sel[x.id]; if (x.bind && S.tk.sel[x.id]) toast('绑定群聊：只保存与项目相关的摘录，只在你本机，默认不进交接包'); renderContent(false) },
    'tk-start': () => { if (!Object.values(S.tk.sel || {}).some(Boolean)) return toast('先选至少一个来源'); tkRun() },
    'tk-sec-ok': (el) => { S.tk.ok[el.dataset.v] = true; renderContent(false) },
    'tk-copy': (el) => { const q = D.takeover.questions[+el.dataset.i]; copyText(`${q.who.replace(/（.*）/, '')}，我接手了「${D.takeover.name}」，想跟你确认几件事：\n${q.items.map(([t], i) => `${i + 1}. ${t}`).join('\n')}\n—— ${D.user.name}`, `已复制给${q.who.replace(/（.*）/, '')}的问题，自己发给对方即可`) },
    'tk-reset': () => { S.tk = { step: 'pick', read: {} }; renderContent(false) },
    'tk-done': tkDone,
    'skill-src': (el) => { S.skillSrc = el.dataset.v; renderContent(false) },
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
