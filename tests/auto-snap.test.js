import { describe, it, expect, vi } from 'vitest';
import {
  computeAutoSides,
  isEdgeSidesLocked,
  setEdgeSidesLockedData,
  shouldAutoSnapEdge,
  snapEdgeSides,
  snapConnectedEdges,
} from '../src/features/auto-snap.js';

describe('auto-snap arrow geometry', () => {
  const box = (x, y, width = 200, height = 100) => ({ x, y, width, height });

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
    // Equal gap: gapX = 100, gapY = 110 (only 10% larger, within 18% hysteresis)
    const bNearDiag = box(200, 210, 100, 100);
    // Currently horizontal -> stays horizontal
    expect(computeAutoSides(a, bNearDiag, 'right', 'left')).toEqual({
      fromSide: 'right',
      toSide: 'left',
    });
    // Currently vertical -> stays vertical
    expect(computeAutoSides(a, bNearDiag, 'bottom', 'top')).toEqual({
      fromSide: 'bottom',
      toSide: 'top',
    });
    // Clearly past hysteresis threshold: gapX = 100, gapY = 160 -> switches to vertical
    const bClearlyBelow = box(200, 260, 100, 100);
    expect(computeAutoSides(a, bClearlyBelow, 'right', 'left')).toEqual({
      fromSide: 'bottom',
      toSide: 'top',
    });
  });

  it('handles overlapping boxes gracefully without NaN', () => {
    expect(computeAutoSides(box(0, 0, 200, 100), box(0, 0, 200, 100), 'bottom', 'top')).toEqual({
      fromSide: 'bottom',
      toSide: 'top',
    });
    expect(computeAutoSides(box(0, 0, 200, 100), box(60, 10, 200, 100))).toEqual({
      fromSide: 'right',
      toSide: 'left',
    });
  });

  it('respects per-edge manual lock and global setting', () => {
    const n1 = box(0, 0);
    const n2 = box(0, 300);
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

  it('updates connected edges on canvas when nodes move', () => {
    const n1 = box(0, 0);
    const n2 = box(0, 300);
    const n3 = box(500, 0);
    const dataStore = new Map();
    const makeEdge = (id, a, b, fromSide, toSide) => {
      dataStore.set(id, { id, fromSide, toSide });
      return {
        id,
        from: { node: a, side: fromSide },
        to: { node: b, side: toSide },
        unknownData: {},
        getData: () => dataStore.get(id),
        setData: vi.fn((next) => {
          dataStore.set(id, next);
          // mirror runtime side updates
        }),
        updatePath: vi.fn(),
      };
    };
    const e1 = makeEdge('e1', n1, n2, 'right', 'left');
    const e2 = makeEdge('e2', n1, n3, 'right', 'left');
    const canvas = {
      edges: new Map([['e1', e1], ['e2', e2]]),
      markMoved: vi.fn(),
      markDirty: vi.fn(),
    };
    const count = snapConnectedEdges(canvas, [n2]);
    expect(count).toBe(1);
    expect(e1.setData).toHaveBeenCalledWith({ id: 'e1', fromSide: 'bottom', toSide: 'top' });
    expect(e2.setData).not.toHaveBeenCalled();
    expect(canvas.markMoved).toHaveBeenCalledWith(e1);
    expect(canvas.markDirty).toHaveBeenCalledWith(e1);
  });
});
