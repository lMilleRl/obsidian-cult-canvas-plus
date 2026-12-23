import { describe, it, expect } from 'vitest';
import {
  LINKS_BLOCK_START,
  LINKS_BLOCK_END,
  DEFAULT_CALLOUT_TITLE,
  isMarkdownFile,
  getMarkdownFileFromNode,
  getSchemeBasename,
  getSchemeLink,
  formatSchemeLinkEntry,
  extractEntrySchemeName,
  parseLinksBlockEntries,
  renderLinksBlock,
  updateNoteLinksBlockForScheme,
  cleanLegacyFrontmatterForScheme,
  buildEdgeSnapshotMap,
  diffEdgeSnapshots,
  syncCanvasCalloutLinks,
} from '../src/features/frontmatter-links.js';

function createMockVaultApp(initialNotes, initialFrontmatters = {}) {
  const contents = new Map(Object.entries(initialNotes));
  const fms = new Map(Object.entries(initialFrontmatters));
  const files = new Map();
  for (const p of contents.keys()) {
    const ext = p.includes('.') ? p.slice(p.lastIndexOf('.') + 1) : '';
    const name = p.slice(p.lastIndexOf('/') + 1);
    const basename = ext ? name.slice(0, -(ext.length + 1)) : name;
    files.set(p, { path: p, basename, extension: ext });
  }
  return {
    contents,
    fms,
    files,
    vault: {
      getAbstractFileByPath: (p) => files.get(p) || null,
      process: async (file, fn) => {
        const cur = contents.get(file.path) ?? '';
        const next = fn(cur);
        contents.set(file.path, next);
        return next;
      },
    },
    fileManager: {
      processFrontMatter: async (file, fn) => {
        const fm = fms.get(file.path);
        if (!fm) return;
        fn(fm);
      },
    },
  };
}

describe('callout block scheme links', () => {
  it('uses [[scheme.canvas|scheme]] so Obsidian opens the .canvas file instead of a missing .md note', () => {
    expect(DEFAULT_CALLOUT_TITLE).toBe('Scheme links');
    expect(getSchemeBasename('boards/карта акта 1.canvas')).toBe('карта акта 1');
    expect(getSchemeLink({ name: 'my-scheme.canvas', basename: 'my-scheme' })).toBe('[[my-scheme.canvas|my-scheme]]');
    expect(formatSchemeLinkEntry('карта', 'герой', 'напарник', '')).toBe(
      '[[карта.canvas|карта]]: [[герой]] - [[напарник]]'
    );
    expect(formatSchemeLinkEntry('карта', 'герой', 'напарник', '  защищает\n  в бою ')).toBe(
      '[[карта.canvas|карта]]: [[герой]] защищает в бою [[напарник]]'
    );
    expect(extractEntrySchemeName('[[my-scheme.canvas|my-scheme]]: [[a]] - [[b]]')).toBe('my-scheme');
    expect(extractEntrySchemeName('[[my-scheme.canvas]]: [[a]] - [[b]]')).toBe('my-scheme');
    expect(extractEntrySchemeName('[[my-scheme]]: [[a]] - [[b]]')).toBe('my-scheme');
  });

  it('strictly filters .md file nodes only', () => {
    const md = { path: 'notes/hero.md', basename: 'hero', extension: 'md' };
    const png = { path: 'attachments/hero.png', basename: 'hero', extension: 'png' };
    expect(isMarkdownFile(md)).toBe(true);
    expect(isMarkdownFile(png)).toBe(false);
    expect(getMarkdownFileFromNode({ type: 'file', file: md })).toBe(md);
    expect(getMarkdownFileFromNode({ type: 'file', file: png })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'text', text: 'note' })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'group', label: 'act 1' })).toBeNull();
  });

  it('migrates legacy [[scheme]]: lines to [[scheme.canvas|scheme]]: while preserving other canvases', () => {
    const initial =
      'Body text\n\n' +
      renderLinksBlock([
        '[[scheme2.canvas|scheme2]]: [[hero]] trusts [[mentor]]',
        '[[scheme1]]: [[hero]] - [[ally]]',
      ]) +
      '\n';

    const updated = updateNoteLinksBlockForScheme(initial, 'scheme1', [
      '[[scheme1.canvas|scheme1]]: [[hero]] protects [[ally]]',
    ]);

    expect(parseLinksBlockEntries(updated.content)).toEqual([
      '[[scheme2.canvas|scheme2]]: [[hero]] trusts [[mentor]]',
      '[[scheme1.canvas|scheme1]]: [[hero]] protects [[ally]]',
    ]);
  });

  it('self-heals cleanly if the user accidentally edited text inside the marker block', () => {
    const corrupted =
      'Keep my note intact!\n\n' +
      LINKS_BLOCK_START + '\n' +
      'Oops I accidentally typed garbage here\n' +
      '> [!info]- broken title\n' +
      '> - [[scheme2.canvas|scheme2]]: [[hero]] knows [[mentor]]\n' +
      '> - broken line\n' +
      LINKS_BLOCK_END + '\n';

    const healed = updateNoteLinksBlockForScheme(
      corrupted,
      'scheme1',
      ['[[scheme1.canvas|scheme1]]: [[hero]] - [[ally]]'],
      'Связи на схемах'
    );

    expect(healed.content).toBe(
      'Keep my note intact!\n\n' +
      LINKS_BLOCK_START + '\n' +
      '> [!info]- Связи на схемах\n' +
      '> - [[scheme2.canvas|scheme2]]: [[hero]] knows [[mentor]]\n' +
      '> - [[scheme1.canvas|scheme1]]: [[hero]] - [[ally]]\n' +
      LINKS_BLOCK_END + '\n'
    );
  });

  it('deleting one of multiple edges removes only that edge line, and deleting the last edge removes the entire block', async () => {
    const app = createMockVaultApp({
      'notes/hero.md': 'Hero note.\n',
      'notes/ally.md': 'Ally note.\n',
      'notes/boss.md': 'Boss note.\n',
    });
    const nHero = { id: 'n1', type: 'file', file: app.files.get('notes/hero.md') };
    const nAlly = { id: 'n2', type: 'file', file: app.files.get('notes/ally.md') };
    const nBoss = { id: 'n3', type: 'file', file: app.files.get('notes/boss.md') };
    const e1 = { id: 'e1', from: { node: nHero }, to: { node: nAlly }, label: 'trusts', unknownData: {} };
    const e2 = { id: 'e2', from: { node: nHero }, to: { node: nBoss }, label: 'fights', unknownData: {} };
    const canvas = {
      nodes: new Map([['n1', nHero], ['n2', nAlly], ['n3', nBoss]]),
      edges: new Map([['e1', e1], ['e2', e2]]),
    };

    const s0 = new Map();
    const s1 = buildEdgeSnapshotMap(canvas, app.vault, 'act1');
    await syncCanvasCalloutLinks(app, diffEdgeSnapshots(s0, s1), s1, 'act1');

    expect(parseLinksBlockEntries(app.contents.get('notes/hero.md'))).toEqual([
      '[[act1.canvas|act1]]: [[hero]] trusts [[ally]]',
      '[[act1.canvas|act1]]: [[hero]] fights [[boss]]',
    ]);

    // Delete e1 only -> ally loses entire block, hero keeps e2 only
    canvas.edges.delete('e1');
    const s2 = buildEdgeSnapshotMap(canvas, app.vault, 'act1');
    await syncCanvasCalloutLinks(app, diffEdgeSnapshots(s1, s2), s2, 'act1');

    expect(parseLinksBlockEntries(app.contents.get('notes/hero.md'))).toEqual([
      '[[act1.canvas|act1]]: [[hero]] fights [[boss]]',
    ]);
    expect(app.contents.get('notes/ally.md')).toBe('Ally note.\n');
    expect(app.contents.get('notes/ally.md')).not.toContain(LINKS_BLOCK_START);

    // Delete last edge e2 -> both hero and boss lose entire block cleanly
    canvas.edges.delete('e2');
    const s3 = buildEdgeSnapshotMap(canvas, app.vault, 'act1');
    await syncCanvasCalloutLinks(app, diffEdgeSnapshots(s2, s3), s3, 'act1');

    expect(app.contents.get('notes/hero.md')).toBe('Hero note.\n');
    expect(app.contents.get('notes/boss.md')).toBe('Boss note.\n');
  });

  it('deleting a node (or deleting an edge when previous snapshot was stale) still cleans up the other note via extraAffectedPaths', async () => {
    const app = createMockVaultApp({
      'notes/hero.md': 'Hero.\n\n' + renderLinksBlock(['[[act1.canvas|act1]]: [[hero]] - [[ally]]']) + '\n',
      'notes/ally.md': 'Ally.\n\n' + renderLinksBlock(['[[act1.canvas|act1]]: [[hero]] - [[ally]]']) + '\n',
    });
    const nHero = { id: 'n1', type: 'file', file: app.files.get('notes/hero.md') };
    // nAlly was deleted from canvas along with its edge, and prevSnapshot was empty/stale
    const canvas = {
      nodes: new Map([['n1', nHero]]),
      edges: new Map(),
    };

    const nextSnap = buildEdgeSnapshotMap(canvas, app.vault, 'act1');
    await syncCanvasCalloutLinks(app, [], nextSnap, 'act1', DEFAULT_CALLOUT_TITLE, ['notes/hero.md', 'notes/ally.md']);

    expect(app.contents.get('notes/hero.md')).toBe('Hero.\n');
    expect(app.contents.get('notes/ally.md')).toBe('Ally.\n');
  });

  it('cleans up legacy broken YAML scheme_links entries for both [[scheme]]: and [[scheme.canvas|scheme]]: formats', () => {
    const fm = {
      tags: ['character'],
      scheme_links: [
        '[[scheme1]]: [[hero]] - [[ally]]',
        '[[scheme1.canvas|scheme1]]: [[hero]] - [[boss]]',
        '[[other.canvas|other]]: [[hero]] - [[mentor]]',
      ],
    };
    expect(cleanLegacyFrontmatterForScheme(fm, 'scheme1')).toBe(true);
    expect(fm.scheme_links).toEqual(['[[other.canvas|other]]: [[hero]] - [[mentor]]']);
    expect(cleanLegacyFrontmatterForScheme(fm, 'other')).toBe(true);
    expect('scheme_links' in fm).toBe(false);
  });
});
