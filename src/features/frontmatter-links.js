// Bidirectional YAML frontmatter linking for Markdown file nodes on Obsidian Canvas.
// Strictly .md files only. Preserves exact note title casing (including lowercase titles).

export const DEFAULT_LINKS_PROPERTY = '\u0441\u0432\u044f\u0437\u0438'; // "связи"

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

  // Reject non-file node types explicitly (text, link, group, etc.)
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

  // Fallback lightweight descriptor when vault lookup is unavailable (e.g. pure data checks)
  if (!vault) {
    const slash = filePath.lastIndexOf('/');
    const fileName = slash >= 0 ? filePath.slice(slash + 1) : filePath;
    const basename = fileName.replace(/\.md$/i, '');
    return { path: filePath, basename, extension: 'md' };
  }
  return null;
}

export function formatWikilink(file) {
  if (!file) return '';
  if (typeof file.basename === 'string' && file.basename.length > 0) {
    return `[[${file.basename}]]`;
  }
  if (typeof file.path === 'string') {
    const slash = file.path.lastIndexOf('/');
    const name = (slash >= 0 ? file.path.slice(slash + 1) : file.path).replace(/\.md$/i, '');
    return `[[${name}]]`;
  }
  return '';
}

export function extractLinkTarget(entry) {
  if (typeof entry !== 'string') return '';
  let s = entry.trim();
  if (s.startsWith('[[') && s.endsWith(']]')) {
    s = s.slice(2, -2).trim();
  }
  const pipeIdx = s.indexOf('|');
  if (pipeIdx >= 0) s = s.slice(0, pipeIdx).trim();
  const hashIdx = s.indexOf('#');
  if (hashIdx >= 0) s = s.slice(0, hashIdx).trim();
  const slashIdx = s.lastIndexOf('/');
  if (slashIdx >= 0) s = s.slice(slashIdx + 1).trim();
  return s.replace(/\.md$/i, '');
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

export function addLinkToFrontmatter(frontmatter, targetLink, propName = DEFAULT_LINKS_PROPERTY) {
  if (!frontmatter || typeof frontmatter !== 'object' || !targetLink) return false;
  const targetNorm = extractLinkTarget(targetLink).toLowerCase();
  if (!targetNorm) return false;

  const list = normalizeLinksList(frontmatter[propName]);
  const exists = list.some((item) => extractLinkTarget(item).toLowerCase() === targetNorm);
  if (exists) {
    // Still ensure normalized array if it was a single string
    if (!Array.isArray(frontmatter[propName])) {
      frontmatter[propName] = list;
      return true;
    }
    return false;
  }

  list.push(targetLink);
  frontmatter[propName] = list;
  return true;
}

export function removeLinkFromFrontmatter(frontmatter, targetLink, propName = DEFAULT_LINKS_PROPERTY) {
  if (!frontmatter || typeof frontmatter !== 'object' || !targetLink) return false;
  if (!(propName in frontmatter) || frontmatter[propName] === undefined || frontmatter[propName] === null) {
    return false;
  }
  const targetNorm = extractLinkTarget(targetLink).toLowerCase();
  if (!targetNorm) return false;

  const list = normalizeLinksList(frontmatter[propName]);
  const next = list.filter((item) => extractLinkTarget(item).toLowerCase() !== targetNorm);
  if (next.length === list.length) return false;

  frontmatter[propName] = next;
  return true;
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

export function getEdgeMarkdownPair(edge, vault = null) {
  if (!edge || !edge.from || !edge.to) return null;
  const fromFile = getMarkdownFileFromNode(edge.from.node, vault);
  const toFile = getMarkdownFileFromNode(edge.to.node, vault);
  if (!fromFile || !toFile) return null;
  if (fromFile.path && toFile.path && fromFile.path === toFile.path) return null;
  return { fromFile, toFile };
}

export function hasOtherLinkedEdge(edgesIterable, excludeEdgeId, pathA, pathB, vault = null) {
  if (!edgesIterable || !pathA || !pathB) return false;
  for (const edge of edgesIterable) {
    if (!edge) continue;
    if (excludeEdgeId && edge.id === excludeEdgeId) continue;
    if (isUnlinkedEdge(edge)) continue;
    const pair = getEdgeMarkdownPair(edge, vault);
    if (!pair) continue;
    const a = pair.fromFile.path;
    const b = pair.toFile.path;
    if ((a === pathA && b === pathB) || (a === pathB && b === pathA)) {
      return true;
    }
  }
  return false;
}

export async function syncBidirectionalLink(app, fileA, fileB, action, propName = DEFAULT_LINKS_PROPERTY) {
  if (!app || !app.fileManager || typeof app.fileManager.processFrontMatter !== 'function') {
    return { changedA: false, changedB: false, linkA: '', linkB: '' };
  }
  if (!isMarkdownFile(fileA) || !isMarkdownFile(fileB) || fileA.path === fileB.path) {
    return { changedA: false, changedB: false, linkA: '', linkB: '' };
  }

  const linkToB = formatWikilink(fileB);
  const linkToA = formatWikilink(fileA);
  const mutate = action === 'remove' ? removeLinkFromFrontmatter : addLinkToFrontmatter;

  let changedA = false;
  let changedB = false;

  await app.fileManager.processFrontMatter(fileA, (fm) => {
    changedA = mutate(fm, linkToB, propName);
  });
  await app.fileManager.processFrontMatter(fileB, (fm) => {
    changedB = mutate(fm, linkToA, propName);
  });

  return { changedA, changedB, linkA: linkToB, linkB: linkToA };
}

export async function handleEdgeCreatedLink(app, edge, { unlinked = false, propName = DEFAULT_LINKS_PROPERTY } = {}) {
  if (unlinked || isUnlinkedEdge(edge)) {
    return { synced: false, reason: 'unlinked' };
  }
  const pair = getEdgeMarkdownPair(edge, app && app.vault);
  if (!pair) {
    return { synced: false, reason: 'not-markdown-pair' };
  }
  const result = await syncBidirectionalLink(app, pair.fromFile, pair.toFile, 'add', propName);
  return { synced: result.changedA || result.changedB, pair, ...result };
}

export async function handleEdgeRemovedLink(app, canvas, removedEdge, propName = DEFAULT_LINKS_PROPERTY) {
  if (!removedEdge || isUnlinkedEdge(removedEdge)) {
    return { removed: false, reason: 'unlinked' };
  }
  const vault = app && app.vault;
  const pair = getEdgeMarkdownPair(removedEdge, vault);
  if (!pair) {
    return { removed: false, reason: 'not-markdown-pair' };
  }
  const edges = canvas && canvas.edges ? canvas.edges.values() : [];
  if (hasOtherLinkedEdge(edges, removedEdge.id, pair.fromFile.path, pair.toFile.path, vault)) {
    return { removed: false, reason: 'other-edge-exists', pair };
  }
  const result = await syncBidirectionalLink(app, pair.fromFile, pair.toFile, 'remove', propName);
  return { removed: result.changedA || result.changedB, pair, ...result };
}

export async function toggleEdgeLinkState(app, canvas, edge, propName = DEFAULT_LINKS_PROPERTY) {
  if (!edge) return { toggled: false, unlinked: false };
  const currentlyUnlinked = isUnlinkedEdge(edge);
  const nextUnlinked = !currentlyUnlinked;

  if (typeof edge.getData === 'function' && typeof edge.setData === 'function') {
    edge.setData(setEdgeUnlinkedData(edge.getData(), nextUnlinked));
  } else {
    edge.unknownData = setEdgeUnlinkedData(edge.unknownData, nextUnlinked);
  }

  const vault = app && app.vault;
  const pair = getEdgeMarkdownPair(edge, vault);
  if (!pair) {
    return { toggled: true, unlinked: nextUnlinked, synced: false, reason: 'not-markdown-pair' };
  }

  if (nextUnlinked) {
    const edges = canvas && canvas.edges ? canvas.edges.values() : [];
    if (hasOtherLinkedEdge(edges, edge.id, pair.fromFile.path, pair.toFile.path, vault)) {
      return { toggled: true, unlinked: true, synced: false, reason: 'other-edge-exists', pair };
    }
    const res = await syncBidirectionalLink(app, pair.fromFile, pair.toFile, 'remove', propName);
    return { toggled: true, unlinked: true, synced: res.changedA || res.changedB, pair, ...res };
  }

  const res = await syncBidirectionalLink(app, pair.fromFile, pair.toFile, 'add', propName);
  return { toggled: true, unlinked: false, synced: res.changedA || res.changedB, pair, ...res };
}
