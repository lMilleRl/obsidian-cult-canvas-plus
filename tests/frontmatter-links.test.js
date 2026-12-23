import { describe, it, expect } from 'vitest';
import {
  DEFAULT_LINKS_PROPERTY,
  isMarkdownFile,
  getMarkdownFileFromNode,
  formatWikilink,
  addLinkToFrontmatter,
  removeLinkFromFrontmatter,
  isUnlinkedEdge,
  hasOtherLinkedEdge,
  handleEdgeCreatedLink,
  handleEdgeRemovedLink,
  toggleEdgeLinkState,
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

describe('frontmatter-links ("связи")', () => {
  it('uses "связи" as the default property name', () => {
    expect(DEFAULT_LINKS_PROPERTY).toBe('связи');
  });

  it('strictly filters .md file nodes only (rejects images, PDFs, canvas, text, url, group)', () => {
    const md = { path: 'notes/hero concept.md', basename: 'hero concept', extension: 'md' };
    const png = { path: 'attachments/hero.png', basename: 'hero', extension: 'png' };
    const pdf = { path: 'docs/gdd.pdf', basename: 'gdd', extension: 'pdf' };
    const canvasFile = { path: 'boards/map.canvas', basename: 'map', extension: 'canvas' };

    expect(isMarkdownFile(md)).toBe(true);
    expect(isMarkdownFile(png)).toBe(false);
    expect(isMarkdownFile(pdf)).toBe(false);
    expect(isMarkdownFile(canvasFile)).toBe(false);

    expect(getMarkdownFileFromNode({ type: 'file', file: md })).toBe(md);
    expect(getMarkdownFileFromNode({ type: 'file', file: png })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'file', file: pdf })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'file', file: canvasFile })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'text', text: 'hello' })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'link', url: 'https://example.com' })).toBeNull();
    expect(getMarkdownFileFromNode({ type: 'group', label: 'act 1' })).toBeNull();
  });

  it('preserves lowercase note titles exactly', () => {
    expect(formatWikilink({ basename: 'save yourself twist', extension: 'md' })).toBe('[[save yourself twist]]');
  });

  it('adds links, creates "связи" if absent, normalizes string property, and deduplicates', () => {
    const fm1 = { tags: ['gamedev'] };
    expect(addLinkToFrontmatter(fm1, '[[scene one]]')).toBe(true);
    expect(fm1['связи']).toEqual(['[[scene one]]']);
    expect(fm1.tags).toEqual(['gamedev']);

    // Duplicate ignored
    expect(addLinkToFrontmatter(fm1, '[[scene one]]')).toBe(false);
    expect(fm1['связи']).toEqual(['[[scene one]]']);

    // String property normalized to list without losing existing value
    const fm2 = { 'связи': '[[existing note]]' };
    expect(addLinkToFrontmatter(fm2, '[[new note]]')).toBe(true);
    expect(fm2['связи']).toEqual(['[[existing note]]', '[[new note]]']);
  });

  it('removes links cleanly without corrupting other properties', () => {
    const fm = { title: 'keep me', 'связи': ['[[a]]', '[[b]]', '[[c]]'] };
    expect(removeLinkFromFrontmatter(fm, '[[b]]')).toBe(true);
    expect(fm['связи']).toEqual(['[[a]]', '[[c]]']);
    expect(fm.title).toBe('keep me');
    expect(removeLinkFromFrontmatter(fm, '[[missing]]')).toBe(false);
  });

  it('syncs bidirectional links on edge creation and skips unlinked edges', async () => {
    const app = createMockApp({
      'notes/alpha.md': {},
      'notes/beta.md': { tags: ['npc'] },
    });
    const nA = { type: 'file', file: app.files.get('notes/alpha.md') };
    const nB = { type: 'file', file: app.files.get('notes/beta.md') };

    const unlinkedEdge = { id: 'e0', from: { node: nA }, to: { node: nB }, unknownData: { cultUnlinked: true } };
    const r0 = await handleEdgeCreatedLink(app, unlinkedEdge);
    expect(r0.synced).toBe(false);
    expect(app.store.get('notes/alpha.md')['связи']).toBeUndefined();

    const linkedEdge = { id: 'e1', from: { node: nA }, to: { node: nB }, unknownData: {} };
    const r1 = await handleEdgeCreatedLink(app, linkedEdge);
    expect(r1.synced).toBe(true);
    expect(app.store.get('notes/alpha.md')['связи']).toEqual(['[[beta]]']);
    expect(app.store.get('notes/beta.md')['связи']).toEqual(['[[alpha]]']);
    expect(app.store.get('notes/beta.md').tags).toEqual(['npc']);
  });

  it('multi-edge guard: only removes from "связи" when NO other linked edge connects the same pair', async () => {
    const app = createMockApp({
      'notes/alpha.md': { 'связи': ['[[beta]]'] },
      'notes/beta.md': { 'связи': ['[[alpha]]'] },
    });
    const nA = { type: 'file', file: app.files.get('notes/alpha.md') };
    const nB = { type: 'file', file: app.files.get('notes/beta.md') };

    const e1 = { id: 'e1', from: { node: nA }, to: { node: nB }, unknownData: {} };
    const e2 = { id: 'e2', from: { node: nB }, to: { node: nA }, unknownData: {} };
    const canvas = { edges: new Map([['e1', e1], ['e2', e2]]) };

    expect(hasOtherLinkedEdge(canvas.edges.values(), 'e1', 'notes/alpha.md', 'notes/beta.md', app.vault)).toBe(true);

    // Delete e1 while e2 still exists -> links MUST stay
    canvas.edges.delete('e1');
    const res1 = await handleEdgeRemovedLink(app, canvas, e1);
    expect(res1.removed).toBe(false);
    expect(res1.reason).toBe('other-edge-exists');
    expect(app.store.get('notes/alpha.md')['связи']).toEqual(['[[beta]]']);

    // Delete e2 -> no linked edges remain -> links removed
    canvas.edges.delete('e2');
    const res2 = await handleEdgeRemovedLink(app, canvas, e2);
    expect(res2.removed).toBe(true);
    expect(app.store.get('notes/alpha.md')['связи']).toEqual([]);
    expect(app.store.get('notes/beta.md')['связи']).toEqual([]);
  });

  it('toggles an existing edge between linked and unlinked and updates "связи"', async () => {
    const app = createMockApp({
      'notes/alpha.md': { 'связи': ['[[beta]]'] },
      'notes/beta.md': { 'связи': ['[[alpha]]'] },
    });
    const nA = { type: 'file', file: app.files.get('notes/alpha.md') };
    const nB = { type: 'file', file: app.files.get('notes/beta.md') };

    let edgeData = { id: 'e1', fromNode: 'a', toNode: 'b' };
    const edge = {
      id: 'e1',
      from: { node: nA },
      to: { node: nB },
      unknownData: {},
      getData: () => edgeData,
      setData: (next) => {
        edgeData = next;
        edge.unknownData = next;
      },
    };
    const canvas = { edges: new Map([['e1', edge]]) };

    // Unlink
    const r1 = await toggleEdgeLinkState(app, canvas, edge);
    expect(r1.toggled).toBe(true);
    expect(r1.unlinked).toBe(true);
    expect(isUnlinkedEdge(edge)).toBe(true);
    expect(app.store.get('notes/alpha.md')['связи']).toEqual([]);
    expect(app.store.get('notes/beta.md')['связи']).toEqual([]);

    // Re-link
    const r2 = await toggleEdgeLinkState(app, canvas, edge);
    expect(r2.toggled).toBe(true);
    expect(r2.unlinked).toBe(false);
    expect(isUnlinkedEdge(edge)).toBe(false);
    expect(app.store.get('notes/alpha.md')['связи']).toEqual(['[[beta]]']);
    expect(app.store.get('notes/beta.md')['связи']).toEqual(['[[alpha]]']);
  });
});
