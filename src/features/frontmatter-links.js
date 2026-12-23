// Bidirectional Markdown callout block linking for Markdown file nodes on Obsidian Canvas.
// Strictly .md files only. Preserves exact note title casing (including lowercase titles).
// Format inside <!-- cult-canvas-links:start --> ... <!-- cult-canvas-links:end -->:
//   > [!info]- Scheme links
//   > - [[scheme]]: [[from]] - [[to]]
//   > - [[scheme]]: [[from]] <label> [[to]]

export const LINKS_BLOCK_START = '<!-- cult-canvas-links:start -->';
export const LINKS_BLOCK_END = '<!-- cult-canvas-links:end -->';
export const DEFAULT_CALLOUT_TITLE = 'Scheme links';
export const LEGACY_FRONTMATTER_KEYS = [
  'scheme_links',
  '\u0441\u0432\u044f\u0437\u0438 \u043d\u0430 \u0441\u0445\u0435\u043c\u0430\u0445',
  '\u0441\u0432\u044f\u0437\u0438',
];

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
    ? '[[' + scheme + ']]: [[' + from + ']] ' + label + ' [[' + to + ']]'
    : '[[' + scheme + ']]: [[' + from + ']] - [[' + to + ']]';
}

export function extractEntrySchemeName(entry) {
  if (typeof entry !== 'string') return '';
  const m = entry.trim().match(/^\[\[([^\]]+)\]\]:\s*/);
  return m ? m[1] : '';
}

export function parseLinksBlockEntries(markdown) {
  if (typeof markdown !== 'string' || !markdown) return [];
  const startIdx = markdown.indexOf(LINKS_BLOCK_START);
  if (startIdx < 0) return [];
  const endIdx = markdown.indexOf(LINKS_BLOCK_END, startIdx + LINKS_BLOCK_START.length);
  if (endIdx < 0) return [];

  const inner = markdown.slice(startIdx + LINKS_BLOCK_START.length, endIdx);
  const lines = inner.split(/\r?\n/);
  const entries = [];
  const seen = new Set();
  for (const line of lines) {
    const m = line.match(/^\s*>\s*-\s*(\[\[[^\]]+\]\]:\s*\[\[[^\]]+\]\].*\[\[[^\]]+\]\])\s*$/);
    if (!m) continue;
    const entry = m[1].trim();
    if (!seen.has(entry)) {
      seen.add(entry);
      entries.push(entry);
    }
  }
  return entries;
}

export function renderLinksBlock(entries, calloutTitle = DEFAULT_CALLOUT_TITLE) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const unique = [];
  const seen = new Set();
  for (const raw of entries) {
    const e = typeof raw === 'string' ? raw.trim() : '';
    if (e && !seen.has(e)) {
      seen.add(e);
      unique.push(e);
    }
  }
  if (unique.length === 0) return '';

  const title = (typeof calloutTitle === 'string' && calloutTitle.trim()) || DEFAULT_CALLOUT_TITLE;
  const lines = [
    LINKS_BLOCK_START,
    '> [!info]- ' + title,
    ...unique.map((e) => '> - ' + e),
    LINKS_BLOCK_END,
  ];
  return lines.join('\n');
}

export function updateNoteLinksBlockForScheme(markdown, schemeName, nextSchemeEntries = [], calloutTitle = DEFAULT_CALLOUT_TITLE) {
  const source = typeof markdown === 'string' ? markdown : '';
  const eol = source.includes('\r\n') ? '\r\n' : '\n';

  const existing = parseLinksBlockEntries(source);
  const preserved = existing.filter((entry) => extractEntrySchemeName(entry) !== schemeName);
  const combined = [...preserved];
  const seen = new Set(preserved);
  for (const entry of nextSchemeEntries || []) {
    const clean = typeof entry === 'string' ? entry.trim() : '';
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      combined.push(clean);
    }
  }

  const block = renderLinksBlock(combined, calloutTitle).replace(/\n/g, eol);
  const startIdx = source.indexOf(LINKS_BLOCK_START);
  const endIdx = startIdx >= 0 ? source.indexOf(LINKS_BLOCK_END, startIdx + LINKS_BLOCK_START.length) : -1;

  let nextContent;
  if (startIdx >= 0 && endIdx >= 0) {
    const before = source.slice(0, startIdx);
    const after = source.slice(endIdx + LINKS_BLOCK_END.length);
    if (!block) {
      const beforeTrimmed = before.replace(/[ \t]*(\r?\n)+$/, '');
      const afterTrimmed = after.replace(/^(\r?\n)+/, '');
      if (beforeTrimmed && afterTrimmed) {
        nextContent = beforeTrimmed + eol + eol + afterTrimmed;
      } else if (beforeTrimmed) {
        nextContent = beforeTrimmed + eol;
      } else if (afterTrimmed) {
        nextContent = afterTrimmed;
      } else {
        nextContent = '';
      }
    } else {
      nextContent = before + block + after;
    }
  } else if (!block) {
    nextContent = source;
  } else {
    const trimmedEnd = source.replace(/(\r?\n)+$/, '');
    nextContent = trimmedEnd ? trimmedEnd + eol + eol + block + eol : block + eol;
  }

  return {
    content: nextContent,
    changed: nextContent !== source,
    totalEntries: combined.length,
  };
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

export function collectNoteEntriesFromSnapshot(snapshotMap) {
  const byFile = new Map();
  if (!snapshotMap) return byFile;
  const push = (filePath, entry) => {
    let list = byFile.get(filePath);
    if (!list) {
      list = [];
      byFile.set(filePath, list);
    }
    if (!list.includes(entry)) list.push(entry);
  };
  for (const rec of snapshotMap.values()) {
    if (!rec || rec.unlinked) continue;
    push(rec.fromPath, rec.entry);
    push(rec.toPath, rec.entry);
  }
  return byFile;
}

export function diffEdgeSnapshots(prevMap, nextMap) {
  const ops = [];
  const prev = prevMap || new Map();
  const next = nextMap || new Map();

  for (const [id, nextRec] of next.entries()) {
    const prevRec = prev.get(id);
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
    if (prevRec && !prevRec.unlinked && nextRec.unlinked) {
      ops.push({
        type: 'remove',
        fromPath: prevRec.fromPath,
        toPath: prevRec.toPath,
        fromName: prevRec.fromName,
        toName: prevRec.toName,
        entry: prevRec.entry,
      });
      continue;
    }
    if (prevRec && !prevRec.unlinked && !nextRec.unlinked && (prevRec.entry !== nextRec.entry || prevRec.fromPath !== nextRec.fromPath || prevRec.toPath !== nextRec.toPath)) {
      ops.push({
        type: 'replace',
        oldFromPath: prevRec.fromPath,
        oldToPath: prevRec.toPath,
        fromPath: nextRec.fromPath,
        toPath: nextRec.toPath,
        fromName: nextRec.fromName,
        toName: nextRec.toName,
        oldEntry: prevRec.entry,
        entry: nextRec.entry,
      });
    }
  }

  for (const [id, prevRec] of prev.entries()) {
    if (next.has(id) || prevRec.unlinked) continue;
    ops.push({
      type: 'remove',
      fromPath: prevRec.fromPath,
      toPath: prevRec.toPath,
      fromName: prevRec.fromName,
      toName: prevRec.toName,
      entry: prevRec.entry,
    });
  }

  return ops;
}

export function cleanLegacyFrontmatterForScheme(frontmatter, schemeName) {
  if (!frontmatter || typeof frontmatter !== 'object' || !schemeName) return false;
  const prefix = '[[' + schemeName + ']]:';
  let changed = false;
  for (const key of LEGACY_FRONTMATTER_KEYS) {
    if (!(key in frontmatter)) continue;
    const val = frontmatter[key];
    if (Array.isArray(val)) {
      const next = val.filter((item) => typeof item !== 'string' || !item.trim().startsWith(prefix));
      if (next.length !== val.length) {
        if (next.length === 0) delete frontmatter[key];
        else frontmatter[key] = next;
        changed = true;
      }
    } else if (typeof val === 'string' && val.trim().startsWith(prefix)) {
      delete frontmatter[key];
      changed = true;
    }
  }
  return changed;
}

export async function syncCanvasCalloutLinks(app, ops, nextSnapshot, schemeName, calloutTitle = DEFAULT_CALLOUT_TITLE) {
  if (!app || !app.vault || !schemeName || !Array.isArray(ops) || ops.length === 0) {
    return [];
  }

  const affectedPaths = new Set();
  for (const op of ops) {
    if (op.fromPath) affectedPaths.add(op.fromPath);
    if (op.toPath) affectedPaths.add(op.toPath);
    if (op.oldFromPath) affectedPaths.add(op.oldFromPath);
    if (op.oldToPath) affectedPaths.add(op.oldToPath);
  }

  const entriesByFile = collectNoteEntriesFromSnapshot(nextSnapshot);
  const updatedFiles = new Set();

  for (const filePath of affectedPaths) {
    const file = typeof app.vault.getAbstractFileByPath === 'function'
      ? app.vault.getAbstractFileByPath(filePath)
      : null;
    if (!isMarkdownFile(file)) continue;

    if (app.fileManager && typeof app.fileManager.processFrontMatter === 'function') {
      try {
        await app.fileManager.processFrontMatter(file, (fm) => {
          cleanLegacyFrontmatterForScheme(fm, schemeName);
        });
      } catch (_err) {
        // Ignore if file has malformed YAML; still update the callout block safely
      }
    }

    const nextEntries = entriesByFile.get(filePath) || [];
    let didChange = false;
    if (typeof app.vault.process === 'function') {
      await app.vault.process(file, (content) => {
        const res = updateNoteLinksBlockForScheme(content, schemeName, nextEntries, calloutTitle);
        didChange = res.changed;
        return res.content;
      });
    } else if (typeof app.vault.read === 'function' && typeof app.vault.modify === 'function') {
      const content = await app.vault.read(file);
      const res = updateNoteLinksBlockForScheme(content, schemeName, nextEntries, calloutTitle);
      if (res.changed) {
        await app.vault.modify(file, res.content);
        didChange = true;
      }
    }
    if (didChange) updatedFiles.add(filePath);
  }

  return ops.filter((op) => updatedFiles.has(op.fromPath) || updatedFiles.has(op.toPath) || updatedFiles.has(op.oldFromPath) || updatedFiles.has(op.oldToPath));
}
