import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import {
  OptimizationPlan,
  StationAnalytics,
  StationConfig,
  Subtask,
} from '../types/simulation';

interface ReportOptimizerCardsPageProps {
  plan: OptimizationPlan;
  beforeStations?: StationConfig[];
  isApplied: boolean;
  taktTimeSec: number;
}

type CardMoveKind =
  | 'incoming'
  | 'outgoing'
  | 'internal'
  | 'kaizen'
  | 'create_station';

interface CardMoveEntry {
  id: string;
  stepNum: number;
  kind: CardMoveKind;
  subtaskName: string;
  secondsMoved: number;
  fromSide?: 'left' | 'right';
  toSide?: 'left' | 'right';
  peerCode?: string;
  fillsEmpty: boolean;
}

interface StationCardData {
  stationId: number;
  code: string;
  name: string;
  hasChanges: boolean;
  isNewStation: boolean;
  before: StationAnalytics;
  after: StationAnalytics;
  beforeConfig?: StationConfig;
  afterConfig?: StationConfig;
  entries: CardMoveEntry[];
}

function sideShort(side?: 'left' | 'right'): string {
  if (side === 'left') return 'Izq';
  if (side === 'right') return 'Der';
  return '';
}

interface OperatorMiniBarProps {
  sideLabel: string;
  seconds: number;
  hasOperator: boolean;
  maxBarSec: number;
  taktTimeSec: number;
  phase: 'before' | 'after' | 'unchanged';
  wasEmptyBefore?: boolean;
}

const OperatorMiniBar: React.FC<OperatorMiniBarProps> = ({
  sideLabel,
  seconds,
  hasOperator,
  maxBarSec,
  taktTimeSec,
  phase,
  wasEmptyBefore,
}) => {
  const widthPct = Math.min(100, Math.max(0, (seconds / maxBarSec) * 100));
  const taktPct = Math.min(97, Math.max(3, (taktTimeSec / maxBarSec) * 100));
  const overTakt = seconds > taktTimeSec + 0.05;

  const fillClass = !hasOperator
    ? ''
    : overTakt
      ? 'bg-rose-500'
      : phase === 'before'
        ? 'bg-slate-400'
        : phase === 'unchanged'
          ? 'bg-slate-500'
          : wasEmptyBefore
            ? 'bg-emerald-600'
            : 'bg-sky-600';

  return (
    <div className="flex items-center gap-1.5 text-[10px] leading-none">
      <span className="w-5 shrink-0 font-mono font-semibold text-slate-500">
        {sideLabel}
      </span>
      <div className="relative h-3 flex-1 overflow-hidden rounded-[3px] bg-slate-200/75">
        <div
          className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-emerald-700/75"
          style={{ left: `${taktPct}%` }}
          title={`Takt ${taktTimeSec}s`}
        />
        {!hasOperator ? (
          <div className="flex h-full w-full items-center justify-center rounded-[3px] border border-dashed border-amber-500 bg-amber-50 font-mono text-[8px] font-semibold text-amber-800">
            Sin op.
          </div>
        ) : (
          <div
            className={`h-full rounded-[3px] ${fillClass}`}
            style={{ width: `${Math.max(4, widthPct)}%` }}
          />
        )}
      </div>
      <span
        className={`w-7 shrink-0 text-right font-mono tabular-nums ${
          !hasOperator
            ? 'font-semibold text-amber-700'
            : overTakt
              ? 'font-semibold text-rose-700'
              : phase === 'after'
                ? 'font-semibold text-slate-900'
                : 'text-slate-600'
        }`}
      >
        {hasOperator ? `${seconds.toFixed(0)}s` : '0s'}
      </span>
    </div>
  );
};

interface ResultingSideColumnProps {
  side: 'left' | 'right';
  title: string;
  subtasks: Subtask[];
  totalEffectiveSec: number;
  hasOperator: boolean;
  taktTimeSec: number;
  wasEmptyBefore: boolean;
  stationHasChanges: boolean;
  sameSideBeforeIds: Set<string>;
  sameSideBeforeSeconds: Map<string, number>;
  sameSideBeforeNames: Map<string, string>;
  oppositeSideBeforeIds: Set<string>;
  incomingEntries: CardMoveEntry[];
  internalEntries: CardMoveEntry[];
}

const ResultingSideColumn: React.FC<ResultingSideColumnProps> = ({
  side,
  title,
  subtasks,
  totalEffectiveSec,
  hasOperator,
  taktTimeSec,
  wasEmptyBefore,
  stationHasChanges,
  sameSideBeforeIds,
  sameSideBeforeSeconds,
  sameSideBeforeNames,
  oppositeSideBeforeIds,
  incomingEntries,
  internalEntries,
}) => {
  const overTakt = totalEffectiveSec > taktTimeSec + 0.05;
  const sideIncomingEntries = incomingEntries.filter((e) => e.toSide === side);

  const findIncomingMeta = (subName: string) =>
    incomingEntries.find(
      (e) =>
        e.toSide === side &&
        e.subtaskName.trim().toLowerCase() === subName.trim().toLowerCase()
    ) ??
    incomingEntries.find(
      (e) =>
        e.subtaskName.trim().toLowerCase() === subName.trim().toLowerCase()
    );

  const findInternalMeta = (subName: string) =>
    internalEntries.find(
      (e) =>
        e.toSide === side &&
        e.subtaskName.trim().toLowerCase() === subName.trim().toLowerCase()
    );

  return (
    <div
      className={`flex flex-col rounded-md border p-2 ${
        !hasOperator
          ? 'border-dashed border-amber-300 bg-amber-50/35'
          : wasEmptyBefore
            ? 'border-emerald-200 bg-emerald-50/25'
            : stationHasChanges
              ? 'border-slate-200 bg-slate-50/50'
              : 'border-slate-200/80 bg-white/70'
      }`}
    >
      {/* Side Header */}
      <div className="mb-1.5 flex items-center justify-between gap-1 border-b border-slate-200/80 pb-1">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              !hasOperator
                ? 'bg-amber-500'
                : !stationHasChanges
                  ? 'bg-slate-400'
                  : side === 'left'
                    ? 'bg-sky-600'
                    : 'bg-indigo-600'
            }`}
          />
          <span className="text-[10.5px] font-bold tracking-wide text-slate-800 uppercase print:text-[9.5px]">
            {title}
          </span>
          <span className="font-mono text-[9.5px] text-slate-400">
            ({subtasks.length})
          </span>
        </div>

        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums print:text-[9px] ${
            !hasOperator
              ? 'bg-amber-100 text-amber-800'
              : overTakt
                ? 'bg-rose-100 text-rose-800'
                : 'bg-slate-200/80 text-slate-800'
          }`}
          title="Incluye +17% de tiempo estándar"
        >
          {hasOperator ? `${totalEffectiveSec.toFixed(1)}s est.` : '0s'}
        </span>
      </div>

      {/* Resulting Subtasks List for This Side */}
      {subtasks.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded border border-dashed border-amber-300 bg-amber-50/70 px-2 py-3 text-center font-mono text-[10px] font-medium text-amber-800 print:py-2 print:text-[9px]">
          Sin operador asignado (0 s)
        </div>
      ) : (
        <ul className="space-y-1">
          {subtasks.map((sub) => {
            const hadOriginInfo =
              sameSideBeforeIds.size > 0 || oppositeSideBeforeIds.size > 0;
            const stayedSameSide = sameSideBeforeIds.has(sub.id);
            const switchedSide = oppositeSideBeforeIds.has(sub.id);
            const incomingMeta =
              stationHasChanges && !stayedSameSide && !switchedSide
                ? findIncomingMeta(sub.name)
                : undefined;
            const internalMeta =
              stationHasChanges && switchedSide
                ? findInternalMeta(sub.name)
                : undefined;

            const beforeSec = sameSideBeforeSeconds.get(sub.id);
            const inPlaceDeltaSec =
              beforeSec !== undefined ? sub.timeSec - beforeSec : 0;
            const gainedTimeInPlace = stationHasChanges && inPlaceDeltaSec > 0;
            const splitTimeInPlace = stationHasChanges && inPlaceDeltaSec < 0;

            const isArrivedFromNeighbor =
              stationHasChanges &&
              (Boolean(incomingMeta) ||
                (hadOriginInfo && !stayedSameSide && !switchedSide));
            const isMovedInsideStation =
              stationHasChanges && (switchedSide || Boolean(internalMeta));

            const sideIncomingPeers = Array.from(
              new Set(
                sideIncomingEntries
                  .map((e) => e.peerCode)
                  .filter((code): code is string => Boolean(code))
              )
            ).join(', ');

            const sideIncomingSum = sideIncomingEntries.reduce(
              (sum, e) => sum + e.secondsMoved,
              0
            );
            const splitAsSeparateTransferBoxes =
              gainedTimeInPlace &&
              beforeSec !== undefined &&
              sideIncomingEntries.length > 0 &&
              sideIncomingSum === inPlaceDeltaSec;

            const displayedSubTimeSec = splitAsSeparateTransferBoxes
              ? beforeSec
              : sub.timeSec;
            const displayedSubName = splitAsSeparateTransferBoxes
              ? sameSideBeforeNames.get(sub.id) ?? sub.name
              : sub.name;

            return (
              <React.Fragment key={sub.id}>
                <li
                  className={`rounded border px-1.5 py-1 text-[10px] leading-snug print:text-[9px] ${
                    isArrivedFromNeighbor ||
                    (gainedTimeInPlace && !splitAsSeparateTransferBoxes)
                      ? 'border-emerald-300 bg-emerald-50/85 text-emerald-950'
                      : splitTimeInPlace
                        ? 'border-amber-300 bg-amber-50/60 text-slate-900'
                        : isMovedInsideStation
                          ? 'border-indigo-300 bg-indigo-50/80 text-indigo-950'
                          : stationHasChanges
                            ? 'border-slate-200/85 bg-white text-slate-800'
                            : 'border-slate-200/70 bg-white/85 text-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="min-w-0 flex-1 break-words font-medium">
                      {sub.lockedToStation && (
                        <Lock
                          className="mr-1 -mt-0.5 inline-block h-2.5 w-2.5 text-amber-700"
                          aria-label="Bloqueada en estación"
                        />
                      )}
                      {displayedSubName}
                    </span>
                    <span className="shrink-0 font-mono text-[9.5px] font-semibold text-slate-700 tabular-nums print:text-[8.5px]">
                      {displayedSubTimeSec}s
                    </span>
                  </div>

                  {(isArrivedFromNeighbor ||
                    isMovedInsideStation ||
                    (gainedTimeInPlace && !splitAsSeparateTransferBoxes) ||
                    splitTimeInPlace) && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[8.5px] font-semibold">
                      {isArrivedFromNeighbor && (
                        <span className="rounded bg-emerald-700 px-1 py-[1px] text-white">
                          + Recibida
                          {incomingMeta?.peerCode
                            ? ` de ${incomingMeta.peerCode}`
                            : ''}
                          {incomingMeta
                            ? ` (#${String(incomingMeta.stepNum).padStart(2, '0')})`
                            : ''}
                        </span>
                      )}
                      {!isArrivedFromNeighbor &&
                        gainedTimeInPlace &&
                        !splitAsSeparateTransferBoxes && (
                          <span className="rounded bg-emerald-700 px-1 py-[1px] text-white">
                            + Excedente recibido (+{inPlaceDeltaSec}s)
                            {sideIncomingPeers ? ` de ${sideIncomingPeers}` : ''}
                          </span>
                        )}
                      {splitTimeInPlace && (
                        <span className="rounded bg-amber-700 px-1 py-[1px] text-white">
                          Excedente cedido ({inPlaceDeltaSec}s)
                        </span>
                      )}
                      {incomingMeta?.fillsEmpty && (
                        <span className="rounded bg-emerald-100 px-1 py-[1px] text-emerald-900">
                          Rellena vacío
                        </span>
                      )}
                      {isMovedInsideStation && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-indigo-700 px-1 py-[1px] text-white">
                          <ArrowLeftRight className="h-2.5 w-2.5" />
                          De {side === 'left' ? 'Der' : 'Izq'}
                          {internalMeta
                            ? ` (#${String(internalMeta.stepNum).padStart(2, '0')})`
                            : ''}
                        </span>
                      )}
                    </div>
                  )}
                </li>

                {splitAsSeparateTransferBoxes &&
                  sideIncomingEntries.map((entry) => (
                    <li
                      key={`${sub.id}-recuadrito-${entry.id}`}
                      className="rounded border border-emerald-400 border-l-[3px] border-l-emerald-600 bg-emerald-50 px-1.5 py-1 text-[10px] leading-snug text-emerald-950 shadow-2xs print:text-[9px]"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="min-w-0 flex-1 break-words font-semibold">
                          {entry.id.startsWith('peak-merge-')
                            ? `Integrar de ${entry.peerCode ?? ''}: ${entry.subtaskName}`
                            : entry.subtaskName}
                        </span>
                        <span className="shrink-0 font-mono text-[9.5px] font-bold text-emerald-800 tabular-nums print:text-[8.5px]">
                          +{entry.secondsMoved}s
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[8.5px] font-semibold">
                        <span className="rounded bg-emerald-700 px-1 py-[1px] text-white">
                          + Excedente recibido de {entry.peerCode ?? ''} (#
                          {String(entry.stepNum).padStart(2, '0')})
                        </span>
                      </div>
                    </li>
                  ))}
              </React.Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export const ReportOptimizerCardsPage: React.FC<
  ReportOptimizerCardsPageProps
> = ({ plan, beforeStations, isApplied, taktTimeSec }) => {
  const { beforeAnalytics, afterAnalytics, moves, proposedStations } = plan;

  const optCycleDelta =
    beforeAnalytics.effectiveSystemCycleSec -
    afterAnalytics.effectiveSystemCycleSec;
  const optEffDelta =
    afterAnalytics.lineEfficiencyPct - beforeAnalytics.lineEfficiencyPct;
  const idleDelta =
    beforeAnalytics.totalIdleTimeSec - afterAnalytics.totalIdleTimeSec;

  const moveCategoryCounts = useMemo(() => {
    let fillEmptyCount = 0;
    let internalCount = 0;
    let balanceTransferCount = 0;

    moves.forEach((mv) => {
      if (mv.type === 'rebalance_dual') {
        internalCount += 1;
      } else if (mv.description.toLowerCase().includes('espacio vacío')) {
        fillEmptyCount += 1;
      } else {
        balanceTransferCount += 1;
      }
    });

    return { fillEmptyCount, internalCount, balanceTransferCount };
  }, [moves]);

  const { cards, maxBarSec, changedCount, unchangedCount } = useMemo(() => {
    const beforeMap = new Map<number, StationAnalytics>();
    const afterMap = new Map<number, StationAnalytics>();
    beforeAnalytics.stations.forEach((st) => beforeMap.set(st.id, st));
    afterAnalytics.stations.forEach((st) => afterMap.set(st.id, st));

    const beforeCfgMap = new Map<number, StationConfig>();
    beforeStations?.forEach((st) => beforeCfgMap.set(st.id, st));

    const afterCfgMap = new Map<number, StationConfig>();
    proposedStations.forEach((st) => afterCfgMap.set(st.id, st));

    const entriesByStation = new Map<number, CardMoveEntry[]>();
    const pushEntry = (stationId: number, entry: CardMoveEntry) => {
      const list = entriesByStation.get(stationId) ?? [];
      list.push(entry);
      entriesByStation.set(stationId, list);
    };

    moves.forEach((mv, idx) => {
      const stepNum = idx + 1;
      const cleanName = mv.subtaskName?.trim() || mv.description;
      const fillsEmpty = mv.description.toLowerCase().includes('espacio vacío');

      if (mv.type === 'rebalance_dual') {
        pushEntry(mv.stationId, {
          id: `${mv.id}-internal`,
          stepNum,
          kind: 'internal',
          subtaskName: cleanName,
          secondsMoved: mv.secondsMoved,
          fromSide: mv.fromSide,
          toSide: mv.toSide,
          fillsEmpty,
        });
        return;
      }

      if (mv.type === 'transfer_adjacent') {
        const sender = beforeMap.get(mv.stationId) ?? afterMap.get(mv.stationId);
        const receiver =
          mv.targetStationId !== undefined
            ? beforeMap.get(mv.targetStationId) ??
              afterMap.get(mv.targetStationId)
            : undefined;

        pushEntry(mv.stationId, {
          id: `${mv.id}-out`,
          stepNum,
          kind: 'outgoing',
          subtaskName: cleanName,
          secondsMoved: mv.secondsMoved,
          fromSide: mv.fromSide,
          toSide: mv.toSide,
          peerCode: receiver?.code,
          fillsEmpty,
        });

        if (mv.targetStationId !== undefined) {
          pushEntry(mv.targetStationId, {
            id: `${mv.id}-in`,
            stepNum,
            kind: 'incoming',
            subtaskName: cleanName,
            secondsMoved: mv.secondsMoved,
            fromSide: mv.fromSide,
            toSide: mv.toSide,
            peerCode: sender?.code,
            fillsEmpty,
          });
        }
        return;
      }

      if (mv.type === 'create_station') {
        pushEntry(mv.stationId, {
          id: `${mv.id}-create`,
          stepNum,
          kind: 'create_station',
          subtaskName: cleanName,
          secondsMoved: mv.secondsMoved,
          fromSide: mv.fromSide,
          toSide: mv.toSide,
          fillsEmpty,
        });
        return;
      }

      pushEntry(mv.stationId, {
        id: `${mv.id}-kaizen`,
        stepNum,
        kind: 'kaizen',
        subtaskName: cleanName,
        secondsMoved: mv.secondsMoved,
        fromSide: mv.fromSide,
        toSide: mv.toSide,
        fillsEmpty,
      });
    });

    // Include ALL stations in final order
    const allStationIds = afterAnalytics.stations
      .map((s) => s.id)
      .sort((a, b) => a - b);

    let peakSideSec = taktTimeSec * 1.15;
    let changed = 0;
    let unchanged = 0;
    const builtCards: StationCardData[] = [];

    for (const stationId of allStationIds) {
      const after = afterMap.get(stationId);
      if (!after) continue;

      const originalBefore = beforeMap.get(stationId);
      const isNewStation = !originalBefore;
      const before: StationAnalytics = originalBefore ?? {
        ...after,
        effLeft: 0,
        effRight: 0,
        hasLeftOperator: false,
        hasRightOperator: false,
        operatorCount: 0,
        stationCycle: 0,
        totalStationCycle: 0,
        imbalanceSec: 0,
        isBottleneck: false,
        exceedsTakt: false,
        utilizationPct: 0,
      };

      const entries = entriesByStation.get(stationId) ?? [];
      const beforeCfg = beforeCfgMap.get(stationId);
      const afterCfg = afterCfgMap.get(stationId);

      let configDiffers = false;
      if (beforeCfg && afterCfg) {
        const beforeL = beforeCfg.leftSubtasks
          .map((s) => `${s.id}:${s.timeSec}`)
          .join('|');
        const afterL = afterCfg.leftSubtasks
          .map((s) => `${s.id}:${s.timeSec}`)
          .join('|');
        const beforeR = beforeCfg.rightSubtasks
          .map((s) => `${s.id}:${s.timeSec}`)
          .join('|');
        const afterR = afterCfg.rightSubtasks
          .map((s) => `${s.id}:${s.timeSec}`)
          .join('|');
        configDiffers = beforeL !== afterL || beforeR !== afterR;
      }

      const hasChanges = entries.length > 0 || isNewStation || configDiffers;
      if (hasChanges) {
        changed += 1;
      } else {
        unchanged += 1;
      }

      peakSideSec = Math.max(
        peakSideSec,
        before.effLeft,
        before.effRight,
        after.effLeft,
        after.effRight
      );

      builtCards.push({
        stationId,
        code: after.code,
        name: after.name,
        hasChanges,
        isNewStation,
        before,
        after,
        beforeConfig: beforeCfg,
        afterConfig: afterCfg,
        entries,
      });
    }

    return {
      cards: builtCards,
      maxBarSec: Math.max(10, peakSideSec),
      changedCount: changed,
      unchangedCount: unchanged,
    };
  }, [
    beforeAnalytics.stations,
    afterAnalytics.stations,
    beforeStations,
    proposedStations,
    moves,
    taktTimeSec,
  ]);

  const gridColsClass =
    cards.length > 6
      ? 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 print:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-2 print:grid-cols-2';

  return (
    <section
      aria-label="Explicación Visual de Resultados y Cambios del Optimizador"
      className="space-y-3 print:space-y-2"
    >
      {/* Top Visual Summary & Strategy Breakdown */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 print:px-2.5 print:py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 print:text-xs">
              Resultados y Cambios del Optimizador — Explicación Visual (
              {moves.length})
            </h2>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums print:text-[9.5px] ${
                isApplied
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : moves.length > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {isApplied
                ? 'Plan aplicado'
                : moves.length > 0
                  ? 'Propuesta pendiente'
                  : 'Línea equilibrada'}
            </span>
            <span className="rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900 print:text-[9px]">
              Con cambios: {changedCount}
            </span>
            <span className="rounded border border-dashed border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 print:text-[9px]">
              Sin cambios: {unchangedCount}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-700 tabular-nums print:text-[10px]">
            <span>
              Ciclo: {beforeAnalytics.effectiveSystemCycleSec.toFixed(1)}s →{' '}
              <strong className="text-slate-950">
                {afterAnalytics.effectiveSystemCycleSec.toFixed(1)}s
              </strong>{' '}
              <span className="text-emerald-700">
                ({optCycleDelta > 0 ? `-${optCycleDelta.toFixed(1)}s` : '0.0s'})
              </span>
            </span>
            <span>
              Eficiencia: {beforeAnalytics.lineEfficiencyPct.toFixed(1)}% →{' '}
              <strong className="text-slate-950">
                {afterAnalytics.lineEfficiencyPct.toFixed(1)}%
              </strong>{' '}
              <span className="text-emerald-700">
                (
                {optEffDelta >= 0
                  ? `+${optEffDelta.toFixed(1)}%`
                  : `${optEffDelta.toFixed(1)}%`}
                )
              </span>
            </span>
            <span>
              Ocio: {beforeAnalytics.totalIdleTimeSec.toFixed(0)}s →{' '}
              <strong className="text-slate-950">
                {afterAnalytics.totalIdleTimeSec.toFixed(0)}s
              </strong>
              {idleDelta > 0 && (
                <span className="text-emerald-700">
                  {' '}
                  (-{idleDelta.toFixed(0)}s)
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Strategy Counts + Visual Legend (Changed vs Unchanged Cards & Subtasks) */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-1.5 text-[10.5px] text-slate-600 print:mt-1 print:pt-1 print:text-[9.5px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {moveCategoryCounts.fillEmptyCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" />
                {moveCategoryCounts.fillEmptyCount} para rellenar vacío
              </span>
            )}
            {moveCategoryCounts.internalCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-indigo-800">
                <span className="inline-block h-2 w-2 rounded-full bg-indigo-600" />
                {moveCategoryCounts.internalCount} cambios internos (Izq ↔ Der)
              </span>
            )}
            {moveCategoryCounts.balanceTransferCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-sky-800">
                <span className="inline-block h-2 w-2 rounded-full bg-sky-600" />
                {moveCategoryCounts.balanceTransferCount} transferencias entre
                estaciones
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 font-medium text-sky-900">
              <span className="inline-block h-2.5 w-3 rounded-[2px] border border-sky-400 border-l-[3px] border-l-sky-600 bg-white" />
              Estación con cambios
            </span>
            <span className="inline-flex items-center gap-1 text-slate-500">
              <span className="inline-block h-2.5 w-3 rounded-[2px] border border-dashed border-slate-400 bg-slate-100" />
              Estación sin cambios
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-emerald-400 bg-emerald-100" />
              Recibida
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-indigo-400 bg-indigo-100" />
              Izq ↔ Der
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-3 rounded-[2px] border border-dashed border-amber-500 bg-amber-50" />
              Sin operador
            </span>
          </div>
        </div>
      </div>

      {moves.length === 0 && (
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3.5 py-2 text-xs text-emerald-900 print:px-2.5 print:py-1.5 print:text-[10.5px]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            Línea equilibrada dentro del Takt objetivo ({taktTimeSec} s): todas
            las estaciones mantienen su distribución actual sin cambios
            pendientes.
          </span>
        </div>
      )}

      {/* All Stations Cards Grid (Modified vs Unmodified visually differentiated) */}
      <div className={`grid gap-3 print:gap-2 ${gridColsClass}`}>
        {cards.map((card) => {
          const cycleDelta =
            card.before.totalStationCycle - card.after.totalStationCycle;
          const filledEmpty =
            (!card.before.hasLeftOperator && card.after.hasLeftOperator) ||
            (!card.before.hasRightOperator && card.after.hasRightOperator);
          const resolvedOverTakt =
            card.before.exceedsTakt && !card.after.exceedsTakt;
          const stillOverTakt = card.after.exceedsTakt;

          const leftBeforeIds = new Set(
            (card.beforeConfig?.leftSubtasks ?? []).map((s) => s.id)
          );
          const rightBeforeIds = new Set(
            (card.beforeConfig?.rightSubtasks ?? []).map((s) => s.id)
          );
          const leftBeforeSeconds = new Map(
            (card.beforeConfig?.leftSubtasks ?? []).map((s) => [s.id, s.timeSec])
          );
          const rightBeforeSeconds = new Map(
            (card.beforeConfig?.rightSubtasks ?? []).map((s) => [s.id, s.timeSec])
          );
          const leftBeforeNames = new Map(
            (card.beforeConfig?.leftSubtasks ?? []).map((s) => [s.id, s.name])
          );
          const rightBeforeNames = new Map(
            (card.beforeConfig?.rightSubtasks ?? []).map((s) => [s.id, s.name])
          );

          const incomingEntries = card.entries.filter(
            (e) => e.kind === 'incoming'
          );
          const internalEntries = card.entries.filter(
            (e) => e.kind === 'internal'
          );
          const outgoingEntries = card.entries.filter(
            (e) => e.kind === 'outgoing'
          );

          const leftSubtasks = card.afterConfig?.leftSubtasks ?? [];
          const rightSubtasks = card.afterConfig?.rightSubtasks ?? [];

          const cardFrameClass = card.hasChanges
            ? stillOverTakt
              ? 'border-rose-300 border-l-4 border-l-rose-600 bg-white shadow-xs'
              : filledEmpty || resolvedOverTakt || card.isNewStation
                ? 'border-emerald-300 border-l-4 border-l-emerald-600 bg-white shadow-xs'
                : 'border-sky-300 border-l-4 border-l-sky-600 bg-white shadow-xs'
            : stillOverTakt
              ? 'border-dashed border-rose-300 bg-rose-50/25'
              : 'border-dashed border-slate-300 bg-slate-100/70';

          return (
            <article
              key={card.stationId}
              className={`flex flex-col justify-between rounded-lg border p-2.5 print:break-inside-avoid print:p-2 ${cardFrameClass}`}
            >
              <div>
                {/* Card Header */}
                <div
                  className={`flex items-start justify-between gap-2 border-b pb-1.5 ${
                    card.hasChanges ? 'border-slate-100' : 'border-slate-200/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-mono text-xs font-bold print:text-[10.5px] ${
                          card.hasChanges ? 'text-slate-950' : 'text-slate-600'
                        }`}
                      >
                        {card.code}
                      </span>
                      <h3
                        className={`truncate text-xs font-semibold print:text-[10.5px] ${
                          card.hasChanges ? 'text-slate-800' : 'text-slate-600'
                        }`}
                      >
                        {card.name}
                      </h3>

                      {card.hasChanges ? (
                        <>
                          <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-900">
                            Con cambios
                          </span>
                          {card.isNewStation && (
                            <span className="rounded bg-emerald-700 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white">
                              Nueva estación
                            </span>
                          )}
                          {filledEmpty && !card.isNewStation && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-800">
                              Vacío cubierto
                            </span>
                          )}
                          {!filledEmpty &&
                            !card.isNewStation &&
                            resolvedOverTakt && (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-800">
                                Cumple Takt
                              </span>
                            )}
                          {stillOverTakt && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-800">
                              &gt; Takt
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] font-medium text-slate-600">
                            Sin cambios
                          </span>
                          {stillOverTakt && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-800">
                              &gt; Takt
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right font-mono leading-tight tabular-nums">
                    {card.hasChanges ? (
                      <>
                        <div className="text-[11px] font-semibold text-slate-900 print:text-[9.5px]">
                          <span className="text-slate-400">
                            {card.isNewStation
                              ? '0s'
                              : `${card.before.totalStationCycle.toFixed(0)}s`}
                          </span>{' '}
                          →{' '}
                          <span
                            className={
                              stillOverTakt
                                ? 'text-rose-700'
                                : card.after.totalStationCycle <= taktTimeSec
                                  ? 'text-emerald-700'
                                  : 'text-slate-900'
                            }
                          >
                            {card.after.totalStationCycle.toFixed(0)}s
                          </span>
                        </div>
                        <div
                          className={`text-[9.5px] ${
                            cycleDelta > 0.05
                              ? 'text-emerald-700'
                              : cycleDelta < -0.05
                                ? 'text-sky-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {card.isNewStation
                            ? 'Estación añadida'
                            : cycleDelta > 0.05
                              ? `-${cycleDelta.toFixed(0)}s ciclo`
                              : cycleDelta < -0.05
                                ? `+${Math.abs(cycleDelta).toFixed(0)}s carga`
                                : 'Equilibra lados'}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          className={`text-[11px] font-semibold print:text-[9.5px] ${
                            stillOverTakt ? 'text-rose-700' : 'text-slate-700'
                          }`}
                        >
                          {card.after.totalStationCycle.toFixed(1)}s
                        </div>
                        <div className="text-[9px] text-slate-500">
                          Sin cambios
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Balance Bars: Before -> After for modified stations, static summary bar for unmodified */}
                {card.hasChanges ? (
                  <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded border border-slate-100 bg-slate-50/75 px-2 py-1">
                    <div className="space-y-0.5">
                      <div className="font-mono text-[8px] font-semibold tracking-wide text-slate-500 uppercase">
                        Antes
                      </div>
                      <OperatorMiniBar
                        sideLabel="Izq"
                        seconds={card.before.effLeft}
                        hasOperator={card.before.hasLeftOperator}
                        maxBarSec={maxBarSec}
                        taktTimeSec={taktTimeSec}
                        phase="before"
                      />
                      <OperatorMiniBar
                        sideLabel="Der"
                        seconds={card.before.effRight}
                        hasOperator={card.before.hasRightOperator}
                        maxBarSec={maxBarSec}
                        taktTimeSec={taktTimeSec}
                        phase="before"
                      />
                    </div>

                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />

                    <div className="space-y-0.5">
                      <div className="font-mono text-[8px] font-semibold tracking-wide text-sky-800 uppercase">
                        Después
                      </div>
                      <OperatorMiniBar
                        sideLabel="Izq"
                        seconds={card.after.effLeft}
                        hasOperator={card.after.hasLeftOperator}
                        maxBarSec={maxBarSec}
                        taktTimeSec={taktTimeSec}
                        phase="after"
                        wasEmptyBefore={
                          !card.before.hasLeftOperator &&
                          card.after.hasLeftOperator
                        }
                      />
                      <OperatorMiniBar
                        sideLabel="Der"
                        seconds={card.after.effRight}
                        hasOperator={card.after.hasRightOperator}
                        maxBarSec={maxBarSec}
                        taktTimeSec={taktTimeSec}
                        phase="after"
                        wasEmptyBefore={
                          !card.before.hasRightOperator &&
                          card.after.hasRightOperator
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-1.5 space-y-0.5 rounded border border-slate-200/80 bg-white/75 px-2 py-1">
                    <div className="flex items-center justify-between font-mono text-[8px] font-semibold tracking-wide text-slate-500 uppercase">
                      <span>Sin modificaciones respecto al estado inicial</span>
                      <span>Takt {taktTimeSec}s</span>
                    </div>
                    <OperatorMiniBar
                      sideLabel="Izq"
                      seconds={card.after.effLeft}
                      hasOperator={card.after.hasLeftOperator}
                      maxBarSec={maxBarSec}
                      taktTimeSec={taktTimeSec}
                      phase="unchanged"
                    />
                    <OperatorMiniBar
                      sideLabel="Der"
                      seconds={card.after.effRight}
                      hasOperator={card.after.hasRightOperator}
                      maxBarSec={maxBarSec}
                      taktTimeSec={taktTimeSec}
                      phase="unchanged"
                    />
                  </div>
                )}

                {/* Final State After Optimization: Two Side-by-Side Sections (Izquierda & Derecha) */}
                <div className="mt-2">
                  <div className="mb-1 flex items-center justify-between text-[9.5px] font-semibold tracking-wide text-slate-500 uppercase print:text-[8.5px]">
                    <span>
                      {card.hasChanges
                        ? 'Cómo queda (+17% est.)'
                        : 'Distribución actual (+17% est.)'}
                    </span>
                    <span className="font-mono text-slate-600">
                      Izq {card.after.effLeft.toFixed(1)}s | Der{' '}
                      {card.after.effRight.toFixed(1)}s
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 print:grid-cols-2">
                    <ResultingSideColumn
                      side="left"
                      title="Izquierda"
                      subtasks={leftSubtasks}
                      totalEffectiveSec={card.after.effLeft}
                      hasOperator={card.after.hasLeftOperator}
                      taktTimeSec={taktTimeSec}
                      wasEmptyBefore={
                        card.hasChanges &&
                        !card.before.hasLeftOperator &&
                        card.after.hasLeftOperator
                      }
                      stationHasChanges={card.hasChanges}
                      sameSideBeforeIds={leftBeforeIds}
                      sameSideBeforeSeconds={leftBeforeSeconds}
                      sameSideBeforeNames={leftBeforeNames}
                      oppositeSideBeforeIds={rightBeforeIds}
                      incomingEntries={incomingEntries}
                      internalEntries={internalEntries}
                    />

                    <ResultingSideColumn
                      side="right"
                      title="Derecha"
                      subtasks={rightSubtasks}
                      totalEffectiveSec={card.after.effRight}
                      hasOperator={card.after.hasRightOperator}
                      taktTimeSec={taktTimeSec}
                      wasEmptyBefore={
                        card.hasChanges &&
                        !card.before.hasRightOperator &&
                        card.after.hasRightOperator
                      }
                      stationHasChanges={card.hasChanges}
                      sameSideBeforeIds={rightBeforeIds}
                      sameSideBeforeSeconds={rightBeforeSeconds}
                      sameSideBeforeNames={rightBeforeNames}
                      oppositeSideBeforeIds={leftBeforeIds}
                      incomingEntries={incomingEntries}
                      internalEntries={internalEntries}
                    />
                  </div>
                </div>
              </div>

              {/* Compact Outgoing Summary Footer (if subtasks left this station) */}
              {outgoingEntries.length > 0 && (
                <div className="mt-2 rounded border border-amber-200/80 bg-amber-50/55 px-2 py-1 text-[9.5px] text-amber-950 print:text-[8.5px]">
                  <span className="font-mono font-semibold text-amber-900">
                    Salieron de esta estación:
                  </span>
                  <ul className="mt-0.5 space-y-0.5">
                    {outgoingEntries.map((out) => (
                      <li
                        key={out.id}
                        className="flex items-start justify-between gap-1.5"
                      >
                        <span className="min-w-0 flex-1 break-words">
                          <span className="font-mono font-semibold text-amber-800">
                            #{String(out.stepNum).padStart(2, '0')} (
                            {sideShort(out.fromSide)} → {out.peerCode}{' '}
                            {sideShort(out.toSide)}):
                          </span>{' '}
                          {out.subtaskName}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-amber-800 tabular-nums">
                          -{out.secondsMoved}s
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};
