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

type CardMoveKind = 'incoming' | 'outgoing' | 'internal' | 'kaizen';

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

interface AffectedStationCardData {
  stationId: number;
  code: string;
  name: string;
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
  phase: 'before' | 'after';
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
  sameSideBeforeIds: Set<string>;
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
  sameSideBeforeIds,
  oppositeSideBeforeIds,
  incomingEntries,
  internalEntries,
}) => {
  const overTakt = totalEffectiveSec > taktTimeSec + 0.05;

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
            : 'border-slate-200 bg-slate-50/50'
      }`}
    >
      {/* Side Header */}
      <div className="mb-1.5 flex items-center justify-between gap-1 border-b border-slate-200/80 pb-1">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              !hasOperator
                ? 'bg-amber-500'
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
              !stayedSameSide && !switchedSide
                ? findIncomingMeta(sub.name)
                : undefined;
            const internalMeta = switchedSide
              ? findInternalMeta(sub.name)
              : undefined;

            const isArrivedFromNeighbor =
              Boolean(incomingMeta) ||
              (hadOriginInfo && !stayedSameSide && !switchedSide);
            const isMovedInsideStation =
              switchedSide || Boolean(internalMeta);

            return (
              <li
                key={sub.id}
                className={`rounded border px-1.5 py-1 text-[10px] leading-snug print:text-[9px] ${
                  isArrivedFromNeighbor
                    ? 'border-emerald-300 bg-emerald-50/85 text-emerald-950'
                    : isMovedInsideStation
                      ? 'border-indigo-300 bg-indigo-50/80 text-indigo-950'
                      : 'border-slate-200/85 bg-white text-slate-800'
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
                    {sub.name}
                  </span>
                  <span className="shrink-0 font-mono text-[9.5px] font-semibold text-slate-700 tabular-nums print:text-[8.5px]">
                    {sub.timeSec}s
                  </span>
                </div>

                {(isArrivedFromNeighbor || isMovedInsideStation) && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[8.5px] font-semibold">
                    {isArrivedFromNeighbor && (
                      <span className="rounded bg-emerald-700 px-1 py-[1px] text-white">
                        + Recibida
                        {incomingMeta?.peerCode
                          ? ` de ${incomingMeta.peerCode}`
                          : ''}
                        {incomingMeta ? ` (#${String(incomingMeta.stepNum).padStart(2, '0')})` : ''}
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

  const { cards, maxBarSec } = useMemo(() => {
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

    // Only stations that actually had changes
    const affectedIds = Array.from(entriesByStation.keys()).sort(
      (a, b) => a - b
    );

    let peakSideSec = taktTimeSec * 1.15;
    const builtCards: AffectedStationCardData[] = [];

    for (const stationId of affectedIds) {
      const before = beforeMap.get(stationId) ?? afterMap.get(stationId);
      const after = afterMap.get(stationId) ?? beforeMap.get(stationId);
      if (!before || !after) continue;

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
        before,
        after,
        beforeConfig: beforeCfgMap.get(stationId),
        afterConfig: afterCfgMap.get(stationId),
        entries: entriesByStation.get(stationId) ?? [],
      });
    }

    return {
      cards: builtCards,
      maxBarSec: Math.max(10, peakSideSec),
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
            {cards.length > 0 && (
              <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 print:text-[9px]">
                Solo estaciones modificadas: {cards.length}
              </span>
            )}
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

        {/* Strategy Counts + Subtask Color Legend */}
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
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-emerald-400 bg-emerald-100" />
              Recibida de otra estación
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-indigo-400 bg-indigo-100" />
              Movida Izq ↔ Der
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-slate-300 bg-white" />
              Permanece igual
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-3 rounded-[2px] border border-dashed border-amber-500 bg-amber-50" />
              Sin operador
            </span>
          </div>
        </div>
      </div>

      {/* Modified Stations Cards Grid */}
      {cards.length === 0 ? (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
          <div>
            <p className="font-semibold">
              Línea equilibrada dentro del Takt objetivo ({taktTimeSec} s)
            </p>
            <p className="mt-0.5 text-emerald-800/80">
              No hay estaciones con cambios para mostrar en tarjetas.
            </p>
          </div>
        </div>
      ) : (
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

            return (
              <article
                key={card.stationId}
                className={`flex flex-col justify-between rounded-lg border bg-white p-2.5 shadow-2xs print:break-inside-avoid print:p-2 ${
                  stillOverTakt
                    ? 'border-rose-200'
                    : filledEmpty || resolvedOverTakt
                      ? 'border-emerald-200'
                      : 'border-slate-200'
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-900 print:text-[10.5px]">
                          {card.code}
                        </span>
                        <h3 className="truncate text-xs font-semibold text-slate-800 print:text-[10.5px]">
                          {card.name}
                        </h3>
                        {filledEmpty && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-800">
                            Vacío cubierto
                          </span>
                        )}
                        {!filledEmpty && resolvedOverTakt && (
                          <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-800">
                            Cumple Takt
                          </span>
                        )}
                        {stillOverTakt && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-800">
                            &gt; Takt
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono leading-tight tabular-nums">
                      <div className="text-[11px] font-semibold text-slate-900 print:text-[9.5px]">
                        <span className="text-slate-400">
                          {card.before.totalStationCycle.toFixed(0)}s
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
                        {cycleDelta > 0.05
                          ? `-${cycleDelta.toFixed(0)}s ciclo`
                          : cycleDelta < -0.05
                            ? `+${Math.abs(cycleDelta).toFixed(0)}s carga`
                            : 'Equilibra lados'}
                      </div>
                    </div>
                  </div>

                  {/* Compact Before -> After Balance Bars */}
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

                  {/* Final State After Optimization: Two Side-by-Side Sections (Izquierda & Derecha) */}
                  <div className="mt-2">
                    <div className="mb-1 flex items-center justify-between text-[9.5px] font-semibold tracking-wide text-slate-500 uppercase print:text-[8.5px]">
                      <span>Estado final implementado (+17% est.)</span>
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
                          !card.before.hasLeftOperator &&
                          card.after.hasLeftOperator
                        }
                        sameSideBeforeIds={leftBeforeIds}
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
                          !card.before.hasRightOperator &&
                          card.after.hasRightOperator
                        }
                        sameSideBeforeIds={rightBeforeIds}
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
      )}
    </section>
  );
};
