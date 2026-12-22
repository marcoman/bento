import { PILLAR_LABELS } from '../data/capabilities';
import type { CapabilityPillar } from '../types';
import type { ViewOverlayState } from './MenuBar';

const PILLAR_ORDER = Object.keys(PILLAR_LABELS) as CapabilityPillar[];

const PILLAR_ICON: Record<CapabilityPillar, { src: string; initials: string }> = {
  'feature-management': { src: '/icons/flag.png', initials: 'FM' },
  'agent-management': { src: '/icons/bot.png', initials: 'AM' },
  'release-autopilot': { src: '/icons/osmo.png', initials: 'RA' },
};

export interface ViewToolbarProps {
  viewOverlays: ViewOverlayState;
  onTogglePillar: (pillar: CapabilityPillar) => void;
  onTogglePeople: () => void;
  onToggleCitations: () => void;
  onToggleFeedbackLoop: () => void;
}

type ToggleSpec = {
  id: string;
  label: string;
  src: string;
  initials?: string;
  active: boolean;
  onToggle: () => void;
};

/**
 * Compact icon strip for canvas view overlays.
 * Stays in sync with View menu checkboxes.
 */
export function ViewToolbar({
  viewOverlays,
  onTogglePillar,
  onTogglePeople,
  onToggleCitations,
  onToggleFeedbackLoop,
}: ViewToolbarProps) {
  const pillars: ToggleSpec[] = PILLAR_ORDER.map((pillar) => ({
    id: pillar,
    label: PILLAR_LABELS[pillar],
    src: PILLAR_ICON[pillar].src,
    initials: PILLAR_ICON[pillar].initials,
    active: viewOverlays.enabledPillars[pillar],
    onToggle: () => onTogglePillar(pillar),
  }));

  const overlays: ToggleSpec[] = [
    {
      id: 'people',
      label: 'Key people',
      src: '/icons/people.png',
      initials: 'KP',
      active: viewOverlays.showPeople,
      onToggle: onTogglePeople,
    },
    {
      id: 'citations',
      label: 'Citations',
      src: '/icons/citations.svg',
      active: viewOverlays.showCitations,
      onToggle: onToggleCitations,
    },
    {
      id: 'feedback',
      label: 'Feedback Loops',
      src: '/icons/feedback-loop.svg',
      active: viewOverlays.showFeedbackLoop,
      onToggle: onToggleFeedbackLoop,
    },
  ];

  return (
    <div className="view-toolbar" role="toolbar" aria-label="Canvas view overlays">
      <div className="view-toolbar-group" role="group" aria-label="Capability pillars">
        {pillars.map((item) => (
          <ToolbarToggle key={item.id} {...item} />
        ))}
      </div>
      <span className="view-toolbar-divider" aria-hidden="true" />
      <div className="view-toolbar-group" role="group" aria-label="Diagram overlays">
        {overlays.map((item) => (
          <ToolbarToggle key={item.id} {...item} />
        ))}
      </div>
    </div>
  );
}

function ToolbarToggle({
  label,
  src,
  initials,
  active,
  onToggle,
}: ToggleSpec) {
  return (
    <button
      type="button"
      className={`view-toolbar-btn${active ? ' is-on' : ''}`}
      aria-pressed={active}
      title={label}
      aria-label={label}
      onClick={onToggle}
    >
      <img className="view-toolbar-icon" src={src} alt="" draggable={false} />
      {initials ? (
        <span className="view-toolbar-initials" aria-hidden="true">
          {initials}
        </span>
      ) : null}
    </button>
  );
}
