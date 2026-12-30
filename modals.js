import { FRAMEWORKS, FRAMEWORK_GROUPS, MASTER_DATAPOINTS, AGG_RULE_OPTIONS, COLLECT_CYCLE_OPTIONS, TIME_AGG_OPTIONS, STANDARD_CATALOG, RATING_SYSTEMS, INDUSTRY_CATALOG, BOSS_INDICATOR_ENUMS, UPSTREAM_RESEARCH_PROJECTS, UPSTREAM_MATERIALITY_ANALYSES, dpMatchesFrameworkCode, dpMatchesIndustryCode } from './data.js';
import { getMasterDp, getEffectiveDp, getEffectiveAggRule, getEffectiveCollectCycle, getEffectiveTimeAggRule, getCycleLabel, getTimeAggLabel, computeEntryPeriodStats, computeGroupLedger, getLeafEntries, computeDispatchPreview, buildTaskVarContext, getDefaultCustomFormula, evaluateCustomFormula } from './engine.js';
import { MATERIALITY_TOPIC_META, CORE_ESSENTIAL_CODES, ensureSheetGenInitialized, getSheetGenLinkedSystemInfo, ensureDeptShareLink } from './sheetgen_engine.js';
import { esc } from './views.js';

function statusPill(status) {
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

export function renderActiveDialog(state) {
  const modal = state.ui.modal;
  if (!modal) return '';

  switch (modal.type) {
    case 'dispatch_editor': return renderDispatchEditorModal(state, modal.dpCode);
    case 'publish_confirm': return renderPublishConfirmDrawer(state);
    case 'custom_metric': return renderCustomMetricDrawer(state);
    case 'selected_basket': return renderSelectedBasketDrawer(state);
    case 'frameworks': return renderFrameworksModal(state);
    case 'ai_suggestions': return renderAiSuggestionsDrawer(state);
    case 'delegate': return renderDelegateModal(state, modal.entryId);
    case 'sub_entries': return renderSubEntriesDrawer(state, modal.entryId);
    case 'reject': return renderRejectModal(state, modal.entryId);
    case 'urge': return renderUrgeModal(state, modal.pkgId);
    case 'share_link': return renderShareLinkModal(state, modal.pkgId);
    case 'excel_import': return renderExcelImportModal(state, modal.pkgId);
    case 'upload_evidence': return renderUploadEvidenceModal(state, modal.pkgId, modal.entryId);
    case 'evidence_bind': return renderEvidenceBindModal(state, modal.evId);
    case 'evidence_preview': return renderEvidencePreviewDrawer(state, modal.evId);
    case 'entry_evidences': return renderEntryEvidencesDrawer(state, modal.entryId);
    case 'trace': return renderTraceDrawer(state, modal.metricCode);
    case 'demo_settings': return renderDemoSettingsModal(state);
    case 'add_source': return renderAddSourceModal(state);
    case 'indicator_edit': return renderIndicatorEditDrawer(state, modal.dpCode);
    case 'catalog_indicator_detail': return renderCatalogIndicatorDetailDrawer(state, modal.dpCode);
    case 'sheet_row_edit': return renderSheetRowEditDrawer(state, modal.rowId);
    case 'sheet_row_add': return renderSheetRowAddModal(state, modal.sheetKey);
    case 'sg_dept_modal': return renderSgDeptModal(state, modal.mode, modal.sheetKey);
    case 'sg_dept_delete': return renderSgDeptDeleteModal(state, modal.sheetKey);
    case 'sheet_insight_add': return renderSheetInsightAddModal(state);
    case 'sheet_qa_drawer': return renderSheetQaDrawer(state);
    case 'sheet_versions': return renderSheetVersionsDrawer(state);
    case 'ai_gen_indicators': return renderAiGenIndicatorsModal(state);
    case 'system_modal': return renderSystemModal(state, modal.mode);
    case 'system_delete': return renderSystemDeleteModal(state);
    case 'sheet_plan_modal': return renderSheetPlanModal(state, modal.mode);
    case 'sheet_plan_delete': return renderSheetPlanDeleteModal(state);
    case 'sg_drawer': return renderSheetGenConfigDrawer(state, modal.drawer);
    case 'sg_link_modal': return renderSgLinkModal(state, modal.sheetKey);
    case 'sg_parse_review': return renderSgParseReviewDrawer(state, modal.rowId);
    case 'sg_move_dept_confirm': return renderSgMoveDeptConfirmModal(state, modal);
    case 'ind_batch_delete': return renderIndBatchDeleteModal(state);
    default: return '';
  }
}

function renderDispatchEditorModal(state, dpCode) {
  const dp = getEffectiveDp(state, dpCode);
  const planItems = state.dispatchPlans?.[dpCode] || [];
  const leafEntries = getLeafEntries(state.entries || []);
  const depts = state.batch.departments;
  const orgs = [...state.batch.orgs, { id: 'ORG-ALL', name: '全集团统筹' }];
  const currentRule = getEffectiveAggRule(state, dpCode);
  const currentCycle = getEffectiveCollectCycle(state, dpCode);
  const currentTimeAgg = getEffectiveTimeAggRule(state, dpCode);
  const ruleOptions = AGG_RULE_OPTIONS[dp.sheetType] || AGG_RULE_OPTIONS.QUANT;
  const isWeighted = currentRule === 'WEIGHTED_AVG';
  const isManual = currentRule === 'MANUAL_LOCK';
  const isCustom = currentRule === 'CUSTOM';
  const manualVal = state.manualAggValues?.[dpCode] ?? '';
  const isOverridden = !!state.aggRuleOverrides?.[dpCode];

  const varCtx = buildTaskVarContext(state, dpCode, null);
  const customFormula = state.customAggFormulas?.[dpCode] ?? getDefaultCustomFormula(varCtx.items);
  const evalRes = (isCustom && dp.sheetType === 'QUANT')
    ? evaluateCustomFormula(customFormula, varCtx.varMap)
    : null;

  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal wide" data-testid="modal-dispatch-editor">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">拆单与汇总规则 · ' + esc(dp.name) + '（' + esc(dpCode) + '）</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="panel-card">' +
          '<div class="panel-head">' +
            '<strong>汇总规则</strong>' +
            '<span class="pill-status ' + (isOverridden ? 'pill-info' : 'pill-neutral') + '">' + (isOverridden ? '已自定义' : '默认：' + esc(dp.aggRule)) + '</span>' +
          '</div>' +
          '<div class="panel-body stack" style="gap:10px;">' +
            '<div class="form-grid">' +
              '<div class="form-item">' +
                '<label class="form-label required">填报周期</label>' +
                '<select class="select" id="collect-cycle-select" data-action="change-collect-cycle" data-dp="' + esc(dpCode) + '">' +
                  COLLECT_CYCLE_OPTIONS.map(opt => '<option value="' + esc(opt.value) + '" ' + (opt.value === currentCycle ? 'selected' : '') + '>' + esc(opt.label) + '</option>').join('') +
                '</select>' +
              '</div>' +
              (currentCycle !== 'ANNUAL' && dp.sheetType === 'QUANT'
                ? '<div class="form-item">' +
                    '<label class="form-label required">时间维年度汇总方式</label>' +
                    '<select class="select" id="time-agg-select" data-action="change-time-agg" data-dp="' + esc(dpCode) + '">' +
                      TIME_AGG_OPTIONS.map(opt => '<option value="' + esc(opt.value) + '" ' + (opt.value === currentTimeAgg ? 'selected' : '') + '>' + esc(opt.label) + '</option>').join('') +
                    '</select>' +
                  '</div>'
                : '<div class="form-item"><label class="form-label">时间维汇总</label><input class="input" value="年度单期直报" disabled /></div>') +
              '<div class="form-item">' +
                '<label class="form-label required">多部门 / 多主体汇总方式</label>' +
                '<select class="select" id="agg-rule-select" data-action="change-agg-rule" data-dp="' + esc(dpCode) + '">' +
                  ruleOptions.map(opt => '<option value="' + esc(opt.value) + '" ' + (opt.value === currentRule ? 'selected' : '') + '>' + esc(opt.label) + '</option>').join('') +
                '</select>' +
              '</div>' +
              (isManual
                ? '<div class="form-item"><label class="form-label required">人工锁定汇总值（' + esc(dp.stdUnit || '值') + '）</label><input class="input" id="manual-agg-input" placeholder="输入集团合并锁定值" value="' + esc(manualVal) + '" data-action="edit-manual-agg" data-dp="' + esc(dpCode) + '" /></div>'
                : '<div class="form-item"><label class="form-label">已配置任务行</label><input class="input" value="' + planItems.length + ' 条任务行（变量 T1' + (planItems.length > 1 ? ' ~ T' + planItems.length : '') + '）" disabled /></div>'
              ) +
            '</div>' +
            (isCustom && dp.sheetType === 'QUANT'
              ? '<div class="sg-custom-formula-box" data-testid="custom-agg-formula-box">' +
                  '<div class="inline-gap" style="justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
                    '<span class="sg-sublabel">点击任务变量或运算符插入公式</span>' +
                    '<div class="inline-gap" style="gap:4px;">' +
                      ['+', '-', '*', '/', '(', ')', 'SUM(', 'AVG('].map(op => '<button class="btn btn-sm" style="height:24px;padding:0 8px;font-size:12px;" data-action="insert-custom-formula-token" data-dp="' + esc(dpCode) + '" data-token="' + esc(op) + '">' + esc(op) + '</button>').join('') +
                    '</div>' +
                  '</div>' +
                  '<div class="chip-group">' +
                    (varCtx.items.length === 0
                      ? '<span class="col-label">请先在下方追加责任任务行以生成变量 T1、T2…</span>'
                      : varCtx.items.map(it => '<button class="btn btn-sm" style="height:26px;font-size:12px;" data-action="insert-custom-formula-token" data-dp="' + esc(dpCode) + '" data-token="' + esc(it.varName) + '"><strong>' + esc(it.varName) + '</strong> · ' + esc(it.orgName + ' ' + it.sliceLabel) + (it.value !== null ? ' (' + it.value + ')' : '') + '</button>').join('')) +
                  '</div>' +
                  '<div class="inline-gap" style="gap:8px;">' +
                    '<input class="input" style="flex:1;font-family:ui-monospace,Menlo,monospace;" id="custom-agg-formula-input" value="' + esc(customFormula) + '" placeholder="例如：T1 + T2 + T3 或 (T1 * 0.6 + T2 * 0.4)" data-action="edit-custom-agg-formula" data-dp="' + esc(dpCode) + '" />' +
                    '<button class="btn btn-primary btn-sm" data-action="apply-custom-agg-formula" data-dp="' + esc(dpCode) + '">应用公式</button>' +
                  '</div>' +
                  (evalRes
                    ? (evalRes.ok
                      ? '<div class="inline-gap" style="gap:8px;font-size:12.5px;"><span class="pill-status pill-success">语法有效</span><span>实时试算 = <strong style="color:var(--brand);font-size:14px;">' + evalRes.value + '</strong> ' + esc(dp.stdUnit || '') + '</span></div>'
                      : '<div class="field-error">' + esc(evalRes.error) + '</div>')
                    : '') +
                '</div>'
              : '') +
            (isOverridden ? '<div><button class="btn-link" data-action="reset-agg-rule" data-dp="' + esc(dpCode) + '">恢复默认（' + esc(dp.aggRule) + '）</button></div>' : '') +
          '</div>' +
        '</div>' +
        (planItems.length === 0
          ? '<div class="empty-panel" style="padding:20px;"><div class="empty-title">尚未分配责任部门，请在下方追加</div></div>'
          : '<div class="table-wrap"><table class="cloud-table"><thead><tr>' +
            '<th style="width:56px;">变量</th><th>责任部门</th><th>归属主体</th><th>分拆边界</th>' + (isWeighted ? '<th style="width:100px;">权重</th>' : '') + '<th>状态</th><th>操作</th>' +
          '</tr></thead><tbody>' +
          planItems.map((it, idx) => {
            const matched = leafEntries.find(e => e.dpCode === dpCode && e.deptId === it.deptId && e.orgId === it.orgId && e.sliceKey === it.sliceKey);
            const isFinal = matched?.auditStatus === 'FINAL_APPROVED';
            return '<tr>' +
              '<td><span class="cloud-tag" style="font-family:ui-monospace,Menlo,monospace;font-weight:700;">T' + (idx + 1) + '</span></td>' +
              '<td>' + esc(it.deptName) + '</td>' +
              '<td>' + esc(it.orgName) + '</td>' +
              '<td>' + esc(it.sliceLabel) + (matched && matched.stdValue !== null && matched.stdValue !== undefined ? ' <span class="col-label">(' + matched.stdValue + ' ' + esc(matched.stdUnit || '') + ')</span>' : '') + '</td>' +
              (isWeighted ? '<td><input class="input sm" type="number" step="0.1" min="0.1" style="width:82px;" value="' + esc(it.aggWeight || 1) + '" data-action="edit-plan-weight" data-dp="' + esc(dpCode) + '" data-plan="' + esc(it.id) + '" /></td>' : '') +
              '<td>' + (matched ? statusPill(matched.auditStatus) : '<span class="pill-status pill-info">待下发</span>') + '</td>' +
              '<td><button class="btn-link danger" data-action="remove-dispatch-plan" data-dp="' + esc(dpCode) + '" data-plan="' + esc(it.id) + '" ' + (isFinal ? 'disabled' : '') + '>移除</button></td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>'
        ) +
        '<div class="panel-card">' +
          '<div class="panel-head"><strong>追加责任任务行</strong></div>' +
          '<div class="panel-body">' +
            '<div class="form-grid">' +
              '<div class="form-item"><label class="form-label required">责任部门</label><select class="select" id="disp-dept">' + depts.map(d => '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>').join('') + '</select></div>' +
              '<div class="form-item"><label class="form-label required">归属主体</label><select class="select" id="disp-org">' + orgs.map(o => '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>').join('') + '</select></div>' +
              '<div class="form-item full"><label class="form-label required">分拆边界说明</label><input class="input" id="disp-slice" placeholder="例如：研发中心独立电表 / 常州二期车间" /></div>' +
            '</div>' +
            '<div style="margin-top:14px;"><button class="btn btn-primary" data-action="confirm-add-dispatch-row" data-dp="' + esc(dpCode) + '">确认追加</button></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot"><button class="btn btn-primary" data-action="close-modal">完成</button></div>' +
    '</div>' +
  '</div>';
}

function renderPublishConfirmDrawer(state) {
  const preview = computeDispatchPreview(state);
  const strategyLabel = state.packageStrategy === 'BY_DEPT_ORG' ? '按部门 × 法人主体独立拆包' : '按责任部门合并打包';
  const hasExisting = (state.packages || []).length > 0;
  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer wide" data-testid="drawer-publish-confirm">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">' + (hasExisting ? '增量同步与任务包下发确认' : '生成并下发填报任务包') + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="summary-strip" style="margin-bottom:0;">' +
          '<div class="summary-tile"><span class="summary-tile-label">目标任务包总数</span><span class="summary-tile-val">' + preview.previewPackages.length + '</span></div>' +
          '<div class="summary-tile"><span class="summary-tile-label">本次新建包</span><span class="summary-tile-val success">' + preview.newPkgCount + '</span></div>' +
          '<div class="summary-tile"><span class="summary-tile-label">本次增量新增行</span><span class="summary-tile-val">' + preview.newRowCount + '</span></div>' +
          '<div class="summary-tile"><span class="summary-tile-label">未分派跳过指标</span><span class="summary-tile-val ' + (preview.unassignedCodes.length > 0 ? 'warn' : '') + '">' + preview.unassignedCodes.length + '</span></div>' +
        '</div>' +
        '<div class="panel-card">' +
          '<div class="panel-head"><strong>下发策略与通知设置</strong><span class="cloud-tag">' + strategyLabel + '</span></div>' +
          '<div class="panel-body">' +
            '<div class="form-grid">' +
              '<div class="form-item">' +
                '<label class="form-label">通知范围</label>' +
                '<select class="select" id="publish-notify-scope">' +
                  '<option value="CHANGED_ONLY" ' + (hasExisting ? 'selected' : '') + '>仅通知本次新建及有新增项的部门（避免打扰已完成部门）</option>' +
                  '<option value="ALL_DEPTS" ' + (!hasExisting ? 'selected' : '') + '>通知全部涉及部门负责人</option>' +
                '</select>' +
              '</div>' +
              '<div class="form-item">' +
                '<label class="form-label">通知渠道</label>' +
                '<div class="inline-gap" style="height:36px;">' +
                  '<label class="catalog-check-toggle"><input type="checkbox" id="pub-ch-inbox" checked /><span>站内信</span></label>' +
                  '<label class="catalog-check-toggle"><input type="checkbox" id="pub-ch-email" checked /><span>邮件提醒</span></label>' +
                  '<label class="catalog-check-toggle"><input type="checkbox" id="pub-ch-share" /><span>附带免登链接</span></label>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap"><table class="cloud-table"><thead><tr>' +
          '<th>任务包名称</th><th>负责人</th><th>截止日期</th><th>定量 / 定性</th><th>采集频率分布</th><th>变更状态</th>' +
        '</tr></thead><tbody>' +
        preview.previewPackages.map(pkg => '<tr>' +
          '<td><strong>' + esc(pkg.name) + '</strong></td>' +
          '<td>' + esc(pkg.assignee) + '</td>' +
          '<td><span class="code-mono">' + esc(pkg.deadline) + '</span></td>' +
          '<td>' + pkg.quantCount + ' / ' + pkg.qualCount + '</td>' +
          '<td><span class="col-label">' + [pkg.monthlyCount > 0 ? '月度 ' + pkg.monthlyCount : '', pkg.quarterlyCount > 0 ? '季度 ' + pkg.quarterlyCount : '', pkg.annualCount > 0 ? '年度 ' + pkg.annualCount : ''].filter(Boolean).join(' · ') + '</span></td>' +
          '<td>' + (!pkg.existingPkgId ? '<span class="pill-status pill-info">新建任务包</span>' : (pkg.newCount > 0 ? '<span class="pill-status pill-warn">增量 +' + pkg.newCount + ' 行</span>' : '<span class="pill-status pill-success">无变更</span>')) + '</td>' +
        '</tr>').join('') +
        '</tbody></table></div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">返回调整</button>' +
        '<button class="btn btn-primary" data-action="confirm-publish-packages">确认下发（' + preview.previewPackages.length + ' 个任务包）</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function buildBossIndicatorFormBody(draft, opts = {}) {
  const { isEdit = false, idPrefix = 'boss-ind' } = opts;
  const l2List = [];
  const seenL2 = new Set();
  for (const d of MASTER_DATAPOINTS) {
    if (!seenL2.has(d.level2Id)) {
      seenL2.add(d.level2Id);
      l2List.push({ id: d.level2Id, name: d.level2, pillar: d.pillar });
    }
  }
  const isQuant = Number(draft.indicatorNature) !== 2;
  const selectedFrames = new Set(draft.standardCodes || []);

  return '<div class="panel-card">' +
    '<div class="panel-head"><strong>标准属性与分类挂载</strong></div>' +
    '<div class="panel-body">' +
      '<div class="form-grid">' +
        '<div class="form-item">' +
          '<label class="form-label required">指标编码</label>' +
          '<input class="input code-mono" id="' + idPrefix + '-businessCode" value="' + esc(draft.businessCode || '') + '" placeholder="例如：E3.2.1-01" ' + (isEdit ? 'disabled' : '') + ' />' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label required">ESG 维度</label>' +
          '<select class="select" id="' + idPrefix + '-esgDimension" data-action="boss-ind-field" data-field="esgDimension">' +
            BOSS_INDICATOR_ENUMS.esgDimensions.map(x => '<option value="' + x.value + '" ' + (Number(draft.esgDimension) === x.value ? 'selected' : '') + '>' + esc(x.label) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-item full">' +
          '<label class="form-label required">指标名称</label>' +
          '<input class="input" id="' + idPrefix + '-name" value="' + esc(draft.name || '') + '" placeholder="例如：工业用水循环利用率" />' +
        '</div>' +
        '<div class="form-item full">' +
          '<label class="form-label">指标英文名称</label>' +
          '<input class="input" id="' + idPrefix + '-showName" value="' + esc(draft.showName || '') + '" placeholder="选填，≤100 字" />' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label required">所属议题（二级）</label>' +
          '<select class="select" id="' + idPrefix + '-topicId" data-action="boss-ind-field" data-field="topicId">' +
            l2List.map(t => '<option value="' + esc(t.id) + '" ' + (t.id === draft.topicId ? 'selected' : '') + '>' + esc(t.pillar + ' · ' + t.name) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label">所属三级分类</label>' +
          '<input class="input" id="' + idPrefix + '-level3" value="' + esc(draft.level3 || '') + '" placeholder="选填，默认归入企业自定义分类" />' +
        '</div>' +
        '<div class="form-item full">' +
          '<label class="form-label">所属四级指标组</label>' +
          '<input class="input" id="' + idPrefix + '-level4" value="' + esc(draft.level4 || '') + '" placeholder="选填，默认归入企业自定义指标组" />' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label required">指标性质</label>' +
          '<select class="select" id="' + idPrefix + '-indicatorNature" data-action="boss-ind-field" data-field="indicatorNature">' +
            BOSS_INDICATOR_ENUMS.indicatorNatures.map(x => '<option value="' + x.value + '" ' + (Number(draft.indicatorNature) === x.value ? 'selected' : '') + '>' + esc(x.label) + '</option>').join('') +
          '</select>' +
        '</div>' +
        (isQuant ? (
          '<div class="form-item">' +
            '<label class="form-label">计量单位</label>' +
            '<input class="input" id="' + idPrefix + '-unit" value="' + esc(draft.stdUnit || '') + '" placeholder="如 万kWh / 吨 / % / 万元" />' +
          '</div>'
        ) : '') +
        '<div class="form-item">' +
          '<label class="form-label">指标类型</label>' +
          '<select class="select" id="' + idPrefix + '-indicatorCategory">' +
            '<option value="">不限定</option>' +
            BOSS_INDICATOR_ENUMS.indicatorCategories.map(c => '<option value="' + esc(c) + '" ' + (draft.indicatorCategory === c ? 'selected' : '') + '>' + esc(c) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label">披露要求</label>' +
          '<select class="select" id="' + idPrefix + '-disclosureRequirement">' +
            '<option value="">未配置</option>' +
            BOSS_INDICATOR_ENUMS.disclosureRequirements.map(c => '<option value="' + esc(c) + '" ' + (draft.disclosureRequirement === c ? 'selected' : '') + '>' + esc(c) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label required">适用行业</label>' +
          '<select class="select" id="' + idPrefix + '-industryCode">' +
            '<option value="ALL" ' + ((draft.industryCode || 'ALL') === 'ALL' ? 'selected' : '') + '>ALL 全行业通用</option>' +
            INDUSTRY_CATALOG.filter(i => i.code !== 'GENERAL').map(i => '<option value="' + esc(i.code) + '" ' + (draft.industryCode === i.code ? 'selected' : '') + '>' + esc(i.name) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label required">展示排序</label>' +
          '<input class="input" type="number" min="0" max="9999" id="' + idPrefix + '-orderNum" value="' + esc(draft.orderNum ?? 100) + '" />' +
        '</div>' +
        '<div class="form-item">' +
          '<label class="form-label">是否纳入本年披露</label>' +
          '<select class="select" id="' + idPrefix + '-disclose">' +
            '<option value="ON" ' + (draft.disclose !== false ? 'selected' : '') + '>启用披露</option>' +
            '<option value="OFF" ' + (draft.disclose === false ? 'selected' : '') + '>暂不披露</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-item full">' +
          '<label class="form-label">参考框架与标准</label>' +
          '<div class="inline-gap" id="' + idPrefix + '-frames">' +
            FRAMEWORKS.map(fw => '<label class="chip-check ' + (selectedFrames.has(fw.code) ? 'checked' : '') + '"><input type="checkbox" value="' + esc(fw.code) + '" ' + (selectedFrames.has(fw.code) ? 'checked' : '') + ' data-action="boss-ind-field" data-field="frames" /><span>' + esc(fw.name) + '</span></label>').join('') +
          '</div>' +
        '</div>' +
        '<div class="form-item full">' +
          '<label class="form-label">对应条款编号（逗号分隔）</label>' +
          '<input class="input" id="' + idPrefix + '-clauses" value="' + esc((draft.clauses || []).join(', ')) + '" placeholder="例如：A股 第24条, GRI 303-3" />' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>' +
  '<div class="panel-card">' +
    '<div class="panel-head"><strong>释义说明与填报要求</strong></div>' +
    '<div class="panel-body">' +
      '<div class="form-grid">' +
        '<div class="form-item full">' +
          '<label class="form-label">披露内容与释义说明</label>' +
          '<textarea class="textarea" id="' + idPrefix + '-description" rows="3" placeholder="说明统计口径、边界范围与计算依据（最多 2000 字）">' + esc(draft.plainGuidance || '') + '</textarea>' +
        '</div>' +
        '<div class="form-item full">' +
          '<label class="form-label">英文释义说明</label>' +
          '<textarea class="textarea" id="' + idPrefix + '-descriptionEn" rows="2" placeholder="选填，用于英文报告与多语种填报">' + esc(draft.descriptionEn || '') + '</textarea>' +
        '</div>' +
        '<div class="form-item full">' +
          '<label class="form-label">填报要求与必备底稿（分号分隔）</label>' +
          '<textarea class="textarea" id="' + idPrefix + '-evidences" rows="2" placeholder="例如：年度电费结算单；能源管理台账">' + esc((draft.requiredEvidences || []).join('；')) + '</textarea>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderCustomMetricDrawer(state) {
  const draft = state.ui.modal?.draft || {
    businessCode: 'CUS-' + String((state.customDatapoints?.length || 0) + 1).padStart(3, '0'),
    name: '',
    showName: '',
    esgDimension: 1,
    topicId: 'E1',
    level3: '',
    level4: '',
    indicatorNature: 1,
    indicatorCategory: '数据绩效',
    disclosureRequirement: '',
    industryCode: 'ALL',
    orderNum: 100,
    disclose: true,
    standardCodes: [],
    clauses: [],
    indicatorType: 2,
    unitType: 1,
    stdUnit: 'MWh',
    fillWay: 0,
    yearSummary: 0,
    subCompanySummary: 0,
    formula: '',
    aggRule: 'SUM',
    allowEnterpriseOverride: true,
    plainGuidance: '',
    descriptionEn: '',
    requiredEvidences: []
  };
  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer wide" data-testid="drawer-custom-metric">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">自定义新建 ESG 指标</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        buildBossIndicatorFormBody(draft, { isEdit: false, idPrefix: 'boss-ind' }) +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="confirm-create-custom-metric">确认新建</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSelectedBasketDrawer(state) {
  const existingCodes = new Set([...(state.companyIndicators || []), ...(state.entries || []).map(e => e.dpCode)]);
  const selectedCodes = (state.ui.addPickerSelected || []).filter(c => !existingCodes.has(c));
  const items = selectedCodes.map(c => MASTER_DATAPOINTS.find(d => d.dpCode === c)).filter(Boolean);

  const groups = [
    { pillar: 'E', title: '环境（E）' },
    { pillar: 'S', title: '社会（S）' },
    { pillar: 'G', title: '治理（G）' }
  ];

  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer" data-testid="drawer-selected-basket">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">待加入指标清单（' + items.length + '）</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        (items.length === 0
          ? '<div class="empty-panel" style="padding:36px 16px;"><div class="empty-title">暂未勾选任何指标</div></div>'
          : groups.map(g => {
              const gItems = items.filter(d => d.pillar === g.pillar);
              if (gItems.length === 0) return '';
              return '<div class="basket-group">' +
                '<div class="basket-group-head"><span>' + g.title + '</span><span>' + gItems.length + ' 项</span></div>' +
                gItems.map(d =>
                  '<div class="basket-item">' +
                    '<div style="min-width:0;">' +
                      '<div class="cell-ellipsis"><strong>' + esc(d.name) + '</strong></div>' +
                      '<div class="code-mono">' + esc(d.dpCode) + ' · ' + esc(d.topicName || '') + '</div>' +
                    '</div>' +
                    '<button class="btn-link danger" data-action="picker-remove-one" data-dp="' + esc(d.dpCode) + '">移除</button>' +
                  '</div>'
                ).join('') +
              '</div>';
            }).join('')
        ) +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn-link danger" data-action="picker-clear-selected" ' + (items.length === 0 ? 'disabled' : '') + ' style="margin-right:auto;">清空已选</button>' +
        '<button class="btn" data-action="close-modal">继续选配</button>' +
        '<button class="btn btn-primary" data-action="confirm-add-catalog-metrics" ' + (items.length === 0 ? 'disabled' : '') + '>确认加入（' + items.length + '）</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderFrameworksModal(state) {
  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal" data-testid="modal-frameworks">
        <div class="dialog-head">
          <div class="dialog-title">参考标准与合并组织边界</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="form-item">
            <label class="form-label">适用披露准则</label>
            <div class="chip-group">
              ${FRAMEWORKS.map(f => {
                const checked = state.batch.selectedFrameworks.includes(f.code);
                return '<label class="chip-check ' + (checked ? 'checked' : '') + '"><input type="checkbox" value="' + esc(f.code) + '" ' + (checked ? 'checked' : '') + ' data-action="toggle-framework" /><span>' + esc(f.name) + '</span></label>';
              }).join('')}
            </div>
          </div>
          <div class="form-item">
            <label class="form-label">合并范围主体与统计月份</label>
            <div class="table-wrap">
              <table class="cloud-table">
                <thead><tr><th>法人主体 / 基地</th><th>统计起止月份</th></tr></thead>
                <tbody>
                  ${state.batch.orgs.map(o => '<tr><td><strong>' + esc(o.name) + '</strong></td><td>' + esc(o.startMonth + ' ~ ' + o.endMonth) + '</td></tr>').join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="dialog-foot">
          <button class="btn btn-primary" data-action="close-modal">保存</button>
        </div>
      </div>
    </div>
  `;
}

function renderAiSuggestionsDrawer(state) {
  return `
    <div class="overlay" data-action="close-modal-backdrop">
      <div class="drawer" data-testid="drawer-ai-suggestions">
        <div class="dialog-head">
          <div class="dialog-title">AI 访谈融合与历史抽取建议</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          ${state.aiSuggestions.map(s => `
            <div class="panel-card">
              <div class="panel-head">
                <div class="inline-gap">
                  <span class="pill-status pill-ai">${esc(s.type)}</span>
                  <strong>${esc(s.title)}</strong>
                </div>
                <span class="pill-status ${s.status === 'ADOPTED' ? 'pill-success' : s.status === 'REJECTED' ? 'pill-neutral' : 'pill-warn'}">
                  ${s.status === 'ADOPTED' ? '已采纳' : s.status === 'REJECTED' ? '已驳回' : '待确认'}
                </span>
              </div>
              <div class="panel-body">
                <div style="margin-bottom:10px;">${esc(s.detail)}</div>
                <div class="toolbar">
                  <span class="code-mono">${esc(s.sourceRef)} · ${esc(s.deptName)}</span>
                  ${s.status === 'PENDING' ? '<div class="inline-gap"><button class="btn btn-sm" data-action="reject-suggestion" data-sug="' + esc(s.id) + '">驳回</button><button class="btn btn-sm btn-primary" data-action="adopt-suggestion" data-sug="' + esc(s.id) + '">采纳</button></div>' : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="dialog-foot">
          <button class="btn" data-action="close-modal">关闭</button>
          <button class="btn btn-primary" data-action="adopt-all-suggestions">全部采纳</button>
        </div>
      </div>
    </div>
  `;
}

function renderDelegateModal(state, entryId) {
  const entry = state.entries.find(e => e.id === entryId);
  if (!entry) return '';
  const dp = getEffectiveDp(state, entry.dpCode);
  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal" data-testid="modal-delegate">
        <div class="dialog-head">
          <div class="dialog-title">弹性二级拆单：${esc(dp.name)}</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="alert-bar info">拆单后父行锁定为只读聚合态，下级子包填报后自动按所选汇总方式回写。</div>
          <div class="form-item">
            <label class="form-label required">选择下派主体（至少 2 个）</label>
            <div class="chip-group" id="delegate-orgs">
              ${state.batch.orgs.map(o => '<label class="chip-check checked"><input type="checkbox" value="' + esc(o.id) + '" checked /><span>' + esc(o.name) + '</span></label>').join('')}
            </div>
          </div>
          <div class="form-grid">
            <div class="form-item">
              <label class="form-label required">二级截止日期</label>
              <input type="date" class="input" id="delegate-deadline" value="2026-12-25" />
            </div>
            <div class="form-item">
              <label class="form-label required">子包汇总方式</label>
              <select class="select" id="delegate-agg-rule">
                ${(AGG_RULE_OPTIONS[dp.sheetType] || AGG_RULE_OPTIONS.QUANT).filter(o => o.value !== 'MANUAL_LOCK').map(o => '<option value="' + esc(o.value) + '" ' + (o.value === getEffectiveAggRule(state, dp.dpCode) ? 'selected' : '') + '>' + esc(o.label) + '</option>').join('')}
              </select>
            </div>
          </div>
        </div>
        <div class="dialog-foot">
          <button class="btn" data-action="close-modal">取消</button>
          <button class="btn btn-primary" data-action="confirm-delegate" data-entry="${esc(entry.id)}">确认下派</button>
        </div>
      </div>
    </div>
  `;
}

function renderSubEntriesDrawer(state, parentEntryId) {
  const parent = state.entries.find(e => e.id === parentEntryId);
  if (!parent) return '';
  const dp = getEffectiveDp(state, parent.dpCode);
  const children = state.entries.filter(c => c.parentEntryId === parentEntryId);

  return `
    <div class="overlay" data-action="close-modal-backdrop">
      <div class="drawer wide" data-testid="drawer-sub-entries">
        <div class="dialog-head">
          <div class="dialog-title">二级拆单明细与分级初审：${esc(dp.name)}</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="alert-bar info">父行实时汇总：${parent.stdValue !== null ? parent.stdValue + ' ' + esc(parent.stdUnit) : '待填报'}（共 ${children.length} 个二级子包）</div>
          <div class="table-wrap">
            <table class="cloud-table">
              <thead><tr><th>下级主体</th><th>原始值</th><th>标准值</th><th>底稿</th><th>审核操作</th></tr></thead>
              <tbody>
                ${children.map(c => `
                  <tr class="${c.auditStatus === 'REJECTED' ? 'row-rejected' : ''}">
                    <td><strong>${esc(c.orgName)}</strong></td>
                    <td>${c.rawValue ? esc(c.rawValue + ' ' + c.rawUnit) : '-'}</td>
                    <td>${c.stdValue !== null ? '<span class="val-em">' + c.stdValue + '</span><span class="val-unit">' + esc(c.stdUnit) + '</span>' : '-'}</td>
                    <td>${c.evidenceStatus === 'READY' ? '<span class="pill-status pill-success">已齐备</span>' : '<span class="pill-status pill-warn">缺底稿</span>'}</td>
                    <td>
                      <div class="inline-gap">
                        ${statusPill(c.auditStatus)}
                        ${c.auditStatus === 'SUBMITTED' && state.ui.role !== 'filler' ? '<button class="btn-link" data-action="l1-approve-entry" data-entry="' + esc(c.id) + '">初审通过</button><button class="btn-link danger" data-action="open-reject-modal" data-entry="' + esc(c.id) + '">退回</button>' : ''}
                        ${c.auditStatus === 'UNFILLED' ? '<button class="btn-link" data-action="enter-fill-pkg" data-pkg="' + esc(c.packageId) + '">进入子包</button>' : ''}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="dialog-foot"><button class="btn btn-primary" data-action="close-modal">关闭</button></div>
      </div>
    </div>
  `;
}

function renderRejectModal(state, entryId) {
  const entry = state.entries.find(e => e.id === entryId);
  if (!entry) return '';
  const dp = getEffectiveDp(state, entry.dpCode);
  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal" data-testid="modal-reject">
        <div class="dialog-head">
          <div class="dialog-title">退回重填：${esc(dp.name)}（${esc(entry.orgName)}）</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="form-item">
            <label class="form-label required">退回原因</label>
            <textarea class="textarea" id="reject-reason-input" rows="4" placeholder="请输入具体退回原因与补正要求">${esc(entry.rejectReason || '')}</textarea>
          </div>
        </div>
        <div class="dialog-foot">
          <button class="btn" data-action="close-modal">取消</button>
          <button class="btn btn-danger" data-action="confirm-reject" data-entry="${esc(entry.id)}">确认退回</button>
        </div>
      </div>
    </div>
  `;
}

function renderUrgeModal(state, pkgId) {
  const targetPkgs = pkgId === 'ALL_PENDING' ? state.packages : state.packages.filter(p => p.id === pkgId);
  const lines = [];
  for (const pkg of targetPkgs) {
    const items = getLeafEntries(state.entries).filter(e =>
      e.packageId === pkg.id && (e.auditStatus !== 'FINAL_APPROVED' || e.evidenceStatus === 'ALERT')
    );
    if (items.length === 0) continue;
    lines.push('【' + pkg.deptName + ' - ' + pkg.assignee + '】（截止：' + pkg.deadline + '）');
    items.forEach((it, idx) => {
      const dp = getEffectiveDp(state, it.dpCode);
      const issue = it.auditStatus === 'REJECTED'
        ? '已退回：' + it.rejectReason
        : it.evidenceStatus === 'ALERT'
          ? '证书过期需换传'
          : it.auditStatus === 'UNFILLED'
            ? '待填报数值及底稿'
            : '待审核/补传底稿';
      const pStats = computeEntryPeriodStats(state, it);
      const cycleTag = pStats.cycle !== 'ANNUAL' ? ('（' + getCycleLabel(pStats.cycle) + ' ' + pStats.filledCount + '/' + pStats.expectedCount + '期）') : '';
      lines.push('  ' + (idx + 1) + '. ' + dp.name + '（' + it.orgName + '）' + cycleTag + '：' + issue);
    });
  }
  const baseText = lines.length > 0
    ? '各位同事好，' + state.batch.name + ' 即将截止，以下缺漏项请优先完成：\n\n' + lines.join('\n') + '\n\n请通过专属链接或碳云系统完成补交。'
    : '当前所有收资项均已齐备，无需催办。';
  const displayText = state.ui.urgePolishedText || baseText;

  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal wide" data-testid="modal-urge">
        <div class="dialog-head">
          <div class="dialog-title">分部门精准催办清单</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="toolbar">
            <span class="cloud-tag">发送渠道：站内信 / 飞书 / 邮件</span>
            ${state.ui.aiEnabled && state.ui.viewState !== 'error_ai' ? '<button class="btn btn-ai btn-sm" data-action="ai-polish-urge">AI 润色催办话术</button>' : ''}
          </div>
          <textarea class="textarea" id="urge-textarea" rows="12">${esc(displayText)}</textarea>
        </div>
        <div class="dialog-foot">
          <button class="btn" data-action="copy-urge-text">复制文本</button>
          <button class="btn btn-primary" data-action="confirm-send-urge" data-pkg="${esc(pkgId)}">发送催办</button>
        </div>
      </div>
    </div>
  `;
}

function renderShareLinkModal(state, pkgId) {
  const pkg = state.packages.find(p => p.id === pkgId);
  if (!pkg) return '';
  const fakeUrl = 'https://ccloud.carbonstop.com/ESG/publicFill/' + pkg.id + '?token=9f8a7c3d2e1b';
  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal" data-testid="modal-share">
        <div class="dialog-head">
          <div class="dialog-title">外部免登填报链接：${esc(pkg.name)}</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="form-item">
            <label class="form-label">专属协同链接（需 6 位手机/邮箱验证码校验）</label>
            <input class="input code-mono" value="${esc(fakeUrl)}" readonly />
          </div>
          <div class="form-grid">
            <div class="form-item">
              <label class="form-label">绑定负责人</label>
              <input class="input" value="${esc(pkg.assignee + '（' + pkg.contact + '）')}" readonly />
            </div>
            <div class="form-item">
              <label class="form-label">当前状态</label>
              <div>${pkg.shareActive ? '<span class="pill-status pill-success">生效中</span>' : '<span class="pill-status pill-neutral">已关闭</span>'}</div>
            </div>
          </div>
        </div>
        <div class="dialog-foot">
          <button class="btn ${pkg.shareActive ? 'btn-danger' : 'btn-primary'}" data-action="toggle-share-link" data-pkg="${esc(pkg.id)}">${pkg.shareActive ? '吊销链接' : '生成链接'}</button>
          <button class="btn" data-action="close-modal">关闭</button>
        </div>
      </div>
    </div>
  `;
}

function renderExcelImportModal(state, pkgId) {
  const preview = state.ui.excelPreview;
  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal wide" data-testid="modal-excel-import">
        <div class="dialog-head">
          <div class="dialog-title">Excel 回传预校验导入</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          ${!preview ? `
            <div class="empty-panel" style="padding:28px 20px;">
              <div class="empty-title">选择回传的《分部门收资表》文件（.xlsx / .csv）</div>
              <div class="inline-gap">
                <label class="btn btn-primary" style="cursor:pointer;">
                  选择本地文件并校验
                  <input type="file" accept=".xlsx,.xls,.csv" style="display:none;" data-action="upload-excel-file" data-pkg="${esc(pkgId)}" />
                </label>
                <button class="btn" data-action="simulate-excel-upload" data-pkg="${esc(pkgId)}">加载标准样例校验</button>
              </div>
            </div>
          ` : `
            <div class="alert-bar ${preview.errCount > 0 ? 'warn' : 'info'}">
              <span>${preview.fileName ? esc(preview.fileName) + ' · ' : ''}通过 ${preview.passCount} 行 · 告警 ${preview.warnCount} 行 · 拦截 ${preview.errCount} 行</span>
            </div>
            <div class="table-wrap">
              <table class="cloud-table">
                <thead><tr><th>行号</th><th>指标</th><th>原填报值</th><th>标准换算值</th><th>校验结果</th></tr></thead>
                <tbody>
                  ${preview.rows.map(r => `
                    <tr class="${r.level === 'ERROR' ? 'row-rejected' : ''}">
                      <td>第 ${r.rowNo} 行</td>
                      <td>${esc(r.name)}</td>
                      <td>${esc(r.raw)}</td>
                      <td>${esc(r.std)}</td>
                      <td><span class="pill-status ${r.level === 'OK' ? 'pill-success' : r.level === 'WARN' ? 'pill-warn' : 'pill-danger'}">${esc(r.msg)}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
        <div class="dialog-foot">
          <button class="btn" data-action="close-modal">取消</button>
          ${preview ? '<button class="btn btn-primary" data-action="confirm-excel-import" data-pkg="' + esc(pkgId) + '">仅导入通过行</button>' : ''}
        </div>
      </div>
    </div>
  `;
}

function renderUploadEvidenceModal(state, pkgId, entryId) {
  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal" data-testid="modal-upload-evidence">
        <div class="dialog-head">
          <div class="dialog-title">上传原始证明底稿</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="form-grid">
            <div class="form-item full">
              <label class="form-label">选择本地文件</label>
              <input type="file" class="input" id="up-ev-file" accept=".pdf,.png,.jpg,.jpeg,.xlsx,.docx" data-action="pick-evidence-file" style="padding:6px;" />
            </div>
            <div class="form-item full">
              <label class="form-label required">单据文件名</label>
              <input class="input" id="up-ev-name" placeholder="选择文件后自动填充，或手动输入" value="" />
            </div>
            <div class="form-item">
              <label class="form-label required">单据类别</label>
              <select class="select" id="up-ev-cat">
                <option value="电费结算单">电费结算单</option>
                <option value="光伏结算单">光伏结算单</option>
                <option value="危废联单">危废联单</option>
                <option value="ISO证书">ISO证书</option>
                <option value="制度与案例">制度与案例</option>
              </select>
            </div>
            <div class="form-item">
              <label class="form-label">证书有效期</label>
              <input type="date" class="input" id="up-ev-exp" />
            </div>
            <div class="form-item">
              <label class="form-label">归属主体</label>
              <select class="select" id="up-ev-org">
                ${state.batch.orgs.map(o => '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>').join('')}
              </select>
            </div>
            <div class="form-item">
              <label class="form-label">关联指标行</label>
              <select class="select" id="up-ev-entry">
                <option value="">放入待归档收件箱</option>
                ${getLeafEntries(state.entries).map(e => '<option value="' + esc(e.id) + '" ' + (e.id === entryId ? 'selected' : '') + '>' + esc(e.orgName + ' · ' + e.sliceLabel + ' · ' + getEffectiveDp(state, e.dpCode).name) + '</option>').join('')}
              </select>
            </div>
          </div>
        </div>
        <div class="dialog-foot">
          <button class="btn" data-action="close-modal">取消</button>
          <button class="btn btn-primary" data-action="confirm-upload-evidence">确认上传</button>
        </div>
      </div>
    </div>
  `;
}

function renderEvidenceBindModal(state, evId) {
  const ev = state.evidences.find(x => x.id === evId);
  if (!ev) return '';
  return `
    <div class="overlay center" data-action="close-modal-backdrop">
      <div class="modal" data-testid="modal-evidence-bind">
        <div class="dialog-head">
          <div class="dialog-title">底稿挂载与规范重命名</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="form-grid">
            <div class="form-item full">
              <label class="form-label">原始文件名</label>
              <input class="input" value="${esc(ev.origFileName)}" disabled />
            </div>
            <div class="form-item">
              <label class="form-label required">单据类别</label>
              <select class="select" id="bind-cat">
                ${['电费结算单','光伏结算单','危废联单','ISO证书','制度与案例'].map(c => '<option value="' + c + '" ' + (ev.docCategory === c ? 'selected' : '') + '>' + c + '</option>').join('')}
              </select>
            </div>
            <div class="form-item">
              <label class="form-label required">归属主体</label>
              <select class="select" id="bind-org">
                ${state.batch.orgs.map(o => '<option value="' + esc(o.id) + '" ' + (ev.orgId === o.id ? 'selected' : '') + '>' + esc(o.name) + '</option>').join('')}
              </select>
            </div>
            <div class="form-item">
              <label class="form-label">起始月份</label>
              <input class="input" id="bind-pstart" value="${esc(ev.periodStart || '2026-01')}" />
            </div>
            <div class="form-item">
              <label class="form-label">结束月份</label>
              <input class="input" id="bind-pend" value="${esc(ev.periodEnd || '2026-12')}" />
            </div>
            <div class="form-item">
              <label class="form-label">证书有效期</label>
              <input type="date" class="input" id="bind-exp" value="${esc(ev.certValidUntil || '')}" />
            </div>
            <div class="form-item">
              <label class="form-label required">关联指标行</label>
              <select class="select" id="bind-entry">
                ${getLeafEntries(state.entries).map(e => '<option value="' + esc(e.id) + '" ' + (ev.entryIds.includes(e.id) ? 'selected' : '') + '>' + esc(e.orgName + ' · ' + e.sliceLabel + ' · ' + getEffectiveDp(state, e.dpCode).name) + '</option>').join('')}
              </select>
            </div>
          </div>
        </div>
        <div class="dialog-foot">
          <button class="btn" data-action="close-modal">取消</button>
          <button class="btn btn-primary" data-action="confirm-evidence-bind" data-ev="${esc(ev.id)}">保存并规范重命名</button>
        </div>
      </div>
    </div>
  `;
}

function renderEvidencePreviewDrawer(state, evId) {
  const ev = state.evidences.find(x => x.id === evId);
  if (!ev) return '';
  const box = ev.bbox || { top: 47, left: 4, width: 92, height: 12 };
  return `
    <div class="overlay" data-action="close-modal-backdrop">
      <div class="drawer wide" data-testid="drawer-evidence-preview">
        <div class="dialog-head">
          <div class="dialog-title">原件预览与溯源高亮定位</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="inline-gap">
            <strong>${esc(ev.stdFileName || ev.origFileName)}</strong>
            <span class="pill-status pill-info">第 ${ev.pageNo || 1} 页</span>
            ${ev.verifyStatus === 'EXPIRED' ? '<span class="pill-status pill-danger">证书已过期</span>' : '<span class="pill-status pill-success">有效</span>'}
          </div>
          <div class="pdf-stage">
            <div class="pdf-page">
              <div class="pdf-head">
                <span>${esc(ev.docCategory)}原件扫描页</span>
                <span>第 ${ev.pageNo || 1} 页</span>
              </div>
              <div class="pdf-row"><span>盖章/主体单位</span><strong>${esc(ev.issuerEntity || ev.orgName)}</strong></div>
              <div class="pdf-row"><span>统计覆盖周期</span><span>${esc((ev.periodStart || '2026-01') + ' 至 ' + (ev.periodEnd || '2026-12'))}</span></div>
              <div class="pdf-row"><span>核验关键数值 / 状态</span><strong>${esc((ev.extractedValue || '已核验') + ' ' + (ev.extractedUnit || ''))}</strong></div>
              <div class="pdf-row"><span>有效期截止日期</span><span>${esc(ev.certValidUntil || '长期有效/单据类')}</span></div>
              <div class="pdf-row"><span>归档防篡改哈希</span><span class="code-mono">SHA256: 9f4e2a...8c11</span></div>
              <div class="bbox-highlight" style="top:${box.top}%;left:${box.left}%;width:${box.width}%;height:${box.height}%;">
                <div class="bbox-label">溯源坐标 · ${esc(ev.extractedValue || '关键字段')}</div>
              </div>
            </div>
          </div>
          <div class="panel-card">
            <div class="panel-head"><strong>手工调整页码索引</strong></div>
            <div class="panel-body">
              <div class="form-grid">
                <div class="form-item">
                  <label class="form-label">目标页码</label>
                  <input type="number" min="1" class="input" id="manual-page-no" value="${ev.pageNo || 1}" />
                </div>
                <div class="form-item">
                  <label class="form-label">关键核验值</label>
                  <input class="input" id="manual-ext-val" value="${esc(ev.extractedValue || '')}" />
                </div>
              </div>
              <div style="margin-top:12px;">
                <button class="btn btn-primary btn-sm" data-action="save-manual-index" data-ev="${esc(ev.id)}">保存索引</button>
              </div>
            </div>
          </div>
        </div>
        <div class="dialog-foot"><button class="btn" data-action="close-modal">关闭</button></div>
      </div>
    </div>
  `;
}

function renderEntryEvidencesDrawer(state, entryId) {
  const entry = state.entries.find(e => e.id === entryId);
  if (!entry) return '';
  const dp = getEffectiveDp(state, entry.dpCode);
  const linked = state.evidences.filter(ev => ev.entryIds.includes(entryId));
  return `
    <div class="overlay" data-action="close-modal-backdrop">
      <div class="drawer" data-testid="drawer-entry-evidences">
        <div class="dialog-head">
          <div class="dialog-title">关联底稿：${esc(dp.name)}（${esc(entry.orgName)}）</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="toolbar">
            <span class="cloud-tag">必交：${esc(dp.requiredEvidences.join('、'))}</span>
            <button class="btn btn-primary btn-sm" data-action="open-upload-evidence" data-entry="${esc(entryId)}">上传底稿</button>
          </div>
          ${linked.length === 0 ? `
            <div class="empty-panel" style="padding:36px 20px;">
              <div class="empty-title">暂未挂载证明底稿</div>
              <button class="btn btn-primary" data-action="open-upload-evidence" data-entry="${esc(entryId)}">立即上传</button>
            </div>
          ` : linked.map(ev => `
            <div class="panel-card">
              <div class="panel-body">
                <div class="stack">
                  <strong>${esc(ev.stdFileName || ev.origFileName)}</strong>
                  <div class="inline-gap">
                    ${ev.verifyStatus === 'PASS' ? '<span class="pill-status pill-success">有效</span>' : '<span class="pill-status pill-danger">证书已过期</span>'}
                    ${ev.extractedValue ? '<span class="val-em">' + esc(ev.extractedValue + ' ' + ev.extractedUnit) + '</span>' : ''}
                  </div>
                  <div style="margin-top:6px;">
                    <button class="btn-link" data-action="open-evidence-preview" data-ev="${esc(ev.id)}">原件高亮预览</button>
                  </div>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="dialog-foot"><button class="btn" data-action="close-modal">关闭</button></div>
      </div>
    </div>
  `;
}

function renderTraceDrawer(state, metricCode) {
  const rows = computeGroupLedger(state, state.ui.ledgerPreviewMode);
  const row = rows.find(r => r.metricCode === metricCode);
  if (!row) return '';
  return `
    <div class="overlay" data-action="close-modal-backdrop">
      <div class="drawer wide" data-testid="drawer-trace">
        <div class="dialog-head">
          <div class="dialog-title">指标汇总溯源：${esc(row.name)}</div>
          <button class="btn-link" data-action="close-modal">✕</button>
        </div>
        <div class="dialog-body">
          <div class="trace-block">
            <div style="margin-bottom:8px;"><strong>集团披露指标汇总值</strong></div>
            <div class="inline-gap">
              <span class="val-em" style="font-size:22px;">${row.value !== null ? row.value : '待补齐'}</span>
              <span class="val-unit">${row.value !== null ? esc(row.stdUnit) : ''}</span>
              <span class="pill-status pill-info">${esc(getCycleLabel(row.collectCycle))}${row.collectCycle !== 'ANNUAL' ? ' · ' + esc(getTimeAggLabel(row.timeAggRule)) : ''}</span>
              ${row.clauses.map(c => '<span class="cloud-tag">' + esc(c) + '</span>').join('')}
            </div>
          </div>

          <div class="trace-block">
            <div style="margin-bottom:8px;"><strong>两阶段汇总与 DAG 核算轨迹</strong></div>
            <div class="trace-formula">阶段一（时间维）：${esc(getCycleLabel(row.collectCycle))}${row.collectCycle !== 'ANNUAL' ? ' → 按「' + esc(getTimeAggLabel(row.timeAggRule)) + '」汇总至年度' : '（年度单期直报）'}\n阶段二（组织维）：${esc(row.formulaText)}\n${row.traceLines.map(l => '  • ' + esc(l)).join('\n')}</div>
          </div>

          ${row.quarterValues && row.quarterValues.some(v => v !== null) ? `<div class="trace-block"><div style="margin-bottom:8px;"><strong>季度合并趋势</strong></div><div class="table-wrap"><table class="cloud-table"><thead><tr><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th><th>年度汇总</th></tr></thead><tbody><tr>${[0, 1, 2, 3].map(i => '<td>' + (row.quarterValues[i] !== null ? '<span class="val-em">' + row.quarterValues[i] + '</span>' : '—') + '</td>').join('')}<td><span class="val-em" style="color:var(--brand);">${row.value !== null ? row.value : '—'}</span> <span class="val-unit">${esc(row.stdUnit)}</span></td></tr></tbody></table></div></div>` : ''}

          <div class="trace-block">
            <div style="margin-bottom:8px;"><strong>底层主体 / 部门填报明细（共 ${row.contribEntries.length} 条）</strong></div>
            <div class="table-wrap">
              <table class="cloud-table">
                <thead><tr><th>主体 / 部门</th><th>周期与期次</th><th>原值</th><th>标准值</th><th>审核态</th><th>底稿原件</th></tr></thead>
                <tbody>
                  ${row.contribEntries.map(e => {
                    const ev = state.evidences.find(x => x.entryIds.includes(e.id));
                    const ps = computeEntryPeriodStats(state, e);
                    return `
                      <tr>
                        <td>${esc(e.orgName)} · ${esc(e.deptName)}</td>
                        <td><span class="col-label">${esc(getCycleLabel(ps.cycle))} · ${ps.filledCount}/${ps.expectedCount}期</span></td>
                        <td>${e.rawValue ? esc(e.rawValue + ' ' + e.rawUnit) : '-'}</td>
                        <td>${e.stdValue !== null ? '<span class="val-em">' + e.stdValue + '</span><span class="val-unit">' + esc(e.stdUnit) + '</span>' : '-'}</td>
                        <td>${statusPill(e.auditStatus)}</td>
                        <td>${ev ? '<button class="btn-link" data-action="open-evidence-preview" data-ev="' + esc(ev.id) + '">第' + (ev.pageNo || 1) + '页定位</button>' : '<span class="pill-status pill-warn">缺底稿</span>'}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="dialog-foot"><button class="btn" data-action="close-modal">关闭</button></div>
      </div>
    </div>
  `;
}

function renderDemoSettingsModal(state) {
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" data-testid="modal-demo-settings">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">演示环境与状态切换</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="form-grid">' +
          '<div class="form-item full">' +
            '<label class="form-label">企业体量预设</label>' +
            '<select class="select" id="ctrl-scale" data-action="switch-scale">' +
              '<option value="small" ' + (state.scale === 'small' ? 'selected' : '') + '>小型单主体（1实体 / 3部门）</option>' +
              '<option value="medium" ' + (state.scale === 'medium' ? 'selected' : '') + '>中型多基地（绿源智造）</option>' +
              '<option value="large" ' + (state.scale === 'large' ? 'selected' : '') + '>大型多级集团（二级拆单）</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">当前演示角色</label>' +
            '<select class="select" id="ctrl-role" data-action="switch-role">' +
              '<option value="coordinator" ' + (state.ui.role === 'coordinator' ? 'selected' : '') + '>ESG 统筹人（终审与下发）</option>' +
              '<option value="dept_head" ' + (state.ui.role === 'dept_head' ? 'selected' : '') + '>一级部门负责人（拆单与初审）</option>' +
              '<option value="filler" ' + (state.ui.role === 'filler' ? 'selected' : '') + '>部门/厂区填报人</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">页面状态验证</label>' +
            '<select class="select" id="ctrl-view-state" data-action="switch-view-state">' +
              '<option value="normal" ' + (state.ui.viewState === 'normal' ? 'selected' : '') + '>正常业务态</option>' +
              '<option value="initial" ' + (state.ui.viewState === 'initial' ? 'selected' : '') + '>初始引导态</option>' +
              '<option value="empty" ' + (state.ui.viewState === 'empty' ? 'selected' : '') + '>空状态</option>' +
              '<option value="error_ai" ' + (state.ui.viewState === 'error_ai' ? 'selected' : '') + '>异常：AI 超时降级</option>' +
              '<option value="error_conflict" ' + (state.ui.viewState === 'error_conflict' ? 'selected' : '') + '>异常：并发冲突 409</option>' +
              '<option value="error_network" ' + (state.ui.viewState === 'error_network' ? 'selected' : '') + '>异常：网络失败</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="chip-check ' + (state.ui.aiEnabled ? 'checked' : '') + '">' +
              '<input type="checkbox" id="ctrl-ai-toggle" ' + (state.ui.aiEnabled ? 'checked' : '') + ' data-action="toggle-ai" />' +
              '<span>' + (state.ui.aiEnabled ? 'AI 赋能插件：已开启（关闭可验证无 AI 模式）' : '无 AI 纯传统模式（零 AI 依赖完整运行）') + '</span>' +
            '</label>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="reset-blank-dataset">重置为空状态</button><button class="btn" data-action="load-demo-dataset">加载演示数据</button><button class="btn btn-primary" data-action="close-modal">完成</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}
function renderAddSourceModal(state) {
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" data-testid="modal-add-source">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">添加收资表生成素材</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="form-grid">' +
          '<div class="form-item full">' +
            '<label class="form-label required">素材文件名称</label>' +
            '<input class="input" id="src-file-name" value="2026_Q3新投产常州基地环评与能耗台账.pdf" />' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label required">素材类别</label>' +
            '<select class="select" id="src-file-type">' +
              '<option value="部门访谈纪要">部门访谈纪要</option>' +
              '<option value="上年ESG报告">上年ESG报告</option>' +
              '<option value="合规差距清单">合规差距清单</option>' +
              '<option value="组织边界名单">组织边界名单</option>' +
              '<option value="管理制度与台账">管理制度与台账</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label">页数 / 摘要说明</label>' +
            '<input class="input" id="src-file-pages" value="12页" />' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="confirm-add-source">添加并参与融合</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderIndicatorEditDrawer(state, dpCode) {
  const dp = getEffectiveDp(state, dpCode);
  const planItems = state.dispatchPlans?.[dpCode] || [];
  const leafItems = getLeafEntries(state.entries).filter(e => e.dpCode === dpCode);
  const currentRule = getEffectiveAggRule(state, dpCode);
  const defaultDim = dp.esgDimension ?? (dp.pillar === 'S' ? 2 : dp.pillar === 'G' ? 3 : 1);
  const defaultNature = dp.indicatorNature ?? (dp.sheetType === 'QUAL' ? 2 : 1);
  const defaultType = dp.indicatorType ?? (dp.sheetType === 'QUAL' ? 3 : 2);
  const defaultUnitType = dp.unitType ?? (dp.stdUnit === '%' ? 3 : 1);
  const defaultFillWay = dp.fillWay ?? (dp.formula ? 1 : 0);
  const defaultYearSum = dp.yearSummary ?? (defaultUnitType === 3 ? 2 : (currentRule === 'LATEST' ? 1 : 0));
  const defaultSubSum = dp.subCompanySummary ?? (defaultUnitType === 3 ? 1 : 0);
  const draft = state.ui.modal?.draft || {
    businessCode: dp.businessCode || dpCode,
    name: dp.name,
    showName: dp.showName || '',
    esgDimension: defaultDim,
    topicId: dp.level2Id || dp.topicId || 'E1',
    level3: dp.level3 || dp.subGroup || '',
    level4: dp.level4 || '',
    indicatorNature: defaultNature,
    indicatorCategory: dp.indicatorCategory || dp.metricType || '',
    disclosureRequirement: dp.disclosureRequirement || '',
    industryCode: dp.industryCode || (dp.industryCodes?.[0] && dp.industryCodes[0] !== 'GENERAL' ? dp.industryCodes[0] : 'ALL'),
    orderNum: dp.orderNum ?? dp.seq ?? 100,
    disclose: dp.disclose !== false,
    standardCodes: [...(dp.standardCodes || []), ...(dp.ratingCodes || [])],
    clauses: dp.clauses || [],
    indicatorType: defaultType,
    unitType: defaultUnitType,
    stdUnit: dp.stdUnit || '',
    fillWay: defaultFillWay,
    yearSummary: defaultYearSum,
    subCompanySummary: defaultSubSum,
    formula: dp.formula || '',
    aggRule: currentRule,
    allowEnterpriseOverride: dp.allowEnterpriseOverride !== false,
    plainGuidance: dp.plainGuidance || '',
    descriptionEn: dp.descriptionEn || '',
    requiredEvidences: dp.requiredEvidences || []
  };
  const deptsPreview = [...new Set([...planItems.map(i => i.deptName), ...leafItems.map(i => i.deptName)])];

  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer wide" data-testid="drawer-indicator-edit">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">指标详情：' + esc(dp.name) + '（' + esc(dpCode) + '）</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        buildBossIndicatorFormBody(draft, { isEdit: true, idPrefix: 'boss-ind' }) +
        '<div class="panel-card">' +
          '<div class="panel-head">' +
            '<strong>关联下发概况</strong>' +
            '<button class="btn-link" data-action="jump-dispatch-from-indicator" data-dp="' + esc(dpCode) + '">前往「任务下发」配置 →</button>' +
          '</div>' +
          '<div class="panel-body">' +
            '<div class="inline-gap">' +
              '<span class="cloud-tag">分派计划：' + planItems.length + ' 行</span>' +
              '<span class="cloud-tag">已下发填报：' + leafItems.length + ' 行</span>' +
              deptsPreview.map(d => '<span class="cloud-tag org">' + esc(d) + '</span>').join('') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        (state.indicatorOverrides?.[dpCode] ? '<button class="btn" data-action="reset-indicator-edit" data-dp="' + esc(dpCode) + '">恢复字典默认</button>' : '') +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="save-indicator-edit" data-dp="' + esc(dpCode) + '">保存修改</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderCatalogIndicatorDetailDrawer(state, dpCode) {
  const dp = getMasterDp(dpCode);
  if (!dp) return '';
  const dimCode = dp.esgDimension ?? (dp.pillar === 'S' ? 2 : dp.pillar === 'G' ? 3 : 1);
  const dimLabel = (BOSS_INDICATOR_ENUMS.esgDimensions.find(x => x.value === dimCode) || {}).label || dp.level1 || '—';
  const natureCode = dp.indicatorNature ?? (dp.sheetType === 'QUAL' ? 2 : 1);
  const natureLabel = (BOSS_INDICATOR_ENUMS.indicatorNatures.find(x => x.value === natureCode) || {}).label || (dp.sheetType === 'QUAL' ? '定性' : '定量');
  const categoryLabel = dp.indicatorCategory || dp.metricType || '—';
  const typeCode = dp.indicatorType ?? (dp.sheetType === 'QUAL' ? 3 : 2);
  const typeLabel = (BOSS_INDICATOR_ENUMS.indicatorTypes.find(x => x.value === typeCode) || {}).label || (dp.sheetType === 'QUAL' ? '文本型' : '数值型');
  const isNumber = Number(typeCode) === 2;
  const unitTypeCode = dp.unitType ?? (dp.stdUnit === '%' ? 3 : 1);
  const unitTypeLabel = (BOSS_INDICATOR_ENUMS.unitTypes.find(x => x.value === unitTypeCode) || {}).label || '—';
  const fillWayCode = dp.fillWay ?? (dp.formula ? 1 : 0);
  const fillWayLabel = (BOSS_INDICATOR_ENUMS.fillWays.find(x => x.value === fillWayCode) || {}).label || '手动填报';
  const yearSumCode = dp.yearSummary ?? (unitTypeCode === 3 ? 2 : (dp.aggRule === 'LATEST' ? 1 : 0));
  const yearSumLabel = (BOSS_INDICATOR_ENUMS.yearSummaries.find(x => x.value === yearSumCode) || {}).label || '—';
  const subSumCode = dp.subCompanySummary ?? (unitTypeCode === 3 ? 1 : 0);
  const subSumLabel = (BOSS_INDICATOR_ENUMS.subCompanySummaries.find(x => x.value === subSumCode) || {}).label || '—';
  const aggRuleOpts = AGG_RULE_OPTIONS[dp.sheetType === 'QUAL' ? 'QUAL' : 'QUANT'] || AGG_RULE_OPTIONS.QUANT;
  const aggRuleLabel = (aggRuleOpts.find(x => x.value === dp.aggRule) || {}).label || dp.aggRule || '—';
  const indNameMap = Object.fromEntries(INDUSTRY_CATALOG.map(i => [i.code, i.name]));
  const indCode = dp.industryCode || (dp.industryCodes?.[0] && dp.industryCodes[0] !== 'GENERAL' ? dp.industryCodes[0] : 'ALL');
  const indLabel = indCode === 'ALL' ? 'ALL 全行业通用' : (indNameMap[indCode] || indCode);
  const frameNameMap = Object.fromEntries(FRAMEWORKS.map(f => [f.code, f.name]));
  const frameCodes = [...new Set([...(dp.standardCodes || []), ...(dp.ratingCodes || [])])];
  const frameHtml = frameCodes.length > 0
    ? '<div class="inline-gap" style="flex-wrap:wrap;gap:6px;">' + frameCodes.map(c => '<span class="cloud-tag">' + esc(frameNameMap[c] || c) + '</span>').join('') + '</div>'
    : '<span class="col-label">—</span>';
  const clausesHtml = (dp.clauses || []).length > 0
    ? '<div class="inline-gap" style="flex-wrap:wrap;gap:6px;">' + dp.clauses.map(c => '<span class="cloud-tag">' + esc(c) + '</span>').join('') + '</div>'
    : '<span class="col-label">—</span>';
  const evidenceHtml = (dp.requiredEvidences || []).length > 0
    ? dp.requiredEvidences.map(e => '<div>• ' + esc(e) + '</div>').join('')
    : '<span class="col-label">—</span>';

  const roItem = (label, valHtml, full = false) =>
    '<div class="form-item' + (full ? ' full' : '') + '">' +
      '<label class="form-label">' + label + '</label>' +
      '<div class="ro-field-val">' + valHtml + '</div>' +
    '</div>';

  const existingCodes = new Set([...(state.companyIndicators || []), ...(state.entries || []).map(e => e.dpCode)]);
  const alreadyAdded = existingCodes.has(dp.dpCode);
  const isPicked = (state.ui.addPickerSelected || []).includes(dp.dpCode);

  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer wide" data-testid="drawer-catalog-indicator-detail">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">指标详情：' + esc(dp.name) + '（' + esc(dp.dpCode) + '）</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="panel-card">' +
          '<div class="panel-head"><strong>标准属性与分类挂载</strong></div>' +
          '<div class="panel-body">' +
            '<div class="form-grid">' +
              roItem('指标编码', '<span class="code-mono">' + esc(dp.businessCode || dp.dpCode) + '</span>') +
              roItem('ESG 维度', esc(dimLabel)) +
              roItem('指标名称', '<strong>' + esc(dp.name) + '</strong>', true) +
              roItem('指标英文名称', esc(dp.showName || '—'), true) +
              roItem('所属议题（二级）', esc(dp.level2 || dp.topicName || '—')) +
              roItem('所属三级分类', esc(dp.level3 || dp.subGroup || '—')) +
              roItem('所属四级指标组', esc(dp.level4 || '—'), true) +
              roItem('指标性质', '<span class="nature-pill">' + esc(natureLabel) + '</span>') +
              (dp.sheetType === 'QUANT' ? roItem('计量单位', '<span class="code-mono">' + esc(dp.stdUnit || '—') + '</span>') : '') +
              roItem('指标类型', '<span class="cloud-tag">' + esc(categoryLabel) + '</span>') +
              roItem('披露要求', esc(dp.disclosureRequirement || '—')) +
              roItem('适用行业', esc(indLabel)) +
              roItem('展示排序', '<span class="code-mono">' + esc(dp.orderNum ?? dp.seq ?? '—') + '</span>') +
              roItem('参考框架与标准', frameHtml, true) +
              roItem('对应条款编号', clausesHtml, true) +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="panel-card">' +
          '<div class="panel-head"><strong>释义说明与填报要求</strong></div>' +
          '<div class="panel-body">' +
            '<div class="form-grid">' +
              roItem('披露内容与释义说明', '<div style="white-space:pre-wrap;line-height:1.6;">' + esc(dp.plainGuidance || '—') + '</div>', true) +
              roItem('英文释义说明', '<div style="white-space:pre-wrap;line-height:1.6;">' + esc(dp.descriptionEn || '—') + '</div>', true) +
              roItem('填报要求与必备底稿', evidenceHtml, true) +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        (alreadyAdded
          ? '<span class="pill-status pill-neutral" style="margin-right:auto;">已在当前指标体系中</span>'
          : '<button class="btn ' + (isPicked ? '' : 'btn-primary') + '" style="margin-right:auto;" data-action="catalog-detail-toggle-pick" data-dp="' + esc(dp.dpCode) + '">' + (isPicked ? '移出暂选清单' : '加入暂选清单') + '</button>') +
        '<button class="btn" data-action="close-modal">关闭</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

// ==================== 阶段三 AI 收资表生产级弹窗与抽屉 ====================

function renderSheetRowEditDrawer(state, rowId) {
  const row = (state.sheetGen?.rows || []).find(r => r.id === rowId);
  if (!row) return '';
  const selectedOrgIds = new Set((row.orgScope || []).map(o => o.id));
  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer wide" data-testid="drawer-sheet-row-edit">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">编辑收资项 · ' + esc(row.dpCode) + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        (row.aiDiff
          ? '<div class="sg-diff-box" style="margin-bottom:14px;">' +
              '<div class="sg-diff-old"><strong>标准：</strong>' + esc(row.aiDiff.before) + '</div>' +
              '<div class="sg-diff-new"><strong>融合：</strong>' + esc(row.guidance) + '</div>' +
            '</div>'
          : '') +
        '<div class="form-grid">' +
          '<div class="form-item">' +
            '<label class="form-label required">归口部门</label>' +
            '<select class="select" id="sre-dept">' +
              state.batch.departments.map(d => '<option value="' + esc(d.id) + '" ' + (d.id === row.deptId ? 'selected' : '') + '>' + esc(d.name) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label">标记</label>' +
            '<select class="select" id="sre-priority">' +
              '<option value="NORMAL" ' + (row.priority !== 'HIGHLIGHT' ? 'selected' : '') + '>常规</option>' +
              '<option value="HIGHLIGHT" ' + (row.priority === 'HIGHLIGHT' ? 'selected' : '') + '>年度亮点</option>' +
            '</select>' +
          '</div>' +
          (row.sheetType === 'QUANT'
            ? '<div class="form-item"><label class="form-label">标准单位</label><input class="input" id="sre-unit" value="' + esc(row.stdUnit || '') + '" /></div>' +
              '<div class="form-item"><label class="form-label">允许单位</label><input class="input" id="sre-allowed-units" value="' + esc((row.allowedUnits || []).join(',')) + '" placeholder="万kWh,MWh,kWh" /></div>' +
              '<div class="form-item"><label class="form-label">2024 参考值</label><input class="input" id="sre-h2024" value="' + esc(row.history2024 || '') + '" /></div>' +
              '<div class="form-item"><label class="form-label">2025 参考值</label><input class="input" id="sre-h2025" value="' + esc(row.history2025 || '') + '" /></div>'
            : '<div class="form-item full"><label class="sg-rule-toggle"><input type="checkbox" id="sre-na" ' + (row.naPrejudgment ? 'checked' : '') + ' /><span>预判不适用（A 股第七条确认）</span></label></div>') +
          '<div class="form-item full">' +
            '<label class="form-label">填报边界</label>' +
            '<div class="chip-group" id="sre-orgs">' +
              state.batch.orgs.map(o => '<label class="chip-check ' + (selectedOrgIds.has(o.id) ? 'checked' : '') + '"><input type="checkbox" value="' + esc(o.id) + '" ' + (selectedOrgIds.has(o.id) ? 'checked' : '') + ' /><span>' + esc(o.name) + '</span></label>').join('') +
            '</div>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label required">口径与填报提示</label>' +
            '<textarea class="textarea" id="sre-guidance" style="min-height:100px;">' + esc(row.guidance || '') + '</textarea>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">必交底稿</label>' +
            '<textarea class="textarea" id="sre-evidences" style="min-height:60px;">' + esc((row.requiredEvidences || []).join('；')) + '</textarea>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">来源追踪</label>' +
            '<input class="input" id="sre-refs" value="' + esc(row.sourceRefs || '') + '" />' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="save-sheet-row-edit" data-row="' + esc(row.id) + '">保存</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSheetRowAddModal(state, sheetKey) {
  const ds = (state.sheetGen?.deptSheets || []).find(s => s.sheetKey === sheetKey) || state.sheetGen?.deptSheets?.[0];
  const defaultSheetType = state.ui.modal?.sheetType || state.ui.sheetGenPreviewTab || 'QUANT';
  const isQuant = defaultSheetType === 'QUANT';
  const selectedOrgIds = new Set(state.sheetGen?.config?.selectedOrgIds || (state.batch?.orgs || []).map(o => o.id));
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal wide" data-testid="modal-sheet-row-add">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">新增收资项 · ' + esc(ds?.deptName || '') + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:14px;">' +
        '<div class="form-grid">' +
            '<div class="form-item"><label class="form-label required">指标编码</label><input class="input code-mono" id="sra-code" value="IND-EXT-' + String(Math.floor(10 + Math.random() * 89)) + '" /></div>' +
            '<div class="form-item"><label class="form-label required">收资表类型</label><select class="select" id="sra-sheet" data-action="sra-change-sheet"><option value="QUANT" ' + (isQuant ? 'selected' : '') + '>定量表</option><option value="QUAL" ' + (!isQuant ? 'selected' : '') + '>定性表</option></select></div>' +
            '<div class="form-item full"><label class="form-label required">' + (isQuant ? '指标名称' : '定性收资项名称') + '</label><input class="input" id="sra-name" placeholder="例如：出口欧盟 CBAM 碳关税测算覆盖产品数" /></div>' +
            '<div class="form-item full"><label class="form-label required">' + (isQuant ? '口径与填报提示' : '采集要点与填报引导') + '</label><textarea class="textarea" id="sra-guidance" rows="3" placeholder="说明统计口径、范围与填写要点"></textarea></div>' +
            (isQuant ? (
              '<div class="form-item"><label class="form-label">标准单位</label><input class="input" id="sra-unit" placeholder="如 MWh / 吨 / 万元" /></div>' +
              '<div class="form-item"><label class="form-label">允许单位（逗号分隔）</label><input class="input" id="sra-allowed-units" placeholder="如 MWh,kWh,万kWh" /></div>' +
              '<div class="form-item full"><label class="form-label">填报边界</label>' +
                '<div class="chip-group" id="sra-orgs">' +
                  (state.batch?.orgs || []).map(o => '<label class="chip-check ' + (selectedOrgIds.has(o.id) ? 'checked' : '') + '"><input type="checkbox" value="' + esc(o.id) + '" ' + (selectedOrgIds.has(o.id) ? 'checked' : '') + ' /><span>' + esc(o.name) + '</span></label>').join('') +
                '</div>' +
              '</div>' +
              '<div class="form-item"><label class="form-label">2024 历史参考</label><input class="input" id="sra-h2024" placeholder="选填，如 1,240" /></div>' +
              '<div class="form-item"><label class="form-label">2025 历史参考</label><input class="input" id="sra-h2025" placeholder="选填，如 1,310" /></div>'
            ) : '') +
            '<div class="form-item full"><label class="form-label">' + (isQuant ? '必交底稿（分号分隔）' : '必交材料（分号分隔）') + '</label><input class="input" id="sra-ev" placeholder="例如：年度电费结算单；能源管理台账" /></div>' +
            '<div class="form-item"><label class="form-label">标记</label><select class="select" id="sra-prio"><option value="NORMAL">常规</option><option value="HIGHLIGHT">年度亮点</option></select></div>' +
            '<div class="form-item"><label class="form-label">来源</label><input class="input" id="sra-refs" value="项目专项增补" placeholder="如：A股 第24条 / 访谈专项增补" /></div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="confirm-sheet-row-add-custom" data-sheet-key="' + esc(ds?.sheetKey || '') + '">确定新增</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSgDeptModal(state, mode, sheetKey) {
  const sg = ensureSheetGenInitialized(state);
  const isEdit = mode === 'edit';
  const ds = isEdit ? (sg.deptSheets || []).find(s => s.sheetKey === sheetKey) : null;
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" style="width:460px;" data-testid="modal-sg-dept">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">' + (isEdit ? '编辑部门' : '新增部门') + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="form-grid">' +
          '<div class="form-item full">' +
            '<label class="form-label required">部门名称</label>' +
            '<input class="input" id="sg-dept-name" value="' + esc(isEdit ? (ds?.deptName || '') : '') + '" placeholder="例如：研发与产品创新部" />' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">负责人</label>' +
            '<input class="input" id="sg-dept-owner" value="' + esc(isEdit ? (ds?.owner || '') : '') + '" placeholder="例如：陈研发" />' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="confirm-save-sg-dept" data-mode="' + esc(mode) + '" data-sheet-key="' + esc(sheetKey || '') + '" data-testid="btn-confirm-save-sg-dept">确定</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSgDeptDeleteModal(state, sheetKey) {
  const sg = ensureSheetGenInitialized(state);
  const ds = (sg.deptSheets || []).find(s => s.sheetKey === sheetKey);
  if (!ds) return '';
  const rowCnt = (sg.rows || []).filter(r => r.sheetKey === sheetKey).length;
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" style="width:420px;" data-testid="modal-sg-dept-delete">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">删除部门</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div style="font-size:13.5px;line-height:1.65;">确认删除部门「<strong>' + esc(ds.deptName) + '</strong>」吗？该部门下共 <strong>' + rowCnt + '</strong> 条收资项将一并移除。</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-danger" data-action="confirm-delete-sg-dept" data-sheet-key="' + esc(sheetKey) + '" data-testid="btn-confirm-delete-sg-dept">确认删除</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSheetInsightAddModal(state) {
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal wide" data-testid="modal-add-insight">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">新增访谈洞察</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="form-grid">' +
          '<div class="form-item">' +
            '<label class="form-label required">类别</label>' +
            '<select class="select" id="ins-cat">' +
              '<option value="HIGHLIGHT_ADD">亮点增补</option>' +
              '<option value="FACT_VERIFY">口头核实</option>' +
              '<option value="TODO_MERGE">访谈待补项</option>' +
              '<option value="NA_PREJUDGE">预判不适用</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label required">归口部门</label>' +
            '<select class="select" id="ins-dept">' +
              state.batch.departments.map(d => '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label required">指标编码</label>' +
            '<input class="input" id="ins-dp" value="IND-E-EXT03" />' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label required">页签</label>' +
            '<select class="select" id="ins-sheet"><option value="QUAL">定性表</option><option value="QUANT">定量表</option></select>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label required">摘要 / 名称</label>' +
            '<input class="input" id="ins-title" value="出口欧盟 CBAM 碳关税测算与供应链碳数据摸底进展" />' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label required">填报引导</label>' +
            '<textarea class="textarea" id="ins-guidance">【访谈重点增补】高管访谈提及2026年对欧出口面临CBAM过渡期报送压力，请补充已完成碳核算的出口产品型号、测算口径及供应商碳数据回收比例。</textarea>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label">必交底稿</label>' +
            '<input class="input" id="ins-ev" value="《2026年CBAM过渡期排放测算台账》及客户报送回执" />' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label">来源编号</label>' +
            '<input class="input" id="ins-ref" value="MIN-EXEC-02 / TODO-EHS-06" />' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">附传纪要文件</label>' +
            '<input type="file" class="input" id="ins-file" accept=".docx,.pdf,.xlsx,.txt,.md" style="padding:6px;" />' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="confirm-add-insight">确定</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSheetQaDrawer(state) {
  const msgs = state.ui.sheetQaMessages || [];
  const aiOn = state.ui.aiEnabled && state.ui.viewState !== 'error_ai';
  const quickQuestions = [
    '办公区与生产车间共用电表如何分摊？',
    '自发自用屋顶光伏是否计入外购电力？',
    '常州车间5月投产怎么填全年数据？',
    '外包与劳务派遣人员是否计入在职员工？',
    '危废联单是千克怎么填报？',
    '如何填写 A 股第七条不适用说明？'
  ];
  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer" data-testid="drawer-sheet-qa">' +
      '<div class="dialog-head">' +
        '<div class="inline-gap"><div class="dialog-title">口径问答助手</div>' + (!aiOn ? '<span class="pill-status pill-neutral">静态FAQ</span>' : '') + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:12px;">' +
        '<div class="chip-group">' +
          quickQuestions.map(q => '<button class="btn btn-sm" style="height:28px;font-size:12px;" data-action="ask-sheet-qa-quick" data-q="' + esc(q) + '">' + esc(q) + '</button>').join('') +
        '</div>' +
        '<div class="sg-qa-stream" data-testid="sheet-qa-stream">' +
          msgs.map(m => '<div class="sg-qa-msg ' + (m.role === 'user' ? 'user' : 'bot') + '"><div class="sg-qa-bubble">' + esc(m.text).replace(/\n/g, '<br/>') + '</div></div>').join('') +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot" style="justify-content:space-between;gap:8px;">' +
        '<input class="input" id="sheet-qa-input" style="flex:1;" placeholder="输入指标编码或口径问题..." />' +
        '<button class="btn btn-primary" data-action="send-sheet-qa">发送</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSheetVersionsDrawer(state) {
  const hist = state.sheetGen?.versionHistory || [];
  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer" data-testid="drawer-sheet-versions">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">版本历史</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:10px;">' +
        (hist.length === 0
          ? '<div class="empty-panel"><div class="empty-title">暂无记录</div></div>'
          : hist.map((v, idx) => '<div class="panel-card">' +
              '<div class="panel-head">' +
                '<div class="inline-gap"><strong>' + esc(v.version) + '</strong>' + (idx === 0 ? '<span class="pill-status pill-success">当前</span>' : '') + '</div>' +
                '<span class="col-label">' + esc(v.generatedAt) + '</span>' +
              '</div>' +
              '<div class="panel-body stack" style="gap:4px;font-size:12.5px;">' +
                '<div>' + v.stats.sheetCount + ' 份 · ' + v.stats.totalRows + ' 项（定量 ' + v.stats.quantCount + ' / 定性 ' + v.stats.qualCount + ' · AI 融合 ' + v.stats.aiFusedCount + '）</div>' +
                '<div>变更：<span style="color:#059669;">+' + v.diff.addedCount + '</span> / <span style="color:#b91c1c;">-' + v.diff.removedCount + '</span></div>' +
              '</div>' +
            '</div>').join('')) +
      '</div>' +
      '<div class="dialog-foot"><button class="btn" data-action="close-modal">关闭</button></div>' +
    '</div>' +
  '</div>';
}

export function previewAiGenIndicatorCodes(draft) {
  const stds = draft.standards || [];
  const rats = draft.ratings || [];
  const allPicked = [...stds, ...rats];
  const topics = draft.topics || [];
  const industry = draft.industry || 'ALL';
  const mode = draft.mode || 'CORE';
  if (allPicked.length === 0) return [];
  const coreSet = new Set(CORE_ESSENTIAL_CODES);
  return MASTER_DATAPOINTS.filter(d => {
    if (!allPicked.some(c => dpMatchesFrameworkCode(d, c))) return false;
    if (!dpMatchesIndustryCode(d, industry)) return false;
    if (topics.length > 0 && !topics.includes(d.level2Id || d.topicId)) return false;
    if (mode === 'CORE') return coreSet.has(d.dpCode);
    return true;
  }).map(d => d.dpCode);
}

function renderAiGenIndicatorsModal(state) {
  const modal = state.ui.modal || {};
  const draft = modal.draft || { researchProjectId: '', materialityAnalysisId: '', standards: [], ratings: [], industry: 'ALL', topics: [], mode: 'CORE' };
  const matchedCodes = previewAiGenIndicatorCodes(draft);
  const matchedDps = matchedCodes.map(c => MASTER_DATAPOINTS.find(d => d.dpCode === c)).filter(Boolean);
  const qCnt = matchedDps.filter(d => d.sheetType === 'QUANT').length;
  const qlCnt = matchedDps.length - qCnt;
  const hasMat = !!draft.materialityAnalysisId || (draft.topics || []).length > 0;

  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal wide" style="width:760px;" data-testid="modal-ai-gen-indicators">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">AI 生成 ESG 指标体系</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:14px;">' +
        '<div class="form-grid">' +
          '<div class="form-item">' +
            '<label class="form-label">关联调研访谈（选填）</label>' +
            '<select class="select" data-action="aigen-set-research" data-testid="select-aigen-research">' +
              '<option value="">不关联（手动选择下方标准与行业）</option>' +
              UPSTREAM_RESEARCH_PROJECTS.map(p => '<option value="' + esc(p.id) + '" ' + (draft.researchProjectId === p.id ? 'selected' : '') + '>' + esc(p.name) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label">关联重要性议题分析（选填）</label>' +
            '<select class="select" data-action="aigen-set-materiality" data-testid="select-aigen-materiality">' +
              '<option value="">不关联（不按议题裁剪）</option>' +
              UPSTREAM_MATERIALITY_ANALYSES.map(m => '<option value="' + esc(m.id) + '" ' + (draft.materialityAnalysisId === m.id ? 'selected' : '') + '>' + esc(m.name) + '</option>').join('') +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div class="stack" style="gap:12px;">' +
          FRAMEWORK_GROUPS.map(grp => {
            const isRating = grp.key === 'rating';
            const selectedArr = isRating ? (draft.ratings || []) : (draft.standards || []);
            const actionName = isRating ? 'aigen-toggle-rat' : 'aigen-toggle-std';
            return '<div class="stack" style="gap:6px;">' +
              '<div class="sg-sublabel" style="border-left:3px solid var(--brand);padding-left:7px;color:var(--text-primary);">' + esc(grp.title) + '</div>' +
              '<div class="chip-group" style="gap:8px;">' +
                grp.items.map(it => {
                  const checked = selectedArr.includes(it.code);
                  return '<label class="chip-check ' + (checked ? 'checked' : '') + '" style="padding:6px 11px;font-size:12.5px;">' +
                    '<input type="checkbox" ' + (checked ? 'checked' : '') + ' data-action="' + actionName + '" data-code="' + esc(it.code) + '" />' +
                    '<span>' + esc(it.name) + '</span>' +
                  '</label>';
                }).join('') +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-item">' +
            '<label class="form-label">适用行业（SASB 11 大行业）</label>' +
            '<select class="select" data-action="aigen-set-industry">' +
              '<option value="ALL" ' + (!draft.industry || draft.industry === 'ALL' || draft.industry === 'GENERAL' ? 'selected' : '') + '>全行业通用</option>' +
              INDUSTRY_CATALOG.map(ind => '<option value="' + esc(ind.code) + '" ' + (draft.industry === ind.code ? 'selected' : '') + '>' + esc(ind.name) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label">指标生成范围</label>' +
            '<select class="select" data-action="aigen-set-mode">' +
              '<option value="CORE" ' + (draft.mode === 'CORE' ? 'selected' : '') + '>核心必披 + 重点指标（推荐）</option>' +
              '<option value="FULL" ' + (draft.mode === 'FULL' ? 'selected' : '') + '>所选体系全量命中指标</option>' +
            '</select>' +
          '</div>' +
          (hasMat
            ? '<div class="form-item full">' +
                '<label class="form-label">阶段二实质性议题</label>' +
                '<div class="chip-group">' +
                  MATERIALITY_TOPIC_META.map(t => {
                    const checked = (draft.topics || []).includes(t.id);
                    return '<label class="chip-check ' + (checked ? 'checked' : '') + '" style="padding:4px 9px;font-size:12px;">' +
                      '<input type="checkbox" ' + (checked ? 'checked' : '') + ' data-action="aigen-toggle-topic" data-topic="' + esc(t.id) + '" />' +
                      '<span>' + esc(t.name.replace(/（.*）/, '')) + '</span>' +
                    '</label>';
                  }).join('') +
                '</div>' +
              '</div>'
            : '') +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot" style="justify-content:space-between;">' +
        '<span class="col-label" data-testid="ai-gen-preview-count">' +
          (matchedCodes.length > 0
            ? '预计生成 <strong style="color:var(--brand);font-size:14px;">' + matchedCodes.length + '</strong> 项指标（定量 ' + qCnt + ' / 定性 ' + qlCnt + '）'
            : '请至少选择 1 项合规、准则或评级体系') +
        '</span>' +
        '<div class="inline-gap">' +
          '<button class="btn" data-action="close-modal">取消</button>' +
          '<button class="btn btn-primary" data-action="confirm-ai-gen-indicators" data-testid="btn-confirm-ai-gen-indicators" ' + (matchedCodes.length === 0 ? 'disabled' : '') + '>确认生成指标体系</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSystemModal(state, mode = 'add') {
  const isEdit = mode === 'edit';
  const activeSys = (state.indicatorSystems || []).find(s => s.id === state.activeSystemId);
  const periodVal = isEdit && activeSys ? activeSys.period : (state.batch?.reportYear || '2026');
  const nameVal = isEdit && activeSys ? activeSys.name : '';
  const researchId = isEdit && activeSys ? (activeSys.researchProjectId || '') : '';
  const materialityId = isEdit && activeSys ? (activeSys.materialityAnalysisId || '') : '';

  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" data-testid="modal-indicator-system">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">' + (isEdit ? '编辑指标体系' : '新增指标体系') + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="form-grid">' +
          '<div class="form-item">' +
            '<label class="form-label required">披露周期</label>' +
            '<select class="select" id="sys-period">' +
              ['2027', '2026', '2025', '2024'].map(y => '<option value="' + y + '" ' + (String(periodVal) === y ? 'selected' : '') + '>' + y + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label required">指标体系名称</label>' +
            '<input class="input" id="sys-name" value="' + esc(nameVal) + '" placeholder="例如：欧盟 CSRD 专项指标体系" />' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">关联调研访谈</label>' +
            '<select class="select" id="sys-research-id">' +
              '<option value="">不关联</option>' +
              UPSTREAM_RESEARCH_PROJECTS.map(p => '<option value="' + esc(p.id) + '" ' + (researchId === p.id ? 'selected' : '') + '>' + esc(p.name) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">关联重要性议题分析</label>' +
            '<select class="select" id="sys-materiality-id">' +
              '<option value="">不关联</option>' +
              UPSTREAM_MATERIALITY_ANALYSES.map(m => '<option value="' + esc(m.id) + '" ' + (materialityId === m.id ? 'selected' : '') + '>' + esc(m.name) + '</option>').join('') +
            '</select>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="confirm-save-system" data-mode="' + esc(mode) + '" data-testid="btn-confirm-save-system">' + (isEdit ? '保存' : '确定新增') + '</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSystemDeleteModal(state) {
  const activeSys = (state.indicatorSystems || []).find(s => s.id === state.activeSystemId);
  if (!activeSys) return '';
  const indCnt = (state.companyIndicators || []).length;
  const pkgCnt = (state.packages || []).length;
  const linkedPlanCnt = (state.sheetPlans || []).filter(p => p.systemId === activeSys.id).length;
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" style="width:450px;" data-testid="modal-delete-system">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">确认删除指标体系</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:10px;">' +
        '<div style="font-size:13.5px;line-height:1.6;">确认删除指标体系 <strong>' + esc(activeSys.period + ' - ' + activeSys.name) + '</strong>？</div>' +
        '<div class="col-label">该体系下含 ' + indCnt + ' 项指标、' + pkgCnt + ' 个填报任务包' + (linkedPlanCnt > 0 ? '，以及 ' + linkedPlanCnt + ' 份关联的 AI 收资表将一并清理' : '') + '，删除后不可恢复。</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-danger" data-action="confirm-delete-system" data-testid="btn-confirm-delete-system">确认删除</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSheetPlanModal(state, mode = 'add') {
  const isEdit = mode === 'edit';
  const activePlan = (state.sheetPlans || []).find(p => p.id === state.activeSheetPlanId);
  const yearVal = isEdit && activePlan ? activePlan.year : (state.batch?.reportYear || '2026');
  const nameVal = isEdit && activePlan ? activePlan.name : '';
  const systems = state.indicatorSystems || [];
  const defaultSysId = isEdit && activePlan
    ? (activePlan.systemId || systems[0]?.id || '')
    : (state.activeSystemId || systems[0]?.id || '');
  const selectedSys = systems.find(s => s.id === defaultSysId);
  const defaultResearchId = isEdit && activePlan
    ? (activePlan.researchProjectId ?? selectedSys?.researchProjectId ?? '')
    : (selectedSys?.researchProjectId || '');

  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" data-testid="modal-sheet-plan">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">' + (isEdit ? '编辑收资表' : '新增收资表') + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div class="form-grid">' +
          '<div class="form-item">' +
            '<label class="form-label required">适用年度</label>' +
            '<select class="select" id="sp-year">' +
              ['2027', '2026', '2025', '2024'].map(y => '<option value="' + y + '" ' + (String(yearVal) === y ? 'selected' : '') + '>' + y + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label required">收资表名称</label>' +
            '<input class="input" id="sp-name" value="' + esc(nameVal) + '" placeholder="例如：2027 年度正式收资表" />' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label required">关联指标体系</label>' +
            '<select class="select" id="sp-system-id" data-action="sp-system-change">' +
              systems.map(s => {
                const cnt = s.id === state.activeSystemId
                  ? (state.companyIndicators || []).length
                  : (s.data?.companyIndicators || []).length;
                return '<option value="' + esc(s.id) + '" data-research="' + esc(s.researchProjectId || '') + '" ' + (s.id === defaultSysId ? 'selected' : '') + '>' + esc(s.period + ' - ' + s.name + '（' + cnt + ' 项指标）') + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="form-label">关联调研访谈（选填，默认继承所选指标体系）</label>' +
            '<select class="select" id="sp-research-id">' +
              '<option value="">不关联（仅按标准指标生成，或后续手动上传纪要）</option>' +
              UPSTREAM_RESEARCH_PROJECTS.map(p => '<option value="' + esc(p.id) + '" ' + (defaultResearchId === p.id ? 'selected' : '') + '>' + esc(p.name) + '（' + esc(p.summary) + '）</option>').join('') +
            '</select>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-primary" data-action="confirm-save-sheet-plan" data-mode="' + esc(mode) + '" data-testid="btn-confirm-save-sheet-plan">' + (isEdit ? '保存' : '确定新增') + '</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSheetPlanDeleteModal(state) {
  const activePlan = (state.sheetPlans || []).find(p => p.id === state.activeSheetPlanId);
  if (!activePlan) return '';
  const dsCnt = (state.sheetGen?.deptSheets || []).length;
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" style="width:440px;" data-testid="modal-delete-sheet-plan">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">确认删除收资表</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:10px;">' +
        '<div style="font-size:13.5px;line-height:1.6;">确认删除收资表 <strong>' + esc(activePlan.year + ' - ' + activePlan.name) + '</strong>？</div>' +
        '<div class="col-label">包含 ' + dsCnt + ' 份分部门收资表及历史版本记录，删除后不可恢复（不影响已同步至路径二的在线任务）。</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-danger" data-action="confirm-delete-sheet-plan" data-testid="btn-confirm-delete-sheet-plan">确认删除</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

// 半白盒 Step 1 的 4 个按需微调抽屉（默认收起，用户有需要才点开精细调整）
function renderSheetGenConfigDrawer(state, drawerType) {
  const sg = ensureSheetGenInitialized(state);
  const cfg = sg.config;
  const linked = getSheetGenLinkedSystemInfo(state);
  const aiAvailable = state.ui.aiEnabled && state.ui.viewState !== 'error_ai';

  let title = '调整配置';
  let bodyHtml = '';

  if (drawerType === 'scope') {
    title = '调整指标范围与议题象限';
    bodyHtml = '<div class="stack" style="gap:16px;">' +
      '<div class="stack" style="gap:6px;">' +
        '<div class="sg-sublabel">指标底盘范围</div>' +
        '<div class="segmented" style="height:32px;align-self:flex-start;">' +
          '<button class="segmented-item ' + (cfg.scopeMode === 'COMPANY_INDICATORS' ? 'active' : '') + '" style="height:26px;font-size:12px;" data-action="sg-set-scope" data-val="COMPANY_INDICATORS">企业指标体系(' + linked.activeCodes.length + ')</button>' +
          '<button class="segmented-item ' + (cfg.scopeMode === 'CORE_ESSENTIAL' ? 'active' : '') + '" style="height:26px;font-size:12px;" data-action="sg-set-scope" data-val="CORE_ESSENTIAL">扩展核心必披</button>' +
          '<button class="segmented-item ' + (cfg.scopeMode === 'FULL_CATALOG' ? 'active' : '') + '" style="height:26px;font-size:12px;" data-action="sg-set-scope" data-val="FULL_CATALOG">全量513</button>' +
        '</div>' +
      '</div>' +
      '<div class="stack" style="gap:6px;">' +
        '<div class="sg-sublabel">适用监管合规、披露准则与评级体系</div>' +
        '<div class="chip-group">' +
          FRAMEWORKS.map(f => {
            const checked = state.batch.selectedFrameworks.includes(f.code);
            return '<label class="chip-check ' + (checked ? 'checked' : '') + '" style="padding:4px 9px;font-size:12px;">' +
              '<input type="checkbox" ' + (checked ? 'checked' : '') + ' data-action="sg-toggle-framework" data-code="' + esc(f.code) + '" />' +
              '<span>' + esc(f.shortName || f.name) + '</span>' +
            '</label>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="stack" style="gap:6px;">' +
        '<div class="sg-sublabel">实质性议题与象限</div>' +
        '<div class="sg-topic-grid" style="max-height:none;">' +
          cfg.materialityTopics.map(t => '<div class="sg-topic-item ' + (t.enabled ? 'on' : '') + '">' +
            '<label class="inline-gap" style="gap:6px;cursor:pointer;min-width:0;flex:1;">' +
              '<input type="checkbox" ' + (t.enabled ? 'checked' : '') + ' data-action="sg-toggle-topic" data-topic="' + esc(t.id) + '" />' +
              '<span class="sg-topic-name">' + esc(t.name.replace(/（.*）/, '')) + '</span>' +
            '</label>' +
            '<select class="sg-mini-select" data-action="sg-topic-quadrant" data-topic="' + esc(t.id) + '">' +
              ['Q1', 'Q2', 'Q3', 'Q4'].map(q => '<option value="' + q + '" ' + (t.quadrant === q ? 'selected' : '') + '>' + q + '</option>').join('') +
            '</select>' +
          '</div>').join('') +
        '</div>' +
      '</div>' +
      '<label class="sg-rule-toggle">' +
        '<input type="checkbox" ' + (cfg.enableArticle7Route ? 'checked' : '') + ' data-action="sg-toggle-rule" data-key="enableArticle7Route" />' +
        '<span>Q4 法定议题自动生成第七条不适用项</span>' +
      '</label>' +
    '</div>';
  } else if (drawerType === 'interview') {
    title = '阶段一访谈洞察与纪要文件';
    const catLabelMap = {
      FACT_VERIFY: { text: '口头核实', cls: 'pill-info' },
      HIGHLIGHT_ADD: { text: '亮点增补', cls: 'pill-ai' },
      TODO_MERGE: { text: '访谈待补项', cls: 'pill-warn' },
      NA_PREJUDGE: { text: '预判不适用', cls: 'pill-neutral' }
    };
    bodyHtml = '<div class="stack" style="gap:14px;">' +
      '<div class="inline-gap" style="justify-content:space-between;">' +
        '<label class="sg-rule-toggle"><input type="checkbox" ' + (cfg.enableInterviewFusion && aiAvailable ? 'checked' : '') + ' ' + (!aiAvailable ? 'disabled' : '') + ' data-action="sg-toggle-rule" data-key="enableInterviewFusion" /><span>启用访谈信息 AI 定制融合</span></label>' +
        '<button class="btn btn-sm btn-primary" data-action="open-add-insight-modal">+ 新增洞察 / 上传纪要</button>' +
      '</div>' +
      '<div class="sg-insight-list" style="max-height:420px;" data-testid="sg-insight-list">' +
        cfg.interviewInsights.map(ins => {
          const cm = catLabelMap[ins.category] || { text: ins.category, cls: 'pill-neutral' };
          return '<div class="sg-insight-row ' + (ins.enabled && cfg.enableInterviewFusion && aiAvailable ? 'active' : '') + '">' +
            '<input type="checkbox" ' + (ins.enabled ? 'checked' : '') + ' ' + (!aiAvailable || !cfg.enableInterviewFusion ? 'disabled' : '') + ' data-action="sg-toggle-insight" data-id="' + esc(ins.id) + '" style="margin-top:3px;" />' +
            '<div class="stack" style="gap:3px;min-width:0;flex:1;">' +
              '<div class="inline-gap" style="gap:6px;">' +
                '<span class="pill-status ' + cm.cls + '" style="height:19px;font-size:11px;padding:0 6px;">' + cm.text + '</span>' +
                '<strong style="font-size:12.5px;">' + esc(ins.title) + '</strong>' +
              '</div>' +
              '<div class="sg-insight-meta">' + esc(ins.dpCode) + ' · ' + esc(ins.deptName) + ' · ' + esc(ins.sourceRef) + '</div>' +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="sg-file-strip">' +
        '<span class="col-label">已关联文件：</span>' +
        (cfg.uploadedFiles || []).map(f => '<span class="cloud-tag" style="height:22px;font-size:11px;">' + esc(f.name) + '</span>').join('') +
      '</div>' +
    '</div>';
  } else if (drawerType === 'history') {
    title = '历史报告参考值校对';
    bodyHtml = '<div class="stack" style="gap:14px;">' +
      '<div class="inline-gap" style="justify-content:space-between;">' +
        '<label class="sg-rule-toggle"><input type="checkbox" ' + (cfg.enableHistoryRef ? 'checked' : '') + ' data-action="sg-toggle-rule" data-key="enableHistoryRef" /><span>自动回填 2024 / 2025 历史参考值</span></label>' +
        '<label class="btn btn-sm" style="cursor:pointer;">替换历史报告<input type="file" accept=".pdf,.xlsx,.docx" style="display:none;" data-action="sg-upload-history-file" /></label>' +
      '</div>' +
      '<div class="col-label">当前文件：<strong>' + esc(cfg.historyReport?.name || '无') + '</strong></div>' +
      '<div class="table-wrap"><table class="cloud-table sg-compact-table"><thead><tr><th>编码</th><th>指标</th><th style="width:92px;">2024</th><th style="width:92px;">2025</th><th>单位</th></tr></thead><tbody>' +
        (cfg.historyRecords || []).map(h => '<tr>' +
          '<td><span class="code-mono">' + esc(h.dpCode) + '</span></td>' +
          '<td style="font-size:12px;">' + esc(h.name) + '</td>' +
          '<td><input class="sg-inline-input" ' + (!cfg.enableHistoryRef ? 'disabled' : '') + ' value="' + esc(h.y2024) + '" data-action="sg-edit-history" data-dp="' + esc(h.dpCode) + '" data-yr="y2024" /></td>' +
          '<td><input class="sg-inline-input" ' + (!cfg.enableHistoryRef ? 'disabled' : '') + ' value="' + esc(h.y2025) + '" data-action="sg-edit-history" data-dp="' + esc(h.dpCode) + '" data-yr="y2025" /></td>' +
          '<td style="font-size:11.5px;color:var(--text-secondary);">' + esc(h.unit) + '</td>' +
        '</tr>').join('') +
      '</tbody></table></div>' +
    '</div>';
  } else {
    title = '组织边界与拆单规则';
    bodyHtml = '<div class="stack" style="gap:16px;">' +
      '<div class="stack" style="gap:6px;">' +
        '<div class="sg-sublabel">合并范围主体</div>' +
        '<div class="chip-group">' +
          state.batch.orgs.map(o => {
            const checked = cfg.selectedOrgIds.includes(o.id);
            return '<label class="chip-check ' + (checked ? 'checked' : '') + '" style="padding:5px 10px;font-size:12.5px;">' +
              '<input type="checkbox" ' + (checked ? 'checked' : '') + ' data-action="sg-toggle-org" data-org="' + esc(o.id) + '" />' +
              '<span>' + esc(o.name) + ' ' + esc(o.startMonth.slice(5)) + '~' + esc(o.endMonth.slice(5)) + '月</span>' +
            '</label>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="stack" style="gap:6px;">' +
        '<div class="sg-sublabel">目标责任部门</div>' +
        '<div class="chip-group">' +
          state.batch.departments.map(d => {
            const checked = cfg.selectedDeptIds.includes(d.id);
            return '<label class="chip-check ' + (checked ? 'checked' : '') + '" style="padding:5px 10px;font-size:12.5px;">' +
              '<input type="checkbox" ' + (checked ? 'checked' : '') + ' data-action="sg-toggle-dept" data-dept="' + esc(d.id) + '" />' +
              '<span>' + esc(d.name) + '</span>' +
            '</label>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="stack" style="gap:6px;">' +
        '<div class="sg-sublabel">分表粒度</div>' +
        '<div class="sg-strategy-row">' +
          '<label class="sg-strategy-opt ' + (cfg.splitStrategy === 'BY_DEPT' ? 'active' : '') + '">' +
            '<input type="radio" name="sg-split" ' + (cfg.splitStrategy === 'BY_DEPT' ? 'checked' : '') + ' data-action="sg-set-split" data-val="BY_DEPT" />' +
            '<strong>按部门分表</strong>' +
          '</label>' +
          '<label class="sg-strategy-opt ' + (cfg.splitStrategy === 'BY_DEPT_ORG' ? 'active' : '') + '">' +
            '<input type="radio" name="sg-split" ' + (cfg.splitStrategy === 'BY_DEPT_ORG' ? 'checked' : '') + ' data-action="sg-set-split" data-val="BY_DEPT_ORG" />' +
            '<strong>按部门 × 主体分表</strong>' +
          '</label>' +
        '</div>' +
      '</div>' +
      '<div class="stack" style="gap:8px;">' +
        '<div class="sg-sublabel">防错规范</div>' +
        '<label class="sg-rule-toggle"><input type="checkbox" ' + (cfg.splitMultiOrgInSheet ? 'checked' : '') + ' data-action="sg-toggle-rule" data-key="splitMultiOrgInSheet" /><span>跨厂区指标展开分基地填报栏</span></label>' +
        '<label class="sg-rule-toggle"><input type="checkbox" ' + (cfg.lockUnitDropdown ? 'checked' : '') + ' data-action="sg-toggle-rule" data-key="lockUnitDropdown" /><span>强制锁定计量单位下拉校验</span></label>' +
        '<label class="sg-rule-toggle"><input type="checkbox" ' + (cfg.embedAiQa ? 'checked' : '') + ' data-action="sg-toggle-rule" data-key="embedAiQa" /><span>在线收资表内嵌 AI 口径问答助手</span></label>' +
      '</div>' +
    '</div>';
  }

  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer wide" data-testid="drawer-sg-' + esc(drawerType) + '">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">' + esc(title) + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body">' + bodyHtml + '</div>' +
      '<div class="dialog-foot"><button class="btn btn-primary" data-action="close-modal">完成</button></div>' +
    '</div>' +
  '</div>';
}

function renderSgLinkModal(state, sheetKey) {
  const sg = ensureSheetGenInitialized(state);
  const isBatch = sheetKey === '__ALL__';
  if (isBatch) {
    const sheets = sg.deptSheets || [];
    return '<div class="overlay center" data-action="close-modal-backdrop">' +
      '<div class="modal wide" style="width:820px;" data-testid="modal-sg-link-batch">' +
        '<div class="dialog-head">' +
          '<div class="dialog-title">各部门专属收资链接管理</div>' +
          '<button class="btn-link" data-action="close-modal">✕</button>' +
        '</div>' +
        '<div class="dialog-body stack" style="gap:12px;">' +
          '<div class="inline-gap" style="justify-content:space-between;">' +
            '<span class="col-label">每个部门拥有独立上传链接，打开仅见本部门定量/定性指标，回收后自动解析生成结果。</span>' +
            '<button class="btn btn-sm btn-primary" data-action="sg-generate-all-links" data-testid="btn-sg-gen-all-links">一键生成全部部门链接</button>' +
          '</div>' +
          '<div class="table-wrap"><table class="cloud-table"><thead><tr>' +
            '<th style="width:140px;">责任部门</th><th style="width:110px;">指标数 / 回传</th><th>专属上传链接与提取码</th><th style="width:84px;">状态</th><th style="width:168px;">操作</th>' +
          '</tr></thead><tbody>' +
          sheets.map(ds => {
            const link = ds.shareLink;
            const total = ds.quantCount + ds.qualCount;
            return '<tr>' +
              '<td><strong>' + esc(ds.deptName) + '</strong><div class="col-label">' + esc(ds.owner) + '</div></td>' +
              '<td><span>共 ' + total + ' 项</span><div class="col-label">已回传 ' + (ds.uploadedCount || 0) + ' 项</div></td>' +
              '<td>' + (link
                ? '<div class="stack" style="gap:3px;"><span class="code-mono" style="word-break:break-all;">' + esc(link.url) + '</span>' +
                  '<span class="col-label">' + (link.requireCode ? ('提取码：' + esc(link.accessCode) + ' · ') : '免提取码 · ') + '有效期至 ' + esc(link.expiresAt) + '</span></div>'
                : '<span class="col-label">尚未生成链接</span>') + '</td>' +
              '<td>' + (link
                ? (link.active ? '<span class="pill-status pill-success">启用中</span>' : '<span class="pill-status pill-neutral">已停用</span>')
                : '<span class="pill-status pill-neutral">未生成</span>') + '</td>' +
              '<td><div class="inline-gap" style="gap:8px;flex-wrap:wrap;">' +
                (link
                  ? '<button class="btn-link" data-action="sg-copy-link" data-sheet-key="' + esc(ds.sheetKey) + '">复制</button>' +
                    '<button class="btn-link" data-action="open-sg-portal" data-sheet-key="' + esc(ds.sheetKey) + '">体验上传</button>' +
                    '<button class="btn-link" data-action="open-sg-link-modal" data-sheet-key="' + esc(ds.sheetKey) + '">设置</button>'
                  : '<button class="btn-link" data-action="sg-generate-dept-link" data-sheet-key="' + esc(ds.sheetKey) + '">生成链接</button>') +
              '</div></td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>' +
        '</div>' +
        '<div class="dialog-foot">' +
          '<button class="btn" data-action="close-modal">关闭</button>' +
          '<button class="btn btn-primary" data-action="sg-copy-all-links">复制全部发链话术</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  const ds = (sg.deptSheets || []).find(s => s.sheetKey === sheetKey);
  if (!ds) return '';
  const link = ensureDeptShareLink(state, ds.sheetKey);
  const total = ds.quantCount + ds.qualCount;
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" style="width:560px;" data-testid="modal-sg-link-single">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">部门收资链接 · ' + esc(ds.deptName) + '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:14px;">' +
        '<div class="sg-link-box">' +
          '<div class="inline-gap" style="justify-content:space-between;">' +
            '<strong>专属外部收资链接</strong>' +
            '<span class="pill-status ' + (link.active ? 'pill-success' : 'pill-neutral') + '">' + (link.active ? '启用中' : '已停用') + '</span>' +
          '</div>' +
          '<div class="sg-link-url-row">' +
            '<input class="input code-mono" readonly value="' + esc(link.url) + '" />' +
            '<button class="btn btn-sm btn-primary" data-action="sg-copy-link" data-sheet-key="' + esc(ds.sheetKey) + '" data-testid="btn-sg-copy-link">复制链接</button>' +
          '</div>' +
          '<div class="col-label">本部门共 ' + total + ' 项指标（定量 ' + ds.quantCount + ' / 定性 ' + ds.qualCount + '），已回传 ' + (ds.uploadedCount || 0) + ' 项</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-item">' +
            '<label class="form-label">截止有效期</label>' +
            '<input class="input" type="date" id="sg-link-expire" value="' + esc(link.expiresAt || '') + '" />' +
          '</div>' +
          '<div class="form-item">' +
            '<label class="form-label">4 位提取码</label>' +
            '<input class="input code-mono" id="sg-link-code" maxlength="6" value="' + esc(link.accessCode || '') + '" ' + (!link.requireCode ? 'disabled' : '') + ' />' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="sg-rule-toggle"><input type="checkbox" id="sg-link-req-code" ' + (link.requireCode ? 'checked' : '') + ' /><span>启用提取码校验与填报人姓名登记</span></label>' +
          '</div>' +
          '<div class="form-item full">' +
            '<label class="sg-rule-toggle"><input type="checkbox" id="sg-link-show-hist" ' + (link.showHistoryRef ? 'checked' : '') + ' /><span>向部门展示 2025 历史参考值用于填报对照</span></label>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot" style="justify-content:space-between;">' +
        '<div class="inline-gap">' +
          '<button class="btn btn-sm ' + (link.active ? 'btn-danger' : '') + '" data-action="sg-toggle-link-active" data-sheet-key="' + esc(ds.sheetKey) + '">' + (link.active ? '停用链接' : '重新启用') + '</button>' +
          '<button class="btn btn-sm" data-action="sg-regen-link" data-sheet-key="' + esc(ds.sheetKey) + '">重置链接</button>' +
        '</div>' +
        '<div class="inline-gap">' +
          '<button class="btn btn-sm" data-action="open-sg-portal" data-sheet-key="' + esc(ds.sheetKey) + '" data-testid="btn-modal-open-portal">以部门身份打开体验</button>' +
          '<button class="btn btn-sm btn-primary" data-action="sg-save-link-config" data-sheet-key="' + esc(ds.sheetKey) + '">保存设置</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSgParseReviewDrawer(state, rowId) {
  const sg = ensureSheetGenInitialized(state);
  const row = (sg.rows || []).find(r => r.id === rowId);
  if (!row) return '';
  const atts = row.collectedAttachments || [];
  const pr = row.parsedResult || {};
  const aiAvailable = state.ui.aiEnabled && state.ui.viewState !== 'error_ai';
  const activeAttIdx = Math.min(state.ui.modal?.attIdx || 0, Math.max(0, atts.length - 1));
  const activeAtt = atts[activeAttIdx] || null;
  const activeCitation = (pr.citations || []).find(c => c.attId === activeAtt?.id) || (pr.citations || [])[activeAttIdx] || null;
  const isAdopted = row.parseStatus === 'ADOPTED';

  return '<div class="overlay" data-action="close-modal-backdrop">' +
    '<div class="drawer sg-parse-drawer" data-testid="drawer-sg-parse-review">' +
      '<div class="dialog-head">' +
        '<div class="inline-gap" style="gap:8px;min-width:0;">' +
          '<div class="dialog-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">附件解析与结果复核 · ' + esc(row.name) + '</div>' +
          '<span class="cloud-tag">' + esc(row.deptName) + '</span>' +
          (isAdopted ? '<span class="pill-status pill-success">已采纳</span>' : (row.parseStatus === 'WAIT_MANUAL' ? '<span class="pill-status pill-warn">待人工录入</span>' : '<span class="pill-status pill-ai">待复核</span>')) +
        '</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body sg-parse-split">' +
        // 左侧：回收原件预览与高亮定位
        '<div class="sg-parse-left">' +
          '<div class="sg-parse-sec-head">' +
            '<strong>回收附件原件（' + atts.length + ' 份）</strong>' +
            '<button class="btn-link" style="font-size:12px;" data-action="open-sg-portal" data-sheet-key="' + esc(row.sheetKey) + '" data-row="' + esc(row.id) + '">前往部门页补传</button>' +
          '</div>' +
          (atts.length === 0
            ? '<div class="empty-panel" style="padding:28px 16px;"><div class="empty-title">暂无回收附件</div></div>'
            : '<div class="sg-att-tabs">' +
                atts.map((a, i) =>
                  '<button class="sg-att-tab ' + (i === activeAttIdx ? 'active' : '') + '" data-action="sg-parse-switch-att" data-idx="' + i + '">' +
                    '<span class="ext-file-tag">' + esc(a.fileType || '文件') + '</span>' +
                    '<span class="cell-ellipsis" style="max-width:170px;">' + esc(a.fileName) + '</span>' +
                  '</button>'
                ).join('') +
              '</div>' +
              '<div class="sg-doc-preview">' +
                '<div class="sg-doc-preview-meta">' +
                  '<strong>' + esc(activeAtt?.fileName || '') + '</strong>' +
                  '<span class="col-label">' + esc(activeAtt?.sizeText || '') + ' · 定位：' + esc(activeCitation?.pageRef || activeAtt?.pageRef || '第 1 页') + '</span>' +
                '</div>' +
                '<div class="sg-doc-highlight">' +
                  '<div class="sg-doc-hl-tag">原件关键定位区域</div>' +
                  '<div style="font-size:13px;line-height:1.65;">' + esc(activeCitation?.excerpt || '已定位到原件对应统计页与盖章留痕区域，可直接核对关键数据与条款依据。') + '</div>' +
                '</div>' +
                (row.externalNote
                  ? '<div class="sg-doc-note"><strong>部门填报补充说明：</strong>' + esc(row.externalNote) + '</div>'
                  : '') +
              '</div>') +
        '</div>' +

        // 右侧：解析结果编辑、计算明细/要点检查、采纳与退回
        '<div class="sg-parse-right">' +
          '<div class="sg-parse-sec-head">' +
            '<strong>' + (row.sheetType === 'QUANT' ? '定量解析结果' : '定性披露描述生成') + '</strong>' +
            '<div class="inline-gap" style="gap:8px;">' +
              (pr.confidence ? '<span class="pill-status ' + (pr.confidence === '高' ? 'pill-success' : pr.confidence === '人工录入' ? 'pill-neutral' : 'pill-warn') + '">可信度：' + esc(pr.confidence) + '</span>' : '') +
              (aiAvailable ? '<button class="btn-link" style="font-size:12px;" data-action="sg-reparse-row" data-row="' + esc(row.id) + '" data-testid="btn-sg-reparse">重新 AI 解析</button>' : '') +
            '</div>' +
          '</div>' +
          ((pr.warnings || []).length > 0
            ? '<div class="alert-bar warn" style="margin:0;"><span>' + esc(pr.warnings.join(' ')) + '</span></div>'
            : '') +
          (pr.naConfirmed
            ? '<div class="form-item">' +
                '<label class="form-label required">不适用说明</label>' +
                '<textarea class="textarea" id="sg-pr-na-reason" rows="3">' + esc(pr.naReason || '') + '</textarea>' +
              '</div>'
            : row.sheetType === 'QUANT'
              ? '<div class="form-grid">' +
                  '<div class="form-item">' +
                    '<label class="form-label required">标准汇总数值</label>' +
                    '<input class="input" id="sg-pr-quant-val" value="' + esc(pr.quantValue || '') + '" placeholder="请输入复核后的标准数值" data-testid="input-pr-quant-val" />' +
                  '</div>' +
                  '<div class="form-item">' +
                    '<label class="form-label">标准单位</label>' +
                    '<input class="input" id="sg-pr-quant-unit" value="' + esc(pr.quantUnit || row.stdUnit || '') + '" />' +
                  '</div>' +
                '</div>' +
                (pr.calcFormula
                  ? '<div class="sg-calc-banner"><strong>计算与换算轨迹：</strong><span>' + esc(pr.calcFormula) + '</span>' + (pr.yoyText && pr.yoyText !== '—' ? '<span class="cloud-tag" style="margin-left:auto;">同比 ' + esc(pr.yoyText) + '</span>' : '') + '</div>'
                  : '') +
                ((pr.breakdown || []).length > 0
                  ? '<div class="stack" style="gap:6px;">' +
                      '<div class="form-label">分附件提取与单位换算明细</div>' +
                      '<div class="table-wrap"><table class="cloud-table"><thead><tr><th>附件名称</th><th style="width:110px;">原件提取值</th><th style="width:105px;">折算标准值</th><th style="width:130px;">换算与位置</th></tr></thead><tbody>' +
                      pr.breakdown.map(b =>
                        '<tr><td>' + esc(b.fileName) + '</td><td>' + esc(String(b.rawValue)) + ' ' + esc(b.rawUnit || '') + '</td><td><strong>' + (b.stdValue !== null && b.stdValue !== undefined ? esc(String(b.stdValue)) + ' ' + esc(b.stdUnit || '') : '待录入') + '</strong></td><td><div class="col-label">' + esc(b.conversionNote || '') + '</div><div class="col-label">' + esc(b.pageRef || '') + '</div></td></tr>'
                      ).join('') +
                      '</tbody></table></div>' +
                    '</div>'
                  : '')
              : '<div class="form-item">' +
                  '<label class="form-label required">ESG 报告定性披露描述（支持直接润色编辑）</label>' +
                  '<textarea class="textarea" id="sg-pr-qual-text" rows="8" placeholder="可对照左侧原件手工录入或编辑 AI 生成的定性描述" data-testid="input-pr-qual-text">' + esc(pr.qualText || '') + '</textarea>' +
                '</div>' +
                (((pr.coveredPoints || []).length > 0 || (pr.missingPoints || []).length > 0)
                  ? '<div class="sg-points-box">' +
                      ((pr.coveredPoints || []).map(pt => '<div class="sg-pt-ok">✓ 已覆盖要点：' + esc(pt) + '</div>').join('')) +
                      ((pr.missingPoints || []).map(pt => '<div class="sg-pt-miss">! 缺失要点提示：' + esc(pt) + '</div>').join('')) +
                    '</div>'
                  : '')) +
          '<div class="form-item" style="margin-top:4px;">' +
            '<label class="form-label">退回补传说明（退回时必填）</label>' +
            '<input class="input" id="sg-pr-reject-reason" value="' + esc(row.returnRejectReason || '') + '" placeholder="如需退回部门补传，请填写缺失文件或口径问题" />' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot" style="justify-content:space-between;">' +
        '<button class="btn btn-danger" data-action="sg-reject-parse" data-row="' + esc(row.id) + '" data-testid="btn-sg-reject-parse">退回部门补传</button>' +
        '<div class="inline-gap">' +
          '<button class="btn" data-action="close-modal">取消</button>' +
          '<button class="btn btn-primary" data-action="sg-adopt-parse" data-row="' + esc(row.id) + '" data-testid="btn-sg-adopt-parse">确认采纳结果</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderSgMoveDeptConfirmModal(state, modal) {
  const sg = ensureSheetGenInitialized(state);
  const row = (sg.rows || []).find(r => r.id === modal.rowId);
  const targetDs = (sg.deptSheets || []).find(s => s.sheetKey === modal.targetSheetKey);
  if (!row || !targetDs) return '';
  const attCnt = (row.collectedAttachments || []).length;
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" style="width:460px;" data-testid="modal-sg-move-dept">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">调整指标所属部门</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:10px;">' +
        '<div style="font-size:13.5px;line-height:1.65;">指标「<strong>' + esc(row.name) + '</strong>」在原部门（' + esc(row.deptName) + '）已回收 <strong>' + attCnt + '</strong> 份附件。调整至「<strong>' + esc(targetDs.deptName) + '</strong>」时，是否将已回收附件与解析结果一并迁移？</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn" data-action="confirm-sg-move-dept" data-row="' + esc(row.id) + '" data-target="' + esc(targetDs.sheetKey) + '" data-keep="0">清空原附件并调整</button>' +
        '<button class="btn btn-primary" data-action="confirm-sg-move-dept" data-row="' + esc(row.id) + '" data-target="' + esc(targetDs.sheetKey) + '" data-keep="1" data-testid="btn-confirm-move-keep">一并迁移附件</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function renderIndBatchDeleteModal(state) {
  const codes = state.ui.indicatorSelected || [];
  if (codes.length === 0) return '';
  const names = codes.slice(0, 5).map(c => {
    const dp = getEffectiveDp(state, c);
    return (dp?.name || c) + '（' + c + '）';
  });
  return '<div class="overlay center" data-action="close-modal-backdrop">' +
    '<div class="modal" style="width:460px;" data-testid="modal-ind-batch-delete">' +
      '<div class="dialog-head">' +
        '<div class="dialog-title">批量删除指标</div>' +
        '<button class="btn-link" data-action="close-modal">✕</button>' +
      '</div>' +
      '<div class="dialog-body stack" style="gap:10px;">' +
        '<div style="font-size:13.5px;line-height:1.65;">确认从当前指标体系中删除选中的 <strong>' + codes.length + '</strong> 项指标吗？删除后不会影响平台标准指标库，后续可随时重新添加。</div>' +
        '<div class="sg-points-box">' +
          names.map(n => '<div style="font-size:12.5px;color:var(--text-primary);">· ' + esc(n) + '</div>').join('') +
          (codes.length > 5 ? '<div class="col-label">… 等共 ' + codes.length + ' 项指标</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button class="btn" data-action="close-modal">取消</button>' +
        '<button class="btn btn-danger" data-action="confirm-ind-batch-delete" data-testid="btn-confirm-ind-batch-delete">确认删除（' + codes.length + '）</button>' +
      '</div>' +
    '</div>' +
  '</div>';
}
