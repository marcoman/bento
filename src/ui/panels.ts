/** Drawer sections that can be shut. Missing ids stay open. */
export const PANEL_IDS = [
  'diagram-header',
  'feedback-loops',
  'tag-library',
  'people',
  'stage-details',
  'tasks',
  'capabilities',
  'tools',
  'stage-library',
  'task-library',
] as const;

/**
 * Sections that share a tab. Opening one shuts the others in its group.
 * A group never reaches into another tab.
 */
export const PANEL_GROUPS: readonly (readonly PanelId[])[] = [
  ['diagram-header', 'feedback-loops', 'tag-library', 'people'],
  ['stage-details', 'tasks', 'capabilities', 'tools'],
  ['stage-library', 'task-library'],
];

export type PanelId = (typeof PANEL_IDS)[number];

export interface UiState {
  collapsed: PanelId[];
}

const PANEL_ID_SET: ReadonlySet<string> = new Set(PANEL_IDS);

/**
 * Keep only known section ids, in catalog order.
 * Anything else is ignored so a hand-edited file cannot invent sections.
 */
export function parseUiState(value: unknown): UiState {
  const record =
    typeof value === 'object' && value !== null
      ? (value as { collapsed?: unknown })
      : {};
  const raw = Array.isArray(record.collapsed) ? record.collapsed : [];
  const wanted = new Set(raw.filter((id): id is string => typeof id === 'string' && PANEL_ID_SET.has(id)));
  return { collapsed: PANEL_IDS.filter((id) => wanted.has(id)) };
}

/** Pretty JSON for `.bento/ui.json`. */
export function serializeUiState(state: UiState): string {
  return `${JSON.stringify(parseUiState(state), null, 2)}\n`;
}

/**
 * Clicking a heading makes it the open section on its tab.
 * The other headings on that tab shut. Clicking the only open heading shuts it too.
 */
export function collapsedAfterToggle(collapsed: readonly PanelId[], id: PanelId): PanelId[] {
  const shut = new Set(collapsed);
  const group = PANEL_GROUPS.find((panels) => panels.includes(id)) ?? [id];
  const isShut = shut.has(id);
  const othersOpen = group.some((panelId) => panelId !== id && !shut.has(panelId));
  if (!isShut && !othersOpen) {
    shut.add(id);
  } else {
    for (const panelId of group) shut.add(panelId);
    shut.delete(id);
  }
  return parseUiState({ collapsed: [...shut] }).collapsed;
}
