/* HELM v3 原型示例数据。全部为虚构内容：公司、同事、竞品与资讯均为演示用，不对应真实来源。 */
window.LZX = {
  now: { dateLabel: '10月12日 周一', week: 42, time: '11:40', hour: 11 },
  user: { name: 'LZX' },
  model: 'DeepSeek-V41-Flash',

  stages: [
    { id: 'discover', name: '发现问题' },
    { id: 'validate', name: '验证需求' },
    { id: 'market', name: '理解市场' },
    { id: 'tradeoff', name: '做出取舍' },
    { id: 'design', name: '设计产品' },
    { id: 'ai', name: '验证 AI' },
    { id: 'launch', name: '推动落地' },
    { id: 'iterate', name: '持续迭代' },
  ],

  skills: [
    { id: 'SK-01', stage: 0, name: '问题澄清与定义', q: '谁在什么场景遇到什么问题？提出的是问题还是方案？', out: '问题定义卡', cmd: '/aipm-problem-definition', built: true },
    { id: 'SK-02', stage: 0, name: '用户分群与画像', q: '先关注谁？使用者、买单者与验收者分别是谁？', out: '用户分群、画像与角色关系', cmd: '/aipm-user-segmentation', built: true },
    { id: 'SK-03', stage: 1, name: '用户研究', q: '验证什么？找谁、问什么？回答能支持什么结论？', out: '调研计划、访谈提纲、调研结论', cmd: '/aipm-user-research', built: true },
    { id: 'SK-04', stage: 1, name: '需求整理与管理', q: '如何把反馈和发现变成可追踪的需求？', out: '需求池及状态更新', cmd: '/aipm-requirements-management', built: true },
    { id: 'SK-05', stage: 2, name: 'AI 产品拆解', q: '产品如何完成真实任务？哪些是事实、推断与未知？', out: '产品拆解报告与证据表', cmd: '/aipm-product-teardown', built: true },
    { id: 'SK-06', stage: 2, name: '竞品分析与差异化', q: '为当前决定比较哪些产品？差异化有什么依据？', out: '竞品分析、差异化建议', cmd: '/aipm-competitive-analysis', built: true },
    { id: 'SK-07', stage: 3, name: '需求优先级与版本范围', q: '先做什么？本版验证什么？明确不做什么？', out: '优先级建议、版本范围表', cmd: '/aipm-prioritization-scope', built: true },
    { id: 'SK-08', stage: 3, name: '项目立项论证', q: '值不值得投入？AI 是否适用？风险是否可控？', out: 'HTML 立项报告与决策摘要', cmd: '/aipm-project-initiation', built: true },
    { id: 'SK-09', stage: 4, name: '用户旅程与人机协作', q: '用户怎样完成任务？哪里确认？异常怎样处理？', out: '用户流程、人机分工、确认点', cmd: '/aipm-journey-collaboration', built: true },
    { id: 'SK-10', stage: 4, name: 'AI 能力与任务流程', q: 'AI 收什么、做什么、交什么？', out: 'AI 能力需求、Agent 需求说明', cmd: '', built: false, gap: '待补方法：Agent 任务拆解与工具边界' },
    { id: 'SK-11', stage: 4, name: '原型设计', q: '页面如何承载已确定的流程与状态？', out: '页面结构、原型及交互说明', cmd: '', built: false, gap: '待补资料：原型方法与工具' },
    { id: 'SK-12', stage: 4, name: 'PRD 撰写与审查', q: '方案能否让研发实现、测试验收？', out: 'PRD、缺口与一致性检查', cmd: '/aipm-prd-writing-review', built: true },
    { id: 'SK-13', stage: 5, name: '模型选型', q: '哪个模型适合任务？效果、成本、延迟如何取舍？', out: '选型方案与对比结论', cmd: '', built: false, gap: '待补资料：选型方法与对比维度' },
    { id: 'SK-14', stage: 5, name: '数据与知识库方案', q: '需要哪些数据？来源、质量、权限如何安排？', out: '数据／知识库方案', cmd: '', built: false, gap: '待补资料：数据方案方法' },
    { id: 'SK-15', stage: 5, name: 'AI 效果评测体系', q: '什么算好？如何测？结果能支持什么判断？', out: '评测标准、测试计划、评测报告', cmd: '', built: false, gap: '待补方法：评测口径与判定标准' },
    { id: 'SK-16', stage: 6, name: '交付验收与上线准备', q: '是否达到交付条件？试点或停止的依据？', out: '验收清单、上线建议', cmd: '', built: false, gap: '待补方法：验收与灰度标准' },
    { id: 'SK-17', stage: 7, name: '数据分析与问题诊断', q: '用户卡在哪里？效果变化由什么引起？', out: '数据分析与迭代建议', cmd: '', built: false, gap: '待补资料：数据诊断方法' },
    { id: 'SK-18', stage: 7, name: '产品规划与增长', q: '下一阶段围绕什么目标投入？', out: '阶段规划、路线图', cmd: '', built: false, gap: '待补资料：规划与增长方法' },
  ],

  projects: [
    {
      id: 'cs', name: '智能客服 Agent', emoji: '🎧', glyph: '客', color: '#a78bfa', stage: 4, stageNote: 'PRD v0.3 评审中', progress: 62,
      health: 'risk', healthText: '有风险', goal: '让一线客服把重复咨询交给 AI 先处理：首版只做查询、建议回复与转人工。',
      next: { label: 'PRD 评审会', when: '10/15 周四 14:00' }, last: '12 分钟前',
      counts: { docs: 7, evidence: 9, todos: 5 },
      facts: [
        ['谁', '一线客服（使用）· 客服主管（验收）'],
        ['场景', '工单台处理订单、物流类重复咨询'],
        ['问题', '约 40% 咨询是重复查询，占用大量人力'],
        ['首版目标', '建议回复采纳率与处理时长（基线待补）'],
      ],
      risks: ['评测口径未定义，PRD 无法进入正式评审', '「自动退款」未拍板，影响 §3 与 §4.2', '一线客服访谈仅 3 场，画像证据偏薄'],
      skillState: { 'SK-01': 'done', 'SK-02': 'done', 'SK-03': 'thin', 'SK-04': 'done', 'SK-05': 'done', 'SK-06': 'done', 'SK-07': 'done', 'SK-08': 'done', 'SK-09': 'doing', 'SK-12': 'doing' },
      need: ['SK-15'],
      next3: [
        { text: '拍板「自动退款」', why: '周四评审前必须定，影响 PRD §3 与 §4.2', act: 'decide', arg: 'd1', icon: 'scale' },
        { text: '准备 14:00 评测口径对齐', why: 'PRD §5 阻塞项；AI 已整理 3 个分歧点', act: 'open-doc', arg: 'eval', icon: 'target' },
        { text: '补 2 场一线客服访谈', why: '用户研究证据偏薄：画像只有 3 场访谈支撑', act: 'method', arg: 'SK-03', icon: 'users' },
      ],
      activity: [
        ['11:34', '会后纪要已生成', 'PRD v0.3 预评审 · 待你确认'],
        ['10:58', 'PRD v0.3 已更新', '你确认了 §3 范围修改'],
        ['09:12', '新建文档', '评测口径草案.md'],
        ['昨天', '决策已记录', '首版只接 Web 与 App 内 IM'],
      ],
    },
    {
      id: 'mn', name: '会议纪要助手 2.0', emoji: '📝', glyph: '纪', color: '#38bdf8', stage: 1, stageNote: '用户访谈 3/6', progress: 38,
      health: 'ok', healthText: '正常', goal: '把会后整理纪要、派发待办的时间从 30 分钟降到 5 分钟。',
      next: { label: '用户访谈 #4', when: '今天 16:30' }, last: '1 小时前',
      counts: { docs: 4, evidence: 6, todos: 3 },
      facts: [['谁', '项目经理、销售（待确认）'], ['场景', '会后整理纪要、派发待办'], ['问题', '待办散落、责任人不清'], ['首版目标', '会后 5 分钟内完成派发']],
      risks: ['竞品已上线会后派发待办，差异化需要换角度'],
      skillState: { 'SK-01': 'done', 'SK-02': 'done', 'SK-03': 'doing', 'SK-04': 'doing', 'SK-05': 'done', 'SK-06': 'thin' },
      need: [],
      next3: [
        { text: '完成访谈 #4', why: '今天 16:30，提纲已就绪', act: 'meeting', arg: 'm4', icon: 'users' },
        { text: '决定是否追加销售样本', why: '明天前定，影响访谈排期', act: 'decide', arg: 'd3', icon: 'scale' },
        { text: '更新竞品：EchoNote', why: '对方已上线会后派发待办', act: 'radar', arg: 'r3', icon: 'radar' },
      ],
      activity: [['10:20', '证据入库', '访谈 #3 的 4 条原话'], ['昨天', '新建文档', '访谈提纲-项目经理.md']],
    },
    {
      id: 'kb', name: '企业知识库问答', emoji: '📚', glyph: '知', color: '#34d399', stage: 5, stageNote: '离线评测 89%', progress: 81,
      health: 'ok', healthText: '正常', goal: '员工用自然语言查制度与流程，答案可以追溯到原文。',
      next: { label: '灰度评审', when: '10/16 周五 10:00' }, last: '昨天',
      counts: { docs: 9, evidence: 12, todos: 2 },
      facts: [['谁', '全体员工 · HR 与行政（验收）'], ['场景', '查制度、报销、流程'], ['问题', '制度文档分散，查找耗时'], ['首版目标', '答案可溯源率与准确率']],
      risks: ['灰度范围未定'],
      skillState: { 'SK-01': 'done', 'SK-02': 'done', 'SK-03': 'done', 'SK-04': 'done', 'SK-05': 'done', 'SK-06': 'done', 'SK-07': 'done', 'SK-08': 'done', 'SK-09': 'done', 'SK-12': 'done' },
      need: [],
      next3: [
        { text: '拍板灰度范围', why: '周五灰度评审前定', act: 'decide', arg: 'd2', icon: 'scale' },
        { text: '更新成本测算', why: '新模型降价约 40%', act: 'radar', arg: 'r2', icon: 'trend' },
        { text: '准备灰度评审材料', why: '待办 · 10/16', act: 'tab', arg: 'todos', icon: 'list' },
      ],
      activity: [['昨天', '评测复盘纪要已入库', '离线评测 86% → 89%']],
    },
    {
      id: 'sales', name: '销售线索 Copilot', emoji: '💼', glyph: '销', color: '#f59e0b', stage: 0, stageNote: '问题定义中', progress: 12,
      health: 'new', healthText: '新想法', goal: '帮销售从通话记录里自动识别高意向线索。',
      next: { label: '和销售总监聊需求', when: '10/14 周三' }, last: '3 天前',
      counts: { docs: 1, evidence: 2, todos: 1 },
      facts: [['谁', '销售（待确认）'], ['场景', '通话后跟进'], ['问题', '待澄清'], ['首版目标', '待定义']],
      risks: [],
      skillState: { 'SK-01': 'doing' },
      need: [],
      next3: [
        { text: '用「问题澄清」聊清楚', why: '还分不清是问题还是方案', act: 'method', arg: 'SK-01', icon: 'bulb' },
      ],
      activity: [['10/09', '新建项目', '从一个想法开始']],
    },
    {
      id: 'ai', name: 'AI能力建设', emoji: '🧠', glyph: '能', color: '#657edb', stage: 0, noStages: true, stageNote: 'Skill 建设 10/18', progress: 56,
      health: 'ok', healthText: '正常', goal: '把 AI PM 的方法沉淀成可调用的 Skill：已建 10 项，8 项等资料补齐。',
      next: { label: '补 SK-15 评测体系资料', when: '待定' }, last: '10/08',
      counts: { docs: 13, evidence: 0, todos: 1 },
      facts: [['谁', '示例用户'], ['场景', '日常 AI PM 工作'], ['问题', '方法散落在课程与笔记里'], ['目标', '每个阶段都有可调用的方法']],
      risks: ['评测体系、原型设计等 8 项缺方法资料'],
      skillState: {}, need: [],
      next3: [{ text: '查看 Skill 地图', why: '已建 10 项，8 项待补', act: 'open', arg: 'methods', icon: 'layers' }],
      activity: [['10/08', 'Skill 验证记录', '代表性桌面调用已核查']],
    },
  ],

  docs: {
    cs: [
      { id: 'prd', name: 'PRD-智能客服Agent.md', type: 'md', status: '评审中', tone: 'warn', updated: '今天 10:58', skill: 'SK-12' },
      { id: 'report', name: '立项报告.html', type: 'html', status: '已确认', tone: 'good', updated: '10/09', skill: 'SK-08' },
      { id: 'eval', name: '评测口径草案.md', type: 'md', status: '草稿', tone: '', updated: '今天 09:12', skill: '' },
      { id: 'comp', name: '竞品分析-客服Agent.md', type: 'md', status: '需更新', tone: 'warn', updated: '10/06', skill: 'SK-06' },
      { id: 'interviews', name: '访谈纪要合集.md', type: 'md', status: '持续更新', tone: '', updated: '10/08', skill: 'SK-03' },
      { id: 'persona', name: '用户分群与画像.md', type: 'md', status: '已确认', tone: 'good', updated: '09/28', skill: 'SK-02' },
      { id: 'problem', name: '问题定义卡.md', type: 'md', status: '已确认', tone: 'good', updated: '09/26', skill: 'SK-01' },
    ],
    mn: [
      { id: 'mn-outline', name: '访谈提纲-项目经理.md', type: 'md', status: '已确认', tone: 'good', updated: '昨天', skill: 'SK-03' },
      { id: 'mn-problem', name: '问题定义卡.md', type: 'md', status: '已确认', tone: 'good', updated: '10/02', skill: 'SK-01' },
      { id: 'mn-teardown', name: 'EchoNote 产品拆解.md', type: 'md', status: '需更新', tone: 'warn', updated: '09/30', skill: 'SK-05' },
      { id: 'mn-notes', name: '访谈记录 #1-#3.md', type: 'md', status: '持续更新', tone: '', updated: '10/08', skill: 'SK-03' },
    ],
    kb: [
      { id: 'kb-eval', name: '离线评测复盘.md', type: 'md', status: '已确认', tone: 'good', updated: '昨天', skill: '' },
      { id: 'kb-prd', name: 'PRD-知识库问答-v1.2.md', type: 'md', status: '已确认', tone: 'good', updated: '09/30', skill: 'SK-12' },
    ],
    sales: [
      { id: 'sales-idea', name: '想法记录.md', type: 'md', status: '草稿', tone: '', updated: '10/09', skill: '' },
    ],
    ai: [
      { id: 'ai-map', name: 'Skill地图与建设计划.md', type: 'md', status: '持续更新', tone: '', updated: '10/08', skill: '' },
      { id: 'ai-log', name: 'Skill建设验证记录-2026-10-08.md', type: 'md', status: '已确认', tone: 'good', updated: '10/08', skill: '' },
      { id: 'ai-gap', name: '方法缺口与补充资料清单.md', type: 'md', status: '待补资料', tone: 'warn', updated: '10/08', skill: '' },
      { id: 'ai-sk12', name: 'SK-12-PRD撰写与审查-拆解稿.md', type: 'md', status: '已确认', tone: 'good', updated: '10/08', skill: 'SK-12' },
    ],
  },

  docExtra: {
    prd: ['v0.3', '首版只做查询、建议回复与转人工。§4.3 转人工触发条件待补，§5 评测口径未定。'],
    report: ['v1.0', '建议立项：研发 3 人 × 6 周，首版聚焦查询、建议与转人工。'],
    eval: ['v0.2', '3 个分歧点：样本来源、判定标准、评测人。今天 14:00 与陈曦对齐。'],
    comp: ['v0.4', '主流竞品都保留人工确认，差异在转人工交接质量。需按 Nimbus 2.0 更新。'],
    interviews: ['v0.3', '周航：「最怕 AI 自己给用户退钱」；一线客服：查物流最烦。'],
    persona: ['v1.1', '使用者是一线客服，验收者是客服主管；主管对自动化动作保守。'],
    problem: ['v1.0', '谁：一线客服。问题：重复查询占用大量人力。不是：做一个客服机器人。'],
    'mn-outline': ['v1.0', '访谈对象：项目经理。重点：会后整理与派发待办的真实过程。'],
    'mn-problem': ['v1.0', '会后整理纪要、派发待办平均 30 分钟，待办散落、责任人不清。'],
    'mn-teardown': ['v0.5', 'EchoNote 的纪要与待办流程拆解；需补「会后自动派发」新功能。'],
    'mn-notes': ['v0.3', '3 场访谈原话：会后派发待办是最高频诉求。'],
    'kb-eval': ['v1.0', '离线评测 86% → 89%；失败集中在表格、跨文档和过期制度。'],
    'kb-prd': ['v1.2', '员工用自然语言查制度与流程，答案可以追溯到原文段落。'],
    'sales-idea': ['v0.1', '销售通话后常忘记跟进高意向客户，能不能从通话记录里自动找出来？'],
    'ai-map': ['v0.9', '18 个方法按 8 个阶段排列：已建 10 个，8 个等资料补齐。'],
    'ai-log': ['v1.0', '代表性桌面调用已核查：10 个 Skill 可以在项目里直接调用。'],
    'ai-gap': ['v0.4', '评测体系、原型设计、模型选型等 8 项缺方法资料。'],
    'ai-sk12': ['v1.0', 'PRD 撰写与审查的步骤、审查清单与常见缺口。'],
  },

  // 每个项目在 8 个阶段里对应的主文档；null 表示还没写，可以从阶段条直接开始和 LZX 一起写。
  stageDocs: {
    cs: ['problem', 'interviews', 'comp', 'report', 'prd', 'eval', null, null],
    mn: ['mn-problem', 'mn-notes', 'mn-teardown', null, null, null, null, null],
    kb: [null, null, null, null, 'kb-prd', 'kb-eval', null, null],
    sales: [null, null, null, null, null, null, null, null],
  },

  prd: `<h1>智能客服 Agent · PRD v0.3</h1>
<p class="meta">负责人 LZX · 更新于 10/12 10:58 · 状态：评审中</p>
<h2>1. 背景与目标</h2>
<p>一线客服每天处理的咨询中，约 40% 是订单状态、物流进度等重复查询。本项目让 AI 先完成查询并给出建议回复，由客服确认后发送，在不降低满意度的前提下减少重复劳动。</p>
<h2>2. 目标用户与场景</h2>
<ul><li><b>一线客服</b>：在工单台使用，确认或修改 AI 建议后发送。</li><li><b>客服主管</b>：查看建议采纳率与转人工原因，负责验收。</li></ul>
<h2>3. 首版范围</h2>
<p><b>包含：</b>订单状态查询、物流异常安抚、TOP 5 意图的建议回复、转人工。</p>
<p><b>不包含：</b><mark class="issue" data-issue="i4">自动退款</mark>、多语言、电话渠道。</p>
<h2>4. 核心流程</h2>
<h3>4.1 意图识别</h3>
<p>覆盖 TOP 5 意图；置信度低于阈值时不给建议，只展示查询结果。</p>
<h3>4.2 查询与建议</h3>
<p>调用订单与物流接口，生成建议回复。<mark class="issue" data-issue="i4">流程节点 6：用户确认后执行退款。</mark></p>
<h3>4.3 转人工</h3>
<div data-section="handoff"><p><mark class="issue" data-issue="i1">当用户明确要求人工服务时，转接至人工客服队列。</mark></p></div>
<h2>5. AI 能力要求与评测</h2>
<p><mark class="issue" data-issue="i2">建议回复准确率 ≥ 90%，上线前完成评测。</mark></p>
<h2>6. 异常与兜底</h2>
<p>接口查询失败时，提示客服手动查询。<mark class="issue" data-issue="i3">模型超时与不可用：待补充。</mark></p>
<h2>7. 指标</h2>
<p><mark class="issue" data-issue="i5">建议采纳率、平均处理时长、客户满意度。</mark></p>`,

  prdHandoffFixed: `<p class="fixed-flash">满足以下任一条件时，转接至人工客服队列：</p>
<ol class="fixed-flash"><li>用户明确要求人工服务；</li><li>同一问题连续 2 轮未解决（置信度低于阈值或用户否定建议）；</li><li>涉及金额变动（退款、补偿）或投诉升级。</li></ol>
<p class="fixed-flash"><b>交接内容：</b>同步对话摘要、已查询的订单信息与 AI 建议，避免用户重复描述。</p>
<p class="fixed-flash"><b>等待体验：</b>排队超过阈值时告知预计等待时间并提供留言（阈值待周航确认）。</p>`,

  review: {
    scores: [['完整性', 72], ['一致性', 64], ['可测试性', 58], ['AI 专项', 49]],
    verdict: '修改后再进评审',
    issues: [
      { id: 'i1', level: 'block', where: '§4.3', title: '转人工触发条件不全', detail: '只写了「用户主动要求」。缺少「连续未解决」「涉及金额或投诉」两类触发。', src: '妙记 · 预评审 11:02 王磊；访谈 #2 周航', fix: 'p1' },
      { id: 'i2', level: 'block', where: '§5', title: '「准确率 ≥ 90%」没有评测口径', detail: '缺少样本来源、判定标准与评测人。今天 14:00 与算法对齐。', src: '评测体系方法待补（SK-15），先用「评测口径草案」', fix: '' },
      { id: 'i3', level: 'major', where: '§6', title: '缺少模型超时与不可用的兜底', detail: '模型不可用时客服看到什么、能做什么，没有约定。', src: 'SK-12 审查清单 · 异常路径', fix: '' },
      { id: 'i4', level: 'major', where: '§3 / §4.2', title: '范围与流程不一致', detail: '§3 写明不含自动退款，§4.2 流程仍有退款节点。取决于待拍板决策。', src: '决策 · 首版是否支持自动退款', fix: '' },
      { id: 'i5', level: 'minor', where: '§7', title: '指标缺少基线与目标值', detail: '三项指标都没有当前值，无法判断上线效果。', src: 'SK-12 审查清单 · 可验收', fix: '' },
    ],
  },

  docBodies: {
    eval: `<h1>评测口径草案</h1><p class="meta">草稿 · 为 14:00 与算法对齐准备</p><h2>AI 整理的 3 个分歧点</h2><ol><li><b>样本来源</b>：用 9 月真实工单抽样，还是人工构造？长尾意图怎么保证覆盖？</li><li><b>判定标准</b>：「准确」是指事实正确，还是客服无需修改即可发送？</li><li><b>评测人</b>：由客服主管抽检，还是算法同学标注？</li></ol><h2>我的倾向（待确认）</h2><p>判定以「客服无需修改即可发送」为主指标，事实正确为必要条件。</p>`,
    comp: `<h1>竞品分析 · 客服 Agent</h1><p class="meta">需更新：Nimbus Desk 已发布 Agent 2.0</p><h2>比较目的</h2><p>为「首版范围」与「退款边界」两个决定提供依据。</p><h2>结论摘要</h2><ul><li>主流竞品都保留人工确认环节，差异在转人工的交接质量。</li><li>我们的机会：交接时同步上下文，减少用户重复描述。</li></ul>`,
    interviews: `<h1>访谈纪要合集</h1><p class="meta">3 场 · 持续更新</p><h2>访谈 #2 · 客服主管 周航</h2><blockquote>「最怕 AI 自己给用户退钱，出了问题是我们背锅。」</blockquote><h2>访谈 #3 · 一线客服</h2><blockquote>「查物流最烦，一天几十次，每次都要切三个系统。」</blockquote>`,
    persona: `<h1>用户分群与画像</h1><h2>使用者</h2><p>一线客服：每天 80–120 个工单，重复查询占比高。</p><h2>验收者</h2><p>客服主管：关注满意度与风险，对自动化动作保守。</p>`,
    problem: `<h1>问题定义卡</h1><table><tr><th>谁</th><td>一线客服</td></tr><tr><th>场景</th><td>工单台处理订单、物流类咨询</td></tr><tr><th>问题</th><td>重复查询占用大量人力，响应慢</td></tr><tr><th>不是</th><td>「做一个客服机器人」——那是方案</td></tr></table>`,
  },

  evidence: {
    cs: [
      { id: 'e1', kind: 'fact', text: '9 月咨询中约 40% 为订单状态与物流查询', src: '客服后台导出 · 9 月', conf: '高' },
      { id: 'e2', kind: 'fact', text: '客服主管：「最怕 AI 自己给用户退钱」', src: '访谈 #2 · 10/08', conf: '高' },
      { id: 'e3', kind: 'fact', text: 'Nimbus Desk Agent 2.0 支持退款，但需人工二次确认', src: '竞品更新日志 · 今天', conf: '高' },
      { id: 'e4', kind: 'fact', text: '研发：转人工只覆盖了「用户主动要求」', src: '妙记 · 预评审 11:02', conf: '高' },
      { id: 'e5', kind: 'infer', text: '首版只做查询与建议，即可覆盖主要人力成本', src: '依据 e1', conf: '中' },
      { id: 'e6', kind: 'infer', text: '用户对转人工的等待时长敏感', src: '依据 访谈 #1 #3', conf: '中' },
      { id: 'e7', kind: 'unknown', text: '退款类咨询占比是多少？', src: '需要：拉 9 月工单分类数据', conf: '' },
      { id: 'e8', kind: 'unknown', text: '评测集 200 条能否覆盖长尾意图？', src: '需要：今天 14:00 与算法对齐', conf: '' },
      { id: 'e9', kind: 'unknown', text: '一线客服是否愿意采纳建议回复？', src: '需要：访谈 #4、#5', conf: '' },
    ],
  },

  decisions: [
    {
      id: 'd1', project: 'cs', status: 'pending', q: '首版是否支持「自动退款」动作？', due: '10/15 PRD 评审前',
      options: [
        { k: 'A', t: '只做查询与建议，退款类直接转人工', rec: true, why: '客服主管最担心误退款（e2）；竞品也保留人工确认（e3）；对首版目标影响小（e5）。' },
        { k: 'B', t: '小额自动退款（阈值待定），其余转人工', why: '体验更好，但需要风控与财务确认；首版周期预计延长（推断）。' },
        { k: 'C', t: '全量自动退款', why: '风险最高，目前没有证据支持。' },
      ],
    },
    {
      id: 'd2', project: 'kb', status: 'pending', q: '灰度范围：先开放 2 个部门，还是全员？', due: '10/16 灰度评审',
      options: [
        { k: 'A', t: '先开放 HR 与行政', rec: true, why: '问题集中、文档齐全，便于验证溯源准确率。' },
        { k: 'B', t: '全员开放', why: '反馈更多，但长尾问题可能拉低第一印象。' },
      ],
    },
    {
      id: 'd3', project: 'mn', status: 'pending', q: '访谈样本是否追加 2 位销售？', due: '10/13',
      options: [
        { k: 'A', t: '追加：销售会后派发待办最频繁', rec: true, why: '访谈 #3 提到销售跟进依赖会后待办（推断，需验证）。' },
        { k: 'B', t: '不追加，聚焦项目经理', why: '样本更集中，结论更快。' },
      ],
    },
    { id: 'd4', project: 'cs', status: 'decided', date: '10/09', q: '首版接入哪些渠道？', chosen: '只接 Web 与 App 内 IM，不接电话', why: '电话渠道需要语音能力，不在首版验证范围。' },
    { id: 'd5', project: 'cs', status: 'decided', date: '10/06', q: '默认交互模式？', chosen: 'AI 建议 + 客服确认后发送', why: '客服主管要求保留人工把关（e2）。' },
    { id: 'd6', project: 'cs', status: 'overturned', date: '09/28', q: '首版覆盖多少意图？', chosen: '全部 12 个意图 → 改为 TOP 5', why: '按优先级取舍：TOP 5 覆盖约 70% 咨询。' },
  ],

  proposals: [
    {
      id: 'p1', kind: 'diff', project: 'cs', title: 'PRD §4.3 新增转人工触发条件', file: 'PRD-智能客服Agent.md', from: '预评审纪要 + PRD 自检',
      doc: 'prd', block: true, issue: 'i1', mem: '转人工三类触发：用户主动要求、连续 2 轮未解决、涉及金额或投诉',
      find: '<p><mark class="issue" data-issue="i1">当用户明确要求人工服务时，转接至人工客服队列。</mark></p>',
      diff: [
        [' ', '### 4.3 转人工'],
        ['-', '当用户明确要求人工服务时，转接至人工客服队列。'],
        ['+', '满足以下任一条件时，转接至人工客服队列：'],
        ['+', '1. 用户明确要求人工服务；'],
        ['+', '2. 同一问题连续 2 轮未解决（置信度低于阈值或用户否定建议）；'],
        ['+', '3. 涉及金额变动（退款、补偿）或投诉升级。'],
        ['+', ''],
        ['+', '**交接内容**：同步对话摘要、已查询的订单信息与 AI 建议，避免用户重复描述。'],
        ['+', '**等待体验**：排队超过阈值时告知预计等待时间并提供留言（阈值待周航确认）。'],
        [' ', ''],
        [' ', '## 5. AI 能力要求与评测'],
      ],
    },
    {
      id: 'p2', kind: 'todos', project: 'cs', title: '站会纪要 · 3 条待办', file: '待办', from: '妙记 · 客服 Agent 小组站会', meeting: 'm1',
      items: [
        { text: '确认评测集 200 条样本口径', owner: 'LZX / 陈曦', due: '今天 14:00' },
        { text: '输出转人工交接界面草图', owner: '林悦', due: '10/15' },
        { text: '订单接口压测结果同步', owner: '王磊', due: '10/13' },
      ],
    },
    {
      id: 'p3', kind: 'evidence', project: 'cs', title: 'Nimbus Desk 更新 · 2 条证据', file: '证据板', from: '竞品监控 09:00',
      items: [
        { kind: 'fact', text: 'Nimbus Desk Agent 2.0 退款需人工二次确认' },
        { kind: 'infer', text: '行业主流对资金类动作保持人工把关' },
      ],
    },
  ],

  todos: [
    { id: 't1', text: '补充 PRD §4.3 转人工触发条件', project: 'cs', due: '10/14', src: '预评审会', done: false },
    { id: 't2', text: '确认评测集 200 条样本口径', project: 'cs', due: '今天 14:00', src: '站会', done: false, hot: true },
    { id: 't3', text: '整理访谈 #3 原话进证据板', project: 'mn', due: '今天', src: '项目', done: false },
    { id: 't5', text: '回复法务：对话数据留存期限', project: 'cs', due: '10/14', src: '飞书文档评论', done: false },
    { id: 't7', text: '更新竞品分析：Nimbus Agent 2.0', project: 'cs', due: '10/13', src: '情报', done: false },
    { id: 't4', text: '准备灰度评审材料', project: 'kb', due: '10/16', src: '站会', done: false },
    { id: 't6', text: '约销售总监聊需求', project: 'sales', due: '10/14', src: '项目', done: true },
  ],

  meetings: [
    {
      id: 'm1', day: '今天', time: '09:30', end: '10:00', title: '客服 Agent 小组站会', project: 'cs', status: 'minuted', people: ['LZX', '王磊', '陈曦', '林悦'], length: '27 分钟',
      minutes: {
        summary: '评测集标注进度约 60%；订单接口压测明天出结果；转人工交接界面本周出草图。',
        conclusions: ['评测口径今天下午与算法单独对齐', '交接界面由林悦负责'],
        decisions: [], todos: [
          { text: '确认评测集 200 条样本口径', owner: 'LZX / 陈曦', due: '今天 14:00' },
          { text: '输出转人工交接界面草图', owner: '林悦', due: '10/15' },
          { text: '订单接口压测结果同步', owner: '王磊', due: '10/13' },
        ],
        questions: [], quotes: [],
      },
    },
    {
      id: 'm2', day: '今天', time: '10:30', end: '11:30', title: 'PRD v0.3 预评审', project: 'cs', status: 'minuted', people: ['LZX', '王磊', '陈曦', '林悦', '周航'], length: '58 分钟',
      minutes: {
        summary: '首版范围基本认可；转人工策略和评测口径是两大缺口；退款动作需要LZX在周四前拍板。',
        conclusions: ['首版范围（查询、建议、转人工）获得认可', '转人工需要补触发条件与交接内容', '§5 评测口径必须在正式评审前定义'],
        decisions: [{ text: '首版不做自动退款，退款类意图直接转人工', by: '周航提议 · 11:05', link: 'd1' }],
        todos: [
          { text: '补充 §4.3 转人工触发条件', owner: 'LZX', due: '10/14' },
          { text: '输出评测集样本口径', owner: '陈曦', due: '10/13' },
        ],
        questions: ['转人工后，是否把 AI 建议同步给人工客服？'],
        quotes: [
          ['11:02', '王磊', '现在转人工只写了用户主动要求，连续答不上来的情况呢？'],
          ['11:05', '周航', '退款这种事首版先别让 AI 碰，直接转人工最稳。'],
          ['11:21', '陈曦', '准确率 90% 要先说清楚样本怎么来的，不然没法测。'],
        ],
      },
    },
    { id: 'm3', day: '今天', time: '14:00', end: '15:00', title: '与算法对齐评测集口径', project: 'cs', status: 'upcoming', people: ['LZX', '陈曦'], prep: 'AI 已整理「评测口径草案」的 3 个分歧点' },
    { id: 'm4', day: '今天', time: '16:30', end: '17:15', title: '用户访谈 #4 · 项目经理', project: 'mn', status: 'upcoming', people: ['LZX', '受访者'], prep: '访谈提纲（用户研究方法）已就绪' },
    { id: 'm5', day: '10/09 周五', time: '15:00', end: '16:00', title: '知识库问答 · 离线评测复盘', project: 'kb', status: 'filed', people: ['LZX', '陈曦', '赵宁'], length: '52 分钟' },
    { id: 'm6', day: '10/09 周五', time: '10:00', end: '11:00', title: '产品周会', project: '', status: 'filed', people: ['产品组'], length: '61 分钟' },
    { id: 'm7', day: '10/08 周四', time: '16:00', end: '16:50', title: '用户访谈 #3 · 一线客服', project: 'mn', status: 'filed', people: ['LZX', '受访者'], length: '47 分钟' },
  ],

  radar: [
    { id: 'r1', kind: 'competitor', who: 'Nimbus Desk', src: '官网更新日志', time: '2 小时前', impact: 'high', project: 'cs', title: 'Nimbus Desk 发布 Agent 2.0：多轮工单处理，退款需人工二次确认', summary: '新版本支持跨多轮对话处理工单，资金类动作（退款、补偿）默认需要客服二次确认。', implication: '支持「自动退款」决策的方案 A；竞品分析需要更新退款与转人工部分。' },
    { id: 'r2', kind: 'industry', who: 'AI HOT', src: '今日精选', time: '今天 08:00', impact: 'mid', project: 'kb', title: '新一代推理模型发布，输入价格下调约 40%', summary: '多家模型服务商跟进降价，长上下文场景成本明显下降。', implication: '知识库问答的单次问答成本测算可以更新，可能影响灰度规模。' },
    { id: 'r3', kind: 'competitor', who: 'EchoNote', src: '产品博客', time: '昨天', impact: 'mid', project: 'mn', title: 'EchoNote 上线「会后自动派发待办」，可推送到 IM 群', summary: '会议结束后自动识别待办与责任人，并推送到团队群。', implication: '与访谈中最高频诉求一致；差异化需要换角度，例如待办质量与责任人确认。' },
    { id: 'r4', kind: 'industry', who: 'AI HOT', src: '今日精选', time: '昨天', impact: 'mid', project: 'cs', title: '开源社区发布新的 Agent 评测基准，覆盖工具调用与多轮任务', summary: '提供多轮任务的判定方式与公开样本。', implication: '可参考其多轮任务判定方式，补 PRD §5 的评测口径。' },
    { id: 'r5', kind: 'industry', who: 'AI HOT', src: '行业观察', time: '2 天前', impact: 'mid', project: 'cs', title: '企业客服场景开始要求 AI 回复全程留痕', summary: '更多企业要求保留 AI 建议与人工修改记录，用于审计。', implication: '与法务的数据留存问题相关（待办：回复法务）。' },
    { id: 'r6', kind: 'competitor', who: 'Lumen 知识库', src: '应用商店更新', time: '2 天前', impact: 'low', project: 'kb', title: 'Lumen 新增「答案溯源高亮」', summary: '回答中的每句话可以跳到原文对应段落。', implication: '与已规划功能一致，无需调整。' },
  ],

  watch: [
    { name: 'Nimbus Desk', what: '客服 SaaS', sources: 5, changes: 3, last: '2 小时前', color: '#a78bfa' },
    { name: 'EchoNote', what: '会议纪要', sources: 4, changes: 1, last: '昨天', color: '#38bdf8' },
    { name: 'Lumen 知识库', what: '企业知识库', sources: 3, changes: 1, last: '2 天前', color: '#34d399' },
  ],
  keywords: ['客服 Agent', '会议纪要', 'RAG 评测', '模型降价', '数据合规'],

  brief: {
    line: '今天 4 场会，2 场已出纪要；3 个决策等你拍板，「自动退款」要在周四评审前定下来。',
    items: [
      { src: '日历', text: '14:00 与算法对齐评测集口径：AI 已整理「评测口径草案」的 3 个分歧点', act: 'meeting', arg: 'm3' },
      { src: '妙记', text: 'PRD v0.3 预评审纪要已生成：2 个阻塞问题、1 个决策候选待你确认', act: 'meeting', arg: 'm2' },
      { src: '竞品', text: 'Nimbus Desk 发布 Agent 2.0，退款仍需人工确认，支持「自动退款」的方案 A', act: 'radar', arg: 'r1' },
      { src: 'AI HOT', text: '新一代推理模型输入价格下调约 40%，知识库问答的成本测算可以更新', act: 'radar', arg: 'r2' },
      { src: '项目', text: '会议纪要助手访谈进度 3/6，今天 16:30 第 4 场，提纲已就绪', act: 'meeting', arg: 'm4' },
    ],
  },

  stats: [
    { label: '近 7 天会议', value: 14, unit: '场', spark: [2, 3, 1, 4, 2, 0, 2] },
    { label: '已做决策', value: 6, unit: '个', spark: [0, 1, 1, 2, 0, 0, 2] },
    { label: '待办完成', value: 14, unit: '/19', spark: [1, 3, 2, 4, 2, 0, 2] },
    { label: '文档更新', value: 11, unit: '篇', spark: [1, 2, 2, 3, 1, 0, 2] },
  ],

  weekly: {
    W42: {
      label: '第 42 周', range: '10/12 – 10/16', state: 'draft', note: '草稿 · 截至今天 11:40 · 周五 17:00 自动定稿',
      html: `<h1>第 42 周周报 · LZX</h1><p class="meta">10/12 – 10/16 · 草稿 · 自动汇总自 4 场会议、3 个项目、11 篇文档</p>
<h2>一句话</h2><p>智能客服 Agent 完成 PRD 预评审，首版范围获认可；本周关键是定下评测口径与退款边界，周四进入正式评审。</p>
<h2>项目进展</h2>
<h3><span class="dot" style="--c:#a78bfa"></span>智能客服 Agent · 设计产品</h3><ul><li>PRD v0.3 完成预评审，首版范围（查询、建议、转人工）获认可。</li><li>识别 2 个阻塞项：转人工触发条件、评测口径；已起草 §4.3 修改。</li></ul>
<h3><span class="dot" style="--c:#34d399"></span>企业知识库问答 · 验证 AI</h3><ul><li>离线评测 86% → 89%（示例），周五灰度评审。</li></ul>
<h3><span class="dot" style="--c:#38bdf8"></span>会议纪要助手 2.0 · 验证需求</h3><ul><li>用户访谈 3/6，「会后派发待办」是最高频诉求；竞品 EchoNote 已上线同类功能。</li></ul>
<h2>关键决策</h2><ul><li>首版只接 Web 与 App 内 IM，不接电话（10/09）。</li><li><span class="tag warn">待拍板</span> 首版是否支持自动退款（周四前）。</li></ul>
<h2>风险与需要的支持</h2><ul><li>评测集标注人力不足：需要算法同学约 2 人日支持。</li></ul>
<h2>下周计划</h2><ul><li>智能客服 Agent 正式评审并冻结首版范围。</li><li>知识库问答按灰度结论推进。</li></ul>`,
    },
    W41: {
      label: '第 41 周', range: '10/05 – 10/09', state: 'final', note: '已定稿 · 10/09 17:00 · 你确认后保存到项目',
      html: `<h1>第 41 周周报 · LZX</h1><p class="meta">10/05 – 10/09 · 已定稿</p><h2>一句话</h2><p>智能客服 Agent 完成立项并进入 PRD 撰写；知识库问答完成离线评测复盘。</p><h2>项目进展</h2><ul><li>智能客服 Agent：立项报告确认，首版 TOP 5 意图。</li><li>知识库问答：离线评测 86%，定位 3 类失败原因。</li><li>会议纪要助手 2.0：完成 3 场用户访谈。</li></ul>`,
    },
    W40: { label: '第 40 周', range: '09/28 – 10/02', state: 'final', note: '已定稿', html: `<h1>第 40 周周报 · LZX</h1><p class="meta">09/28 – 10/02 · 已定稿</p><p>国庆前收尾：完成客服 Agent 问题定义与用户分群。</p>` },
  },
  weeklySources: [['会议', 4, 'calendar'], ['决策', 3, 'scale'], ['文档更新', 11, 'doc'], ['待办完成', '14/19', 'list']],

  automations: [
    { id: 'a1', name: '晨间简报', desc: '汇总日程、纪要、竞品与 AI 资讯，生成今天要关注的事', when: '每天 08:30', mode: 'auto', on: true, last: '今天 08:30 · 41 秒', next: '明天 08:30', reads: ['飞书日历', '飞书妙记', 'AI HOT', '项目数据'], icon: 'sun' },
    { id: 'a2', name: 'AI 资讯精选', desc: '从 AI HOT 拉取精选并按你的项目相关度排序', when: '每天 08:00 / 20:00', mode: 'auto', on: true, last: '今天 08:00', next: '今天 20:00', reads: ['AI HOT'], icon: 'news' },
    { id: 'a3', name: '竞品监控', desc: '盯 3 个竞品的 12 个公开来源，有变化就评估影响', when: '每天 09:00', mode: 'auto', on: true, last: '今天 09:00 · 发现 3 条', next: '明天 09:00', reads: ['公开网页'], icon: 'radar', running: 64, runningText: '深度对比 Nimbus Agent 2.0' },
    { id: 'a4', name: '会后纪要', desc: '妙记就绪后生成纪要、决策候选与待办候选', when: '妙记就绪后', mode: 'confirm', on: true, last: '今天 11:34', next: '15:00 会议结束后', reads: ['飞书妙记', '飞书日历'], icon: 'mic' },
    { id: 'a5', name: 'PRD 自检', desc: 'PRD 更新后按审查清单检查缺口与一致性（只读）', when: 'PRD 更新后', mode: 'auto', on: true, last: '今天 10:58 · 5 个问题', next: '下次更新时', reads: ['项目文档'], icon: 'shield' },
    { id: 'a6', name: '周报草稿', desc: '汇总本周会议、决策、文档与待办，生成一屏周报', when: '每周五 17:00', mode: 'confirm', on: true, last: '10/09 17:00', next: '10/16 17:00', reads: ['项目数据', '飞书日历'], icon: 'report' },
    { id: 'a7', name: '会前准备', desc: '会议开始前 30 分钟整理相关文档与待决问题', when: '会前 30 分钟', mode: 'auto', on: true, last: '今天 10:00', next: '13:30', reads: ['飞书日历', '项目文档'], icon: 'clock', running: 30, runningText: '为 14:00 评测口径对齐准备材料' },
  ],

  boundary: {
    auto: ['读取飞书日历、妙记、文档（只读）', '搜索 AI 资讯与竞品公开信息', '生成简报、纪要、周报草稿', '对文档做只读评审'],
    confirm: ['写入或修改项目文档', '待办、决策、证据入库', '保存周报到项目'],
    deny: ['向任何人发送消息', '写入飞书', '永久删除文件'],
  },

  connections: [
    { name: '飞书日历', state: '只读 · 已连接', ok: true, note: '同步于 11:38', icon: 'calendar' },
    { name: '飞书妙记', state: '只读 · 已连接', ok: true, note: '2 份新妙记', icon: 'mic' },
    { name: '飞书文档', state: '只读 · 已连接', ok: true, note: '关注 6 篇', icon: 'doc' },
    { name: 'AI HOT', state: '公开接口', ok: true, note: '无需密钥', icon: 'news' },
    { name: 'DeepSeek', state: '模型 · 正常', ok: true, note: 'DeepSeek-V41-Flash', icon: 'zap' },
    { name: '飞书消息与写入', state: '第一期不开启', ok: false, note: '对外发送与写入一律禁止', icon: 'lock' },
  ],

  // 长期记忆：关于你的偏好直接记、可撤销；项目记忆需要确认后才写入。
  mem: {
    me: [
      { id: 'u1', kind: '写作偏好', text: 'PRD 按审查清单的结构写：先范围，再流程，再异常与指标', src: '你改 PRD v0.2 时 · 10/08' },
      { id: 'u2', kind: '写作偏好', text: '周报控制在一屏，先写结论再写进展', src: '你改第 40 周周报时 · 10/02' },
      { id: 'u3', kind: '工作规则', text: '关键判断由你拍板，AI 只给建议和依据', src: '工作台规则' },
      { id: 'u4', kind: '工作规则', text: '证据要标注事实、推断、未知，不编造数字', src: '工作台规则' },
      { id: 'u5', kind: '关注范围', text: '竞品只盯客服 SaaS、会议纪要、企业知识库三条线', src: '对话 · 10/06' },
      { id: 'u6', kind: '同事', text: '王磊：研发负责人，关注接口与异常路径', src: '妙记 · 4 场会议' },
      { id: 'u7', kind: '同事', text: '陈曦：算法，负责评测集与模型效果', src: '妙记 · 3 场会议' },
      { id: 'u8', kind: '同事', text: '周航：客服主管，对自动化动作保守', src: '访谈 #2 · 10/08' },
      { id: 'u9', kind: '同事', text: '林悦：设计，负责转人工交接界面', src: '站会 · 今天' },
      { id: 'u10', kind: '工作规则', text: '纪要里的待办要写清责任人和截止日', src: '你在 10/09 的对话里说的' },
    ],
    projects: {
      cs: [
        { id: 'c1', kind: '目标与范围', text: '首版只做查询、建议回复与转人工', src: '立项报告 v1.0 · 已定稿' },
        { id: 'c2', kind: '目标与范围', text: '首版只接 Web 与 App 内 IM，不接电话', src: '决策 · 10/09' },
        { id: 'c3', kind: '已确认结论', text: '约 40% 咨询是订单与物流的重复查询', src: '证据 · 客服后台 9 月导出' },
        { id: 'c4', kind: '已确认结论', text: '默认交互：AI 建议 + 客服确认后发送', src: '决策 · 10/06' },
        { id: 'c5', kind: '约束', text: '涉及金额的动作必须有人工确认', src: '访谈 #2 · 周航' },
        { id: 'c6', kind: '术语', text: '「建议采纳率」指客服未修改直接发送的比例', src: 'PRD v0.3 §7' },
        { id: 'c7', kind: '关键人', text: '验收：客服主管周航；研发：王磊；算法：陈曦；设计：林悦', src: '问题定义卡 v1.0' },
        { id: 'c8', kind: '还没定', text: '评测口径：样本来源、判定标准、评测人', src: '评测口径草案 · 草稿' },
      ],
      mn: [
        { id: 'n1', kind: '目标与范围', text: '会后整理与派发待办从 30 分钟降到 5 分钟', src: '问题定义卡 v1.0' },
        { id: 'n2', kind: '已确认结论', text: '「会后派发待办」是访谈里最高频的诉求', src: '访谈 #1-#3' },
        { id: 'n3', kind: '还没定', text: '是否追加 2 位销售做访谈', src: '待拍板 · 10/13' },
      ],
      kb: [
        { id: 'k1', kind: '目标与范围', text: '答案必须可以追溯到原文段落', src: 'PRD v1.2 · 已定稿' },
        { id: 'k2', kind: '已确认结论', text: '离线评测 89%，失败集中在表格、跨文档和过期制度', src: '离线评测复盘 · 已定稿' },
      ],
      sales: [
        { id: 's1', kind: '还没定', text: '「高意向」的判断标准还没有人说清楚', src: '想法记录 v0.1' },
      ],
      ai: [
        { id: 'a1', kind: '目标与范围', text: '每个 AI PM 阶段都要有可以调用的方法', src: 'Skill 地图 v0.9' },
        { id: 'a2', kind: '约束', text: '方法缺资料时先标「待补」，不凭空编方法', src: '方法缺口清单' },
      ],
    },
    pending: [
      { id: 'q1', project: 'cs', text: '转人工时要同步对话摘要和已查询的订单信息', src: '妙记 · PRD v0.3 预评审 11:02' },
      { id: 'q2', project: 'mn', text: '首版目标用户先聚焦项目经理，销售是否纳入待访谈后再定', src: '主线对话 · 今天 10:20' },
    ],
  },

  // 文档旁边的对话（边聊边改）。键是分页键。
  docChats: {
    'doc:prd': [
      { role: 'user', text: '把预评审里提到的转人工问题补进 §4.3' },
      { role: 'ai', skill: 'SK-12', steps: ['读取 妙记 · PRD v0.3 预评审', '带上记忆 · 涉及金额的动作必须有人工确认'], html: '<p>§4.3 改好了，左边绿色是新增：补了「连续 2 轮未解决」和「涉及金额或投诉」两类触发，以及转人工时要交接的内容。</p><p>排队等待的阈值我没替你定，写成了「待周航确认」。你逐条看，没问题就接受。</p>' },
    ],
  },

  memory: [
    'PRD 按审查清单的结构写：先范围，再流程，再异常与指标',
    '周报控制在一屏，先写结论再写进展',
    '竞品只盯客服 SaaS、会议纪要、企业知识库三条线',
    '关键判断由你拍板，AI 只给建议和依据',
    '证据要标注事实、推断、未知，不编造数字',
  ],

  runlog: [
    ['11:34', '会后纪要', 'PRD v0.3 预评审 · 3 条结论、1 个决策候选、2 条待办', 'ok'],
    ['10:58', 'PRD 自检', '发现 5 个问题（2 个阻塞）', 'ok'],
    ['10:00', '会前准备', '为预评审整理 PRD 变更与待决问题', 'ok'],
    ['10:02', '会后纪要', '站会 · 3 条待办候选', 'ok'],
    ['09:00', '竞品监控', 'Nimbus Desk 等 3 条更新', 'ok'],
    ['08:30', '晨间简报', '5 条要点', 'ok'],
    ['08:00', 'AI 资讯精选', '12 条，4 条与你的项目相关', 'ok'],
  ],

  threads: {
    cs: [
      {
        id: 'main', name: '主线', pinned: true, last: '11:36', msgs: [
          { role: 'user', text: '把今天预评审的结论过一遍，PRD 里转人工那部分还缺什么？' },
          {
            role: 'ai', skill: 'SK-12', steps: ['读取妙记 · PRD v0.3 预评审', '读取 PRD-智能客服Agent.md', '对照审查清单'],
            html: '<p>转人工部分有 3 个缺口，前两个来自预评审原话：</p><ol><li><b>触发条件不全</b>：只写了「用户主动要求」。王磊在 11:02 提出连续答不上来的情况；周航在访谈 #2 提到涉及金额要人工处理。<span class="tag fact">事实</span></li><li><b>交接内容未定义</b>：转人工时同步什么给客服没写，用户可能要重复描述。<span class="tag infer">推断</span></li><li><b>等待体验</b>：排队过长时怎么办没有约定，阈值需要周航确认。<span class="tag unknown">未知</span></li></ol><p>我按这三点起草了 §4.3 的修改。<b>需要你确认后才会写入。</b></p>',
            proposal: 'p1',
          },
        ],
      },
      {
        id: 'comp', name: '竞品对比 Nimbus', last: '09:20', msgs: [
          { role: 'user', text: 'Nimbus 的转人工是怎么做的？' },
          { role: 'ai', skill: 'SK-06', steps: ['读取 竞品分析-客服Agent.md', '读取 竞品监控 · 今天 09:00'], html: '<p>根据公开更新日志，Nimbus 在转人工时会把对话摘要带给客服。<span class="tag fact">事实</span> 交接字段的细节没有公开。<span class="tag unknown">未知</span></p>' },
        ],
      },
      {
        id: 'eval', name: '评测集口径', last: '昨天', msgs: [
          { role: 'user', text: '「准确率」到底该怎么定义？' },
          { role: 'ai', html: '<p>评测体系的方法还没补齐（SK-15 待补）。我先按草稿列了 3 个分歧点，建议在 14:00 和陈曦对齐后再写进 PRD。</p>' },
        ],
      },
      { id: 'refund', name: '退款动作边界', last: '10/09', msgs: [{ role: 'user', text: '如果首版做小额退款，需要哪些部门确认？' }, { role: 'ai', html: '<p>至少需要风控与财务。这一点目前是<span class="tag infer">推断</span>，需要你向两边确认。</p>' }] },
    ],
    mn: [
      { id: 'main', name: '主线', pinned: true, last: '10:20', msgs: [
        { role: 'user', text: '访谈 #3 里最有价值的发现是什么？' },
        { role: 'ai', skill: 'SK-03', steps: ['读取 访谈记录 #1-#3.md'], html: '<p>最高频的诉求是「会后派发待办」：3 位受访者都提到会后要花 20 分钟以上整理和派发。<span class="tag fact">事实</span> 但 EchoNote 已经上线同类功能，差异化可能要放在待办质量和责任人确认上。<span class="tag infer">推断</span></p>' },
      ] },
    ],
  },
}
