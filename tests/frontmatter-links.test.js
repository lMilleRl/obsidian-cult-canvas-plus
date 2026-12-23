import { describe, it, expect } from 'vitest';
import {
  LINKS_BLOCK_START,
  LINKS_BLOCK_END,
  DEFAULT_CALLOUT_TITLE,
  isMarkdownFile,
  getMarkdownFileFromNode,
  getSchemeBasename,
  formatSchemeLinkEntry,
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
  it('uses "Scheme links" as the default callout title and formats links accurately', () => {
    expect(DEFAULT_CALLOUT_TITLE).toBe('Scheme links');
    expect(getSchemeBasename('boards/карта акта 1.canvas')).toBe('карта акта 1');
    expect(formatSchemeLinkEntry('карта', 'герой', 'напарник', '')).toBe(
      '[[карта]]: [[герой]] - [[напарник]]'
    );
    expect(formatSchemeLinkEntry('карта', 'герой', 'напарник', '  защищает\n  в бою ')).toBe(
      '[[карта]]: [[герой]] защищает в бою [[напарник]]'
    );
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

  it('creates a collapsed callout block at the bottom of a note with multiple links', () => {
    const note = '# hero\n\nSome body text.\n';
    const res = updateNoteLinksBlockForScheme(note, 'scheme1', [
      '[[scheme1]]: [[hero]] - [[ally]]',
      '[[scheme1]]: [[hero]] fights [[boss]]',
    ]);
    expect(res.changed).toBe(true);
    expect(res.content).toBe(
      '# hero\n\nSome body text.\n\n' +
      LINKS_BLOCK_START + '\n' +
      '> [!info]- Scheme links\n' +
      '> - [[scheme1]]: [[hero]] - [[ally]]\n' +
      '> - [[scheme1]]: [[hero]] fights [[boss]]\n' +
      LINKS_BLOCK_END + '\n'
    );
  });

  it('preserves links from a second canvas (scheme2) when syncing scheme1', () => {
    const initial =
      'Body text\n\n' +
      renderLinksBlock([
        '[[scheme2]]: [[hero]] trusts [[mentor]]',
        '[[scheme1]]: [[hero]] - [[ally]]',
      ]) +
      '\n';

    const updated = updateNoteLinksBlockForScheme(initial, 'scheme1', [
      '[[scheme1]]: [[hero]] protects [[ally]]',
    ]);

    expect(parseLinksBlockEntries(updated.content)).toEqual([
      '[[scheme2]]: [[hero]] trusts [[mentor]]',
      '[[scheme1]]: [[hero]] protects [[ally]]',
    ]);
  });

  it('self-heals cleanly if the user accidentally edited text inside the marker block', () => {
    const corrupted =
      'Keep my note intact!\n\n' +
      LINKS_BLOCK_START + '\n' +
      'Oops I accidentally typed garbage here\n' +
      '> [!info]- broken title\n' +
      '> - [[scheme2]]: [[hero]] knows [[mentor]]\n' +
      '> - broken line\n' +
      LINKS_BLOCK_END + '\n';

    const healed = updateNoteLinksBlockForScheme(
      corrupted,
      'scheme1',
      ['[[scheme1]]: [[hero]] - [[ally]]'],
      'Связи на схемах'
    );

    expect(healed.content).toBe(
      'Keep my note intact!\n\n' +
      LINKS_BLOCK_START + '\n' +
      '> [!info]- Связи на схемах\n' +
      '> - [[scheme2]]: [[hero]] knows [[mentor]]\n' +
      '> - [[scheme1]]: [[hero]] - [[ally]]\n' +
      LINKS_BLOCK_END + '\n'
    );
  });

  it('removes the entire marker block cleanly when the last link is removed', () => {
    const withBlock =
      'Note line 1\nNote line 2\n\n' +
      renderLinksBlock(['[[scheme1]]: [[hero]] - [[ally]]']) +
      '\n';

    const removed = updateNoteLinksBlockForScheme(withBlock, 'scheme1', []);
    expect(removed.changed).toBe(true);
    expect(removed.content).toBe('Note line 1\nNote line 2\n');
    expect(removed.content).not.toContain(LINKS_BLOCK_START);
  });

  it('cleans up legacy broken YAML scheme_links / связи на схемах entries for the synced scheme', () => {
    const fm = {
      tags: ['character'],
      scheme_links: [
        '[[scheme1]]: [[hero]] - [[ally]]',
        '[[other]]: [[hero]] - [[mentor]]',
      ],
      'связи на схемах': ['[[scheme1]]: [[hero]] - [[ally]]'],
    };
    expect(cleanLegacyFrontmatterForScheme(fm, 'scheme1')).toBe(true);
    expect(fm.tags).toEqual(['character']);
    expect(fm.scheme_links).toEqual(['[[other]]: [[hero]] - [[mentor]]']);
    expect('связи на схемах' in fm).toBe(false);

    expect(cleanLegacyFrontmatterForScheme(fm, 'other')).toBe(true);
    expect('scheme_links' in fm).toBe(false);
  });

  it('syncs add, live label update, deletion, and legacy YAML cleanup end-to-end', async () => {
    const app = createMockVaultApp(
      {
        'notes/герой.md': 'Описание героя.\n',
        'notes/тень.md': 'Описание тени.\n',
      },
      {
        'notes/герой.md': { scheme_links: ['[[связи персонажей]]: [[герой]] - [[тень]]'] },
        'notes/тень.md': { scheme_links: ['[[связи персонажей]]: [[герой]] - [[тень]]'] },
      }
    );
    const nA = { id: 'n1', type: 'file', file: app.files.get('notes/герой.md') };
    const nB = { id: 'n2', type: 'file', file: app.files.get('notes/тень.md') };
    const canvas = {
      nodes: new Map([['n1', nA], ['n2', nB]]),
      edges: new Map(),
    };

    const s0 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');

    // 1. Add edge without label -> creates callout block + cleans legacy YAML
    const edge = { id: 'e1', from: { node: nA }, to: { node: nB }, label: '', unknownData: {} };
    canvas.edges.set('e1', edge);
    const s1 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await syncCanvasCalloutLinks(app, diffEdgeSnapshots(s0, s1), s1, 'связи персонажей');

    expect(parseLinksBlockEntries(app.contents.get('notes/герой.md'))).toEqual([
      '[[связи персонажей]]: [[герой]] - [[тень]]',
    ]);
    expect(parseLinksBlockEntries(app.contents.get('notes/тень.md'))).toEqual([
      '[[связи персонажей]]: [[герой]] - [[тень]]',
    ]);
    expect('scheme_links' in app.fms.get('notes/герой.md')).toBe(false);

    // 2. Edit arrow label -> replaces "-" in place with "защищает"
    edge.label = 'защищает';
    const s2 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await syncCanvasCalloutLinks(app, diffEdgeSnapshots(s1, s2), s2, 'связи персонажей');

    expect(parseLinksBlockEntries(app.contents.get('notes/герой.md'))).toEqual([
      '[[связи персонажей]]: [[герой]] защищает [[тень]]',
    ]);
    expect(parseLinksBlockEntries(app.contents.get('notes/тень.md'))).toEqual([
      '[[связи персонажей]]: [[герой]] защищает [[тень]]',
    ]);

    // 3. Delete edge -> removes callout block cleanly
    canvas.edges.delete('e1');
    const s3 = buildEdgeSnapshotMap(canvas, app.vault, 'связи персонажей');
    await syncCanvasCalloutLinks(app, diffEdgeSnapshots(s2, s3), s3, 'связи персонажей');

    expect(app.contents.get('notes/герой.md')).toBe('Описание героя.\n');
    expect(app.contents.get('notes/тень.md')).toBe('Описание тени.\n');
  });
});
