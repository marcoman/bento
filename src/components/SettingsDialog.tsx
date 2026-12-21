import { useEffect, useState } from 'react';
import { listChatModels, type ChatModelChoice } from '../chat/provider';
import { useAuth } from '../auth/AuthContext';
import { resolveChatModel } from '../ui/chatPrefs';
import { fetchSettings, saveSettings, type ThemePref, type UserSettings } from '../ui/settings';
import { settingsTabLabel, settingsTabsForRole, type SettingsTab } from '../ui/settingsTabs';
import { UsersAdmin } from './UsersAdmin';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Account settings: theme stub, chat model, transcripts, and admin user tools. */
export function SettingsDialog({ open, onClose }: SettingsDialogProps) {
  const { user } = useAuth();
  const tabs = settingsTabsForRole(user.role);
  const [tab, setTab] = useState<SettingsTab>('preferences');
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [models, setModels] = useState<ChatModelChoice[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setTab('preferences');
    let cancelled = false;
    setError(null);
    void Promise.all([fetchSettings(), listChatModels()])
      .then(([next, list]) => {
        if (cancelled) return;
        const ids = list.map((choice) => choice.id);
        const chatModel = resolveChatModel(ids, next.chatModel || null);
        setModels(list);
        setSettings({ ...next, chatModel });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load settings.');
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const persist = (next: UserSettings) => {
    setSettings(next);
    void saveSettings(next).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    });
  };

  return (
    <div className="about-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="about-dialog-head">
          <h2 className="about-dialog-title">Settings</h2>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
        {tabs.length > 1 && (
          <div className="settings-tabs" role="tablist" aria-label="Settings">
            {tabs.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={tab === item}
                className={`settings-tab ${tab === item ? 'is-active' : ''}`}
                onClick={() => setTab(item)}
              >
                {settingsTabLabel(item)}
              </button>
            ))}
          </div>
        )}
        <div className="settings-dialog-body">
          {tab === 'preferences' && (
            <>
              {error && <p className="chat-error">{error}</p>}
              {!settings && !error && <p className="empty-hint">Loading settings…</p>}
              {settings && (
                <>
                  <section className="settings-section">
                    <h3 className="settings-heading">Appearance</h3>
                    <div className="settings-theme" role="group" aria-label="Color theme">
                      {(['light', 'dark'] as ThemePref[]).map((theme) => (
                        <button
                          key={theme}
                          type="button"
                          className={`btn ${settings.theme === theme ? 'btn-primary' : ''}`}
                          onClick={() => persist({ ...settings, theme })}
                        >
                          {theme === 'light' ? 'Light' : 'Dark'}
                        </button>
                      ))}
                    </div>
                    <p className="field-hint">Theme is saved for your account. The canvas does not change yet.</p>
                  </section>

                  <section className="settings-section">
                    <h3 className="settings-heading">Chat</h3>
                    <label className="field">
                      <span>Language model</span>
                      <select
                        className="text-input"
                        value={settings.chatModel}
                        disabled={models.length === 0}
                        onChange={(event) => persist({ ...settings, chatModel: event.target.value })}
                      >
                        {models.length === 0 ? (
                          <option value="">No chat models</option>
                        ) : (
                          models.map((choice) => (
                            <option key={choice.id} value={choice.id}>
                              {choice.label}
                            </option>
                          ))
                        )}
                      </select>
                    </label>
                    <label className="settings-check">
                      <input
                        type="checkbox"
                        checked={settings.saveTranscripts}
                        onChange={(event) =>
                          persist({ ...settings, saveTranscripts: event.target.checked })
                        }
                      />
                      Save transcripts
                    </label>
                  </section>
                </>
              )}
            </>
          )}
          {tab === 'users' && user.role === 'admin' && <UsersAdmin />}
        </div>
      </div>
    </div>
  );
}
