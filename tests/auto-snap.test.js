import { describe, it, expect, vi } from 'vitest';
import {
  computeAutoSides,
  isRealCanvasNode,
  isEdgeSidesLocked,
  setEdgeSidesLockedData,
  shouldAutoSnapEdge,
  snapEdgeSides,
  snapConnectedEdges,
} from '../src/features/auto-snap.js';

describe('auto-snap arrow geometry', () => {
  const box = (x, y, width = 200, height = 100, id = 'n') => ({ id, x, y, width, height });

  it('snaps horizontally right -> left when target is to the right', () => {
    expect(computeAutoSides(box(0, 0), box(300, 10))).toEqual({
      fromSide: 'right',
      toSide: 'left',
    });
  });

  it('snaps horizontally left -> right when target is to the left', () => {
    expect(computeAutoSides(box(300, 0), box(0, 0))).toEqual({
      fromSide: 'left',
      toSide: 'right',
    });
  });

  it('snaps vertically bottom -> top when target is below', () => {
    expect(computeAutoSides(box(0, 0), box(10, 220))).toEqual({
      fromSide: 'bottom',
      toSide: 'top',
    });
  });

  it('snaps vertically top -> bottom when target is above', () => {
    expect(computeAutoSides(box(0, 250), box(0, 0))).toEqual({
      fromSide: 'top',
      toSide: 'bottom',
    });
  });

  it('handles wide cards stacked vertically (prefers vertical non-overlapping gap)', () => {
    const topCard = box(0, 0, 420, 80);
    const bottomCard = box(140, 130, 420, 80);
    expect(computeAutoSides(topCard, bottomCard)).toEqual({
      fromSide: 'bottom',
      toSide: 'top',
    });
  });

  it('applies hysteresis near 45-degree diagonal to prevent flickering', () => {
    const a = box(0, 0, 100, 100);
    const bNearDiag = box(200, 210, 100, 100);
    expect(computeAutoSides(a, bNearDiag, 'right', 'left')).toEqual({
      fromSide: 'right',
      toSide: 'left',
    });
    expect(computeAutoSides(a, bNearDiag, 'bottom', 'top')).toEqual({
      fromSide: 'bottom',
      toSide: 'top',
    });
    const bClearlyBelow = box(200, 260, 100, 100);
    expect(computeAutoSides(a, bClearlyBelow, 'right', 'left')).toEqual({
      fromSide: 'bottom',
      toSide: 'top',
    });
  });

  it('NEVER snaps an in-progress drag arrow whose target is a dummy cursor node (0x0 or not in canvas.nodes)', () => {
    const realFrom = box(100, 100, 200, 100, 'n1');
    const dummyCursor = { id: 'dummy', x: 50, y: 0, width: 0, height: 0 };
    const ghostNode = box(100, 0, 200, 100, 'not-in-canvas');
    const canvas = { nodes: new Map([['n1', realFrom]]) };

    expect(isRealCanvasNode(realFrom, canvas)).toBe(true);
    expect(isRealCanvasNode(dummyCursor, canvas)).toBe(false);
    expect(isRealCanvasNode(ghostNode, canvas)).toBe(false);

    const draggingEdge = {
      id: 'e-drag',
      from: { node: realFrom, side: 'bottom' },
      to: { node: dummyCursor, side: 'top' },
      unknownData: {},
      update: vi.fn(),
    };
    expect(shouldAutoSnapEdge(draggingEdge, true, canvas)).toBe(false);
    expect(snapEdgeSides(draggingEdge, { enabled: true, canvas })).toBe(false);
    expect(draggingEdge.from.side).toBe('bottom');
    expect(draggingEdge.update).not.toHaveBeenCalled();
  });

  it('respects per-edge manual lock and global setting', () => {
    const n1 = box(0, 0, 200, 100, 'n1');
    const n2 = box(0, 300, 200, 100, 'n2');
    const edge = {
      from: { node: n1, side: 'right' },
      to: { node: n2, side: 'left' },
      unknownData: { cultLockSides: true },
    };
    expect(isEdgeSidesLocked(edge)).toBe(true);
    expect(shouldAutoSnapEdge(edge, true)).toBe(false);
    expect(snapEdgeSides(edge)).toBe(false);

    const unlocked = setEdgeSidesLockedData(edge.unknownData, false);
    expect(unlocked.cultLockSides).toBeUndefined();
    const locked = setEdgeSidesLockedData({}, true);
    expect(locked.cultLockSides).toBe(true);
  });

  it('updates connected edges via edge.update(from, to) when real nodes move', () => {
    const n1 = box(0, 0, 200, 100, 'n1');
    const n2 = box(0, 300, 200, 100, 'n2');
    const n3 = box(500, 0, 200, 100, 'n3');
    const makeEdge = (id, a, b, fromSide, toSide) => ({
      id,
      from: { node: a, side: fromSide },
      to: { node: b, side: toSide },
      unknownData: {},
      update: vi.fn(),
      updatePath: vi.fn(),
    });
    const e1 = makeEdge('e1', n1, n2, 'right', 'left');
    const e2 = makeEdge('e2', n1, n3, 'right', 'left');
    const canvas = {
      nodes: new Map([['n1', n1], ['n2', n2], ['n3', n3]]),
      edges: new Map([['e1', e1], ['e2', e2]]),
      markMoved: vi.fn(),
      markDirty: vi.fn(),
    };
    const count = snapConnectedEdges(canvas, [n2]);
    expect(count).toBe(1);
    expect(e1.from.side).toBe('bottom');
    expect(e1.to.side).toBe('top');
    expect(e1.update).toHaveBeenCalledWith(e1.from, e1.to);
    expect(e2.update).not.toHaveBeenCalled();
    expect(canvas.markMoved).toHaveBeenCalledWith(e1);
    expect(canvas.markDirty).toHaveBeenCalledWith(e1);
  });
});
