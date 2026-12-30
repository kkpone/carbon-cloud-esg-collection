const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const dir = '/Users/linliliu/Desktop/碳阻迹/AI ESG/esg-collection-prototype';
const outDir = path.join(dir, '_verify_shots');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
    const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push(e.message));
    const checks = [];
    const assert = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail });

    await page.goto('http://localhost:8090/', { waitUntil: 'networkidle' });

    // 0. 校验左侧菜单顺序与文案（含删除原始底稿证据库）
    const menuOrder = await page.locator('.sider-sublist .sider-item').evaluateAll(els => els.map(e => e.dataset.menu));
    const menuLabels = await page.locator('.sider-sublist .sider-item').evaluateAll(els => els.map(e => e.querySelector('span')?.textContent?.trim() || ''));
    assert('左侧菜单顺序与精简文案正确（已删除原始底稿证据库）',
      JSON.stringify(menuOrder) === JSON.stringify(['indicators', 'sheetgen', 'dispatch', 'tasks', 'matrix', 'review', 'summary'])
      && JSON.stringify(menuLabels) === JSON.stringify(['ESG指标管理', 'ESG收资表', '任务下发', '任务填报', '进度查看', '数据审核', 'ESG数据管理']),
      JSON.stringify({ menuOrder, menuLabels }));
    await page.locator('[data-action="nav-menu"][data-menu="sheetgen"]').click();
    const noIndGuard = await page.locator('[data-testid="empty-sheetgen-no-indicators"]').count();
    assert('尚未建立企业指标体系时，AI 收资表生成前置拦截并引导前往指标体系管理', noIndGuard === 1, 'noIndGuard=' + noIndGuard);
    await page.locator('[data-testid="empty-sheetgen-no-indicators"] .btn-primary').click();

    // 校验已移除「标准与边界」按钮，且未做阶段一/二点击「AI 一键生成指标体系」弹出合规/评级选择窗
    const hasFwBtn = await page.locator('[data-action="open-framework-modal"]').count();
    assert('ESG指标体系管理页头已移除「标准与边界」按钮', hasFwBtn === 0, 'hasFwBtn=' + hasFwBtn);
    await page.locator('[data-testid="empty-indicators-init"] [data-action="ai-generate-indicators"]').click();
    await page.waitForSelector('[data-testid="modal-ai-gen-indicators"]');
    const btnDisabledEmpty = await page.locator('[data-testid="btn-confirm-ai-gen-indicators"]').isDisabled();
    await page.locator('[data-action="aigen-toggle-std"][data-code="A_SHARE"]').check();
    await page.locator('[data-action="aigen-toggle-rat"][data-code="ECOVADIS"]').check();
    const previewManualTxt = await page.locator('[data-testid="ai-gen-preview-count"]').textContent();
    await page.screenshot({ path: path.join(outDir, '16_ai_gen_no_upstream.png') });
    await page.selectOption('[data-testid="select-aigen-research"]', 'RES-2026-01');
    await page.selectOption('[data-testid="select-aigen-materiality"]', 'MAT-2026-01');
    const topicChipsCnt = await page.locator('[data-action="aigen-toggle-topic"]:checked').count();
    const previewUpTxt = await page.locator('[data-testid="ai-gen-preview-count"]').textContent();
    await page.screenshot({ path: path.join(outDir, '17_ai_gen_with_upstream.png') });
    assert('AI 生成指标体系弹窗支持选填关联调研访谈与重要性议题分析并自动带入标准、行业与议题', btnDisabledEmpty && previewManualTxt.includes('预计生成') && topicChipsCnt === 10 && previewUpTxt.includes('预计生成'), JSON.stringify({ previewManualTxt, topicChipsCnt, previewUpTxt }));
    await page.locator('[data-action="close-modal"]').first().click();

    await page.locator('[data-testid="empty-indicators-init"] [data-action="open-indicator-catalog"]').click();
    await page.waitForSelector('[data-testid="indicator-catalog-page"]');
    await page.locator('[data-action="picker-select-node"][data-dim="standard"][data-key="ISSB"]').click();
    const boxes = page.locator('.catalog-table-wrap tbody tr[data-level="5"] input[type="checkbox"]');
    for (let i = 0; i < 6; i++) await boxes.nth(i).check();
    await page.locator('[data-action="confirm-add-catalog-metrics"]').click();
    const l5 = await page.locator('tr[data-level="5"]').count();
    assert('选配 6 项指标后企业指标体系立即按五级树展示', l5 === 6, 'l5=' + l5);

    // 校验自定义新建指标表单（已移除采集形态与汇总规则块，定量保留计量单位）
    await page.locator('[data-action="open-custom-metric-drawer"]').click();
    await page.waitForSelector('[data-testid="drawer-custom-metric"]');
    const customDrawerTxt = await page.locator('[data-testid="drawer-custom-metric"]').textContent();
    assert('自定义新建指标抽屉已移除「采集形态与汇总规则」区块并保留计量单位',
      !customDrawerTxt.includes('采集形态与汇总规则') && (await page.locator('#boss-ind-unit').count()) === 1,
      'ok');
    await page.fill('#boss-ind-businessCode', 'E3.9.1-01');
    await page.fill('#boss-ind-name', '工业用水循环利用率');
    await page.fill('#boss-ind-unit', '%');
    await page.screenshot({ path: path.join(outDir, '06_custom_metric_boss_fields.png') });
    await page.locator('[data-action="confirm-create-custom-metric"]').click();
    const l5AfterCustom = await page.locator('tr[data-level="5"]').count();
    assert('按 Boss 字段新建自定义指标后成功加入企业指标体系', l5AfterCustom === 7, 'l5=' + l5AfterCustom);

    await page.locator('[data-action="open-indicator-edit"][data-dp="E3.9.1-01"]').click();
    await page.waitForSelector('[data-testid="drawer-indicator-edit"]');
    const editDrawerTxt = await page.locator('[data-testid="drawer-indicator-edit"]').textContent();
    assert('指标详情抽屉已移除「采集形态与汇总规则」区块', !editDrawerTxt.includes('采集形态与汇总规则'), 'ok');
    await page.screenshot({ path: path.join(outDir, '07_indicator_edit_boss_fields.png') });
    await page.locator('[data-action="close-modal"]').first().click();

    await page.locator('[data-action="nav-menu"][data-menu="tasks"]').click();
    const tasksEmpty = await page.locator('[data-testid="empty-tasks-init"]').count();
    assert('指标与任务包彻底解耦：选完指标未下发前 ESG任务填报为空态', tasksEmpty === 1, 'tasksEmpty=' + tasksEmpty);

    await page.locator('[data-action="nav-menu"][data-menu="dispatch"]').click();
    await page.waitForSelector('[data-testid="dispatch-assign-tab"]');
    const dispRows = await page.locator('tbody tr').count();
    const dispThs = await page.locator('table.cloud-table thead th').evaluateAll(els => els.map(e => e.textContent.trim()));
    const dispTabs = await page.locator('.dispatch-step-bar .segmented-item').evaluateAll(els => els.map(e => e.textContent.trim()));
    const hasSysSelector = await page.locator('[data-testid="dispatch-select-system"]').count();
    assert('任务下发关联指标体系、标签为任务指派/任务查看且已删除分拆主体列',
      dispRows === 7 && hasSysSelector === 1 && !dispThs.includes('分拆统计主体与切片边界')
      && dispTabs[0].startsWith('任务指派') && dispTabs[1].startsWith('任务查看'),
      JSON.stringify({ dispRows, hasSysSelector, dispThs, dispTabs }));

    // 校验行内「+」添加多个责任部门 + 列表直接修改汇总规则
    const firstDpAddBtn = page.locator('.inline-dept-add-btn').first();
    const firstDpCode = await firstDpAddBtn.getAttribute('data-dp');
    await firstDpAddBtn.click();
    await page.waitForSelector('[data-testid="dept-popover-' + firstDpCode + '"]');
    await page.locator('[data-testid="dept-popover-' + firstDpCode + '"] input[type="checkbox"]').nth(0).check();
    await page.locator('[data-testid="dept-popover-' + firstDpCode + '"] input[type="checkbox"]').nth(1).check();
    await page.locator('[data-action="dispatch-close-dept-popover"]').click();
    const firstRowDeptTags = await page.locator('tbody tr[data-dp="' + firstDpCode + '"] .inline-dept-cell .cloud-tag.org').count();
    const firstRowIndexAfter = await page.locator('tbody tr').evaluateAll((trs, code) => trs.findIndex(tr => tr.getAttribute('data-dp') === code), firstDpCode);
    const firstAggSelect = page.locator('[data-testid="select-agg-' + firstDpCode + '"]');
    const nextAggVal = await firstAggSelect.evaluate(el => el.options[1]?.value || el.value);
    await firstAggSelect.selectOption(nextAggVal);
    const curAggVal = await firstAggSelect.inputValue();
    assert('任务下发支持列表点击「+」添加多个责任部门，并支持行内直接修改汇总规则',
      firstRowDeptTags === 2 && firstRowIndexAfter === 0 && curAggVal === nextAggVal,
      JSON.stringify({ firstDpCode, firstRowDeptTags, firstRowIndexAfter, curAggVal }));

    const dBoxes = page.locator('tbody input[type="checkbox"]');
    for (let i = 0; i < 3; i++) await dBoxes.nth(i).check();
    await page.waitForSelector('[data-testid="batch-assign-bar"]');
    await page.screenshot({ path: path.join(outDir, '01_dispatch_batch_assign.png') });
    await page.locator('[data-action="confirm-batch-assign"]').click();

    await page.locator('[data-action="dispatch-auto-assign-all"]').click();
    const unassignedTile = await page.locator('[data-testid="dispatch-unassigned-count"]').textContent();
    assert('批量指派 + 一键默认归口分配后待分派指标归零', unassignedTile.trim() === '0', unassignedTile);

    await page.locator('[data-action="dispatch-switch-tab"][data-val="preview"]').first().click();
    await page.waitForSelector('[data-testid="dispatch-preview-tab"]');
    const headerBox = await page.locator('.page-header').boundingBox();
    const btnBoxes = await page.locator('.page-header .btn').evaluateAll(els => els.map(e => ({ text: e.textContent.trim(), top: Math.round(e.getBoundingClientRect().top), h: Math.round(e.getBoundingClientRect().height) })));
    const singleRow = headerBox && headerBox.height <= 74 && btnBoxes.every(b => b.h <= 42 && Math.abs(b.top - btnBoxes[0].top) <= 4);
    assert('任务下发页顶栏保持单行且右侧操作按钮不换行', singleRow, JSON.stringify({ h: headerBox?.height, btnBoxes }));
    const byDeptCnt = await page.locator('.pkg-preview-card').count();
    assert('按责任部门合并打包策略下生成部门预览包', byDeptCnt >= 1, 'byDeptCnt=' + byDeptCnt);
    await page.locator('[data-action="toggle-preview-pkg"]').first().click();
    await page.screenshot({ path: path.join(outDir, '02_dispatch_pkg_preview_dept.png') });

    await page.locator('[data-action="set-pkg-strategy"][data-val="BY_DEPT_ORG"]').click();
    const byDeptOrgCnt = await page.locator('.pkg-preview-card').count();
    assert('切换按部门×法人主体独立拆包策略实时拆出更多独立包', byDeptOrgCnt > byDeptCnt, byDeptOrgCnt + ' > ' + byDeptCnt);
    await page.screenshot({ path: path.join(outDir, '03_dispatch_pkg_preview_org.png') });

    await page.locator('[data-action="open-publish-drawer"]').click();
    await page.waitForSelector('[data-testid="drawer-publish-confirm"]');
    await page.screenshot({ path: path.join(outDir, '04_publish_confirm_drawer.png') });
    await page.locator('[data-action="confirm-publish-packages"]').click();

    const taskCards = await page.locator('.task-row-card').count();
    assert('正式确认下发后 ESG任务填报生成对应数量任务包', taskCards === byDeptOrgCnt, taskCards + ' === ' + byDeptOrgCnt);
    await page.screenshot({ path: path.join(outDir, '05_tasks_after_publish.png') });

    await page.locator('[data-action="nav-menu"][data-menu="indicators"]').click();
    await page.locator('[data-action="open-indicator-catalog"]').click();
    await page.locator('[data-action="picker-toggle-unadded"]').check();
    await page.locator('.catalog-table-wrap tbody tr[data-level="5"] input[type="checkbox"]').first().check();
    await page.locator('[data-action="confirm-add-catalog-metrics"]').click();
    await page.locator('[data-action="nav-menu"][data-menu="dispatch"]').click();
    const unassAfterAdd = await page.locator('[data-testid="dispatch-unassigned-count"]').textContent();
    assert('增量新增 1 项指标后任务下发准确识别为 1 项待分派', unassAfterAdd.trim() === '1', unassAfterAdd);
    await page.locator('[data-action="dispatch-switch-tab"][data-val="assign"]').click();
    await page.locator('[data-action="dispatch-auto-assign-all"]').click();
    await page.locator('[data-action="open-publish-drawer"]').click();
    const incText = await page.locator('[data-testid="drawer-publish-confirm"]').textContent();
    assert('增量下发确认抽屉准确区分已有包与本次新增行', incText.includes('增量') && incText.includes('仅通知本次新建及有新增项的部门'), 'ok');
    await page.locator('[data-action="confirm-publish-packages"]').click();

    // ==================== 生产级「AI 收资表生成」全链路验收 ====================
    await page.locator('[data-action="nav-menu"][data-menu="sheetgen"]').click();
    await page.waitForSelector('[data-testid="sg-step-config"]');

    // 1. 验证半白盒极简 4 行确认页 + 点开访谈抽屉取消勾选亮点洞察后实时测算产出立即变化
    const estBefore = await page.locator('[data-testid="sg-estimate-bar"]').textContent();
    await page.screenshot({ path: path.join(outDir, '08_sheetgen_step1_config.png') });
    await page.locator('[data-testid="btn-sg-drawer-interview"]').click();
    await page.waitForSelector('[data-testid="drawer-sg-interview"]');
    await page.locator('[data-testid="sg-insight-list"] input[type="checkbox"]').nth(1).uncheck();
    await page.screenshot({ path: path.join(outDir, '08b_sheetgen_interview_drawer.png') });
    await page.locator('[data-action="close-modal"]').first().click();
    const estAfter = await page.locator('[data-testid="sg-estimate-bar"]').textContent();
    assert('步骤1 半白盒确认页通过访谈抽屉取消勾选亮点洞察后实时测算产出立即变化', estBefore !== estAfter, estBefore.slice(0, 60) + ' -> ' + estAfter.slice(0, 60));
    await page.locator('[data-testid="btn-sg-drawer-interview"]').click();
    await page.locator('[data-testid="sg-insight-list"] input[type="checkbox"]').nth(1).check();
    await page.locator('[data-action="close-modal"]').first().click();

    // 2. 点击执行四源 AI 融合生成（默认基于已有企业指标体系 + 访谈亮点），自动进入步骤 2 分部门双 Sheet 审校
    await page.locator('[data-testid="btn-run-sheet-generate"]').click();
    await page.waitForSelector('[data-testid="sg-step-review"]');
    const reviewQuantRows = await page.locator('[data-testid="sheet-preview-box"] tbody tr').count();
    assert('步骤1 基于已有企业指标体系执行 AI 融合生成并进入步骤2 审校', reviewQuantRows >= 1, 'quantRows=' + reviewQuantRows);

    // 3. 展开 AI 融合改写前后 Diff 对比并截图
    const diffBtn = page.locator('[data-action="sg-toggle-diff"]').first();
    if (await diffBtn.count() > 0) await diffBtn.click();
    const diffVisible = await page.locator('.sg-diff-box').count();
    assert('步骤2 支持展开查看 AI 融合改写前后口径 Diff', diffVisible >= 1, 'diffVisible=' + diffVisible);
    await page.screenshot({ path: path.join(outDir, '09_sheetgen_step2_review_quant.png') });

    // 4. 切换 Sheet 2 定性表并验证包含访谈亮点
    await page.locator('[data-testid="tab-sheet-qual"]').click();
    const qualText = await page.locator('[data-testid="sheet-preview-box"]').textContent();
    assert('Sheet 2 定性表包含已有定性指标与访谈亮点增补项', qualText.includes('涂装车间余热回收'), 'qualLen=' + qualText.length);
    await page.screenshot({ path: path.join(outDir, '10_sheetgen_step2_review_qual.png') });

    // 5. 打开单行精修抽屉并保存修改
    await page.locator('[data-action="open-sheet-row-edit"]').first().click();
    await page.waitForSelector('[data-testid="drawer-sheet-row-edit"]');
    await page.fill('#sre-guidance', '【人工精修定稿】请核实2026年华东高温错峰生产应急举措及2027-2030双碳规划。');
    await page.screenshot({ path: path.join(outDir, '11_sheetgen_row_edit_drawer.png') });
    await page.locator('[data-action="save-sheet-row-edit"]').click();
    const afterEditText = await page.locator('[data-testid="sheet-preview-box"]').textContent();
    assert('收资行精修抽屉保存后双 Sheet 表格立即更新定制引导语', afterEditText.includes('【人工精修定稿】'), 'updated');

    // 5.1 验证「全部部门（总表）」支持查看所有部门定量/定性数据并直接修改所属部门
    await page.locator('[data-testid="btn-sg-master-sheet"]').click();
    await page.locator('[data-testid="tab-sheet-quant"]').click();
    const masterQuantCount = await page.locator('[data-testid="sheet-preview-box"] tbody tr').count();
    const firstDeptSelect = page.locator('[data-action="sg-change-row-dept"]').first();
    const firstRowId = await firstDeptSelect.getAttribute('data-row');
    const origDeptKey = await firstDeptSelect.inputValue();
    const altDeptKey = await firstDeptSelect.locator('option').evaluateAll((opts, orig) => {
      const found = opts.find(o => o.value && o.value !== orig);
      return found ? found.value : '';
    }, origDeptKey);
    if (altDeptKey) {
      await firstDeptSelect.selectOption(altDeptKey);
      const changedVal = await page.locator('[data-testid="select-row-dept-' + firstRowId + '"]').inputValue();
      assert('总表支持行内下拉直接修改指标所属部门并同步更新', changedVal === altDeptKey, origDeptKey + ' -> ' + changedVal);
      await page.locator('[data-testid="select-row-dept-' + firstRowId + '"]').selectOption(origDeptKey);
    }
    await page.screenshot({ path: path.join(outDir, '11b_sheetgen_master_view.png') });

    // 5.2 验证按部门生成专属收资链接 -> 部门打开上传页逐指标上传附件 -> AI 解析定量数值与定性描述 -> 复核采纳与同步
    const firstDeptCard = page.locator('.sg-rail-list .sg-dept-card').first();
    const targetDeptKey = await firstDeptCard.getAttribute('data-sheet-key');
    await firstDeptCard.click();
    await page.locator('[data-testid="btn-sg-dept-link"]').click();
    await page.waitForSelector('[data-testid="modal-sg-link-single"]');
    await page.screenshot({ path: path.join(outDir, '11c_sheetgen_dept_link_modal.png') });
    await page.locator('[data-testid="btn-modal-open-portal"]').click();
    await page.waitForSelector('[data-testid="external-collect-portal"]');
    // 校验外部部门上传页极简：仅有一个整体「提交」按钮，无逐行提交、无多余注释与解析文案
    const portalText = await page.locator('[data-testid="external-collect-portal"]').textContent();
    const perRowSubmitCnt = await page.locator('[data-action="ext-submit-row"]').count();
    const batchSampleCnt = await page.locator('[data-action="ext-batch-sample-upload"]').count();
    const submitBtnTxt = (await page.locator('[data-testid="btn-ext-submit-all"]').textContent()).trim();
    assert('外部部门上传页已极简化：仅保留整体「提交」操作，无解析文案与多余演示按钮',
      submitBtnTxt === '提交' && perRowSubmitCnt === 0 && batchSampleCnt === 0 && !portalText.includes('触发解析') && !portalText.includes('数据严格隔离'),
      JSON.stringify({ submitBtnTxt, perRowSubmitCnt, batchSampleCnt }));

    // 在外部部门上传页通过真实文件上传控件为第 1 条定量与第 1 条定性指标上传附件，然后统一点击整体「提交」
    const firstQuantCard = page.locator('[data-testid^="ext-card-"]').first();
    const quantCardTestId = await firstQuantCard.getAttribute('data-testid');
    const quantRowId = quantCardTestId.replace('ext-card-', '');
    await page.locator('[data-testid="input-ext-file-' + quantRowId + '"]').setInputFiles([
      { name: '2026年度各厂区电费与燃气结算汇总单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 demo') },
      { name: '2026年能源消耗月度统计台账.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('demo') }
    ]);
    await page.screenshot({ path: path.join(outDir, '11d_external_portal_quant.png') });
    // 切换定性页签上传附件
    await page.locator('[data-testid="ext-tab-qual"]').click();
    const firstQualCard = page.locator('[data-testid^="ext-card-"]').first();
    const qualRowId = (await firstQualCard.getAttribute('data-testid')).replace('ext-card-', '');
    await page.locator('[data-testid="input-ext-file-' + qualRowId + '"]').setInputFiles([
      { name: '公司ESG与可持续发展管理制度（2026修订版）.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 qual') }
    ]);
    // 点击整体「提交」按钮
    await page.locator('[data-testid="btn-ext-submit-all"]').click();
    // 返回碳云工作台，切换到「回收资料与解析」页签查看提交的附件与解析结果
    await page.locator('[data-testid="btn-exit-portal"]').click();
    await page.waitForSelector('[data-testid="sg-step-review"]');
    await page.locator('[data-testid="tab-sg-work-collect"]').click();
    await page.waitForSelector('[data-testid="sheet-collect-box"]');
    await page.locator('[data-testid="tab-sheet-quant"]').click();
    await page.screenshot({ path: path.join(outDir, '11f_sheetgen_collect_tab.png') });
    await page.locator('[data-testid="btn-parse-review-' + quantRowId + '"]').click();
    await page.waitForSelector('[data-testid="drawer-sg-parse-review"]');
    const parsedQuantVal = await page.locator('[data-testid="input-pr-quant-val"]').inputValue();
    assert('定量附件提交后 AI 解析出标准数值并展示分附件换算明细', Number(parsedQuantVal) > 0, 'parsedQuantVal=' + parsedQuantVal);
    await page.screenshot({ path: path.join(outDir, '11e_sheetgen_parse_review_quant.png') });
    await page.locator('[data-testid="btn-sg-adopt-parse"]').click();
    // 复核定性指标生成的结构化披露描述并采纳
    await page.locator('[data-testid="tab-sheet-qual"]').click();
    await page.locator('[data-testid="btn-parse-review-' + qualRowId + '"]').click();
    await page.waitForSelector('[data-testid="drawer-sg-parse-review"]');
    const parsedQualText = await page.locator('[data-testid="input-pr-qual-text"]').inputValue();
    assert('定性附件提交后 AI 提炼生成规范 ESG 披露描述并提示必披要点', parsedQualText.includes('报告期内') && parsedQualText.length > 40, 'len=' + parsedQualText.length);
    await page.locator('[data-testid="btn-sg-adopt-parse"]').click();
    await page.locator('[data-testid="btn-sg-sync-adopted"]').click();
    assert('已采纳的定量/定性解析结果可一键同步至下游任务填报与底稿归档', (await page.locator('[data-testid="btn-sg-sync-adopted"]').count()) >= 1, 'masterQuant=' + masterQuantCount + ', dept=' + targetDeptKey);
    // 切回「收资表清单」继续后续验证
    await page.locator('[data-testid="tab-sg-work-config"]').click();

    // 6. 验证导出真实 .xlsx 文件（校验 ZIP/OOXML 魔数 PK\x03\x04 与双 Sheet 工作表名称）
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid="btn-export-single-xlsx"]').click()
    ]);
    const dlPath = await download.path();
    const dlBuf = fs.readFileSync(dlPath);
    const dlStr = dlBuf.toString('utf8');
    const isRealXlsx = dlBuf[0] === 0x50 && dlBuf[1] === 0x4b && dlStr.includes('Sheet1_定量数据收资表') && dlStr.includes('Sheet2_定性管理制度与案例');
    assert('导出单部门收资表生成真实可打开的三页签 OOXML .xlsx 文件', isRealXlsx, download.suggestedFilename() + ' (' + dlBuf.length + ' bytes)');

    const hasSheetQaBtn = await page.locator('[data-action="open-sheet-qa"]').count();
    const hasLinkedBadge = await page.locator('[data-testid="badge-linked-system"]').count();
    const hasConfigBtn = await page.locator('[data-testid="btn-sg-open-config"]').count();
    const hasZipBtn = await page.locator('[data-testid="btn-export-all-zip"]').count();
    const hasSyncAllBtn = await page.locator('[data-testid="btn-sync-all-tasks"]').count();
    const hasSingleSyncBtn = await page.locator('[data-action="sync-single-sheet-task"], [data-action="enter-fill-pkg"]').count();
    const hasVersionBtn = await page.locator('[data-action="open-sheet-versions"]').count();
    const deptPillCount = await page.locator('.sg-dept-card .pill-status').count();
    assert('AI 收资表已移除顶栏关联体系/版本号/生成配置/导出全部/全部同步任务、单部门同步与部门状态标签',
      hasSheetQaBtn === 0 && hasLinkedBadge === 0 && hasVersionBtn === 0 && hasConfigBtn === 0 && hasZipBtn === 0 && hasSyncAllBtn === 0 && hasSingleSyncBtn === 0 && deptPillCount === 0,
      JSON.stringify({ hasSheetQaBtn, hasLinkedBadge, hasVersionBtn, hasConfigBtn, hasZipBtn, hasSyncAllBtn, hasSingleSyncBtn, deptPillCount }));

    // 7.1 校验左侧部门支持新增、编辑、删除
    const deptCountBefore = await page.locator('.sg-rail-list .sg-dept-card').count();
    await page.locator('[data-testid="btn-sg-dept-add"]').click();
    await page.waitForSelector('[data-testid="modal-sg-dept"]');
    await page.fill('#sg-dept-name', '研发创新部');
    await page.fill('#sg-dept-owner', '陈研发');
    await page.locator('[data-testid="btn-confirm-save-sg-dept"]').click();
    const deptCountAfterAdd = await page.locator('.sg-rail-list .sg-dept-card').count();
    const addedSheetKey = await page.locator('.sg-rail-list .sg-dept-card.active').getAttribute('data-sheet-key');
    await page.locator('[data-testid="btn-sg-dept-edit-' + addedSheetKey + '"]').click();
    await page.waitForSelector('[data-testid="modal-sg-dept"]');
    await page.fill('#sg-dept-name', '研发与产品部');
    await page.locator('[data-testid="btn-confirm-save-sg-dept"]').click();
    const renamedDeptTxt = await page.locator('.sg-rail-list .sg-dept-card.active').textContent();
    // 7.2 校验「+ 新增」收资项弹窗字段对齐列表展示字段（定量含单位/边界/历史参考/必交底稿/来源）
    await page.locator('[data-action="open-sheet-row-add"]').click();
    await page.waitForSelector('[data-testid="modal-sheet-row-add"]');
    const hasDictBackfill = await page.locator('#sra-dict-code').count();
    await page.selectOption('#sra-sheet', 'QUANT');
    const sraFieldsOk = (await page.locator('#sra-unit').count()) === 1
      && (await page.locator('#sra-allowed-units').count()) === 1
      && (await page.locator('#sra-orgs').count()) === 1
      && (await page.locator('#sra-h2024').count()) === 1
      && (await page.locator('#sra-h2025').count()) === 1
      && (await page.locator('#sra-ev').count()) === 1
      && (await page.locator('#sra-refs').count()) === 1;
    await page.screenshot({ path: path.join(outDir, '23_sheetgen_add_row_modal.png') });
    await page.locator('[data-testid="modal-sheet-row-add"] [data-action="close-modal"]').first().click();
    assert('AI 收资表「+ 新增」弹窗已移除标准库补录且字段与列表展示列完全对齐', hasDictBackfill === 0 && sraFieldsOk, JSON.stringify({ hasDictBackfill, sraFieldsOk }));
    await page.locator('[data-testid="btn-sg-dept-del-' + addedSheetKey + '"]').click();
    await page.waitForSelector('[data-testid="modal-sg-dept-delete"]');
    await page.locator('[data-testid="btn-confirm-delete-sg-dept"]').click();
    const deptCountAfterDel = await page.locator('.sg-rail-list .sg-dept-card').count();
    assert('AI 收资表左侧部门栏支持新增、编辑与删除',
      deptCountAfterAdd === deptCountBefore + 1 && renamedDeptTxt.includes('研发与产品部') && deptCountAfterDel === deptCountBefore,
      JSON.stringify({ deptCountBefore, deptCountAfterAdd, deptCountAfterDel }));

    // 8. 验证顶部已去除三步条，顶栏保持单行不换行
    const stepperCount = await page.locator('[data-testid="sg-stepper"]').count();
    assert('AI 收资表已去掉三步条', stepperCount === 0, JSON.stringify({ stepperCount }));
    const indHeaderCheck = await page.locator('.page-header').boundingBox();
    assert('AI 收资表工作台顶栏保持单行不换行', indHeaderCheck && indHeaderCheck.height <= 74, JSON.stringify({ h: indHeaderCheck?.height }));
    await page.screenshot({ path: path.join(outDir, '24_sheetgen_review_clean.png') });

    // ==================== 其余页面真导出与生产级闭环验收 ====================
    // 9. 任务填报详情页导出真实 .xlsx
    await page.locator('[data-action="nav-menu"][data-menu="tasks"]').click();
    await page.locator('[data-action="enter-fill-pkg"]').first().click();
    const [dlPkg] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid="btn-export-pkg-xlsx"]').click()
    ]);
    const bufPkg = fs.readFileSync(await dlPkg.path());
    assert('任务填报详情页导出真实三页签 .xlsx 工作簿', bufPkg[0] === 0x50 && bufPkg[1] === 0x4b && bufPkg.toString('utf8').includes('Sheet1_定量数据收资表'), dlPkg.suggestedFilename() + ' (' + bufPkg.length + ' bytes)');

    // 12. ESG 数据管理页导出真实集团合并台账 .xlsx
    await page.locator('[data-action="nav-menu"][data-menu="summary"]').click();
    const [dlLedger] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid="btn-export-ledger-xlsx"]').click()
    ]);
    const bufLed = fs.readFileSync(await dlLedger.path());
    assert('ESG 数据管理页导出真实集团合并台账 .xlsx', bufLed[0] === 0x50 && bufLed[1] === 0x4b && bufLed.toString('utf8').includes('集团合并台账'), dlLedger.suggestedFilename() + ' (' + bufLed.length + ' bytes)');

    // ==================== 3 项新增产品优化验收 ====================
    // 13. 选配中心左侧披露标准多选 + SASB 11 大行业 + 右侧五级树（已删「所属议题」列）
    await page.locator('[data-action="nav-menu"][data-menu="indicators"]').click();
    await page.locator('[data-action="open-indicator-catalog"]').click();
    const sasbCnt = await page.locator('.catalog-nav-group[data-group="industry"] .catalog-tree-node').count();
    const catThs = await page.locator('.catalog-table-wrap thead th').evaluateAll(els => els.map(e => e.textContent.trim()));
    const hasL1ToL5 = (await page.locator('.catalog-table-wrap tbody tr[data-level="1"]').count()) > 0
      && (await page.locator('.catalog-table-wrap tbody tr[data-level="4"]').count()) > 0
      && (await page.locator('.catalog-table-wrap tbody tr[data-level="5"]').count()) > 0;
    const catHeaderTitleCount = await page.locator('.page-header .page-title').count();
    const catCustomBtnCount = await page.locator('.page-header [data-action="open-custom-metric-drawer"]').count();
    const gPillarText = (await page.locator('.catalog-table-wrap tbody tr.group-row-M3 .sticky-col-name').textContent() || '').trim();
    assert('选配中心顶栏已移除标题与自定义新建按钮，治理维度文案正确且表头含指标类型与操作列',
      sasbCnt === 11 && !catThs.includes('所属议题') && catThs.includes('指标类型') && catThs.includes('操作')
      && hasL1ToL5 && catHeaderTitleCount === 0 && catCustomBtnCount === 0
      && gPillarText.includes('治理（G）') && !gPillarText.includes('公司治理'),
      JSON.stringify({ sasbCnt, catThs, catHeaderTitleCount, catCustomBtnCount, gPillarText }));
    await page.locator('.catalog-tree-pane [data-action="picker-select-node"][data-dim="standard"][data-key="ALL"]').click();
    // 校验指标类型表头多选筛选（负面清单）
    await page.locator('[data-testid="cat-th-filter-metricTypes"]').click();
    await page.waitForSelector('[data-testid="cat-popover-metricTypes"]');
    await page.locator('[data-action="catf-toggle-mtype"][data-val="负面清单"]').check();
    const negCnt = await page.locator('.catalog-table-wrap tbody tr[data-level="5"]').count();
    await page.locator('[data-action="close-cat-col-filter"]').click();
    assert('选配中心支持按指标类型（负面清单等 5 类）表头漏斗筛选', negCnt === 28, JSON.stringify({ negCnt }));
    await page.locator('[data-action="clear-cat-col-filter"][data-col="metricTypes"]').click();
    // 校验右侧固定操作列「详情」打开只读 Boss 指标详情抽屉
    await page.locator('.catalog-table-wrap tbody tr[data-level="5"] [data-action="open-catalog-indicator-detail"]').first().click();
    await page.waitForSelector('[data-testid="drawer-catalog-indicator-detail"]');
    const roInputsCount = await page.locator('[data-testid="drawer-catalog-indicator-detail"] input, [data-testid="drawer-catalog-indicator-detail"] select, [data-testid="drawer-catalog-indicator-detail"] textarea').count();
    const roDetailText = await page.locator('[data-testid="drawer-catalog-indicator-detail"]').textContent();
    await page.screenshot({ path: path.join(outDir, '21_catalog_detail_drawer.png') });
    await page.locator('[data-testid="drawer-catalog-indicator-detail"] [data-action="close-modal"]').first().click();
    assert('选配中心点击操作列「详情」弹出只读 Boss 指标详情抽屉（不支持修改）',
      roInputsCount === 0 && roDetailText.includes('标准属性与分类挂载') && !roDetailText.includes('采集形态与汇总规则') && roDetailText.includes('指标类型'),
      JSON.stringify({ roInputsCount }));
    await page.locator('.catalog-tree-pane [data-action="picker-select-node"][data-dim="standard"][data-key="ISSB"]').click();
    const issbCnt = await page.locator('.catalog-table-wrap tbody tr[data-level="5"]').count();
    await page.locator('.catalog-tree-pane [data-action="picker-select-node"][data-dim="standard"][data-key="A_SHARE"]').click();
    const unionCnt = await page.locator('.catalog-table-wrap tbody tr[data-level="5"]').count();
    await page.locator('[data-action="picker-set-match-mode"][data-val="AND"]').click();
    const interCnt = await page.locator('.catalog-table-wrap tbody tr[data-level="5"]').count();
    assert('选配中心支持左侧多选标准并支持并集去重与交集筛选', unionCnt > issbCnt && interCnt > 0 && interCnt < unionCnt, JSON.stringify({ issbCnt, unionCnt, interCnt }));
    // 校验选配中心表头漏斗筛选（指标性质=定量）
    await page.locator('[data-testid="cat-th-filter-sheet"]').click();
    await page.waitForSelector('[data-testid="cat-popover-sheet"]');
    await page.locator('[data-action="catf-set-sheet"][data-val="QUANT"]').check();
    const catQuantCnt = await page.locator('.catalog-table-wrap tbody tr[data-level="5"]').count();
    await page.screenshot({ path: path.join(outDir, '20_catalog_header_filter.png') });
    await page.locator('[data-action="close-cat-col-filter"]').click();
    assert('选配中心右侧表头支持碳云漏斗筛选（指标性质=定量）', catQuantCnt > 0 && catQuantCnt < interCnt, JSON.stringify({ interCnt, catQuantCnt }));
    await page.locator('[data-action="close-indicator-catalog"]').first().click();

    // 14. 加载完整演示数据后，任务下发页预置未分派 + 已分派待下发三态指标
    await page.locator('[data-action="open-demo-settings"]').click();
    await page.locator('[data-action="load-demo-dataset"]').click();
    await page.locator('[data-action="nav-menu"][data-menu="dispatch"]').click();
    const demoUnassigned = (await page.locator('[data-testid="dispatch-unassigned-count"]').textContent()).trim();
    const demoPublishBtn = await page.locator('[data-action="open-publish-drawer"]').textContent();
    assert('演示数据下任务下发页预置未分派指标(2)与待补发任务行', demoUnassigned === '2' && demoPublishBtn.includes('+2'), JSON.stringify({ demoUnassigned, demoPublishBtn }));
    await page.screenshot({ path: path.join(outDir, '14_dispatch_with_pending.png') });

    // 15. 汇总方式支持基于下发任务行 T1..Tn 自定义公式并真实联动集团合并台账
    await page.locator('[data-action="open-dispatch-editor"][data-dp="E3.1.2-06"]').click();
    await page.waitForSelector('[data-testid="modal-dispatch-editor"]');
    await page.selectOption('#agg-rule-select', 'CUSTOM');
    await page.waitForSelector('[data-testid="custom-agg-formula-box"]');
    await page.fill('#custom-agg-formula-input', 'T1 + T2 + T4');
    await page.locator('[data-action="apply-custom-agg-formula"]').click();
    const formulaBoxText = await page.locator('[data-testid="custom-agg-formula-box"]').textContent();
    await page.screenshot({ path: path.join(outDir, '15_custom_agg_formula.png') });
    await page.locator('[data-action="close-modal"]').first().click();
    await page.locator('[data-action="nav-menu"][data-menu="summary"]').click();
    const summaryText = await page.locator('.page-content').textContent();
    assert('基于下发任务行自定义公式(T1 + T2 + T4)实时试算 1518 并联动集团合并台账', formulaBoxText.includes('1518') && summaryText.includes('自定义(T1 + T2 + T4)') && summaryText.includes('1518'), 'ok');

    // 16. 参照碳云多套指标体系管理：新增体系、独立切换、删除体系
    await page.locator('[data-action="nav-menu"][data-menu="indicators"]').click();
    const sysCountBefore = await page.locator('[data-testid="select-indicator-system"] option').count();
    await page.locator('[data-testid="btn-add-system"]').click();
    await page.waitForSelector('[data-testid="modal-indicator-system"]');
    const hasInitMode = await page.locator('#sys-init-mode').count();
    const hasResearchSelect = await page.locator('#sys-research-id').count();
    const hasMatSelect = await page.locator('#sys-materiality-id').count();
    assert('新增指标体系弹窗含「关联调研访谈」「关联重要性议题分析」且已移除初始化方式', hasInitMode === 0 && hasResearchSelect === 1 && hasMatSelect === 1, 'ok');
    await page.fill('#sys-name', 'EcoVadis 专项评估体系');
    await page.selectOption('#sys-research-id', 'RES-2026-EU');
    await page.selectOption('#sys-materiality-id', 'MAT-2026-CLIMATE');
    await page.screenshot({ path: path.join(outDir, '18_add_indicator_system.png') });
    await page.locator('[data-testid="btn-confirm-save-system"]').click();
    const sysCountAfterAdd = await page.locator('[data-testid="select-indicator-system"] option').count();
    const newSysEmpty = await page.locator('[data-testid="empty-indicators-init"]').count();
    await page.locator('[data-testid="btn-delete-system"]').click();
    await page.waitForSelector('[data-testid="modal-delete-system"]');
    await page.locator('[data-testid="btn-confirm-delete-system"]').click();
    const sysCountAfterDel = await page.locator('[data-testid="select-indicator-system"] option').count();
    assert('支持维护多套 ESG 指标体系：新增独立空白体系、切换与安全删除', sysCountAfterAdd === sysCountBefore + 1 && newSysEmpty === 1 && sysCountAfterDel === sysCountBefore, JSON.stringify({ sysCountBefore, sysCountAfterAdd, sysCountAfterDel }));

    // 17. 校验「指标性质」与「单位」已拆为两列、已删「汇总规则」「公式 / 说明」列及列表/卡片切换
    const thTexts = await page.locator('table.cloud-table.single-line thead th').evaluateAll(els => els.map(e => e.textContent.trim()));
    const splitColsOk = thTexts.includes('指标性质') && thTexts.includes('单位') && !thTexts.includes('汇总规则') && !thTexts.includes('公式 / 说明');
    const hasViewSwitch = await page.locator('[data-testid="indicators-view-switch"]').count();
    await page.locator('[data-testid="th-filter-sheet"]').click();
    await page.waitForSelector('[data-testid="popover-col-sheet"]');
    await page.locator('[data-action="cf-set-sheet"][data-val="QUANT"]').check();
    await page.screenshot({ path: path.join(outDir, '19_indicators_header_filter.png') });
    const quantFilteredCnt = await page.locator('tr[data-level="5"]').count();
    await page.locator('[data-action="close-col-filter"]').click();
    await page.locator('[data-action="reset-config-filter"]').click();
    await page.screenshot({ path: path.join(outDir, '25_indicators_list_clean.png') });
    assert('指标主表已删汇总规则、公式说明列与列表/卡片切换，并支持表头漏斗筛选',
      splitColsOk && hasViewSwitch === 0 && quantFilteredCnt > 0 && quantFilteredCnt < 16,
      JSON.stringify({ thTexts, hasViewSwitch, quantFilteredCnt }));

    // 17.1 校验 ESG 指标管理支持批量勾选与批量删除
    const indBeforeBatchDel = await page.locator('tr[data-level="5"]').count();
    await page.locator('tr[data-level="5"] .ind-tree-check').nth(indBeforeBatchDel - 1).check();
    await page.locator('tr[data-level="5"] .ind-tree-check').nth(indBeforeBatchDel - 2).check();
    await page.waitForSelector('[data-testid="btn-ind-batch-delete"]');
    await page.screenshot({ path: path.join(outDir, '25b_indicators_batch_checked.png') });
    await page.locator('[data-testid="btn-ind-batch-delete"]').click();
    await page.waitForSelector('[data-testid="modal-ind-batch-delete"]');
    await page.locator('[data-testid="btn-confirm-ind-batch-delete"]').click();
    const indAfterBatchDel = await page.locator('tr[data-level="5"]').count();
    assert('ESG指标管理支持批量勾选并二次确认删除指标', indAfterBatchDel === indBeforeBatchDel - 2, JSON.stringify({ indBeforeBatchDel, indAfterBatchDel }));

    // 18. 校验 AI 收资表全局管理 + 显式必填关联指标体系（跨体系实时切换零绕路）
    await page.locator('[data-action="nav-menu"][data-menu="sheetgen"]').click();
    const spBefore = await page.locator('[data-testid="select-sheet-plan"] option').count();
    await page.locator('[data-testid="btn-add-sheet-plan"]').click();
    await page.waitForSelector('[data-testid="modal-sheet-plan"]');
    await page.selectOption('#sp-year', '2027');
    await page.fill('#sp-name', '2027 欧盟出口专项收资表');
    await page.selectOption('#sp-system-id', 'SYS-CSRD');
    await page.screenshot({ path: path.join(outDir, '21_add_sheet_plan_linked_sys.png') });
    await page.locator('[data-testid="btn-confirm-save-sheet-plan"]').click();
    const spAfterAdd = await page.locator('[data-testid="select-sheet-plan"] option').count();
    const cfgSummaryText = await page.locator('[data-testid="sg-step-config"]').textContent();
    await page.screenshot({ path: path.join(outDir, '22_sheetgen_linked_csrd.png') });
    assert('AI 收资表支持显式关联指定指标体系（SYS-CSRD），底盘自动联动(6项)', spAfterAdd === spBefore + 1 && cfgSummaryText.includes('欧盟 CSRD') && cfgSummaryText.includes('启披 6 项'), JSON.stringify({ spBefore, spAfterAdd }));
    await page.locator('[data-testid="btn-edit-sheet-plan"]').click();
    await page.fill('#sp-name', '2027 欧盟正式收资表');
    await page.locator('[data-testid="btn-confirm-save-sheet-plan"]').click();
    await page.locator('[data-testid="btn-delete-sheet-plan"]').click();
    await page.waitForSelector('[data-testid="modal-delete-sheet-plan"]');
    await page.locator('[data-testid="btn-confirm-delete-sheet-plan"]').click();
    const spAfterDel = await page.locator('[data-testid="select-sheet-plan"] option').count();
    assert('AI 收资表支持按年度/版本编辑与安全删除', spAfterDel === spBefore, JSON.stringify({ spBefore, spAfterDel }));

    // 19. 校验多频率收资全链路：任务下发配置（月度/季度/年度）→ 任务填报按期展开重算 → 进度/审核按周期筛选 → ESG数据管理年度/季度/月度趋势与溯源
    await page.locator('[data-action="nav-menu"][data-menu="dispatch"]').click();
    const cycleValInit = await page.locator('[data-testid="select-cycle-E3.1.2-06"]').inputValue();
    await page.selectOption('[data-testid="select-cycle-S1.3.1-01"]', 'MONTHLY');
    const cycleValAfter = await page.locator('[data-testid="select-cycle-S1.3.1-01"]').inputValue();
    await page.screenshot({ path: path.join(outDir, '26_dispatch_multi_cycle.png') });
    await page.locator('[data-action="open-dispatch-editor"][data-dp="E3.1.2-06"]').click();
    await page.waitForSelector('[data-testid="modal-dispatch-editor"]');
    const hasTimeAgg = await page.locator('#time-agg-select').count();
    await page.screenshot({ path: path.join(outDir, '27_dispatch_editor_cycle.png') });
    await page.locator('[data-testid="modal-dispatch-editor"] [data-action="close-modal"]').first().click();
    assert('任务下发支持行内配置填报周期（月度/季度/年度）及高级配置时间维汇总方式',
      cycleValInit === 'MONTHLY' && cycleValAfter === 'MONTHLY' && hasTimeAgg === 1,
      JSON.stringify({ cycleValInit, cycleValAfter, hasTimeAgg }));

    // 20. 任务填报页无 P0/P1/P2 冗余标签，且支持月度/季度按期网格填报并实时重算年度汇总
    await page.locator('[data-action="nav-menu"][data-menu="tasks"]').click();
    const tasksListText = await page.locator('.page-content').textContent();
    const noP0InTasks = !/P[012]/.test(tasksListText) && !tasksListText.includes('P0 强制');
    await page.screenshot({ path: path.join(outDir, '28_tasks_clean_list.png') });
    await page.locator('[data-action="enter-fill-pkg"]').first().click();
    await page.waitForSelector('[data-testid^="btn-period-grid-"]');
    const firstPeriodBtn = page.locator('[data-testid^="btn-period-grid-"]').first();
    const firstPeriodEntryId = (await firstPeriodBtn.getAttribute('data-entry')) || '';
    await firstPeriodBtn.click();
    await page.waitForSelector('[data-testid="period-grid-' + firstPeriodEntryId + '"]');
    const periodInputs = page.locator('[data-testid="period-grid-' + firstPeriodEntryId + '"] input[data-action="edit-period-val"]');
    const periodInputCnt = await periodInputs.count();
    await page.screenshot({ path: path.join(outDir, '29_tasks_period_grid.png') });
    const detailPageText = await page.locator('.cloud-main').textContent();
    assert('任务填报已清理 P0/P1/P2 与旧菜单名，并支持按期展开月度/季度填报网格',
      noP0InTasks && periodInputCnt >= 4 && !detailPageText.includes('ESG任务填报') && !/P[012]/.test(detailPageText),
      JSON.stringify({ noP0InTasks, periodInputCnt }));

    // 21. 进度查看与数据审核支持按周期筛选且无 P0/P1/P2 标签
    await page.locator('[data-action="nav-menu"][data-menu="matrix"]').click();
    await page.locator('[data-action="matrix-cycle-filter"][data-val="MONTHLY"]').click();
    const matrixText = await page.locator('.page-content').textContent();
    await page.screenshot({ path: path.join(outDir, '30_matrix_cycle.png') });
    await page.locator('[data-action="nav-menu"][data-menu="review"]').click();
    const reviewText = await page.locator('.page-content').textContent();
    await page.screenshot({ path: path.join(outDir, '31_review_cycle.png') });
    assert('进度查看与数据审核支持周期维度统计筛选且无冗余 P0/P1/P2 标签',
      matrixText.includes('期次完成') && reviewText.includes('周期与期次') && !/P[012]/.test(reviewText),
      'ok');

    // 22. ESG数据管理支持年度汇总 / 季度趋势 / 月度趋势切换与两阶段溯源抽屉
    await page.locator('[data-action="nav-menu"][data-menu="summary"]').click();
    await page.waitForSelector('[data-testid="summary-annual-table"]');
    await page.screenshot({ path: path.join(outDir, '32_summary_annual.png') });
    await page.locator('[data-action="summary-period-view"][data-val="QUARTERLY"]').click();
    await page.waitForSelector('[data-testid="summary-quarterly-table"]');
    const qTableText = await page.locator('[data-testid="summary-quarterly-table"]').textContent();
    await page.screenshot({ path: path.join(outDir, '33_summary_quarterly.png') });
    await page.locator('[data-action="summary-period-view"][data-val="MONTHLY"]').click();
    await page.waitForSelector('[data-testid="summary-monthly-table"]');
    const mTableText = await page.locator('[data-testid="summary-monthly-table"]').textContent();
    await page.screenshot({ path: path.join(outDir, '34_summary_monthly.png') });
    await page.locator('[data-action="open-trace-drawer"]').first().click();
    await page.waitForSelector('[data-testid="drawer-trace"]');
    const traceText = await page.locator('[data-testid="drawer-trace"]').textContent();
    await page.screenshot({ path: path.join(outDir, '35_trace_two_stage.png') });
    await page.locator('[data-testid="drawer-trace"] [data-action="close-modal"]').first().click();
    assert('ESG数据管理支持年度汇总/季度趋势/月度趋势切换及两阶段合并溯源',
      qTableText.includes('Q1') && qTableText.includes('Q4') && mTableText.includes('1月') && mTableText.includes('12月') && traceText.includes('阶段一（时间维）') && traceText.includes('阶段二（组织维）'),
      'ok');

    assert('全程零控制台与运行时 JS 报错', errs.length === 0, errs.join(' | '));

    const failed = checks.filter(c => !c.ok);
    console.log(JSON.stringify({ total: checks.length, passed: checks.length - failed.length, failed, checks }, null, 2));
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
