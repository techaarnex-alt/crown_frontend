import {plainHtml} from './interpretationHtml.js';

export function richDocument(row) {
  return (row.value || '') + (row.remark && row.remark !== row.value ? plainHtml(row.remark) : '');
}
// Only source nodes enter this cursor. Each emitted page advances a block,
// table row group or text offset. Never parse a previously emitted page.
function tableUnits(block) {
  const table = block.nodeName === 'TABLE' ? block :
    (block.nodeName === 'DIV' && block.children.length === 1 && block.firstElementChild.nodeName === 'TABLE'
      ? block.firstElementChild : null);
  if (!table) return null;
  const rows = Array.from(table.rows);
  const header = table.tHead?.rows.length ||
    (rows.length > 1 && [...rows[0].cells].every(cell => cell.tagName === 'TH') ? 1 : 0);
  const groups = [];
  let start = header, end = header;
  for (let i = header; i < rows.length; i++) {
    end = Math.max(end, i+1);
    for (const cell of rows[i].cells) end = Math.max(end, cell.rowSpan ? i + cell.rowSpan : rows.length);
    if (i+1 < end && i+1 < rows.length) continue;
    groups.push({table, start, end:i+1, header});
    start = i+1;
  }
  return groups.length ? groups : null;
}

function tableSlice({table, header, start}, end) {
  const copy = table.cloneNode(false);
  for (const child of table.children) {
    if (child.tagName === 'CAPTION' && start !== header) continue;
    if (!child.rows) {
      copy.append(child.cloneNode(true));
      continue;
    }
    const group = child.cloneNode(false);
    for (const row of child.rows) {
      if (row.rowIndex < header || (row.rowIndex >= start && row.rowIndex < end)) group.append(row.cloneNode(true));
    }
    if (group.children.length) copy.append(group);
  }
  return copy;
}

// DOM ranges retain formatting ancestors at both ends of a long paragraph.
function textSlice(source, start, end) {
  if (source.nodeType === Node.TEXT_NODE) return document.createTextNode(source.data.slice(start,end));
  if (start === end) return source.cloneNode(false);
  const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  range.selectNodeContents(source);
  let offset = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const next = offset + node.length;
    if (start && start >= offset && start < next) range.setStart(node, start - offset);
    if (end <= next && end < source.textContent.length) {
      range.setEnd(node, end - offset);
      break;
    }
    offset = next;
  }
  const copy = source.cloneNode(false);
  // cloneContents omits any shared ancestors of the two range endpoints.
  let fragment = range.cloneContents();
  let parent = range.commonAncestorContainer;
  if (parent.nodeType === Node.TEXT_NODE) parent = parent.parentNode;
  while (parent && parent !== source) {
    const wrapper = parent.cloneNode(false);
    wrapper.append(fragment);
    fragment = wrapper;
    parent = parent.parentNode;
  }
  copy.append(fragment);
  return copy;
}

function largestFit(count, fits) {
  let lo = 0, hi = count;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function interpretationCursor(sourceRoot, rich) {
  const original = sourceRoot.cloneNode(true);
  const units = rich ? Array.from(original.childNodes)
    .filter(node => node.nodeType !== Node.TEXT_NODE || node.data.trim())
    .flatMap(node => tableUnits(node) || [{node}]) : [{node:original}];
  let root;
  let position = 0;
  let offsets = [];
  function render(count) {
    const fragment = document.createDocumentFragment();
    for (let i = position; i < position + count; i++) {
      const unit = units[i];
      if (unit.table) {
        while (i+1 < position+count && units[i+1].table === unit.table) i++;
        fragment.append(tableSlice(unit,units[i].end));
      } else if (rich) fragment.append(unit.node.cloneNode(true));
      else fragment.append(unit.node.textContent);
    }
    root.replaceChildren(fragment);
  }
  function result() {
    return {fragment:rich ? root.innerHTML : root.textContent, done:position === units.length};
  }
  return function take(target, fits, emptyPage) {
    root = target;
    if (!offsets.length) {
      const count = largestFit(units.length - position, n => { render(n); return fits(position+n === units.length); });
      if (count) {
        render(count);
        if (!root.textContent.trim() && position+count < units.length) {
          if (!emptyPage) return null;
          position += count;
          return take(target, fits, true);
        }
        position += count;
        return result();
      }
      // Keep a paragraph or merged group whole if it can move to a fresh sheet.
      if (!emptyPage) return null;
    }
    const unit = units[position];
    if (!unit || unit.node?.querySelector?.('table')) return null;
    const source = unit.table ? tableSlice(unit,unit.end) : unit.node;
    const cells = table => [...table.rows].slice(unit.header).flatMap(row => [...row.cells]);
    const targets = unit.table ? cells(source) : [source];
    const copy = source.cloneNode(true);
    const fields = unit.table ? cells(copy) : [copy];
    fields.forEach(field => field.replaceChildren?.());
    if (unit.table) root.replaceChildren(copy);
    const next = [];
    for (const [i,target] of targets.entries()) {
      const start = offsets[i] || 0;
      const text = target.textContent;
      const put = end => {
        if (!unit.table) {
          root.replaceChildren(rich ? textSlice(target,start,end) : text.slice(start,end));
        } else {
          const part = textSlice(target,start,end);
          fields[i].replaceChildren(...part.childNodes);
        }
      };
      put(text.length);
      let end = text.length;
      if (!fits(position+1 === units.length)) {
        const words = Array.from(text.slice(start).matchAll(/\s+/gu), m => start+m.index+m[0].length);
        const count = largestFit(words.length,n => {
          put(words[n-1]);
          return fits(words[n-1] === text.length && position+1 === units.length);
        });
        end = count ? words[count-1] : start;
        if (end === start || !text.slice(start,end).trim()) {
          // Unbroken text can wrap across many lines. Locate the last fitting
          // line with the real browser width, keeping Unicode pairs intact.
          const chars = Array.from(text.slice(start));
          const size = largestFit(chars.length,n => {
            put(start+chars.slice(0,n).join('').length);
            return fits(n === chars.length && position+1 === units.length);
          });
          if (size < 2) return null;
          end = start+chars.slice(0,size).join('').length;
        }
        put(end);
      }
      next.push(end);
    }
    if (!next.some((end,i) => end > (offsets[i] || 0))) return null;
    if (targets.every((target,i) => next[i] === target.textContent.length)) {
      position++;
      offsets = [];
    } else offsets = next;
    return fits(position === units.length) ? result() : null;
  };
}
