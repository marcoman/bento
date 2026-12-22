import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth/AuthContext';
import { AboutDialog } from './components/AboutDialog';
import { BrandMark } from './components/BrandMark';
import { LibraryDialog } from './components/LibraryDialog';
import { ChatPanel } from './components/ChatPanel';
import { DiagramCanvas } from './components/DiagramCanvas';
import { DrawerSection } from './components/DrawerSection';
import { PersonField } from './components/PersonField';
import { ImportDialog } from './components/ImportDialog';
import { AccountMenu, MenuBar } from './components/MenuBar';
import { SettingsDialog } from './components/SettingsDialog';
import { ViewToolbar } from './components/ViewToolbar';
import { CAPABILITIES } from './data/capabilities';
import {
  POV_PROGRESS_OPTIONS,
  povProgressTone,
  resolvePovProgress,
} from './data/capabilityStatus';
import {
  PIPELINE_TEMPLATES,
  STAGE_TEMPLATES,
  TASK_TEMPLATES,
  makeId,
} from './data/library';
import { orderToolIds, toolIconPath, toolsForPicker } from './data/tools';
import {
  CapabilityId,
  CapabilityPillar,
  CapabilityStatus,
  Diagram,
  PovProgress,
  emptyAccountTeam,
  FeedbackLoop,
  GateType,
  Stage,
  Task,
} from './types';
import { appendImportedStages, importedToDiagram } from './import/toDiagram';
import {
  exportDiagramHtml,
  exportDiagramSvg,
  parseDiagramJson,
} from './utils/export';
import {
  fetchIconDataUrl,
  fetchIconNames,
  saveIcon,
  storedIconName,
} from './ui/icons';
import {
  fetchLibraryDiagram,
  saveLibraryDiagram,
  shareLibraryDiagram,
  type LibraryScope,
} from './ui/library';
import { inspectorTabAfterStageSelect, type InspectorTab } from './ui/inspector';
import { resolvePersonEntry } from './ui/people';
import { collapsedAfterToggle, PanelId, parseUiState, serializeUiState } from './ui/panels';
import {
  clearLegacyRecents,
  fetchRecents,
  findRecent,
  recentMenuLabel,
  rememberRecent,
  type RecentEntry,
} from './ui/recents';
import {
  ZOOM_FIT_WIDTH,
  fitToScreenZoom,
  zoomIn,
  zoomOut,
} from './ui/zoom';
import { zoomShortcutAction } from './ui/zoomShortcuts';

function instantiateTemplate(templateId: string): Diagram {
  const tpl =
    PIPELINE_TEMPLATES.find((t) => t.id === templateId) ?? PIPELINE_TEMPLATES[0];
  return {
    ...JSON.parse(JSON.stringify(tpl.diagram)),
    id: makeId('diagram'),
  };
}

export function App() {
  const { user, logout } = useAuth();
  const [diagram, setDiagram] = useState<Diagram>(() =>
    instantiateTemplate('cicd-reference')
  );
  const [selectedStageId, setSelectedStageId] = useState<string | null>(
    () => diagram.stages[0]?.id ?? null
  );
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('diagram');
  const [newStageName, setNewStageName] = useState('');
  const [newTagLabel, setNewTagLabel] = useState('');
  const [newPersonLabel, setNewPersonLabel] = useState('');
  const [draggedStageId, setDraggedStageId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [libraryId, setLibraryId] = useState<string | null>(null);
  const [libraryScope, setLibraryScope] = useState<LibraryScope | null>(null);
  const [iconNames, setIconNames] = useState<string[]>([]);
  const [zoomPercent, setZoomPercent] = useState(ZOOM_FIT_WIDTH);
  const [recents, setRecents] = useState<RecentEntry[]>([]);
  const [drawerWidth, setDrawerWidth] = useState(360);
  const [isResizing, setIsResizing] = useState(false);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [toolQuery, setToolQuery] = useState('');
  const [collapsedPanels, setCollapsedPanels] = useState<ReadonlySet<PanelId>>(new Set());
  const [panelsReady, setPanelsReady] = useState(false);
  const uiWrite = useRef(Promise.resolve());
  const diagramLayoutRef = useRef({ width: 0, height: 0 });
  const recentsRef = useRef<RecentEntry[]>([]);

  const svgRef = useRef<SVGSVGElement>(null);
  const canvasPaneRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const startResizingDrawer = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startWidth = drawerWidth;

    const onMove = (ev: PointerEvent) => {
      const delta = startX - ev.clientX;
      const next = Math.min(640, Math.max(280, startWidth + delta));
      setDrawerWidth(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const selectedStageIndex = diagram.stages.findIndex(
    (s) => s.id === selectedStageId
  );
  const selectedStage =
    (selectedStageIndex >= 0 ? diagram.stages[selectedStageIndex] : diagram.stages[0]) ??
    null;
  const effectiveStageIdx =
    selectedStageIndex >= 0 ? selectedStageIndex : selectedStage ? 0 : -1;
  const hasNextStage =
    effectiveStageIdx >= 0 && effectiveStageIdx < diagram.stages.length - 1;
  const visibleTools = toolsForPicker(toolQuery);
  const sectionShut = (id: PanelId): boolean => collapsedPanels.has(id);

  useEffect(() => {
    let cancel = false;
    const finish = (ids: readonly PanelId[]): void => {
      if (cancel) return;
      setCollapsedPanels(new Set(ids));
      setPanelsReady(true);
    };
    const timer = window.setTimeout(() => finish([]), 1500);
    fetch('/api/ui')
      .then((res) => res.json())
      .then((data: unknown) => {
        window.clearTimeout(timer);
        finish(parseUiState(data).collapsed);
      })
      .catch(() => {
        window.clearTimeout(timer);
        finish([]);
      });
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    refreshIconNames();
  }, []);

  useEffect(() => {
    clearLegacyRecents();
    let cancel = false;
    void fetchRecents()
      .then((items) => {
        if (cancel) return;
        recentsRef.current = items;
        setRecents(items);
      })
      .catch(() => {
        if (cancel) return;
        recentsRef.current = [];
        setRecents([]);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const trackRecent = useCallback(
    (entry: {
      libraryId: string;
      scope: LibraryScope;
      title: string;
      fileName: string;
    }) => {
      void rememberRecent(recentsRef.current, entry)
        .then((items) => {
          recentsRef.current = items;
          setRecents(items);
        })
        .catch(() => {
          // Recents are best-effort; save/open still succeeded.
        });
    },
    []
  );

  const togglePanel = (id: PanelId): void => {
    setCollapsedPanels((prev) => {
      const collapsed = collapsedAfterToggle([...prev], id);
      const next = new Set(collapsed);
      const body = serializeUiState({ collapsed });
      uiWrite.current = uiWrite.current.then(() =>
        fetch('/api/ui', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body,
        }).then(() => undefined)
      );
      return next;
    });
  };

  const notify = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleClearCanvas = () => {
    const ok = window.confirm(
      'Clear the canvas? This removes all stages and feedback loops so you can start from scratch.'
    );
    if (!ok) return;
    setDiagram((prev) => ({
      ...prev,
      eyebrow: 'LaunchDarkly',
      logoFile: undefined,
      title: 'Untitled Pipeline',
      lede: 'Describe the delivery flow and what this diagram captures.',
      accountTeam: { ae: '', se: '', csm: '' },
      stages: [],
      feedbackLoops: [],
    }));
    setLogoDataUrl(null);
    setSelectedStageId(null);
    setInspectorTab('diagram');
    setLibraryId(null);
    setLibraryScope(null);
    notify('Canvas cleared');
  };

  /** A non-empty canvas asks before a load replaces it. An empty canvas does not. */
  const confirmReplaceCanvas = (): boolean => {
    if (diagram.stages.length === 0) return true;
    return window.confirm('Replace the current diagram?');
  };

  const toggleStageTool = (stageId: string, toolId: string) => {
    updateStage(stageId, (stage) => {
      const current = stage.toolIds ?? [];
      const next = current.includes(toolId)
        ? current.filter((id) => id !== toolId)
        : [...current, toolId];
      return { ...stage, toolIds: orderToolIds(next) };
    });
  };

  const updateStage = (stageId: string, updater: (stage: Stage) => Stage) => {
    setDiagram((prev) => ({
      ...prev,
      stages: prev.stages.map((s) => (s.id === stageId ? updater(s) : s)),
    }));
  };

  const addCustomStage = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newStageName.trim();
    if (!title) return;
    const newStage: Stage = {
      id: makeId('stage'),
      title,
      description: 'Describe what happens in this stage.',
      owner: '',
      beneficiary: '',
      tasks: [],
      capabilities: ['feature-management'],
    };
    setDiagram((prev) => ({ ...prev, stages: [...prev.stages, newStage] }));
    setSelectedStageId(newStage.id);
    setNewStageName('');
    setInspectorTab('stage');
  };

  const addStageFromTemplate = (templateId: string) => {
    const tpl = STAGE_TEMPLATES.find((s) => s.id === templateId);
    if (!tpl) return;
    const cloned: Stage = {
      ...JSON.parse(JSON.stringify(tpl.stage)),
      id: makeId('stage'),
      tasks: tpl.stage.tasks.map((t) => ({ ...t, id: makeId('task') })),
    };
    setDiagram((prev) => ({ ...prev, stages: [...prev.stages, cloned] }));
    setSelectedStageId(cloned.id);
    notify(`Added stage "${cloned.title}"`);
  };

  const deleteStage = (stageId: string) => {
    setDiagram((prev) => {
      const nextStages = prev.stages.filter((s) => s.id !== stageId);
      const nextLoops = prev.feedbackLoops.filter(
        (l) => l.fromStageId !== stageId && l.toStageId !== stageId
      );
      if (selectedStageId === stageId) {
        setSelectedStageId(nextStages[0]?.id ?? null);
      }
      if (nextStages.length === 0) {
        setInspectorTab('diagram');
      }
      return { ...prev, stages: nextStages, feedbackLoops: nextLoops };
    });
  };

  const moveStage = (stageId: string, delta: -1 | 1) => {
    setDiagram((prev) => {
      const idx = prev.stages.findIndex((s) => s.id === stageId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= prev.stages.length) return prev;
      const next = [...prev.stages];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, stages: next };
    });
  };

  const reorderStageByDrop = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setDiagram((prev) => {
      const fromIdx = prev.stages.findIndex((s) => s.id === fromId);
      const toIdx = prev.stages.findIndex((s) => s.id === toId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev.stages];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      return { ...prev, stages: next };
    });
  };

  const toggleStageCapability = (stageId: string, capId: CapabilityId) => {
    updateStage(stageId, (stage) => {
      const exists = stage.capabilities.includes(capId);
      return {
        ...stage,
        capabilities: exists
          ? stage.capabilities.filter((c) => c !== capId)
          : [...stage.capabilities, capId],
      };
    });
  };

  const setCapabilityStatus = (
    stageId: string,
    capId: CapabilityId,
    status: CapabilityStatus
  ) => {
    updateStage(stageId, (stage) => ({
      ...stage,
      capabilityStatus: {
        ...stage.capabilityStatus,
        [capId]: status,
      },
      capabilityPov:
        status === 'pov' && !stage.capabilityPov?.[capId]
          ? { ...stage.capabilityPov, [capId]: 'not-started' }
          : stage.capabilityPov,
    }));
  };

  const setCapabilityPov = (stageId: string, capId: CapabilityId, progress: PovProgress) => {
    updateStage(stageId, (stage) => ({
      ...stage,
      capabilityStatus: {
        ...stage.capabilityStatus,
        [capId]: 'pov',
      },
      capabilityPov: {
        ...stage.capabilityPov,
        [capId]: progress,
      },
    }));
  };

  const toggleCapabilityTag = (
    stageId: string,
    capId: CapabilityId,
    tagId: string
  ) => {
    updateStage(stageId, (stage) => {
      const current = stage.capabilityCitations?.[capId] ?? [];
      const exists = current.includes(tagId);
      const next = exists
        ? current.filter((id) => id !== tagId)
        : [...current, tagId];
      return {
        ...stage,
        capabilityCitations: {
          ...stage.capabilityCitations,
          [capId]: next,
        },
      };
    });
  };

  const createTag = (label: string): string | null => {
    const trimmed = label.trim();
    if (!trimmed) return null;
    const existing = diagram.tags.find(
      (t) => t.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing.id;
    const id = makeId('tag');
    setDiagram((prev) => ({
      ...prev,
      tags: [...prev.tags, { id, label: trimmed }],
    }));
    return id;
  };

  const createAndAttachTag = (
    stageId: string,
    capId: CapabilityId,
    label: string
  ) => {
    const tagId = createTag(label);
    if (!tagId) return;
    updateStage(stageId, (stage) => {
      const current = stage.capabilityCitations?.[capId] ?? [];
      if (current.includes(tagId)) return stage;
      return {
        ...stage,
        capabilityCitations: {
          ...stage.capabilityCitations,
          [capId]: [...current, tagId],
        },
      };
    });
  };

  const setStageGateType = (stageId: string, type: GateType | 'none') => {
    updateStage(stageId, (stage) => {
      if (type === 'none') {
        return { ...stage, gateAfter: null };
      }
      return {
        ...stage,
        gateAfter: {
          type,
          label: stage.gateAfter?.label ?? '',
          tagIds: stage.gateAfter?.tagIds ?? [],
        },
      };
    });
  };

  const toggleGateTag = (stageId: string, tagId: string) => {
    updateStage(stageId, (stage) => {
      if (!stage.gateAfter) return stage;
      const exists = stage.gateAfter.tagIds.includes(tagId);
      return {
        ...stage,
        gateAfter: {
          ...stage.gateAfter,
          tagIds: exists
            ? stage.gateAfter.tagIds.filter((id) => id !== tagId)
            : [...stage.gateAfter.tagIds, tagId],
        },
      };
    });
  };

  const createAndAttachGateTag = (stageId: string, label: string) => {
    const tagId = createTag(label);
    if (!tagId) return;
    updateStage(stageId, (stage) => {
      if (!stage.gateAfter) return stage;
      if (stage.gateAfter.tagIds.includes(tagId)) return stage;
      return {
        ...stage,
        gateAfter: {
          ...stage.gateAfter,
          tagIds: [...stage.gateAfter.tagIds, tagId],
        },
      };
    });
  };

  const renameTag = (tagId: string, label: string) => {
    setDiagram((prev) => ({
      ...prev,
      tags: prev.tags.map((t) => (t.id === tagId ? { ...t, label } : t)),
    }));
  };

  const createPerson = (label: string): string | null => {
    const trimmed = label.trim();
    if (!trimmed) return null;
    const existing = diagram.people.find(
      (person) => person.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing.id;
    const id = makeId('person');
    setDiagram((prev) => ({
      ...prev,
      people: [...prev.people, { id, label: trimmed }],
    }));
    return id;
  };

  const commitPersonField = (typed: string, apply: (label: string) => void) => {
    const entry = resolvePersonEntry(typed, diagram.people);
    if (!entry) return;
    if (entry.add) {
      createPerson(entry.label);
      notify(`Added ${entry.label} to People`);
    }
    if (typed !== entry.label) apply(entry.label);
  };

  const renamePerson = (personId: string, label: string) => {
    setDiagram((prev) => ({
      ...prev,
      people: prev.people.map((person) =>
        person.id === personId ? { ...person, label } : person
      ),
    }));
  };

  const deletePerson = (personId: string) => {
    setDiagram((prev) => ({
      ...prev,
      people: prev.people.filter((person) => person.id !== personId),
    }));
  };

  const deleteTag = (tagId: string) => {
    setDiagram((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t.id !== tagId),
      stages: prev.stages.map((s) => {
        const nextCitations: Partial<Record<CapabilityId, string[]>> = {};
        if (s.capabilityCitations) {
          for (const [k, ids] of Object.entries(s.capabilityCitations)) {
            if (ids) {
              nextCitations[k as CapabilityId] = ids.filter((id) => id !== tagId);
            }
          }
        }
        const nextGate = s.gateAfter
          ? {
              ...s.gateAfter,
              tagIds: s.gateAfter.tagIds.filter((id) => id !== tagId),
            }
          : s.gateAfter;
        return { ...s, capabilityCitations: nextCitations, gateAfter: nextGate };
      }),
    }));
  };

  const addFeedbackLoop = () => {
    if (diagram.stages.length < 2) return;
    const fromStage = diagram.stages[diagram.stages.length - 1];
    const toStage = diagram.stages[0];
    const newLoop: FeedbackLoop = {
      id: makeId('loop'),
      fromStageId: fromStage.id,
      toStageId: toStage.id,
      label: 'Feedback loop back to an earlier stage.',
    };
    setDiagram((prev) => ({
      ...prev,
      options: { ...prev.options, showFeedbackLoop: true },
      feedbackLoops: [...prev.feedbackLoops, newLoop],
    }));
  };

  const updateFeedbackLoop = (loopId: string, patch: Partial<FeedbackLoop>) => {
    setDiagram((prev) => ({
      ...prev,
      feedbackLoops: prev.feedbackLoops.map((l) =>
        l.id === loopId ? { ...l, ...patch } : l
      ),
    }));
  };

  const deleteFeedbackLoop = (loopId: string) => {
    setDiagram((prev) => ({
      ...prev,
      feedbackLoops: prev.feedbackLoops.filter((l) => l.id !== loopId),
    }));
  };

  const addBlankTask = (stageId: string) => {
    const newTask: Task = {
      id: makeId('task'),
      title: 'New task',
      description: '',
      owner: '',
      beneficiary: '',
      capabilities: [],
    };
    updateStage(stageId, (s) => ({ ...s, tasks: [...s.tasks, newTask] }));
  };

  const addTaskFromTemplate = (stageId: string, templateId: string) => {
    const tpl = TASK_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const cloned: Task = {
      ...JSON.parse(JSON.stringify(tpl.task)),
      id: makeId('task'),
    };
    updateStage(stageId, (s) => ({ ...s, tasks: [...s.tasks, cloned] }));
    notify(`Added task "${cloned.title}"`);
  };

  const updateTask = (
    stageId: string,
    taskId: string,
    patch: Partial<Task>
  ) => {
    updateStage(stageId, (s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
    }));
  };

  const deleteTask = (stageId: string, taskId: string) => {
    updateStage(stageId, (s) => ({
      ...s,
      tasks: s.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const moveTask = (stageId: string, taskId: string, delta: -1 | 1) => {
    updateStage(stageId, (s) => {
      const idx = s.tasks.findIndex((t) => t.id === taskId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= s.tasks.length) return s;
      const next = [...s.tasks];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...s, tasks: next };
    });
  };

  const togglePillar = (pillar: CapabilityPillar) => {
    setDiagram((prev) => ({
      ...prev,
      options: {
        ...prev.options,
        enabledPillars: {
          ...prev.options.enabledPillars,
          [pillar]: !prev.options.enabledPillars[pillar],
        },
      },
    }));
  };

  const refreshIconNames = () => {
    void fetchIconNames('mine')
      .then(setIconNames)
      .catch(() => setIconNames([]));
  };

  const loadDiagramLogo = (logoFile: string | undefined, scope: LibraryScope | 'mine') => {
    if (!logoFile) {
      setLogoDataUrl(null);
      return;
    }
    void fetchIconDataUrl(logoFile, scope === 'shared' ? 'shared' : 'mine')
      .then((dataUrl) => setLogoDataUrl(dataUrl))
      .catch(() => setLogoDataUrl(null));
  };

  const applyLoadedDiagram = (
    loaded: Diagram,
    label: string,
    scope: LibraryScope | 'mine' = 'mine'
  ) => {
    setDiagram(loaded);
    setSelectedStageId(loaded.stages[0]?.id ?? null);
    if (loaded.stages.length === 0) setInspectorTab('diagram');
    loadDiagramLogo(loaded.logoFile, scope);
    notify(label);
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirmReplaceCanvas()) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const loaded = parseDiagramJson(String(reader.result));
        setLibraryId(null);
        setLibraryScope(null);
        applyLoadedDiagram(loaded, `Loaded ${file.name}`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to parse JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const loadPipelineTemplate = (nextTemplateId: string) => {
    if (!nextTemplateId) return;
    if (!confirmReplaceCanvas()) return;
    const next = instantiateTemplate(nextTemplateId);
    setLogoDataUrl(null);
    setLibraryId(null);
    setLibraryScope(null);
    setLibraryOpen(false);
    setDiagram(next);
    setSelectedStageId(next.stages[0]?.id ?? null);
    notify(`Loaded template "${next.title}"`);
  };

  const loadRecentEntry = (recentId: string) => {
    const entry = findRecent(recents, recentId);
    if (!entry) {
      void fetchRecents()
        .then(setRecents)
        .catch(() => setRecents([]));
      notify('That recent file is no longer available.');
      return;
    }
    if (!confirmReplaceCanvas()) return;
    void fetchLibraryDiagram(entry.libraryId, entry.scope)
      .then((diagramJson) => {
        const loaded = parseDiagramJson(JSON.stringify(diagramJson));
        setLibraryId(entry.libraryId);
        setLibraryScope(entry.scope);
        trackRecent({
          libraryId: entry.libraryId,
          scope: entry.scope,
          title: loaded.title,
          fileName: entry.fileName,
        });
        applyLoadedDiagram(
          loaded,
          `Loaded ${recentMenuLabel(entry)}`,
          entry.scope
        );
      })
      .catch((err: unknown) => {
        notify(err instanceof Error ? err.message : 'Could not open that diagram.');
      });
  };

  const openLibraryDiagram = (id: string, scope: LibraryScope) => {
    if (!confirmReplaceCanvas()) return;
    void fetchLibraryDiagram(id, scope)
      .then((diagramJson) => {
        const loaded = parseDiagramJson(JSON.stringify(diagramJson));
        setLibraryId(id);
        setLibraryScope(scope);
        setLibraryOpen(false);
        trackRecent({
          libraryId: id,
          scope,
          title: loaded.title,
          fileName: `${id}.bento.json`,
        });
        applyLoadedDiagram(loaded, `Loaded ${loaded.title}`, scope);
      })
      .catch((err: unknown) => {
        notify(err instanceof Error ? err.message : 'Could not open that diagram.');
      });
  };

  const saveJson = () => {
    const saveIntoMine = async (): Promise<void> => {
      if (libraryScope === 'shared' && diagram.logoFile && logoDataUrl) {
        await saveIcon(diagram.logoFile, logoDataUrl);
      }
      const item = await saveLibraryDiagram(libraryId, diagram);
      setLibraryId(item.id);
      setLibraryScope('mine');
      trackRecent({
        libraryId: item.id,
        scope: 'mine',
        title: item.title,
        fileName: item.fileName,
      });
      refreshIconNames();
      notify(`Saved ${item.title}`);
    };
    void saveIntoMine().catch((err: unknown) => {
      notify(err instanceof Error ? err.message : 'Could not save the diagram.');
    });
  };

  const shareCurrent = () => {
    if (!libraryId || libraryScope !== 'mine') {
      notify('Save to your library before sharing.');
      return;
    }
    void shareLibraryDiagram(libraryId)
      .then((item) => notify(`Shared ${item.title}`))
      .catch((err: unknown) => {
        notify(err instanceof Error ? err.message : 'Could not share the diagram.');
      });
  };

  const handleLayoutSize = useCallback((size: { width: number; height: number }) => {
    diagramLayoutRef.current = size;
  }, []);

  const zoomFitWidth = useCallback(() => setZoomPercent(ZOOM_FIT_WIDTH), []);

  const zoomFitScreen = useCallback(() => {
    const pane = canvasPaneRef.current;
    const { width: contentWidth, height: contentHeight } = diagramLayoutRef.current;
    if (!pane || contentWidth <= 0 || contentHeight <= 0) {
      setZoomPercent(ZOOM_FIT_WIDTH);
      return;
    }
    pane.scrollTop = 0;
    const strip = pane.querySelector('.stage-strip') as HTMLElement | null;
    const header = pane.querySelector('.diagram-header') as HTMLElement | null;
    const scroller = pane.querySelector('.scroller') as HTMLElement | null;
    const styles = getComputedStyle(pane);
    const padY =
      (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
    const wrapGap = 24;
    const used =
      (strip?.offsetHeight ?? 0) +
      (header?.offsetHeight ?? 0) +
      padY +
      wrapGap;
    const viewportHeight = Math.max(80, pane.clientHeight - used);
    const viewportWidth = Math.max(
      80,
      scroller?.clientWidth || pane.clientWidth
    );
    setZoomPercent(
      fitToScreenZoom({
        viewportWidth,
        viewportHeight,
        contentWidth,
        contentHeight,
      })
    );
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoomPercent((z) => zoomIn(z));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomPercent((z) => zoomOut(z));
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = zoomShortcutAction(event);
      if (!action) return;
      event.preventDefault();
      if (action === 'in') handleZoomIn();
      else if (action === 'out') handleZoomOut();
      else if (action === 'fitWidth') zoomFitWidth();
      else zoomFitScreen();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleZoomIn, handleZoomOut, zoomFitWidth, zoomFitScreen]);

  return (
    <div className="app-shell">
      {/* Menu bar + overlay toggles */}
      <header className="topbar">
        <div className="topbar-left">
          <span className="brand-lockup" aria-label="bento">
            <BrandMark size={22} />
            <span className="brand">bento</span>
          </span>
          <MenuBar
            recents={recents}
            drawerOpen={drawerOpen}
            zoomPercent={zoomPercent}
            viewOverlays={{
              enabledPillars: diagram.options.enabledPillars,
              showPeople: diagram.options.showPeople,
              showCitations: diagram.options.showCitations,
              showFeedbackLoop: diagram.options.showFeedbackLoop,
            }}
            onOpen={() => fileInputRef.current?.click()}
            onLibrary={() => setLibraryOpen(true)}
            onRecent={loadRecentEntry}
            onImport={() => setImportOpen(true)}
            onSave={saveJson}
            onShare={shareCurrent}
            onExportSvg={() => {
              exportDiagramSvg(diagram, svgRef.current);
              notify('Exported SVG');
            }}
            onExportHtml={() => {
              exportDiagramHtml(diagram, svgRef.current, logoDataUrl);
              notify('Exported HTML');
            }}
            onClearCanvas={handleClearCanvas}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onZoomFitWidth={zoomFitWidth}
            onZoomFitScreen={zoomFitScreen}
            onToggleDrawer={() => setDrawerOpen((open) => !open)}
            onTogglePillar={togglePillar}
            onTogglePeople={() =>
              setDiagram((prev) => ({
                ...prev,
                options: { ...prev.options, showPeople: !prev.options.showPeople },
              }))
            }
            onToggleCitations={() =>
              setDiagram((prev) => ({
                ...prev,
                options: {
                  ...prev.options,
                  showCitations: !prev.options.showCitations,
                },
              }))
            }
            onToggleFeedbackLoop={() =>
              setDiagram((prev) => ({
                ...prev,
                options: {
                  ...prev.options,
                  showFeedbackLoop: !prev.options.showFeedbackLoop,
                },
              }))
            }
            onAbout={() => setAboutOpen(true)}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.bento.json"
            style={{ display: 'none' }}
            onChange={handleLoadJson}
          />
        </div>

        <div className="topbar-right">
          <AccountMenu
            username={user.username}
            onSettings={() => setSettingsOpen(true)}
            onLogout={() => {
              void logout();
            }}
          />
        </div>
      </header>

      <ViewToolbar
        viewOverlays={{
          enabledPillars: diagram.options.enabledPillars,
          showPeople: diagram.options.showPeople,
          showCitations: diagram.options.showCitations,
          showFeedbackLoop: diagram.options.showFeedbackLoop,
        }}
        onTogglePillar={togglePillar}
        onTogglePeople={() =>
          setDiagram((prev) => ({
            ...prev,
            options: { ...prev.options, showPeople: !prev.options.showPeople },
          }))
        }
        onToggleCitations={() =>
          setDiagram((prev) => ({
            ...prev,
            options: {
              ...prev.options,
              showCitations: !prev.options.showCitations,
            },
          }))
        }
        onToggleFeedbackLoop={() =>
          setDiagram((prev) => ({
            ...prev,
            options: {
              ...prev.options,
              showFeedbackLoop: !prev.options.showFeedbackLoop,
            },
          }))
        }
      />

      {statusMsg && <div className="toast">{statusMsg}</div>}

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <LibraryDialog
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onOpen={openLibraryDiagram}
        onOpenTemplate={loadPipelineTemplate}
        onNotify={notify}
      />

      <ImportDialog
        open={importOpen}
        hasStages={diagram.stages.length > 0}
        onClose={() => setImportOpen(false)}
        onImported={(pipeline, append, summary) => {
          const previousCount = diagram.stages.length;
          const built =
            append && previousCount > 0
              ? appendImportedStages(diagram, pipeline)
              : importedToDiagram(pipeline);
          const next = diagram.logoFile ? { ...built, logoFile: diagram.logoFile } : built;
          if (!(append && previousCount > 0)) {
            setLibraryId(null);
            setLibraryScope(null);
          }
          setDiagram(next);
          const selectedIndex = append && previousCount > 0 ? previousCount : 0;
          setSelectedStageId(next.stages[selectedIndex]?.id ?? null);
          setInspectorTab(next.stages.length === 0 ? 'diagram' : 'stage');
          setImportOpen(false);
          notify(summary);
        }}
      />

      {/* Main Split Workspace */}
      <div
        className={`workspace ${isResizing ? 'is-resizing' : ''} ${
          drawerOpen ? 'is-drawer-open' : 'is-drawer-shut'
        }`}
        style={{
          gridTemplateColumns: drawerOpen
            ? `minmax(0, 1fr) 6px ${drawerWidth}px`
            : 'minmax(0, 1fr) 28px',
        }}
      >
        <main className="canvas-pane" ref={canvasPaneRef}>
          {/* Quick-add stage & Drag-and-drop / button reorder strip */}
          <div className="stage-strip">
            <form className="quick-add-form" onSubmit={addCustomStage}>
              <input
                type="text"
                className="text-input"
                placeholder="Add stage name (e.g. Security, Staging)..."
                value={newStageName}
                onChange={(e) => setNewStageName(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                + Stage
              </button>
            </form>

            {diagram.stages.length > 0 && (
              <div className="stage-chips" role="list" aria-label="Reorder stages">
                {diagram.stages.map((stage, idx) => {
                  const isSelected = stage.id === selectedStage?.id;
                  return (
                    <div
                      key={stage.id}
                      role="listitem"
                      draggable
                      onDragStart={() => setDraggedStageId(stage.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (draggedStageId) {
                          reorderStageByDrop(draggedStageId, stage.id);
                          setDraggedStageId(null);
                        }
                      }}
                      className={`stage-chip ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSelectedStageId(stage.id);
                        setInspectorTab((current) => inspectorTabAfterStageSelect(current));
                      }}
                    >
                      <button
                        type="button"
                        className="chip-arrow"
                        disabled={idx === 0}
                        title="Move stage left"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveStage(stage.id, -1);
                        }}
                      >
                        &larr;
                      </button>
                      <span className="chip-num">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="chip-name">{stage.title}</span>
                      <button
                        type="button"
                        className="chip-arrow"
                        disabled={idx === diagram.stages.length - 1}
                        title="Move stage right"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveStage(stage.id, 1);
                        }}
                      >
                        &rarr;
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DiagramCanvas
            diagram={diagram}
            selectedStageId={selectedStage?.id ?? null}
            onSelectStage={(id) => {
              setSelectedStageId(id);
              setInspectorTab((current) => inspectorTabAfterStageSelect(current));
              setDrawerOpen(true);
            }}
            svgRef={svgRef}
            logoUrl={logoDataUrl}
            zoomPercent={zoomPercent}
            onLayoutSize={handleLayoutSize}
          />
        </main>

        {/* Drag handle to resize inspector */}
        {drawerOpen && (
          <div
            className="drawer-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize inspector panel"
            onPointerDown={startResizingDrawer}
          />
        )}

        {/* Right inspector: edge chevron always available; body when open */}
        <aside
          className={`inspector ${drawerOpen ? 'is-open' : 'is-collapsed'}`}
          aria-label="Inspector panel"
        >
          <button
            type="button"
            className="drawer-edge-toggle"
            onClick={() => setDrawerOpen((open) => !open)}
            title={drawerOpen ? 'Collapse panel' : 'Expand panel'}
            aria-expanded={drawerOpen}
            aria-controls="inspector-panel"
          >
            <span className="drawer-edge-chevron" aria-hidden="true">
              {drawerOpen ? '›' : '‹'}
            </span>
          </button>

          {drawerOpen && (
          <div className="inspector-panel" id="inspector-panel">
          <div className="inspector-tabs">
            <button
              type="button"
              className={`tab-btn ${inspectorTab === 'diagram' ? 'is-active' : ''}`}
              onClick={() => setInspectorTab('diagram')}
            >
              Diagram
            </button>
            <button
              type="button"
              className={`tab-btn ${inspectorTab === 'stage' ? 'is-active' : ''}`}
              onClick={() => setInspectorTab('stage')}
            >
              Stage &amp; Tasks
            </button>
            <button
              type="button"
              className={`tab-btn ${inspectorTab === 'library' ? 'is-active' : ''}`}
              onClick={() => setInspectorTab('library')}
            >
              Library
            </button>
            <button
              type="button"
              className={`tab-btn ${inspectorTab === 'chat' ? 'is-active' : ''}`}
              onClick={() => setInspectorTab('chat')}
            >
              Chat
            </button>
          </div>

          <div className="inspector-body" hidden={!panelsReady}>
            {inspectorTab === 'diagram' && (
              <div className="inspector-section">
                <DrawerSection
                  id="diagram-header"
                  title="Diagram Header"
                  shut={sectionShut('diagram-header')}
                  onToggle={togglePanel}
                >
                <label className="field">
                  <span>Eyebrow</span>
                  <div className="logo-field">
                    {diagram.logoFile && logoDataUrl ? (
                      <img className="eyebrow-logo" src={logoDataUrl} alt="" />
                    ) : null}
                    <input
                      type="text"
                      className="text-input"
                      value={diagram.eyebrow}
                      onChange={(e) =>
                        setDiagram((prev) => ({ ...prev, eyebrow: e.target.value }))
                      }
                    />
                  </div>
                </label>
                <div className="logo-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    {diagram.logoFile ? 'Replace logo' : 'Upload logo'}
                  </button>
                  {diagram.logoFile && (
                    <button
                      type="button"
                      className="btn-danger-link"
                      onClick={() => {
                        setLogoDataUrl(null);
                        setDiagram((prev) => ({ ...prev, logoFile: undefined }));
                      }}
                    >
                      Remove
                    </button>
                  )}
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (!file.type.startsWith('image/')) {
                        notify('The logo needs to be an image.');
                        return;
                      }
                      const stored = storedIconName(file.name);
                      if (!stored) {
                        notify('The logo needs to be a PNG, JPEG, SVG, or WebP file.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        const result = typeof reader.result === 'string' ? reader.result : '';
                        if (!result.startsWith('data:image/')) {
                          notify('The logo needs to be an image.');
                          return;
                        }
                        void saveIcon(stored, result)
                          .then(() => {
                            setLogoDataUrl(result);
                            setDiagram((prev) => ({ ...prev, logoFile: stored }));
                            refreshIconNames();
                            notify(`Logo set to ${stored}`);
                          })
                          .catch((err: unknown) => {
                            notify(err instanceof Error ? err.message : 'Could not save that icon.');
                          });
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </div>
                {iconNames.length > 0 && (
                  <label className="field">
                    <span>Saved icons</span>
                    <select
                      className="text-input"
                      value={diagram.logoFile && iconNames.includes(diagram.logoFile) ? diagram.logoFile : ''}
                      onChange={(e) => {
                        const name = e.target.value;
                        if (!name) {
                          setLogoDataUrl(null);
                          setDiagram((prev) => ({ ...prev, logoFile: undefined }));
                          return;
                        }
                        setDiagram((prev) => ({ ...prev, logoFile: name }));
                        loadDiagramLogo(name, 'mine');
                      }}
                    >
                      <option value="">Choose a saved icon</option>
                      {iconNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <p className="field-hint">
                  {diagram.logoFile && !logoDataUrl
                    ? `${diagram.logoFile} is named on this diagram. Upload it or choose it from saved icons.`
                    : 'The logo is stored in your workspace. The diagram keeps the file name.'}
                </p>
                <label className="field">
                  <span>Title</span>
                  <input
                    type="text"
                    className="text-input"
                    value={diagram.title}
                    onChange={(e) =>
                      setDiagram((prev) => ({ ...prev, title: e.target.value }))
                    }
                  />
                </label>
                <label className="field">
                  <span>Lede</span>
                  <textarea
                    className="text-input"
                    rows={3}
                    value={diagram.lede}
                    onChange={(e) =>
                      setDiagram((prev) => ({ ...prev, lede: e.target.value }))
                    }
                  />
                </label>

                <p className="field-hint">
                  One name each. They sit at the lower right of the title when Key people is on.
                </p>
                <label className="field">
                  <span>Account Executive</span>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="AE"
                    value={diagram.accountTeam?.ae ?? ''}
                    onChange={(e) =>
                      setDiagram((prev) => ({
                        ...prev,
                        accountTeam: {
                          ...(prev.accountTeam ?? emptyAccountTeam()),
                          ae: e.target.value,
                        },
                      }))
                    }
                  />
                </label>
                <label className="field">
                  <span>Sales Engineer</span>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="SE"
                    value={diagram.accountTeam?.se ?? ''}
                    onChange={(e) =>
                      setDiagram((prev) => ({
                        ...prev,
                        accountTeam: {
                          ...(prev.accountTeam ?? emptyAccountTeam()),
                          se: e.target.value,
                        },
                      }))
                    }
                  />
                </label>
                <label className="field">
                  <span>Customer Success Manager</span>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="CSM"
                    value={diagram.accountTeam?.csm ?? ''}
                    onChange={(e) =>
                      setDiagram((prev) => ({
                        ...prev,
                        accountTeam: {
                          ...(prev.accountTeam ?? emptyAccountTeam()),
                          csm: e.target.value,
                        },
                      }))
                    }
                  />
                </label>

                <label className="field">
                  <span>Layout Wrap (Stages per Row)</span>
                  <select
                    className="select-input"
                    value={diagram.options.stagesPerRow ?? 'none'}
                    onChange={(e) => {
                      const val =
                        e.target.value === 'none' ? null : Number(e.target.value);
                      setDiagram((prev) => ({
                        ...prev,
                        options: { ...prev.options, stagesPerRow: val },
                      }));
                    }}
                  >
                    <option value="none">No wrap (single horizontal row)</option>
                    <option value="4">4 stages per row</option>
                    <option value="5">5 stages per row</option>
                    <option value="6">6 stages per row</option>
                  </select>
                </label>
                </DrawerSection>

                <hr className="rule" />

                <DrawerSection
                  id="feedback-loops"
                  title={`Feedback Loops (${diagram.feedbackLoops.length})`}
                  shut={sectionShut('feedback-loops')}
                  onToggle={togglePanel}
                  actions={
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={diagram.stages.length < 2}
                      onClick={addFeedbackLoop}
                    >
                      + Add Loop
                    </button>
                  }
                >
                {diagram.feedbackLoops.length === 0 ? (
                  <p className="empty-hint">
                    No feedback loops. Add at least two stages to connect a return arrow.
                  </p>
                ) : (
                  <div className="task-list">
                    {diagram.feedbackLoops.map((loop, loopIdx) => {
                      const dotColors = ['#405BFF', '#0EA5C6', '#7C5CFF', '#D97706'];
                      const dotColor = dotColors[loopIdx % dotColors.length];
                      return (
                      <div key={loop.id} className="task-card">
                        <div className="task-card-top">
                          <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: dotColor,
                                display: 'inline-block',
                              }}
                            />
                            Feedback Loop
                          </span>
                          <button
                            type="button"
                            className="btn-danger-link"
                            onClick={() => deleteFeedbackLoop(loop.id)}
                          >
                            &times;
                          </button>
                        </div>
                        <div className="field-row">
                          <label className="field">
                            <span>From stage</span>
                            <select
                              className="select-input"
                              value={loop.fromStageId}
                              onChange={(e) =>
                                updateFeedbackLoop(loop.id, {
                                  fromStageId: e.target.value,
                                })
                              }
                            >
                              {diagram.stages.map((s, idx) => (
                                <option key={s.id} value={s.id}>
                                  {String(idx + 1).padStart(2, '0')}: {s.title}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="field">
                            <span>To stage</span>
                            <select
                              className="select-input"
                              value={loop.toStageId}
                              onChange={(e) =>
                                updateFeedbackLoop(loop.id, {
                                  toStageId: e.target.value,
                                })
                              }
                            >
                              {diagram.stages.map((s, idx) => (
                                <option key={s.id} value={s.id}>
                                  {String(idx + 1).padStart(2, '0')}: {s.title}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <input
                          type="text"
                          className="text-input"
                          placeholder="Loop caption..."
                          value={loop.label}
                          onChange={(e) =>
                            updateFeedbackLoop(loop.id, { label: e.target.value })
                          }
                        />
                      </div>
                      );
                    })}
                  </div>
                )}
                </DrawerSection>

                <hr className="rule" />

                <DrawerSection
                  id="tag-library"
                  title={`Tag Library (${diagram.tags.length})`}
                  shut={sectionShut('tag-library')}
                  onToggle={togglePanel}
                >
                <p className="empty-hint">
                  Define reusable teams or phrases once, then cite them on capabilities or gates.
                </p>
                <form
                  className="tag-manager-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (createTag(newTagLabel)) {
                      setNewTagLabel('');
                    }
                  }}
                >
                  <input
                    type="text"
                    className="text-input"
                    placeholder="New tag (e.g. Checkout Team, SOC-2)..."
                    value={newTagLabel}
                    onChange={(e) => setNewTagLabel(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm">
                    + Tag
                  </button>
                </form>
                <div className="cap-grid">
                  {diagram.tags.map((tag) => (
                    <div key={tag.id} className="tag-manager-row">
                      <input
                        type="text"
                        className="text-input"
                        value={tag.label}
                        onChange={(e) => renameTag(tag.id, e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn-danger-link"
                        title="Delete tag"
                        onClick={() => deleteTag(tag.id)}
                      >
                        &times;
                      </button>
                    </div>
                  ))}
                </div>
                </DrawerSection>

                <hr className="rule" />

                <DrawerSection
                  id="people"
                  title={`People (${diagram.people.length})`}
                  shut={sectionShut('people')}
                  onToggle={togglePanel}
                >
                  <p className="empty-hint">
                    Names you can drop into Owner and User / Beneficiary. Press Return in one of those fields to add the name you just typed.
                  </p>
                  <form
                    className="tag-manager-row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (createPerson(newPersonLabel)) {
                        setNewPersonLabel('');
                      }
                    }}
                  >
                    <input
                      type="text"
                      className="text-input"
                      placeholder="New person (e.g. Engineer, QA, SRE)..."
                      value={newPersonLabel}
                      onChange={(e) => setNewPersonLabel(e.target.value)}
                    />
                    <button type="submit" className="btn btn-sm">
                      + Person
                    </button>
                  </form>
                  <div className="cap-grid">
                    {diagram.people.map((person) => (
                      <div key={person.id} className="tag-manager-row">
                        <input
                          type="text"
                          className="text-input"
                          value={person.label}
                          aria-label={`Person ${person.label}`}
                          onChange={(e) => renamePerson(person.id, e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn-danger-link"
                          title="Remove person"
                          aria-label={`Remove ${person.label || 'person'}`}
                          onClick={() => deletePerson(person.id)}
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                </DrawerSection>
              </div>
            )}

            {inspectorTab === 'stage' && !selectedStage && (
              <div className="inspector-section">
                <h2>No Stage Selected</h2>
                <p className="empty-hint">
                  Add a stage above or pick one from the Library tab to edit its details.
                </p>
              </div>
            )}

            {inspectorTab === 'stage' && selectedStage && (
              <div className="inspector-section">
                <DrawerSection
                  id="stage-details"
                  title="Stage Details"
                  shut={sectionShut('stage-details')}
                  onToggle={togglePanel}
                  actions={
                    <button
                      type="button"
                      className="btn-danger-link"
                      onClick={() => deleteStage(selectedStage.id)}
                    >
                      Delete stage
                    </button>
                  }
                >

                <label className="field">
                  <span>Title</span>
                  <input
                    type="text"
                    className="text-input"
                    value={selectedStage.title}
                    onChange={(e) =>
                      updateStage(selectedStage.id, (s) => ({
                        ...s,
                        title: e.target.value,
                      }))
                    }
                  />
                </label>

                <label className="field">
                  <span>Description</span>
                  <textarea
                    className="text-input"
                    rows={2}
                    value={selectedStage.description}
                    onChange={(e) =>
                      updateStage(selectedStage.id, (s) => ({
                        ...s,
                        description: e.target.value,
                      }))
                    }
                  />
                </label>

                <div className="field-row">
                  <label className="field">
                    <span>Owner</span>
                    <PersonField
                      placeholder="Who owns this stage?"
                      value={selectedStage.owner}
                      people={diagram.people}
                      onChange={(owner) =>
                        updateStage(selectedStage.id, (s) => ({
                          ...s,
                          owner,
                        }))
                      }
                      onCommit={(typed) =>
                        commitPersonField(typed, (owner) =>
                          updateStage(selectedStage.id, (s) => ({ ...s, owner }))
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    <span>User / Beneficiary</span>
                    <PersonField
                      placeholder="Who benefits?"
                      value={selectedStage.beneficiary}
                      people={diagram.people}
                      onChange={(beneficiary) =>
                        updateStage(selectedStage.id, (s) => ({
                          ...s,
                          beneficiary,
                        }))
                      }
                      onCommit={(typed) =>
                        commitPersonField(typed, (beneficiary) =>
                          updateStage(selectedStage.id, (s) => ({ ...s, beneficiary }))
                        )
                      }
                    />
                  </label>
                </div>

                {/* Gate / Approval between this stage and the next */}
                {hasNextStage && (
                  <div className="field">
                    <span>Gate / Approval After This Stage</span>
                    <div className="gate-radios">
                      {(['none', 'automated', 'manual'] as const).map((mode) => {
                        const currentMode = selectedStage.gateAfter?.type ?? 'none';
                        return (
                          <button
                            key={mode}
                            type="button"
                            className={`pill-toggle ${currentMode === mode ? 'is-on' : ''}`}
                            onClick={() => setStageGateType(selectedStage.id, mode)}
                          >
                            {mode === 'none'
                              ? 'None'
                              : mode === 'automated'
                                ? 'Automated'
                                : 'Manual'}
                          </button>
                        );
                      })}
                    </div>
                    {selectedStage.gateAfter && (
                      <div className="gate-details">
                        <input
                          type="text"
                          className="text-input"
                          placeholder="Gate label (e.g. CI checks, Change Board)"
                          value={selectedStage.gateAfter.label}
                          onChange={(e) =>
                            updateStage(selectedStage.id, (s) =>
                              s.gateAfter
                                ? {
                                    ...s,
                                    gateAfter: {
                                      ...s.gateAfter,
                                      label: e.target.value,
                                    },
                                  }
                                : s
                            )
                          }
                        />
                        <div className="cap-tags-picker" style={{ paddingLeft: 0 }}>
                          {diagram.tags.map((tag) => {
                            const isAttached =
                              selectedStage.gateAfter!.tagIds.includes(tag.id);
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                className={`tag-chip ${isAttached ? 'is-selected' : ''}`}
                                onClick={() =>
                                  toggleGateTag(selectedStage.id, tag.id)
                                }
                              >
                                {tag.label}
                              </button>
                            );
                          })}
                          <input
                            type="text"
                            className="tag-inline-input"
                            placeholder="+ cite tag"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const val = e.currentTarget.value;
                                if (val.trim()) {
                                  createAndAttachGateTag(selectedStage.id, val);
                                  e.currentTarget.value = '';
                                }
                              }
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                </DrawerSection>

                <hr className="rule" />

                <DrawerSection
                  id="tasks"
                  title={`Tasks (${selectedStage.tasks.length})`}
                  shut={sectionShut('tasks')}
                  onToggle={togglePanel}
                  actions={
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => addBlankTask(selectedStage.id)}
                    >
                      + Add Task
                    </button>
                  }
                >

                {selectedStage.tasks.length === 0 ? (
                  <p className="empty-hint">
                    No tasks yet. Add one above or pick from the Library tab.
                  </p>
                ) : (
                  <div className="task-list">
                    {selectedStage.tasks.map((task, taskIdx) => (
                      <div key={task.id} className="task-card">
                        <div className="task-card-top">
                          <input
                            type="text"
                            className="text-input task-title-input"
                            value={task.title}
                            placeholder="Task title"
                            onChange={(e) =>
                              updateTask(selectedStage.id, task.id, {
                                title: e.target.value,
                              })
                            }
                          />
                          <div className="task-move">
                            <button
                              type="button"
                              className="chip-arrow"
                              disabled={taskIdx === 0}
                              title="Move task up"
                              aria-label={`Move ${task.title || 'task'} up`}
                              onClick={() => moveTask(selectedStage.id, task.id, -1)}
                            >
                              &uarr;
                            </button>
                            <button
                              type="button"
                              className="chip-arrow"
                              disabled={taskIdx === selectedStage.tasks.length - 1}
                              title="Move task down"
                              aria-label={`Move ${task.title || 'task'} down`}
                              onClick={() => moveTask(selectedStage.id, task.id, 1)}
                            >
                              &darr;
                            </button>
                          </div>
                          <button
                            type="button"
                            className="btn-danger-link"
                            aria-label={`Delete ${task.title || 'task'}`}
                            onClick={() => deleteTask(selectedStage.id, task.id)}
                          >
                            &times;
                          </button>
                        </div>
                        <input
                          type="text"
                          className="text-input"
                          value={task.description}
                          placeholder="Short description"
                          onChange={(e) =>
                            updateTask(selectedStage.id, task.id, {
                              description: e.target.value,
                            })
                          }
                        />
                        <div className="field-row">
                          <PersonField
                            value={task.owner}
                            placeholder="Owner"
                            ariaLabel="Owner"
                            people={diagram.people}
                            onChange={(owner) =>
                              updateTask(selectedStage.id, task.id, { owner })
                            }
                            onCommit={(typed) =>
                              commitPersonField(typed, (owner) =>
                                updateTask(selectedStage.id, task.id, { owner })
                              )
                            }
                          />
                          <PersonField
                            value={task.beneficiary}
                            placeholder="User / Beneficiary"
                            ariaLabel="User / Beneficiary"
                            people={diagram.people}
                            onChange={(beneficiary) =>
                              updateTask(selectedStage.id, task.id, { beneficiary })
                            }
                            onCommit={(typed) =>
                              commitPersonField(typed, (beneficiary) =>
                                updateTask(selectedStage.id, task.id, { beneficiary })
                              )
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                </DrawerSection>

                <hr className="rule" />

                <DrawerSection
                  id="capabilities"
                  title="LaunchDarkly Capabilities & Citations"
                  shut={sectionShut('capabilities')}
                  onToggle={togglePanel}
                >
                  <div className="cap-grid">
                    {CAPABILITIES.map((cap) => {
                      const checked = selectedStage.capabilities.includes(cap.id);
                      const pillarEnabled =
                        diagram.options.enabledPillars[cap.pillar];
                      const rawStatus = selectedStage.capabilityStatus?.[cap.id] as
                        | string
                        | undefined;
                      const currentStatus: CapabilityStatus =
                        rawStatus === 'pov'
                          ? 'pov'
                          : rawStatus === 'aspirational' || rawStatus === 'next'
                            ? 'next'
                            : rawStatus === 'future'
                              ? 'future'
                              : rawStatus === 'out-of-scope'
                                ? 'out-of-scope'
                                : 'current';
                      const attachedTags =
                        selectedStage.capabilityCitations?.[cap.id] ?? [];
                      const povProgress = resolvePovProgress(
                        selectedStage.capabilityPov?.[cap.id]
                      );
                      const povTone = povProgressTone(povProgress);
                      return (
                        <div
                          key={cap.id}
                          className={`cap-item ${!pillarEnabled ? 'is-dimmed' : ''}`}
                        >
                          <label className="cap-item-head">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleStageCapability(selectedStage.id, cap.id)
                              }
                            />
                            <img
                              src={`/icons/${cap.icon}`}
                              alt=""
                              width={14}
                              height={14}
                            />
                            <span>{cap.name}</span>
                          </label>
                          {checked && (
                            <>
                              <div className="cap-status-row">
                                {(
                                  [
                                    { id: 'current', label: 'Current' },
                                    { id: 'pov', label: 'POV' },
                                    { id: 'next', label: 'Next' },
                                    { id: 'future', label: 'Future' },
                                    { id: 'out-of-scope', label: 'Not in scope' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    className={`status-btn ${
                                      currentStatus === opt.id ? 'is-active' : ''
                                    } ${
                                      opt.id === 'pov' && currentStatus === 'pov'
                                        ? povTone === 'done'
                                          ? 'is-done'
                                          : povTone === 'neutral'
                                            ? 'is-neutral'
                                            : 'is-flight'
                                        : opt.id === 'next'
                                          ? 'is-next'
                                          : opt.id === 'future'
                                            ? 'is-future'
                                            : opt.id === 'out-of-scope'
                                              ? 'is-out'
                                              : ''
                                    }`}
                                    onClick={() =>
                                      setCapabilityStatus(
                                        selectedStage.id,
                                        cap.id,
                                        opt.id
                                      )
                                    }
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                              {currentStatus === 'pov' && (
                                <div className="cap-status-row">
                                  {POV_PROGRESS_OPTIONS.map((opt) => {
                                    const tone = povProgressTone(opt.id);
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        className={`status-btn ${
                                          povProgress === opt.id ? 'is-active' : ''
                                        } ${
                                          tone === 'done'
                                            ? 'is-done'
                                            : tone === 'neutral'
                                              ? 'is-neutral'
                                              : 'is-flight'
                                        }`}
                                        onClick={() =>
                                          setCapabilityPov(selectedStage.id, cap.id, opt.id)
                                        }
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                              <div className="cap-tags-picker">
                                {diagram.tags.map((tag) => {
                                  const isAttached = attachedTags.includes(tag.id);
                                  return (
                                    <button
                                      key={tag.id}
                                      type="button"
                                      className={`tag-chip ${isAttached ? 'is-selected' : ''}`}
                                      onClick={() =>
                                        toggleCapabilityTag(
                                          selectedStage.id,
                                          cap.id,
                                          tag.id
                                        )
                                      }
                                    >
                                      {tag.label}
                                    </button>
                                  );
                                })}
                                <input
                                  type="text"
                                  className="tag-inline-input"
                                  placeholder="+ new tag"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const val = e.currentTarget.value;
                                      if (val.trim()) {
                                        createAndAttachTag(
                                          selectedStage.id,
                                          cap.id,
                                          val
                                        );
                                        e.currentTarget.value = '';
                                      }
                                    }
                                  }}
                                />
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </DrawerSection>

                <hr className="rule" />

                <DrawerSection
                  id="tools"
                  title="Integrations"
                  shut={sectionShut('tools')}
                  onToggle={togglePanel}
                >
                  <p className="field-hint">
                    Shown as a row at the bottom of the stage. Import fills this in.
                  </p>
                  <input
                    type="search"
                    className="text-input tool-search"
                    placeholder="Search integrations"
                    aria-label="Search integrations"
                    value={toolQuery}
                    onChange={(e) => setToolQuery(e.target.value)}
                  />
                  {visibleTools.length === 0 ? (
                    <p className="empty-hint">No integrations match.</p>
                  ) : (
                    <div className="tool-picker">
                      {visibleTools.map((tool) => {
                        const on = (selectedStage.toolIds ?? []).includes(tool.id);
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            className={`tool-pick ${on ? 'is-on' : ''}`}
                            title={tool.name}
                            aria-label={tool.name}
                            aria-pressed={on}
                            onClick={() => toggleStageTool(selectedStage.id, tool.id)}
                          >
                            <img src={toolIconPath(tool)} alt="" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </DrawerSection>
              </div>
            )}

            {inspectorTab === 'library' && (
              <div className="inspector-section">
                <DrawerSection
                  id="stage-library"
                  title="Stage Library"
                  shut={sectionShut('stage-library')}
                  onToggle={togglePanel}
                >
                <p className="empty-hint">Click to append a stage to your pipeline.</p>
                <div className="library-list">
                  {STAGE_TEMPLATES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className="library-item"
                      onClick={() => addStageFromTemplate(st.id)}
                    >
                      <div className="library-item-title">
                        <span>{st.name}</span>
                        <span className="badge">{st.category}</span>
                      </div>
                      <p className="library-item-desc">
                        {st.stage.description || 'Empty stage ready to customize.'}
                      </p>
                    </button>
                  ))}
                </div>
                </DrawerSection>

                <hr className="rule" />

                <DrawerSection
                  id="task-library"
                  title="Task Library"
                  shut={sectionShut('task-library')}
                  onToggle={togglePanel}
                >
                <p className="empty-hint">
                  {selectedStage
                    ? `Click to attach to "${selectedStage.title}".`
                    : 'Select a stage first to attach tasks.'}
                </p>
                <div className="library-list">
                  {TASK_TEMPLATES.map((tt) => (
                    <button
                      key={tt.id}
                      type="button"
                      className="library-item"
                      disabled={!selectedStage}
                      onClick={() =>
                        selectedStage && addTaskFromTemplate(selectedStage.id, tt.id)
                      }
                    >
                      <div className="library-item-title">
                        <span>{tt.name}</span>
                        <span className="badge">{tt.category}</span>
                      </div>
                      <p className="library-item-desc">
                        {tt.task.description || 'Empty task ready to customize.'}
                      </p>
                    </button>
                  ))}
                </div>
                </DrawerSection>
              </div>
            )}

            {inspectorTab === 'chat' && (
              <ChatPanel
                diagram={diagram}
                onApplyDiagram={(next) => {
                  setDiagram(next);
                  setSelectedStageId((prev) =>
                    next.stages.some((s) => s.id === prev)
                      ? prev
                      : next.stages[0]?.id ?? null
                  );
                }}
                onNotify={notify}
              />
            )}

          </div>
          </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default App;
