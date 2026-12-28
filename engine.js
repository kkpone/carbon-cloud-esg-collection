import { MASTER_DATAPOINTS, DERIVED_METRICS, AGG_RULE_OPTIONS, convertToStd } from './data.js';

export function getMasterDp(dpCode) {
  return MASTER_DATAPOINTS.find(d => d.dpCode === dpCode) || {
    dpCode,
    metricCode: dpCode,
    name: dpCode,
    pillar: 'E',
    sheetType: 'QUANT',
    stdUnit: '',
    allowedUnits: [],
    aggRule: 'SUM',
    clauses: [],
    plainGuidance: '',
    requiredEvidences: []
  };
}


export function getEffectiveDp(state, dpCode) {
  const custom = state?.customDatapoints?.find(d => d.dpCode === dpCode);
  const base = custom || getMasterDp(dpCode);
  const ov = state?.indicatorOverrides?.[dpCode];
  if (!ov) return base;
  return { ...base, ...ov };
}
export function getEffectiveAggRule(state, dpCode) {
  const override = state?.aggRuleOverrides?.[dpCode];
  if (override) return override;
  return getEffectiveDp(state, dpCode).aggRule || 'SUM';
}

export function buildPackageKey(planRow, strategy) {
  if (strategy === 'BY_DEPT_ORG') {
    return planRow.deptId + '__' + (planRow.orgId || 'ORG-ALL');
  }
  return planRow.deptId;
}

export function computeDispatchPreview(state) {
  const indicators = state.companyIndicators || [];
  const plansMap = state.dispatchPlans || {};
  const strategy = state.packageStrategy || 'BY_DEPT';
  const overrides = state.packageDraftOverrides || {};
  const existingEntries = state.entries || [];
  const existingPkgs = state.packages || [];
  const depts = state.batch?.departments || [];
  const orgs = state.batch?.orgs || [];

  const activeDiscloseCodes = indicators.filter(code => getEffectiveDp(state, code).disclose !== false);
  const allPlanRows = [];
  const unassignedCodes = [];
  const multiAssignedCodes = [];

  for (const code of activeDiscloseCodes) {
    const rows = plansMap[code] || [];
    if (rows.length === 0) {
      unassignedCodes.push(code);
    } else {
      if (rows.length > 1) multiAssignedCodes.push(code);
      for (const r of rows) {
        allPlanRows.push({ ...r, dpCode: code });
      }
    }
  }

  const pkgMap = new Map();
  for (const row of allPlanRows) {
    const key = buildPackageKey(row, strategy);
    if (!pkgMap.has(key)) {
      const dept = depts.find(d => d.id === row.deptId) || { id: row.deptId, name: row.deptName, owner: '部门负责人', contact: '' };
      const org = strategy === 'BY_DEPT_ORG'
        ? (orgs.find(o => o.id === row.orgId) || { id: row.orgId || 'ORG-ALL', name: row.orgName || '全集团统筹' })
        : { id: 'ORG-ALL', name: orgs.length > 1 ? '多主体统筹' : (orgs[0]?.name || '全集团') };
      const existingPkg = existingPkgs.find(p =>
        p.level === 1 && (p.packageKey === key || (p.deptId === row.deptId && (strategy === 'BY_DEPT' || p.orgId === org.id)))
      );
      const ov = overrides[key] || {};
      const defaultName = strategy === 'BY_DEPT_ORG'
        ? (dept.name + ' · ' + org.name + '收资包')
        : (dept.name + '收资包');
      pkgMap.set(key, {
        key,
        existingPkgId: existingPkg?.id || null,
        name: ov.name || existingPkg?.name || defaultName,
        deptId: dept.id,
        deptName: dept.name,
        orgId: org.id,
        orgName: org.name,
        assignee: ov.assignee || existingPkg?.assignee || dept.owner || '待指定',
        contact: ov.contact || existingPkg?.contact || dept.contact || '',
        deadline: ov.deadline || existingPkg?.deadline || state.batch.deadline,
        shareActive: ov.shareActive ?? existingPkg?.shareActive ?? false,
        items: [],
        quantCount: 0,
        qualCount: 0,
        newCount: 0,
        existingCount: 0
      });
    }
    const bucket = pkgMap.get(key);
    const dp = getEffectiveDp(state, row.dpCode);
    const matchedEntry = existingEntries.find(e =>
      e.entryMode !== 'DELEGATED_AGG' &&
      e.dpCode === row.dpCode &&
      e.deptId === row.deptId &&
      e.orgId === row.orgId &&
      e.sliceKey === row.sliceKey
    );
    bucket.items.push({ ...row, dp, matchedEntry });
    if (dp.sheetType === 'QUANT') bucket.quantCount++;
    else bucket.qualCount++;
    if (matchedEntry) bucket.existingCount++;
    else bucket.newCount++;
  }

  const previewPackages = [...pkgMap.values()];
  const newPkgCount = previewPackages.filter(p => !p.existingPkgId).length;
  const updatedPkgCount = previewPackages.filter(p => p.existingPkgId && p.newCount > 0).length;
  const newRowCount = previewPackages.reduce((acc, p) => acc + p.newCount, 0);

  return {
    totalIndicators: activeDiscloseCodes.length,
    assignedIndicators: activeDiscloseCodes.length - unassignedCodes.length,
    unassignedCodes,
    multiAssignedCodes,
    totalPlanRows: allPlanRows.length,
    previewPackages,
    newPkgCount,
    updatedPkgCount,
    newRowCount
  };
}

export function getAggRuleLabel(ruleCode, sheetType = 'QUANT') {
  const list = AGG_RULE_OPTIONS[sheetType] || AGG_RULE_OPTIONS.QUANT;
  const found = list.find(o => o.value === ruleCode);
  return found ? found.label : ruleCode;
}

// 零 eval 安全算术与聚合公式求值器（支持 T1..Tn、+ - * / ( )、SUM/AVG/MAX/MIN）
export function evaluateCustomFormula(exprRaw, varMap = {}) {
  const expr = String(exprRaw || '').trim();
  if (!expr) return { ok: false, value: null, error: '请输入自定义汇总公式' };

  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if ('+-*/(),'.includes(ch)) { tokens.push({ type: 'OP', val: ch }); i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let s = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) s += expr[i++];
      const n = Number(s);
      if (!Number.isFinite(n)) return { ok: false, value: null, error: '非法数字：' + s };
      tokens.push({ type: 'NUM', val: n });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let s = '';
      while (i < expr.length && /[A-Za-z0-9_]/.test(expr[i])) s += expr[i++];
      const upper = s.toUpperCase();
      if (['SUM', 'AVG', 'MAX', 'MIN'].includes(upper)) {
        tokens.push({ type: 'FUNC', val: upper });
      } else if (/^T\d+$/.test(upper)) {
        tokens.push({ type: 'VAR', val: upper });
      } else {
        return { ok: false, value: null, error: '不支持的变量或函数：' + s + '（仅支持 T1..Tn 及 SUM/AVG/MAX/MIN）' };
      }
      continue;
    }
    return { ok: false, value: null, error: '非法字符：' + ch };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek() && peek().type === 'OP' && (peek().val === '+' || peek().val === '-')) {
      const op = next().val;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseFactor();
    while (peek() && peek().type === 'OP' && (peek().val === '*' || peek().val === '/')) {
      const op = next().val;
      const right = parseFactor();
      if (op === '/' && right === 0) throw new Error('除数不能为 0');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor() {
    const t = peek();
    if (!t) throw new Error('公式不完整');
    if (t.type === 'OP' && (t.val === '+' || t.val === '-')) {
      next();
      const v = parseFactor();
      return t.val === '-' ? -v : v;
    }
    if (t.type === 'NUM') { next(); return t.val; }
    if (t.type === 'VAR') {
      next();
      if (!(t.val in varMap)) throw new Error('未定义任务变量 ' + t.val);
      const val = varMap[t.val];
      return (val === null || val === undefined || !Number.isFinite(Number(val))) ? 0 : Number(val);
    }
    if (t.type === 'FUNC') {
      const fn = next().val;
      if (!peek() || peek().val !== '(') throw new Error(fn + ' 缺少左括号');
      next();
      const args = [];
      if (!peek() || peek().val !== ')') {
        args.push(parseExpr());
        while (peek() && peek().val === ',') { next(); args.push(parseExpr()); }
      }
      if (!peek() || peek().val !== ')') throw new Error(fn + ' 缺少右括号');
      next();
      if (args.length === 0) return 0;
      if (fn === 'SUM') return args.reduce((a, b) => a + b, 0);
      if (fn === 'AVG') return args.reduce((a, b) => a + b, 0) / args.length;
      if (fn === 'MAX') return Math.max(...args);
      if (fn === 'MIN') return Math.min(...args);
    }
    if (t.type === 'OP' && t.val === '(') {
      next();
      const v = parseExpr();
      if (!peek() || peek().val !== ')') throw new Error('缺少右括号 )');
      next();
      return v;
    }
    throw new Error('语法错误：' + t.val);
  }

  try {
    const val = parseExpr();
    if (pos < tokens.length) return { ok: false, value: null, error: '多余符号：' + tokens[pos].val };
    if (!Number.isFinite(val)) return { ok: false, value: null, error: '计算结果无效' };
    return { ok: true, value: Number(val.toFixed(4)), error: '' };
  } catch (e) {
    return { ok: false, value: null, error: e.message || '公式语法错误' };
  }
}

export function buildTaskVarContext(state, dpCode, eligibleStatuses = null) {
  const plans = state?.dispatchPlans?.[dpCode] || [];
  const leafEntries = getLeafEntries(state?.entries || []).filter(e => e.dpCode === dpCode);
  const items = plans.length > 0
    ? plans.map((p, idx) => {
        const entry = leafEntries.find(e => e.deptId === p.deptId && e.orgId === p.orgId && e.sliceKey === p.sliceKey);
        const eligible = !eligibleStatuses || (entry && eligibleStatuses.includes(entry.auditStatus));
        const val = (entry && eligible && !entry.naConfirmed && entry.stdValue !== null && entry.stdValue !== undefined && entry.stdValue !== '')
          ? Number(entry.stdValue)
          : null;
        return {
          varName: 'T' + (idx + 1),
          planId: p.id,
          deptName: p.deptName,
          orgName: p.orgName,
          sliceLabel: p.sliceLabel,
          entry,
          value: val
        };
      })
    : leafEntries.map((e, idx) => {
        const eligible = !eligibleStatuses || eligibleStatuses.includes(e.auditStatus);
        const val = (eligible && !e.naConfirmed && e.stdValue !== null && e.stdValue !== undefined && e.stdValue !== '')
          ? Number(e.stdValue)
          : null;
        return {
          varName: 'T' + (idx + 1),
          planId: 'ENT-' + e.id,
          deptName: e.deptName,
          orgName: e.orgName,
          sliceLabel: e.sliceLabel,
          entry: e,
          value: val
        };
      });
  const varMap = {};
  for (const it of items) varMap[it.varName] = it.value;
  return { items, varMap };
}

export function getDefaultCustomFormula(items) {
  if (!items || items.length === 0) return '';
  return items.map(i => i.varName).join(' + ');
}

export function aggregateNumbers(entries, aggRule, manualValue = null, customCtx = null) {
  if (aggRule === 'MANUAL_LOCK') {
    if (manualValue !== null && manualValue !== undefined && manualValue !== '') {
      const n = Number(manualValue);
      return Number.isFinite(n) ? Number(n.toFixed(4)) : null;
    }
    return null;
  }
  if (aggRule === 'CUSTOM' && customCtx) {
    const res = evaluateCustomFormula(customCtx.formula, customCtx.varMap);
    return res.ok ? res.value : null;
  }
  const nums = entries
    .filter(e => !e.naConfirmed && e.stdValue !== null && e.stdValue !== undefined && e.stdValue !== '')
    .map(e => ({ val: Number(e.stdValue), weight: Number(e.aggWeight) > 0 ? Number(e.aggWeight) : 1 }));
  if (nums.length === 0) return null;
  switch (aggRule) {
    case 'SUM':
      return Number(nums.reduce((acc, x) => acc + x.val, 0).toFixed(4));
    case 'AVG':
      return Number((nums.reduce((acc, x) => acc + x.val, 0) / nums.length).toFixed(4));
    case 'WEIGHTED_AVG': {
      const totalW = nums.reduce((acc, x) => acc + x.weight, 0);
      if (totalW <= 0) return null;
      return Number((nums.reduce((acc, x) => acc + x.val * x.weight, 0) / totalW).toFixed(4));
    }
    case 'MAX':
      return Number(Math.max(...nums.map(x => x.val)).toFixed(4));
    case 'MIN':
      return Number(Math.min(...nums.map(x => x.val)).toFixed(4));
    case 'LATEST':
    default:
      return Number(nums[nums.length - 1].val.toFixed(4));
  }
}

export function computePackageMetrics(pkg, allPackages, allEntries) {
  const directEntries = allEntries.filter(e => e.packageId === pkg.id);
  const childPackages = allPackages.filter(p => p.parentPackageId === pkg.id);

  const leafEntries = [];
  for (const e of directEntries) {
    if (e.entryMode === 'DELEGATED_AGG') {
      const children = allEntries.filter(c => c.parentEntryId === e.id);
      leafEntries.push(...children);
    } else {
      leafEntries.push(e);
    }
  }

  const total = leafEntries.length;
  const completed = leafEntries.filter(e =>
    e.auditStatus === 'FINAL_APPROVED' || (pkg.level >= 2 && e.auditStatus === 'L1_APPROVED')
  ).length;
  const submitted = leafEntries.filter(e =>
    e.auditStatus === 'SUBMITTED' || e.auditStatus === 'L1_APPROVED' || e.auditStatus === 'FINAL_APPROVED'
  ).length;
  const rejected = leafEntries.filter(e => e.auditStatus === 'REJECTED').length;
  const missingEvidence = leafEntries.filter(e =>
    !e.naConfirmed && (e.evidenceStatus === 'MISSING' || e.evidenceStatus === 'ALERT')
  ).length;
  const p0Pending = leafEntries.filter(e =>
    e.priority === 'P0' && !(e.auditStatus === 'FINAL_APPROVED' || (pkg.level >= 2 && e.auditStatus === 'L1_APPROVED'))
  ).length;

  let status = 'NOT_STARTED';
  if (total === 0) {
    status = 'NOT_STARTED';
  } else if (rejected > 0) {
    status = 'PARTIAL_REJECTED';
  } else if (completed === total) {
    status = 'COMPLETED';
  } else if (submitted === total) {
    status = 'PENDING_REVIEW';
  } else if (leafEntries.some(e => e.auditStatus !== 'UNFILLED')) {
    status = 'IN_PROGRESS';
  }

  const rate = total === 0 ? 0 : Math.round((completed / total) * 100);
  return {
    total, completed, submitted, rejected, missingEvidence, p0Pending, rate, status, childCount: childPackages.length
  };
}

export function syncDelegatedParents(entries, state = null) {
  const parents = entries.filter(e => e.entryMode === 'DELEGATED_AGG');
  for (const p of parents) {
    const children = entries.filter(c => c.parentEntryId === p.id);
    if (children.length === 0) continue;
    const rule = p.delegateAggRule || getEffectiveAggRule(state, p.dpCode);
    const manualVal = state?.manualAggValues?.[p.dpCode];
    const aggVal = aggregateNumbers(children, rule, manualVal);
    if (aggVal !== null) {
      p.stdValue = aggVal;
      p.rawValue = String(aggVal);
    } else {
      p.stdValue = null;
      p.rawValue = '';
    }

    const allL1 = children.every(c => c.auditStatus === 'L1_APPROVED' || c.auditStatus === 'FINAL_APPROVED');
    const allFinal = children.every(c => c.auditStatus === 'FINAL_APPROVED');
    const anyRejected = children.some(c => c.auditStatus === 'REJECTED');
    const anyAlert = children.some(c => c.evidenceStatus === 'ALERT');
    const anyMissing = children.some(c => !c.naConfirmed && c.evidenceStatus === 'MISSING');

    if (anyAlert) p.evidenceStatus = 'ALERT';
    else if (anyMissing) p.evidenceStatus = 'MISSING';
    else p.evidenceStatus = 'READY';

    if (anyRejected) {
      p.auditStatus = 'REJECTED';
    } else if (allFinal) {
      p.auditStatus = 'FINAL_APPROVED';
    } else if (allL1 && p.auditStatus !== 'SUBMITTED') {
      p.auditStatus = 'L1_APPROVED';
    } else if (children.some(c => c.auditStatus !== 'UNFILLED')) {
      p.auditStatus = 'DRAFT';
    } else {
      p.auditStatus = 'UNFILLED';
    }
  }
}

export function getLeafEntries(entries) {
  return entries.filter(e => e.entryMode !== 'DELEGATED_AGG');
}

export function computeGroupLedger(state, includeDraft = false) {
  const leafEntries = getLeafEntries(state.entries);
  const eligibleStatuses = includeDraft
    ? ['FINAL_APPROVED', 'L1_APPROVED', 'SUBMITTED', 'DRAFT']
    : ['FINAL_APPROVED'];

  const dpAggMap = {};
  const quantDpCodes = [...new Set([
    ...MASTER_DATAPOINTS.filter(d => d.sheetType === 'QUANT').map(d => d.dpCode),
    ...(state.customDatapoints || []).filter(d => d.sheetType === 'QUANT').map(d => d.dpCode),
    ...leafEntries.filter(e => e.sheetType === 'QUANT').map(e => e.dpCode)
  ])];
  for (const dpCode of quantDpCodes) {
    const dp = getEffectiveDp(state, dpCode);
    const dpEntries = leafEntries.filter(e => e.dpCode === dpCode);
    if (dpEntries.length === 0) continue;
    const activeEntries = dpEntries.filter(e => eligibleStatuses.includes(e.auditStatus));
    const rule = getEffectiveAggRule(state, dpCode);
    const manualVal = state?.manualAggValues?.[dpCode];
    let customCtx = null;
    if (rule === 'CUSTOM') {
      const ctx = buildTaskVarContext(state, dpCode, eligibleStatuses);
      const formula = state?.customAggFormulas?.[dpCode] || getDefaultCustomFormula(ctx.items);
      customCtx = { ...ctx, formula };
    }
    const aggVal = aggregateNumbers(activeEntries, rule, manualVal, customCtx);

    const missingOrgs = [];
    if (dpEntries.length > 0 && state.batch.orgs.length > 1) {
      const coveredOrgIds = new Set(dpEntries.filter(e => e.auditStatus !== 'UNFILLED' && e.auditStatus !== 'REJECTED').map(e => e.orgId));
      if (!coveredOrgIds.has('ORG-ALL')) {
        for (const org of state.batch.orgs) {
          const hasEntryForOrg = dpEntries.some(e => e.orgId === org.id);
          if (hasEntryForOrg && !coveredOrgIds.has(org.id)) {
            missingOrgs.push(org.name);
          }
        }
      }
    }

    const missingMonths = [];
    if (dp.needMonthlyCheck) {
      for (const e of dpEntries) {
        if (e.auditStatus === 'UNFILLED') continue;
        const orgCfg = state.batch.orgs.find(o => o.id === e.orgId);
        if (!orgCfg) continue;
        const startM = Number((orgCfg.startMonth || '2026-01').split('-')[1]);
        const endM = Number((orgCfg.endMonth || '2026-12').split('-')[1]);
        const covered = new Set((e.monthsCovered || []).map(m => Number(m)));
        const missForOrg = [];
        for (let m = startM; m <= endM; m++) {
          if (!covered.has(m)) missForOrg.push(m + '月');
        }
        if (missForOrg.length > 0) {
          missingMonths.push(orgCfg.name + '缺 ' + missForOrg.join('、'));
        }
      }
    }

    dpAggMap[dpCode] = {
      dp,
      rule,
      customCtx,
      allEntries: dpEntries,
      activeEntries,
      value: aggVal,
      missingOrgs,
      missingMonths,
      allFinal: dpEntries.length > 0 && dpEntries.every(e => e.auditStatus === 'FINAL_APPROVED'),
      pendingCount: dpEntries.filter(e => e.auditStatus !== 'FINAL_APPROVED').length
    };
  }

  const rows = [];
  const coveredDpCodes = new Set();
  for (const m of DERIVED_METRICS) {
    const depObjs = m.dependsOn.map(code => dpAggMap[code]).filter(Boolean);
    const totalSubEntries = depObjs.reduce((acc, d) => acc + d.allEntries.length, 0);
    if (totalSubEntries === 0) continue;
    if (m.calcMode === 'DIRECT_DP') coveredDpCodes.add(m.dependsOn[0]);

    let value = null;
    let calcStatus = 'BLOCKED';
    let traceLines = [];
    let formulaText = m.formulaText;
    const missingOrgs = [...new Set(depObjs.flatMap(d => d.missingOrgs))];
    const missingMonths = [...new Set(depObjs.flatMap(d => d.missingMonths))];
    const allFinal = depObjs.every(d => d.allFinal);
    const pendingCount = depObjs.reduce((acc, d) => acc + d.pendingCount, 0);

    if (m.calcMode === 'DIRECT_DP') {
      const d0 = depObjs[0];
      value = d0.value;
      formulaText = d0.rule === 'CUSTOM' && d0.customCtx
        ? '自定义(' + d0.customCtx.formula + ')'
        : d0.rule + '(' + d0.dp.dpCode + ')';
      if (d0.rule === 'MANUAL_LOCK') {
        traceLines = ['人工锁定集团合并值 = ' + (value !== null ? value + ' ' + m.stdUnit : '未填写')];
      } else if (d0.rule === 'CUSTOM' && d0.customCtx) {
        traceLines = [
          '自定义公式：' + d0.customCtx.formula + ' = ' + (value !== null ? value + ' ' + m.stdUnit : '待计算'),
          ...d0.customCtx.items.map(it => it.varName + '（' + it.orgName + ' · ' + it.deptName + ' · ' + it.sliceLabel + '）= ' + (it.value !== null ? it.value + ' ' + m.stdUnit : '0/待填'))
        ];
      } else {
        traceLines = d0.activeEntries.map(e =>
          e.orgName + ' · ' + e.deptName + '（' + e.sliceLabel + '）：' + e.rawValue + ' ' + e.rawUnit + ' → ' + e.stdValue + ' ' + e.stdUnit + (d0.rule === 'WEIGHTED_AVG' ? '（权重 ' + (e.aggWeight || 1) + '）' : '')
        );
      }
    } else if (m.calcMode === 'EMISSION_DAG') {
      const d0 = depObjs[0];
      formulaText = d0.rule + '(E3.1.2-06) × ' + m.factor + ' tCO2e/万kWh（全国电网平均排放因子）';
      if (d0.value !== null) {
        value = Number((d0.value * m.factor).toFixed(2));
        traceLines = [
          '集团外购电力 ' + d0.rule + '(E3.1.2-06) = ' + d0.value + ' 万kWh',
          '范围二排放 = ' + d0.value + ' × ' + m.factor + ' tCO2e/万kWh = ' + value + ' tCO2e'
        ];
      }
    } else if (m.calcMode === 'RATIO_DAG') {
      if (m.metricCode === 'IND-E-RATIO-01') {
        const pvObj = dpAggMap['E3.1.2-09'];
        const gridObj = dpAggMap['E3.1.2-06'];
        const pv = pvObj?.value;
        const grid = gridObj?.value;
        formulaText = pvObj.rule + '(E3.1.2-09) ÷ (' + gridObj.rule + '(E3.1.2-06) + ' + pvObj.rule + '(E3.1.2-09)) × 100%';
        if (pv !== null && pv !== undefined && grid !== null && grid !== undefined && (pv + grid) > 0) {
          const denom = Number((pv + grid).toFixed(4));
          value = Number(((pv / denom) * 100).toFixed(2));
          traceLines = [
            '分子 集团光伏发电总量 ' + pvObj.rule + '(E3.1.2-09) = ' + pv + ' 万kWh',
            '分母 集团总用电量 = ' + denom + ' 万kWh',
            '重算比率 = ' + pv + ' ÷ ' + denom + ' × 100% = ' + value + '%'
          ];
        }
      } else if (m.metricCode === 'IND-S-RATIO-01') {
        const fObj = dpAggMap['S1.1.2-03'];
        const tObj = dpAggMap['S1.1.2-01'];
        const female = fObj?.value;
        const totalEmp = tObj?.value;
        formulaText = fObj.rule + '(S1.1.2-03) ÷ ' + tObj.rule + '(S1.1.2-01) × 100%';
        if (female !== null && female !== undefined && totalEmp !== null && totalEmp !== undefined && totalEmp > 0) {
          value = Number(((female / totalEmp) * 100).toFixed(2));
          traceLines = [
            '分子 集团女性员工总数 ' + fObj.rule + '(S1.1.2-03) = ' + female + ' 人',
            '分母 集团在职员工总数 ' + tObj.rule + '(S1.1.2-01) = ' + totalEmp + ' 人',
            '重算比率 = ' + female + ' ÷ ' + totalEmp + ' × 100% = ' + value + '%'
          ];
        }
      }
    }

    if (value === null) {
      calcStatus = 'BLOCKED';
    } else if (allFinal && missingOrgs.length === 0 && missingMonths.length === 0) {
      calcStatus = 'COMPLETE';
    } else {
      calcStatus = 'PARTIAL';
    }

    let yoyPct = null;
    let yoyAlert = false;
    if (value !== null && m.history2025 > 0) {
      yoyPct = Number((((value - m.history2025) / m.history2025) * 100).toFixed(1));
      if (Math.abs(yoyPct) >= m.yoyThreshold) yoyAlert = true;
    }

    const contribEntries = depObjs.flatMap(d => d.allEntries);
    rows.push({
      ...m,
      formulaText,
      value,
      calcStatus,
      traceLines,
      missingOrgs,
      missingMonths,
      pendingCount,
      yoyPct,
      yoyAlert,
      contribEntries
    });
  }

  // 其余任意已下发定量指标（含用户新建自定义指标）自动并入集团合并台账
  for (const [dpCode, d0] of Object.entries(dpAggMap)) {
    if (coveredDpCodes.has(dpCode)) continue;
    const dp = d0.dp;
    const value = d0.value;
    const formulaText = d0.rule === 'CUSTOM' && d0.customCtx
      ? '自定义(' + d0.customCtx.formula + ')'
      : d0.rule + '(' + dpCode + ')';
    const traceLines = d0.rule === 'MANUAL_LOCK'
      ? ['人工锁定集团合并值 = ' + (value !== null ? value + ' ' + (dp.stdUnit || '') : '未填写')]
      : d0.rule === 'CUSTOM' && d0.customCtx
        ? ['自定义公式：' + d0.customCtx.formula + ' = ' + (value !== null ? value + ' ' + (dp.stdUnit || '') : '待计算')]
        : d0.activeEntries.map(e => e.orgName + ' · ' + e.deptName + '（' + e.sliceLabel + '）：' + e.rawValue + ' ' + e.rawUnit + ' → ' + e.stdValue + ' ' + e.stdUnit);
    const calcStatus = value === null
      ? 'BLOCKED'
      : (d0.allFinal && d0.missingOrgs.length === 0 && d0.missingMonths.length === 0 ? 'COMPLETE' : 'PARTIAL');
    rows.push({
      metricCode: dpCode,
      name: dp.name,
      pillar: dp.pillar || 'E',
      calcMode: 'DIRECT_DP',
      dependsOn: [dpCode],
      stdUnit: dp.stdUnit || '',
      formulaText,
      history2025: 0,
      clauses: dp.clauses || [],
      yoyThreshold: 50,
      value,
      calcStatus,
      traceLines,
      missingOrgs: d0.missingOrgs,
      missingMonths: d0.missingMonths,
      pendingCount: d0.pendingCount,
      yoyPct: null,
      yoyAlert: false,
      contribEntries: d0.allEntries
    });
  }

  return rows;
}

export function computeMatrixBoard(state) {
  const leafEntries = getLeafEntries(state.entries);
  const depts = state.batch.departments;
  const orgCols = [...state.batch.orgs, { id: 'ORG-ALL', name: '集团统筹' }];

  const rows = depts.map(dept => {
    const cells = orgCols.map(org => {
      const items = leafEntries.filter(e => e.deptId === dept.id && e.orgId === org.id);
      if (items.length === 0) {
        return { orgId: org.id, total: 0, state: 'na', ready: 0, alert: 0, missing: 0 };
      }
      const ready = items.filter(e => e.auditStatus === 'FINAL_APPROVED' && e.evidenceStatus !== 'ALERT').length;
      const alert = items.filter(e => e.auditStatus === 'REJECTED' || e.evidenceStatus === 'ALERT').length;
      const missing = items.length - ready - alert;
      let cellState = 'warn';
      if (alert > 0) cellState = 'danger';
      else if (ready === items.length) cellState = 'ok';
      return { orgId: org.id, total: items.length, state: cellState, ready, alert, missing };
    });
    return { dept, cells };
  });

  return { orgCols, rows };
}

export function buildStandardFileName(orgName, deptName, dpCode, docCategory, periodStart, periodEnd, seq = 1) {
  const cleanOrg = (orgName || '集团').replace(/股份有限公司|有限公司|生产/g, '').slice(0, 8);
  const period = periodStart && periodEnd
    ? (periodStart.endsWith('-01') && periodEnd.endsWith('-12') ? periodStart.slice(0, 4) + '全年' : periodStart + '_' + periodEnd)
    : '2026';
  const seqStr = String(seq).padStart(2, '0');
  return cleanOrg + '_' + (deptName || '综合') + '_' + (dpCode || 'GEN') + '_' + (docCategory || '凭证') + '_' + period + '_' + seqStr + '.pdf';
}

export function validateNumericInput(rawValue, rawUnit, stdUnit, history2025) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return { valid: true, stdValue: null, yoyAlert: false, error: '' };
  }
  const trimmed = String(rawValue).replace(/,/g, '').trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, stdValue: null, yoyAlert: false, error: '仅允许输入数字' };
  }
  const num = Number(trimmed);
  if (num < 0) {
    return { valid: false, stdValue: null, yoyAlert: false, error: '数值不能为负数' };
  }
  const stdVal = convertToStd(num, rawUnit, stdUnit);
  let yoyAlert = false;
  const hNum = Number(String(history2025 || '').replace(/,/g, ''));
  if (Number.isFinite(hNum) && hNum > 0 && stdVal !== null) {
    const pct = Math.abs((stdVal - hNum) / hNum) * 100;
    if (pct >= 50) yoyAlert = true;
  }
  return { valid: true, stdValue: stdVal, yoyAlert, error: '' };
}
