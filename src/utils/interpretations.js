export const isInterpretation = row => row?.parameterType === 'interpretation';

export function interpretationText(row) {
  const meaningful = text => typeof text === 'string' && text.trim() &&
    !/^(?:null|undefined|pending|not entered|-)$/i.test(text.trim());
  const value = row.contentFormat === 'html' && !String(row.value ?? '').replace(/<[^>]*>|&nbsp;|&#160;|[\s\u200b-\u200d\ufeff]/gi,'') ? '' : row.value;
  const lines = [value, row.remark].filter(meaningful);
  if (lines.length === 2 && lines[0].trim() === lines[1].trim()) lines.pop();
  return lines.join('\n');
}

export function visibleInterpretation(row) {
  return row.showTextRemark === true && (!row.needsReview || row.reviewed) && Boolean(interpretationText(row));
}

export function interpretationFields(row) {
  return isInterpretation(row) ? { contentFormat:row.contentFormat ?? 'plain', showTextRemark: row.showTextRemark === true, reviewed: row.reviewed === true } : {};
}

// Keep the order of ordinary results and append each booking's notes at its last row.
export function withInterpretations(rows) {
  const notes = new Map(), last = new Map();
  const result = [];
  for (const row of rows) {
    const key = row.bookedServiceId;
    if (isInterpretation(row)) {
      if (!notes.has(key)) notes.set(key, []);
      notes.get(key).push(row);
    } else last.set(key, row);
  }
  const append = key => {
    const list = notes.get(key);
    if (!list) return;
    result.push(...list.sort((a,b) => a.interpretationOrder - b.interpretationOrder));
    notes.delete(key);
  };
  for (const row of rows) {
    if (isInterpretation(row)) {
      if (!last.has(row.bookedServiceId)) append(row.bookedServiceId);
    } else {
      result.push(row);
      if (last.get(row.bookedServiceId) === row) append(row.bookedServiceId);
    }
  }
  return result;
}
