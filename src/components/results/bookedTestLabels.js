const id = value => String(value?.$oid ?? value ?? '').trim();

function shortName(name) {
  // Use a catalogue abbreviation only when it matches the name's initials.
  const match = name.match(/^(.+?)\s*\(([A-Z][A-Z0-9-]+)\)$/);
  if (match) {
    const initials = match[1].split(/\s+/).map(word => word[0]).join('').toUpperCase();
    if (initials === match[2]) return match[2];
  }
  return name;
}

export function bookedTestLabels(report, groups = []) {
  const services = report.bookedServices || [];
  const byService = new Map();
  const byTest = new Map();
  const names = new Set();
  for (const service of services) {
    const name = service.name?.trim();
    if (!name) continue;
    names.add(name);
    if (id(service.serviceId)) byService.set(id(service.serviceId), name);
    if (id(service.bookableTestId)) byTest.set(id(service.bookableTestId), name);
  }

  // Older drafts may only have the parent panel or a catalogue ID.
  const catalogue = new Map();
  if (!names.size) {
    for (const group of groups) {
      for (const test of [...(group.catalogTests || []), ...(group.panels || [])]) {
        const key = id(test?.id || test?._id);
        if (key && test.name) catalogue.set(key, test.name.trim());
      }
    }
  }
  const parentName = row => byService.get(id(row.bookedServiceId)) ||
    byTest.get(id(row.bookableTestId)) || row.parentPanelName?.trim() ||
    catalogue.get(id(row.bookableTestId)) || '';
  if (!names.size) {
    for (const row of report.tests || []) {
      const name = parentName(row) || (row.testType === 'single_parameter' && row.name);
      if (name) names.add(name);
    }
  }
  const labels = [...names].map(shortName);
  const display = name => {
    const label = shortName(name);
    return labels.indexOf(label) === labels.lastIndexOf(label) ? label : name;
  };
  return {
    summary: [...names].map(display).join(', '),
    fullNames: [...names].join(', '),
    parentName,
    labelFor: row => display(parentName(row)),
  };
}
