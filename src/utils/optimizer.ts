import { syncStationFromSubtasks } from '../data/stations';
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
