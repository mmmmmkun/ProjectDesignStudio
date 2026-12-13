const { excelDate } = require('./dates.cjs')
const { tr } = require('./locale.cjs')
// 单表 OOXML 交换。只读已知数据部件，不启动 Excel，也不执行公式。
const { zipSync, unzipSync, strToU8 } = require('fflate')
const { SaxesParser } = require('saxes')
const { sha256 } = require('@noble/hashes/sha256')
const { bytesToHex } = require('@noble/hashes/utils')
const randomUUID = () => crypto.randomUUID()
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'
const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const sha = (x) => bytesToHex(sha256(strToU8(JSON.stringify(x))))
const must = (ok, msg) => {
  if (!ok) throw Error(msg)
}
function letter(n) {
  let s = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
function xml(v) {
  must(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v), tr('xlControl'))
  must(v.length <= 32767, tr('xlLength'))
  return v
    .replace(/_x[0-9a-f]{4}_/gi, (m) => '_x005F_' + m.slice(1))
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\r', '&#13;')
}
const decode = (s) => s.replace(/_x([a-fA-F0-9]{4})_/g, (_, v) => String.fromCharCode(parseInt(v, 16)))
const sheetTitle = (t) =>
  Array.from(t.name.replace(/[\\/*?:[\]']/g, '_'))
    .slice(0, 30)
    .join('') || '条目'
function table(doc, id) {
  const g = doc.data.groups.find((x) => x.sheets.some((t) => t.id === id))
  must(g, tr('xlTab'))
  const t = g.sheets.find((x) => x.id === id)
  const shape = sha(
    t.cols.map((c) => [
      c.id,
      c.name,
      c.type,
      c.multi,
      c.options,
      c.icons || false,
      ...(c.type === 'date' ? [!!c.defaultToday] : []),
    ])
  )
  const revision = sha(t.rows.map((r) => [r.id, ...t.cols.map((c) => r.data[c.id])]))
  return {
    t,
    header: [
      '序号',
      ...t.cols.map((c) => c.name),
      'GDS1|' + [doc.projectId, g.id, t.id, shape, revision].join('|'),
    ],
  }
}
function display(c, v) {
  if (c.type === 'article') return v?.title || ''
  if (c.type === 'image') return v?.name || ''
  if (c.type === 'bool') return v ? '是' : '否'
  if (c.type === 'tag') return v.some((x) => /[、\[\]]/.test(x)) ? JSON.stringify(v) : v.join('、')
  return v
}
function exportSheet(doc, id) {
  const { t, header } = table(doc, id)
  must(header.length <= 16384 && t.rows.length < 1048576, tr('xlLimits'))
  const files = {}
  function add(name, body) {
    files[name] = strToU8(decl + body)
  }
  add(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
  )
  add(
    '_rels/.rels',
    '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>'
  )
  add(
    'xl/workbook.xml',
    '<workbook xmlns="' +
      spreadsheet +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="' +
      xml(sheetTitle(t)) +
      '" sheetId="1" r:id="rId1"/></sheets></workbook>'
  )
  add(
    'xl/_rels/workbook.xml.rels',
    '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' +
      rel +
      '/styles" Target="styles.xml"/></Relationships>'
  )
  const fonts = ['24354C', 'FFFFFF']
    .map(
      (v, i) =>
        '<font>' +
        (i ? '<b/>' : '') +
        '<sz val="11"/><color rgb="FF' +
        v +
        '"/><name val="Microsoft YaHei"/></font>'
    )
    .join('')
  const fills = ['none', 'gray125', '355785', 'EDF3FA', 'FFFFFF', 'F4F1EC']
    .map((v) =>
      v.length === 6
        ? '<fill><patternFill patternType="solid"><fgColor rgb="FF' +
          v +
          '"/><bgColor indexed="64"/></patternFill></fill>'
        : '<fill><patternFill patternType="' + v + '"/></fill>'
    )
    .join('')
  const xf = (font, fill, fmt = 0, center = false) =>
    '<xf numFmtId="' +
    fmt +
    '" fontId="' +
    font +
    '" fillId="' +
    fill +
    '" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1" applyNumberFormat="1"><alignment vertical="center" horizontal="' +
    (center ? 'center' : 'left') +
    '" wrapText="1"/></xf>'
  const styles = [
    xf(0, 0),
    xf(1, 2, 0, true),
    xf(0, 3, 49),
    xf(0, 4, 49),
    xf(0, 3, 0, true),
    xf(0, 4, 0, true),
    xf(0, 5, 49),
  ]
  add(
    'xl/styles.xml',
    '<styleSheet xmlns="' +
      spreadsheet +
      '"><fonts count="2">' +
      fonts +
      '</fonts><fills count="6">' +
      fills +
      '</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">' +
      styles.join('') +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
  )
  const widths = [9, ...t.cols.map((c) => Math.min(64, Math.max(14, Math.round(c.width / 8)))), 15]
  const cols = widths
    .map(
      (w, i) =>
        '<col min="' +
        (i + 1) +
        '" max="' +
        (i + 1) +
        '" width="' +
        w +
        '" customWidth="1" ' +
        (i === widths.length - 1 ? 'hidden="1"' : '') +
        '/>'
    )
    .join('')
  function line(values, n) {
    let out = '<row r="' + n + '" ht="' + (n === 1 ? 28 : 24) + '" customHeight="1">'
    values.forEach((v, i) => {
      const ref = letter(i + 1) + n,
        type = t.cols[i - 1]?.type
      const style =
        n === 1 ? 1 : type === 'image' || type === 'article' ? 6 : (!i || type === 'num' ? 4 : 2) + (n % 2)
      out += '<c r="' + ref + '" s="' + style + '"'
      if (typeof v === 'number') out += '><v>' + v + '</v></c>'
      else out += ' t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>'
    })
    return out + '</row>'
  }
  const rows = t.rows.map((r, i) =>
    line([i + 1, ...t.cols.map((c) => display(c, r.data[c.id])), r.id], i + 2)
  )
  add(
    'xl/worksheets/sheet1.xml',
    '<worksheet xmlns="' +
      spreadsheet +
      '"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>' +
      cols +
      '</cols><sheetData>' +
      line(header, 1) +
      rows.join('') +
      '</sheetData></worksheet>'
  )
  must(Object.values(files).reduce((n, v) => n + v.length, 0) <= 96 * 1024 * 1024, tr('xlSplit'))
  const bytes = zipSync(files, { level: 5 })
  must(bytes.length <= 32 * 1024 * 1024, tr('xlSize'))
  return bytes
}
// 严格拒绝活动内容、公式、未知关系、额外工作表与不属于模板的部件。
function parse(bytes, report) {
  const names = new Set()
  let size = 0
  const entries = unzipSync(bytes, {
    filter: (e) => {
      const n = e.name
      must(!names.has(n) && names.size < 40, tr('xlParts'))
      names.add(n)
      must(
        /^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/(?:app|core|custom)\.xml|xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml|calcChain\.xml|theme\/theme1\.xml|sharedStrings\.xml|worksheets\/sheet1\.xml))$/.test(
          n
        ),
        tr('xlSingle') + n
      )
      must((size += e.originalSize) <= 96 * 1024 * 1024, tr('xlLarge'))
      return true
    },
  })
  for (const n of [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/worksheets/sheet1.xml',
  ])
    must(entries[n], tr('xlMissing'))
  const strings = [],
    grid = new Map(),
    sheets = []
  const formulas = new Set([
    'f',
    'formula',
    'formula1',
    'formula2',
    'definedName',
    'calculatedColumnFormula',
    'totalsRowFormula',
    'externalReferences',
    'oleObjects',
    'dataValidations',
    'conditionalFormatting',
    'hyperlinks',
    'mergeCells',
    'connections',
    'externalLink',
    'ddeLink',
  ])
  let epoch1904 = false
  let sheetRel = '',
    linkId = '',
    bookRel = false
  for (const name of Object.keys(entries).sort()) {
    const sheet = name === 'xl/worksheets/sheet1.xml',
      shared = name === 'xl/sharedStrings.xml'
    const p = new SaxesParser({ xmlns: true })
    let cell = null,
      row = 0,
      buffer = '',
      inSi = false,
      lastRow = 0,
      field = '',
      rph = 0
    p.on('doctype', () => {
      throw Error(tr('xlXml'))
    })
    p.on('opentag', (node) => {
      const tag = node.local,
        A = (a) => node.attributes[a]?.value
      if (tag === 'workbookPr' && name === 'xl/workbook.xml')
        epoch1904 = ['1', 'true'].includes(A('date1904'))
      if (tag === 'f' && sheet && cell) {
        report(cell.ref + tr('xlFormula'))
        return
      }
      must(!formulas.has(tag), tr('xlRules') + tag)
      if (name === '[Content_Types].xml')
        must(!/macro|vba|oleObject|external|binary|activeX/i.test(A('ContentType') || ''), tr('xlMacro'))
      if (tag === 'Relationship') {
        const target = A('Target') || ''
        must(
          !A('TargetMode') &&
            !target.includes(':') &&
            !target.includes('..') &&
            !target.includes('\\') &&
            !!entries[
              (name === '_rels/.rels' || target.startsWith('/') ? '' : 'xl/') + target.replace(/^\//, '')
            ],
          tr('xlExternal')
        )
        if (A('Type') === rel + '/officeDocument' && target.replace(/^\//, '') === 'xl/workbook.xml')
          bookRel = true
        if (A('Type') === rel + '/worksheet') {
          must(!sheetRel && /^(?:\/xl\/)?worksheets\/sheet1\.xml$/.test(target), tr('xlRelation'))
          sheetRel = A('Id')
        }
      }
      if (tag === 'sheet' && name === 'xl/workbook.xml') {
        must(!A('state') || A('state') === 'visible', tr('xlHidden'))
        sheets.push(decode(A('name') || ''))
        linkId = Object.values(node.attributes).find((a) => a.local === 'id' && a.uri === rel)?.value
      }
      if (shared && tag === 'si') {
        inSi = true
        buffer = ''
      }
      if (sheet && tag === 'row') {
        row = Number(A('r'))
        must(Number.isInteger(row) && row > lastRow && row <= 1048576, tr('xlRow'))
        lastRow = row
      }
      if (sheet && tag === 'c') {
        const ref = A('r'),
          m = /^([A-Z]{1,3})([1-9]\d*)$/.exec(ref)
        must(m && Number(m[2]) === row && !cell, tr('xlCell'))
        const col = [...m[1]].reduce((n, ch) => 26 * n + ch.charCodeAt(0) - 64, 0)
        cell = { col, ref, type: A('t') || 'n' }
        buffer = ''
      }
      if (tag === 'rPh') rph++
      if ((tag === 't' || tag === 'v') && (cell || inSi) && !rph) field = tag
    })
    const append = (text) => {
      if (field) buffer += text
    }
    p.on('text', append)
    p.on('cdata', append)
    p.on('closetag', (node) => {
      const tag = node.local
      if (tag === 'rPh') rph--
      if (tag === field) field = ''
      if (shared && tag === 'si') {
        strings.push(decode(buffer))
        inSi = false
      }
      if (sheet && tag === 'c') {
        if (!grid.has(row)) grid.set(row, new Map())
        must(!grid.get(row).has(cell.col), tr('xlDupe'))
        let value = buffer
        if (cell.type === 's') {
          must(/^\d+$/.test(buffer) && strings[Number(buffer)] !== undefined, tr('xlString'))
          value = strings[Number(buffer)]
        } else if (cell.type === 'inlineStr') value = decode(value)
        else if (buffer && cell.type !== 'n') report(cell.ref + tr('xlConstant'))
        if (
          /^\s*(?:[=＝]|[+@-]\s*(?:[A-Z_][\w.]*\s*\(|\$?[A-Z]{1,3}\$?\d+\b|\d+(?:\.\d+)?\s*[-+*/^&]|[^|]+\|))/i.test(
            value
          )
        )
          report(cell.ref + tr('xlExpression'))
        grid.get(row).set(cell.col, { ...cell, value })
        cell = null
      }
    })
    p.write(new TextDecoder('utf-8', { fatal: true }).decode(entries[name])).close()
  }
  must(bookRel && sheetRel && sheetRel === linkId && sheets.length === 1, tr('xlSheet'))
  if (names.has('xl/calcChain.xml')) report(tr('xlChain'))
  return { grid, title: sheets[0], epoch1904 }
}
// 预检在副本中进行，确认前不修改任何一行。稳定身份和导出时的版本摘要防止错表、漏行与覆盖新数据。
function review(doc, id, bytes) {
  const report = { issues: [], errors: 0, added: 0, modified: 0, same: 0, moved: 0, changes: [] }
  const error = (msg) => {
    report.errors++
    if (report.issues.length < 100) report.issues.push(msg)
  }
  try {
    const next = structuredClone(doc),
      { t, header } = table(next, id),
      { grid, title, epoch1904 } = parse(bytes, error)
    const width = header.length,
      base = t.rows,
      output = [],
      used = new Set()
    const ids = new Map(base.map((r, i) => [r.id, i]))
    must(sheetTitle(t) === title, tr('xlName'))
    must(grid.has(1), tr('xlHeader'))
    header.forEach((v, i) => {
      if (grid.get(1).get(i + 1)?.value !== v)
        error(i + 1 === width ? tr('xlChanged') : letter(i + 1) + tr('xlWrongHeader', v))
    })
    let appended = false
    for (const [n, line] of grid) {
      const value = (i) => line.get(i)?.value ?? ''
      for (const [i, entry] of line) if (i > width && entry.value !== '') error(entry.ref + tr('xlExtra'))
      if (n === 1 || ![...line.values()].some((v) => v.value !== '')) continue
      const key = value(width)
      let row,
        dirty = false
      if (key) {
        if (!ids.has(key) || used.has(key)) {
          error(tr('atRow', n) + tr('xlId'))
          continue
        }
        used.add(key)
        const original = ids.get(key)
        if (appended) error(tr('atRow', n) + tr('xlAppend'))
        if (value(1) !== String(original + 1)) error('A' + n + tr('xlMove'))
        if (original !== output.length) report.moved++
        row = base[original]
      } else {
        appended = true
        if (value(1) !== '') error('A' + n + tr('xlBlank'))
        row = { id: randomUUID(), color: -1, marks: {}, data: {} }
        report.added++
      }
      t.cols.forEach((c, j) => {
        const i = j + 2,
          raw = value(i),
          before = row.data[c.id],
          problem = (m) => error(letter(i) + n + ' · ' + c.name + ' · ' + m)
        let v = raw
        if (c.type === 'article') {
          if (raw !== (before?.title || '')) problem(tr('xlArticle'))
          v = before ?? ''
        } else if (c.type === 'image') {
          if (raw !== (before?.name || '')) problem(tr('xlImage'))
          v = before ?? ''
        } else if (c.type === 'date') {
          v = excelDate(raw, line.get(i)?.type === 'n', epoch1904)
          if (v === null) problem(tr('badDate'))
        } else if (c.type === 'num') {
          if (
            raw !== '' &&
            (line.get(i)?.type !== 'n' ||
              !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(raw) ||
              !Number.isFinite(Number(raw)))
          )
            problem(tr('xlNumber'))
          v = raw === '' ? '' : Number(raw)
        } else if (c.type === 'bool') {
          if (raw !== '是' && raw !== '否') problem(tr('xlBool'))
          v = raw === '是'
        } else if (c.type === 'tag') {
          v = raw ? raw.split('、').map((s) => s.trim()) : []
          if (raw.startsWith('['))
            try {
              v = JSON.parse(raw)
            } catch {
              v = null
            }
          if (
            !Array.isArray(v) ||
            !v.every((x) => c.options.includes(x)) ||
            new Set(v).size !== v.length ||
            (!c.multi && v.length > 1)
          )
            problem(tr('xlTags'))
        }
        if (key && JSON.stringify(v) !== JSON.stringify(before)) {
          dirty = true
          if (report.changes.length < 30)
            report.changes.push(
              letter(i) +
                n +
                '　' +
                c.name +
                '　' +
                String(display(c, before)).slice(0, 60) +
                ' → ' +
                String(c.type === 'date' && v ? v : raw).slice(0, 60)
            )
        }
        row.data[c.id] = v
      })
      output.push(row)
      if (key) {
        if (dirty) report.modified++
        else report.same++
      }
    }
    for (const [key, i] of ids) if (!used.has(key)) error(tr('xlDeleted', i + 1))
    if (!report.errors) {
      t.rows = output
      return { report, next }
    }
  } catch (e) {
    error(e.message)
  }
  return { report }
}
module.exports = { exportSheet, review }
