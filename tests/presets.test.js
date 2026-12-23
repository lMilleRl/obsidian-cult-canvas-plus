import { describe, it, expect } from 'vitest';
import { PRESET_LIST, buildPreset } from '../src/features/presets.js';

describe('gamedev scheme presets', () => {
  it('exposes all 5 gamedev presets', () => {
    expect(PRESET_LIST.map((p) => p.id)).toEqual([
      'core-loop',
      'meta-loop',
      'resource-loop',
      'scene-map',
      'character-relations',
    ]);
  });

  it('builds valid JSON Canvas nodes and edges centered around viewport for every preset', () => {
    for (const preset of PRESET_LIST) {
      let i = 0;
      const result = buildPreset(preset.id, { x: 1000, y: -500 }, (k) => k, () => `id_${++i}`);
      expect(result.presetId).toBe(preset.id);
      expect(result.nodes.length).toBeGreaterThanOrEqual(5);
      expect(result.edges.length).toBeGreaterThanOrEqual(4);

      const nodeIds = new Set(result.nodes.map((n) => n.id));
      expect(nodeIds.size).toBe(result.nodes.length);

      for (const e of result.edges) {
        expect(nodeIds.has(e.fromNode)).toBe(true);
        expect(nodeIds.has(e.toNode)).toBe(true);
      }

      // Group node is positioned near requested center
      const group = result.nodes.find((n) => n.type === 'group');
      expect(group).toBeTruthy();
      expect(Math.abs(group.x + group.width / 2 - 1000)).toBeLessThan(100);
      expect(Math.abs(group.y + group.height / 2 - (-500))).toBeLessThan(100);
    }
  });

  it('marks narrative twist edges as cultUnlinked in scene-map preset', () => {
    const result = buildPreset('scene-map', { x: 0, y: 0 });
    const unlinked = result.edges.filter((e) => e.cultUnlinked);
    expect(unlinked.length).toBe(2);
  });

  it('throws on unknown preset id', () => {
    expect(() => buildPreset('non-existent')).toThrow(/Unknown preset/);
  });
});
