// API responses also contain _apiMessage and _success alongside the row IDs.
export function pendingFormulaRows(records) {
  return Object.fromEntries(Object.entries(records ?? {}).filter(([, row]) =>
    row?.pendingAssignment === true &&
    typeof row.testId === 'string' && row.testId &&
    typeof row.parameterId === 'string' && row.parameterId &&
    typeof row.definition?.name === 'string' && row.definition.name.trim() &&
    Array.isArray(row.definition.dependencies)
  ));
}
