import { useEffect, useRef, useState } from 'react';
import { importPipeline } from '../import/importPipeline';
import {
  directoryPicker,
  discoverFromFileList,
  formatLabel,
  scanDirectoryHandle,
} from '../import/scanDirectory';
import { DiscoveredPipelineFile, ImportedPipeline } from '../import/types';

interface ImportDialogProps {
  open: boolean;
  hasStages: boolean;
  onClose: () => void;
  onImported: (pipeline: ImportedPipeline, append: boolean, summary: string) => void;
}

export function ImportDialog({ open, hasStages, onClose, onImported }: ImportDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<DiscoveredPipelineFile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportedPipeline | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [addToEnd, setAddToEnd] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setSelectedId(null);
    setPreview(null);
    setError(null);
    setBusy(false);
    setAddToEnd(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const node = folderInputRef.current;
    if (!node) return;
    node.setAttribute('webkitdirectory', '');
    node.setAttribute('directory', '');
  }, [open]);

  if (!open) return null;

  const inspect = async (entry: DiscoveredPipelineFile): Promise<void> => {
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const text = await entry.file.text();
      setPreview(importPipeline(text, entry.relativePath));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import that file.');
    } finally {
      setBusy(false);
    }
  };

  const onUpload = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setFiles([]);
    setSelectedId(null);
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const text = await file.text();
      setPreview(importPipeline(text, file.name));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import that file.');
    } finally {
      setBusy(false);
    }
  };

  const onFolder = async (found: DiscoveredPipelineFile[]): Promise<void> => {
    setPreview(null);
    setError(null);
    if (found.length === 0) {
      setFiles([]);
      setSelectedId(null);
      setError('No GitHub workflow, .gitlab-ci.yml, or Jenkinsfile in that folder.');
      return;
    }
    setFiles(found);
    setSelectedId(found[0].id);
    await inspect(found[0]);
  };

  const chooseFolder = async (): Promise<void> => {
    const picker = directoryPicker();
    if (!picker) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const handle = await picker();
      await onFolder(await scanDirectoryHandle(handle));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      folderInputRef.current?.click();
    }
  };

  const draw = (): void => {
    if (!preview) return;
    const append = addToEnd && hasStages;
    if (!append && hasStages && !window.confirm('Replace the current diagram with this pipeline?')) {
      return;
    }
    const taskCount = preview.stages.reduce((sum, stage) => sum + stage.tasks.length, 0);
    const verb = append ? 'Added' : 'Imported';
    onImported(
      preview,
      append,
      `${verb} ${preview.name} — ${preview.stages.length} stages, ${taskCount} tasks.`
    );
  };

  const taskCount = preview
    ? preview.stages.reduce((sum, stage) => sum + stage.tasks.length, 0)
    : 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="import-title">Import a pipeline</h2>
        <p className="modal-copy">
          Upload a workflow file, or choose a local checkout. GitHub Actions, GitLab CI, and
          declarative Jenkinsfiles. LaunchDarkly capabilities stay empty.
        </p>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
            Upload file
          </button>
          <button type="button" className="btn" onClick={() => void chooseFolder()}>
            Choose folder
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={(event) => {
            void onUpload(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={(event) => {
            const list = event.target.files;
            void onFolder(list ? discoverFromFileList(list) : []);
            event.target.value = '';
          }}
        />

        {files.length > 1 && (
          <fieldset className="import-files">
            <legend>Which pipeline?</legend>
            {files.map((entry) => (
              <label key={entry.id} className="import-file">
                <input
                  type="radio"
                  name="pipeline-file"
                  checked={selectedId === entry.id}
                  onChange={() => {
                    setSelectedId(entry.id);
                    void inspect(entry);
                  }}
                />
                <span>{entry.relativePath}</span>
                <span className="badge">{formatLabel(entry.format)}</span>
              </label>
            ))}
          </fieldset>
        )}

        {files.length === 1 && (
          <p className="import-single">
            {files[0].relativePath}{' '}
            <span className="badge">{formatLabel(files[0].format)}</span>
          </p>
        )}

        {busy && <p className="modal-note">Reading…</p>}
        {error && <p className="modal-error">{error}</p>}

        {preview && (
          <div className="import-preview">
            <p>
              <strong>{formatLabel(preview.format)}</strong> · {preview.name}. {preview.stages.length}{' '}
              stages, {taskCount} tasks.
            </p>
            <ol className="import-stages">
              {preview.stages.map((stage, index) => (
                <li key={`${stage.title}-${index}`}>
                  <span>{stage.title}</span>
                  <span className="modal-note">
                    {stage.tasks.length === 0
                      ? 'no tasks'
                      : stage.tasks.map((task) => task.title).join(', ')}
                  </span>
                </li>
              ))}
            </ol>
            {preview.notes.length > 0 && (
              <ul className="import-notes">
                {preview.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {hasStages && (
          <label className="import-append">
            <input
              type="checkbox"
              checked={addToEnd}
              onChange={(event) => setAddToEnd(event.target.checked)}
            />
            <span>
              Add to the end of the current diagram. The title stays. You can reorder the new stages
              after.
            </span>
          </label>
        )}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={!preview || busy} onClick={draw}>
            {addToEnd && hasStages ? 'Add stages' : 'Draw it'}
          </button>
        </div>
      </div>
    </div>
  );
}
