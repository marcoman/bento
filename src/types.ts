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

/** Progress of a capability that is in the POV. Only meaningful when status is 'pov'. */
export type PovSubState = 'planned' | 'in-progress' | 'completed' | 'incomplete' | 'deferred';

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
  /** POV progress per capability. Kept only while that capability's status is 'pov'. */
  capabilityPovState?: Partial<Record<CapabilityId, PovSubState>>;
  capabilityCitations?: Partial<Record<CapabilityId, string[]>>;
  /** Tool marks drawn in a row at the bottom of the stage. Catalog ids. */
  toolIds?: string[];
  /** LaunchDarkly targeting context kinds evaluated or managed in this stage. */
  contexts?: ContextKind[];
  gateAfter?: StageGate | null;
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
  feedbackLoopCaption: string;
  feedbackLoops: FeedbackLoop[];
  tags: Tag[];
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
