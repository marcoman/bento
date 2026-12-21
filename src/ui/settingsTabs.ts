import type { Role } from '../auth/types';

export type SettingsTab = 'preferences' | 'users';

/** Tabs shown in Settings. Users is admin-only. */
export function settingsTabsForRole(role: Role): SettingsTab[] {
  return role === 'admin' ? ['preferences', 'users'] : ['preferences'];
}

/** Label for a Settings tab. */
export function settingsTabLabel(tab: SettingsTab): string {
  return tab === 'users' ? 'Users' : 'Preferences';
}
