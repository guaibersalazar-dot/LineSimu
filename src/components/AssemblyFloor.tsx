import React from 'react';
import {
  LineAnalytics,
  OperatorState,
  SimulationSettings,
  SimulationState,
  StationConfig,
  StationRuntime,
} from '../types/simulation';
import { MotorcycleUnitSvg } from './MotorcycleUnitSvg';
import { OperatorFigureSvg } from './OperatorFigureSvg';
import { getOperatorProgressMetrics } from '../utils/simulationEngine';

interface AssemblyFloorProps {
  configs: StationConfig[];
  simState: SimulationState;
  analytics: LineAnalytics;
  settings: SimulationSettings;
  selectedStationId: number;
  onSelectStation: (id: number) => void;
}

function getOperatorStateLabel(state: OperatorState): string {
  switch (state) {
    case 'assembling':
      return 'Ensamblando';
    case 'waiting_partner':
      return 'Esp. pareja';
    case 'waiting_line':
      return 'Esp. línea';
    case 'blocked':
      return 'Bloqueado';
    case 'starved':
      return 'Sin unidad';
    case 'transferring':
      return 'Avance';
  }
}

function getOperatorStateColor(state: OperatorState): string {
  switch (state) {
    case 'assembling':
      return 'text-emerald-700';
    case 'waiting_partner':
      return 'text-amber-700';
    case 'waiting_line':
      return 'text-red-600';
    case 'blocked':
      return 'text-rose-700';
    case 'starved':
      return 'text-slate-400';
    case 'transferring':
      return 'text-sky-700';
  }
}

interface StationBayProps {
  cfg: StationConfig;
  totalStations: number;
  rt: StationRuntime;
  analyticsItem: LineAnalytics['stations'][number];
  isSelected: boolean;
  isRunning: boolean;
  onSelect: () => void;
}

const StationBay: React.FC<StationBayProps> = ({
  cfg,
  totalStations,
  rt,
  analyticsItem,
  isSelected,
  isRunning,
  onSelect,
}) => {
  const leftMetrics = getOperatorProgressMetrics(
    rt.unitId,
    rt.leftElapsed,
    rt.leftTarget,
    rt.leftDone,
    true
  );
  const rightMetrics = getOperatorProgressMetrics(
    rt.unitId,
    rt.rightElapsed,
    rt.rightTarget,
    rt.rightDone,
    true
  );

  const transferOffsetPx = rt.isTransferring ? rt.transferProgress * 34 : 0;
  const normalizedStage =
    totalStations > 1
      ? Math.round(1 + ((cfg.id - 1) / (totalStations - 1)) * 19)
      : 20;

  let borderClasses = 'border-slate-200 bg-white hover:border-slate-300';
  if (isSelected) {
    borderClasses = analyticsItem.isBottleneck
      ? 'border-rose-600 bg-rose-50/60 ring-1 ring-rose-600'
      : 'border-sky-600 bg-sky-50/40 ring-1 ring-sky-600';
  } else if (analyticsItem.isBottleneck) {
    borderClasses = 'border-rose-500 bg-rose-50/50 hover:border-rose-600 ring-1 ring-rose-200';
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex flex-col justify-between rounded-lg border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${borderClasses}`}
      title={`${cfg.code} · ${cfg.name} (${cfg.zone}) · Ciclo estándar (+17%): ${analyticsItem.totalStationCycle.toFixed(1)} s`}
    >
      {/* Station Top Metadata */}
      <div className="flex items-center justify-between gap-1 border-b border-slate-100 pb-1">
        <span className="font-mono text-[11px] font-semibold text-slate-900 tabular-nums">
          {cfg.code}
        </span>
        {analyticsItem.isBottleneck ? (
          <span className="font-mono text-[9px] font-semibold text-rose-700">
            CUELLO
          </span>
        ) : (
          <span className="font-mono text-[9px] text-slate-400 tabular-nums">
            {analyticsItem.totalStationCycle.toFixed(1)}s
          </span>
        )}
      </div>

      {/* Left Operator (Top of conveyor) */}
      {analyticsItem.hasLeftOperator ? (
        <div className="mt-1.5 flex flex-col items-center gap-0.5">
          <div className="flex w-full items-center justify-between gap-1 text-[9px]">
            <span className="font-medium text-sky-800">Izq</span>
            <span className="font-mono text-slate-600 tabular-nums">
              {leftMetrics.label}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full ${
                rt.leftState === 'waiting_partner'
                  ? 'bg-amber-500'
                  : rt.leftState === 'blocked'
                    ? 'bg-rose-500'
                    : 'bg-sky-600'
              }`}
              style={{ width: `${leftMetrics.pct}%` }}
            />
          </div>
          <div className="my-0.5 flex items-center justify-center">
            <OperatorFigureSvg side="left" state={rt.leftState} isRunning={isRunning} />
          </div>
          <span className={`truncate max-w-full text-[9px] font-medium ${getOperatorStateColor(rt.leftState)}`}>
            {getOperatorStateLabel(rt.leftState)}
          </span>
        </div>
      ) : (
        <div className="mt-1.5 flex flex-col items-center gap-0.5">
          <div className="flex w-full items-center justify-between gap-1 text-[9px]">
            <span className="font-medium text-amber-700">Izq</span>
            <span className="font-mono text-amber-700 tabular-nums">0s</span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-amber-100" />
          <div className="my-0.5 flex h-8 w-8 items-center justify-center rounded border border-dashed border-amber-400 bg-amber-50/60 font-mono text-[8px] font-semibold text-amber-700">
            Vacío
          </div>
          <span className="truncate max-w-full text-[9px] font-medium text-amber-700">
            Sin operador
          </span>
        </div>
      )}

      {/* Conveyor Rail + Motorcycle Chassis */}
      <div className="relative my-1.5 flex h-10 items-center justify-center rounded border border-slate-200 bg-slate-100/90 px-1 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-1 border-t border-slate-300/70" />
        <div className="pointer-events-none absolute inset-x-0 bottom-1 border-b border-slate-300/70" />
        <div
          className="relative z-10"
          style={{ transform: `translateX(${transferOffsetPx}px)` }}
        >
          <MotorcycleUnitSvg stage={normalizedStage} unitId={rt.unitId} />
        </div>
        {rt.unitId !== null && (
          <span className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[8px] text-slate-500 tabular-nums">
            #{rt.unitId}
          </span>
        )}
      </div>

      {/* Right Operator (Bottom of conveyor) */}
      {analyticsItem.hasRightOperator ? (
        <div className="flex flex-col items-center gap-0.5">
          <span className={`truncate max-w-full text-[9px] font-medium ${getOperatorStateColor(rt.rightState)}`}>
            {getOperatorStateLabel(rt.rightState)}
          </span>
          <div className="my-0.5 flex items-center justify-center">
            <OperatorFigureSvg side="right" state={rt.rightState} isRunning={isRunning} />
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full ${
                rt.rightState === 'waiting_partner'
                  ? 'bg-amber-500'
                  : rt.rightState === 'blocked'
                    ? 'bg-rose-500'
                    : 'bg-slate-700'
              }`}
              style={{ width: `${rightMetrics.pct}%` }}
            />
          </div>
          <div className="flex w-full items-center justify-between gap-1 text-[9px]">
            <span className="font-medium text-slate-700">Der</span>
            <span className="font-mono text-slate-600 tabular-nums">
              {rightMetrics.label}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-0.5">
          <span className="truncate max-w-full text-[9px] font-medium text-amber-700">
            Sin operador
          </span>
          <div className="my-0.5 flex h-8 w-8 items-center justify-center rounded border border-dashed border-amber-400 bg-amber-50/60 font-mono text-[8px] font-semibold text-amber-700">
            Vacío
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-amber-100" />
          <div className="flex w-full items-center justify-between gap-1 text-[9px]">
            <span className="font-medium text-amber-700">Der</span>
            <span className="font-mono text-amber-700 tabular-nums">0s</span>
          </div>
        </div>
      )}

      {/* Station Short Name */}
      <div className="mt-1.5 border-t border-slate-100 pt-1">
        <p className="truncate text-[10px] font-medium text-slate-700" title={cfg.name}>
          {cfg.name}
        </p>
      </div>
    </button>
  );
};

export const AssemblyFloor: React.FC<AssemblyFloorProps> = ({
  configs,
  simState,
  analytics,
  settings,
  selectedStationId,
  onSelectStation,
}) => {
  const rows: StationConfig[][] = [];
  for (let i = 0; i < configs.length; i += 10) {
    rows.push(configs.slice(i, i + 10));
  }

  const renderTrack = (rowConfigs: StationConfig[], rowLabel: string) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="font-medium text-slate-700">{rowLabel}</span>
        <span className="font-mono text-[11px] tabular-nums">
          Dirección de avance → · Flujo Síncrono
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-10">
        {rowConfigs.map((cfg) => {
          const idx = cfg.id - 1;
          const rt = simState.stations[idx];
          const analyticsItem = analytics.stations[idx];
          if (!rt || !analyticsItem) return null;

          return (
            <div key={cfg.id} className="relative flex flex-col">
              <StationBay
                cfg={cfg}
                totalStations={configs.length}
                rt={rt}
                analyticsItem={analyticsItem}
                isSelected={selectedStationId === cfg.id}
                isRunning={simState.isRunning}
                onSelect={() => onSelectStation(cfg.id)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Planta de Ensamblaje
          </h2>
        </div>

        {/* Clean explicit state legend (never hue-only) */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-600" />
            Operador Izquierdo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-700" />
            Operador Derecho
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" />
            Espera pareja
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-600" />
            Cuello de botella (&gt; Takt) / Bloqueo
          </span>
        </div>
      </div>

      <div className="space-y-5">
        {rows.map((rowConfigs, rowIdx) => {
          const zones = Array.from(
            new Set(rowConfigs.map((c) => c.zone).filter(Boolean))
          ).join(' · ');
          const tramoLetter = String.fromCharCode(65 + rowIdx);
          const firstCode = rowConfigs[0]?.code ?? '';
          const lastCode = rowConfigs[rowConfigs.length - 1]?.code ?? '';
          const nextRowFirst = rows[rowIdx + 1]?.[0];

          return (
            <div key={tramoLetter} className="space-y-5">
              {renderTrack(
                rowConfigs,
                `Tramo ${tramoLetter} · Estaciones ${firstCode} a ${lastCode}${zones ? ` (${zones})` : ''}`
              )}

              {nextRowFirst && (
                <div className="flex items-center justify-between rounded-md border border-dashed border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
                  <span>
                    Transferencia {lastCode} → {nextRowFirst.code}
                  </span>
                  <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                    Transferencia directa síncrona
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
