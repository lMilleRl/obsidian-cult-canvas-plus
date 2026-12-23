// Clean, engine-friendly JSON graph export for Obsidian .canvas boards.

import { isUnlinkedEdge } from './frontmatter-links.js';
import { isEdgeSidesLocked } from './auto-snap.js';

export const GRAPH_EXPORT_FORMAT = 'cult-canvas-graph';
export const GRAPH_EXPORT_VERSION = 1;

function rectContainsCenter(group, node) {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  return (
    cx >= group.x &&
    cx <= group.x + group.width &&
    cy >= group.y &&
    cy <= group.y + group.height
  );
}

export function resolveNoteBasename(filePath) {
  if (typeof filePath !== 'string' || !filePath) return null;
  const slash = filePath.lastIndexOf('/');
  const name = slash >= 0 ? filePath.slice(slash + 1) : filePath;
  if (!name.toLowerCase().endsWith('.md')) return null;
  return name.slice(0, -3);
}

export function buildExportFilePath(canvasPath) {
  if (typeof canvasPath !== 'string' || !canvasPath.trim()) {
    return 'canvas-export.graph.json';
  }
  return canvasPath.replace(/\.canvas$/i, '') + '.graph.json';
}

export function exportCanvasToGraphJson(canvasData, options = {}) {
  const rawNodes = Array.isArray(canvasData && canvasData.nodes) ? canvasData.nodes : [];
  const rawEdges = Array.isArray(canvasData && canvasData.edges) ? canvasData.edges : [];

  const groups = [];
  const nonGroupNodes = [];

  for (const n of rawNodes) {
    if (!n || typeof n !== 'object') continue;
    if (n.type === 'group') {
      groups.push({
        id: n.id,
        label: n.label || '',
        x: n.x,
        y: n.y,
        width: n.width,
        height: n.height,
        color: n.color || null,
      });
    } else {
      nonGroupNodes.push(n);
    }
  }

  // Sort groups smallest-area first so nested groups assign the tightest enclosing group
  const groupsByArea = [...groups].sort((a, b) => (a.width * a.height) - (b.width * b.height));

  const nodes = nonGroupNodes.map((n) => {
    const enclosing = groupsByArea.find((g) => rectContainsCenter(g, n));
    const sa = n.styleAttributes || {};
    const kind = n.gbStroke
      ? 'stroke'
      : sa.gbKind || sa.shape || n.type || 'text';

    const out = {
      id: n.id,
      type: n.type || 'text',
      kind,
      x: n.x,
      y: n.y,
      width: n.width,
      height: n.height,
      color: n.color || null,
      groupId: enclosing ? enclosing.id : null,
    };

    if (n.type === 'text') {
      out.text = typeof n.text === 'string' ? n.text : '';
    } else if (n.type === 'file') {
      const filePath = typeof n.file === 'string' ? n.file : '';
      const isMarkdown = filePath.toLowerCase().endsWith('.md');
      out.filePath = filePath;
      out.isMarkdown = isMarkdown;
      if (isMarkdown) {
        out.noteName = resolveNoteBasename(filePath);
      }
      if (n.subpath) out.subpath = n.subpath;
    } else if (n.type === 'link') {
      out.url = n.url || '';
    }

    return out;
  });

  const edges = rawEdges
    .filter((e) => e && typeof e === 'object')
    .map((e) => ({
      id: e.id,
      fromNode: e.fromNode,
      fromSide: e.fromSide || null,
      toNode: e.toNode,
      toSide: e.toSide || null,
      label: e.label || '',
      color: e.color || null,
      linked: !isUnlinkedEdge(e),
      lockedSides: isEdgeSidesLocked(e),
    }));

  return {
    format: GRAPH_EXPORT_FORMAT,
    version: GRAPH_EXPORT_VERSION,
    exportedAt: options.exportedAt || new Date().toISOString(),
    sourceCanvas: options.sourceCanvas || null,
    groups,
    nodes,
    edges,
  };
}
