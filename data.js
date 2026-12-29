import { MASTER_DATAPOINTS as _MASTER_DATAPOINTS } from './catalog_data.js';
export const MASTER_DATAPOINTS = _MASTER_DATAPOINTS;

// 静态标准字典、单位换算库、以及大/中/小三种企业体量预设数据

export const UNIT_FACTORS = {
  // 电能基准: 万kWh
  '万kWh': { dim: 'ENERGY', base: '万kWh', toBase: 1 },
  'kWh': { dim: 'ENERGY', base: '万kWh', toBase: 0.0001 },
  'MWh': { dim: 'ENERGY', base: '万kWh', toBase: 0.1 },
  // 质量基准: 吨
  '吨': { dim: 'MASS', base: '吨', toBase: 1 },
  '千克': { dim: 'MASS', base: '吨', toBase: 0.001 },
  '万吨': { dim: 'MASS', base: '吨', toBase: 10000 },
  // 碳足迹基准: kgCO2e/台
  'kgCO2e/台': { dim: 'PCF', base: 'kgCO2e/台', toBase: 1 },
  'tCO2e/台': { dim: 'PCF', base: 'kgCO2e/台', toBase: 1000 },
  // 体积基准: 万m³
  '万m³': { dim: 'VOLUME', base: '万m³', toBase: 1 },
  'm³': { dim: 'VOLUME', base: '万m³', toBase: 0.0001 },
  // 金额基准: 万元
  '万元': { dim: 'CURRENCY', base: '万元', toBase: 1 },
  '元': { dim: 'CURRENCY', base: '万元', toBase: 0.0001 },
  '亿元': { dim: 'CURRENCY', base: '万元', toBase: 10000 },
  // 人员基准: 人
  '人': { dim: 'COUNT', base: '人', toBase: 1 },
  '家': { dim: 'ORG_COUNT', base: '家', toBase: 1 },
  '项': { dim: 'ITEM', base: '项', toBase: 1 },
  '人次': { dim: 'P_TIMES', base: '人次', toBase: 1 },
  '小时': { dim: 'TIME', base: '小时', toBase: 1 },
  // 百分比
  '%': { dim: 'RATIO', base: '%', toBase: 1 },
  // 排放量基准: tCO2e
  'tCO2e': { dim: 'EMISSION', base: 'tCO2e', toBase: 1 },
  'kgCO2e': { dim: 'EMISSION', base: 'tCO2e', toBase: 0.001 }
};

export function convertToStd(rawValue, rawUnit, stdUnit) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) return null;
  const num = Number(String(rawValue).replace(/,/g, '').trim());
  if (!Number.isFinite(num)) return null;
  if (!rawUnit || rawUnit === stdUnit) return Number(num.toFixed(6));
  const fFrom = UNIT_FACTORS[rawUnit];
  const fTo = UNIT_FACTORS[stdUnit];
  if (!fFrom || !fTo || fFrom.dim !== fTo.dim) return Number(num.toFixed(6));
  const inBase = num * fFrom.toBase;
  const inTarget = inBase / fTo.toBase;
  return Number(inTarget.toFixed(6));
}

export const AGG_RULE_OPTIONS = {
  QUANT: [
    { value: 'SUM', label: 'SUM（求和）' },
    { value: 'AVG', label: 'AVG（算术平均）' },
    { value: 'WEIGHTED_AVG', label: 'WEIGHTED_AVG（加权平均）' },
    { value: 'MAX', label: 'MAX（取最大值）' },
    { value: 'MIN', label: 'MIN（取最小值）' },
    { value: 'LATEST', label: 'LATEST（取最新/主口径）' },
    { value: 'CUSTOM', label: 'CUSTOM（基于下发任务自定义公式）' },
    { value: 'MANUAL_LOCK', label: 'MANUAL_LOCK（人工锁定汇总值）' }
  ],
  QUAL: [
    { value: 'CONCAT', label: 'CONCAT（按部门/主体拼接汇总）' },
    { value: 'LATEST', label: 'LATEST（取牵头部门定稿）' },
    { value: 'CUSTOM', label: 'CUSTOM（指定参与汇总任务行）' }
  ]
};

export const COLLECT_CYCLE_OPTIONS = [
  { value: 'ANNUAL', label: '年度', shortLabel: '按年', slots: 1 },
  { value: 'QUARTERLY', label: '季度', shortLabel: '按季', slots: 4 },
  { value: 'MONTHLY', label: '月度', shortLabel: '按月', slots: 12 }
];

export const TIME_AGG_OPTIONS = [
  { value: 'SUM', label: '累计求和（流量指标）', shortLabel: '累计求和' },
  { value: 'LATEST', label: '期末最新值（时点指标）', shortLabel: '期末最新值' },
  { value: 'AVG', label: '期均值（比率/均值）', shortLabel: '期均值' }
];

export const DEFAULT_CYCLE_BY_DP = {
  'E3.1.2-06': { cycle: 'MONTHLY', timeAgg: 'SUM' },
  'E3.1.2-09': { cycle: 'MONTHLY', timeAgg: 'SUM' },
  'E2.3.1-04': { cycle: 'MONTHLY', timeAgg: 'SUM' },
  'E3.2.1-01': { cycle: 'MONTHLY', timeAgg: 'SUM' },
  'S1.1.2-01': { cycle: 'QUARTERLY', timeAgg: 'LATEST' },
  'S1.1.2-03': { cycle: 'QUARTERLY', timeAgg: 'LATEST' },
  'S2.1.4-01': { cycle: 'QUARTERLY', timeAgg: 'LATEST' },
  'S1.3.1-01': { cycle: 'QUARTERLY', timeAgg: 'SUM' }
};

export function getPeriodSlotsForCycle(cycle, year = '2026') {
  const y = String(year || '2026');
  if (cycle === 'MONTHLY') {
    return Array.from({ length: 12 }, (_, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      return { key: y + '-' + mm, label: (idx + 1) + '月', monthNo: idx + 1, quarterNo: Math.floor(idx / 3) + 1 };
    });
  }
  if (cycle === 'QUARTERLY') {
    return [1, 2, 3, 4].map(q => ({ key: y + '-Q' + q, label: 'Q' + q, quarterNo: q }));
  }
  return [{ key: y, label: y + '全年' }];
}


// 严格对齐阶段一「ESG披露与评级对标体系选择」三组官方口径（含 513 底表已映射的 S&P CSA）
export const REGULATORY_CATALOG = [
  { code: 'A_SHARE', name: '沪深北交易所《上市公司可持续发展报告指引》', shortName: '沪深北交易所指引' },
  { code: 'HKEX', name: '香港联交所《环境、社会及管治报告守则》', shortName: '香港联交所守则' },
  { code: 'CSRD', name: '欧盟 CSRD（企业可持续发展报告指令）', shortName: '欧盟 CSRD / ESRS' }
];
export const DISCLOSURE_CATALOG = [
  { code: 'MOF', name: '财政部《企业可持续披露准则——基本准则（试行）》', shortName: '财政部基本准则' },
  { code: 'ISSB', name: 'ISSB《国际财务报告可持续披露准则》（IFRS S1/S2）', shortName: 'ISSB (IFRS S1/S2)' },
  { code: 'GRI', name: 'GRI 可持续发展报告标准', shortName: 'GRI 标准' }
];
export const STANDARD_CATALOG = [...REGULATORY_CATALOG, ...DISCLOSURE_CATALOG];
export const RATING_SYSTEMS = [
  { code: 'ECOVADIS', name: 'EcoVadis 企业社会责任评级', shortName: 'EcoVadis 评级' },
  { code: 'MSCI', name: 'MSCI ESG 评级', shortName: 'MSCI ESG 评级' },
  { code: 'CDP', name: 'CDP 气候变化信息披露', shortName: 'CDP 气候/水安全' },
  { code: 'SBTI', name: 'SBTi 科学碳目标倡议', shortName: 'SBTi 科学碳目标' },
  { code: 'CSA', name: 'S&P CSA 标普企业可持续发展评估', shortName: 'S&P CSA 评估' }
];
export const FRAMEWORK_GROUPS = [
  { key: 'regulatory', title: '监管与合规要求', items: REGULATORY_CATALOG },
  { key: 'disclosure', title: '披露准则/框架', items: DISCLOSURE_CATALOG },
  { key: 'rating', title: '评级与评价体系', items: RATING_SYSTEMS }
];

// 统一指标-体系匹配函数（覆盖 513 底表原生 7 套映射 + CSRD/MSCI/CDP/SBTi 专业口径映射）
export function dpMatchesFrameworkCode(dp, code) {
  if (!dp || !code) return false;
  if ((dp.standardCodes || []).includes(code) || (dp.ratingCodes || []).includes(code)) return true;
  const l2 = dp.level2Id || dp.topicId || '';
  const l3 = dp.level3Id || '';
  if (code === 'CSRD') {
    return (dp.standardCodes || []).includes('ISSB') || (dp.standardCodes || []).includes('GRI');
  }
  if (code === 'MSCI') {
    return ['E1', 'E2', 'E3', 'S1', 'S2', 'G1', 'G2', 'G3'].includes(l2) &&
      ((dp.ratingCodes || []).includes('CSA') || (dp.standardCodes || []).includes('ISSB') || (dp.standardCodes || []).includes('HKEX'));
  }
  if (code === 'CDP') {
    return l2 === 'E1' || l3 === 'E3.1' || l3 === 'E3.2';
  }
  if (code === 'SBTI') {
    return l2 === 'E1' || l3 === 'E3.1';
  }
  return false;
}
// 严格采用 SASB 官方 11 大门类（SICS 11 Sectors）
export const INDUSTRY_CATALOG = [
  { code: 'CG', name: '消费品' },
  { code: 'EM', name: '采掘和矿物加工' },
  { code: 'FN', name: '金融行业' },
  { code: 'FB', name: '食品和饮料' },
  { code: 'HC', name: '卫生保健' },
  { code: 'IF', name: '基础设施' },
  { code: 'RR', name: '可再生资源和替代能源' },
  { code: 'RT', name: '资源转换' },
  { code: 'SV', name: '服务业' },
  { code: 'TC', name: '技术与通信' },
  { code: 'TR', name: '运输' }
];

// SASB 11 大行业与 513 通用底表专业口径映射（覆盖每行业核心实质性议题域）
const SASB_SECTOR_TOPICS = {
  CG: ['E1', 'E3', 'S1', 'S2', 'S3', 'G1', 'G2', 'G3'],
  EM: ['E1', 'E2', 'E3', 'E4', 'S1', 'S4', 'G1', 'G2', 'G3'],
  FN: ['E1', 'S1', 'S3', 'G1', 'G2', 'G3'],
  FB: ['E1', 'E2', 'E3', 'E4', 'S1', 'S2', 'S3', 'G1', 'G3'],
  HC: ['E1', 'E2', 'S1', 'S2', 'S3', 'G1', 'G2', 'G3'],
  IF: ['E1', 'E2', 'E3', 'E4', 'S1', 'S3', 'S4', 'G1', 'G2', 'G3'],
  RR: ['E1', 'E2', 'E3', 'E4', 'S1', 'S2', 'G1', 'G2', 'G3'],
  RT: ['E1', 'E2', 'E3', 'S1', 'S2', 'S3', 'G1', 'G2', 'G3'],
  SV: ['E1', 'S1', 'S3', 'S4', 'G1', 'G2', 'G3'],
  TC: ['E1', 'E3', 'S1', 'S2', 'S3', 'G1', 'G2', 'G3'],
  TR: ['E1', 'E2', 'E3', 'S1', 'S3', 'G1', 'G2', 'G3']
};

export function dpMatchesIndustryCode(dp, indCode) {
  if (!dp || !indCode || indCode === 'ALL' || indCode === 'GENERAL') return true;
  if ((dp.industryCodes || []).includes(indCode)) return true;
  const topics = SASB_SECTOR_TOPICS[indCode];
  if (!topics) return true;
  const l2 = dp.level2Id || dp.topicId || '';
  if (!topics.includes(l2)) return false;
  // 按行业特征做细粒度差异化（避免 11 行业计数雷同）
  if (indCode === 'FN' || indCode === 'SV') {
    if (l2 === 'E1' && dp.sheetType === 'QUANT' && !(dp.standardCodes || []).includes('ISSB')) return false;
  }
  if (indCode === 'TC') {
    if (l2 === 'E3' && dp.level3Id === 'E3.3') return false;
  }
  if (indCode === 'HC' || indCode === 'CG') {
    if (l2 === 'E2' && dp.level3Id === 'E2.2') return false;
  }
  return true;
}

export function getDpSasbIndustries(dp) {
  return INDUSTRY_CATALOG.filter(ind => dpMatchesIndustryCode(dp, ind.code));
}

// 对齐 Boss 后端 LibraryFieldValidator / ModelIndicatorReq / CustomIndicator 字典
export const BOSS_INDICATOR_ENUMS = {
  esgDimensions: [
    { value: 1, pillar: 'E', label: '环境（E）' },
    { value: 2, pillar: 'S', label: '社会（S）' },
    { value: 3, pillar: 'G', label: '治理（G）' },
    { value: 4, pillar: 'O', label: '其他' }
  ],
  indicatorNatures: [
    { value: 1, sheetType: 'QUANT', label: '定量' },
    { value: 2, sheetType: 'QUAL', label: '定性' }
  ],
  indicatorCategories: ['管理方法', '数据绩效', '目标', '培训', '负面清单'],
  disclosureRequirements: ['强制披露', '不遵守就解释', '鼓励披露', '核心披露', '标准披露', '评级考察', '问卷填报', '行业指标'],
  indicatorTypes: [
    { value: 2, label: '数值型' },
    { value: 3, label: '文本型' },
    { value: 0, label: '判断型' },
    { value: 6, label: '表格型' },
    { value: 1, label: '目录型' },
    { value: 4, label: '能源组件' },
    { value: 5, label: '排放组件' }
  ],
  unitTypes: [
    { value: 1, label: '单体单位' },
    { value: 2, label: '复合单位' },
    { value: 3, label: '百分比（%）' }
  ],
  fillWays: [
    { value: 0, label: '手动填报' },
    { value: 1, label: '自动公式计算' }
  ],
  yearSummaries: [
    { value: 0, label: '累计值' },
    { value: 1, label: '最新值' },
    { value: 2, label: '不汇总' }
  ],
  subCompanySummaries: [
    { value: 0, label: '汇总' },
    { value: 1, label: '不汇总' }
  ]
};

export const FRAMEWORKS = [...REGULATORY_CATALOG, ...DISCLOSURE_CATALOG, ...RATING_SYSTEMS];

// 阶段一「调研访谈」与阶段二「重要性议题分析」可关联记录（真实联动阶段三指标体系与 AI 收资表）
export const UPSTREAM_RESEARCH_PROJECTS = [
  {
    id: 'RES-2026-01',
    period: '2026',
    name: '2026 年度 ESG 前期调研与合规诊断项目',
    standards: ['A_SHARE', 'MOF', 'ISSB', 'GRI'],
    ratings: ['ECOVADIS'],
    industry: 'RT',
    summary: '5 部门访谈 · 9 条访谈洞察 · 24 项待补 TODO'
  },
  {
    id: 'RES-2026-EU',
    period: '2026',
    name: '2026 欧盟出海 CSRD / CBAM 专项调研',
    standards: ['CSRD', 'ISSB', 'GRI'],
    ratings: ['ECOVADIS', 'CDP', 'SBTI'],
    industry: 'RT',
    summary: '聚焦气候转型、范围1/2/3与产品碳足迹'
  },
  {
    id: 'RES-2025-01',
    period: '2025',
    name: '2025 年度 ESG 调研与合规诊断归档',
    standards: ['A_SHARE', 'GRI'],
    ratings: ['ECOVADIS'],
    industry: 'RT',
    summary: '上年度历史调研归档'
  }
];

export const UPSTREAM_MATERIALITY_ANALYSES = [
  {
    id: 'MAT-2026-01',
    period: '2026',
    name: '2026 年度双重重要性议题分析（10 项实质性议题）',
    topics: ['E1', 'E2', 'E3', 'E4', 'S1', 'S2', 'S3', 'G1', 'G2', 'G3']
  },
  {
    id: 'MAT-2026-CLIMATE',
    period: '2026',
    name: '2026 气候与供应链专项议题评估（6 项议题）',
    topics: ['E1', 'E2', 'E3', 'S2', 'G1', 'G3']
  },
  {
    id: 'MAT-2025-01',
    period: '2025',
    name: '2025 年度双重重要性议题分析归档',
    topics: ['E1', 'E2', 'E3', 'S1', 'S2', 'S3', 'G1', 'G2']
  }
];

export const STATIC_FAQ = [
  {
    q: '办公区与生产车间共用电表如何分摊？',
    a: '优先按分项计量表读取；无独立分表时按建筑面积占比分摊，并在填报备注中注明分摊比例与依据。',
    dpCodes: ['E3.1.2-06']
  },
  {
    q: '自发自用屋顶光伏是否计入外购电力？',
    a: '不计入。外购电网电量填报至 DP-E-008；自发自用屋顶光伏电量单独填报至 DP-E-018，避免重复统计。',
    dpCodes: ['E3.1.2-06', 'E3.1.2-09']
  },
  {
    q: '危废转移联单计量单位为千克时怎么填？',
    a: '在单位下拉框中选择“千克”后直接填入联单原始数值，系统自动按 1 吨 = 1000 千克换算至集团标准单位。',
    dpCodes: ['E2.3.1-04']
  },
  {
    q: '外包与劳务派遣人员是否计入在职员工与安全培训？',
    a: '在职员工总数仅统计签订正式劳动合同人员；职业健康与安全生产培训覆盖人数需同时涵盖在场劳务派遣及外包作业人员。',
    dpCodes: ['S1.1.2-01', 'S1.1.2-03']
  },
  {
    q: '如何填写 A 股第七条“不适用”议题说明？',
    a: '勾选“确认不适用”后必须填写客观依据（如全部生产基地位于合规工业园、不涉及生态保护红线），并上传园区规划环评合规证明。',
    dpCodes: ['E4.1.2-01']
  }
];

// 原子采集项主字典统一从 ./catalog_data.js 导入（共 513 项五级通用指标）

// 集团衍生指标（DAG 拓扑计算定义）
export const DERIVED_METRICS = [
  {
    metricCode: 'IND-E-008',
    name: '集团外购电力消耗总量',
    pillar: 'E',
    calcMode: 'DIRECT_DP',
    dependsOn: ['E3.1.2-06'],
    stdUnit: '万kWh',
    formulaText: 'SUM(E3.1.2-06)',
    history2025: 1580,
    clauses: ['A股第25条', 'IFRS S2-29(a)', 'GRI 302-1'],
    yoyThreshold: 50
  },
  {
    metricCode: 'IND-E-018',
    name: '集团自发自用光伏发电总量',
    pillar: 'E',
    calcMode: 'DIRECT_DP',
    dependsOn: ['E3.1.2-09'],
    stdUnit: '万kWh',
    formulaText: 'SUM(E3.1.2-09)',
    history2025: 0,
    clauses: ['A股第35条', 'GRI 302-1'],
    yoyThreshold: 100
  },
  {
    metricCode: 'IND-E-RATIO-01',
    name: '集团可再生能源用电占比',
    pillar: 'E',
    calcMode: 'RATIO_DAG',
    dependsOn: ['E3.1.2-09', 'E3.1.2-06'],
    stdUnit: '%',
    formulaText: 'SUM(E3.1.2-09) ÷ (SUM(E3.1.2-06) + SUM(E3.1.2-09)) × 100%',
    history2025: 0,
    clauses: ['A股第35条', 'IFRS S2', 'EcoVadis'],
    yoyThreshold: 100
  },
  {
    metricCode: 'IND-E-GHG-02',
    name: '范围二外购电力温室气体排放量',
    pillar: 'E',
    calcMode: 'EMISSION_DAG',
    dependsOn: ['E3.1.2-06'],
    stdUnit: 'tCO2e',
    factor: 5.366, // 0.5366 tCO2/MWh = 5.366 tCO2/万kWh
    formulaText: 'SUM(E3.1.2-06) × 5.366 tCO2e/万kWh（全国电网平均排放因子）',
    history2025: 8478.28,
    clauses: ['A股第25条', 'IFRS S2-29(a)', 'GRI 305-2'],
    yoyThreshold: 50
  },
  {
    metricCode: 'IND-E-031',
    name: '集团危险废物合规处置总量',
    pillar: 'E',
    calcMode: 'DIRECT_DP',
    dependsOn: ['E2.3.1-04'],
    stdUnit: '吨',
    formulaText: 'SUM(E2.3.1-04)',
    history2025: 21.2,
    clauses: ['A股第32条', 'GRI 306-3'],
    yoyThreshold: 50
  },
  {
    metricCode: 'IND-S-RATIO-01',
    name: '集团女性员工占比',
    pillar: 'S',
    calcMode: 'RATIO_DAG',
    dependsOn: ['S1.1.2-03', 'S1.1.2-01'],
    stdUnit: '%',
    formulaText: 'SUM(S1.1.2-03) ÷ SUM(S1.1.2-01) × 100%',
    history2025: 34.5,
    clauses: ['港交所B1.1', 'GRI 405-1', 'CSA'],
    yoyThreshold: 30
  },
  {
    metricCode: 'IND-E-EXT01',
    name: '主力出口产品单件碳足迹值',
    pillar: 'E',
    calcMode: 'DIRECT_DP',
    dependsOn: ['E1.2.7-01'],
    stdUnit: 'kgCO2e/台',
    formulaText: 'LATEST(E1.2.7-01)',
    history2025: 0,
    clauses: ['A股第25条', 'IFRS S2', '欧盟ESRS E1'],
    yoyThreshold: 50
  },
  {
    metricCode: 'IND-G-005',
    name: '签署行为准则核心供应商总数',
    pillar: 'S',
    calcMode: 'DIRECT_DP',
    dependsOn: ['S2.1.4-01'],
    stdUnit: '家',
    formulaText: 'SUM(S2.1.4-01)',
    history2025: 31,
    clauses: ['A股第47条', '港交所B5', 'EcoVadis SUP600'],
    yoyThreshold: 50
  }
];

// 三种企业体量预设构建器（返回深拷贝）

// 初始化空工作台（真实零数据初始态，保留企业与组织基础档案）
export function createBlankState(scale) {
  const full = createPresetState(scale);
  return {
    ...full,
    upstreamReady: false,
    batch: {
      ...full.batch,
      status: 'DRAFT'
    },
    companyIndicators: [],
    dispatchPlans: {},
    packageStrategy: scale === 'large' ? 'BY_DEPT_ORG' : 'BY_DEPT',
    packageDraftOverrides: {},
    packages: [],
    entries: [],
    evidences: [],
    aiSuggestions: full.aiSuggestions.map(s => ({ ...s, status: 'PENDING' })),
    sheetGen: {
      status: 'EMPTY',
      mode: 'AI_FUSED',
      version: '未生成',
      generatedAt: '',
      inputs: [],
      deptSheets: []
    },
    aggRuleOverrides: {},
    collectCycleOverrides: {},
    timeAggOverrides: {},
    customAggFormulas: {},
    indicatorOverrides: {},
    customDatapoints: [],
    manualAggValues: {},
    snapshots: []
  };
}

export function createPresetState(scale) {
  let preset;
  if (scale === 'small') {
    preset = buildSmallCompanyPreset();
  } else if (scale === 'large') {
    preset = buildLargeGroupPreset();
  } else {
    preset = buildMediumCompanyPreset();
  }
  const dpSet = [];
  const collectCycleOverrides = {};
  const timeAggOverrides = {};
  const year = preset.batch?.reportYear || '2026';

  // 为多频率预设填报行自动生成真实分期数据（月度 / 季度 / 年度），确保按期填报与两阶段汇总完全闭环
  const monthWeights = [0.076, 0.072, 0.082, 0.084, 0.086, 0.091, 0.095, 0.094, 0.085, 0.081, 0.078, 0.076];
  const quarterTrend = [0.96, 0.98, 0.99, 1.0];
  for (const e of preset.entries) {
    const cfg = DEFAULT_CYCLE_BY_DP[e.dpCode];
    const cycle = e.sheetType === 'QUANT' && cfg ? cfg.cycle : 'ANNUAL';
    const timeAgg = e.sheetType === 'QUANT' && cfg ? cfg.timeAgg : (e.sheetType === 'QUANT' ? 'SUM' : 'LATEST');
    e.collectCycle = cycle;
    e.timeAggRule = timeAgg;
    if (cycle !== 'ANNUAL' && e.entryMode !== 'DELEGATED_AGG') {
      const orgCfg = (preset.batch.orgs || []).find(o => o.id === e.orgId);
      const startM = Number((orgCfg?.startMonth || year + '-01').split('-')[1] || 1);
      const endM = Number((orgCfg?.endMonth || year + '-12').split('-')[1] || 12);
      const pv = {};
      const rawNum = e.rawValue !== '' && e.rawValue !== null && e.rawValue !== undefined ? Number(String(e.rawValue).replace(/,/g, '')) : NaN;
      if (cycle === 'MONTHLY' && Number.isFinite(rawNum)) {
        const activeMonths = (e.monthsCovered && e.monthsCovered.length > 0)
          ? e.monthsCovered.map(m => Number(m)).filter(m => m >= startM && m <= endM)
          : Array.from({ length: endM - startM + 1 }, (_, i) => startM + i);
        const wSum = activeMonths.reduce((acc, m) => acc + (monthWeights[m - 1] || 1 / 12), 0) || 1;
        let accVal = 0;
        activeMonths.forEach((m, idx) => {
          const key = year + '-' + String(m).padStart(2, '0');
          const val = idx === activeMonths.length - 1
            ? Number((rawNum - accVal).toFixed(2))
            : Number((rawNum * ((monthWeights[m - 1] || 1 / 12) / wSum)).toFixed(2));
          accVal += val;
          pv[key] = String(val);
        });
      } else if (cycle === 'QUARTERLY' && Number.isFinite(rawNum)) {
        const startQ = Math.floor((startM - 1) / 3) + 1;
        const endQ = Math.floor((endM - 1) / 3) + 1;
        const activeQs = [];
        for (let q = startQ; q <= endQ; q++) activeQs.push(q);
        if (timeAgg === 'SUM') {
          const each = Number((rawNum / activeQs.length).toFixed(2));
          let acc = 0;
          activeQs.forEach((q, idx) => {
            const v = idx === activeQs.length - 1 ? Number((rawNum - acc).toFixed(2)) : each;
            acc += v;
            pv[year + '-Q' + q] = String(v);
          });
        } else {
          activeQs.forEach((q, idx) => {
            const v = idx === activeQs.length - 1 ? rawNum : Math.round(rawNum * quarterTrend[q - 1]);
            pv[year + '-Q' + q] = String(v);
          });
        }
      }
      e.periodValues = pv;
    } else if (!e.periodValues) {
      e.periodValues = {};
    }
  }
  const plans = {};
  const leafEntries = preset.entries.filter(e => e.entryMode !== 'DELEGATED_AGG');
  for (const e of leafEntries) {
    if (!dpSet.includes(e.dpCode)) dpSet.push(e.dpCode);
    if (!plans[e.dpCode]) plans[e.dpCode] = [];
    plans[e.dpCode].push({
      id: 'PLAN-' + e.id,
      deptId: e.deptId,
      deptName: e.deptName,
      orgId: e.orgId,
      orgName: e.orgName,
      sliceKey: e.sliceKey,
      sliceLabel: e.sliceLabel,
      aggWeight: e.aggWeight || 1,
      publishedEntryId: e.id
    });
  }

  // 预置真实业务中的「未分派」与「已分派·待下发」指标，完整呈现任务下发三态闭环
  const depts = preset.batch.departments || [];
  const hrDept = depts.find(d => /人力|人事/.test(d.name)) || depts[0];
  const bodDept = depts.find(d => /董事|法务|风控/.test(d.name)) || depts[depts.length - 1] || depts[0];

  // 2 项未分派指标（已选入企业指标体系，待分派责任部门）
  for (const unassignedCode of ['E3.2.1-01', 'E3.3.1-01']) {
    if (!dpSet.includes(unassignedCode)) dpSet.push(unassignedCode);
  }
  // 2 项已分派·待下发指标（已配置责任分派计划，尚未正式发布进任务包）
  const pendingPublishSeeds = [
    { dpCode: 'S1.3.1-01', dept: hrDept, sliceKey: 'HR_TRAIN', sliceLabel: '全集团培训与发展' },
    { dpCode: 'G3.1.1-01', dept: bodDept, sliceKey: 'ETHICS_ALL', sliceLabel: '集团合规与商业道德' }
  ];
  for (const seed of pendingPublishSeeds) {
    if (!dpSet.includes(seed.dpCode)) dpSet.push(seed.dpCode);
    if (!plans[seed.dpCode] && seed.dept) {
      plans[seed.dpCode] = [{
        id: 'PLAN-PEND-' + seed.dpCode,
        deptId: seed.dept.id,
        deptName: seed.dept.name,
        orgId: 'ORG-ALL',
        orgName: '全集团统筹',
        sliceKey: seed.sliceKey,
        sliceLabel: seed.sliceLabel,
        aggWeight: 1,
        publishedEntryId: null
      }];
    }
  }

  return {
    ...preset,
    upstreamReady: true,
    companyIndicators: dpSet,
    dispatchPlans: plans,
    collectCycleOverrides,
    timeAggOverrides,
    customAggFormulas: {},
    packageStrategy: scale === 'large' ? 'BY_DEPT_ORG' : 'BY_DEPT',
    packageDraftOverrides: {}
  };
}

function buildSmallCompanyPreset() {
  return {
    scale: 'small',
    batch: {
      id: 'BATCH-2026-SM',
      name: '星辰精密制造 2026 年度 ESG 收资',
      companyName: '星辰精密制造有限公司',
      scaleLabel: '小型单主体企业（1 实体 / 3 部门）',
      reportYear: '2026',
      deadline: '2026-12-31',
      status: 'PUBLISHED',
      selectedFrameworks: ['GRI', 'ECOVADIS'],
      orgs: [
        { id: 'ORG-HQ', name: '星辰精密总部工厂', startMonth: '2026-01', endMonth: '2026-12' }
      ],
      departments: [
        { id: 'DEPT-EHS', name: '安环生产部', owner: '陈工', contact: '138****1021' },
        { id: 'DEPT-HR', name: '综合人事部', owner: '林主管', contact: '139****3302' },
        { id: 'DEPT-PUR', name: '采购部', owner: '周经理', contact: '137****8810' }
      ]
    },
    packages: [
      {
        id: 'PKG-SM-EHS',
        parentPackageId: null,
        level: 1,
        name: '安环生产部收资包',
        deptId: 'DEPT-EHS',
        deptName: '安环生产部',
        orgId: 'ORG-HQ',
        orgName: '星辰精密总部工厂',
        assignee: '陈工',
        contact: '138****1021',
        deadline: '2026-12-28',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: true
      },
      {
        id: 'PKG-SM-HR',
        parentPackageId: null,
        level: 1,
        name: '综合人事部收资包',
        deptId: 'DEPT-HR',
        deptName: '综合人事部',
        orgId: 'ORG-HQ',
        orgName: '星辰精密总部工厂',
        assignee: '林主管',
        contact: '139****3302',
        deadline: '2026-12-28',
        urgeCount: 1,
        lastUrgeTime: '2026-12-22 10:15',
        shareActive: false
      },
      {
        id: 'PKG-SM-PUR',
        parentPackageId: null,
        level: 1,
        name: '采购部收资包',
        deptId: 'DEPT-PUR',
        deptName: '采购部',
        orgId: 'ORG-HQ',
        orgName: '星辰精密总部工厂',
        assignee: '周经理',
        contact: '137****8810',
        deadline: '2026-12-28',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: false
      }
    ],
    entries: [
      {
        id: 'ENT-SM-1', packageId: 'PKG-SM-EHS', parentEntryId: null, dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-EHS', deptName: '安环生产部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '全厂外购电网', entryMode: 'DIRECT_FILL',
        rawValue: '312.5', rawUnit: '万kWh', stdValue: 312.5, stdUnit: '万kWh',
        history2024: '280', history2025: '298', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'GRI 302-1',
        guidance: '全厂生产与办公外购电网用电总量（以供电局月度结算单为准）',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 2,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-SM-2', packageId: 'PKG-SM-EHS', parentEntryId: null, dpCode: 'E2.3.1-04', sheetType: 'QUANT',
        orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-EHS', deptName: '安环生产部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '全厂危废', entryMode: 'DIRECT_FILL',
        rawValue: '4200', rawUnit: '千克', stdValue: 4.2, stdUnit: '吨',
        history2024: '3.8', history2025: '4.0', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'GRI 306-3',
        guidance: '废机油、废切削液合规转移总量',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'SUBMITTED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: []
      },
      {
        id: 'ENT-SM-3', packageId: 'PKG-SM-EHS', parentEntryId: null, dpCode: 'E2.1.1-01', sheetType: 'QUAL',
        orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-EHS', deptName: '安环生产部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '体系认证', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '', stdValue: null, stdUnit: '',
        qualResponse: '已通过 ISO 14001:2015 监督审核，覆盖全部精密机加工车间。',
        priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'EcoVadis ENV',
        guidance: '说明体系认证状态并上传有效期内证书',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-SM-4', packageId: 'PKG-SM-HR', parentEntryId: null, dpCode: 'S1.1.2-01', sheetType: 'QUANT',
        orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-HR', deptName: '综合人事部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '全厂员工', entryMode: 'DIRECT_FILL',
        rawValue: '240', rawUnit: '人', stdValue: 240, stdUnit: '人',
        history2024: '215', history2025: '232', priority: 'P1', sourceType: 'MASTER_RULE', sourceRefs: 'GRI 2-7',
        guidance: '截至2026年12月31日在册正式员工总数',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-SM-5', packageId: 'PKG-SM-HR', parentEntryId: null, dpCode: 'S1.1.2-03', sheetType: 'QUANT',
        orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-HR', deptName: '综合人事部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '全厂女性员工', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '人', stdValue: null, stdUnit: '人',
        history2024: '78', history2025: '82', priority: 'P1', sourceType: 'MASTER_RULE', sourceRefs: 'GRI 405-1',
        guidance: '截至2026年12月31日正式在职女性员工人数',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'UNFILLED',
        evidenceStatus: 'MISSING', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-SM-6', packageId: 'PKG-SM-PUR', parentEntryId: null, dpCode: 'S2.1.4-01', sheetType: 'QUANT',
        orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-PUR', deptName: '采购部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '一级供应商', entryMode: 'DIRECT_FILL',
        rawValue: '36', rawUnit: '家', stdValue: 36, stdUnit: '家',
        history2024: '20', history2025: '31', priority: 'P1', sourceType: 'INTERVIEW_TODO', sourceRefs: 'TODO-PUR-01',
        guidance: '已签署廉洁与环保行为准则的一级核心供应商数量',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      }
    ],
    evidences: [
      {
        id: 'EV-SM-1', origFileName: '2026供电结算汇总.pdf', stdFileName: '星辰精密_安环生产部_E3.1.2-06_电费结算单_2026全年_01.pdf',
        docCategory: '电费结算单', orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-EHS', deptName: '安环生产部',
        entryIds: ['ENT-SM-1'], periodStart: '2026-01', periodEnd: '2026-12',
        issuerEntity: '星辰精密制造有限公司', certValidUntil: '', verifyStatus: 'PASS', inboxState: 'ARCHIVED',
        ocrStatus: 'SUCCESS', extractedValue: '312.5', extractedUnit: '万kWh',
        pageNo: 1, bbox: { top: 44, left: 8, width: 84, height: 14 }, confidence: 0.98
      },
      {
        id: 'EV-SM-2', origFileName: 'ISO14001证书扫描.pdf', stdFileName: '星辰精密_安环生产部_E2.1.1-01_ISO证书_2026_01.pdf',
        docCategory: 'ISO证书', orgId: 'ORG-HQ', orgName: '星辰精密总部工厂', deptId: 'DEPT-EHS', deptName: '安环生产部',
        entryIds: ['ENT-SM-3'], periodStart: '2025-06', periodEnd: '2028-06',
        issuerEntity: '星辰精密制造有限公司', certValidUntil: '2028-06-15', verifyStatus: 'PASS', inboxState: 'ARCHIVED',
        ocrStatus: 'SUCCESS', extractedValue: '有效至2028-06-15', extractedUnit: '',
        pageNo: 1, bbox: { top: 62, left: 8, width: 84, height: 14 }, confidence: 0.96
      }
    ],
    aiSuggestions: [
      {
        id: 'SUG-SM-1', type: 'FUSION_TODO', dpCode: 'S2.1.4-01', deptName: '采购部',
        title: '合并访谈待补项 TODO-PUR-01（供应商行为准则台账）',
        detail: '采购部周经理在访谈中承诺补交 2026 年一级供应商 ESG 协议签署清单，建议并入 S2.1.4-01 必交底稿。',
        sourceRef: 'TODO-PUR-01', status: 'ADOPTED'
      }
    ],
    sheetGen: {
  "status": "READY",
  "mode": "AI_FUSED",
  "version": "V1.0",
  "generatedAt": "2026-12-23 14:20",
  "inputs": [
    {
      "id": "IN-SM-1",
      "name": "2025年度GRI绩效台账.xlsx",
      "type": "历史数据底稿",
      "pages": "3个Sheet",
      "status": "PARSED",
      "checked": true
    },
    {
      "id": "IN-SM-2",
      "name": "星辰精密_安环与采购访谈纪要.docx",
      "type": "阶段一访谈纪要",
      "pages": "6页",
      "status": "PARSED",
      "checked": true
    },
    {
      "id": "IN-SM-3",
      "name": "EcoVadis差距诊断待补清单.xlsx",
      "type": "阶段二差距清单",
      "pages": "12项待补",
      "status": "PARSED",
      "checked": true
    }
  ],
  "deptSheets": [
    {
      "id": "DS-SM-1",
      "deptId": "DEPT-EHS",
      "deptName": "安环生产部",
      "owner": "陈工",
      "fileName": "星辰精密_2026ESG收资表_安环生产部_V1.0.xlsx",
      "quantCount": 2,
      "qualCount": 1,
      "aiFusedCount": 1,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "PARTIAL_RETURNED"
    },
    {
      "id": "DS-SM-2",
      "deptId": "DEPT-HR",
      "deptName": "综合人事部",
      "owner": "林主管",
      "fileName": "星辰精密_2026ESG收资表_综合人事部_V1.0.xlsx",
      "quantCount": 2,
      "qualCount": 0,
      "aiFusedCount": 0,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "WAITING"
    },
    {
      "id": "DS-SM-3",
      "deptId": "DEPT-PUR",
      "deptName": "采购部",
      "owner": "周经理",
      "fileName": "星辰精密_2026ESG收资表_采购部_V1.0.xlsx",
      "quantCount": 1,
      "qualCount": 0,
      "aiFusedCount": 1,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "RETURNED"
    }
  ]
},
    aggRuleOverrides: {},
    indicatorOverrides: {},
    manualAggValues: {},
    snapshots: []
  };
}

// 默认：中型多基地上市公司（绿源智造，精准对齐需求文档案例）
function buildMediumCompanyPreset() {
  return {
    scale: 'medium',
    batch: {
      id: 'BATCH-2026-MD',
      name: '绿源智造 2026 年度 ESG 多部门收资',
      companyName: '绿源智造股份有限公司',
      scaleLabel: '中型多基地上市公司（3 生产基地 / 5 核心部门）',
      reportYear: '2026',
      deadline: '2026-12-30',
      status: 'PUBLISHED',
      selectedFrameworks: ['A_SHARE', 'MOF', 'ISSB', 'GRI', 'ECOVADIS'],
      orgs: [
        { id: 'ORG-SZ', name: '苏州生产基地', startMonth: '2026-01', endMonth: '2026-12' },
        { id: 'ORG-HF', name: '合肥生产基地', startMonth: '2026-01', endMonth: '2026-12' },
        { id: 'ORG-CZ', name: '常州组装车间', startMonth: '2026-05', endMonth: '2026-12' }
      ],
      departments: [
        { id: 'DEPT-EHS', name: 'EHS安环部', owner: '王安环', contact: '138****8821' },
        { id: 'DEPT-ADMIN', name: '行政后勤部', owner: '赵行政', contact: '139****2045' },
        { id: 'DEPT-HR', name: '人力资源部', owner: '李人力', contact: '136****9102' },
        { id: 'DEPT-PUR', name: '采购与供应链部', owner: '孙采购', contact: '137****6630' },
        { id: 'DEPT-BOD', name: '董事会办公室', owner: '刘董秘办', contact: '135****4418' }
      ]
    },
    packages: [
      {
        id: 'PKG-MD-EHS',
        parentPackageId: null,
        level: 1,
        name: 'EHS安环部收资包（多基地）',
        deptId: 'DEPT-EHS',
        deptName: 'EHS安环部',
        orgId: 'ORG-ALL',
        orgName: '苏州 / 合肥 / 常州',
        assignee: '王安环',
        contact: '138****8821',
        deadline: '2026-12-28',
        urgeCount: 1,
        lastUrgeTime: '2026-12-21 15:30',
        shareActive: true
      },
      {
        id: 'PKG-MD-ADMIN',
        parentPackageId: null,
        level: 1,
        name: '行政后勤部收资包（总部办公）',
        deptId: 'DEPT-ADMIN',
        deptName: '行政后勤部',
        orgId: 'ORG-SZ',
        orgName: '苏州总部办公楼',
        assignee: '赵行政',
        contact: '139****2045',
        deadline: '2026-12-28',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: false
      },
      {
        id: 'PKG-MD-HR',
        parentPackageId: null,
        level: 1,
        name: '人力资源部收资包',
        deptId: 'DEPT-HR',
        deptName: '人力资源部',
        orgId: 'ORG-ALL',
        orgName: '全集团合并',
        assignee: '李人力',
        contact: '136****9102',
        deadline: '2026-12-28',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: false
      },
      {
        id: 'PKG-MD-PUR',
        parentPackageId: null,
        level: 1,
        name: '采购与供应链部收资包',
        deptId: 'DEPT-PUR',
        deptName: '采购与供应链部',
        orgId: 'ORG-ALL',
        orgName: '全集团合并',
        assignee: '孙采购',
        contact: '137****6630',
        deadline: '2026-12-28',
        urgeCount: 2,
        lastUrgeTime: '2026-12-22 09:20',
        shareActive: true
      },
      {
        id: 'PKG-MD-BOD',
        parentPackageId: null,
        level: 1,
        name: '董事会办公室收资包',
        deptId: 'DEPT-BOD',
        deptName: '董事会办公室',
        orgId: 'ORG-ALL',
        orgName: '上市公司主体',
        assignee: '刘董秘办',
        contact: '135****4418',
        deadline: '2026-12-28',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: false
      }
    ],
    entries: [
      // 同一指标 IND-E-008 分派给多基地与行政部合填汇总
      {
        id: 'ENT-MD-1', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'PROD_SZ', sliceLabel: '苏州一/二厂生产车间', entryMode: 'DIRECT_FILL',
        rawValue: '860.4', rawUnit: '万kWh', stdValue: 860.4, stdUnit: '万kWh',
        history2024: '790', history2025: '835', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第25条 / ISSB S2',
        guidance: '生产车间及配套设施外购电网电量（不含自发自用光伏与总部办公楼）',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 2,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-MD-2', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-HF', orgName: '合肥生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'PROD_HF', sliceLabel: '合肥生产车间', entryMode: 'DIRECT_FILL',
        rawValue: '5420', rawUnit: 'MWh', stdValue: 542.0, stdUnit: '万kWh',
        history2024: '490', history2025: '520', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第25条 / GRI 302-1',
        guidance: '合肥生产基地外购电网电量（支持直接按MWh填报，系统自动换算万kWh）',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'SUBMITTED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-MD-3', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-CZ', orgName: '常州组装车间', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'PROD_CZ', sliceLabel: '常州组装车间（5月投产）', entryMode: 'DIRECT_FILL',
        rawValue: '198.5', rawUnit: '万kWh', stdValue: 198.5, stdUnit: '万kWh',
        history2024: '-', history2025: '-', priority: 'P0', sourceType: 'INTERVIEW_EXT', sourceRefs: 'MIN-EHS-02',
        guidance: '常州新投产车间2026年5—12月外购电量，请附对应月份供电结算单',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'REJECTED',
        evidenceStatus: 'MISSING', rejectReason: '缺少11月、12月供电局结算单PDF，请补传后重新提交', dataSource: 'MANUAL', version: 3,
        monthsCovered: ['05','06','07','08','09','10']
      },
      {
        id: 'ENT-MD-4', packageId: 'PKG-MD-ADMIN', parentEntryId: null, dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-ADMIN', deptName: '行政后勤部',
        periodKey: '2026', sliceKey: 'OFFICE_HQ', sliceLabel: '总部行政研发大楼', entryMode: 'DIRECT_FILL',
        rawValue: '115.6', rawUnit: '万kWh', stdValue: 115.6, stdUnit: '万kWh',
        history2024: '140', history2025: '125', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第25条',
        guidance: '仅统计总部行政办公楼与食堂独立电表外购电量，不含生产车间',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-MD-5', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E3.1.2-09', sheetType: 'QUANT',
        orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'PV_SZ', sliceLabel: '苏州一/二厂屋顶光伏', entryMode: 'DIRECT_FILL',
        rawValue: '386.2', rawUnit: '万kWh', stdValue: 386.2, stdUnit: '万kWh',
        history2024: '0', history2025: '未披露', priority: 'P1', sourceType: 'INTERVIEW_TODO', sourceRefs: 'TODO-EHS-03',
        guidance: '【核实访谈口头数】访谈提及苏州一/二厂屋顶光伏全年发电约380—390万度，请核对抄表台账填报精确值（设备科小王提供）',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'AI_ADOPTED', version: 1,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-MD-6', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E2.3.1-04', sheetType: 'QUANT',
        orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '苏州基地危废', entryMode: 'DIRECT_FILL',
        rawValue: '14850', rawUnit: '千克', stdValue: 14.85, stdUnit: '吨',
        history2024: '12.4', history2025: '13.9', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第32条 / 财政部',
        guidance: '废漆渣、废机油等交由有资质单位处置总量（可按千克或吨选择）',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-MD-7', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E2.3.1-04', sheetType: 'QUANT',
        orgId: 'ORG-HF', orgName: '合肥生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '合肥基地危废', entryMode: 'DIRECT_FILL',
        rawValue: '7.40', rawUnit: '吨', stdValue: 7.4, stdUnit: '吨',
        history2024: '6.1', history2025: '7.3', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第32条 / GRI 306',
        guidance: '合肥厂区全年危废合规处置总量',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-MD-8', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E1.2.7-01', sheetType: 'QUANT',
        orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'MODEL_A', sliceLabel: '出口主力型号 LY-800', entryMode: 'DIRECT_FILL',
        rawValue: '428.5', rawUnit: 'kgCO2e/台', stdValue: 428.5, stdUnit: 'kgCO2e/台',
        history2024: '-', history2025: '未开展', priority: 'HIGHLIGHT', sourceType: 'INTERVIEW_TODO', sourceRefs: 'TODO-EHS-05',
        guidance: '【访谈重点增补】访谈确认已完成2款出口欧洲主打型号碳足迹核算，请填报精确单件碳足迹值并附TUV证书',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'SUBMITTED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      // 定性行
      {
        id: 'ENT-MD-9', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E1.1.6-01', sheetType: 'QUAL',
        orgId: 'ORG-ALL', orgName: '全集团', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '气候应对与双碳规划', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '', stdValue: null, stdUnit: '',
        qualResponse: '2026年7月华东持续高温期间，苏州及合肥基地启动《极端天气应急预案》，实施涂装线晚间错峰调度并配合屋顶光伏顶峰出力，全程零停工。2027—2030年规划单位产值碳排放较2025年下降28%。',
        priority: 'P0', sourceType: 'INTERVIEW_EXT', sourceRefs: 'A股第22条 / GAP-E-01',
        guidance: '【结合访谈重点】访谈提及2026年7月华东高温期间通过错峰生产未造成停工，请补充具体应急调度举措及2027—2030年阶段性节能降碳目标规划',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-MD-10', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E2.1.1-01', sheetType: 'QUAL',
        orgId: 'ORG-ALL', orgName: '全集团', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: 'ISO体系认证', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '', stdValue: null, stdUnit: '',
        qualResponse: '苏州、合肥基地已通过ISO 14001/45001年审，常州车间计划2027年Q2取证。',
        priority: 'P0', sourceType: 'INTERVIEW_TODO', sourceRefs: 'EcoVadis / TODO-EHS-02',
        guidance: '【核实访谈信息】请确认苏州、合肥基地认证状态与常州取证计划，并补传有效期内证书扫描件',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'SUBMITTED',
        evidenceStatus: 'ALERT', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-MD-11', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E3.1.1-01', sheetType: 'QUAL',
        orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '余热回收年度专题', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '', stdValue: null, stdUnit: '',
        qualResponse: '',
        priority: 'HIGHLIGHT', sourceType: 'INTERVIEW_TODO', sourceRefs: 'TODO-EHS-04',
        guidance: '【访谈重点亮点】2026年5月涂装烘干炉余热回收改造（口头估算投资80万、年省燃气费60余万），请补充精确投资额、年节约天然气立方米数及折合减碳吨数',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'UNFILLED',
        evidenceStatus: 'MISSING', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-MD-12', packageId: 'PKG-MD-EHS', parentEntryId: null, dpCode: 'E4.1.2-01', sheetType: 'QUAL',
        orgId: 'ORG-ALL', orgName: '全集团', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '生物多样性不适用', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '', stdValue: null, stdUnit: '',
        qualResponse: '',
        priority: 'P1', sourceType: 'MATERIALITY_NA', sourceRefs: 'A股第七条说明',
        guidance: '【访谈预判不适用】访谈初步确认各生产基地均位于合规工业园区、不涉及生态红线，仅需确认是否无例外情况并附园区环评合规证明',
        naPrejudgment: true, naConfirmed: true, naReason: '苏州、合肥、常州三大生产基地均位于省级以上合规工业园区内，周边无自然保护区及生态保护红线，运营不涉及重大生物多样性影响。',
        auditStatus: 'FINAL_APPROVED', evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      // 人力资源部
      {
        id: 'ENT-MD-13', packageId: 'PKG-MD-HR', parentEntryId: null, dpCode: 'S1.1.2-01', sheetType: 'QUANT',
        orgId: 'ORG-ALL', orgName: '全集团', deptId: 'DEPT-HR', deptName: '人力资源部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '集团正式员工', entryMode: 'DIRECT_FILL',
        rawValue: '1680', rawUnit: '人', stdValue: 1680, stdUnit: '人',
        history2024: '1420', history2025: '1560', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第45条 / GRI 2-7',
        guidance: '集团合并范围期末正式在职员工总数',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-MD-14', packageId: 'PKG-MD-HR', parentEntryId: null, dpCode: 'S1.1.2-03', sheetType: 'QUANT',
        orgId: 'ORG-ALL', orgName: '全集团', deptId: 'DEPT-HR', deptName: '人力资源部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '集团女性员工', entryMode: 'DIRECT_FILL',
        rawValue: '605', rawUnit: '人', stdValue: 605, stdUnit: '人',
        history2024: '485', history2025: '538', priority: 'P1', sourceType: 'MASTER_RULE', sourceRefs: 'GRI 405-1 / CSA',
        guidance: '集团合并范围期末在职女性员工总数',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      // 采购部
      {
        id: 'ENT-MD-15', packageId: 'PKG-MD-PUR', parentEntryId: null, dpCode: 'S2.1.4-01', sheetType: 'QUANT',
        orgId: 'ORG-ALL', orgName: '全集团', deptId: 'DEPT-PUR', deptName: '采购与供应链部',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '一级核心供应商', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '家', stdValue: null, stdUnit: '家',
        history2024: '0', history2025: '未披露', priority: 'P0', sourceType: 'INTERVIEW_TODO', sourceRefs: 'GAP-S-01 / TODO-PUR-01',
        guidance: '请统计已签署《供应商行为准则》的一级核心供应商家数并上传签署台账',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'UNFILLED',
        evidenceStatus: 'MISSING', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      // 董办
      {
        id: 'ENT-MD-16', packageId: 'PKG-MD-BOD', parentEntryId: null, dpCode: 'G1.1.1-01', sheetType: 'QUAL',
        orgId: 'ORG-ALL', orgName: '上市公司主体', deptId: 'DEPT-BOD', deptName: '董事会办公室',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: 'ESG管治与薪酬挂钩', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '', stdValue: null, stdUnit: '',
        qualResponse: '2026年董事会战略与ESG委员会共召开3次专题会议，审议通过《2026年度双碳路径及CBAM应对方案》，并将安全生产与能耗强度指标纳入高管年度绩效考核（权重10%）。',
        priority: 'P0', sourceType: 'INTERVIEW_TODO', sourceRefs: 'A股第十二条 / TODO-BOD-01',
        guidance: '补充董事会审议ESG议案摘要及高管安环绩效责任书说明',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      }
    ],
    evidences: [
      {
        id: 'EV-MD-1', origFileName: '微信文件_苏州供电2026汇总.pdf', stdFileName: '苏州基地_EHS安环部_E3.1.2-06_电费结算单_2026全年_01.pdf',
        docCategory: '电费结算单', orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        entryIds: ['ENT-MD-1'], periodStart: '2026-01', periodEnd: '2026-12',
        issuerEntity: '绿源智造股份有限公司苏州分公司', certValidUntil: '', verifyStatus: 'PASS', inboxState: 'ARCHIVED',
        ocrStatus: 'SUCCESS', extractedValue: '860.4', extractedUnit: '万kWh',
        pageNo: 2, bbox: { top: 44, left: 8, width: 84, height: 14 }, confidence: 0.97
      },
      {
        id: 'EV-MD-2', origFileName: '合肥ISO14001旧证扫描.pdf', stdFileName: '合肥基地_EHS安环部_E2.1.1-01_ISO证书_2023-2026_01.pdf',
        docCategory: 'ISO证书', orgId: 'ORG-HF', orgName: '合肥生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        entryIds: ['ENT-MD-10'], periodStart: '2023-09', periodEnd: '2026-09',
        issuerEntity: '绿源智造（合肥）有限公司', certValidUntil: '2026-09-30', verifyStatus: 'EXPIRED', inboxState: 'ARCHIVED',
        ocrStatus: 'SUCCESS', extractedValue: '有效期至2026-09-30（已过期）', extractedUnit: '',
        pageNo: 1, bbox: { top: 62, left: 8, width: 84, height: 14 }, confidence: 0.95
      },
      {
        id: 'EV-MD-3', origFileName: '光伏结算抄表台账_小王.pdf', stdFileName: '苏州基地_EHS安环部_E3.1.2-09_光伏抄表台账_2026全年_01.pdf',
        docCategory: '光伏结算单', orgId: 'ORG-SZ', orgName: '苏州生产基地', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        entryIds: ['ENT-MD-5'], periodStart: '2026-01', periodEnd: '2026-12',
        issuerEntity: '绿源智造股份有限公司苏州分公司', certValidUntil: '', verifyStatus: 'PASS', inboxState: 'ARCHIVED',
        ocrStatus: 'SUCCESS', extractedValue: '386.2', extractedUnit: '万kWh',
        pageNo: 1, bbox: { top: 44, left: 8, width: 84, height: 14 }, confidence: 0.96
      },
      {
        id: 'EV-MD-4', origFileName: '新建文件夹_微信图片1.jpg', stdFileName: '',
        docCategory: '待分类', orgId: '', orgName: '待识别', deptId: 'DEPT-EHS', deptName: 'EHS安环部',
        entryIds: [], periodStart: '', periodEnd: '',
        issuerEntity: '', certValidUntil: '', verifyStatus: 'PENDING', inboxState: 'INBOX',
        ocrStatus: 'PENDING', extractedValue: '', extractedUnit: '',
        pageNo: 1, bbox: { top: 40, left: 10, width: 78, height: 15 }, confidence: 0.62
      }
    ],
    aiSuggestions: [
      {
        id: 'SUG-MD-1', type: 'FUSION_GUIDANCE', dpCode: 'E3.1.2-09', deptName: 'EHS安环部',
        title: '前置访谈口头数：苏州屋顶光伏约 380—390 万度',
        detail: '将常规询问替换为核实引导语，并关联设备科小王承诺提供的并网抄表台账（TODO-EHS-03）。',
        sourceRef: 'MIN-EHS-01 / TODO-EHS-03', status: 'ADOPTED'
      },
      {
        id: 'SUG-MD-2', type: 'FUSION_EXT', dpCode: 'E1.2.7-01', deptName: 'EHS安环部',
        title: '新增亮点指标：主力出口产品 TUV 碳足迹值（2 款型号）',
        detail: '阶段一访谈确认已完成 2 款出口欧洲主机厂型号碳足迹认证，建议增补定量采集行并要求上传 TUV 证书。',
        sourceRef: 'MIN-EHS-03 / TODO-EHS-05', status: 'PENDING'
      },
      {
        id: 'SUG-MD-3', type: 'FUSION_NA', dpCode: 'E4.1.2-01', deptName: 'EHS安环部',
        title: '预判不适用：生物多样性保护（A 股第七条兜底）',
        detail: '访谈确认三大基地均位于合规工业园、不涉生态红线，预标为“仅需部门勾选确认并附环评批复”。',
        sourceRef: 'MIN-EHS-05', status: 'PENDING'
      },
      {
        id: 'SUG-MD-4', type: 'HISTORY_EXTRACT', dpCode: 'E3.1.2-06', deptName: 'EHS安环部',
        title: '上年报告附录抽取：2024 年 1,420 / 2025 年 1,580 万kWh',
        detail: '摘自《绿源智造2025年度ESG报告.pdf》第 68 页附录绩效表，已匹配至外购电力参考列。',
        sourceRef: '2025报告 P68', status: 'PENDING'
      }
    ],
    sheetGen: {
  "status": "READY",
  "mode": "AI_FUSED",
  "version": "V1.2",
  "generatedAt": "2026-12-23 15:10",
  "inputs": [
    {
      "id": "IN-MD-1",
      "name": "绿源智造2025年度ESG报告.pdf",
      "type": "上年ESG报告",
      "pages": "76页（附录P68）",
      "status": "PARSED",
      "checked": true
    },
    {
      "id": "IN-MD-2",
      "name": "阶段一_5部门访谈纪要汇总.docx",
      "type": "部门访谈纪要",
      "pages": "18页（含口头数与亮点）",
      "status": "PARSED",
      "checked": true
    },
    {
      "id": "IN-MD-3",
      "name": "阶段二_A股+IFRS合规差距待补清单.xlsx",
      "type": "合规差距清单",
      "pages": "24项TODO",
      "status": "PARSED",
      "checked": true
    },
    {
      "id": "IN-MD-4",
      "name": "2026合并财务报表组织边界清单.xlsx",
      "type": "组织边界名单",
      "pages": "3个生产基地",
      "status": "PARSED",
      "checked": true
    }
  ],
  "deptSheets": [
    {
      "id": "DS-MD-1",
      "deptId": "DEPT-EHS",
      "deptName": "EHS安环部",
      "owner": "王安环",
      "fileName": "绿源智造_2026ESG收资表_EHS安环部_V1.2.xlsx",
      "quantCount": 7,
      "qualCount": 4,
      "aiFusedCount": 6,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "PARTIAL_RETURNED"
    },
    {
      "id": "DS-MD-2",
      "deptId": "DEPT-ADMIN",
      "deptName": "行政后勤部",
      "owner": "赵行政",
      "fileName": "绿源智造_2026ESG收资表_行政后勤部_V1.2.xlsx",
      "quantCount": 1,
      "qualCount": 0,
      "aiFusedCount": 1,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "RETURNED"
    },
    {
      "id": "DS-MD-3",
      "deptId": "DEPT-HR",
      "deptName": "人力资源部",
      "owner": "李人力",
      "fileName": "绿源智造_2026ESG收资表_人力资源部_V1.2.xlsx",
      "quantCount": 2,
      "qualCount": 0,
      "aiFusedCount": 0,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "RETURNED"
    },
    {
      "id": "DS-MD-4",
      "deptId": "DEPT-PUR",
      "deptName": "采购与供应链部",
      "owner": "孙采购",
      "fileName": "绿源智造_2026ESG收资表_采购与供应链部_V1.2.xlsx",
      "quantCount": 1,
      "qualCount": 0,
      "aiFusedCount": 1,
      "exportStatus": "NOT_EXPORTED",
      "syncedToTask": false,
      "returnStatus": "WAITING"
    },
    {
      "id": "DS-MD-5",
      "deptId": "DEPT-BOD",
      "deptName": "董事会办公室",
      "owner": "刘董秘办",
      "fileName": "绿源智造_2026ESG收资表_董事会办公室_V1.2.xlsx",
      "quantCount": 0,
      "qualCount": 1,
      "aiFusedCount": 1,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "RETURNED"
    }
  ]
},
    aggRuleOverrides: {},
    indicatorOverrides: {},
    manualAggValues: {},
    snapshots: []
  };
}

// 大型多级集团（二级拆单 + 多板块 + 分级初审演示）
function buildLargeGroupPreset() {
  return {
    scale: 'large',
    batch: {
      id: 'BATCH-2026-LG',
      name: '华科新能源控股集团 2026 年度 A+H 股 ESG 收资',
      companyName: '华科新能源控股集团有限公司',
      scaleLabel: '大型多级集团（5 法人实体 / 二级拆单与分级初审）',
      reportYear: '2026',
      deadline: '2026-12-31',
      status: 'PUBLISHED',
      selectedFrameworks: ['A_SHARE', 'HKEX', 'MOF', 'ISSB', 'GRI', 'CSA', 'ESRS'],
      orgs: [
        { id: 'ORG-HD', name: '华东电池制造子公司', startMonth: '2026-01', endMonth: '2026-12' },
        { id: 'ORG-HN', name: '华南储能系统子公司', startMonth: '2026-01', endMonth: '2026-12' },
        { id: 'ORG-XN', name: '西南材料精炼基地', startMonth: '2026-01', endMonth: '2026-12' },
        { id: 'ORG-EU', name: '欧洲组装中心（德国）', startMonth: '2026-04', endMonth: '2026-12' },
        { id: 'ORG-HQ', name: '集团总部大厦', startMonth: '2026-01', endMonth: '2026-12' }
      ],
      departments: [
        { id: 'DEPT-OPS', name: '集团安环运营中心', owner: '周总监', contact: '138****9001' },
        { id: 'DEPT-HR', name: '集团人力资源中心', owner: '马总监', contact: '139****9002' },
        { id: 'DEPT-SCM', name: '集团供应链管理部', owner: '吴总监', contact: '137****9003' },
        { id: 'DEPT-BOD', name: '集团董秘办', owner: '郑主任', contact: '136****9004' }
      ]
    },
    packages: [
      {
        id: 'PKG-LG-OPS',
        parentPackageId: null,
        level: 1,
        name: '集团安环运营中心（一级统筹包）',
        deptId: 'DEPT-OPS',
        deptName: '集团安环运营中心',
        orgId: 'ORG-ALL',
        orgName: '下辖 4 大制造基地',
        assignee: '周总监',
        contact: '138****9001',
        deadline: '2026-12-29',
        urgeCount: 1,
        lastUrgeTime: '2026-12-22 14:00',
        shareActive: false
      },
      {
        id: 'PKG-LG-OPS-HD',
        parentPackageId: 'PKG-LG-OPS',
        level: 2,
        name: '华东电池制造子公司（二级拆单子包）',
        deptId: 'DEPT-OPS',
        deptName: '集团安环运营中心',
        orgId: 'ORG-HD',
        orgName: '华东电池制造子公司',
        assignee: '何厂长',
        contact: '138****2101',
        deadline: '2026-12-25',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: true
      },
      {
        id: 'PKG-LG-OPS-HN',
        parentPackageId: 'PKG-LG-OPS',
        level: 2,
        name: '华南储能系统子公司（二级拆单子包）',
        deptId: 'DEPT-OPS',
        deptName: '集团安环运营中心',
        orgId: 'ORG-HN',
        orgName: '华南储能系统子公司',
        assignee: '梁经理',
        contact: '138****2102',
        deadline: '2026-12-25',
        urgeCount: 1,
        lastUrgeTime: '2026-12-23 09:00',
        shareActive: true
      },
      {
        id: 'PKG-LG-OPS-XN',
        parentPackageId: 'PKG-LG-OPS',
        level: 2,
        name: '西南材料精炼基地（二级拆单子包）',
        deptId: 'DEPT-OPS',
        deptName: '集团安环运营中心',
        orgId: 'ORG-XN',
        orgName: '西南材料精炼基地',
        assignee: '罗主管',
        contact: '138****2103',
        deadline: '2026-12-25',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: true
      },
      {
        id: 'PKG-LG-OPS-EU',
        parentPackageId: 'PKG-LG-OPS',
        level: 2,
        name: '欧洲组装中心（二级拆单子包）',
        deptId: 'DEPT-OPS',
        deptName: '集团安环运营中心',
        orgId: 'ORG-EU',
        orgName: '欧洲组装中心（德国）',
        assignee: 'Dr. Weber',
        contact: 'weber@huake-eu.de',
        deadline: '2026-12-25',
        urgeCount: 2,
        lastUrgeTime: '2026-12-23 11:20',
        shareActive: true
      },
      {
        id: 'PKG-LG-HR',
        parentPackageId: null,
        level: 1,
        name: '集团人力资源中心（一级统筹包）',
        deptId: 'DEPT-HR',
        deptName: '集团人力资源中心',
        orgId: 'ORG-ALL',
        orgName: '集团全员合并',
        assignee: '马总监',
        contact: '139****9002',
        deadline: '2026-12-29',
        urgeCount: 0,
        lastUrgeTime: null,
        shareActive: false
      }
    ],
    entries: [
      // 一级汇总父行（已二次拆单，锁定只读聚合态）
      {
        id: 'ENT-LG-P1', packageId: 'PKG-LG-OPS', parentEntryId: null, dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-ALL', orgName: '下辖 4 基地汇总', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '集团制造板块外购电（已拆4子包）', entryMode: 'DELEGATED_AGG',
        rawValue: '', rawUnit: '万kWh', stdValue: 4920.0, stdUnit: '万kWh',
        history2024: '4120', history2025: '4580', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第25条 / 港交所A2.1 / ESRS E1',
        guidance: '已由集团运营中心二次拆单至下属 4 大制造基地分别填报并经一级初审汇总',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'DRAFT',
        evidenceStatus: 'MISSING', rejectReason: '', dataSource: 'SUB_AGG', version: 2
      },
      // 4 条二级子行
      {
        id: 'ENT-LG-C1', packageId: 'PKG-LG-OPS-HD', parentEntryId: 'ENT-LG-P1', dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-HD', orgName: '华东电池制造子公司', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        periodKey: '2026', sliceKey: 'SUB_HD', sliceLabel: '华东基地外购电网', entryMode: 'DIRECT_FILL',
        rawValue: '2150.0', rawUnit: '万kWh', stdValue: 2150.0, stdUnit: '万kWh',
        history2024: '1920', history2025: '2080', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第25条',
        guidance: '华东电池制造子公司2026年1—12月外购电量',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'L1_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-LG-C2', packageId: 'PKG-LG-OPS-HN', parentEntryId: 'ENT-LG-P1', dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-HN', orgName: '华南储能系统子公司', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        periodKey: '2026', sliceKey: 'SUB_HN', sliceLabel: '华南基地外购电网', entryMode: 'DIRECT_FILL',
        rawValue: '16400', rawUnit: 'MWh', stdValue: 1640.0, stdUnit: '万kWh',
        history2024: '1380', history2025: '1510', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第25条',
        guidance: '华南储能子公司全年外购电量',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'SUBMITTED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-LG-C3', packageId: 'PKG-LG-OPS-XN', parentEntryId: 'ENT-LG-P1', dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-XN', orgName: '西南材料精炼基地', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        periodKey: '2026', sliceKey: 'SUB_XN', sliceLabel: '西南基地外购电网', entryMode: 'DIRECT_FILL',
        rawValue: '1130.0', rawUnit: '万kWh', stdValue: 1130.0, stdUnit: '万kWh',
        history2024: '820', history2025: '990', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第25条',
        guidance: '西南精炼基地外购电量',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'L1_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-LG-C4', packageId: 'PKG-LG-OPS-EU', parentEntryId: 'ENT-LG-P1', dpCode: 'E3.1.2-06', sheetType: 'QUANT',
        orgId: 'ORG-EU', orgName: '欧洲组装中心（德国）', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        periodKey: '2026', sliceKey: 'SUB_EU', sliceLabel: '德国中心（4月投产）', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: 'MWh', stdValue: null, stdUnit: '万kWh',
        history2024: '-', history2025: '-', priority: 'P0', sourceType: 'INTERVIEW_EXT', sourceRefs: 'ESRS E1',
        guidance: '德国组装中心2026年4—12月外购电网电量（支持MWh直填）',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'UNFILLED',
        evidenceStatus: 'MISSING', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: []
      },
      // 一级直填项（尚未拆单，可用于演示在线点击“二次拆单”）
      {
        id: 'ENT-LG-P2', packageId: 'PKG-LG-OPS', parentEntryId: null, dpCode: 'E2.3.1-04', sheetType: 'QUANT',
        orgId: 'ORG-ALL', orgName: '全制造板块', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '集团危废处置总量', entryMode: 'DIRECT_FILL',
        rawValue: '', rawUnit: '吨', stdValue: null, stdUnit: '吨',
        history2024: '86.5', history2025: '94.2', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: 'A股第32条 / 港交所A1.3',
        guidance: '支持运营中心直接填报合并值，或点击“二次拆单”下派至各制造基地分填后自动汇总',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'UNFILLED',
        evidenceStatus: 'MISSING', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-LG-P3', packageId: 'PKG-LG-OPS', parentEntryId: null, dpCode: 'E3.1.2-09', sheetType: 'QUANT',
        orgId: 'ORG-HD', orgName: '华东电池制造子公司', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        periodKey: '2026', sliceKey: 'PV_HD', sliceLabel: '华东分布式光伏', entryMode: 'DIRECT_FILL',
        rawValue: '1260.0', rawUnit: '万kWh', stdValue: 1260.0, stdUnit: '万kWh',
        history2024: '780', history2025: '1120', priority: 'P1', sourceType: 'MASTER_RULE', sourceRefs: 'IFRS S2 / ESRS E1',
        guidance: '华东基地屋顶光伏自发自用电量',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1,
        monthsCovered: ['01','02','03','04','05','06','07','08','09','10','11','12']
      },
      {
        id: 'ENT-LG-HR1', packageId: 'PKG-LG-HR', parentEntryId: null, dpCode: 'S1.1.2-01', sheetType: 'QUANT',
        orgId: 'ORG-ALL', orgName: '全集团合并', deptId: 'DEPT-HR', deptName: '集团人力资源中心',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '集团总员工', entryMode: 'DIRECT_FILL',
        rawValue: '12850', rawUnit: '人', stdValue: 12850, stdUnit: '人',
        history2024: '10900', history2025: '11820', priority: 'P0', sourceType: 'MASTER_RULE', sourceRefs: '港交所B1.1 / GRI 2-7',
        guidance: '截至报告期末全集团合并范围正式员工总数',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      },
      {
        id: 'ENT-LG-HR2', packageId: 'PKG-LG-HR', parentEntryId: null, dpCode: 'S1.1.2-03', sheetType: 'QUANT',
        orgId: 'ORG-ALL', orgName: '全集团合并', deptId: 'DEPT-HR', deptName: '集团人力资源中心',
        periodKey: '2026', sliceKey: 'ALL', sliceLabel: '集团女性员工', entryMode: 'DIRECT_FILL',
        rawValue: '4626', rawUnit: '人', stdValue: 4626, stdUnit: '人',
        history2024: '3780', history2025: '4210', priority: 'P1', sourceType: 'MASTER_RULE', sourceRefs: '港交所B1.1 / CSA',
        guidance: '截至报告期末全集团女性在职员工数',
        naPrejudgment: false, naConfirmed: false, naReason: '', auditStatus: 'FINAL_APPROVED',
        evidenceStatus: 'READY', rejectReason: '', dataSource: 'MANUAL', version: 1
      }
    ],
    evidences: [
      {
        id: 'EV-LG-1', origFileName: '华东基地2026供电账单全套.pdf', stdFileName: '华东子公司_安环运营中心_E3.1.2-06_电费结算单_2026全年_01.pdf',
        docCategory: '电费结算单', orgId: 'ORG-HD', orgName: '华东电池制造子公司', deptId: 'DEPT-OPS', deptName: '集团安环运营中心',
        entryIds: ['ENT-LG-C1'], periodStart: '2026-01', periodEnd: '2026-12',
        issuerEntity: '华东电池制造有限公司', certValidUntil: '', verifyStatus: 'PASS', inboxState: 'ARCHIVED',
        ocrStatus: 'SUCCESS', extractedValue: '2150.0', extractedUnit: '万kWh',
        pageNo: 3, bbox: { top: 44, left: 8, width: 84, height: 14 }, confidence: 0.99
      }
    ],
    aiSuggestions: [
      {
        id: 'SUG-LG-1', type: 'FUSION_EXT', dpCode: 'E3.1.2-06', deptName: '集团安环运营中心',
        title: '新增海外边界切片：欧洲组装中心（2026年4月投产）',
        detail: '访谈纪要显示德国中心已于 2026 年 4 月并表投产，需纳入欧盟 ESRS E1 能源核算范围。',
        sourceRef: 'MIN-OPS-04', status: 'ADOPTED'
      }
    ],
    sheetGen: {
  "status": "READY",
  "mode": "AI_FUSED",
  "version": "V2.0",
  "generatedAt": "2026-12-23 16:00",
  "inputs": [
    {
      "id": "IN-LG-1",
      "name": "华科新能源2025年度A+H股ESG报告.pdf",
      "type": "上年ESG报告",
      "pages": "124页",
      "status": "PARSED",
      "checked": true
    },
    {
      "id": "IN-LG-2",
      "name": "集团4大业务板块访谈与ESRS访谈纪要.docx",
      "type": "集团访谈纪要",
      "pages": "34页",
      "status": "PARSED",
      "checked": true
    },
    {
      "id": "IN-LG-3",
      "name": "5大法人实体并表边界与德国新厂说明.xlsx",
      "type": "集团并表边界",
      "pages": "5个法人实体",
      "status": "PARSED",
      "checked": true
    }
  ],
  "deptSheets": [
    {
      "id": "DS-LG-1",
      "deptId": "DEPT-OPS",
      "deptName": "集团安环运营中心",
      "owner": "周总监",
      "fileName": "华科集团_2026ESG收资表_集团安环运营中心_V2.0.xlsx",
      "quantCount": 6,
      "qualCount": 0,
      "aiFusedCount": 2,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "PARTIAL_RETURNED"
    },
    {
      "id": "DS-LG-2",
      "deptId": "DEPT-HR",
      "deptName": "集团人力资源中心",
      "owner": "马总监",
      "fileName": "华科集团_2026ESG收资表_集团人力资源中心_V2.0.xlsx",
      "quantCount": 2,
      "qualCount": 0,
      "aiFusedCount": 0,
      "exportStatus": "EXPORTED",
      "syncedToTask": true,
      "returnStatus": "RETURNED"
    }
  ]
},
    aggRuleOverrides: {},
    indicatorOverrides: {},
    manualAggValues: {},
    snapshots: []
  };
}
