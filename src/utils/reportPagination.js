import { isInterpretation } from './interpretations.js';
import { interpretationCursor } from './interpretationPagination.js';
const id = (value) => String(value?.$oid ?? value ?? '');
import { widalGroupForRows, widalResultFromRows } from './widalResult.js';
import { publishedRows, hasReportableResult, usesResultBasedVisibility } from './reportVisibility.js';
import { annotateReportRows, headingsAt } from './reportHeadings.js';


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

// Logical sections retain service boundaries independently of paper size.
export function planReportPages(report, testGroups) {
  const sections = groupReportRows(report, testGroups).flatMap(({department,title,rows,widalResult}, sectionIndex) => {
    const section = {sectionIndex,department,title};
    return [
      ...(widalResult ? [{...section, widalResult, rows: []}] : []),
      ...(rows.length ? [{...section, rows}] : []),
    ];
  });
  return sections.length ? sections : [{sectionIndex:0,department:'',title:'Investigation',rows:[]}];
}


// The probe is a fixed-width clone of the original unpaginated template.
// It has its own DOM. Completed pages and the visible preview are never inputs.
export function paginateReport(stack, originals) {
  const pages = [];
  const templates = [...stack.querySelectorAll('.report-paper')];
  const probe = stack.cloneNode(false);
  probe.removeAttribute('data-pagination-state');
  probe.classList.remove('report-stack');
  stack.after(probe);
  try {
    for (const [index, source] of originals.entries()) {
      const template = templates[index];
      const paper = template.cloneNode(true);
      probe.replaceChildren(paper);
      const content = paper.querySelector('.report-content');
      const signature = content.querySelector('.signature');
      const marker = content.querySelector('.report-end');
      const full = content.querySelector('.crown-patient-block');
      const compact = content.querySelector('.continuation-title');
      const scale = paper.getBoundingClientRect().height / paper.offsetHeight;
      const limit = () => signature.getBoundingClientRect().top - 4 * scale;
      if (!scale || !signature.offsetHeight || !content.offsetWidth) return null;
      if (!source.rows.length) {
        compact?.remove();
        const last = marker || content.querySelector('.widal-report,.report-table');
        if (last.getBoundingClientRect().bottom > limit()) return null;
        pages.push(source);
        continue;
      }
      const nodes = [...content.querySelectorAll('[data-layout-row]')];
      const originalTable = content.querySelector('.report-table');
      const department = content.querySelector('.report-department-heading');
      let page, table;
      function start(entry) {
        const continued = pages.at(-1)?.sectionIndex === source.sectionIndex;
        paper.classList.toggle('first-page', !continued);
        paper.classList.toggle('continuation-page', continued);
        content.replaceChildren(continued ? compact : full, signature);
        page = {...source, rows:[]};
        if (department) signature.before(department);
        table = originalTable.cloneNode(false);
        if (isInterpretation(entry.row)) {
          table.classList.remove('with-flags');
          table.classList.add('notes-only-table');
        } else if (originalTable.tHead) table.append(originalTable.tHead.cloneNode(true));
        table.createTBody();
        signature.before(table);
      }
      start(source.rows[0]);
      for (const [i,entry] of source.rows.entries()) {
        const node = nodes[i];
        const narrative = node.nextElementSibling?.classList.contains('report-narrative-row') && node.nextElementSibling;
        const note = isInterpretation(entry.row);
        const rich = note && entry.row.contentFormat === 'html';
        const last = marker && i === source.rows.length-1;
        let take, part = 0;
        for (;;) {
          const continuation = part > 0;
          const body = table.tBodies[0];
          const row = node.cloneNode(true);
          const headings = page.rows.length ? headingsAt([page.rows.at(-1),entry],1) : headingsAt([entry],0);
          if (!continuation) for (const label of headings) {
            const heading = body.insertRow();
            heading.className = 'crown-panel-row';
            const cell = heading.insertCell();
            cell.colSpan = table.tHead ? 5 : 1;
            cell.textContent = label;
          }
          body.append(row);
          if (narrative) body.append(narrative.cloneNode(true));
          if (note && !table.tHead) {
            row.cells[0].colSpan = 1;
            row.classList.remove('report-interpretation-start');
          }
          if (continuation && note) {
            const block = row.querySelector('.report-interpretation-block');
            block.querySelector('.report-interpretation-heading')?.remove();
            if (entry.row.name?.trim()) {
              const title = document.createElement('div');
              title.className = 'report-interpretation-heading';
              title.append(document.createElement('strong'));
              title.firstChild.textContent = entry.row.name + ' (Continued)';
              block.prepend(title);
            }
          }
          const fits = done => {
            if (last && done) signature.before(marker);
            else marker?.remove();
            return (last && done ? marker : table).getBoundingClientRect().bottom <= limit();
          };
          if (!take && fits(true)) {
            page.rows.push(entry);
            break;
          }
          const documentRow = !note && entry.row.inputType !== 'numeric' &&
            (entry.row.testType === 'document' || entry.row.inputType === 'multiline' ||
            entry.row.resultConfig?.control === 'document');
          const target = note ? row.querySelector('.interpretation-content,.report-interpretation-plain') :
            documentRow && row.nextElementSibling?.querySelector('div');
          let piece;
          if (target) {
            take ??= interpretationCursor(target, rich);
            piece = take(target, fits, !page.rows.length);
          }
          if (piece) {
            const key = part ? entry.key + '-part-' + part : entry.key;
            const data = note ? {fragment:piece.fragment} :
              {row:{...entry.row, resultDisplay:piece.fragment, remark:part ? '' : entry.row.remark}};
            page.rows.push({...entry, ...data, key, continuation});
            part++;
            if (piece.done) break;
          }
          // Every iteration consumes source content or closes a nonempty sheet.
          // A genuinely oversized indivisible row still blocks printing/export.
          if (!page.rows.length) return null;
          pages.push(page);
          start(entry);
        }
      }
      pages.push(page);
    }
    return pages;
  } finally {
    probe.remove();
  }
}
