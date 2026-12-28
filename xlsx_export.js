// 零依赖纯浏览器端 OOXML (.xlsx) 与标准 .zip 生成器
// 严格对齐阶段三《分部门定性/定量定制收资表》三页签结构：
//   1. 填报说明与口径
//   2. Sheet1_定量数据收资表
//   3. Sheet2_定性管理制度与案例

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const enc = new TextEncoder();

function u16(v) {
  return [v & 0xff, (v >>> 8) & 0xff];
}

function u32(v) {
  return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
}

function dosDateTime(date = new Date()) {
  const yr = Math.max(1980, date.getFullYear());
  const dosTime = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
  const dosDate = (((yr - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

export function buildZipBytes(files) {
  const { dosTime, dosDate } = dosDateTime();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = file.data instanceof Uint8Array ? file.data : enc.encode(String(file.data || ''));
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array([
      0x50, 0x4b, 0x03, 0x04,
      20, 0,
      0x00, 0x08, // UTF-8 filename flag
      0, 0, // store
      ...u16(dosTime),
      ...u16(dosDate),
      ...u32(crc),
      ...u32(size),
      ...u32(size),
      ...u16(nameBytes.length),
      0, 0
    ]);
    localParts.push(localHeader, nameBytes, dataBytes);

    const centralHeader = new Uint8Array([
      0x50, 0x4b, 0x01, 0x02,
      20, 0,
      20, 0,
      0x00, 0x08, // UTF-8 filename flag
      0, 0,
      ...u16(dosTime),
      ...u16(dosDate),
      ...u32(crc),
      ...u32(size),
      ...u32(size),
      ...u16(nameBytes.length),
      0, 0,
      0, 0,
      0, 0,
      0, 0,
      0, 0, 0, 0,
      ...u32(offset)
    ]);
    centralParts.push(centralHeader, nameBytes);

    offset += localHeader.length + nameBytes.length + size;
  }

  let centralSize = 0;
  for (const p of centralParts) centralSize += p.length;

  const endRecord = new Uint8Array([
    0x50, 0x4b, 0x05, 0x06,
    0, 0,
    0, 0,
    ...u16(files.length),
    ...u16(files.length),
    ...u32(centralSize),
    ...u32(offset),
    0, 0
  ]);

  const totalLen = offset + centralSize + endRecord.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(endRecord, pos);
  return out;
}

function xmlEsc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
}

function colLetters(idx) {
  let n = idx + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildWorksheetXml(rows, colWidths, freezeRow = 1) {
  const colsXml = colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const rowsXml = rows.map((row, rIdx) => {
    const rNum = rIdx + 1;
    const isHeader = rIdx === 0;
    const isTitleRow = row._style === 'title';
    const cells = (Array.isArray(row) ? row : row.cells).map((val, cIdx) => {
      const ref = colLetters(cIdx) + rNum;
      const styleId = isTitleRow ? 3 : isHeader ? 1 : (row._highlight ? 4 : 2);
      return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
    }).join('');
    const ht = isTitleRow ? 28 : isHeader ? 26 : 36;
    return `<row r="${rNum}" ht="${ht}" customHeight="1">${cells}</row>`;
  }).join('');

  const sheetViews = freezeRow > 0
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freezeRow}" topLeftCell="A${freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViews}
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="10"/><color rgb="FF1F2937"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font>
    <font><sz val="10"/><color rgb="FF111827"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="13"/><color rgb="FF004541"/><name val="Microsoft YaHei"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF006B63"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F4F1"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF5F3FF"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD1D5DB"/></left>
      <right style="thin"><color rgb="FFD1D5DB"/></right>
      <top style="thin"><color rgb="FFD1D5DB"/></top>
      <bottom style="thin"><color rgb="FFD1D5DB"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;
}

export function buildDeptWorkbookBytes({ companyName, reportYear, version, modeLabel, frameworksLabel, deptSheet, rows, orgs }) {
  const quantRows = rows.filter(r => r.sheetType === 'QUANT');
  const qualRows = rows.filter(r => r.sheetType === 'QUAL');

  // Sheet 0: 填报说明与口径
  const infoSheetRows = [
    { _style: 'title', cells: [`${companyName} ${reportYear} 年度 ESG 定制收资表（${deptSheet.deptName}）`, ''] },
    ['配置项目', '说明'],
    ['责任部门 / 对接人', `${deptSheet.deptName}（${deptSheet.owner || '待指定'}）`],
    ['收资表版本与生成模式', `${version} · ${modeLabel}`],
    ['适用披露准则与评级', frameworksLabel || '标准融合底表'],
    ['纳入合并范围组织边界', orgs.map(o => `${o.name}（${o.startMonth}~${o.endMonth}）`).join('；')],
    ['收资指标构成', `定量指标 ${quantRows.length} 项 · 定性收资项 ${qualRows.length} 项（其中 AI 访谈定制融合 ${rows.filter(r => r.aiModified || r.isCustomHighlight).length} 项）`],
    ['填报防错规范 1（单位锁定）', '请严格按「标准单位」或「允许切换单位」填报数字，严禁手写混填千克/吨或夹带文字；系统回传解析时自动按标准换算系数折算。'],
    ['填报防错规范 2（历史核对）', '表内已自动回填近两年历史参考值（2024/2025），若本年数据波动超过 ±50% 请在备注列说明客观原因。'],
    ['填报防错规范 3（底稿佐证）', '标记 P0 强制项与访谈承诺待补项（TODO-*）需同步提供「必交证明底稿」列要求的文件（PDF/台账/证书/照片）。'],
    ['填报防错规范 4（不适用确认）', '预判不适用的法定议题如无例外情况，请填写“确认不适用”并附对应合规证明（如工业园规划环评批复）作为 A 股第七条兜底依据。']
  ];

  // Sheet 1: 定量数据收资表（精准对齐需求文档表 2A）
  const quantHeader = [
    '指标编码',
    '指标名称',
    '优先级',
    '统计口径与填报提示（融合访谈已知背景）',
    '标准单位 / 允许切换单位',
    '填报边界（分基地/主体）',
    '历史参考值（2024 / 2025）',
    `${reportYear}年填报栏`,
    '必交证明底稿',
    '生成来源与条款依据'
  ];
  const quantSheetRows = [
    quantHeader,
    ...quantRows.map(r => {
      const unitsText = r.allowedUnits && r.allowedUnits.length > 1
        ? `${r.stdUnit || '-'}（可选：${r.allowedUnits.join(' / ')}）`
        : (r.stdUnit || '-');
      const boundaryText = (r.orgScope && r.orgScope.length > 0)
        ? r.orgScope.map(o => o.name).join(' / ')
        : '全集团统筹';
      const fillSlots = (r.orgScope && r.orgScope.length > 1)
        ? r.orgScope.map(o => `${o.name}：[待填]`).join('\n')
        : (r.fillHint || '[待填]');
      const histText = `2024: ${r.history2024 || '-'}\n2025: ${r.history2025 || '-'}`;
      const prioLabel = r.priority === 'P0' ? 'P0 强制' : r.priority === 'HIGHLIGHT' ? '年度亮点' : r.priority === 'P1' ? 'P1 重要' : 'P2 常规';
      return {
        _highlight: !!(r.aiModified || r.isCustomHighlight),
        cells: [
          r.dpCode,
          r.name,
          prioLabel,
          r.guidance || r.baseGuidance || '',
          unitsText,
          boundaryText,
          histText,
          fillSlots,
          (r.requiredEvidences || []).join('；'),
          `${r.sourceLabel || '映射主表'}\n${r.sourceRefs || ''}`.trim()
        ]
      };
    })
  ];

  // Sheet 2: 定性管理、制度与案例收资表（精准对齐需求文档表 2B）
  const qualHeader = [
    '收资项编码',
    '定性收资项',
    '优先级',
    '不适用预判',
    '具体采集要点与填报引导（融合阶段一访谈重点与已知信息）',
    `${reportYear}年回复与确认栏`,
    '需补充上传的证明/素材文件',
    '生成来源与条款依据'
  ];
  const qualSheetRows = [
    qualHeader,
    ...qualRows.map(r => {
      const prioLabel = r.priority === 'P0' ? 'P0 强制' : r.priority === 'HIGHLIGHT' ? '年度专题' : r.priority === 'P1' ? 'P1 重要' : '第七条说明';
      return {
        _highlight: !!(r.aiModified || r.isCustomHighlight || r.naPrejudgment),
        cells: [
          r.dpCode,
          r.name,
          prioLabel,
          r.naPrejudgment ? '访谈预判不适用（请勾选确认并附依据）' : '适用',
          r.guidance || r.baseGuidance || '',
          r.naPrejudgment ? '[请确认是否无例外情况]' : '[请填写管理举措/进展/案例详情]',
          (r.requiredEvidences || []).join('；'),
          `${r.sourceLabel || '映射主表'}\n${r.sourceRefs || ''}`.trim()
        ]
      };
    })
  ];

  const sheet1Xml = buildWorksheetXml(infoSheetRows, [28, 72], 0);
  const sheet2Xml = buildWorksheetXml(quantSheetRows, [16, 26, 12, 46, 22, 24, 20, 26, 32, 26], 1);
  const sheet3Xml = buildWorksheetXml(qualSheetRows, [16, 28, 12, 24, 52, 28, 34, 26], 1);

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="填报说明与口径" sheetId="1" r:id="rId1"/>
    <sheet name="Sheet1_定量数据收资表" sheetId="2" r:id="rId2"/>
    <sheet name="Sheet2_定性管理制度与案例" sheetId="3" r:id="rId3"/>
  </sheets>
</workbook>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildZipBytes([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1Xml },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2Xml },
    { name: 'xl/worksheets/sheet3.xml', data: sheet3Xml }
  ]);
}

export function triggerBinaryDownload(bytes, fileName, mimeType) {
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 800);
}

// 通用多工作表 OOXML .xlsx 构建器（供集团合并台账与底稿索引共用）
export function buildMultiSheetWorkbookBytes(sheets) {
  const contentTypesOverrides = sheets.map((_, i) =>
    `  <Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('\n');
  const sheetEntries = sheets.map((s, i) =>
    `    <sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
  ).join('\n');
  const relEntries = sheets.map((_, i) =>
    `  <Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
  ).join('\n');
  const styleRelId = sheets.length + 1;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${contentTypesOverrides}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
${sheetEntries}
  </sheets>
</workbook>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
${relEntries}
  <Relationship Id="rId${styleRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const files = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
    { name: 'xl/styles.xml', data: buildStylesXml() }
  ];
  sheets.forEach((s, i) => {
    files.push({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: buildWorksheetXml(s.rows, s.colWidths, s.freezeRow ?? 1)
    });
  });
  return buildZipBytes(files);
}

export function buildLedgerWorkbookBytes({ companyName, reportYear, rows, snapshotVersion }) {
  const ledgerRows = [
    ['指标编码', '指标名称', '维度', '集团合并值', '标准单位', '上年值(2025)', '同比变化', '计算公式', '计算状态', '边界与周期校验', '参考准则'],
    ...rows.map(r => [
      r.metricCode,
      r.name,
      r.pillar,
      r.value !== null ? String(r.value) : '待补底数',
      r.stdUnit || '',
      r.history2025 ? String(r.history2025) : '-',
      r.yoyPct !== null ? `${r.yoyPct >= 0 ? '+' : ''}${r.yoyPct}%` : '-',
      r.formulaText || '',
      r.calcStatus === 'COMPLETE' ? '已完成' : r.calcStatus === 'PARTIAL' ? `待审(${r.pendingCount})` : '阻塞',
      (r.missingOrgs.length === 0 && r.missingMonths.length === 0) ? '完整' : [...r.missingOrgs.map(o => '漏报主体:' + o), ...r.missingMonths.map(m => '漏报月:' + m)].join('；'),
      (r.clauses || []).join(' / ')
    ])
  ];

  const traceRows = [
    ['集团指标编码', '集团指标名称', '核算与穿透溯源明细'],
    ...rows.map(r => [r.metricCode, r.name, (r.traceLines || []).join('\n') || '暂无明细'])
  ];

  const metaRows = [
    { _style: 'title', cells: [`${companyName} ${reportYear} 年度 ESG 集团合并口径指标台账`, ''] },
    ['项目', '说明'],
    ['报告主体', companyName],
    ['披露周期', reportYear],
    ['快照版本', snapshotVersion || '实时试算版'],
    ['指标总数', String(rows.length)]
  ];

  return buildMultiSheetWorkbookBytes([
    { name: '集团合并台账', rows: ledgerRows, colWidths: [16, 28, 8, 16, 12, 14, 12, 34, 14, 28, 26], freezeRow: 1 },
    { name: '核算溯源明细', rows: traceRows, colWidths: [16, 28, 70], freezeRow: 1 },
    { name: '台账说明', rows: metaRows, colWidths: [20, 56], freezeRow: 0 }
  ]);
}

export function buildEvidenceArchiveZipBytes({ companyName, reportYear, evidences }) {
  const indexRows = [
    ['规范归档文件名', '原始文件名', '单据类别', '归属主体', '责任部门', '统计期间', '核验状态', '关键抽取数值', '证书有效期', '页码定位'],
    ...evidences.map(ev => [
      ev.stdFileName || '待归档',
      ev.origFileName || '',
      ev.docCategory || '',
      ev.orgName || '',
      ev.deptName || '',
      ev.periodStart ? `${ev.periodStart} ~ ${ev.periodEnd}` : '',
      ev.verifyStatus === 'PASS' ? '有效' : ev.verifyStatus === 'EXPIRED' ? '已过期' : '待核验',
      ev.extractedValue ? `${ev.extractedValue} ${ev.extractedUnit || ''}`.trim() : '',
      ev.certValidUntil || '单据类/长期有效',
      `第 ${ev.pageNo || 1} 页`
    ])
  ];

  const indexXlsx = buildMultiSheetWorkbookBytes([
    { name: '原始底稿证据索引', rows: indexRows, colWidths: [42, 30, 14, 18, 16, 20, 12, 18, 16, 12], freezeRow: 1 }
  ]);

  const files = [
    { name: `00_${companyName.slice(0, 4)}_${reportYear}_原始底稿证据索引.xlsx`, data: indexXlsx }
  ];

  evidences.forEach((ev, idx) => {
    const folder = ev.inboxState === 'ARCHIVED' ? (ev.deptName || '已归档') : '待归档收件箱';
    const baseName = (ev.stdFileName || ev.origFileName || `底稿_${idx + 1}`).replace(/\.[^.]+$/, '');
    const manifest = [
      `规范文件名：${ev.stdFileName || '待挂载重命名'}`,
      `原始文件名：${ev.origFileName || ''}`,
      `单据类别：${ev.docCategory || ''}`,
      `归属主体/部门：${ev.orgName || ''} / ${ev.deptName || ''}`,
      `统计期间：${ev.periodStart || ''} ~ ${ev.periodEnd || ''}`,
      `核验状态：${ev.verifyStatus || ''}`,
      `关键核验值：${ev.extractedValue || ''} ${ev.extractedUnit || ''}`,
      `有效期：${ev.certValidUntil || '长期有效/单据类'}`,
      `原件溯源定位：第 ${ev.pageNo || 1} 页`
    ].join('\n');
    files.push({ name: `${folder}/${baseName}_审计凭证索引.txt`, data: manifest });
  });

  return buildZipBytes(files);
}
