import { makeId } from '../data/library';
import { stageToolIds } from '../data/tools';
import { Diagram, Stage, StageGate, emptyAccountTeam } from '../types';
import { ImportedPipeline } from './types';
import { clip, oneLine } from './text';

const GATE_LABEL_MAX = 18;

const FORMAT_LABEL: Record<ImportedPipeline['format'], string> = {
  github: 'GitHub Actions',
  gitlab: 'GitLab CI',
  jenkins: 'Jenkins',
};

/**
 * Turn a parsed pipeline into a diagram. Capabilities stay empty
 * so the LaunchDarkly overlay is a deliberate pass, not a guess.
 * Titles are kept whole. The canvas wraps them.
 */
export function importedToDiagram(pipeline: ImportedPipeline): Diagram {
  const { stages } = buildStages(pipeline, false);
  const sourceLabel = FORMAT_LABEL[pipeline.format];
  return {
    schemaVersion: 1,
    id: makeId('diagram'),
    eyebrow: sourceLabel,
    title: pipeline.name || 'Imported pipeline',
    lede: pipeline.lede,
    accountTeam: emptyAccountTeam(),
    feedbackLoopCaption: '',
    feedbackLoops: [],
    tags: [],
    people: [],
    stages,
    options: {
      showPeople: false,
      showCitations: false,
      showFeedbackLoop: false,
      stagesPerRow: null,
      enabledPillars: {
        'feature-management': true,
        'agent-management': true,
        'release-autopilot': true,
      },
    },
  };
}

/**
 * Add imported stages after the ones already on the diagram.
 * Title, lede, and options stay. A gate in front of the new
 * stages hangs off the last stage already there.
 */
export function appendImportedStages(diagram: Diagram, pipeline: ImportedPipeline): Diagram {
  const hasPredecessor = diagram.stages.length > 0;
  const { stages, leadingGate } = buildStages(pipeline, hasPredecessor);
  const existing = diagram.stages.map((stage) => ({ ...stage }));
  if (leadingGate && existing.length > 0) {
    const last = existing.length - 1;
    if (!existing[last].gateAfter) {
      existing[last] = { ...existing[last], gateAfter: leadingGate };
    } else if (stages[0]) {
      const note = `Approval first: ${leadingGate.label}.`;
      stages[0] = {
        ...stages[0],
        description: stages[0].description ? `${note} ${stages[0].description}` : note,
      };
    }
  }
  return { ...diagram, stages: [...existing, ...stages] };
}

function buildStages(
  pipeline: ImportedPipeline,
  hasPredecessor: boolean
): { stages: Stage[]; leadingGate: StageGate | null } {
  const stages: Stage[] = pipeline.stages.map((source) => ({
    id: makeId('stage'),
    title: oneLine(source.title) || 'Stage',
    description: oneLine(source.description),
    owner: '',
    beneficiary: '',
    capabilities: [],
    tasks: source.tasks.map((task) => ({
      id: makeId('task'),
      title: oneLine(task.title) || 'Task',
      description: oneLine(task.description),
      owner: '',
      beneficiary: '',
      capabilities: [],
    })),
    toolIds: stageToolIds(
      [
        source.title,
        source.description,
        ...source.tasks.flatMap((task) => [task.title, task.description]),
      ],
      source.tasks.flatMap((task) => task.toolIds ?? []),
      pipeline.format
    ),
    gateAfter: null,
  }));

  let leadingGate: StageGate | null = null;
  pipeline.stages.forEach((source, index) => {
    if (!source.gateBefore) return;
    const gate: StageGate = {
      type: source.gateBefore.type,
      label: clip(source.gateBefore.label, GATE_LABEL_MAX),
      tagIds: [],
    };
    if (index === 0) {
      if (hasPredecessor) {
        leadingGate = gate;
      } else {
        const note = `Approval first: ${gate.label}.`;
        stages[0].description = stages[0].description ? `${note} ${stages[0].description}` : note;
      }
      return;
    }
    stages[index - 1].gateAfter = gate;
  });

  return { stages, leadingGate };
}
