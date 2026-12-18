import {
  AppliedPreAssemblySummary,
  PreAssemblySettings,
  PreAssemblyStation,
} from '../types/preAssembly';
import {
  OptimizationMove,
  OptimizationPlan,
  SimulationSettings,
  StationConfig,
  Subtask,
} from '../types/simulation';
import {
  DEFAULT_SETTINGS,
  ensureStationSubtasks,
  syncStationFromSubtasks,
} from '../data/stations';
import {
  DEFAULT_PRE_ASSEMBLY_SETTINGS,
  DEFAULT_PRE_ASSEMBLY_STATIONS,
} from '../data/preAssembly';
import { computeLineAnalytics } from './simulationEngine';

export type AppWorkspaceTab =
  | 'floor'
  | 'yamazumi'
  | 'table'
  | 'optimizer'
  | 'preassembly'
  | 'report';

export interface ProloginConfigSnapshot {
  app: 'Prologin';
  version: 1;
  exportedAt: string;
  activeTab: AppWorkspaceTab;
  selectedStationId: number;
  settings: SimulationSettings;
  stations: StationConfig[];
  previousConfigsSnapshot: StationConfig[] | null;
  appliedOptimizerPlan: OptimizationPlan | null;
  preAssembly: {
    settings: PreAssemblySettings;
    stations: PreAssemblyStation[];
    appliedSummary: AppliedPreAssemblySummary | null;
  };
}

export interface ImportedAppData {
  activeTab?: AppWorkspaceTab;
  selectedStationId: number;
  settings: SimulationSettings;
  stations: StationConfig[];
  previousConfigsSnapshot: StationConfig[] | null;
  appliedOptimizerPlan: OptimizationPlan | null;
  preStations: PreAssemblyStation[];
  preSettings: PreAssemblySettings;
  preAppliedSummary: AppliedPreAssemblySummary | null;
}

const VALID_TABS: AppWorkspaceTab[] = [
  'floor',
  'yamazumi',
  'table',
  'optimizer',
  'preassembly',
  'report',
];

function parseBooleanFlag(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return fallback;
}

function serializeSubtaskForBackup(sub: Subtask): Subtask {
  return {
    id: sub.id,
    name: sub.name,
    timeSec: Math.max(1, Math.round(Number(sub.timeSec) || 1)),
    canSwitchSide: Boolean(sub.canSwitchSide),
    lockedToStation: Boolean(sub.lockedToStation),
  };
}

function serializeStationsForBackup(stations: StationConfig[]): StationConfig[] {
  return stations.map((st) =>
    syncStationFromSubtasks({
      ...st,
      leftSubtasks: st.leftSubtasks.map(serializeSubtaskForBackup),
      rightSubtasks: st.rightSubtasks.map(serializeSubtaskForBackup),
    })
  );
}

function serializePreStationsForBackup(
  stations: PreAssemblyStation[]
): PreAssemblyStation[] {
  return stations.map((st) => ({
    id: st.id,
    code: st.code,
    name: st.name,
    timePerUnitSec: Math.max(1, Number(st.timePerUnitSec) || 60),
    assignedPeople: Math.max(1, Math.round(Number(st.assignedPeople) || 1)),
    isSymmetric: Boolean(st.isSymmetric),
  }));
}

function normalizeSubtasksArray(
  raw: unknown,
  stationId: number,
  side: 'left' | 'right'
): Subtask[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map((item, idx) => {
    const obj =
      item && typeof item === 'object' ? (item as Partial<Subtask>) : {};
    return {
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id
          : `s${stationId}-${side === 'left' ? 'l' : 'r'}-${idx + 1}`,
      name:
        typeof obj.name === 'string'
          ? obj.name
          : `Subtarea ${idx + 1}`,
      timeSec: Math.max(1, Math.round(Number(obj.timeSec) || 1)),
      canSwitchSide: parseBooleanFlag(obj.canSwitchSide, true),
      lockedToStation: parseBooleanFlag(obj.lockedToStation, false),
    };
  });
}

function renumberStationsList(list: StationConfig[]): StationConfig[] {
  return list.map((st, idx) => ({
    ...st,
    id: idx + 1,
    code: `E${String(idx + 1).padStart(2, '0')}`,
  }));
}

function normalizeStationsList(raw: unknown): StationConfig[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return renumberStationsList(
    raw.map((item, idx) => {
      const obj =
        item && typeof item === 'object'
          ? (item as Partial<StationConfig>)
          : {};
      const stationId = typeof obj.id === 'number' ? obj.id : idx + 1;
      const leftSubtasks = normalizeSubtasksArray(
        obj.leftSubtasks,
        stationId,
        'left'
      );
      const rightSubtasks = normalizeSubtasksArray(
        obj.rightSubtasks,
        stationId,
        'right'
      );
      const base: StationConfig = {
        id: stationId,
        code:
          typeof obj.code === 'string' && obj.code.trim()
            ? obj.code
            : `E${String(idx + 1).padStart(2, '0')}`,
        name:
          typeof obj.name === 'string' && obj.name.trim()
            ? obj.name
            : `Estación ${idx + 1}`,
        zone:
          typeof obj.zone === 'string' && obj.zone.trim()
            ? obj.zone
            : 'Chasis',
        leftTask: typeof obj.leftTask === 'string' ? obj.leftTask : '',
        rightTask: typeof obj.rightTask === 'string' ? obj.rightTask : '',
        leftTimeSec: Math.max(0, Number(obj.leftTimeSec) || 0),
        rightTimeSec: Math.max(0, Number(obj.rightTimeSec) || 0),
        leftSubtasks:
          leftSubtasks ?? (undefined as unknown as StationConfig['leftSubtasks']),
        rightSubtasks:
          rightSubtasks ?? (undefined as unknown as StationConfig['rightSubtasks']),
        leftEfficiency: 1,
        rightEfficiency: 1,
        kaizenBoost: false,
      };
      return ensureStationSubtasks(base);
    })
  );
}

function normalizeSimulationSettings(raw: unknown): SimulationSettings {
  const obj =
    raw && typeof raw === 'object'
      ? (raw as Partial<SimulationSettings>)
      : {};
  return {
    ...DEFAULT_SETTINGS,
    ...obj,
    taktTimeSec: Math.min(
      180,
      Math.max(10, Number(obj.taktTimeSec) || DEFAULT_SETTINGS.taktTimeSec)
    ),
    transferTimeSec: Math.min(
      20,
      Math.max(0, Number(obj.transferTimeSec) || DEFAULT_SETTINGS.transferTimeSec)
    ),
    speedMultiplier: Math.min(
      50,
      Math.max(1, Number(obj.speedMultiplier) || DEFAULT_SETTINGS.speedMultiplier)
    ),
    flowMode: 'synchronous',
    bufferCapacity: 0,
    stochasticVariability: false,
    preloadedLine: false,
    peakBalancingMode: parseBooleanFlag(obj.peakBalancingMode, false),
  };
}

function normalizePreStations(raw: unknown): PreAssemblyStation[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw.map((item, idx) => {
    const obj =
      item && typeof item === 'object'
        ? (item as Partial<PreAssemblyStation>)
        : {};
    return {
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id
          : `pe-${idx + 1}`,
      code:
        typeof obj.code === 'string' && obj.code.trim()
          ? obj.code
          : `PE-${String(idx + 1).padStart(2, '0')}`,
      name:
        typeof obj.name === 'string' && obj.name.trim()
          ? obj.name
          : `Estación de Pre-Ensamble ${idx + 1}`,
      timePerUnitSec: Math.max(1, Number(obj.timePerUnitSec) || 60),
      assignedPeople: Math.max(
        1,
        Math.round(Number(obj.assignedPeople) || 1)
      ),
      isSymmetric: parseBooleanFlag(obj.isSymmetric, false),
    };
  });
}

function normalizePreSettings(raw: unknown): PreAssemblySettings {
  const obj =
    raw && typeof raw === 'object'
      ? (raw as Partial<PreAssemblySettings>)
      : {};
  return {
    targetUnits: Math.max(
      1,
      Math.round(
        Number(obj.targetUnits) || DEFAULT_PRE_ASSEMBLY_SETTINGS.targetUnits
      )
    ),
    targetHours: Math.max(
      0,
      Math.round(
        Number.isFinite(Number(obj.targetHours))
          ? Number(obj.targetHours)
          : DEFAULT_PRE_ASSEMBLY_SETTINGS.targetHours
      )
    ),
    targetMinutes: Math.min(
      59,
      Math.max(
        0,
        Math.round(
          Number.isFinite(Number(obj.targetMinutes))
            ? Number(obj.targetMinutes)
            : DEFAULT_PRE_ASSEMBLY_SETTINGS.targetMinutes
        )
      )
    ),
  };
}

function normalizePreAppliedSummary(
  raw: unknown
): AppliedPreAssemblySummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AppliedPreAssemblySummary>;
  if (!Array.isArray(obj.changes)) return null;
  return {
    targetUnits: Math.max(1, Number(obj.targetUnits) || 72),
    targetTimeSec: Math.max(60, Number(obj.targetTimeSec) || 5400),
    beforeMakespanSec: Math.max(0, Number(obj.beforeMakespanSec) || 0),
    afterMakespanSec: Math.max(0, Number(obj.afterMakespanSec) || 0),
    beforeTotalPeople: Math.max(0, Number(obj.beforeTotalPeople) || 0),
    afterTotalPeople: Math.max(0, Number(obj.afterTotalPeople) || 0),
    changes: obj.changes.map((chg, idx) => ({
      stationId:
        typeof chg?.stationId === 'string' ? chg.stationId : `pe-${idx + 1}`,
      code: typeof chg?.code === 'string' ? chg.code : `PE-${idx + 1}`,
      name: typeof chg?.name === 'string' ? chg.name : 'Estación',
      beforePeople: Math.max(1, Number(chg?.beforePeople) || 1),
      afterPeople: Math.max(1, Number(chg?.afterPeople) || 1),
      deltaPeople: Number(chg?.deltaPeople) || 0,
      beforeEstimatedSec: Math.max(0, Number(chg?.beforeEstimatedSec) || 0),
      afterEstimatedSec: Math.max(0, Number(chg?.afterEstimatedSec) || 0),
      isSymmetric: parseBooleanFlag(chg?.isSymmetric, false),
    })),
  };
}

function normalizeAppliedOptimizerPlan(
  raw: unknown,
  settings: SimulationSettings,
  fallbackBefore: StationConfig[] | null,
  currentStations: StationConfig[]
): OptimizationPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<OptimizationPlan>;
  if (!Array.isArray(obj.moves)) return null;

  const proposedStations =
    normalizeStationsList(obj.proposedStations) ?? currentStations;
  const beforeRef = fallbackBefore ?? currentStations;
  const beforeAnalytics = computeLineAnalytics(beforeRef, settings);
  const afterAnalytics = computeLineAnalytics(proposedStations, settings);

  const moves: OptimizationMove[] = obj.moves.map((mv, idx) => {
    const moveType: OptimizationMove['type'] =
      mv?.type === 'transfer_adjacent' ||
      mv?.type === 'kaizen_assist' ||
      mv?.type === 'create_station' ||
      mv?.type === 'rebalance_dual'
        ? mv.type
        : 'rebalance_dual';

    return {
      id: typeof mv?.id === 'string' ? mv.id : `imp-mv-${idx + 1}`,
      type: moveType,
      stationId: Math.max(1, Number(mv?.stationId) || 1),
      ...(typeof mv?.targetStationId === 'number'
        ? { targetStationId: Math.max(1, mv.targetStationId) }
        : {}),
      ...(mv?.fromSide === 'left' || mv?.fromSide === 'right'
        ? { fromSide: mv.fromSide }
        : {}),
      ...(mv?.toSide === 'left' || mv?.toSide === 'right'
        ? { toSide: mv.toSide }
        : {}),
      ...(typeof mv?.subtaskName === 'string'
        ? { subtaskName: mv.subtaskName }
        : {}),
      secondsMoved: Math.max(0, Number(mv?.secondsMoved) || 0),
      description:
        typeof mv?.description === 'string'
          ? mv.description
          : `Movimiento ${idx + 1}`,
      impactSec: Number(mv?.impactSec) || 0,
    };
  });

  return {
    moves,
    proposedStations,
    beforeAnalytics,
    afterAnalytics,
  };
}

export function buildConfigExportPayload(params: {
  activeTab: AppWorkspaceTab;
  selectedStationId: number;
  settings: SimulationSettings;
  stations: StationConfig[];
  previousConfigsSnapshot: StationConfig[] | null;
  appliedOptimizerPlan: OptimizationPlan | null;
  preStations: PreAssemblyStation[];
  preSettings: PreAssemblySettings;
  preAppliedSummary: AppliedPreAssemblySummary | null;
}): ProloginConfigSnapshot {
  const exportedStations = serializeStationsForBackup(params.stations);
  const exportedPrevious = params.previousConfigsSnapshot
    ? serializeStationsForBackup(params.previousConfigsSnapshot)
    : null;
  const exportedAppliedPlan = params.appliedOptimizerPlan
    ? {
        ...params.appliedOptimizerPlan,
        proposedStations: serializeStationsForBackup(
          params.appliedOptimizerPlan.proposedStations
        ),
      }
    : null;
  const exportedPreStations = serializePreStationsForBackup(params.preStations);

  return {
    app: 'Prologin',
    version: 1,
    exportedAt: new Date().toISOString(),
    activeTab: params.activeTab,
    selectedStationId: params.selectedStationId,
    settings: {
      ...params.settings,
      peakBalancingMode: Boolean(params.settings.peakBalancingMode),
    },
    stations: exportedStations,
    previousConfigsSnapshot: exportedPrevious,
    appliedOptimizerPlan: exportedAppliedPlan,
    preAssembly: {
      settings: params.preSettings,
      stations: exportedPreStations,
      appliedSummary: params.preAppliedSummary,
    },
  };
}

export function downloadConfigJson(snapshot: ProloginConfigSnapshot): void {
  const datePart = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `prologin-configuracion-${datePart}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseImportedConfigJson(rawText: string): ImportedAppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(
      'El archivo seleccionado no tiene un formato JSON válido.'
    );
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('La estructura del archivo de configuración no es válida.');
  }

  const data = parsed as Record<string, unknown>;
  const stations = normalizeStationsList(data.stations);
  if (!stations) {
    throw new Error(
      'El archivo no contiene estaciones válidas de la línea principal.'
    );
  }

  const settings = normalizeSimulationSettings(data.settings);
  const previousConfigsSnapshot = normalizeStationsList(
    data.previousConfigsSnapshot
  );
  const appliedOptimizerPlan = normalizeAppliedOptimizerPlan(
    data.appliedOptimizerPlan,
    settings,
    previousConfigsSnapshot,
    stations
  );

  const preObj =
    data.preAssembly && typeof data.preAssembly === 'object'
      ? (data.preAssembly as Record<string, unknown>)
      : {};

  const preStations =
    normalizePreStations(preObj.stations) ??
    DEFAULT_PRE_ASSEMBLY_STATIONS.map((s) => ({ ...s }));
  const preSettings = normalizePreSettings(preObj.settings);
  const preAppliedSummary = normalizePreAppliedSummary(preObj.appliedSummary);

  const rawSelected = Number(data.selectedStationId);
  const selectedStationId =
    Number.isFinite(rawSelected) && rawSelected >= 1
      ? Math.min(Math.round(rawSelected), stations.length)
      : 1;

  const activeTab = VALID_TABS.includes(data.activeTab as AppWorkspaceTab)
    ? (data.activeTab as AppWorkspaceTab)
    : undefined;

  return {
    activeTab,
    selectedStationId,
    settings,
    stations,
    previousConfigsSnapshot,
    appliedOptimizerPlan,
    preStations,
    preSettings,
    preAppliedSummary,
  };
}
