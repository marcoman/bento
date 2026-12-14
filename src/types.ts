export type CapabilityPillar =
  | 'feature-management'
  | 'agent-management'
  | 'release-autopilot';

export type CapabilityId =
  | 'feature-management'
  | 'experimentation'
  | 'observability'
  | 'segments'
  | 'agent-management'
  | 'vega'
  | 'release-autopilot';

export type GateType = 'automated' | 'manual';

export type ContextKind = 'user' | 'device';

export type CapabilityStatus = 'current' | 'pov' | 'next' | 'future' | 'out-of-scope';

/** Extra classifier for a POV. There is no Failed. */
export type PovProgress = 'not-started' | 'in-progress' | 'completed' | 'stalled';

export interface CapabilityDef {
  id: CapabilityId;
  name: string;
  pillar: CapabilityPillar;
  icon: string; // filename in /icons/
  summary: string;
}

export interface Tag {
  id: string;
  label: string;
}

/** A name offered in Owner and User / Beneficiary. The field stores the text, not this id. */
export interface Person {
  id: string;
  label: string;
}

export interface StageGate {
  type: GateType;
  label: string;
  tagIds: string[];
}

export interface FeedbackLoop {
  id: string;
  fromStageId: string;
  toStageId: string;
  label: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  owner: string;
  beneficiary: string;
  capabilities: CapabilityId[];
}

export interface Stage {
  id: string;
  title: string;
  description: string;
  owner: string;
  beneficiary: string;
  tasks: Task[];
  capabilities: CapabilityId[];
  capabilityStatus?: Partial<Record<CapabilityId, CapabilityStatus>>;
  /** Set only while a capability is a POV. Missing means Not Started. */
  capabilityPov?: Partial<Record<CapabilityId, PovProgress>>;
  capabilityCitations?: Partial<Record<CapabilityId, string[]>>;
  /** Tool marks drawn in a row at the bottom of the stage. Catalog ids. */
  toolIds?: string[];
  /** LaunchDarkly targeting context kinds evaluated or managed in this stage. */
  contexts?: ContextKind[];
  gateAfter?: StageGate | null;
}

/** One primary person for each account role. Empty means the role is not on the slide. */
export interface AccountTeam {
  ae: string;
  se: string;
  csm: string;
}

export function emptyAccountTeam(): AccountTeam {
  return { ae: '', se: '', csm: '' };
}

const ACCOUNT_ROLE_LABELS = [
  { id: 'ae', label: 'AE' },
  { id: 'se', label: 'SE' },
  { id: 'csm', label: 'CSM' },
] as const satisfies readonly { id: keyof AccountTeam; label: string }[];

/** Roles that have a name. Blank roles stay off the slide. */
export function visibleAccountTeam(team: AccountTeam): { label: string; name: string }[] {
  return ACCOUNT_ROLE_LABELS.flatMap((role) => {
    const name = team[role.id].trim();
    return name ? [{ label: role.label, name }] : [];
  });
}

export interface DiagramOptions {
  showPeople: boolean;
  showCitations: boolean;
  showFeedbackLoop: boolean;
  stagesPerRow: number | null; // null = single row (no wrap)
  enabledPillars: Record<CapabilityPillar, boolean>;
}

export interface Diagram {
  schemaVersion: 1;
  id: string;
  eyebrow: string;
  /**
   * File name of the company mark shown beside the eyebrow.
   * The bytes stay in that file. They are not stored here.
   */
  logoFile?: string;
  title: string;
  lede: string;
  /** AE, SE, and CSM. Shown at the lower right of the title when Key people is on. */
  accountTeam: AccountTeam;
  feedbackLoopCaption: string;
  feedbackLoops: FeedbackLoop[];
  tags: Tag[];
  /** Names suggested for Owner and User / Beneficiary. */
  people: Person[];
  stages: Stage[];
  options: DiagramOptions;
}

export interface PipelineTemplate {
  id: string;
  name: string;
  description: string;
  diagram: Omit<Diagram, 'id'>;
}

export interface StageTemplate {
  id: string;
  name: string;
  category: string;
  stage: Omit<Stage, 'id'>;
}

export interface TaskTemplate {
  id: string;
  name: string;
  category: string;
  task: Omit<Task, 'id'>;
}
