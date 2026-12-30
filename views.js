import {
  STATIC_FAQ,
  MASTER_DATAPOINTS,
  REGULATORY_CATALOG,
  DISCLOSURE_CATALOG,
  STANDARD_CATALOG,
  RATING_SYSTEMS,
  INDUSTRY_CATALOG,
  FRAMEWORKS,
  UPSTREAM_RESEARCH_PROJECTS,
  AGG_RULE_OPTIONS,
  COLLECT_CYCLE_OPTIONS,
  dpMatchesFrameworkCode,
  dpMatchesIndustryCode,
  getDpSasbIndustries
} from './data.js';
import {
  getMasterDp,
  getEffectiveDp,
  getEffectiveAggRule,
  getEffectiveCollectCycle,
  getEffectiveTimeAggRule,
  getCycleLabel,
  getTimeAggLabel,
  computeEntryPeriodStats,
  computePackageMetrics,
  computeGroupLedger,
  computeMatrixBoard,
  getLeafEntries,
  computeDispatchPreview
} from './engine.js';
import {
  ensureSheetGenInitialized,
  estimateSheetGenOutput,
  getSheetGenLinkedSystemInfo,
  getSuggestedAttachmentsForRow
} from './sheetgen_engine.js';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderRing(percent, size, strokeWidth, color) {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const offset = c * (1 - clamped / 100);
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" class="progress-ring">' +
    '<circle cx="' + (size / 2) + '" cy="' + (size / 2) + '" r="' + r + '" fill="none" stroke="#ebedf0" stroke-width="' + strokeWidth + '" />' +
    '<circle cx="' + (size / 2) + '" cy="' + (size / 2) + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + strokeWidth + '" stroke-linecap="round" ' +
    'stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '" transform="rotate(-90 ' + (size / 2) + ' ' + (size / 2) + ')" />' +
    '</svg>';
}

export function auditPill(status) {
  switch (status) {
    case 'UNFILLED': return '<span class="pill-status pill-danger">未填报</span>';
    case 'DRAFT': return '<span class="pill-status pill-warn">填报中</span>';
    case 'SUBMITTED': return '<span class="pill-status pill-warn">待审核</span>';
    case 'L1_APPROVED': return '<span class="pill-status pill-info">初审通过</span>';
    case 'FINAL_APPROVED': return '<span class="pill-status pill-success">已完成</span>';
    case 'REJECTED': return '<span class="pill-status pill-danger">已退回</span>';
    default: return '<span class="pill-status pill-neutral">' + esc(status) + '</span>';
  }
}

export function packagePill(status) {
  switch (status) {
    case 'NOT_STARTED': return '<span class="pill-status pill-danger">未开始</span>';
    case 'IN_PROGRESS': return '<span class="pill-status pill-warn">填报中</span>';
    case 'PENDING_REVIEW': return '<span class="pill-status pill-warn">待审核</span>';
    case 'PARTIAL_REJECTED': return '<span class="pill-status pill-danger">局部退回</span>';
    case 'COMPLETED': return '<span class="pill-status pill-info">已完成</span>';
    default: return '<span class="pill-status pill-neutral">' + esc(status) + '</span>';
  }
}

export function priorityPill(p) {
  if (p === 'HIGHLIGHT') return '<span class="pill-status pill-success">亮点</span>';
  return '';
}

export function cyclePill(cycle) {
  if (cycle === 'MONTHLY') return '<span class="pill-status pill-info">月度</span>';
  if (cycle === 'QUARTERLY') return '<span class="pill-status pill-warn">季度</span>';
  return '<span class="pill-status pill-neutral">年度</span>';
}

export function evidencePill(st) {
  if (st === 'READY') return '<span class="pill-status pill-success">底稿齐备</span>';
  if (st === 'ALERT') return '<span class="pill-status pill-danger">证书异常</span>';
  if (st === 'MISSING') return '<span class="pill-status pill-warn">缺底稿</span>';
  return '<span class="pill-status pill-neutral">无需附件</span>';
}

const PILLAR_GROUPS = [
  { key: 'M1', pillar: 'E', title: '环境（E）', color: '#3AB86E' },
  { key: 'M2', pillar: 'S', title: '社会（S）', color: '#F0D56C' },
  { key: 'M3', pillar: 'G', title: '治理（G）', color: '#6E9FDA' }
];

export function renderStateGuard(state, pageKey) {
  if (state.ui.viewState === 'error_network') {
    return '<div class="empty-panel" data-testid="state-error-network">' +
      '<div class="empty-graphic danger"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div>' +
      '<div class="empty-title">数据加载失败，请检查网络或重试</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="retry-normal">重新加载</button><button class="btn" data-action="open-offline-help">导出本地离线模板</button></div>' +
      '</div>';
  }

  if (state.ui.viewState === 'empty') {
    const map = {
      sheetgen: { title: '当前尚未生成分部门 ESG 收资表', cta: '立即生成分部门收资表', act: 'restore-normal' },
      indicators: { title: '当前披露周期暂无 ESG 指标体系', cta: '新建 ESG 指标体系', act: 'restore-normal' },
      dispatch: { title: '当前暂无指标分派与拆单规则', cta: '前往指标体系管理', act: 'go-route-indicators' },
      tasks: { title: '当前暂未发起填报任务', cta: '前往责任拆单发起填报', act: 'go-route-dispatch' },
      matrix: { title: '当前暂无可追踪的部门进度矩阵', cta: '前往任务填报管理', act: 'go-route-tasks' },
      review: { title: '当前暂无待审核的数据行', cta: '前往任务填报管理', act: 'go-route-tasks' },
      evidences: { title: '当前暂无已上传的原始证明底稿', cta: '上传原始证明底稿', act: 'open-upload-evidence' },
      summary: { title: '当前暂无可汇总的 ESG 数据', cta: '前往任务填报管理', act: 'go-route-tasks' }
    };
    const cfg = map[pageKey] || map.indicators;
    return '<div class="empty-panel" data-testid="state-empty-' + pageKey + '">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>' +
      '<div class="empty-title">' + cfg.title + '</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="' + cfg.act + '">' + cfg.cta + '</button></div>' +
      '</div>';
  }

  if (state.ui.viewState === 'initial') {
    return '<div class="empty-panel" data-testid="state-initial">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 12l2 2 4-4"/></svg></div>' +
      '<div class="empty-title">初始化 ' + esc(state.batch.reportYear) + ' 年度 ESG 指标体系与收资批次</div>' +
      '<div class="wizard-steps">' +
        '<div class="wizard-step"><div class="wizard-num">1</div><strong>确认披露准则与边界</strong><span class="col-label">' + esc(state.batch.companyName) + ' · ' + state.batch.orgs.length + ' 个法人主体</span></div>' +
        '<div class="wizard-step"><div class="wizard-num">2</div><strong>生成指标并完成责任拆单</strong><span class="col-label">按（主体 × 部门 × 切片）自动防重</span></div>' +
        '<div class="wizard-step"><div class="wizard-num">3</div><strong>下发部门收资任务包</strong><span class="col-label">支持在线协同与双 Sheet 离线回传</span></div>' +
      '</div>' +
      '<div class="inline-gap">' +
        '<button class="btn btn-primary" data-action="init-generate-batch">按标准字典生成</button>' +
        (state.ui.aiEnabled ? '<button class="btn btn-ai" data-action="init-generate-with-ai">叠加 AI 访谈建议生成</button>' : '') +
      '</div></div>';
  }

  return '';
}

function groupMetricsByDp(state) {
  const leafEntries = getLeafEntries(state.entries || []);
  const plansMap = state.dispatchPlans || {};
  const codeList = (state.companyIndicators && state.companyIndicators.length > 0)
    ? state.companyIndicators.slice()
    : [...new Set(leafEntries.map(e => e.dpCode))];

  for (const e of leafEntries) {
    if (!codeList.includes(e.dpCode)) codeList.push(e.dpCode);
  }

  return codeList.map(dpCode => {
    const dp = getEffectiveDp(state, dpCode);
    const entryItems = leafEntries.filter(e => e.dpCode === dpCode);
    const planItems = plansMap[dpCode] || [];
    const items = planItems.length > 0 ? planItems : entryItems;
    const depts = [...new Set(items.map(i => i.deptName).filter(Boolean))];
    const orgs = [...new Set(items.map(i => i.orgName).filter(Boolean))];
    const priority = entryItems.some(i => i.priority === 'P0') ? 'P0' : (entryItems[0]?.priority || 'P1');
    const assigned = planItems.length > 0;
    const published = entryItems.length > 0;
    return { dpCode, dp, items, planItems, entryItems, depts, orgs, priority, assigned, published };
  });
}
/* ============================================================================
 * 菜单：ESG指标体系管理（/ESG/management）
 * 1. 真实空状态初始化：支持手动逐条添加（字典选取或自定义）、AI 一键生成、标准模板导入
 * 2. 下拉筛选条件（无多余准则标签）
 * 3. 三级层级下钻 + 单行紧凑展示，左列指标名称与右列操作（详情）固定，中间左右滚动
 * ============================================================================ */
export function getFilteredCatalogDps(state) {
  const pf = state.ui.addPickerFilter || {
    selectedStandards: [],
    selectedRatings: [],
    selectedIndustries: [],
    matchMode: 'OR',
    sheet: 'ALL',
    onlyUnadded: false,
    keyword: ''
  };
  const selStd = pf.selectedStandards || [];
  const selRat = pf.selectedRatings || [];
  const selInd = pf.selectedIndustries || [];
  const matchMode = pf.matchMode || 'OR';
  const existingCodes = new Set([...(state.companyIndicators || []), ...(state.entries || []).map(e => e.dpCode)]);
  let list = MASTER_DATAPOINTS.slice();

  const totalPickedFilters = selStd.length + selRat.length + selInd.length;
  if (totalPickedFilters > 0) {
    if (matchMode === 'AND') {
      list = list.filter(d =>
        selStd.every(c => dpMatchesFrameworkCode(d, c)) &&
        selRat.every(c => dpMatchesFrameworkCode(d, c)) &&
        selInd.every(c => dpMatchesIndustryCode(d, c))
      );
    } else {
      // OR（并集去重，适合同时遵循多套标准/评级的企业：命中任一标准或评级即纳入；若同时勾选了行业则在行业维度内交叉过滤）
      list = list.filter(d => {
        const hasStdOrRat = selStd.length + selRat.length > 0;
        const stdRatOk = !hasStdOrRat ||
          selStd.some(c => dpMatchesFrameworkCode(d, c)) ||
          selRat.some(c => dpMatchesFrameworkCode(d, c));
        const indOk = selInd.length === 0 || selInd.some(c => dpMatchesIndustryCode(d, c));
        return stdRatOk && indOk;
      });
    }
  }

  if (pf.pillar && pf.pillar !== 'ALL') list = list.filter(d => d.pillar === pf.pillar);
  if (pf.topic && pf.topic !== 'ALL') list = list.filter(d => (d.level2Id || d.topicId) === pf.topic);
  if (pf.sheet && pf.sheet !== 'ALL') list = list.filter(d => d.sheetType === pf.sheet);
  if ((pf.metricTypes || []).length > 0) {
    const mtSet = new Set(pf.metricTypes);
    list = list.filter(d => mtSet.has(d.indicatorCategory || d.metricType || ''));
  }
  if (pf.onlyUnadded) list = list.filter(d => !existingCodes.has(d.dpCode));
  if (pf.keyword) {
    const kw = pf.keyword.toLowerCase();
    list = list.filter(d =>
      d.name.toLowerCase().includes(kw) ||
      d.dpCode.toLowerCase().includes(kw) ||
      (d.level2 || d.topicName || '').toLowerCase().includes(kw) ||
      (d.level3 || d.subGroup || '').toLowerCase().includes(kw) ||
      (d.level4 || '').toLowerCase().includes(kw) ||
      (d.clauses || []).some(c => c.toLowerCase().includes(kw))
    );
  }
  return list;
}

function renderIndicatorCatalogView(state) {
  const pf = state.ui.addPickerFilter || {
    selectedStandards: [],
    selectedRatings: [],
    selectedIndustries: [],
    matchMode: 'OR',
    sheet: 'ALL',
    metricTypes: [],
    onlyUnadded: false,
    keyword: ''
  };
  const selStd = pf.selectedStandards || [];
  const selRat = pf.selectedRatings || [];
  const selInd = pf.selectedIndustries || [];
  const matchMode = pf.matchMode || 'OR';
  const totalPickedFilters = selStd.length + selRat.length + selInd.length;
  const openGroups = state.ui.catalogOpenGroups || ['regulatory', 'disclosure', 'rating', 'industry'];
  const existingCodes = new Set([...(state.companyIndicators || []), ...(state.entries || []).map(e => e.dpCode)]);
  const selectedCodes = (state.ui.addPickerSelected || []).filter(c => !existingCodes.has(c));
  const selectedSet = new Set(selectedCodes);
  const filtered = getFilteredCatalogDps(state);
  const selectableFiltered = filtered.filter(d => !existingCodes.has(d.dpCode));
  const allFilteredChecked = selectableFiltered.length > 0 && selectableFiltered.every(d => selectedSet.has(d.dpCode));
  const stdNameMap = Object.fromEntries(STANDARD_CATALOG.map(s => [s.code, s.shortName || s.name]));
  const ratingNameMap = Object.fromEntries(RATING_SYSTEMS.map(r => [r.code, r.shortName || r.name]));
  const industryNameMap = Object.fromEntries(INDUSTRY_CATALOG.map(i => [i.code, i.name]));

  const countStat = (items) => {
    const total = items.length;
    const picked = items.filter(d => selectedSet.has(d.dpCode)).length;
    const unadded = items.filter(d => !existingCodes.has(d.dpCode)).length;
    return { total, picked, unadded };
  };

  const regItems = REGULATORY_CATALOG.map(s => {
    const items = MASTER_DATAPOINTS.filter(d => dpMatchesFrameworkCode(d, s.code));
    return { dim: 'standard', key: s.code, label: s.shortName || s.name, fullLabel: s.name, checked: selStd.includes(s.code), ...countStat(items) };
  });
  const discItems = DISCLOSURE_CATALOG.map(s => {
    const items = MASTER_DATAPOINTS.filter(d => dpMatchesFrameworkCode(d, s.code));
    return { dim: 'standard', key: s.code, label: s.shortName || s.name, fullLabel: s.name, checked: selStd.includes(s.code), ...countStat(items) };
  });
  const ratingItems = RATING_SYSTEMS.map(r => {
    const items = MASTER_DATAPOINTS.filter(d => dpMatchesFrameworkCode(d, r.code));
    return { dim: 'rating', key: r.code, label: r.shortName || r.name, fullLabel: r.name, checked: selRat.includes(r.code), ...countStat(items) };
  });
  const indItems = INDUSTRY_CATALOG.map(i => {
    const items = MASTER_DATAPOINTS.filter(d => dpMatchesIndustryCode(d, i.code));
    return { dim: 'industry', key: i.code, label: i.name, fullLabel: i.name, checked: selInd.includes(i.code), ...countStat(items) };
  });
  const navSections = [
    { dim: 'regulatory', title: '监管与合规要求', items: regItems },
    { dim: 'disclosure', title: '披露准则/框架', items: discItems },
    { dim: 'rating', title: '评级与评价体系', items: ratingItems },
    { dim: 'industry', title: '适用行业（SASB 11大类）', items: indItems }
  ];

  const allStat = countStat(MASTER_DATAPOINTS);
  const hasSubFilters = totalPickedFilters > 0 || (pf.sheet && pf.sheet !== 'ALL') || (pf.metricTypes || []).length > 0 || pf.onlyUnadded || !!pf.keyword;

  const activeFilterChips = [
    ...selStd.map(c => ({ dim: 'standard', key: c, label: stdNameMap[c] || c })),
    ...selRat.map(c => ({ dim: 'rating', key: c, label: ratingNameMap[c] || c })),
    ...selInd.map(c => ({ dim: 'industry', key: c, label: industryNameMap[c] || c }))
  ];

  const headerHtml = '<div class="page-header">' +
    '<div class="page-header-left">' +
      '<button class="btn btn-sm" data-action="close-indicator-catalog">← 返回指标体系</button>' +
    '</div>' +
  '</div>';

  const treeHtml = '<aside class="catalog-tree-pane" data-testid="catalog-tree-pane">' +
    '<div class="catalog-tree-list">' +
      '<button class="catalog-tree-node ' + (totalPickedFilters === 0 ? 'active' : '') + '" data-action="picker-select-node" data-dim="standard" data-key="ALL">' +
        '<span class="catalog-node-name">全部指标</span>' +
        '<span class="catalog-node-meta">' + (allStat.picked > 0 ? '<em class="picked">+' + allStat.picked + '</em>' : '') + '<span>' + allStat.total + '</span></span>' +
      '</button>' +
      navSections.map(sec => {
        const isOpen = openGroups.includes(sec.dim);
        return '<div class="catalog-nav-group" data-group="' + sec.dim + '">' +
          '<button class="catalog-group-head" data-action="picker-toggle-nav-group" data-dim="' + sec.dim + '">' +
            '<span>' + sec.title + '</span>' +
            '<span class="catalog-group-arrow ' + (isOpen ? 'open' : '') + '">▸</span>' +
          '</button>' +
          (isOpen ? '<div class="catalog-group-items">' +
            sec.items.map(item => {
              return '<button class="catalog-tree-node ' + (item.checked ? 'active' : '') + '" data-action="picker-select-node" data-dim="' + item.dim + '" data-key="' + esc(item.key) + '">' +
                '<span class="inline-gap" style="gap:7px;min-width:0;flex:1;">' +
                  '<input type="checkbox" ' + (item.checked ? 'checked' : '') + ' style="pointer-events:none;flex-shrink:0;" tabindex="-1" />' +
                  '<span class="catalog-node-name" title="' + esc(item.fullLabel) + '">' + esc(item.label) + '</span>' +
                '</span>' +
                '<span class="catalog-node-meta">' + (item.picked > 0 ? '<em class="picked">+' + item.picked + '</em>' : '') + '<span>' + item.total + '</span></span>' +
              '</button>';
            }).join('') +
          '</div>' : '') +
        '</div>';
      }).join('') +
    '</div>' +
  '</aside>';

  // 构建企业通用 ESG 指标汇总清单五级树结构（一级 E/S/G → 二级议题 → 三级模块 → 四级披露项 → 五级原子指标）
  const collapsedSet = new Set(state.ui.catalogCollapsedNodes || []);
  const allTreeNodeKeys = [];
  const treeRowsHtml = PILLAR_GROUPS.map(grp => {
    const grpDps = filtered.filter(d => d.pillar === grp.pillar);
    if (grpDps.length === 0) return '';
    const l1Key = 'L1:' + grp.key;
    allTreeNodeKeys.push(l1Key);
    const l1Open = !collapsedSet.has(l1Key);
    const l1Selectable = grpDps.filter(d => !existingCodes.has(d.dpCode));
    const l1Checked = l1Selectable.length > 0 && l1Selectable.every(d => selectedSet.has(d.dpCode));

    const byL2 = new Map();
    for (const d of grpDps) {
      const l2Id = d.level2Id || d.topicId || (grp.pillar + '1');
      const l2Name = d.level2 || d.topicName || '综合议题';
      if (!byL2.has(l2Id)) byL2.set(l2Id, { id: l2Id, name: l2Name, byL3: new Map(), dps: [] });
      const l2 = byL2.get(l2Id);
      l2.dps.push(d);

      const l3Id = d.level3Id || (l2Id + '.1');
      const l3Name = d.level3 || d.subGroup || '通用分类';
      if (!l2.byL3.has(l3Id)) l2.byL3.set(l3Id, { id: l3Id, name: l3Name, byL4: new Map(), dps: [] });
      const l3 = l2.byL3.get(l3Id);
      l3.dps.push(d);

      const l4Id = d.level4Id || d.dpCode;
      const l4Name = d.level4 || d.name;
      if (!l3.byL4.has(l4Id)) l3.byL4.set(l4Id, { id: l4Id, name: l4Name, dps: [] });
      l3.byL4.get(l4Id).dps.push(d);
    }

    let html = '<tr class="group-row-' + grp.key + '" data-level="1">' +
      '<td class="sticky-col-check" style="text-align:center;"><input type="checkbox" ' + (l1Checked ? 'checked' : '') + ' ' + (l1Selectable.length === 0 ? 'disabled' : '') + ' data-action="picker-toggle-group" data-codes="' + esc(l1Selectable.map(x => x.dpCode).join(',')) + '" /></td>' +
      '<td class="sticky-col-name"><div class="tree-cell">' +
        '<button class="expand-btn" data-action="picker-toggle-tree" data-node="' + esc(l1Key) + '">' + (l1Open ? '−' : '+') + '</button>' +
        '<span>' + grp.title + '</span>' +
        '<span class="code-mono">（' + grpDps.length + '）</span>' +
      '</div></td>' +
      '<td colspan="7"></td>' +
      '<td class="sticky-col-right" style="background:inherit;"></td>' +
    '</tr>';

    if (!l1Open) return html;

    for (const l2 of byL2.values()) {
      const l2Key = 'L2:' + l2.id;
      allTreeNodeKeys.push(l2Key);
      const l2Open = !collapsedSet.has(l2Key);
      const l2Sel = l2.dps.filter(d => !existingCodes.has(d.dpCode));
      const l2Checked = l2Sel.length > 0 && l2Sel.every(d => selectedSet.has(d.dpCode));
      html += '<tr class="topic-row level2-row" data-level="2">' +
        '<td class="sticky-col-check" style="text-align:center;background:#fafcfd;"><input type="checkbox" ' + (l2Checked ? 'checked' : '') + ' ' + (l2Sel.length === 0 ? 'disabled' : '') + ' data-action="picker-toggle-group" data-codes="' + esc(l2Sel.map(x => x.dpCode).join(',')) + '" /></td>' +
        '<td class="sticky-col-name" style="background:#fafcfd;"><div class="tree-indent-1">' +
          '<div class="tree-guide l1"></div>' +
          '<button class="expand-btn" data-action="picker-toggle-tree" data-node="' + esc(l2Key) + '">' + (l2Open ? '−' : '+') + '</button>' +
          '<span class="cell-ellipsis" style="max-width:210px;" title="' + esc(l2.name) + '">' + esc(l2.name) + '</span>' +
          '<span class="code-mono">（' + l2.dps.length + '）</span>' +
        '</div></td>' +
        '<td colspan="7"></td>' +
        '<td class="sticky-col-right" style="background:#fafcfd;"></td>' +
      '</tr>';

      if (!l2Open) continue;

      for (const l3 of l2.byL3.values()) {
        const l3Key = 'L3:' + l3.id;
        allTreeNodeKeys.push(l3Key);
        const l3Open = !collapsedSet.has(l3Key);
        const l3Sel = l3.dps.filter(d => !existingCodes.has(d.dpCode));
        const l3Checked = l3Sel.length > 0 && l3Sel.every(d => selectedSet.has(d.dpCode));
        html += '<tr class="level3-row" data-level="3">' +
          '<td class="sticky-col-check" style="text-align:center;background:#fcfefe;"><input type="checkbox" ' + (l3Checked ? 'checked' : '') + ' ' + (l3Sel.length === 0 ? 'disabled' : '') + ' data-action="picker-toggle-group" data-codes="' + esc(l3Sel.map(x => x.dpCode).join(',')) + '" /></td>' +
          '<td class="sticky-col-name" style="background:#fcfefe;"><div class="tree-indent-2">' +
            '<div class="tree-guide l2"></div>' +
            '<button class="expand-btn" data-action="picker-toggle-tree" data-node="' + esc(l3Key) + '">' + (l3Open ? '−' : '+') + '</button>' +
            '<span class="cell-ellipsis" style="max-width:195px;" title="' + esc(l3.name) + '">' + esc(l3.name) + '</span>' +
            '<span class="code-mono">（' + l3.dps.length + '）</span>' +
          '</div></td>' +
          '<td colspan="7"></td>' +
          '<td class="sticky-col-right" style="background:#fcfefe;"></td>' +
        '</tr>';

        if (!l3Open) continue;

        for (const l4 of l3.byL4.values()) {
          const l4Key = 'L4:' + l4.id;
          allTreeNodeKeys.push(l4Key);
          const l4Open = !collapsedSet.has(l4Key);
          const l4Sel = l4.dps.filter(d => !existingCodes.has(d.dpCode));
          const l4Checked = l4Sel.length > 0 && l4Sel.every(d => selectedSet.has(d.dpCode));
          html += '<tr class="level4-row" data-level="4">' +
            '<td class="sticky-col-check" style="text-align:center;background:#ffffff;"><input type="checkbox" ' + (l4Checked ? 'checked' : '') + ' ' + (l4Sel.length === 0 ? 'disabled' : '') + ' data-action="picker-toggle-group" data-codes="' + esc(l4Sel.map(x => x.dpCode).join(',')) + '" /></td>' +
            '<td class="sticky-col-name" style="background:#ffffff;"><div class="tree-indent-3">' +
              '<div class="tree-guide l3"></div>' +
              '<button class="expand-btn" data-action="picker-toggle-tree" data-node="' + esc(l4Key) + '">' + (l4Open ? '−' : '+') + '</button>' +
              '<span class="cell-ellipsis" style="max-width:185px;" title="' + esc(l4.name) + '">' + esc(l4.name) + '</span>' +
              '<span class="code-mono">（' + l4.dps.length + '）</span>' +
            '</div></td>' +
            '<td colspan="7"></td>' +
            '<td class="sticky-col-right" style="background:#ffffff;"></td>' +
          '</tr>';

          if (!l4Open) continue;

          html += l4.dps.map(d => {
            const added = existingCodes.has(d.dpCode);
            const checked = added || selectedSet.has(d.dpCode);
            const allR = (d.ratingCodes || []).map(c => ratingNameMap[c] || c);
            const rLabels = allR.slice(0, 1);
            const rMore = Math.max(0, allR.length - 1);
            const sasbInds = getDpSasbIndustries(d).map(x => x.name);
            const iLabels = sasbInds.slice(0, 1);
            const iMore = Math.max(0, sasbInds.length - 1);
            const metricCat = d.indicatorCategory || d.metricType || (d.sheetType === 'QUANT' ? '数据绩效' : '管理方法');
            return '<tr data-level="5" class="' + (added ? 'row-added' : (checked ? 'row-picked' : '')) + '">' +
              '<td class="sticky-col-check" style="text-align:center;"><input type="checkbox" ' + (checked ? 'checked' : '') + ' ' + (added ? 'disabled' : '') + ' data-action="picker-toggle-one" data-dp="' + esc(d.dpCode) + '" /></td>' +
              '<td class="sticky-col-name"><div class="tree-indent-4">' +
                '<div class="tree-guide l4"></div>' +
                '<span class="cell-ellipsis name-text" style="max-width:205px;" title="' + esc(d.name + '（' + d.dpCode + '）') + '"><strong>' + esc(d.name) + '</strong></span>' +
                (added ? '<span class="pill-status pill-neutral">已添加</span>' : '') +
              '</div></td>' +
              '<td><span class="code-mono">' + esc(d.dpCode) + '</span></td>' +
              '<td><span class="nature-pill">' + (d.sheetType === 'QUANT' ? '定量' : '定性') + '</span></td>' +
              '<td><span class="cloud-tag">' + esc(metricCat) + '</span></td>' +
              '<td>' + (d.sheetType === 'QUANT' && d.stdUnit ? '<span class="code-mono">' + esc(d.stdUnit) + '</span>' : '<span class="col-label">-</span>') + '</td>' +
              '<td><div class="one-line-flex">' + (d.clauses?.[0] ? '<span class="cloud-tag">' + esc(d.clauses[0]) + '</span>' : '-') + ((d.clauses?.length || 0) > 1 ? '<span class="cloud-tag" title="' + esc(d.clauses.slice(1).join(' / ')) + '">+' + (d.clauses.length - 1) + '</span>' : '') + '</div></td>' +
              '<td><div class="one-line-flex">' + (rLabels.length > 0 ? rLabels.map(x => '<span class="cloud-tag">' + esc(x) + '</span>').join('') + (rMore > 0 ? '<span class="cloud-tag" title="' + esc(allR.slice(1).join(' / ')) + '">+' + rMore + '</span>' : '') : '<span class="col-label">—</span>') + '</div></td>' +
              '<td><div class="one-line-flex">' + (iLabels.length > 0 ? iLabels.map(x => '<span class="cloud-tag org">' + esc(x) + '</span>').join('') + (iMore > 0 ? '<span class="cloud-tag org" title="' + esc(sasbInds.slice(1).join(' / ')) + '">+' + iMore + '</span>' : '') : '<span class="col-label">—</span>') + '</div></td>' +
              '<td class="sticky-col-right"><button class="btn-link" data-action="open-catalog-indicator-detail" data-dp="' + esc(d.dpCode) + '">详情</button></td>' +
            '</tr>';
          }).join('');
        }
      }
    }
    return html;
  }).join('');

  const allCatalogExpanded = collapsedSet.size === 0;
  const openCatFilter = state.ui.openCatColFilter || null;
  const catFunnelSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18l-7 8.5V19l-4 2v-8.5L3 4z"/></svg>';
  const renderCatThFilter = (colKey, label, isActive, bodyHtml) =>
    '<div class="th-filter-wrap">' +
      '<span>' + label + '</span>' +
      '<button class="th-filter-btn ' + (isActive ? 'active' : '') + '" title="筛选' + label + '" data-action="toggle-cat-col-filter" data-col="' + colKey + '" data-testid="cat-th-filter-' + colKey + '">' + catFunnelSvg + '</button>' +
      (openCatFilter === colKey
        ? '<div class="th-filter-popover" data-testid="cat-popover-' + colKey + '">' +
            '<div class="th-filter-body">' + bodyHtml + '</div>' +
            '<div class="th-filter-foot">' +
              '<button class="btn-link" style="font-size:12px;" data-action="clear-cat-col-filter" data-col="' + colKey + '">重置</button>' +
              '<button class="btn btn-primary btn-sm" style="height:24px;padding:0 10px;font-size:12px;" data-action="close-cat-col-filter">确定</button>' +
            '</div>' +
          '</div>'
        : '') +
    '</div>';

  const catNameBody =
    '<div class="th-filter-sec">ESG 维度</div>' +
    [['ALL', '全部维度'], ['E', '环境 E'], ['S', '社会 S'], ['G', '治理 G']].map(([v, l]) =>
      '<label class="th-filter-opt"><input type="radio" name="catf-pillar" ' + ((pf.pillar || 'ALL') === v ? 'checked' : '') + ' data-action="catf-set-pillar" data-val="' + v + '" /><span>' + l + '</span></label>'
    ).join('');
  const catSheetBody = [['ALL', '全部'], ['QUANT', '定量'], ['QUAL', '定性']].map(([v, l]) =>
    '<label class="th-filter-opt"><input type="radio" name="catf-sheet" ' + ((pf.sheet || 'ALL') === v ? 'checked' : '') + ' data-action="catf-set-sheet" data-val="' + v + '" /><span>' + l + '</span></label>'
  ).join('');
  const catMetricTypeList = ['数据绩效', '管理方法', '目标', '培训', '负面清单'];
  const catMetricTypeBody = catMetricTypeList.map(cat =>
    '<label class="th-filter-opt"><input type="checkbox" ' + ((pf.metricTypes || []).includes(cat) ? 'checked' : '') + ' data-action="catf-toggle-mtype" data-val="' + esc(cat) + '" /><span>' + esc(cat) + '</span></label>'
  ).join('');
  const catStdBody = STANDARD_CATALOG.map(s =>
    '<label class="th-filter-opt"><input type="checkbox" ' + (selStd.includes(s.code) ? 'checked' : '') + ' data-action="catf-toggle-std" data-val="' + esc(s.code) + '" /><span>' + esc(s.shortName || s.name) + '</span></label>'
  ).join('');
  const catRatBody = RATING_SYSTEMS.map(r =>
    '<label class="th-filter-opt"><input type="checkbox" ' + (selRat.includes(r.code) ? 'checked' : '') + ' data-action="catf-toggle-rat" data-val="' + esc(r.code) + '" /><span>' + esc(r.shortName || r.name) + '</span></label>'
  ).join('');
  const catIndBody = INDUSTRY_CATALOG.map(i =>
    '<label class="th-filter-opt"><input type="checkbox" ' + (selInd.includes(i.code) ? 'checked' : '') + ' data-action="catf-toggle-ind" data-val="' + esc(i.code) + '" /><span>' + esc(i.name) + '</span></label>'
  ).join('');

  const tableBody = filtered.length === 0
    ? '<div class="empty-panel" style="padding:44px 16px;"><div class="empty-title">当前筛选条件下无匹配指标</div><button class="btn btn-sm" data-action="picker-reset-filter">重置筛选条件</button></div>'
    : '<div class="table-wrap catalog-table-wrap"><table class="cloud-table single-line"><thead><tr>' +
        '<th class="sticky-col-check" style="width:44px;text-align:center;"><input type="checkbox" ' + (allFilteredChecked ? 'checked' : '') + ' ' + (selectableFiltered.length === 0 ? 'disabled' : '') + ' data-action="picker-toggle-all" aria-label="全选当前列表" /></th>' +
        '<th class="sticky-col-name" style="min-width:290px;max-width:340px;">' + renderCatThFilter('name', '指标名称', pf.pillar && pf.pillar !== 'ALL', catNameBody) + '</th>' +
        '<th style="width:102px;">编码</th>' +
        '<th style="width:92px;">' + renderCatThFilter('sheet', '指标性质', pf.sheet && pf.sheet !== 'ALL', catSheetBody) + '</th>' +
        '<th style="width:104px;">' + renderCatThFilter('metricTypes', '指标类型', (pf.metricTypes || []).length > 0, catMetricTypeBody) + '</th>' +
        '<th style="width:76px;">单位</th>' +
        '<th style="width:152px;">' + renderCatThFilter('standard', '参考标准', selStd.length > 0, catStdBody) + '</th>' +
        '<th style="width:136px;">' + renderCatThFilter('rating', '对应评级', selRat.length > 0, catRatBody) + '</th>' +
        '<th style="width:146px;">' + renderCatThFilter('industry', '适用行业', selInd.length > 0, catIndBody) + '</th>' +
        '<th class="sticky-col-right">操作</th>' +
      '</tr></thead><tbody>' + treeRowsHtml + '</tbody></table></div>';

  const mainPane = '<section class="catalog-main-pane">' +
    '<div class="catalog-node-bar">' +
      '<div class="inline-gap" style="flex-wrap:wrap;gap:6px;">' +
        '<strong class="catalog-node-title">' + (activeFilterChips.length === 0 ? '全部指标' : '已选 ' + activeFilterChips.length + ' 项筛选') + '</strong>' +
        activeFilterChips.map(ch => '<span class="cloud-tag" style="gap:4px;">' + esc(ch.label) + '<button class="btn-link" style="font-size:11px;padding:0 2px;" data-action="picker-select-node" data-dim="' + esc(ch.dim) + '" data-key="' + esc(ch.key) + '">×</button></span>').join('') +
        '<span class="col-label">匹配 ' + filtered.length + ' 项（去重）· 可选 ' + selectableFiltered.length + ' 项</span>' +
      '</div>' +
      '<div class="inline-gap" style="flex-shrink:0;">' +
        (totalPickedFilters >= 2 ? (
          '<div class="segmented" style="height:28px;" data-testid="picker-match-mode">' +
            '<button class="segmented-item ' + (matchMode === 'OR' ? 'active' : '') + '" style="height:22px;font-size:11.5px;" data-action="picker-set-match-mode" data-val="OR">并集（任一）</button>' +
            '<button class="segmented-item ' + (matchMode === 'AND' ? 'active' : '') + '" style="height:22px;font-size:11.5px;" data-action="picker-set-match-mode" data-val="AND">交集（同时满足）</button>' +
          '</div>'
        ) : '') +
        '<button class="btn btn-sm" data-action="picker-select-all-filtered" ' + (selectableFiltered.length === 0 ? 'disabled' : '') + '>全选当前 (' + selectableFiltered.length + ')</button>' +
      '</div>' +
    '</div>' +
    '<div class="catalog-filter-row">' +
      '<input class="input sm" style="flex:1.2;min-width:180px;" placeholder="搜索指标名称、编码、条款或议题" value="' + esc(pf.keyword) + '" data-action="picker-keyword" />' +
      (pf.pillar && pf.pillar !== 'ALL' ? '<span class="cloud-tag" style="gap:4px;">维度:' + esc(pf.pillar) + '<button class="btn-link" style="font-size:11px;padding:0 2px;" data-action="clear-cat-col-filter" data-col="name">×</button></span>' : '') +
      (pf.sheet && pf.sheet !== 'ALL' ? '<span class="cloud-tag" style="gap:4px;">' + (pf.sheet === 'QUANT' ? '定量' : '定性') + '<button class="btn-link" style="font-size:11px;padding:0 2px;" data-action="clear-cat-col-filter" data-col="sheet">×</button></span>' : '') +
      ((pf.metricTypes || []).length > 0 ? '<span class="cloud-tag" style="gap:4px;">类型:' + esc(pf.metricTypes.join('/')) + '<button class="btn-link" style="font-size:11px;padding:0 2px;" data-action="clear-cat-col-filter" data-col="metricTypes">×</button></span>' : '') +
      '<label class="catalog-check-toggle"><input type="checkbox" ' + (pf.onlyUnadded ? 'checked' : '') + ' data-action="picker-toggle-unadded" /><span>仅看未添加</span></label>' +
      (hasSubFilters || (pf.pillar && pf.pillar !== 'ALL') ? '<button class="btn-link" data-action="picker-reset-filter">重置</button>' : '') +
      '<button class="btn btn-sm" style="margin-left:auto;" data-action="picker-toggle-expand-all" data-nodes="' + esc(allTreeNodeKeys.join(',')) + '">' + (allCatalogExpanded ? '全部折叠' : '全部展开') + '</button>' +
    '</div>' +
    tableBody +
  '</section>';

  const bottomBar = '<div class="catalog-sticky-bar" data-testid="catalog-sticky-bar">' +
    '<div class="inline-gap">' +
      '<span>已跨分类暂选 <strong style="color:var(--brand);font-size:15px;">' + selectedCodes.length + '</strong> 项指标</span>' +
      (selectedCodes.length > 0 ? '<button class="btn-link" data-action="open-selected-basket">查看已选清单</button>' : '') +
      (selectedCodes.length > 0 ? '<button class="btn-link danger" data-action="picker-clear-selected">清空</button>' : '') +
    '</div>' +
    '<div class="inline-gap">' +
      '<button class="btn" data-action="close-indicator-catalog">取消</button>' +
      '<button class="btn btn-primary" data-action="confirm-add-catalog-metrics" ' + (selectedCodes.length === 0 ? 'disabled' : '') + '>确认加入指标体系（' + selectedCodes.length + '）</button>' +
    '</div>' +
  '</div>';

  return headerHtml +
    '<div class="catalog-page-shell" data-testid="indicator-catalog-page">' +
      '<div class="catalog-workspace">' + treeHtml + mainPane + '</div>' +
      bottomBar +
    '</div>';
}

export function renderIndicatorsView(state) {
  if (state.ui.indicatorSubPage === 'catalog') {
    return renderIndicatorCatalogView(state);
  }

  const guard = renderStateGuard(state, 'indicators');
  const { configFilter, expandedGroups, expandedTopics, expandedL3 = [], expandedL4 = [] } = state.ui;
  const systems = state.indicatorSystems || [];
  const activeSys = systems.find(s => s.id === state.activeSystemId) || systems[0] || null;
  const hasSystem = !!activeSys;
  const allRows = hasSystem ? groupMetricsByDp(state) : [];
  const isEmpty = allRows.length === 0;

  const headerHtml = '<div class="page-header">' +
    '<div class="page-header-left">' +
      (hasSystem
        ? '<select class="select" style="width:280px;font-weight:500;" data-action="switch-indicator-system" data-testid="select-indicator-system">' +
            systems.map(s => '<option value="' + esc(s.id) + '" ' + (s.id === activeSys.id ? 'selected' : '') + '>' + esc(s.period + ' - ' + s.name) + '</option>').join('') +
          '</select>' +
          '<div class="sys-op-group">' +
            '<button class="sys-icon-btn" title="编辑当前指标体系" data-action="open-system-modal" data-mode="edit" data-testid="btn-edit-system"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>' +
            '<button class="sys-icon-btn" title="新增指标体系" data-action="open-system-modal" data-mode="add" data-testid="btn-add-system"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>' +
            '<button class="sys-icon-btn danger" title="删除当前指标体系" data-action="open-system-delete" data-testid="btn-delete-system"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>' +
          '</div>'
        : '<span class="page-title">ESG指标管理</span>') +
    '</div>' +
    (guard || !hasSystem || isEmpty ? '' : (
      '<div class="inline-gap">' +
        (state.ui.aiEnabled ? '<button class="btn btn-ai" data-action="ai-generate-indicators">AI 生成</button>' : '') +
        '<button class="btn btn-primary" data-action="open-indicator-catalog">+ 从指标库添加</button>' +
        '<button class="btn" data-action="open-custom-metric-drawer">+ 自定义新建</button>' +
      '</div>'
    )) +
  '</div>';

  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  if (!hasSystem) {
    return headerHtml + '<div class="page-content">' +
      '<div class="empty-panel" data-testid="empty-no-system">' +
        '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg></div>' +
        '<div class="empty-title">暂无 ESG 指标体系</div>' +
        '<div class="inline-gap"><button class="btn btn-primary" data-action="open-system-modal" data-mode="add">+ 新建指标体系</button></div>' +
      '</div>' +
    '</div>';
  }

  if (isEmpty) {
    return headerHtml + '<div class="page-content">' +
      '<div class="empty-panel" data-testid="empty-indicators-init">' +
        '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg></div>' +
        '<div class="empty-title">暂无 ESG 指标体系，请从指标库添加或 AI 生成</div>' +
        '<div class="empty-actions-pair">' +
          (state.ui.aiEnabled ? '<button class="btn btn-peer-ai" data-action="ai-generate-indicators">AI 生成</button>' : '') +
          '<button class="btn btn-peer-primary" data-action="open-indicator-catalog">+ 从指标库添加</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  const topicMap = new Map();
  for (const r of allRows) {
    const tid = r.dp.level2Id || r.dp.topicId || ('T-' + r.dp.pillar);
    const tname = r.dp.level2 || r.dp.topicName || '综合议题';
    if (!topicMap.has(tid)) topicMap.set(tid, { id: tid, name: tname, pillar: r.dp.pillar });
  }
  const topicOptions = [...topicMap.values()].filter(t => configFilter.pillar === 'ALL' || t.pillar === configFilter.pillar);

  let rows = allRows.slice();
  if (configFilter.sheet && configFilter.sheet !== 'ALL') rows = rows.filter(r => r.dp.sheetType === configFilter.sheet);
  if (configFilter.pillar && configFilter.pillar !== 'ALL') rows = rows.filter(r => r.dp.pillar === configFilter.pillar);
  if (configFilter.topic && configFilter.topic !== 'ALL') rows = rows.filter(r => (r.dp.level2Id || r.dp.topicId || ('T-' + r.dp.pillar)) === configFilter.topic);
  if (configFilter.metricTypes && configFilter.metricTypes.length > 0) {
    rows = rows.filter(r => configFilter.metricTypes.includes(r.dp.indicatorCategory || r.dp.metricType || (r.dp.sheetType === 'QUANT' ? '数据绩效' : '管理方法')));
  }
  if (configFilter.standards && configFilter.standards.length > 0) {
    rows = rows.filter(r => configFilter.standards.some(c => dpMatchesFrameworkCode(r.dp, c)));
  }
  if (configFilter.disclose && configFilter.disclose !== 'ALL') {
    const want = configFilter.disclose === 'ON';
    rows = rows.filter(r => (r.dp.disclose !== false) === want);
  }
  if (configFilter.keyword) {
    const kw = configFilter.keyword.toLowerCase();
    rows = rows.filter(r =>
      r.dp.name.toLowerCase().includes(kw) ||
      r.dpCode.toLowerCase().includes(kw) ||
      (r.dp.level2 || r.dp.topicName || '').toLowerCase().includes(kw) ||
      (r.dp.level3 || r.dp.subGroup || '').toLowerCase().includes(kw) ||
      (r.dp.level4 || '').toLowerCase().includes(kw)
    );
  }

  const quantCount = allRows.filter(r => r.dp.sheetType === 'QUANT').length;
  const qualCount = allRows.filter(r => r.dp.sheetType === 'QUAL').length;
  const selectedIndCodes = new Set((state.ui.indicatorSelected || []).filter(c => allRows.some(r => r.dpCode === c)));
  const visibleIndCodes = rows.map(r => r.dpCode);
  const allVisibleChecked = visibleIndCodes.length > 0 && visibleIndCodes.every(c => selectedIndCodes.has(c));
  const presentGroups = PILLAR_GROUPS.filter(g => allRows.some(r => r.dp.pillar === g.pillar));
  const allL3Ids = [...new Set(allRows.map(r => r.dp.level3Id || ((r.dp.level2Id || r.dp.topicId) + '.1')))];
  const allL4Ids = [...new Set(allRows.map(r => r.dp.level4Id || r.dpCode))];
  const allExpanded = presentGroups.every(g => expandedGroups.includes(g.key)) &&
    [...topicMap.keys()].every(tid => expandedTopics.includes(tid)) &&
    allL3Ids.every(id => expandedL3.includes(id)) &&
    allL4Ids.every(id => expandedL4.includes(id));

  const groupedBody = PILLAR_GROUPS.map(grp => {
    const grpRows = rows.filter(r => r.dp.pillar === grp.pillar);
    if (grpRows.length === 0) return '';
    const isModExp = expandedGroups.includes(grp.key);

    const byL2 = new Map();
    for (const r of grpRows) {
      const l2Id = r.dp.level2Id || r.dp.topicId || (grp.pillar + '1');
      const l2Name = r.dp.level2 || r.dp.topicName || '综合议题';
      if (!byL2.has(l2Id)) byL2.set(l2Id, { id: l2Id, name: l2Name, byL3: new Map(), count: 0 });
      const l2Node = byL2.get(l2Id);
      l2Node.count++;

      const l3Id = r.dp.level3Id || (l2Id + '.1');
      const l3Name = r.dp.level3 || r.dp.subGroup || '通用分类';
      if (!l2Node.byL3.has(l3Id)) l2Node.byL3.set(l3Id, { id: l3Id, name: l3Name, byL4: new Map(), count: 0 });
      const l3Node = l2Node.byL3.get(l3Id);
      l3Node.count++;

      const l4Id = r.dp.level4Id || r.dpCode;
      const l4Name = r.dp.level4 || r.dp.name;
      if (!l3Node.byL4.has(l4Id)) l3Node.byL4.set(l4Id, { id: l4Id, name: l4Name, items: [] });
      l3Node.byL4.get(l4Id).items.push(r);
    }

    let html = '<tr class="group-row-' + grp.key + '" data-level="1" data-group="' + grp.key + '">' +
      '<td class="sticky-col-left"><div class="tree-cell">' +
        '<input type="checkbox" class="ind-tree-check" ' + (grpRows.length > 0 && grpRows.every(r => selectedIndCodes.has(r.dpCode)) ? 'checked' : '') + ' data-action="ind-toggle-branch" data-dps="' + esc(grpRows.map(r => r.dpCode).join(',')) + '" />' +
        '<button class="expand-btn" data-action="toggle-group" data-group="' + grp.key + '">' + (isModExp ? '−' : '+') + '</button>' +
        '<span>' + grp.title + '</span>' +
        '<span class="code-mono">（' + grpRows.length + '）</span>' +
      '</div></td>' +
      '<td colspan="6"></td>' +
      '<td class="sticky-col-right" style="background:inherit;"></td>' +
    '</tr>';

    if (!isModExp) return html;

    for (const l2 of byL2.values()) {
      const isL2Exp = expandedTopics.includes(l2.id);
      const l2Codes = [...l2.byL3.values()].flatMap(x => [...x.byL4.values()].flatMap(y => y.items.map(r => r.dpCode)));
      html += '<tr class="topic-row level2-row" data-level="2" data-topic="' + esc(l2.id) + '">' +
        '<td class="sticky-col-left"><div class="tree-indent-1">' +
          '<div class="tree-guide l1"></div>' +
          '<input type="checkbox" class="ind-tree-check" ' + (l2Codes.length > 0 && l2Codes.every(c => selectedIndCodes.has(c)) ? 'checked' : '') + ' data-action="ind-toggle-branch" data-dps="' + esc(l2Codes.join(',')) + '" />' +
          '<button class="expand-btn" data-action="toggle-topic" data-topic="' + esc(l2.id) + '">' + (isL2Exp ? '−' : '+') + '</button>' +
          '<span class="cell-ellipsis" style="max-width:210px;" title="' + esc(l2.name) + '">' + esc(l2.name) + '</span>' +
          '<span class="code-mono">（' + l2.count + '）</span>' +
        '</div></td>' +
        '<td colspan="6"></td>' +
        '<td class="sticky-col-right" style="background:#fafcfd;"></td>' +
      '</tr>';

      if (!isL2Exp) continue;

      for (const l3 of l2.byL3.values()) {
        const isL3Exp = expandedL3.includes(l3.id);
        const l3Codes = [...l3.byL4.values()].flatMap(y => y.items.map(r => r.dpCode));
        html += '<tr class="level3-row" data-level="3" data-l3="' + esc(l3.id) + '">' +
          '<td class="sticky-col-left"><div class="tree-indent-2">' +
            '<div class="tree-guide l2"></div>' +
            '<input type="checkbox" class="ind-tree-check" ' + (l3Codes.length > 0 && l3Codes.every(c => selectedIndCodes.has(c)) ? 'checked' : '') + ' data-action="ind-toggle-branch" data-dps="' + esc(l3Codes.join(',')) + '" />' +
            '<button class="expand-btn" data-action="toggle-l3" data-l3="' + esc(l3.id) + '">' + (isL3Exp ? '−' : '+') + '</button>' +
            '<span class="cell-ellipsis" style="max-width:195px;" title="' + esc(l3.name) + '">' + esc(l3.name) + '</span>' +
            '<span class="code-mono">（' + l3.count + '）</span>' +
          '</div></td>' +
          '<td colspan="6"></td>' +
          '<td class="sticky-col-right" style="background:#fcfefe;"></td>' +
        '</tr>';

        if (!isL3Exp) continue;

        for (const l4 of l3.byL4.values()) {
          const isL4Exp = expandedL4.includes(l4.id);
          const l4Codes = l4.items.map(r => r.dpCode);
          html += '<tr class="level4-row" data-level="4" data-l4="' + esc(l4.id) + '">' +
            '<td class="sticky-col-left"><div class="tree-indent-3">' +
              '<div class="tree-guide l3"></div>' +
              '<input type="checkbox" class="ind-tree-check" ' + (l4Codes.length > 0 && l4Codes.every(c => selectedIndCodes.has(c)) ? 'checked' : '') + ' data-action="ind-toggle-branch" data-dps="' + esc(l4Codes.join(',')) + '" />' +
              '<button class="expand-btn" data-action="toggle-l4" data-l4="' + esc(l4.id) + '">' + (isL4Exp ? '−' : '+') + '</button>' +
              '<span class="cell-ellipsis" style="max-width:190px;" title="' + esc(l4.name) + '">' + esc(l4.name) + '</span>' +
              '<span class="code-mono">（' + l4.items.length + '）</span>' +
            '</div></td>' +
            '<td colspan="6"></td>' +
            '<td class="sticky-col-right" style="background:#ffffff;"></td>' +
          '</tr>';

          if (!isL4Exp) continue;

          html += l4.items.map(r => {
            const discloseOn = r.dp.disclose !== false;
            const firstClause = r.dp.clauses?.[0] || '-';
            const restClauseCount = Math.max(0, (r.dp.clauses?.length || 0) - 1);
            const isChecked = selectedIndCodes.has(r.dpCode);
            return '<tr data-level="5" data-dp="' + esc(r.dpCode) + '">' +
              '<td class="sticky-col-left"><div class="tree-indent-4">' +
                '<div class="tree-guide l4"></div>' +
                '<input type="checkbox" class="ind-tree-check" ' + (isChecked ? 'checked' : '') + ' data-action="ind-toggle-sel" data-dp="' + esc(r.dpCode) + '" data-testid="chk-ind-' + esc(r.dpCode) + '" />' +
                '<span class="cell-ellipsis name-text" style="max-width:240px;" title="' + esc(r.dp.name) + '">' + esc(r.dp.name) + '</span>' +
              '</div></td>' +
              '<td><span class="code-mono">' + esc(r.dpCode) + '</span></td>' +
              '<td><span class="nature-pill">' + (r.dp.sheetType === 'QUANT' ? '定量' : '定性') + '</span></td>' +
              '<td>' + (r.dp.sheetType === 'QUANT' && r.dp.stdUnit ? '<span class="code-mono">' + esc(r.dp.stdUnit) + '</span>' : '<span class="col-label">-</span>') + '</td>' +
              '<td><span class="cloud-tag">' + esc(r.dp.indicatorCategory || r.dp.metricType || (r.dp.sheetType === 'QUANT' ? '数据绩效' : '管理方法')) + '</span></td>' +
              '<td><div class="one-line-flex">' + (firstClause !== '-' ? '<span class="cloud-tag">' + esc(firstClause) + '</span>' : '-') + (restClauseCount > 0 ? '<span class="cloud-tag" title="' + esc(r.dp.clauses.slice(1).join('，')) + '">+' + restClauseCount + '</span>' : '') + '</div></td>' +
              '<td><button class="switch-btn ' + (discloseOn ? 'on' : '') + '" title="' + (discloseOn ? '披露' : '不披露') + '" data-action="toggle-indicator-disclose" data-dp="' + esc(r.dpCode) + '"></button></td>' +
              '<td class="sticky-col-right"><button class="btn-link" data-action="open-indicator-edit" data-dp="' + esc(r.dpCode) + '">详情</button></td>' +
            '</tr>';
          }).join('');
        }
      }
    }
    return html;
  }).join('');

  const openColFilter = state.ui.openColFilter || null;
  const funnelSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18l-7 8.5V19l-4 2v-8.5L3 4z"/></svg>';
  const activeColBadges = [];
  if (configFilter.pillar && configFilter.pillar !== 'ALL') activeColBadges.push({ label: '维度:' + configFilter.pillar, key: 'pillar' });
  if (configFilter.topic && configFilter.topic !== 'ALL') {
    const tObj = topicMap.get(configFilter.topic);
    activeColBadges.push({ label: '议题:' + (tObj ? tObj.name.replace(/（.*）/, '') : configFilter.topic), key: 'topic' });
  }
  if (configFilter.sheet && configFilter.sheet !== 'ALL') activeColBadges.push({ label: configFilter.sheet === 'QUANT' ? '定量' : '定性', key: 'sheet' });
  if ((configFilter.metricTypes || []).length > 0) activeColBadges.push({ label: '类型:' + configFilter.metricTypes.join('/'), key: 'metricTypes' });
  if ((configFilter.standards || []).length > 0) activeColBadges.push({ label: '标准:' + configFilter.standards.length + '套', key: 'standards' });
  if (configFilter.disclose && configFilter.disclose !== 'ALL') activeColBadges.push({ label: configFilter.disclose === 'ON' ? '启用披露' : '暂不披露', key: 'disclose' });

  const renderThFilter = (colKey, label, isActive, bodyHtml) =>
    '<div class="th-filter-wrap">' +
      '<span>' + label + '</span>' +
      '<button class="th-filter-btn ' + (isActive ? 'active' : '') + '" title="筛选' + label + '" data-action="toggle-col-filter" data-col="' + colKey + '" data-testid="th-filter-' + colKey + '">' + funnelSvg + '</button>' +
      (openColFilter === colKey
        ? '<div class="th-filter-popover" data-testid="popover-col-' + colKey + '">' +
            '<div class="th-filter-body">' + bodyHtml + '</div>' +
            '<div class="th-filter-foot">' +
              '<button class="btn-link" style="font-size:12px;" data-action="clear-col-filter" data-col="' + colKey + '">重置</button>' +
              '<button class="btn btn-primary btn-sm" style="height:24px;padding:0 10px;font-size:12px;" data-action="close-col-filter">确定</button>' +
            '</div>' +
          '</div>'
        : '') +
    '</div>';

  const nameFilterBody =
    '<div class="th-filter-sec">ESG 维度</div>' +
    [['ALL', '全部维度'], ['E', '环境 E'], ['S', '社会 S'], ['G', '治理 G']].map(([v, l]) =>
      '<label class="th-filter-opt"><input type="radio" name="cf-pillar" ' + ((configFilter.pillar || 'ALL') === v ? 'checked' : '') + ' data-action="cf-set-pillar" data-val="' + v + '" /><span>' + l + '</span></label>'
    ).join('') +
    '<div class="th-filter-sec" style="margin-top:6px;">所属议题</div>' +
    '<label class="th-filter-opt"><input type="radio" name="cf-topic" ' + ((configFilter.topic || 'ALL') === 'ALL' ? 'checked' : '') + ' data-action="cf-set-topic" data-val="ALL" /><span>全部议题</span></label>' +
    topicOptions.map(t =>
      '<label class="th-filter-opt"><input type="radio" name="cf-topic" ' + (configFilter.topic === t.id ? 'checked' : '') + ' data-action="cf-set-topic" data-val="' + esc(t.id) + '" /><span>' + esc(t.name.replace(/（.*）/, '')) + '</span></label>'
    ).join('');

  const natureFilterBody = [['ALL', '全部'], ['QUANT', '定量'], ['QUAL', '定性']].map(([v, l]) =>
    '<label class="th-filter-opt"><input type="radio" name="cf-sheet" ' + ((configFilter.sheet || 'ALL') === v ? 'checked' : '') + ' data-action="cf-set-sheet" data-val="' + v + '" /><span>' + l + '</span></label>'
  ).join('');

  const catList = ['数据绩效', '管理方法', '目标', '培训', '负面清单'];
  const typeFilterBody = catList.map(cat =>
    '<label class="th-filter-opt"><input type="checkbox" ' + ((configFilter.metricTypes || []).includes(cat) ? 'checked' : '') + ' data-action="cf-toggle-mtype" data-val="' + esc(cat) + '" /><span>' + esc(cat) + '</span></label>'
  ).join('');

  const stdFilterBody = FRAMEWORKS.map(f =>
    '<label class="th-filter-opt"><input type="checkbox" ' + ((configFilter.standards || []).includes(f.code) ? 'checked' : '') + ' data-action="cf-toggle-std" data-val="' + esc(f.code) + '" /><span>' + esc(f.shortName || f.name) + '</span></label>'
  ).join('');

  const discloseFilterBody = [['ALL', '全部'], ['ON', '启用披露'], ['OFF', '暂不披露']].map(([v, l]) =>
    '<label class="th-filter-opt"><input type="radio" name="cf-disclose" ' + ((configFilter.disclose || 'ALL') === v ? 'checked' : '') + ' data-action="cf-set-disclose" data-val="' + v + '" /><span>' + l + '</span></label>'
  ).join('');

  return headerHtml + '<div class="page-content">' +
    '<div class="toolbar">' +
      '<div class="inline-gap" style="flex-wrap:wrap;">' +
        '<input class="input" style="width:240px;" placeholder="搜索指标名称、编码或议题" value="' + esc(configFilter.keyword) + '" data-action="config-keyword" />' +
        activeColBadges.map(b => '<span class="cloud-tag" style="gap:4px;">' + esc(b.label) + '<button class="btn-link" style="font-size:11px;padding:0 2px;" data-action="clear-col-filter" data-col="' + esc(b.key) + '">×</button></span>').join('') +
        (activeColBadges.length > 0 || configFilter.keyword ? '<button class="btn-link" style="font-size:12px;" data-action="reset-config-filter">清空筛选</button>' : '') +
      '</div>' +
      '<div class="inline-gap">' +
        (selectedIndCodes.size > 0
          ? '<span class="col-label" style="color:var(--text-primary);font-weight:500;">已选 ' + selectedIndCodes.size + ' 项</span>' +
            '<button class="btn btn-sm btn-danger" data-action="open-ind-batch-delete" data-testid="btn-ind-batch-delete">批量删除</button>' +
            '<button class="btn-link" style="font-size:12px;" data-action="ind-clear-sel">取消选择</button>'
          : '') +
        '<span class="col-label">共 ' + rows.length + ' 项</span>' +
        '<button class="btn btn-sm" data-action="toggle-expand-all-tree">' + (allExpanded ? '全部折叠' : '全部展开') + '</button>' +
      '</div>' +
    '</div>' +
    (rows.length === 0
      ? '<div class="empty-panel"><div class="empty-title">没有符合筛选条件的指标</div><button class="btn" data-action="reset-config-filter">重置筛选</button></div>'
      : '<div class="table-wrap sticky-lr" style="overflow-y:visible;"><table class="cloud-table single-line"><thead><tr>' +
          '<th class="sticky-col-left"><div class="inline-gap" style="gap:8px;">' +
            '<input type="checkbox" class="ind-tree-check" ' + (allVisibleChecked ? 'checked' : '') + ' data-action="ind-toggle-all" data-dps="' + esc(visibleIndCodes.join(',')) + '" data-testid="chk-ind-all" />' +
            renderThFilter('name', '指标名称', (configFilter.pillar && configFilter.pillar !== 'ALL') || (configFilter.topic && configFilter.topic !== 'ALL'), nameFilterBody) +
          '</div></th>' +
          '<th style="min-width:105px;">编码</th>' +
          '<th style="min-width:92px;">' + renderThFilter('sheet', '指标性质', configFilter.sheet && configFilter.sheet !== 'ALL', natureFilterBody) + '</th>' +
          '<th style="min-width:84px;">单位</th>' +
          '<th style="min-width:104px;">' + renderThFilter('metricTypes', '指标类型', (configFilter.metricTypes || []).length > 0, typeFilterBody) + '</th>' +
          '<th style="min-width:190px;">' + renderThFilter('standards', '参考标准', (configFilter.standards || []).length > 0, stdFilterBody) + '</th>' +
          '<th style="min-width:80px;">' + renderThFilter('disclose', '披露', configFilter.disclose && configFilter.disclose !== 'ALL', discloseFilterBody) + '</th>' +
          '<th class="sticky-col-right">操作</th>' +
        '</tr></thead><tbody>' + groupedBody + '</tbody></table></div>'
    ) +
  '</div>';
}

/* ============================================================================
 * 菜单 2：任务下发与责任拆单（三步闭环：1.批量分派与拆单 → 2.任务包预览与策略 → 3.发布确认）
 * ============================================================================ */
export function getFilteredDispatchRows(state) {
  const allRows = groupMetricsByDp(state).filter(r => r.dp.disclose !== false);
  const df = state.ui.dispatchFilter || { status: 'ALL', dept: 'ALL', pillar: 'ALL', cycle: 'ALL', keyword: '' };
  let rows = allRows.slice();
  if (df.status === 'UNASSIGNED') rows = rows.filter(r => !r.assigned);
  else if (df.status === 'ASSIGNED') rows = rows.filter(r => r.assigned && !r.published);
  else if (df.status === 'PUBLISHED') rows = rows.filter(r => r.published);
  if (df.dept && df.dept !== 'ALL') rows = rows.filter(r => r.planItems.some(i => i.deptId === df.dept));
  if (df.pillar && df.pillar !== 'ALL') rows = rows.filter(r => r.dp.pillar === df.pillar);
  if (df.cycle && df.cycle !== 'ALL') rows = rows.filter(r => getEffectiveCollectCycle(state, r.dpCode) === df.cycle);
  if (df.keyword) {
    const kw = df.keyword.toLowerCase();
    rows = rows.filter(r =>
      r.dp.name.toLowerCase().includes(kw) ||
      r.dpCode.toLowerCase().includes(kw) ||
      (r.dp.level2 || '').toLowerCase().includes(kw)
    );
  }
  const rank = (r) => (!r.assigned ? 0 : !r.published ? 1 : 2);
  // 保持指标列表顺序稳定，不在行内勾选部门或关闭浮层时突然跳行移位
  return rows;
}

export function renderDispatchView(state) {
  const guard = renderStateGuard(state, 'dispatch');
  const systems = state.indicatorSystems || [];
  const activeSys = systems.find(s => s.id === state.activeSystemId) || systems[0] || null;
  const allRows = groupMetricsByDp(state).filter(r => r.dp.disclose !== false);
  const isEmpty = allRows.length === 0;
  const preview = computeDispatchPreview(state);
  const activeTab = state.ui.dispatchTab || 'assign';
  const selectedCodes = (state.ui.dispatchSelected || []).filter(c => allRows.some(r => r.dpCode === c));
  const selectedSet = new Set(selectedCodes);
  const canPublish = preview.previewPackages.length > 0;
  const publishBtnLabel = preview.newRowCount > 0
    ? (state.packages.length > 0 ? '补发变更任务（+' + preview.newRowCount + '）' : '下发任务（' + preview.previewPackages.length + '）')
    : '下发确认';

  const headerHtml = '<div class="page-header">' +
    '<div class="page-header-left">' +
      (systems.length > 0
        ? '<select class="select" style="width:280px;font-weight:500;" data-action="switch-indicator-system" data-testid="dispatch-select-system">' +
            systems.map(s => '<option value="' + esc(s.id) + '" ' + (s.id === activeSys?.id ? 'selected' : '') + '>' + esc(s.period + ' - ' + s.name) + '</option>').join('') +
          '</select>'
        : '<div class="page-title">任务下发</div>') +
    '</div>' +
    (guard || isEmpty ? '' : (
      '<div class="inline-gap" style="flex-wrap:nowrap;flex-shrink:0;">' +
        (activeTab === 'assign' && preview.unassignedCodes.length > 0
          ? '<button class="btn" data-action="dispatch-auto-assign-all">一键默认指派（' + preview.unassignedCodes.length + '）</button>'
          : '') +
        '<button class="btn btn-primary" data-action="open-publish-drawer" ' + (canPublish ? '' : 'disabled') + '>' + publishBtnLabel + '</button>' +
      '</div>'
    )) +
  '</div>';

  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  if (isEmpty) {
    return headerHtml + '<div class="page-content"><div class="empty-panel" data-testid="empty-dispatch-init">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg></div>' +
      '<div class="empty-title">当前指标体系暂无启披指标</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="go-route-indicators">前往 ESG 指标管理</button></div>' +
    '</div></div>';
  }

  const stepBarHtml = '<div class="dispatch-step-bar">' +
    '<div class="segmented">' +
      '<button class="segmented-item ' + (activeTab === 'assign' ? 'active' : '') + '" data-action="dispatch-switch-tab" data-val="assign">任务指派（' + preview.assignedIndicators + '/' + preview.totalIndicators + '）</button>' +
      '<button class="segmented-item ' + (activeTab === 'preview' ? 'active' : '') + '" data-action="dispatch-switch-tab" data-val="preview">任务查看（' + preview.previewPackages.length + '）</button>' +
    '</div>' +
    '<div class="inline-gap" style="gap:12px;">' +
      '<span class="col-label">未指派 <strong data-testid="dispatch-unassigned-count" style="color:' + (preview.unassignedCodes.length > 0 ? 'var(--warn)' : 'var(--brand)') + ';">' + preview.unassignedCodes.length + '</strong> · 已指派 <strong>' + preview.assignedIndicators + '</strong> · 待生成任务 <strong>' + preview.previewPackages.length + '</strong></span>' +
    '</div>' +
  '</div>';

  if (activeTab === 'preview') {
    const strategy = state.packageStrategy || 'BY_DEPT';
    const expandedPkgs = state.ui.expandedPreviewPkgs || [];
    return headerHtml + '<div class="page-content" data-testid="dispatch-preview-tab">' +
      stepBarHtml +
      (preview.unassignedCodes.length > 0
        ? '<div class="alert-bar warn"><span>尚有 ' + preview.unassignedCodes.length + ' 项指标未指派责任部门，不会包含在本次任务中。</span><button class="btn btn-sm" data-action="dispatch-filter-unassigned">去指派</button></div>'
        : '') +
      '<div class="toolbar">' +
        '<div class="inline-gap">' +
          '<span class="col-label" style="font-weight:500;color:var(--text-primary);">打包粒度</span>' +
          '<div class="segmented">' +
            '<button class="segmented-item ' + (strategy === 'BY_DEPT' ? 'active' : '') + '" data-action="set-pkg-strategy" data-val="BY_DEPT">按部门合并</button>' +
            '<button class="segmented-item ' + (strategy === 'BY_DEPT_ORG' ? 'active' : '') + '" data-action="set-pkg-strategy" data-val="BY_DEPT_ORG">按部门 × 主体拆分</button>' +
          '</div>' +
        '</div>' +
        '<span class="col-label">新增 ' + preview.newPkgCount + ' 包 · 增量 +' + preview.newRowCount + ' 行</span>' +
      '</div>' +
      (preview.previewPackages.length === 0
        ? '<div class="empty-panel"><div class="empty-title">暂无待下发任务，请先在「任务指派」中分配责任部门</div><div class="inline-gap"><button class="btn btn-primary" data-action="dispatch-switch-tab" data-val="assign">前往任务指派</button><button class="btn" data-action="dispatch-auto-assign-all">一键默认指派</button></div></div>'
        : '<div class="pkg-preview-list">' +
          preview.previewPackages.map(pkg => {
            const isExp = expandedPkgs.includes(pkg.key);
            const statusBadge = !pkg.existingPkgId
              ? '<span class="pill-status pill-info">待新建</span>'
              : (pkg.newCount > 0 ? '<span class="pill-status pill-warn">增量 +' + pkg.newCount + ' 项</span>' : '<span class="pill-status pill-success">已下发同步</span>');
            return '<div class="pkg-preview-card" data-pkg-key="' + esc(pkg.key) + '">' +
              '<div class="pkg-preview-head">' +
                '<div class="inline-gap">' +
                  '<button class="expand-btn" data-action="toggle-preview-pkg" data-key="' + esc(pkg.key) + '">' + (isExp ? '−' : '+') + '</button>' +
                  '<strong>' + esc(pkg.name) + '</strong>' +
                  statusBadge +
                  '<span class="cloud-tag">定量 ' + pkg.quantCount + ' · 定性 ' + pkg.qualCount + '</span>' +
                  (pkg.monthlyCount > 0 || pkg.quarterlyCount > 0
                    ? '<span class="cloud-tag">' + [
                        pkg.monthlyCount > 0 ? '月度 ' + pkg.monthlyCount : '',
                        pkg.quarterlyCount > 0 ? '季度 ' + pkg.quarterlyCount : '',
                        pkg.annualCount > 0 ? '年度 ' + pkg.annualCount : ''
                      ].filter(Boolean).join(' · ') + '</span>'
                    : '') +
                '</div>' +
                '<div class="inline-gap">' +
                  '<label class="pkg-inline-field"><span>负责人</span><input class="input sm" style="width:104px;" value="' + esc(pkg.assignee) + '" data-action="edit-pkg-assignee" data-key="' + esc(pkg.key) + '" /></label>' +
                  '<label class="pkg-inline-field"><span>截止日</span><input class="input sm" type="date" style="width:136px;" value="' + esc(pkg.deadline) + '" data-action="edit-pkg-deadline" data-key="' + esc(pkg.key) + '" /></label>' +
                  '<label class="catalog-check-toggle"><input type="checkbox" ' + (pkg.shareActive ? 'checked' : '') + ' data-action="toggle-pkg-share" data-key="' + esc(pkg.key) + '" /><span>同步生成免登链接</span></label>' +
                '</div>' +
              '</div>' +
              (isExp ? '<div class="pkg-preview-body"><table class="cloud-table"><thead><tr><th>指标名称</th><th style="width:110px;">编号</th><th>统计主体与切片</th><th style="width:86px;">性质</th><th style="width:128px;">填报周期</th><th style="width:100px;">下发状态</th></tr></thead><tbody>' +
                pkg.items.map(it => '<tr>' +
                  '<td><strong>' + esc(it.dp.name) + '</strong></td>' +
                  '<td><span class="code-mono">' + esc(it.dpCode) + '</span></td>' +
                  '<td><span class="cloud-tag">' + esc(it.orgName + ' · ' + it.sliceLabel) + '</span></td>' +
                  '<td><span class="nature-pill">' + (it.dp.sheetType === 'QUANT' ? '定量' : '定性') + '</span></td>' +
                  '<td>' + cyclePill(it.collectCycle) + (it.collectCycle !== 'ANNUAL' ? ' <span class="col-label">' + esc(getTimeAggLabel(it.timeAggRule)) + '</span>' : '') + '</td>' +
                  '<td>' + (it.matchedEntry ? '<span class="pill-status pill-success">已在包内</span>' : '<span class="pill-status pill-info">本次新增</span>') + '</td>' +
                '</tr>').join('') +
              '</tbody></table></div>' : '') +
            '</div>';
          }).join('') +
        '</div>'
      ) +
    '</div>';
  }

  const df = state.ui.dispatchFilter || { status: 'ALL', dept: 'ALL', pillar: 'ALL', cycle: 'ALL', keyword: '' };
  const rows = getFilteredDispatchRows(state);
  const allChecked = rows.length > 0 && rows.every(r => selectedSet.has(r.dpCode));
  const openDeptPopoverDp = state.ui.dispatchDeptPopoverDp || null;

  return headerHtml + '<div class="page-content" data-testid="dispatch-assign-tab">' +
    stepBarHtml +
    '<div class="toolbar">' +
      '<div class="inline-gap">' +
        '<input class="input sm" style="width:180px;" placeholder="搜索指标名称或编号" value="' + esc(df.keyword) + '" data-action="dispatch-keyword" />' +
        '<select class="select sm" style="width:132px;" data-action="dispatch-status-filter">' +
          '<option value="ALL" ' + (df.status === 'ALL' ? 'selected' : '') + '>全部状态（' + allRows.length + '）</option>' +
          '<option value="UNASSIGNED" ' + (df.status === 'UNASSIGNED' ? 'selected' : '') + '>未指派（' + preview.unassignedCodes.length + '）</option>' +
          '<option value="ASSIGNED" ' + (df.status === 'ASSIGNED' ? 'selected' : '') + '>待下发</option>' +
          '<option value="PUBLISHED" ' + (df.status === 'PUBLISHED' ? 'selected' : '') + '>已下发</option>' +
        '</select>' +
        '<select class="select sm" style="width:138px;" data-action="dispatch-dept-filter">' +
          '<option value="ALL" ' + (df.dept === 'ALL' ? 'selected' : '') + '>全部责任部门</option>' +
          state.batch.departments.map(d => '<option value="' + esc(d.id) + '" ' + (df.dept === d.id ? 'selected' : '') + '>' + esc(d.name) + '</option>').join('') +
        '</select>' +
        '<select class="select sm" style="width:106px;" data-action="dispatch-pillar-filter">' +
          '<option value="ALL" ' + (df.pillar === 'ALL' ? 'selected' : '') + '>全部维度</option>' +
          '<option value="E" ' + (df.pillar === 'E' ? 'selected' : '') + '>环境 E</option>' +
          '<option value="S" ' + (df.pillar === 'S' ? 'selected' : '') + '>社会 S</option>' +
          '<option value="G" ' + (df.pillar === 'G' ? 'selected' : '') + '>治理 G</option>' +
        '</select>' +
        '<select class="select sm" style="width:106px;" data-action="dispatch-cycle-filter">' +
          '<option value="ALL" ' + ((df.cycle || 'ALL') === 'ALL' ? 'selected' : '') + '>全部周期</option>' +
          COLLECT_CYCLE_OPTIONS.map(c => '<option value="' + esc(c.value) + '" ' + (df.cycle === c.value ? 'selected' : '') + '>' + esc(c.label) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="inline-gap">' +
      '</div>' +
    '</div>' +
    (selectedCodes.length > 0 ? (
      '<div class="batch-assign-bar" data-testid="batch-assign-bar">' +
        '<div class="inline-gap">' +
          '<span>已选 <strong style="color:var(--brand);">' + selectedCodes.length + '</strong> 项指标</span>' +
          '<select class="select sm" id="batch-assign-dept" style="width:160px;">' +
            state.batch.departments.map(d => '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>').join('') +
          '</select>' +
          '<select class="select sm" id="batch-assign-org-mode" style="width:168px;">' +
            '<option value="ALL_ORGS">全部主体（' + state.batch.orgs.length + '）</option>' +
            '<option value="ORG-ALL">全集团统筹</option>' +
            state.batch.orgs.map(o => '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>').join('') +
          '</select>' +
          '<select class="select sm" id="batch-assign-cycle" style="width:118px;">' +
            '<option value="KEEP">保持原周期</option>' +
            COLLECT_CYCLE_OPTIONS.map(c => '<option value="' + esc(c.value) + '">设为' + esc(c.label) + '</option>').join('') +
          '</select>' +
          '<select class="select sm" id="batch-assign-mode" style="width:128px;">' +
            '<option value="REPLACE">覆盖原指派</option>' +
            '<option value="APPEND">追加协同部门</option>' +
          '</select>' +
          '<button class="btn btn-sm btn-primary" data-action="confirm-batch-assign">批量指派</button>' +
        '</div>' +
        '<button class="btn-link" data-action="dispatch-clear-selected">取消勾选</button>' +
      '</div>'
    ) : '') +
    (rows.length === 0
      ? '<div class="empty-panel"><div class="empty-title">当前筛选条件下无指标</div><button class="btn btn-sm" data-action="dispatch-reset-filter">重置筛选</button></div>'
      : '<div class="table-wrap" style="overflow:visible;"><table class="cloud-table"><thead><tr>' +
          '<th style="width:42px;text-align:center;"><input type="checkbox" ' + (allChecked ? 'checked' : '') + ' data-action="dispatch-toggle-all" /></th>' +
          '<th style="min-width:230px;">指标名称</th><th style="min-width:230px;">责任部门</th><th style="width:116px;">填报周期</th><th style="width:84px;">状态</th><th style="width:186px;">汇总规则</th><th style="width:88px;">操作</th>' +
        '</tr></thead><tbody>' +
        rows.map(r => {
          const checked = selectedSet.has(r.dpCode);
          const statusHtml = !r.assigned
            ? '<span class="pill-status pill-warn">未指派</span>'
            : (r.published ? '<span class="pill-status pill-success">已下发</span>' : '<span class="pill-status pill-info">待下发</span>');
          const assignedDeptIds = [...new Set((r.planItems || []).map(i => i.deptId))];
          const deptTagsHtml = assignedDeptIds.map(did => {
            const dObj = state.batch.departments.find(d => d.id === did);
            const dName = dObj ? dObj.name : ((r.planItems.find(i => i.deptId === did) || {}).deptName || did);
            return '<span class="cloud-tag org" style="gap:4px;">' + esc(dName) +
              '<button class="btn-link" style="font-size:11px;padding:0 2px;line-height:1;" title="移除该部门" data-action="dispatch-inline-remove-dept" data-dp="' + esc(r.dpCode) + '" data-dept="' + esc(did) + '">×</button>' +
            '</span>';
          }).join('');
          const isPopOpen = openDeptPopoverDp === r.dpCode;
          const deptPopHtml = isPopOpen
            ? '<div class="inline-dept-popover" data-testid="dept-popover-' + esc(r.dpCode) + '">' +
                '<div class="th-filter-body">' +
                  state.batch.departments.map(d => {
                    const hasDept = assignedDeptIds.includes(d.id);
                    return '<label class="th-filter-opt">' +
                      '<input type="checkbox" ' + (hasDept ? 'checked' : '') + ' data-action="dispatch-inline-toggle-dept" data-dp="' + esc(r.dpCode) + '" data-dept="' + esc(d.id) + '" />' +
                      '<span>' + esc(d.name) + '</span>' +
                    '</label>';
                  }).join('') +
                '</div>' +
                '<div class="th-filter-foot">' +
                  '<button class="btn btn-primary btn-sm" style="height:24px;padding:0 10px;font-size:12px;" data-action="dispatch-close-dept-popover">完成</button>' +
                '</div>' +
              '</div>'
            : '';
          const curRule = getEffectiveAggRule(state, r.dpCode);
          const ruleOpts = AGG_RULE_OPTIONS[r.dp.sheetType === 'QUAL' ? 'QUAL' : 'QUANT'] || AGG_RULE_OPTIONS.QUANT;
          const curCycle = getEffectiveCollectCycle(state, r.dpCode);
          return '<tr class="' + (checked ? 'row-picked' : '') + '" data-dp="' + esc(r.dpCode) + '">' +
            '<td style="text-align:center;"><input type="checkbox" ' + (checked ? 'checked' : '') + ' data-action="dispatch-toggle-one" data-dp="' + esc(r.dpCode) + '" /></td>' +
            '<td><div class="stack"><strong>' + esc(r.dp.name) + '</strong><span class="code-mono">' + esc(r.dpCode) + ' · ' + esc(r.dp.level2 || '') + '</span></div></td>' +
            '<td><div class="inline-dept-cell">' +
              deptTagsHtml +
              '<button class="inline-dept-add-btn" title="添加责任部门" data-action="dispatch-toggle-dept-popover" data-dp="' + esc(r.dpCode) + '" data-testid="btn-add-dept-' + esc(r.dpCode) + '">+</button>' +
              deptPopHtml +
            '</div></td>' +
            '<td><select class="select sm" style="width:98px;height:28px;font-size:12px;" data-action="dispatch-inline-cycle" data-dp="' + esc(r.dpCode) + '" data-testid="select-cycle-' + esc(r.dpCode) + '">' +
              COLLECT_CYCLE_OPTIONS.map(c => '<option value="' + esc(c.value) + '" ' + (c.value === curCycle ? 'selected' : '') + '>' + esc(c.label) + '</option>').join('') +
            '</select></td>' +
            '<td>' + statusHtml + '</td>' +
            '<td><select class="select sm" style="width:176px;height:28px;font-size:12px;" data-action="dispatch-inline-agg-rule" data-dp="' + esc(r.dpCode) + '" data-testid="select-agg-' + esc(r.dpCode) + '">' +
              ruleOpts.map(opt => '<option value="' + esc(opt.value) + '" ' + (opt.value === curRule ? 'selected' : '') + '>' + esc(opt.label) + '</option>').join('') +
            '</select></td>' +
            '<td><button class="btn-link" data-action="open-dispatch-editor" data-dp="' + esc(r.dpCode) + '">高级配置</button></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>'
    ) +
  '</div>';
}
/* ============================================================================
 * 菜单 3：ESG任务填报（/ESG/fillManagement + 子页 OrgTaskList / IndicatorFillInfo）
 * ============================================================================ */
export function renderTasksView(state) {
  if (state.ui.taskSubPage === 'detail') return renderOrgTaskDetailView(state);
  if (state.ui.taskSubPage === 'indicator') return renderIndicatorFillSubView(state);

  const guard = renderStateGuard(state, 'tasks');
  const isEmpty = state.packages.length === 0;

  const headerHtml = '<div class="page-header">' +
    '<div class="page-title">任务填报</div>' +
    (guard || isEmpty ? '' : '<div class="inline-gap"><button class="btn" data-action="open-urge-modal" data-pkg="ALL_PENDING">生成催办单</button></div>') +
  '</div>';

  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  if (isEmpty) {
    return headerHtml + '<div class="page-content"><div class="empty-panel" data-testid="empty-tasks-init">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div>' +
      '<div class="empty-title">暂无填报任务包</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="go-route-dispatch">前往任务下发</button></div>' +
    '</div></div>';
  }
  const { taskStatusFilter } = state.ui;
  const leafEntries = getLeafEntries(state.entries);
  const calcPct = (arr) => arr.length === 0 ? 0 : Math.round((arr.filter(e => e.auditStatus === 'FINAL_APPROVED').length / arr.length) * 100);
  const overallPct = calcPct(leafEntries);
  const ePct = calcPct(leafEntries.filter(e => getEffectiveDp(state, e.dpCode).pillar === 'E'));
  const sPct = calcPct(leafEntries.filter(e => getEffectiveDp(state, e.dpCode).pillar === 'S'));
  const gPct = calcPct(leafEntries.filter(e => getEffectiveDp(state, e.dpCode).pillar === 'G'));
  let totalFilledPeriods = 0;
  let totalExpectedPeriods = 0;
  for (const e of leafEntries) {
    const ps = computeEntryPeriodStats(state, e);
    totalFilledPeriods += ps.filledCount;
    totalExpectedPeriods += ps.expectedCount;
  }
  const periodPct = totalExpectedPeriods === 0 ? 0 : Math.round((totalFilledPeriods / totalExpectedPeriods) * 100);

  const pkgRows = state.packages.map(pkg => ({
    pkg,
    m: computePackageMetrics(pkg, state.packages, state.entries)
  })).filter(row => taskStatusFilter === 'ALL' || row.m.status === taskStatusFilter);

  return headerHtml + '<div class="page-content">' +
    (state.ui.viewState === 'error_conflict' ? '<div class="alert-bar danger" data-testid="banner-conflict"><span>并发更新冲突（409）：EHS安环部刚更新了常州车间填报记录，请刷新后复核。</span><button class="btn btn-sm btn-primary" data-action="retry-normal">拉取最新状态</button></div>' : '') +
    '<div class="period-bar">' +
      '<span class="period-label">披露周期</span>' +
      '<div class="period-control">' +
        '<button class="period-btn prev" disabled>‹</button>' +
        '<select class="period-select"><option selected>' + esc(state.batch.reportYear) + '</option></select>' +
        '<button class="period-btn next" disabled>›</button>' +
      '</div>' +
    '</div>' +
    '<div class="progress-overview">' +
      '<div class="all-progress-card"><div><div class="progress-label-text">总填报进度</div><div class="progress-big-num">' + overallPct + '%</div></div>' + renderRing(overallPct, 136, 11, '#048677') + '</div>' +
      '<div class="progress-grid-4">' +
        '<div class="progress-mini-card"><div><div class="progress-label-row"><span class="progress-bar-icon" style="background:#3AB86E;"></span><span class="progress-label-text">环境</span></div><div class="progress-big-num">' + ePct + '%</div></div>' + renderRing(ePct, 74, 9, '#3AB86E') + '</div>' +
        '<div class="progress-mini-card"><div><div class="progress-label-row"><span class="progress-bar-icon" style="background:#F0D56C;"></span><span class="progress-label-text">社会</span></div><div class="progress-big-num">' + sPct + '%</div></div>' + renderRing(sPct, 74, 9, '#F0D56C') + '</div>' +
        '<div class="progress-mini-card"><div><div class="progress-label-row"><span class="progress-bar-icon" style="background:#6E9FDA;"></span><span class="progress-label-text">治理</span></div><div class="progress-big-num">' + gPct + '%</div></div>' + renderRing(gPct, 74, 9, '#6E9FDA') + '</div>' +
        '<div class="progress-mini-card"><div><div class="progress-label-row"><span class="progress-bar-icon" style="background:#048677;"></span><span class="progress-label-text">期次齐备率</span></div><div class="progress-big-num">' + periodPct + '%</div></div>' + renderRing(periodPct, 74, 9, '#048677') + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="toolbar">' +
      '<div class="section-title">填报任务列表</div>' +
      '<select class="select" style="width:180px;" data-action="task-status-filter">' +
        '<option value="ALL" ' + (taskStatusFilter === 'ALL' ? 'selected' : '') + '>全部填报状态</option>' +
        '<option value="PARTIAL_REJECTED" ' + (taskStatusFilter === 'PARTIAL_REJECTED' ? 'selected' : '') + '>局部退回</option>' +
        '<option value="PENDING_REVIEW" ' + (taskStatusFilter === 'PENDING_REVIEW' ? 'selected' : '') + '>待审核</option>' +
        '<option value="IN_PROGRESS" ' + (taskStatusFilter === 'IN_PROGRESS' ? 'selected' : '') + '>填报中</option>' +
        '<option value="NOT_STARTED" ' + (taskStatusFilter === 'NOT_STARTED' ? 'selected' : '') + '>未开始</option>' +
        '<option value="COMPLETED" ' + (taskStatusFilter === 'COMPLETED' ? 'selected' : '') + '>已完成</option>' +
      '</select>' +
    '</div>' +
    (pkgRows.length === 0
      ? '<div class="empty-panel"><div class="empty-title">当前筛选状态下暂无填报任务</div><button class="btn" data-action="reset-task-filter">查看全部任务</button></div>'
      : '<div class="task-card-list">' + pkgRows.map(({ pkg, m }) =>
        '<div class="task-row-card ' + (pkg.level >= 2 ? 'sub-card ' : '') + (m.rejected > 0 ? 'rejected-card' : '') + '">' +
          '<div class="task-col-name"><div class="inline-gap">' + (pkg.level >= 2 ? '<span class="pill-status pill-info">二级子包</span>' : '') + '<strong>' + esc(pkg.name) + '</strong></div><span class="col-label">' + esc(pkg.deptName) + ' · ' + esc(pkg.orgName) + '</span></div>' +
          '<div class="task-col"><span class="col-label">填报状态</span><div class="inline-gap">' + packagePill(m.status) + '</div></div>' +
          '<div class="task-col-progress"><div class="inline-gap" style="justify-content:space-between;"><span class="col-label">填报进度</span><span class="col-label"><strong style="color:var(--text-primary);">' + m.completed + '</strong>/' + m.total + '</span></div><div class="bar-track"><div class="bar-fill ' + (m.rejected > 0 ? 'danger' : '') + '" style="width:' + m.rate + '%"></div></div></div>' +
          '<div class="task-col-update"><span class="col-label">负责人：' + esc(pkg.assignee) + '</span><span class="col-label">截止：' + esc(pkg.deadline) + (pkg.urgeCount > 0 ? ' · 已催 ' + pkg.urgeCount + ' 次' : '') + '</span></div>' +
          '<div class="task-col-ops">' +
            '<button class="btn-link" data-action="enter-fill-pkg" data-pkg="' + esc(pkg.id) + '">进入填报</button>' +
            '<button class="btn-link" data-action="open-urge-modal" data-pkg="' + esc(pkg.id) + '">催办</button>' +
            '<button class="btn-link" data-action="open-share-modal" data-pkg="' + esc(pkg.id) + '">' + (pkg.shareActive ? '免登链接(开)' : '免登链接') + '</button>' +
          '</div>' +
        '</div>'
      ).join('') + '</div>'
    ) +
  '</div>';
}

function renderOrgTaskDetailView(state) {
  const pkg = state.packages.find(p => p.id === state.ui.selectedPackageId) || state.packages[0];
  if (!pkg) return '<div class="page-header"><div class="page-title">部门任务包填报</div></div><div class="page-content">' + renderStateGuard({ ...state, ui: { ...state.ui, viewState: 'empty' } }, 'tasks') + '</div>';
  const m = computePackageMetrics(pkg, state.packages, state.entries);
  const pkgEntries = state.entries.filter(e => e.packageId === pkg.id);
  const quantEntries = pkgEntries.filter(e => e.sheetType === 'QUANT');
  const qualEntries = pkgEntries.filter(e => e.sheetType === 'QUAL');
  const activeSheet = state.ui.fillSheet;
  const fillCycleFilter = state.ui.fillCycleFilter || 'ALL';
  const sheetEntries = activeSheet === 'QUANT' ? quantEntries : qualEntries;
  const visibleEntries = fillCycleFilter === 'ALL'
    ? sheetEntries
    : sheetEntries.filter(e => (e.collectCycle || getEffectiveCollectCycle(state, e.dpCode)) === fillCycleFilter);
  const hasErrors = Object.keys(state.ui.fieldErrors || {}).length > 0;

  const headerHtml = '<div class="page-header tall">' +
    '<div class="breadcrumb-nav"><button class="breadcrumb-back" data-action="back-task-list">‹ 任务填报</button><span>/</span><span style="color:var(--text-primary);">' + esc(pkg.name) + '</span></div>' +
    '<div class="toolbar">' +
      '<div class="inline-gap" style="gap:16px;">' +
        '<span class="page-title-lg">' + esc(pkg.name) + '</span>' +
        packagePill(m.status) +
        '<div style="width:180px;"><div class="inline-gap" style="justify-content:space-between;margin-bottom:4px;"><span class="col-label">填报进度</span><span class="col-label"><strong style="color:var(--text-primary);">' + m.completed + '</strong>/' + m.total + '</span></div><div class="bar-track"><div class="bar-fill ' + (m.rejected > 0 ? 'danger' : '') + '" style="width:' + m.rate + '%"></div></div></div>' +
      '</div>' +
      '<div class="inline-gap">' +
        '<button class="btn" data-action="export-pkg-excel" data-pkg="' + esc(pkg.id) + '" data-testid="btn-export-pkg-xlsx">导出 Excel</button>' +
        '<button class="btn" data-action="open-excel-import" data-pkg="' + esc(pkg.id) + '">导入回传</button>' +
        '<button class="btn" data-action="open-upload-evidence" data-pkg="' + esc(pkg.id) + '">上传底稿</button>' +
        '<button class="btn btn-primary" data-action="submit-package" data-pkg="' + esc(pkg.id) + '" ' + (hasErrors ? 'disabled' : '') + '>提交已填项</button>' +
      '</div>' +
    '</div>' +
  '</div>';

  const guard = renderStateGuard(state, 'tasks');
  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  return headerHtml + '<div class="page-content">' +
    (state.ui.viewState === 'error_conflict' ? '<div class="alert-bar danger" data-testid="banner-conflict"><span>并发冲突（409）：该指标行已被其他人修改，请刷新最新版本。</span><button class="btn btn-sm btn-primary" data-action="retry-normal">刷新版本</button></div>' : '') +
    '<div class="toolbar">' +
      '<div class="inline-gap">' +
        '<div class="segmented">' +
          '<button class="segmented-item ' + (activeSheet === 'QUANT' ? 'active' : '') + '" data-action="fill-sheet" data-val="QUANT">定量收资表（' + quantEntries.length + '）</button>' +
          '<button class="segmented-item ' + (activeSheet === 'QUAL' ? 'active' : '') + '" data-action="fill-sheet" data-val="QUAL">定性收资表（' + qualEntries.length + '）</button>' +
        '</div>' +
        '<select class="select sm" style="width:116px;" data-action="fill-cycle-filter">' +
          '<option value="ALL" ' + (fillCycleFilter === 'ALL' ? 'selected' : '') + '>全部周期</option>' +
          COLLECT_CYCLE_OPTIONS.map(c => '<option value="' + esc(c.value) + '" ' + (fillCycleFilter === c.value ? 'selected' : '') + '>' + esc(c.label) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<span class="col-label">责任部门：' + esc(pkg.deptName) + ' · 负责人：' + esc(pkg.assignee) + ' · 截止：' + esc(pkg.deadline) + '</span>' +
    '</div>' +
    (visibleEntries.length === 0
      ? '<div class="empty-panel"><div class="empty-title">当前页签下无收资项</div><button class="btn" data-action="fill-sheet" data-val="' + (activeSheet === 'QUANT' ? 'QUAL' : 'QUANT') + '">切换至另一页签</button></div>'
      : (activeSheet === 'QUANT' ? renderQuantTable(state, pkg, visibleEntries) : renderQualTable(state, pkg, visibleEntries))
    ) +
  '</div>';
}

function renderQuantTable(state, pkg, entries) {
  const expandedPeriods = state.ui.expandedPeriodEntries || [];
  return '<div class="table-wrap"><table class="cloud-table"><thead><tr>' +
    '<th style="min-width:200px;">指标与统计边界</th><th style="width:112px;">填报周期</th><th>历史参考</th><th style="min-width:230px;">本年填报内容</th><th>底稿凭证</th><th style="min-width:160px;">状态与操作</th>' +
    '</tr></thead><tbody>' +
    entries.map(e => {
      const dp = getEffectiveDp(state, e.dpCode);
      const err = (state.ui.fieldErrors || {})[e.id] || '';
      const evCount = state.evidences.filter(ev => ev.entryIds.includes(e.id)).length;
      const isDelegated = e.entryMode === 'DELEGATED_AGG';
      const children = isDelegated ? state.entries.filter(c => c.parentEntryId === e.id) : [];
      const isLocked = e.auditStatus === 'FINAL_APPROVED' || isDelegated;
      const pStats = computeEntryPeriodStats(state, e);
      const isMultiPeriod = !isDelegated && pStats.cycle !== 'ANNUAL';
      const isPeriodOpen = expandedPeriods.includes(e.id);
      const unitOptions = (dp.allowedUnits.length ? dp.allowedUnits : [e.stdUnit || '个']).map(u => '<option value="' + esc(u) + '" ' + (u === e.rawUnit ? 'selected' : '') + '>' + esc(u) + '</option>').join('');
      const valCell = isDelegated
        ? '<div class="stack"><span class="pill-status pill-info">已二次拆单（' + children.length + ' 子包）</span><div><span class="val-em">' + (e.stdValue !== null ? e.stdValue : '待汇总') + '</span><span class="val-unit">' + (e.stdValue !== null ? esc(e.stdUnit) : '') + '</span></div><button class="btn-link" style="text-align:left;" data-action="open-sub-entries" data-entry="' + esc(e.id) + '">查看子包明细</button></div>'
        : isMultiPeriod
          ? '<div class="stack" style="gap:5px;">' +
              '<div class="inline-gap" style="gap:6px;flex-wrap:nowrap;">' +
                '<span class="val-em" style="font-size:15px;">' + (e.rawValue !== '' && e.rawValue !== null && e.rawValue !== undefined ? esc(e.rawValue) : '待按期填报') + '</span>' +
                '<select class="select sm" style="width:88px;height:26px;" ' + (isLocked ? 'disabled' : '') + ' data-action="edit-raw-unit" data-entry="' + esc(e.id) + '">' + unitOptions + '</select>' +
                '<button class="btn btn-sm" style="height:26px;padding:0 9px;font-size:12px;" data-action="toggle-period-grid" data-entry="' + esc(e.id) + '" data-testid="btn-period-grid-' + esc(e.id) + '">' + (isPeriodOpen ? '收起期次' : '按期填报') + '</button>' +
              '</div>' +
              '<div class="inline-gap" style="gap:6px;">' +
                '<span class="col-label">' + esc(getTimeAggLabel(pStats.timeAgg)) + '</span>' +
                (e.stdValue !== null && e.rawUnit !== e.stdUnit ? '<span class="pill-status pill-info">换算：' + e.stdValue + ' ' + esc(e.stdUnit) + '</span>' : '') +
                (pStats.missingLabels.length > 0 ? '<span class="pill-status pill-warn">缺 ' + esc(pStats.missingLabels.slice(0, 3).join('、')) + (pStats.missingLabels.length > 3 ? '等' + pStats.missingLabels.length + '期' : '') + '</span>' : '<span class="pill-status pill-success">全期齐备</span>') +
              '</div>' +
              (e.yoyAlert ? '<span class="pill-status pill-warn">较上年波动超50%</span>' : '') +
            '</div>'
        : '<div class="stack"><div class="inline-gap" style="gap:6px;flex-wrap:nowrap;"><input class="input sm ' + (err ? 'error' : '') + '" style="width:110px;" placeholder="请输入数值" value="' + esc(e.rawValue) + '" ' + (isLocked ? 'disabled' : '') + ' data-action="edit-raw-val" data-entry="' + esc(e.id) + '" /><select class="select sm" style="width:94px;" ' + (isLocked ? 'disabled' : '') + ' data-action="edit-raw-unit" data-entry="' + esc(e.id) + '">' + unitOptions + '</select></div>' +
          (err ? '<span class="field-error">' + esc(err) + '</span>' : '') +
          (!err && e.stdValue !== null && e.rawUnit !== e.stdUnit ? '<span class="pill-status pill-info">标准换算：' + e.stdValue + ' ' + esc(e.stdUnit) + '</span>' : '') +
          (e.yoyAlert ? '<span class="pill-status pill-warn">较上年波动超50%</span>' : '') + '</div>';
      const periodRowHtml = (isMultiPeriod && isPeriodOpen)
        ? '<tr class="period-expand-row" data-testid="period-grid-' + esc(e.id) + '"><td colspan="6">' +
            '<div class="period-grid-panel">' +
              '<div class="period-grid-head">' +
                '<div class="inline-gap"><strong>' + esc(dp.name) + ' · ' + esc(getCycleLabel(pStats.cycle)) + '明细填报</strong><span class="col-label">单位：' + esc(e.rawUnit || e.stdUnit || '-') + ' · 时间汇总：' + esc(getTimeAggLabel(pStats.timeAgg)) + '</span></div>' +
                '<span class="col-label">当前汇总值：<strong style="color:var(--brand);font-size:14px;">' + (e.stdValue !== null ? e.stdValue + ' ' + esc(e.stdUnit) : '待填报') + '</strong>（已填 ' + pStats.filledCount + '/' + pStats.expectedCount + ' 期）</span>' +
              '</div>' +
              '<div class="period-grid-cells ' + (pStats.cycle === 'MONTHLY' ? 'cols-6' : 'cols-4') + '">' +
                pStats.expectedSlots.map(slot => {
                  const v = (e.periodValues || {})[slot.key] ?? '';
                  return '<label class="period-cell-item">' +
                    '<span class="period-cell-label">' + esc(slot.label) + '</span>' +
                    '<input class="input sm" type="text" placeholder="数值" value="' + esc(v) + '" ' + (isLocked ? 'disabled' : '') + ' data-action="edit-period-val" data-entry="' + esc(e.id) + '" data-period="' + esc(slot.key) + '" data-testid="input-period-' + esc(e.id) + '-' + esc(slot.key) + '" />' +
                  '</label>';
                }).join('') +
              '</div>' +
            '</div>' +
          '</td></tr>'
        : '';
      return '<tr class="' + (e.auditStatus === 'REJECTED' ? 'row-rejected ' : '') + (isDelegated ? 'row-delegated' : '') + '">' +
        '<td><div class="stack"><div class="inline-gap"><strong>' + esc(dp.name) + '</strong>' + priorityPill(e.priority) + '</div><span class="cloud-tag org">' + esc(e.orgName) + ' · ' + esc(e.sliceLabel) + '</span></div></td>' +
        '<td><div class="stack" style="gap:4px;">' + cyclePill(pStats.cycle) + '<span class="col-label">' + pStats.filledCount + '/' + pStats.expectedCount + (pStats.cycle === 'MONTHLY' ? ' 月' : pStats.cycle === 'QUARTERLY' ? ' 季' : ' 年') + '</span></div></td>' +
        '<td><div class="stack" style="white-space:nowrap;"><span class="col-label">2024: ' + esc(e.history2024 || '-') + '</span><span class="col-label">2025: ' + esc(e.history2025 || '-') + '</span></div></td>' +
        '<td>' + valCell + '</td>' +
        '<td><div class="stack">' + evidencePill(e.evidenceStatus) + '<button class="btn-link" style="text-align:left;" data-action="open-entry-evidences" data-entry="' + esc(e.id) + '">底稿（' + evCount + '）</button></div></td>' +
        '<td><div class="stack">' + auditPill(e.auditStatus) + (e.auditStatus === 'REJECTED' && e.rejectReason ? '<span class="field-error">' + esc(e.rejectReason) + '</span>' : '') + '<div class="inline-gap" style="gap:12px;"><button class="btn-link" data-action="open-indicator-detail" data-entry="' + esc(e.id) + '">口径/详情</button>' + (!isDelegated && pkg.level === 1 && state.batch.orgs.length > 1 && e.auditStatus !== 'FINAL_APPROVED' ? '<button class="btn-link" data-action="open-delegate-modal" data-entry="' + esc(e.id) + '">二次拆单</button>' : '') + '</div></div></td>' +
      '</tr>' + periodRowHtml;
    }).join('') +
    '</tbody></table></div>';
}

function renderQualTable(state, pkg, entries) {
  return '<div class="table-wrap"><table class="cloud-table"><thead><tr>' +
    '<th style="min-width:180px;">定性收资项</th><th style="min-width:300px;">管理举措 / 不适用说明</th><th>佐证材料</th><th style="min-width:140px;">状态与操作</th>' +
    '</tr></thead><tbody>' +
    entries.map(e => {
      const dp = getEffectiveDp(state, e.dpCode);
      const evCount = state.evidences.filter(ev => ev.entryIds.includes(e.id)).length;
      const isLocked = e.auditStatus === 'FINAL_APPROVED';
      const inputHtml = e.naConfirmed
        ? '<textarea class="textarea" rows="3" placeholder="填写不适用客观依据" ' + (isLocked ? 'disabled' : '') + ' data-action="edit-na-reason" data-entry="' + esc(e.id) + '">' + esc(e.naReason) + '</textarea>'
        : '<textarea class="textarea" rows="3" placeholder="填写管理制度、举措与成效" ' + (isLocked ? 'disabled' : '') + ' data-action="edit-qual-text" data-entry="' + esc(e.id) + '">' + esc(e.qualResponse || '') + '</textarea>';
      return '<tr class="' + (e.auditStatus === 'REJECTED' ? 'row-rejected' : '') + '">' +
        '<td><div class="stack"><strong>' + esc(dp.name) + '</strong><div class="inline-gap">' + priorityPill(e.priority) + (e.naPrejudgment ? '<span class="pill-status pill-info">预判不适用</span>' : '') + '</div></div></td>' +
        '<td><div class="stack"><label class="inline-gap" style="cursor:pointer;"><input type="checkbox" ' + (e.naConfirmed ? 'checked' : '') + ' ' + (isLocked ? 'disabled' : '') + ' data-action="toggle-na" data-entry="' + esc(e.id) + '" /><span>确认本年度不适用（A股第七条）</span></label>' + inputHtml + '</div></td>' +
        '<td><div class="stack">' + evidencePill(e.evidenceStatus) + '<button class="btn-link" style="text-align:left;" data-action="open-entry-evidences" data-entry="' + esc(e.id) + '">底稿（' + evCount + '）</button></div></td>' +
        '<td><div class="stack">' + auditPill(e.auditStatus) + '<button class="btn-link" style="text-align:left;" data-action="open-indicator-detail" data-entry="' + esc(e.id) + '">口径/详情</button></div></td>' +
      '</tr>';
    }).join('') +
    '</tbody></table></div>';
}

function renderIndicatorFillSubView(state) {
  const pkg = state.packages.find(p => p.id === state.ui.selectedPackageId) || state.packages[0];
  const pkgEntries = state.entries.filter(e => e.packageId === pkg.id);
  const entry = state.entries.find(e => e.id === state.ui.activeEntryId) || pkgEntries[0];
  const dp = entry ? getEffectiveDp(state, entry.dpCode) : null;
  const aiOn = state.ui.aiEnabled && state.ui.viewState !== 'error_ai';
  const mode = aiOn ? state.ui.qaTab : 'faq';

  return '<div class="page-header tall">' +
    '<div class="breadcrumb-nav"><button class="breadcrumb-back" data-action="back-task-list">‹ 任务填报</button><span>/</span><button class="breadcrumb-back" data-action="back-task-detail">' + esc(pkg.name) + '</button><span>/</span><span style="color:var(--text-primary);">' + esc(dp?.name || '指标详情') + '</span></div>' +
    '<div class="toolbar">' +
      '<div class="inline-gap"><span class="page-title-lg">' + esc(dp?.name || '') + '</span>' + (entry ? auditPill(entry.auditStatus) : '') + (entry ? priorityPill(entry.priority) : '') + '</div>' +
      '<div class="inline-gap"><button class="btn" data-action="open-entry-evidences" data-entry="' + esc(entry?.id || '') + '">查看底稿</button><button class="btn btn-primary" data-action="back-task-detail">返回指标列表</button></div>' +
    '</div>' +
  '</div>' +
  '<div class="page-content"><div class="indicator-detail-shell">' +
    '<div class="indicator-nav-list">' + pkgEntries.map(it => {
      const itd = getEffectiveDp(state, it.dpCode);
      return '<button class="indicator-nav-item ' + (it.id === entry?.id ? 'active' : '') + '" data-action="open-indicator-detail" data-entry="' + esc(it.id) + '"><div class="inline-gap" style="justify-content:space-between;"><strong>' + esc(itd.name) + '</strong>' + auditPill(it.auditStatus) + '</div><span class="col-label">' + esc(it.orgName) + ' · ' + esc(it.sliceLabel) + '</span></button>';
    }).join('') + '</div>' +
    '<div class="stack" style="gap:16px;">' +
      (entry && dp ? '<div class="indicator-detail-card">' +
        '<div class="detail-kv-grid">' +
          '<div class="detail-kv"><span class="detail-kv-label">指标编码 / 汇总规则</span><span class="detail-kv-val">' + esc(dp.dpCode) + ' · ' + esc(dp.aggRule) + '</span></div>' +
          '<div class="detail-kv"><span class="detail-kv-label">统计主体与边界</span><span class="detail-kv-val">' + esc(entry.orgName) + ' · ' + esc(entry.sliceLabel) + '</span></div>' +
          '<div class="detail-kv"><span class="detail-kv-label">参考准则条款</span><span class="detail-kv-val">' + esc(dp.clauses.join(' / ')) + '</span></div>' +
        '</div>' +
        '<div class="stack" style="gap:6px;"><strong>口径说明与访谈引导</strong><span>' + esc(entry.guidance) + '</span><span class="col-label">必备底稿清单：' + esc((dp.requiredEvidences || []).join('；') || '无') + '</span></div>' +
      '</div>' : '') +
      '<div class="panel-card">' +
        '<div class="panel-head"><strong>口径答疑</strong>' +
          (aiOn ? '<div class="segmented" style="height:30px;"><button class="segmented-item ' + (mode === 'ai' ? 'active' : '') + '" style="height:24px;padding:0 10px;font-size:12px;" data-action="qa-tab" data-val="ai">AI 口径助手</button><button class="segmented-item ' + (mode === 'faq' ? 'active' : '') + '" style="height:24px;padding:0 10px;font-size:12px;" data-action="qa-tab" data-val="faq">静态 FAQ</button></div>' : '<span class="pill-status pill-neutral">静态口径模式</span>') +
        '</div>' +
        '<div class="panel-body">' +
          (state.ui.viewState === 'error_ai' && state.ui.aiEnabled ? '<div class="alert-bar warn" style="margin-bottom:12px;">AI 助手暂不可用，已切换为静态 FAQ。</div>' : '') +
          (mode === 'ai'
            ? '<div class="qa-list" style="margin-bottom:10px;">' + state.ui.qaMessages.map(msg => '<div class="qa-bubble ' + msg.role + '">' + esc(msg.text) + '</div>').join('') + '</div><div class="inline-gap" style="flex-wrap:nowrap;"><input class="input sm" style="flex:1;" placeholder="输入填报口径疑问" value="' + esc(state.ui.qaDraft) + '" data-action="qa-input" /><button class="btn btn-ai btn-sm" data-action="qa-send">提问</button></div>'
            : '<div class="stack" style="gap:8px;">' + STATIC_FAQ.map(f => '<div class="faq-card"><strong>' + esc(f.q) + '</strong><span style="color:var(--text-secondary);">' + esc(f.a) + '</span></div>').join('') + '</div>'
          ) +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div></div>';
}
/* ============================================================================
 * 菜单 4：部门进度矩阵与催办
 * ============================================================================ */
export function renderMatrixView(state) {
  const guard = renderStateGuard(state, 'matrix');
  const isEmpty = getLeafEntries(state.entries).length === 0;

  const headerHtml = '<div class="page-header">' +
    '<div class="page-title">进度查看</div>' +
    (guard || isEmpty ? '' : '<div class="inline-gap"><button class="btn btn-primary" data-action="open-urge-modal" data-pkg="ALL_PENDING">生成催办单</button></div>') +
  '</div>';

  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  if (isEmpty) {
    return headerHtml + '<div class="page-content"><div class="empty-panel" data-testid="empty-matrix-init">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg></div>' +
      '<div class="empty-title">暂无部门进度数据</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="go-route-dispatch">前往任务下发</button></div>' +
    '</div></div>';
  }
  const matrixCycle = state.ui.matrixCycleFilter || 'ALL';
  const matrix = computeMatrixBoard(state, matrixCycle);
  const allLeafEntries = getLeafEntries(state.entries);
  const leafEntries = matrixCycle === 'ALL'
    ? allLeafEntries
    : allLeafEntries.filter(e => (e.collectCycle || getEffectiveCollectCycle(state, e.dpCode)) === matrixCycle);
  const readyCount = leafEntries.filter(e => e.auditStatus === 'FINAL_APPROVED').length;
  const rejectedCount = leafEntries.filter(e => e.auditStatus === 'REJECTED').length;
  const pendingCount = leafEntries.length - readyCount - rejectedCount;
  let filledPeriods = 0;
  let expectedPeriods = 0;
  for (const e of leafEntries) {
    const ps = computeEntryPeriodStats(state, e);
    filledPeriods += ps.filledCount;
    expectedPeriods += ps.expectedCount;
  }

  return headerHtml + '<div class="page-content">' +
    '<div class="toolbar">' +
      '<div class="segmented">' +
        '<button class="segmented-item ' + (matrixCycle === 'ALL' ? 'active' : '') + '" data-action="matrix-cycle-filter" data-val="ALL">全部周期</button>' +
        '<button class="segmented-item ' + (matrixCycle === 'MONTHLY' ? 'active' : '') + '" data-action="matrix-cycle-filter" data-val="MONTHLY">月度</button>' +
        '<button class="segmented-item ' + (matrixCycle === 'QUARTERLY' ? 'active' : '') + '" data-action="matrix-cycle-filter" data-val="QUARTERLY">季度</button>' +
        '<button class="segmented-item ' + (matrixCycle === 'ANNUAL' ? 'active' : '') + '" data-action="matrix-cycle-filter" data-val="ANNUAL">年度</button>' +
      '</div>' +
      '<span class="col-label">期次完成：<strong>' + filledPeriods + '/' + expectedPeriods + '</strong></span>' +
    '</div>' +
    '<div class="summary-strip">' +
      '<div class="summary-tile"><span class="summary-tile-label">法人主体</span><span class="summary-tile-val">' + state.batch.orgs.length + '</span></div>' +
      '<div class="summary-tile"><span class="summary-tile-label">已终审</span><span class="summary-tile-val success">' + readyCount + '</span></div>' +
      '<div class="summary-tile"><span class="summary-tile-label">进行中</span><span class="summary-tile-val warn">' + pendingCount + '</span></div>' +
      '<div class="summary-tile"><span class="summary-tile-label">已退回</span><span class="summary-tile-val danger">' + rejectedCount + '</span></div>' +
    '</div>' +
    '<div class="table-wrap"><table class="matrix-table"><thead><tr>' +
      '<th style="text-align:left;min-width:160px;">部门 \\ 主体</th>' +
      matrix.orgCols.map(o => '<th>' + esc(o.name) + '</th>').join('') +
    '</tr></thead><tbody>' +
    matrix.rows.map(r => '<tr><td class="dept-head">' + esc(r.dept.name) + '</td>' +
      r.cells.map(c => {
        if (c.total === 0) return '<td><div class="matrix-tile na">—</div></td>';
        const lbl = c.state === 'ok' ? '已齐备' : c.state === 'danger' ? '退回/异常' : (c.expectedPeriods > c.total ? ('期次 ' + c.filledPeriods + '/' + c.expectedPeriods) : '填报中');
        return '<td><div class="matrix-tile ' + c.state + '" data-action="jump-dept-org" data-dept="' + esc(r.dept.id) + '" data-org="' + esc(c.orgId) + '"><strong>' + c.ready + '/' + c.total + '</strong><span>' + lbl + '</span></div></td>';
      }).join('') +
    '</tr>').join('') +
    '</tbody></table></div>' +
  '</div>';
}

/* ============================================================================
 * 菜单 5：数据审核台
 * ============================================================================ */
export function renderReviewView(state) {
  const headerHtml = '<div class="page-header">' +
    '<div class="page-title">数据审核</div>' +
    '<div class="inline-gap"><span class="cloud-tag">' + (state.ui.role === 'coordinator' ? '终审 · ESG 统筹人' : state.ui.role === 'dept_head' ? '初审 · 部门负责人' : '只读 · 填报人') + '</span></div>' +
  '</div>';

  const guard = renderStateGuard(state, 'review');
  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  const tab = state.ui.reviewTab || 'PENDING';
  const reviewCycle = state.ui.reviewCycleFilter || 'ALL';
  const leafEntries = getLeafEntries(state.entries);
  if (leafEntries.length === 0) {
    return headerHtml + '<div class="page-content"><div class="empty-panel" data-testid="empty-review-init">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></div>' +
      '<div class="empty-title">暂无待审核数据</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="go-route-tasks">前往任务填报</button></div>' +
    '</div></div>';
  }
  const scopedEntries = reviewCycle === 'ALL'
    ? leafEntries
    : leafEntries.filter(e => (e.collectCycle || getEffectiveCollectCycle(state, e.dpCode)) === reviewCycle);
  const pendingList = scopedEntries.filter(e => e.auditStatus === 'SUBMITTED' || e.auditStatus === 'L1_APPROVED');
  const rejectedList = scopedEntries.filter(e => e.auditStatus === 'REJECTED');
  const approvedList = scopedEntries.filter(e => e.auditStatus === 'FINAL_APPROVED');
  const shown = tab === 'PENDING' ? pendingList : tab === 'REJECTED' ? rejectedList : approvedList;

  return headerHtml + '<div class="page-content">' +
    '<div class="toolbar">' +
      '<div class="segmented">' +
        '<button class="segmented-item ' + (tab === 'PENDING' ? 'active' : '') + '" data-action="review-tab" data-val="PENDING">待审核（' + pendingList.length + '）</button>' +
        '<button class="segmented-item ' + (tab === 'REJECTED' ? 'active' : '') + '" data-action="review-tab" data-val="REJECTED">已退回（' + rejectedList.length + '）</button>' +
        '<button class="segmented-item ' + (tab === 'APPROVED' ? 'active' : '') + '" data-action="review-tab" data-val="APPROVED">已终审通过（' + approvedList.length + '）</button>' +
      '</div>' +
      '<select class="select sm" style="width:116px;" data-action="review-cycle-filter">' +
        '<option value="ALL" ' + (reviewCycle === 'ALL' ? 'selected' : '') + '>全部周期</option>' +
        COLLECT_CYCLE_OPTIONS.map(c => '<option value="' + esc(c.value) + '" ' + (reviewCycle === c.value ? 'selected' : '') + '>' + esc(c.label) + '</option>').join('') +
      '</select>' +
    '</div>' +
    (shown.length === 0
      ? '<div class="empty-panel"><div class="empty-title">当前审核分组下暂无数据行</div></div>'
      : '<div class="table-wrap"><table class="cloud-table"><thead><tr><th style="min-width:200px;">指标与主体边界</th><th>责任部门</th><th style="width:108px;">周期与期次</th><th>填报结果</th><th>底稿状态</th><th>审核状态</th><th style="width:180px;">审核操作</th></tr></thead><tbody>' +
        shown.map(e => {
          const dp = getEffectiveDp(state, e.dpCode);
          const pkg = state.packages.find(p => p.id === e.packageId);
          const isSub = pkg && pkg.level >= 2;
          const pStats = computeEntryPeriodStats(state, e);
          const valText = e.sheetType === 'QUANT' ? (e.stdValue !== null ? e.stdValue + ' ' + e.stdUnit : '-') : (e.naConfirmed ? '不适用：' + e.naReason : (e.qualResponse || '-'));
          return '<tr class="' + (e.auditStatus === 'REJECTED' ? 'row-rejected' : '') + '">' +
            '<td><div class="stack"><div class="inline-gap"><strong>' + esc(dp.name) + '</strong>' + priorityPill(e.priority) + (isSub ? '<span class="pill-status pill-info">二级子包</span>' : '') + '</div><span class="col-label">' + esc(e.orgName) + ' · ' + esc(e.sliceLabel) + '</span></div></td>' +
            '<td>' + esc(e.deptName) + '</td>' +
            '<td><div class="stack" style="gap:4px;">' + cyclePill(pStats.cycle) + '<span class="col-label">' + pStats.filledCount + '/' + pStats.expectedCount + (pStats.cycle === 'MONTHLY' ? '月' : pStats.cycle === 'QUARTERLY' ? '季' : '年') + '</span></div></td>' +
            '<td style="max-width:240px;white-space:normal;word-break:break-word;"><div class="stack"><span class="' + (e.sheetType === 'QUANT' ? 'val-em' : 'qual-preview-text') + '">' + esc(valText) + '</span>' + (e.yoyAlert ? '<span class="pill-status pill-warn">较上年波动超50%</span>' : '') + '</div></td>' +
            '<td><div class="stack">' + evidencePill(e.evidenceStatus) + '<button class="btn-link" style="text-align:left;" data-action="open-entry-evidences" data-entry="' + esc(e.id) + '">查看底稿</button></div></td>' +
            '<td><div class="stack">' + auditPill(e.auditStatus) + (e.auditStatus === 'REJECTED' && e.rejectReason ? '<span class="field-error">' + esc(e.rejectReason) + '</span>' : '') + '</div></td>' +
            '<td><div class="inline-gap" style="gap:12px;">' +
              (state.ui.role === 'coordinator' && (e.auditStatus === 'SUBMITTED' || e.auditStatus === 'L1_APPROVED') ? '<button class="btn-link" data-action="approve-entry" data-entry="' + esc(e.id) + '">终审通过</button><button class="btn-link danger" data-action="open-reject-modal" data-entry="' + esc(e.id) + '">退回</button>' : '') +
              (state.ui.role === 'dept_head' && isSub && e.auditStatus === 'SUBMITTED' ? '<button class="btn-link" data-action="l1-approve-entry" data-entry="' + esc(e.id) + '">初审通过</button><button class="btn-link danger" data-action="open-reject-modal" data-entry="' + esc(e.id) + '">退回</button>' : '') +
              (state.ui.role === 'coordinator' && e.auditStatus === 'FINAL_APPROVED' ? '<button class="btn-link danger" data-action="open-reject-modal" data-entry="' + esc(e.id) + '">撤销退回</button>' : '') +
              '<button class="btn-link" data-action="enter-fill-pkg" data-pkg="' + esc(e.packageId) + '">查看任务包</button>' +
            '</div></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>'
    ) +
  '</div>';
}

/* ============================================================================
 * 菜单 6：原始底稿证据库
 * ============================================================================ */
export function renderEvidencesView(state) {
  const inboxList = state.evidences.filter(e => e.inboxState === 'INBOX');
  const archivedList = state.evidences.filter(e => e.inboxState === 'ARCHIVED');
  const alertList = state.evidences.filter(e => e.verifyStatus === 'EXPIRED' || e.verifyStatus === 'ENTITY_MISMATCH');
  const guard = renderStateGuard(state, 'evidences');
  const isEmpty = state.evidences.length === 0;

  const headerHtml = '<div class="page-header">' +
    '<div class="page-title">原始底稿证据库</div>' +
    (guard || isEmpty ? '' : (
      '<div class="inline-gap">' +
        (state.ui.aiEnabled && inboxList.length > 0 && state.ui.viewState !== 'error_ai' ? '<button class="btn btn-ai" data-action="ai-ocr-inbox">AI 归档 (' + inboxList.length + ')</button>' : '') +
        '<button class="btn" data-action="export-evidence-zip" data-testid="btn-export-evidence-zip">下载底稿包 (.zip)</button>' +
        '<button class="btn btn-primary" data-action="open-upload-evidence">上传底稿</button>' +
      '</div>'
    )) +
  '</div>';

  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  if (isEmpty) {
    return headerHtml + '<div class="page-content"><div class="empty-panel" data-testid="empty-evidences-init">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></div>' +
      '<div class="empty-title">暂无证明底稿</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="open-upload-evidence">上传底稿</button></div>' +
    '</div></div>';
  }
  const { evidenceTab } = state.ui;
  const shown = evidenceTab === 'INBOX' ? inboxList : evidenceTab === 'ALERT' ? alertList : archivedList;

  return headerHtml + '<div class="page-content">' +
    (state.ui.viewState === 'error_ai' && state.ui.aiEnabled ? '<div class="alert-bar warn">多模态 OCR 服务暂不可用，上传文件已进入待归档收件箱，可直接手工挂载并触发规则重命名。</div>' : '') +
    '<div class="toolbar"><div class="segmented">' +
      '<button class="segmented-item ' + (evidenceTab === 'ARCHIVED' ? 'active' : '') + '" data-action="evidence-tab" data-val="ARCHIVED">已规范归档（' + archivedList.length + '）</button>' +
      '<button class="segmented-item ' + (evidenceTab === 'INBOX' ? 'active' : '') + '" data-action="evidence-tab" data-val="INBOX">待归档收件箱（' + inboxList.length + '）</button>' +
      '<button class="segmented-item ' + (evidenceTab === 'ALERT' ? 'active' : '') + '" data-action="evidence-tab" data-val="ALERT">证书过期 / 异常（' + alertList.length + '）</button>' +
    '</div></div>' +
    (shown.length === 0
      ? '<div class="empty-panel"><div class="empty-title">当前分类下暂无底稿文件</div><button class="btn btn-primary" data-action="open-upload-evidence">上传底稿文件</button></div>'
      : '<div class="table-wrap"><table class="cloud-table"><thead><tr><th>规范归档文件名</th><th>单据类别与统计期间</th><th>归属主体 / 部门</th><th>核验状态与关键值</th><th style="width:180px;">操作</th></tr></thead><tbody>' +
        shown.map(ev => '<tr class="' + (ev.verifyStatus === 'EXPIRED' ? 'row-rejected' : '') + '">' +
          '<td><div class="stack"><strong>' + esc(ev.stdFileName || '待挂载重命名') + '</strong><span class="code-mono">' + esc(ev.origFileName) + '</span></div></td>' +
          '<td><div class="stack"><span>' + esc(ev.docCategory) + '</span><span class="code-mono">' + (ev.periodStart ? esc(ev.periodStart + ' ~ ' + ev.periodEnd) : '未标期间') + '</span></div></td>' +
          '<td><div class="stack"><span>' + esc(ev.orgName) + '</span><span class="col-label">' + esc(ev.deptName) + '</span></div></td>' +
          '<td><div class="stack"><div class="inline-gap">' + (ev.verifyStatus === 'PASS' ? '<span class="pill-status pill-success">有效</span>' : ev.verifyStatus === 'EXPIRED' ? '<span class="pill-status pill-danger">证书已过期</span>' : '<span class="pill-status pill-warn">待核验</span>') + (ev.extractedValue ? '<span class="val-em">' + esc(ev.extractedValue + ' ' + ev.extractedUnit) + '</span>' : '') + '</div>' + (ev.certValidUntil ? '<span class="code-mono">有效期：' + esc(ev.certValidUntil) + '</span>' : '') + '</div></td>' +
          '<td><div class="inline-gap" style="gap:12px;"><button class="btn-link" data-action="open-evidence-preview" data-ev="' + esc(ev.id) + '">预览</button><button class="btn-link" data-action="open-evidence-bind" data-ev="' + esc(ev.id) + '">' + (ev.inboxState === 'INBOX' ? '挂载' : '编辑') + '</button></div></td>' +
        '</tr>').join('') +
        '</tbody></table></div>'
    ) +
  '</div>';
}

/* ============================================================================
 * 菜单 7：ESG数据管理（/ESG/summary）
 * ============================================================================ */
export function renderSummaryView(state) {
  const includeDraft = state.ui.ledgerPreviewMode;
  const periodView = state.ui.summaryPeriodView || 'ANNUAL';
  const rows = computeGroupLedger(state, includeDraft);
  const completeCount = rows.filter(r => r.calcStatus === 'COMPLETE').length;
  const pct = rows.length ? Math.round((completeCount / rows.length) * 100) : 0;
  const latestSnap = state.snapshots[0];
  const guard = renderStateGuard(state, 'summary');
  const isEmpty = rows.length === 0;

  const headerHtml = '<div class="page-header">' +
    '<div class="page-header-left">' +
      '<div class="period-bar"><span class="period-label">披露周期</span><div class="period-control"><button class="period-btn prev" disabled>‹</button><select class="period-select"><option selected>' + esc(state.batch.reportYear) + '</option></select><button class="period-btn next" disabled>›</button></div></div>' +
      (guard || isEmpty ? '' : '<div style="width:220px;"><div class="inline-gap" style="justify-content:space-between;margin-bottom:4px;"><span class="col-label">合并就绪度</span><span class="col-label"><strong style="color:var(--text-primary);">' + completeCount + '</strong>/' + rows.length + '</span></div><div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div></div>') +
    '</div>' +
    (guard || isEmpty ? '' : '<div class="inline-gap"><button class="btn" data-action="export-ledger-excel" data-testid="btn-export-ledger-xlsx">导出 Excel</button><button class="btn btn-primary" data-action="publish-snapshot">固化快照</button></div>') +
  '</div>';

  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';
  if (isEmpty) {
    return headerHtml + '<div class="page-content"><div class="empty-panel" data-testid="empty-summary-init">' +
      '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg></div>' +
      '<div class="empty-title">暂无汇总指标数据</div>' +
      '<div class="inline-gap"><button class="btn btn-primary" data-action="go-route-indicators">前往配置指标体系</button></div>' +
    '</div></div>';
  }

  let tableHtml = '';
  if (periodView === 'QUARTERLY') {
    const body = PILLAR_GROUPS.map(grp => {
      const grpRows = rows.filter(r => r.pillar === grp.pillar);
      if (grpRows.length === 0) return '';
      return '<tr class="group-row-' + grp.key + '"><td colspan="8">' + grp.title + '（' + grpRows.length + ' 项）</td></tr>' +
        grpRows.map(r => '<tr>' +
          '<td><div class="stack"><strong>' + esc(r.name) + '</strong><span class="code-mono">' + esc(r.metricCode) + ' · ' + esc(r.stdUnit || '-') + '</span></div></td>' +
          '<td><div class="stack" style="gap:3px;">' + cyclePill(r.collectCycle) + (r.collectCycle !== 'ANNUAL' ? '<span class="col-label">' + esc(getTimeAggLabel(r.timeAggRule)) + '</span>' : '') + '</div></td>' +
          [0, 1, 2, 3].map(idx => {
            const v = r.quarterValues?.[idx];
            return '<td>' + (v !== null && v !== undefined ? '<span class="val-em">' + v + '</span>' : '<span class="col-label">—</span>') + '</td>';
          }).join('') +
          '<td>' + (r.value !== null ? '<span class="val-em" style="color:var(--brand);">' + r.value + '</span><span class="val-unit">' + esc(r.stdUnit) + '</span>' : '<span class="col-label">—</span>') + '</td>' +
          '<td style="white-space:nowrap;"><button class="btn-link" data-action="open-trace-drawer" data-metric="' + esc(r.metricCode) + '">溯源详情</button></td>' +
        '</tr>').join('');
    }).join('');
    tableHtml = '<div class="table-wrap"><table class="cloud-table" data-testid="summary-quarterly-table"><thead><tr>' +
      '<th style="min-width:210px;">指标</th><th style="width:110px;">采集频率</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th><th>年度汇总</th><th style="width:84px;">操作</th>' +
    '</tr></thead><tbody>' + body + '</tbody></table></div>';
  } else if (periodView === 'MONTHLY') {
    const body = PILLAR_GROUPS.map(grp => {
      const grpRows = rows.filter(r => r.pillar === grp.pillar);
      if (grpRows.length === 0) return '';
      return '<tr class="group-row-' + grp.key + '"><td colspan="15">' + grp.title + '（' + grpRows.length + ' 项）</td></tr>' +
        grpRows.map(r => '<tr>' +
          '<td class="sticky-col-left"><div class="stack"><strong>' + esc(r.name) + '</strong><span class="code-mono">' + esc(r.metricCode) + ' · ' + esc(r.stdUnit || '-') + '</span></div></td>' +
          Array.from({ length: 12 }, (_, idx) => {
            const v = r.monthValues?.[idx];
            return '<td style="white-space:nowrap;">' + (v !== null && v !== undefined ? '<span class="val-em">' + v + '</span>' : '<span class="col-label">—</span>') + '</td>';
          }).join('') +
          '<td style="white-space:nowrap;">' + (r.value !== null ? '<span class="val-em" style="color:var(--brand);">' + r.value + '</span>' : '<span class="col-label">—</span>') + '</td>' +
          '<td class="sticky-col-right"><button class="btn-link" data-action="open-trace-drawer" data-metric="' + esc(r.metricCode) + '">溯源详情</button></td>' +
        '</tr>').join('');
    }).join('');
    tableHtml = '<div class="table-wrap sticky-lr"><table class="cloud-table single-line" data-testid="summary-monthly-table"><thead><tr>' +
      '<th class="sticky-col-left">指标</th>' +
      Array.from({ length: 12 }, (_, idx) => '<th style="min-width:74px;">' + (idx + 1) + '月</th>').join('') +
      '<th style="min-width:96px;">年度汇总</th><th class="sticky-col-right">操作</th>' +
    '</tr></thead><tbody>' + body + '</tbody></table></div>';
  } else {
    const groupedHtml = PILLAR_GROUPS.map(grp => {
      const grpRows = rows.filter(r => r.pillar === grp.pillar);
      if (grpRows.length === 0) return '';
      return '<tr class="group-row-' + grp.key + '"><td colspan="7">' + grp.title + '（' + grpRows.length + ' 项）</td></tr>' +
        grpRows.map(r => '<tr class="' + (r.missingOrgs.length > 0 || r.calcStatus === 'BLOCKED' ? 'row-rejected' : '') + '">' +
          '<td><div class="tree-cell"><div class="tree-guide"></div><div class="stack"><strong>' + esc(r.name) + '</strong><span class="code-mono">' + esc(r.metricCode) + '</span></div></div></td>' +
          '<td><div class="stack" style="gap:3px;">' + cyclePill(r.collectCycle) + (r.collectCycle !== 'ANNUAL' ? '<span class="col-label">' + esc(getTimeAggLabel(r.timeAggRule)) + '</span>' : '') + '</div></td>' +
          '<td><div class="stack"><span class="code-mono">' + esc(r.formulaText) + '</span><div class="inline-gap">' + r.clauses.map(c => '<span class="cloud-tag">' + esc(c) + '</span>').join('') + '</div></div></td>' +
          '<td><div class="stack">' + (r.value !== null ? '<div><span class="val-em" style="font-size:15px;">' + r.value + '</span><span class="val-unit">' + esc(r.stdUnit) + '</span></div>' : '<span class="pill-status pill-danger">待补底数</span>') + (r.calcStatus === 'COMPLETE' ? '<span class="pill-status pill-success">已完成</span>' : r.calcStatus === 'PARTIAL' ? '<span class="pill-status pill-warn">尚有 ' + r.pendingCount + ' 项待审</span>' : '<span class="pill-status pill-danger">计算阻塞</span>') + '</div></td>' +
          '<td><div class="stack"><span class="col-label">2025：' + (r.history2025 || '-') + (r.history2025 ? ' ' + esc(r.stdUnit) : '') + '</span>' + (r.yoyPct !== null ? '<span class="pill-status ' + (r.yoyAlert ? 'pill-warn' : 'pill-neutral') + '">同比 ' + (r.yoyPct >= 0 ? '+' : '') + r.yoyPct + '%</span>' : '') + '</div></td>' +
          '<td><div class="stack">' + (r.missingOrgs.length === 0 && r.missingMonths.length === 0 ? '<span class="pill-status pill-success">边界与期次完整</span>' : '') + r.missingOrgs.map(o => '<span class="pill-status pill-danger">漏报主体：' + esc(o) + '</span>').join('') + r.missingMonths.map(m => '<span class="pill-status pill-warn">漏报期次：' + esc(m) + '</span>').join('') + '</div></td>' +
          '<td style="white-space:nowrap;"><button class="btn-link" data-action="open-trace-drawer" data-metric="' + esc(r.metricCode) + '">溯源详情</button></td>' +
        '</tr>').join('');
    }).join('');
    tableHtml = '<div class="table-wrap"><table class="cloud-table" data-testid="summary-annual-table"><thead><tr><th style="min-width:200px;">指标</th><th style="width:106px;">采集周期</th><th style="min-width:210px;">汇总公式与准则</th><th>合并值</th><th>同比</th><th>边界与期次校验</th><th style="width:92px;white-space:nowrap;">操作</th></tr></thead><tbody>' + groupedHtml + '</tbody></table></div>';
  }

  return headerHtml + '<div class="page-content">' +
    (latestSnap ? '<div class="alert-bar info"><span>已固化快照 ' + esc(latestSnap.version) + '（' + esc(latestSnap.createdAt) + '），' + latestSnap.metricCount + ' 项指标 · ' + latestSnap.evidenceCount + ' 份底稿</span></div>' : '') +
    '<div class="toolbar">' +
      '<div class="inline-gap">' +
        '<div class="section-title">集团合并台账</div>' +
        '<div class="segmented">' +
          '<button class="segmented-item ' + (periodView === 'ANNUAL' ? 'active' : '') + '" data-action="summary-period-view" data-val="ANNUAL">年度汇总</button>' +
          '<button class="segmented-item ' + (periodView === 'QUARTERLY' ? 'active' : '') + '" data-action="summary-period-view" data-val="QUARTERLY">季度趋势</button>' +
          '<button class="segmented-item ' + (periodView === 'MONTHLY' ? 'active' : '') + '" data-action="summary-period-view" data-val="MONTHLY">月度趋势</button>' +
        '</div>' +
      '</div>' +
      '<label class="inline-gap" style="cursor:pointer;"><input type="checkbox" ' + (includeDraft ? 'checked' : '') + ' data-action="toggle-ledger-preview" /><span>含待审试算</span></label>' +
    '</div>' +
    tableHtml +
  '</div>';
}


/* ============================================================================
 * 路径一（AI 主导）：收资表生成（独立模块，与路径二传统标化收资并行且数据同源）
 * ============================================================================ */
export function renderSheetGenView(state) {
  const sg = ensureSheetGenInitialized(state);
  const cfg = sg.config;
  const aiAvailable = state.ui.aiEnabled && state.ui.viewState !== 'error_ai';
  const guard = renderStateGuard(state, 'sheetgen');
  const linked = getSheetGenLinkedSystemInfo(state);
  const activeCompanyInds = linked.activeCodes;
  const hasBaseIndicators = activeCompanyInds.length > 0;
  const sheetPlans = state.sheetPlans || [];
  const activePlan = linked.activePlan;
  const linkedSys = linked.linkedSys;
  const hasAnySystem = (state.indicatorSystems || []).length > 0;
  const hasPlan = !!activePlan;
  const isGenerated = hasBaseIndicators && hasPlan && sg.status === 'READY' && (sg.rows || []).length > 0;
  const activeStep = (!isGenerated || state.ui.sheetGenStep === 'config') ? 'config' : 'review';

  const est = estimateSheetGenOutput(state);

  const headerHtml = '<div class="page-header">' +
    '<div class="page-header-left" style="min-width:0;flex-wrap:nowrap;">' +
      (hasPlan
        ? '<select class="select" style="width:210px;font-weight:500;flex-shrink:0;" data-action="switch-sheet-plan" data-testid="select-sheet-plan">' +
            sheetPlans.map(p => '<option value="' + esc(p.id) + '" ' + (p.id === activePlan.id ? 'selected' : '') + '>' + esc(p.year + ' - ' + p.name) + '</option>').join('') +
          '</select>' +
          '<div class="sys-op-group" style="flex-shrink:0;">' +
            '<button class="sys-icon-btn" title="编辑当前收资表" data-action="open-sheet-plan-modal" data-mode="edit" data-testid="btn-edit-sheet-plan"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>' +
            '<button class="sys-icon-btn" title="新增收资表" data-action="open-sheet-plan-modal" data-mode="add" data-testid="btn-add-sheet-plan"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>' +
            '<button class="sys-icon-btn danger" title="删除当前收资表" data-action="open-sheet-plan-delete" data-testid="btn-delete-sheet-plan"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>' +
          '</div>' +
          (!aiAvailable ? '<span class="pill-status pill-neutral">规则</span>' : '') +
          ''
        : '<span class="page-title">ESG收资表</span>') +
    '</div>' +
  '</div>';

  if (guard) return headerHtml + '<div class="page-content">' + guard + '</div>';

  if (!hasAnySystem) {
    return headerHtml + '<div class="page-content">' +
      '<div class="empty-panel" data-testid="empty-sheetgen-no-indicators">' +
        '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></div>' +
        '<div class="empty-title">请先建立企业 ESG 指标体系，再生成分部门收资表</div>' +
        '<div class="inline-gap"><button class="btn btn-primary" data-action="go-route-indicators">前往 ESG 指标管理</button></div>' +
      '</div>' +
    '</div>';
  }

  if (!hasPlan) {
    return headerHtml + '<div class="page-content">' +
      '<div class="empty-panel" data-testid="empty-no-sheet-plan">' +
        '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg></div>' +
        '<div class="empty-title">暂无收资表记录</div>' +
        '<div class="inline-gap"><button class="btn btn-primary" data-action="open-sheet-plan-modal" data-mode="add">+ 新建收资表</button></div>' +
      '</div>' +
    '</div>';
  }

  if (!hasBaseIndicators) {
    return headerHtml + '<div class="page-content">' +
      '<div class="empty-panel" data-testid="empty-sheetgen-no-indicators">' +
        '<div class="empty-graphic"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></div>' +
        '<div class="empty-title">所关联指标体系「' + esc(linkedSys ? linkedSys.period + ' - ' + linkedSys.name : '') + '」尚未配置指标</div>' +
        '<div class="inline-gap">' +
          '<button class="btn btn-primary" data-action="jump-linked-system" data-sys="' + esc(linkedSys?.id || '') + '">前往 ESG 指标管理</button>' +
          '<button class="btn" data-action="open-sheet-plan-modal" data-mode="edit">切换关联指标体系</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  const degradedBanner = (state.ui.viewState === 'error_ai' && state.ui.aiEnabled)
    ? '<div class="alert-bar warn" data-testid="banner-ai-degraded"><span>AI 服务超时，已降级为标准规则生成。</span><button class="btn btn-sm" data-action="retry-normal">重试</button></div>'
    : '';

  // ==================== 配置态：一屏 4 行数据源确认 + 立即生成 ====================
  if (activeStep === 'config') {
    const activeDps = activeCompanyInds.map(c => getEffectiveDp(state, c));
    const sysQuantCnt = activeDps.filter(d => d.sheetType === 'QUANT').length;
    const sysQualCnt = activeDps.length - sysQuantCnt;
    const enabledInsights = (cfg.interviewInsights || []).filter(i => i.enabled);
    const insByCat = {
      FACT_VERIFY: enabledInsights.filter(i => i.category === 'FACT_VERIFY').length,
      HIGHLIGHT_ADD: enabledInsights.filter(i => i.category === 'HIGHLIGHT_ADD').length,
      TODO_MERGE: enabledInsights.filter(i => i.category === 'TODO_MERGE').length,
      NA_PREJUDGE: enabledInsights.filter(i => i.category === 'NA_PREJUDGE').length
    };
    const activeOrgs = (state.batch.orgs || []).filter(o => cfg.selectedOrgIds.includes(o.id));
    const scopeModeLabel = cfg.scopeMode === 'COMPANY_INDICATORS'
      ? '当前企业指标体系'
      : cfg.scopeMode === 'CORE_ESSENTIAL'
        ? '扩展核心必披'
        : '全量 513 命中';
    const splitLabel = cfg.splitStrategy === 'BY_DEPT_ORG' ? '按部门 × 主体分表' : '按部门分表';
    const boundResearchId = activePlan?.researchProjectId || linkedSys?.researchProjectId || '';
    const boundResearch = boundResearchId ? UPSTREAM_RESEARCH_PROJECTS.find(p => p.id === boundResearchId) : null;
    const isInheritedResearch = !activePlan?.researchProjectId && !!linkedSys?.researchProjectId;

    const step1Html = '<div class="sg-brief-shell" data-testid="sg-step-config">' +
      '<div class="sg-source-list">' +
        // 行 1：指标底盘
        '<div class="sg-source-row">' +
          '<div class="sg-source-left">' +
            '<span class="sg-src-index">1</span>' +
            '<div class="sg-source-info">' +
              '<div class="inline-gap" style="gap:8px;">' +
                '<strong>指标体系底盘</strong>' +
                '<span class="cloud-tag">' + esc(scopeModeLabel) + '</span>' +
                '<span class="pill-status pill-success">已就绪</span>' +
              '</div>' +
              '<div class="sg-source-summary">' +
                esc(linkedSys ? linkedSys.period + ' - ' + linkedSys.name : '当前企业指标体系') +
                ' · 启披 <strong>' + activeCompanyInds.length + '</strong> 项（定量 ' + sysQuantCnt + ' / 定性 ' + sysQualCnt + '）· ' +
                state.batch.selectedFrameworks.length + ' 套适用体系 · ' +
                cfg.materialityTopics.filter(t => t.enabled).length + ' 个议题域' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sg-source-actions">' +
            '<button class="btn btn-sm" data-action="open-sg-drawer" data-drawer="scope" data-testid="btn-sg-drawer-scope">调整范围</button>' +
          '</div>' +
        '</div>' +

        // 行 2：访谈信息融合
        '<div class="sg-source-row ' + (!aiAvailable || !cfg.enableInterviewFusion ? 'muted' : '') + '">' +
          '<div class="sg-source-left">' +
            '<span class="sg-src-index ai">2</span>' +
            '<div class="sg-source-info">' +
              '<div class="inline-gap" style="gap:8px;">' +
                '<strong>阶段一访谈信息融合</strong>' +
                (boundResearch ? '<span class="cloud-tag">' + esc(boundResearch.name) + (isInheritedResearch ? ' · 继承自指标体系' : '') + '</span>' : '<span class="cloud-tag">未关联访谈项目</span>') +
                (aiAvailable && cfg.enableInterviewFusion
                  ? '<span class="pill-status pill-ai">已启用 · ' + enabledInsights.length + ' 条洞察</span>'
                  : '<span class="pill-status pill-neutral">' + (!aiAvailable ? '无 AI 已跳过' : '已关闭') + '</span>') +
              '</div>' +
              '<div class="sg-source-summary">' +
                '口头核实 ' + insByCat.FACT_VERIFY + ' · 亮点增补 ' + insByCat.HIGHLIGHT_ADD + ' · 访谈待补 ' + insByCat.TODO_MERGE + ' · 预判不适用 ' + insByCat.NA_PREJUDGE +
                ' · 关联文件 ' + (cfg.uploadedFiles || []).length + ' 份' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sg-source-actions">' +
            '<button class="switch-btn ' + (cfg.enableInterviewFusion && aiAvailable ? 'on' : '') + '" ' + (!aiAvailable ? 'disabled' : '') + ' title="启用/关闭访谈融合" data-action="sg-toggle-rule-btn" data-key="enableInterviewFusion"></button>' +
            '<button class="btn btn-sm" data-action="open-sg-drawer" data-drawer="interview" data-testid="btn-sg-drawer-interview">查看 / 上传纪要</button>' +
          '</div>' +
        '</div>' +

        // 行 3：历史报告参考值
        '<div class="sg-source-row ' + (!cfg.enableHistoryRef ? 'muted' : '') + '">' +
          '<div class="sg-source-left">' +
            '<span class="sg-src-index">3</span>' +
            '<div class="sg-source-info">' +
              '<div class="inline-gap" style="gap:8px;">' +
                '<strong>历史报告参考值</strong>' +
                (cfg.enableHistoryRef ? '<span class="pill-status pill-success">自动回填</span>' : '<span class="pill-status pill-neutral">已关闭</span>') +
              '</div>' +
              '<div class="sg-source-summary">' +
                esc(cfg.historyReport?.name || '未上传上年报告') + ' · 已抽取 <strong>' + (cfg.historyRecords || []).length + '</strong> 项 2024/2025 参考值' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sg-source-actions">' +
            '<button class="switch-btn ' + (cfg.enableHistoryRef ? 'on' : '') + '" title="启用/关闭历史参考回填" data-action="sg-toggle-rule-btn" data-key="enableHistoryRef"></button>' +
            '<button class="btn btn-sm" data-action="open-sg-drawer" data-drawer="history" data-testid="btn-sg-drawer-history">核对 / 替换报告</button>' +
          '</div>' +
        '</div>' +

        // 行 4：组织边界与拆单规则
        '<div class="sg-source-row">' +
          '<div class="sg-source-left">' +
            '<span class="sg-src-index">4</span>' +
            '<div class="sg-source-info">' +
              '<div class="inline-gap" style="gap:8px;">' +
                '<strong>组织边界与拆单规则</strong>' +
                '<span class="cloud-tag">' + esc(splitLabel) + '</span>' +
              '</div>' +
              '<div class="sg-source-summary">' +
                '<strong>' + activeOrgs.length + '</strong> 个合并主体（' + esc(activeOrgs.map(o => o.name.replace(/生产基地|组装车间/, '')).join('、') || '全集团') + '）· ' +
                '<strong>' + cfg.selectedDeptIds.length + '</strong> 个责任部门' +
                (cfg.splitMultiOrgInSheet ? ' · 分基地展开' : '') +
                (cfg.lockUnitDropdown ? ' · 锁定单位下拉' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sg-source-actions">' +
            '<button class="btn btn-sm" data-action="open-sg-drawer" data-drawer="org" data-testid="btn-sg-drawer-org">调整边界与粒度</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      // 紧跟其下的单行实时测算与主生成区（一屏无滚动直达）
      '<div class="sg-generate-footer" data-testid="sg-estimate-bar">' +
        '<div class="sg-est-metrics">' +
          '<span>预计生成 <strong>' + est.sheetCount + '</strong> 份部门双 Sheet 表 · <strong>' + est.totalRows + '</strong> 项（定量 <strong>' + est.quantCount + '</strong> / 定性 <strong>' + est.qualCount + '</strong>）</span>' +
          '<span class="sg-est-sep">|</span>' +
          '<span>AI 融合 <strong>' + est.aiFusedCount + '</strong> 项 · 亮点 <strong>' + est.highlightCount + '</strong> 项</span>' +
        '</div>' +
        '<div class="inline-gap" style="flex-shrink:0;">' +
          (isGenerated ? '<button class="btn" data-action="sg-switch-step" data-val="review">返回审校</button>' : '') +
          '<button class="btn ' + (aiAvailable && cfg.enableInterviewFusion ? 'btn-ai' : 'btn-primary') + '" data-action="run-sheet-generate" data-testid="btn-run-sheet-generate">' +
            (aiAvailable && cfg.enableInterviewFusion ? 'AI 融合生成收资表' : '生成标准收资表') +
          '</button>' +
        '</div>' +
      '</div>' +
    '</div>';

    return headerHtml + '<div class="page-content">' + degradedBanner + step1Html + '</div>';
  }

  // ==================== 工作台态：总表 + 分部门审校 + 外部收资链接 + AI 解析复核 ====================
    const isMasterView = state.ui.sheetGenSheetKey === '__ALL__';
    const activeSheetKey = isMasterView
      ? '__ALL__'
      : (state.ui.sheetGenSheetKey && sg.deptSheets.some(d => d.sheetKey === state.ui.sheetGenSheetKey)
        ? state.ui.sheetGenSheetKey
        : '__ALL__');
    const viewingMaster = activeSheetKey === '__ALL__';
    const activeDeptSheet = viewingMaster ? null : (sg.deptSheets.find(d => d.sheetKey === activeSheetKey) || sg.deptSheets[0]);
    const previewSheet = state.ui.sheetGenPreviewTab || 'QUANT';
    const workTab = state.ui.sheetGenWorkTab || 'config';
    const rowFilter = state.ui.sheetGenRowFilter || 'ALL';
    const collectStatusFilter = state.ui.sheetGenCollectFilter || 'ALL';
    const masterDeptFilter = state.ui.sheetGenMasterDeptFilter || 'ALL';
    const kw = (state.ui.sheetGenKeyword || '').trim().toLowerCase();
    const selectedRowIds = state.ui.sheetGenSelectedRows || [];

    const allRows = sg.rows || [];
    const totalQuantAll = allRows.filter(r => r.sheetType === 'QUANT').length;
    const totalQualAll = allRows.filter(r => r.sheetType === 'QUAL').length;
    const totalUploadedAll = allRows.filter(r => (r.collectedAttachments || []).length > 0 || r.externalNote || r.externalNaConfirmed).length;
    const totalAdoptedAll = allRows.filter(r => r.parseStatus === 'ADOPTED').length;

    const deptAllRows = viewingMaster
      ? (masterDeptFilter === 'ALL' ? allRows : allRows.filter(r => r.sheetKey === masterDeptFilter))
      : allRows.filter(r => r.sheetKey === activeSheetKey);
    const quantAll = deptAllRows.filter(r => r.sheetType === 'QUANT');
    const qualAll = deptAllRows.filter(r => r.sheetType === 'QUAL');
    const tabRows = previewSheet === 'QUANT' ? quantAll : qualAll;

    const scopeUploadedCnt = deptAllRows.filter(r => (r.collectedAttachments || []).length > 0 || r.parsedResult || r.externalNote || r.externalNaConfirmed).length;
    const scopeParsedCnt = deptAllRows.filter(r => r.parseStatus === 'PARSED' || r.parseStatus === 'WAIT_MANUAL').length;
    const scopeAdoptedCnt = deptAllRows.filter(r => r.parseStatus === 'ADOPTED').length;

    const filteredRows = tabRows.filter(r => {
      if (rowFilter === 'AI_MODIFIED' && !r.aiModified) return false;
      if (rowFilter === 'HIGHLIGHT' && !r.isCustomHighlight) return false;
      if (rowFilter === 'NA' && !r.naPrejudgment) return false;
      if (rowFilter === 'PENDING_AI' && r.reviewStatus !== 'PENDING_AI') return false;
      if (kw) {
        const hay = `${r.dpCode} ${r.name} ${r.deptName} ${r.guidance} ${r.sourceRefs}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    const collectFilteredRows = tabRows.filter(r => {
      const hasUpload = (r.collectedAttachments || []).length > 0 || !!r.parsedResult || !!r.externalNote || !!r.externalNaConfirmed;
      if (collectStatusFilter === 'UPLOADED' && !hasUpload) return false;
      if (collectStatusFilter === 'WAIT_REVIEW' && !(r.parseStatus === 'PARSED' || r.parseStatus === 'WAIT_MANUAL')) return false;
      if (collectStatusFilter === 'ADOPTED' && r.parseStatus !== 'ADOPTED') return false;
      if (collectStatusFilter === 'REJECTED' && r.parseStatus !== 'REJECTED') return false;
      if (collectStatusFilter === 'UNUPLOADED' && hasUpload) return false;
      if (kw) {
        const attNames = (r.collectedAttachments || []).map(a => a.fileName).join(' ');
        const hay = `${r.dpCode} ${r.name} ${r.deptName} ${attNames}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    const expandedDiffs = state.ui.expandedSheetDiffs || [];
    const activePkg = activeDeptSheet
      ? state.packages.find(p => p.level === 1 && (p.packageKey === activeDeptSheet.sheetKey || p.deptId === activeDeptSheet.deptId))
      : null;
    const allFilteredSelected = filteredRows.length > 0 && filteredRows.every(r => selectedRowIds.includes(r.id));

    const renderCollectTableHtml = () => {
      const colHeader = '<div class="sg-sheet-toolbar">' +
        '<div class="segmented" style="height:32px;">' +
          '<button class="segmented-item ' + (previewSheet === 'QUANT' ? 'active' : '') + '" style="height:26px;font-size:12.5px;" data-action="sheetgen-preview-tab" data-val="QUANT" data-testid="tab-sheet-quant">定量结果 (' + quantAll.length + ')</button>' +
          '<button class="segmented-item ' + (previewSheet === 'QUAL' ? 'active' : '') + '" style="height:26px;font-size:12.5px;" data-action="sheetgen-preview-tab" data-val="QUAL" data-testid="tab-sheet-qual">定性结果 (' + qualAll.length + ')</button>' +
        '</div>' +
        '<div class="inline-gap" style="gap:8px;">' +
          (viewingMaster
            ? '<select class="select" style="height:30px;width:138px;font-size:12px;" data-action="sg-filter-master-dept" data-testid="select-master-dept-filter">' +
                '<option value="ALL" ' + (masterDeptFilter === 'ALL' ? 'selected' : '') + '>全部部门 (' + sg.deptSheets.length + ')</option>' +
                sg.deptSheets.map(ds => '<option value="' + esc(ds.sheetKey) + '" ' + (masterDeptFilter === ds.sheetKey ? 'selected' : '') + '>' + esc(ds.deptName) + '</option>').join('') +
              '</select>'
            : '') +
          '<select class="select" style="height:30px;width:132px;font-size:12px;" data-action="sg-filter-collect" data-testid="select-collect-filter">' +
            '<option value="ALL" ' + (collectStatusFilter === 'ALL' ? 'selected' : '') + '>全部状态 (' + tabRows.length + ')</option>' +
            '<option value="UPLOADED" ' + (collectStatusFilter === 'UPLOADED' ? 'selected' : '') + '>已提交资料</option>' +
            '<option value="WAIT_REVIEW" ' + (collectStatusFilter === 'WAIT_REVIEW' ? 'selected' : '') + '>待复核</option>' +
            '<option value="ADOPTED" ' + (collectStatusFilter === 'ADOPTED' ? 'selected' : '') + '>已采纳</option>' +
            '<option value="REJECTED" ' + (collectStatusFilter === 'REJECTED' ? 'selected' : '') + '>已退回</option>' +
            '<option value="UNUPLOADED" ' + (collectStatusFilter === 'UNUPLOADED' ? 'selected' : '') + '>未提交</option>' +
          '</select>' +
          '<input class="input" style="height:30px;width:176px;font-size:12px;" placeholder="搜索指标 / 附件名" value="' + esc(state.ui.sheetGenKeyword || '') + '" data-action="sg-search-rows" />' +
        '</div>' +
      '</div>';

      if (collectFilteredRows.length === 0) {
        return colHeader + '<div class="empty-panel" style="padding:44px 20px;"><div class="empty-title">暂无匹配的回收记录</div><button class="btn btn-sm" data-action="sg-reset-row-filter">重置筛选</button></div>';
      }

      return colHeader +
        '<div class="table-wrap sg-main-table-wrap" data-testid="sheet-collect-box"><table class="cloud-table sg-collect-table"><thead><tr>' +
          '<th style="width:190px;">指标名称</th>' +
          (viewingMaster ? '<th style="width:120px;">所属部门</th>' : '') +
          '<th style="width:220px;">部门提交资料</th>' +
          '<th style="min-width:250px;">' + (previewSheet === 'QUANT' ? '解析定量结果' : '生成定性描述') + '</th>' +
          '<th style="width:110px;">状态</th>' +
          '<th class="sg-sticky-act" style="width:116px;">操作</th>' +
        '</tr></thead><tbody>' +
        collectFilteredRows.map(r => {
          const atts = r.collectedAttachments || [];
          const st = r.parseStatus || 'UNUPLOADED';
          const pr = r.parsedResult;
          const hasData = atts.length > 0 || !!pr || !!r.externalNote || !!r.externalNaConfirmed;
          const statusHtml = st === 'ADOPTED'
            ? '<span class="pill-status pill-success">已采纳</span>'
            : st === 'REJECTED'
              ? '<span class="pill-status pill-danger">已退回</span>'
              : st === 'WAIT_MANUAL'
                ? '<span class="pill-status pill-warn">待人工录入</span>'
                : st === 'PARSED'
                  ? '<span class="pill-status pill-ai">待复核</span>'
                  : '<span class="pill-status pill-neutral">未提交</span>';

          const attCell = atts.length > 0
            ? '<div class="stack" style="gap:4px;">' +
                atts.map(a => '<div class="sg-mini-file" title="' + esc(a.fileName) + '"><span class="ext-file-tag">' + esc(a.fileType || '文件') + '</span><span class="cell-ellipsis" style="max-width:158px;">' + esc(a.fileName) + '</span></div>').join('') +
                (r.externalNote ? '<span class="col-label cell-ellipsis" style="max-width:195px;" title="' + esc(r.externalNote) + '">说明：' + esc(r.externalNote) + '</span>' : '') +
              '</div>'
            : (r.externalNaConfirmed
                ? '<span class="col-label">部门已标记不适用</span>'
                : '<span class="col-label">暂未提交附件</span>');

          let resultCell = '<span class="col-label">—</span>';
          if (pr?.naConfirmed) {
            resultCell = '<div class="sg-parsed-preview">不适用：' + esc(pr.naReason || '') + '</div>';
          } else if (previewSheet === 'QUANT') {
            if (pr?.quantValue) {
              resultCell = '<div class="stack" style="gap:4px;">' +
                '<div class="sg-parsed-val"><strong style="font-size:15px;">' + esc(pr.quantValue) + '</strong> <span>' + esc(pr.quantUnit || r.stdUnit || '') + '</span>' + (pr.yoyText && pr.yoyText !== '—' ? ' <span class="cloud-tag" style="margin-left:6px;">同比 ' + esc(pr.yoyText) + '</span>' : '') + '</div>' +
                (pr.calcFormula ? '<span class="col-label">' + esc(pr.calcFormula) + '</span>' : '') +
              '</div>';
            } else if (st === 'WAIT_MANUAL') {
              resultCell = '<span class="col-label">已收附件，请对照原件录入数值</span>';
            }
          } else {
            if (pr?.qualText) {
              resultCell = '<div class="stack" style="gap:4px;">' +
                '<div class="sg-parsed-preview-3" title="' + esc(pr.qualText) + '">' + esc(pr.qualText) + '</div>' +
                ((pr.missingPoints || []).length > 0 ? '<span style="font-size:11.5px;color:#b45309;">缺漏提醒：' + esc(pr.missingPoints[0]) + '</span>' : '') +
              '</div>';
            } else if (st === 'WAIT_MANUAL') {
              resultCell = '<span class="col-label">已收附件，请对照原件录入描述</span>';
            }
          }

          const opCell = hasData
            ? '<button class="btn-link" data-action="open-sg-parse-review" data-row="' + esc(r.id) + '" data-testid="btn-parse-review-' + esc(r.id) + '">' + (st === 'WAIT_MANUAL' ? '对照录入' : '查看 / 复核') + '</button>'
            : '<button class="btn-link" data-action="open-sg-portal" data-sheet-key="' + esc(r.sheetKey) + '" data-row="' + esc(r.id) + '">打开填报页</button>';

          return '<tr data-row-id="' + esc(r.id) + '">' +
            '<td><div class="stack" style="gap:3px;"><strong style="font-size:12.5px;line-height:1.35;">' + esc(r.name) + '</strong><span class="code-mono">' + esc(r.dpCode) + '</span></div></td>' +
            (viewingMaster ? '<td><span>' + esc(r.deptName) + '</span></td>' : '') +
            '<td>' + attCell + '</td>' +
            '<td>' + resultCell + '</td>' +
            '<td>' + statusHtml + '</td>' +
            '<td class="sg-sticky-act">' + opCell + '</td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>';
    };

    const step2Html = '<div class="sg-review-layout" data-testid="sg-step-review">' +
      '<div class="sg-dept-rail">' +
        '<div class="sg-rail-head">' +
          '<strong>部门（' + sg.deptSheets.length + '）</strong>' +
          '<button class="sys-icon-btn" style="width:24px;height:24px;" title="新增部门" data-action="open-sg-dept-modal" data-mode="add" data-testid="btn-sg-dept-add"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>' +
        '</div>' +
        '<div class="sg-master-pin">' +
          '<div class="sg-dept-card sg-master-card ' + (viewingMaster ? 'active' : '') + '" role="button" tabindex="0" data-action="preview-dept-sheet" data-sheet-key="__ALL__" data-testid="btn-sg-master-sheet">' +
            '<div class="sg-dept-card-top">' +
              '<strong>全部部门（总表）</strong>' +
              (totalUploadedAll > 0 ? '<span class="sg-link-dot active" title="已回收 ' + totalUploadedAll + ' 项">回传 ' + totalUploadedAll + '</span>' : '') +
            '</div>' +
            '<div class="sg-dept-card-meta">' +
              '<span>定量 ' + totalQuantAll + ' · 定性 ' + totalQualAll + '</span>' +
              '<span>' + (totalAdoptedAll > 0 ? '已采纳 ' + totalAdoptedAll : sg.deptSheets.length + ' 个部门') + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="sg-rail-list">' +
          sg.deptSheets.map(ds => {
            const isSel = ds.sheetKey === activeSheetKey;
            const totalDsRows = ds.quantCount + ds.qualCount;
            const hasLink = !!ds.shareLink?.active;
            return '<div class="sg-dept-card ' + (isSel ? 'active' : '') + '" role="button" tabindex="0" data-action="preview-dept-sheet" data-sheet-key="' + esc(ds.sheetKey) + '" data-dept="' + esc(ds.deptId) + '" data-testid="dept-card-' + esc(ds.sheetKey) + '">' +
              '<div class="sg-dept-card-top">' +
                '<strong class="cell-ellipsis" style="max-width:138px;" title="' + esc(ds.deptName) + '">' + esc(ds.deptName) + '</strong>' +
                '<div class="sg-dept-ops">' +
                  '<button class="sg-dept-op-btn" title="编辑部门" data-action="open-sg-dept-modal" data-mode="edit" data-sheet-key="' + esc(ds.sheetKey) + '" data-testid="btn-sg-dept-edit-' + esc(ds.sheetKey) + '"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>' +
                  '<button class="sg-dept-op-btn danger" title="删除部门" data-action="open-sg-dept-delete" data-sheet-key="' + esc(ds.sheetKey) + '" data-testid="btn-sg-dept-del-' + esc(ds.sheetKey) + '"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>' +
                '</div>' +
              '</div>' +
              '<div class="sg-dept-card-meta">' +
                '<span>定量 ' + ds.quantCount + ' · 定性 ' + ds.qualCount + '</span>' +
                '<span>' + esc(ds.owner) + '</span>' +
              '</div>' +
              ((hasLink || ds.uploadedCount > 0)
                ? '<div class="sg-dept-card-link">' +
                    (hasLink ? '<span class="sg-link-dot active">已发链</span>' : '<span class="sg-link-dot">未发链</span>') +
                    '<span>回传 ' + (ds.uploadedCount || 0) + '/' + totalDsRows + (ds.adoptedCount ? ' · 采纳 ' + ds.adoptedCount : '') + '</span>' +
                  '</div>'
                : '') +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +

      '<div class="sg-sheet-main">' +
        '<div class="sg-sheet-header">' +
          '<div class="inline-gap" style="min-width:0;overflow:hidden;">' +
            '<strong style="font-size:14.5px;white-space:nowrap;">' + esc(viewingMaster ? '全部部门（总表）' : (activeDeptSheet?.deptName || '')) + '</strong>' +
            (!viewingMaster ? '<span class="code-mono cell-ellipsis" style="max-width:220px;" title="' + esc(activeDeptSheet?.fileName || '') + '">' + esc(activeDeptSheet?.fileName || '') + '</span>' : '<span class="col-label" style="white-space:nowrap;">共 ' + allRows.length + ' 项</span>') +
          '</div>' +
          '<div class="inline-gap">' +
            (viewingMaster
              ? '<button class="btn btn-sm btn-primary" data-action="open-sg-link-modal" data-sheet-key="__ALL__" data-testid="btn-sg-batch-links">各部门收资链接</button>' +
                '<button class="btn btn-sm" data-action="open-sheet-row-add" data-sheet-key="' + esc(sg.deptSheets[0]?.sheetKey || '') + '">+ 新增</button>' +
                '<button class="btn btn-sm" data-action="export-master-sheet" data-testid="btn-export-master-xlsx">导出总表</button>'
              : '<button class="btn btn-sm btn-primary" data-action="open-sg-link-modal" data-sheet-key="' + esc(activeSheetKey) + '" data-testid="btn-sg-dept-link">' + (activeDeptSheet?.shareLink?.active ? '管理收资链接' : '生成收资链接') + '</button>' +
                '<button class="btn btn-sm" data-action="open-sg-portal" data-sheet-key="' + esc(activeSheetKey) + '" data-testid="btn-sg-open-portal">部门上传页</button>' +
                '<button class="btn btn-sm" data-action="open-sheet-row-add" data-sheet-key="' + esc(activeSheetKey) + '">+ 新增</button>' +
                '<button class="btn btn-sm" data-action="export-single-sheet" data-ds="' + esc(activeDeptSheet?.id || '') + '" data-testid="btn-export-single-xlsx">导出 Excel</button>' +
                '<button class="btn btn-sm" data-action="open-excel-import" data-pkg="' + esc(activePkg?.id || state.packages[0]?.id || '') + '" data-testid="btn-import-single-xlsx">导入回传</button>') +
            (scopeAdoptedCnt > 0
              ? '<button class="btn btn-sm" data-action="sg-sync-adopted" data-sheet-key="' + esc(activeSheetKey) + '" data-testid="btn-sg-sync-adopted">同步已采纳结果（' + scopeAdoptedCnt + '）</button>'
              : '') +
          '</div>' +
        '</div>' +

        '<div class="sg-work-tabs">' +
          '<button class="sg-work-tab ' + (workTab === 'config' ? 'active' : '') + '" data-action="sg-switch-work-tab" data-val="config" data-testid="tab-sg-work-config">收资表清单（' + deptAllRows.length + '）</button>' +
          '<button class="sg-work-tab ' + (workTab === 'collect' ? 'active' : '') + '" data-action="sg-switch-work-tab" data-val="collect" data-testid="tab-sg-work-collect">回收资料与解析（已收 ' + scopeUploadedCnt + ' / ' + deptAllRows.length + '）' + (scopeParsedCnt > 0 ? '<span class="sg-tab-badge">' + scopeParsedCnt + ' 待复核</span>' : '') + '</button>' +
        '</div>' +

        (workTab === 'collect' ? renderCollectTableHtml() : (
        (viewingMaster && selectedRowIds.length > 0
          ? '<div class="sg-batch-bar" data-testid="sg-master-batch-bar">' +
              '<span>已选 <strong>' + selectedRowIds.length + '</strong> 项指标</span>' +
              '<div class="inline-gap" style="gap:8px;">' +
                '<select class="select" id="sg-batch-dept-select" style="height:30px;width:168px;font-size:12.5px;">' +
                  sg.deptSheets.map(ds => '<option value="' + esc(ds.sheetKey) + '">' + esc(ds.deptName) + '</option>').join('') +
                '</select>' +
                '<button class="btn btn-sm btn-primary" data-action="sg-batch-move-dept" data-testid="btn-sg-batch-move">批量修改所属部门</button>' +
                '<button class="btn-link" style="font-size:12px;" data-action="sg-clear-row-sel">取消选择</button>' +
              '</div>' +
            '</div>'
          : '') +

        '<div class="sg-sheet-toolbar">' +
          '<div class="segmented" style="height:32px;">' +
            '<button class="segmented-item ' + (previewSheet === 'QUANT' ? 'active' : '') + '" style="height:26px;font-size:12.5px;" data-action="sheetgen-preview-tab" data-val="QUANT" data-testid="tab-sheet-quant">定量表 (' + quantAll.length + ')</button>' +
            '<button class="segmented-item ' + (previewSheet === 'QUAL' ? 'active' : '') + '" style="height:26px;font-size:12.5px;" data-action="sheetgen-preview-tab" data-val="QUAL" data-testid="tab-sheet-qual">定性表 (' + qualAll.length + ')</button>' +
          '</div>' +
          '<div class="inline-gap" style="gap:8px;">' +
            (viewingMaster
              ? '<select class="select" style="height:30px;width:138px;font-size:12px;" data-action="sg-filter-master-dept" data-testid="select-master-dept-filter">' +
                  '<option value="ALL" ' + (masterDeptFilter === 'ALL' ? 'selected' : '') + '>全部部门 (' + sg.deptSheets.length + ')</option>' +
                  sg.deptSheets.map(ds => '<option value="' + esc(ds.sheetKey) + '" ' + (masterDeptFilter === ds.sheetKey ? 'selected' : '') + '>' + esc(ds.deptName) + '</option>').join('') +
                '</select>'
              : '') +
            '<select class="select" style="height:30px;width:132px;font-size:12px;" data-action="sg-filter-rows">' +
              '<option value="ALL" ' + (rowFilter === 'ALL' ? 'selected' : '') + '>全部 (' + tabRows.length + ')</option>' +
              '<option value="AI_MODIFIED" ' + (rowFilter === 'AI_MODIFIED' ? 'selected' : '') + '>AI 定制融合</option>' +
              '<option value="HIGHLIGHT" ' + (rowFilter === 'HIGHLIGHT' ? 'selected' : '') + '>亮点增补</option>' +
              '<option value="NA" ' + (rowFilter === 'NA' ? 'selected' : '') + '>预判不适用</option>' +
            '</select>' +
            '<input class="input" style="height:30px;width:176px;font-size:12px;" placeholder="搜索指标 / 部门 / 来源" value="' + esc(state.ui.sheetGenKeyword || '') + '" data-action="sg-search-rows" />' +
          '</div>' +
        '</div>' +

        (filteredRows.length === 0
          ? '<div class="empty-panel" style="padding:40px 20px;"><div class="empty-title">暂无匹配项</div><button class="btn btn-sm" data-action="sg-reset-row-filter">重置</button></div>'
          : '<div class="table-wrap sg-main-table-wrap" data-testid="sheet-preview-box"><table class="cloud-table sg-review-table"><thead><tr>' +
            (previewSheet === 'QUANT'
              ? (viewingMaster ? '<th style="width:36px;"><input type="checkbox" ' + (allFilteredSelected ? 'checked' : '') + ' data-action="sg-toggle-select-all" /></th>' : '') +
                '<th style="width:165px;">指标</th>' +
                (viewingMaster ? '<th style="width:146px;">所属部门</th>' : '') +
                '<th style="min-width:240px;">口径与填报提示</th><th style="width:130px;">单位与边界</th><th style="width:100px;">历史参考</th><th style="width:155px;">必交底稿</th><th style="width:130px;">来源</th><th class="sg-sticky-act" style="width:84px;">操作</th>'
              : (viewingMaster ? '<th style="width:36px;"><input type="checkbox" ' + (allFilteredSelected ? 'checked' : '') + ' data-action="sg-toggle-select-all" /></th>' : '') +
                '<th style="width:185px;">定性收资项</th>' +
                (viewingMaster ? '<th style="width:146px;">所属部门</th>' : '') +
                '<th style="min-width:260px;">采集要点与填报引导</th><th style="width:180px;">必交材料</th><th style="width:145px;">来源</th><th class="sg-sticky-act" style="width:84px;">操作</th>'
            ) +
            '</tr></thead><tbody>' +
            filteredRows.map(r => {
              const diffOpen = expandedDiffs.includes(r.id);
              const isChecked = selectedRowIds.includes(r.id);
              const deptSelectCell = viewingMaster
                ? '<td><select class="select sg-inline-dept-select" data-action="sg-change-row-dept" data-row="' + esc(r.id) + '" data-testid="select-row-dept-' + esc(r.id) + '">' +
                    sg.deptSheets.map(ds => '<option value="' + esc(ds.sheetKey) + '" ' + (ds.sheetKey === r.sheetKey ? 'selected' : '') + '>' + esc(ds.deptName) + '</option>').join('') +
                  '</select></td>'
                : '';
              const checkCell = viewingMaster
                ? '<td><input type="checkbox" ' + (isChecked ? 'checked' : '') + ' data-action="sg-toggle-row-sel" data-row="' + esc(r.id) + '" /></td>'
                : '';
              const aiBar = r.aiModified
                ? '<div class="sg-ai-inline-bar">' +
                    (r.aiTags || []).map(tag => '<span class="pill-status pill-ai" style="height:19px;font-size:11px;padding:0 6px;">' + esc(tag) + '</span>').join('') +
                    (r.aiDiff ? '<button class="btn-link" style="font-size:11.5px;" data-action="sg-toggle-diff" data-row="' + esc(r.id) + '">' + (diffOpen ? '收起' : '对比') + '</button>' : '') +
                    (!r.isCustomHighlight ? '<button class="btn-link" style="font-size:11.5px;color:var(--text-secondary);" data-action="sg-revert-row-ai" data-row="' + esc(r.id) + '">还原标准</button>' : '') +
                  '</div>' +
                  (diffOpen && r.aiDiff
                    ? '<div class="sg-diff-box">' +
                        '<div class="sg-diff-old"><strong>标准：</strong>' + esc(r.aiDiff.before) + '</div>' +
                        '<div class="sg-diff-new"><strong>融合：</strong>' + esc(r.guidance) + '</div>' +
                      '</div>'
                    : '')
                : '';

              const sourceCell = '<div class="stack" style="gap:4px;">' +
                (priorityPill(r.priority) ? '<div class="inline-gap" style="gap:4px;flex-wrap:wrap;">' + priorityPill(r.priority) + '</div>' : '') +
                '<span class="code-mono" style="font-size:10.5px;line-height:1.35;word-break:break-all;">' + esc(r.sourceRefs) + '</span>' +
              '</div>';

              const actionCell = '<div class="inline-gap" style="gap:8px;white-space:nowrap;">' +
                '<button class="btn-link" data-action="open-sheet-row-edit" data-row="' + esc(r.id) + '">编辑</button>' +
                '<button class="btn-link danger" data-action="sg-delete-row" data-row="' + esc(r.id) + '">移除</button>' +
              '</div>';

              if (previewSheet === 'QUANT') {
                const orgTags = (r.orgScope && r.orgScope.length > 0)
                  ? r.orgScope.map(o => '<span class="cloud-tag org" style="height:19px;font-size:11px;padding:0 5px;">' + esc(o.name.replace(/生产基地|组装车间/, '')) + '</span>').join('')
                  : '<span class="cloud-tag" style="height:19px;font-size:11px;">' + esc(r.orgName || '全集团') + '</span>';
                return '<tr class="' + (r.aiModified ? 'sg-row-ai' : '') + '" data-row-id="' + esc(r.id) + '">' +
                  checkCell +
                  '<td><div class="stack" style="gap:3px;"><strong style="font-size:12.5px;line-height:1.35;">' + esc(r.name) + '</strong><span class="code-mono">' + esc(r.dpCode) + '</span></div></td>' +
                  deptSelectCell +
                  '<td><div class="stack" style="gap:5px;"><div style="font-size:12.5px;line-height:1.5;">' + esc(r.guidance) + '</div>' + aiBar + '</div></td>' +
                  '<td><div class="stack" style="gap:4px;">' +
                    '<strong style="font-size:12.5px;">' + esc(r.stdUnit || '-') + '</strong>' +
                    (r.allowedUnits && r.allowedUnits.length > 1 ? '<span class="col-label" style="font-size:11px;">' + esc(r.allowedUnits.join('/')) + '</span>' : '') +
                    '<div class="inline-gap" style="gap:4px;flex-wrap:wrap;">' + orgTags + '</div>' +
                  '</div></td>' +
                  '<td><div class="stack" style="gap:2px;font-size:11.5px;">' +
                    '<span>24: <strong>' + esc(r.history2024 || '-') + '</strong></span>' +
                    '<span>25: <strong>' + esc(r.history2025 || '-') + '</strong></span>' +
                  '</div></td>' +
                  '<td style="font-size:12px;line-height:1.45;">' + esc((r.requiredEvidences || []).join('；')) + '</td>' +
                  '<td>' + sourceCell + '</td>' +
                  '<td class="sg-sticky-act">' + actionCell + '</td>' +
                '</tr>';
              }

              return '<tr class="' + (r.aiModified ? 'sg-row-ai' : '') + '" data-row-id="' + esc(r.id) + '">' +
                checkCell +
                '<td><div class="stack" style="gap:4px;">' +
                  '<strong style="font-size:12.5px;line-height:1.35;">' + esc(r.name) + '</strong>' +
                  '<div class="inline-gap" style="gap:5px;"><span class="code-mono">' + esc(r.dpCode) + '</span>' + (r.naPrejudgment ? '<span class="pill-status pill-info" style="height:19px;font-size:11px;padding:0 6px;">预判不适用</span>' : '') + '</div>' +
                '</div></td>' +
                deptSelectCell +
                '<td><div class="stack" style="gap:5px;"><div style="font-size:12.5px;line-height:1.5;">' + esc(r.guidance) + '</div>' + aiBar + '</div></td>' +
                '<td style="font-size:12px;line-height:1.45;">' + esc((r.requiredEvidences || []).join('；')) + '</td>' +
                '<td>' + sourceCell + '</td>' +
                '<td class="sg-sticky-act">' + actionCell + '</td>' +
              '</tr>';
            }).join('') +
            '</tbody></table></div>'
        ))) +
      '</div>' +
    '</div>';

    return headerHtml + '<div class="page-content">' + degradedBanner + step2Html + '</div>';
}

// ==================== 部门专属外部收资上传页（独立轻量门户视角） ====================
export function renderExternalCollectPortal(state) {
  const sg = ensureSheetGenInitialized(state);
  const portal = state.ui.externalPortal;
  if (!portal) return '';
  const ds = (sg.deptSheets || []).find(s => s.sheetKey === portal.sheetKey);
  if (!ds) return '';
  const link = ds.shareLink;
  const allDeptRows = (sg.rows || []).filter(r => r.sheetKey === ds.sheetKey);
  const quantRows = allDeptRows.filter(r => r.sheetType === 'QUANT');
  const qualRows = allDeptRows.filter(r => r.sheetType === 'QUAL');
  const activeTab = portal.tab || 'QUANT';
  const tabRows = activeTab === 'QUANT' ? quantRows : qualRows;
  const doneCount = allDeptRows.filter(r => (r.collectedAttachments || []).length > 0 || r.externalNote || r.externalNaConfirmed).length;
  const totalCount = allDeptRows.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const linkActive = !link || link.active !== false;
  const lockedByCode = link?.requireCode && !portal.verified;

  const topBar = '<header class="ext-portal-header">' +
    '<div class="ext-portal-brand">' +
      '<div class="sider-logo-mark">C</div>' +
      '<div class="inline-gap" style="gap:10px;">' +
        '<strong style="font-size:15px;">' + esc(state.batch?.companyName || '') + ' · ' + esc(ds.deptName) + ' ESG 收资表</strong>' +
        '<span class="col-label">截止日期：' + esc(link?.expiresAt || state.batch?.deadline || '2026-12-30') + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="inline-gap">' +
      '<button class="btn btn-sm" data-action="close-sg-portal" data-testid="btn-exit-portal">返回碳云工作台</button>' +
    '</div>' +
  '</header>';

  if (!linkActive) {
    return '<div class="ext-portal-shell" data-testid="external-collect-portal">' + topBar +
      '<div class="ext-portal-body">' +
        '<div class="empty-panel" style="max-width:520px;margin:48px auto;">' +
          '<div class="empty-title">该部门收资链接已停用或过期</div>' +
          '<div class="col-label">请联系 ESG 统筹人重新开启或延长有效期。</div>' +
          '<div class="inline-gap" style="margin-top:14px;"><button class="btn btn-primary" data-action="close-sg-portal">返回工作台</button></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  if (lockedByCode) {
    return '<div class="ext-portal-shell" data-testid="external-collect-portal">' + topBar +
      '<div class="ext-portal-body">' +
        '<div class="panel-card" style="max-width:460px;margin:48px auto;">' +
          '<div class="panel-head"><strong>身份核验 · ' + esc(ds.deptName) + '</strong></div>' +
          '<div class="panel-body stack" style="gap:12px;">' +
            '<div class="form-item">' +
              '<label class="form-label required">提取码（演示提取码：' + esc(link.accessCode) + '）</label>' +
              '<input class="input" id="ext-access-code" value="' + esc(link.accessCode) + '" placeholder="请输入 4 位提取码" />' +
            '</div>' +
            '<div class="form-item">' +
              '<label class="form-label required">填报人姓名</label>' +
              '<input class="input" id="ext-submitter-name" value="' + esc(portal.submitterName || ds.owner || '') + '" placeholder="请输入姓名以便留痕" />' +
            '</div>' +
            '<div class="inline-gap" style="justify-content:flex-end;">' +
              '<button class="btn" data-action="close-sg-portal">取消</button>' +
              '<button class="btn btn-primary" data-action="verify-sg-portal" data-testid="btn-verify-portal">进入上传页面</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  return '<div class="ext-portal-shell" data-testid="external-collect-portal">' +
    topBar +
    '<div class="ext-portal-body">' +
      '<div class="ext-portal-summary">' +
        '<div class="stack" style="gap:6px;flex:1;min-width:220px;">' +
          '<div class="inline-gap" style="justify-content:space-between;">' +
            '<strong>已完成：' + doneCount + ' / ' + totalCount + ' 项（' + pct + '%）</strong>' +
            '<span class="col-label">填报人：' + esc(portal.submitterName || ds.owner || '部门经办人') + '</span>' +
          '</div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;"></div></div>' +
        '</div>' +
        '<div class="inline-gap" style="flex-shrink:0;">' +
          '<button class="btn btn-primary" data-action="ext-submit-all" data-sheet-key="' + esc(ds.sheetKey) + '" data-testid="btn-ext-submit-all">提交</button>' +
        '</div>' +
      '</div>' +

      '<div class="ext-portal-tabs">' +
        '<div class="segmented" style="height:34px;">' +
          '<button class="segmented-item ' + (activeTab === 'QUANT' ? 'active' : '') + '" style="height:28px;" data-action="ext-portal-tab" data-val="QUANT" data-testid="ext-tab-quant">定量指标 (' + quantRows.length + ')</button>' +
          '<button class="segmented-item ' + (activeTab === 'QUAL' ? 'active' : '') + '" style="height:28px;" data-action="ext-portal-tab" data-val="QUAL" data-testid="ext-tab-qual">定性指标 (' + qualRows.length + ')</button>' +
        '</div>' +
      '</div>' +

      '<div class="ext-card-list">' +
        tabRows.map((r, idx) => {
          const atts = r.collectedAttachments || [];
          const isAdopted = r.parseStatus === 'ADOPTED';
          const isRejected = r.parseStatus === 'REJECTED';
          const isParsed = r.parseStatus === 'PARSED' || r.parseStatus === 'WAIT_MANUAL';
          const highlight = portal.focusRowId === r.id;
          return '<div class="ext-ind-card ' + (highlight ? 'focused ' : '') + (isRejected ? 'rejected ' : '') + (isAdopted ? 'locked' : '') + '" data-testid="ext-card-' + esc(r.id) + '">' +
            '<div class="ext-ind-head">' +
              '<div class="inline-gap" style="gap:8px;flex-wrap:wrap;">' +
                '<span class="ext-seq">' + (idx + 1) + '</span>' +
                '<strong style="font-size:14px;">' + esc(r.name) + '</strong>' +
                '<span class="code-mono">' + esc(r.dpCode) + '</span>' +
                (r.sheetType === 'QUANT' && r.stdUnit ? '<span class="cloud-tag">单位：' + esc(r.stdUnit) + '</span>' : '') +
                (link?.showHistoryRef !== false && r.sheetType === 'QUANT' && r.history2025 && r.history2025 !== '-' ? '<span class="cloud-tag">2025参考：' + esc(r.history2025) + '</span>' : '') +
              '</div>' +
              '<div>' +
                (isAdopted
                  ? '<span class="pill-status pill-success">已确认</span>'
                  : isRejected
                    ? '<span class="pill-status pill-danger">需补传</span>'
                    : isParsed
                      ? '<span class="pill-status pill-info">已提交</span>'
                      : atts.length > 0
                        ? '<span class="pill-status pill-warn">已选 ' + atts.length + ' 份待提交</span>'
                        : '<span class="pill-status pill-neutral">待上传</span>') +
              '</div>' +
            '</div>' +
            (isRejected && r.returnRejectReason
              ? '<div class="alert-bar danger" style="margin:0;"><span>退回原因：' + esc(r.returnRejectReason) + '</span></div>'
              : '') +
            '<div class="ext-ind-guide">' +
              '<div><strong>填报口径：</strong>' + esc(r.guidance) + '</div>' +
              '<div class="col-label" style="margin-top:4px;"><strong>所需附件：</strong>' + esc((r.requiredEvidences || []).join('；') || '对应统计周期原始单据或制度证明') + '</div>' +
            '</div>' +
            '<div class="ext-upload-area">' +
              '<div class="inline-gap" style="justify-content:space-between;flex-wrap:wrap;">' +
                '<div class="inline-gap" style="gap:8px;flex-wrap:wrap;">' +
                  '<label class="btn btn-sm ' + (isAdopted ? 'disabled' : '') + '" style="cursor:' + (isAdopted ? 'not-allowed' : 'pointer') + ';">' +
                    '<input type="file" multiple ' + (isAdopted ? 'disabled' : '') + ' style="display:none;" data-action="ext-file-input" data-row="' + esc(r.id) + '" data-testid="input-ext-file-' + esc(r.id) + '" />' +
                    '+ 上传附件' +
                  '</label>' +
                '</div>' +
                (!isAdopted
                  ? '<label class="inline-gap" style="gap:5px;font-size:12px;cursor:pointer;"><input type="checkbox" ' + (r.externalNaConfirmed ? 'checked' : '') + ' data-action="ext-toggle-na" data-row="' + esc(r.id) + '" /><span>本项不适用</span></label>'
                  : '') +
              '</div>' +
              (atts.length > 0
                ? '<div class="ext-att-list">' +
                    atts.map(a =>
                      '<div class="ext-att-chip">' +
                        '<span class="ext-file-tag">' + esc(a.fileType || '文件') + '</span>' +
                        '<span>' + esc(a.fileName) + '</span>' +
                        '<span class="col-label">' + esc(a.sizeText || '') + '</span>' +
                        (!isAdopted ? '<button class="btn-link danger" style="font-size:12px;" data-action="ext-remove-att" data-row="' + esc(r.id) + '" data-att="' + esc(a.id) + '">×</button>' : '') +
                      '</div>'
                    ).join('') +
                  '</div>'
                : '') +
              (r.externalNaConfirmed
                ? '<input class="input" style="height:34px;font-size:12.5px;" placeholder="请填写不适用原因" ' + (isAdopted ? 'disabled' : '') + ' value="' + esc(r.externalNaReason || '') + '" data-action="ext-edit-na-reason" data-row="' + esc(r.id) + '" />'
                : '<div class="ext-note-row">' +
                    (r.sheetType === 'QUANT'
                      ? '<input class="input" style="height:34px;width:210px;font-size:12.5px;" placeholder="选填：汇总数值（' + esc(r.stdUnit || '单位') + '）" ' + (isAdopted ? 'disabled' : '') + ' value="' + esc(r.externalManualValue || '') + '" data-action="ext-edit-manual-val" data-row="' + esc(r.id) + '" />'
                      : '') +
                    '<input class="input" style="height:34px;flex:1;font-size:12.5px;" placeholder="选填：补充说明" ' + (isAdopted ? 'disabled' : '') + ' value="' + esc(r.externalNote || '') + '" data-action="ext-edit-note" data-row="' + esc(r.id) + '" />' +
                  '</div>') +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>' +
  '</div>';
}
