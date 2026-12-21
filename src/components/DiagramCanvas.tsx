import React, { useEffect } from 'react';
import { CAPABILITIES, CAPABILITY_MAP, isCapabilityEnabled } from '../data/capabilities';
import { povProgressLabel, povProgressTone, resolvePovProgress } from '../data/capabilityStatus';
import { orderToolIds, TOOL_BY_ID, toolIconPath } from '../data/tools';
import { CapabilityId, CapabilityStatus, Diagram, Stage, visibleAccountTeam } from '../types';

interface DiagramCanvasProps {
  diagram: Diagram;
  selectedStageId: string | null;
  onSelectStage: (stageId: string) => void;
  svgRef?: React.RefObject<SVGSVGElement>;
  /** Session copy of the company logo. The diagram only stores the file name. */
  logoUrl?: string | null;
  /** Percent of fit-to-width (100 = current default). */
  zoomPercent?: number;
  /** Intrinsic SVG layout size (viewBox units) for Fit to Screen. */
  onLayoutSize?: (size: { width: number; height: number }) => void;
}

const STAGE_WIDTH = 268;
const STAGE_TITLE_CHARS = 16;
const STAGE_TITLE_LINES = 3;
const STAGE_TITLE_STEP = 26;
const TASK_TITLE_CHARS = 30;
const TASK_TITLE_LINES = 2;
const TASK_TITLE_STEP = 16;
const STAGE_GAP = 44;
const STAGE_GAP_WITH_GATE = 152;
const LEFT_MARGIN = 42;
const RIGHT_MARGIN = 42;
const LEGEND_Y = 34;
const STAGES_TOP = 64;
const ROW_GAP = 64;
const TOOLS_PER_ROW = 7;
const TOOL_ROW_H = 32;
const TOOL_PLATE = 26;

function wrapText(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  const push = (word: string): void => {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        const chunk = word.slice(i, i + maxChars);
        if (i + maxChars < word.length) lines.push(chunk);
        else current = chunk;
      }
      return;
    }
    if (!current) {
      current = word;
      return;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
      return;
    }
    lines.push(current);
    current = word;
  };
  for (const word of words) push(word);
  if (current) lines.push(current);
  return lines;
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const lines = wrapText(text, maxChars);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  const room = Math.max(1, maxChars - 1);
  kept[maxLines - 1] = `${last.slice(0, room).trimEnd()}…`;
  return kept;
}

function getPeopleLines(owner: string, beneficiary: string, maxChars: number): string[] {
  const lines: string[] = [];
  if (owner.trim()) {
    lines.push(...wrapText(`Owner: ${owner.trim()}`, maxChars));
  }
  if (beneficiary.trim()) {
    lines.push(...wrapText(`For: ${beneficiary.trim()}`, maxChars));
  }
  return lines;
}

function getStageActiveCapabilities(stage: Stage, diagram: Diagram): CapabilityId[] {
  const seen = new Set<CapabilityId>();
  const result: CapabilityId[] = [];
  for (const capId of stage.capabilities) {
    if (!seen.has(capId) && isCapabilityEnabled(capId, diagram.options.enabledPillars)) {
      seen.add(capId);
      result.push(capId);
    }
  }
  return result;
}

interface PillItem {
  label: string;
  kind:
    | 'tag'
    | 'pov-done'
    | 'pov-neutral'
    | 'pov-flight'
    | 'next'
    | 'future'
    | 'out-of-scope';
}

interface LaidOutPill {
  label: string;
  kind: PillItem['kind'];
  lines: string[];
  width: number;
  height: number;
}

const PILL_CHAR_W = 6.4;
const PILL_PAD_X = 14;
const PILL_LINE_H = 12;
const PILL_PAD_Y = 4;
const PILL_ROW_GAP = 5;
const PILL_SINGLE_H = 17;

function pillPaint(kind: PillItem['kind']): { rect: string; text: string } {
  switch (kind) {
    case 'pov-done':
      return { rect: 's-status-pov', text: 's-status-pov-text' };
    case 'pov-neutral':
      return { rect: 's-status-neutral', text: 's-status-neutral-text' };
    case 'pov-flight':
      return { rect: 's-status-flight', text: 's-status-flight-text' };
    case 'next':
      return { rect: 's-status-next', text: 's-status-next-text' };
    case 'future':
      return { rect: 's-status-future', text: 's-status-future-text' };
    case 'out-of-scope':
      return { rect: 's-status-out', text: 's-status-out-text' };
    default:
      return { rect: 's-tag-pill', text: 's-tag-text' };
  }
}

/** Wrap long labels so a pill never exceeds the stage content width. */
export function layoutPill(item: PillItem, maxWidthPx: number): LaidOutPill {
  const singleW = Math.max(36, item.label.length * PILL_CHAR_W + PILL_PAD_X);
  if (singleW <= maxWidthPx) {
    return {
      label: item.label,
      kind: item.kind,
      lines: [item.label],
      width: singleW,
      height: PILL_SINGLE_H,
    };
  }
  const maxChars = Math.max(8, Math.floor((maxWidthPx - PILL_PAD_X) / PILL_CHAR_W));
  const lines = wrapText(item.label, maxChars);
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const width = Math.min(
    maxWidthPx,
    Math.max(36, longest * PILL_CHAR_W + PILL_PAD_X)
  );
  const height = PILL_PAD_Y * 2 + lines.length * PILL_LINE_H;
  return { label: item.label, kind: item.kind, lines, width, height };
}

interface CapabilityRowLayout {
  capId: CapabilityId;
  status: CapabilityStatus;
  pillRows: LaidOutPill[][];
  rowHeight: number;
}

interface StageLayout {
  stage: Stage;
  globalIdx: number;
  rowIdx: number;
  colIdx: number;
  x: number;
  y: number;
  titleLines: string[];
  descLines: string[];
  peopleLines: string[];
  activeCaps: CapabilityRowLayout[];
  topSectionHeight: number;
  tasksHeight: number;
  capsHeight: number;
  toolRows: string[][];
  toolsHeight: number;
  cardHeight: number;
  maxToolsHeight: number;
  maxTopAndTasks: number;
  gapAfter: number;
  isLastInRow: boolean;
  isLastOverall: boolean;
}

interface RowInfo {
  rowIdx: number;
  y: number;
  cardHeight: number;
  maxTopAndTasks: number;
  width: number;
  stages: StageLayout[];
}

export function packPillRows(
  items: PillItem[],
  maxWidthPx: number
): LaidOutPill[][] {
  if (items.length === 0) return [];
  const rows: LaidOutPill[][] = [];
  let current: LaidOutPill[] = [];
  let currentWidth = 0;
  for (const item of items) {
    const pill = layoutPill(item, maxWidthPx);
    if (current.length > 0 && currentWidth + 6 + pill.width > maxWidthPx) {
      rows.push(current);
      current = [pill];
      currentWidth = pill.width;
    } else {
      current.push(pill);
      currentWidth += (current.length > 1 ? 6 : 0) + pill.width;
    }
  }
  if (current.length > 0) rows.push(current);
  return rows;
}

function pillRowsBlockHeight(pillRows: LaidOutPill[][]): number {
  if (pillRows.length === 0) return 0;
  return pillRows.reduce((sum, row, idx) => {
    const rowH = Math.max(...row.map((p) => p.height), PILL_SINGLE_H);
    return sum + rowH + (idx > 0 ? PILL_ROW_GAP : 0);
  }, 0);
}

const LOOP_COLORS = ['#405BFF', '#0EA5C6', '#7C5CFF', '#D97706'];

interface PlacedLoop {
  loop: Diagram['feedbackLoops'][number];
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  lane: number;
  colorIndex: number;
}

function layoutFeedbackLoops(
  diagram: Diagram,
  stageById: Map<string, StageLayout>
): { placedLoops: PlacedLoop[]; laneCount: number } {
  if (!diagram.options.showFeedbackLoop) {
    return { placedLoops: [], laneCount: 0 };
  }

  const valid = diagram.feedbackLoops.filter(
    (l) => stageById.has(l.fromStageId) && stageById.has(l.toStageId)
  );
  if (valid.length === 0) {
    return { placedLoops: [], laneCount: 0 };
  }

  // Count how many endpoints attach to each stage so we can spread vertical stems
  const stageAttachments = new Map<string, { loopId: string; role: 'from' | 'to'; otherX: number }[]>();
  for (const loop of valid) {
    const fromL = stageById.get(loop.fromStageId)!;
    const toL = stageById.get(loop.toStageId)!;
    const fromList = stageAttachments.get(loop.fromStageId) ?? [];
    fromList.push({ loopId: loop.id, role: 'from', otherX: toL.x });
    stageAttachments.set(loop.fromStageId, fromList);

    const toList = stageAttachments.get(loop.toStageId) ?? [];
    toList.push({ loopId: loop.id, role: 'to', otherX: fromL.x });
    stageAttachments.set(loop.toStageId, toList);
  }

  // Sort attachments on each stage left-to-right by their partner's X to minimize crossings
  for (const list of stageAttachments.values()) {
    list.sort((a, b) => a.otherX - b.otherX);
  }

  const getAnchorX = (stageId: string, loopId: string, role: 'from' | 'to'): number => {
    const layout = stageById.get(stageId)!;
    const center = layout.x + STAGE_WIDTH / 2;
    const list = stageAttachments.get(stageId) ?? [];
    if (list.length <= 1) return center;
    const idx = list.findIndex((item) => item.loopId === loopId && item.role === role);
    const spacing = Math.min(32, 120 / list.length);
    const offset = (idx - (list.length - 1) / 2) * spacing;
    return center + offset;
  };

  // Preserve stable color assignment by original array order
  const colorById = new Map<string, number>();
  valid.forEach((l, i) => colorById.set(l.id, i % LOOP_COLORS.length));

  // Build intervals and sort shortest span first for clean inner/outer nesting
  const withIntervals = valid.map((loop) => {
    const fromL = stageById.get(loop.fromStageId)!;
    const toL = stageById.get(loop.toStageId)!;
    const fromX = getAnchorX(loop.fromStageId, loop.id, 'from');
    const toX = getAnchorX(loop.toStageId, loop.id, 'to');
    const minX = Math.min(fromX, toX);
    const maxX = Math.max(fromX, toX);
    return {
      loop,
      fromX,
      fromY: fromL.y + fromL.cardHeight,
      toX,
      toY: toL.y + toL.cardHeight,
      minX,
      maxX,
      span: maxX - minX,
    };
  });

  withIntervals.sort((a, b) => a.span - b.span || a.minX - b.minX);

  const placed: (PlacedLoop & { minX: number; maxX: number })[] = [];
  let maxLane = -1;

  for (const item of withIntervals) {
    let lane = 0;
    for (const prev of placed) {
      const overlaps = !(item.maxX < prev.minX - 16 || item.minX > prev.maxX + 16);
      if (overlaps && prev.lane >= lane) {
        lane = prev.lane + 1;
      }
    }
    if (lane > maxLane) maxLane = lane;
    placed.push({
      loop: item.loop,
      fromX: item.fromX,
      fromY: item.fromY,
      toX: item.toX,
      toY: item.toY,
      lane,
      colorIndex: colorById.get(item.loop.id) ?? 0,
      minX: item.minX,
      maxX: item.maxX,
    });
  }

  return { placedLoops: placed, laneCount: maxLane + 1 };
}

function computeLayouts(diagram: Diagram): {
  rows: RowInfo[];
  stageById: Map<string, StageLayout>;
  placedLoops: PlacedLoop[];
  canvasWidth: number;
  canvasHeight: number;
  bottomOfStagesY: number;
} {
  const showPeople = diagram.options.showPeople;
  const showCitations = diagram.options.showCitations;
  const perRow = diagram.options.stagesPerRow;
  const tagMap = new Map(diagram.tags.map((t) => [t.id, t.label]));

  // Split stages into rows
  const stageChunks: Stage[][] = [];
  if (diagram.stages.length === 0) {
    // empty
  } else if (!perRow || perRow <= 0) {
    stageChunks.push(diagram.stages);
  } else {
    for (let i = 0; i < diagram.stages.length; i += perRow) {
      stageChunks.push(diagram.stages.slice(i, i + perRow));
    }
  }

  const rows: RowInfo[] = [];
  const stageById = new Map<string, StageLayout>();
  let rowY = STAGES_TOP;
  let globalIdx = 0;
  let maxRowWidth = 960;

  stageChunks.forEach((chunk, rowIdx) => {
    const measured = chunk.map((stage, colIdx) => {
      const idx = globalIdx++;
      const titleLines = wrapLines(stage.title || 'Untitled', STAGE_TITLE_CHARS, STAGE_TITLE_LINES);
      const descLines = wrapText(stage.description, 32);
      const peopleLines = showPeople
        ? getPeopleLines(stage.owner, stage.beneficiary, 34)
        : [];
      const activeCapIds = getStageActiveCapabilities(stage, diagram);

      let topSectionHeight =
        56 + Math.max(0, titleLines.length - 1) * STAGE_TITLE_STEP + descLines.length * 18;
      if (peopleLines.length > 0) {
        topSectionHeight += 8 + peopleLines.length * 16;
      }

      let tasksHeight = 0;
      if (stage.tasks.length > 0) {
        tasksHeight += 24;
        for (const task of stage.tasks) {
          const tTitle = wrapLines(task.title || 'Task', TASK_TITLE_CHARS, TASK_TITLE_LINES);
          const tDesc = task.description ? wrapText(task.description, 30) : [];
          const tPeople = showPeople
            ? getPeopleLines(task.owner, task.beneficiary, 30)
            : [];
          tasksHeight +=
            22 +
            Math.max(0, tTitle.length - 1) * TASK_TITLE_STEP +
            tDesc.length * 15 +
            tPeople.length * 15 +
            8;
        }
      }

      const activeCaps: CapabilityRowLayout[] = activeCapIds.map((capId) => {
        const rawStatus = stage.capabilityStatus?.[capId] as string | undefined;
        const status: CapabilityStatus =
          rawStatus === 'pov'
            ? 'pov'
            : rawStatus === 'aspirational' || rawStatus === 'next'
              ? 'next'
              : rawStatus === 'future'
                ? 'future'
                : rawStatus === 'out-of-scope'
                  ? 'out-of-scope'
                  : 'current';
        const tagIds = showCitations ? stage.capabilityCitations?.[capId] ?? [] : [];
        const tagLabels = tagIds
          .map((tid) => tagMap.get(tid))
          .filter((l): l is string => Boolean(l));

        const pills: PillItem[] = [];
        if (status === 'pov') {
          const progress = resolvePovProgress(stage.capabilityPov?.[capId]);
          const tone = povProgressTone(progress);
          pills.push({
            label: povProgressLabel(progress),
            kind: tone === 'done' ? 'pov-done' : tone === 'neutral' ? 'pov-neutral' : 'pov-flight',
          });
        } else if (status === 'next') {
          pills.push({ label: 'NEXT', kind: 'next' });
        } else if (status === 'future') {
          pills.push({ label: 'FUTURE', kind: 'future' });
        } else if (status === 'out-of-scope') {
          pills.push({ label: 'NOT IN SCOPE', kind: 'out-of-scope' });
        }
        for (const lbl of tagLabels) {
          pills.push({ label: lbl, kind: 'tag' });
        }

        const pillMaxW = STAGE_WIDTH - 52;
        const pillRows = packPillRows(pills, pillMaxW);
        const rowHeight = 36 + pillRowsBlockHeight(pillRows);
        return { capId, status, pillRows, rowHeight };
      });

      const capsHeight =
        activeCaps.length > 0
          ? 44 + activeCaps.reduce((sum, c) => sum + c.rowHeight, 0)
          : 44;
      const toolRows = packToolRows(stage.toolIds);
      const toolsHeight = toolRows.length === 0 ? 0 : 12 + toolRows.length * TOOL_ROW_H;

      const isLastInRow = colIdx === chunk.length - 1;
      const isLastOverall = idx === diagram.stages.length - 1;
      const hasGateAfter = !isLastInRow && Boolean(stage.gateAfter);
      const gapAfter = isLastInRow
        ? 0
        : hasGateAfter
          ? STAGE_GAP_WITH_GATE
          : STAGE_GAP;

      return {
        stage,
        globalIdx: idx,
        rowIdx,
        colIdx,
        titleLines,
        descLines,
        peopleLines,
        activeCaps,
        topSectionHeight,
        tasksHeight,
        capsHeight,
        toolRows,
        toolsHeight,
        gapAfter,
        isLastInRow,
        isLastOverall,
      };
    });

    const maxTopAndTasks = Math.max(
      112,
      ...measured.map((m) => m.topSectionHeight + m.tasksHeight)
    );
    const maxCapsHeight = Math.max(120, ...measured.map((m) => m.capsHeight));
    const maxToolsHeight = Math.max(0, ...measured.map((m) => m.toolsHeight));
    const cardHeight = maxTopAndTasks + maxCapsHeight + maxToolsHeight;

    let cursorX = LEFT_MARGIN;
    const stageLayouts: StageLayout[] = measured.map((m) => {
      const layout: StageLayout = {
        ...m,
        x: cursorX,
        y: rowY,
        cardHeight,
        maxTopAndTasks,
        maxToolsHeight,
      };
      cursorX += STAGE_WIDTH + m.gapAfter;
      stageById.set(m.stage.id, layout);
      return layout;
    });

    const rowWidth = cursorX + RIGHT_MARGIN;
    if (rowWidth > maxRowWidth) maxRowWidth = rowWidth;

    rows.push({
      rowIdx,
      y: rowY,
      cardHeight,
      maxTopAndTasks,
      width: rowWidth,
      stages: stageLayouts,
    });

    rowY += cardHeight + ROW_GAP;
  });

  const bottomOfStagesY =
    rows.length > 0
      ? rows[rows.length - 1].y + rows[rows.length - 1].cardHeight
      : STAGES_TOP + 220;

  const { placedLoops, laneCount } = layoutFeedbackLoops(diagram, stageById);

  const loopExtra = laneCount > 0 ? 40 + laneCount * 62 : 48;
  const canvasHeight = bottomOfStagesY + loopExtra;

  return {
    rows,
    stageById,
    placedLoops,
    canvasWidth: maxRowWidth,
    canvasHeight,
    bottomOfStagesY,
  };
}

function packToolRows(ids: readonly string[] | undefined): string[][] {
  const known = orderToolIds(ids ?? []);
  const rows: string[][] = [];
  for (let i = 0; i < known.length; i += TOOLS_PER_ROW) {
    rows.push(known.slice(i, i + TOOLS_PER_ROW));
  }
  return rows;
}

export const DiagramCanvas: React.FC<DiagramCanvasProps> = ({
  diagram,
  selectedStageId,
  onSelectStage,
  svgRef,
  logoUrl,
  zoomPercent = 100,
  onLayoutSize,
}) => {
  const { rows, placedLoops, canvasWidth, canvasHeight, bottomOfStagesY } =
    computeLayouts(diagram);

  useEffect(() => {
    onLayoutSize?.({ width: canvasWidth, height: canvasHeight });
  }, [canvasWidth, canvasHeight, onLayoutSize]);

  const tagMap = new Map(diagram.tags.map((t) => [t.id, t.label]));

  const visibleLegendCaps = CAPABILITIES.filter((c) =>
    isCapabilityEnabled(c.id, diagram.options.enabledPillars)
  );

  let legendCursorX = canvasWidth - RIGHT_MARGIN;
  const legendItems = [...visibleLegendCaps].reverse().map((cap) => {
    const labelWidth = cap.name.length * 7.2 + 24;
    const x = legendCursorX - labelWidth;
    legendCursorX = x - 14;
    return { cap, x };
  });

  const accountTeam = diagram.options.showPeople
    ? visibleAccountTeam(diagram.accountTeam ?? { ae: '', se: '', csm: '' })
    : [];

  return (
    <div className="diagram-canvas-wrap">
      <div className="diagram-header">
        <div className="diagram-header-copy">
          {(diagram.eyebrow || (diagram.logoFile && logoUrl)) && (
            <div className="eyebrow-line">
              {diagram.logoFile && logoUrl ? (
                <img className="eyebrow-logo" src={logoUrl} alt="" />
              ) : null}
              {diagram.eyebrow ? <p className="eyebrow">{diagram.eyebrow}</p> : null}
            </div>
          )}
          <h1 className="diagram-title">{diagram.title || 'Untitled Pipeline'}</h1>
          {diagram.lede && <p className="lede">{diagram.lede}</p>}
        </div>
        {accountTeam.length > 0 && (
          <dl className="account-team">
            {accountTeam.map((role) => (
              <div key={role.label}>
                <dt>{role.label}</dt>
                <dd>{role.name}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {diagram.stages.length === 0 ? (
        <div className="empty-canvas">
          <p className="eyebrow">Blank Canvas</p>
          <p className="empty-canvas-text">
            Set your title and direction in the <strong>Diagram</strong> tab, then add
            stages above or drop them in from the <strong>Library</strong>.
          </p>
        </div>
      ) : (
        <div className="scroller">
          <svg
            ref={svgRef}
            xmlns="http://www.w3.org/2000/svg"
            viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
            role="img"
            aria-label={diagram.title}
            className="bento-svg"
            style={{ width: `${zoomPercent}%` }}
          >
            <defs>
              <marker
                id="ar-ink"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className="ah-ink" />
              </marker>
              <marker
                id="ar-mute"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" className="ah-mute" />
              </marker>
              {LOOP_COLORS.map((color, idx) => (
                <marker
                  key={idx}
                  id={`ar-loop-${idx}`}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 0 0 L 10 5 L 0 10 z"
                    fill={idx === 0 ? 'var(--blue)' : color}
                  />
                </marker>
              ))}
            </defs>

            {/* Top capability legend */}
            {legendItems.map(({ cap, x }) => (
              <g key={cap.id}>
                <image
                  href={`/icons/${cap.icon}`}
                  className="mark-ld"
                  x={x}
                  y={LEGEND_Y - 12}
                  width="13"
                  height="13"
                  preserveAspectRatio="xMidYMid meet"
                />
                <text className="s-note" x={x + 17} y={LEGEND_Y}>
                  {cap.name}
                </text>
              </g>
            ))}

            {/* Stage rows */}
            {rows.map((row, rIdx) => {
              const arrowY = row.y + Math.min(93, Math.floor(row.maxTopAndTasks / 2));

              return (
                <g key={row.rowIdx}>
                  {row.stages.map((layout) => {
                    const {
                      stage,
                      globalIdx,
                      x,
                      y,
                      titleLines,
                      descLines,
                      peopleLines,
                      activeCaps,
                      cardHeight,
                      maxTopAndTasks,
                      maxToolsHeight,
                      toolRows,
                      gapAfter,
                      isLastInRow,
                    } = layout;
                    const isSelected = stage.id === selectedStageId;
                    const stageNum = String(globalIdx + 1).padStart(2, '0') + ':';
                    const ctrlY = y + maxTopAndTasks;
                    const ctrlHeight = cardHeight - maxTopAndTasks - maxToolsHeight;

                    let cursorY = y + 36 + Math.max(0, titleLines.length - 1) * STAGE_TITLE_STEP;
                    const descStartY = cursorY + 24;
                    cursorY = descStartY + descLines.length * 18;

                    const peopleStartY = cursorY + 6;
                    if (peopleLines.length > 0) {
                      cursorY += 8 + peopleLines.length * 16;
                    }

                    const tasksStartY = cursorY + 8;

                    const gate = !isLastInRow ? stage.gateAfter ?? null : null;
                    const gateCenterX = x + STAGE_WIDTH + gapAfter / 2;
                    const gateBoxW = 114;
                    const gateTagLabels =
                      gate && diagram.options.showCitations
                        ? gate.tagIds
                            .map((id) => tagMap.get(id))
                            .filter((l): l is string => Boolean(l))
                        : [];

                    return (
                      <g key={stage.id}>
                        <g
                          className={`stage-group ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => onSelectStage(stage.id)}
                          style={{ cursor: 'pointer' }}
                        >
                          <rect
                            className={isSelected ? 's-box s-box-selected' : 's-box'}
                            x={x}
                            y={y}
                            width={STAGE_WIDTH}
                            height={cardHeight}
                            rx="10"
                          />

                          <rect
                            className="s-ctrl"
                            x={x + 1}
                            y={ctrlY}
                            width={STAGE_WIDTH - 2}
                            height={Math.max(0, ctrlHeight - 1)}
                          />

                          <text className="s-num" x={x + 14} y={y + 36}>
                            {stageNum}
                          </text>
                          {titleLines.map((line, lineIdx) => (
                            <text
                              key={lineIdx}
                              className="s-title"
                              x={x + 38}
                              y={y + 36 + lineIdx * STAGE_TITLE_STEP}
                            >
                              {line}
                            </text>
                          ))}

                          {descLines.map((line, lIdx) => (
                            <text
                              key={lIdx}
                              className="s-desc"
                              x={x + 14}
                              y={descStartY + lIdx * 18}
                            >
                              {line}
                            </text>
                          ))}

                          {/* Two-line Owner / Beneficiary on stage */}
                          {peopleLines.map((line, pIdx) => (
                            <text
                              key={pIdx}
                              className="s-meta"
                              x={x + 14}
                              y={peopleStartY + pIdx * 16}
                            >
                              {line}
                            </text>
                          ))}

                          {/* Tasks list */}
                          {stage.tasks.length > 0 && (
                            <g>
                              <text
                                className="s-eyebrow"
                                x={x + 14}
                                y={tasksStartY + 10}
                              >
                                TASKS
                              </text>
                              {(() => {
                                let ty = tasksStartY + 26;
                                return stage.tasks.map((task) => {
                                  const tTitleLines = wrapLines(
                                    task.title || 'Task',
                                    TASK_TITLE_CHARS,
                                    TASK_TITLE_LINES
                                  );
                                  const tDescLines = task.description
                                    ? wrapText(task.description, 30)
                                    : [];
                                  const tPeopleLines = diagram.options.showPeople
                                    ? getPeopleLines(task.owner, task.beneficiary, 30)
                                    : [];
                                  const blockStartY = ty;
                                  const titleBlock =
                                    16 + Math.max(0, tTitleLines.length - 1) * TASK_TITLE_STEP;
                                  ty +=
                                    titleBlock +
                                    tDescLines.length * 15 +
                                    tPeopleLines.length * 15 +
                                    10;

                                  return (
                                    <g key={task.id}>
                                      <circle
                                        cx={x + 18}
                                        cy={blockStartY - 4}
                                        r="2.5"
                                        className="ah-blue"
                                      />
                                      {tTitleLines.map((line, lineIdx) => (
                                        <text
                                          key={lineIdx}
                                          className="s-task-title"
                                          x={x + 27}
                                          y={blockStartY + lineIdx * TASK_TITLE_STEP}
                                        >
                                          {line}
                                        </text>
                                      ))}
                                      {tDescLines.map((dl, dIdx) => (
                                        <text
                                          key={dIdx}
                                          className="s-task-desc"
                                          x={x + 27}
                                          y={
                                            blockStartY +
                                            titleBlock -
                                            1 +
                                            dIdx * 15
                                          }
                                        >
                                          {dl}
                                        </text>
                                      ))}
                                      {tPeopleLines.map((pl, pIdx) => (
                                        <text
                                          key={pIdx}
                                          className="s-meta"
                                          x={x + 27}
                                          y={
                                            blockStartY +
                                            titleBlock -
                                            1 +
                                            tDescLines.length * 15 +
                                            pIdx * 15
                                          }
                                        >
                                          {pl}
                                        </text>
                                      ))}
                                    </g>
                                  );
                                });
                              })()}
                            </g>
                          )}

                          <line
                            className="s-rule"
                            x1={x + 14}
                            y1={ctrlY}
                            x2={x + STAGE_WIDTH - 14}
                            y2={ctrlY}
                          />

                          <text className="s-eyebrow" x={x + 14} y={ctrlY + 22}>
                            LAUNCHDARKLY CAPABILITIES
                          </text>
                          {activeCaps.length === 0 ? (
                            <text className="s-note" x={x + 14} y={ctrlY + 46}>
                              No capabilities enabled
                            </text>
                          ) : (
                            (() => {
                              let capCursorY = ctrlY + 42;
                              return activeCaps.map(
                                ({ capId, status, pillRows, rowHeight }) => {
                                  const cap = CAPABILITY_MAP[capId];
                                  const capRowY = capCursorY;
                                  capCursorY += rowHeight;
                                  const povTone =
                                    status === 'pov'
                                      ? povProgressTone(
                                          resolvePovProgress(stage.capabilityPov?.[capId])
                                        )
                                      : null;
                                  const textClass =
                                    povTone === 'done'
                                      ? 's-family-pov'
                                      : povTone === 'neutral'
                                        ? 's-family-neutral'
                                        : povTone === 'flight'
                                          ? 's-family-flight'
                                          : status === 'next'
                                            ? 's-family-next'
                                            : status === 'future'
                                              ? 's-family-future'
                                              : status === 'out-of-scope'
                                                ? 's-family-out'
                                                : 's-family';
                                  const iconOpacity =
                                    status === 'out-of-scope'
                                      ? 0.45
                                      : povTone === 'neutral'
                                        ? 0.7
                                        : undefined;
                                  return (
                                    <g key={capId}>
                                      <image
                                        href={`/icons/${cap.icon}`}
                                        className="mark-ld"
                                        style={
                                          iconOpacity !== undefined
                                            ? { opacity: iconOpacity }
                                            : undefined
                                        }
                                        x={x + 14}
                                        y={capRowY - 12}
                                        width="14"
                                        height="14"
                                        preserveAspectRatio="xMidYMid meet"
                                      />
                                      <text className={textClass} x={x + 38} y={capRowY}>
                                        {cap.name}
                                      </text>
                                      {(() => {
                                        let pillY = capRowY + 8;
                                        return pillRows.map((rowPills, trIdx) => {
                                          let pillX = x + 38;
                                          const rowH = Math.max(
                                            ...rowPills.map((p) => p.height),
                                            PILL_SINGLE_H
                                          );
                                          const rowTop = pillY;
                                          pillY += rowH + PILL_ROW_GAP;
                                          return (
                                            <g key={trIdx}>
                                              {rowPills.map((pill, pIdx) => {
                                                const px = pillX;
                                                pillX += pill.width + 6;
                                                const paint = pillPaint(pill.kind);
                                                const rx = Math.min(
                                                  8.5,
                                                  pill.height / 2
                                                );
                                                return (
                                                  <g key={`${pIdx}-${pill.label}`}>
                                                    <rect
                                                      className={paint.rect}
                                                      x={px}
                                                      y={rowTop}
                                                      width={pill.width}
                                                      height={pill.height}
                                                      rx={rx}
                                                    />
                                                    <text
                                                      className={paint.text}
                                                      x={px + 7}
                                                      y={rowTop + PILL_PAD_Y + PILL_LINE_H - 2}
                                                    >
                                                      {pill.lines.map((line, lineIdx) => (
                                                        <tspan
                                                          key={lineIdx}
                                                          x={px + 7}
                                                          dy={lineIdx === 0 ? 0 : PILL_LINE_H}
                                                        >
                                                          {line}
                                                        </tspan>
                                                      ))}
                                                    </text>
                                                  </g>
                                                );
                                              })}
                                            </g>
                                          );
                                        });
                                      })()}
                                    </g>
                                  );
                                }
                              );
                            })()
                          )}

                          {toolRows.length > 0 && (
                            <g>
                              <line
                                className="s-rule"
                                x1={x + 14}
                                y1={y + cardHeight - maxToolsHeight}
                                x2={x + STAGE_WIDTH - 14}
                                y2={y + cardHeight - maxToolsHeight}
                              />
                              {toolRows.map((rowIds, rowIndex) =>
                                rowIds.map((toolId, col) => {
                                  const tool = TOOL_BY_ID.get(toolId);
                                  if (!tool) return null;
                                  const ix = x + 14 + col * (TOOL_PLATE + 6);
                                  const iy =
                                    y + cardHeight - maxToolsHeight + 8 + rowIndex * TOOL_ROW_H;
                                  return (
                                    <g key={toolId}>
                                      <title>{tool.name}</title>
                                      <rect
                                        className="s-tool-plate"
                                        x={ix}
                                        y={iy}
                                        width={TOOL_PLATE}
                                        height={TOOL_PLATE}
                                        rx="5"
                                      />
                                      <image
                                        href={toolIconPath(tool)}
                                        x={ix + 5}
                                        y={iy + 5}
                                        width="16"
                                        height="16"
                                        preserveAspectRatio="xMidYMid meet"
                                      />
                                    </g>
                                  );
                                })
                              )}
                            </g>
                          )}
                        </g>

                        {/* Connector to next stage in same row (plain arrow or gate) */}
                        {!isLastInRow && !gate && (
                          <line
                            className="s-flow"
                            x1={x + STAGE_WIDTH + 3}
                            y1={arrowY}
                            x2={x + STAGE_WIDTH + gapAfter - 3}
                            y2={arrowY}
                            markerEnd="url(#ar-ink)"
                          />
                        )}

                        {!isLastInRow && gate && (
                          <g
                            onClick={() => onSelectStage(stage.id)}
                            style={{ cursor: 'pointer' }}
                          >
                            <line
                              className="s-flow"
                              x1={x + STAGE_WIDTH + 2}
                              y1={arrowY}
                              x2={gateCenterX - gateBoxW / 2 - 2}
                              y2={arrowY}
                            />
                            <line
                              className="s-flow"
                              x1={gateCenterX + gateBoxW / 2 + 2}
                              y1={arrowY}
                              x2={x + STAGE_WIDTH + gapAfter - 3}
                              y2={arrowY}
                              markerEnd="url(#ar-ink)"
                            />
                            <rect
                              className={
                                gate.type === 'automated'
                                  ? 's-gate-auto'
                                  : 's-gate-manual'
                              }
                              x={gateCenterX - gateBoxW / 2}
                              y={arrowY - 22}
                              width={gateBoxW}
                              height={gate.label.trim() ? 44 : 28}
                              rx="8"
                            />
                            <text
                              className={
                                gate.type === 'automated'
                                  ? 's-gate-kind'
                                  : 's-gate-kind-manual'
                              }
                              x={gateCenterX}
                              y={arrowY - 5}
                              textAnchor="middle"
                            >
                              {gate.type === 'automated'
                                ? 'AUTO GATE'
                                : 'MANUAL APPROVAL'}
                            </text>
                            {gate.label.trim() && (
                              <text
                                className="s-gate-label"
                                x={gateCenterX}
                                y={arrowY + 13}
                                textAnchor="middle"
                              >
                                {gate.label.trim().slice(0, 18)}
                              </text>
                            )}
                            {(() => {
                              const gatePillMaxW = Math.max(
                                120,
                                STAGE_GAP_WITH_GATE - 24
                              );
                              let gatePillY =
                                arrowY + (gate.label.trim() ? 28 : 12);
                              return gateTagLabels.map((lbl, gIdx) => {
                                const pill = layoutPill(
                                  { label: lbl, kind: 'tag' },
                                  gatePillMaxW
                                );
                                const py = gatePillY;
                                gatePillY += pill.height + PILL_ROW_GAP;
                                return (
                                  <g key={`${gIdx}-${lbl}`}>
                                    <rect
                                      className="s-tag-pill"
                                      x={gateCenterX - pill.width / 2}
                                      y={py}
                                      width={pill.width}
                                      height={pill.height}
                                      rx={Math.min(8.5, pill.height / 2)}
                                    />
                                    <text
                                      className="s-tag-text"
                                      x={gateCenterX}
                                      y={py + PILL_PAD_Y + PILL_LINE_H - 2}
                                      textAnchor="middle"
                                    >
                                      {pill.lines.map((line, lineIdx) => (
                                        <tspan
                                          key={lineIdx}
                                          x={gateCenterX}
                                          dy={lineIdx === 0 ? 0 : PILL_LINE_H}
                                        >
                                          {line}
                                        </tspan>
                                      ))}
                                    </text>
                                  </g>
                                );
                              });
                            })()}
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Row-to-row wrap connector */}
                  {rIdx < rows.length - 1 && (() => {
                    const lastStage = row.stages[row.stages.length - 1];
                    const nextRow = rows[rIdx + 1];
                    const nextFirst = nextRow.stages[0];
                    const startX = lastStage.x + STAGE_WIDTH;
                    const startY = arrowY;
                    const midY = row.y + row.cardHeight + ROW_GAP / 2;
                    const endX = nextFirst.x;
                    const endY =
                      nextRow.y +
                      Math.min(93, Math.floor(nextRow.maxTopAndTasks / 2));

                    return (
                      <path
                        className="s-row-connector"
                        d={`M ${startX + 4} ${startY} L ${startX + 20} ${startY} L ${startX + 20} ${midY} L ${endX - 20} ${midY} L ${endX - 20} ${endY} L ${endX - 4} ${endY}`}
                        markerEnd="url(#ar-mute)"
                      />
                    );
                  })()}
                </g>
              );
            })}

            {/* Configurable feedback loops (nested inner/outer + restrained palette) */}
            {placedLoops.map(({ loop, fromX, fromY, toX, toY, lane, colorIndex }) => {
              const laneY = bottomOfStagesY + 34 + lane * 60;
              const midX = (fromX + toX) / 2;
              const strokeColor =
                colorIndex === 0 ? 'var(--blue)' : LOOP_COLORS[colorIndex];
              const dir = toX < fromX ? -1 : 1;
              const radius = Math.min(10, Math.abs(toX - fromX) / 2);

              return (
                <g key={loop.id}>
                  <path
                    className="s-loopline"
                    style={{ stroke: strokeColor }}
                    d={`M ${fromX} ${fromY + 2} L ${fromX} ${laneY - radius} Q ${fromX} ${laneY} ${fromX + dir * radius} ${laneY} L ${toX - dir * radius} ${laneY} Q ${toX} ${laneY} ${toX} ${laneY - radius} L ${toX} ${toY + 6}`}
                    markerEnd={`url(#ar-loop-${colorIndex})`}
                  />
                  {loop.label && (
                    <text
                      className="s-loop"
                      style={{ fill: colorIndex === 0 ? undefined : strokeColor }}
                      x={midX}
                      y={laneY + 20}
                      textAnchor="middle"
                    >
                      {loop.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};
