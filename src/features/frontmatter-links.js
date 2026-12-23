// Bidirectional YAML frontmatter linking for Markdown file nodes on Obsidian Canvas.
// Strictly .md files only. Preserves exact note title casing (including lowercase titles).
// Property: "scheme_links"
// Format:
//   No label:   "[[scheme]]: [[from]] - [[to]]"
//   With label: "[[scheme]]: [[from]] <label> [[to]]"

export const LEGACY_LINKS_PROPERTIES = ['\u0441\u0432\u044f\u0437\u0438', '\u0441\u0432\u044f\u0437\u0438 \u043d\u0430 \u0441\u0445\u0435\u043c\u0430\u0445'];
export const DEFAULT_LINKS_PROPERTY = 'scheme_links';

export function isMarkdownFile(file) {
  if (!file || typeof file !== 'object') return false;
  if (typeof file.extension === 'string') {
    return file.extension.toLowerCase() === 'md';
  }
  if (typeof file.path === 'string') {
    return file.path.toLowerCase().endsWith('.md');
  }
  return false;
}

export function getMarkdownFileFromNode(node, vault = null) {
  if (!node || typeof node !== 'object') return null;

  const data = typeof node.getData === 'function' ? node.getData() : node;
  const nodeType = data && data.type ? data.type : node.type;
  if (nodeType && nodeType !== 'file') return null;

  if (node.file && isMarkdownFile(node.file)) {
    return node.file;
  }

  const filePath = (data && typeof data.file === 'string' && data.file) || (typeof node.filePath === 'string' && node.filePath) || null;
  if (!filePath || !filePath.toLowerCase().endsWith('.md')) return null;

  if (vault && typeof vault.getAbstractFileByPath === 'function') {
    const resolved = vault.getAbstractFileByPath(filePath);
    if (resolved && isMarkdownFile(resolved)) return resolved;
  }

  if (!vault) {
    const slash = filePath.lastIndexOf('/');
    const fileName = slash >= 0 ? filePath.slice(slash + 1) : filePath;
    const basename = fileName.replace(/\.md$/i, '');
    return { path: filePath, basename, extension: 'md' };
  }
  return null;
}

export function getNoteBasename(file) {
  if (!file) return '';
  if (typeof file.basename === 'string' && file.basename.length > 0) return file.basename;
  if (typeof file.path === 'string') {
    const slash = file.path.lastIndexOf('/');
    return (slash >= 0 ? file.path.slice(slash + 1) : file.path).replace(/\.md$/i, '');
  }
  return '';
}

export function getSchemeBasename(canvasFileOrPath) {
  if (!canvasFileOrPath) return '';
  if (typeof canvasFileOrPath === 'object') {
    if (typeof canvasFileOrPath.basename === 'string' && canvasFileOrPath.basename.length > 0) {
      return canvasFileOrPath.basename;
    }
    canvasFileOrPath = canvasFileOrPath.path || '';
  }
  if (typeof canvasFileOrPath !== 'string') return '';
  const slash = Math.max(canvasFileOrPath.lastIndexOf('/'), canvasFileOrPath.lastIndexOf('\\'));
  const fileName = slash >= 0 ? canvasFileOrPath.slice(slash + 1) : canvasFileOrPath;
  return fileName.replace(/\.canvas$/i, '');
}

export function normalizeEdgeLabel(rawLabel) {
  if (typeof rawLabel !== 'string') return '';
  return rawLabel.replace(/\s+/g, ' ').trim();
}

export function getEdgeLabel(edge) {
  if (!edge || typeof edge !== 'object') return '';
  if (typeof edge.label === 'string') return normalizeEdgeLabel(edge.label);
  if (typeof edge.getData === 'function') {
    const d = edge.getData();
    if (d && typeof d.label === 'string') return normalizeEdgeLabel(d.label);
  }
  return '';
}

export function formatSchemeLinkEntry(schemeName, fromNoteName, toNoteName, rawLabel = '') {
  const scheme = String(schemeName || '').trim();
  const from = String(fromNoteName || '').trim();
  const to = String(toNoteName || '').trim();
  if (!scheme || !from || !to) return '';
  const label = normalizeEdgeLabel(rawLabel);
  return label
    ? `[[${scheme}]]: [[${from}]] ${label} [[${to}]]`
    : `[[${scheme}]]: [[${from}]] - [[${to}]]`;
}

export function normalizeLinksList(raw) {
  if (raw === undefined || raw === null) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .map((v) => (typeof v === 'string' ? v : String(v)));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed ? [trimmed] : [];
  }
  return [String(raw)];
}

export function addEntryToFrontmatter(frontmatter, entry, propName = DEFAULT_LINKS_PROPERTY) {
  if (!frontmatter || typeof frontmatter !== 'object' || !entry) return false;
  const list = normalizeLinksList(frontmatter[propName]);
  if (list.includes(entry)) {
    if (!Array.isArray(frontmatter[propName])) {
      frontmatter[propName] = list;
      return true;
    }
    return false;
  }
  list.push(entry);
  frontmatter[propName] = list;
  return true;
}

export function removeEntryFromFrontmatter(frontmatter, entry, propName = DEFAULT_LINKS_PROPERTY) {
  if (!frontmatter || typeof frontmatter !== 'object' || !entry) return false;
  if (!(propName in frontmatter) || frontmatter[propName] === undefined || frontmatter[propName] === null) {
    return false;
  }
  const list = normalizeLinksList(frontmatter[propName]);
  const next = list.filter((item) => item !== entry);
  if (next.length === list.length) return false;
  frontmatter[propName] = next;
  return true;
}

export function replaceEntryInFrontmatter(frontmatter, oldEntry, newEntry, propName = DEFAULT_LINKS_PROPERTY) {
  if (!frontmatter || typeof frontmatter !== 'object' || !newEntry) return false;
  const list = normalizeLinksList(frontmatter[propName]);
  const oldIdx = oldEntry ? list.indexOf(oldEntry) : -1;
  const newAlreadyExists = list.includes(newEntry);

  if (oldIdx >= 0) {
    if (newAlreadyExists) {
      list.splice(oldIdx, 1);
    } else {
      list[oldIdx] = newEntry;
    }
    frontmatter[propName] = list;
    return true;
  }
  return addEntryToFrontmatter(frontmatter, newEntry, propName);
}

export function isUnlinkedEdge(edge) {
  if (!edge) return false;
  return Boolean(edge.cultUnlinked || (edge.unknownData && edge.unknownData.cultUnlinked));
}

export function setEdgeUnlinkedData(data, unlinked) {
  const next = { ...(data || {}) };
  if (unlinked) next.cultUnlinked = true;
  else delete next.cultUnlinked;
  return next;
}

export function getEdgeMarkdownPair(edge, vault = null, canvas = null) {
  if (!edge || !edge.from || !edge.to) return null;
  const fromNode = edge.from.node;
  const toNode = edge.to.node;
  if (!fromNode || !toNode || fromNode === toNode) return null;
  if (canvas && canvas.nodes && typeof canvas.nodes.has === 'function') {
    if (!fromNode.id || !canvas.nodes.has(fromNode.id) || !toNode.id || !canvas.nodes.has(toNode.id)) {
      return null;
    }
  }
  const fromFile = getMarkdownFileFromNode(fromNode, vault);
  const toFile = getMarkdownFileFromNode(toNode, vault);
  if (!fromFile || !toFile) return null;
  if (fromFile.path && toFile.path && fromFile.path === toFile.path) return null;
  return { fromFile, toFile };
}

export function buildEdgeSnapshotMap(canvas, vault, schemeName) {
  const map = new Map();
  if (!canvas || !canvas.edges || !schemeName) return map;
  for (const edge of canvas.edges.values()) {
    if (!edge || !edge.id) continue;
    const pair = getEdgeMarkdownPair(edge, vault, canvas);
    if (!pair) continue;
    const fromName = getNoteBasename(pair.fromFile);
    const toName = getNoteBasename(pair.toFile);
    const label = getEdgeLabel(edge);
    const entry = formatSchemeLinkEntry(schemeName, fromName, toName, label);
    if (!entry) continue;
    map.set(edge.id, {
      id: edge.id,
      fromPath: pair.fromFile.path,
      toPath: pair.toFile.path,
      fromName,
      toName,
      label,
      entry,
      unlinked: isUnlinkedEdge(edge),
    });
  }
  return map;
}

function hasSameActiveEntry(snapshotMap, excludeId, fromPath, toPath, entry) {
  for (const [id, rec] of snapshotMap.entries()) {
    if (id === excludeId || rec.unlinked) continue;
    const samePair =
      (rec.fromPath === fromPath && rec.toPath === toPath) ||
      (rec.fromPath === toPath && rec.toPath === fromPath);
    if (samePair && rec.entry === entry) return true;
  }
  return false;
}

export function diffEdgeSnapshots(prevMap, nextMap) {
  const ops = [];
  const prev = prevMap || new Map();
  const next = nextMap || new Map();

  for (const [id, nextRec] of next.entries()) {
    const prevRec = prev.get(id);

    // Newly linked edge
    if ((!prevRec || prevRec.unlinked) && !nextRec.unlinked) {
      ops.push({
        type: 'add',
        fromPath: nextRec.fromPath,
        toPath: nextRec.toPath,
        fromName: nextRec.fromName,
        toName: nextRec.toName,
        entry: nextRec.entry,
      });
      continue;
    }

    // Switched from linked to unlinked
    if (prevRec && !prevRec.unlinked && nextRec.unlinked) {
      if (!hasSameActiveEntry(next, id, prevRec.fromPath, prevRec.toPath, prevRec.entry)) {
        ops.push({
          type: 'remove',
          fromPath: prevRec.fromPath,
          toPath: prevRec.toPath,
          fromName: prevRec.fromName,
          toName: prevRec.toName,
          entry: prevRec.entry,
        });
      }
      continue;
    }

    // Active linked edge whose label or endpoints changed
    if (prevRec && !prevRec.unlinked && !nextRec.unlinked && prevRec.entry !== nextRec.entry) {
      const samePair =
        prevRec.fromPath === nextRec.fromPath && prevRec.toPath === nextRec.toPath;
      const oldStillUsed = hasSameActiveEntry(next, id, prevRec.fromPath, prevRec.toPath, prevRec.entry);

      if (samePair && !oldStillUsed) {
        ops.push({
          type: 'replace',
          fromPath: nextRec.fromPath,
          toPath: nextRec.toPath,
          fromName: nextRec.fromName,
          toName: nextRec.toName,
          oldEntry: prevRec.entry,
          entry: nextRec.entry,
        });
      } else {
        if (!oldStillUsed) {
          ops.push({
            type: 'remove',
            fromPath: prevRec.fromPath,
            toPath: prevRec.toPath,
            fromName: prevRec.fromName,
            toName: prevRec.toName,
            entry: prevRec.entry,
          });
        }
        ops.push({
          type: 'add',
          fromPath: nextRec.fromPath,
          toPath: nextRec.toPath,
          fromName: nextRec.fromName,
          toName: nextRec.toName,
          entry: nextRec.entry,
        });
      }
    }
  }

  // Deleted edges
  for (const [id, prevRec] of prev.entries()) {
    if (next.has(id) || prevRec.unlinked) continue;
    if (!hasSameActiveEntry(next, id, prevRec.fromPath, prevRec.toPath, prevRec.entry)) {
      ops.push({
        type: 'remove',
        fromPath: prevRec.fromPath,
        toPath: prevRec.toPath,
        fromName: prevRec.fromName,
        toName: prevRec.toName,
        entry: prevRec.entry,
      });
    }
  }

  return ops;
}

export async function applyFrontmatterLinkOps(app, ops, propName = DEFAULT_LINKS_PROPERTY) {
  if (!app || !app.vault || !app.fileManager || typeof app.fileManager.processFrontMatter !== 'function') {
    return [];
  }
  const applied = [];
  for (const op of ops || []) {
    const fileA = app.vault.getAbstractFileByPath(op.fromPath);
    const fileB = app.vault.getAbstractFileByPath(op.toPath);
    if (!isMarkdownFile(fileA) || !isMarkdownFile(fileB) || fileA.path === fileB.path) continue;

    let changedA = false;
    let changedB = false;

    const mutate = (fm) => {
      if (op.type === 'add') return addEntryToFrontmatter(fm, op.entry, propName);
      if (op.type === 'remove') return removeEntryFromFrontmatter(fm, op.entry, propName);
      if (op.type === 'replace') return replaceEntryInFrontmatter(fm, op.oldEntry, op.entry, propName);
      return false;
    };

    await app.fileManager.processFrontMatter(fileA, (fm) => { changedA = mutate(fm); });
    await app.fileManager.processFrontMatter(fileB, (fm) => { changedB = mutate(fm); });

    if (changedA || changedB) {
      applied.push({ ...op, changedA, changedB });
    }
  }
  return applied;
}
