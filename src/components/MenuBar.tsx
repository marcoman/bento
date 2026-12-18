import { useEffect, useRef, useState } from 'react';
import { PILLAR_LABELS } from '../data/capabilities';
import type { CapabilityPillar } from '../types';
import type { RecentEntry } from '../ui/recents';

export interface MenuTemplateOption {
  id: string;
  name: string;
}

export type ViewOverlayState = {
  enabledPillars: Record<CapabilityPillar, boolean>;
  showPeople: boolean;
  showCitations: boolean;
  showFeedbackLoop: boolean;
};

type OpenMenu = 'file' | 'view' | 'help' | null;
type FileFlyout = 'template' | 'recents' | null;

const PILLAR_ORDER = Object.keys(PILLAR_LABELS) as CapabilityPillar[];

export interface MenuBarProps {
  templates: readonly MenuTemplateOption[];
  recents: readonly RecentEntry[];
  drawerOpen: boolean;
  zoomPercent: number;
  viewOverlays: ViewOverlayState;
  onOpen: () => void;
  onTemplate: (templateId: string) => void;
  onRecent: (recentId: string) => void;
  onImport: () => void;
  onSave: () => void;
  onExportSvg: () => void;
  onExportHtml: () => void;
  onClearCanvas: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFitWidth: () => void;
  onZoomFitScreen: () => void;
  onToggleDrawer: () => void;
  onTogglePillar: (pillar: CapabilityPillar) => void;
  onTogglePeople: () => void;
  onToggleCitations: () => void;
  onToggleFeedbackLoop: () => void;
  onAbout: () => void;
}

export interface AccountMenuProps {
  username: string;
  onSettings: () => void;
  onLogout: () => void;
}

/**
 * Traditional menu bar: File / View / Help.
 * View holds zoom, panel, and canvas overlay toggles (pillars + people/citations/loops).
 */
export function MenuBar({
  templates,
  recents,
  drawerOpen,
  zoomPercent,
  viewOverlays,
  onOpen,
  onTemplate,
  onRecent,
  onImport,
  onSave,
  onExportSvg,
  onExportHtml,
  onClearCanvas,
  onZoomIn,
  onZoomOut,
  onZoomFitWidth,
  onZoomFitScreen,
  onToggleDrawer,
  onTogglePillar,
  onTogglePeople,
  onToggleCitations,
  onToggleFeedbackLoop,
  onAbout,
}: MenuBarProps) {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [fileFlyout, setFileFlyout] = useState<FileFlyout>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && !root.contains(event.target)) {
        setOpenMenu(null);
        setFileFlyout(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setFileFlyout(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const close = () => {
    setOpenMenu(null);
    setFileFlyout(null);
  };

  const toggle = (menu: Exclude<OpenMenu, null>) => {
    setOpenMenu((current) => (current === menu ? null : menu));
    setFileFlyout(null);
  };

  return (
    <div className="menu-bar" ref={rootRef} role="menubar" aria-label="Application">
      <div className={`menu-root ${openMenu === 'file' ? 'is-open' : ''}`}>
        <button
          type="button"
          className="menu-trigger"
          aria-haspopup="menu"
          aria-expanded={openMenu === 'file'}
          onClick={() => toggle('file')}
        >
          File
        </button>
        {openMenu === 'file' && (
          <div className="menu-panel" role="menu" aria-label="File">
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onOpen();
                close();
              }}
            >
              Open…
            </button>
            <div
              className="menu-item-wrap has-flyout"
              onMouseEnter={() => setFileFlyout('recents')}
              onFocus={() => setFileFlyout('recents')}
            >
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={fileFlyout === 'recents'}
                onClick={() =>
                  setFileFlyout((value) => (value === 'recents' ? null : 'recents'))
                }
              >
                Recents
                <span className="menu-caret" aria-hidden="true">
                  ›
                </span>
              </button>
              {fileFlyout === 'recents' && (
                <div className="menu-flyout" role="menu" aria-label="Recents">
                  {recents.length === 0 ? (
                    <p className="menu-empty">No recent files</p>
                  ) : (
                    recents.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        className="menu-item"
                        role="menuitem"
                        title={new Date(entry.savedAt).toLocaleString()}
                        onClick={() => {
                          onRecent(entry.id);
                          close();
                        }}
                      >
                        {entry.name}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <div
              className="menu-item-wrap has-flyout"
              onMouseEnter={() => setFileFlyout('template')}
              onFocus={() => setFileFlyout('template')}
            >
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={fileFlyout === 'template'}
                onClick={() =>
                  setFileFlyout((value) => (value === 'template' ? null : 'template'))
                }
              >
                From Template
                <span className="menu-caret" aria-hidden="true">
                  ›
                </span>
              </button>
              {fileFlyout === 'template' && (
                <div className="menu-flyout" role="menu" aria-label="From Template">
                  {templates.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      className="menu-item"
                      role="menuitem"
                      onClick={() => {
                        onTemplate(template.id);
                        close();
                      }}
                    >
                      {template.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onImport();
                close();
              }}
            >
              Import
            </button>
            <div className="menu-separator" role="separator" />
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onSave();
                close();
              }}
            >
              Save JSON
            </button>
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onExportSvg();
                close();
              }}
            >
              Export SVG
            </button>
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onExportHtml();
                close();
              }}
            >
              Export HTML
            </button>
            <div className="menu-separator" role="separator" />
            <button
              type="button"
              className="menu-item menu-item-danger"
              role="menuitem"
              onClick={() => {
                onClearCanvas();
                close();
              }}
            >
              Clear Canvas
            </button>
          </div>
        )}
      </div>

      <div className={`menu-root ${openMenu === 'view' ? 'is-open' : ''}`}>
        <button
          type="button"
          className="menu-trigger"
          aria-haspopup="menu"
          aria-expanded={openMenu === 'view'}
          onClick={() => toggle('view')}
        >
          View
        </button>
        {openMenu === 'view' && (
          <div className="menu-panel" role="menu" aria-label="View">
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onZoomIn();
                close();
              }}
            >
              Zoom In
            </button>
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onZoomOut();
                close();
              }}
            >
              Zoom Out
            </button>
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onZoomFitWidth();
                close();
              }}
            >
              Fit to Width
            </button>
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onZoomFitScreen();
                close();
              }}
            >
              Fit to Screen
              <span className="menu-shortcut">{Math.round(zoomPercent)}%</span>
            </button>
            <div className="menu-separator" role="separator" />
            {PILLAR_ORDER.map((pillar) => {
              const on = viewOverlays.enabledPillars[pillar];
              return (
                <button
                  key={pillar}
                  type="button"
                  className="menu-item menu-item-check"
                  role="menuitemcheckbox"
                  aria-checked={on}
                  onClick={() => onTogglePillar(pillar)}
                >
                  <span className="menu-check" aria-hidden="true">
                    {on ? '✓' : ''}
                  </span>
                  {PILLAR_LABELS[pillar]}
                </button>
              );
            })}
            <div className="menu-separator" role="separator" />
            <button
              type="button"
              className="menu-item menu-item-check"
              role="menuitemcheckbox"
              aria-checked={viewOverlays.showPeople}
              onClick={onTogglePeople}
            >
              <span className="menu-check" aria-hidden="true">
                {viewOverlays.showPeople ? '✓' : ''}
              </span>
              Key people
            </button>
            <button
              type="button"
              className="menu-item menu-item-check"
              role="menuitemcheckbox"
              aria-checked={viewOverlays.showCitations}
              onClick={onToggleCitations}
            >
              <span className="menu-check" aria-hidden="true">
                {viewOverlays.showCitations ? '✓' : ''}
              </span>
              Citations
            </button>
            <button
              type="button"
              className="menu-item menu-item-check"
              role="menuitemcheckbox"
              aria-checked={viewOverlays.showFeedbackLoop}
              onClick={onToggleFeedbackLoop}
            >
              <span className="menu-check" aria-hidden="true">
                {viewOverlays.showFeedbackLoop ? '✓' : ''}
              </span>
              Feedback Loops
            </button>
            <div className="menu-separator" role="separator" />
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onToggleDrawer();
                close();
              }}
            >
              {drawerOpen ? 'Hide Panel' : 'Show Panel'}
            </button>
          </div>
        )}
      </div>

      <div className={`menu-root ${openMenu === 'help' ? 'is-open' : ''}`}>
        <button
          type="button"
          className="menu-trigger"
          aria-haspopup="menu"
          aria-expanded={openMenu === 'help'}
          onClick={() => toggle('help')}
        >
          Help
        </button>
        {openMenu === 'help' && (
          <div className="menu-panel" role="menu" aria-label="Help">
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onAbout();
                close();
              }}
            >
              About bento
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Account menu for the topbar-right: Settings (placeholder) + Log out. */
export function AccountMenu({ username, onSettings, onLogout }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && !root.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div
      className={`menu-bar menu-bar-account ${open ? 'is-open' : ''}`}
      ref={rootRef}
    >
      <div className={`menu-root ${open ? 'is-open' : ''}`}>
        <button
          type="button"
          className="menu-trigger"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {username}
        </button>
        {open && (
          <div className="menu-panel menu-panel-end" role="menu" aria-label="Account">
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              disabled
              title="Personal preferences — coming soon"
              onClick={() => {
                onSettings();
                setOpen(false);
              }}
            >
              Settings…
              <span className="menu-shortcut">Soon</span>
            </button>
            <div className="menu-separator" role="separator" />
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              onClick={() => {
                onLogout();
                setOpen(false);
              }}
            >
              Log out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
