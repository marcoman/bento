import React from 'react';
import type { PanelId } from '../ui/panels';

interface DrawerSectionProps {
  id: PanelId;
  title: string;
  shut: boolean;
  onToggle: (id: PanelId) => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** A drawer heading that hides its body. Actions stay clickable when shut. */
export function DrawerSection({
  id,
  title,
  shut,
  onToggle,
  actions,
  children,
}: DrawerSectionProps): React.ReactElement {
  return (
    <section className={`drawer-section${shut ? ' is-shut' : ''}`}>
      <div className="section-header">
        <button
          type="button"
          className="section-toggle"
          aria-expanded={!shut}
          onClick={() => onToggle(id)}
        >
          <span className="section-chevron" aria-hidden="true" />
          <h2>{title}</h2>
        </button>
        {actions}
      </div>
      {shut ? null : <div className="drawer-section-body">{children}</div>}
    </section>
  );
}
