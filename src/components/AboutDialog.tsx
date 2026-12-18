import { useEffect } from 'react';
import { AboutPanel } from './AboutPanel';

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Modal shell for Help → About (replaces the inspector About tab). */
export function AboutDialog({ open, onClose }: AboutDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="about-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="about-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="About bento"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="about-dialog-head">
          <h2 className="about-dialog-title">About</h2>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="about-dialog-body">
          <AboutPanel />
        </div>
      </div>
    </div>
  );
}
