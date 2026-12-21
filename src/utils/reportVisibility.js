import { isInterpretation, visibleInterpretation } from './interpretations.js';
const CALCULATED_STATUSES = new Set(['CALCULATED', 'OVERRIDDEN']);
const PLACEHOLDERS = new Set([
  '', '-', '—', 'n/a', 'na', 'null', 'undefined', 'nan', 'infinity', '+infinity', '-infinity',
  'pending', 'calculation pending', 'not entered', 'select', 'select result', 'select a result',
]);

const text = (value) => String(value ?? '').trim();

export function reportObservedValue(row) {
  const display = row?.resultDisplay;
  return display !== undefined && display !== null && text(display) !== '' ? display : row?.value;
}

export function hasReportableResult(row) {
  if (isInterpretation(row)) return visibleInterpretation(row);
  const observed = reportObservedValue(row);
  if (typeof observed === 'number') return Number.isFinite(observed);

  const value = text(observed);
  if (!value || PLACEHOLDERS.has(value.toLowerCase())) return false;
  if (/^[+-]?(?:infinity|inf)$/i.test(value) || /^nan$/i.test(value)) return false;

  const calculated = row?.formulaSnapshot || row?.resultConfig?.control === 'calculated';
  if (calculated && !CALCULATED_STATUSES.has(row?.calculation?.status)) return false;

  if (Array.isArray(row?.selectedOptions) && row.selectedOptions.length === 0) return false;
  return true;
}

export function publishedRows(report) {
  const rows = (report.tests || []).filter(row => !isInterpretation(row) || visibleInterpretation(row));
  if (report.status !== 'Final') return rows;
  if (!Array.isArray(report.finalResultIds)) return report.isPartial ? [] : rows;
  const ids = new Set(report.finalResultIds.map(String));
  return rows.filter(row => ids.has(String(row.reportItemId ?? row._id)));
}

export function usesResultBasedVisibility(report) {
  return ['draft', 'pending'].includes(String(report?.status ?? '').toLowerCase());
}
