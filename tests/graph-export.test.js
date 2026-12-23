import { describe, it, expect } from 'vitest';
import {
  GRAPH_EXPORT_FORMAT,
  GRAPH_EXPORT_VERSION,
  buildExportFilePath,
  exportCanvasToGraphJson,
} from '../src/features/graph-export.js';

describe('JSON graph export', () => {
  it('computes clean .graph.json sibling path', () => {
    expect(buildExportFilePath('projects/save-yourself/act1.canvas')).toBe('projects/save-yourself/act1.graph.json');
    expect(buildExportFilePath('')).toBe('canvas-export.graph.json');
  });

  it('exports groups, nodes with resolved .md paths & preserved lowercase casing, and edge metadata', () => {
    const sampleCanvas = {
      nodes: [
        { id: 'g1', type: 'group', x: 0, y: 0, width: 600, height: 400, label: 'act 1', color: '5' },
        { id: 'n1', type: 'file', x: 50, y: 50, width: 200, height: 100, file: 'notes/intro scene.md' },
        { id: 'n2', type: 'file', x: 320, y: 50, width: 200, height: 100, file: 'attachments/ref.png' },
        { id: 'n3', type: 'text', x: 800, y: 50, width: 180, height: 90, text: 'twist note', styleAttributes: { gbKind: 'sticky' } },
      ],
      edges: [
        { id: 'e1', fromNode: 'n1', fromSide: 'right', toNode: 'n2', toSide: 'left', label: 'ref', cultUnlinked: true },
        { id: 'e2', fromNode: 'n1', fromSide: 'bottom', toNode: 'n3', toSide: 'left', cultLockSides: true },
      ],
    };

    const out = exportCanvasToGraphJson(sampleCanvas, {
      sourceCanvas: 'boards/act1.canvas',
      exportedAt: '2026-12-23T14:00:00.000Z',
    });

    expect(out.format).toBe(GRAPH_EXPORT_FORMAT);
    expect(out.version).toBe(GRAPH_EXPORT_VERSION);
    expect(out.sourceCanvas).toBe('boards/act1.canvas');
    expect(out.groups).toHaveLength(1);
    expect(out.nodes).toHaveLength(3);
    expect(out.edges).toHaveLength(2);

    const mdNode = out.nodes.find((n) => n.id === 'n1');
    expect(mdNode.isMarkdown).toBe(true);
    expect(mdNode.noteName).toBe('intro scene');
    expect(mdNode.groupId).toBe('g1');

    const imgNode = out.nodes.find((n) => n.id === 'n2');
    expect(imgNode.isMarkdown).toBe(false);
    expect(imgNode.noteName).toBeUndefined();
    expect(imgNode.groupId).toBe('g1');

    const stickyNode = out.nodes.find((n) => n.id === 'n3');
    expect(stickyNode.kind).toBe('sticky');
    expect(stickyNode.groupId).toBeNull();

    expect(out.edges[0]).toMatchObject({ id: 'e1', linked: false, lockedSides: false, label: 'ref' });
    expect(out.edges[1]).toMatchObject({ id: 'e2', linked: true, lockedSides: true });
  });
});
