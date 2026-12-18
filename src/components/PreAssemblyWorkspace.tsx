import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Users,
  ArrowRight,
  RotateCcw,
  Check,
} from 'lucide-react';
import {
  AppliedPreAssemblyChange,
  AppliedPreAssemblySummary,
  PreAssemblyEvaluationResult,
  PreAssemblySettings,
  PreAssemblyStation,
} from '../types/preAssembly';
import {
  DEFAULT_PRE_ASSEMBLY_SETTINGS,
  DEFAULT_PRE_ASSEMBLY_STATIONS,
  evaluatePreAssemblyStaffing,
  formatDurationVerbose,
  getPreAssemblyStandardTimeSec,
  getTargetTimeSeconds,
} from '../data/preAssembly';

interface PreAssemblyWorkspaceProps {
  stations: PreAssemblyStation[];
  settings: PreAssemblySettings;
  appliedSummary: AppliedPreAssemblySummary | null;
  onChangeStations: React.Dispatch<React.SetStateAction<PreAssemblyStation[]>>;
  onChangeSettings: React.Dispatch<React.SetStateAction<PreAssemblySettings>>;
  onChangeAppliedSummary: React.Dispatch<
    React.SetStateAction<AppliedPreAssemblySummary | null>
  >;
}

export const PreAssemblyWorkspace: React.FC<PreAssemblyWorkspaceProps> = ({
  stations,
  settings,
  appliedSummary,
  onChangeStations: setStations,
  onChangeSettings: setSettings,
  onChangeAppliedSummary: setAppliedSummary,
}) => {
  const [evaluation, setEvaluation] = useState<PreAssemblyEvaluationResult | null>(
    null
  );
  const [selectedStationIds, setSelectedStationIds] = useState<string[]>([]);
  const [isEvaluationStale, setIsEvaluationStale] = useState(false);

  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newTimeSec, setNewTimeSec] = useState(80);
  const [newPeople, setNewPeople] = useState(1);
  const [newSymmetric, setNewSymmetric] = useState(false);

  const targetTimeSec = getTargetTimeSeconds(settings);
  const targetUnits = Math.max(1, Math.round(Number(settings.targetUnits) || 1));
  const targetTaktPerUnitSec = targetTimeSec / targetUnits;
  const totalAssignedPeople = stations.reduce(
    (acc, s) => acc + Math.max(1, Math.round(Number(s.assignedPeople) || 1)),
    0
  );
  const totalWorkPerUnitSec = stations.reduce(
    (acc, s) =>
      acc +
      getPreAssemblyStandardTimeSec(s.timePerUnitSec) *
        (s.isSymmetric ? 2 : 1),
    0
  );

  const markDirty = () => {
    if (evaluation) {
      setIsEvaluationStale(true);
    }
  };

  const handleEvaluate = () => {
    const result = evaluatePreAssemblyStaffing(stations, settings);
    setEvaluation(result);
    setSelectedStationIds(
      result.stations
        .filter((item) => item.deltaPeople !== 0)
        .map((item) => item.stationId)
    );
    setIsEvaluationStale(false);
  };

  const handleToggleStationSelection = (stationId: string) => {
    setSelectedStationIds((prev) =>
      prev.includes(stationId)
        ? prev.filter((id) => id !== stationId)
        : [...prev, stationId]
    );
  };

  const handleToggleAllAdjustable = () => {
    if (!evaluation) return;
    const adjustableIds = evaluation.stations
      .filter((s) => s.deltaPeople !== 0)
      .map((s) => s.stationId);
    const allSelected =
      adjustableIds.length > 0 &&
      adjustableIds.every((id) => selectedStationIds.includes(id));
    setSelectedStationIds(allSelected ? [] : adjustableIds);
  };

  const handleApplySelectedChanges = () => {
    const beforeEval = evaluatePreAssemblyStaffing(stations, settings);
    const selectedSet = new Set(selectedStationIds);
    const changes: AppliedPreAssemblyChange[] = [];

    const updatedStations = stations.map((st) => {
      const ev = beforeEval.stations.find((item) => item.stationId === st.id);
      if (!ev || ev.deltaPeople === 0 || !selectedSet.has(st.id)) {
        return st;
      }
      const afterEstimatedSec =
        (ev.requiredUnits * ev.standardTimeSec) / ev.requiredPeople;
      changes.push({
        stationId: st.id,
        code: st.code,
        name: st.name,
        beforePeople: ev.assignedPeople,
        afterPeople: ev.requiredPeople,
        deltaPeople: ev.requiredPeople - ev.assignedPeople,
        beforeEstimatedSec: ev.estimatedTotalSec,
        afterEstimatedSec,
        isSymmetric: Boolean(st.isSymmetric),
      });
      return { ...st, assignedPeople: ev.requiredPeople };
    });

    if (changes.length === 0) return;

    const afterEval = evaluatePreAssemblyStaffing(updatedStations, settings);
    setStations(updatedStations);
    setEvaluation(afterEval);
    setSelectedStationIds(
      afterEval.stations
        .filter((item) => item.deltaPeople !== 0)
        .map((item) => item.stationId)
    );
    setAppliedSummary({
      targetUnits: beforeEval.targetUnits,
      targetTimeSec: beforeEval.targetTimeSec,
      beforeMakespanSec: beforeEval.estimatedMakespanSec,
      afterMakespanSec: afterEval.estimatedMakespanSec,
      beforeTotalPeople: beforeEval.totalAssignedPeople,
      afterTotalPeople: afterEval.totalAssignedPeople,
      changes,
    });
    setIsEvaluationStale(false);
  };

  const handleUpdateStation = (
    id: string,
    patch: Partial<PreAssemblyStation>
  ) => {
    setStations((prev) =>
      prev.map((st) => (st.id === id ? { ...st, ...patch } : st))
    );
    markDirty();
  };

  const handleAddStation = (e: React.FormEvent) => {
    e.preventDefault();
    const nextNum = stations.length + 1;
    const code =
      newCode.trim() || `PE-${String(nextNum).padStart(2, '0')}`;
    const name =
      newName.trim() || `Estación de Pre-Ensamble ${nextNum}`;
    const timePerUnitSec = Math.max(1, Math.round(Number(newTimeSec) || 60));
    const assignedPeople = Math.max(1, Math.round(Number(newPeople) || 1));

    setStations((prev) => [
      ...prev,
      {
        id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code,
        name,
        timePerUnitSec,
        assignedPeople,
        isSymmetric: newSymmetric,
      },
    ]);
    setNewCode('');
    setNewName('');
    setNewTimeSec(80);
    setNewPeople(1);
    setNewSymmetric(false);
    markDirty();
  };

  const handleDeleteStation = (id: string) => {
    if (stations.length <= 1) return;
    setStations((prev) => prev.filter((st) => st.id !== id));
    markDirty();
  };

  const handleResetDefaults = () => {
    const defaultStations = DEFAULT_PRE_ASSEMBLY_STATIONS.map((s) => ({ ...s }));
    const defaultSettings = { ...DEFAULT_PRE_ASSEMBLY_SETTINGS };
    setStations(defaultStations);
    setSettings(defaultSettings);
    setEvaluation(null);
    setSelectedStationIds([]);
    setAppliedSummary(null);
    setIsEvaluationStale(false);
  };

  const evalByStationId = new Map(
    evaluation?.stations.map((s) => [s.stationId, s]) ?? []
  );

  const adjustableStationIds = evaluation
    ? evaluation.stations.filter((s) => s.deltaPeople !== 0).map((s) => s.stationId)
    : [];
  const selectedAdjustableCount = adjustableStationIds.filter((id) =>
    selectedStationIds.includes(id)
  ).length;
  const allAdjustableSelected =
    adjustableStationIds.length > 0 &&
    selectedAdjustableCount === adjustableStationIds.length;

  const redistributedPeopleCount = evaluation
    ? evaluation.transfers.reduce((acc, t) => acc + t.peopleCount, 0)
    : 0;

  return (
    <div className="space-y-4">
      {/* Top Target & KPI Summary Strip */}
      <section
        aria-label="Indicadores de Pre-Ensamble"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4"
      >
        <div className="bg-white p-4">
          <div className="text-xs text-slate-500">Meta de Pre-Ensamble</div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {targetUnits} unidades
            </span>
            <span className="text-xs text-slate-500">
              en {formatDurationVerbose(targetTimeSec)}
            </span>
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-xs text-slate-500">Ritmo Objetivo por Unidad</div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {targetTaktPerUnitSec.toFixed(1)} s
            </span>
            <span className="text-xs text-slate-500">por motocicleta</span>
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-xs text-slate-500">Personal Asignado Actual</div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {totalAssignedPeople} personas
            </span>
            <span className="text-xs text-slate-500">
              en {stations.length} {stations.length === 1 ? 'estación' : 'estaciones'}
            </span>
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-xs text-slate-500">
            {evaluation ? 'Personal Requerido para la Meta' : 'Carga Unitaria Total'}
          </div>
          {evaluation ? (
            <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
              <span
                className={`text-2xl font-semibold ${
                  evaluation.netMissingPeople > 0
                    ? 'text-rose-700'
                    : evaluation.allStationsMeetTarget
                      ? 'text-emerald-700'
                      : 'text-sky-700'
                }`}
              >
                {evaluation.totalRequiredPeople} personas
              </span>
              <span className="text-xs text-slate-500">
                {evaluation.netMissingPeople > 0
                  ? `Faltan ${evaluation.netMissingPeople}`
                  : evaluation.netExcessPeople > 0
                    ? `Sobran ${evaluation.netExcessPeople}`
                    : 'Exacto'}
              </span>
            </div>
          ) : (
            <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl font-semibold text-slate-900">
                {totalWorkPerUnitSec.toFixed(1)} s
              </span>
              <span className="text-xs text-slate-500">estándar / unidad</span>
            </div>
          )}
        </div>
      </section>

      {/* Configuration & Evaluation Trigger Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Planificación de Pre-Ensamble
            </h2>
            <p className="text-xs text-slate-500">
              Define la cantidad de unidades a ensamblar, el tiempo meta disponible y las personas asignadas por estación para verificar si se cumple el plazo o cómo redistribuir al personal.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar ejemplo
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              <span>Unidades a ensamblar</span>
              <input
                type="number"
                min={1}
                step={1}
                value={settings.targetUnits}
                onChange={(e) => {
                  const val = Math.max(1, Math.round(Number(e.target.value) || 1));
                  setSettings((prev) => ({ ...prev, targetUnits: val }));
                  markDirty();
                }}
                className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
              />
            </label>

            <div className="flex flex-col gap-1 text-xs font-medium text-slate-700">
              <span>Tiempo meta de pre-ensamble</span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step={1}
                    value={settings.targetHours}
                    onChange={(e) => {
                      const val = Math.min(
                        24,
                        Math.max(0, Math.round(Number(e.target.value) || 0))
                      );
                      setSettings((prev) => ({ ...prev, targetHours: val }));
                      markDirty();
                    }}
                    className="w-12 bg-transparent font-mono text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
                    aria-label="Horas meta de pre-ensamble"
                  />
                  <span className="text-xs text-slate-500">horas</span>
                </label>

                <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <input
                    type="number"
                    min={0}
                    max={59}
                    step={1}
                    value={settings.targetMinutes}
                    onChange={(e) => {
                      const val = Math.min(
                        59,
                        Math.max(0, Math.round(Number(e.target.value) || 0))
                      );
                      setSettings((prev) => ({ ...prev, targetMinutes: val }));
                      markDirty();
                    }}
                    className="w-12 bg-transparent font-mono text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
                    aria-label="Minutos meta de pre-ensamble"
                  />
                  <span className="text-xs text-slate-500">min</span>
                </label>
              </div>
            </div>

            <div className="pb-1.5 font-mono text-xs text-slate-500 tabular-nums">
              Total: {targetTimeSec.toLocaleString('es-ES')} segundos ({(targetTimeSec / 60).toFixed(0)} min)
            </div>
          </div>

          <button
            type="button"
            onClick={handleEvaluate}
            className="flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0"
          >
            <Users className="h-4 w-4" />
            Evaluar Personal y Redistribución
          </button>
        </div>
      </section>

      {/* Evaluation Diagnosis & Redistribution Plan */}
      {evaluation && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div
            className={`flex flex-wrap items-center justify-between gap-4 rounded-lg border px-4 py-3 text-xs ${
              evaluation.allStationsMeetTarget
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                : evaluation.netMissingPeople > 0
                  ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                  : 'border-sky-200 bg-sky-50/70 text-sky-900'
            }`}
          >
            <div className="space-y-1">
              <div className="text-sm font-semibold">
                {evaluation.allStationsMeetTarget
                  ? 'La cantidad de personas actual cumple con el tiempo meta de pre-ensamble.'
                  : evaluation.netMissingPeople > 0
                    ? `No se cumple el tiempo meta: faltan ${evaluation.netMissingPeople} ${
                        evaluation.netMissingPeople === 1
                          ? 'persona adicional'
                          : 'personas adicionales'
                      } para terminar ${evaluation.targetUnits} unidades en ${formatDurationVerbose(
                        evaluation.targetTimeSec
                      )}.`
                    : `El total de personas (${evaluation.totalAssignedPeople}) alcanza, pero requiere redistribuir ${redistributedPeopleCount} ${
                        redistributedPeopleCount === 1 ? 'persona' : 'personas'
                      } entre estaciones para cumplir el tiempo meta.`}
              </div>
              <div className="font-mono text-xs tabular-nums">
                Tiempo estimado con dotación actual:{' '}
                <span className="font-semibold">
                  {formatDurationVerbose(evaluation.estimatedMakespanSec)}
                </span>{' '}
                · Meta:{' '}
                <span className="font-semibold">
                  {formatDurationVerbose(evaluation.targetTimeSec)}
                </span>{' '}
                · Personas actuales: {evaluation.totalAssignedPeople} · Personas
                necesarias: {evaluation.totalRequiredPeople}
                {redistributedPeopleCount > 0 &&
                  ` · Personas a redistribuir: ${redistributedPeopleCount}`}
              </div>
              {isEvaluationStale && (
                <div className="text-[11px] font-medium text-amber-800">
                  Se modificaron datos después de esta evaluación. Presiona «Evaluar Personal y Redistribución» para actualizar el cálculo.
                </div>
              )}
            </div>

            {adjustableStationIds.length > 0 && (
              <button
                type="button"
                disabled={selectedAdjustableCount === 0}
                onClick={handleApplySelectedChanges}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                Aplicar cambios seleccionados ({selectedAdjustableCount})
              </button>
            )}
          </div>

          {adjustableStationIds.length > 0 && (
            <p className="text-xs text-slate-600">
              Marca con la casilla en la tabla inferior las estaciones que deseas modificar y presiona «Aplicar cambios seleccionados». Solo se actualizarán las estaciones seleccionadas.
            </p>
          )}

          {/* Redistribution Moves & Remaining Shortages Breakdown */}
          {(evaluation.transfers.length > 0 || evaluation.netMissingPeople > 0) && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-800">
                Redistribución de Personal por Estación y Faltantes
              </h3>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {evaluation.transfers.map((move, idx) => (
                  <div
                    key={move.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className="font-medium text-slate-900">
                        Redistribuir {move.peopleCount}{' '}
                        {move.peopleCount === 1 ? 'persona' : 'personas'} desde{' '}
                        <span className="font-mono text-sky-700">
                          {move.fromCode}
                        </span>{' '}
                        ({move.fromName})
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="font-medium text-slate-900">
                        hacia{' '}
                        <span className="font-mono text-rose-700">
                          {move.toCode}
                        </span>{' '}
                        ({move.toName})
                      </span>
                    </div>
                    <span className="font-mono font-medium text-sky-700 tabular-nums">
                      Redistribución interna
                    </span>
                  </div>
                ))}

                {(() => {
                  // Show per-station remaining shortage after all internal surplus transfers are applied
                  const receivedByStation = new Map<string, number>();
                  for (const tr of evaluation.transfers) {
                    receivedByStation.set(
                      tr.toStationId,
                      (receivedByStation.get(tr.toStationId) ?? 0) + tr.peopleCount
                    );
                  }
                  return evaluation.stations
                    .filter((st) => {
                      const received = receivedByStation.get(st.stationId) ?? 0;
                      return st.deltaPeople - received > 0;
                    })
                    .map((st) => {
                      const received = receivedByStation.get(st.stationId) ?? 0;
                      const stillMissing = st.deltaPeople - received;
                      return (
                        <div
                          key={`missing-${st.stationId}`}
                          className="flex flex-wrap items-center justify-between gap-3 bg-rose-50/40 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono font-semibold text-rose-700">
                              {st.code}
                            </span>
                            <span className="text-slate-800">
                              {st.name}: requiere {st.requiredPeople}{' '}
                              {st.requiredPeople === 1 ? 'persona' : 'personas'}{' '}
                              (actualmente {st.assignedPeople}
                              {received > 0
                                ? ` + ${received} redistribuida${received > 1 ? 's' : ''}`
                                : ''}
                              )
                            </span>
                          </div>
                          <span className="font-mono font-semibold text-rose-700 tabular-nums">
                            Falta asignar +{stillMissing}{' '}
                            {stillMissing === 1 ? 'persona' : 'personas'}
                          </span>
                        </div>
                      );
                    });
                })()}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Persistent Summary of Applied Pre-Assembly Optimization Changes */}
      {appliedSummary && appliedSummary.changes.length > 0 && (
        <section className="rounded-xl border border-emerald-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-emerald-950">
                Resumen de Cambios Realizados en la Optimización ({appliedSummary.changes.length})
              </h2>
              <p className="text-xs text-slate-600">
                Cambios aplicados sobre la meta de {appliedSummary.targetUnits} unidades en{' '}
                {formatDurationVerbose(appliedSummary.targetTimeSec)}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAppliedSummary(null)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
            >
              Limpiar resumen
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-xs text-slate-500">Tiempo Estimado del Cuello</div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-sm text-slate-500">
                  {formatDurationVerbose(appliedSummary.beforeMakespanSec)}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-base font-semibold text-emerald-800">
                  {formatDurationVerbose(appliedSummary.afterMakespanSec)}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-xs text-slate-500">Personal Total Asignado</div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-sm text-slate-500">
                  {appliedSummary.beforeTotalPeople} personas
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-base font-semibold text-slate-900">
                  {appliedSummary.afterTotalPeople} personas
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="text-xs text-slate-500">Estaciones Modificadas</div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {appliedSummary.changes.length}{' '}
                {appliedSummary.changes.length === 1 ? 'estación' : 'estaciones'}
              </div>
            </div>
          </div>

          <div className="divide-y divide-emerald-100 rounded-lg border border-emerald-200 bg-emerald-50/20">
            {appliedSummary.changes.map((chg, idx) => (
              <div
                key={`applied-pe-${chg.stationId}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-emerald-700 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    {chg.code}
                  </span>
                  <span className="text-slate-800">
                    {chg.name}: dotación modificada de {chg.beforePeople} a{' '}
                    {chg.afterPeople}{' '}
                    {chg.afterPeople === 1 ? 'persona' : 'personas'} (tiempo:{' '}
                    {formatDurationVerbose(chg.beforeEstimatedSec)} →{' '}
                    {formatDurationVerbose(chg.afterEstimatedSec)})
                  </span>
                </div>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    chg.deltaPeople > 0 ? 'text-rose-700' : 'text-sky-700'
                  }`}
                >
                  {chg.deltaPeople > 0
                    ? `+${chg.deltaPeople} ${chg.deltaPeople === 1 ? 'persona' : 'personas'}`
                    : `${chg.deltaPeople} ${Math.abs(chg.deltaPeople) === 1 ? 'persona' : 'personas'}`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pre-Assembly Stations Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Tabla de Estaciones de Pre-Ensamble
            </h2>
          </div>
          <div className="font-mono text-xs text-slate-600 tabular-nums">
            Total personal: <span className="font-semibold text-slate-900">{totalAssignedPeople} personas</span>
          </div>
        </div>

        {/* Add Pre-Assembly Station Form */}
        <form
          onSubmit={handleAddStation}
          className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-slate-600">
              Cod
            </label>
            <input
              type="text"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder={`PE-${String(stations.length + 1).padStart(2, '0')}`}
              className="w-24 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>

          <div className="flex min-w-[220px] flex-1 flex-col gap-1">
            <label className="text-[11px] font-medium text-slate-600">
              Estación de pre-ensamble
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ejemplo: Pre-ensamble de Escape y Catalizador"
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-slate-600">
              Tiempo medido (seg)
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={newTimeSec}
              onChange={(e) =>
                setNewTimeSec(Math.max(1, Math.round(Number(e.target.value) || 1)))
              }
              className="w-28 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-slate-600">
              Cantidad de personas
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={newPeople}
              onChange={(e) =>
                setNewPeople(Math.max(1, Math.round(Number(e.target.value) || 1)))
              }
              className="w-28 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={newSymmetric}
              onChange={(e) => setNewSymmetric(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
            />
            <span className="font-medium">Simétrico (×2)</span>
          </label>

          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir estación
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                {evaluation && (
                  <th className="py-2.5 pr-3 text-center font-medium whitespace-nowrap">
                    <label className="inline-flex cursor-pointer items-center justify-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={allAdjustableSelected}
                        disabled={adjustableStationIds.length === 0}
                        onChange={handleToggleAllAdjustable}
                        aria-label="Seleccionar todas las estaciones con cambio"
                        className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600 disabled:opacity-40"
                      />
                      <span>Aplicar</span>
                    </label>
                  </th>
                )}
                <th className="py-2.5 px-3 text-center font-medium">Cod</th>
                <th className="py-2.5 px-3 text-center font-medium">Estación</th>
                <th className="py-2.5 px-3 text-center font-medium">
                  Tiempo Medido (Seg)
                </th>
                <th
                  className="py-2.5 px-3 text-center font-medium"
                  title="Calculado automáticamente: Tiempo Medido + 17% (bloqueado)"
                >
                  Tiempo Estándar
                </th>
                <th
                  className="py-2.5 px-3 text-center font-medium"
                  title="Si está activo, requiere el doble de piezas (2× unidades a ensamblar)"
                >
                  Pre-Ensamble Simétrico
                </th>
                <th className="py-2.5 px-3 text-center font-medium">
                  Cantidad de personas en la estación
                </th>
                <th className="py-2.5 px-3 text-center font-medium">
                  Tiempo estimado ({targetUnits} u.)
                </th>
                <th className="py-2.5 px-3 text-center font-medium">
                  Evaluación y Redistribución
                </th>
                <th className="py-2.5 px-3 text-center font-medium">Eliminar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stations.map((st) => {
                const ev = evalByStationId.get(st.id);
                const standardSec = getPreAssemblyStandardTimeSec(
                  st.timePerUnitSec
                );
                const isSymmetric = Boolean(st.isSymmetric);
                const stationUnits = isSymmetric ? targetUnits * 2 : targetUnits;
                const liveEstSec =
                  (stationUnits * standardSec) /
                  Math.max(1, Math.round(Number(st.assignedPeople) || 1));
                const hasSuggestedChange = Boolean(ev && ev.deltaPeople !== 0);
                const isChecked = selectedStationIds.includes(st.id);

                const rowTint = ev
                  ? ev.status === 'shortage'
                    ? 'bg-rose-50/50 hover:bg-rose-50/80'
                    : ev.status === 'surplus'
                      ? 'bg-sky-50/40 hover:bg-sky-50/70'
                      : 'hover:bg-slate-50'
                  : 'hover:bg-slate-50';

                return (
                  <tr key={st.id} className={`transition-colors ${rowTint}`}>
                    {evaluation && (
                      <td className="py-2.5 pr-3 text-center">
                        {hasSuggestedChange && ev ? (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleStationSelection(st.id)}
                            aria-label={`Seleccionar cambio para ${st.code} (${ev.assignedPeople} a ${ev.requiredPeople} personas)`}
                            title={`Marcar para actualizar ${st.code} de ${ev.assignedPeople} a ${ev.requiredPeople} personas`}
                            className="h-4 w-4 cursor-pointer rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                          />
                        ) : (
                          <span className="font-mono text-slate-300">—</span>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="text"
                        value={st.code}
                        onChange={(e) =>
                          handleUpdateStation(st.id, { code: e.target.value })
                        }
                        aria-label={`Código de ${st.name}`}
                        className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="text"
                        value={st.name}
                        onChange={(e) =>
                          handleUpdateStation(st.id, { name: e.target.value })
                        }
                        aria-label={`Nombre de estación ${st.code}`}
                        className="w-full min-w-[220px] rounded border border-slate-200 bg-white px-2 py-1 text-center text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                      />
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={st.timePerUnitSec}
                        onChange={(e) =>
                          handleUpdateStation(st.id, {
                            timePerUnitSec: Math.max(
                              1,
                              Math.round(Number(e.target.value) || 1)
                            ),
                          })
                        }
                        aria-label={`Tiempo medido en segundos de ${st.code}`}
                        className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                      />
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="text"
                        readOnly
                        disabled
                        tabIndex={-1}
                        value={standardSec.toFixed(2)}
                        aria-label={`Tiempo estándar en segundos de ${st.code}`}
                        title="Tiempo Medido + 17% (bloqueado)"
                        className="w-24 cursor-not-allowed rounded border border-slate-200 bg-slate-100 px-2 py-1 text-center font-mono text-xs font-medium text-slate-600 tabular-nums"
                      />
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <label className="inline-flex cursor-pointer items-center justify-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={isSymmetric}
                          onChange={(e) =>
                            handleUpdateStation(st.id, {
                              isSymmetric: e.target.checked,
                            })
                          }
                          aria-label={`Pre-Ensamble Simétrico para ${st.code} (doble cantidad: ${targetUnits * 2} piezas)`}
                          title={
                            isSymmetric
                              ? `Activo: ${targetUnits * 2} piezas (doble de ${targetUnits} u.)`
                              : `Inactivo: ${targetUnits} piezas`
                          }
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                        />
                        {isSymmetric && (
                          <span className="font-mono text-[10px] font-semibold text-sky-700 tabular-nums">
                            ×2
                          </span>
                        )}
                      </label>
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={st.assignedPeople}
                        onChange={(e) =>
                          handleUpdateStation(st.id, {
                            assignedPeople: Math.max(
                              1,
                              Math.round(Number(e.target.value) || 1)
                            ),
                          })
                        }
                        aria-label={`Cantidad de personas en ${st.code}`}
                        className={`w-24 rounded border bg-white px-2 py-1 text-center font-mono text-xs font-semibold tabular-nums focus:border-sky-600 focus:outline-none ${
                          ev?.status === 'shortage'
                            ? 'border-rose-300 text-rose-700'
                            : ev?.status === 'surplus'
                              ? 'border-sky-300 text-sky-700'
                              : 'border-slate-200 text-slate-900'
                        }`}
                      />
                    </td>

                    <td className="py-2.5 px-3 text-center font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      <div>
                        {formatDurationVerbose(ev ? ev.estimatedTotalSec : liveEstSec)}
                      </div>
                      {isSymmetric && (
                        <div className="text-[10px] text-sky-700 tabular-nums">
                          {ev ? ev.requiredUnits : stationUnits} piezas (×2)
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      {!ev ? (
                        <span className="text-slate-400">
                          Presiona Evaluar para verificar
                        </span>
                      ) : ev.status === 'ok' ? (
                        <span className="font-medium text-emerald-700">
                          Cantidad correcta ({ev.requiredPeople}{' '}
                          {ev.requiredPeople === 1 ? 'persona' : 'personas'})
                        </span>
                      ) : ev.status === 'shortage' ? (
                        <span className="font-semibold text-rose-700">
                          Falta +{ev.deltaPeople}{' '}
                          {ev.deltaPeople === 1 ? 'persona' : 'personas'} (requiere{' '}
                          {ev.requiredPeople})
                        </span>
                      ) : (
                        <span className="font-medium text-sky-700">
                          Ceder {Math.abs(ev.deltaPeople)}{' '}
                          {Math.abs(ev.deltaPeople) === 1 ? 'persona' : 'personas'}{' '}
                          para redistribuir (requiere {ev.requiredPeople})
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        disabled={stations.length <= 1}
                        onClick={() => handleDeleteStation(st.id)}
                        aria-label={`Eliminar estación ${st.code}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
