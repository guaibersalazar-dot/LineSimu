import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Play, Pause, Printer, RotateCcw, Upload, X } from 'lucide-react';
import {
  BASE_STATIONS,
  consolidateStationsToSingleSubtask,
  DEFAULT_SETTINGS,
  ensureStationSubtasks,
  syncStationFromSubtasks,
} from './data/stations';
import {
  OptimizationPlan,
  SimulationSettings,
  SimulationState,
  StationConfig,
  Subtask,
} from './types/simulation';
import {
  advanceSimulationByDuration,
  computeLineAnalytics,
  createInitialSimulationState,
  reconcileSimulationStations,
  syncSimulationTargets,
} from './utils/simulationEngine';
import { buildBottleneckOptimizationPlan } from './utils/optimizer';
import { AssemblyFloor } from './components/AssemblyFloor';
import { StationInspector } from './components/StationInspector';
import { YamazumiChart } from './components/YamazumiChart';
import { StationsTable } from './components/StationsTable';
import { BottleneckOptimizer } from './components/BottleneckOptimizer';
import { MotorcycleUnitSvg } from './components/MotorcycleUnitSvg';
import { PreAssemblyWorkspace } from './components/PreAssemblyWorkspace';
import { PreAssemblyChart } from './components/PreAssemblyChart';
import {
  ReportWorkspace,
  ReportWorkspaceHandle,
} from './components/ReportWorkspace';
import {
  AppliedPreAssemblySummary,
  PreAssemblyEvaluationResult,
  PreAssemblySettings,
  PreAssemblyStation,
} from './types/preAssembly';
import {
  evaluatePreAssemblyStaffing,
  formatDurationVerbose,
  loadPreAppliedSummary,
  loadPreSettings,
  loadPreStations,
  STORAGE_PRE_APPLIED_KEY,
  STORAGE_PRE_SETTINGS_KEY,
  STORAGE_PRE_STATIONS_KEY,
} from './data/preAssembly';
import {
  buildConfigExportPayload,
  downloadConfigJson,
  parseImportedConfigJson,
} from './utils/configBackup';

type WorkspaceTab =
  | 'floor'
  | 'yamazumi'
  | 'table'
  | 'optimizer'
  | 'preassembly'
  | 'report';

const STORAGE_STATIONS_KEY = 'motoline_stations_v2';
const STORAGE_SETTINGS_KEY = 'motoline_settings_v2';
const STORAGE_SIM_STATE_KEY = 'motoline_sim_state_v1';

function renumberStations(list: StationConfig[]): StationConfig[] {
  return list.map((st, idx) => ({
    ...st,
    id: idx + 1,
    code: `E${String(idx + 1).padStart(2, '0')}`,
  }));
}

function loadInitialStations(): StationConfig[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_STATIONS_KEY) ||
      localStorage.getItem('motoline_stations_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 1) {
        return renumberStations(parsed.map(ensureStationSubtasks));
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return BASE_STATIONS.map(ensureStationSubtasks);
}

function loadInitialSettings(): SimulationSettings {
  try {
    const raw =
      localStorage.getItem(STORAGE_SETTINGS_KEY) ||
      localStorage.getItem('motoline_settings_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        flowMode: 'synchronous',
        bufferCapacity: 0,
        stochasticVariability: false,
        preloadedLine: false,
        peakBalancingMode: Boolean(parsed?.peakBalancingMode),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_SETTINGS };
}

function loadInitialSimulationState(
  initialConfigs: StationConfig[],
  initialSettings: SimulationSettings
): SimulationState {
  try {
    const raw = localStorage.getItem(STORAGE_SIM_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SimulationState;
      if (
        parsed &&
        typeof parsed.simTimeSec === 'number' &&
        Array.isArray(parsed.stations) &&
        parsed.stations.length === initialConfigs.length &&
        Array.isArray(parsed.buffers) &&
        Array.isArray(parsed.recentCompletions)
      ) {
        return syncSimulationTargets(parsed, initialConfigs);
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return createInitialSimulationState(initialConfigs, initialSettings, true);
}

function formatSimClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const [configs, setConfigs] = useState<StationConfig[]>(loadInitialStations);
  const [settings, setSettings] = useState<SimulationSettings>(loadInitialSettings);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('floor');
  const [selectedStationId, setSelectedStationId] = useState<number>(5);
  const [tableZoneFilter, setTableZoneFilter] = useState<string>('Todas');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [previousConfigsSnapshot, setPreviousConfigsSnapshot] = useState<StationConfig[] | null>(
    null
  );
  const [appliedOptimizerPlan, setAppliedOptimizerPlan] = useState<OptimizationPlan | null>(
    null
  );

  const [preStations, setPreStations] = useState<PreAssemblyStation[]>(loadPreStations);
  const [preSettings, setPreSettings] = useState<PreAssemblySettings>(loadPreSettings);
  const [preAppliedSummary, setPreAppliedSummary] =
    useState<AppliedPreAssemblySummary | null>(loadPreAppliedSummary);

  const [simState, setSimState] = useState<SimulationState>(() =>
    loadInitialSimulationState(configs, settings)
  );

  // Persist user configuration changes locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STATIONS_KEY, JSON.stringify(configs));
    } catch {
      // Ignore quota errors
    }
  }, [configs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRE_STATIONS_KEY, JSON.stringify(preStations));
    } catch {
      // Ignore quota errors
    }
  }, [preStations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRE_SETTINGS_KEY, JSON.stringify(preSettings));
    } catch {
      // Ignore quota errors
    }
  }, [preSettings]);

  useEffect(() => {
    try {
      if (preAppliedSummary) {
        localStorage.setItem(
          STORAGE_PRE_APPLIED_KEY,
          JSON.stringify(preAppliedSummary)
        );
      } else {
        localStorage.removeItem(STORAGE_PRE_APPLIED_KEY);
      }
    } catch {
      // Ignore quota errors
    }
  }, [preAppliedSummary]);

  // Keep refs for simulation loop and throttled persistence without re-subscribing every frame
  const configsRef = useRef(configs);
  configsRef.current = configs;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const simStateRef = useRef(simState);
  simStateRef.current = simState;

  const persistSimState = useCallback((stateToSave: SimulationState) => {
    try {
      localStorage.setItem(STORAGE_SIM_STATE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore quota errors
    }
  }, []);

  useEffect(() => {
    setSimState((prev) => syncSimulationTargets(prev, configs));
  }, [configs]);

  // Persist simulation state periodically, on key transitions, and before tab hide/unload
  useEffect(() => {
    persistSimState(simStateRef.current);
  }, [simState.isRunning, simState.totalProduced, simState.stations.length, persistSimState]);

  useEffect(() => {
    const saveId = window.setInterval(() => {
      persistSimState(simStateRef.current);
    }, 1000);
    const onSaveNow = () => {
      persistSimState(simStateRef.current);
    };
    window.addEventListener('beforeunload', onSaveNow);
    window.addEventListener('pagehide', onSaveNow);
    document.addEventListener('visibilitychange', onSaveNow);
    return () => {
      window.clearInterval(saveId);
      window.removeEventListener('beforeunload', onSaveNow);
      window.removeEventListener('pagehide', onSaveNow);
      document.removeEventListener('visibilitychange', onSaveNow);
    };
  }, [persistSimState]);

  useEffect(() => {
    if (!simState.isRunning) return;

    let rafId = 0;
    let lastWallMs = Date.now();

    const advanceFromWallClock = () => {
      const nowMs = Date.now();
      const realDtSec = Math.max(0, (nowMs - lastWallMs) / 1000);
      if (realDtSec < 0.004) return;
      lastWallMs = nowMs;
      const dtSimSec = realDtSec * settingsRef.current.speedMultiplier;

      setSimState((prev) =>
        advanceSimulationByDuration(
          prev,
          configsRef.current,
          settingsRef.current,
          dtSimSec
        )
      );
    };

    const tickRaf = () => {
      advanceFromWallClock();
      rafId = requestAnimationFrame(tickRaf);
    };

    // Keeps advancing simulation even when browser tab is in the background
    const intervalId = window.setInterval(() => {
      advanceFromWallClock();
    }, 250);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        advanceFromWallClock();
      }
    };

    rafId = requestAnimationFrame(tickRaf);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [simState.isRunning]);

  const analytics = useMemo(
    () => computeLineAnalytics(configs, settings),
    [configs, settings]
  );

  const reportWorkspaceRef = useRef<ReportWorkspaceHandle | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingPrintRequest, setPendingPrintRequest] = useState(false);
  const [configImportVersion, setConfigImportVersion] = useState(0);
  const [configNotice, setConfigNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const clearPrintRequest = useCallback(() => {
    setPendingPrintRequest(false);
  }, []);

  const handleToggleRun = useCallback(() => {
    setSimState((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  }, []);

  const handlePrintReport = useCallback(() => {
    if (activeTab === 'report' && reportWorkspaceRef.current) {
      reportWorkspaceRef.current.openPrintDialog();
      return;
    }
    setActiveTab('report');
    setPendingPrintRequest(true);
  }, [activeTab]);

  const handleExportConfig = useCallback(() => {
    const payload = buildConfigExportPayload({
      activeTab,
      selectedStationId,
      settings,
      stations: configs,
      previousConfigsSnapshot,
      appliedOptimizerPlan,
      preStations,
      preSettings,
      preAppliedSummary,
    });
    downloadConfigJson(payload);
    setConfigNotice({
      type: 'success',
      message: `Configuración exportada (${configs.length} estaciones con validaciones de bloqueo y cambio de lado, ${preStations.length} de Pre-Ensamble con simetría y resultados).`,
    });
  }, [
    activeTab,
    selectedStationId,
    settings,
    configs,
    previousConfigsSnapshot,
    appliedOptimizerPlan,
    preStations,
    preSettings,
    preAppliedSummary,
  ]);

  const handleTriggerImport = useCallback(() => {
    importFileInputRef.current?.click();
  }, []);

  const handleImportFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const imported = parseImportedConfigJson(text);

        setConfigs(imported.stations);
        setSettings(imported.settings);
        setPreviousConfigsSnapshot(imported.previousConfigsSnapshot);
        setAppliedOptimizerPlan(imported.appliedOptimizerPlan);
        setPreStations(imported.preStations);
        setPreSettings(imported.preSettings);
        setPreAppliedSummary(imported.preAppliedSummary);
        setSelectedStationId(imported.selectedStationId);
        if (imported.activeTab) {
          setActiveTab(imported.activeTab);
        }
        setSimState((prev) =>
          createInitialSimulationState(
            imported.stations,
            imported.settings,
            prev.isRunning
          )
        );
        setConfigImportVersion((v) => v + 1);
        setConfigNotice({
          type: 'success',
          message: `Configuración importada correctamente: ${imported.stations.length} estaciones principales y ${imported.preStations.length} estaciones de Pre-Ensamble cargadas.`,
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el archivo de configuración.';
        setConfigNotice({
          type: 'error',
          message: msg,
        });
      }
    },
    []
  );

  const handleResetSimulation = useCallback(
    (nextConfigs = configs, nextSettings = settings) => {
      const cleanSettings: SimulationSettings = {
        ...nextSettings,
        flowMode: 'synchronous',
        bufferCapacity: 0,
        preloadedLine: false,
        stochasticVariability: false,
      };
      setSimState((prev) =>
        createInitialSimulationState(nextConfigs, cleanSettings, prev.isRunning)
      );
    },
    [configs, settings]
  );

  const handleUpdateStation = useCallback(
    (id: number, patch: Partial<StationConfig>) => {
      setConfigs((prev) =>
        prev.map((st) => (st.id === id ? { ...st, ...patch } : st))
      );
    },
    []
  );

  const handleAddSubtask = useCallback(
    (
      stationId: number,
      side: 'left' | 'right',
      name: string,
      timeSec: number,
      canSwitchSide = true,
      lockedToStation = false
    ) => {
      const newSub: Subtask = {
        id: `sub-${stationId}-${side}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        name,
        timeSec: Math.max(1, Math.round(timeSec)),
        canSwitchSide,
        lockedToStation,
      };
      setConfigs((prev) =>
        prev.map((st) => {
          if (st.id !== stationId) return st;
          const targetList = side === 'left' ? st.leftSubtasks : st.rightSubtasks;
          if (settingsRef.current.peakBalancingMode && targetList.length >= 1) {
            return st;
          }
          const updated =
            side === 'left'
              ? { ...st, leftSubtasks: [...st.leftSubtasks, newSub] }
              : { ...st, rightSubtasks: [...st.rightSubtasks, newSub] };
          return syncStationFromSubtasks(updated);
        })
      );
    },
    []
  );

  const handleUpdateSubtask = useCallback(
    (
      stationId: number,
      side: 'left' | 'right',
      subtaskId: string,
      patch: Partial<Subtask>
    ) => {
      setConfigs((prev) =>
        prev.map((st) => {
          if (st.id !== stationId) return st;
          const list = (side === 'left' ? st.leftSubtasks : st.rightSubtasks).map(
            (s) => (s.id === subtaskId ? { ...s, ...patch } : s)
          );
          const updated =
            side === 'left'
              ? { ...st, leftSubtasks: list }
              : { ...st, rightSubtasks: list };
          return syncStationFromSubtasks(updated);
        })
      );
    },
    []
  );

  const handleDeleteSubtask = useCallback(
    (stationId: number, side: 'left' | 'right', subtaskId: string) => {
      setConfigs((prev) =>
        prev.map((st) => {
          if (st.id !== stationId) return st;
          const src = side === 'left' ? st.leftSubtasks : st.rightSubtasks;
          if (src.length === 0) return st;
          const list = src.filter((s) => s.id !== subtaskId);
          const updated =
            side === 'left'
              ? { ...st, leftSubtasks: list }
              : { ...st, rightSubtasks: list };
          return syncStationFromSubtasks(updated);
        })
      );
    },
    []
  );

  const handleMoveSubtaskSide = useCallback(
    (stationId: number, fromSide: 'left' | 'right', subtaskId: string) => {
      setConfigs((prev) =>
        prev.map((st) => {
          if (st.id !== stationId) return st;
          const src = [...(fromSide === 'left' ? st.leftSubtasks : st.rightSubtasks)];
          const dst = [...(fromSide === 'left' ? st.rightSubtasks : st.leftSubtasks)];
          if (settingsRef.current.peakBalancingMode && dst.length >= 1) {
            return st;
          }
          const idx = src.findIndex((s) => s.id === subtaskId);
          if (idx < 0 || !src[idx].canSwitchSide) return st;
          const [moved] = src.splice(idx, 1);
          dst.push(moved);
          const updated =
            fromSide === 'left'
              ? { ...st, leftSubtasks: src, rightSubtasks: dst }
              : { ...st, leftSubtasks: dst, rightSubtasks: src };
          return syncStationFromSubtasks(updated);
        })
      );
    },
    []
  );

  const handleMoveSubtaskStation = useCallback(
    (
      fromStationId: number,
      toStationId: number,
      side: 'left' | 'right',
      subtaskId: string
    ) => {
      if (
        toStationId < 1 ||
        toStationId > configsRef.current.length ||
        fromStationId === toStationId
      ) {
        return;
      }
      setConfigs((prev) => {
        const fromSt = prev.find((s) => s.id === fromStationId);
        const toSt = prev.find((s) => s.id === toStationId);
        if (!fromSt || !toSt) return prev;
        const dstCheck = side === 'left' ? toSt.leftSubtasks : toSt.rightSubtasks;
        if (settingsRef.current.peakBalancingMode && dstCheck.length >= 1) {
          return prev;
        }
        const src = side === 'left' ? fromSt.leftSubtasks : fromSt.rightSubtasks;
        const moved = src.find((s) => s.id === subtaskId);
        if (!moved || moved.lockedToStation) return prev;

        return prev.map((st) => {
          if (st.id === fromStationId) {
            const nextSrc = (
              side === 'left' ? st.leftSubtasks : st.rightSubtasks
            ).filter((s) => s.id !== subtaskId);
            return syncStationFromSubtasks(
              side === 'left'
                ? { ...st, leftSubtasks: nextSrc }
                : { ...st, rightSubtasks: nextSrc }
            );
          }
          if (st.id === toStationId) {
            const nextDst = [
              ...(side === 'left' ? st.leftSubtasks : st.rightSubtasks),
              { ...moved },
            ];
            return syncStationFromSubtasks(
              side === 'left'
                ? { ...st, leftSubtasks: nextDst }
                : { ...st, rightSubtasks: nextDst }
            );
          }
          return st;
        });
      });
    },
    []
  );

  const handleAddStation = useCallback(
    (name: string, zone: string) => {
      const nextNum = configsRef.current.length + 1;
      const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const singleSubtaskOnly = Boolean(settingsRef.current.peakBalancingMode);
      const newStation = syncStationFromSubtasks({
        id: nextNum,
        code: `E${String(nextNum).padStart(2, '0')}`,
        name,
        zone,
        leftTask: '',
        rightTask: '',
        leftTimeSec: 24,
        rightTimeSec: 24,
        leftSubtasks: singleSubtaskOnly
          ? [
              {
                id: `sub-new-${uid}-l1`,
                name: 'Operación lado izquierdo',
                timeSec: 24,
                canSwitchSide: true,
              },
            ]
          : [
              {
                id: `sub-new-${uid}-l1`,
                name: 'Operación lado izquierdo',
                timeSec: 14,
                canSwitchSide: true,
              },
              {
                id: `sub-new-${uid}-l2`,
                name: 'Verificación de par izquierdo',
                timeSec: 10,
                canSwitchSide: true,
              },
            ],
        rightSubtasks: singleSubtaskOnly
          ? [
              {
                id: `sub-new-${uid}-r1`,
                name: 'Operación lado derecho',
                timeSec: 24,
                canSwitchSide: true,
              },
            ]
          : [
              {
                id: `sub-new-${uid}-r1`,
                name: 'Operación lado derecho',
                timeSec: 14,
                canSwitchSide: true,
              },
              {
                id: `sub-new-${uid}-r2`,
                name: 'Verificación de par derecho',
                timeSec: 10,
                canSwitchSide: true,
              },
            ],
        leftEfficiency: 1,
        rightEfficiency: 1,
        kaizenBoost: false,
      });

      const nextConfigs = renumberStations([...configsRef.current, newStation]);
      setConfigs(nextConfigs);
      setSelectedStationId(nextConfigs.length);
      setSimState((prev) => reconcileSimulationStations(prev, nextConfigs));
    },
    []
  );

  const handleDeleteStation = useCallback(
    (id: number) => {
      if (configsRef.current.length <= 1) return;
      const filtered = configsRef.current.filter((st) => st.id !== id);
      const nextConfigs = renumberStations(filtered);
      setConfigs(nextConfigs);
      setSelectedStationId((prevSel) => {
        if (prevSel === id) {
          return Math.min(id, nextConfigs.length);
        }
        if (prevSel > id) {
          return prevSel - 1;
        }
        return Math.min(prevSel, nextConfigs.length);
      });
      setSimState((prev) => reconcileSimulationStations(prev, nextConfigs));
    },
    []
  );

  const handleApplyOptimizerPlan = useCallback(
    (appliedPlan: OptimizationPlan) => {
      const nextConfigs = appliedPlan.proposedStations.map(ensureStationSubtasks);
      setPreviousConfigsSnapshot(
        configs.map((s) => ({
          ...s,
          leftSubtasks: s.leftSubtasks.map((t) => ({ ...t })),
          rightSubtasks: s.rightSubtasks.map((t) => ({ ...t })),
        }))
      );
      setAppliedOptimizerPlan(appliedPlan);
      setConfigs(nextConfigs);
      setSelectedStationId((prevSel) => Math.min(prevSel, nextConfigs.length));
      setSimState((prev) => reconcileSimulationStations(prev, nextConfigs));
    },
    [configs]
  );

  const handleRevertOptimizerPlan = useCallback(() => {
    if (!previousConfigsSnapshot) return;
    setConfigs(previousConfigsSnapshot);
    setSelectedStationId((prevSel) =>
      Math.min(prevSel, previousConfigsSnapshot.length)
    );
    setSimState((prev) =>
      reconcileSimulationStations(prev, previousConfigsSnapshot)
    );
    setPreviousConfigsSnapshot(null);
    setAppliedOptimizerPlan(null);
  }, [previousConfigsSnapshot]);

  const handleTogglePeakBalancing = useCallback((enabled: boolean) => {
    setSettings((prev) => ({ ...prev, peakBalancingMode: enabled }));
    if (enabled) {
      const consolidated = consolidateStationsToSingleSubtask(
        configsRef.current
      );
      setConfigs(consolidated);
      setSimState((prev) => reconcileSimulationStations(prev, consolidated));
      setPreviousConfigsSnapshot(null);
      setAppliedOptimizerPlan(null);
    }
  }, []);

  const liveThroughputPerHour = useMemo(() => {
    if (simState.recentCompletions.length < 2) {
      return analytics.theoreticalThroughputPerHour;
    }
    const avgInterval =
      simState.recentCompletions.reduce((acc, c) => acc + c.cycleIntervalSec, 0) /
      simState.recentCompletions.length;
    return avgInterval > 0 ? 3600 / avgInterval : analytics.theoreticalThroughputPerHour;
  }, [simState.recentCompletions, analytics.theoreticalThroughputPerHour]);

  const beforeOptimizerAnalytics = useMemo(
    () =>
      previousConfigsSnapshot
        ? computeLineAnalytics(previousConfigsSnapshot, settings)
        : null,
    [previousConfigsSnapshot, settings]
  );

  const optimizerPlan = useMemo(
    () => buildBottleneckOptimizationPlan(configs, settings),
    [configs, settings]
  );

  const sharedYamazumiMaxY = useMemo(() => {
    if (!beforeOptimizerAnalytics) return undefined;
    return Math.max(
      settings.taktTimeSec + 10,
      beforeOptimizerAnalytics.effectiveSystemCycleSec + 8,
      analytics.effectiveSystemCycleSec + 8,
      60
    );
  }, [beforeOptimizerAnalytics, settings.taktTimeSec, analytics.effectiveSystemCycleSec]);

  const preAssemblyComparison = useMemo(() => {
    const hasAppliedChanges = Boolean(
      preAppliedSummary && preAppliedSummary.changes.length > 0
    );

    let initialEval = evaluatePreAssemblyStaffing(preStations, preSettings);
    let finalEval: PreAssemblyEvaluationResult;

    if (hasAppliedChanges && preAppliedSummary) {
      const beforePeopleById = new Map(
        preAppliedSummary.changes.map((chg) => [chg.stationId, chg.beforePeople])
      );
      const initialStations = preStations.map((st) => {
        const prevPeople = beforePeopleById.get(st.id);
        return prevPeople !== undefined
          ? { ...st, assignedPeople: prevPeople }
          : st;
      });
      initialEval = evaluatePreAssemblyStaffing(initialStations, preSettings);
      finalEval = evaluatePreAssemblyStaffing(preStations, preSettings);
    } else {
      const projectedStations = preStations.map((st, idx) => ({
        ...st,
        assignedPeople:
          initialEval.stations[idx]?.requiredPeople ?? st.assignedPeople,
      }));
      finalEval = evaluatePreAssemblyStaffing(projectedStations, preSettings);
    }

    const maxEstMin = Math.max(
      initialEval.targetTimeSec / 60,
      ...initialEval.stations.map((s) => s.estimatedTotalSec / 60),
      ...finalEval.stations.map((s) => s.estimatedTotalSec / 60)
    );
    const sharedMaxYMin = Math.max(10, Math.ceil((maxEstMin * 1.18) / 10) * 10);

    return {
      hasAppliedChanges,
      initialEval,
      finalEval,
      sharedMaxYMin,
    };
  }, [preStations, preSettings, preAppliedSummary]);

  const selectedStation = configs[selectedStationId - 1] ?? configs[0];
  const selectedRuntime = simState.stations[selectedStationId - 1] ?? simState.stations[0];
  const selectedAnalytics = analytics.stations[selectedStationId - 1] ?? analytics.stations[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="print-hidden sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-6 py-3.5 xl:gap-6">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('floor');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Prologin
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-3.5 xl:gap-4 text-[13px] xl:text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('floor')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'floor'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Simulación en Tiempo Real
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('optimizer')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'optimizer'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Balance de Línea
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preassembly')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'preassembly'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Pre-Ensamble
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('yamazumi')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'yamazumi'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Grafico
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('table')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'table'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Ensamble
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'report'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Informe
            </button>
          </nav>

          {/* Zone 3: Header Actions */}
          <div className="flex items-start gap-2 shrink-0 xl:items-center">
            <input
              ref={importFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportFileChange(e)}
              className="hidden"
              aria-label="Seleccionar archivo de configuración JSON"
            />
            <div className="flex flex-col items-stretch gap-1.5 xl:flex-row xl:items-center">
              <button
                type="button"
                onClick={handlePrintReport}
                className="flex items-center justify-center gap-2 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir Informe
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTriggerImport}
                  title="Importar configuración completa (.json)"
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 xl:py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Importar
                </button>
                <button
                  type="button"
                  onClick={handleExportConfig}
                  title="Exportar toda la configuración y resultados (.json)"
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 xl:py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleRun}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
                simState.isRunning
                  ? 'bg-slate-900 hover:bg-slate-800'
                  : 'bg-sky-700 hover:bg-sky-800'
              }`}
            >
              {simState.isRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pausar Simulación
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Iniciar Simulación
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-6 py-5">
        {/* Mobile Tab Switcher */}
        <div className="print-hidden flex lg:hidden items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1">
          {(
            [
              ['floor', 'Simulación en Tiempo Real'],
              ['optimizer', 'Balance de Línea'],
              ['preassembly', 'Pre-Ensamble'],
              ['yamazumi', 'Grafico'],
              ['table', 'Ensamble'],
              ['report', 'Informe'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                activeTab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {configNotice && (
          <div
            role="status"
            className={`print-hidden flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
              configNotice.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span>{configNotice.message}</span>
            <button
              type="button"
              onClick={() => setConfigNotice(null)}
              className="rounded p-1 hover:bg-black/5"
              aria-label="Cerrar notificación"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'preassembly' ? (
          <PreAssemblyWorkspace
            key={`pre-${configImportVersion}`}
            stations={preStations}
            settings={preSettings}
            appliedSummary={preAppliedSummary}
            onChangeStations={setPreStations}
            onChangeSettings={setPreSettings}
            onChangeAppliedSummary={setPreAppliedSummary}
          />
        ) : activeTab === 'report' ? (
          <ReportWorkspace
            ref={reportWorkspaceRef}
            analytics={analytics}
            beforeOptimizerAnalytics={beforeOptimizerAnalytics}
            optimizerPlan={optimizerPlan}
            appliedOptimizerPlan={appliedOptimizerPlan}
            beforeStations={previousConfigsSnapshot ?? configs}
            settings={settings}
            liveThroughputPerHour={liveThroughputPerHour}
            totalProduced={simState.totalProduced}
            simTimeSec={simState.simTimeSec}
            preStations={preStations}
            preSettings={preSettings}
            preAppliedSummary={preAppliedSummary}
            pendingPrintRequest={pendingPrintRequest}
            onClearPrintRequest={clearPrintRequest}
          />
        ) : (
          <>
        {/* Full-Width 8-Card KPI Strip (4x2 on desktop, 2x4 on mobile) */}
        <section
          aria-label="Indicadores de eficiencia de la línea"
          className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4"
        >
          <div className="bg-white p-4">
            <div className="text-xs text-slate-500">Cuello de Botella Actual</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`font-mono text-2xl font-semibold tabular-nums ${
                  analytics.stationsOverTakt > 0 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {analytics.effectiveSystemCycleSec.toFixed(1)} s
              </span>
              {analytics.stationsOverTakt > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedStationId(analytics.bottleneckStationId)}
                  className="truncate font-mono text-xs font-semibold text-rose-700 hover:underline"
                >
                  {analytics.bottleneckCode} · {analytics.bottleneckName}
                  {analytics.stationsOverTakt > 1
                    ? ` (+${analytics.stationsOverTakt - 1})`
                    : ''}
                </button>
              ) : (
                <span className="truncate font-mono text-xs font-medium text-emerald-700">
                  Sin cuello (&le; Takt)
                </span>
              )}
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-xs text-slate-500">
              Cumplimiento Takt ({settings.taktTimeSec} s)
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`font-mono text-2xl font-semibold tabular-nums ${
                  analytics.meetsTakt ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {analytics.meetsTakt ? 'Cumple Takt' : 'Sobrepasa Takt'}
              </span>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {analytics.taktMarginSec >= 0 ? '+' : ''}
                {analytics.taktMarginSec.toFixed(1)} s
              </span>
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-xs text-slate-500">Cadencia de Producción</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {liveThroughputPerHour.toFixed(1)} u/h
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Meta {analytics.taktThroughputPerHour.toFixed(1)} u/h
              </span>
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-xs text-slate-500">Unidades Terminadas · Reloj</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {simState.totalProduced} motos
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {formatSimClock(simState.simTimeSec)}
              </span>
            </div>
          </div>

          <div
            className="bg-white p-4"
            title={`Tiempo total de trabajo (${analytics.totalWorkContentSec.toFixed(1)} s) ÷ (${configs.length} estaciones × 2 personas × ${analytics.effectiveSystemCycleSec.toFixed(1)} s ciclo)`}
          >
            <div className="text-xs text-slate-500">
              Eficiencia Real de la Línea
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics.lineEfficiencyPct.toFixed(1)}%
              </span>
              <span className="truncate font-mono text-xs text-slate-500 tabular-nums">
                {configs.length} est. · {analytics.totalOperators} personas
              </span>
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-xs text-slate-500">Tiempo Total de Trabajo</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics.totalWorkContentSec.toFixed(1)} s
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {(analytics.totalWorkContentSec / 60).toFixed(2)} min
              </span>
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-xs text-slate-500">Tiempo de Ocio</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics.totalIdleTimeSec.toFixed(1)} s
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {analytics.idleTimePct.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-xs text-slate-500">
              Eficiencia Post-Optimizador
            </div>
            {previousConfigsSnapshot && beforeOptimizerAnalytics ? (
              (() => {
                const effDelta =
                  analytics.lineEfficiencyPct -
                  beforeOptimizerAnalytics.lineEfficiencyPct;
                return (
                  <div className="mt-1 flex items-baseline gap-2">
                    <span
                      className={`font-mono text-2xl font-semibold tabular-nums ${
                        effDelta > 0 ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {analytics.lineEfficiencyPct.toFixed(1)}%
                    </span>
                    <span className="truncate font-mono text-xs font-medium text-emerald-700 tabular-nums">
                      Aplicada ({effDelta >= 0 ? '+' : ''}
                      {effDelta.toFixed(1)}%)
                    </span>
                  </div>
                );
              })()
            ) : (
              (() => {
                const projectedEff =
                  optimizerPlan.afterAnalytics.lineEfficiencyPct;
                const projectedDelta =
                  projectedEff - analytics.lineEfficiencyPct;
                return (
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {projectedEff.toFixed(1)}%
                    </span>
                    <span className="truncate font-mono text-xs text-slate-500 tabular-nums">
                      {optimizerPlan.moves.length > 0
                        ? `Proyectada (${projectedDelta >= 0 ? '+' : ''}${projectedDelta.toFixed(1)}%)`
                        : 'Sin cambios'}
                    </span>
                  </div>
                );
              })()
            )}
          </div>
        </section>

        {/* Workspace Control Toolbar */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>Takt Objetivo:</span>
              <input
                type="range"
                min={28}
                max={120}
                step={1}
                value={settings.taktTimeSec}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    taktTimeSec: Number(e.target.value),
                  }))
                }
                className="w-28 accent-sky-600"
              />
              <span className="w-12 whitespace-nowrap font-mono font-semibold text-slate-900 tabular-nums">
                {settings.taktTimeSec} s
              </span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span>Transferencia:</span>
              <input
                type="range"
                min={0.5}
                max={6}
                step={0.5}
                value={settings.transferTimeSec}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    transferTimeSec: Number(e.target.value),
                  }))
                }
                className="w-20 accent-sky-600"
              />
              <span className="w-10 font-mono font-semibold text-slate-900 tabular-nums">
                {settings.transferTimeSec.toFixed(1)} s
              </span>
            </label>

            <span className="text-xs font-medium text-slate-600">
              Modo: Síncrono
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {[1, 2, 4, 10, 20].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({ ...prev, speedMultiplier: spd }))
                  }
                  className={`rounded-md px-2 py-1 font-mono text-xs font-medium transition-colors ${
                    settings.speedMultiplier === spd
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {spd}×
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleResetSimulation()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar
            </button>
          </div>
        </section>

        {/* Main Workspace Split: Stage (Left) + Dual Station Inspector (Right) */}
        <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[1fr_360px]">
          <div className="min-w-0 space-y-4">
            {activeTab === 'floor' && (
              <>
                <AssemblyFloor
                  configs={configs}
                  simState={simState}
                  analytics={analytics}
                  settings={settings}
                  selectedStationId={selectedStationId}
                  onSelectStation={setSelectedStationId}
                />

                {/* Compact Live Production Log & Quick Optimization Banner */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Registro de Salida
                      </h3>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        Total: {simState.totalProduced} motos
                      </span>
                    </div>
                    {simState.recentCompletions.length === 0 ? (
                      <p className="py-4 text-xs text-slate-500">
                        Esperando finalización de la primera motocicleta en {configs[configs.length - 1]?.code ?? 'la última estación'}...
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {simState.recentCompletions
                          .slice(-8)
                          .reverse()
                          .map((log) => {
                            const isFirstUnit = log.unitId === 1;
                            const formattedTime = isFirstUnit
                              ? `${(log.cycleIntervalSec / 60).toFixed(2)} min`
                              : `${log.cycleIntervalSec.toFixed(1)} s`;
                            const tooltipTime = isFirstUnit
                              ? `${(log.cycleIntervalSec / 60).toFixed(2)} minutos`
                              : `${log.cycleIntervalSec.toFixed(1)} segundos`;
                            return (
                              <div
                                key={log.unitId}
                                title={`Motocicleta #${log.unitId} terminada en ${tooltipTime}`}
                                className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/80 px-2 py-2"
                              >
                                <MotorcycleUnitSvg stage={20} unitId={log.unitId} />
                                <div className="font-mono text-[11px] tabular-nums text-slate-700">
                                  <span className="font-semibold text-slate-900">
                                    #{log.unitId}
                                  </span>
                                  <span className="mx-1 text-slate-400">·</span>
                                  <span>{formattedTime}</span>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Diagnóstico de Restricción
                      </h3>
                      {analytics.stationsOverTakt > 0 ? (
                        <p className="mt-1 text-xs text-slate-600">
                          Hay{' '}
                          <span className="font-mono font-semibold text-rose-700 tabular-nums">
                            {analytics.stationsOverTakt}
                          </span>{' '}
                          {analytics.stationsOverTakt === 1
                            ? 'estación cuello de botella'
                            : 'estaciones cuello de botella'}{' '}
                          por encima del Takt de {settings.taktTimeSec} s; la mayor restricción está en{' '}
                          <span className="font-mono font-semibold text-rose-700">
                            {analytics.bottleneckCode} ({analytics.bottleneckName})
                          </span>{' '}
                          con{' '}
                          <span className="font-mono font-semibold text-rose-700 tabular-nums">
                            {analytics.effectiveSystemCycleSec.toFixed(1)} s/moto
                          </span>
                          .
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-emerald-800">
                          Ninguna estación supera el Takt objetivo de {settings.taktTimeSec} s. Ciclo máximo actual:{' '}
                          <span className="font-mono font-semibold tabular-nums">
                            {analytics.effectiveSystemCycleSec.toFixed(1)} s/moto
                          </span>
                          .
                        </p>
                      )}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('optimizer')}
                        className="rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap"
                      >
                        Optimizar con Subtareas
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('table')}
                        className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Editar Estaciones y Subtareas
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'yamazumi' && (
              <div className="space-y-4">
                {beforeOptimizerAnalytics ? (
                  <>
                    <YamazumiChart
                      analytics={beforeOptimizerAnalytics}
                      settings={settings}
                      selectedStationId={selectedStationId}
                      onSelectStation={(id) =>
                        setSelectedStationId(Math.min(id, configs.length))
                      }
                      maxYOverride={sharedYamazumiMaxY}
                      title={`Gráfico Original (Antes de Optimizar) — ${beforeOptimizerAnalytics.stations.length} ${
                        beforeOptimizerAnalytics.stations.length === 1
                          ? 'Estación'
                          : 'Estaciones'
                      }`}
                      subtitle={`Referencia previa al plan de mejora · Ciclo del sistema: ${beforeOptimizerAnalytics.effectiveSystemCycleSec.toFixed(1)} s · Eficiencia: ${beforeOptimizerAnalytics.lineEfficiencyPct.toFixed(1)}% · Estaciones sobre Takt: ${beforeOptimizerAnalytics.stationsOverTakt}`}
                    />
                    <YamazumiChart
                      analytics={analytics}
                      settings={settings}
                      selectedStationId={selectedStationId}
                      onSelectStation={setSelectedStationId}
                      maxYOverride={sharedYamazumiMaxY}
                      title={`Gráfico Optimizado (Plan Aplicado) — ${analytics.stations.length} ${
                        analytics.stations.length === 1
                          ? 'Estación'
                          : 'Estaciones'
                      }`}
                      subtitle={`Resultado después de aplicar el plan de mejora · Ciclo del sistema: ${analytics.effectiveSystemCycleSec.toFixed(1)} s · Eficiencia: ${analytics.lineEfficiencyPct.toFixed(1)}% · Estaciones sobre Takt: ${analytics.stationsOverTakt}`}
                    />
                  </>
                ) : (
                  <YamazumiChart
                    analytics={analytics}
                    settings={settings}
                    selectedStationId={selectedStationId}
                    onSelectStation={setSelectedStationId}
                  />
                )}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <PreAssemblyChart
                    evaluation={preAssemblyComparison.initialEval}
                    maxYMinOverride={preAssemblyComparison.sharedMaxYMin}
                    title={`Tiempo Estimado por Estación vs. Tiempo Meta (${preAssemblyComparison.initialEval.targetUnits} u.)`}
                    badgeText={
                      preAssemblyComparison.hasAppliedChanges
                        ? 'Condición Inicial (Antes de aplicar cambios)'
                        : 'Condición Inicial (Sin aplicar cambios)'
                    }
                    badgeTone="initial"
                    subtitle={`Meta: ${formatDurationVerbose(preAssemblyComparison.initialEval.targetTimeSec)} · Personal: ${preAssemblyComparison.initialEval.totalAssignedPeople} pers. · Tiempo estimado: ${formatDurationVerbose(preAssemblyComparison.initialEval.estimatedMakespanSec)}`}
                  />

                  <PreAssemblyChart
                    evaluation={preAssemblyComparison.finalEval}
                    maxYMinOverride={preAssemblyComparison.sharedMaxYMin}
                    title={`Tiempo Estimado por Estación vs. Tiempo Meta (${preAssemblyComparison.finalEval.targetUnits} u.)`}
                    badgeText={
                      preAssemblyComparison.hasAppliedChanges
                        ? 'Condición Final (Cambios aplicados)'
                        : 'Condición Final (Si se aplican las mejoras)'
                    }
                    badgeTone={
                      preAssemblyComparison.hasAppliedChanges ? 'applied' : 'projected'
                    }
                    subtitle={`Meta: ${formatDurationVerbose(preAssemblyComparison.finalEval.targetTimeSec)} · Personal: ${preAssemblyComparison.finalEval.totalAssignedPeople} pers. · Tiempo estimado: ${formatDurationVerbose(preAssemblyComparison.finalEval.estimatedMakespanSec)}`}
                  />
                </div>
              </div>
            )}

            {activeTab === 'table' && (
              <StationsTable
                key={`table-${configImportVersion}`}
                sectionMode="table-only"
                zoneFilter={tableZoneFilter}
                onZoneFilterChange={setTableZoneFilter}
                search={tableSearch}
                onSearchChange={setTableSearch}
                configs={configs}
                analytics={analytics}
                selectedStationId={selectedStationId}
                onSelectStation={setSelectedStationId}
                onUpdateStation={handleUpdateStation}
                onAddSubtask={handleAddSubtask}
                onUpdateSubtask={handleUpdateSubtask}
                onDeleteSubtask={handleDeleteSubtask}
                onMoveSubtaskSide={handleMoveSubtaskSide}
                onMoveSubtaskStation={handleMoveSubtaskStation}
                onAddStation={handleAddStation}
                onDeleteStation={handleDeleteStation}
                peakBalancingMode={Boolean(settings.peakBalancingMode)}
                onTogglePeakBalancing={handleTogglePeakBalancing}
              />
            )}

            {activeTab === 'optimizer' && (
              <BottleneckOptimizer
                key={`opt-${configImportVersion}`}
                configs={configs}
                settings={settings}
                plan={optimizerPlan}
                appliedPlan={appliedOptimizerPlan}
                previousConfigsSnapshot={previousConfigsSnapshot}
                onApplyPlan={handleApplyOptimizerPlan}
                onRevertPlan={handleRevertOptimizerPlan}
                onOpenYamazumiTab={() => setActiveTab('yamazumi')}
              />
            )}
          </div>

          {/* Persistent Station Dual Inspector */}
          <StationInspector
            station={selectedStation}
            totalStations={configs.length}
            runtime={selectedRuntime}
            analyticsItem={selectedAnalytics}
            settings={settings}
            isRunning={simState.isRunning}
            onUpdateStation={handleUpdateStation}
            onSelectStation={setSelectedStationId}
            onOpenSubtasksTab={() => setActiveTab('table')}
          />
        </div>

        {/* Full-width Subtasks Breakdown spanning across the entire workspace width under Vista Detallada */}
        {activeTab === 'table' && (
          <StationsTable
            key={`subtasks-${configImportVersion}`}
            sectionMode="subtasks-only"
            zoneFilter={tableZoneFilter}
            onZoneFilterChange={setTableZoneFilter}
            search={tableSearch}
            onSearchChange={setTableSearch}
            configs={configs}
            analytics={analytics}
            selectedStationId={selectedStationId}
            onSelectStation={setSelectedStationId}
            onUpdateStation={handleUpdateStation}
            onAddSubtask={handleAddSubtask}
            onUpdateSubtask={handleUpdateSubtask}
            onDeleteSubtask={handleDeleteSubtask}
            onMoveSubtaskSide={handleMoveSubtaskSide}
            onMoveSubtaskStation={handleMoveSubtaskStation}
            onAddStation={handleAddStation}
            onDeleteStation={handleDeleteStation}
            peakBalancingMode={Boolean(settings.peakBalancingMode)}
            onTogglePeakBalancing={handleTogglePeakBalancing}
          />
        )}
          </>
        )}
      </main>
    </div>
  );
}
