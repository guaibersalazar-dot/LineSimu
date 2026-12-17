import React from 'react';
import { ArrowRight, ArrowLeft, Lock } from 'lucide-react';
import { DEFAULT_ZONES } from '../data/stations';
import {
  LineAnalytics,
  OperatorState,
  SimulationSettings,
  SimulationState,
  StationConfig,
} from '../types/simulation';
import { MotorcycleUnitSvg } from './MotorcycleUnitSvg';
import { OperatorFigureSvg } from './OperatorFigureSvg';
import { getOperatorProgressMetrics } from '../utils/simulationEngine';

interface StationInspectorProps {
  station: StationConfig;
  totalStations: number;
  runtime: SimulationState['stations'][number];
  analyticsItem: LineAnalytics['stations'][number];
  settings: SimulationSettings;
  isRunning: boolean;
  onUpdateStation: (id: number, patch: Partial<StationConfig>) => void;
  onSelectStation: (id: number) => void;
  onOpenSubtasksTab: () => void;
}

function getInspectorStateText(state: OperatorState): {
  label: string;
  textClass: string;
} {
  switch (state) {
    case 'assembling':
      return { label: 'Ensamblando', textClass: 'text-emerald-700' };
    case 'waiting_partner':
      return { label: 'Esperando pareja', textClass: 'text-amber-700' };
    case 'waiting_line':
      return { label: 'Esperando línea', textClass: 'text-red-600' };
    case 'blocked':
      return { label: 'Bloqueado', textClass: 'text-rose-700' };
    case 'starved':
      return { label: 'Sin unidad', textClass: 'text-slate-400' };
    case 'transferring':
      return { label: 'Avance de línea', textClass: 'text-sky-700' };
  }
}

export const StationInspector: React.FC<StationInspectorProps> = ({
  station,
  totalStations,
  runtime,
  analyticsItem,
  settings,
  isRunning,
  onUpdateStation,
  onSelectStation,
  onOpenSubtasksTab,
}) => {
  const normalizedStage =
    totalStations > 1
      ? Math.round(1 + ((station.id - 1) / (totalStations - 1)) * 19)
      : 20;
  const leftMetrics = getOperatorProgressMetrics(
    runtime.unitId,
    runtime.leftElapsed,
    runtime.leftTarget,
    runtime.leftDone,
    false
  );
  const rightMetrics = getOperatorProgressMetrics(
    runtime.unitId,
    runtime.rightElapsed,
    runtime.rightTarget,
    runtime.rightDone,
    false
  );
  const leftStatus = getInspectorStateText(runtime.leftState);
  const rightStatus = getInspectorStateText(runtime.rightState);

  const totalSimElapsed = Math.max(
    1,
    runtime.busyTimeLeft +
      runtime.partnerWaitLeft +
      runtime.blockedTime +
      runtime.starvedTime
  );
  const liveUtilLeft = (runtime.busyTimeLeft / totalSimElapsed) * 100;
  const liveUtilRight = (runtime.busyTimeRight / totalSimElapsed) * 100;

  return (
    <aside className="flex h-full flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4">
      {/* Station Header & Editable Name/Zone */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-900">
              {station.code}
            </span>
            <span aria-hidden="true">·</span>
            <input
              type="text"
              list="station-zones-inspector"
              value={station.zone}
              onChange={(e) =>
                onUpdateStation(station.id, { zone: e.target.value })
              }
              aria-label={`Zona de ${station.code}`}
              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-slate-600 hover:border-slate-200 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
            <datalist id="station-zones-inspector">
              {DEFAULT_ZONES.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
            {analyticsItem.isBottleneck && (
              <span className="shrink-0 font-medium text-rose-700">
                Cuello
              </span>
            )}
          </div>
          <input
            type="text"
            value={station.name}
            onChange={(e) =>
              onUpdateStation(station.id, { name: e.target.value })
            }
            aria-label={`Nombre de ${station.code}`}
            className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-base font-semibold text-slate-900 hover:border-slate-200 focus:border-sky-600 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={station.id <= 1}
            onClick={() => onSelectStation(station.id - 1)}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
            aria-label="Estación anterior"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={station.id >= totalStations}
            onClick={() => onSelectStation(station.id + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
            aria-label="Estación siguiente"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Zoomed Dual-Operator Bay Preview */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium text-slate-800">
            Vista Detallada Dual
          </span>
          <span className="font-mono tabular-nums text-slate-600">
            {runtime.unitId
              ? `Unidad #${runtime.unitId}`
              : 'Sin unidad en bahía'}
          </span>
        </div>

        {/* Left Operator Top */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs">
              <span
                className={`font-medium ${
                  analyticsItem.hasLeftOperator ? 'text-sky-800' : 'text-amber-700'
                }`}
              >
                Operador Izquierdo
              </span>
              <span className="font-mono text-slate-700 tabular-nums">
                {analyticsItem.hasLeftOperator ? leftMetrics.label : '0.0 / 0.0 s'}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              {analyticsItem.hasLeftOperator && (
                <div
                  className={`h-full ${
                    runtime.leftState === 'waiting_partner'
                      ? 'bg-amber-500'
                      : runtime.leftState === 'blocked'
                        ? 'bg-rose-500'
                        : 'bg-sky-600'
                  }`}
                  style={{ width: `${leftMetrics.pct}%` }}
                />
              )}
            </div>
            <div
              className={`mt-0.5 text-[10px] font-medium ${
                analyticsItem.hasLeftOperator ? leftStatus.textClass : 'text-amber-700'
              }`}
            >
              {analyticsItem.hasLeftOperator ? leftStatus.label : 'Sin operador asignado'}
            </div>
          </div>
          {analyticsItem.hasLeftOperator ? (
            <OperatorFigureSvg
              side="left"
              state={runtime.leftState}
              isRunning={isRunning}
              large
            />
          ) : (
            <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-lg border border-dashed border-amber-400 bg-amber-50/60 text-center font-mono text-[10px] font-semibold text-amber-700">
              Sin op.
            </div>
          )}
        </div>

        {/* Conveyor + Large Motorcycle */}
        <div className="my-2 flex h-16 items-center justify-center rounded border border-slate-200 bg-white px-3">
          <MotorcycleUnitSvg
            stage={normalizedStage}
            unitId={runtime.unitId}
            large
          />
        </div>

        {/* Right Operator Bottom */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs">
              <span
                className={`font-medium ${
                  analyticsItem.hasRightOperator ? 'text-slate-800' : 'text-amber-700'
                }`}
              >
                Operador Derecho
              </span>
              <span className="font-mono text-slate-700 tabular-nums">
                {analyticsItem.hasRightOperator ? rightMetrics.label : '0.0 / 0.0 s'}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              {analyticsItem.hasRightOperator && (
                <div
                  className={`h-full ${
                    runtime.rightState === 'waiting_partner'
                      ? 'bg-amber-500'
                      : runtime.rightState === 'blocked'
                        ? 'bg-rose-500'
                        : 'bg-slate-700'
                  }`}
                  style={{ width: `${rightMetrics.pct}%` }}
                />
              )}
            </div>
            <div
              className={`mt-0.5 text-[10px] font-medium ${
                analyticsItem.hasRightOperator ? rightStatus.textClass : 'text-amber-700'
              }`}
            >
              {analyticsItem.hasRightOperator ? rightStatus.label : 'Sin operador asignado'}
            </div>
          </div>
          {analyticsItem.hasRightOperator ? (
            <OperatorFigureSvg
              side="right"
              state={runtime.rightState}
              isRunning={isRunning}
              large
            />
          ) : (
            <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-lg border border-dashed border-amber-400 bg-amber-50/60 text-center font-mono text-[10px] font-semibold text-amber-700">
              Sin op.
            </div>
          )}
        </div>
      </div>

      {/* Station Cycle Summary Metrics */}
      <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70 py-2 text-center">
        <div className="px-2" title="Ciclo base + 17% estándar">
          <div className="text-[11px] text-slate-500">Ciclo Estándar</div>
          <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
            {analyticsItem.totalStationCycle.toFixed(1)} s
          </div>
        </div>
        <div className="px-2">
          <div className="text-[11px] text-slate-500">Desbalance L/R</div>
          <div
            className={`font-mono text-sm font-semibold tabular-nums ${
              analyticsItem.imbalanceSec >= 6
                ? 'text-amber-700'
                : 'text-slate-900'
            }`}
          >
            {analyticsItem.imbalanceSec.toFixed(1)} s
          </div>
        </div>
        <div className="px-2">
          <div className="text-[11px] text-slate-500">
            Vs. Takt ({settings.taktTimeSec}s)
          </div>
          <div
            className={`font-mono text-sm font-semibold tabular-nums ${
              analyticsItem.exceedsTakt ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {analyticsItem.totalStationCycle - settings.taktTimeSec > 0
              ? '+'
              : ''}
            {(analyticsItem.totalStationCycle - settings.taktTimeSec).toFixed(
              1
            )}{' '}
            s
          </div>
        </div>
      </div>

      {/* Left Operator Subtasks Summary */}
      <div className="space-y-2 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-sky-900">
            Lado Izquierdo ({station.leftSubtasks.length} subtareas)
          </span>
          <span
            className="font-mono text-xs text-slate-600 tabular-nums"
            title={`Base subtareas: ${station.leftTimeSec} s · Estándar (+17%): ${analyticsItem.effLeft.toFixed(1)} s`}
          >
            {analyticsItem.effLeft.toFixed(1)} s est. · Uso {liveUtilLeft.toFixed(0)}%
          </span>
        </div>
        {station.leftSubtasks.length === 0 ? (
          <div className="text-[11px] font-medium text-amber-700">
            Sin subtareas (lado sin operador)
          </div>
        ) : (
          <ul className="space-y-1.5 text-[11px] leading-snug text-slate-600">
            {station.leftSubtasks.map((sub) => (
              <li
                key={sub.id}
                className="flex items-start justify-between gap-2"
              >
                <span className="min-w-0 flex-1 break-words">{sub.name}</span>
                {sub.lockedToStation && (
                  <span title="Bloqueo de estación activo" className="mt-0.5 shrink-0">
                    <Lock className="h-3 w-3 text-amber-700" />
                  </span>
                )}
                <span className="shrink-0 pt-0.5 font-mono text-[10px] text-slate-400">
                  {sub.canSwitchSide ? 'L↔R' : 'Fijo'}
                </span>
                <span className="shrink-0 font-mono text-slate-700 tabular-nums">
                  {sub.timeSec} s
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Right Operator Subtasks Summary */}
      <div className="flex flex-1 flex-col justify-between space-y-2 border-t border-slate-100 pt-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">
              Lado Derecho ({station.rightSubtasks.length} subtareas)
            </span>
            <span
              className="font-mono text-xs text-slate-600 tabular-nums"
              title={`Base subtareas: ${station.rightTimeSec} s · Estándar (+17%): ${analyticsItem.effRight.toFixed(1)} s`}
            >
              {analyticsItem.effRight.toFixed(1)} s est. · Uso {liveUtilRight.toFixed(0)}%
            </span>
          </div>
          {station.rightSubtasks.length === 0 ? (
            <div className="text-[11px] font-medium text-amber-700">
              Sin subtareas (lado sin operador)
            </div>
          ) : (
            <ul className="space-y-1.5 text-[11px] leading-snug text-slate-600">
              {station.rightSubtasks.map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-start justify-between gap-2"
                >
                  <span className="min-w-0 flex-1 break-words">{sub.name}</span>
                  {sub.lockedToStation && (
                    <span title="Bloqueo de estación activo" className="mt-0.5 shrink-0">
                      <Lock className="h-3 w-3 text-amber-700" />
                    </span>
                  )}
                  <span className="shrink-0 pt-0.5 font-mono text-[10px] text-slate-400">
                    {sub.canSwitchSide ? 'L↔R' : 'Fijo'}
                  </span>
                  <span className="shrink-0 font-mono text-slate-700 tabular-nums">
                    {sub.timeSec} s
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-auto flex items-center justify-end border-t border-slate-100 pt-3 text-[11px] text-slate-500">
          <button
            type="button"
            onClick={onOpenSubtasksTab}
            className="font-medium text-sky-700 hover:underline"
          >
            Editar subtareas →
          </button>
        </div>
      </div>
    </aside>
  );
};
