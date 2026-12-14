import { CAPABILITY_MAP } from '../data/capabilities';
import { makeId } from '../data/library';
import { TOOL_BY_ID } from '../data/tools';
import { normalizePovSubState } from '../data/povState';
import {
  CapabilityId,
  CapabilityStatus,
  ContextKind,
  Diagram,
  PovSubState,
  Stage,
  Task,
} from '../types';

export function normalizeContextKind(raw: unknown): ContextKind | null {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'user' || val === 'users' || val === 'user-context' || val === 'user-contexts') {
    return 'user';
  }
  if (val === 'device' || val === 'devices' || val === 'device-context' || val === 'device-contexts') {
    return 'device';
  }
  return null;
}

export function normalizeContexts(raw: unknown): ContextKind[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const set = new Set<ContextKind>();
  for (const item of raw) {
    const kind = normalizeContextKind(item);
    if (kind) set.add(kind);
  }
  return set.size > 0 ? Array.from(set) : undefined;
}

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

/** { "feature-management": "pov", ... } -> typed map. Unknown capability ids are dropped. */
function parseStatusMap(raw: unknown): Partial<Record<CapabilityId, CapabilityStatus>> {
  const out: Partial<Record<CapabilityId, CapabilityStatus>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isCapabilityId(k) && typeof v === 'string') out[k] = normalizeStatus(v);
  }
  return out;
}

/** POV sub-state map. Kept only for capabilities whose status is 'pov'. */
function parsePovStateMap(
  raw: unknown,
  statusMap: Partial<Record<CapabilityId, CapabilityStatus>>
): Partial<Record<CapabilityId, PovSubState>> {
  const out: Partial<Record<CapabilityId, PovSubState>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const sub = normalizePovSubState(v);
    if (isCapabilityId(k) && sub && statusMap[k] === 'pov') out[k] = sub;
  }
  return out;
}

/** Tasks from an op. Accepts title or name, as the other ops do. */
function parseTasks(raw: unknown): Task[] {
  if (!Array.isArray(raw)) return [];
  const tasks: Task[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title =
      typeof obj.title === 'string'
        ? obj.title.trim()
        : typeof obj.name === 'string'
          ? obj.name.trim()
          : '';
    if (!title) continue;
    tasks.push({
      id: makeId('task'),
      title,
      description: typeof obj.description === 'string' ? obj.description.trim() : '',
      owner: typeof obj.owner === 'string' ? obj.owner.trim() : '',
      beneficiary: typeof obj.beneficiary === 'string' ? obj.beneficiary.trim() : '',
      capabilities: Array.isArray(obj.capabilities)
        ? Array.from(new Set(obj.capabilities.filter(isCapabilityId)))
        : [],
    });
  }
  return tasks;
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
      if (Array.isArray(opObj.contexts)) {
        stage.contexts = normalizeContexts(opObj.contexts);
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
      const povState = normalizePovSubState(opObj.povState);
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
        // POV sub-state only exists while the capability is POV.
        const effectiveStatus = stage.capabilityStatus?.[capId];
        if (effectiveStatus !== 'pov') {
          if (stage.capabilityPovState?.[capId] !== undefined) {
            const rest = { ...stage.capabilityPovState };
            delete rest[capId];
            stage.capabilityPovState = Object.keys(rest).length > 0 ? rest : undefined;
          }
        } else if (povState) {
          stage.capabilityPovState = {
            ...stage.capabilityPovState,
            [capId]: povState,
          };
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
      const statusMap = parseStatusMap(opObj.capabilityStatus);
      const capabilities = Array.from(
        new Set<CapabilityId>([
          ...(Array.isArray(opObj.capabilities)
            ? opObj.capabilities.filter(isCapabilityId)
            : []),
          ...(Object.keys(statusMap) as CapabilityId[]),
        ])
      );
      const povState = parsePovStateMap(opObj.capabilityPovState, statusMap);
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
        tasks: parseTasks(opObj.tasks),
        capabilities,
        capabilityStatus: Object.keys(statusMap).length > 0 ? statusMap : undefined,
        capabilityPovState: Object.keys(povState).length > 0 ? povState : undefined,
        toolIds: toolIds && toolIds.length > 0 ? toolIds : undefined,
        contexts: normalizeContexts(opObj.contexts),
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
