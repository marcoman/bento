import { CAPABILITY_MAP } from '../data/capabilities';
import { makeId } from '../data/library';
import { TOOL_BY_ID } from '../data/tools';
import {
  CapabilityId,
  CapabilityStatus,
  Diagram,
  AccountTeam,
  FeedbackLoop,
  Person,
  Stage,
  StageGate,
  Tag,
  Task,
  emptyAccountTeam,
} from '../types';
import { cleanCapabilityPov } from '../data/capabilityStatus';
import { applyPatchOps, normalizeContexts, normalizeStatus } from './patch';

const VALID_STATUSES = new Set<string>([
  'current',
  'pov',
  'next',
  'future',
  'out-of-scope',
  'aspirational',
  'nice-to-have',
  'later',
]);

export interface ChatResponsePayload {
  reply: string;
  diagram: Diagram;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if a local model included them
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      return JSON.parse(fenced[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Model response did not contain valid JSON.');
  }
}

function isValidCapability(id: unknown): id is CapabilityId {
  return typeof id === 'string' && id in CAPABILITY_MAP;
}

function sanitizeNamedList<T extends { id: string; label: string }>(
  rawItems: unknown,
  fallback: T[],
  idPrefix: string
): T[] {
  if (!Array.isArray(rawItems)) return fallback;
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawLabel =
      typeof obj.label === 'string'
        ? obj.label
        : typeof obj.name === 'string'
          ? obj.name
          : '';
    const label = rawLabel.trim();
    if (!label) continue;
    const id =
      typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : makeId(idPrefix);
    if (seen.has(id)) continue;
    seen.add(id);
    result.push({ id, label } as T);
  }
  return result;
}

function sanitizeTags(rawTags: unknown, fallback: Tag[]): Tag[] {
  return sanitizeNamedList(rawTags, fallback, 'tag');
}

function sanitizeAccountTeam(raw: unknown, fallback: AccountTeam): AccountTeam {
  if (!raw || typeof raw !== 'object') return fallback;
  const record = raw as { ae?: unknown; se?: unknown; csm?: unknown };
  const read = (field: unknown, current: string): string =>
    typeof field === 'string' ? field.trim() : current;
  return {
    ae: read(record.ae, fallback.ae),
    se: read(record.se, fallback.se),
    csm: read(record.csm, fallback.csm),
  };
}

function sanitizeTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawTitle =
    typeof obj.title === 'string'
      ? obj.title
      : typeof obj.name === 'string'
        ? obj.name
        : '';
  const title = rawTitle.trim();
  if (!title) return null;
  const capabilities = Array.isArray(obj.capabilities)
    ? obj.capabilities.filter(isValidCapability)
    : [];
  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : makeId('task'),
    title,
    description: typeof obj.description === 'string' ? obj.description.trim() : '',
    owner: typeof obj.owner === 'string' ? obj.owner.trim() : '',
    beneficiary: typeof obj.beneficiary === 'string' ? obj.beneficiary.trim() : '',
    capabilities,
  };
}

function sanitizeGate(raw: unknown, validTagIds: Set<string>): StageGate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type === 'automated' || obj.type === 'manual' ? obj.type : null;
  if (!type) return null;
  const tagIds = Array.isArray(obj.tagIds)
    ? obj.tagIds.filter((id): id is string => typeof id === 'string' && validTagIds.has(id))
    : [];
  return {
    type,
    label: typeof obj.label === 'string' ? obj.label.trim() : '',
    tagIds,
  };
}

function sanitizeStage(raw: unknown, validTagIds: Set<string>): Stage | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawTitle =
    typeof obj.title === 'string'
      ? obj.title
      : typeof obj.name === 'string'
        ? obj.name
        : '';
  const title = rawTitle.trim();
  if (!title) return null;

  const capSet = new Set<CapabilityId>(
    Array.isArray(obj.capabilities) ? obj.capabilities.filter(isValidCapability) : []
  );

  // If a smaller model accidentally puts capability IDs in capabilityCitations as an array, recover them
  if (Array.isArray(obj.capabilityCitations)) {
    for (const item of obj.capabilityCitations) {
      if (isValidCapability(item)) capSet.add(item);
    }
  }

  const capabilityStatus: Partial<Record<CapabilityId, CapabilityStatus>> = {};
  if (typeof obj.capabilityStatus === 'string' && VALID_STATUSES.has(obj.capabilityStatus)) {
    const norm = normalizeStatus(obj.capabilityStatus);
    for (const capId of capSet) {
      capabilityStatus[capId] = norm;
    }
  } else if (obj.capabilityStatus && typeof obj.capabilityStatus === 'object') {
    for (const [k, v] of Object.entries(obj.capabilityStatus as Record<string, unknown>)) {
      if (isValidCapability(k) && typeof v === 'string' && VALID_STATUSES.has(v)) {
        capSet.add(k);
        capabilityStatus[k] = normalizeStatus(v);
      }
    }
  }

  const capabilityCitations: Partial<Record<CapabilityId, string[]>> = {};
  if (
    obj.capabilityCitations &&
    typeof obj.capabilityCitations === 'object' &&
    !Array.isArray(obj.capabilityCitations)
  ) {
    for (const [k, v] of Object.entries(obj.capabilityCitations as Record<string, unknown>)) {
      if (isValidCapability(k) && Array.isArray(v)) {
        const cleaned = v.filter(
          (id): id is string => typeof id === 'string' && validTagIds.has(id)
        );
        if (cleaned.length > 0) {
          capSet.add(k);
          capabilityCitations[k] = cleaned;
        }
      }
    }
  }

  const capabilities = Array.from(capSet);

  const toolIds = Array.isArray(obj.toolIds)
    ? Array.from(
        new Set(
          obj.toolIds.filter(
            (id): id is string => typeof id === 'string' && TOOL_BY_ID.has(id)
          )
        )
      )
    : undefined;

  const tasks = Array.isArray(obj.tasks)
    ? obj.tasks.map(sanitizeTask).filter((t): t is Task => Boolean(t))
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : makeId('stage'),
    title,
    description: typeof obj.description === 'string' ? obj.description.trim() : '',
    owner: typeof obj.owner === 'string' ? obj.owner.trim() : '',
    beneficiary: typeof obj.beneficiary === 'string' ? obj.beneficiary.trim() : '',
    tasks,
    capabilities,
    capabilityStatus: Object.keys(capabilityStatus).length > 0 ? capabilityStatus : undefined,
    capabilityPov: cleanCapabilityPov(obj.capabilityPov),
    capabilityCitations:
      Object.keys(capabilityCitations).length > 0 ? capabilityCitations : undefined,
    toolIds: toolIds && toolIds.length > 0 ? toolIds : undefined,
    contexts: normalizeContexts(obj.contexts),
    gateAfter: sanitizeGate(obj.gateAfter, validTagIds),
  };
}

export function parseAndSanitizeChatResponse(
  rawText: string,
  currentDiagram: Diagram
): ChatResponsePayload {
  const parsed = extractJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Model returned an unexpected response format.');
  }
  const obj = parsed as Record<string, unknown>;

  // Fast patch mode: { reply, ops: [...] }
  if (Array.isArray(obj.ops)) {
    const diagram = applyPatchOps(currentDiagram, obj.ops);
    const reply =
      typeof obj.reply === 'string' && obj.reply.trim()
        ? obj.reply.trim()
        : `Applied ${obj.ops.length} update${obj.ops.length === 1 ? '' : 's'}.`;
    return { reply, diagram };
  }

  const rawDiagram = (obj.diagram ?? obj) as Record<string, unknown>;

  if (!Array.isArray(rawDiagram.stages)) {
    throw new Error('Model response did not include a stages array.');
  }

  const tags = sanitizeTags(rawDiagram.tags, currentDiagram.tags);
  const people = sanitizeNamedList<Person>(
    rawDiagram.people,
    currentDiagram.people,
    'person'
  );
  const validTagIds = new Set(tags.map((t) => t.id));

  const stages = rawDiagram.stages
    .map((s) => sanitizeStage(s, validTagIds))
    .filter((s): s is Stage => Boolean(s));

  if (rawDiagram.stages.length > 0 && stages.length === 0) {
    throw new Error(
      'Model returned stages, but none had a valid title/name. Try again or switch models.'
    );
  }

  const validStageIds = new Set(stages.map((s) => s.id));
  const feedbackLoops: FeedbackLoop[] = Array.isArray(rawDiagram.feedbackLoops)
    ? rawDiagram.feedbackLoops
        .map((l) => {
          if (!l || typeof l !== 'object') return null;
          const lo = l as Record<string, unknown>;
          if (
            typeof lo.fromStageId !== 'string' ||
            typeof lo.toStageId !== 'string' ||
            !validStageIds.has(lo.fromStageId) ||
            !validStageIds.has(lo.toStageId)
          ) {
            return null;
          }
          return {
            id:
              typeof lo.id === 'string' && lo.id.trim()
                ? lo.id.trim()
                : makeId('loop'),
            fromStageId: lo.fromStageId,
            toStageId: lo.toStageId,
            label: typeof lo.label === 'string' ? lo.label.trim() : '',
          };
        })
        .filter((l): l is FeedbackLoop => Boolean(l))
    : currentDiagram.feedbackLoops.filter(
        (l) => validStageIds.has(l.fromStageId) && validStageIds.has(l.toStageId)
      );

  const diagram: Diagram = {
    schemaVersion: 1,
    id: currentDiagram.id,
    eyebrow:
      typeof rawDiagram.eyebrow === 'string'
        ? rawDiagram.eyebrow
        : currentDiagram.eyebrow,
    logoFile: currentDiagram.logoFile,
    title:
      typeof rawDiagram.title === 'string' && rawDiagram.title.trim()
        ? rawDiagram.title.trim()
        : currentDiagram.title,
    lede:
      typeof rawDiagram.lede === 'string' ? rawDiagram.lede : currentDiagram.lede,
    accountTeam: sanitizeAccountTeam(
      rawDiagram.accountTeam,
      currentDiagram.accountTeam ?? emptyAccountTeam()
    ),
    feedbackLoopCaption:
      typeof rawDiagram.feedbackLoopCaption === 'string'
        ? rawDiagram.feedbackLoopCaption
        : currentDiagram.feedbackLoopCaption,
    feedbackLoops,
    tags,
    people,
    stages,
    options: currentDiagram.options,
  };

  const reply =
    typeof obj.reply === 'string' && obj.reply.trim()
      ? obj.reply.trim()
      : `Updated diagram with ${stages.length} stage${stages.length === 1 ? '' : 's'}.`;

  return { reply, diagram };
}
