/* v4 原型示例数据。全部为虚构内容：公司、同事、竞品与资讯均为演示用，不对应真实来源。
   文案里的 {{AI}} 是助手名占位，渲染时换成当前选中的名字候选。 */
window.PROTO = {
  now: { dateLabel: '10月12日 周一', week: 42, time: '11:40', hour: 11 },
  user: { name: '周宁', team: '产品组' },
  model: 'DeepSeek-V41-Flash',

  // 名字候选：产品名和助手名默认相同，原型右上角可以切换。
  brands: [
    { id: 'mailuo', name: '脉络', en: 'Mailuo', line: '项目的来龙去脉，一处记住，处处可用', pillar: '上下文', why: '「上下文」在中文里就是来龙去脉；做产品名和助手名都自然' },
    { id: 'qianqing', name: '前情', en: 'Recap', line: '接手先看前情，每次对话都带着前情', pillar: '记忆', why: '「前情提要」人人熟悉，最贴接手场景' },
    { id: 'zhidi', name: '知底', en: 'Zhidi', line: '对每个项目知根知底', pillar: '记忆 + 上下文', why: '取自「知根知底」，说的就是 PM 想要的状态' },
    { id: 'haima', name: '海马', en: 'Hippo', line: '海马体管记忆，海马替你记住每个项目', pillar: '记忆', why: '好记、有形象，适合做助手的名字；偏轻松' },
    { id: 'jieli', name: '接力', en: 'Relay', line: '从接手到交接，项目不掉棒', pillar: '交接', why: '直接说出接手和交接；记忆和 Skill 体现得少' },
  ],

  // 从接手到交付的 6 个阶段；每段对应一份主文档和一个默认 Skill。阶段只用于导航，不强制顺序。
  stages: [
    { id: 'intake', name: '接手', doc: '接手简报', skill: 'SK-H1', q: '这是个什么项目？现在到哪了？谁说了算？有什么坑？' },
    { id: 'align', name: '对齐', doc: '目标与范围说明', skill: 'SK-01', q: '做成什么样算成功？做什么、不做什么？谁负责什么？' },
    { id: 'design', name: '方案', doc: 'PRD', skill: 'SK-12', q: '怎么做？关键取舍是什么？研发能实现、测试能验收吗？' },
    { id: 'drive', name: '推进', doc: '本周周报', skill: 'SK-P3', q: '进度正常吗？风险在哪？什么变了？' },
    { id: 'accept', name: '验收', doc: '上线验收清单', skill: 'SK-V1', q: '达到交付条件了吗？每一项的依据是什么？' },
    { id: 'handoff', name: '交接复盘', doc: '交接包与复盘', skill: 'SK-X1', q: '下一个人需要知道什么？这个项目学到了什么？' },
  ],

  // 上下文分区：项目记忆按这 10 个分区组织。
  secs: ['概览', '目标与范围', '人', '决策', '约束与假设', '风险', '待澄清', '待办', '时间线', '术语'],

  // Skill：可以复用的做法。reads 声明运行时读哪些上下文，writes 写明产出写回哪里；auto 表示有触发条件、会自动运行。
  // src：builtin 内置、team 团队共享、mine 我自己沉淀。
  skills: [
    { id: 'SK-H1', stage: 0, src: 'builtin', fresh: true, name: '接手梳理', cmd: '/handover-intake', q: '接手一个项目时，把散落的资料整理成接手简报、项目记忆初稿和待澄清清单。', out: '接手简报、项目记忆初稿、待澄清清单', reads: [['资料', '本次导入的全部资料'], ['团队', '同事、术语'], ['我', '写作偏好']], writes: '项目记忆（待确认）、待澄清', steps: ['先估量资料数量和字数，超过阈值先问', '逐份读取，记下每条信息的出处位置', '按 10 个分区抽取候选条目，合并重复、标出矛盾', '生成一页纸接手简报', '按人整理待澄清问题，标出阻塞项'], built: true, runs: 3 },
    { id: 'SK-H2', stage: 0, src: 'builtin', fresh: true, name: '关键人地图', cmd: '/stakeholder-map', q: '这个项目里谁说了算、谁负责什么、谁需要被同步？', out: '「人」分区：角色、负责范围、拍板人', reads: [['资料', '妙记参会人、群消息'], ['团队', '同事']], writes: '项目记忆 · 人（待确认）', steps: ['从妙记和群消息里找出发言最多、拍板的人', '对照团队记忆里的同事信息', '写出角色、负责范围和沟通偏好'], built: true, runs: 2 },
    { id: 'SK-01', stage: 1, src: 'builtin', name: '问题澄清与定义', cmd: '/aipm-problem-definition', q: '谁在什么场景遇到什么问题？提出的是问题还是方案？', out: '问题定义卡', reads: [['项目', '概览、目标与范围'], ['资料', '访谈与反馈']], writes: '文档修订、项目记忆 · 目标与范围', steps: ['区分问题和方案', '写清谁、场景、问题、不是什么', '标出推断和未知'], built: true, runs: 6 },
    { id: 'SK-02', stage: 1, src: 'builtin', name: '用户分群与画像', cmd: '/aipm-user-segmentation', q: '先关注谁？使用者、买单者与验收者分别是谁？', out: '用户分群、画像与角色关系', reads: [['项目', '人、目标与范围'], ['资料', '访谈']], writes: '文档修订', steps: ['列出使用者、买单者、验收者', '按场景分群', '写出每类人的关键诉求和证据'], built: true, runs: 2 },
    { id: 'SK-03', stage: 1, src: 'builtin', name: '用户研究', cmd: '/aipm-user-research', q: '验证什么？找谁、问什么？回答能支持什么结论？', out: '调研计划、访谈提纲、调研结论', reads: [['项目', '待澄清、约束与假设'], ['资料', '访谈记录']], writes: '文档修订、项目记忆 · 决策（需确认）', steps: ['从待澄清和假设里选要验证的问题', '写访谈提纲', '访谈后整理原话和结论'], built: true, runs: 4 },
    { id: 'SK-06', stage: 1, src: 'builtin', name: '竞品分析与差异化', cmd: '/aipm-competitive-analysis', q: '为当前决定比较哪些产品？差异化有什么依据？', out: '竞品分析、差异化建议', reads: [['项目', '目标与范围、决策'], ['资料', '公开网页']], writes: '文档修订', steps: ['写清这次比较是为了哪个决定', '选 3–5 个产品', '按决定相关的维度对比，标出事实和推断'], built: true, runs: 3 },
    { id: 'SK-05', stage: 1, src: 'builtin', name: 'AI 产品拆解', cmd: '/aipm-product-teardown', q: '产品如何完成真实任务？哪些是事实、推断与未知？', out: '产品拆解报告与证据表', reads: [['资料', '公开网页、试用记录']], writes: '文档修订', steps: ['选一个真实任务', '记录产品完成任务的每一步', '分开事实、推断和未知'], built: true, runs: 1 },
    { id: 'SK-08', stage: 1, src: 'builtin', name: '项目立项论证', cmd: '/aipm-project-initiation', q: '值不值得投入？AI 是否适用？风险是否可控？', out: 'HTML 立项报告与决策摘要', reads: [['项目', '目标与范围、约束与假设、风险'], ['文档', '已定稿文档']], writes: '文档、项目记忆 · 决策（需确认）', steps: ['汇总问题、用户和市场证据', '评估 AI 是否适用', '写出投入、收益假设和风险'], built: true, runs: 1 },
    { id: 'SK-T1', stage: 1, src: 'team', by: '产品组 · 王蕾', ver: 'v2', name: '对齐会提纲（产品组版）', cmd: '/align-agenda', q: '和关键人对齐目标与范围前，准备一页提纲。', out: '对齐会提纲', reads: [['项目', '目标与范围、人、待澄清'], ['团队', '对齐会模板']], writes: '文档', steps: ['列出要对齐的 3 个问题', '每个问题写上现有说法和出处', '标出需要谁拍板'], built: true, runs: 2 },
    { id: 'SK-12', stage: 2, src: 'builtin', name: 'PRD 撰写与审查', cmd: '/aipm-prd-writing-review', q: '方案能否让研发实现、测试验收？', out: 'PRD、缺口与一致性检查', reads: [['项目', '目标与范围、决策、约束与假设'], ['文档', 'PRD 当前版本'], ['团队', 'PRD 评审清单'], ['我', '写作偏好']], writes: '文档修订', steps: ['按审查清单检查完整性、一致性、可测试性', '和项目记忆里已确认的决策、约束对照', '能起草的直接写修订'], built: true, runs: 9 },
    { id: 'SK-07', stage: 2, src: 'builtin', name: '需求优先级与版本范围', cmd: '/aipm-prioritization-scope', q: '先做什么？本版验证什么？明确不做什么？', out: '优先级建议、版本范围表', reads: [['项目', '目标与范围、需求池、约束与假设']], writes: '文档修订、项目记忆 · 目标与范围（需确认）', steps: ['列出候选需求和依据', '按目标和约束排序', '写清本版不做什么'], built: true, runs: 2 },
    { id: 'SK-09', stage: 2, src: 'builtin', name: '用户旅程与人机协作', cmd: '/aipm-journey-collaboration', q: '用户怎样完成任务？哪里确认？异常怎样处理？', out: '用户流程、人机分工、确认点', reads: [['项目', '人、约束与假设'], ['文档', 'PRD']], writes: '文档修订', steps: ['画出主流程', '标出 AI 做什么、人确认什么', '补异常路径'], built: true, runs: 2 },
    { id: 'SK-T2', stage: 2, src: 'team', by: '产品组 · 王蕾', ver: 'v3', name: 'PRD 评审清单（产品组版）', cmd: '/prd-review-team', q: 'PRD 进正式评审前，按产品组的清单过一遍。', out: '评审问题清单', reads: [['文档', 'PRD 当前版本'], ['团队', '评审规范']], writes: '评审面板（只读）', steps: ['逐条检查 24 项清单', '每个问题定位到章节', '标出阻塞项'], built: true, runs: 5 },
    { id: 'SK-15', stage: 2, src: 'builtin', name: 'AI 评测方案', cmd: '', q: '什么算好？如何测？结果能支持什么判断？', out: '评测标准、测试计划', reads: [], writes: '', steps: [], built: false, gap: '待补方法：评测口径与判定标准' },
    { id: 'SK-04', stage: 3, src: 'builtin', name: '需求整理与管理', cmd: '/aipm-requirements-management', q: '如何把反馈和发现变成可追踪的需求？', out: '需求池及状态更新', reads: [['项目', '目标与范围、待办'], ['资料', '会议与反馈']], writes: '项目记忆 · 需求池（需确认）', steps: ['收集新反馈', '合并重复、写清来源', '更新需求状态'], built: true, runs: 3 },
    { id: 'SK-P1', stage: 3, src: 'builtin', fresh: true, name: '会前一页纸', cmd: '/meeting-brief', auto: '会前 30 分钟', q: '开会前，把和参会人相关的决策、待办和要当面问的问题放在一页。', out: '会前一页纸（进收件箱）', reads: [['资料', '日历：会议和参会人'], ['项目', '决策、待办、待澄清、人']], writes: '收件箱（只读）', steps: ['读会议标题和参会人', '找出与参会人相关的决策、待办、待澄清', '写成一页纸'], built: true, runs: 14 },
    { id: 'SK-T3', stage: 3, src: 'team', by: '产品组', ver: 'v4', name: '会后纪要（产品组版）', cmd: '/meeting-minutes', auto: '妙记就绪后', q: '会后把一场会变成可以入库的结论、决策和待办。', out: '纪要草稿、决策候选、待办候选、上下文更新', reads: [['资料', '妙记'], ['项目', '全部分区（找新变化和冲突）'], ['团队', '纪要格式']], writes: '项目记忆（待确认）、冲突、待办（需确认）', steps: ['按议题分段提取结论，标注发言人和时间点', '区分已决定和待拍板', '待办写清责任人和截止日', '和项目记忆对比，只提出新增、变化和冲突'], built: true, runs: 11 },
    { id: 'SK-P3', stage: 3, src: 'team', by: '产品组', ver: 'v2', name: '周报（产品组格式）', cmd: '/weekly-report', auto: '每周五 17:00', q: '只用本周确认过的变化拼一份周报草稿。', out: '周报草稿', reads: [['项目', '本周的变化（只取已确认）'], ['团队', '周报格式'], ['我', '写作偏好']], writes: '周报文档（定稿要确认）', steps: ['汇总本周已确认的变化', '按团队格式写', '没确认的事只写在「待拍板」'], built: true, runs: 6 },
    { id: 'SK-P4', stage: 3, src: 'builtin', fresh: true, name: '上下文体检', cmd: '/context-check', auto: '每周一 09:00', q: '找出过期、没有出处或互相矛盾的项目记忆。', out: '体检清单（进收件箱）', reads: [['项目', '全部分区']], writes: '收件箱（只读）', steps: ['列出 30 天没更新的风险和待澄清', '列出没有出处的条目', '列出互相矛盾的条目'], built: true, runs: 4 },
    { id: 'SK-V1', stage: 4, src: 'builtin', fresh: true, name: '验收核对', cmd: '/acceptance-check', q: '按成功标准和定稿 PRD 逐项核对是否达到交付条件。', out: '上线验收清单', reads: [['项目', '目标与范围（成功标准）、决策'], ['文档', 'PRD 定稿']], writes: '文档修订', steps: ['从成功标准和 PRD 生成验收项', '每项写明依据', '核对结果填通过、不通过或豁免'], built: true, runs: 1 },
    { id: 'SK-16', stage: 4, src: 'builtin', name: '灰度与上线准备', cmd: '', q: '灰度怎么放量？出问题怎么回滚？', out: '灰度方案', reads: [], writes: '', steps: [], built: false, gap: '待补方法：灰度与回滚标准' },
    { id: 'SK-X1', stage: 5, src: 'builtin', fresh: true, name: '交接包', cmd: '/handover-pack', q: '把项目交给下一个人：从项目记忆生成交接简报和交接包。', out: '交接简报、交接包', reads: [['项目', '全部分区'], ['文档', '定稿文档'], ['资料', '资料清单']], writes: '导出文件（要确认）', steps: ['写一页纸交接简报', '列出未决事项和关键人', '按你的勾选打包'], built: true, runs: 1 },
    { id: 'SK-X2', stage: 5, src: 'builtin', fresh: true, name: '复盘', cmd: '/retro', q: '目标改过几次、为什么改？哪些假设被推翻？', out: '复盘', reads: [['项目', '决策、时间线、风险、约束与假设']], writes: '文档修订', steps: ['按时间线列出目标和范围的变化', '对照风险和假设', '写出可以复用的经验'], built: true, runs: 0 },
  ],

  projects: [
    {
      id: 'cs', name: '智能客服 Agent', emoji: '🎧', glyph: '客', color: '#a78bfa', stage: 2, stageNote: 'PRD v0.3 评审中', progress: 62,
      owner: '周宁', took: '10/12 从李然接手',
      health: 'risk', healthText: '有风险', goal: '让一线客服把订单、物流类重复咨询先交给 AI：首版只做查询、建议回复与转人工，11 月底灰度。',
      next: { label: 'PRD 评审会', when: '10/15 周四 14:00' }, last: '12 分钟前', since: '昨天 18:20',
      counts: { docs: 8, evidence: 9, todos: 5 },
      facts: [], risks: ['评测口径未定义，PRD 无法进入正式评审', '「自动退款」未拍板，影响 §3 与 §4.2'],
      skillState: {}, need: [],
      next3: [
        { text: '拍板「自动退款」', why: '周四评审前必须定，影响 PRD §3 与 §4.2', act: 'decide', arg: 'd1', icon: 'scale' },
        { text: '处理上线时间冲突', why: '立项报告写 11/28 灰度，王磊在群里说接口要到 12/05', act: 'conflict', arg: 'cs', icon: 'alert' },
        { text: '准备 14:00 评测口径对齐', why: 'PRD §5 阻塞项；已整理 3 个分歧点', act: 'open-doc', arg: 'eval', icon: 'target' },
      ],
      activity: [],
    },
    {
      id: 'mn', name: '会议纪要助手 2.0', emoji: '📝', glyph: '纪', color: '#38bdf8', stage: 1, stageNote: '用户访谈 3/6', progress: 38,
      owner: '周宁', took: '09/20 新建',
      health: 'ok', healthText: '正常', goal: '把会后整理纪要、派发待办的时间从 30 分钟降到 5 分钟。',
      next: { label: '用户访谈 #4', when: '今天 16:30' }, last: '1 小时前', since: '昨天 17:05',
      counts: { docs: 4, evidence: 6, todos: 3 },
      facts: [], risks: ['竞品已上线会后派发待办，差异化需要换角度'],
      skillState: {}, need: [],
      next3: [
        { text: '完成访谈 #4', why: '今天 16:30，提纲已就绪', act: 'meeting', arg: 'm4', icon: 'users' },
        { text: '决定是否追加销售样本', why: '明天前定，影响访谈排期', act: 'decide', arg: 'd3', icon: 'scale' },
      ],
      activity: [],
    },
    {
      id: 'kb', name: '企业知识库问答', emoji: '📚', glyph: '知', color: '#34d399', stage: 4, stageNote: '灰度评审', progress: 81,
      owner: '周宁', took: '08/02 新建',
      health: 'ok', healthText: '正常', goal: '员工用自然语言查制度与流程，答案可以追溯到原文。',
      next: { label: '灰度评审', when: '10/16 周五 10:00' }, last: '昨天', since: '10/09 18:00',
      counts: { docs: 2, evidence: 12, todos: 2 },
      facts: [], risks: ['灰度范围未定'],
      skillState: {}, need: [],
      next3: [
        { text: '拍板灰度范围', why: '周五灰度评审前定', act: 'decide', arg: 'd2', icon: 'scale' },
        { text: '按验收核对过一遍', why: '灰度评审需要验收清单', act: 'method', arg: 'SK-V1', icon: 'list' },
      ],
      activity: [],
    },
    {
      id: 'sales', name: '销售线索 Copilot', emoji: '💼', glyph: '销', color: '#f59e0b', stage: 0, stageNote: '刚开始', progress: 12,
      owner: '周宁', took: '10/09 新建',
      health: 'new', healthText: '新想法', goal: '帮销售从通话记录里自动识别高意向线索。',
      next: { label: '和销售总监聊需求', when: '10/14 周三' }, last: '3 天前', since: '10/09 17:00',
      counts: { docs: 1, evidence: 2, todos: 1 },
      facts: [], risks: [],
      skillState: {}, need: [],
      next3: [
        { text: '写项目起点（接手简报）', why: '从零开始的项目，接手简报就是起点', act: 'stage', arg: 'sales', icon: 'bulb' },
      ],
      activity: [],
    },
    // 自己沉淀的 Skill 草稿放在这里；不出现在项目列表里。
    { id: 'skills', name: '我的 Skill', emoji: '🧩', hidden: true, stage: 0, goal: '', next3: [], risks: [], counts: {}, health: 'ok', healthText: '' },
  ],

  docs: {
    cs: [
      { id: 'prd', name: 'PRD-智能客服Agent.md', type: 'md', status: '评审中', tone: 'warn', updated: '今天 10:58', skill: 'SK-12' },
      { id: 'cs-brief', name: '接手简报.md', type: 'md', status: '已定稿', tone: 'good', updated: '10/12', skill: 'SK-H1' },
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
    skills: [],
  },

  docExtra: {
    prd: ['v0.3', '首版只做查询、建议回复与转人工。§4.3 转人工触发条件待补，§5 评测口径未定。'],
    'cs-brief': ['v1.0', '10/12 从李然接手：首版范围已认可，退款边界和评测口径没定；周航是最终验收人。'],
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
  },

  // 每个项目在 6 个阶段里对应的主文档；null 表示还没写，可以从阶段条直接开始一起写。
  stageDocs: {
    cs: ['cs-brief', 'report', 'prd', null, null, null],
    mn: [null, 'mn-problem', null, null, null, null],
    kb: [null, null, 'kb-prd', null, 'kb-eval', null],
    sales: [null, null, null, null, null, null],
  },

  prd: `<h1>智能客服 Agent · PRD v0.3</h1>
<p class="meta">负责人 周宁（10/12 从李然接手）· 更新于 10/12 10:58 · 状态：评审中</p>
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
    'cs-brief': `<h1>接手简报 · 智能客服 Agent</h1><p class="meta">已定稿 v1.0 · 10/12 由「接手梳理」从 46 份资料生成，周宁逐节确认</p>
<h2>这是什么项目</h2><p>让一线客服把订单、物流类重复咨询先交给 AI：AI 查询并给出建议回复，客服确认后发送。</p>
<h2>为什么做</h2><p>9 月咨询中约 40% 是订单状态与物流查询，占用大量人力。</p>
<h2>现在到哪了</h2><p>立项报告已确认（研发 3 人 × 6 周）；PRD v0.2 在写，计划 11/28 灰度 10%。</p>
<h2>谁说了算</h2><ul><li>验收：客服主管 周航，对自动化动作保守</li><li>研发：王磊；算法：陈曦；设计：林悦</li><li>前任：李然，10/12 调岗到会员中心，可以约时间问立项前的背景</li></ul>
<h2>已经定下的</h2><ul><li>默认交互：AI 建议 + 客服确认后发送（10/06）</li><li>首版只接 Web 与 App 内 IM，不接电话（10/09）</li><li>首版覆盖 TOP 5 意图，原计划的 12 个已推翻（09/28）</li></ul>
<h2>还没定、要去问的</h2><ul><li>首版是否支持自动退款 —— 问周航</li><li>评测口径 —— 李然没来得及和陈曦对齐</li></ul>`,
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
        { k: 'B', t: '小额自动退款（阈值待定），其余转人工', why: '体验更好，但需要风控与财务确认；首版周期预计延长（待确认）。' },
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
        { text: '确认评测集 200 条样本口径', owner: '周宁 / 陈曦', due: '今天 14:00' },
        { text: '输出转人工交接界面草图', owner: '林悦', due: '10/15' },
        { text: '订单接口压测结果同步', owner: '王磊', due: '10/13' },
      ],
    },
    {
      id: 'p3', kind: 'evidence', project: 'cs', title: 'Nimbus Desk 更新 · 2 条可以写进项目记忆', file: '项目记忆', from: '资料 · Nimbus Desk 更新日志',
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
      id: 'm1', day: '今天', time: '09:30', end: '10:00', title: '客服 Agent 小组站会', project: 'cs', status: 'minuted', people: ['周宁', '王磊', '陈曦', '林悦'], length: '27 分钟',
      minutes: {
        summary: '评测集标注进度约 60%；订单接口压测明天出结果；转人工交接界面本周出草图。',
        conclusions: ['评测口径今天下午与算法单独对齐', '交接界面由林悦负责'],
        decisions: [], todos: [
          { text: '确认评测集 200 条样本口径', owner: '周宁 / 陈曦', due: '今天 14:00' },
          { text: '输出转人工交接界面草图', owner: '林悦', due: '10/15' },
          { text: '订单接口压测结果同步', owner: '王磊', due: '10/13' },
        ],
        questions: [], quotes: [],
      },
    },
    {
      id: 'm2', day: '今天', time: '10:30', end: '11:30', title: 'PRD v0.3 预评审', project: 'cs', status: 'minuted', people: ['周宁', '王磊', '陈曦', '林悦', '周航'], length: '58 分钟',
      minutes: {
        summary: '首版范围基本认可；转人工策略和评测口径是两大缺口；退款动作需要周宁在周四前拍板。',
        conclusions: ['首版范围（查询、建议、转人工）获得认可', '转人工需要补触发条件与交接内容', '§5 评测口径必须在正式评审前定义'],
        decisions: [{ text: '首版不做自动退款，退款类意图直接转人工', by: '周航提议 · 11:05', link: 'd1' }],
        todos: [
          { text: '补充 §4.3 转人工触发条件', owner: '周宁', due: '10/14' },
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
    { id: 'm3', day: '今天', time: '14:00', end: '15:00', title: '与算法对齐评测集口径', project: 'cs', status: 'upcoming', people: ['周宁', '陈曦'], prep: 'AI 已整理「评测口径草案」的 3 个分歧点' },
    { id: 'm4', day: '今天', time: '16:30', end: '17:15', title: '用户访谈 #4 · 项目经理', project: 'mn', status: 'upcoming', people: ['周宁', '受访者'], prep: '访谈提纲（用户研究方法）已就绪' },
    { id: 'm5', day: '10/09 周五', time: '15:00', end: '16:00', title: '知识库问答 · 离线评测复盘', project: 'kb', status: 'filed', people: ['周宁', '陈曦', '赵宁'], length: '52 分钟' },
    { id: 'm6', day: '10/09 周五', time: '10:00', end: '11:00', title: '产品周会', project: '', status: 'filed', people: ['产品组'], length: '61 分钟' },
    { id: 'm7', day: '10/08 周四', time: '16:00', end: '16:50', title: '用户访谈 #3 · 一线客服', project: 'mn', status: 'filed', people: ['周宁', '受访者'], length: '47 分钟' },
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
      html: `<h1>第 42 周周报 · 周宁</h1><p class="meta">10/12 – 10/16 · 草稿 · 自动汇总自 4 场会议、3 个项目、11 篇文档</p>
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
      html: `<h1>第 41 周周报 · 周宁</h1><p class="meta">10/05 – 10/09 · 已定稿</p><h2>一句话</h2><p>智能客服 Agent 完成立项并进入 PRD 撰写；知识库问答完成离线评测复盘。</p><h2>项目进展</h2><ul><li>智能客服 Agent：立项报告确认，首版 TOP 5 意图。</li><li>知识库问答：离线评测 86%，定位 3 类失败原因。</li><li>会议纪要助手 2.0：完成 3 场用户访谈。</li></ul>`,
    },
    W40: { label: '第 40 周', range: '09/28 – 10/02', state: 'final', note: '已定稿', html: `<h1>第 40 周周报 · 周宁</h1><p class="meta">09/28 – 10/02 · 已定稿</p><p>国庆前收尾：完成客服 Agent 问题定义与用户分群。</p>` },
  },
  weeklySources: [['会议', 4, 'calendar'], ['决策', 3, 'scale'], ['文档更新', 11, 'doc'], ['待办完成', '14/19', 'list']],

  // 自动运行：每一项都是「一个 Skill + 触发条件」，结果都进收件箱。资料同步不是 Skill，只刷新已绑定的只读来源。
  automations: [
    { id: 'a0', skill: '', name: '资料同步', desc: '刷新已绑定的飞书文档、群消息摘录和妙记（只读）', when: '每天 08:30', mode: 'auto', on: true, last: '今天 08:30 · 新增 9 条资料', next: '明天 08:30', reads: ['飞书文档', '飞书群', '飞书妙记'], icon: 'refresh' },
    { id: 'a1', skill: 'SK-P1', name: '会前一页纸', desc: '会前 30 分钟，按参会人整理相关决策、待办和要当面问的问题', when: '会前 30 分钟', mode: 'auto', on: true, last: '今天 10:00', next: '13:30', reads: ['飞书日历', '项目记忆'], icon: 'clock', running: 30, runningText: '为 14:00 评测口径对齐准备一页纸' },
    { id: 'a2', skill: 'SK-T3', name: '会后纪要（产品组版）', desc: '妙记就绪后生成纪要、决策和待办候选，并和项目记忆对比找出冲突', when: '妙记就绪后', mode: 'confirm', on: true, last: '今天 11:34 · 1 处冲突', next: '15:00 会议结束后', reads: ['飞书妙记', '项目记忆'], icon: 'mic' },
    { id: 'a3', skill: 'SK-T2', name: 'PRD 评审清单（产品组版）', desc: 'PRD 更新后按产品组清单检查缺口与一致性（只读）', when: 'PRD 更新后', mode: 'auto', on: true, last: '今天 10:58 · 5 个问题', next: '下次更新时', reads: ['项目文档', '团队记忆'], icon: 'shield' },
    { id: 'a4', skill: 'SK-P3', name: '周报（产品组格式）', desc: '只用本周已确认的变化拼周报草稿', when: '每周五 17:00', mode: 'confirm', on: true, last: '10/09 17:00', next: '10/16 17:00', reads: ['项目记忆', '团队记忆'], icon: 'report' },
    { id: 'a5', skill: 'SK-P4', name: '上下文体检', desc: '找出过期、没有出处或互相矛盾的项目记忆', when: '每周一 09:00', mode: 'auto', on: true, last: '今天 09:00 · 3 条待处理', next: '10/19 09:00', reads: ['项目记忆'], icon: 'target' },
  ],

  boundary: {
    auto: ['只读读取已绑定的飞书文档、妙记、日历、群消息', '从资料里抽取「待确认」条目（必须带出处）', '生成接手简报、会前一页纸、纪要、周报和复盘草稿'],
    confirm: ['把条目标为已确认、修改已确认条目、处理冲突', '接受文档修订、确认定稿', '绑定飞书群、导出交接包、定稿 Skill'],
    deny: ['向任何人发送消息', '写入飞书', '修改或删除导入的原始资料', '永久删除文件'],
  },

  connections: [
    { name: '飞书日历', state: '只读 · 已连接', ok: true, note: '同步于 11:38', icon: 'calendar' },
    { name: '飞书妙记', state: '只读 · 已连接', ok: true, note: '2 份新妙记', icon: 'mic' },
    { name: '飞书文档', state: '只读 · 已连接', ok: true, note: '关注 31 篇', icon: 'doc' },
    { name: '飞书群消息', state: '只读 · 已绑定 2 个群', ok: true, note: '只存摘录，不进交接包', icon: 'users' },
    { name: '本地文件与截图', state: '本机读取 · 截图本机文字识别', ok: true, note: '原件复制到 资料/', icon: 'folder' },
    { name: 'DeepSeek', state: '模型 · 正常', ok: true, note: 'DeepSeek-V41-Flash', icon: 'zap' },
    { name: '飞书消息与写入', state: '不开启', ok: false, note: '对外发送与写入一律禁止', icon: 'lock' },
  ],

  // 记忆分三层：我（个人偏好，只在本机、永不进交接包）、团队（团队包，同事之间共享）、项目（ctx，按 10 个分区）。
  mem: {
    me: [
      { id: 'u1', kind: '写作偏好', text: 'PRD 按审查清单的结构写：先范围，再流程，再异常与指标', src: '你改 PRD v0.2 时 · 10/08' },
      { id: 'u2', kind: '写作偏好', text: '周报控制在一屏，先写结论再写进展', src: '你改第 40 周周报时 · 10/02' },
      { id: 'u3', kind: '工作规则', text: '关键判断由我拍板，AI 只给建议和依据', src: '首次引导时设置' },
      { id: 'u10', kind: '工作规则', text: '纪要里的待办要写清责任人和截止日', src: '你在 10/09 的对话里说的' },
      { id: 'u5', kind: '关注范围', text: '竞品只盯客服 SaaS、会议纪要、企业知识库三条线', src: '对话 · 10/06' },
      { id: 'u11', kind: '沟通习惯', text: '给研发的问题先写结论，再写背景', src: '你改待澄清问题时 · 10/12' },
    ],
    team: [
      { id: 'g1', kind: '同事', text: '王磊：研发负责人，关注接口与异常路径', src: '团队包 · 产品组 v3' },
      { id: 'g2', kind: '同事', text: '陈曦：算法，负责评测集与模型效果', src: '团队包 · 产品组 v3' },
      { id: 'g3', kind: '同事', text: '周航：客服主管，对自动化动作保守', src: '团队包 · 产品组 v3' },
      { id: 'g4', kind: '同事', text: '林悦：设计，负责转人工交接界面', src: '团队包 · 产品组 v3' },
      { id: 'g5', kind: '同事', text: '李然：原智能客服 Agent PM，10/12 调岗到会员中心', src: '交接包 · 10/12' },
      { id: 'g6', kind: '规范', text: 'PRD 进正式评审前必须过「PRD 评审清单（产品组版）」', src: '团队包 · 产品组 v3' },
      { id: 'g7', kind: '规范', text: '证据要标注事实、推断、未知，不编造数字', src: '团队包 · 产品组 v3' },
      { id: 'g8', kind: '术语', text: '「灰度」默认指按用户 ID 尾号放量', src: '团队包 · 产品组 v3' },
      { id: 'g9', kind: '模板', text: '周报按「一句话 → 项目进展 → 决策 → 风险 → 下周」写', src: '团队包 · 产品组 v3' },
    ],
    pending: [
      { id: 'q1', project: 'cs', sec: '决策', text: '转人工时要同步对话摘要和已查询的订单信息', src: '妙记 · PRD v0.3 预评审 11:02' },
      { id: 'q2', project: 'mn', sec: '目标与范围', text: '首版目标用户先聚焦项目经理，销售是否纳入待访谈后再定', src: '主线对话 · 今天 10:20' },
    ],
  },

  // 项目记忆。st：ok 已确认、infer 推断、conflict 有冲突、stale 已过时。sid 指向 sources 里的资料，用来定位出处。
  ctx: {
    cs: [
      { id: 'c-o1', sec: '概览', st: 'ok', text: '让一线客服把订单、物流类重复咨询先交给 AI：首版只做查询、建议回复与转人工', src: '立项报告 v1.0', sid: 's-report' },
      { id: 'c-o2', sec: '概览', st: 'ok', text: '现状：PRD v0.3 完成预评审，周四 10/15 正式评审', src: '妙记 · PRD v0.3 预评审', sid: 's-m2' },
      { id: 'c-g1', sec: '目标与范围', st: 'ok', text: '首版只接 Web 与 App 内 IM，不接电话', src: '决策 · 10/09', sid: 's-hand' },
      { id: 'c-g2', sec: '目标与范围', st: 'ok', text: '首版覆盖 TOP 5 意图，约占 70% 咨询', src: '决策 · 09/28', sid: 's-hand' },
      { id: 'c-g0', sec: '目标与范围', st: 'stale', text: '首版覆盖全部 12 个意图', src: '立项前方案 · 09/20 · 被 09/28 的决策替代', sid: 's-hand' },
      { id: 'c-g3', sec: '目标与范围', st: 'infer', text: '成功标准：建议采纳率、平均处理时长（基线待补）', src: 'PRD v0.3 §7', sid: 's-prd' },
      { id: 'c-p1', sec: '人', st: 'ok', text: '周航（客服主管）：最终验收人，对自动化动作保守', src: '交接包 · 李然', sid: 's-hand' },
      { id: 'c-p2', sec: '人', st: 'ok', text: '王磊（研发）、陈曦（算法）、林悦（设计）', src: '妙记 · 4 场会议', sid: 's-m1' },
      { id: 'c-p3', sec: '人', st: 'ok', text: '李然（前任 PM）：已调岗到会员中心，立项前的背景可以问他', src: '交接包 · 10/12', sid: 's-hand' },
      { id: 'c-d1', sec: '决策', st: 'ok', text: '默认交互：AI 建议 + 客服确认后发送（周航要求保留人工把关）', src: '决策 · 10/06', sid: 's-int2' },
      { id: 'c-d2', sec: '决策', st: 'infer', text: '转人工时同步对话摘要和已查询的订单信息，避免用户重复描述', src: '妙记 · PRD v0.3 预评审 11:02', sid: 's-m2' },
      { id: 'c-c1', sec: '约束与假设', st: 'ok', text: '涉及金额的动作必须有人工确认', src: '访谈 #2 · 周航', sid: 's-int2' },
      { id: 'c-c2', sec: '约束与假设', st: 'infer', text: '假设：首版只做查询与建议，就能覆盖主要人力成本', src: '客服后台导出 · 9 月', sid: 's-data' },
      { id: 'c-r1', sec: '风险', st: 'ok', text: '评测口径未定义，PRD 无法进入正式评审', src: 'PRD 评审清单 · 10:58', sid: 's-prd' },
      { id: 'c-r2', sec: '风险', st: 'infer', text: '评测集标注人力缺约 2 人日', src: '群消息 · 10/11 陈曦', sid: 's-grp' },
      { id: 'c-q1', sec: '待澄清', st: 'ok', text: '首版是否支持「自动退款」？', ask: '周航', block: '阻塞 PRD §3、§4.2', decide: 'd1', src: '妙记 · PRD v0.3 预评审 11:05', sid: 's-m2' },
      { id: 'c-q2', sec: '待澄清', st: 'ok', text: '评测口径：样本来源、判定标准、评测人', ask: '陈曦', block: '阻塞 PRD §5', src: '截图 · 李然微信交接', sid: 's-shot' },
      { id: 'c-q3', sec: '待澄清', st: 'infer', text: '转人工后，是否把 AI 建议同步给人工客服？', ask: '林悦、周航', src: '妙记 · PRD v0.3 预评审 11:20', sid: 's-m2' },
      { id: 'c-q4', sec: '待澄清', st: 'ok', text: '退款类咨询占比是多少？', ask: '王磊（拉 9 月工单分类）', src: '接手简报', sid: 's-hand' },
      { id: 'c-t1', sec: '时间线', st: 'ok', text: '09/26 问题定义卡定稿 · 10/09 立项报告确认 · 10/12 周宁接手', src: '交接包 · 10/12', sid: 's-hand' },
      { id: 'c-t2', sec: '时间线', st: 'conflict', text: '11/28 灰度 10%', src: '立项报告 v1.0', sid: 's-report', vs: { text: '订单接口改造排到 12/05，灰度顺延一周', src: '群消息 · 10/11 21:40 王磊', sid: 's-grp' } },
      { id: 'c-w1', sec: '术语', st: 'ok', text: '「建议采纳率」：客服未修改直接发送的比例', src: 'PRD v0.3 §7', sid: 's-prd' },
      { id: 'c-w2', sec: '术语', st: 'infer', text: 'TOP 5 意图：订单状态、物流进度、物流异常、修改地址、发票', src: '客服后台导出 · 9 月', sid: 's-data' },
    ],
    mn: [
      { id: 'n1', sec: '概览', st: 'ok', text: '把会后整理纪要、派发待办的时间从 30 分钟降到 5 分钟', src: '问题定义卡 v1.0' },
      { id: 'n2', sec: '决策', st: 'ok', text: '「会后派发待办」是访谈里最高频的诉求，作为首版核心', src: '访谈 #1-#3' },
      { id: 'n3', sec: '待澄清', st: 'ok', text: '是否追加 2 位销售做访谈？', ask: '你拍板', decide: 'd3', src: '待拍板 · 10/13' },
      { id: 'n4', sec: '风险', st: 'infer', text: 'EchoNote 已上线会后自动派发待办，差异化要换角度', src: 'EchoNote 产品博客' },
    ],
    kb: [
      { id: 'k1', sec: '目标与范围', st: 'ok', text: '答案必须可以追溯到原文段落', src: 'PRD v1.2 · 已定稿' },
      { id: 'k2', sec: '决策', st: 'ok', text: '离线评测 89%，失败集中在表格、跨文档和过期制度', src: '离线评测复盘 · 已定稿' },
      { id: 'k3', sec: '待澄清', st: 'ok', text: '灰度范围：先开放 2 个部门，还是全员？', ask: '你拍板', decide: 'd2', src: '灰度评审议程' },
    ],
    sales: [
      { id: 's1', sec: '待澄清', st: 'ok', text: '「高意向」的判断标准还没有人说清楚', ask: '销售总监', src: '想法记录 v0.1' },
    ],
  },

  // 资料：导入的原始输入，只读。refs 是被项目记忆引用的次数。
  sources: {
    cs: [
      { id: 's-hand', kind: 'pack', title: '交接包 · 李然 · 10/12', meta: '导入的交接包 · 含 12 份文档', quote: '立项前和客服中心谈过三轮，周航是最终验收人；电话渠道在 10/09 明确不做。', at: '交接简报 · 谁说了算', refs: 7 },
      { id: 's-report', kind: 'doc', title: '立项报告.html', meta: '项目文档 · 已定稿 v1.0', quote: '建议立项：研发 3 人 × 6 周，首版聚焦查询、建议与转人工；计划 11/28 灰度 10%。', at: '第 3 页 · 排期', refs: 3 },
      { id: 's-m2', kind: 'minutes', title: '妙记 · PRD v0.3 预评审', meta: '10/12 10:30 · 58 分钟 · 飞书只读', quote: '退款这种事首版先别让 AI 碰，直接转人工最稳。', at: '11:05 · 周航', refs: 5 },
      { id: 's-m1', kind: 'minutes', title: '妙记 · 客服 Agent 小组站会', meta: '10/12 09:30 · 27 分钟 · 飞书只读', quote: '交接界面这周我出草图。', at: '09:41 · 林悦', refs: 2 },
      { id: 's-grp', kind: 'chat', title: '飞书群 · 客服 Agent 项目群', meta: '已绑定 · 只读 · 只存摘录', quote: '订单接口改造排期排到 12/05 了，灰度可能要顺延一周。', at: '10/11 21:40 · 王磊', refs: 2 },
      { id: 's-int2', kind: 'doc', title: '访谈纪要合集.md · 访谈 #2', meta: '项目文档', quote: '最怕 AI 自己给用户退钱，出了问题是我们背锅。', at: '10/08 · 周航', refs: 2 },
      { id: 's-data', kind: 'file', title: '客服后台导出-9月.xlsx', meta: '本地文件 · 资料/', quote: '9 月咨询 18,240 条，其中订单状态与物流查询 7,310 条（约 40%）。', at: '汇总页 B3:B9', refs: 2 },
      { id: 's-prd', kind: 'doc', title: 'PRD-智能客服Agent.md', meta: '项目文档 · v0.3', quote: '§7 指标：建议采纳率、平均处理时长、客户满意度。', at: '§7', refs: 3 },
      { id: 's-shot', kind: 'image', title: '截图 · 李然微信交接 3/4', meta: '粘贴的截图 · 本机文字识别', quote: '评测口径我没来得及和陈曦对齐，这块要你接着推。', at: '第 3 张', refs: 1 },
      { id: 's-nimbus', kind: 'web', title: 'Nimbus Desk 更新日志', meta: '公开网页 · 今天 09:00', quote: 'Agent 2.0：退款与补偿默认需要客服二次确认。', at: '2.0 发布说明', refs: 0 },
    ],
  },

  // 自上次以来：上下文的变化日志（这里只放最近几条）。op：+ 新增、~ 修改、! 冲突。
  changes: {
    cs: [
      { op: '!', sec: '时间线', text: '上线时间有两种说法：11/28 vs 12/05', src: '群消息 · 王磊 10/11 21:40', act: 'conflict' },
      { op: '+', sec: '待澄清', text: '转人工后是否同步 AI 建议给人工客服', src: '妙记 · 预评审 11:20' },
      { op: '+', sec: '决策', text: '转人工同步对话摘要和订单信息（待确认）', src: '妙记 · 预评审 11:02' },
      { op: '~', sec: '风险', text: '标注人力缺约 2 人日', src: '群消息 · 陈曦 10/11' },
      { op: '+', sec: '人', text: '林悦负责转人工交接界面', src: '妙记 · 站会 09:41' },
    ],
    mn: [{ op: '+', sec: '风险', text: 'EchoNote 上线会后自动派发待办', src: '公开网页 · 昨天' }],
    kb: [],
    sales: [],
  },

  // 接手演示：从资料到接手简报。完成后建出「工单智能分派」项目。
  takeover: {
    name: '工单智能分派', from: '李然', fromNote: '已调岗到会员中心，可以约 30 分钟',
    sources: [
      { id: 'k1', icon: 'folder', title: '本地文件夹 · 工单分派-交接', meta: '18 份 · Word、PDF、Excel；2 个 .sketch 文件格式不支持', n: 18, on: true },
      { id: 'k2', icon: 'doc', title: '飞书文件夹 · 工单智能分派', meta: '25 篇文档 · 只读', n: 25, on: true },
      { id: 'k3', icon: 'mic', title: '飞书妙记 · 近 90 天 · 关键词「分派」', meta: '12 场会议', n: 12, on: true },
      { id: 'k4', icon: 'users', title: '飞书群 · 工单分派项目群', meta: '近 90 天约 3,200 条 · 只存与项目相关的摘录', n: 3200, on: true, bind: true },
      { id: 'k5', icon: 'users', title: '飞书群 · 分派算法小组', meta: '近 90 天约 600 条', n: 600, on: false, bind: true },
      { id: 'k6', icon: 'chat', title: '粘贴 · 李然的微信交接（截图 4 张）', meta: '本机文字识别，截图不出本机', n: 4, on: true },
      { id: 'k7', icon: 'calendar', title: '飞书日历 · 标题含「分派」的会议', meta: '未来 3 场', n: 3, on: true },
    ],
    estimate: '约 58 万字 · 预计 6 分钟 · 超过 20 万字的导入会先问你',
    brief: [
      ['这是什么项目', '把客服工单按问题类型和技能组自动分派，减少主管手动分单。'],
      ['为什么做', '高峰期主管每天手动分单约 2 小时，错分率约 12%，二次转派拉长了处理时长。'],
      ['现在到哪了', 'v1 规则分派已上线 2 个技能组；v2 模型分派完成离线评测（准确率 86%），灰度方案没定。'],
      ['谁说了算', '验收：客服运营负责人孟楠；研发：赵宇；算法：陈曦；前任 PM：李然（已调岗，可约）。'],
    ],
    decisions: ['v2 先覆盖售后与物流 2 个技能组（07/18 评审）', '模型置信度低于 0.6 时回落到规则分派（08/02）', '不做跨渠道合并工单（08/20，范围外）'],
    risks: ['灰度方案没定，研发排期只到 11 月中', '错分的兜底流程只在群里讨论过，没写进文档'],
    conflicts: [['灰度比例', 'PRD v1.3 写 10%', '群消息里孟楠说先 5%'], ['准确率口径', '评测报告按「首次分派正确」', '周会妙记说按「24 小时内未转派」']],
    draft: [
      { sec: '概览', text: '把客服工单按问题类型和技能组自动分派，减少主管手动分单', src: 'PRD v1.3 §1' },
      { sec: '目标与范围', text: 'v2 先覆盖售后与物流 2 个技能组', src: '妙记 · 07/18 评审 23:10' },
      { sec: '目标与范围', text: '不做跨渠道合并工单', src: '妙记 · 08/20 周会' },
      { sec: '人', text: '孟楠（客服运营负责人）：验收人', src: '群消息 · 08/03 李然' },
      { sec: '人', text: '赵宇（研发）、陈曦（算法）', src: '妙记 · 6 场会议' },
      { sec: '决策', text: '置信度低于 0.6 时回落到规则分派', src: '妙记 · 08/02 方案会 41:20' },
      { sec: '约束与假设', text: '研发排期只到 11 月中', src: '群消息 · 10/08 赵宇' },
      { sec: '风险', text: '错分兜底流程没有写进文档', src: '截图 · 李然微信交接 2/4' },
      { sec: '待澄清', text: '灰度先 5% 还是 10%？', src: 'PRD v1.3 vs 群消息 09/30' },
      { sec: '时间线', text: '07/18 v2 方案评审 · 08/02 回落策略确定 · 09/26 离线评测 86%', src: '妙记与评测报告' },
      { sec: '术语', text: '「技能组」：按问题类型划分的客服小组，共 6 个', src: '交接文档 · 背景.docx' },
    ],
    questions: [
      { who: '李然（前任，已调岗）', items: [['为什么 v2 只覆盖售后与物流？其他技能组卡在哪？', false], ['错分兜底流程当时和孟楠口头约定了什么？', true]] },
      { who: '孟楠（验收）', items: [['灰度先 5% 还是 10%？PRD 和群消息说法不一致', true], ['v2 验收用哪个准确率口径？', true]] },
      { who: '赵宇（研发）', items: [['11 月中之后能不能留出灰度改造的排期？', false]] },
      { who: '陈曦（算法）', items: [['离线评测 86% 用的是哪个口径？样本取自哪段时间？', false]] },
    ],
  },

  // 交接包可选内容；第三项是默认值。
  handover: [
    ['交接简报', '一页纸：现状、未决事项、关键人、关键决策和理由、第一周建议做什么', true, 'doc'],
    ['项目记忆', '全部条目、可信度和出处', true, 'brain'],
    ['定稿文档与历史版本', '4 份定稿、11 个历史版本', true, 'check'],
    ['资料原件', '本地文件、飞书快照、截图；38 MB', true, 'folder'],
    ['群消息摘录', '涉及群里其他人的发言，默认不带', false, 'users'],
    ['变化日志', '每条上下文什么时候、因为什么改过', true, 'list'],
    ['项目对话记录', '你和助手的对话，默认不带', false, 'chat'],
    ['关于我', '个人偏好，永远不进交接包', false, 'lock', true],
  ],

  docChats: {
    'doc:prd': [
      { role: 'user', text: '把预评审里提到的转人工问题补进 §4.3' },
      { role: 'ai', skill: 'SK-12', steps: ['读取 妙记 · PRD v0.3 预评审', '应用上下文 · 约束：涉及金额的动作必须有人工确认'], html: '<p>§4.3 改好了，左边绿色是新增：补了「连续 2 轮未解决」和「涉及金额或投诉」两类触发，以及转人工时要交接的内容。</p><p>排队等待的阈值我没替你定，写成了「待周航确认」。你逐条看，没问题就接受。</p>' },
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
