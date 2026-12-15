import {
  AppliedPreAssemblySummary,
  PreAssemblyEvaluationResult,
  PreAssemblySettings,
  PreAssemblyStation,
  PreAssemblyStationEvaluation,
  PreAssemblyTransferMove,
} from '../types/preAssembly';

export const STORAGE_PRE_STATIONS_KEY = 'motoline_preassembly_stations_v1';
export const STORAGE_PRE_SETTINGS_KEY = 'motoline_preassembly_settings_v1';
export const STORAGE_PRE_APPLIED_KEY = 'motoline_preassembly_applied_v1';

export const DEFAULT_PRE_ASSEMBLY_SETTINGS: PreAssemblySettings = {
  targetUnits: 72,
  targetHours: 1,
  targetMinutes: 30,
};

export const DEFAULT_PRE_ASSEMBLY_STATIONS: PreAssemblyStation[] = [
  {
    id: 'pe-1',
    code: 'PE-01',
    name: 'Sub-ensamble de Motor y Embrague',
    timePerUnitSec: 135,
    assignedPeople: 1,
    isSymmetric: false,
  },
  {
    id: 'pe-2',
    code: 'PE-02',
    name: 'Armado de Rueda Delantera y Disco',
    timePerUnitSec: 65,
    assignedPeople: 2,
    isSymmetric: false,
  },
  {
    id: 'pe-3',
    code: 'PE-03',
    name: 'Armado de Rueda Trasera y Corona',
    timePerUnitSec: 70,
    assignedPeople: 1,
    isSymmetric: false,
  },
  {
    id: 'pe-4',
    code: 'PE-04',
    name: 'Pre-ensamble de Horquilla y Tija',
    timePerUnitSec: 140,
    assignedPeople: 1,
    isSymmetric: false,
  },
  {
    id: 'pe-5',
    code: 'PE-05',
    name: 'Pre-armado de Tanque y Bomba',
    timePerUnitSec: 55,
    assignedPeople: 2,
    isSymmetric: false,
  },
  {
    id: 'pe-6',
    code: 'PE-06',
    name: 'Preparación de Arnés Eléctrico y Tablero',
    timePerUnitSec: 120,
    assignedPeople: 1,
    isSymmetric: false,
  },
];

export function getTargetTimeSeconds(settings: PreAssemblySettings): number {
  const hours = Math.max(0, Number(settings.targetHours) || 0);
  const mins = Math.max(0, Number(settings.targetMinutes) || 0);
  return Math.max(60, Math.round((hours * 60 + mins) * 60));
}

export function formatDurationVerbose(totalSec: number): string {
  const safeSec = Math.max(0, Math.round(totalSec));
  const hours = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} h`);
  if (mins > 0 || hours > 0) parts.push(`${mins} min`);
  if (hours === 0 && secs > 0) parts.push(`${secs} s`);
  return parts.length > 0 ? parts.join(' ') : '0 min';
}

export const PRE_ASSEMBLY_STANDARD_ALLOWANCE = 1.17;

export function getPreAssemblyStandardTimeSec(measuredTimeSec: number): number {
  const safeMeasured = Math.max(1, Number(measuredTimeSec) || 1);
  return Number((safeMeasured * PRE_ASSEMBLY_STANDARD_ALLOWANCE).toFixed(2));
}

export function evaluatePreAssemblyStaffing(
  stations: PreAssemblyStation[],
  settings: PreAssemblySettings
): PreAssemblyEvaluationResult {
  const targetUnits = Math.max(1, Math.round(Number(settings.targetUnits) || 1));
  const targetTimeSec = getTargetTimeSeconds(settings);
  const targetTaktPerUnitSec = targetTimeSec / targetUnits;

  const evaluations: PreAssemblyStationEvaluation[] = stations.map((st) => {
    const timePerUnitSec = Math.max(1, Number(st.timePerUnitSec) || 1);
    const standardTimeSec = getPreAssemblyStandardTimeSec(timePerUnitSec);
    const isSymmetric = Boolean(st.isSymmetric);
    const unitMultiplier = isSymmetric ? 2 : 1;
    const requiredUnits = targetUnits * unitMultiplier;
    const assignedPeople = Math.max(1, Math.round(Number(st.assignedPeople) || 1));
    const totalStationWorkSec = requiredUnits * standardTimeSec;
    const requiredPeople = Math.max(
      1,
      Math.ceil(totalStationWorkSec / targetTimeSec)
    );
    const deltaPeople = requiredPeople - assignedPeople;
    const estimatedTotalSec = totalStationWorkSec / assignedPeople;
    const effectiveCyclePerUnitSec = (standardTimeSec * unitMultiplier) / assignedPeople;
    const meetsTarget = estimatedTotalSec <= targetTimeSec + 0.01;

    let status: PreAssemblyStationEvaluation['status'] = 'ok';
    if (deltaPeople > 0) status = 'shortage';
    else if (deltaPeople < 0) status = 'surplus';

    return {
      stationId: st.id,
      code: st.code,
      name: st.name,
      timePerUnitSec,
      standardTimeSec,
      isSymmetric,
      requiredUnits,
      assignedPeople,
      requiredPeople,
      deltaPeople,
      status,
      estimatedTotalSec,
      effectiveCyclePerUnitSec,
      targetTaktPerUnitSec,
      meetsTarget,
    };
  });

  const donors = evaluations
    .filter((e) => e.deltaPeople < 0)
    .map((e) => ({ ...e, available: Math.abs(e.deltaPeople) }));
  const receivers = evaluations
    .filter((e) => e.deltaPeople > 0)
    .map((e) => ({ ...e, needed: e.deltaPeople }));

  const transfers: PreAssemblyTransferMove[] = [];
  let dIdx = 0;
  let rIdx = 0;
  let moveCounter = 1;

  while (dIdx < donors.length && rIdx < receivers.length) {
    const donor = donors[dIdx];
    const receiver = receivers[rIdx];
    const transferCount = Math.min(donor.available, receiver.needed);
    if (transferCount > 0) {
      transfers.push({
        id: `pe-move-${moveCounter++}`,
        fromStationId: donor.stationId,
        fromCode: donor.code,
        fromName: donor.name,
        toStationId: receiver.stationId,
        toCode: receiver.code,
        toName: receiver.name,
        peopleCount: transferCount,
      });
      donor.available -= transferCount;
      receiver.needed -= transferCount;
    }
    if (donor.available <= 0) dIdx++;
    if (receiver.needed <= 0) rIdx++;
  }

  const totalAssignedPeople = evaluations.reduce(
    (acc, e) => acc + e.assignedPeople,
    0
  );
  const totalRequiredPeople = evaluations.reduce(
    (acc, e) => acc + e.requiredPeople,
    0
  );
  const totalSurplusPeople = evaluations.reduce(
    (acc, e) => acc + (e.deltaPeople < 0 ? Math.abs(e.deltaPeople) : 0),
    0
  );
  const totalShortagePeople = evaluations.reduce(
    (acc, e) => acc + (e.deltaPeople > 0 ? e.deltaPeople : 0),
    0
  );
  const netMissingPeople = Math.max(0, totalShortagePeople - totalSurplusPeople);
  const netExcessPeople = Math.max(0, totalSurplusPeople - totalShortagePeople);
  const estimatedMakespanSec = evaluations.reduce(
    (max, e) => Math.max(max, e.estimatedTotalSec),
    0
  );
  const allStationsMeetTarget = evaluations.every((e) => e.meetsTarget);

  return {
    targetUnits,
    targetTimeSec,
    targetTaktPerUnitSec,
    totalAssignedPeople,
    totalRequiredPeople,
    totalSurplusPeople,
    totalShortagePeople,
    netMissingPeople,
    netExcessPeople,
    estimatedMakespanSec,
    allStationsMeetTarget,
    stations: evaluations,
    transfers,
  };
}

export function loadPreStations(): PreAssemblyStation[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRE_STATIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 1) {
        return parsed.map((item, idx) => ({
          id: typeof item.id === 'string' ? item.id : `pe-${idx + 1}`,
          code:
            typeof item.code === 'string' && item.code.trim()
              ? item.code
              : `PE-${String(idx + 1).padStart(2, '0')}`,
          name:
            typeof item.name === 'string' && item.name.trim()
              ? item.name
              : `Estación de Pre-Ensamble ${idx + 1}`,
          timePerUnitSec: Math.max(1, Number(item.timePerUnitSec) || 60),
          assignedPeople: Math.max(
            1,
            Math.round(Number(item.assignedPeople) || 1)
          ),
          isSymmetric: Boolean(item.isSymmetric),
        }));
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_PRE_ASSEMBLY_STATIONS.map((s) => ({ ...s }));
}

export function loadPreSettings(): PreAssemblySettings {
  try {
    const raw = localStorage.getItem(STORAGE_PRE_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        targetUnits: Math.max(
          1,
          Math.round(
            Number(parsed.targetUnits) ||
              DEFAULT_PRE_ASSEMBLY_SETTINGS.targetUnits
          )
        ),
        targetHours: Math.max(
          0,
          Math.round(
            Number.isFinite(Number(parsed.targetHours))
              ? Number(parsed.targetHours)
              : DEFAULT_PRE_ASSEMBLY_SETTINGS.targetHours
          )
        ),
        targetMinutes: Math.min(
          59,
          Math.max(
            0,
            Math.round(
              Number.isFinite(Number(parsed.targetMinutes))
                ? Number(parsed.targetMinutes)
                : DEFAULT_PRE_ASSEMBLY_SETTINGS.targetMinutes
            )
          )
        ),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_PRE_ASSEMBLY_SETTINGS };
}

export function loadPreAppliedSummary(): AppliedPreAssemblySummary | null {
  try {
    const raw = localStorage.getItem(STORAGE_PRE_APPLIED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.changes)) {
        return parsed as AppliedPreAssemblySummary;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}
