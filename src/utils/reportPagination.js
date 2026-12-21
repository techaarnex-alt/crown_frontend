import { isInterpretation, interpretationText } from './interpretations.js';
const id = (value) => String(value?.$oid ?? value ?? '');
import { widalGroupForRows, widalResultFromRows } from './widalResult.js';
import { publishedRows, hasReportableResult, usesResultBasedVisibility } from './reportVisibility.js';
import { annotateReportRows } from './reportHeadings.js';
// Keep no more than 15 parameters in an initial A4 page chunk. ReportDocument
// still moves rows to the next page when long results/remarks would overflow.
const MAX_ROWS = 15;


export function groupReportRows(report, testGroups) {
  const sections = (report.bookedServices || []).filter((service) => id(service.serviceId)).map((service) => ({
    id: id(service.serviceId),
    department: service.categoryName || '',
    title: service.name || 'Investigation',
    service,
    rows: [],
  }));
  const byService = new Map(sections.map((section) => [section.id, section]));
  const unresolved = { id: null, department: '', title: 'Investigation', rows: [] };
  publishedRows(report).forEach((row, index) => {
    let section = byService.get(id(row.bookedServiceId));
    if (!section && !id(row.bookedServiceId) && id(row.bookableTestId) && id(row.parameterDefId)) {
      const matches = sections.filter(({ service }) => id(service.bookableTestId) === id(row.bookableTestId) &&
        (service.parameterDefIds || []).some((parameter) => id(parameter) === id(row.parameterDefId)));
      if (matches.length === 1) [section] = matches;
    }
    (section || unresolved).rows.push({ row, key: id(row.reportItemId) || 'legacy-' + index, index });
  });
  for (const section of [...sections, unresolved]) {
    section.department = section.department || section.rows[0]?.row?.category || '';
    const order = new Map((section.service?.parameterDefIds || []).map((parameter, index) => [id(parameter), index]));
    const position = ({ row }) => report.hasCustomItemOrder
      ? (Number.isFinite(row.displayOrder) ? row.displayOrder : Infinity)
      : (order.get(id(row.parameterDefId)) ?? (Number.isFinite(row.displayOrder) ? order.size + row.displayOrder : Infinity));
    section.rows.sort((a, b) => {
      const difference = Number(isInterpretation(a.row)) - Number(isInterpretation(b.row));
      if (difference) return difference;
      if (isInterpretation(a.row)) return a.row.interpretationOrder - b.row.interpretationOrder;
      return position(a) - position(b) || a.index - b.index;
    });
    const widalGroup = widalGroupForRows(section.service, section.rows.map(({ row }) => row).filter(row => !isInterpretation(row)), section.id);
    const widal = widalGroup && widalResultFromRows(widalGroup.rows);
    if (widal?.hasSerializedResult && !widal.conflict) {
      section.widalResult = widal.result;
      section.rows = section.rows.filter(({ row }) => isInterpretation(row));
    } else if (usesResultBasedVisibility(report)) {
      section.rows = section.rows.filter(({ row }) => hasReportableResult(row));
    }
    if (!section.widalResult) section.rows = annotateReportRows(section, testGroups);
  }
  return [...sections, unresolved].filter((section) => section.widalResult || section.rows.length);
}

export function planReportPages(report, testGroups) {
  const pages = groupReportRows(report, testGroups).flatMap((section, sectionIndex) => {
    const chunks = section.widalResult ? [{
      sectionIndex,
      department: section.department,
      title: section.title,
      rows: [],
      widalResult: section.widalResult,
    }] : [];
    for (let offset = 0; offset < section.rows.length; offset += MAX_ROWS) {
      chunks.push({
        sectionIndex,
        department: section.department,
        title: section.title,
        rows: section.rows.slice(offset, offset + MAX_ROWS),
      });
    }
    return chunks;
  });
  return pages.length ? pages : [{ sectionIndex: 0, department: '', title: 'Investigation', rows: [] }];
}


export function splitReportPage(pages, index) {
  const page = pages[index];
  if (page.rows.length > 1) {
    const plan = [...pages];
    let carry = page.rows.at(-1);
    plan[index] = { ...page, rows: page.rows.slice(0, -1) };
    let nextIndex = index + 1;
    while (plan[nextIndex]?.sectionIndex === page.sectionIndex) {
      const next = plan[nextIndex];
      const rows = [carry, ...next.rows];
      plan[nextIndex] = { ...next, rows: rows.slice(0, MAX_ROWS) };
      if (rows.length <= MAX_ROWS) return plan;
      carry = rows[MAX_ROWS];
      nextIndex++;
    }
    plan.splice(nextIndex, 0, { ...page, rows: [carry] });
    return plan;
  }
  if (!page.rows.length) return pages;
  const [entry] = page.rows;
  const row = entry.row;
  if (isInterpretation(row)) {
    const text = entry.fragment ?? interpretationText(row);
    if (text.length < 2) return pages;
    let at = Math.floor(text.length / 2);
    const boundary = Math.max(text.lastIndexOf('\n', at - 1), text.lastIndexOf(' ', at - 1));
    if (boundary >= at / 2) at = boundary + 1;
    if (/[\uDC00-\uDFFF]/.test(text[at])) at++;
    if (at >= text.length) return pages;
    const remainder = { ...entry, key: entry.key + '-more', continuation: true, fragment: text.slice(at) };
    return [...pages.slice(0, index), { ...page, rows: [{ ...entry, fragment: text.slice(0, at) }] },
      { ...page, rows: [remainder] }, ...pages.slice(index + 1)];
  }
  const value = String(row.resultDisplay ?? row.value ?? '');
  const remark = String(row.remark ?? '');
  if (Math.max(value.length, remark.length) < 2) return pages;
  const field = remark.length > value.length ? 'remark' : 'resultDisplay';
  const text = field === 'remark' ? remark : value;
  const middle = Math.floor(text.length / 2);
  const newline = text.lastIndexOf('\n', middle);
  const space = text.lastIndexOf(' ', middle);
  const boundary = Math.max(newline, space);
  const at = boundary > middle / 2 ? boundary + 1 : middle;
  const continuation = {
    ...entry, key: entry.key + '-continued', continuation: true,
    row: { ...row, resultDisplay: '', remark: '', [field]: text.slice(at) }
  };
  return [...pages.slice(0, index),
  { ...page, rows: [{ ...entry, row: { ...row, [field]: text.slice(0, at) } }] },
  { ...page, rows: [continuation] }, ...pages.slice(index + 1)];
}
