import { MASTER_DATAPOINTS, STATIC_FAQ, UNIT_FACTORS, FRAMEWORKS, dpMatchesFrameworkCode } from './data.js';
import { getEffectiveDp, syncDelegatedParents } from './engine.js';

// 11 个二级议题域（严格对齐 513 项通用底表）
export const MATERIALITY_TOPIC_META = [
  { id: 'E1', pillar: 'E', name: '应对气候变化（E1）', defaultQuadrant: 'Q1', statutoryA: true },
  { id: 'E2', pillar: 'E', name: '污染防治与环境合规（E2）', defaultQuadrant: 'Q1', statutoryA: true },
  { id: 'E3', pillar: 'E', name: '资源利用与循环经济（E3）', defaultQuadrant: 'Q1', statutoryA: true },
  { id: 'E4', pillar: 'E', name: '环境与生物多样性（E4）', defaultQuadrant: 'Q4', statutoryA: true },
  { id: 'S1', pillar: 'S', name: '员工与人力资本（S1）', defaultQuadrant: 'Q1', statutoryA: true },
  { id: 'S2', pillar: 'S', name: '责任供应链管理（S2）', defaultQuadrant: 'Q2', statutoryA: true },
  { id: 'S3', pillar: 'S', name: '产品责任与客户服务（S3）', defaultQuadrant: 'Q2', statutoryA: true },
  { id: 'S4', pillar: 'S', name: '社区投资与社会贡献（S4）', defaultQuadrant: 'Q3', statutoryA: false },
  { id: 'G1', pillar: 'G', name: 'ESG管治与信息披露（G1）', defaultQuadrant: 'Q1', statutoryA: true },
  { id: 'G2', pillar: 'G', name: '公司治理（G2）', defaultQuadrant: 'Q2', statutoryA: true },
  { id: 'G3', pillar: 'G', name: '商业道德与合规（G3）', defaultQuadrant: 'Q2', statutoryA: true }
];

// 核心必披指标白名单（用于 CORE_ESSENTIAL 精准部门收资模式，精准对应各部门真实填报体量）
export const CORE_ESSENTIAL_CODES = [
  // E1 气候变化
  'E1.1.1-01', 'E1.2.1-01', 'E1.2.2-01', 'E1.2.2-02', 'E1.3.1-01',
  // E2 污染防治
  'E2.1.1-01', 'E2.2.1-01', 'E2.3.1-04',
  // E3 资源与能源
  'E3.1.2-06', 'E3.1.2-09', 'E3.2.1-01', 'E3.3.1-01',
  // E4 生物多样性
  'E4.1.2-01',
  // S1 员工与人力资本
  'S1.1.2-01', 'S1.1.2-03', 'S1.2.1-01', 'S1.3.1-01', 'S1.4.1-01',
  // S2 供应链
  'S2.1.1-01', 'S2.1.4-01', 'S2.2.1-01',
  // S3 产品责任
  'S3.1.1-01', 'S3.2.1-01',
  // S4 社区
  'S4.1.1-01',
  // G1-G3 治理与道德
  'G1.1.1-01', 'G2.1.1-01', 'G3.1.1-01', 'G3.2.1-01'
];

// 需要按分子公司/基地分拆填报的典型运营指标前缀/编码
const MULTI_ORG_CODES = new Set([
  'E3.1.2-06', 'E3.1.2-09', 'E2.3.1-04', 'E2.1.1-01', 'E2.2.1-01',
  'E3.2.1-01', 'E1.2.2-01', 'E1.2.2-02', 'S1.3.1-01', 'S1.1.2-01', 'S1.1.2-03'
]);

// 按企业真实部门列表智能映射 513 底表的 defaultDept
export function mapDefaultDeptToBatchDept(defaultDeptName, batchDepts) {
  if (!batchDepts || batchDepts.length === 0) return { id: 'DEPT-GEN', name: defaultDeptName || '综合统筹部', owner: '待指定' };
  const exact = batchDepts.find(d => d.name === defaultDeptName);
  if (exact) return exact;
  const kw = String(defaultDeptName || '');
  const rules = [
    { match: /EHS|安环|环保|生产/, target: /EHS|安环|环保|生产|制造/ },
    { match: /人力|员工|人事/, target: /人力|人事|综合/ },
    { match: /采购|供应/, target: /采购|供应/ },
    { match: /董事|治理|法务|证券/, target: /董事|董秘|法务|合规|风控/ },
    { match: /行政|后勤|总务/, target: /行政|后勤|综合/ },
    { match: /品控|客服|研发|质量/, target: /品控|质量|研发|EHS|生产/ }
  ];
  for (const r of rules) {
    if (r.match.test(kw)) {
      const found = batchDepts.find(d => r.target.test(d.name));
      if (found) return found;
    }
  }
  return batchDepts[0];
}

function buildDefaultInsights(scale, batch) {
  const ehsDept = mapDefaultDeptToBatchDept('EHS安环部', batch.departments);
  const purDept = mapDefaultDeptToBatchDept('采购部', batch.departments);
  const bodDept = mapDefaultDeptToBatchDept('董事会办公室', batch.departments);
  const hrDept = mapDefaultDeptToBatchDept('人力资源部', batch.departments);

  if (scale === 'small') {
    return [
      {
        id: 'INS-SM-1',
        category: 'TODO_MERGE',
        title: '合并访谈待补项：一级供应商 ESG 行为准则签署台账',
        dpCode: 'S2.1.4-01',
        deptId: purDept.id,
        deptName: purDept.name,
        sheetType: 'QUANT',
        sourceRef: 'TODO-PUR-01（采购部周经理）',
        guidanceOverride: '【访谈待补融合】采购部周经理在访谈中承诺补交 2026 年一级供应商 ESG 行为准则签署率及盖章台账，请核实精确家数与比例并附签署清单。',
        appendEvidence: '2026年一级供应商ESG行为准则签署台账（采购部周经理承诺补交）',
        priority: 'P0',
        enabled: true
      },
      {
        id: 'INS-SM-2',
        category: 'FACT_VERIFY',
        title: '核实口头数据：注塑车间空压机节能改造年节电约 12 万度',
        dpCode: 'E3.1.2-06',
        deptId: ehsDept.id,
        deptName: ehsDept.name,
        sheetType: 'QUANT',
        sourceRef: 'MIN-EHS-01（安环生产部陈工）',
        guidanceOverride: '【核实访谈口头数】访谈提及2026年Q2完成注塑车间空压机变频改造（口头估算年节电约12万度），请以1—12月供电局结算单核实厂区精确外购电量。',
        appendEvidence: '2026年1—12月供电局电费结算单PDF及空压机节能验收单',
        priority: 'P0',
        enabled: true
      },
      {
        id: 'INS-SM-3',
        category: 'NA_PREJUDGE',
        title: '不适用预判：厂区位于合规园区、不涉及生态保护红线',
        dpCode: 'E4.1.2-01',
        deptId: ehsDept.id,
        deptName: ehsDept.name,
        sheetType: 'QUAL',
        sourceRef: 'MIN-EHS-02 / 第七条路由',
        guidanceOverride: '【访谈预判不适用】访谈初步确认星辰精密厂区位于标准工业园区，周边无自然保护区或生态红线，仅需勾选确认无例外情况并附园区环评批复。',
        appendEvidence: '工业园区规划环评批复复印件（如有）',
        priority: 'P2',
        enabled: true
      }
    ];
  }

  // 中型（绿源智造，精准还原需求文档表 2A / 2B 全案例）与大型集团默认洞察
  return [
    {
      id: 'INS-MD-1',
      category: 'FACT_VERIFY',
      title: '核实口头数：苏州一/二厂屋顶光伏全年发电约 380–390 万度',
      dpCode: 'E3.1.2-09',
      deptId: ehsDept.id,
      deptName: ehsDept.name,
      sheetType: 'QUANT',
      sourceRef: 'MIN-EHS-01 / TODO-EHS-03（设备科小王）',
      guidanceOverride: '【核实访谈口头数】访谈提及苏州一/二厂屋顶光伏去年底并网，口头估算全年发电约380—390万度，请核对抄表台账填报精确值（切勿与外购电网电量重复统计）。',
      appendEvidence: '光伏并网抄表台账及电网结算单（访谈承诺由设备科小王提供）',
      priority: 'P1',
      enabled: true
    },
    {
      id: 'INS-MD-2',
      category: 'HIGHLIGHT_ADD',
      title: '访谈重点增补（定量）：主力出口产品 TUV 碳足迹值（2 款主打型号）',
      dpCode: 'IND-E-EXT01',
      customName: '主力出口产品碳足迹值（TUV认证）',
      pillar: 'E',
      level2Id: 'E1',
      stdUnit: 'kgCO2e/台',
      allowedUnits: ['kgCO2e/台', 'tCO2e/台'],
      aggRule: 'LATEST',
      fillHint: '型号A：[待填]\n型号B：[待填]',
      deptId: ehsDept.id,
      deptName: ehsDept.name,
      sheetType: 'QUANT',
      sourceRef: 'MIN-EHS-03 / TODO-EHS-05（亮点增补）',
      guidanceOverride: '【访谈重点增补】访谈确认已完成2款出口欧洲主打型号产品碳足迹核算并获TUV认证，请填报具体型号名称及单件产品碳足迹值（kgCO2e/台）。',
      appendEvidence: '2款主力出口型号TUV产品碳足迹认证证书及核查报告扫描件PDF',
      priority: 'HIGHLIGHT',
      enabled: true
    },
    {
      id: 'INS-MD-3',
      category: 'FACT_VERIFY',
      title: '结合访谈重点：华东高温错峰生产应急举措与 2027–2030 双碳规划',
      dpCode: 'E1.3.1-01',
      deptId: ehsDept.id,
      deptName: ehsDept.name,
      sheetType: 'QUAL',
      sourceRef: 'GAP-E-01 / A股第22条',
      guidanceOverride: '【结合访谈重点】访谈提及2026年7月华东高温期间通过错峰生产未造成停工，请补充具体应急调度举措及2027—2030年阶段性节能降碳与范围1+2绝对减排目标规划。',
      appendEvidence: '《极端天气/突发环境事件应急预案》、公司《双碳规划方案》（如有）',
      priority: 'P0',
      enabled: true
    },
    {
      id: 'INS-MD-4',
      category: 'TODO_MERGE',
      title: '核实访谈信息 + 补交证书：ISO 14001/45001 年审及常州 2027 Q2 取证计划',
      dpCode: 'E2.1.1-01',
      deptId: ehsDept.id,
      deptName: ehsDept.name,
      sheetType: 'QUAL',
      sourceRef: 'EcoVadis / CSA / TODO-EHS-02',
      guidanceOverride: '【核实访谈信息】访谈确认苏州、合肥基地已通过ISO 14001/45001年审，常州车间计划2027年Q2取证，请确认上述表述准确性并补传有效期内完整证书。',
      appendEvidence: '苏州、合肥基地有效期内ISO 14001与ISO 45001证书完整扫描件PDF',
      priority: 'P0',
      enabled: true
    },
    {
      id: 'INS-MD-5',
      category: 'HIGHLIGHT_ADD',
      title: '访谈重点增补（定性）：涂装车间烘干炉余热回收标杆改造案例',
      dpCode: 'IND-E-EXT02',
      customName: '涂装车间余热回收标杆案例',
      pillar: 'E',
      level2Id: 'E3',
      deptId: ehsDept.id,
      deptName: ehsDept.name,
      sheetType: 'QUAL',
      sourceRef: 'MIN-EHS-04 / TODO-EHS-04（年度专题）',
      guidanceOverride: '【访谈重点亮点】访谈提及2026年5月涂装烘干炉余热回收改造（口头估算投资80万、年省燃气费60余万），请补充精确投资额、年节约天然气立方米数及折合减碳吨数。',
      appendEvidence: '《涂装车间余热回收技改结项验收PPT》及改造前后现场高清照片（2—3张）',
      priority: 'HIGHLIGHT',
      enabled: true
    },
    {
      id: 'INS-MD-6',
      category: 'NA_PREJUDGE',
      title: '访谈预判不适用：生物多样性保护（工业园区无生态红线，A股第七条兜底）',
      dpCode: 'E4.1.2-01',
      deptId: ehsDept.id,
      deptName: ehsDept.name,
      sheetType: 'QUAL',
      sourceRef: 'MIN-EHS-05 / A股第七条路由',
      guidanceOverride: '【访谈预判不适用】访谈初步确认各生产基地均位于合规工业园区、不涉及生态红线，仅需确认是否无例外情况并附园区环评批复作为A股第七条不适用依据。',
      appendEvidence: '各基地工业园区规划环评合规证明（如有）',
      priority: 'P2',
      enabled: true
    },
    {
      id: 'INS-MD-7',
      category: 'TODO_MERGE',
      title: '合并访谈待补项：一级供应商行为准则签署台账与现场审核记录',
      dpCode: 'S2.1.4-01',
      deptId: purDept.id,
      deptName: purDept.name,
      sheetType: 'QUANT',
      sourceRef: 'TODO-PUR-01（采购部孙经理）',
      guidanceOverride: '【访谈待补融合】采购与供应链部孙经理在访谈中承诺补交2026年一级供应商行为准则签署台账及高风险供应商ESG现场审核记录，请一并填报比例并上传台账。',
      appendEvidence: '2026年供应商行为准则签署台账及年度ESG审核报告汇总',
      priority: 'P0',
      enabled: true
    },
    {
      id: 'INS-MD-8',
      category: 'TODO_MERGE',
      title: '合并访谈待补项：2026年董事会审议 ESG 议案摘要与会议决议',
      dpCode: 'G1.1.1-01',
      deptId: bodDept.id,
      deptName: bodDept.name,
      sheetType: 'QUAL',
      sourceRef: 'TODO-BOD-01（董秘办刘经理）',
      guidanceOverride: '【访谈待补融合】董秘办访谈确认本年度董事会共召开2次可持续发展专项审议，请补充审议议题清单、战略委员会职责分工及高管ESG绩效挂钩考核比例。',
      appendEvidence: '《2026年董事会审议ESG议案摘要》、战略与ESG委员会工作细则',
      priority: 'P0',
      enabled: true
    },
    {
      id: 'INS-MD-9',
      category: 'FACT_VERIFY',
      title: '口径提醒：常州车间5月投产新招人员计入年末在职人数，外包不计入',
      dpCode: 'S1.1.2-01',
      deptId: hrDept.id,
      deptName: hrDept.name,
      sheetType: 'QUANT',
      sourceRef: 'MIN-HR-01（人力资源部李经理）',
      guidanceOverride: '【融合组织边界】统计截至2026年12月31日签订正式劳动合同的在职员工总数（含5月投产的常州车间正式员工，不含劳务派遣及外包人员）。',
      appendEvidence: '2026年12月末HR系统在职花名册统计表（脱敏汇总盖章版）',
      priority: 'P0',
      enabled: true
    }
  ];
}

function buildDefaultHistoryRecords(scale) {
  if (scale === 'small') {
    return [
      { dpCode: 'E3.1.2-06', name: '外购电力消耗量', y2024: '295', y2025: '310', unit: '万kWh', page: '2025台账 Sheet1' },
      { dpCode: 'E2.3.1-04', name: '危险废物合规处置量', y2024: '3.2', y2025: '3.8', unit: '吨', page: '2025台账 Sheet1' },
      { dpCode: 'S1.1.2-01', name: '在职员工总数', y2024: '162', y2025: '175', unit: '人', page: '2025台账 Sheet2' },
      { dpCode: 'S1.1.2-03', name: '女性员工人数', y2024: '58', y2025: '64', unit: '人', page: '2025台账 Sheet2' },
      { dpCode: 'S2.1.4-01', name: '签署供应商行为准则的一级供应商比例', y2024: '72', y2025: '80', unit: '%', page: '2025台账 Sheet3' }
    ];
  }
  return [
    { dpCode: 'E3.1.2-06', name: '外购电力总消耗量', y2024: '14,200', y2025: '15,800', unit: 'MWh', page: '2025报告 P68' },
    { dpCode: 'E3.1.2-09', name: '自建分布式光伏总发电量', y2024: '0', y2025: '未披露', unit: 'MWh', page: '2025报告 P68' },
    { dpCode: 'E2.3.1-04', name: '有害废弃物合规处置量', y2024: '18.50', y2025: '21.20', unit: '吨', page: '2025报告 P69' },
    { dpCode: 'E3.2.1-01', name: '总取水量', y2024: '11.40', y2025: '12.15', unit: '万m³', page: '2025报告 P69' },
    { dpCode: 'E1.2.1-01', name: '范围1直接温室气体排放量', y2024: '1,240', y2025: '1,310', unit: 'tCO2e', page: '2025报告 P67' },
    { dpCode: 'E1.2.2-01', name: '范围2排放量（地域基准）', y2024: '7,619', y2025: '8,478', unit: 'tCO2e', page: '2025报告 P67' },
    { dpCode: 'S1.1.2-01', name: '在职员工总数', y2024: '1,180', y2025: '1,260', unit: '人', page: '2025报告 P71' },
    { dpCode: 'S1.1.2-03', name: '女性雇员人数', y2024: '405', y2025: '435', unit: '人', page: '2025报告 P71' },
    { dpCode: 'S2.1.4-01', name: '一级供应商总数', y2024: '186', y2025: '212', unit: '家', page: '2025报告 P73' }
  ];
}

export function createDefaultSheetGenConfig(scale, batch) {
  return {
    scopeMode: 'COMPANY_INDICATORS', // COMPANY_INDICATORS（默认基于已有企业指标体系）| CORE_ESSENTIAL | FULL_CATALOG
    materialityTopics: MATERIALITY_TOPIC_META.map(t => ({
      ...t,
      quadrant: t.defaultQuadrant,
      enabled: true
    })),
    enableArticle7Route: true,
    enableInterviewFusion: true,
    interviewInsights: buildDefaultInsights(scale, batch),
    enableHistoryRef: true,
    historyReport: {
      name: scale === 'small' ? '2025年度GRI绩效台账.xlsx' : `${batch.companyName.slice(0, 4)}2025年度ESG报告.pdf`,
      pageRef: scale === 'small' ? '3个Sheet（自动抽取）' : '76页（附录绩效表 P67–P73）',
      status: 'PARSED'
    },
    historyRecords: buildDefaultHistoryRecords(scale),
    selectedOrgIds: (batch.orgs || []).map(o => o.id),
    selectedDeptIds: (batch.departments || []).map(d => d.id),
    splitStrategy: scale === 'large' ? 'BY_DEPT_ORG' : 'BY_DEPT',
    splitMultiOrgInSheet: true,
    lockUnitDropdown: true,
    embedAiQa: true,
    uploadedFiles: [
      { id: 'UP-1', name: scale === 'small' ? '2025年度GRI绩效台账.xlsx' : `${batch.companyName.slice(0, 4)}2025年度ESG报告.pdf`, type: '上年ESG报告', size: '4.2 MB', source: '阶段一同步', status: 'PARSED' },
      { id: 'UP-2', name: `阶段一_${(batch.departments || []).length}部门访谈纪要汇总.docx`, type: '部门访谈纪要', size: '1.1 MB', source: '阶段一同步', status: 'PARSED' },
      { id: 'UP-3', name: '阶段二_重要性议题矩阵与合规GAP清单.xlsx', type: '议题与GAP清单', size: '680 KB', source: '阶段二同步', status: 'PARSED' }
    ]
  };
}

export function ensureSheetGenInitialized(state) {
  if (!state.sheetGen || !state.sheetGen.config) {
    const cfg = createDefaultSheetGenConfig(state.scale || 'medium', state.batch);
    state.sheetGen = {
      status: state.sheetGen?.status || 'EMPTY',
      version: state.sheetGen?.version || '未生成',
      generatedAt: state.sheetGen?.generatedAt || '',
      lastMode: state.sheetGen?.lastMode || 'AI_FUSED',
      config: cfg,
      rows: [],
      deptSheets: [],
      versionHistory: []
    };
  }
  return state.sheetGen;
}

// 根据当前活跃收资表显式绑定的 systemId 获取对应指标体系的数据（支持跨体系全局管理且不串台）
export function getSheetGenLinkedSystemInfo(state) {
  const plans = state.sheetPlans || [];
  const activePlan = plans.find(p => p.id === state.activeSheetPlanId) || plans[0] || null;
  const systems = state.indicatorSystems || [];
  const linkedSysId = activePlan?.systemId || state.activeSystemId || systems[0]?.id || null;
  const linkedSys = systems.find(s => s.id === linkedSysId) || systems[0] || null;
  const isCurrentActive = !linkedSys || linkedSys.id === state.activeSystemId;
  const companyIndicators = isCurrentActive
    ? (state.companyIndicators || [])
    : (linkedSys?.data?.companyIndicators || []);
  const customDatapoints = isCurrentActive
    ? (state.customDatapoints || [])
    : (linkedSys?.data?.customDatapoints || []);
  const indicatorOverrides = isCurrentActive
    ? (state.indicatorOverrides || {})
    : (linkedSys?.data?.indicatorOverrides || {});
  const activeCodes = companyIndicators.filter(code => {
    const custom = customDatapoints.find(d => d.dpCode === code);
    const base = custom || MASTER_DATAPOINTS.find(d => d.dpCode === code);
    const ov = indicatorOverrides[code];
    const eff = ov ? { ...(base || {}), ...ov } : (base || {});
    return eff.disclose !== false;
  });
  return {
    activePlan,
    linkedSys,
    isCurrentActive,
    companyIndicators,
    customDatapoints,
    indicatorOverrides,
    activeCodes
  };
}

// 内部核心算法：根据当前配置纯函数式生成 rows 与 deptSheets（可同时用于实时预估和正式生成）
export function computeSheetGenerationResult(state, forceAiAvailable = null) {
  const sg = ensureSheetGenInitialized(state);
  const cfg = sg.config;
  const linked = getSheetGenLinkedSystemInfo(state);
  const aiAvailable = forceAiAvailable !== null
    ? forceAiAvailable
    : (state.ui?.aiEnabled !== false && state.ui?.viewState !== 'error_ai');
  const useInterview = aiAvailable && cfg.enableInterviewFusion;

  const selectedFrameworks = new Set(state.batch?.selectedFrameworks || []);
  const enabledTopics = new Map(cfg.materialityTopics.filter(t => t.enabled).map(t => [t.id, t]));
  const activeOrgs = (state.batch?.orgs || []).filter(o => cfg.selectedOrgIds.includes(o.id));
  const activeDepts = (state.batch?.departments || []).filter(d => cfg.selectedDeptIds.includes(d.id));
  const activeDeptIds = new Set(activeDepts.map(d => d.id));
  const histMap = new Map((cfg.historyRecords || []).map(h => [h.dpCode, h]));

  const resolveLinkedDp = (code) => {
    const custom = linked.customDatapoints.find(d => d.dpCode === code);
    const base = custom || MASTER_DATAPOINTS.find(d => d.dpCode === code) || getEffectiveDp(state, code);
    const ov = linked.indicatorOverrides[code];
    return ov ? { ...base, ...ov } : base;
  };

  // 1. 裁剪合规指标底盘（L1 确定性规则，默认严格基于所关联指标体系）
  const customDps = linked.customDatapoints || [];
  let candidateDps = [];

  if (cfg.scopeMode === 'COMPANY_INDICATORS') {
    candidateDps = linked.companyIndicators
      .map(code => resolveLinkedDp(code))
      .filter(d => {
        if (d.disclose === false) return false;
        const l2 = d.level2Id || d.topicId || 'E1';
        return enabledTopics.has(l2);
      });
  } else {
    const pool = [...MASTER_DATAPOINTS, ...customDps];
    const coreSet = new Set([...CORE_ESSENTIAL_CODES, ...linked.companyIndicators]);
    candidateDps = pool.filter(dp => {
      if (dp.disclose === false) return false;
      const l2 = dp.level2Id || dp.topicId || 'E1';
      if (!enabledTopics.has(l2)) return false;
      const matchesFramework = selectedFrameworks.size === 0 || [...selectedFrameworks].some(f => dpMatchesFrameworkCode(dp, f));
      if (!matchesFramework) return false;
      if (cfg.scopeMode === 'CORE_ESSENTIAL') {
        return coreSet.has(dp.dpCode) || customDps.some(c => c.dpCode === dp.dpCode);
      }
      return true;
    });
  }

  // 索引已启用的访谈洞察（按 dpCode 归组，亮点增补单独处理）
  const activeInsights = useInterview ? (cfg.interviewInsights || []).filter(i => i.enabled) : [];
  const insightsByCode = new Map();
  const highlightAdds = [];
  for (const ins of activeInsights) {
    if (ins.category === 'HIGHLIGHT_ADD') {
      highlightAdds.push(ins);
    } else {
      if (!insightsByCode.has(ins.dpCode)) insightsByCode.set(ins.dpCode, []);
      insightsByCode.get(ins.dpCode).push(ins);
    }
  }

  const generatedRows = [];
  const usedCodes = new Set();

  for (const rawDp of candidateDps) {
    const dp = getEffectiveDp(state, rawDp.dpCode);
    const l2 = dp.level2Id || dp.topicId || 'E1';
    const topicCfg = enabledTopics.get(l2);
    const matchedDept = mapDefaultDeptToBatchDept(dp.defaultDept, activeDepts.length > 0 ? activeDepts : state.batch.departments);
    if (activeDeptIds.size > 0 && !activeDeptIds.has(matchedDept.id)) continue;

    usedCodes.add(dp.dpCode);
    const isMultiOrg = cfg.splitMultiOrgInSheet && MULTI_ORG_CODES.has(dp.dpCode) && activeOrgs.length > 0;
    const orgScope = isMultiOrg ? activeOrgs : (activeOrgs.length === 1 ? activeOrgs : []);

    // A股第四象限法定议题自动路由
    const isArticle7Routed = cfg.enableArticle7Route && topicCfg && topicCfg.quadrant === 'Q4' && topicCfg.statutoryA && selectedFrameworks.has('A_SHARE') && dp.sheetType === 'QUAL';

    const baseGuidance = dp.plainGuidance || `请按规范统计并填报「${dp.name}」对应本报告期数据或管理进展。`;
    let guidance = baseGuidance;
    let naPrejudgment = isArticle7Routed;
    let priority = topicCfg?.quadrant === 'Q1' ? 'P0' : topicCfg?.quadrant === 'Q2' ? 'P1' : 'P2';
    let requiredEvidences = [...(dp.requiredEvidences || ['对应统计周期原始单据或审批留痕文件'])];
    let sourceLabel = isArticle7Routed ? '映射主表 + 阶段二第七条路由' : '映射主表';
    let sourceRefs = (dp.clauses || []).slice(0, 3).join(' / ') || '通用底表';
    let aiModified = false;
    let aiTags = [];
    let aiDiff = null;

    if (isArticle7Routed) {
      guidance = `【阶段二第七条路由】该议题在双重重要性评估中落入第四象限，若本企业确无实质影响，请确认不适用原因并附客观佐证依据。`;
    }

    // 融入阶段一访谈洞察
    const insList = insightsByCode.get(dp.dpCode) || [];
    if (insList.length > 0) {
      aiModified = true;
      const beforeText = guidance;
      const tagMap = {
        FACT_VERIFY: '核实访谈口头数',
        NA_PREJUDGE: '访谈预判不适用',
        TODO_MERGE: '合并访谈待补项'
      };
      const refParts = [];
      for (const ins of insList) {
        if (tagMap[ins.category] && !aiTags.includes(tagMap[ins.category])) aiTags.push(tagMap[ins.category]);
        if (ins.guidanceOverride) guidance = ins.guidanceOverride;
        if (ins.category === 'NA_PREJUDGE') naPrejudgment = true;
        if (ins.appendEvidence && !requiredEvidences.includes(ins.appendEvidence)) {
          requiredEvidences = [ins.appendEvidence, ...requiredEvidences.filter(x => x !== '对应统计周期原始单据或审批留痕文件')];
        }
        if (ins.priority) priority = ins.priority;
        if (ins.sourceRef) refParts.push(ins.sourceRef);
      }
      sourceLabel = insList.some(i => i.category === 'TODO_MERGE')
        ? '映射主表 + 阶段一访谈待补'
        : insList.some(i => i.category === 'NA_PREJUDGE')
          ? '阶段一访谈 + 阶段二路由'
          : '映射主表 + 阶段一访谈融合';
      sourceRefs = [...refParts, ...(dp.clauses || []).slice(0, 2)].filter(Boolean).join(' ｜ ');
      aiDiff = { before: beforeText, after: guidance, refs: refParts };
    }

    const hist = cfg.enableHistoryRef ? histMap.get(dp.dpCode) : null;
    const effStdUnit = (dp.dpCode === 'E1.2.2-01' && dp.stdUnit === '项') ? 'tCO2e' : (dp.stdUnit || '');
    const effAllowedUnits = (dp.dpCode === 'E1.2.2-01')
      ? ['tCO2e', 'kgCO2e']
      : (dp.allowedUnits && dp.allowedUnits.length ? dp.allowedUnits : (effStdUnit ? [effStdUnit] : []));

    // 按策略决定拆行：BY_DEPT_ORG 且为多基地运营指标时按基地拆到不同实体收资表
    if (cfg.splitStrategy === 'BY_DEPT_ORG' && isMultiOrg && activeOrgs.length > 1) {
      for (const org of activeOrgs) {
        generatedRows.push({
          id: `SGR-${dp.dpCode}-${matchedDept.id}-${org.id}`,
          sheetKey: `${matchedDept.id}__${org.id}`,
          dpCode: dp.dpCode,
          name: dp.name,
          pillar: dp.pillar || 'E',
          level2Id: l2,
          sheetType: dp.sheetType || 'QUANT',
          deptId: matchedDept.id,
          deptName: matchedDept.name,
          orgId: org.id,
          orgName: org.name,
          orgScope: [org],
          stdUnit: effStdUnit,
          allowedUnits: effAllowedUnits,
          aggRule: dp.aggRule || (dp.sheetType === 'QUAL' ? 'CONCAT' : 'SUM'),
          history2024: hist ? hist.y2024 : '-',
          history2025: hist ? hist.y2025 : '-',
          historyPage: hist ? hist.page : '',
          baseGuidance,
          guidance,
          aiModified,
          aiTags,
          aiDiff,
          naPrejudgment,
          requiredEvidences,
          sourceLabel,
          sourceRefs,
          priority,
          clauses: dp.clauses || [],
          isCustomHighlight: false,
          reviewStatus: aiModified ? 'PENDING_AI' : 'CONFIRMED'
        });
      }
    } else {
      generatedRows.push({
        id: `SGR-${dp.dpCode}-${matchedDept.id}`,
        sheetKey: cfg.splitStrategy === 'BY_DEPT_ORG' ? `${matchedDept.id}__ORG-ALL` : matchedDept.id,
        dpCode: dp.dpCode,
        name: dp.name,
        pillar: dp.pillar || 'E',
        level2Id: l2,
        sheetType: dp.sheetType || 'QUANT',
        deptId: matchedDept.id,
        deptName: matchedDept.name,
        orgId: 'ORG-ALL',
        orgName: orgScope.length > 0 ? orgScope.map(o => o.name).join(' / ') : '全集团统筹',
        orgScope,
        stdUnit: effStdUnit,
        allowedUnits: effAllowedUnits,
        aggRule: dp.aggRule || (dp.sheetType === 'QUAL' ? 'CONCAT' : 'SUM'),
        history2024: hist ? hist.y2024 : '-',
        history2025: hist ? hist.y2025 : '-',
        historyPage: hist ? hist.page : '',
        baseGuidance,
        guidance,
        aiModified,
        aiTags,
        aiDiff,
        naPrejudgment,
        requiredEvidences,
        sourceLabel,
        sourceRefs,
        priority,
        clauses: dp.clauses || [],
        isCustomHighlight: false,
        reviewStatus: aiModified ? 'PENDING_AI' : 'CONFIRMED'
      });
    }
  }

  // 2. 注入阶段一访谈重点定向增补的亮点定制行（HIGHLIGHT_ADD）
  for (const ins of highlightAdds) {
    const dept = (activeDepts.find(d => d.id === ins.deptId)) || mapDefaultDeptToBatchDept(ins.deptName, activeDepts.length > 0 ? activeDepts : state.batch.departments);
    if (activeDeptIds.size > 0 && !activeDeptIds.has(dept.id)) continue;
    const sheetKey = cfg.splitStrategy === 'BY_DEPT_ORG' ? `${dept.id}__ORG-ALL` : dept.id;
    generatedRows.push({
      id: `SGR-${ins.dpCode}-${dept.id}`,
      sheetKey,
      dpCode: ins.dpCode,
      name: ins.customName || ins.title,
      pillar: ins.pillar || 'E',
      level2Id: ins.level2Id || 'E1',
      sheetType: ins.sheetType || 'QUAL',
      deptId: dept.id,
      deptName: dept.name,
      orgId: 'ORG-ALL',
      orgName: ins.fillHint ? '按产品型号/项目填报' : '全集团统筹',
      orgScope: [],
      fillHint: ins.fillHint || '',
      stdUnit: ins.stdUnit || '',
      allowedUnits: ins.allowedUnits || (ins.stdUnit ? [ins.stdUnit] : []),
      aggRule: ins.aggRule || (ins.sheetType === 'QUAL' ? 'CONCAT' : 'LATEST'),
      history2024: '-',
      history2025: '未开展',
      historyPage: '',
      baseGuidance: '（访谈重点定向增补，无标准底表原口径）',
      guidance: ins.guidanceOverride || ins.title,
      aiModified: true,
      aiTags: ['访谈重点增补'],
      aiDiff: { before: '（标准主表未覆盖该企业个性化亮点项）', after: ins.guidanceOverride || ins.title, refs: [ins.sourceRef] },
      naPrejudgment: false,
      requiredEvidences: ins.appendEvidence ? [ins.appendEvidence] : ['项目验收报告及佐证扫描件'],
      sourceLabel: '阶段一访谈重点 + 待补清单增补',
      sourceRefs: ins.sourceRef || '访谈重点增补',
      priority: ins.priority || 'HIGHLIGHT',
      clauses: ['企业年度特色亮点'],
      isCustomHighlight: true,
      reviewStatus: 'PENDING_AI'
    });
  }

  // 3. 按 sheetKey 汇总生成各部门（或部门×主体）双 Sheet 收资表清单
  const sheetMap = new Map();
  const prevSheets = sg.deptSheets || [];
  const nextVerNum = sg.version && sg.version.startsWith('V')
    ? Number((Number(sg.version.slice(1)) + 0.1).toFixed(1))
    : 1.0;
  const nextVer = 'V' + nextVerNum.toFixed(1);
  const shortCo = (state.batch?.companyName || '企业').slice(0, 4);
  const year = state.batch?.reportYear || '2026';

  for (const row of generatedRows) {
    if (!sheetMap.has(row.sheetKey)) {
      const dept = (state.batch?.departments || []).find(d => d.id === row.deptId) || { id: row.deptId, name: row.deptName, owner: '待指定' };
      const orgPart = cfg.splitStrategy === 'BY_DEPT_ORG' && row.orgId !== 'ORG-ALL' ? `_${row.orgName}` : '';
      const prev = prevSheets.find(s => s.sheetKey === row.sheetKey || s.deptId === row.deptId);
      sheetMap.set(row.sheetKey, {
        id: prev?.id || `DS-${row.sheetKey}`,
        sheetKey: row.sheetKey,
        deptId: dept.id,
        deptName: orgPart ? `${dept.name} · ${row.orgName}` : dept.name,
        rawDeptName: dept.name,
        orgId: row.orgId,
        orgName: row.orgName,
        owner: dept.owner || '待指定',
        fileName: `${shortCo}_${year}ESG收资表_${dept.name}${orgPart}_${nextVer}.xlsx`,
        quantCount: 0,
        qualCount: 0,
        aiFusedCount: 0,
        highlightCount: 0,
        pendingAiCount: 0,
        p0Count: 0,
        exportStatus: prev?.exportStatus || 'NOT_EXPORTED',
        lastExportAt: prev?.lastExportAt || '',
        syncedToTask: prev?.syncedToTask || false,
        returnStatus: prev?.returnStatus || 'WAITING',
        shareLink: prev?.shareLink || null,
        uploadedCount: 0,
        parsedCount: 0,
        adoptedCount: 0
      });
    }
    const ds = sheetMap.get(row.sheetKey);
    if (row.sheetType === 'QUANT') ds.quantCount++;
    else ds.qualCount++;
    if (row.aiModified) ds.aiFusedCount++;
    if (row.isCustomHighlight) ds.highlightCount++;
    if (row.reviewStatus === 'PENDING_AI') ds.pendingAiCount++;
    if (row.priority === 'P0') ds.p0Count++;
    if ((row.collectedAttachments || []).length > 0 || row.externalNote || row.externalNaConfirmed) ds.uploadedCount++;
    if (row.parseStatus === 'PARSED' || row.parseStatus === 'ADOPTED') ds.parsedCount++;
    if (row.parseStatus === 'ADOPTED') ds.adoptedCount++;
  }

  const deptSheets = [...sheetMap.values()];
  return {
    rows: generatedRows,
    deptSheets,
    nextVer,
    mode: useInterview ? 'AI_FUSED' : 'RULE_ONLY',
    stats: {
      sheetCount: deptSheets.length,
      totalRows: generatedRows.length,
      quantCount: generatedRows.filter(r => r.sheetType === 'QUANT').length,
      qualCount: generatedRows.filter(r => r.sheetType === 'QUAL').length,
      aiFusedCount: generatedRows.filter(r => r.aiModified).length,
      highlightCount: generatedRows.filter(r => r.isCustomHighlight).length,
      naPrejudgeCount: generatedRows.filter(r => r.naPrejudgment).length,
      historyFilledCount: generatedRows.filter(r => r.sheetType === 'QUANT' && r.history2025 && r.history2025 !== '-' && r.history2025 !== '未开展').length
    }
  };
}

// 实时预估（用于 Step 1 底栏，每次修改勾选立即反馈）
export function estimateSheetGenOutput(state) {
  return computeSheetGenerationResult(state).stats;
}

// 正式执行生成并留存版本快照与 Diff
export function runSheetGenerationEngine(state) {
  const sg = ensureSheetGenInitialized(state);
  const prevRows = sg.rows || [];
  const prevCodeSet = new Set(prevRows.map(r => `${r.sheetKey}::${r.dpCode}`));

  const res = computeSheetGenerationResult(state);
  const nextCodeSet = new Set(res.rows.map(r => `${r.sheetKey}::${r.dpCode}`));

  const addedRows = res.rows.filter(r => !prevCodeSet.has(`${r.sheetKey}::${r.dpCode}`));
  const removedRows = prevRows.filter(r => !nextCodeSet.has(`${r.sheetKey}::${r.dpCode}`));

  const now = new Date();
  const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  sg.status = 'READY';
  sg.version = res.nextVer;
  sg.generatedAt = ts;
  sg.lastMode = res.mode;
  sg.rows = res.rows;
  sg.deptSheets = res.deptSheets;
  sg.versionHistory = [
    {
      version: res.nextVer,
      generatedAt: ts,
      mode: res.mode,
      frameworks: [...(state.batch?.selectedFrameworks || [])],
      stats: res.stats,
      diff: {
        addedCount: addedRows.length,
        removedCount: removedRows.length,
        addedSamples: addedRows.slice(0, 6).map(r => `${r.deptName} · ${r.dpCode} ${r.name}`),
        removedSamples: removedRows.slice(0, 6).map(r => `${r.deptName} · ${r.dpCode} ${r.name}`)
      }
    },
    ...(sg.versionHistory || []).slice(0, 9)
  ];

  // 同步更新全局 aiSuggestions，使顶栏与审校抽屉一致
  state.aiSuggestions = res.rows
    .filter(r => r.aiModified)
    .map(r => ({
      id: 'SUG-' + r.id,
      rowId: r.id,
      type: r.isCustomHighlight ? 'FUSION_EXT' : r.naPrejudgment ? 'FUSION_NA' : 'FUSION_GUIDANCE',
      dpCode: r.dpCode,
      deptName: r.deptName,
      title: `${r.aiTags.join(' / ') || 'AI 定制融合'}：${r.name}`,
      detail: r.guidance,
      beforeText: r.aiDiff?.before || r.baseGuidance,
      sourceRef: r.sourceRefs,
      status: r.reviewStatus === 'CONFIRMED' ? 'ADOPTED' : 'PENDING'
    }));

  return { res, addedCount: addedRows.length, removedCount: removedRows.length };
}

// 增删改单行后重算 deptSheets 统计
export function recomputeDeptSheetCounts(state) {
  const sg = ensureSheetGenInitialized(state);
  const rows = sg.rows || [];
  const nextSheets = [];
  const byKey = new Map();
  for (const r of rows) {
    if (!byKey.has(r.sheetKey)) byKey.set(r.sheetKey, []);
    byKey.get(r.sheetKey).push(r);
  }
  const shortCo = (state.batch?.companyName || '企业').slice(0, 4);
  const year = state.batch?.reportYear || '2026';
  const ver = sg.version || 'V1.0';

  const orderedKeys = [];
  const seenKeys = new Set();
  for (const prev of (sg.deptSheets || [])) {
    if (!seenKeys.has(prev.sheetKey)) {
      seenKeys.add(prev.sheetKey);
      orderedKeys.push(prev.sheetKey);
    }
  }
  for (const k of byKey.keys()) {
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      orderedKeys.push(k);
    }
  }

  for (const sheetKey of orderedKeys) {
    const list = byKey.get(sheetKey) || [];
    const prev = (sg.deptSheets || []).find(s => s.sheetKey === sheetKey);
    const first = list[0];
    const deptId = prev?.deptId || first?.deptId;
    const dept = (state.batch?.departments || []).find(d => d.id === deptId) || { id: deptId, name: prev?.deptName || first?.deptName || '未命名部门', owner: prev?.owner || '待指定' };
    nextSheets.push({
      id: prev?.id || `DS-${sheetKey}`,
      sheetKey,
      deptId: dept.id,
      deptName: prev?.deptName || dept.name,
      rawDeptName: prev?.rawDeptName || dept.name,
      orgId: prev?.orgId || first?.orgId || 'ORG-ALL',
      orgName: prev?.orgName || first?.orgName || '全集团统筹',
      owner: prev?.owner || dept.owner || '待指定',
      fileName: prev?.fileName || `${shortCo}_${year}ESG收资表_${dept.name}_${ver}.xlsx`,
      quantCount: list.filter(r => r.sheetType === 'QUANT').length,
      qualCount: list.filter(r => r.sheetType === 'QUAL').length,
      aiFusedCount: list.filter(r => r.aiModified).length,
      highlightCount: list.filter(r => r.isCustomHighlight).length,
      pendingAiCount: list.filter(r => r.reviewStatus === 'PENDING_AI').length,
      p0Count: list.filter(r => r.priority === 'P0').length,
      exportStatus: prev?.exportStatus || 'NOT_EXPORTED',
      lastExportAt: prev?.lastExportAt || '',
      syncedToTask: prev?.syncedToTask || false,
      returnStatus: prev?.returnStatus || 'WAITING',
      shareLink: prev?.shareLink || null,
      uploadedCount: list.filter(r => (r.collectedAttachments || []).length > 0 || r.externalNote || r.externalNaConfirmed).length,
      parsedCount: list.filter(r => r.parseStatus === 'PARSED' || r.parseStatus === 'ADOPTED').length,
      adoptedCount: list.filter(r => r.parseStatus === 'ADOPTED').length
    });
  }
  sg.deptSheets = nextSheets;
}

// 真正打通路径二：将路径一审校定稿的收资表同步写入 companyIndicators / dispatchPlans / packages / entries
export function syncSheetGenToPathTwo(state, targetSheetKeys = null) {
  const sg = ensureSheetGenInitialized(state);
  const targetKeysSet = targetSheetKeys ? new Set(targetSheetKeys) : null;
  const targetSheets = sg.deptSheets.filter(ds => !targetKeysSet || targetKeysSet.has(ds.sheetKey));
  if (targetSheets.length === 0) return { syncedSheets: 0, newEntries: 0, updatedEntries: 0 };

  state.customDatapoints = state.customDatapoints || [];
  state.companyIndicators = state.companyIndicators || [];
  state.dispatchPlans = state.dispatchPlans || {};
  state.packages = state.packages || [];
  state.entries = state.entries || [];

  let newEntries = 0;
  let updatedEntries = 0;

  for (const ds of targetSheets) {
    const rows = sg.rows.filter(r => r.sheetKey === ds.sheetKey);
    const dept = (state.batch?.departments || []).find(d => d.id === ds.deptId) || { id: ds.deptId, name: ds.rawDeptName || ds.deptName, owner: ds.owner, contact: '' };

    // 1. 查找或创建对应的一级任务包
    let pkg = state.packages.find(p => p.level === 1 && (p.packageKey === ds.sheetKey || (p.deptId === ds.deptId && (sg.config.splitStrategy === 'BY_DEPT' || p.orgId === ds.orgId))));
    if (!pkg) {
      pkg = {
        id: 'PKG-SG-' + ds.sheetKey.replace(/[^A-Za-z0-9]/g, '_'),
        packageKey: ds.sheetKey,
        parentPackageId: null,
        level: 1,
        name: `${ds.deptName}收资包`,
        deptId: dept.id,
        deptName: dept.name,
        orgId: ds.orgId || 'ORG-ALL',
        orgName: ds.orgName || '全集团统筹',
        assignee: dept.owner || ds.owner || '待指定',
        contact: dept.contact || '',
        deadline: state.batch?.deadline || '2026-12-30',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: false
      };
      state.packages.push(pkg);
    }

    // 2. 逐行落库至指标体系 + 拆单计划 + 原子填报项
    for (const row of rows) {
      // 亮点定制指标写入 customDatapoints（与 Boss 后台字段兼容）
      const inMaster = MASTER_DATAPOINTS.some(d => d.dpCode === row.dpCode);
      if (!inMaster && !state.customDatapoints.some(c => c.dpCode === row.dpCode)) {
        state.customDatapoints.push({
          dpCode: row.dpCode,
          businessCode: row.dpCode,
          metricCode: row.dpCode,
          name: row.name,
          pillar: row.pillar || 'E',
          esgDimension: row.pillar === 'S' ? 2 : row.pillar === 'G' ? 3 : 1,
          level1: row.pillar === 'S' ? '社会（S）' : row.pillar === 'G' ? '治理（G）' : '环境（E）',
          level2Id: row.level2Id || 'E1',
          level2: MATERIALITY_TOPIC_META.find(t => t.id === row.level2Id)?.name || '应对气候变化（E1）',
          level3Id: (row.level2Id || 'E1') + '.EXT',
          level3: '访谈重点定制项',
          level4Id: (row.level2Id || 'E1') + '.EXT.1',
          level4: '企业特色亮点与专项增补',
          topicId: row.level2Id || 'E1',
          topicName: MATERIALITY_TOPIC_META.find(t => t.id === row.level2Id)?.name || '应对气候变化（E1）',
          sheetType: row.sheetType,
          indicatorNature: row.sheetType === 'QUAL' ? 2 : 1,
          indicatorCategory: row.sheetType === 'QUAL' ? '管理方法' : '数据绩效',
          indicatorType: row.sheetType === 'QUAL' ? 3 : 2,
          stdUnit: row.stdUnit || '',
          allowedUnits: row.allowedUnits || [],
          aggRule: row.aggRule || (row.sheetType === 'QUAL' ? 'CONCAT' : 'SUM'),
          disclose: true,
          clauses: row.clauses || ['访谈重点增补'],
          plainGuidance: row.guidance,
          requiredEvidences: row.requiredEvidences || [],
          defaultDept: dept.name,
          industryCode: 'ALL'
        });
      }

      if (!state.companyIndicators.includes(row.dpCode)) {
        state.companyIndicators.push(row.dpCode);
      }

      const expandOrgs = (row.orgScope && row.orgScope.length > 0)
        ? row.orgScope
        : [{ id: 'ORG-ALL', name: row.orgName || '全集团统筹' }];

      for (const org of expandOrgs) {
        const sliceKey = org.id === 'ORG-ALL' ? 'GLOBAL' : `SITE_${org.id}`;
        const sliceLabel = org.id === 'ORG-ALL' ? (row.orgName || '全集团统筹') : org.name;

        // 更新 dispatchPlans
        state.dispatchPlans[row.dpCode] = state.dispatchPlans[row.dpCode] || [];
        const hasPlan = state.dispatchPlans[row.dpCode].some(p => p.deptId === dept.id && p.orgId === org.id && p.sliceKey === sliceKey);
        if (!hasPlan) {
          state.dispatchPlans[row.dpCode].push({
            id: `PLAN-SG-${row.dpCode}-${dept.id}-${org.id}`,
            deptId: dept.id,
            deptName: dept.name,
            orgId: org.id,
            orgName: org.name,
            sliceKey,
            sliceLabel,
            aggWeight: 1
          });
        }

        // 更新或创建原子 entry
        const existingEntry = state.entries.find(e =>
          e.entryMode !== 'DELEGATED_AGG' &&
          e.dpCode === row.dpCode &&
          e.deptId === dept.id &&
          e.orgId === org.id
        );
        if (existingEntry) {
          existingEntry.guidance = row.guidance;
          existingEntry.naPrejudgment = row.naPrejudgment;
          existingEntry.priority = row.priority;
          existingEntry.sourceRefs = row.sourceRefs;
          if (row.history2024 && row.history2024 !== '-') existingEntry.history2024 = row.history2024;
          if (row.history2025 && row.history2025 !== '-') existingEntry.history2025 = row.history2025;
          updatedEntries++;
        } else {
          state.entries.push({
            id: `ENT-SG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            packageId: pkg.id,
            parentEntryId: null,
            dpCode: row.dpCode,
            sheetType: row.sheetType,
            orgId: org.id,
            orgName: org.name,
            deptId: dept.id,
            deptName: dept.name,
            periodKey: state.batch?.reportYear || '2026',
            sliceKey,
            sliceLabel,
            entryMode: 'DIRECT_FILL',
            rawValue: '',
            rawUnit: row.stdUnit || '',
            stdValue: null,
            stdUnit: row.stdUnit || '',
            history2024: row.history2024 || '-',
            history2025: row.history2025 || '-',
            priority: row.priority || 'P1',
            sourceType: row.isCustomHighlight ? 'INTERVIEW_EXT' : row.aiModified ? 'INTERVIEW_TODO' : 'MASTER_RULE',
            sourceRefs: row.sourceRefs || '',
            guidance: row.guidance,
            naPrejudgment: !!row.naPrejudgment,
            naConfirmed: false,
            naReason: '',
            auditStatus: 'UNFILLED',
            evidenceStatus: 'MISSING',
            rejectReason: '',
            dataSource: 'SHEETGEN_SYNC',
            version: 1,
            monthsCovered: []
          });
          newEntries++;
        }
      }
    }

    ds.syncedToTask = true;
  }

  state.batch.status = 'PUBLISHED';
  syncDelegatedParents(state.entries, state);
  return { syncedSheets: targetSheets.length, newEntries, updatedEntries };
}

// 面向填报人的 AI 口径问答助手（结合当前部门指标 + 组织边界 + 准则条款 + 无 AI 规则降级）
export function answerSheetQa(state, sheetKey, question) {
  const sg = ensureSheetGenInitialized(state);
  const q = String(question || '').trim();
  const aiOn = state.ui?.aiEnabled !== false && state.ui?.viewState !== 'error_ai';
  const rows = (sg.rows || []).filter(r => !sheetKey || r.sheetKey === sheetKey);
  const orgsText = (state.batch?.orgs || []).map(o => `${o.name}（${o.startMonth}~${o.endMonth}）`).join('、');

  // 1. 先匹配静态标准 FAQ
  const faqHit = STATIC_FAQ.find(f =>
    q.includes('公摊') && f.q.includes('共用电表') ||
    q.includes('光伏') && f.q.includes('光伏') ||
    q.includes('千克') && f.q.includes('千克') ||
    q.includes('外包') && f.q.includes('外包') ||
    q.includes('不适用') && f.q.includes('不适用')
  );

  if (!aiOn) {
    if (faqHit) {
      return `【标准口径库兜底（无 AI 模式）】\n${faqHit.a}\n参考指标：${faqHit.dpCodes.join('、')}`;
    }
    return `【标准口径库兜底（无 AI 模式）】未匹配到预设 FAQ。请核对本部门收资表「统计口径与填报提示」列，当前组织边界：${orgsText || '全集团'}。`;
  }

  // 2. AI 模式：结合企业真实组织边界与当前部门行上下文给出精准口径答复
  if (/投产|月份|常州|半年/.test(q)) {
    const partialOrg = (state.batch?.orgs || []).find(o => o.startMonth && !o.startMonth.endsWith('-01'));
    return partialOrg
      ? `【AI 口径解答 · 结合组织边界】\n根据本项目合并范围配置，「${partialOrg.name}」的纳入统计区间为 **${partialOrg.startMonth} 至 ${partialOrg.endMonth}**，仅需填报投产后实际发生月份数据，无需人为折算或年化推算，并请在电费/能耗底稿中附上对应起止月份结算单，系统校验完整性时会自动按 ${partialOrg.startMonth}~${partialOrg.endMonth} 校验不误报缺月。`
      : `【AI 口径解答 · 结合组织边界】\n新投产或年内并购子公司按实际纳入合并报表月份填报，并在组织边界配置中标明起止月份，切勿自行年化推算。`;
  }

  if (/单位|换算|千克|兆瓦|MWh|kWh/.test(q)) {
    return `【AI 口径解答 · 计量单位与防错】\n本表已开启单位下拉锁定：例如电力支持直接填「万kWh / MWh / kWh」，危废支持「吨 / 千克」。系统在 Excel 回传或在线提交时自动按标准换算系数折算（1 MWh = 0.1 万kWh，1000 千克 = 1 吨），同时保留原始填报值供鉴证溯源。`;
  }

  if (faqHit) {
    const matchedRow = rows.find(r => faqHit.dpCodes.includes(r.dpCode));
    const extra = matchedRow
      ? `\n\n📌 本部门关联行：${matchedRow.dpCode}「${matchedRow.name}」\n· 当前引导语：${matchedRow.guidance}\n· 必交底稿：${(matchedRow.requiredEvidences || []).join('；')}`
      : '';
    return `【AI 口径解答 · 准则与企业边界融合】\n${faqHit.a}${extra}`;
  }

  // 尝试按关键词匹配当前部门收资行
  const rowHit = rows.find(r => q && (r.name.includes(q) || q.includes(r.name.slice(0, 3)) || r.dpCode.toLowerCase().includes(q.toLowerCase())));
  if (rowHit) {
    return `【AI 口径解答 · 命中本部门收资项 ${rowHit.dpCode}】\n· 指标名称：${rowHit.name}\n· 填报口径：${rowHit.guidance}\n· 单位与汇总：${rowHit.stdUnit || '定性文本'}（${rowHit.aggRule}）\n· 必交证明底稿：${(rowHit.requiredEvidences || []).join('；')}\n· 适用条款：${(rowHit.clauses || []).join(' / ') || rowHit.sourceRefs}`;
  }

  const fwNames = (state.batch?.selectedFrameworks || []).map(c => FRAMEWORKS.find(f => f.code === c)?.name || c).slice(0, 3).join('、');
  return `【AI 口径解答】\n针对您的问题「${q}」，结合本项目适用标准（${fwNames || '通用准则'}）及合并范围（${orgsText || '全集团'}）：\n1. 填报口径以各主体独立计量台账或权威结算单为准，禁止主观估填；\n2. 若涉及跨基地分摊或部分月份投产，请在备注列注明分摊依据并附对应月份原始凭证；\n3. 当前部门共有 ${rows.length} 项收资任务，您可直接输入具体指标编码或名称获取逐项填报细则。`;
}

// ==================== 收资表总表调部门、外部专属链接、附件回传与 AI 解析 ====================

const SAMPLE_ATTACHMENT_TEMPLATES = {
  QUANT_ENERGY: [
    { fileName: '2026年度各厂区电费与燃气结算汇总单.pdf', fileType: 'PDF', sizeText: '2.4 MB', pageCount: 14, pageRef: '第 3 页 · 汇总表' },
    { fileName: '2026年能源消耗月度统计台账.xlsx', fileType: 'Excel', sizeText: '486 KB', pageCount: 3, pageRef: 'Sheet1 · 年度合计' }
  ],
  QUANT_EMISSION: [
    { fileName: '2026年度温室气体排放核查报告（第三方）.pdf', fileType: 'PDF', sizeText: '5.1 MB', pageCount: 38, pageRef: '第 12 页 · 表4-2' },
    { fileName: 'ISO14064碳排放盘查清册_2026.xlsx', fileType: 'Excel', sizeText: '612 KB', pageCount: 5, pageRef: '总表 · 排放汇总' }
  ],
  QUANT_HR: [
    { fileName: '2026年度员工结构与培训学时统计花名册.xlsx', fileType: 'Excel', sizeText: '1.2 MB', pageCount: 4, pageRef: '年度汇总页' },
    { fileName: '人力资源年度盘点签批扫描件.pdf', fileType: 'PDF', sizeText: '1.8 MB', pageCount: 6, pageRef: '第 2 页 · 盖章页' }
  ],
  QUANT_WASTE: [
    { fileName: '2026年危险废物合规转移联单合集.pdf', fileType: 'PDF', sizeText: '3.6 MB', pageCount: 22, pageRef: '第 1 页 · 转移台账汇总' }
  ],
  QUANT_SUPPLY: [
    { fileName: '2026年度供应商ESG审核与准入统计台账.xlsx', fileType: 'Excel', sizeText: '740 KB', pageCount: 2, pageRef: '审核统计表' }
  ],
  QUAL_POLICY: [
    { fileName: '公司ESG与可持续发展管理制度（2026修订版）.pdf', fileType: 'PDF', sizeText: '2.9 MB', pageCount: 26, pageRef: '第 4-7 页 · 治理架构与职责' },
    { fileName: '2026年度董事会ESG专题审议会议纪要.docx', fileType: 'Word', sizeText: '620 KB', pageCount: 5, pageRef: '第 2 页 · 决议事项' }
  ],
  QUAL_CERT: [
    { fileName: 'ISO14001与ISO45001管理体系认证证书.pdf', fileType: 'PDF', sizeText: '1.4 MB', pageCount: 2, pageRef: '第 1 页 · 证书有效期' },
    { fileName: '2026年度安全环保专项排查与演练总结报告.docx', fileType: 'Word', sizeText: '1.9 MB', pageCount: 11, pageRef: '第 6 页 · 年度成效' }
  ],
  QUAL_HR: [
    { fileName: '员工权益保障与多元化雇佣管理规定.pdf', fileType: 'PDF', sizeText: '1.7 MB', pageCount: 15, pageRef: '第 3 页 · 薪酬与反歧视条款' },
    { fileName: '2026年度员工满意度调研与培训实施简报.pdf', fileType: 'PDF', sizeText: '2.1 MB', pageCount: 9, pageRef: '第 5 页 · 实施成果' }
  ],
  QUAL_SUPPLY: [
    { fileName: '供应商行为准则与ESG尽职调查办法.pdf', fileType: 'PDF', sizeText: '2.2 MB', pageCount: 18, pageRef: '第 5 页 · 准入与退出机制' }
  ]
};

export function getSuggestedAttachmentsForRow(row) {
  const hay = ((row?.name || '') + ' ' + (row?.dpCode || '') + ' ' + (row?.deptName || '')).toLowerCase();
  if (row?.sheetType === 'QUANT') {
    if (/温室气体|范围1|范围2|范围3|排放|碳/.test(hay)) return SAMPLE_ATTACHMENT_TEMPLATES.QUANT_EMISSION;
    if (/危废|废水|废气|氮氧化物|污染物|水/.test(hay)) return SAMPLE_ATTACHMENT_TEMPLATES.QUANT_WASTE;
    if (/员工|培训|工伤|女性|流失|人力/.test(hay)) return SAMPLE_ATTACHMENT_TEMPLATES.QUANT_HR;
    if (/供应|采购/.test(hay)) return SAMPLE_ATTACHMENT_TEMPLATES.QUANT_SUPPLY;
    return SAMPLE_ATTACHMENT_TEMPLATES.QUANT_ENERGY;
  }
  if (/员工|人力|培训|薪酬|职业健康/.test(hay)) return SAMPLE_ATTACHMENT_TEMPLATES.QUAL_HR;
  if (/供应|采购|商业道德/.test(hay)) return SAMPLE_ATTACHMENT_TEMPLATES.QUAL_SUPPLY;
  if (/环境|气候|排放|安全|能源|废弃物|ehs/.test(hay)) return SAMPLE_ATTACHMENT_TEMPLATES.QUAL_CERT;
  return SAMPLE_ATTACHMENT_TEMPLATES.QUAL_POLICY;
}

export function ensureDeptShareLink(state, sheetKey, opts = {}) {
  const sg = ensureSheetGenInitialized(state);
  const ds = (sg.deptSheets || []).find(s => s.sheetKey === sheetKey);
  if (!ds) return null;
  const now = new Date();
  const defExpire = new Date(now.getTime() + 15 * 86400000).toISOString().slice(0, 10);
  const baseOrigin = (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null')
    ? window.location.origin
    : 'https://esg.carboncloud.cn';
  if (!ds.shareLink) {
    const token = (ds.deptId || 'dept').replace(/[^A-Za-z0-9]/g, '').toLowerCase() + '-' + Math.random().toString(36).slice(2, 8);
    ds.shareLink = {
      token,
      url: baseOrigin + '/#/collect/' + token,
      active: true,
      requireCode: opts.requireCode ?? true,
      accessCode: opts.accessCode || String(Math.floor(1000 + Math.random() * 9000)),
      expiresAt: opts.expiresAt || state.batch?.deadline || defExpire,
      showHistoryRef: opts.showHistoryRef ?? true,
      createdAt: now.toISOString().slice(0, 16).replace('T', ' '),
      lastSubmitAt: '',
      lastSubmitter: ''
    };
  } else {
    if (opts.active !== undefined) ds.shareLink.active = !!opts.active;
    if (opts.requireCode !== undefined) ds.shareLink.requireCode = !!opts.requireCode;
    if (opts.accessCode !== undefined) ds.shareLink.accessCode = opts.accessCode;
    if (opts.expiresAt !== undefined) ds.shareLink.expiresAt = opts.expiresAt;
    if (opts.showHistoryRef !== undefined) ds.shareLink.showHistoryRef = !!opts.showHistoryRef;
    if (opts.regenerate) {
      const token = (ds.deptId || 'dept').replace(/[^A-Za-z0-9]/g, '').toLowerCase() + '-' + Math.random().toString(36).slice(2, 8);
      ds.shareLink.token = token;
      ds.shareLink.url = baseOrigin + '/#/collect/' + token;
      ds.shareLink.accessCode = String(Math.floor(1000 + Math.random() * 9000));
      ds.shareLink.active = true;
    }
  }
  return ds.shareLink;
}

export function moveSheetRowDepartment(state, rowId, targetSheetKey, keepAttachments = true) {
  const sg = ensureSheetGenInitialized(state);
  const row = (sg.rows || []).find(r => r.id === rowId);
  const targetDs = (sg.deptSheets || []).find(s => s.sheetKey === targetSheetKey);
  if (!row || !targetDs) return false;
  if (row.sheetKey === targetDs.sheetKey) return true;
  row.sheetKey = targetDs.sheetKey;
  row.deptId = targetDs.deptId;
  row.deptName = targetDs.rawDeptName || targetDs.deptName;
  if (!keepAttachments) {
    row.collectedAttachments = [];
    row.parseStatus = 'UNUPLOADED';
    row.parsedResult = null;
    row.externalNote = '';
    row.externalManualValue = '';
    row.externalNaConfirmed = false;
    row.externalNaReason = '';
    row.returnRejectReason = '';
  }
  recomputeDeptSheetCounts(state);
  return true;
}

function parseHistoryNumber(val) {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/[,，%\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && cleaned !== '' ? n : null;
}

export function parseSheetRowAttachments(state, rowId, forceMode = null) {
  const sg = ensureSheetGenInitialized(state);
  const row = (sg.rows || []).find(r => r.id === rowId);
  if (!row) return null;

  const atts = row.collectedAttachments || [];
  if (atts.length === 0 && !row.externalNote && !row.externalManualValue && !row.externalNaConfirmed) {
    row.parseStatus = 'UNUPLOADED';
    row.parsedResult = null;
    recomputeDeptSheetCounts(state);
    return null;
  }

  const aiAvailable = forceMode === 'MANUAL'
    ? false
    : (state.ui?.aiEnabled !== false && state.ui?.viewState !== 'error_ai');
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');

  if (row.externalNaConfirmed) {
    row.parseStatus = 'PARSED';
    row.returnRejectReason = '';
    row.parsedResult = {
      mode: aiAvailable ? 'AI' : 'MANUAL',
      parsedAt: nowStr,
      naConfirmed: true,
      naReason: row.externalNaReason || '业务部门已确认本报告期不涉及该指标。',
      summaryText: '【不适用说明】' + (row.externalNaReason || '本报告期不涉及相关业务活动。'),
      confidence: '高',
      warnings: [],
      missingPoints: [],
      breakdown: [],
      citations: atts.map((a, idx) => ({
        attId: a.id,
        fileName: a.fileName,
        pageRef: a.pageRef || ('第 ' + (idx + 1) + ' 页'),
        excerpt: '部门提交的不适用佐证说明文件。'
      }))
    };
    recomputeDeptSheetCounts(state);
    return row.parsedResult;
  }

  if (!aiAvailable) {
    row.parseStatus = 'WAIT_MANUAL';
    row.returnRejectReason = '';
    row.parsedResult = {
      mode: 'MANUAL',
      parsedAt: nowStr,
      quantValue: row.externalManualValue || '',
      quantUnit: row.stdUnit || '',
      qualText: row.externalNote || '',
      confidence: '人工录入',
      warnings: ['当前未开启 AI 或解析服务不可用，请对照左侧原件手工录入结果并确认采纳。'],
      missingPoints: [],
      breakdown: atts.map(a => ({
        attId: a.id,
        fileName: a.fileName,
        rawValue: '待人工核对',
        rawUnit: '',
        stdValue: null,
        stdUnit: row.stdUnit || '',
        conversionNote: '人工核对原件后录入',
        periodText: (state.batch?.reportYear || '2026') + '年度',
        pageRef: a.pageRef || '第 1 页',
        excerpt: '已接收原始附件，可在左侧查看原件并手动录入。'
      })),
      citations: atts.map(a => ({
        attId: a.id,
        fileName: a.fileName,
        pageRef: a.pageRef || '第 1 页',
        excerpt: '已接收原始附件，可在左侧查看原件并手动核对关键信息。'
      }))
    };
    recomputeDeptSheetCounts(state);
    return row.parsedResult;
  }

  if (row.sheetType === 'QUANT') {
    const h25 = parseHistoryNumber(row.history2025);
    const h24 = parseHistoryNumber(row.history2024);
    const baseHist = (h25 !== null && h25 > 0) ? h25 : ((h24 !== null && h24 > 0) ? h24 : null);
    const manualNum = parseHistoryNumber(row.externalManualValue);
    let seed = 0;
    for (let i = 0; i < (row.dpCode || '').length; i++) seed += row.dpCode.charCodeAt(i);
    const factor = 0.94 + ((seed % 19) / 100);
    const stdUnit = row.stdUnit || '项';
    const isPercent = stdUnit === '%';
    let targetTotal = manualNum !== null
      ? manualNum
      : baseHist !== null
        ? Number((baseHist * factor).toFixed(isPercent ? 1 : (baseHist >= 100 ? 0 : 2)))
        : (isPercent ? Number((78 + (seed % 18)).toFixed(1)) : Number((120 + (seed % 85) * 10).toFixed(0)));
    if (isPercent && targetTotal > 100) targetTotal = 98.6;

    const breakdown = [];
    const nAtts = Math.max(1, atts.length);
    let remain = targetTotal;
    const altUnit = (row.allowedUnits || []).find(u => u && u !== stdUnit) || stdUnit;
    for (let i = 0; i < nAtts; i++) {
      const att = atts[i];
      const partVal = i === nAtts - 1
        ? Number(remain.toFixed(2))
        : Number((targetTotal * (i === 0 ? 0.58 : 0.42 / Math.max(1, nAtts - 1))).toFixed(2));
      remain = Number((remain - partVal).toFixed(2));
      let rawNum = partVal;
      let rawUnit = stdUnit;
      let conversionNote = '与标准单位一致，直接采用';
      if (i === 0 && altUnit !== stdUnit) {
        if (stdUnit === 'tCO2e' && altUnit === 'kgCO2e') {
          rawNum = Math.round(partVal * 1000);
          rawUnit = 'kgCO2e';
          conversionNote = '已按 1 tCO2e = 1,000 kgCO2e 自动折算';
        } else if (stdUnit === '吨' && altUnit === '千克') {
          rawNum = Math.round(partVal * 1000);
          rawUnit = '千克';
          conversionNote = '已按 1 吨 = 1,000 千克自动折算';
        } else if (stdUnit === 'MWh' && altUnit === 'kWh') {
          rawNum = Math.round(partVal * 1000);
          rawUnit = 'kWh';
          conversionNote = '已按 1 MWh = 1,000 kWh 自动折算';
        } else if (stdUnit === '万kWh' && altUnit === 'MWh') {
          rawNum = Number((partVal * 10).toFixed(1));
          rawUnit = 'MWh';
          conversionNote = '已按 1 万kWh = 10 MWh 自动折算';
        }
      }
      breakdown.push({
        attId: att?.id || ('ATT-' + i),
        fileName: att?.fileName || '部门说明补充',
        rawValue: rawNum,
        rawUnit,
        stdValue: partVal,
        stdUnit,
        conversionNote,
        periodText: (state.batch?.reportYear || '2026') + '年1月–12月',
        pageRef: att?.pageRef || ('第 ' + (i + 2) + ' 页 · 汇总表'),
        excerpt: '原件表格记录：' + row.name + ' 统计值 ' + rawNum.toLocaleString() + ' ' + rawUnit + '（统计期间：' + (state.batch?.reportYear || '2026') + '年度）。'
      });
    }

    const warnings = [];
    if (baseHist !== null && baseHist > 0) {
      const yoy = ((targetTotal - baseHist) / baseHist) * 100;
      if (Math.abs(yoy) >= 10) {
        warnings.push('较 2025 参考值（' + baseHist + ' ' + stdUnit + '）变动 ' + (yoy > 0 ? '+' : '') + yoy.toFixed(1) + '%，建议复核原件统计口径。');
      }
    }
    if (atts.length === 1 && (row.orgScope || []).length > 1) {
      warnings.push('当前仅上传 1 份汇总文件，请确认已完整覆盖 ' + row.orgScope.map(o => o.name.replace(/生产基地|组装车间/, '')).join('、') + ' 全部合并主体。');
    }

    const calcFormula = breakdown.length > 1
      ? breakdown.map(b => b.stdValue).join(' + ') + ' = ' + targetTotal + ' ' + stdUnit
      : '单文件提取并核验：' + targetTotal + ' ' + stdUnit;

    row.parseStatus = 'PARSED';
    row.returnRejectReason = '';
    row.parsedResult = {
      mode: 'AI',
      parsedAt: nowStr,
      quantValue: String(targetTotal),
      quantUnit: stdUnit,
      calcFormula,
      yoyText: baseHist !== null && baseHist > 0
        ? (((targetTotal - baseHist) / baseHist) * 100 >= 0 ? '+' : '') + (((targetTotal - baseHist) / baseHist) * 100).toFixed(1) + '%'
        : '—',
      confidence: warnings.length > 0 ? '需复核' : '高',
      warnings,
      missingPoints: [],
      breakdown,
      citations: breakdown.map(b => ({
        attId: b.attId,
        fileName: b.fileName,
        pageRef: b.pageRef,
        excerpt: b.excerpt
      }))
    };
  } else {
    const company = state.batch?.companyName || '公司';
    const year = state.batch?.reportYear || '2026';
    const fileNames = atts.map(a => '《' + a.fileName.replace(/\.[^.]+$/, '') + '》');
    const firstFile = fileNames[0] || '部门提交材料';
    const secondFile = fileNames[1] || '';
    const extraNote = row.externalNote ? ('此外，部门补充说明：' + row.externalNote.trim() + '。') : '';

    const qualText =
      '报告期内（' + year + '年度），' + company + '围绕「' + row.name + '」建立了完善的治理与执行机制。' +
      '根据' + firstFile + '（见附件1-' + (atts[0]?.pageRef || '第4页') + '），公司由' + row.deptName + '牵头统筹相关制度落地与日常监督，明确了年度管理目标、责任分工及内部考核要求。' +
      (secondFile
        ? '在年度执行层面，结合' + secondFile + '（见附件2-' + (atts[1]?.pageRef || '第2页') + '），报告期内已完成全覆盖专项排查、专题审议与配套培训宣贯，相关举措已形成闭环留痕。'
        : '在年度执行层面，公司已按季度开展常态化监督检查并保留完整审批与执行记录。') +
      extraNote;

    const coveredPoints = ['管理制度与归口职责明确', '已提供报告期内正式制度或审批文件'];
    const missingPoints = [];
    if (atts.length < 2 && !row.externalNote) {
      missingPoints.push('当前仅上传 1 份制度类文件，建议补充本年度具体执行记录或量化成效证明（如培训人次、检查覆盖率）。');
    } else {
      coveredPoints.push('已覆盖本年度具体执行举措与留痕佐证');
    }

    row.parseStatus = 'PARSED';
    row.returnRejectReason = '';
    row.parsedResult = {
      mode: 'AI',
      parsedAt: nowStr,
      qualText,
      confidence: missingPoints.length > 0 ? '需复核' : '高',
      warnings: missingPoints.length > 0 ? ['附件缺少部分年度执行佐证要点，可补充说明或退回部门补传。'] : [],
      coveredPoints,
      missingPoints,
      breakdown: [],
      citations: atts.map((a, idx) => ({
        attId: a.id,
        fileName: a.fileName,
        pageRef: a.pageRef || ('第 ' + (idx + 3) + ' 页'),
        excerpt: idx === 0
          ? '原文摘录：明确由' + row.deptName + '负责「' + row.name + '」相关制度制定、年度目标拆解及定期向管理层汇报。'
          : '原文摘录：' + year + '年度按计划开展专项落实与复盘，形成会议纪要及过程留痕台账。'
      }))
    };
  }

  recomputeDeptSheetCounts(state);
  return row.parsedResult;
}

export function syncAdoptedSheetRowsToDownstream(state, targetSheetKeys = null) {
  const sg = ensureSheetGenInitialized(state);
  const keySet = targetSheetKeys ? new Set(targetSheetKeys) : null;
  const adoptedRows = (sg.rows || []).filter(r =>
    r.parseStatus === 'ADOPTED' && (!keySet || keySet.has(r.sheetKey))
  );
  if (adoptedRows.length === 0) {
    return { syncedRows: 0, archivedFiles: 0 };
  }

  const involvedKeys = [...new Set(adoptedRows.map(r => r.sheetKey))];
  syncSheetGenToPathTwo(state, involvedKeys);

  let syncedRows = 0;
  let archivedFiles = 0;
  const year = state.batch?.reportYear || '2026';

  for (const row of adoptedRows) {
    const res = row.parsedResult || {};
    const targetEntries = (state.entries || []).filter(e =>
      e.entryMode !== 'DELEGATED_AGG' &&
      e.dpCode === row.dpCode &&
      e.deptId === row.deptId
    );
    for (const ent of targetEntries) {
      if (res.naConfirmed) {
        ent.naConfirmed = true;
        ent.naReason = res.naReason || '';
        ent.auditStatus = 'SUBMITTED';
      } else if (row.sheetType === 'QUANT') {
        const val = res.quantValue ?? '';
        const num = Number(String(val).replace(/[,，\s]/g, ''));
        ent.rawValue = String(val);
        ent.rawUnit = res.quantUnit || row.stdUnit || ent.stdUnit || '';
        ent.stdValue = Number.isFinite(num) && String(val).trim() !== '' ? num : null;
        ent.stdUnit = row.stdUnit || ent.stdUnit || '';
        ent.auditStatus = 'SUBMITTED';
      } else {
        ent.rawValue = res.qualText || '';
        ent.qualResponse = res.qualText || '';
        ent.auditStatus = 'SUBMITTED';
      }
      ent.dataSource = 'SHEET_LINK_AI';
      ent.evidenceStatus = (row.collectedAttachments || []).length > 0 ? 'COMPLETE' : ent.evidenceStatus;
    }

    state.evidences = state.evidences || [];
    for (const att of (row.collectedAttachments || [])) {
      const evId = 'EV-SGL-' + att.id;
      if (!state.evidences.some(ev => ev.id === evId)) {
        const linkedIds = targetEntries.map(e => e.id);
        const orgName = targetEntries[0]?.orgName || '全集团统筹';
        const stdFileName = orgName + '_' + row.deptName + '_' + row.dpCode + '_收资附件_' + year + '全年_' + String(archivedFiles + 1).padStart(2, '0') + '.' + (att.fileName.split('.').pop() || 'pdf');
        state.evidences.push({
          id: evId,
          origFileName: att.fileName,
          stdFileName,
          docCategory: '收资链接回传凭证',
          orgId: targetEntries[0]?.orgId || 'ORG-ALL',
          orgName,
          deptId: row.deptId,
          deptName: row.deptName,
          entryIds: linkedIds,
          periodStart: year + '-01',
          periodEnd: year + '-12',
          issuerEntity: state.batch?.companyName || orgName,
          certValidUntil: '',
          verifyStatus: 'PASS',
          inboxState: 'ARCHIVED',
          ocrStatus: 'SUCCESS',
          extractedValue: row.sheetType === 'QUANT' ? String(res.quantValue || '') : '已提炼定性披露依据',
          extractedUnit: row.sheetType === 'QUANT' ? (res.quantUnit || row.stdUnit || '') : '',
          pageNo: 1,
          bbox: { top: 42, left: 8, width: 84, height: 14 },
          confidence: 0.96
        });
        archivedFiles++;
      }
    }

    row.syncedResultAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    syncedRows++;
  }

  syncDelegatedParents(state.entries, state);
  return { syncedRows, archivedFiles };
}

// 为演示数据集预置少量已回传并解析的样例数据，方便开箱即可在「回收资料与解析」查看完整闭环
export function seedDemoCollectedAttachments(state) {
  const sg = ensureSheetGenInitialized(state);
  const rows = sg.rows || [];
  if (rows.length === 0) return;
  const ehsDs = (sg.deptSheets || []).find(s => s.deptId === 'DEPT-EHS') || sg.deptSheets?.[0];
  if (!ehsDs) return;
  ensureDeptShareLink(state, ehsDs.sheetKey);
  const quantSamples = rows.filter(r => r.sheetKey === ehsDs.sheetKey && r.sheetType === 'QUANT').slice(0, 2);
  const qualSamples = rows.filter(r => r.sheetKey === ehsDs.sheetKey && r.sheetType === 'QUAL').slice(0, 1);
  const targets = [...quantSamples, ...qualSamples];
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
  for (const r of targets) {
    if ((r.collectedAttachments || []).length > 0) continue;
    const tpls = getSuggestedAttachmentsForRow(r);
    r.collectedAttachments = tpls.map((tpl, idx) => ({
      id: 'ATT-DEMO-' + r.dpCode.replace(/[^A-Za-z0-9]/g, '') + '-' + idx,
      fileName: tpl.fileName,
      fileType: tpl.fileType,
      sizeText: tpl.sizeText,
      pageCount: tpl.pageCount,
      pageRef: tpl.pageRef,
      uploadedAt: nowStr,
      uploader: ehsDs.owner || '王安环'
    }));
    parseSheetRowAttachments(state, r.id);
  }
  if (ehsDs.shareLink) {
    ehsDs.shareLink.lastSubmitAt = nowStr;
    ehsDs.shareLink.lastSubmitter = ehsDs.owner || '王安环';
  }
  recomputeDeptSheetCounts(state);
}
