// Quick gamedev scheme presets for Obsidian Canvas (JSON Canvas compatible).

export const PRESET_LIST = [
  { id: 'core-loop', icon: 'refresh-cw', titleKey: 'preset.coreLoop.title', descKey: 'preset.coreLoop.desc' },
  { id: 'meta-loop', icon: 'layers', titleKey: 'preset.metaLoop.title', descKey: 'preset.metaLoop.desc' },
  { id: 'resource-loop', icon: 'Coins', fallbackIcon: 'git-branch', titleKey: 'preset.resourceLoop.title', descKey: 'preset.resourceLoop.desc' },
  { id: 'scene-map', icon: 'map', titleKey: 'preset.sceneMap.title', descKey: 'preset.sceneMap.desc' },
  { id: 'character-relations', icon: 'users', titleKey: 'preset.characterRelations.title', descKey: 'preset.characterRelations.desc' },
];

function defaultIdGen() {
  let seq = 0;
  const prefix = Math.random().toString(36).slice(2, 10);
  return () => `${prefix}${(++seq).toString(36).padStart(4, '0')}`;
}

function makeTextNode(id, x, y, width, height, text, color, styleAttributes = null) {
  const node = { id, type: 'text', x: Math.round(x), y: Math.round(y), width, height, text };
  if (color) node.color = color;
  if (styleAttributes) node.styleAttributes = styleAttributes;
  return node;
}

function makeGroupNode(id, x, y, width, height, label, color) {
  const node = { id, type: 'group', x: Math.round(x), y: Math.round(y), width, height, label };
  if (color) node.color = color;
  return node;
}

function makeEdge(id, fromNode, fromSide, toNode, toSide, label = '', extra = null) {
  const edge = { id, fromNode, fromSide, toNode, toSide };
  if (label) edge.label = label;
  if (extra && typeof extra === 'object') Object.assign(edge, extra);
  return edge;
}

export function buildPreset(presetId, center = { x: 0, y: 0 }, translate = (k) => k, createId = null) {
  const nextId = typeof createId === 'function' ? createId : defaultIdGen();
  const cx = Number.isFinite(center && center.x) ? center.x : 0;
  const cy = Number.isFinite(center && center.y) ? center.y : 0;
  const tr = (key) => (typeof translate === 'function' ? translate(key) : key);

  const nodes = [];
  const edges = [];

  if (presetId === 'core-loop') {
    const gId = nextId();
    const n1 = nextId();
    const n2 = nextId();
    const n3 = nextId();
    const n4 = nextId();
    nodes.push(
      makeGroupNode(gId, cx - 420, cy - 260, 840, 520, tr('preset.coreLoop.title'), '5'),
      makeTextNode(n1, cx - 120, cy - 210, 240, 100, tr('preset.coreLoop.action'), '5'),
      makeTextNode(n2, cx + 150, cy - 50, 240, 100, tr('preset.coreLoop.challenge'), '1'),
      makeTextNode(n3, cx - 120, cy + 110, 240, 100, tr('preset.coreLoop.reward'), '4'),
      makeTextNode(n4, cx - 390, cy - 50, 240, 100, tr('preset.coreLoop.upgrade'), '6')
    );
    edges.push(
      makeEdge(nextId(), n1, 'right', n2, 'top', tr('preset.coreLoop.e1')),
      makeEdge(nextId(), n2, 'bottom', n3, 'right', tr('preset.coreLoop.e2')),
      makeEdge(nextId(), n3, 'left', n4, 'bottom', tr('preset.coreLoop.e3')),
      makeEdge(nextId(), n4, 'top', n1, 'left', tr('preset.coreLoop.e4'))
    );
    return { presetId, nodes, edges };
  }

  if (presetId === 'meta-loop') {
    const gId = nextId();
    const n1 = nextId();
    const n2 = nextId();
    const n3 = nextId();
    const n4 = nextId();
    nodes.push(
      makeGroupNode(gId, cx - 440, cy - 260, 880, 520, tr('preset.metaLoop.title'), '6'),
      makeTextNode(n1, cx - 130, cy - 210, 260, 100, tr('preset.metaLoop.session'), '5'),
      makeTextNode(n2, cx + 150, cy - 50, 260, 100, tr('preset.metaLoop.progress'), '4'),
      makeTextNode(n3, cx - 130, cy + 110, 260, 100, tr('preset.metaLoop.unlock'), '6'),
      makeTextNode(n4, cx - 410, cy - 50, 260, 100, tr('preset.metaLoop.goal'), '3')
    );
    edges.push(
      makeEdge(nextId(), n1, 'right', n2, 'top', tr('preset.metaLoop.e1')),
      makeEdge(nextId(), n2, 'bottom', n3, 'right', tr('preset.metaLoop.e2')),
      makeEdge(nextId(), n3, 'left', n4, 'bottom', tr('preset.metaLoop.e3')),
      makeEdge(nextId(), n4, 'top', n1, 'left', tr('preset.metaLoop.e4'))
    );
    return { presetId, nodes, edges };
  }

  if (presetId === 'resource-loop') {
    const gId = nextId();
    const nSrc = nextId();
    const nConv = nextId();
    const nPool = nextId();
    const nSink = nextId();
    const nLock = nextId();
    nodes.push(
      makeGroupNode(gId, cx - 480, cy - 230, 960, 460, tr('preset.resourceLoop.title'), '4'),
      makeTextNode(nSrc, cx - 440, cy - 160, 220, 100, tr('preset.resourceLoop.source'), '4'),
      makeTextNode(nConv, cx - 110, cy - 160, 220, 100, tr('preset.resourceLoop.converter'), '5'),
      makeTextNode(nPool, cx + 220, cy - 160, 220, 100, tr('preset.resourceLoop.pool'), '3'),
      makeTextNode(nSink, cx + 220, cy + 60, 220, 100, tr('preset.resourceLoop.sink'), '1'),
      makeTextNode(nLock, cx - 110, cy + 60, 220, 100, tr('preset.resourceLoop.lock'), '2')
    );
    edges.push(
      makeEdge(nextId(), nSrc, 'right', nConv, 'left', '+'),
      makeEdge(nextId(), nConv, 'right', nPool, 'left', tr('preset.resourceLoop.eConvert')),
      makeEdge(nextId(), nPool, 'bottom', nSink, 'top', '-'),
      makeEdge(nextId(), nSink, 'left', nLock, 'right', tr('preset.resourceLoop.eUnlock')),
      makeEdge(nextId(), nLock, 'left', nSrc, 'bottom', tr('preset.resourceLoop.eFeedback'))
    );
    return { presetId, nodes, edges };
  }

  if (presetId === 'scene-map') {
    const gId = nextId();
    const s1 = nextId();
    const s2 = nextId();
    const s3 = nextId();
    const sTwist = nextId();
    const sAtmo = nextId();
    nodes.push(
      makeGroupNode(gId, cx - 490, cy - 240, 980, 490, tr('preset.sceneMap.group'), '5'),
      makeTextNode(s1, cx - 450, cy - 160, 230, 110, tr('preset.sceneMap.scene1'), '5'),
      makeTextNode(s2, cx - 115, cy - 160, 230, 110, tr('preset.sceneMap.scene2'), '3'),
      makeTextNode(s3, cx + 220, cy - 160, 230, 110, tr('preset.sceneMap.scene3'), '1'),
      makeTextNode(sTwist, cx - 115, cy + 60, 230, 110, tr('preset.sceneMap.twist'), '6'),
      makeTextNode(sAtmo, cx - 450, cy + 60, 230, 110, tr('preset.sceneMap.atmosphere'), '4', { gbKind: 'sticky' })
    );
    edges.push(
      makeEdge(nextId(), s1, 'right', s2, 'left', tr('preset.sceneMap.eTransition')),
      makeEdge(nextId(), s2, 'right', s3, 'left', tr('preset.sceneMap.eEscalation')),
      makeEdge(nextId(), sTwist, 'top', s2, 'bottom', tr('preset.sceneMap.eHint'), { cultUnlinked: true }),
      makeEdge(nextId(), sTwist, 'right', s3, 'bottom', tr('preset.sceneMap.eReveal'), { cultUnlinked: true })
    );
    return { presetId, nodes, edges };
  }

  if (presetId === 'character-relations') {
    const gId = nextId();
    const p = nextId();
    const ally = nextId();
    const shadow = nextId();
    const motive = nextId();
    nodes.push(
      makeGroupNode(gId, cx - 440, cy - 260, 880, 520, tr('preset.characterRelations.title'), '2'),
      makeTextNode(p, cx - 120, cy - 60, 240, 110, tr('preset.characterRelations.protagonist'), '5'),
      makeTextNode(ally, cx - 400, cy - 200, 220, 100, tr('preset.characterRelations.ally'), '4'),
      makeTextNode(shadow, cx + 180, cy - 200, 220, 100, tr('preset.characterRelations.antagonist'), '1'),
      makeTextNode(motive, cx - 120, cy + 120, 240, 100, tr('preset.characterRelations.motive'), '6', { gbKind: 'sticky' })
    );
    edges.push(
      makeEdge(nextId(), ally, 'bottom', p, 'left', tr('preset.characterRelations.eTrust')),
      makeEdge(nextId(), p, 'right', shadow, 'bottom', tr('preset.characterRelations.eConflict')),
      makeEdge(nextId(), ally, 'right', shadow, 'left', tr('preset.characterRelations.eTension'), { cultUnlinked: true }),
      makeEdge(nextId(), motive, 'top', p, 'bottom', tr('preset.characterRelations.eDrives'))
    );
    return { presetId, nodes, edges };
  }

  throw new Error(`Unknown preset: ${presetId}`);
}
