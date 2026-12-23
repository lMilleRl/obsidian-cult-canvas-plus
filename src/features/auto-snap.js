// Auto-snapping arrow attachment sides with diagonal hysteresis and per-edge manual lock.

export const DEFAULT_HYSTERESIS = 0.18;
export const DEFAULT_MIN_GAP_SWITCH = 8;

export function getNodeBox(node) {
  if (!node) return null;
  const x = Number(node.x);
  const y = Number(node.y);
  const width = Number(node.width);
  const height = Number(node.height);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }
  return { x, y, width: Math.max(0, width), height: Math.max(0, height) };
}

export function isRealCanvasNode(node, canvas = null) {
  const box = getNodeBox(node);
  if (!box || box.width <= 0 || box.height <= 0) return false;
  if (canvas && canvas.nodes && typeof canvas.nodes.has === 'function') {
    if (!node.id || !canvas.nodes.has(node.id)) return false;
  }
  return true;
}

export function sideOrientation(side) {
  if (side === 'left' || side === 'right') return 'horizontal';
  if (side === 'top' || side === 'bottom') return 'vertical';
  return null;
}

export function computeAutoSides(fromBox, toBox, prevFromSide = null, prevToSide = null, options = {}) {
  const from = getNodeBox(fromBox);
  const to = getNodeBox(toBox);
  if (!from || !to) {
    return {
      fromSide: prevFromSide || 'right',
      toSide: prevToSide || 'left',
    };
  }

  const hysteresis = Number.isFinite(options.hysteresis) ? Math.max(0, options.hysteresis) : DEFAULT_HYSTERESIS;
  const minGapSwitch = Number.isFinite(options.minGapSwitch) ? Math.max(0, options.minGapSwitch) : DEFAULT_MIN_GAP_SWITCH;

  const fcX = from.x + from.width / 2;
  const fcY = from.y + from.height / 2;
  const tcX = to.x + to.width / 2;
  const tcY = to.y + to.height / 2;

  const dx = tcX - fcX;
  const dy = tcY - fcY;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (absDx < 1 && absDy < 1) {
    return {
      fromSide: prevFromSide || 'right',
      toSide: prevToSide || 'left',
    };
  }

  const halfW = (from.width + to.width) / 2;
  const halfH = (from.height + to.height) / 2;
  const gapX = absDx - halfW;
  const gapY = absDy - halfH;

  const prevOrient = sideOrientation(prevFromSide) || sideOrientation(prevToSide);
  const factor = 1 + hysteresis;
  let orientation;

  if (gapX > 0 && gapY <= 0) {
    orientation = 'horizontal';
  } else if (gapY > 0 && gapX <= 0) {
    orientation = 'vertical';
  } else if (gapX > 0 && gapY > 0) {
    if (prevOrient === 'horizontal') {
      orientation = gapY > gapX * factor && (gapY - gapX) > minGapSwitch ? 'vertical' : 'horizontal';
    } else if (prevOrient === 'vertical') {
      orientation = gapX > gapY * factor && (gapX - gapY) > minGapSwitch ? 'horizontal' : 'vertical';
    } else {
      orientation = gapX >= gapY ? 'horizontal' : 'vertical';
    }
  } else {
    const nx = absDx / Math.max(1, halfW);
    const ny = absDy / Math.max(1, halfH);
    if (prevOrient === 'horizontal') {
      orientation = ny > nx * factor ? 'vertical' : 'horizontal';
    } else if (prevOrient === 'vertical') {
      orientation = nx > ny * factor ? 'horizontal' : 'vertical';
    } else {
      orientation = nx >= ny ? 'horizontal' : 'vertical';
    }
  }

  if (orientation === 'horizontal') {
    return dx >= 0
      ? { fromSide: 'right', toSide: 'left' }
      : { fromSide: 'left', toSide: 'right' };
  }
  return dy >= 0
    ? { fromSide: 'bottom', toSide: 'top' }
    : { fromSide: 'top', toSide: 'bottom' };
}

export function isEdgeSidesLocked(edge) {
  if (!edge) return false;
  return Boolean(edge.cultLockSides || (edge.unknownData && edge.unknownData.cultLockSides));
}

export function setEdgeSidesLockedData(data, locked) {
  const next = { ...(data || {}) };
  if (locked) next.cultLockSides = true;
  else delete next.cultLockSides;
  return next;
}

export function shouldAutoSnapEdge(edge, autoSnapEnabled = true, canvas = null) {
  if (!autoSnapEnabled || !edge) return false;
  if (isEdgeSidesLocked(edge)) return false;
  if (!edge.from || !edge.to || !edge.from.node || !edge.to.node) return false;
  if (edge.from.node === edge.to.node) return false;
  if (!isRealCanvasNode(edge.from.node, canvas) || !isRealCanvasNode(edge.to.node, canvas)) return false;
  return true;
}

export function snapEdgeSides(edge, options = {}) {
  const canvas = options.canvas || null;
  if (!shouldAutoSnapEdge(edge, options.enabled !== false, canvas)) return false;
  const prevFrom = edge.from.side;
  const prevTo = edge.to.side;
  const { fromSide, toSide } = computeAutoSides(edge.from.node, edge.to.node, prevFrom, prevTo, options);
  if (fromSide === prevFrom && toSide === prevTo) return false;

  edge.from.side = fromSide;
  edge.to.side = toSide;
  if (typeof edge.update === 'function') {
    edge.update(edge.from, edge.to);
  } else if (typeof edge.getData === 'function' && typeof edge.setData === 'function') {
    const data = edge.getData();
    edge.setData({ ...data, fromSide, toSide });
  }
  if (typeof edge.updatePath === 'function') edge.updatePath();
  return true;
}

export function snapConnectedEdges(canvas, movedNodes = null, options = {}) {
  if (!canvas || !canvas.edges || options.enabled === false) return 0;
  const filterSet = movedNodes ? new Set(movedNodes) : null;
  let updated = 0;
  for (const edge of canvas.edges.values()) {
    if (filterSet && !filterSet.has(edge.from && edge.from.node) && !filterSet.has(edge.to && edge.to.node)) {
      continue;
    }
    if (snapEdgeSides(edge, { ...options, canvas })) {
      if (typeof canvas.markMoved === 'function') canvas.markMoved(edge);
      if (typeof canvas.markDirty === 'function') canvas.markDirty(edge);
      updated++;
    }
  }
  return updated;
}
