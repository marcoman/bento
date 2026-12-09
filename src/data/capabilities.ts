import { CapabilityDef, CapabilityId, CapabilityPillar } from '../types';

export const PILLAR_LABELS: Record<CapabilityPillar, string> = {
  'feature-management': 'Feature Management',
  'agent-management': 'Agent Management',
  'release-autopilot': 'Release Autopilot',
};

export const CAPABILITIES: CapabilityDef[] = [
  {
    id: 'feature-management',
    name: 'Feature Management',
    pillar: 'feature-management',
    icon: 'flag.png',
    summary: 'Targeted flags, dark launches, and instant kill switches.',
  },
  {
    id: 'experimentation',
    name: 'Experimentation',
    pillar: 'feature-management',
    icon: 'flask.png',
    summary: 'Metrics, metric groups, and controlled rollouts.',
  },
  {
    id: 'observability',
    name: 'Observability',
    pillar: 'feature-management',
    icon: 'chart.png',
    summary: 'Logs, traces, sessions, errors, and guarded metrics.',
  },
  {
    id: 'segments',
    name: 'Segments',
    pillar: 'feature-management',
    icon: 'people.png',
    summary: 'Reusable audience cohorts and targeting rules.',
  },
  {
    id: 'agent-management',
    name: 'Agent Management',
    pillar: 'agent-management',
    icon: 'bot.png',
    summary: 'Runtime prompts, model routing, and online evaluations.',
  },
  {
    id: 'vega',
    name: 'Vega',
    pillar: 'agent-management',
    icon: 'bot.png',
    summary: 'Auto-investigation, root cause analysis, and cleanup PRs.',
  },
  {
    id: 'release-autopilot',
    name: 'Release Autopilot',
    pillar: 'release-autopilot',
    icon: 'osmo.png',
    summary: 'Automated progressive rollouts, guardrails, and flag cleanup.',
  },
];

export const CAPABILITY_MAP: Record<CapabilityId, CapabilityDef> = Object.fromEntries(
  CAPABILITIES.map((c) => [c.id, c])
) as Record<CapabilityId, CapabilityDef>;

export function isCapabilityEnabled(
  id: CapabilityId,
  enabledPillars: Record<CapabilityPillar, boolean>
): boolean {
  const def = CAPABILITY_MAP[id];
  return def ? Boolean(enabledPillars[def.pillar]) : false;
}
