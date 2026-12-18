import { describe, expect, it } from 'vitest';
import {
  ZOOM_FIT_WIDTH,
  ZOOM_MAX,
  ZOOM_MIN,
  clampZoom,
  fitToScreenZoom,
  zoomIn,
  zoomOut,
} from '../src/ui/zoom';

describe('zoom', () => {
  it('clamps to min and max', () => {
    expect(clampZoom(10)).toBe(ZOOM_MIN);
    expect(clampZoom(999)).toBe(ZOOM_MAX);
    expect(clampZoom(ZOOM_FIT_WIDTH)).toBe(ZOOM_FIT_WIDTH);
  });

  it('steps in and out from fit width', () => {
    expect(zoomIn(ZOOM_FIT_WIDTH)).toBe(125);
    expect(zoomOut(ZOOM_FIT_WIDTH)).toBe(75);
  });

  it('fit to screen stays at 100 when height already fits', () => {
    expect(
      fitToScreenZoom({
        viewportWidth: 1000,
        viewportHeight: 800,
        contentWidth: 1000,
        contentHeight: 400,
      })
    ).toBe(ZOOM_FIT_WIDTH);
  });

  it('fit to screen shrinks when the diagram is taller than the viewport', () => {
    expect(
      fitToScreenZoom({
        viewportWidth: 1000,
        viewportHeight: 400,
        contentWidth: 1000,
        contentHeight: 800,
      })
    ).toBe(50);
  });
});
