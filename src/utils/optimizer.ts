import {
  consolidateStationsToSingleSubtask,
  sumSubtasks,
  syncStationFromSubtasks,
} from '../data/stations';
import {
  OptimizationMove,
  OptimizationPlan,
  SimulationSettings,
  StationConfig,
  Subtask,
} from '../types/simulation';
import {
  computeLineAnalytics,
  getEffectiveTimes,
  getEffectiveTransferSec,
  STANDARD_ALLOWANCE_FACTOR,
} from './simulationEngine';

function cloneStation(s: StationConfig): StationConfig {
  return syncStationFromSubtasks({
    ...s,
    leftSubtasks: s.leftSubtasks.map((t) => ({ ...t })),
    rightSubtasks: s.rightSubtasks.map((t) => ({ ...t })),
  });
}

function getStationCycle(s: StationConfig): number {
  const { effLeft, effRight } = getEffectiveTimes(s);
  return Math.max(effLeft, effRight);
}

function getEffectiveSide(s: StationConfig, side: 'left' | 'right'): number {
  const { effLeft, effRight } = getEffectiveTimes(s);
  return side === 'left' ? effLeft : effRight;
}

function getSubtaskEffectiveSec(
  _s: StationConfig,
  _side: 'left' | 'right',
  sub: Subtask
): number {
  return sub.timeSec * STANDARD_ALLOWANCE_FACTOR;
}

function getSideSubtasks(
  station: StationConfig,
  side: 'left' | 'right'
): Subtask[] {
  return side === 'left' ? station.leftSubtasks : station.rightSubtasks;
}

function getSideBaseSeconds(
  station: StationConfig,
  side: 'left' | 'right'
): number {
  return sumSubtasks(getSideSubtasks(station, side));
}

function isSideLocked(
  station: StationConfig,
  side: 'left' | 'right'
): boolean {
  return getSideSubtasks(station, side).some((s) => Boolean(s.lockedToStation));
}

/**
 * Peak-Based Line Balancing Optimizer (Single Subtask per Side Mode):
 * Strictly keeps <= 1 subtask per station side and works SAME-SIDE ONLY (Izq->Izq, Der->Der).
 * 1. Adjacent Same-Side Consolidation: Checks if strictly adjacent same-side stations
 *    (i and i+1, unlocked) fit completely inside each other without exceeding Takt Time.
 * 2. Sequential Forward Excess Transfer: For any station i exceeding Takt Time on a side,
 *    passes excess to the next station on the same side (i + 1) up to Takt capacity,
 *    counting it in station i + 1's time and labeling the move "Pasar actividad de X seg de la estación A a la estación B".
 * 3. Nearest Forward Empty Station & Continuation Chain: If station i STILL exceeds Takt Time
 *    because station i + 1 couldn't receive it (all), searches strictly FORWARD (idx > i) for the
 *    nearest empty station on the same side (or appends a new empty station at the end of the line).
 *    When the overflow fills that station (or uses a continuation station), labels it
 *    "Continuación de ensamble de la estación X (Y seg)", repeating until no station exceeds Takt Time.
 */
function buildPeakOptimizationPlan(
  currentStations: StationConfig[],
  settings: SimulationSettings
): OptimizationPlan {
  const beforeAnalytics = computeLineAnalytics(currentStations, settings);
  const working = consolidateStationsToSingleSubtask(
    currentStations.map(cloneStation)
  );
  const moves: OptimizationMove[] = [];

  const targetAssemblyCap = Math.max(
    1,
    settings.taktTimeSec - getEffectiveTransferSec(settings.transferTimeSec)
  );
  const maxBaseCap = Math.max(
    1,
    Math.floor((targetAssemblyCap + 0.01) / STANDARD_ALLOWANCE_FACTOR)
  );

  let stepCounter = 0;

  // Step 1: Strictly adjacent same-side consolidation (never jump distant stations like E18 -> E02)
  const runAdjacentSameSideConsolidation = () => {
    for (let pass = 0; pass < 30; pass++) {
      let bestPair: {
        side: 'left' | 'right';
        donorIdx: number;
        hostIdx: number;
        score: [number, number];
      } | null = null;

      for (const side of ['left', 'right'] as const) {
        for (let donorIdx = 0; donorIdx < working.length; donorIdx++) {
          const donor = working[donorIdx];
          const donorBase = getSideBaseSeconds(donor, side);
          if (donorBase <= 0 || donorBase > maxBaseCap || isSideLocked(donor, side)) {
            continue;
          }

          for (const hostIdx of [donorIdx + 1, donorIdx - 1]) {
            if (hostIdx < 0 || hostIdx >= working.length) continue;
            const host = working[hostIdx];
            const hostBase = getSideBaseSeconds(host, side);
            if (hostBase <= 0) continue;
            if (hostBase + donorBase > maxBaseCap) continue;

            // Prefer folding forward (donorIdx -> donorIdx + 1) and smaller stations into larger hosts
            const directionScore = hostIdx > donorIdx ? 0 : 1;
            const sizeScore = (hostBase >= donorBase ? 0 : 1) * 1000 + donorBase;
            const score: [number, number] = [directionScore, sizeScore];

            if (
              !bestPair ||
              score[0] < bestPair.score[0] ||
              (score[0] === bestPair.score[0] && score[1] < bestPair.score[1])
            ) {
              bestPair = { side, donorIdx, hostIdx, score };
            }
          }
        }
      }

      if (!bestPair) break;

      const { side, donorIdx, hostIdx } = bestPair;
      const donor = working[donorIdx];
      const host = working[hostIdx];
      const donorList = getSideSubtasks(donor, side);
      const hostList = getSideSubtasks(host, side);
      const donorSub = donorList[0];
      const hostSub = hostList[0];
      if (!donorSub || !hostSub) break;

      const donorBase = donorSub.timeSec;
      hostSub.name = `${hostSub.name} · ${donorSub.name}`;
      hostSub.timeSec = hostSub.timeSec + donorBase;
      hostSub.lockedToStation = Boolean(
        hostSub.lockedToStation || donorSub.lockedToStation
      );
      hostSub.canSwitchSide = Boolean(
        hostSub.canSwitchSide && donorSub.canSwitchSide
      );

      if (side === 'left') {
        donor.leftSubtasks = [];
      } else {
        donor.rightSubtasks = [];
      }

      working[donorIdx] = syncStationFromSubtasks(donor);
      working[hostIdx] = syncStationFromSubtasks(host);

      const sideLabel = side === 'left' ? 'izquierdo' : 'derecho';
      moves.push({
        id: `peak-merge-${donor.id}-${host.id}-${side}-${++stepCounter}`,
        type: 'transfer_adjacent',
        stationId: donor.id,
        targetStationId: host.id,
        fromSide: side,
        toSide: side,
        subtaskName: donorSub.name,
        secondsMoved: donorBase,
        impactSec: Number((donorBase * STANDARD_ALLOWANCE_FACTOR).toFixed(1)),
        description: `Integrar operación "${donorSub.name}" (${donorBase} segundos) de la estación ${donor.id} (${donor.code}), lado ${sideLabel}, dentro de la estación ${host.id} (${host.code}), lado ${sideLabel}, sin superar el Takt Time.`,
      });
    }
  };

  runAdjacentSameSideConsolidation();

  // Helper to transfer `giveSec` from `originIdx` to `targetIdx` on `side`
  const applyPeakExcessTransfer = (
    originIdx: number,
    targetIdx: number,
    side: 'left' | 'right',
    giveSec: number,
    labelText: string,
    isContinuationStation: boolean
  ): number => {
    if (giveSec <= 0) return 0;
    const originSt = working[originIdx];
    const targetSt = working[targetIdx];
    const originList = getSideSubtasks(originSt, side);
    if (originList.length === 0) return 0;
    const originSub = originList[0];
    if (originSub.timeSec <= 1) return 0;

    const actualGive = Math.min(giveSec, originSub.timeSec - 1);
    if (actualGive <= 0) return 0;

    originSub.timeSec -= actualGive;

    const targetList = getSideSubtasks(targetSt, side);
    if (targetList.length === 0) {
      targetList.push({
        id: `peak-${isContinuationStation ? 'cont' : 'excess'}-${originSt.id}-to-${targetSt.id}-${side}-${++stepCounter}`,
        name: labelText,
        timeSec: actualGive,
        canSwitchSide: false,
        lockedToStation: false,
      });
    } else {
      targetList[0].timeSec += actualGive;
    }

    working[originIdx] = syncStationFromSubtasks(originSt);
    working[targetIdx] = syncStationFromSubtasks(targetSt);

    const sideLabel = side === 'left' ? 'izquierdo' : 'derecho';
    moves.push({
      id: `peak-xfer-${originSt.id}-${targetSt.id}-${side}-${++stepCounter}`,
      type: 'transfer_adjacent',
      stationId: originSt.id,
      targetStationId: targetSt.id,
      fromSide: side,
      toSide: side,
      subtaskName: labelText,
      secondsMoved: actualGive,
      impactSec: Number((actualGive * STANDARD_ALLOWANCE_FACTOR).toFixed(1)),
      description: `${labelText} (lado ${sideLabel}).`,
    });

    return actualGive;
  };

  // Step 2 & Step 3: Process peaks sequentially from start to end of the original line
  const MAX_STATIONS = 60;
  const originalCount = working.length;
  const continuationParentByStationId = new Map<number, number>();
  const continuationCountByOriginId = new Map<number, number>();

  for (let i = 0; i < originalCount; i++) {
    for (const side of ['left', 'right'] as const) {
      const initSt = working[i];
      const initBase = getSideBaseSeconds(initSt, side);
      if (initBase <= maxBaseCap || initBase <= 1 || isSideLocked(initSt, side)) {
        continue;
      }

      // Step 2: Try passing excess to the immediate next station on the same side (i -> i + 1)
      const nextIdx = i + 1;
      if (nextIdx < working.length) {
        const currentBase = getSideBaseSeconds(working[i], side);
        const remainingExcess = Math.min(currentBase - maxBaseCap, currentBase - 1);
        const nextBase = getSideBaseSeconds(working[nextIdx], side);
        const availNext = Math.max(0, maxBaseCap - nextBase);

        if (remainingExcess > 0 && availNext > 0) {
          const giveSec = Math.min(remainingExcess, availNext);
          const nextSt = working[nextIdx];
          const fillsEmptyNext = nextBase === 0 && giveSec >= maxBaseCap;
          const label = fillsEmptyNext
            ? `Continuación de ensamble de la estación ${working[i].id} (${giveSec} seg)`
            : `Pasar actividad de ${giveSec} seg de la estación ${working[i].id} a la estación ${nextSt.id}`;

          applyPeakExcessTransfer(i, nextIdx, side, giveSec, label, fillsEmptyNext);
        }
      }

      // Step 3: If STILL exceeding Takt Time, place remaining excess into nearest FORWARD empty station
      // on the same side (or create new empty station(s) at the end), repeating ("y así sucesivamente")
      let safety = 0;
      let usedFullContinuation = false;

      while (safety < 25) {
        safety++;
        const st = working[i];
        const stBase = getSideBaseSeconds(st, side);
        if (stBase <= maxBaseCap || stBase <= 1 || isSideLocked(st, side)) {
          break;
        }

        const remainingExcess = Math.min(stBase - maxBaseCap, stBase - 1);
        const giveSec = Math.min(remainingExcess, maxBaseCap);
        if (giveSec <= 0) break;

        // 1) Nearest forward station (idx > i) already created for this origin with this side empty
        let targetIdx = working.findIndex(
          (cand, idx) =>
            idx > i &&
            continuationParentByStationId.get(cand.id) === st.id &&
            getSideBaseSeconds(cand, side) === 0
        );

        // 2) Nearest forward station (idx > i) whose same side is empty (0 s), strictly downstream
        let createdNewStation = false;
        if (targetIdx < 0) {
          targetIdx = working.findIndex(
            (cand, idx) => idx > i && getSideBaseSeconds(cand, side) === 0
          );

          if (targetIdx >= 0) {
            const targetCand = working[targetIdx];
            const bothSidesEmpty =
              targetCand.leftSubtasks.length === 0 &&
              targetCand.rightSubtasks.length === 0;
            if (bothSidesEmpty && (giveSec >= maxBaseCap || usedFullContinuation)) {
              const count = (continuationCountByOriginId.get(st.id) ?? 0) + 1;
              continuationCountByOriginId.set(st.id, count);
              const suffix = count > 1 ? ` (${count})` : '';
              working[targetIdx] = syncStationFromSubtasks({
                ...targetCand,
                name: `Continuación de ensamble Estación ${st.id}${suffix}`,
                zone: st.zone,
              });
              continuationParentByStationId.set(targetCand.id, st.id);
            }
          }
        }

        // 3) If no forward empty same-side station exists, append a new empty station at the end of the line
        if (targetIdx < 0) {
          if (working.length >= MAX_STATIONS) break;
          createdNewStation = true;
          const newId = working.length + 1;
          const newCode = `E${String(newId).padStart(2, '0')}`;
          const count = (continuationCountByOriginId.get(st.id) ?? 0) + 1;
          continuationCountByOriginId.set(st.id, count);
          const suffix = count > 1 ? ` (${count})` : '';
          const contStationName = `Continuación de ensamble Estación ${st.id}${suffix}`;
          const newStation = syncStationFromSubtasks({
            id: newId,
            code: newCode,
            name: contStationName,
            zone: st.zone,
            leftTask: '',
            rightTask: '',
            leftTimeSec: 0,
            rightTimeSec: 0,
            leftSubtasks: [],
            rightSubtasks: [],
            leftEfficiency: 1,
            rightEfficiency: 1,
            kaizenBoost: false,
          });
          working.push(newStation);
          targetIdx = working.length - 1;
          continuationParentByStationId.set(newStation.id, st.id);

          moves.push({
            id: `create-cont-${st.id}-${newId}-${++stepCounter}`,
            type: 'create_station',
            stationId: newId,
            secondsMoved: 0,
            impactSec: 0,
            description: `Crear estación vacía ${newId} (${newCode}: "${contStationName}") para continuar el ensamble de la estación ${st.id} sin superar el Takt Time (${settings.taktTimeSec} segundos).`,
          });
        }

        const fillsStation = giveSec >= maxBaseCap;
        if (fillsStation) {
          usedFullContinuation = true;
        }
        const isContinuation =
          fillsStation || usedFullContinuation || createdNewStation;
        const targetSt = working[targetIdx];
        const label = isContinuation
          ? `Continuación de ensamble de la estación ${st.id} (${giveSec} seg)`
          : `Pasar actividad de ${giveSec} seg de la estación ${st.id} a la estación ${targetSt.id}`;

        const moved = applyPeakExcessTransfer(
          i,
          targetIdx,
          side,
          giveSec,
          label,
          isContinuation
        );
        if (moved <= 0) break;
      }
    }
  }

  const afterAnalytics = computeLineAnalytics(working, settings);

  return {
    moves,
    proposedStations: working,
    beforeAnalytics,
    afterAnalytics,
  };
}

/**
 * Discrete Subtask-Based Line Balancing Optimizer:
 * 0. Empty Side Fill: when a station has 0 subtasks on a side ("sin 1 operador"),
 *    pulls subtasks from the next adjacent station (i + 1 -> i) on the SAME side
 *    within Takt capacity, cascading down the line when permitted.
 * 1. Intra-station Dual Balancing: moves discrete subtasks (with canSwitchSide = true)
 *    between Left & Right operators within the same station.
 * 2. Inter-station Adjacent Balancing (SAME SIDE ONLY): transfers discrete subtasks
 *    from overloaded/bottleneck stations to strictly adjacent neighbors (stationId +/- 1)
 *    on the exact same side (left -> left or right -> right). Never skips stations or crosses sides.
 * 3. Downstream Displacement & New Station Creation: if any station STILL exceeds Takt Time,
 *    displaces subtasks forward to strictly adjacent stations (same side only), creating
 *    new stations at the end of the production line as needed so no station exceeds Takt Time.
 * 4. Final Dual Symmetry Polish on newly balanced/created stations.
 */
export function buildBottleneckOptimizationPlan(
  currentStations: StationConfig[],
  settings: SimulationSettings
): OptimizationPlan {
  if (settings.peakBalancingMode) {
    return buildPeakOptimizationPlan(currentStations, settings);
  }

  const beforeAnalytics = computeLineAnalytics(currentStations, settings);
  const working = currentStations.map(cloneStation);
  const moves: OptimizationMove[] = [];

  // Track each subtask's original station and side so Step 2 balancing
  // never cascades a subtask beyond 1 adjacent station or crosses sides between stations.
  const originMap = new Map<string, { stationId: number; side: 'left' | 'right' }>();
  for (const st of working) {
    for (const sub of st.leftSubtasks) {
      originMap.set(sub.id, { stationId: st.id, side: 'left' });
    }
    for (const sub of st.rightSubtasks) {
      originMap.set(sub.id, { stationId: st.id, side: 'right' });
    }
  }

  const targetAssemblyCap = Math.max(
    1,
    settings.taktTimeSec - getEffectiveTransferSec(settings.transferTimeSec)
  );

  // Step 0: Fill empty station sides ("sin 1 operador") by shifting operations
  // from the next adjacent station (i + 1 -> i) on the same side within Takt limit.
  for (let pass = 0; pass < working.length; pass++) {
    let filledAnyInPass = false;

    for (let i = 0; i < working.length - 1; i++) {
      for (const side of ['left', 'right'] as const) {
        const initDst =
          side === 'left' ? working[i].leftSubtasks : working[i].rightSubtasks;
        const initSrc =
          side === 'left'
            ? working[i + 1].leftSubtasks
            : working[i + 1].rightSubtasks;

        if (initDst.length > 0 || initSrc.length === 0) continue;

        let safety = 0;
        while (safety < 50) {
          safety++;
          const st = working[i];
          const nextSt = working[i + 1];
          const dstList = side === 'left' ? st.leftSubtasks : st.rightSubtasks;
          const srcList =
            side === 'left' ? nextSt.leftSubtasks : nextSt.rightSubtasks;

          if (srcList.length === 0) break;

          const currentEff = getEffectiveSide(st, side);
          const beforeNextSide = getEffectiveSide(nextSt, side);

          let pickIdx = -1;
          for (let subIdx = 0; subIdx < srcList.length; subIdx++) {
            const sub = srcList[subIdx];
            if (sub.lockedToStation) continue;
            if (
              currentEff + getSubtaskEffectiveSec(st, side, sub) <=
              targetAssemblyCap + 0.01
            ) {
              pickIdx = subIdx;
              break;
            }
          }

          if (pickIdx < 0 && dstList.length === 0) {
            let minSec = Infinity;
            for (let subIdx = 0; subIdx < srcList.length; subIdx++) {
              if (srcList[subIdx].lockedToStation) continue;
              if (srcList[subIdx].timeSec < minSec) {
                minSec = srcList[subIdx].timeSec;
                pickIdx = subIdx;
              }
            }
          }

          if (pickIdx < 0) break;

          const [moved] = srcList.splice(pickIdx, 1);
          dstList.push(moved);

          working[i] = syncStationFromSubtasks(st);
          working[i + 1] = syncStationFromSubtasks(nextSt);

          const afterNextSide = getEffectiveSide(working[i + 1], side);
          const impact = Number(
            Math.max(0, beforeNextSide - afterNextSide).toFixed(1)
          );
          const sideLabel = side === 'left' ? 'izquierdo' : 'derecho';

          moves.push({
            id: `fill-empty-${nextSt.id}-${st.id}-${moved.id}-${pass}-${safety}`,
            type: 'transfer_adjacent',
            stationId: nextSt.id,
            targetStationId: st.id,
            fromSide: side,
            toSide: side,
            subtaskName: moved.name,
            secondsMoved: moved.timeSec,
            impactSec: impact,
            description: `Transferir subtarea "${moved.name}" (${moved.timeSec} segundos) de la Estación ${nextSt.id} (${nextSt.name}), lado ${sideLabel}, hacia la Estación ${st.id} (${st.name}), lado ${sideLabel} para rellenar espacio vacío.`,
          });
          filledAnyInPass = true;
        }
      }
    }

    if (!filledAnyInPass) break;
  }

  const runIntraStationDualBalance = (
    stationIdx: number,
    idPrefix: string,
    respectCap: number | null
  ) => {
    let improved = true;
    let safety = 0;
    while (improved && safety < 10) {
      safety++;
      improved = false;
      const st = working[stationIdx];
      const { effLeft, effRight } = getEffectiveTimes(st);
      const currentMax = Math.max(effLeft, effRight);
      const currentDiff = Math.abs(effLeft - effRight);

      if (currentDiff < 2) break;

      const fromSide: 'left' | 'right' = effLeft > effRight ? 'left' : 'right';
      const toSide: 'left' | 'right' = fromSide === 'left' ? 'right' : 'left';
      const sourceList = fromSide === 'left' ? st.leftSubtasks : st.rightSubtasks;
      if (sourceList.length <= 1) break;

      let bestSubIdx = -1;
      let bestNewMax = currentMax;
      let bestNewDiff = currentDiff;

      for (let idx = 0; idx < sourceList.length; idx++) {
        const candidate = sourceList[idx];
        if (!candidate.canSwitchSide) continue;
        const test = cloneStation(st);
        const testSrc = fromSide === 'left' ? test.leftSubtasks : test.rightSubtasks;
        const testDst = toSide === 'left' ? test.leftSubtasks : test.rightSubtasks;
        const [removed] = testSrc.splice(idx, 1);
        testDst.push(removed);
        const synced = syncStationFromSubtasks(test);
        const times = getEffectiveTimes(synced);
        const newMax = Math.max(times.effLeft, times.effRight);
        const newDiff = Math.abs(times.effLeft - times.effRight);

        if (respectCap !== null && newMax > respectCap + 0.01 && newMax > currentMax) {
          continue;
        }

        if (
          newMax < bestNewMax - 0.1 ||
          (Math.abs(newMax - bestNewMax) < 0.1 && newDiff < bestNewDiff - 0.5)
        ) {
          bestNewMax = newMax;
          bestNewDiff = newDiff;
          bestSubIdx = idx;
        }
      }

      if (bestSubIdx >= 0) {
        const src = fromSide === 'left' ? st.leftSubtasks : st.rightSubtasks;
        const dst = toSide === 'left' ? st.leftSubtasks : st.rightSubtasks;
        const [moved] = src.splice(bestSubIdx, 1);
        dst.push(moved);
        working[stationIdx] = syncStationFromSubtasks(st);

        const impact = Number(Math.max(0, currentMax - bestNewMax).toFixed(1));
        moves.push({
          id: `${idPrefix}-${st.id}-${moved.id}-${safety}`,
          type: 'rebalance_dual',
          stationId: st.id,
          fromSide,
          toSide,
          subtaskName: moved.name,
          secondsMoved: moved.timeSec,
          impactSec: impact,
          description: `Estación ${st.id} (${st.name}): Mover subtarea "${moved.name}" (${moved.timeSec} segundos) del lado ${
            fromSide === 'left' ? 'izquierdo' : 'derecho'
          } al lado ${toSide === 'left' ? 'izquierdo' : 'derecho'}.`,
        });
        improved = true;
      }
    }
  };

  // Step 1: Intra-station Left <-> Right subtask rebalancing (only canSwitchSide)
  for (let i = 0; i < working.length; i++) {
    runIntraStationDualBalance(i, 'dual', null);
  }

  // Step 2a: Inter-station bottleneck balancing to strictly adjacent stations on the SAME side only
  for (let pass = 0; pass < 25; pass++) {
    const analytics = computeLineAnalytics(working, settings);
    const bnIndex = analytics.bottleneckStationId - 1;
    const bn = working[bnIndex];
    const bnTimes = getEffectiveTimes(bn);
    const bnCycle = Math.max(bnTimes.effLeft, bnTimes.effRight);

    const candidateNeighbors: number[] = [];
    if (bnIndex > 0) candidateNeighbors.push(bnIndex - 1);
    if (bnIndex < working.length - 1) candidateNeighbors.push(bnIndex + 1);

    let bestMove: {
      neighborIdx: number;
      fromSide: 'left' | 'right';
      toSide: 'left' | 'right';
      subIdx: number;
      subtask: Subtask;
      newMaxPair: number;
      newBnCycle: number;
      newNeighborCycle: number;
    } | null = null;

    const sidesToCheck: Array<'left' | 'right'> =
      bnTimes.effLeft >= bnTimes.effRight ? ['left', 'right'] : ['right', 'left'];

    for (const fromSide of sidesToCheck) {
      const srcList = fromSide === 'left' ? bn.leftSubtasks : bn.rightSubtasks;
      if (srcList.length <= 1) continue;

      for (let subIdx = 0; subIdx < srcList.length; subIdx++) {
        const sub = srcList[subIdx];
        if (sub.lockedToStation) continue;
        const origin = originMap.get(sub.id);

        for (const neighborIdx of candidateNeighbors) {
          const neighbor = working[neighborIdx];
          // Strictly same side only (left -> left, right -> right)
          const toSide: 'left' | 'right' = fromSide;

          // Prevent cascading beyond 1 adjacent station or indirect cross-side+station hops
          if (
            origin &&
            (Math.abs(neighbor.id - origin.stationId) > 1 ||
              (neighbor.id !== origin.stationId && toSide !== origin.side))
          ) {
            continue;
          }

          const testBn = cloneStation(bn);
          const testNb = cloneStation(neighbor);

          const testSrc = fromSide === 'left' ? testBn.leftSubtasks : testBn.rightSubtasks;
          const testDst = toSide === 'left' ? testNb.leftSubtasks : testNb.rightSubtasks;

          const [removed] = testSrc.splice(subIdx, 1);
          testDst.push(removed);

          const syncedBn = syncStationFromSubtasks(testBn);
          const syncedNb = syncStationFromSubtasks(testNb);

          const newBnCycle = getStationCycle(syncedBn);
          const newNbCycle = getStationCycle(syncedNb);
          const newPairMax = Math.max(newBnCycle, newNbCycle);

          if (newPairMax < bnCycle - 0.5) {
            if (
              !bestMove ||
              newPairMax < bestMove.newMaxPair - 0.1 ||
              (Math.abs(newPairMax - bestMove.newMaxPair) <= 0.1 &&
                newNbCycle < bestMove.newNeighborCycle)
            ) {
              bestMove = {
                neighborIdx,
                fromSide,
                toSide,
                subIdx,
                subtask: sub,
                newMaxPair: newPairMax,
                newBnCycle,
                newNeighborCycle: newNbCycle,
              };
            }
          }
        }
      }
    }

    if (!bestMove) break;

    const targetNb = working[bestMove.neighborIdx];
    const srcList = bestMove.fromSide === 'left' ? bn.leftSubtasks : bn.rightSubtasks;
    const dstList = bestMove.toSide === 'left' ? targetNb.leftSubtasks : targetNb.rightSubtasks;

    const [moved] = srcList.splice(bestMove.subIdx, 1);
    dstList.push(moved);
    working[bnIndex] = syncStationFromSubtasks(bn);
    working[bestMove.neighborIdx] = syncStationFromSubtasks(targetNb);

    const impact = Number(Math.max(0, bnCycle - bestMove.newMaxPair).toFixed(1));
    const sideLabel = bestMove.fromSide === 'left' ? 'izquierdo' : 'derecho';
    moves.push({
      id: `xfer-${bn.id}-${targetNb.id}-${moved.id}-${pass}`,
      type: 'transfer_adjacent',
      stationId: bn.id,
      targetStationId: targetNb.id,
      fromSide: bestMove.fromSide,
      toSide: bestMove.toSide,
      subtaskName: moved.name,
      secondsMoved: moved.timeSec,
      impactSec: impact,
      description: `Transferir subtarea "${moved.name}" (${moved.timeSec} segundos) de la Estación ${bn.id} (${bn.name}), lado ${sideLabel}, hacia la Estación ${targetNb.id} (${targetNb.name}), lado ${sideLabel}.`,
    });
  }

  // Step 2b: Absorb remaining slack in adjacent stations on the SAME side before expanding line
  let slackPass = 0;
  let slackMoved = true;
  while (slackMoved && slackPass < 30) {
    slackMoved = false;
    slackPass++;
    for (let i = 0; i < working.length; i++) {
      const st = working[i];
      for (const side of ['left', 'right'] as const) {
        const beforeSide = getEffectiveSide(st, side);
        if (beforeSide <= targetAssemblyCap + 0.01) continue;
        const srcList = side === 'left' ? st.leftSubtasks : st.rightSubtasks;
        if (srcList.length <= 1) continue;

        const neighborIndices: number[] = [];
        if (i > 0) neighborIndices.push(i - 1);
        if (i < working.length - 1) neighborIndices.push(i + 1);

        let picked: { neighborIdx: number; subIdx: number; newNbSide: number; afterSide: number } | null = null;
        for (let subIdx = 0; subIdx < srcList.length; subIdx++) {
          const sub = srcList[subIdx];
          if (sub.lockedToStation) continue;
          const origin = originMap.get(sub.id);
          for (const neighborIdx of neighborIndices) {
            const nb = working[neighborIdx];
            if (
              origin &&
              (Math.abs(nb.id - origin.stationId) > 1 ||
                (nb.id !== origin.stationId && side !== origin.side))
            ) {
              continue;
            }
            const testSt = cloneStation(st);
            const testNb = cloneStation(nb);
            const tSrc = side === 'left' ? testSt.leftSubtasks : testSt.rightSubtasks;
            const tDst = side === 'left' ? testNb.leftSubtasks : testNb.rightSubtasks;
            const [rem] = tSrc.splice(subIdx, 1);
            tDst.push(rem);
            const sSt = syncStationFromSubtasks(testSt);
            const sNb = syncStationFromSubtasks(testNb);
            const newNbSide = getEffectiveSide(sNb, side);
            const afterSide = getEffectiveSide(sSt, side);

            if (newNbSide <= targetAssemblyCap + 0.01 && afterSide < beforeSide - 0.1) {
              if (!picked || newNbSide < picked.newNbSide) {
                picked = { neighborIdx, subIdx, newNbSide, afterSide };
              }
            }
          }
        }

        if (picked) {
          const targetNb = working[picked.neighborIdx];
          const sList = side === 'left' ? st.leftSubtasks : st.rightSubtasks;
          const dList = side === 'left' ? targetNb.leftSubtasks : targetNb.rightSubtasks;
          const [moved] = sList.splice(picked.subIdx, 1);
          dList.push(moved);
          working[i] = syncStationFromSubtasks(st);
          working[picked.neighborIdx] = syncStationFromSubtasks(targetNb);
          const sideLabel = side === 'left' ? 'izquierdo' : 'derecho';
          const impact = Number(Math.max(0, beforeSide - picked.afterSide).toFixed(1));
          moves.push({
            id: `slack-${st.id}-${targetNb.id}-${moved.id}-${slackPass}`,
            type: 'transfer_adjacent',
            stationId: st.id,
            targetStationId: targetNb.id,
            fromSide: side,
            toSide: side,
            subtaskName: moved.name,
            secondsMoved: moved.timeSec,
            impactSec: impact,
            description: `Transferir subtarea "${moved.name}" (${moved.timeSec} segundos) de la Estación ${st.id} (${st.name}), lado ${sideLabel}, hacia la Estación ${targetNb.id} (${targetNb.name}), lado ${sideLabel}.`,
          });
          slackMoved = true;
        }
      }
    }
  }

  // Step 3: Downstream Ripple & New Station Creation at the End of the Line
  // Any station still exceeding Takt Time pushes displaced subtasks to the next adjacent station
  // (strictly same side), creating new stations at the end of the production line as needed.
  const MAX_STATIONS = 60;
  let totalRippleMoves = 0;

  for (let i = 0; i < working.length && working.length <= MAX_STATIONS; i++) {
    // First try intra-station rebalancing (canSwitchSide) if the opposite side has slack below Takt
    runIntraStationDualBalance(i, `dual-takt-${i + 1}`, targetAssemblyCap);

    for (const side of ['left', 'right'] as const) {
      let sideSafety = 0;
      while (
        getEffectiveSide(working[i], side) > targetAssemblyCap + 0.01 &&
        (side === 'left' ? working[i].leftSubtasks : working[i].rightSubtasks).length > 1 &&
        sideSafety < 50 &&
        totalRippleMoves < 3000
      ) {
        sideSafety++;
        totalRippleMoves++;
        const st = working[i];
        const srcList = side === 'left' ? st.leftSubtasks : st.rightSubtasks;
        const currentEffSide = getEffectiveSide(st, side);
        const excess = currentEffSide - targetAssemblyCap;

        // Pick best candidate subtask (unlocked) to displace forward to station i + 1 (same side)
        let bestIdx = -1;
        let bestScore: [number, number, number] | null = null;

        for (let subIdx = 0; subIdx < srcList.length; subIdx++) {
          const sub = srcList[subIdx];
          if (sub.lockedToStation) continue;
          const origin = originMap.get(sub.id);
          const hops = origin ? Math.abs(st.id - origin.stationId) : 0;
          const subEff = getSubtaskEffectiveSec(st, side, sub);
          const coversExcess = subEff >= excess - 0.05 ? 0 : 1;
          const distanceMetric =
            coversExcess === 0 ? subEff - excess : -subEff;

          const score: [number, number, number] = [hops, coversExcess, distanceMetric];
          if (
            !bestScore ||
            score[0] < bestScore[0] ||
            (score[0] === bestScore[0] && score[1] < bestScore[1]) ||
            (score[0] === bestScore[0] &&
              score[1] === bestScore[1] &&
              score[2] < bestScore[2])
          ) {
            bestScore = score;
            bestIdx = subIdx;
          }
        }

        if (bestIdx < 0) break;

        // Create a new station at the end of the line if we are at the last station
        if (i + 1 >= working.length) {
          if (working.length >= MAX_STATIONS) break;
          const newId = working.length + 1;
          const newCode = `E${String(newId).padStart(2, '0')}`;
          const lastZone = working[working.length - 1]?.zone || 'Calidad y Fluidos';
          const newName = `Balanceo Final ${newCode}`;
          const newStation = syncStationFromSubtasks({
            id: newId,
            code: newCode,
            name: newName,
            zone: lastZone,
            leftTask: '',
            rightTask: '',
            leftTimeSec: 0,
            rightTimeSec: 0,
            leftSubtasks: [],
            rightSubtasks: [],
            leftEfficiency: 1,
            rightEfficiency: 1,
            kaizenBoost: false,
          });
          working.push(newStation);
          moves.push({
            id: `create-station-${newId}`,
            type: 'create_station',
            stationId: newId,
            secondsMoved: 0,
            impactSec: 0,
            description: `Crear Estación ${newId} (${newName}) al final de la línea para absorber subtareas desplazadas y no sobrepasar el Takt Time (${settings.taktTimeSec} segundos).`,
          });
        }

        const nextSt = working[i + 1];
        const nextDst = side === 'left' ? nextSt.leftSubtasks : nextSt.rightSubtasks;
        const [moved] = srcList.splice(bestIdx, 1);
        nextDst.push(moved);

        working[i] = syncStationFromSubtasks(st);
        working[i + 1] = syncStationFromSubtasks(nextSt);

        const afterEffSide = getEffectiveSide(working[i], side);
        const impact = Number(Math.max(0, currentEffSide - afterEffSide).toFixed(1));
        const sideLabel = side === 'left' ? 'izquierdo' : 'derecho';

        moves.push({
          id: `ripple-${working[i].id}-${working[i + 1].id}-${moved.id}-${totalRippleMoves}`,
          type: 'transfer_adjacent',
          stationId: working[i].id,
          targetStationId: working[i + 1].id,
          fromSide: side,
          toSide: side,
          subtaskName: moved.name,
          secondsMoved: moved.timeSec,
          impactSec: impact,
          description: `Desplazar subtarea "${moved.name}" (${moved.timeSec} segundos) de la Estación ${working[i].id} (${working[i].name}), lado ${sideLabel}, hacia la Estación ${working[i + 1].id} (${working[i + 1].name}), lado ${sideLabel}.`,
        });
      }
    }
  }

  // Step 5: Final Dual Symmetry Polish on any newly created stations (respecting Takt cap & canSwitchSide)
  for (let i = currentStations.length; i < working.length; i++) {
    runIntraStationDualBalance(i, `dual-new-${i + 1}`, targetAssemblyCap);
  }

  const afterAnalytics = computeLineAnalytics(working, settings);

  return {
    moves,
    proposedStations: working,
    beforeAnalytics,
    afterAnalytics,
  };
}
