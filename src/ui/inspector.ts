export type InspectorTab = 'diagram' | 'stage' | 'library' | 'chat' | 'about';

const KEEP_TAB_ON_STAGE_SELECT: ReadonlySet<InspectorTab> = new Set([
  'library',
  'chat',
  'about',
]);

/**
 * A stage click opens the stage editor.
 * Library, Chat, and About stay put, because the click only changes which stage they act on.
 */
export function inspectorTabAfterStageSelect(current: InspectorTab): InspectorTab {
  return KEEP_TAB_ON_STAGE_SELECT.has(current) ? current : 'stage';
}
