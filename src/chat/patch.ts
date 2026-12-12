import { normalizePovProgress } from '../data/capabilityStatus';
import { CAPABILITY_MAP } from '../data/capabilities';
import { makeId } from '../data/library';
import { TOOL_BY_ID } from '../data/tools';
import { CapabilityId, CapabilityStatus, Diagram, Stage } from '../types';

export function normalizeStatus(raw: unknown): CapabilityStatus {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'current' || val === 'pov' || val === 'next' || val === 'future' || val === 'out-of-scope') {
    return val;
  }
  if (val === 'proof of value' || val === 'poc') return 'pov';
  if (val === 'aspirational') return 'next';
  if (val === 'nice-to-have' || val === 'later') return 'future';
  return 'current';
}

function isCapabilityId(val: unknown): val is CapabilityId {
  return typeof val === 'string' && val in CAPABILITY_MAP;
}

function findStageIndex(stages: Stage[], ref: unknown): number {
  if (typeof ref !== 'string') return -1;
  const needle = ref.trim().toLowerCase();
  if (!needle) return -1;
  const byId = stages.findIndex((s) => s.id.toLowerCase() === needle);
  if (byId >= 0) return byId;
  const byExactTitle = stages.findIndex((s) => s.title.toLowerCase() === needle);
  if (byExactTitle >= 0) return byExactTitle;
  return stages.findIndex((s) => s.title.toLowerCase().includes(needle));
}

function resolveStageIndices(stages: Stage[], refs: unknown): number[] {
  if (refs === 'all' || refs === '*') {
    return stages.map((_, i) => i);
  }
  if (typeof refs === 'string') {
    const idx = findStageIndex(stages, refs);
    return idx >= 0 ? [idx] : [];
  }
  if (!Array.isArray(refs)) return [];
  const indices: number[] = [];
  for (const r of refs) {
    const idx = findStageIndex(stages, r);
    if (idx >= 0 && !indices.includes(idx)) indices.push(idx);
  }
  return indices;
}

function ensureTagIds(diagram: Diagram, labels: unknown): string[] {
  if (!Array.isArray(labels)) return [];
  const result: string[] = [];
  for (const raw of labels) {
    if (typeof raw !== 'string') continue;
    const label = raw.trim();
    if (!label) continue;
    const existing = diagram.tags.find(
      (t) =>
        t.id.toLowerCase() === label.toLowerCase() ||
        t.label.toLowerCase() === label.toLowerCase()
    );
    if (existing) {
      result.push(existing.id);
    } else {
      const id = makeId('tag');
      diagram.tags.push({ id, label });
      result.push(id);
    }
  }
  return result;
}

/**
 * Apply lightweight patch operations emitted by the LLM for fast follow-up edits.
 * Returns a cloned, updated Diagram.
 */
export function applyPatchOps(current: Diagram, rawOps: unknown[]): Diagram {
  const next: Diagram = JSON.parse(JSON.stringify(current));

  for (const item of rawOps) {
    if (!item || typeof item !== 'object') continue;
    const opObj = item as Record<string, unknown>;
    const op = typeof opObj.op === 'string' ? opObj.op : '';

    if (op === 'clear_canvas') {
      next.stages = [];
      next.feedbackLoops = [];
      continue;
    }

    if (op === 'set_header') {
      if (typeof opObj.eyebrow === 'string') next.eyebrow = opObj.eyebrow.trim();
      if (typeof opObj.title === 'string' && opObj.title.trim()) {
        next.title = opObj.title.trim();
      }
      if (typeof opObj.lede === 'string') next.lede = opObj.lede.trim();
      continue;
    }

    if (op === 'rename_stage') {
      const idx = findStageIndex(next.stages, opObj.stage);
      const newTitle =
        typeof opObj.title === 'string'
          ? opObj.title.trim()
          : typeof opObj.name === 'string'
            ? opObj.name.trim()
            : '';
      if (idx >= 0 && newTitle) {
        next.stages[idx].title = newTitle;
      }
      continue;
    }

    if (op === 'update_stage') {
      const idx = findStageIndex(next.stages, opObj.stage);
      if (idx < 0) continue;
      const stage = next.stages[idx];
      if (typeof opObj.title === 'string' && opObj.title.trim()) {
        stage.title = opObj.title.trim();
      }
      if (typeof opObj.description === 'string') {
        stage.description = opObj.description.trim();
      }
      if (typeof opObj.owner === 'string') {
        stage.owner = opObj.owner.trim();
        if (stage.owner) next.options.showPeople = true;
      }
      if (typeof opObj.beneficiary === 'string') {
        stage.beneficiary = opObj.beneficiary.trim();
        if (stage.beneficiary) next.options.showPeople = true;
      }
      if (Array.isArray(opObj.toolIds)) {
        const cleaned = Array.from(
          new Set(
            opObj.toolIds.filter(
              (id): id is string => typeof id === 'string' && TOOL_BY_ID.has(id)
            )
          )
        );
        stage.toolIds = cleaned.length > 0 ? cleaned : undefined;
      }
      continue;
    }

    if (op === 'set_owner') {
      const indices = resolveStageIndices(
        next.stages,
        opObj.stages ?? opObj.stage
      );
      const owner = typeof opObj.owner === 'string' ? opObj.owner.trim() : undefined;
      const beneficiary =
        typeof opObj.beneficiary === 'string' ? opObj.beneficiary.trim() : undefined;
      for (const idx of indices) {
        if (owner !== undefined) next.stages[idx].owner = owner;
        if (beneficiary !== undefined) next.stages[idx].beneficiary = beneficiary;
      }
      if (indices.length > 0 && (owner || beneficiary)) {
        next.options.showPeople = true;
      }
      continue;
    }

    if (op === 'set_capability') {
      const capId = opObj.capability;
      if (!isCapabilityId(capId)) continue;
      const indices = resolveStageIndices(
        next.stages,
        opObj.stages ?? opObj.stage
      );
      const status = opObj.status ? normalizeStatus(opObj.status) : undefined;
      const tagIds = ensureTagIds(next, opObj.tags);

      for (const idx of indices) {
        const stage = next.stages[idx];
        if (!stage.capabilities.includes(capId)) {
          stage.capabilities.push(capId);
        }
        if (status) {
          stage.capabilityStatus = {
            ...stage.capabilityStatus,
            [capId]: status,
          };
        }
        const progress = normalizePovProgress(opObj.progress);
        if (progress) {
          stage.capabilityPov = { ...stage.capabilityPov, [capId]: progress };
          if (!status) {
            stage.capabilityStatus = {
              ...stage.capabilityStatus,
              [capId]: 'pov',
            };
          }
        } else if (status === 'pov' && !stage.capabilityPov?.[capId]) {
          stage.capabilityPov = { ...stage.capabilityPov, [capId]: 'not-started' };
        }
        if (tagIds.length > 0) {
          const existing = stage.capabilityCitations?.[capId] ?? [];
          stage.capabilityCitations = {
            ...stage.capabilityCitations,
            [capId]: Array.from(new Set([...existing, ...tagIds])),
          };
        }
      }
      continue;
    }

    if (op === 'remove_capability') {
      const capId = opObj.capability;
      if (!isCapabilityId(capId)) continue;
      const indices = resolveStageIndices(
        next.stages,
        opObj.stages ?? opObj.stage
      );
      for (const idx of indices) {
        next.stages[idx].capabilities = next.stages[idx].capabilities.filter(
          (c) => c !== capId
        );
      }
      continue;
    }

    if (op === 'add_stage') {
      const title =
        typeof opObj.title === 'string'
          ? opObj.title.trim()
          : typeof opObj.name === 'string'
            ? opObj.name.trim()
            : '';
      if (!title) continue;
      const capabilities = Array.isArray(opObj.capabilities)
        ? Array.from(new Set(opObj.capabilities.filter(isCapabilityId)))
        : [];
      const toolIds = Array.isArray(opObj.toolIds)
        ? Array.from(
            new Set(
              opObj.toolIds.filter(
                (id): id is string => typeof id === 'string' && TOOL_BY_ID.has(id)
              )
            )
          )
        : undefined;
      const newStage: Stage = {
        id: makeId('stage'),
        title,
        description:
          typeof opObj.description === 'string' ? opObj.description.trim() : '',
        owner: typeof opObj.owner === 'string' ? opObj.owner.trim() : '',
        beneficiary:
          typeof opObj.beneficiary === 'string' ? opObj.beneficiary.trim() : '',
        tasks: [],
        capabilities,
        toolIds: toolIds && toolIds.length > 0 ? toolIds : undefined,
      };
      if (newStage.owner || newStage.beneficiary) {
        next.options.showPeople = true;
      }
      const afterIdx = findStageIndex(next.stages, opObj.afterStage);
      if (afterIdx >= 0) {
        next.stages.splice(afterIdx + 1, 0, newStage);
      } else {
        next.stages.push(newStage);
      }
      continue;
    }

    if (op === 'remove_stage') {
      const idx = findStageIndex(next.stages, opObj.stage);
      if (idx >= 0) {
        const removedId = next.stages[idx].id;
        next.stages.splice(idx, 1);
        next.feedbackLoops = next.feedbackLoops.filter(
          (l) => l.fromStageId !== removedId && l.toStageId !== removedId
        );
      }
      continue;
    }

    if (op === 'add_task') {
      const idx = findStageIndex(next.stages, opObj.stage);
      const title =
        typeof opObj.title === 'string'
          ? opObj.title.trim()
          : typeof opObj.name === 'string'
            ? opObj.name.trim()
            : '';
      if (idx < 0 || !title) continue;
      next.stages[idx].tasks.push({
        id: makeId('task'),
        title,
        description:
          typeof opObj.description === 'string' ? opObj.description.trim() : '',
        owner: typeof opObj.owner === 'string' ? opObj.owner.trim() : '',
        beneficiary:
          typeof opObj.beneficiary === 'string' ? opObj.beneficiary.trim() : '',
        capabilities: [],
      });
      continue;
    }
  }

  return next;
}
