export type PipelineFormat = 'github' | 'gitlab' | 'jenkins';

export interface ImportedTask {
  title: string;
  description: string;
  /** Tools spotted in the command before the description was shortened. */
  toolIds?: string[];
}

export interface ImportedGate {
  type: 'manual' | 'automated';
  label: string;
}

export interface ImportedStage {
  title: string;
  description: string;
  tasks: ImportedTask[];
  /**
   * Approval that happens before this stage runs.
   * Drawn as the gate after the previous stage.
   */
  gateBefore?: ImportedGate | null;
}

export interface ImportedPipeline {
  format: PipelineFormat;
  name: string;
  lede: string;
  stages: ImportedStage[];
  /** Includes, reusable workflows, and shared libraries that were not fetched. */
  notes: string[];
}

export interface DiscoveredPipelineFile {
  id: string;
  relativePath: string;
  format: PipelineFormat;
  file: File;
}

export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}
