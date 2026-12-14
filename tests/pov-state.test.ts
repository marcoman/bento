import { describe, expect, it } from 'vitest';
import { normalizePovSubState, POV_SUBSTATES } from '../src/data/povState';
import { applyPatchOps } from '../src/chat/patch';
import { parseAndSanitizeChatResponse } from '../src/chat/sanitize';
import type { Diagram, Stage } from '../src/types';

function baseDiagram(stages: Stage[]): Diagram {
  return {
    schemaVersion: 1,
    id: 'd-test',
    eyebrow: 'LaunchDarkly',
    title: 'Test',
    lede: '',
    feedbackLoopCaption: '',
    feedbackLoops: [],
    tags: [],
    stages,
    options: {
      showPeople: false,
      showCitations: true,
      showFeedbackLoop: true,
      stagesPerRow: null,
      enabledPillars: {
        'feature-management': true,
        'agent-management': true,
        'release-autopilot': true,
      },
    },
  };
}

function stage(title: string, extra: Partial<Stage> = {}): Stage {
  return {
    id: `stage-${title.toLowerCase().replace(/\W+/g, '-')}`,
    title,
    description: '',
    owner: '',
    beneficiary: '',
    tasks: [],
    capabilities: ['feature-management'],
    ...extra,
  };
}

describe('POV sub-state set', () => {
  it('has exactly the five agreed states', () => {
    expect(POV_SUBSTATES.map((s) => s.id)).toEqual([
      'planned',
      'in-progress',
      'completed',
      'incomplete',
      'deferred',
    ]);
  });

  it('normalizes labels and common variants', () => {
    expect(normalizePovSubState('In Progress')).toBe('in-progress');
    expect(normalizePovSubState('in_progress')).toBe('in-progress');
    expect(normalizePovSubState('Success')).toBe('completed');
    expect(normalizePovSubState('discussed')).toBe('planned');
    expect(normalizePovSubState('Failure')).toBeNull();
    expect(normalizePovSubState(undefined)).toBeNull();
  });
});

describe('patch ops and POV sub-state', () => {
  it('sets a sub-state on a POV capability', () => {
    const d = baseDiagram([stage('Build')]);
    const next = applyPatchOps(d, [
      {
        op: 'set_capability',
        stages: ['Build'],
        capability: 'feature-management',
        status: 'pov',
        povState: 'completed',
      },
    ]);
    expect(next.stages[0].capabilityStatus?.['feature-management']).toBe('pov');
    expect(next.stages[0].capabilityPovState?.['feature-management']).toBe('completed');
  });

  it('ignores a sub-state when the status is not POV', () => {
    const d = baseDiagram([stage('Build')]);
    const next = applyPatchOps(d, [
      {
        op: 'set_capability',
        stages: ['Build'],
        capability: 'feature-management',
        status: 'next',
        povState: 'completed',
      },
    ]);
    expect(next.stages[0].capabilityPovState).toBeUndefined();
  });

  it('clears the sub-state when a capability leaves POV', () => {
    const d = baseDiagram([
      stage('Build', {
        capabilityStatus: { 'feature-management': 'pov' },
        capabilityPovState: { 'feature-management': 'in-progress' },
      }),
    ]);
    const next = applyPatchOps(d, [
      {
        op: 'set_capability',
        stages: ['Build'],
        capability: 'feature-management',
        status: 'future',
      },
    ]);
    expect(next.stages[0].capabilityPovState).toBeUndefined();
  });

  it('lets a sub-state-only op update a POV capability', () => {
    const d = baseDiagram([
      stage('Build', {
        capabilityStatus: { 'feature-management': 'pov' },
        capabilityPovState: { 'feature-management': 'planned' },
      }),
    ]);
    const next = applyPatchOps(d, [
      {
        op: 'set_capability',
        stages: ['Build'],
        capability: 'feature-management',
        povState: 'deferred',
      },
    ]);
    expect(next.stages[0].capabilityPovState?.['feature-management']).toBe('deferred');
  });
});

describe('add_stage keeps statuses, POV progress, and tasks', () => {
  it('applies capabilityStatus, povState, and tasks from the op', () => {
    const d = baseDiagram([]);
    const next = applyPatchOps(d, [
      {
        op: 'add_stage',
        title: 'Build and verify',
        capabilities: ['feature-management'],
        capabilityStatus: { 'feature-management': 'pov', observability: 'next' },
        capabilityPovState: { 'feature-management': 'completed', observability: 'completed' },
        tasks: [{ title: 'Evaluate app flags', description: 'With .NET.' }],
      },
    ]);
    const s = next.stages[0];
    expect(s.capabilities).toEqual(expect.arrayContaining(['feature-management', 'observability']));
    expect(s.capabilityStatus).toEqual({ 'feature-management': 'pov', observability: 'next' });
    expect(s.capabilityPovState).toEqual({ 'feature-management': 'completed' });
    expect(s.tasks.map((t) => t.title)).toEqual(['Evaluate app flags']);
  });
});

describe('full-diagram sanitizer and POV sub-state', () => {
  const current = baseDiagram([]);

  it('keeps a sub-state only for POV capabilities', () => {
    const raw = JSON.stringify({
      reply: 'ok',
      diagram: {
        stages: [
          {
            title: 'Build',
            capabilities: ['feature-management', 'observability'],
            capabilityStatus: { 'feature-management': 'pov', observability: 'next' },
            capabilityPovState: { 'feature-management': 'completed', observability: 'completed' },
          },
        ],
      },
    });
    const { diagram } = parseAndSanitizeChatResponse(raw, current);
    expect(diagram.stages[0].capabilityPovState).toEqual({ 'feature-management': 'completed' });
  });
});
