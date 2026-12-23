import { describe, it, expect } from 'vitest';
import {
  DEFAULT_LINKS_PROPERTY,
  isMarkdownFile,
  getMarkdownFileFromNode,
  getSchemeBasename,
  formatSchemeLinkEntry,
  addEntryToFrontmatter,
  removeEntryFromFrontmatter,
  replaceEntryInFrontmatter,
  buildEdgeSnapshotMap,
  diffEdgeSnapshots,
  applyFrontmatterLinkOps,
} from '../src/features/frontmatter-links.js';

function createMockApp(initialFrontmatters) {
  const store = new Map(Object.entries(initialFrontmatters));
  const files = new Map();
  for (const p of store.keys()) {
    const ext = p.includes('.') ? p.slice(p.lastIndexOf('.') + 1) : '';
    const name = p.slice(p.lastIndexOf('/') + 1);
    const basename = ext ? name.slice(0, -(ext.length + 1)) : name;
    files.set(p, { path: p, basename, extension: ext });
  }
  return {
    store,
    files,
    vault: {
      getAbstractFileByPath: (p) => files.get(p) || null,
    },
    fileManager: {
      processFrontMatter: async (file, fn) => {
        const fm = store.get(file.path);
        if (!fm) throw new Error('Missing file ' + file.path);
        fn(fm);
      },
    },
  };
}

describe('frontmatter-links ("scheme_links")', () => {
  it('uses "scheme_links" as the default property name', () => {
    expect(DEFAULT_LINKS_PROPERTY).toBe('scheme_links');
  });

  it('extracts scheme basename without .canvas while preserving exact casing', () => {
    expect(getSchemeBasename({ basename: 'сюжет акта 1' })).toBe('сюжет акта 1');
    expect(getSchemeBasename('boards/save yourself map.canvas')).toBe('save yourself map');
  });

  it('formats entries with and without arrow labels while preserving lowercase note titles', () => {
    expect(formatSchemeLinkEntry('карта связей', 'герой', 'напарник', '')).toBe(
      '[[карта связей]]: [[герой]] - [[напарник]]'
    );
    expect(formatSchemeLinkEntry('карта связей', 'герой', 'напарник', '  защищает\n  в бою ')).toBe(
      '[[карта связей]]: [[герой]] защищает в бою [[напарник]]'
    );
  });

  it('strictly filters .md file nodes only (rejects images, PDFs, canvas, text, url, group)', () => {
    const md = { path: 'notes/hero concept.md', basename: 'hero concept', extension: 'md' };
    const png = { path: 'attachments/hero.png', basename: 'hero', extension: 'png' };
    const pdf = { path: 'docs/gdd.pdf', basename: 'gdd', extension: 'pdf' };

    expect(isMarkdownFile(md)).toBe(true);
    expect(isMarkdownFile(png)).toBe(false);
    expect(isMarkdownFile(pdf)).toBe(false);

    expect(getMarkdownFileFromNode({ type: 'file', file: md })).toBe(md);
    expect(getMarkdownFileFromNode({ type: 'file', file: png })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'text', text: 'hello' })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'link', url: 'https://example.com' })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'group', label: 'act 1' })).toBeNull();
  });

  it('adds, deduplicates, replaces in place, and removes entries cleanly', () => {
    const fm = { tags: ['gamedev'] };
    const e1 = '[[схема]]: [[а]] - [[б]]';
    const e2 = '[[схема]]: [[а]] защищает [[б]]';

    expect(addEntryToFrontmatter(fm, e1)).toBe(true);
    expect(fm['scheme_links']).toEqual([e1]);
    expect(addEntryToFrontmatter(fm, e1)).toBe(false);

    expect(replaceEntryInFrontmatter(fm, e1, e2)).toBe(true);
    expect(fm['scheme_links']).toEqual([e2]);
    expect(fm.tags).toEqual(['gamedev']);

    expect(removeEntryFromFrontmatter(fm, e2)).toBe(true);
    expect(fm['scheme_links']).toEqual([]);
  });

  it('skips self-links (a note connected to itself) and non-md nodes in snapshot builder', () => {
    const app = createMockApp({
      'notes/hero.md': {},
      'attachments/ref.png': {},
    });
    const nHero = { id: 'n1', type: 'file', file: app.files.get('notes/hero.md') };
    const nImg = { id: 'n2', type: 'file', file: app.files.get('attachments/ref.png') };
    const eSelf = { id: 'e1', from: { node: nHero }, to: { node: nHero }, label: 'сам с собой', unknownData: {} };
    const eImg = { id: 'e2', from: { node: nHero }, to: { node: nImg }, label: 'реф', unknownData: {} };
    const canvas = {
      nodes: new Map([['n1', nHero], ['n2', nImg]]),
      edges: new Map([['e1', eSelf], ['e2', eImg]]),
    };
    const snap = buildEdgeSnapshotMap(canvas, app.vault, 'главная схема');
    expect(snap.size).toBe(0);
  });

  it('syncs creation, live label edit replacement, unlinked toggle, and deletion across both notes', async () => {
    const app = createMockApp({
      'notes/герой.md': {},
      'notes/тень.md': { tags: ['npc'] },
    });
    const nA = { id: 'n1', type: 'file', file: app.files.get('notes/герой.md') };
    const nB = { id: 'n2', type: 'file', file: app.files.get('notes/тень.md') };
    const canvas = {
      nodes: new Map([['n1', nA], ['n2', nB]]),
      edges: new Map(),
    };

    const s0 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');

    // 1. Add edge without label
    const edge = { id: 'e1', from: { node: nA }, to: { node: nB }, label: '', unknownData: {} };
    canvas.edges.set('e1', edge);
    const s1 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await applyFrontmatterLinkOps(app, diffEdgeSnapshots(s0, s1));

    expect(app.store.get('notes/герой.md')['scheme_links']).toEqual([
      '[[связи персонажей]]: [[герой]] - [[тень]]',
    ]);
    expect(app.store.get('notes/тень.md')['scheme_links']).toEqual([
      '[[связи персонажей]]: [[герой]] - [[тень]]',
    ]);

    // 2. Edit arrow label -> replaces "-" in place with "защищает"
    edge.label = 'защищает';
    const s2 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await applyFrontmatterLinkOps(app, diffEdgeSnapshots(s1, s2));

    expect(app.store.get('notes/герой.md')['scheme_links']).toEqual([
      '[[связи персонажей]]: [[герой]] защищает [[тень]]',
    ]);
    expect(app.store.get('notes/тень.md')['scheme_links']).toEqual([
      '[[связи персонажей]]: [[герой]] защищает [[тень]]',
    ]);

    // 3. Toggle edge to unlinked -> removes entry from both notes
    edge.unknownData = { cultUnlinked: true };
    const s3 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await applyFrontmatterLinkOps(app, diffEdgeSnapshots(s2, s3));

    expect(app.store.get('notes/герой.md')['scheme_links']).toEqual([]);
    expect(app.store.get('notes/тень.md')['scheme_links']).toEqual([]);

    // 4. Re-link & delete -> removes entry on deletion
    edge.unknownData = {};
    const s4 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await applyFrontmatterLinkOps(app, diffEdgeSnapshots(s3, s4));
    expect(app.store.get('notes/герой.md')['scheme_links']).toEqual([
      '[[связи персонажей]]: [[герой]] защищает [[тень]]',
    ]);

    canvas.edges.delete('e1');
    const s5 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await applyFrontmatterLinkOps(app, diffEdgeSnapshots(s4, s5));
    expect(app.store.get('notes/герой.md')['scheme_links']).toEqual([]);
    expect(app.store.get('notes/тень.md')['scheme_links']).toEqual([]);
  });

  it('guards against removing an entry when a duplicate identical linked edge still exists', async () => {
    const app = createMockApp({
      'notes/a.md': { 'scheme_links': ['[[s]]: [[a]] - [[b]]'] },
      'notes/b.md': { 'scheme_links': ['[[s]]: [[a]] - [[b]]'] },
    });
    const nA = { id: 'n1', type: 'file', file: app.files.get('notes/a.md') };
    const nB = { id: 'n2', type: 'file', file: app.files.get('notes/b.md') };
    const e1 = { id: 'e1', from: { node: nA }, to: { node: nB }, label: '', unknownData: {} };
    const e2 = { id: 'e2', from: { node: nA }, to: { node: nB }, label: '', unknownData: {} };
    const canvas = {
      nodes: new Map([['n1', nA], ['n2', nB]]),
      edges: new Map([['e1', e1], ['e2', e2]]),
    };

    const s0 = buildEdgeSnapshotMap(canvas, app.vault, 's');
    canvas.edges.delete('e1');
    const s1 = buildEdgeSnapshotMap(canvas, app.vault, 's');
    const ops = diffEdgeSnapshots(s0, s1);
    expect(ops).toEqual([]);
    await applyFrontmatterLinkOps(app, ops);
    expect(app.store.get('notes/a.md')['scheme_links']).toEqual(['[[s]]: [[a]] - [[b]]']);
  });
});
