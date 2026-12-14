import { cleanCapabilityPov } from '../data/capabilityStatus';
import { orderToolIds } from '../data/tools';
import { AccountTeam, Diagram, emptyAccountTeam, visibleAccountTeam } from '../types';

// TODO: Export to a shared drive (Google Drive, OneDrive, etc.)
// TODO: Add support to identify context, and render a context view
// TODO: Evaluate Fork stage type (2+ parallel branches) if customers need branching beyond parallel stage tasks

const EMBEDDED_SVG_STYLES = `
  :root {
    --bg: #F8F8F8; --surface: #FFFFFF; --chip: #F1F2F7;
    --ink: #191919; --ink-2: #414042; --muted: #6D6E71; --line: #D1D6D9;
    --blue: #405BFF; --blue-ink: #2A3BA6; --cyan: #3DD6F5;
    --ctrl-fill: rgba(64, 91, 255, 0.06);
    --display: "Sora", "Trebuchet MS", sans-serif;
    --ui: "Inter", -apple-system, "Segoe UI", sans-serif;
    --mono: "JetBrains Mono", ui-monospace, "SFMono-Regular", monospace;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --bg: #191919; --surface: #222227; --chip: #2A2B33;
      --ink: #F8F8F8; --ink-2: #C9CDDA; --muted: #9AA0B2; --line: #35373F;
      --blue: #7084FF; --blue-ink: #9AA8FF;
      --ctrl-fill: rgba(112, 132, 255, 0.09);
      color-scheme: dark;
    }
  }
  svg text { font-family: var(--ui); font-size: 12px; }
  .s-title { font-family: var(--display); font-weight: 700; font-size: 22px; fill: var(--ink); letter-spacing: -0.02em; }
  .s-family { font-size: 16px; font-weight: 600; fill: var(--blue-ink); letter-spacing: -0.01em; }
  .s-num { font-family: var(--mono); fill: var(--muted); }
  .s-desc { fill: var(--ink-2); }
  .s-eyebrow { font-family: var(--mono); letter-spacing: 0.05em; fill: var(--muted); }
  .s-note { font-family: var(--mono); fill: var(--muted); }
  .s-meta { font-family: var(--mono); font-size: 11px; fill: var(--muted); }
  .s-task-title { font-weight: 600; fill: var(--ink); }
  .s-task-desc { fill: var(--ink-2); }
  .s-loop { fill: var(--ink-2); }
  .s-box { fill: var(--surface); stroke: var(--line); stroke-width: 1.25; }
  .s-ctrl { fill: var(--ctrl-fill); stroke: none; }
  .s-tag-pill { fill: var(--surface); stroke: var(--line); stroke-width: 1; }
  .s-tag-text { font-family: var(--mono); font-size: 10px; fill: var(--muted); }
  .s-family-pov { font-size: 16px; font-weight: 600; fill: #0F7A47; letter-spacing: -0.01em; }
  .s-family-next { font-size: 16px; font-weight: 600; fill: var(--blue-ink); letter-spacing: -0.01em; }
  .s-family-future { font-size: 16px; font-weight: 600; fill: #3D5BD9; letter-spacing: -0.01em; }
  .s-family-out { font-size: 16px; font-weight: 500; fill: #C62A2F; letter-spacing: -0.01em; text-decoration: line-through; }
  .s-family-neutral { font-size: 16px; font-weight: 500; fill: var(--muted); letter-spacing: -0.01em; }
  .s-family-flight { font-size: 16px; font-weight: 600; fill: #92400E; letter-spacing: -0.01em; }
  .s-status-pov { fill: rgba(16, 185, 129, 0.14); stroke: #10B981; stroke-width: 1.25; }
  .s-status-pov-text { font-family: var(--mono); font-size: 9.5px; font-weight: 600; fill: #0F7A47; }
  .s-status-neutral { fill: var(--chip); stroke: var(--line); stroke-width: 1.25; }
  .s-status-neutral-text { font-family: var(--mono); font-size: 9.5px; font-weight: 600; fill: var(--muted); }
  .s-status-flight { fill: rgba(217, 119, 6, 0.14); stroke: #D97706; stroke-width: 1.25; }
  .s-status-flight-text { font-family: var(--mono); font-size: 9.5px; font-weight: 600; fill: #92400E; }
  .s-status-next { fill: rgba(64, 91, 255, 0.10); stroke: var(--blue); stroke-width: 1.25; }
  .s-status-next-text { font-family: var(--mono); font-size: 9.5px; font-weight: 600; fill: var(--blue-ink); }
  .s-status-future { fill: rgba(64, 91, 255, 0.08); stroke: #8EB0FF; stroke-width: 1.25; }
  .s-status-future-text { font-family: var(--mono); font-size: 9.5px; font-weight: 600; fill: #3D5BD9; }
  .s-status-out { fill: rgba(229, 72, 77, 0.12); stroke: #E5484D; stroke-width: 1.25; }
  .s-status-out-text { font-family: var(--mono); font-size: 9.5px; font-weight: 600; fill: #C62A2F; }
  .s-gate-auto { fill: var(--ctrl-fill); stroke: var(--blue); stroke-width: 1.25; }
  .s-gate-manual { fill: var(--surface); stroke: var(--ink); stroke-width: 1.25; stroke-dasharray: 4 2; }
  .s-gate-kind { font-family: var(--mono); font-size: 10px; font-weight: 600; fill: var(--blue-ink); letter-spacing: 0.06em; }
  .s-gate-kind-manual { font-family: var(--mono); font-size: 10px; font-weight: 600; fill: var(--ink); letter-spacing: 0.06em; }
  .s-gate-label { font-family: var(--ui); font-size: 11px; fill: var(--ink-2); }
  .s-row-connector { stroke: var(--muted); stroke-width: 1.25; fill: none; stroke-dasharray: 4 4; }
  .s-rule { stroke: var(--line); stroke-width: 1; }
  .s-tool-plate { fill: #ffffff; stroke: #E2E4EA; stroke-width: 1; }
  .s-flow { stroke: var(--ink); stroke-width: 1.5; fill: none; }
  .s-loopline { stroke: var(--blue); stroke-width: 1.75; fill: none; stroke-dasharray: 7 5; }
  .mark-ld { opacity: 0.92; }
  .ah-ink { fill: var(--ink); }
  .ah-blue { fill: var(--blue); }
`;

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function parsePeople(value: unknown): Diagram['people'] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const people: Diagram['people'] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { id?: unknown; label?: unknown };
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    if (!label) continue;
    const id =
      typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `person-${people.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    people.push({ id, label });
  }
  return people;
}

function parseAccountTeam(value: unknown): AccountTeam {
  const empty = emptyAccountTeam();
  if (!value || typeof value !== 'object') return empty;
  const record = value as { ae?: unknown; se?: unknown; csm?: unknown };
  const read = (field: unknown): string => (typeof field === 'string' ? field.trim() : '');
  return { ae: read(record.ae), se: read(record.se), csm: read(record.csm) };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** AE, SE, and CSM for the HTML export. Hidden when Key people is off or every name is blank. */
function accountTeamHtml(diagram: Diagram): string {
  if (!diagram.options.showPeople) return '';
  const visible = visibleAccountTeam(diagram.accountTeam);
  if (visible.length === 0) return '';
  const items = visible
    .map(
      ({ label, name }) =>
        `<div><dt>${label}</dt><dd>${escapeHtml(name)}</dd></div>`
    )
    .join('');
  return `<dl class="account-team">${items}</dl>`;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'bento-pipeline'
  );
}

/** File name used when saving a diagram JSON download. */
export function diagramJsonFileName(diagram: Diagram): string {
  return `${slugify(diagram.title)}.bento.json`;
}

// TODO: Remember the file name after the first save, and write the next save to that same file.
export function saveDiagramJson(diagram: Diagram): void {
  const json = JSON.stringify(diagram, null, 2);
  triggerDownload(diagramJsonFileName(diagram), json, 'application/json');
}

export function parseDiagramJson(text: string): Diagram {
  const parsed = JSON.parse(text) as Diagram;
  if (!parsed || !Array.isArray(parsed.stages)) {
    throw new Error('Invalid .bento.json file: missing stages array.');
  }
  return {
    schemaVersion: 1,
    id: parsed.id || 'imported',
    eyebrow: parsed.eyebrow ?? 'LaunchDarkly',
    title: parsed.title ?? 'Imported Pipeline',
    lede: parsed.lede ?? '',
    accountTeam: parseAccountTeam(parsed.accountTeam),
    feedbackLoopCaption: parsed.feedbackLoopCaption ?? '',
    feedbackLoops: Array.isArray(parsed.feedbackLoops) ? parsed.feedbackLoops : [],
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    people: parsePeople(parsed.people),
    logoFile:
      typeof parsed.logoFile === 'string' && parsed.logoFile.trim()
        ? parsed.logoFile.trim()
        : undefined,
    stages: parsed.stages.map((stage) => ({
      ...stage,
      toolIds: orderToolIds(Array.isArray(stage.toolIds) ? stage.toolIds : []),
      capabilityPov: cleanCapabilityPov(stage.capabilityPov),
    })),
    options: {
      showPeople: parsed.options?.showPeople ?? false,
      showCitations: parsed.options?.showCitations ?? true,
      showFeedbackLoop: parsed.options?.showFeedbackLoop ?? true,
      stagesPerRow: parsed.options?.stagesPerRow ?? null,
      enabledPillars: {
        'feature-management': parsed.options?.enabledPillars?.['feature-management'] ?? true,
        'agent-management': parsed.options?.enabledPillars?.['agent-management'] ?? true,
        'release-autopilot': parsed.options?.enabledPillars?.['release-autopilot'] ?? true,
      },
    },
  };
}

export function exportDiagramSvg(diagram: Diagram, svgEl: SVGSVGElement | null): void {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = EMBEDDED_SVG_STYLES;
  clone.insertBefore(styleEl, clone.firstChild);
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  triggerDownload(`${slugify(diagram.title)}.svg`, svgString, 'image/svg+xml;charset=utf-8');
}

function eyebrowLine(diagram: Diagram, logoDataUrl?: string | null): string {
  const logo =
    logoDataUrl && logoDataUrl.startsWith('data:image/')
      ? `<img class="eyebrow-logo" alt="" src="${logoDataUrl}" />`
      : '';
  const eyebrow = diagram.eyebrow ? `<p class="eyebrow">${diagram.eyebrow}</p>` : '';
  if (!logo && !eyebrow) return '';
  return `<div class="eyebrow-line">${logo}${eyebrow}</div>`;
}

export function exportDiagramHtml(
  diagram: Diagram,
  svgEl: SVGSVGElement | null,
  logoDataUrl?: string | null
): void {
  if (!svgEl) return;
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(svgEl);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${diagram.title}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap">
<style>
${EMBEDDED_SVG_STYLES}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--ui); font-size: 15px; line-height: 1.55; }
.wrap { max-width: 1480px; margin: 0 auto; padding: 56px 16px 80px; display: flex; flex-direction: column; gap: 36px; }
header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px 32px; }
.diagram-header-copy { max-width: 1100px; flex: 1 1 420px; }
.account-team { margin: 0 0 2px auto; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.account-team div { display: flex; gap: 10px; align-items: baseline; }
.account-team dt { font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em; color: var(--muted); }
.account-team dd { margin: 0; max-width: 28ch; text-align: right; font-weight: 600; }
.eyebrow-line { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; }
.eyebrow { font-family: var(--mono); font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); margin: 0; }
.eyebrow-logo { width: 28px; height: 28px; object-fit: contain; display: block; }
h1 { font-family: var(--display); font-weight: 700; font-size: clamp(32px, 5vw, 52px); letter-spacing: -0.03em; line-height: 1.02; margin: 0 0 20px; }
.lede { font-size: 19px; color: var(--ink-2); margin: 0; max-width: 78ch; }
.scroller { overflow-x: auto; }
.scroller svg { display: block; min-width: 960px; width: 100%; height: auto; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="diagram-header-copy">
      ${eyebrowLine(diagram, logoDataUrl)}
      <h1>${diagram.title}</h1>
      <p class="lede">${diagram.lede}</p>
    </div>
    ${accountTeamHtml(diagram)}
  </header>
  <div class="scroller">${svgString}</div>
</div>
</body>
</html>`;
  triggerDownload(`${slugify(diagram.title)}.html`, html, 'text/html;charset=utf-8');
}
