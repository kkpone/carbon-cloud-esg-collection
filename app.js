import { createPresetState, createBlankState, MASTER_DATAPOINTS, BOSS_INDICATOR_ENUMS, STANDARD_CATALOG, RATING_SYSTEMS, FRAMEWORKS, UPSTREAM_RESEARCH_PROJECTS, UPSTREAM_MATERIALITY_ANALYSES } from './data.js';
import {
  getMasterDp,
  getEffectiveDp,
  getEffectiveCollectCycle,
  getEffectiveTimeAggRule,
  getCycleLabel,
  getTimeAggLabel,
  recomputeEntryFromPeriods,
  syncDelegatedParents,
  getLeafEntries,
  buildStandardFileName,
  validateNumericInput,
  computeGroupLedger,
  computeDispatchPreview,
  buildTaskVarContext,
  getDefaultCustomFormula,
  evaluateCustomFormula
} from './engine.js';
import {
  ensureSheetGenInitialized,
  runSheetGenerationEngine,
  recomputeDeptSheetCounts,
  syncSheetGenToPathTwo,
  answerSheetQa,
  getSuggestedAttachmentsForRow,
  ensureDeptShareLink,
  moveSheetRowDepartment,
  parseSheetRowAttachments,
  syncAdoptedSheetRowsToDownstream,
  seedDemoCollectedAttachments
} from './sheetgen_engine.js';
import {
  buildDeptWorkbookBytes,
  buildLedgerWorkbookBytes,
  buildEvidenceArchiveZipBytes,
  buildZipBytes,
  triggerBinaryDownload
} from './xlsx_export.js';
import {
  esc,
  getFilteredCatalogDps,
  getFilteredDispatchRows,
  renderSheetGenView,
  renderExternalCollectPortal,
  renderIndicatorsView,
  renderDispatchView,
  renderTasksView,
  renderMatrixView,
  renderReviewView,
  renderEvidencesView,
  renderSummaryView
} from './views.js';
import { renderActiveDialog, previewAiGenIndicatorCodes } from './modals.js';

function readBossIndicatorForm(idPrefix = 'boss-ind') {
  const businessCode = (document.getElementById(idPrefix + '-businessCode')?.value || '').trim();
  const name = (document.getElementById(idPrefix + '-name')?.value || '').trim();
  const showName = (document.getElementById(idPrefix + '-showName')?.value || '').trim();
  const esgDimension = Number(document.getElementById(idPrefix + '-esgDimension')?.value || 1);
  const topicId = document.getElementById(idPrefix + '-topicId')?.value || 'E1';
  const level3 = (document.getElementById(idPrefix + '-level3')?.value || '').trim();
  const level4 = (document.getElementById(idPrefix + '-level4')?.value || '').trim();
  const indicatorNature = Number(document.getElementById(idPrefix + '-indicatorNature')?.value || 1);
  const indicatorCategory = document.getElementById(idPrefix + '-indicatorCategory')?.value || '';
  const disclosureRequirement = document.getElementById(idPrefix + '-disclosureRequirement')?.value || '';
  const industryCode = document.getElementById(idPrefix + '-industryCode')?.value || 'ALL';
  const orderNumRaw = document.getElementById(idPrefix + '-orderNum')?.value;
  const orderNum = orderNumRaw === '' || orderNumRaw === undefined ? 100 : Number(orderNumRaw);
  const disclose = document.getElementById(idPrefix + '-disclose')?.value !== 'OFF';
  const selectedFrames = [...document.querySelectorAll('#' + idPrefix + '-frames input:checked')].map(el => el.value);
  const clausesRaw = (document.getElementById(idPrefix + '-clauses')?.value || '').trim();
  const clauses = clausesRaw ? clausesRaw.split(/[,，]/).map(s => s.trim()).filter(Boolean) : [];
  const isQuant = indicatorNature !== 2;
  const indicatorTypeEl = document.getElementById(idPrefix + '-indicatorType');
  const indicatorType = indicatorTypeEl ? Number(indicatorTypeEl.value) : (isQuant ? 2 : 3);
  const isNumber = indicatorType === 2;
  const unitInput = (document.getElementById(idPrefix + '-unit')?.value || '').trim();
  const unitTypeEl = document.getElementById(idPrefix + '-unitType');
  const unitType = isNumber ? (unitTypeEl ? Number(unitTypeEl.value) : (unitInput === '%' ? 3 : 1)) : null;
  const isPercent = isNumber && unitType === 3;
  const stdUnit = isNumber ? (isPercent ? '%' : unitInput) : '';
  const fillWayEl = document.getElementById(idPrefix + '-fillWay');
  const fillWay = isNumber && fillWayEl ? Number(fillWayEl.value) : 0;
  const yearSummaryEl = document.getElementById(idPrefix + '-yearSummary');
  const yearSummary = isNumber ? (isPercent ? 2 : (yearSummaryEl ? Number(yearSummaryEl.value) : 0)) : null;
  const subSummaryEl = document.getElementById(idPrefix + '-subCompanySummary');
  const subCompanySummary = isNumber ? (isPercent ? 1 : (subSummaryEl ? Number(subSummaryEl.value) : 0)) : null;
  const formulaEl = document.getElementById(idPrefix + '-formula');
  const formula = (isNumber && fillWay === 1 && formulaEl) ? (formulaEl.value || '').trim() : '';
  const aggRuleEl = document.getElementById(idPrefix + '-aggRule');
  const aggRule = aggRuleEl ? aggRuleEl.value : (isQuant ? (isPercent ? 'AVG' : 'SUM') : 'CONCAT');
  const allowOverrideEl = document.getElementById(idPrefix + '-allowOverride');
  const allowEnterpriseOverride = allowOverrideEl ? allowOverrideEl.checked !== false : true;
  const plainGuidance = (document.getElementById(idPrefix + '-description')?.value || '').trim();
  const descriptionEn = (document.getElementById(idPrefix + '-descriptionEn')?.value || '').trim();
  const evRaw = (document.getElementById(idPrefix + '-evidences')?.value || '').trim();
  const requiredEvidences = evRaw ? evRaw.split(/[;；]/).map(s => s.trim()).filter(Boolean) : [];
  const stdSet = new Set(STANDARD_CATALOG.map(s => s.code));
  const ratingSet = new Set(RATING_SYSTEMS.map(r => r.code));
  const standardCodes = selectedFrames.filter(c => stdSet.has(c));
  const ratingCodes = selectedFrames.filter(c => ratingSet.has(c));
  return {
    businessCode, name, showName, esgDimension, topicId, level3, level4,
    indicatorNature, indicatorCategory, disclosureRequirement, industryCode, orderNum,
    disclose, standardCodes, ratingCodes, selectedFrames, clauses,
    indicatorType, unitType, stdUnit, fillWay, yearSummary, subCompanySummary,
    formula, aggRule, allowEnterpriseOverride, plainGuidance, descriptionEn, requiredEvidences
  };
}

function validateBossIndicatorForm(form, isEdit = false) {
  if (!isEdit && !form.businessCode) return '指标编码不能为空';
  if (form.businessCode.length > 80) return '指标编码最多 80 字';
  if (!form.name) return '指标名称不能为空';
  if (form.name.length > 100) return '指标名称最多 100 字';
  if (form.showName.length > 100) return '指标英文名称最多 100 字';
  if (form.plainGuidance.length > 2000) return '披露内容与释义说明最多 2000 字';
  if (!Number.isFinite(form.orderNum) || form.orderNum < 0 || form.orderNum > 9999) return '展示排序需在 0 至 9999 之间';
  return null;
}

let state = initState('medium', true);

function getAllLevelIdsFromEntries(stateObj) {
  const l2 = new Set();
  const l3 = new Set();
  const l4 = new Set();
  const codes = new Set([
    ...(stateObj.companyIndicators || []),
    ...getLeafEntries(stateObj.entries || []).map(e => e.dpCode)
  ]);
  for (const code of codes) {
    const eff = getEffectiveDp(stateObj, code);
    const l2Id = eff.level2Id || eff.topicId || (eff.pillar + '1');
    const l3Id = eff.level3Id || (l2Id + '.1');
    const l4Id = eff.level4Id || eff.dpCode;
    if (l2Id) l2.add(l2Id);
    if (l3Id) l3.add(l3Id);
    if (l4Id) l4.add(l4Id);
  }
  return { l2: [...l2], l3: [...l3], l4: [...l4] };
}

function expandAllTreeNodes(stateObj) {
  const ids = getAllLevelIdsFromEntries(stateObj);
  stateObj.ui.expandedGroups = ['M1', 'M2', 'M3'];
  stateObj.ui.expandedTopics = ids.l2;
  stateObj.ui.expandedL3 = ids.l3;
  stateObj.ui.expandedL4 = ids.l4;
}

function initState(scale, blank = false) {
  const preset = blank ? createBlankState(scale) : createPresetState(scale);
  syncDelegatedParents(preset.entries, preset);
  const initLvls = getAllLevelIdsFromEntries(preset);
  const st = {
    ...preset,
    ui: {
      activeMenu: 'indicators',
      indicatorSubPage: 'list',
      dispatchDeptPopoverDp: null,
      esgMenuOpen: true,
      addIndicatorMode: 'dict',
      addPickerFilter: {
        selectedStandards: [],
        selectedRatings: [],
        selectedIndustries: [],
        matchMode: 'OR',
        pillar: 'ALL',
        topic: 'ALL',
        sheet: 'ALL',
        metricTypes: [],
        onlyUnadded: false,
        keyword: ''
      },
      addPickerSelected: [],
      catalogOpenGroups: ['regulatory', 'disclosure', 'rating', 'industry'],
      catalogCollapsedNodes: [],
      openCatColFilter: null,
      sheetGenStep: blank ? 'config' : 'review',
      sheetGenDeptId: null,
      sheetGenSheetKey: '__ALL__',
      sheetGenPreviewTab: 'QUANT',
      sheetGenWorkTab: 'config',
      sheetGenRowFilter: 'ALL',
      sheetGenCollectFilter: 'ALL',
      sheetGenMasterDeptFilter: 'ALL',
      sheetGenKeyword: '',
      sheetGenSelectedRows: [],
      indicatorSelected: [],
      externalPortal: null,
      expandedSheetDiffs: [],
      sheetQaMessages: [
        { role: 'bot', text: '您好！我是填报端 ESG 口径问答助手，已加载当前企业合并组织边界与多准则指标口径，请点击上方高频问题或直接输入疑问。' }
      ],
      role: 'coordinator',
      aiEnabled: true,
      viewState: 'normal',
      expandedGroups: ['M1', 'M2', 'M3'],
      expandedTopics: initLvls.l2,
      expandedL3: initLvls.l3,
      expandedL4: initLvls.l4,
      configFilter: { sheet: 'ALL', pillar: 'ALL', topic: 'ALL', disclose: 'ALL', metricTypes: [], standards: [], keyword: '' },
      openColFilter: null,
      dispatchDeptFilter: 'ALL',
      dispatchTab: 'assign',
      dispatchFilter: { status: 'ALL', dept: 'ALL', pillar: 'ALL', cycle: 'ALL', keyword: '' },
      dispatchSelected: [],
      expandedPreviewPkgs: [],
      taskSubPage: 'list',
      taskStatusFilter: 'ALL',
      fillCycleFilter: 'ALL',
      expandedPeriodEntries: [],
      matrixCycleFilter: 'ALL',
      reviewCycleFilter: 'ALL',
      summaryPeriodView: 'ANNUAL',
      selectedPackageId: preset.packages[0]?.id || null,
      fillSheet: 'QUANT',
      activeEntryId: preset.entries[0]?.id || null,
      reviewTab: 'PENDING',
      qaTab: 'ai',
      qaDraft: '',
      qaMessages: [
        { role: 'bot', text: '已加载当前指标主字典口径与组织边界，请输入填报口径疑问。' }
      ],
      fieldErrors: {},
      evidenceTab: 'ARCHIVED',
      ledgerPreviewMode: true,
      modal: null,
      excelPreview: null,
      urgePolishedText: ''
    }
  };
  ensureSheetGenInitialized(st);
  if (!blank) {
    runSheetGenerationEngine(st);
    seedDemoCollectedAttachments(st);
    st.ui.sheetGenSheetKey = '__ALL__';
    st.ui.sheetGenDeptId = null;
  }
  initIndicatorSystems(st, blank);
  return st;
}

function cloneJson(v) {
  return JSON.parse(JSON.stringify(v ?? null));
}

function captureCurrentSystemData(st) {
  return {
    companyIndicators: cloneJson(st.companyIndicators || []),
    customDatapoints: cloneJson(st.customDatapoints || []),
    indicatorOverrides: cloneJson(st.indicatorOverrides || {}),
    aggRuleOverrides: cloneJson(st.aggRuleOverrides || {}),
    collectCycleOverrides: cloneJson(st.collectCycleOverrides || {}),
    timeAggOverrides: cloneJson(st.timeAggOverrides || {}),
    customAggFormulas: cloneJson(st.customAggFormulas || {}),
    manualAggValues: cloneJson(st.manualAggValues || {}),
    dispatchPlans: cloneJson(st.dispatchPlans || {}),
    packageStrategy: st.packageStrategy || 'BY_DEPT',
    packageDraftOverrides: cloneJson(st.packageDraftOverrides || {}),
    packages: cloneJson(st.packages || []),
    entries: cloneJson(st.entries || []),
    evidences: cloneJson(st.evidences || []),
    snapshots: cloneJson(st.snapshots || []),
    sheetGen: cloneJson(st.sheetGen || null)
  };
}

function applySystemDataToState(st, sys) {
  if (!sys) {
    st.companyIndicators = [];
    st.customDatapoints = [];
    st.indicatorOverrides = {};
    st.aggRuleOverrides = {};
    st.collectCycleOverrides = {};
    st.timeAggOverrides = {};
    st.customAggFormulas = {};
    st.manualAggValues = {};
    st.dispatchPlans = {};
    st.packageDraftOverrides = {};
    st.packages = [];
    st.entries = [];
    st.evidences = [];
    st.snapshots = [];
    return;
  }
  const d = sys.data;
  st.batch.reportYear = sys.period;
  st.companyIndicators = cloneJson(d.companyIndicators || []);
  st.customDatapoints = cloneJson(d.customDatapoints || []);
  st.indicatorOverrides = cloneJson(d.indicatorOverrides || {});
  st.aggRuleOverrides = cloneJson(d.aggRuleOverrides || {});
  st.collectCycleOverrides = cloneJson(d.collectCycleOverrides || {});
  st.timeAggOverrides = cloneJson(d.timeAggOverrides || {});
  st.customAggFormulas = cloneJson(d.customAggFormulas || {});
  st.manualAggValues = cloneJson(d.manualAggValues || {});
  st.dispatchPlans = cloneJson(d.dispatchPlans || {});
  st.packageStrategy = d.packageStrategy || 'BY_DEPT';
  st.packageDraftOverrides = cloneJson(d.packageDraftOverrides || {});
  st.packages = cloneJson(d.packages || []);
  st.entries = cloneJson(d.entries || []);
  st.evidences = cloneJson(d.evidences || []);
  st.snapshots = cloneJson(d.snapshots || []);
  st.upstreamReady = !!(sys.researchProjectId || sys.materialityAnalysisId);
  st.ui.selectedPackageId = st.packages[0]?.id || null;
  st.ui.activeEntryId = st.entries[0]?.id || null;
  expandAllTreeNodes(st);
}

function saveActiveSystemSnapshot(st) {
  saveActiveSheetPlanSnapshot(st);
  const cur = (st.indicatorSystems || []).find(s => s.id === st.activeSystemId);
  if (cur) {
    cur.data = captureCurrentSystemData(st);
  }
}

function initIndicatorSystems(st, blank) {
  const year = st.batch?.reportYear || '2026';
  const mainSys = {
    id: 'SYS-MAIN',
    period: year,
    name: blank ? '年度 ESG 指标体系' : '年度综合披露指标体系',
    researchProjectId: blank ? '' : 'RES-2026-01',
    materialityAnalysisId: blank ? '' : 'MAT-2026-01',
    data: captureCurrentSystemData(st)
  };
  st.indicatorSystems = [mainSys];
  if (!blank) {
    st.indicatorSystems.push({
      id: 'SYS-CSRD',
      period: year,
      name: '欧盟 CSRD 出口专项指标体系',
      researchProjectId: 'RES-2026-EU',
      materialityAnalysisId: 'MAT-2026-CLIMATE',
      data: {
        companyIndicators: ['E1.1.1-01', 'E1.2.1-01', 'E1.2.2-01', 'E1.3.1-01', 'E3.1.2-06', 'S2.1.1-01'],
        customDatapoints: [],
        indicatorOverrides: {},
        aggRuleOverrides: {},
        collectCycleOverrides: {},
        timeAggOverrides: {},
        customAggFormulas: {},
        manualAggValues: {},
        dispatchPlans: {},
        packageStrategy: 'BY_DEPT',
        packageDraftOverrides: {},
        packages: [],
        entries: [],
        evidences: [],
        snapshots: [],
        sheetGen: null
      }
    });
  }
  st.activeSystemId = mainSys.id;
  st.upstreamReady = !!(mainSys.researchProjectId || mainSys.materialityAnalysisId);
  initSheetPlansForState(st, blank);
}

function initSheetPlansForState(st, blank) {
  const year = st.batch?.reportYear || '2026';
  const mainPlan = {
    id: 'SP-' + year + '-MAIN',
    year,
    name: '年度正式收资表',
    systemId: 'SYS-MAIN',
    researchProjectId: blank ? '' : 'RES-2026-01',
    sheetGen: cloneJson(st.sheetGen)
  };
  st.sheetPlans = [mainPlan];
  if (!blank) {
    st.sheetPlans.push(
      {
        id: 'SP-2026-CSRD',
        year: '2026',
        name: '欧盟 CSRD 出口专项收资表',
        systemId: 'SYS-CSRD',
        researchProjectId: 'RES-2026-EU',
        sheetGen: null
      },
      {
        id: 'SP-2025-ARCH',
        year: '2025',
        name: '上年度收资表归档',
        systemId: 'SYS-MAIN',
        researchProjectId: 'RES-2026-01',
        sheetGen: null
      }
    );
  }
  st.activeSheetPlanId = mainPlan.id;
}

function saveActiveSheetPlanSnapshot(st) {
  const cur = (st.sheetPlans || []).find(p => p.id === st.activeSheetPlanId);
  if (cur) cur.sheetGen = cloneJson(st.sheetGen);
}

function applySheetPlanToState(st, plan) {
  if (!plan) {
    st.sheetGen = null;
    ensureSheetGenInitialized(st);
    st.ui.sheetGenStep = 'config';
    st.ui.sheetGenSheetKey = null;
    return;
  }
  st.sheetGen = plan.sheetGen ? cloneJson(plan.sheetGen) : null;
  ensureSheetGenInitialized(st);
  st.ui.sheetGenSheetKey = (st.sheetGen.status === 'READY' && st.sheetGen.rows?.length > 0) ? '__ALL__' : (st.sheetGen.deptSheets?.[0]?.sheetKey || null);
  st.ui.sheetGenStep = (st.sheetGen.status === 'READY' && st.sheetGen.rows?.length > 0) ? 'review' : 'config';
  st.ui.sheetGenSelectedRows = [];
  st.ui.sheetGenMasterDeptFilter = 'ALL';
}

function showToast(msg, type = 'default') {
  const root = document.getElementById('toast-root');
  root.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  root.appendChild(el);
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => { el.remove(); }, 2200);
}


function recomputeEvidenceStatuses(entryIds) {
  for (const eid of [...new Set(entryIds)]) {
    const entry = state.entries.find(x => x.id === eid);
    if (!entry) continue;
    const linked = state.evidences.filter(ev => ev.inboxState === 'ARCHIVED' && ev.entryIds.includes(eid));
    if (linked.some(ev => ev.verifyStatus === 'EXPIRED' || ev.verifyStatus === 'ENTITY_MISMATCH')) {
      entry.evidenceStatus = 'ALERT';
    } else if (linked.length > 0) {
      entry.evidenceStatus = 'READY';
    } else {
      entry.evidenceStatus = 'MISSING';
    }
  }
  syncDelegatedParents(state.entries, state);
}

function applySuggestionEffect(sug) {
  if (!sug) return;
  const targets = state.entries.filter(e => e.dpCode === sug.dpCode);
  if (sug.type === 'HISTORY_EXTRACT') {
    targets.forEach(e => { if (e.history2025 === '-') e.history2025 = '1580'; });
  } else if (sug.type === 'FUSION_NA') {
    targets.forEach(e => { e.naPrejudgment = true; });
  } else if (sug.type === 'FUSION_EXT') {
    targets.forEach(e => { e.priority = 'HIGHLIGHT'; });
  }
}


function render() {
  const root = document.getElementById('app');
  if (state.ui.externalPortal) {
    root.innerHTML = renderExternalCollectPortal(state) + renderActiveDialog(state);
    return;
  }
  const leafEntries = getLeafEntries(state.entries);
  const alertCount = leafEntries.filter(e => e.auditStatus === 'REJECTED' || e.evidenceStatus === 'ALERT').length;
  const reviewPendingCount = leafEntries.filter(e => e.auditStatus === 'SUBMITTED' || e.auditStatus === 'L1_APPROVED').length;
  const inboxCount = state.evidences.filter(e => e.inboxState === 'INBOX').length;

  let bodyHtml = '';
  switch (state.ui.activeMenu) {
    case 'sheetgen': bodyHtml = renderSheetGenView(state); break;
    case 'indicators': bodyHtml = renderIndicatorsView(state); break;
    case 'dispatch': bodyHtml = renderDispatchView(state); break;
    case 'tasks': bodyHtml = renderTasksView(state); break;
    case 'matrix': bodyHtml = renderMatrixView(state); break;
    case 'review': bodyHtml = renderReviewView(state); break;
    case 'evidences': bodyHtml = renderEvidencesView(state); break;
    case 'summary': bodyHtml = renderSummaryView(state); break;
    default: bodyHtml = renderIndicatorsView(state); break;
  }

  const roleName = state.ui.role === 'coordinator' ? 'ESG 统筹人' : state.ui.role === 'dept_head' ? '一级部门负责人' : '填报人';
  const aiStateLabel = state.ui.aiEnabled ? 'AI 已开启' : '纯传统模式';

  root.innerHTML = '<div class="cloud-layout">' +
    '<aside class="cloud-sider">' +
      '<div class="sider-logo">' +
        '<div class="sider-logo-mark">C</div>' +
        '<span class="sider-logo-text">碳云 CarbonCloud</span>' +
      '</div>' +
      '<nav class="sider-menu" aria-label="ESG 左侧导航">' +
        '<button class="sider-parent" data-action="toggle-esg-menu">' +
          '<span class="sider-parent-left">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>' +
            '<span>ESG 管理</span>' +
          '</span>' +
          '<span class="sider-chevron ' + (state.ui.esgMenuOpen ? 'open' : '') + '">▸</span>' +
        '</button>' +
        (state.ui.esgMenuOpen ? '<div class="sider-sublist">' +
          '<div class="sider-section-tag">指标体系</div>' +
          '<button class="sider-item ' + (state.ui.activeMenu === 'indicators' ? 'active' : '') + '" data-action="nav-menu" data-menu="indicators"><span>ESG指标管理</span></button>' +
          '<div class="sider-divider"></div>' +
          '<div class="sider-section-tag">收资与任务管理</div>' +
          '<button class="sider-item ' + (state.ui.activeMenu === 'sheetgen' ? 'active' : '') + '" data-action="nav-menu" data-menu="sheetgen"><span>ESG收资表</span></button>' +
          '<button class="sider-item ' + (state.ui.activeMenu === 'dispatch' ? 'active' : '') + '" data-action="nav-menu" data-menu="dispatch"><span>任务下发</span></button>' +
          '<button class="sider-item ' + (state.ui.activeMenu === 'tasks' ? 'active' : '') + '" data-action="nav-menu" data-menu="tasks"><span>任务填报</span>' + (alertCount > 0 ? '<span class="sider-badge danger">' + alertCount + '</span>' : '') + '</button>' +
          '<button class="sider-item ' + (state.ui.activeMenu === 'matrix' ? 'active' : '') + '" data-action="nav-menu" data-menu="matrix"><span>进度查看</span></button>' +
          '<button class="sider-item ' + (state.ui.activeMenu === 'review' ? 'active' : '') + '" data-action="nav-menu" data-menu="review"><span>数据审核</span>' + (reviewPendingCount > 0 ? '<span class="sider-badge">' + reviewPendingCount + '</span>' : '') + '</button>' +
          '<button class="sider-item ' + (state.ui.activeMenu === 'summary' ? 'active' : '') + '" data-action="nav-menu" data-menu="summary"><span>ESG数据管理</span></button>' +
        '</div>' : '') +
      '</nav>' +
      '<div class="sider-user-card">' +
        '<div class="sider-user-row">' +
          '<div class="sider-user-info">' +
            '<div class="sider-avatar">林</div>' +
            '<div style="min-width:0;"><div class="sider-user-name">' + esc(roleName) + '</div><div class="sider-user-company">' + esc(state.batch.companyName) + '</div></div>' +
          '</div>' +
        '</div>' +
        '<button class="sider-demo-btn" data-action="open-demo-settings"><span>演示切换 · ' + esc(aiStateLabel) + '</span><span>⚙</span></button>' +
      '</div>' +
    '</aside>' +
    '<main class="cloud-main">' + bodyHtml + '</main>' +
  '</div>' + renderActiveDialog(state);
}
document.addEventListener('click', (ev) => {
  if ((state.ui.openColFilter || state.ui.openCatColFilter) && !ev.target.closest('.th-filter-wrap')) {
    state.ui.openColFilter = null;
    state.ui.openCatColFilter = null;
    if (!ev.target.closest('[data-action]')) { render(); return; }
  }
  if (state.ui.dispatchDeptPopoverDp && !ev.target.closest('.inline-dept-cell')) {
    state.ui.dispatchDeptPopoverDp = null;
    if (!ev.target.closest('[data-action]')) { render(); return; }
  }
  const target = ev.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  if (action === 'close-modal-backdrop') {
    if (ev.target === target) {
      state.ui.modal = null;
      state.ui.excelPreview = null;
      state.ui.urgePolishedText = '';
      render();
    }
    return;
  }

  if (action === 'close-modal') {
    state.ui.modal = null;
    state.ui.excelPreview = null;
    state.ui.urgePolishedText = '';
    render();
    return;
  }

  switch (action) {
    case 'toggle-esg-menu':
      state.ui.esgMenuOpen = !state.ui.esgMenuOpen;
      render();
      break;
    case 'nav-menu':
      state.ui.activeMenu = target.dataset.menu;
      if (target.dataset.menu === 'tasks') state.ui.taskSubPage = 'list';
      if (target.dataset.menu === 'indicators') state.ui.indicatorSubPage = 'list';
      render();
      break;
    case 'go-route-indicators':
      state.ui.activeMenu = 'indicators';
      state.ui.indicatorSubPage = 'list';
      state.ui.viewState = 'normal';
      render();
      break;
    case 'go-route-dispatch':
      state.ui.activeMenu = 'dispatch';
      state.ui.viewState = 'normal';
      render();
      break;
    case 'go-route-tasks':
      state.ui.activeMenu = 'tasks';
      state.ui.taskSubPage = 'list';
      state.ui.viewState = 'normal';
      render();
      break;
    case 'open-demo-settings':
      state.ui.modal = { type: 'demo_settings' };
      render();
      break;
    case 'open-add-source-modal':
      state.ui.modal = { type: 'add_source' };
      render();
      break;
    case 'confirm-add-source': {
      const fname = (document.getElementById('src-file-name')?.value || '').trim();
      const ftype = document.getElementById('src-file-type')?.value || '部门访谈纪要';
      const fpages = (document.getElementById('src-file-pages')?.value || '1份').trim();
      if (!fname) { showToast('请输入素材文件名称', 'danger'); return; }
      const sg = ensureSheetGenInitialized(state);
      sg.config.uploadedFiles.push({ id: 'UP-' + Date.now(), name: fname, type: ftype, size: fpages, source: '手动上传', status: 'PARSED' });
      state.ui.modal = null;
      showToast('已添加素材「' + fname + '」', 'success');
      render();
      break;
    }
    case 'sg-switch-step': {
      const val = target.dataset.val;
      const sg = ensureSheetGenInitialized(state);
      if (val !== 'config' && !(sg.status === 'READY' && sg.rows.length > 0)) {
        showToast('请先在步骤 1 执行生成首版收资表', 'warn');
        return;
      }
      state.ui.sheetGenStep = val;
      render();
      break;
    }
    case 'sg-set-scope': {
      const sg = ensureSheetGenInitialized(state);
      sg.config.scopeMode = target.dataset.val;
      render();
      break;
    }
    case 'toggle-col-filter': {
      const col = target.dataset.col;
      state.ui.openColFilter = state.ui.openColFilter === col ? null : col;
      render();
      break;
    }
    case 'close-col-filter':
      state.ui.openColFilter = null;
      render();
      break;
    case 'clear-col-filter': {
      const col = target.dataset.col;
      if (col === 'name') { state.ui.configFilter.pillar = 'ALL'; state.ui.configFilter.topic = 'ALL'; }
      else if (col === 'pillar') state.ui.configFilter.pillar = 'ALL';
      else if (col === 'topic') state.ui.configFilter.topic = 'ALL';
      else if (col === 'sheet') state.ui.configFilter.sheet = 'ALL';
      else if (col === 'metricTypes') state.ui.configFilter.metricTypes = [];
      else if (col === 'standards') state.ui.configFilter.standards = [];
      else if (col === 'disclose') state.ui.configFilter.disclose = 'ALL';
      state.ui.openColFilter = null;
      render();
      break;
    }
    case 'toggle-cat-col-filter': {
      const col = target.dataset.col;
      state.ui.openCatColFilter = state.ui.openCatColFilter === col ? null : col;
      render();
      break;
    }
    case 'close-cat-col-filter':
      state.ui.openCatColFilter = null;
      render();
      break;
    case 'clear-cat-col-filter': {
      const col = target.dataset.col;
      const pf = state.ui.addPickerFilter;
      if (col === 'name') { pf.pillar = 'ALL'; pf.topic = 'ALL'; }
      else if (col === 'sheet') pf.sheet = 'ALL';
      else if (col === 'metricTypes') pf.metricTypes = [];
      else if (col === 'standard') pf.selectedStandards = [];
      else if (col === 'rating') pf.selectedRatings = [];
      else if (col === 'industry') pf.selectedIndustries = [];
      state.ui.openCatColFilter = null;
      render();
      break;
    }
    case 'open-sg-drawer':
      state.ui.modal = { type: 'sg_drawer', drawer: target.dataset.drawer || 'scope' };
      render();
      break;
    case 'sg-toggle-rule-btn': {
      const sg = ensureSheetGenInitialized(state);
      const key = target.dataset.key;
      if (key) { sg.config[key] = !sg.config[key]; render(); }
      break;
    }
    case 'open-sheet-plan-modal':
      state.ui.modal = { type: 'sheet_plan_modal', mode: target.dataset.mode || 'add' };
      render();
      break;
    case 'confirm-save-sheet-plan': {
      const mode = target.dataset.mode || 'add';
      const year = (document.getElementById('sp-year')?.value || '2026').trim();
      const name = (document.getElementById('sp-name')?.value || '').trim();
      const systemId = document.getElementById('sp-system-id')?.value || state.activeSystemId || state.indicatorSystems?.[0]?.id || '';
      const researchProjectId = document.getElementById('sp-research-id')?.value || '';
      if (!name) { showToast('请输入收资表名称', 'danger'); return; }
      if (!systemId) { showToast('请选择关联的指标体系', 'danger'); return; }
      state.sheetPlans = state.sheetPlans || [];
      if (mode === 'edit') {
        const cur = state.sheetPlans.find(p => p.id === state.activeSheetPlanId);
        if (!cur) return;
        const dup = state.sheetPlans.some(p => p.id !== cur.id && p.year === year && p.name === name);
        if (dup) { showToast('同年度下已存在同名收资表', 'danger'); return; }
        const sysChanged = cur.systemId !== systemId;
        cur.year = year;
        cur.name = name;
        cur.systemId = systemId;
        cur.researchProjectId = researchProjectId;
        if (sysChanged) state.ui.sheetGenStep = 'config';
        state.ui.modal = null;
        showToast('已更新收资表「' + year + ' - ' + name + '」', 'success');
        render();
        break;
      }
      const dup = state.sheetPlans.some(p => p.year === year && p.name === name);
      if (dup) { showToast('同年度下已存在同名收资表', 'danger'); return; }
      saveActiveSheetPlanSnapshot(state);
      const newPlan = { id: 'SP-' + Date.now(), year, name, systemId, researchProjectId, sheetGen: null };
      state.sheetPlans.push(newPlan);
      state.activeSheetPlanId = newPlan.id;
      applySheetPlanToState(state, newPlan);
      state.ui.modal = null;
      showToast('已新增并切换至收资表「' + year + ' - ' + name + '」', 'success');
      render();
      break;
    }
    case 'jump-linked-system': {
      const targetSysId = target.dataset.sys;
      if (targetSysId && targetSysId !== state.activeSystemId) {
        saveActiveSystemSnapshot(state);
        const sys = (state.indicatorSystems || []).find(s => s.id === targetSysId);
        if (sys) {
          state.activeSystemId = sys.id;
          applySystemDataToState(state, sys);
        }
      }
      state.ui.activeMenu = 'indicators';
      state.ui.indicatorSubPage = 'list';
      render();
      break;
    }
    case 'open-sheet-plan-delete':
      if (!state.activeSheetPlanId) break;
      state.ui.modal = { type: 'sheet_plan_delete' };
      render();
      break;
    case 'confirm-delete-sheet-plan': {
      const delId = state.activeSheetPlanId;
      const targetPlan = (state.sheetPlans || []).find(p => p.id === delId);
      state.sheetPlans = (state.sheetPlans || []).filter(p => p.id !== delId);
      const nextPlan = state.sheetPlans[0] || null;
      state.activeSheetPlanId = nextPlan ? nextPlan.id : null;
      applySheetPlanToState(state, nextPlan);
      state.ui.modal = null;
      showToast('已删除收资表「' + (targetPlan ? targetPlan.year + ' - ' + targetPlan.name : '') + '」', 'success');
      render();
      break;
    }
    case 'open-system-modal':
      state.ui.modal = { type: 'system_modal', mode: target.dataset.mode || 'add' };
      render();
      break;
    case 'confirm-save-system': {
      const mode = target.dataset.mode || 'add';
      const period = (document.getElementById('sys-period')?.value || '2026').trim();
      const name = (document.getElementById('sys-name')?.value || '').trim();
      const researchProjectId = document.getElementById('sys-research-id')?.value || '';
      const materialityAnalysisId = document.getElementById('sys-materiality-id')?.value || '';
      if (!name) { showToast('请输入指标体系名称', 'danger'); return; }
      state.indicatorSystems = state.indicatorSystems || [];
      if (mode === 'edit') {
        const cur = state.indicatorSystems.find(s => s.id === state.activeSystemId);
        if (!cur) return;
        const dup = state.indicatorSystems.some(s => s.id !== cur.id && s.period === period && s.name === name);
        if (dup) { showToast('同周期下已存在同名指标体系', 'danger'); return; }
        cur.period = period;
        cur.name = name;
        cur.researchProjectId = researchProjectId;
        cur.materialityAnalysisId = materialityAnalysisId;
        state.batch.reportYear = period;
        state.upstreamReady = !!(researchProjectId || materialityAnalysisId);
        state.ui.modal = null;
        showToast('已更新指标体系「' + period + ' - ' + name + '」', 'success');
        render();
        break;
      }
      const dup = state.indicatorSystems.some(s => s.period === period && s.name === name);
      if (dup) { showToast('同周期下已存在同名指标体系', 'danger'); return; }
      saveActiveSystemSnapshot(state);
      const newSys = {
        id: 'SYS-' + Date.now(),
        period,
        name,
        researchProjectId,
        materialityAnalysisId,
        data: {
          companyIndicators: [],
          customDatapoints: [],
          indicatorOverrides: {},
          aggRuleOverrides: {},
          customAggFormulas: {},
          manualAggValues: {},
          dispatchPlans: {},
          packageStrategy: 'BY_DEPT',
          packageDraftOverrides: {},
          packages: [],
          entries: [],
          evidences: [],
          snapshots: [],
          sheetGen: null
        }
      };
      state.indicatorSystems.push(newSys);
      state.activeSystemId = newSys.id;
      applySystemDataToState(state, newSys);
      state.ui.modal = null;
      showToast('已新增并切换至「' + period + ' - ' + name + '」', 'success');
      render();
      break;
    }
    case 'open-system-delete':
      if (!state.activeSystemId) break;
      state.ui.modal = { type: 'system_delete' };
      render();
      break;
    case 'confirm-delete-system': {
      const delId = state.activeSystemId;
      const targetSys = (state.indicatorSystems || []).find(s => s.id === delId);
      state.indicatorSystems = (state.indicatorSystems || []).filter(s => s.id !== delId);
      // 级联清理绑定至该已删指标体系的收资表，杜绝孤儿数据
      state.sheetPlans = (state.sheetPlans || []).filter(p => p.systemId !== delId);
      if (!state.sheetPlans.some(p => p.id === state.activeSheetPlanId)) {
        const nextPlan = state.sheetPlans[0] || null;
        state.activeSheetPlanId = nextPlan ? nextPlan.id : null;
        applySheetPlanToState(state, nextPlan);
      }
      const nextSys = state.indicatorSystems[0] || null;
      state.activeSystemId = nextSys ? nextSys.id : null;
      applySystemDataToState(state, nextSys);
      state.ui.modal = null;
      showToast('已删除指标体系「' + (targetSys ? targetSys.period + ' - ' + targetSys.name : '') + '」', 'success');
      render();
      break;
    }
    case 'open-add-insight-modal':
      state.ui.modal = { type: 'sheet_insight_add' };
      render();
      break;
    case 'confirm-add-insight': {
      const sg = ensureSheetGenInitialized(state);
      const category = document.getElementById('ins-cat')?.value || 'HIGHLIGHT_ADD';
      const deptId = document.getElementById('ins-dept')?.value || state.batch.departments[0]?.id;
      const dept = state.batch.departments.find(d => d.id === deptId) || state.batch.departments[0];
      const dpCode = (document.getElementById('ins-dp')?.value || '').trim();
      const sheetType = document.getElementById('ins-sheet')?.value || 'QUAL';
      const title = (document.getElementById('ins-title')?.value || '').trim();
      const guidanceOverride = (document.getElementById('ins-guidance')?.value || '').trim();
      const appendEvidence = (document.getElementById('ins-ev')?.value || '').trim();
      const sourceRef = (document.getElementById('ins-ref')?.value || '').trim() || '阶段一访谈新增';
      const fileInput = document.getElementById('ins-file');
      const file = fileInput?.files?.[0];
      if (!dpCode || !title || !guidanceOverride) {
        showToast('请填写编码、摘要及定制引导语', 'danger');
        return;
      }
      sg.config.interviewInsights.unshift({
        id: 'INS-' + Date.now(),
        category,
        title,
        customName: title,
        dpCode,
        pillar: dpCode.startsWith('S') ? 'S' : dpCode.startsWith('G') ? 'G' : 'E',
        level2Id: dpCode.slice(0, 2) || 'E1',
        deptId: dept.id,
        deptName: dept.name,
        sheetType,
        stdUnit: sheetType === 'QUANT' ? '项' : '',
        allowedUnits: sheetType === 'QUANT' ? ['项'] : [],
        aggRule: sheetType === 'QUANT' ? 'SUM' : 'CONCAT',
        sourceRef,
        guidanceOverride,
        appendEvidence,
        priority: category === 'HIGHLIGHT_ADD' ? 'HIGHLIGHT' : 'P1',
        enabled: true
      });
      if (file) {
        const kb = Math.max(1, Math.round(file.size / 1024));
        sg.config.uploadedFiles.push({
          id: 'UP-' + Date.now(),
          name: file.name,
          type: '补充访谈纪要',
          size: kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB',
          source: '本地上传解析',
          status: 'PARSED'
        });
      }
      state.ui.modal = null;
      showToast('已加入访谈洞察库，点击底部「执行生成」即可融合落表', 'success');
      render();
      break;
    }
    case 'run-sheet-generate': {
      const sg = ensureSheetGenInitialized(state);
      if (sg.config.selectedDeptIds.length === 0) {
        showToast('请至少勾选 1 个责任部门', 'danger');
        return;
      }
      const { res, addedCount, removedCount } = runSheetGenerationEngine(state);
      state.ui.sheetGenStep = 'review';
      if (state.ui.sheetGenSheetKey !== '__ALL__' && !res.deptSheets.some(d => d.sheetKey === state.ui.sheetGenSheetKey)) {
        state.ui.sheetGenSheetKey = '__ALL__';
        state.ui.sheetGenDeptId = null;
      }
      const modeText = res.mode === 'AI_FUSED'
        ? `四源 AI 融合完成（${res.nextVer}）：生成 ${res.stats.sheetCount} 份双 Sheet 表、${res.stats.totalRows} 项（AI 定制 ${res.stats.aiFusedCount} 项，+${addedCount}/-${removedCount}）`
        : `L1 规则兜底生成完成（${res.nextVer}）：生成 ${res.stats.sheetCount} 份标准双 Sheet 表、${res.stats.totalRows} 项`;
      showToast(modeText, 'success');
      render();
      break;
    }
    case 'preview-dept-sheet':
      state.ui.sheetGenSheetKey = target.dataset.sheetKey || target.dataset.dept;
      state.ui.sheetGenDeptId = target.dataset.dept || null;
      state.ui.sheetGenSelectedRows = [];
      render();
      break;
    case 'preview-dept-sheet-goto':
      state.ui.sheetGenSheetKey = target.dataset.sheetKey;
      state.ui.sheetGenStep = 'review';
      render();
      break;
    case 'sheetgen-preview-tab':
      state.ui.sheetGenPreviewTab = target.dataset.val;
      render();
      break;
    case 'sg-reset-row-filter':
      state.ui.sheetGenRowFilter = 'ALL';
      state.ui.sheetGenCollectFilter = 'ALL';
      state.ui.sheetGenMasterDeptFilter = 'ALL';
      state.ui.sheetGenKeyword = '';
      render();
      break;
    case 'sg-switch-work-tab':
      state.ui.sheetGenWorkTab = target.dataset.val || 'config';
      state.ui.sheetGenSelectedRows = [];
      render();
      break;
    case 'ind-clear-sel':
      state.ui.indicatorSelected = [];
      render();
      break;
    case 'open-ind-batch-delete':
      if ((state.ui.indicatorSelected || []).length === 0) break;
      state.ui.modal = { type: 'ind_batch_delete' };
      render();
      break;
    case 'confirm-ind-batch-delete': {
      const delSet = new Set(state.ui.indicatorSelected || []);
      if (delSet.size === 0) break;
      state.companyIndicators = (state.companyIndicators || []).filter(c => !delSet.has(c));
      state.entries = (state.entries || []).filter(e => !delSet.has(e.dpCode));
      for (const c of delSet) {
        if (state.dispatchPlans) delete state.dispatchPlans[c];
        if (state.indicatorOverrides) delete state.indicatorOverrides[c];
      }
      if (state.sheetGen?.rows) {
        state.sheetGen.rows = state.sheetGen.rows.filter(r => !delSet.has(r.dpCode));
        recomputeDeptSheetCounts(state);
      }
      state.ui.indicatorSelected = [];
      state.ui.modal = null;
      saveActiveSystemSnapshot(state);
      showToast('已删除选中的 ' + delSet.size + ' 项指标', 'success');
      render();
      break;
    }
    case 'sg-clear-row-sel':
      state.ui.sheetGenSelectedRows = [];
      render();
      break;
    case 'sg-batch-move-dept': {
      const sg = ensureSheetGenInitialized(state);
      const targetSk = document.getElementById('sg-batch-dept-select')?.value;
      const ids = state.ui.sheetGenSelectedRows || [];
      if (!targetSk || ids.length === 0) break;
      const targetDs = (sg.deptSheets || []).find(s => s.sheetKey === targetSk);
      let moved = 0;
      for (const rid of ids) {
        if (moveSheetRowDepartment(state, rid, targetSk, true)) moved++;
      }
      state.ui.sheetGenSelectedRows = [];
      showToast('已将 ' + moved + ' 项指标调整至「' + (targetDs?.deptName || '') + '」', 'success');
      render();
      break;
    }
    case 'confirm-sg-move-dept': {
      const sg = ensureSheetGenInitialized(state);
      const rid = target.dataset.row;
      const targetSk = target.dataset.target;
      const keep = target.dataset.keep === '1';
      const targetDs = (sg.deptSheets || []).find(s => s.sheetKey === targetSk);
      moveSheetRowDepartment(state, rid, targetSk, keep);
      state.ui.modal = null;
      showToast('已调整所属部门至「' + (targetDs?.deptName || '') + '」' + (keep ? '（附件已同步迁移）' : '（原附件已清空）'), 'success');
      render();
      break;
    }
    case 'open-sg-link-modal': {
      const sk = target.dataset.sheetKey || '__ALL__';
      if (sk !== '__ALL__') ensureDeptShareLink(state, sk);
      state.ui.modal = { type: 'sg_link_modal', sheetKey: sk };
      render();
      break;
    }
    case 'sg-generate-dept-link': {
      const sk = target.dataset.sheetKey;
      const link = ensureDeptShareLink(state, sk);
      if (link) showToast('已生成部门专属收资链接', 'success');
      render();
      break;
    }
    case 'sg-generate-all-links': {
      const sg = ensureSheetGenInitialized(state);
      for (const ds of (sg.deptSheets || [])) ensureDeptShareLink(state, ds.sheetKey);
      showToast('已为全部 ' + (sg.deptSheets || []).length + ' 个部门生成专属收资链接', 'success');
      render();
      break;
    }
    case 'sg-copy-link': {
      const sg = ensureSheetGenInitialized(state);
      const ds = (sg.deptSheets || []).find(s => s.sheetKey === target.dataset.sheetKey);
      if (ds?.shareLink) {
        const txt = '【ESG收资通知】请填写「' + ds.deptName + '」收资表：' + ds.shareLink.url + (ds.shareLink.requireCode ? ('（提取码：' + ds.shareLink.accessCode + '）') : '');
        try { navigator.clipboard?.writeText(txt); } catch {}
        showToast('已复制「' + ds.deptName + '」专属收资链接', 'success');
      }
      break;
    }
    case 'sg-copy-all-links': {
      const sg = ensureSheetGenInitialized(state);
      const lines = (sg.deptSheets || []).map(ds => {
        const link = ensureDeptShareLink(state, ds.sheetKey);
        return ds.deptName + '（' + ds.owner + '）：' + link.url + (link.requireCode ? (' 提取码：' + link.accessCode) : '');
      });
      try { navigator.clipboard?.writeText(lines.join('\n')); } catch {}
      showToast('已复制全部 ' + lines.length + ' 个部门发链话术', 'success');
      render();
      break;
    }
    case 'sg-toggle-link-active': {
      const sg = ensureSheetGenInitialized(state);
      const ds = (sg.deptSheets || []).find(s => s.sheetKey === target.dataset.sheetKey);
      if (ds?.shareLink) {
        ds.shareLink.active = !ds.shareLink.active;
        showToast(ds.shareLink.active ? '已重新启用该部门收资链接' : '已停用该部门收资链接', 'info');
        render();
      }
      break;
    }
    case 'sg-regen-link': {
      ensureDeptShareLink(state, target.dataset.sheetKey, { regenerate: true });
      showToast('已重置部门收资链接与提取码，旧链接自动失效', 'success');
      render();
      break;
    }
    case 'sg-save-link-config': {
      const sk = target.dataset.sheetKey;
      const expiresAt = document.getElementById('sg-link-expire')?.value || '';
      const requireCode = !!document.getElementById('sg-link-req-code')?.checked;
      const accessCode = (document.getElementById('sg-link-code')?.value || '').trim() || '2026';
      const showHistoryRef = !!document.getElementById('sg-link-show-hist')?.checked;
      ensureDeptShareLink(state, sk, { expiresAt, requireCode, accessCode, showHistoryRef });
      state.ui.modal = null;
      showToast('已保存部门收资链接配置', 'success');
      render();
      break;
    }
    case 'open-sg-portal': {
      const sg = ensureSheetGenInitialized(state);
      const sk = target.dataset.sheetKey || sg.deptSheets?.[0]?.sheetKey;
      const rowId = target.dataset.row || null;
      if (!sk) break;
      const ds = (sg.deptSheets || []).find(s => s.sheetKey === sk);
      if (!ds) break;
      ensureDeptShareLink(state, sk);
      const focusRow = rowId ? (sg.rows || []).find(r => r.id === rowId) : null;
      state.ui.modal = null;
      state.ui.externalPortal = {
        sheetKey: sk,
        tab: focusRow?.sheetType || state.ui.sheetGenPreviewTab || 'QUANT',
        verified: true,
        submitterName: ds.owner || '部门经办人',
        focusRowId: rowId
      };
      render();
      break;
    }
    case 'verify-sg-portal': {
      const sg = ensureSheetGenInitialized(state);
      const portal = state.ui.externalPortal;
      if (!portal) break;
      const ds = (sg.deptSheets || []).find(s => s.sheetKey === portal.sheetKey);
      const code = (document.getElementById('ext-access-code')?.value || '').trim();
      const name = (document.getElementById('ext-submitter-name')?.value || '').trim();
      if (ds?.shareLink?.requireCode && code !== ds.shareLink.accessCode) {
        showToast('提取码不正确', 'danger');
        break;
      }
      if (!name) {
        showToast('请填写填报人姓名', 'danger');
        break;
      }
      portal.verified = true;
      portal.submitterName = name;
      render();
      break;
    }
    case 'close-sg-portal': {
      const prevSk = state.ui.externalPortal?.sheetKey;
      state.ui.externalPortal = null;
      if (prevSk && state.ui.sheetGenSheetKey !== '__ALL__') {
        state.ui.sheetGenSheetKey = prevSk;
      }
      render();
      break;
    }
    case 'ext-portal-tab': {
      if (state.ui.externalPortal) {
        state.ui.externalPortal.tab = target.dataset.val || 'QUANT';
        render();
      }
      break;
    }
    case 'ext-add-sample-att': {
      const sg = ensureSheetGenInitialized(state);
      const row = (sg.rows || []).find(r => r.id === target.dataset.row);
      if (!row || row.parseStatus === 'ADOPTED') break;
      const samples = getSuggestedAttachmentsForRow(row);
      const tpl = samples[Number(target.dataset.sampleIdx) || 0] || samples[0];
      if (!tpl) break;
      row.collectedAttachments = row.collectedAttachments || [];
      if (row.collectedAttachments.some(a => a.fileName === tpl.fileName)) {
        showToast('该示例附件已在列表中', 'info');
        break;
      }
      row.collectedAttachments.push({
        id: 'ATT-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
        fileName: tpl.fileName,
        fileType: tpl.fileType,
        sizeText: tpl.sizeText,
        pageCount: tpl.pageCount,
        pageRef: tpl.pageRef,
        uploadedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        uploader: state.ui.externalPortal?.submitterName || row.deptName
      });
      if (row.parseStatus === 'REJECTED') row.parseStatus = 'UNUPLOADED';
      recomputeDeptSheetCounts(state);
      showToast('已挂载附件《' + tpl.fileName + '》', 'success');
      render();
      break;
    }
    case 'ext-remove-att': {
      const sg = ensureSheetGenInitialized(state);
      const row = (sg.rows || []).find(r => r.id === target.dataset.row);
      if (!row || row.parseStatus === 'ADOPTED') break;
      row.collectedAttachments = (row.collectedAttachments || []).filter(a => a.id !== target.dataset.att);
      recomputeDeptSheetCounts(state);
      render();
      break;
    }
    case 'ext-submit-row': {
      const sg = ensureSheetGenInitialized(state);
      const row = (sg.rows || []).find(r => r.id === target.dataset.row);
      if (!row) break;
      if ((row.collectedAttachments || []).length === 0 && !row.externalNote && !row.externalManualValue && !row.externalNaConfirmed) {
        showToast('请先上传至少 1 份附件或填写说明后再提交', 'danger');
        break;
      }
      if (row.externalNaConfirmed && !(row.externalNaReason || '').trim()) {
        showToast('勾选不适用时请填写原因', 'danger');
        break;
      }
      const res = parseSheetRowAttachments(state, row.id);
      const ds = (sg.deptSheets || []).find(s => s.sheetKey === row.sheetKey);
      if (ds?.shareLink) {
        ds.shareLink.lastSubmitAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
        ds.shareLink.lastSubmitter = state.ui.externalPortal?.submitterName || ds.owner;
      }
      const aiMsg = res?.mode === 'MANUAL'
        ? '附件已回收，当前为无 AI 模式，已转交统筹人对照原件录入'
        : row.sheetType === 'QUANT'
          ? ('附件已回收并完成 AI 解析：提取标准值 ' + (res?.quantValue || '-') + ' ' + (res?.quantUnit || ''))
          : '附件已回收并完成 AI 解析：已生成结构化定性披露描述';
      showToast(aiMsg, 'success');
      render();
      break;
    }
    case 'ext-batch-sample-upload': {
      const sg = ensureSheetGenInitialized(state);
      const sk = target.dataset.sheetKey;
      const rows = (sg.rows || []).filter(r => r.sheetKey === sk && r.parseStatus !== 'ADOPTED');
      let added = 0;
      for (const row of rows.slice(0, 4)) {
        const samples = getSuggestedAttachmentsForRow(row);
        row.collectedAttachments = row.collectedAttachments || [];
        for (const tpl of samples) {
          if (!row.collectedAttachments.some(a => a.fileName === tpl.fileName)) {
            row.collectedAttachments.push({
              id: 'ATT-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
              fileName: tpl.fileName,
              fileType: tpl.fileType,
              sizeText: tpl.sizeText,
              pageCount: tpl.pageCount,
              pageRef: tpl.pageRef,
              uploadedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
              uploader: state.ui.externalPortal?.submitterName || row.deptName
            });
            added++;
          }
        }
      }
      recomputeDeptSheetCounts(state);
      showToast('已批量上传 ' + added + ' 份文件并自动归类至对应指标行', 'success');
      render();
      break;
    }
    case 'ext-submit-all': {
      const sg = ensureSheetGenInitialized(state);
      const sk = target.dataset.sheetKey;
      const rows = (sg.rows || []).filter(r => r.sheetKey === sk && r.parseStatus !== 'ADOPTED' && ((r.collectedAttachments || []).length > 0 || r.externalNote || r.externalManualValue || r.externalNaConfirmed));
      if (rows.length === 0) {
        showToast('请先为至少 1 项指标上传附件后再提交', 'danger');
        break;
      }
      const badNa = rows.find(r => r.externalNaConfirmed && !(r.externalNaReason || '').trim());
      if (badNa) {
        showToast('请为「' + badNa.name + '」填写不适用原因后再提交', 'danger');
        break;
      }
      for (const r of rows) parseSheetRowAttachments(state, r.id);
      const ds = (sg.deptSheets || []).find(s => s.sheetKey === sk);
      if (ds?.shareLink) {
        ds.shareLink.lastSubmitAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
        ds.shareLink.lastSubmitter = state.ui.externalPortal?.submitterName || ds.owner;
      }
      showToast('提交成功，已收到您提交的 ' + rows.length + ' 项资料', 'success');
      render();
      break;
    }
    case 'open-sg-parse-review': {
      state.ui.modal = { type: 'sg_parse_review', rowId: target.dataset.row, attIdx: 0 };
      render();
      break;
    }
    case 'sg-parse-switch-att': {
      if (state.ui.modal?.type === 'sg_parse_review') {
        state.ui.modal.attIdx = Number(target.dataset.idx) || 0;
        render();
      }
      break;
    }
    case 'sg-reparse-row': {
      parseSheetRowAttachments(state, target.dataset.row);
      showToast('已重新执行 AI 附件解析', 'success');
      render();
      break;
    }
    case 'sg-adopt-parse': {
      const sg = ensureSheetGenInitialized(state);
      const row = (sg.rows || []).find(r => r.id === target.dataset.row);
      if (!row) break;
      row.parsedResult = row.parsedResult || {};
      if (row.parsedResult.naConfirmed) {
        const reason = (document.getElementById('sg-pr-na-reason')?.value || '').trim();
        if (!reason) { showToast('请填写不适用说明', 'danger'); break; }
        row.parsedResult.naReason = reason;
      } else if (row.sheetType === 'QUANT') {
        const val = (document.getElementById('sg-pr-quant-val')?.value || '').trim();
        const unit = (document.getElementById('sg-pr-quant-unit')?.value || '').trim();
        if (!val || !Number.isFinite(Number(val.replace(/[,，\s]/g, '')))) {
          showToast('请输入有效的标准数值后再采纳', 'danger');
          break;
        }
        row.parsedResult.quantValue = val;
        row.parsedResult.quantUnit = unit || row.stdUnit || '';
      } else {
        const txt = (document.getElementById('sg-pr-qual-text')?.value || '').trim();
        if (!txt) { showToast('定性披露描述不能为空', 'danger'); break; }
        row.parsedResult.qualText = txt;
      }
      row.parseStatus = 'ADOPTED';
      row.returnRejectReason = '';
      recomputeDeptSheetCounts(state);
      state.ui.modal = null;
      showToast('已采纳「' + row.name + '」的解析结果，可随时同步至任务填报与数据管理', 'success');
      render();
      break;
    }
    case 'sg-reject-parse': {
      const sg = ensureSheetGenInitialized(state);
      const row = (sg.rows || []).find(r => r.id === target.dataset.row);
      if (!row) break;
      const reason = (document.getElementById('sg-pr-reject-reason')?.value || '').trim();
      if (!reason) { showToast('请填写退回补传说明', 'danger'); break; }
      row.parseStatus = 'REJECTED';
      row.returnRejectReason = reason;
      recomputeDeptSheetCounts(state);
      state.ui.modal = null;
      showToast('已退回部门补传，原收资链接将自动提示补传原因', 'info');
      render();
      break;
    }
    case 'sg-sync-adopted': {
      const sk = target.dataset.sheetKey;
      const keys = sk && sk !== '__ALL__' ? [sk] : null;
      const { syncedRows, archivedFiles } = syncAdoptedSheetRowsToDownstream(state, keys);
      if (syncedRows === 0) {
        showToast('暂无已采纳的解析结果可同步', 'info');
      } else {
        showToast('已同步 ' + syncedRows + ' 项采纳结果至任务填报与数据审核，并自动归档 ' + archivedFiles + ' 份原件底稿', 'success');
      }
      render();
      break;
    }
    case 'export-master-sheet': {
      const sg = ensureSheetGenInitialized(state);
      const fwLabel = state.batch.selectedFrameworks.map(c => FRAMEWORKS.find(f => f.code === c)?.name.split('（')[0] || c).join(' / ');
      const orgs = state.batch.orgs.filter(o => sg.config.selectedOrgIds.includes(o.id));
      const shortCo = (state.batch?.companyName || '企业').slice(0, 4);
      const year = state.batch?.reportYear || '2026';
      const masterDs = {
        id: 'DS-MASTER',
        sheetKey: '__ALL__',
        deptName: '全公司总表',
        owner: 'ESG统筹人',
        fileName: shortCo + '_' + year + 'ESG收资总表_' + (sg.version || 'V1.0') + '.xlsx'
      };
      const bytes = buildDeptWorkbookBytes({
        companyName: state.batch.companyName,
        reportYear: state.batch.reportYear,
        version: sg.version,
        modeLabel: sg.lastMode === 'AI_FUSED' ? '四源 AI 融合定制' : '标准规则生成',
        frameworksLabel: fwLabel,
        deptSheet: masterDs,
        rows: sg.rows || [],
        orgs
      });
      triggerBinaryDownload(bytes, masterDs.fileName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      showToast('已导出全公司收资总表《' + masterDs.fileName + '》', 'success');
      break;
    }
    case 'sg-toggle-diff': {
      const rid = target.dataset.row;
      const list = state.ui.expandedSheetDiffs || [];
      state.ui.expandedSheetDiffs = list.includes(rid) ? list.filter(x => x !== rid) : [...list, rid];
      render();
      break;
    }
    case 'sg-accept-row-ai': {
      const sg = ensureSheetGenInitialized(state);
      const row = sg.rows.find(r => r.id === target.dataset.row);
      if (row) {
        row.reviewStatus = 'CONFIRMED';
        recomputeDeptSheetCounts(state);
        showToast('已采纳「' + row.name + '」的 AI 融合定制引导', 'success');
        render();
      }
      break;
    }
    case 'sg-revert-row-ai': {
      const sg = ensureSheetGenInitialized(state);
      const row = sg.rows.find(r => r.id === target.dataset.row);
      if (row && row.baseGuidance) {
        row.guidance = row.baseGuidance;
        row.aiModified = false;
        row.aiTags = [];
        row.aiDiff = null;
        row.reviewStatus = 'CONFIRMED';
        row.sourceLabel = '映射主表（已还原标准口径）';
        recomputeDeptSheetCounts(state);
        showToast('已还原为标准底表口径', 'success');
        render();
      }
      break;
    }
    case 'sg-confirm-dept-ai': {
      const sg = ensureSheetGenInitialized(state);
      const sk = target.dataset.sheetKey;
      let cnt = 0;
      sg.rows.forEach(r => {
        if (r.sheetKey === sk && r.reviewStatus === 'PENDING_AI') {
          r.reviewStatus = 'CONFIRMED';
          cnt++;
        }
      });
      recomputeDeptSheetCounts(state);
      showToast('已一键确认本部门全部 ' + cnt + ' 项 AI 融合改写', 'success');
      render();
      break;
    }
    case 'open-sheet-row-edit':
      state.ui.modal = { type: 'sheet_row_edit', rowId: target.dataset.row };
      render();
      break;
    case 'save-sheet-row-edit': {
      const sg = ensureSheetGenInitialized(state);
      const row = sg.rows.find(r => r.id === target.dataset.row);
      if (!row) return;
      const newDeptId = document.getElementById('sre-dept')?.value || row.deptId;
      const newDept = state.batch.departments.find(d => d.id === newDeptId) || { id: newDeptId, name: row.deptName };
      const guidance = (document.getElementById('sre-guidance')?.value || '').trim();
      if (!guidance) { showToast('填报引导不能为空', 'danger'); return; }
      row.deptId = newDept.id;
      row.deptName = newDept.name;
      row.sheetKey = sg.config.splitStrategy === 'BY_DEPT_ORG' && row.orgId !== 'ORG-ALL'
        ? `${newDept.id}__${row.orgId}`
        : (sg.config.splitStrategy === 'BY_DEPT_ORG' ? `${newDept.id}__ORG-ALL` : newDept.id);
      row.priority = document.getElementById('sre-priority')?.value || row.priority;
      row.guidance = guidance;
      const evRaw = (document.getElementById('sre-evidences')?.value || '').trim();
      row.requiredEvidences = evRaw ? evRaw.split(/[；;]/).map(s => s.trim()).filter(Boolean) : [];
      row.sourceRefs = (document.getElementById('sre-refs')?.value || '').trim();
      if (row.sheetType === 'QUANT') {
        row.stdUnit = (document.getElementById('sre-unit')?.value || '').trim();
        const auRaw = (document.getElementById('sre-allowed-units')?.value || '').trim();
        row.allowedUnits = auRaw ? auRaw.split(/[,，/]/).map(s => s.trim()).filter(Boolean) : (row.stdUnit ? [row.stdUnit] : []);
        row.history2024 = (document.getElementById('sre-h2024')?.value || '-').trim();
        row.history2025 = (document.getElementById('sre-h2025')?.value || '-').trim();
      } else {
        row.naPrejudgment = !!document.getElementById('sre-na')?.checked;
      }
      const checkedOrgIds = [...document.querySelectorAll('#sre-orgs input[type="checkbox"]:checked')].map(el => el.value);
      row.orgScope = state.batch.orgs.filter(o => checkedOrgIds.includes(o.id));
      row.orgName = row.orgScope.length > 0 ? row.orgScope.map(o => o.name).join(' / ') : '全集团统筹';
      row.reviewStatus = 'CONFIRMED';
      recomputeDeptSheetCounts(state);
      if (state.ui.sheetGenSheetKey !== '__ALL__') {
        state.ui.sheetGenSheetKey = row.sheetKey;
      }
      state.ui.modal = null;
      showToast('已保存收资行精修配置', 'success');
      render();
      break;
    }
    case 'sg-delete-row': {
      const sg = ensureSheetGenInitialized(state);
      const rid = target.dataset.row;
      const row = sg.rows.find(r => r.id === rid);
      sg.rows = sg.rows.filter(r => r.id !== rid);
      recomputeDeptSheetCounts(state);
      if (state.ui.sheetGenSheetKey !== '__ALL__' && !sg.deptSheets.some(s => s.sheetKey === state.ui.sheetGenSheetKey)) {
        state.ui.sheetGenSheetKey = '__ALL__';
      }
      showToast('已从当前收资表移除「' + (row?.name || rid) + '」', 'success');
      render();
      break;
    }
    case 'open-sheet-row-add':
      state.ui.modal = { type: 'sheet_row_add', sheetKey: target.dataset.sheetKey, sheetType: state.ui.sheetGenPreviewTab || 'QUANT' };
      render();
      break;
    case 'open-sg-dept-modal':
      state.ui.modal = { type: 'sg_dept_modal', mode: target.dataset.mode || 'add', sheetKey: target.dataset.sheetKey || '' };
      render();
      break;
    case 'open-sg-dept-delete':
      state.ui.modal = { type: 'sg_dept_delete', sheetKey: target.dataset.sheetKey || '' };
      render();
      break;
    case 'confirm-save-sg-dept': {
      const sg = ensureSheetGenInitialized(state);
      const mode = target.dataset.mode || 'add';
      const deptName = (document.getElementById('sg-dept-name')?.value || '').trim();
      const owner = (document.getElementById('sg-dept-owner')?.value || '').trim() || '待指定';
      if (!deptName) {
        showToast('请输入部门名称', 'danger');
        return;
      }
      const shortCo = (state.batch?.companyName || '企业').slice(0, 4);
      const year = state.batch?.reportYear || '2026';
      const ver = sg.version || 'V1.0';
      if (mode === 'edit') {
        const sk = target.dataset.sheetKey;
        const ds = (sg.deptSheets || []).find(s => s.sheetKey === sk);
        if (!ds) return;
        if ((sg.deptSheets || []).some(s => s.sheetKey !== sk && s.deptName === deptName)) {
          showToast('部门名称已存在', 'danger');
          return;
        }
        ds.deptName = deptName;
        ds.rawDeptName = deptName;
        ds.owner = owner;
        ds.fileName = shortCo + '_' + year + 'ESG收资表_' + deptName + '_' + ver + '.xlsx';
        for (const r of (sg.rows || [])) {
          if (r.sheetKey === sk) r.deptName = deptName;
        }
        const batchDept = (state.batch?.departments || []).find(d => d.id === ds.deptId);
        if (batchDept) { batchDept.name = deptName; batchDept.owner = owner; }
        state.ui.modal = null;
        showToast('已更新部门「' + deptName + '」', 'success');
        render();
        break;
      }
      if ((sg.deptSheets || []).some(s => s.deptName === deptName)) {
        showToast('部门名称已存在', 'danger');
        return;
      }
      const newDeptId = 'DEPT-CUS-' + Date.now().toString(36).toUpperCase();
      const newSheetKey = newDeptId + '__ORG-ALL';
      state.batch.departments = state.batch.departments || [];
      state.batch.departments.push({ id: newDeptId, name: deptName, owner });
      sg.config.selectedDeptIds = [...new Set([...(sg.config.selectedDeptIds || []), newDeptId])];
      sg.deptSheets = sg.deptSheets || [];
      sg.deptSheets.push({
        id: 'DS-' + newSheetKey,
        sheetKey: newSheetKey,
        deptId: newDeptId,
        deptName,
        rawDeptName: deptName,
        orgId: 'ORG-ALL',
        orgName: '全集团统筹',
        owner,
        fileName: shortCo + '_' + year + 'ESG收资表_' + deptName + '_' + ver + '.xlsx',
        quantCount: 0,
        qualCount: 0,
        aiFusedCount: 0,
        highlightCount: 0,
        pendingAiCount: 0,
        p0Count: 0,
        exportStatus: 'NOT_EXPORTED',
        lastExportAt: '',
        syncedToTask: false,
        returnStatus: 'WAITING'
      });
      state.ui.sheetGenSheetKey = newSheetKey;
      state.ui.sheetGenDeptId = newDeptId;
      state.ui.modal = null;
      showToast('已新增部门「' + deptName + '」', 'success');
      render();
      break;
    }
    case 'confirm-delete-sg-dept': {
      const sg = ensureSheetGenInitialized(state);
      const sk = target.dataset.sheetKey;
      const targetDs = (sg.deptSheets || []).find(s => s.sheetKey === sk);
      if (!targetDs) return;
      if ((sg.deptSheets || []).length <= 1) {
        showToast('至少需保留 1 个部门', 'danger');
        return;
      }
      sg.deptSheets = sg.deptSheets.filter(s => s.sheetKey !== sk);
      sg.rows = (sg.rows || []).filter(r => r.sheetKey !== sk);
      if (state.ui.sheetGenSheetKey === sk) {
        state.ui.sheetGenSheetKey = sg.deptSheets[0]?.sheetKey || null;
        state.ui.sheetGenDeptId = sg.deptSheets[0]?.deptId || null;
      }
      state.ui.modal = null;
      showToast('已删除部门「' + targetDs.deptName + '」', 'success');
      render();
      break;
    }
    case 'confirm-sheet-row-add-dict': {
      const sg = ensureSheetGenInitialized(state);
      const sk = target.dataset.sheetKey;
      const ds = sg.deptSheets.find(s => s.sheetKey === sk);
      const code = document.getElementById('sra-dict-code')?.value;
      const dp = MASTER_DATAPOINTS.find(d => d.dpCode === code);
      if (!ds || !dp) return;
      sg.rows.push({
        id: 'SGR-ADD-' + Date.now(),
        sheetKey: ds.sheetKey,
        dpCode: dp.dpCode,
        name: dp.name,
        pillar: dp.pillar || 'E',
        level2Id: dp.level2Id || 'E1',
        sheetType: dp.sheetType || 'QUANT',
        deptId: ds.deptId,
        deptName: ds.rawDeptName || ds.deptName,
        orgId: ds.orgId || 'ORG-ALL',
        orgName: ds.orgName || '全集团统筹',
        orgScope: state.batch.orgs.filter(o => sg.config.selectedOrgIds.includes(o.id)),
        stdUnit: dp.stdUnit || '',
        allowedUnits: dp.allowedUnits || (dp.stdUnit ? [dp.stdUnit] : []),
        aggRule: dp.aggRule || 'SUM',
        history2024: '-',
        history2025: '-',
        baseGuidance: dp.plainGuidance || '',
        guidance: dp.plainGuidance || `请按口径填报「${dp.name}」。`,
        aiModified: false,
        aiTags: [],
        aiDiff: null,
        naPrejudgment: false,
        requiredEvidences: dp.requiredEvidences || ['原始佐证文件'],
        sourceLabel: '人工补录标准指标',
        sourceRefs: (dp.clauses || []).slice(0, 2).join(' / ') || '513标准底表',
        priority: 'P1',
        clauses: dp.clauses || [],
        isCustomHighlight: false,
        reviewStatus: 'CONFIRMED'
      });
      recomputeDeptSheetCounts(state);
      state.ui.sheetGenPreviewTab = dp.sheetType || 'QUANT';
      state.ui.modal = null;
      showToast('已将「' + dp.name + '」加入「' + ds.deptName + '」收资表', 'success');
      render();
      break;
    }
    case 'confirm-sheet-row-add-custom': {
      const sg = ensureSheetGenInitialized(state);
      const sk = target.dataset.sheetKey;
      const ds = sg.deptSheets.find(s => s.sheetKey === sk);
      const dpCode = (document.getElementById('sra-code')?.value || '').trim();
      const sheetType = document.getElementById('sra-sheet')?.value || 'QUANT';
      const name = (document.getElementById('sra-name')?.value || '').trim();
      const stdUnit = (document.getElementById('sra-unit')?.value || '').trim();
      const allowedUnitsRaw = (document.getElementById('sra-allowed-units')?.value || '').trim();
      const allowedUnits = sheetType === 'QUANT'
        ? (allowedUnitsRaw ? allowedUnitsRaw.split(/[,，/]/).map(s => s.trim()).filter(Boolean) : (stdUnit ? [stdUnit] : []))
        : [];
      const checkedOrgIds = [...document.querySelectorAll('#sra-orgs input[type="checkbox"]:checked')].map(el => el.value);
      const orgScope = sheetType === 'QUANT'
        ? (state.batch?.orgs || []).filter(o => checkedOrgIds.includes(o.id))
        : [];
      const history2024 = (document.getElementById('sra-h2024')?.value || '').trim() || '-';
      const history2025 = (document.getElementById('sra-h2025')?.value || '').trim() || '-';
      const priority = document.getElementById('sra-prio')?.value || 'HIGHLIGHT';
      const guidance = (document.getElementById('sra-guidance')?.value || '').trim();
      const ev = (document.getElementById('sra-ev')?.value || '').trim();
      const sourceRefs = (document.getElementById('sra-refs')?.value || '').trim() || '项目专项增补';
      if (!ds || !dpCode || !name || !guidance) {
        showToast('请完整填写编码、名称与采集引导', 'danger');
        return;
      }
      sg.rows.push({
        id: 'SGR-CUST-' + Date.now(),
        sheetKey: ds.sheetKey,
        dpCode,
        name,
        pillar: dpCode.includes('-S-') ? 'S' : dpCode.includes('-G-') ? 'G' : 'E',
        level2Id: 'E1',
        sheetType,
        deptId: ds.deptId,
        deptName: ds.rawDeptName || ds.deptName,
        orgId: ds.orgId || 'ORG-ALL',
        orgName: '全集团统筹',
        orgScope,
        stdUnit: sheetType === 'QUANT' ? stdUnit : '',
        allowedUnits,
        aggRule: sheetType === 'QUANT' ? 'SUM' : 'CONCAT',
        history2024: sheetType === 'QUANT' ? history2024 : '-',
        history2025: sheetType === 'QUANT' ? history2025 : '-',
        baseGuidance: '（人工新增企业定制采集项）',
        guidance,
        aiModified: false,
        aiTags: [],
        aiDiff: null,
        naPrejudgment: false,
        requiredEvidences: ev ? ev.split(/[；;]/).map(s => s.trim()).filter(Boolean) : ['专项佐证材料'],
        sourceLabel: '人工新增企业定制项',
        sourceRefs,
        priority,
        clauses: ['企业特色亮点'],
        isCustomHighlight: true,
        reviewStatus: 'CONFIRMED'
      });
      recomputeDeptSheetCounts(state);
      state.ui.sheetGenPreviewTab = sheetType;
      state.ui.modal = null;
      showToast('已新增定制采集行「' + name + '」', 'success');
      render();
      break;
    }
    case 'open-sheet-qa':
      state.ui.modal = { type: 'sheet_qa_drawer' };
      render();
      break;
    case 'open-sheet-versions':
      state.ui.modal = { type: 'sheet_versions' };
      render();
      break;
    case 'ask-sheet-qa-quick': {
      const q = target.dataset.q || '';
      const ans = answerSheetQa(state, state.ui.sheetGenSheetKey, q);
      state.ui.sheetQaMessages = [...(state.ui.sheetQaMessages || []), { role: 'user', text: q }, { role: 'bot', text: ans }];
      render();
      break;
    }
    case 'send-sheet-qa': {
      const inp = document.getElementById('sheet-qa-input');
      const q = (inp?.value || '').trim();
      if (!q) return;
      const ans = answerSheetQa(state, state.ui.sheetGenSheetKey, q);
      state.ui.sheetQaMessages = [...(state.ui.sheetQaMessages || []), { role: 'user', text: q }, { role: 'bot', text: ans }];
      render();
      break;
    }
    case 'export-single-sheet': {
      const sg = ensureSheetGenInitialized(state);
      const ds = sg.deptSheets.find(x => x.id === target.dataset.ds);
      if (ds) {
        const rows = sg.rows.filter(r => r.sheetKey === ds.sheetKey);
        const fwLabel = state.batch.selectedFrameworks.map(c => FRAMEWORKS.find(f => f.code === c)?.name.split('（')[0] || c).join(' / ');
        const orgs = state.batch.orgs.filter(o => sg.config.selectedOrgIds.includes(o.id));
        const bytes = buildDeptWorkbookBytes({
          companyName: state.batch.companyName,
          reportYear: state.batch.reportYear,
          version: sg.version,
          modeLabel: sg.lastMode === 'AI_FUSED' ? '四源 AI 融合定制' : 'L1 标准规则生成',
          frameworksLabel: fwLabel,
          deptSheet: ds,
          rows,
          orgs
        });
        triggerBinaryDownload(bytes, ds.fileName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        ds.exportStatus = 'EXPORTED';
        ds.lastExportAt = new Date().toTimeString().slice(0, 5);
        showToast('已生成并下载真实三页签工作簿《' + ds.fileName + '》', 'success');
        render();
      }
      break;
    }
    case 'export-all-sheets-zip': {
      const sg = ensureSheetGenInitialized(state);
      const fwLabel = state.batch.selectedFrameworks.map(c => FRAMEWORKS.find(f => f.code === c)?.name.split('（')[0] || c).join(' / ');
      const orgs = state.batch.orgs.filter(o => sg.config.selectedOrgIds.includes(o.id));
      const zipEntries = sg.deptSheets.map(ds => {
        const rows = sg.rows.filter(r => r.sheetKey === ds.sheetKey);
        const wbBytes = buildDeptWorkbookBytes({
          companyName: state.batch.companyName,
          reportYear: state.batch.reportYear,
          version: sg.version,
          modeLabel: sg.lastMode === 'AI_FUSED' ? '四源 AI 融合定制' : 'L1 标准规则生成',
          frameworksLabel: fwLabel,
          deptSheet: ds,
          rows,
          orgs
        });
        ds.exportStatus = 'EXPORTED';
        return { name: ds.fileName, data: wbBytes };
      });
      const zipName = `${state.batch.companyName.slice(0, 4)}_${state.batch.reportYear}ESG分部门收资表全集_${sg.version}.zip`;
      const zipBytes = buildZipBytes(zipEntries);
      triggerBinaryDownload(zipBytes, zipName, 'application/zip');
      showToast('已打包下载真实 ZIP《' + zipName + '》（内含 ' + zipEntries.length + ' 份 .xlsx）', 'success');
      render();
      break;
    }
    case 'sync-single-sheet-task': {
      const sg = ensureSheetGenInitialized(state);
      const ds = sg.deptSheets.find(x => x.id === target.dataset.ds);
      if (ds) {
        const curPlan = (state.sheetPlans || []).find(p => p.id === state.activeSheetPlanId);
        if (curPlan?.systemId && curPlan.systemId !== state.activeSystemId) {
          saveActiveSystemSnapshot(state);
          const targetSys = (state.indicatorSystems || []).find(s => s.id === curPlan.systemId);
          if (targetSys) {
            state.activeSystemId = targetSys.id;
            applySystemDataToState(state, targetSys);
          }
        }
        const out = syncSheetGenToPathTwo(state, [ds.sheetKey]);
        saveActiveSystemSnapshot(state);
        expandAllTreeNodes(state);
        showToast(`已将「${ds.deptName}」同步至所关联指标体系在线任务（新增 ${out.newEntries} 条 / 更新 ${out.updatedEntries} 条）`, 'success');
        render();
      }
      break;
    }
    case 'sync-all-sheets-to-tasks': {
      const curPlan = (state.sheetPlans || []).find(p => p.id === state.activeSheetPlanId);
      if (curPlan?.systemId && curPlan.systemId !== state.activeSystemId) {
        saveActiveSystemSnapshot(state);
        const targetSys = (state.indicatorSystems || []).find(s => s.id === curPlan.systemId);
        if (targetSys) {
          state.activeSystemId = targetSys.id;
          applySystemDataToState(state, targetSys);
        }
      }
      const out = syncSheetGenToPathTwo(state, null);
      saveActiveSystemSnapshot(state);
      expandAllTreeNodes(state);
      state.ui.activeMenu = 'tasks';
      state.ui.taskSubPage = 'list';
      showToast(`已将全部 ${out.syncedSheets} 份收资表同步至所关联指标体系在线任务（新增 ${out.newEntries} 条 / 更新 ${out.updatedEntries} 条）`, 'success');
      render();
      break;
    }
    case 'toggle-group': {
      const grp = target.dataset.group;
      if (state.ui.expandedGroups.includes(grp)) {
        state.ui.expandedGroups = state.ui.expandedGroups.filter(g => g !== grp);
      } else {
        state.ui.expandedGroups.push(grp);
      }
      render();
      break;
    }
    case 'toggle-topic': {
      const tid = target.dataset.topic;
      if (state.ui.expandedTopics.includes(tid)) {
        state.ui.expandedTopics = state.ui.expandedTopics.filter(t => t !== tid);
      } else {
        state.ui.expandedTopics.push(tid);
      }
      render();
      break;
    }
    case 'toggle-l3': {
      const id = target.dataset.l3;
      state.ui.expandedL3 = state.ui.expandedL3 || [];
      if (state.ui.expandedL3.includes(id)) {
        state.ui.expandedL3 = state.ui.expandedL3.filter(x => x !== id);
      } else {
        state.ui.expandedL3.push(id);
      }
      render();
      break;
    }
    case 'toggle-l4': {
      const id = target.dataset.l4;
      state.ui.expandedL4 = state.ui.expandedL4 || [];
      if (state.ui.expandedL4.includes(id)) {
        state.ui.expandedL4 = state.ui.expandedL4.filter(x => x !== id);
      } else {
        state.ui.expandedL4.push(id);
      }
      render();
      break;
    }
    case 'toggle-expand-all-tree': {
      const ids = getAllLevelIdsFromEntries(state);
      const presentPillars = new Set(getLeafEntries(state.entries).map(e => (getMasterDp(e.dpCode).pillar || 'E')));
      const presentGrps = ['M1', 'M2', 'M3'].filter((g, i) => presentPillars.has(['E', 'S', 'G'][i]));
      const isAllExp = presentGrps.every(g => state.ui.expandedGroups.includes(g)) &&
        ids.l2.every(t => state.ui.expandedTopics.includes(t)) &&
        ids.l3.every(t => (state.ui.expandedL3 || []).includes(t)) &&
        ids.l4.every(t => (state.ui.expandedL4 || []).includes(t));
      if (isAllExp) {
        state.ui.expandedGroups = [];
        state.ui.expandedTopics = [];
        state.ui.expandedL3 = [];
        state.ui.expandedL4 = [];
      } else {
        expandAllTreeNodes(state);
      }
      render();
      break;
    }
    case 'toggle-indicator-disclose': {
      const dpCode = target.dataset.dp;
      const cur = state.indicatorOverrides[dpCode]?.disclose ?? getMasterDp(dpCode).disclose ?? true;
      state.indicatorOverrides[dpCode] = { ...(state.indicatorOverrides[dpCode] || {}), disclose: !cur };
      showToast(!cur ? '已启用该指标披露' : '已设为暂不披露', 'success');
      render();
      break;
    }
    case 'open-indicator-edit':
      state.ui.modal = { type: 'indicator_edit', dpCode: target.dataset.dp };
      render();
      break;
    case 'open-catalog-indicator-detail':
      state.ui.modal = { type: 'catalog_indicator_detail', dpCode: target.dataset.dp };
      render();
      break;
    case 'catalog-detail-toggle-pick': {
      const code = target.dataset.dp;
      const cur = state.ui.addPickerSelected || [];
      state.ui.addPickerSelected = cur.includes(code)
        ? cur.filter(x => x !== code)
        : [...cur, code];
      render();
      break;
    }
    case 'jump-dispatch-from-indicator':
      state.ui.activeMenu = 'dispatch';
      state.ui.modal = { type: 'dispatch_editor', dpCode: target.dataset.dp };
      render();
      break;
    case 'save-indicator-edit': {
      const dpCode = target.dataset.dp;
      const form = readBossIndicatorForm('boss-ind');
      const err = validateBossIndicatorForm(form, true);
      if (err) { showToast(err, 'danger'); return; }
      const refL2 = MASTER_DATAPOINTS.find(d => d.level2Id === form.topicId);
      const dimMeta = BOSS_INDICATOR_ENUMS.esgDimensions.find(x => x.value === form.esgDimension);
      const pillar = dimMeta?.pillar === 'O' ? (refL2?.pillar || 'G') : (dimMeta?.pillar || refL2?.pillar || 'E');
      const tm = refL2 ? { name: refL2.level2, pillar } : { name: form.topicId, pillar };
      const sheetType = form.indicatorNature === 2 ? 'QUAL' : 'QUANT';
      const baseDp = getMasterDp(dpCode);
      state.indicatorOverrides[dpCode] = {
        name: form.name,
        showName: form.showName,
        esgDimension: form.esgDimension,
        level2Id: form.topicId,
        level2: tm.name,
        topicId: form.topicId,
        topicName: tm.name,
        pillar: tm.pillar,
        level3: form.level3 || baseDp.level3,
        subGroup: form.level3 || baseDp.subGroup,
        level4: form.level4 || baseDp.level4,
        indicatorNature: form.indicatorNature,
        indicatorCategory: form.indicatorCategory,
        metricType: form.indicatorCategory || (sheetType === 'QUANT' ? '数据绩效' : '管理方法'),
        disclosureRequirement: form.disclosureRequirement,
        industryCode: form.industryCode,
        industryCodes: form.industryCode === 'ALL' ? ['GENERAL'] : [form.industryCode],
        orderNum: form.orderNum,
        standardCodes: form.standardCodes,
        ratingCodes: form.ratingCodes,
        indicatorType: form.indicatorType,
        unitType: form.unitType,
        sheetType,
        valueType: form.indicatorType === 2 ? 'NUMBER' : (form.indicatorType === 0 ? 'BOOLEAN' : 'TEXT'),
        stdUnit: form.stdUnit,
        allowedUnits: form.stdUnit ? [form.stdUnit] : [],
        fillWay: form.fillWay,
        yearSummary: form.yearSummary,
        subCompanySummary: form.subCompanySummary,
        formula: form.formula,
        allowEnterpriseOverride: form.allowEnterpriseOverride,
        disclose: form.disclose,
        clauses: form.clauses,
        plainGuidance: form.plainGuidance,
        descriptionEn: form.descriptionEn,
        requiredEvidences: form.requiredEvidences
      };
      if (form.aggRule === baseDp.aggRule) delete state.aggRuleOverrides[dpCode];
      else state.aggRuleOverrides[dpCode] = form.aggRule;
      state.entries.forEach(e => {
        if (e.dpCode === dpCode) {
          e.sheetType = sheetType;
          if (form.plainGuidance) e.guidance = form.plainGuidance;
          if (sheetType === 'QUANT' && form.stdUnit) e.stdUnit = form.stdUnit;
        }
      });
      expandAllTreeNodes(state);
      syncDelegatedParents(state.entries, state);
      state.ui.modal = null;
      showToast('已保存指标「' + form.name + '」属性修改', 'success');
      render();
      break;
    }
    case 'reset-indicator-edit': {
      const dpCode = target.dataset.dp;
      delete state.indicatorOverrides[dpCode];
      delete state.aggRuleOverrides[dpCode];
      state.ui.modal = null;
      showToast('已恢复该指标字典默认属性', 'success');
      render();
      break;
    }
    case 'retry-normal':
    case 'restore-normal':
      state.ui.viewState = 'normal';
      showToast('已恢复最新业务状态', 'success');
      render();
      break;
    case 'init-generate-batch': {
      const prevAi = state.ui.aiEnabled;
      state = initState(state.scale, false);
      state.ui.aiEnabled = prevAi;
      state.ui.activeMenu = 'indicators';
      showToast('已按静态标准字典生成 ESG 指标体系', 'success');
      render();
      break;
    }
    case 'init-generate-with-ai':
      state.ui.viewState = 'normal';
      state.ui.activeMenu = 'dispatch';
      state.ui.modal = { type: 'ai_suggestions' };
      showToast('已生成指标并载入 AI 访谈融合建议', 'success');
      render();
      break;
    case 'config-sheet':
      state.ui.configFilter.sheet = target.dataset.val;
      render();
      break;
    case 'reset-config-filter':
      state.ui.configFilter = { sheet: 'ALL', pillar: 'ALL', topic: 'ALL', disclose: 'ALL', metricTypes: [], standards: [], keyword: '' };
      state.ui.openColFilter = null;
      render();
      break;
    case 'open-dispatch-editor':
      state.ui.modal = { type: 'dispatch_editor', dpCode: target.dataset.dp };
      render();
      break;
    case 'open-indicator-catalog':
    case 'open-add-dispatch':
      state.ui.activeMenu = 'indicators';
      state.ui.indicatorSubPage = 'catalog';
      state.ui.addPickerFilter = {
        dimension: 'standard',
        nodeKey: 'ALL',
        standard: 'ALL',
        rating: 'ALL',
        industry: 'ALL',
        sheet: 'ALL',
        onlyUnadded: false,
        keyword: ''
      };
      state.ui.addPickerSelected = [];
      state.ui.modal = null;
      render();
      break;
    case 'close-indicator-catalog':
      state.ui.indicatorSubPage = 'list';
      state.ui.modal = null;
      render();
      break;
    case 'open-custom-metric-drawer':
      state.ui.modal = { type: 'custom_metric' };
      render();
      break;
    case 'open-selected-basket':
      state.ui.modal = { type: 'selected_basket' };
      render();
      break;
    case 'picker-toggle-nav-group': {
      const dim = target.dataset.dim;
      state.ui.catalogOpenGroups = state.ui.catalogOpenGroups || ['standard', 'rating', 'industry'];
      if (state.ui.catalogOpenGroups.includes(dim)) {
        state.ui.catalogOpenGroups = state.ui.catalogOpenGroups.filter(x => x !== dim);
      } else {
        state.ui.catalogOpenGroups.push(dim);
      }
      render();
      break;
    }
    case 'picker-select-node': {
      const dim = target.dataset.dim || 'standard';
      const key = target.dataset.key || 'ALL';
      const pf = state.ui.addPickerFilter;
      if (key === 'ALL') {
        pf.selectedStandards = [];
        pf.selectedRatings = [];
        pf.selectedIndustries = [];
      } else {
        const field = dim === 'rating' ? 'selectedRatings' : dim === 'industry' ? 'selectedIndustries' : 'selectedStandards';
        const arr = pf[field] || [];
        pf[field] = arr.includes(key) ? arr.filter(x => x !== key) : [...arr, key];
      }
      render();
      break;
    }
    case 'picker-set-match-mode': {
      state.ui.addPickerFilter.matchMode = target.dataset.val === 'AND' ? 'AND' : 'OR';
      render();
      break;
    }
    case 'picker-toggle-tree': {
      const node = target.dataset.node;
      const list = state.ui.catalogCollapsedNodes || [];
      state.ui.catalogCollapsedNodes = list.includes(node) ? list.filter(x => x !== node) : [...list, node];
      render();
      break;
    }
    case 'picker-toggle-expand-all': {
      const nodes = (target.dataset.nodes || '').split(',').filter(Boolean);
      const cur = state.ui.catalogCollapsedNodes || [];
      state.ui.catalogCollapsedNodes = cur.length === 0 ? nodes : [];
      render();
      break;
    }
    case 'picker-reset-filter':
      state.ui.addPickerFilter = {
        selectedStandards: [],
        selectedRatings: [],
        selectedIndustries: [],
        matchMode: 'OR',
        pillar: 'ALL',
        topic: 'ALL',
        sheet: 'ALL',
        metricTypes: [],
        onlyUnadded: false,
        keyword: ''
      };
      state.ui.openCatColFilter = null;
      render();
      break;
    case 'insert-custom-formula-token': {
      const dpCode = target.dataset.dp;
      const tok = target.dataset.token || '';
      state.customAggFormulas = state.customAggFormulas || {};
      const ctx = buildTaskVarContext(state, dpCode, null);
      const cur = state.customAggFormulas[dpCode] ?? getDefaultCustomFormula(ctx.items);
      const sep = cur && !cur.endsWith(' ') && !cur.endsWith('(') && tok !== ')' ? ' ' : '';
      state.customAggFormulas[dpCode] = (cur + sep + tok).trim();
      render();
      const inp = document.getElementById('custom-agg-formula-input');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      break;
    }
    case 'apply-custom-agg-formula': {
      const dpCode = target.dataset.dp;
      const inp = document.getElementById('custom-agg-formula-input');
      const expr = (inp?.value || '').trim();
      const ctx = buildTaskVarContext(state, dpCode, null);
      const res = evaluateCustomFormula(expr, ctx.varMap);
      if (!res.ok) {
        showToast('公式错误：' + res.error, 'danger');
        return;
      }
      state.customAggFormulas = state.customAggFormulas || {};
      state.customAggFormulas[dpCode] = expr;
      state.aggRuleOverrides[dpCode] = 'CUSTOM';
      syncDelegatedParents(state.entries, state);
      showToast('已应用自定义汇总公式，实时合并值 = ' + res.value, 'success');
      render();
      break;
    }
    case 'picker-clear-selected':
      state.ui.addPickerSelected = [];
      if (state.ui.modal?.type === 'selected_basket') state.ui.modal = null;
      render();
      break;
    case 'picker-remove-one':
      state.ui.addPickerSelected = (state.ui.addPickerSelected || []).filter(c => c !== target.dataset.dp);
      render();
      break;
    case 'picker-select-all-filtered': {
      const existing = new Set([...(state.companyIndicators || []), ...(state.entries || []).map(e => e.dpCode)]);
      const matched = getFilteredCatalogDps(state).filter(d => !existing.has(d.dpCode)).map(d => d.dpCode);
      state.ui.addPickerSelected = [...new Set([...state.ui.addPickerSelected, ...matched])];
      showToast('已全选当前列表 ' + matched.length + ' 项可选指标', 'success');
      render();
      break;
    }
    case 'ai-generate-indicators': {
      const curSys = (state.indicatorSystems || []).find(s => s.id === state.activeSystemId);
      const researchProjectId = curSys?.researchProjectId || '';
      const materialityAnalysisId = curSys?.materialityAnalysisId || '';
      const resProj = researchProjectId ? UPSTREAM_RESEARCH_PROJECTS.find(p => p.id === researchProjectId) : null;
      const matAna = materialityAnalysisId ? UPSTREAM_MATERIALITY_ANALYSES.find(m => m.id === materialityAnalysisId) : null;
      const draft = {
        researchProjectId,
        materialityAnalysisId,
        standards: resProj ? [...resProj.standards] : [],
        ratings: resProj ? [...resProj.ratings] : [],
        industry: resProj?.industry || 'ALL',
        topics: matAna ? [...matAna.topics] : [],
        mode: 'CORE'
      };
      state.ui.modal = { type: 'ai_gen_indicators', draft };
      render();
      break;
    }
    case 'confirm-ai-gen-indicators': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      const draft = state.ui.modal.draft;
      const codes = previewAiGenIndicatorCodes(draft);
      if (codes.length === 0) {
        showToast('请至少选择 1 项合规要求或评级体系', 'warn');
        return;
      }
      const curSys = (state.indicatorSystems || []).find(s => s.id === state.activeSystemId);
      if (curSys) {
        curSys.researchProjectId = draft.researchProjectId || '';
        curSys.materialityAnalysisId = draft.materialityAnalysisId || '';
        state.upstreamReady = !!(curSys.researchProjectId || curSys.materialityAnalysisId);
      }
      const existing = new Set(state.companyIndicators || []);
      let added = 0;
      for (const c of codes) {
        if (!existing.has(c)) {
          state.companyIndicators.push(c);
          existing.add(c);
          added++;
        }
      }
      state.batch.selectedFrameworks = [...(draft.standards || []), ...(draft.ratings || [])];
      const sg = ensureSheetGenInitialized(state);
      if (draft.topics?.length > 0) {
        sg.config.materialityTopics.forEach(t => { t.enabled = draft.topics.includes(t.id); });
      }
      state.ui.modal = null;
      expandAllTreeNodes(state);
      showToast(`AI 已基于所选标准生成企业指标体系（共 ${state.companyIndicators.length} 项，本次新增 ${added} 项）`, 'success');
      render();
      break;
    }
    case 'load-standard-indicators': {
      const full = createPresetState(state.scale);
      state.companyIndicators = full.companyIndicators;
      state.dispatchPlans = full.dispatchPlans;
      state.packages = full.packages;
      state.entries = full.entries;
      state.sheetGen = null;
      ensureSheetGenInitialized(state);
      runSheetGenerationEngine(state);
      state.batch.status = 'DRAFT';
      syncDelegatedParents(state.entries, state);
      state.ui.selectedPackageId = state.packages[0]?.id || null;
      state.ui.activeEntryId = state.entries[0]?.id || null;
      state.ui.sheetGenSheetKey = state.sheetGen.deptSheets[0]?.sheetKey || null;
      state.ui.sheetGenDeptId = state.sheetGen.deptSheets[0]?.deptId || null;
      expandAllTreeNodes(state);
      showToast('已按标准主字典导入 ESG 指标体系', 'success');
      render();
      break;
    }
    case 'ai-generate-sheets-init':
    case 'load-standard-sheets-init': {
      ensureSheetGenInitialized(state);
      const { res } = runSheetGenerationEngine(state);
      state.ui.sheetGenStep = 'review';
      state.ui.sheetGenSheetKey = res.deptSheets[0]?.sheetKey || null;
      state.ui.sheetGenDeptId = res.deptSheets[0]?.deptId || null;
      showToast(action === 'ai-generate-sheets-init' ? 'AI 已生成全部 ' + res.deptSheets.length + ' 份分部门双 Sheet 收资表' : '已按标准字典生成全部双 Sheet 收资表', 'success');
      render();
      break;
    }
    case 'load-demo-dataset': {
      const prevMenu = state.ui.activeMenu;
      const prevAi = state.ui.aiEnabled;
      state = initState(state.scale, false);
      state.ui.activeMenu = prevMenu;
      state.ui.aiEnabled = prevAi;
      showToast('已加载完整演示数据', 'success');
      render();
      break;
    }
    case 'reset-blank-dataset': {
      const prevMenu = state.ui.activeMenu;
      const prevAi = state.ui.aiEnabled;
      state = initState(state.scale, true);
      state.ui.activeMenu = prevMenu;
      state.ui.aiEnabled = prevAi;
      showToast('已重置为初始空状态', 'default');
      render();
      break;
    }
    case 'open-framework-modal':
      state.ui.modal = { type: 'frameworks' };
      render();
      break;
    case 'open-ai-suggestions':
      if (state.ui.viewState === 'error_ai') {
        showToast('AI 服务超时，请直接手工编辑拆单', 'warn');
        return;
      }
      state.ui.modal = { type: 'ai_suggestions' };
      render();
      break;
    case 'confirm-add-dispatch-row': {
      const dpCode = target.dataset.dp;
      const deptId = document.getElementById('disp-dept').value;
      const orgId = document.getElementById('disp-org').value;
      const sliceLabel = (document.getElementById('disp-slice').value || '').trim();
      if (!sliceLabel) { showToast('请填写分拆边界说明', 'danger'); return; }
      const sliceKey = sliceLabel.replace(/\s+/g, '_').toUpperCase();
      state.dispatchPlans = state.dispatchPlans || {};
      const list = state.dispatchPlans[dpCode] || [];
      const dup = list.some(r => r.deptId === deptId && r.orgId === orgId && r.sliceKey === sliceKey);
      if (dup) { showToast('防重拦截：该（主体 × 部门 × 切片）坐标已存在', 'danger'); return; }
      const dept = state.batch.departments.find(d => d.id === deptId);
      const org = state.batch.orgs.find(o => o.id === orgId) || { id: 'ORG-ALL', name: '全集团统筹' };
      list.push({
        id: 'PLAN-' + Date.now(),
        deptId: dept.id,
        deptName: dept.name,
        orgId: org.id,
        orgName: org.name,
        sliceKey,
        sliceLabel,
        aggWeight: 1
      });
      state.dispatchPlans[dpCode] = list;
      showToast('已追加分派坐标行至「' + dept.name + '」（待预览下发）', 'success');
      render();
      break;
    }
    case 'reset-agg-rule': {
      const dpCode = target.dataset.dp;
      delete state.aggRuleOverrides[dpCode];
      delete state.manualAggValues[dpCode];
      syncDelegatedParents(state.entries, state);
      showToast('已恢复字典默认汇总规则', 'success');
      render();
      break;
    }
    case 'remove-dispatch-plan': {
      const dpCode = target.dataset.dp;
      const planId = target.dataset.plan;
      const list = state.dispatchPlans?.[dpCode] || [];
      const hit = list.find(x => x.id === planId);
      if (hit) {
        const matchedEntry = state.entries.find(e => e.dpCode === dpCode && e.deptId === hit.deptId && e.orgId === hit.orgId && e.sliceKey === hit.sliceKey);
        if (matchedEntry && matchedEntry.auditStatus === 'FINAL_APPROVED') {
          showToast('已终审通过的填报行不可移除', 'warn');
          return;
        }
        state.dispatchPlans[dpCode] = list.filter(x => x.id !== planId);
        if (matchedEntry) {
          state.entries = state.entries.filter(e => e.id !== matchedEntry.id);
          syncDelegatedParents(state.entries, state);
        }
        showToast('已移除该分派明细行', 'success');
        render();
      }
      break;
    }
    case 'dispatch-switch-tab':
      state.ui.dispatchTab = target.dataset.val || 'assign';
      render();
      break;
    case 'dispatch-filter-unassigned':
      state.ui.dispatchTab = 'assign';
      state.ui.dispatchFilter = { ...(state.ui.dispatchFilter || {}), status: 'UNASSIGNED' };
      render();
      break;
    case 'dispatch-reset-filter':
      state.ui.dispatchFilter = { status: 'ALL', dept: 'ALL', pillar: 'ALL', cycle: 'ALL', keyword: '' };
      render();
      break;
    case 'toggle-period-grid': {
      const eid = target.dataset.entry;
      state.ui.expandedPeriodEntries = state.ui.expandedPeriodEntries || [];
      if (state.ui.expandedPeriodEntries.includes(eid)) {
        state.ui.expandedPeriodEntries = state.ui.expandedPeriodEntries.filter(id => id !== eid);
      } else {
        state.ui.expandedPeriodEntries.push(eid);
      }
      render();
      break;
    }
    case 'matrix-cycle-filter':
      state.ui.matrixCycleFilter = target.dataset.val || 'ALL';
      render();
      break;
    case 'summary-period-view':
      state.ui.summaryPeriodView = target.dataset.val || 'ANNUAL';
      render();
      break;
    case 'dispatch-clear-selected':
      state.ui.dispatchSelected = [];
      render();
      break;
    case 'dispatch-toggle-dept-popover': {
      const dp = target.dataset.dp;
      state.ui.dispatchDeptPopoverDp = state.ui.dispatchDeptPopoverDp === dp ? null : dp;
      render();
      break;
    }
    case 'dispatch-close-dept-popover':
      state.ui.dispatchDeptPopoverDp = null;
      render();
      break;
    case 'dispatch-inline-remove-dept': {
      const dpCode = target.dataset.dp;
      const deptId = target.dataset.dept;
      state.dispatchPlans = state.dispatchPlans || {};
      state.dispatchPlans[dpCode] = (state.dispatchPlans[dpCode] || []).filter(i => i.deptId !== deptId);
      render();
      break;
    }
    case 'set-pkg-strategy':
      state.packageStrategy = target.dataset.val || 'BY_DEPT';
      render();
      break;
    case 'toggle-preview-pkg': {
      const key = target.dataset.key;
      state.ui.expandedPreviewPkgs = state.ui.expandedPreviewPkgs || [];
      if (state.ui.expandedPreviewPkgs.includes(key)) {
        state.ui.expandedPreviewPkgs = state.ui.expandedPreviewPkgs.filter(k => k !== key);
      } else {
        state.ui.expandedPreviewPkgs.push(key);
      }
      render();
      break;
    }
    case 'dispatch-auto-assign-all': {
      state.dispatchPlans = state.dispatchPlans || {};
      const codes = (state.companyIndicators || []).filter(c => getEffectiveDp(state, c).disclose !== false);
      let cnt = 0;
      codes.forEach((code, idx) => {
        if ((state.dispatchPlans[code] || []).length > 0) return;
        const dp = getEffectiveDp(state, code);
        const dept = state.batch.departments.find(d => d.name === dp.defaultDept) || state.batch.departments[0];
        const org = state.batch.orgs.length === 1 ? state.batch.orgs[0] : { id: 'ORG-ALL', name: '全集团统筹' };
        state.dispatchPlans[code] = [{
          id: 'PLAN-AUTO-' + Date.now() + '-' + idx,
          deptId: dept.id,
          deptName: dept.name,
          orgId: org.id,
          orgName: org.name,
          sliceKey: 'DEFAULT',
          sliceLabel: '全范围统计',
          aggWeight: 1
        }];
        cnt++;
      });
      showToast('已按默认归口部门自动分配 ' + cnt + ' 项指标', 'success');
      render();
      break;
    }
    case 'confirm-batch-assign': {
      const codes = state.ui.dispatchSelected || [];
      if (codes.length === 0) { showToast('请先勾选至少 1 项指标', 'warn'); return; }
      const deptId = document.getElementById('batch-assign-dept')?.value;
      const orgMode = document.getElementById('batch-assign-org-mode')?.value || 'ALL_ORGS';
      const batchCycle = document.getElementById('batch-assign-cycle')?.value || 'KEEP';
      const mode = document.getElementById('batch-assign-mode')?.value || 'REPLACE';
      const dept = state.batch.departments.find(d => d.id === deptId) || state.batch.departments[0];
      const targetOrgs = orgMode === 'ALL_ORGS'
        ? state.batch.orgs
        : (orgMode === 'ORG-ALL'
            ? [{ id: 'ORG-ALL', name: '全集团统筹' }]
            : [state.batch.orgs.find(o => o.id === orgMode) || { id: 'ORG-ALL', name: '全集团统筹' }]);
      state.dispatchPlans = state.dispatchPlans || {};
      codes.forEach((code, cIdx) => {
        const existing = mode === 'APPEND' ? (state.dispatchPlans[code] || []).slice() : [];
        targetOrgs.forEach((org, oIdx) => {
          const sliceLabel = orgMode === 'ALL_ORGS' ? (org.name + '统计范围') : '全范围统计';
          const sliceKey = (org.id + '_' + dept.id).toUpperCase();
          const dup = existing.some(r => r.deptId === dept.id && r.orgId === org.id && r.sliceKey === sliceKey);
          if (!dup) {
            existing.push({
              id: 'PLAN-B-' + Date.now() + '-' + cIdx + '-' + oIdx,
              deptId: dept.id,
              deptName: dept.name,
              orgId: org.id,
              orgName: org.name,
              sliceKey,
              sliceLabel,
              aggWeight: 1
            });
          }
        });
        state.dispatchPlans[code] = existing;
        if (batchCycle && batchCycle !== 'KEEP') {
          state.collectCycleOverrides = state.collectCycleOverrides || {};
          state.collectCycleOverrides[code] = batchCycle;
          state.entries.forEach(e => {
            if (e.dpCode === code && e.entryMode !== 'DELEGATED_AGG') {
              e.collectCycle = batchCycle;
              e.periodValues = e.periodValues || {};
            }
          });
        }
      });
      state.ui.dispatchSelected = [];
      showToast('已批量为 ' + codes.length + ' 项指标配置分派至「' + dept.name + '」', 'success');
      render();
      break;
    }
    case 'open-publish-drawer': {
      const preview = computeDispatchPreview(state);
      if (preview.previewPackages.length === 0) {
        showToast('请先至少分配 1 项指标的责任部门', 'warn');
        return;
      }
      state.ui.modal = { type: 'publish_confirm' };
      render();
      break;
    }
    case 'confirm-publish-packages': {
      const preview = computeDispatchPreview(state);
      const attachShare = !!document.getElementById('pub-ch-share')?.checked;
      const notifyScope = document.getElementById('publish-notify-scope')?.value || 'CHANGED_ONLY';
      let createdPkgs = 0;
      let createdRows = 0;
      let notifiedDepts = 0;

      preview.previewPackages.forEach((pDraft, pIdx) => {
        let pkg = state.packages.find(p => p.id === pDraft.existingPkgId);
        const isNewPkg = !pkg;
        if (!pkg) {
          pkg = {
            id: 'PKG-' + Date.now().toString().slice(-5) + '-' + pIdx,
            packageKey: pDraft.key,
            parentPackageId: null,
            level: 1,
            name: pDraft.name,
            deptId: pDraft.deptId,
            deptName: pDraft.deptName,
            orgId: pDraft.orgId,
            orgName: pDraft.orgName,
            assignee: pDraft.assignee,
            contact: pDraft.contact,
            deadline: pDraft.deadline,
            urgeCount: 0,
            lastUrgeTime: null,
            shareActive: pDraft.shareActive || attachShare
          };
          state.packages.push(pkg);
          createdPkgs++;
        } else {
          pkg.packageKey = pDraft.key;
          pkg.name = pDraft.name;
          pkg.assignee = pDraft.assignee;
          pkg.deadline = pDraft.deadline;
          if (pDraft.shareActive || attachShare) pkg.shareActive = true;
        }

        let pkgAdded = 0;
        pDraft.items.forEach((it, iIdx) => {
          if (it.matchedEntry) return;
          const dp = it.dp;
          const effCycle = it.collectCycle || getEffectiveCollectCycle(state, it.dpCode);
          const effTimeAgg = it.timeAggRule || getEffectiveTimeAggRule(state, it.dpCode);
          state.entries.push({
            id: 'ENT-' + Date.now() + '-' + pIdx + '-' + iIdx,
            packageId: pkg.id,
            parentEntryId: null,
            dpCode: it.dpCode,
            sheetType: dp.sheetType,
            orgId: it.orgId,
            orgName: it.orgName,
            deptId: it.deptId,
            deptName: it.deptName,
            periodKey: state.batch.reportYear,
            collectCycle: effCycle,
            timeAggRule: effTimeAgg,
            periodValues: {},
            sliceKey: it.sliceKey,
            sliceLabel: it.sliceLabel,
            aggWeight: it.aggWeight || 1,
            entryMode: 'DIRECT_FILL',
            rawValue: '',
            rawUnit: dp.stdUnit || '',
            stdValue: null,
            stdUnit: dp.stdUnit || '',
            history2024: '-',
            history2025: '-',
            priority: 'P1',
            sourceType: 'MASTER_RULE',
            sourceRefs: (dp.clauses || []).join(' / '),
            guidance: dp.plainGuidance,
            naPrejudgment: false,
            naConfirmed: false,
            naReason: '',
            auditStatus: 'UNFILLED',
            evidenceStatus: 'MISSING',
            rejectReason: '',
            dataSource: 'MANUAL',
            version: 1,
            monthsCovered: []
          });
          createdRows++;
          pkgAdded++;
        });
        if (notifyScope === 'ALL_DEPTS' || isNewPkg || pkgAdded > 0) notifiedDepts++;
      });

      if (!state.ui.selectedPackageId && state.packages[0]) state.ui.selectedPackageId = state.packages[0].id;
      if (!state.ui.activeEntryId && state.entries[0]) state.ui.activeEntryId = state.entries[0].id;
      state.batch.status = 'PUBLISHED';
      state.ui.modal = null;
      state.ui.activeMenu = 'tasks';
      state.ui.taskSubPage = 'list';
      syncDelegatedParents(state.entries, state);
      showToast('已生成/同步 ' + preview.previewPackages.length + ' 个任务包（新建 ' + createdPkgs + ' 包，新增 ' + createdRows + ' 行，已通知 ' + notifiedDepts + ' 个部门）', 'success');
      render();
      break;
    }
    case 'confirm-add-catalog-metrics': {
      state.companyIndicators = state.companyIndicators || [];
      const existingSet = new Set([...state.companyIndicators, ...(state.entries || []).map(e => e.dpCode)]);
      const picked = (state.ui.addPickerSelected || []).filter(c => !existingSet.has(c));
      if (picked.length === 0) { showToast('请先勾选至少 1 项指标', 'warn'); return; }
      picked.forEach(code => {
        state.companyIndicators.push(code);
        const dp = getEffectiveDp(state, code);
        const grpKey = dp.pillar === 'E' ? 'M1' : dp.pillar === 'S' ? 'M2' : 'M3';
        if (!state.ui.expandedGroups.includes(grpKey)) state.ui.expandedGroups.push(grpKey);
        const l2Id = dp.level2Id || dp.topicId;
        const l3Id = dp.level3Id || (l2Id + '.1');
        const l4Id = dp.level4Id || dp.dpCode;
        if (l2Id && !state.ui.expandedTopics.includes(l2Id)) state.ui.expandedTopics.push(l2Id);
        state.ui.expandedL3 = state.ui.expandedL3 || [];
        state.ui.expandedL4 = state.ui.expandedL4 || [];
        if (l3Id && !state.ui.expandedL3.includes(l3Id)) state.ui.expandedL3.push(l3Id);
        if (l4Id && !state.ui.expandedL4.includes(l4Id)) state.ui.expandedL4.push(l4Id);
      });
      state.ui.addPickerSelected = [];
      state.ui.modal = null;
      state.ui.indicatorSubPage = 'list';
      showToast('已加入 ' + picked.length + ' 项指标至企业指标体系（可前往「任务下发」分派生成任务包）', 'success');
      render();
      break;
    }
    case 'confirm-create-custom-metric': {
      const form = readBossIndicatorForm('boss-ind');
      const err = validateBossIndicatorForm(form, false);
      if (err) { showToast(err, 'danger'); return; }
      const dpCode = form.businessCode;
      const dup = MASTER_DATAPOINTS.some(d => d.dpCode === dpCode) || (state.customDatapoints || []).some(d => d.dpCode === dpCode || d.name === form.name);
      if (dup) { showToast('指标编码或名称已存在，请调整后重试', 'danger'); return; }
      const refL2 = MASTER_DATAPOINTS.find(d => d.level2Id === form.topicId);
      const dimMeta = BOSS_INDICATOR_ENUMS.esgDimensions.find(x => x.value === form.esgDimension);
      const pillar = dimMeta?.pillar === 'O' ? (refL2?.pillar || 'G') : (dimMeta?.pillar || refL2?.pillar || 'E');
      const tm = refL2 ? { name: refL2.level2, pillar } : { name: form.topicId, pillar };
      const sheetType = form.indicatorNature === 2 ? 'QUAL' : 'QUANT';
      const l3Id = form.topicId + '.CUS';
      const l4Id = form.topicId + '.CUS.1';
      const dp = {
        dpCode,
        businessCode: dpCode,
        metricCode: dpCode,
        name: form.name,
        showName: form.showName,
        esgDimension: form.esgDimension,
        pillar: tm.pillar,
        level1: tm.pillar === 'E' ? '环境（E）' : tm.pillar === 'S' ? '社会（S）' : '治理（G）',
        level2Id: form.topicId,
        level2: tm.name,
        level3Id: l3Id,
        level3: form.level3 || '企业自定义分类',
        level4Id: l4Id,
        level4: form.level4 || '企业自定义指标组',
        topicId: form.topicId,
        topicName: tm.name,
        subGroup: form.level3 || '企业自定义分类',
        disclose: form.disclose,
        indicatorNature: form.indicatorNature,
        indicatorCategory: form.indicatorCategory,
        disclosureRequirement: form.disclosureRequirement,
        industryCode: form.industryCode,
        industryCodes: form.industryCode === 'ALL' ? ['GENERAL'] : [form.industryCode],
        orderNum: form.orderNum,
        standardCodes: form.standardCodes,
        ratingCodes: form.ratingCodes,
        indicatorType: form.indicatorType,
        unitType: form.unitType,
        fillWay: form.fillWay,
        yearSummary: form.yearSummary,
        subCompanySummary: form.subCompanySummary,
        formula: form.formula,
        allowEnterpriseOverride: form.allowEnterpriseOverride,
        sheetType,
        metricType: form.indicatorCategory || (sheetType === 'QUANT' ? '数据绩效' : '管理方法'),
        valueType: form.indicatorType === 2 ? 'NUMBER' : (form.indicatorType === 0 ? 'BOOLEAN' : 'TEXT'),
        stdUnit: form.stdUnit,
        allowedUnits: form.stdUnit ? [form.stdUnit] : [],
        aggRule: form.aggRule,
        needMonthlyCheck: false,
        clauses: form.clauses.length > 0 ? form.clauses : ['企业自定义'],
        plainGuidance: form.plainGuidance || '企业自定义统计口径',
        descriptionEn: form.descriptionEn,
        requiredEvidences: form.requiredEvidences.length > 0 ? form.requiredEvidences : ['相关佐证材料'],
        defaultDept: state.batch.departments[0]?.name || 'ESG工作组'
      };
      state.customDatapoints = state.customDatapoints || [];
      state.customDatapoints.push(dp);
      state.companyIndicators = state.companyIndicators || [];
      state.companyIndicators.push(dpCode);
      const grpKey = dp.pillar === 'E' ? 'M1' : dp.pillar === 'S' ? 'M2' : 'M3';
      if (!state.ui.expandedGroups.includes(grpKey)) state.ui.expandedGroups.push(grpKey);
      if (!state.ui.expandedTopics.includes(form.topicId)) state.ui.expandedTopics.push(form.topicId);
      state.ui.expandedL3 = state.ui.expandedL3 || [];
      state.ui.expandedL4 = state.ui.expandedL4 || [];
      if (!state.ui.expandedL3.includes(l3Id)) state.ui.expandedL3.push(l3Id);
      if (!state.ui.expandedL4.includes(l4Id)) state.ui.expandedL4.push(l4Id);
      state.ui.modal = null;
      state.ui.indicatorSubPage = 'list';
      showToast('已新建自定义指标「' + dp.name + '」', 'success');
      render();
      break;
    }
    case 'adopt-suggestion': {
      const sug = state.aiSuggestions.find(s => s.id === target.dataset.sug);
      if (sug) {
        sug.status = 'ADOPTED';
        applySuggestionEffect(sug);
        showToast('已采纳建议并同步至收资配置', 'success');
        render();
      }
      break;
    }
    case 'reject-suggestion': {
      const sug = state.aiSuggestions.find(s => s.id === target.dataset.sug);
      if (sug) { sug.status = 'REJECTED'; showToast('已驳回建议', 'default'); render(); }
      break;
    }
    case 'adopt-all-suggestions': {
      let cnt = 0;
      state.aiSuggestions.forEach(s => { if (s.status === 'PENDING') { s.status = 'ADOPTED'; applySuggestionEffect(s); cnt++; } });
      state.ui.modal = null;
      showToast('已批量采纳 ' + cnt + ' 条建议', 'success');
      render();
      break;
    }
    case 'publish-batch':
      state.batch.status = 'PUBLISHED';
      state.ui.activeMenu = 'tasks';
      state.ui.taskSubPage = 'list';
      showToast('已更新并发布 ' + state.packages.length + ' 个填报任务包', 'success');
      render();
      break;
    case 'export-all-excel': {
      const preview = computeDispatchPreview(state);
      const fwLabel = state.batch.selectedFrameworks.map(c => FRAMEWORKS.find(f => f.code === c)?.name.split('（')[0] || c).join(' / ');
      const shortCo = state.batch.companyName.slice(0, 4);
      const year = state.batch.reportYear;
      const pkgs = preview.previewPackages;
      if (pkgs.length === 0) {
        showToast('当前暂无已分派的部门收资包可导出', 'warn');
        break;
      }
      const zipEntries = pkgs.map(pkg => {
        const rows = pkg.items.map(it => {
          const dp = it.dp;
          const entry = it.matchedEntry;
          return {
            dpCode: it.dpCode,
            name: dp.name,
            sheetType: dp.sheetType || 'QUANT',
            priority: entry?.priority || 'P1',
            guidance: entry?.guidance || dp.plainGuidance || '',
            stdUnit: dp.stdUnit || '',
            allowedUnits: dp.allowedUnits || [],
            orgScope: it.orgId && it.orgId !== 'ORG-ALL' ? [{ id: it.orgId, name: it.orgName }] : state.batch.orgs,
            history2024: entry?.history2024 || '-',
            history2025: entry?.history2025 || '-',
            requiredEvidences: dp.requiredEvidences || [],
            sourceLabel: '任务下发拆单',
            sourceRefs: (dp.clauses || []).slice(0, 3).join(' / '),
            naPrejudgment: !!entry?.naPrejudgment
          };
        });
        const fileName = `${shortCo}_${year}ESG收资表_${pkg.name.replace(/收资包.*/, '')}.xlsx`;
        return {
          name: fileName,
          data: buildDeptWorkbookBytes({
            companyName: state.batch.companyName,
            reportYear: year,
            version: '分派版',
            modeLabel: '任务下发导出',
            frameworksLabel: fwLabel,
            deptSheet: { deptName: pkg.deptName, owner: pkg.assignee },
            rows,
            orgs: state.batch.orgs
          })
        };
      });
      const zipName = `${shortCo}_${year}ESG分部门收资表_${pkgs.length}包.zip`;
      triggerBinaryDownload(buildZipBytes(zipEntries), zipName, 'application/zip');
      showToast(`已打包下载《${zipName}》（${zipEntries.length} 份 .xlsx）`, 'success');
      break;
    }
    case 'export-pkg-excel': {
      const pkg = state.packages.find(p => p.id === (target.dataset.pkg || state.ui.selectedPackageId));
      if (!pkg) { showToast('未找到目标任务包', 'warn'); break; }
      const pkgEntries = state.entries.filter(e => e.packageId === pkg.id && e.entryMode !== 'DELEGATED_AGG');
      const fwLabel = state.batch.selectedFrameworks.map(c => FRAMEWORKS.find(f => f.code === c)?.name.split('（')[0] || c).join(' / ');
      const rows = pkgEntries.map(e => {
        const dp = getEffectiveDp(state, e.dpCode);
        return {
          dpCode: e.dpCode,
          name: dp.name,
          sheetType: e.sheetType || dp.sheetType || 'QUANT',
          priority: e.priority || 'P1',
          guidance: e.guidance || dp.plainGuidance || '',
          stdUnit: e.stdUnit || dp.stdUnit || '',
          allowedUnits: dp.allowedUnits || [],
          orgScope: e.orgId && e.orgId !== 'ORG-ALL' ? [{ id: e.orgId, name: e.orgName }] : [],
          fillHint: e.rawValue ? `${e.rawValue} ${e.rawUnit || ''}`.trim() : '[待填]',
          history2024: e.history2024 || '-',
          history2025: e.history2025 || '-',
          requiredEvidences: dp.requiredEvidences || [],
          sourceLabel: '在线任务包',
          sourceRefs: e.sourceRefs || (dp.clauses || []).slice(0, 3).join(' / '),
          naPrejudgment: !!e.naPrejudgment
        };
      });
      const fileName = `${state.batch.companyName.slice(0, 4)}_${state.batch.reportYear}_${pkg.name}.xlsx`;
      const wb = buildDeptWorkbookBytes({
        companyName: state.batch.companyName,
        reportYear: state.batch.reportYear,
        version: '填报版',
        modeLabel: '任务包导出模板',
        frameworksLabel: fwLabel,
        deptSheet: { deptName: pkg.deptName, owner: pkg.assignee },
        rows,
        orgs: state.batch.orgs
      });
      triggerBinaryDownload(wb, fileName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      showToast(`已导出《${fileName}》`, 'success');
      break;
    }
    case 'export-evidence-zip': {
      const zipBytes = buildEvidenceArchiveZipBytes({
        companyName: state.batch.companyName,
        reportYear: state.batch.reportYear,
        evidences: state.evidences || []
      });
      const zipName = `${state.batch.companyName.slice(0, 4)}_${state.batch.reportYear}_原始证明底稿归档包.zip`;
      triggerBinaryDownload(zipBytes, zipName, 'application/zip');
      showToast(`已下载审计底稿包《${zipName}》（含索引表与 ${state.evidences.length} 份底稿清单）`, 'success');
      break;
    }
    case 'export-ledger-excel': {
      const rows = computeGroupLedger(state, state.ui.ledgerPreviewMode);
      const wb = buildLedgerWorkbookBytes({
        companyName: state.batch.companyName,
        reportYear: state.batch.reportYear,
        rows,
        snapshotVersion: state.snapshots?.[0]?.version || '实时试算版'
      });
      const fileName = `${state.batch.companyName.slice(0, 4)}_${state.batch.reportYear}_集团合并ESG指标台账.xlsx`;
      triggerBinaryDownload(wb, fileName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      showToast(`已导出集团合并台账《${fileName}》`, 'success');
      break;
    }
    case 'open-offline-help': {
      const wb = buildDeptWorkbookBytes({
        companyName: state.batch.companyName,
        reportYear: state.batch.reportYear,
        version: '离线兜底',
        modeLabel: '离线标准空白模板',
        frameworksLabel: '标准多准则底表',
        deptSheet: { deptName: '通用部门', owner: '' },
        rows: [],
        orgs: state.batch.orgs
      });
      triggerBinaryDownload(wb, `${state.batch.reportYear}_ESG离线收资模板.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      showToast('已下载离线标准双 Sheet 模板', 'success');
      break;
    }
    case 'reset-task-filter':
      state.ui.taskStatusFilter = 'ALL';
      render();
      break;
    case 'enter-fill-pkg': {
      state.ui.fieldErrors = {};
      state.ui.selectedPackageId = target.dataset.pkg;
      state.ui.activeMenu = 'tasks';
      state.ui.taskSubPage = 'detail';
      state.ui.modal = null;
      const firstEntry = state.entries.find(e => e.packageId === target.dataset.pkg);
      if (firstEntry) {
        state.ui.fillSheet = firstEntry.sheetType;
        state.ui.activeEntryId = firstEntry.id;
      }
      render();
      break;
    }
    case 'back-task-list':
      state.ui.taskSubPage = 'list';
      render();
      break;
    case 'back-task-detail':
      state.ui.taskSubPage = 'detail';
      render();
      break;
    case 'open-indicator-detail':
      state.ui.activeEntryId = target.dataset.entry;
      state.ui.activeMenu = 'tasks';
      state.ui.taskSubPage = 'indicator';
      render();
      break;
    case 'jump-dept-org': {
      const deptId = target.dataset.dept;
      const orgId = target.dataset.org;
      const pkg = state.packages.find(p => p.deptId === deptId && (p.orgId === orgId || p.orgId === 'ORG-ALL')) || state.packages.find(p => p.deptId === deptId);
      if (pkg) {
        state.ui.selectedPackageId = pkg.id;
        state.ui.activeMenu = 'tasks';
        state.ui.taskSubPage = 'detail';
        render();
      }
      break;
    }
    case 'fill-sheet':
      state.ui.fillSheet = target.dataset.val;
      render();
      break;
    case 'review-tab':
      state.ui.reviewTab = target.dataset.val;
      render();
      break;
    case 'open-delegate-modal':
      state.ui.modal = { type: 'delegate', entryId: target.dataset.entry };
      render();
      break;
    case 'confirm-delegate': {
      const entryId = target.dataset.entry;
      const parent = state.entries.find(e => e.id === entryId);
      const checkedOrgs = [...document.querySelectorAll('#delegate-orgs input:checked')].map(el => el.value);
      const deadline = document.getElementById('delegate-deadline').value || '2026-12-25';
      const delegateAggRule = document.getElementById('delegate-agg-rule')?.value || '';
      if (checkedOrgs.length < 2) { showToast('请至少选择 2 个下级主体', 'danger'); return; }
      parent.entryMode = 'DELEGATED_AGG';
      if (delegateAggRule) {
        parent.delegateAggRule = delegateAggRule;
        state.aggRuleOverrides[parent.dpCode] = delegateAggRule;
      }
      parent.rawValue = '';
      parent.stdValue = null;
      parent.auditStatus = 'UNFILLED';
      for (const oid of checkedOrgs) {
        const orgObj = state.batch.orgs.find(o => o.id === oid);
        let childPkg = state.packages.find(p => p.parentPackageId === parent.packageId && p.orgId === oid);
        if (!childPkg) {
          childPkg = {
            id: 'PKG-SUB-' + oid + '-' + Date.now().toString().slice(-3), parentPackageId: parent.packageId, level: 2,
            name: orgObj.name + '（二级拆单子包）', deptId: parent.deptId, deptName: parent.deptName,
            orgId: oid, orgName: orgObj.name, assignee: orgObj.name.slice(0, 2) + '负责人',
            contact: '138****' + Math.floor(1000 + Math.random() * 8999), deadline,
            urgeCount: 0, lastUrgeTime: null, shareActive: true
          };
          state.packages.push(childPkg);
        }
        state.entries.push({
          ...parent, id: 'ENT-SUB-' + oid + '-' + Date.now().toString().slice(-4), packageId: childPkg.id,
          parentEntryId: parent.id, orgId: oid, orgName: orgObj.name, sliceKey: 'SUB_' + oid,
          sliceLabel: orgObj.name + '分拆项', entryMode: 'DIRECT_FILL', rawValue: '', stdValue: null,
          auditStatus: 'UNFILLED', evidenceStatus: 'MISSING', version: 1
        });
      }
      syncDelegatedParents(state.entries, state);
      state.ui.modal = null;
      showToast('已下派 ' + checkedOrgs.length + ' 个二级子包', 'success');
      render();
      break;
    }
    case 'open-sub-entries':
      state.ui.modal = { type: 'sub_entries', entryId: target.dataset.entry };
      render();
      break;
    case 'l1-approve-entry': {
      const e = state.entries.find(x => x.id === target.dataset.entry);
      if (e) { e.auditStatus = 'L1_APPROVED'; syncDelegatedParents(state.entries, state); showToast('初审已通过', 'success'); render(); }
      break;
    }
    case 'approve-entry': {
      const e = state.entries.find(x => x.id === target.dataset.entry);
      if (e) { e.auditStatus = 'FINAL_APPROVED'; e.rejectReason = ''; syncDelegatedParents(state.entries, state); showToast('终审已通过', 'success'); render(); }
      break;
    }
    case 'open-reject-modal':
      state.ui.modal = { type: 'reject', entryId: target.dataset.entry };
      render();
      break;
    case 'confirm-reject': {
      const reason = (document.getElementById('reject-reason-input').value || '').trim();
      if (!reason) { showToast('请填写退回原因', 'danger'); return; }
      const e = state.entries.find(x => x.id === target.dataset.entry);
      if (e) {
        e.auditStatus = 'REJECTED'; e.rejectReason = reason;
        syncDelegatedParents(state.entries, state); state.ui.modal = null;
        showToast('已单行退回重填', 'warn'); render();
      }
      break;
    }
    case 'submit-package': {
      const pkgId = target.dataset.pkg;
      const items = state.entries.filter(e => e.packageId === pkgId && e.entryMode === 'DIRECT_FILL');
      let count = 0;
      for (const it of items) {
        if (it.auditStatus === 'FINAL_APPROVED') continue;
        const hasVal = it.sheetType === 'QUANT' ? (it.rawValue !== '' && it.stdValue !== null) : (it.naConfirmed ? !!it.naReason.trim() : !!(it.qualResponse || '').trim());
        if (hasVal && it.auditStatus !== 'SUBMITTED') { it.auditStatus = 'SUBMITTED'; count++; }
      }
      syncDelegatedParents(state.entries, state);
      showToast(count > 0 ? '已提交 ' + count + ' 条填报行' : '暂无新增可提交行', count > 0 ? 'success' : 'warn');
      render();
      break;
    }
    case 'qa-tab':
      state.ui.qaTab = target.dataset.val;
      render();
      break;
    case 'qa-send': {
      const q = state.ui.qaDraft.trim();
      if (!q) return;
      state.ui.qaMessages.push({ role: 'user', text: q });
      const activeEntry = state.entries.find(e => e.id === state.ui.activeEntryId);
      const reply = answerSheetQa(state, activeEntry?.deptId || null, q);
      state.ui.qaMessages.push({ role: 'bot', text: reply });
      state.ui.qaDraft = '';
      render();
      break;
    }
    case 'open-urge-modal':
      state.ui.urgePolishedText = '';
      state.ui.modal = { type: 'urge', pkgId: target.dataset.pkg };
      render();
      break;
    case 'ai-polish-urge': {
      const ta = document.getElementById('urge-textarea');
      state.ui.urgePolishedText = '【AI 润色版】您好！2026 年度 ESG 报告即将进入收口阶段，以下缺漏项烦请于截止日前完成补充，感谢支持！\n\n' + (ta ? ta.value : '');
      showToast('已完成话术润色', 'success');
      render();
      break;
    }
    case 'copy-urge-text': {
      const ta = document.getElementById('urge-textarea');
      if (ta && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ta.value).catch(() => {});
      }
      showToast('催办文本已复制', 'success');
      break;
    }
    case 'confirm-send-urge': {
      const pkgId = target.dataset.pkg;
      state.packages.forEach(p => {
        if (pkgId === 'ALL_PENDING' || p.id === pkgId) { p.urgeCount += 1; p.lastUrgeTime = '2026-12-23 16:40'; }
      });
      state.ui.modal = null;
      state.ui.urgePolishedText = '';
      showToast('催办通知已发送', 'success');
      render();
      break;
    }
    case 'open-share-modal':
      state.ui.modal = { type: 'share_link', pkgId: target.dataset.pkg };
      render();
      break;
    case 'toggle-share-link': {
      const pkg = state.packages.find(p => p.id === target.dataset.pkg);
      if (pkg) { pkg.shareActive = !pkg.shareActive; showToast(pkg.shareActive ? '已启用外部免登链接' : '已吊销外部免登链接', 'success'); render(); }
      break;
    }
    case 'open-excel-import':
      state.ui.excelPreview = null;
      state.ui.modal = { type: 'excel_import', pkgId: target.dataset.pkg };
      render();
      break;
    case 'simulate-excel-upload':
      state.ui.excelPreview = {
        passCount: 2, warnCount: 1, errCount: 1,
        rows: [
          { rowNo: 4, name: '外购电力消耗量（常州车间）', raw: '215.4 万kWh', std: '215.4 万kWh', level: 'OK', msg: '校验通过' },
          { rowNo: 5, name: '危险废物合规处置量（苏州）', raw: '29500 千克', std: '29.5 吨', level: 'WARN', msg: '自动换算为吨；同比 +112%' },
          { rowNo: 6, name: '自发自用光伏电量', raw: '约385万度', std: '—', level: 'ERROR', msg: '拦截：非纯数字且单位不在白名单' },
          { rowNo: 7, name: '主力出口产品碳足迹值', raw: '412.0 kgCO2e/台', std: '412.0 kgCO2e/台', level: 'OK', msg: '校验通过' }
        ]
      };
      render();
      break;
    case 'confirm-excel-import': {
      const pkgId = target.dataset.pkg;
      const targetEntry = state.entries.find(e => e.packageId === pkgId && e.id === 'ENT-MD-3') || state.entries.find(e => e.packageId === pkgId && e.sheetType === 'QUANT' && e.entryMode === 'DIRECT_FILL' && e.auditStatus !== 'FINAL_APPROVED');
      if (targetEntry) {
        targetEntry.rawValue = '215.4'; targetEntry.rawUnit = targetEntry.stdUnit; targetEntry.stdValue = 215.4;
        targetEntry.auditStatus = 'SUBMITTED'; targetEntry.dataSource = 'EXCEL_IMPORT';
        delete state.ui.fieldErrors[targetEntry.id];
        syncDelegatedParents(state.entries, state);
      }
      state.ui.modal = null; state.ui.excelPreview = null;
      showToast('已导入 2 条通过行（跳过 1 条错误行）', 'success');
      render();
      break;
    }
    case 'evidence-tab':
      state.ui.evidenceTab = target.dataset.val;
      render();
      break;
    case 'open-upload-evidence':
      state.ui.modal = { type: 'upload_evidence', pkgId: target.dataset.pkg || '', entryId: target.dataset.entry || '' };
      render();
      break;
    case 'confirm-upload-evidence': {
      const name = (document.getElementById('up-ev-name').value || '').trim();
      const cat = document.getElementById('up-ev-cat').value;
      const exp = document.getElementById('up-ev-exp').value;
      const orgId = document.getElementById('up-ev-org').value;
      const entryId = document.getElementById('up-ev-entry').value;
      if (!name) { showToast('请输入文件名', 'danger'); return; }
      const org = state.batch.orgs.find(o => o.id === orgId) || state.batch.orgs[0];
      const linkedEntry = entryId ? state.entries.find(e => e.id === entryId) : null;
      const isExpired = exp && exp < '2026-12-31';
      const archived = !!linkedEntry;
      const stdName = archived ? buildStandardFileName(org.name, linkedEntry.deptName, linkedEntry.dpCode, cat, '2026-01', '2026-12', state.evidences.length + 1) : '';
      state.evidences.unshift({
        id: 'EV-' + Date.now(), origFileName: name, stdFileName: stdName, docCategory: cat,
        orgId: org.id, orgName: org.name, deptId: linkedEntry ? linkedEntry.deptId : state.batch.departments[0].id,
        deptName: linkedEntry ? linkedEntry.deptName : state.batch.departments[0].name, entryIds: linkedEntry ? [linkedEntry.id] : [],
        periodStart: '2026-01', periodEnd: '2026-12', issuerEntity: state.batch.companyName, certValidUntil: exp || '',
        verifyStatus: isExpired ? 'EXPIRED' : (archived ? 'PASS' : 'PENDING'), inboxState: archived ? 'ARCHIVED' : 'INBOX',
        ocrStatus: state.ui.aiEnabled && state.ui.viewState !== 'error_ai' ? 'SUCCESS' : 'DISABLED',
        extractedValue: cat === '电费结算单' ? '198.5' : (exp ? '有效期至' + exp : '已归档'),
        extractedUnit: cat === '电费结算单' ? '万kWh' : '', pageNo: 1, bbox: { top: 47, left: 4, width: 92, height: 12 }, confidence: 0.95
      });
      if (linkedEntry) {
        linkedEntry.evidenceStatus = isExpired ? 'ALERT' : 'READY';
        if (linkedEntry.monthsCovered) linkedEntry.monthsCovered = ['01','02','03','04','05','06','07','08','09','10','11','12'];
      }
      state.ui.modal = null; state.ui.viewState = 'normal';
      showToast(archived ? '已上传并规范重命名归档' : '已放入待归档收件箱', 'success');
      render();
      break;
    }
    case 'ai-ocr-inbox': {
      const inbox = state.evidences.filter(e => e.inboxState === 'INBOX');
      const fallbackEntry = getLeafEntries(state.entries)[0];
      inbox.forEach((ev, i) => {
        ev.docCategory = '电费结算单'; ev.orgId = state.batch.orgs[0].id; ev.orgName = state.batch.orgs[0].name;
        ev.periodStart = '2026-01'; ev.periodEnd = '2026-12'; ev.entryIds = fallbackEntry ? [fallbackEntry.id] : [];
        ev.stdFileName = buildStandardFileName(ev.orgName, ev.deptName, fallbackEntry?.dpCode || 'DP-E-008', ev.docCategory, ev.periodStart, ev.periodEnd, i + 1);
        ev.verifyStatus = 'PASS'; ev.inboxState = 'ARCHIVED'; ev.ocrStatus = 'SUCCESS'; ev.extractedValue = '198.5'; ev.extractedUnit = '万kWh';
      });
      state.ui.evidenceTab = 'ARCHIVED';
      showToast('AI 已识别归档 ' + inbox.length + ' 份底稿', 'success');
      render();
      break;
    }
    case 'open-evidence-bind':
      state.ui.modal = { type: 'evidence_bind', evId: target.dataset.ev };
      render();
      break;
    case 'confirm-evidence-bind': {
      const ev = state.evidences.find(x => x.id === target.dataset.ev);
      if (ev) {
        const cat = document.getElementById('bind-cat').value;
        const orgId = document.getElementById('bind-org').value;
        const pStart = document.getElementById('bind-pstart').value;
        const pEnd = document.getElementById('bind-pend').value;
        const exp = document.getElementById('bind-exp').value;
        const entryId = document.getElementById('bind-entry').value;
        const org = state.batch.orgs.find(o => o.id === orgId) || state.batch.orgs[0];
        const linkedEntry = state.entries.find(e => e.id === entryId);
        const isExpired = exp && exp < '2026-12-31';
        ev.docCategory = cat; ev.orgId = org.id; ev.orgName = org.name; ev.periodStart = pStart; ev.periodEnd = pEnd; ev.certValidUntil = exp;
        const prevIds = [...(ev.entryIds || [])];
        ev.entryIds = linkedEntry ? [linkedEntry.id] : [];
        ev.deptId = linkedEntry ? linkedEntry.deptId : ev.deptId;
        ev.deptName = linkedEntry ? linkedEntry.deptName : ev.deptName;
        ev.stdFileName = buildStandardFileName(org.name, ev.deptName, linkedEntry?.dpCode || 'GEN', cat, pStart, pEnd, 1);
        ev.inboxState = 'ARCHIVED'; ev.verifyStatus = isExpired ? 'EXPIRED' : 'PASS';
        recomputeEvidenceStatuses([...prevIds, ...(linkedEntry ? [linkedEntry.id] : [])]);
        if (linkedEntry && linkedEntry.monthsCovered && pStart && pEnd) {
          const sm = Number(pStart.split('-')[1] || 1); const em = Number(pEnd.split('-')[1] || 12);
          const set = new Set(linkedEntry.monthsCovered);
          for (let m = sm; m <= em; m++) set.add(String(m).padStart(2, '0'));
          linkedEntry.monthsCovered = [...set].sort();
        }
        state.ui.modal = null;
        showToast('已规范重命名为：' + ev.stdFileName, 'success');
        render();
      }
      break;
    }
    case 'open-evidence-preview':
      state.ui.modal = { type: 'evidence_preview', evId: target.dataset.ev };
      render();
      break;
    case 'save-manual-index': {
      const ev = state.evidences.find(x => x.id === target.dataset.ev);
      if (ev) {
        ev.pageNo = Math.max(1, Number(document.getElementById('manual-page-no').value || 1));
        ev.extractedValue = document.getElementById('manual-ext-val').value || ev.extractedValue;
        showToast('已保存第 ' + ev.pageNo + ' 页溯源索引', 'success');
        render();
      }
      break;
    }
    case 'open-entry-evidences':
      state.ui.modal = { type: 'entry_evidences', entryId: target.dataset.entry };
      render();
      break;
    case 'open-trace-drawer':
      state.ui.modal = { type: 'trace', metricCode: target.dataset.metric };
      render();
      break;
    case 'publish-snapshot': {
      const rows = computeGroupLedger(state, state.ui.ledgerPreviewMode);
      const nextVer = 'v1.' + state.snapshots.length;
      state.snapshots.unshift({
        version: nextVer, createdAt: '2026-12-23 16:45',
        metricCount: rows.length, evidenceCount: state.evidences.filter(e => e.inboxState === 'ARCHIVED').length
      });
      showToast('已固化不可变审计快照 ' + nextVer, 'success');
      render();
      break;
    }
  }
});

document.addEventListener('change', (ev) => {
  const target = ev.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  switch (action) {
    case 'switch-scale': {
      const prevMenu = state.ui.activeMenu;
      const prevAi = state.ui.aiEnabled;
      const prevModal = state.ui.modal;
      const wasBlank = state.entries.length === 0;
      state = initState(target.value, wasBlank);
      state.ui.activeMenu = prevMenu;
      state.ui.aiEnabled = prevAi;
      if (prevModal?.type === 'demo_settings') state.ui.modal = prevModal;
      showToast('已切换至：' + state.batch.scaleLabel, 'success');
      render();
      break;
    }
    case 'switch-role':
      state.ui.role = target.value;
      render();
      break;
    case 'switch-view-state':
      state.ui.viewState = target.value;
      render();
      break;
    case 'toggle-ai':
      state.ui.aiEnabled = target.checked;
      if (!target.checked && state.ui.modal?.type === 'ai_suggestions') state.ui.modal = null;
      showToast(target.checked ? '已开启 AI 赋能插件' : '已切换为无 AI 纯传统模式', 'default');
      render();
      break;
    case 'config-sheet-select':
      state.ui.configFilter.sheet = target.value;
      render();
      break;
    case 'config-pillar':
      state.ui.configFilter.pillar = target.value;
      state.ui.configFilter.topic = 'ALL';
      render();
      break;
    case 'config-topic':
      state.ui.configFilter.topic = target.value;
      render();
      break;
    case 'config-disclose':
      state.ui.configFilter.disclose = target.value;
      render();
      break;
    case 'picker-filter-standard':
      state.ui.addPickerFilter.standard = target.value;
      render();
      break;
    case 'picker-filter-rating':
      state.ui.addPickerFilter.rating = target.value;
      render();
      break;
    case 'picker-filter-industry':
      state.ui.addPickerFilter.industry = target.value;
      render();
      break;
    case 'picker-filter-sheet':
      state.ui.addPickerFilter.sheet = target.value;
      render();
      break;
    case 'picker-toggle-unadded':
      state.ui.addPickerFilter.onlyUnadded = !!target.checked;
      render();
      break;
    case 'picker-toggle-one': {
      const code = target.dataset.dp;
      if (target.checked) {
        if (!state.ui.addPickerSelected.includes(code)) state.ui.addPickerSelected.push(code);
      } else {
        state.ui.addPickerSelected = state.ui.addPickerSelected.filter(c => c !== code);
      }
      render();
      break;
    }
    case 'picker-toggle-all': {
      const existing = new Set([...(state.companyIndicators || []), ...(state.entries || []).map(e => e.dpCode)]);
      const matched = getFilteredCatalogDps(state).filter(d => !existing.has(d.dpCode)).map(d => d.dpCode);
      if (target.checked) {
        state.ui.addPickerSelected = [...new Set([...state.ui.addPickerSelected, ...matched])];
      } else {
        const mSet = new Set(matched);
        state.ui.addPickerSelected = state.ui.addPickerSelected.filter(c => !mSet.has(c));
      }
      render();
      break;
    }
    case 'dispatch-status-filter':
      state.ui.dispatchFilter = { ...(state.ui.dispatchFilter || {}), status: target.value };
      render();
      break;
    case 'dispatch-dept-filter':
      state.ui.dispatchDeptFilter = target.value;
      state.ui.dispatchFilter = { ...(state.ui.dispatchFilter || {}), dept: target.value };
      render();
      break;
    case 'dispatch-pillar-filter':
      state.ui.dispatchFilter = { ...(state.ui.dispatchFilter || {}), pillar: target.value };
      render();
      break;
    case 'dispatch-cycle-filter':
      state.ui.dispatchFilter = { ...(state.ui.dispatchFilter || {}), cycle: target.value };
      render();
      break;
    case 'fill-cycle-filter':
      state.ui.fillCycleFilter = target.value || 'ALL';
      render();
      break;
    case 'review-cycle-filter':
      state.ui.reviewCycleFilter = target.value || 'ALL';
      render();
      break;
    case 'dispatch-inline-cycle':
    case 'change-collect-cycle': {
      const dpCode = target.dataset.dp;
      const newCycle = target.value || 'ANNUAL';
      state.collectCycleOverrides = state.collectCycleOverrides || {};
      state.collectCycleOverrides[dpCode] = newCycle;
      const timeAgg = getEffectiveTimeAggRule(state, dpCode);
      state.entries.forEach(e => {
        if (e.dpCode === dpCode && e.entryMode !== 'DELEGATED_AGG') {
          e.collectCycle = newCycle;
          e.timeAggRule = timeAgg;
          e.periodValues = e.periodValues || {};
          if (newCycle !== 'ANNUAL' && Object.keys(e.periodValues).length > 0) {
            recomputeEntryFromPeriods(state, e);
          }
        }
      });
      syncDelegatedParents(state.entries, state);
      showToast('已将填报周期更新为「' + getCycleLabel(newCycle) + '」', 'success');
      render();
      break;
    }
    case 'change-time-agg': {
      const dpCode = target.dataset.dp;
      const newTimeAgg = target.value || 'SUM';
      state.timeAggOverrides = state.timeAggOverrides || {};
      state.timeAggOverrides[dpCode] = newTimeAgg;
      state.entries.forEach(e => {
        if (e.dpCode === dpCode && e.entryMode !== 'DELEGATED_AGG') {
          e.timeAggRule = newTimeAgg;
          recomputeEntryFromPeriods(state, e);
        }
      });
      syncDelegatedParents(state.entries, state);
      showToast('已将时间维汇总方式更新为「' + getTimeAggLabel(newTimeAgg) + '」', 'success');
      render();
      break;
    }
    case 'dispatch-inline-toggle-dept': {
      const dpCode = target.dataset.dp;
      const deptId = target.dataset.dept;
      state.dispatchPlans = state.dispatchPlans || {};
      const cur = (state.dispatchPlans[dpCode] || []).slice();
      if (target.checked) {
        if (!cur.some(i => i.deptId === deptId)) {
          const dept = state.batch.departments.find(d => d.id === deptId) || { id: deptId, name: deptId };
          const org = state.batch.orgs.length === 1 ? state.batch.orgs[0] : { id: 'ORG-ALL', name: '全集团统筹' };
          cur.push({
            id: 'PLAN-INL-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
            deptId: dept.id,
            deptName: dept.name,
            orgId: org.id,
            orgName: org.name,
            sliceKey: (org.id + '_' + dept.id).toUpperCase(),
            sliceLabel: '全范围统计',
            aggWeight: 1
          });
        }
        state.dispatchPlans[dpCode] = cur;
      } else {
        state.dispatchPlans[dpCode] = cur.filter(i => i.deptId !== deptId);
      }
      render();
      break;
    }
    case 'dispatch-inline-agg-rule': {
      const dpCode = target.dataset.dp;
      const val = target.value;
      state.aggRuleOverrides = state.aggRuleOverrides || {};
      state.aggRuleOverrides[dpCode] = val;
      if (val === 'CUSTOM') {
        state.ui.modal = { type: 'dispatch_editor', dpCode };
      } else {
        syncDelegatedParents(state.entries, state);
        showToast('已更新汇总规则为 ' + val, 'success');
      }
      render();
      break;
    }
    case 'dispatch-toggle-one': {
      const code = target.dataset.dp;
      state.ui.dispatchSelected = state.ui.dispatchSelected || [];
      if (target.checked) {
        if (!state.ui.dispatchSelected.includes(code)) state.ui.dispatchSelected.push(code);
      } else {
        state.ui.dispatchSelected = state.ui.dispatchSelected.filter(c => c !== code);
      }
      render();
      break;
    }
    case 'dispatch-toggle-all': {
      const visibleCodes = getFilteredDispatchRows(state).map(r => r.dpCode);
      state.ui.dispatchSelected = state.ui.dispatchSelected || [];
      if (target.checked) {
        state.ui.dispatchSelected = [...new Set([...state.ui.dispatchSelected, ...visibleCodes])];
      } else {
        const vSet = new Set(visibleCodes);
        state.ui.dispatchSelected = state.ui.dispatchSelected.filter(c => !vSet.has(c));
      }
      render();
      break;
    }
    case 'edit-pkg-assignee': {
      const key = target.dataset.key;
      state.packageDraftOverrides = state.packageDraftOverrides || {};
      state.packageDraftOverrides[key] = { ...(state.packageDraftOverrides[key] || {}), assignee: target.value };
      break;
    }
    case 'edit-pkg-deadline': {
      const key = target.dataset.key;
      state.packageDraftOverrides = state.packageDraftOverrides || {};
      state.packageDraftOverrides[key] = { ...(state.packageDraftOverrides[key] || {}), deadline: target.value };
      break;
    }
    case 'toggle-pkg-share': {
      const key = target.dataset.key;
      state.packageDraftOverrides = state.packageDraftOverrides || {};
      state.packageDraftOverrides[key] = { ...(state.packageDraftOverrides[key] || {}), shareActive: !!target.checked };
      render();
      break;
    }
    case 'edit-plan-weight': {
      const dpCode = target.dataset.dp;
      const planId = target.dataset.plan;
      const plan = (state.dispatchPlans?.[dpCode] || []).find(p => p.id === planId);
      if (plan) {
        const w = Number(target.value);
        plan.aggWeight = Number.isFinite(w) && w > 0 ? w : 1;
        const entry = state.entries.find(e => e.dpCode === dpCode && e.deptId === plan.deptId && e.orgId === plan.orgId && e.sliceKey === plan.sliceKey);
        if (entry) {
          entry.aggWeight = plan.aggWeight;
          syncDelegatedParents(state.entries, state);
        }
        showToast('已更新权重系数', 'success');
        render();
      }
      break;
    }
      render();
      break;
    case 'task-status-filter':
      state.ui.taskStatusFilter = target.value;
      render();
      break;
    case 'toggle-framework': {
      const code = target.value;
      if (target.checked) {
        if (!state.batch.selectedFrameworks.includes(code)) state.batch.selectedFrameworks.push(code);
      } else {
        state.batch.selectedFrameworks = state.batch.selectedFrameworks.filter(c => c !== code);
      }
      render();
      break;
    }
    case 'edit-raw-unit': {
      const e = state.entries.find(x => x.id === target.dataset.entry);
      if (e) {
        e.rawUnit = target.value;
        if ((e.collectCycle || getEffectiveCollectCycle(state, e.dpCode)) !== 'ANNUAL') {
          recomputeEntryFromPeriods(state, e);
          if (e.auditStatus === 'UNFILLED' || e.auditStatus === 'REJECTED') e.auditStatus = 'DRAFT';
          syncDelegatedParents(state.entries, state);
        } else {
          const check = validateNumericInput(e.rawValue, e.rawUnit, e.stdUnit, e.history2025);
          if (check.valid) {
            delete state.ui.fieldErrors[e.id];
            e.stdValue = check.stdValue; e.yoyAlert = check.yoyAlert;
            if (e.auditStatus === 'UNFILLED' || e.auditStatus === 'REJECTED') e.auditStatus = 'DRAFT';
            syncDelegatedParents(state.entries, state);
          }
        }
        render();
      }
      break;
    }
    case 'toggle-na': {
      const e = state.entries.find(x => x.id === target.dataset.entry);
      if (e) {
        e.naConfirmed = target.checked;
        if (e.auditStatus === 'UNFILLED') e.auditStatus = 'DRAFT';
        render();
      }
      break;
    }
    case 'change-agg-rule': {
      const dpCode = target.dataset.dp;
      const newRule = target.value;
      const dp = getMasterDp(dpCode);
      if (newRule === dp.aggRule) {
        delete state.aggRuleOverrides[dpCode];
      } else {
        state.aggRuleOverrides[dpCode] = newRule;
      }
      if (newRule === 'CUSTOM') {
        state.customAggFormulas = state.customAggFormulas || {};
        if (!state.customAggFormulas[dpCode]) {
          const ctx = buildTaskVarContext(state, dpCode, null);
          state.customAggFormulas[dpCode] = getDefaultCustomFormula(ctx.items);
        }
      }
      state.entries.forEach(e => { if (e.dpCode === dpCode && e.entryMode === 'DELEGATED_AGG') e.delegateAggRule = newRule; });
      syncDelegatedParents(state.entries, state);
      showToast('已更新汇总规则为 ' + newRule + '，汇总台账已重算', 'success');
      render();
      break;
    }
    case 'edit-entry-weight': {
      const e = state.entries.find(x => x.id === target.dataset.entry);
      if (e) {
        const w = Number(target.value);
        e.aggWeight = Number.isFinite(w) && w > 0 ? w : 1;
        syncDelegatedParents(state.entries, state);
        showToast('已更新权重系数并重算', 'success');
        render();
      }
      break;
    }
    case 'toggle-sheetgen-input': {
      const inp = state.sheetGen.inputs?.find(i => i.id === target.dataset.inp);
      if (inp) { inp.checked = target.checked; render(); }
      break;
    }
    case 'sg-toggle-framework': {
      const code = target.dataset.code;
      const list = state.batch.selectedFrameworks || [];
      if (target.checked) {
        if (!list.includes(code)) state.batch.selectedFrameworks = [...list, code];
      } else {
        state.batch.selectedFrameworks = list.filter(x => x !== code);
      }
      render();
      break;
    }
    case 'sg-toggle-topic': {
      const sg = ensureSheetGenInitialized(state);
      const t = sg.config.materialityTopics.find(x => x.id === target.dataset.topic);
      if (t) { t.enabled = target.checked; render(); }
      break;
    }
    case 'sg-topic-quadrant': {
      const sg = ensureSheetGenInitialized(state);
      const t = sg.config.materialityTopics.find(x => x.id === target.dataset.topic);
      if (t) { t.quadrant = target.value; render(); }
      break;
    }
    case 'sg-toggle-rule': {
      const sg = ensureSheetGenInitialized(state);
      const key = target.dataset.key;
      if (key) { sg.config[key] = target.checked; render(); }
      break;
    }
    case 'sg-toggle-insight': {
      const sg = ensureSheetGenInitialized(state);
      const ins = sg.config.interviewInsights.find(x => x.id === target.dataset.id);
      if (ins) { ins.enabled = target.checked; render(); }
      break;
    }
    case 'sg-toggle-org': {
      const sg = ensureSheetGenInitialized(state);
      const oid = target.dataset.org;
      if (target.checked) {
        if (!sg.config.selectedOrgIds.includes(oid)) sg.config.selectedOrgIds = [...sg.config.selectedOrgIds, oid];
      } else {
        sg.config.selectedOrgIds = sg.config.selectedOrgIds.filter(x => x !== oid);
      }
      render();
      break;
    }
    case 'sg-toggle-dept': {
      const sg = ensureSheetGenInitialized(state);
      const did = target.dataset.dept;
      if (target.checked) {
        if (!sg.config.selectedDeptIds.includes(did)) sg.config.selectedDeptIds = [...sg.config.selectedDeptIds, did];
      } else {
        sg.config.selectedDeptIds = sg.config.selectedDeptIds.filter(x => x !== did);
      }
      render();
      break;
    }
    case 'sg-set-split': {
      const sg = ensureSheetGenInitialized(state);
      sg.config.splitStrategy = target.dataset.val;
      render();
      break;
    }
    case 'sg-edit-history': {
      const sg = ensureSheetGenInitialized(state);
      const rec = sg.config.historyRecords.find(h => h.dpCode === target.dataset.dp);
      if (rec && target.dataset.yr) {
        rec[target.dataset.yr] = target.value.trim();
        render();
      }
      break;
    }
    case 'picker-toggle-group': {
      const codes = (target.dataset.codes || '').split(',').filter(Boolean);
      if (target.checked) {
        state.ui.addPickerSelected = [...new Set([...(state.ui.addPickerSelected || []), ...codes])];
      } else {
        const rm = new Set(codes);
        state.ui.addPickerSelected = (state.ui.addPickerSelected || []).filter(c => !rm.has(c));
      }
      render();
      break;
    }
    case 'cf-set-pillar':
      state.ui.configFilter.pillar = target.dataset.val || 'ALL';
      state.ui.configFilter.topic = 'ALL';
      render();
      break;
    case 'cf-set-topic':
      state.ui.configFilter.topic = target.dataset.val || 'ALL';
      render();
      break;
    case 'cf-set-sheet':
      state.ui.configFilter.sheet = target.dataset.val || 'ALL';
      render();
      break;
    case 'cf-toggle-mtype': {
      const v = target.dataset.val;
      const arr = state.ui.configFilter.metricTypes || [];
      state.ui.configFilter.metricTypes = target.checked ? [...new Set([...arr, v])] : arr.filter(x => x !== v);
      render();
      break;
    }
    case 'cf-toggle-std': {
      const v = target.dataset.val;
      const arr = state.ui.configFilter.standards || [];
      state.ui.configFilter.standards = target.checked ? [...new Set([...arr, v])] : arr.filter(x => x !== v);
      render();
      break;
    }
    case 'cf-set-disclose':
      state.ui.configFilter.disclose = target.dataset.val || 'ALL';
      render();
      break;
    case 'sg-upload-history-file': {
      const file = target.files?.[0];
      if (!file) break;
      const sg = ensureSheetGenInitialized(state);
      sg.config.historyReport = { name: file.name, pageRef: '本地上传已解析', status: 'PARSED' };
      showToast('已替换历史报告为《' + file.name + '》', 'success');
      render();
      break;
    }
    case 'switch-sheet-plan': {
      const nextId = target.value;
      if (nextId === state.activeSheetPlanId) break;
      saveActiveSheetPlanSnapshot(state);
      const nextPlan = (state.sheetPlans || []).find(p => p.id === nextId);
      if (nextPlan) {
        state.activeSheetPlanId = nextPlan.id;
        applySheetPlanToState(state, nextPlan);
        showToast('已切换至收资表「' + nextPlan.year + ' - ' + nextPlan.name + '」', 'success');
        render();
      }
      break;
    }
    case 'catf-set-pillar':
      state.ui.addPickerFilter.pillar = target.dataset.val || 'ALL';
      render();
      break;
    case 'catf-set-sheet':
      state.ui.addPickerFilter.sheet = target.dataset.val || 'ALL';
      render();
      break;
    case 'catf-toggle-mtype': {
      const v = target.dataset.val;
      const arr = state.ui.addPickerFilter.metricTypes || [];
      state.ui.addPickerFilter.metricTypes = target.checked ? [...new Set([...arr, v])] : arr.filter(x => x !== v);
      render();
      break;
    }
    case 'catf-toggle-std': {
      const c = target.dataset.val;
      const arr = state.ui.addPickerFilter.selectedStandards || [];
      state.ui.addPickerFilter.selectedStandards = target.checked ? [...new Set([...arr, c])] : arr.filter(x => x !== c);
      render();
      break;
    }
    case 'sp-system-change': {
      const opt = target.options?.[target.selectedIndex];
      const inherited = opt?.dataset?.research || '';
      const resSel = document.getElementById('sp-research-id');
      if (resSel) resSel.value = inherited;
      break;
    }
    case 'catf-toggle-rat': {
      const c = target.dataset.val;
      const arr = state.ui.addPickerFilter.selectedRatings || [];
      state.ui.addPickerFilter.selectedRatings = target.checked ? [...new Set([...arr, c])] : arr.filter(x => x !== c);
      render();
      break;
    }
    case 'catf-toggle-ind': {
      const c = target.dataset.val;
      const arr = state.ui.addPickerFilter.selectedIndustries || [];
      state.ui.addPickerFilter.selectedIndustries = target.checked ? [...new Set([...arr, c])] : arr.filter(x => x !== c);
      render();
      break;
    }
    case 'switch-indicator-system': {
      const nextId = target.value;
      if (nextId === state.activeSystemId) break;
      saveActiveSystemSnapshot(state);
      const nextSys = (state.indicatorSystems || []).find(s => s.id === nextId);
      if (nextSys) {
        state.activeSystemId = nextSys.id;
        applySystemDataToState(state, nextSys);
        showToast('已切换至指标体系「' + nextSys.period + ' - ' + nextSys.name + '」', 'success');
        render();
      }
      break;
    }
    case 'sg-filter-rows': {
      state.ui.sheetGenRowFilter = target.value;
      render();
      break;
    }
    case 'sg-filter-collect': {
      state.ui.sheetGenCollectFilter = target.value || 'ALL';
      render();
      break;
    }
    case 'ind-toggle-sel': {
      const code = target.dataset.dp;
      const cur = state.ui.indicatorSelected || [];
      state.ui.indicatorSelected = target.checked
        ? [...new Set([...cur, code])]
        : cur.filter(x => x !== code);
      render();
      break;
    }
    case 'ind-toggle-branch':
    case 'ind-toggle-all': {
      const dps = (target.dataset.dps || '').split(',').map(s => s.trim()).filter(Boolean);
      const cur = new Set(state.ui.indicatorSelected || []);
      if (target.checked) {
        for (const c of dps) cur.add(c);
      } else {
        for (const c of dps) cur.delete(c);
      }
      state.ui.indicatorSelected = [...cur];
      render();
      break;
    }
    case 'sg-filter-master-dept': {
      state.ui.sheetGenMasterDeptFilter = target.value || 'ALL';
      state.ui.sheetGenSelectedRows = [];
      render();
      break;
    }
    case 'sg-change-row-dept': {
      const sg = ensureSheetGenInitialized(state);
      const rid = target.dataset.row;
      const targetSk = target.value;
      const row = (sg.rows || []).find(r => r.id === rid);
      if (!row || !targetSk || row.sheetKey === targetSk) break;
      if ((row.collectedAttachments || []).length > 0) {
        state.ui.modal = { type: 'sg_move_dept_confirm', rowId: rid, targetSheetKey: targetSk };
        render();
        break;
      }
      const targetDs = (sg.deptSheets || []).find(s => s.sheetKey === targetSk);
      moveSheetRowDepartment(state, rid, targetSk, true);
      showToast('已将「' + row.name + '」调整至「' + (targetDs?.deptName || '') + '」', 'success');
      render();
      break;
    }
    case 'sg-toggle-row-sel': {
      const rid = target.dataset.row;
      const cur = state.ui.sheetGenSelectedRows || [];
      state.ui.sheetGenSelectedRows = target.checked
        ? [...new Set([...cur, rid])]
        : cur.filter(x => x !== rid);
      render();
      break;
    }
    case 'sg-toggle-select-all': {
      const sg = ensureSheetGenInitialized(state);
      const previewSheet = state.ui.sheetGenPreviewTab || 'QUANT';
      const masterDeptFilter = state.ui.sheetGenMasterDeptFilter || 'ALL';
      const rowFilter = state.ui.sheetGenRowFilter || 'ALL';
      const kw = (state.ui.sheetGenKeyword || '').trim().toLowerCase();
      const visibleIds = (sg.rows || [])
        .filter(r => masterDeptFilter === 'ALL' || r.sheetKey === masterDeptFilter)
        .filter(r => r.sheetType === previewSheet)
        .filter(r => {
          if (rowFilter === 'AI_MODIFIED' && !r.aiModified) return false;
          if (rowFilter === 'HIGHLIGHT' && !r.isCustomHighlight) return false;
          if (rowFilter === 'NA' && !r.naPrejudgment) return false;
          if (rowFilter === 'WAIT_REVIEW' && !(r.parseStatus === 'PARSED' || r.parseStatus === 'WAIT_MANUAL')) return false;
          if (rowFilter === 'ADOPTED' && r.parseStatus !== 'ADOPTED') return false;
          if (rowFilter === 'UNUPLOADED' && ((r.collectedAttachments || []).length > 0 || r.parsedResult)) return false;
          if (kw && !(r.dpCode + ' ' + r.name + ' ' + r.deptName + ' ' + r.guidance + ' ' + r.sourceRefs).toLowerCase().includes(kw)) return false;
          return true;
        })
        .map(r => r.id);
      state.ui.sheetGenSelectedRows = target.checked ? visibleIds : [];
      render();
      break;
    }
    case 'ext-file-input': {
      const sg = ensureSheetGenInitialized(state);
      const row = (sg.rows || []).find(r => r.id === target.dataset.row);
      const files = [...(target.files || [])];
      if (!row || files.length === 0) break;
      row.collectedAttachments = row.collectedAttachments || [];
      for (const f of files) {
        const ext = (f.name.split('.').pop() || '').toUpperCase();
        const sizeKb = Math.max(12, Math.round((f.size || 128000) / 1024));
        row.collectedAttachments.push({
          id: 'ATT-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
          fileName: f.name,
          fileType: ext || 'FILE',
          sizeText: sizeKb >= 1024 ? ((sizeKb / 1024).toFixed(1) + ' MB') : (sizeKb + ' KB'),
          pageCount: 4,
          pageRef: '第 1 页 · 正文汇总',
          uploadedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          uploader: state.ui.externalPortal?.submitterName || row.deptName
        });
      }
      recomputeDeptSheetCounts(state);
      showToast('已添加 ' + files.length + ' 份本地附件', 'success');
      render();
      break;
    }
    case 'ext-toggle-na': {
      const sg = ensureSheetGenInitialized(state);
      const row = (sg.rows || []).find(r => r.id === target.dataset.row);
      if (row) {
        row.externalNaConfirmed = !!target.checked;
        render();
      }
      break;
    }
    case 'sra-change-sheet': {
      if (state.ui.modal?.type === 'sheet_row_add') {
        state.ui.modal.sheetType = target.value || 'QUANT';
        render();
      }
      break;
    }
    case 'aigen-toggle-std': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      const code = target.dataset.code;
      const arr = state.ui.modal.draft.standards || [];
      state.ui.modal.draft.standards = target.checked ? [...new Set([...arr, code])] : arr.filter(x => x !== code);
      render();
      break;
    }
    case 'aigen-toggle-rat': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      const code = target.dataset.code;
      const arr = state.ui.modal.draft.ratings || [];
      state.ui.modal.draft.ratings = target.checked ? [...new Set([...arr, code])] : arr.filter(x => x !== code);
      render();
      break;
    }
    case 'aigen-toggle-topic': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      const tid = target.dataset.topic;
      const arr = state.ui.modal.draft.topics || [];
      state.ui.modal.draft.topics = target.checked ? [...new Set([...arr, tid])] : arr.filter(x => x !== tid);
      render();
      break;
    }
    case 'aigen-set-industry': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      state.ui.modal.draft.industry = target.value;
      render();
      break;
    }
    case 'aigen-set-mode': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      state.ui.modal.draft.mode = target.value;
      render();
      break;
    }
    case 'aigen-set-research': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      const rid = target.value || '';
      const draft = state.ui.modal.draft;
      draft.researchProjectId = rid;
      if (rid) {
        const proj = UPSTREAM_RESEARCH_PROJECTS.find(p => p.id === rid);
        if (proj) {
          draft.standards = [...proj.standards];
          draft.ratings = [...proj.ratings];
          draft.industry = proj.industry || 'ALL';
        }
      } else {
        draft.standards = [];
        draft.ratings = [];
        draft.industry = 'ALL';
      }
      render();
      break;
    }
    case 'aigen-set-materiality': {
      if (state.ui.modal?.type !== 'ai_gen_indicators') break;
      const mid = target.value || '';
      const draft = state.ui.modal.draft;
      draft.materialityAnalysisId = mid;
      if (mid) {
        const mat = UPSTREAM_MATERIALITY_ANALYSES.find(m => m.id === mid);
        draft.topics = mat ? [...mat.topics] : [];
      } else {
        draft.topics = [];
      }
      render();
      break;
    }
    case 'pick-evidence-file': {
      const file = target.files?.[0];
      if (!file) break;
      const nameEl = document.getElementById('up-ev-name');
      const catEl = document.getElementById('up-ev-cat');
      if (nameEl) nameEl.value = file.name;
      if (catEl) {
        if (/光伏/.test(file.name)) catEl.value = '光伏结算单';
        else if (/危废|联单/.test(file.name)) catEl.value = '危废联单';
        else if (/ISO|证书/i.test(file.name)) catEl.value = 'ISO证书';
        else if (/制度|方案|PPT|案例/i.test(file.name)) catEl.value = '制度与案例';
        else if (/电费|供电|结算/.test(file.name)) catEl.value = '电费结算单';
      }
      break;
    }
    case 'upload-excel-file': {
      const file = target.files?.[0];
      if (!file) break;
      const pkgId = target.dataset.pkg;
      const pkgEntries = state.entries.filter(e => e.packageId === pkgId && e.sheetType === 'QUANT' && e.entryMode === 'DIRECT_FILL');
      const previewRows = pkgEntries.slice(0, 3).map((e, idx) => {
        const dp = getEffectiveDp(state, e.dpCode);
        const val = idx === 0 ? '215.4' : idx === 1 ? '386.2' : '29.5';
        return {
          rowNo: idx + 2,
          entryId: e.id,
          name: `${dp.name}（${e.orgName}）`,
          raw: `${val} ${e.stdUnit || dp.stdUnit || ''}`.trim(),
          std: `${val} ${e.stdUnit || dp.stdUnit || ''}`.trim(),
          numVal: Number(val),
          level: 'OK',
          msg: '校验通过'
        };
      });
      if (previewRows.length === 0) {
        previewRows.push({ rowNo: 2, name: '外购电力消耗量', raw: '215.4 万kWh', std: '215.4 万kWh', numVal: 215.4, level: 'OK', msg: '校验通过' });
      }
      state.ui.excelPreview = {
        fileName: file.name,
        passCount: previewRows.length,
        warnCount: 0,
        errCount: 0,
        rows: previewRows
      };
      render();
      break;
    }
    case 'toggle-ledger-preview':
      state.ui.ledgerPreviewMode = target.checked;
      render();
      break;
    case 'boss-ind-field': {
      if (!state.ui.modal || (state.ui.modal.type !== 'custom_metric' && state.ui.modal.type !== 'indicator_edit')) break;
      const draft = readBossIndicatorForm('boss-ind');
      const field = target.dataset.field;
      if (field === 'topicId') {
        const refL2 = MASTER_DATAPOINTS.find(d => d.level2Id === draft.topicId);
        if (refL2) {
          draft.esgDimension = refL2.pillar === 'S' ? 2 : refL2.pillar === 'G' ? 3 : 1;
        }
      } else if (field === 'indicatorNature') {
        if (draft.indicatorNature === 2 && draft.indicatorType === 2) {
          draft.indicatorType = 3;
          draft.aggRule = 'CONCAT';
        } else if (draft.indicatorNature === 1 && draft.indicatorType === 3) {
          draft.indicatorType = 2;
          draft.unitType = draft.unitType || 1;
          draft.aggRule = 'SUM';
        }
      } else if (field === 'indicatorType') {
        if (draft.indicatorType === 2) {
          draft.unitType = draft.unitType || 1;
          draft.fillWay = draft.fillWay ?? 0;
          draft.yearSummary = draft.yearSummary ?? 0;
          draft.subCompanySummary = draft.subCompanySummary ?? 0;
        }
      } else if (field === 'unitType') {
        if (draft.unitType === 3) {
          draft.stdUnit = '%';
          draft.yearSummary = 2;
          draft.subCompanySummary = 1;
          draft.aggRule = 'AVG';
        }
      }
      draft.standardCodes = draft.selectedFrames;
      state.ui.modal.draft = draft;
      render();
      break;
    }
  }
});

document.addEventListener('input', (ev) => {
  const target = ev.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  if (action === 'config-keyword') {
    state.ui.configFilter.keyword = target.value;
    render();
    const el = document.querySelector('[data-action="config-keyword"]');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    return;
  }

  if (action === 'picker-keyword') {
    state.ui.addPickerFilter.keyword = target.value;
    render();
    const el = document.querySelector('[data-action="picker-keyword"]');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    return;
  }

  if (action === 'dispatch-keyword') {
    state.ui.dispatchFilter = { ...(state.ui.dispatchFilter || {}), keyword: target.value };
    render();
    const el = document.querySelector('[data-action="dispatch-keyword"]');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    return;
  }

  if (action === 'sg-search-rows') {
    state.ui.sheetGenKeyword = target.value;
    render();
    const el = document.querySelector('[data-action="sg-search-rows"]');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    return;
  }

  if (action === 'ext-edit-manual-val') {
    const sg = ensureSheetGenInitialized(state);
    const row = (sg.rows || []).find(r => r.id === target.dataset.row);
    if (row) row.externalManualValue = target.value;
    return;
  }

  if (action === 'ext-edit-note') {
    const sg = ensureSheetGenInitialized(state);
    const row = (sg.rows || []).find(r => r.id === target.dataset.row);
    if (row) row.externalNote = target.value;
    return;
  }

  if (action === 'ext-edit-na-reason') {
    const sg = ensureSheetGenInitialized(state);
    const row = (sg.rows || []).find(r => r.id === target.dataset.row);
    if (row) row.externalNaReason = target.value;
    return;
  }

  if (action === 'qa-input') {
    state.ui.qaDraft = target.value;
    return;
  }

  if (action === 'edit-raw-val') {
    const e = state.entries.find(x => x.id === target.dataset.entry);
    if (!e) return;
    e.rawValue = target.value;
    const check = validateNumericInput(e.rawValue, e.rawUnit, e.stdUnit, e.history2025);
    if (!check.valid) {
      state.ui.fieldErrors[e.id] = check.error;
    } else {
      delete state.ui.fieldErrors[e.id];
      e.stdValue = check.stdValue; e.yoyAlert = check.yoyAlert;
      if (e.auditStatus === 'UNFILLED' || e.auditStatus === 'REJECTED') e.auditStatus = 'DRAFT';
      syncDelegatedParents(state.entries, state);
    }
    return;
  }

  if (action === 'edit-period-val') {
    const e = state.entries.find(x => x.id === target.dataset.entry);
    const pKey = target.dataset.period;
    if (!e || !pKey) return;
    e.periodValues = e.periodValues || {};
    e.periodValues[pKey] = target.value.trim();
    recomputeEntryFromPeriods(state, e);
    if (e.auditStatus === 'UNFILLED' || e.auditStatus === 'REJECTED') e.auditStatus = 'DRAFT';
    syncDelegatedParents(state.entries, state);
    return;
  }

  if (action === 'edit-qual-text') {
    const e = state.entries.find(x => x.id === target.dataset.entry);
    if (e) { e.qualResponse = target.value; if (e.auditStatus === 'UNFILLED') e.auditStatus = 'DRAFT'; }
    return;
  }

  if (action === 'edit-na-reason') {
    const e = state.entries.find(x => x.id === target.dataset.entry);
    if (e) { e.naReason = target.value; if (e.auditStatus === 'UNFILLED') e.auditStatus = 'DRAFT'; }
    return;
  }

  if (action === 'edit-manual-agg') {
    const dpCode = target.dataset.dp;
    state.manualAggValues[dpCode] = target.value;
    syncDelegatedParents(state.entries, state);
    return;
  }

  if (action === 'edit-custom-agg-formula') {
    const dpCode = target.dataset.dp;
    state.customAggFormulas = state.customAggFormulas || {};
    state.customAggFormulas[dpCode] = target.value;
    return;
  }
});

document.addEventListener('blur', (ev) => {
  const target = ev.target.closest('[data-action="edit-raw-val"], [data-action="edit-period-val"], [data-action="edit-manual-agg"], [data-action="edit-custom-agg-formula"]');
  if (target) render();
}, true);

render();
