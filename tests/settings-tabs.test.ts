import { describe, expect, it } from 'vitest';
import { settingsTabLabel, settingsTabsForRole } from '../src/ui/settingsTabs';

describe('settings tabs', () => {
  it('gives admins Preferences and Users', () => {
    expect(settingsTabsForRole('admin')).toEqual(['preferences', 'users']);
    expect(settingsTabLabel('preferences')).toBe('Preferences');
    expect(settingsTabLabel('users')).toBe('Users');
  });

  it('keeps a regular user on Preferences', () => {
    expect(settingsTabsForRole('user')).toEqual(['preferences']);
  });
});
