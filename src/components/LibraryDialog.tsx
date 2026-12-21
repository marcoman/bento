import { useEffect, useState } from 'react';
import { PIPELINE_TEMPLATES } from '../data/library';
import { visibleAccountTeam, type PipelineTemplate } from '../types';
import {
  fetchLibrary,
  libraryMonogram,
  shareLibraryDiagram,
  templateLibraryTitle,
  type LibraryScope,
  type LibrarySummary,
} from '../ui/library';

type LibraryTab = LibraryScope | 'templates';

interface LibraryDialogProps {
  open: boolean;
  onClose: () => void;
  onOpen: (id: string, scope: LibraryScope) => void;
  onOpenTemplate: (templateId: string) => void;
  onNotify: (message: string) => void;
}

function templateSummary(template: PipelineTemplate): LibrarySummary {
  return {
    id: template.id,
    fileName: template.id,
    eyebrow: template.diagram.eyebrow,
    title: templateLibraryTitle(template.name),
    lede: template.diagram.lede || template.description,
    accountTeam: template.diagram.accountTeam,
    stageCount: template.diagram.stages.length,
    updatedAt: '',
  };
}

/** Browse saved diagrams and pipeline templates, preview one, then open it. */
export function LibraryDialog({
  open,
  onClose,
  onOpen,
  onOpenTemplate,
  onNotify,
}: LibraryDialogProps) {
  const [scope, setScope] = useState<LibraryTab>('mine');
  const [items, setItems] = useState<LibrarySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    if (scope === 'templates') {
      const rows = PIPELINE_TEMPLATES.map(templateSummary);
      setItems(rows);
      setSelectedId(rows[0]?.id ?? null);
      setError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchLibrary(scope)
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        setSelectedId((current) =>
          current && rows.some((row) => row.id === current) ? current : rows[0]?.id ?? null
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the library.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, scope]);

  if (!open) return null;

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const team = selected ? visibleAccountTeam(selected.accountTeam) : [];
  const iconPrefix = scope === 'shared' ? '/api/shared/icons' : '/api/icons';

  return (
    <div className="about-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="library-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Diagram library"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="about-dialog-head">
          <h2 className="about-dialog-title">Library</h2>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="library-scope" role="tablist" aria-label="Library">
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'mine'}
            className={`library-scope-tab ${scope === 'mine' ? 'is-active' : ''}`}
            onClick={() => setScope('mine')}
          >
            Mine
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'shared'}
            className={`library-scope-tab ${scope === 'shared' ? 'is-active' : ''}`}
            onClick={() => setScope('shared')}
          >
            Shared
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'templates'}
            className={`library-scope-tab ${scope === 'templates' ? 'is-active' : ''}`}
            onClick={() => setScope('templates')}
          >
            Templates
          </button>
        </div>
        <div className="library-dialog-body">
          <div className="library-browser" role="list" aria-label="Saved diagrams">
            {loading && <p className="empty-hint">Loading the library…</p>}
            {error && <p className="chat-error">{error}</p>}
            {!loading && !error && items.length === 0 && (
              <p className="empty-hint">
                {scope === 'shared'
                  ? 'No shared diagrams yet. Save one, then use File → Share.'
                  : 'No saved diagrams yet. Use File → Save.'}
              </p>
            )}
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="listitem"
                className={`library-card ${item.id === selectedId ? 'is-selected' : ''}`}
                onClick={() => setSelectedId(item.id)}
              >
                {item.logoFile ? (
                  <img
                    className="library-icon"
                    src={`${iconPrefix}/${encodeURIComponent(item.logoFile)}`}
                    alt=""
                  />
                ) : (
                  <span className="library-monogram" aria-hidden="true">
                    {libraryMonogram(
                      scope === 'templates' ? item.title.replace(/^Template: /, '') : item.title,
                      item.eyebrow
                    )}
                  </span>
                )}
                <span className="library-card-copy">
                  <span className="library-card-eyebrow">{item.eyebrow}</span>
                  <span className="library-card-title">{item.title}</span>
                  <span className="library-card-lede">{item.lede || 'No lede yet.'}</span>
                </span>
              </button>
            ))}
          </div>
          <aside className="library-preview" aria-label="Selected diagram">
            {selected ? (
              <>
                <p className="library-card-eyebrow">{selected.eyebrow}</p>
                <h3 className="library-preview-title">{selected.title}</h3>
                <p className="library-preview-lede">{selected.lede || 'No lede yet.'}</p>
                {team.length > 0 && (
                  <dl className="library-preview-team">
                    {team.map((role) => (
                      <div key={role.label}>
                        <dt>{role.label}</dt>
                        <dd>{role.name}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <p className="library-preview-meta">
                  {selected.stageCount} {selected.stageCount === 1 ? 'stage' : 'stages'}
                  {scope === 'templates' ? '' : ` · ${selected.fileName}`}
                </p>
                <div className="library-preview-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      scope === 'templates'
                        ? onOpenTemplate(selected.id)
                        : onOpen(selected.id, scope)
                    }
                  >
                    Open
                  </button>
                  {scope === 'mine' && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        void shareLibraryDiagram(selected.id)
                          .then(() => onNotify(`Shared ${selected.title}`))
                          .catch((err: unknown) => {
                            onNotify(
                              err instanceof Error ? err.message : 'Could not share that diagram.'
                            );
                          });
                      }}
                    >
                      Share
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="empty-hint">Select a diagram to see its details.</p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
