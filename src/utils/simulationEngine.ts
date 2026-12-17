import {
  LineAnalytics,
  SimulationSettings,
  SimulationState,
  StationAnalytics,
  StationConfig,
  StationRuntime,
} from '../types/simulation';

export const STANDARD_ALLOWANCE_FACTOR = 1.17;

export function getEffectiveTransferSec(transferTimeSec: number): number {
  return Number((Math.max(0, transferTimeSec) * STANDARD_ALLOWANCE_FACTOR).toFixed(2));
}

export function getEffectiveTimes(station: StationConfig): {
  effLeft: number;
  effRight: number;
} {
  return {
    effLeft: Number((station.leftTimeSec * STANDARD_ALLOWANCE_FACTOR).toFixed(2)),
    effRight: Number((station.rightTimeSec * STANDARD_ALLOWANCE_FACTOR).toFixed(2)),
  };
}

export function getOperatorProgressMetrics(
  unitId: number | null,
  elapsedSec: number,
  targetSec: number,
  done: boolean,
  compact = false
): { pct: number; label: string } {
  if (unitId === null) {
    return { pct: 0, label: '—' };
  }
  const safeTarget = Math.max(0, Number(targetSec) || 0);
  if (safeTarget <= 0) {
    return {
      pct: 100,
      label: compact ? '0.0/0s' : '0.0 / 0.0 s',
    };
  }

  const clampedElapsed = done
    ? safeTarget
    : Math.min(safeTarget, Math.max(0, Number(elapsedSec) || 0));
  const pct = done
    ? 100
    : Math.min(100, Math.max(0, (clampedElapsed / safeTarget) * 100));

  const displayElapsed = done
    ? safeTarget
    : Math.min(clampedElapsed, Math.max(0, safeTarget - 0.1));

  if (compact) {
    const targetStr =
      Math.round(safeTarget * 10) % 10 === 0
        ? safeTarget.toFixed(0)
        : safeTarget.toFixed(1);
    return {
      pct,
      label: `${displayElapsed.toFixed(1)}/${targetStr}s`,
    };
  }

  return {
    pct,
    label: `${displayElapsed.toFixed(1)} / ${safeTarget.toFixed(1)} s`,
  };
}

export function syncSimulationTargets(
  prev: SimulationState,
  configs: StationConfig[]
): SimulationState {
  if (prev.stations.length !== configs.length) {
    return prev;
  }

  let changed = false;
  const lastIdx = configs.length - 1;

  const nextStations = prev.stations.map((st, idx) => {
    const cfg = configs[idx];
    const { effLeft, effRight } = getEffectiveTimes(cfg);
    if (
      st.leftTarget === effLeft &&
      st.rightTarget === effRight &&
      st.stationId === cfg.id
    ) {
      return st;
    }

    changed = true;
    if (st.unitId === null) {
      return {
        ...st,
        stationId: cfg.id,
        leftTarget: effLeft,
        rightTarget: effRight,
      };
    }

    const leftElapsed = Math.min(st.leftElapsed, effLeft);
    const rightElapsed = Math.min(st.rightElapsed, effRight);
    const leftDone = leftElapsed >= effLeft;
    const rightDone = rightElapsed >= effRight;

    let leftState = st.leftState;
    let rightState = st.rightState;
    if (!st.isTransferring) {
      if (leftDone && rightDone) {
        if (idx < lastIdx) {
          leftState = 'waiting_line';
          rightState = 'waiting_line';
        }
      } else if (leftDone && !rightDone) {
        leftState = 'waiting_partner';
        rightState = 'assembling';
      } else if (!leftDone && rightDone) {
        leftState = 'assembling';
        rightState = 'waiting_partner';
      } else {
        leftState = 'assembling';
        rightState = 'assembling';
      }
    }

    return {
      ...st,
      stationId: cfg.id,
      leftTarget: effLeft,
      rightTarget: effRight,
      leftElapsed,
      rightElapsed,
      leftDone,
      rightDone,
      leftState,
      rightState,
    };
  });

  return changed ? { ...prev, stations: nextStations } : prev;
}

export function reconcileSimulationStations(
  prev: SimulationState,
  nextConfigs: StationConfig[]
): SimulationState {
  if (nextConfigs.length === 0) return prev;
  if (prev.stations.length === nextConfigs.length) {
    return syncSimulationTargets(prev, nextConfigs);
  }

  const prevLastIdx = prev.stations.length - 1;
  const nextLastIdx = nextConfigs.length - 1;
  let totalProduced = prev.totalProduced;
  let lastCompletionTimeSec = prev.lastCompletionTimeSec;
  const recentCompletions = [...prev.recentCompletions];

  const nextStations: StationRuntime[] = nextConfigs.map((cfg, idx) => {
    const { effLeft, effRight } = getEffectiveTimes(cfg);
    const existing = prev.stations[idx];
    if (!existing) {
      return {
        stationId: cfg.id,
        unitId: null,
        leftElapsed: 0,
        leftTarget: effLeft,
        leftDone: false,
        leftState: 'starved',
        rightElapsed: 0,
        rightTarget: effRight,
        rightDone: false,
        rightState: 'starved',
        transferProgress: 0,
        isTransferring: false,
        completedCount: 0,
        busyTimeLeft: 0,
        busyTimeRight: 0,
        partnerWaitLeft: 0,
        partnerWaitRight: 0,
        blockedTime: 0,
        starvedTime: 0,
      };
    }

    // If the former final station was mid-exit independently and new stations were appended, complete that exit cleanly
    if (
      idx === prevLastIdx &&
      idx < nextLastIdx &&
      !prev.globalTransferring &&
      existing.isTransferring &&
      existing.unitId !== null
    ) {
      totalProduced += 1;
      const interval =
        lastCompletionTimeSec > 0
          ? prev.simTimeSec - lastCompletionTimeSec
          : prev.simTimeSec;
      lastCompletionTimeSec = prev.simTimeSec;
      recentCompletions.push({
        unitId: existing.unitId,
        completedAtSimSec: prev.simTimeSec,
        cycleIntervalSec: interval,
      });
      if (recentCompletions.length > 24) recentCompletions.shift();

      return {
        ...existing,
        stationId: cfg.id,
        unitId: null,
        leftElapsed: 0,
        rightElapsed: 0,
        leftTarget: effLeft,
        rightTarget: effRight,
        leftDone: false,
        rightDone: false,
        leftState: 'starved',
        rightState: 'starved',
        isTransferring: false,
        transferProgress: 0,
        completedCount: existing.completedCount + 1,
      };
    }

    return {
      ...existing,
      stationId: cfg.id,
    };
  });

  const nextBuffers = Array.from(
    { length: Math.max(0, nextConfigs.length - 1) },
    (_, i) => prev.buffers[i] ?? []
  );

  const reconciled: SimulationState = {
    ...prev,
    totalProduced,
    lastCompletionTimeSec,
    recentCompletions,
    globalTransferring: nextConfigs.length === 1 ? false : prev.globalTransferring,
    globalTransferProgress:
      nextConfigs.length === 1 ? 0 : prev.globalTransferProgress,
    stations: nextStations,
    buffers: nextBuffers,
  };

  return syncSimulationTargets(reconciled, nextConfigs);
}

export function advanceSimulationByDuration(
  prev: SimulationState,
  configs: StationConfig[],
  settings: SimulationSettings,
  totalSimDtSec: number
): SimulationState {
  if (!prev.isRunning || totalSimDtSec <= 0 || prev.stations.length === 0) {
    return prev;
  }

  const MAX_SUBSTEP_SEC = 0.05;
  const MAX_SUBSTEPS = 12000;
  const steps = Math.min(
    MAX_SUBSTEPS,
    Math.max(1, Math.ceil(totalSimDtSec / MAX_SUBSTEP_SEC))
  );
  const dtPerStep = Math.min(MAX_SUBSTEP_SEC, totalSimDtSec / steps);

  let state = prev;
  for (let i = 0; i < steps; i++) {
    state = stepSimulation(state, configs, settings, dtPerStep);
  }
  return state;
}

export function computeLineAnalytics(
  stations: StationConfig[],
  settings: SimulationSettings
): LineAnalytics {
  const effectiveTransferSec = getEffectiveTransferSec(settings.transferTimeSec);

  const raw = stations.map((s) => {
    const { effLeft, effRight } = getEffectiveTimes(s);
    const hasLeftOperator = s.leftSubtasks.length > 0 || effLeft > 0;
    const hasRightOperator = s.rightSubtasks.length > 0 || effRight > 0;
    const operatorCount = (hasLeftOperator ? 1 : 0) + (hasRightOperator ? 1 : 0);
    const stationCycle = Math.max(effLeft, effRight);
    const totalStationCycle =
      operatorCount > 0 ? Number((stationCycle + effectiveTransferSec).toFixed(2)) : 0;
    const imbalanceSec = Math.abs(effLeft - effRight);
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      zone: s.zone,
      effLeft,
      effRight,
      hasLeftOperator,
      hasRightOperator,
      operatorCount,
      stationCycle,
      totalStationCycle,
      imbalanceSec,
    };
  });

  let bottleneck = raw[0];
  for (const item of raw) {
    if (item.stationCycle > bottleneck.stationCycle) {
      bottleneck = item;
    }
  }

  const bottleneckCycleSec = bottleneck.stationCycle;
  const effectiveSystemCycleSec =
    bottleneck.operatorCount > 0
      ? Number((bottleneckCycleSec + effectiveTransferSec).toFixed(2))
      : 0;
  const totalWorkContentSec = raw.reduce((acc, s) => acc + s.effLeft + s.effRight, 0);
  const totalStationSum = raw.reduce((acc, s) => acc + s.stationCycle, 0);
  const totalImbalanceSec = raw.reduce((acc, s) => acc + s.imbalanceSec, 0);
  const totalOperators = raw.reduce((acc, s) => acc + s.operatorCount, 0);
  const totalAvailableTimeSec = totalOperators * effectiveSystemCycleSec;
  const totalIdleTimeSec = Math.max(0, totalAvailableTimeSec - totalWorkContentSec);
  const idleTimePct =
    totalAvailableTimeSec > 0 ? (totalIdleTimeSec / totalAvailableTimeSec) * 100 : 0;

  const lineEfficiencyPct =
    totalAvailableTimeSec > 0
      ? (totalWorkContentSec / totalAvailableTimeSec) * 100
      : 0;

  const stationBalancePct =
    bottleneckCycleSec > 0 ? (totalStationSum / (stations.length * bottleneckCycleSec)) * 100 : 0;

  const dualSymmetryPct =
    raw.reduce((acc, s) => {
      if (s.operatorCount === 0) return acc + 1;
      const m = Math.max(s.effLeft, s.effRight, 0.01);
      return acc + (1 - s.imbalanceSec / m);
    }, 0) /
    stations.length *
    100;

  const theoreticalThroughputPerHour =
    effectiveSystemCycleSec > 0 ? 3600 / effectiveSystemCycleSec : 0;
  const taktThroughputPerHour = settings.taktTimeSec > 0 ? 3600 / settings.taktTimeSec : 0;
  const meetsTakt = effectiveSystemCycleSec <= settings.taktTimeSec;
  const taktMarginSec = settings.taktTimeSec - effectiveSystemCycleSec;
  const stationsOverTakt = raw.filter(
    (s) => s.totalStationCycle > settings.taktTimeSec
  ).length;

  const stationAnalytics: StationAnalytics[] = raw.map((s) => ({
    ...s,
    isBottleneck: s.totalStationCycle > settings.taktTimeSec,
    exceedsTakt: s.totalStationCycle > settings.taktTimeSec,
    utilizationPct:
      effectiveSystemCycleSec > 0 && s.operatorCount > 0
        ? ((s.effLeft + s.effRight) / (s.operatorCount * effectiveSystemCycleSec)) * 100
        : 0,
  }));

  return {
    bottleneckStationId: bottleneck.id,
    bottleneckCode: bottleneck.code,
    bottleneckName: bottleneck.name,
    bottleneckCycleSec,
    effectiveSystemCycleSec,
    theoreticalThroughputPerHour,
    taktThroughputPerHour,
    lineEfficiencyPct,
    stationBalancePct,
    dualSymmetryPct,
    totalImbalanceSec,
    totalWorkContentSec,
    totalOperators,
    totalAvailableTimeSec,
    totalIdleTimeSec,
    idleTimePct,
    meetsTakt,
    taktMarginSec,
    stationsOverTakt,
    stations: stationAnalytics,
  };
}

function sampleTaskTarget(baseSec: number, stochastic: boolean): number {
  if (baseSec <= 0) return 0;
  if (!stochastic) return baseSec;
  // Mild realistic ±12% triangular-like variation around mean
  const r = (Math.random() + Math.random() - 1) * 0.12;
  return Math.max(4, Number((baseSec * (1 + r)).toFixed(2)));
}

export function createInitialSimulationState(
  configs: StationConfig[],
  settings: SimulationSettings,
  autoStart = true
): SimulationState {
  const preloaded = settings.preloadedLine;
  let nextUnitId = 1;

  const stations: StationRuntime[] = configs.map((cfg, idx) => {
    const { effLeft, effRight } = getEffectiveTimes(cfg);
    const hasUnit = preloaded || idx === 0;
    const unitId = hasUnit ? nextUnitId++ : null;
    const leftTarget = sampleTaskTarget(effLeft, settings.stochasticVariability);
    const rightTarget = sampleTaskTarget(effRight, settings.stochasticVariability);
    const staggerRatio = preloaded ? ((idx * 17) % 55) / 100 : 0;
    const initialElapsed = hasUnit
      ? Math.min(Math.min(leftTarget, rightTarget) * 0.85, Math.max(leftTarget, rightTarget) * staggerRatio)
      : 0;

    return {
      stationId: cfg.id,
      unitId,
      leftElapsed: initialElapsed,
      leftTarget,
      leftDone: leftTarget <= 0,
      leftState: hasUnit ? (leftTarget <= 0 ? 'waiting_partner' : 'assembling') : 'starved',
      rightElapsed: initialElapsed,
      rightTarget,
      rightDone: rightTarget <= 0,
      rightState: hasUnit ? (rightTarget <= 0 ? 'waiting_partner' : 'assembling') : 'starved',
      transferProgress: 0,
      isTransferring: false,
      completedCount: 0,
      busyTimeLeft: 0,
      busyTimeRight: 0,
      partnerWaitLeft: 0,
      partnerWaitRight: 0,
      blockedTime: 0,
      starvedTime: 0,
    };
  });

  const buffers: number[][] = Array.from({ length: Math.max(0, configs.length - 1) }, () => []);

  return {
    simTimeSec: 0,
    nextUnitId,
    totalProduced: 0,
    isRunning: autoStart,
    globalTransferring: false,
    globalTransferProgress: 0,
    stations,
    buffers,
    recentCompletions: [],
    lastCompletionTimeSec: 0,
  };
}

export function stepSimulation(
  prev: SimulationState,
  configs: StationConfig[],
  settings: SimulationSettings,
  dtSimSec: number
): SimulationState {
  if (!prev.isRunning || dtSimSec <= 0 || prev.stations.length === 0) return prev;

  const stations = prev.stations.map((s) => ({ ...s }));
  const buffers = prev.buffers.map((b) => [...b]);
  const simTimeSec = prev.simTimeSec + dtSimSec;
  let nextUnitId = prev.nextUnitId;
  let totalProduced = prev.totalProduced;
  let lastCompletionTimeSec = prev.lastCompletionTimeSec;
  const recentCompletions = [...prev.recentCompletions];
  let globalTransferring = prev.globalTransferring;
  let globalTransferProgress = prev.globalTransferProgress;

  const transferDur = Math.max(0.4, getEffectiveTransferSec(settings.transferTimeSec));
  const lastIdx = stations.length - 1;
  const lastSt = stations[lastIdx];

  const assignUnitToStation = (idx: number, unitId: number) => {
    const cfg = configs[idx];
    const { effLeft, effRight } = getEffectiveTimes(cfg);
    const st = stations[idx];
    st.unitId = unitId;
    st.leftElapsed = 0;
    st.rightElapsed = 0;
    st.leftTarget = sampleTaskTarget(effLeft, settings.stochasticVariability);
    st.rightTarget = sampleTaskTarget(effRight, settings.stochasticVariability);
    st.leftDone = st.leftTarget <= 0;
    st.rightDone = st.rightTarget <= 0;
    st.leftState = st.leftDone && !st.rightDone ? 'waiting_partner' : 'assembling';
    st.rightState = st.rightDone && !st.leftDone ? 'waiting_partner' : 'assembling';
    st.isTransferring = false;
    st.transferProgress = 0;
  };

  const recordUnitExit = (finishedUnit: number) => {
    lastSt.completedCount += 1;
    totalProduced += 1;
    const interval =
      lastCompletionTimeSec > 0 ? simTimeSec - lastCompletionTimeSec : simTimeSec;
    lastCompletionTimeSec = simTimeSec;
    recentCompletions.push({
      unitId: finishedUnit,
      completedAtSimSec: simTimeSec,
      cycleIntervalSec: interval,
    });
    if (recentCompletions.length > 24) recentCompletions.shift();
  };

  const advanceAssembly = (st: StationRuntime) => {
    if (!st.leftDone) {
      st.leftElapsed = Math.min(st.leftTarget, st.leftElapsed + dtSimSec);
      st.busyTimeLeft += dtSimSec;
      if (st.leftElapsed >= st.leftTarget) {
        st.leftDone = true;
      }
    }
    if (!st.rightDone) {
      st.rightElapsed = Math.min(st.rightTarget, st.rightElapsed + dtSimSec);
      st.busyTimeRight += dtSimSec;
      if (st.rightElapsed >= st.rightTarget) {
        st.rightDone = true;
      }
    }

    if (st.leftDone && !st.rightDone) {
      st.leftState = st.leftTarget > 0 ? 'waiting_partner' : 'starved';
      st.rightState = 'assembling';
      if (st.leftTarget > 0) {
        st.partnerWaitLeft += dtSimSec;
      }
    } else if (!st.leftDone && st.rightDone) {
      st.leftState = 'assembling';
      st.rightState = st.rightTarget > 0 ? 'waiting_partner' : 'starved';
      if (st.rightTarget > 0) {
        st.partnerWaitRight += dtSimSec;
      }
    } else if (!st.leftDone && !st.rightDone) {
      st.leftState = 'assembling';
      st.rightState = 'assembling';
    }
  };

  // Synchronous flow: upstream stations advance in lockstep, while the last station
  // immediately unloads its finished motorcycle without waiting for upstream stations.
  if (stations.length === 1) {
    if (lastSt.unitId === null) {
      assignUnitToStation(0, nextUnitId++);
    } else if (lastSt.isTransferring) {
      lastSt.transferProgress += dtSimSec / transferDur;
      lastSt.leftState = 'transferring';
      lastSt.rightState = 'transferring';
      if (lastSt.transferProgress >= 1) {
        recordUnitExit(lastSt.unitId);
        assignUnitToStation(0, nextUnitId++);
      }
    } else {
      advanceAssembly(lastSt);
      if (lastSt.leftDone && lastSt.rightDone) {
        lastSt.isTransferring = true;
        lastSt.transferProgress = 0;
        lastSt.leftState = 'transferring';
        lastSt.rightState = 'transferring';
      }
    }
  } else if (globalTransferring) {
    globalTransferProgress += dtSimSec / transferDur;
    for (const st of stations) {
      if (st.unitId !== null) {
        st.isTransferring = true;
        st.transferProgress = Math.min(1, globalTransferProgress);
        st.leftState = 'transferring';
        st.rightState = 'transferring';
      }
    }
    if (globalTransferProgress >= 1) {
      globalTransferring = false;
      globalTransferProgress = 0;

      if (lastSt.unitId !== null) {
        recordUnitExit(lastSt.unitId);
      }

      for (let i = lastIdx; i >= 1; i--) {
        const prevUnit = stations[i - 1].unitId;
        if (prevUnit !== null) {
          if (i - 1 < lastIdx) {
            stations[i - 1].completedCount += 1;
          }
          assignUnitToStation(i, prevUnit);
        } else {
          stations[i].unitId = null;
          stations[i].leftState = 'starved';
          stations[i].rightState = 'starved';
          stations[i].isTransferring = false;
          stations[i].transferProgress = 0;
        }
      }
      // Enter fresh unit at E01
      assignUnitToStation(0, nextUnitId++);
    }
  } else {
    // 1. Advance independent exit transfer on the final station if already unloading
    if (lastSt.unitId !== null && lastSt.isTransferring) {
      lastSt.transferProgress += dtSimSec / transferDur;
      lastSt.leftState = 'transferring';
      lastSt.rightState = 'transferring';
      if (lastSt.transferProgress >= 1) {
        recordUnitExit(lastSt.unitId);
        lastSt.unitId = null;
        lastSt.isTransferring = false;
        lastSt.transferProgress = 0;
        lastSt.leftState = 'starved';
        lastSt.rightState = 'starved';
      }
    } else if (lastSt.unitId !== null) {
      advanceAssembly(lastSt);
    } else {
      lastSt.leftState = 'starved';
      lastSt.rightState = 'starved';
      lastSt.starvedTime += dtSimSec;
    }

    // 2. Advance upstream stations (0 .. lastIdx - 1) synchronously
    let anyUpstreamOccupied = false;
    let allUpstreamDone = true;

    for (let i = 0; i < lastIdx; i++) {
      const st = stations[i];
      if (st.unitId === null) {
        st.leftState = 'starved';
        st.rightState = 'starved';
        st.starvedTime += dtSimSec;
        continue;
      }
      anyUpstreamOccupied = true;
      advanceAssembly(st);

      if (!st.leftDone || !st.rightDone) {
        allUpstreamDone = false;
      } else {
        st.leftState = 'waiting_line';
        st.rightState = 'waiting_line';
        st.blockedTime += dtSimSec;
      }
    }

    // 3. Final station never waits for upstream stations once finished:
    //    - If upstream is also ready and final station hasn't started transferring, shift everything together.
    //    - Otherwise, final station immediately unloads its completed unit on its own.
    const lastStationReadyToExit =
      lastSt.unitId !== null &&
      !lastSt.isTransferring &&
      lastSt.leftDone &&
      lastSt.rightDone;

    if (anyUpstreamOccupied && allUpstreamDone && (lastSt.unitId === null || lastStationReadyToExit)) {
      globalTransferring = true;
      globalTransferProgress = 0;
      for (const st of stations) {
        if (st.unitId !== null) {
          st.isTransferring = true;
          st.transferProgress = 0;
          st.leftState = 'transferring';
          st.rightState = 'transferring';
        }
      }
    } else if (lastStationReadyToExit) {
      lastSt.isTransferring = true;
      lastSt.transferProgress = 0;
      lastSt.leftState = 'transferring';
      lastSt.rightState = 'transferring';
    }
  }

  return {
    simTimeSec,
    nextUnitId,
    totalProduced,
    isRunning: prev.isRunning,
    globalTransferring,
    globalTransferProgress,
    stations,
    buffers,
    recentCompletions,
    lastCompletionTimeSec,
  };
}
