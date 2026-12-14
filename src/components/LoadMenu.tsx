import { useEffect, useRef, useState } from 'react';
import type { RecentEntry } from '../ui/recents';

export interface LoadTemplateOption {
  id: string;
  name: string;
}

type Flyout = 'template' | 'recents' | null;

interface LoadMenuProps {
  templates: readonly LoadTemplateOption[];
  recents: readonly RecentEntry[];
  onTemplate: (templateId: string) => void;
  onRecent: (recentId: string) => void;
  onImport: () => void;
  onOpen: () => void;
}

/**
 * Topbar Load control: From Template, Recents, Import, Open…
 * Nested flyouts for template and recent lists.
 */
export function LoadMenu({
  templates,
  recents,
  onTemplate,
  onRecent,
  onImport,
  onOpen,
}: LoadMenuProps) {
  const [open, setOpen] = useState(false);
  const [flyout, setFlyout] = useState<Flyout>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && !root.contains(event.target)) {
        setOpen(false);
        setFlyout(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setFlyout(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    setFlyout(null);
  };

  return (
    <div className={`load-menu ${open ? 'is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setFlyout(null);
        }}
      >
        Load
      </button>
      {open && (
        <div className="load-menu-panel" role="menu" aria-label="Load">
          <div
            className="load-menu-item has-flyout"
            onMouseEnter={() => setFlyout('template')}
            onFocus={() => setFlyout('template')}
          >
            <button
              type="button"
              className="load-menu-btn"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={flyout === 'template'}
              onClick={() => setFlyout((value) => (value === 'template' ? null : 'template'))}
            >
              From Template
              <span className="load-menu-caret" aria-hidden="true">
                ›
              </span>
            </button>
            {flyout === 'template' && (
              <div className="load-menu-flyout" role="menu" aria-label="From Template">
                {templates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className="load-menu-btn"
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

          <div
            className="load-menu-item has-flyout"
            onMouseEnter={() => setFlyout('recents')}
            onFocus={() => setFlyout('recents')}
          >
            <button
              type="button"
              className="load-menu-btn"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={flyout === 'recents'}
              onClick={() => setFlyout((value) => (value === 'recents' ? null : 'recents'))}
            >
              Recents
              <span className="load-menu-caret" aria-hidden="true">
                ›
              </span>
            </button>
            {flyout === 'recents' && (
              <div className="load-menu-flyout" role="menu" aria-label="Recents">
                {recents.length === 0 ? (
                  <p className="load-menu-empty">No recent files</p>
                ) : (
                  recents.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className="load-menu-btn"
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

          <button
            type="button"
            className="load-menu-btn"
            role="menuitem"
            onClick={() => {
              onImport();
              close();
            }}
          >
            Import
          </button>
          <button
            type="button"
            className="load-menu-btn"
            role="menuitem"
            onClick={() => {
              onOpen();
              close();
            }}
          >
            Open…
          </button>
        </div>
      )}
    </div>
  );
}
