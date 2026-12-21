// Catalogue identities for the two verified CBC definitions. These are display
// rules only. Never use a patient result ID, position or display name as a key.
const FULL = '8f871e81ae73c7e84ceac393';
const LEGACY = '6afea8b3a66c8e089c37e27b';
const CBC = 'COMPLETE BLOOD COUNT';
const DLC = 'DIFFERENTIAL LEUCOCYTE COUNT';
const RBC = 'RBC INDICES';
const PLATELET = 'PLATELET INDICES';
const ABSOLUTE = 'ABSOLUTE DIFFERENTIAL COUNT';

const id = value => String(value?.$oid ?? value ?? '');

function membership(groups) {
  return new Map(groups.flatMap(([heading, ids]) => ids.map(key => [key, heading])));
}

const masters = membership([
  [CBC, ['6afea8ada66c8e089c37e234', '6afea8aea66c8e089c37e23c', '6afea8ada66c8e089c37e236']],
  [DLC, ['6afea8aea66c8e089c37e23d', '6afea8aea66c8e089c37e23e', '6afea8aea66c8e089c37e240',
    '6afea8aea66c8e089c37e23f', '6afea8aea66c8e089c37e241']],
  [RBC, ['6afea8ada66c8e089c37e235', '6afea8ada66c8e089c37e237', '6afea8aea66c8e089c37e239',
    '6afea8aea66c8e089c37e23a', '6afea8aea66c8e089c37e23b']],
  [PLATELET, ['6afea8afa66c8e089c37e24c']],
  [ABSOLUTE, ['6afea8afa66c8e089c37e246', '6afea8afa66c8e089c37e247', '6afea8afa66c8e089c37e248',
    '6afea8afa66c8e089c37e249', '6afea8afa66c8e089c37e24a']],
]);

// Local definition IDs are meaningful only inside the 47-parameter service.
const fullParameters = membership([
  [CBC, ['6bc07b9d493866b5c347dc09', 'ef039cae4cf3783c843c407d', 'fc34c75fe39b77235f380741',
    '6b23b22b9e0694de8955b381']],
  [DLC, ['f6cc39867278d966b6dc64b6', 'c9245194761036d3cd330477', '68d1b62121afbf73fbdba13e',
    'a9f844bff8a0a716d2fe7cf4', '54400b8210ce7b4c2a4e8ed3']],
  [RBC, ['6b0d2bd781106f97120d3b5d', '8baf3b3e622934848949bed3', '2a55bc1ace9060a81cc1660d',
    '02e231058b7f1813e597d87e', 'a7499297db8570e8bfabc404', '6b23b22b9e0694de8955b383',
    '76c45a824dd0d301111e0e96']],
  [PLATELET, ['6b23b22b9e0694de8955b385', '6b23b22b9e0694de8955b387', '164c0d3f4fe0c4f8f7b2320e',
    '6b23b22b9e0694de8955b389', '6b23b22b9e0694de8955b38b', '6b23b22b9e0694de8955b38d']],
  [ABSOLUTE, ['6b23b22b9e0694de8955b371', '6b23b22b9e0694de8955b373', '6b23b22b9e0694de8955b375',
    '6b23b22b9e0694de8955b377', '6b23b22b9e0694de8955b379']],
]);


const verified = new Map([[FULL, fullParameters], [LEGACY, masters]]);
const label = value => typeof value === 'string' ? value.trim().toUpperCase() : '';
const pathOf = node => Array.isArray(node?.groupPath) ? node.groupPath.map(label).filter(Boolean) : [];
const nodeId = node => id(node?.id || node?._id);
const children = node => ['parameters','children','groups','tests','subParameters']
  .flatMap(key => Array.isArray(node?.[key]) ? node[key] : [])
  .filter(child => child && typeof child === 'object');

function verifiedPath(parent, row) {
  const definitions = verified.get(parent);
  if (!definitions) return [];
  const master = masters.get(id(row.testId));
  const local = definitions.get(id(row.parameterDefId));
  if (master && local && master !== local) return [];
  const group = local || master;
  return group && group !== CBC ? [group] : [];
}

// Index only the booked definition. A shared master ID in another panel
// is not evidence of membership. Ambiguous matches block the fallback.
function cataloguePanel(groups, parent) {
  if (!parent || !Array.isArray(groups)) return;
  const candidates = groups.flatMap(group => [
    group, ...[group?.catalogTests || group?.tests, group?.panels, group?.testObjects]
      .filter(Array.isArray).flat()
  ]).filter(node => nodeId(node) === parent || id(node?.backendId) === parent);
  const panels = candidates.filter(node => children(node).length);
  if (panels.length !== 1) return;
  const panel = panels[0];
  const definitions = new Map(), tests = new Map();
  function record(map, key, item) {
    if (key) map.set(key, map.has(key) ? null : item);
  }
  function visit(node, path) {
    const nested = children(node);
    if (nested.length) {
      const next = [...path, label(node.name)].filter(Boolean);
      nested.forEach(child => visit(child, next));
      return;
    }
    const saved = pathOf(node);
    const item = { test: id(node.testId), path: saved.length ? saved : path };
    record(definitions, id(node.parameterDefId) || nodeId(node), item);
    record(tests, item.test, item);
  }
  children(panel).forEach(child => visit(child, []));
  return {
    name: label(panel.name),
    lookup(row) {
      const key = id(row.parameterDefId), test = id(row.testId);
      const item = definitions.has(key) ? definitions.get(key) : tests.get(test);
      if (item === null || (item?.test && test && item.test !== test)) return [];
      return item?.path.length ? item.path : undefined;
    }
  };
}

export function annotateReportRows(section, groups) {
  const parent = id(section.service?.bookableTestId);
  const panel = cataloguePanel(groups, parent);
  const title = label(section.service?.name) || label(section.rows[0]?.row.parentPanelName) || panel?.name;
  let previousScope;
  return section.rows.map((entry) => {
    const { row } = entry;
    const name = section.service ? title : label(row.parentPanelName);
    const scope = section.id || JSON.stringify([id(row.bookedServiceId), id(row.bookableTestId), name]);
    const first = scope !== previousScope;
    previousScope = scope;
    let path = pathOf(row);
    if (!path.length && parent && (!row.bookableTestId || id(row.bookableTestId) === parent)) {
      path = panel?.lookup(row) ?? verifiedPath(parent, row);
    }
    const single = !section.service || section.rows.length === 1;
    const duplicate = single && name === label(row.name);
    const headingPath = path.filter((part, i) => part !== name && part !== path[i-1] &&
      !(single && part === label(row.name)));
    return { ...entry, headingPath, scope, investigation: first && !duplicate ? name : undefined };
  });
}

// Re-evaluate the common prefix on each measured page. Headings travel with
// the result entry, including when the last row moves to the next sheet.
export function headingsAt(rows, index) {
  const entry = rows[index], previous = rows[index-1];
  if (entry.continuation) return [];
  const path = entry.headingPath || [];
  let shared = 0;
  if (previous && previous.scope === entry.scope) {
    while (shared < path.length && previous.headingPath?.[shared] === path[shared]) shared++;
  }
  return [entry.investigation, ...path.slice(shared)].filter(Boolean);
}
