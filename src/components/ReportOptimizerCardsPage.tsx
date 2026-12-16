import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  MoveRight,
  Sparkles,
} from 'lucide-react';
import {
  OptimizationPlan,
  StationAnalytics,
} from '../types/simulation';

interface ReportOptimizerCardsPageProps {
  plan: OptimizationPlan;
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
      <div className="relative h-3.5 flex-1 overflow-hidden rounded-[3px] bg-slate-200/75">
        <div
          className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-emerald-700/75"
          style={{ left: `${taktPct}%` }}
          title={`Takt ${taktTimeSec}s`}
        />
        {!hasOperator ? (
          <div className="flex h-full w-full items-center justify-center rounded-[3px] border border-dashed border-amber-500 bg-amber-50 font-mono text-[8.5px] font-semibold text-amber-800">
            Sin op. (Vacío)
          </div>
        ) : (
          <div
            className={`h-full rounded-[3px] ${fillClass}`}
            style={{ width: `${Math.max(4, widthPct)}%` }}
          />
        )}
      </div>
      <span
        className={`w-8 shrink-0 text-right font-mono tabular-nums ${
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

export const ReportOptimizerCardsPage: React.FC<
  ReportOptimizerCardsPageProps
> = ({ plan, isApplied, taktTimeSec }) => {
  const { beforeAnalytics, afterAnalytics, moves } = plan;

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
        entries: entriesByStation.get(stationId) ?? [],
      });
    }

    return {
      cards: builtCards,
      maxBarSec: Math.max(10, peakSideSec),
    };
  }, [beforeAnalytics.stations, afterAnalytics.stations, moves, taktTimeSec]);

  const gridColsClass =
    cards.length > 8
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 print:grid-cols-4'
      : cards.length > 4
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2';

  return (
    <section
      aria-label="Explicación Visual de Resultados y Cambios del Optimizador"
      className="space-y-3 print:space-y-2"
    >
      {/* Top Visual Summary & Strategy Breakdown */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 print:px-2.5 print:py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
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

        {/* 3 Strategy Pillars + Color Legend */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-1.5 text-[10.5px] text-slate-600 print:mt-1 print:pt-1 print:text-[9.5px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {moveCategoryCounts.fillEmptyCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" />
                {moveCategoryCounts.fillEmptyCount} para rellenar espacio vacío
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
                {moveCategoryCounts.balanceTransferCount} transferencias de
                balanceo entre estaciones
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-slate-400" />
              Antes
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-sky-600" />
              Después (≤ Takt {taktTimeSec}s)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-rose-500" />
              Sobre Takt
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-3 rounded-[2px] border border-dashed border-amber-500 bg-amber-50" />
              Sin operador
            </span>
          </div>
        </div>
      </div>

      {/* Station Cards Grid */}
      {cards.length === 0 ? (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
          <div>
            <p className="font-semibold">
              Línea equilibrada dentro del Takt objetivo ({taktTimeSec} s)
            </p>
            <p className="mt-0.5 text-emerald-800/80">
              No hay espacios vacíos ni movimientos pendientes para mostrar en
              tarjetas.
            </p>
          </div>
        </div>
      ) : (
        <div className={`grid gap-2.5 print:gap-2 ${gridColsClass}`}>
          {cards.map((card) => {
            const cycleDelta =
              card.before.totalStationCycle - card.after.totalStationCycle;
            const filledEmpty =
              (!card.before.hasLeftOperator && card.after.hasLeftOperator) ||
              (!card.before.hasRightOperator && card.after.hasRightOperator);
            const resolvedOverTakt =
              card.before.exceedsTakt && !card.after.exceedsTakt;
            const stillOverTakt = card.after.exceedsTakt;

            return (
              <article
                key={card.stationId}
                className={`flex flex-col justify-between rounded-lg border bg-white p-2.5 print:break-inside-avoid print:p-2 ${
                  stillOverTakt
                    ? 'border-rose-200'
                    : filledEmpty || resolvedOverTakt
                      ? 'border-emerald-200'
                      : 'border-slate-200'
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-1.5 border-b border-slate-100 pb-1.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-mono text-[11px] font-bold text-slate-900 print:text-[10px]">
                          {card.code}
                        </span>
                        {filledEmpty && (
                          <span className="rounded bg-emerald-100 px-1 font-mono text-[9px] font-semibold text-emerald-800">
                            Vacío cubierto
                          </span>
                        )}
                        {!filledEmpty && resolvedOverTakt && (
                          <span className="rounded bg-sky-100 px-1 font-mono text-[9px] font-semibold text-sky-800">
                            Cumple Takt
                          </span>
                        )}
                        {stillOverTakt && (
                          <span className="rounded bg-rose-100 px-1 font-mono text-[9px] font-semibold text-rose-800">
                            &gt; Takt
                          </span>
                        )}
                      </div>
                      <h3
                        className="truncate text-[11px] font-semibold text-slate-700 print:text-[10px]"
                        title={card.name}
                      >
                        {card.name}
                      </h3>
                    </div>

                    <div className="shrink-0 text-right font-mono leading-tight tabular-nums">
                      <div className="text-[10.5px] font-semibold text-slate-900 print:text-[9.5px]">
                        <span className="text-slate-500">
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

                  {/* Before -> After Dual Operator Visual Diagram */}
                  <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded border border-slate-100 bg-slate-50/80 p-1.5">
                    <div className="space-y-1">
                      <div className="font-mono text-[8.5px] font-semibold tracking-wide text-slate-500 uppercase">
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

                    <div className="space-y-1">
                      <div className="font-mono text-[8.5px] font-semibold tracking-wide text-sky-800 uppercase">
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
                </div>

                {/* Clear Visual Movement Flow List */}
                <ul className="mt-1.5 space-y-1">
                  {card.entries.map((entry) => {
                    const isIncoming = entry.kind === 'incoming';
                    const isOutgoing = entry.kind === 'outgoing';
                    const isInternal = entry.kind === 'internal';

                    return (
                      <li
                        key={entry.id}
                        className={`rounded border px-1.5 py-1 text-[10px] leading-snug print:text-[9px] ${
                          isIncoming
                            ? 'border-emerald-200/80 bg-emerald-50/60 text-emerald-950'
                            : isOutgoing
                              ? 'border-amber-200/80 bg-amber-50/55 text-amber-950'
                              : isInternal
                                ? 'border-indigo-200/80 bg-indigo-50/55 text-indigo-950'
                                : 'border-sky-200/80 bg-sky-50/55 text-sky-950'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-mono text-[9.5px] font-semibold">
                          <span className="inline-flex flex-wrap items-center gap-1">
                            <span className="text-slate-500">
                              #{String(entry.stepNum).padStart(2, '0')}
                            </span>
                            {isIncoming && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-800">
                                <MoveRight className="h-3 w-3 rotate-180 text-emerald-700" />
                                Recibe de {entry.peerCode} (
                                {sideShort(entry.fromSide)}) →{' '}
                                {sideShort(entry.toSide)}
                              </span>
                            )}
                            {isOutgoing && (
                              <span className="inline-flex items-center gap-0.5 text-amber-900">
                                <ArrowRight className="h-3 w-3 text-amber-700" />
                                Envía de {sideShort(entry.fromSide)} →{' '}
                                {entry.peerCode} ({sideShort(entry.toSide)})
                              </span>
                            )}
                            {isInternal && (
                              <span className="inline-flex items-center gap-0.5 text-indigo-800">
                                <ArrowLeftRight className="h-3 w-3 text-indigo-700" />
                                Pasa de {sideShort(entry.fromSide)} a{' '}
                                {sideShort(entry.toSide)}
                              </span>
                            )}
                            {entry.kind === 'kaizen' && (
                              <span className="inline-flex items-center gap-0.5 text-sky-800">
                                <Sparkles className="h-3 w-3 text-sky-700" />
                                Kaizen
                              </span>
                            )}
                            {entry.fillsEmpty && isIncoming && (
                              <span className="rounded bg-emerald-700 px-1 text-[8px] font-bold text-white">
                                Rellena vacío
                              </span>
                            )}
                          </span>
                          <span
                            className={`shrink-0 tabular-nums ${
                              isIncoming
                                ? 'text-emerald-700'
                                : isOutgoing
                                  ? 'text-amber-800'
                                  : isInternal
                                    ? 'text-indigo-700'
                                    : 'text-sky-700'
                            }`}
                          >
                            {isIncoming
                              ? `+${entry.secondsMoved}s`
                              : isOutgoing
                                ? `-${entry.secondsMoved}s`
                                : `${entry.secondsMoved}s`}
                          </span>
                        </div>
                        <p
                          className="mt-0.5 line-clamp-2 text-[10px] text-slate-700 print:text-[9px]"
                          title={entry.subtaskName}
                        >
                          {entry.subtaskName}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
