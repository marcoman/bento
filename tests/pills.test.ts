import { describe, expect, it } from 'vitest';
import { layoutPill, packPillRows } from '../src/components/DiagramCanvas';

describe('layoutPill', () => {
  it('keeps short labels on one line', () => {
    const pill = layoutPill({ label: 'NEXT', kind: 'next' }, 216);
    expect(pill.lines).toEqual(['NEXT']);
    expect(pill.height).toBe(17);
    expect(pill.width).toBeLessThanOrEqual(216);
  });

  it('wraps long citation tags to the stage width', () => {
    const label = 'Foxcorp Holdings LLC - FoxNews Expansion';
    const pill = layoutPill({ label, kind: 'tag' }, 216);
    expect(pill.width).toBeLessThanOrEqual(216);
    expect(pill.lines.length).toBeGreaterThan(1);
    expect(pill.lines.join(' ')).toContain('Foxcorp');
    expect(pill.lines.join(' ')).toContain('Expansion');
    expect(pill.height).toBeGreaterThan(17);
  });
});

describe('packPillRows', () => {
  it('places an oversized tag alone without overflowing max width', () => {
    const rows = packPillRows(
      [{ label: 'Foxcorp Holdings LLC - FoxNews Expansion', kind: 'tag' }],
      216
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveLength(1);
    expect(rows[0][0].width).toBeLessThanOrEqual(216);
  });
});
