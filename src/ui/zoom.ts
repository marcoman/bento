/** Diagram canvas zoom as a percent of fit-to-width (100 = fill container width). */
export const ZOOM_FIT_WIDTH = 100;
/** @deprecated Prefer ZOOM_FIT_WIDTH */
export const ZOOM_FIT = ZOOM_FIT_WIDTH;
export const ZOOM_MIN = 50;
export const ZOOM_MAX = 300;
export const ZOOM_STEP = 25;
/** Floor for Fit to Screen so tiny viewports still scale down. */
export const ZOOM_FIT_SCREEN_MIN = 10;

export function clampZoom(percent: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(percent)));
}

export function zoomIn(percent: number): number {
  return clampZoom(percent + ZOOM_STEP);
}

export function zoomOut(percent: number): number {
  return clampZoom(percent - ZOOM_STEP);
}

/**
 * Zoom % so the SVG fits inside the viewport (width and height).
 * 100 = fit-to-width; lower when the diagram is taller than the visible area.
 */
export function fitToScreenZoom(input: {
  viewportWidth: number;
  viewportHeight: number;
  contentWidth: number;
  contentHeight: number;
}): number {
  const { viewportWidth, viewportHeight, contentWidth, contentHeight } = input;
  if (
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    contentWidth <= 0 ||
    contentHeight <= 0
  ) {
    return ZOOM_FIT_WIDTH;
  }

  // At 100%, CSS width fills the viewport; height follows the viewBox aspect ratio.
  const heightAtFitWidth = viewportWidth * (contentHeight / contentWidth);
  if (heightAtFitWidth <= viewportHeight) {
    return ZOOM_FIT_WIDTH;
  }

  const zoom =
    (viewportHeight * contentWidth) / (viewportWidth * contentHeight) * 100;
  return Math.min(
    ZOOM_FIT_WIDTH,
    Math.max(ZOOM_FIT_SCREEN_MIN, Math.round(zoom))
  );
}
