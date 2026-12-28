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

    // 0. 校验菜单顺序：「ESG指标体系管理」位于第一位，「AI 收资表生成」位于其下方；且无指标体系时 AI 收资表先引导建体系
    const menuOrder = await page.locator('.sider-sublist .sider-item').evaluateAll(els => els.map(e => e.dataset.menu));
    assert('左侧菜单顺序正确：AI 收资表生成位于 ESG指标体系管理 下方', menuOrder[0] === 'indicators' && menuOrder[1] === 'sheetgen', JSON.stringify(menuOrder.slice(0, 4)));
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
    await page.locator('[data-action="toggle-ai-gen-upstream"]').click();
    const upstreamBannerTxt = await page.locator('[data-testid="ai-gen-upstream-banner"]').textContent();
    const previewUpTxt = await page.locator('[data-testid="ai-gen-preview-count"]').textContent();
    await page.screenshot({ path: path.join(outDir, '17_ai_gen_with_upstream.png') });
    assert('AI 一键生成指标体系双模式弹窗：无阶段一/二需勾选合规与评级，有阶段一/二自动带入确认', btnDisabledEmpty && previewManualTxt.includes('预计生成') && upstreamBannerTxt.includes('已自动带入') && previewUpTxt.includes('预计生成'), JSON.stringify({ previewManualTxt, previewUpTxt }));
    await page.locator('[data-action="close-modal"]').first().click();

    await page.locator('[data-testid="empty-indicators-init"] [data-action="open-indicator-catalog"]').click();
    await page.waitForSelector('[data-testid="indicator-catalog-page"]');
    await page.locator('[data-action="picker-select-node"][data-dim="standard"][data-key="ISSB"]').click();
    const boxes = page.locator('.catalog-table-wrap tbody tr[data-level="5"] input[type="checkbox"]');
    for (let i = 0; i < 6; i++) await boxes.nth(i).check();
    await page.locator('[data-action="confirm-add-catalog-metrics"]').click();
    const l5 = await page.locator('tr[data-level="5"]').count();
    assert('选配 6 项指标后企业指标体系立即按五级树展示', l5 === 6, 'l5=' + l5);

    // 校验自定义新建指标表单与 Boss 后台字段对齐及联动
    await page.locator('[data-action="open-custom-metric-drawer"]').click();
    await page.waitForSelector('[data-testid="drawer-custom-metric"]');
    await page.fill('#boss-ind-businessCode', 'E3.9.1-01');
    await page.fill('#boss-ind-name', '工业用水循环利用率');
    await page.selectOption('#boss-ind-unitType', '3');
    const unitVal = await page.inputValue('#boss-ind-unit');
    const yearSumVal = await page.inputValue('#boss-ind-yearSummary');
    const subSumVal = await page.inputValue('#boss-ind-subCompanySummary');
    assert('选择百分比单位时自动锁定单位为%且年度/子公司汇总置为不汇总（对齐Boss校验）', unitVal === '%' && yearSumVal === '2' && subSumVal === '1', JSON.stringify({ unitVal, yearSumVal, subSumVal }));
    await page.selectOption('#boss-ind-fillWay', '1');
    await page.fill('#boss-ind-formula', '循环利用水量 ÷ 总工业用水量 × 100%');
    await page.screenshot({ path: path.join(outDir, '06_custom_metric_boss_fields.png') });
    await page.locator('[data-action="confirm-create-custom-metric"]').click();
    const l5AfterCustom = await page.locator('tr[data-level="5"]').count();
    assert('按 Boss 字段新建自定义指标后成功加入企业指标体系', l5AfterCustom === 7, 'l5=' + l5AfterCustom);

    await page.locator('[data-action="open-indicator-edit"][data-dp="E3.9.1-01"]').click();
    await page.waitForSelector('[data-testid="drawer-indicator-edit"]');
    await page.screenshot({ path: path.join(outDir, '07_indicator_edit_boss_fields.png') });
    await page.locator('[data-action="close-modal"]').first().click();

    await page.locator('[data-action="nav-menu"][data-menu="tasks"]').click();
    const tasksEmpty = await page.locator('[data-testid="empty-tasks-init"]').count();
    assert('指标与任务包彻底解耦：选完指标未下发前 ESG任务填报为空态', tasksEmpty === 1, 'tasksEmpty=' + tasksEmpty);

    await page.locator('[data-action="nav-menu"][data-menu="dispatch"]').click();
    await page.waitForSelector('[data-testid="dispatch-assign-tab"]');
    const dispRows = await page.locator('tbody tr').count();
    assert('任务下发页展示全部 7 项待分派指标', dispRows === 7, 'dispRows=' + dispRows);

    const dBoxes = page.locator('tbody input[type="checkbox"]');
    for (let i = 0; i < 3; i++) await dBoxes.nth(i).check();
    await page.waitForSelector('[data-testid="batch-assign-bar"]');
    await page.screenshot({ path: path.join(outDir, '01_dispatch_batch_assign.png') });
    await page.locator('[data-action="confirm-batch-assign"]').click();

    await page.locator('[data-action="dispatch-auto-assign-all"]').click();
    const unassignedTile = await page.locator('.summary-tile-val').first().textContent();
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
    const unassAfterAdd = await page.locator('.summary-tile-val').first().textContent();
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

    // 7. 验证填报端 AI 口径问答助手
    await page.locator('[data-action="open-sheet-qa"]').click();
    await page.waitForSelector('[data-testid="drawer-sheet-qa"]');
    await page.locator('[data-action="ask-sheet-qa-quick"]').nth(2).click();
    const qaText = await page.locator('[data-testid="sheet-qa-stream"]').textContent();
    assert('填报端 AI 口径问答助手结合企业真实组织边界（常州5月投产）精准答复', qaText.includes('常州') && qaText.includes('2026-05'), 'qaLen=' + qaText.length);
    await page.locator('[data-action="close-modal"]').first().click();

    // 8. 切换到步骤 3 交付分发页并验证版本历史与真同步至路径二
    await page.locator('[data-action="sg-switch-step"][data-val="deliver"]').click();
    await page.waitForSelector('[data-testid="sg-step-deliver"]');
    await page.screenshot({ path: path.join(outDir, '12_sheetgen_step3_deliver.png') });
    await page.locator('[data-testid="btn-sync-all-tasks"]').click();
    const tasksAfterSync = await page.locator('.task-row-card').count();
    assert('步骤3 一键同步至路径二在线任务真实写入任务包与填报条目', tasksAfterSync >= 4, 'tasksAfterSync=' + tasksAfterSync);

    // ==================== 其余页面真导出与生产级闭环验收 ====================
    // 9. 任务下发页导出分部门真 .zip
    await page.locator('[data-action="nav-menu"][data-menu="dispatch"]').click();
    const [dlDispatch] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid="btn-export-dispatch-zip"]').click()
    ]);
    const bufDisp = fs.readFileSync(await dlDispatch.path());
    assert('任务下发页导出真实分部门收资表 .zip 压缩包', bufDisp[0] === 0x50 && bufDisp[1] === 0x4b && dlDispatch.suggestedFilename().endsWith('.zip'), dlDispatch.suggestedFilename() + ' (' + bufDisp.length + ' bytes)');

    // 10. 任务填报详情页导出真实 .xlsx
    await page.locator('[data-action="nav-menu"][data-menu="tasks"]').click();
    await page.locator('[data-action="enter-fill-pkg"]').first().click();
    const [dlPkg] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid="btn-export-pkg-xlsx"]').click()
    ]);
    const bufPkg = fs.readFileSync(await dlPkg.path());
    assert('任务填报详情页导出真实三页签 .xlsx 工作簿', bufPkg[0] === 0x50 && bufPkg[1] === 0x4b && bufPkg.toString('utf8').includes('Sheet1_定量数据收资表'), dlPkg.suggestedFilename() + ' (' + bufPkg.length + ' bytes)');

    // 11. 原始底稿证据库导出真实审计底稿 .zip
    await page.locator('[data-action="nav-menu"][data-menu="evidences"]').click();
    await page.locator('[data-action="open-upload-evidence"]').click();
    await page.fill('#up-ev-name', '苏州基地_2026年供电局电费结算单.pdf');
    await page.locator('[data-action="confirm-upload-evidence"]').click();
    const [dlEv] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid="btn-export-evidence-zip"]').click()
    ]);
    const bufEv = fs.readFileSync(await dlEv.path());
    assert('原始底稿证据库打包下载真实审计底稿 .zip（含索引表）', bufEv[0] === 0x50 && bufEv[1] === 0x4b && bufEv.toString('utf8').includes('原始底稿证据索引.xlsx'), dlEv.suggestedFilename() + ' (' + bufEv.length + ' bytes)');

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
    assert('选配中心适用行业为 SASB 11 大类，右侧按五级树展示且已删除「所属议题」列', sasbCnt === 11 && !catThs.includes('所属议题') && hasL1ToL5, JSON.stringify({ sasbCnt, catThs }));
    await page.locator('.catalog-tree-pane [data-action="picker-select-node"][data-dim="standard"][data-key="ALL"]').click();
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
    const demoUnassigned = (await page.locator('.summary-tile-val').first().textContent()).trim();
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

    // 17. 校验「指标性质」与「单位」已拆为两列，且支持碳云表头漏斗筛选
    const thTexts = await page.locator('table.cloud-table.single-line thead th').evaluateAll(els => els.map(e => e.textContent.trim()));
    const splitColsOk = thTexts.includes('指标性质') && thTexts.includes('单位');
    await page.locator('[data-testid="th-filter-sheet"]').click();
    await page.waitForSelector('[data-testid="popover-col-sheet"]');
    await page.locator('[data-action="cf-set-sheet"][data-val="QUANT"]').check();
    await page.screenshot({ path: path.join(outDir, '19_indicators_header_filter.png') });
    const quantFilteredCnt = await page.locator('tr[data-level="5"]').count();
    await page.locator('[data-action="close-col-filter"]').click();
    assert('指标体系表拆分为「指标性质」与「单位」两列并支持碳云表头漏斗筛选', splitColsOk && quantFilteredCnt > 0 && quantFilteredCnt < 16, JSON.stringify({ thTexts: thTexts.slice(0, 6), quantFilteredCnt }));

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
    const linkedBadge = await page.locator('[data-testid="badge-linked-system"]').textContent();
    await page.screenshot({ path: path.join(outDir, '22_sheetgen_linked_csrd.png') });
    assert('AI 收资表支持显式关联指定指标体系（SYS-CSRD），页头直显归属且底盘自动联动(6项)', spAfterAdd === spBefore + 1 && linkedBadge.includes('欧盟 CSRD') && linkedBadge.includes('（6）'), JSON.stringify({ spBefore, spAfterAdd, linkedBadge }));
    await page.locator('[data-testid="btn-edit-sheet-plan"]').click();
    await page.fill('#sp-name', '2027 欧盟正式收资表');
    await page.locator('[data-testid="btn-confirm-save-sheet-plan"]').click();
    await page.locator('[data-testid="btn-delete-sheet-plan"]').click();
    await page.waitForSelector('[data-testid="modal-delete-sheet-plan"]');
    await page.locator('[data-testid="btn-confirm-delete-sheet-plan"]').click();
    const spAfterDel = await page.locator('[data-testid="select-sheet-plan"] option').count();
    assert('AI 收资表支持按年度/版本编辑与安全删除', spAfterDel === spBefore, JSON.stringify({ spBefore, spAfterDel }));

    assert('全程零控制台与运行时 JS 报错', errs.length === 0, errs.join(' | '));

    const failed = checks.filter(c => !c.ok);
    console.log(JSON.stringify({ total: checks.length, passed: checks.length - failed.length, failed, checks }, null, 2));
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
