import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Download, Printer, X } from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  LineAnalytics,
  OptimizationPlan,
  SimulationSettings,
  StationConfig,
} from '../types/simulation';
import {
  AppliedPreAssemblySummary,
  PreAssemblySettings,
  PreAssemblyStation,
} from '../types/preAssembly';
import {
  evaluatePreAssemblyStaffing,
  formatDurationVerbose,
} from '../data/preAssembly';
import { ReportOptimizerCardsPage } from './ReportOptimizerCardsPage';
import { getEffectiveTransferSec } from '../utils/simulationEngine';

export interface ReportWorkspaceHandle {
  openPrintDialog: () => void;
}

interface ReportWorkspaceProps {
  analytics: LineAnalytics;
  beforeOptimizerAnalytics: LineAnalytics | null;
  optimizerPlan: OptimizationPlan;
  appliedOptimizerPlan: OptimizationPlan | null;
  beforeStations?: StationConfig[];
  settings: SimulationSettings;
  liveThroughputPerHour: number;
  totalProduced: number;
  simTimeSec: number;
  preStations: PreAssemblyStation[];
  preSettings: PreAssemblySettings;
  preAppliedSummary: AppliedPreAssemblySummary | null;
  pendingPrintRequest?: boolean;
  onClearPrintRequest?: () => void;
}

function getPrintablePageDimensionsMm(
  paper: 'a4' | 'letter',
  orientation: 'landscape' | 'portrait',
  marginMm: 6 | 10
) {
  const baseW = paper === 'a4' ? 210 : 215.9;
  const baseH = paper === 'a4' ? 297 : 279.4;
  const pageW =
    orientation === 'landscape'
      ? Math.max(baseW, baseH)
      : Math.min(baseW, baseH);
  const pageH =
    orientation === 'landscape'
      ? Math.min(baseW, baseH)
      : Math.max(baseW, baseH);
  return {
    pageW,
    pageH,
    printableW: pageW - marginMm * 2,
    printableH: pageH - marginMm * 2,
  };
}

interface ReportYamazumiSvgProps {
  analytics: LineAnalytics;
  settings: SimulationSettings;
  maxY: number;
  label: string;
  svgHeight?: number;
}

const ReportYamazumiSvg: React.FC<ReportYamazumiSvgProps> = ({
  analytics,
  settings,
  maxY,
  label,
  svgHeight = 138,
}) => {
  const width = 520;
  const height = svgHeight;
  const padLeft = 32;
  const padRight = 6;
  const padTop = 16;
  const padBottom = 18;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const count = Math.max(1, analytics.stations.length);
  const groupW = plotW / count;
  const barW = Math.max(2, Math.min(10, groupW * 0.36));
  const gap = Math.max(1, barW * 0.18);

  const yFor = (val: number) =>
    padTop + plotH - Math.min(1, Math.max(0, val / maxY)) * plotH;

  const taktY = yFor(settings.taktTimeSec);
  const bnY = yFor(analytics.effectiveSystemCycleSec);

  return (
    <div className="flex flex-1 flex-col justify-between rounded border border-slate-200 bg-slate-50/40 p-2.5 print:p-1.5">
      <div className="mb-1 flex items-center justify-between text-xs leading-tight print:text-[11px]">
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="font-mono text-slate-600 tabular-nums">
          Ciclo: {analytics.effectiveSystemCycleSec.toFixed(1)} s · Eficiencia:{' '}
          {analytics.lineEfficiencyPct.toFixed(1)}% · Sobre Takt:{' '}
          {analytics.stationsOverTakt}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={label}
      >
        {[0, 0.5, 1].map((ratio) => {
          const val = Math.round(maxY * ratio);
          const y = yFor(val);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="0.7"
              />
              <text
                x={padLeft - 4}
                y={y + 3}
                textAnchor="end"
                fill="#64748b"
                fontSize="8.8"
                fontFamily="IBM Plex Mono, monospace"
              >
                {val}s
              </text>
            </g>
          );
        })}

        {analytics.stations.map((st, idx) => {
          const cx = padLeft + idx * groupW + groupW / 2;
          const hasLeft = st.hasLeftOperator;
          const hasRight = st.hasRightOperator;
          const isDispareja = !hasLeft || !hasRight;
          const effectiveTransferSec = getEffectiveTransferSec(
            settings.transferTimeSec
          );
          const leftTotal = hasLeft ? st.effLeft + effectiveTransferSec : 0;
          const rightTotal = hasRight ? st.effRight + effectiveTransferSec : 0;
          const leftTop = yFor(leftTotal);
          const rightTop = yFor(rightTotal);
          const baseY = padTop + plotH;

          const leftFill =
            leftTotal > settings.taktTimeSec ? '#e11d48' : '#0284c7';
          const rightFill =
            rightTotal > settings.taktTimeSec ? '#e11d48' : '#334155';

          return (
            <g key={st.id}>
              {(st.isBottleneck || isDispareja) && (
                <rect
                  x={padLeft + idx * groupW + 1}
                  y={padTop}
                  width={Math.max(2, groupW - 2)}
                  height={plotH}
                  fill={st.isBottleneck ? '#ffe4e6' : '#fef3c7'}
                  opacity={0.55}
                />
              )}
              {hasLeft ? (
                <rect
                  x={cx - barW - gap / 2}
                  y={leftTop}
                  width={barW}
                  height={Math.max(1, baseY - leftTop)}
                  fill={leftFill}
                  rx="0.8"
                />
              ) : (
                <rect
                  x={cx - barW - gap / 2}
                  y={taktY}
                  width={barW}
                  height={Math.max(4, baseY - taktY)}
                  fill="#fef3c7"
                  fillOpacity="0.65"
                  stroke="#d97706"
                  strokeWidth="0.85"
                  strokeDasharray="2 1.5"
                  rx="0.8"
                />
              )}
              {hasRight ? (
                <rect
                  x={cx + gap / 2}
                  y={rightTop}
                  width={barW}
                  height={Math.max(1, baseY - rightTop)}
                  fill={rightFill}
                  rx="0.8"
                />
              ) : (
                <rect
                  x={cx + gap / 2}
                  y={taktY}
                  width={barW}
                  height={Math.max(4, baseY - taktY)}
                  fill="#fef3c7"
                  fillOpacity="0.65"
                  stroke="#d97706"
                  strokeWidth="0.85"
                  strokeDasharray="2 1.5"
                  rx="0.8"
                />
              )}
              <text
                x={cx}
                y={height - 4}
                textAnchor="middle"
                fill={
                  st.isBottleneck
                    ? '#be123c'
                    : isDispareja
                      ? '#b45309'
                      : '#475569'
                }
                fontWeight={st.isBottleneck || isDispareja ? '700' : '500'}
                fontSize={count > 22 ? '7.2' : '8.2'}
                fontFamily="IBM Plex Mono, monospace"
              >
                {st.code}
              </text>
            </g>
          );
        })}

        {/* Takt Reference Line */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={taktY}
          y2={taktY}
          stroke="#059669"
          strokeWidth="1.2"
        />
        <text
          x={width - padRight - 2}
          y={Math.max(10, taktY - 3)}
          textAnchor="end"
          fill="#047857"
          fontSize="8.8"
          fontWeight="600"
          fontFamily="IBM Plex Mono, monospace"
        >
          Takt {settings.taktTimeSec}s
        </text>

        {/* System Bottleneck Line (only when Takt exceeded) */}
        {!analytics.meetsTakt && (
          <>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={bnY}
              y2={bnY}
              stroke="#e11d48"
              strokeWidth="1.1"
              strokeDasharray="3 2"
            />
            <text
              x={padLeft + 3}
              y={Math.max(10, bnY - 3)}
              textAnchor="start"
              fill="#be123c"
              fontSize="8.8"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              Cuello {analytics.bottleneckCode}:{' '}
              {analytics.effectiveSystemCycleSec.toFixed(1)}s
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

interface ReportPreAssemblySvgProps {
  stations: ReturnType<typeof evaluatePreAssemblyStaffing>['stations'];
  targetTimeSec: number;
  targetUnits: number;
}

const ReportPreAssemblySvg: React.FC<ReportPreAssemblySvgProps> = ({
  stations,
  targetTimeSec,
  targetUnits,
}) => {
  const width = 500;
  const height = 200;
  const padLeft = 40;
  const padRight = 10;
  const padTop = 22;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const targetMin = targetTimeSec / 60;
  const maxEstMin = stations.reduce(
    (max, s) => Math.max(max, s.estimatedTotalSec / 60),
    targetMin
  );
  const maxYMin = Math.max(10, Math.ceil((maxEstMin * 1.15) / 10) * 10);

  const yForMin = (minVal: number) =>
    padTop + plotH - Math.min(1, Math.max(0, minVal / maxYMin)) * plotH;

  const targetY = yForMin(targetMin);
  const count = Math.max(1, stations.length);
  const groupW = plotW / count;
  const barW = Math.max(10, Math.min(34, groupW * 0.52));

  return (
    <div className="rounded border border-slate-200 bg-slate-50/40 p-2.5 print:p-1.5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs leading-tight print:text-[11px]">
        <span className="font-semibold text-slate-800">
          Tiempo Estimado por Estación vs. Tiempo Meta ({targetUnits} u.)
        </span>
        <div className="flex items-center gap-3 text-[11px] text-slate-600 print:text-[10px]">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-xs bg-emerald-600" />
            Correcto
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-xs bg-sky-600" />
            Excedente
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-xs bg-rose-600" />
            Faltan personas
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Gráfica de tiempos estimados de Pre-Ensamble"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const val = Math.round(maxYMin * ratio);
          const y = yForMin(val);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="0.7"
              />
              <text
                x={padLeft - 4}
                y={y + 3}
                textAnchor="end"
                fill="#64748b"
                fontSize="9"
                fontFamily="IBM Plex Mono, monospace"
              >
                {val}m
              </text>
            </g>
          );
        })}

        {stations.map((st, idx) => {
          const cx = padLeft + idx * groupW + groupW / 2;
          const estMin = st.estimatedTotalSec / 60;
          const topY = yForMin(estMin);
          const baseY = padTop + plotH;
          const barFill =
            st.status === 'shortage'
              ? '#e11d48'
              : st.status === 'surplus'
                ? '#0284c7'
                : '#059669';

          return (
            <g key={st.stationId}>
              <rect
                x={cx - barW / 2}
                y={topY}
                width={barW}
                height={Math.max(2, baseY - topY)}
                fill={barFill}
                rx="1.5"
              />
              <text
                x={cx}
                y={Math.max(10, topY - 3)}
                textAnchor="middle"
                fill={barFill}
                fontSize="8.8"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
              >
                {Math.round(estMin)}m
              </text>
              <text
                x={cx}
                y={height - 15}
                textAnchor="middle"
                fill="#0f172a"
                fontSize="9.2"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
              >
                {st.code}
                {st.isSymmetric ? ' ×2' : ''}
              </text>
              <text
                x={cx}
                y={height - 4}
                textAnchor="middle"
                fill={st.status === 'shortage' ? '#be123c' : '#475569'}
                fontSize="8.2"
                fontFamily="IBM Plex Mono, monospace"
              >
                {st.assignedPeople}/{st.requiredPeople} pers.
              </text>
            </g>
          );
        })}

        {/* Target Time Horizontal Line */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={targetY}
          y2={targetY}
          stroke="#059669"
          strokeWidth="1.3"
          strokeDasharray="4 2"
        />
        <text
          x={width - padRight - 2}
          y={Math.max(10, targetY - 3)}
          textAnchor="end"
          fill="#047857"
          fontSize="9.2"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
        >
          Meta {Math.round(targetMin)} min
        </text>
      </svg>
    </div>
  );
};

export const ReportWorkspace = forwardRef<
  ReportWorkspaceHandle,
  ReportWorkspaceProps
>(
  (
    {
      analytics,
      beforeOptimizerAnalytics,
      optimizerPlan,
      appliedOptimizerPlan,
      beforeStations,
      settings,
      liveThroughputPerHour,
      preStations,
      preSettings,
      preAppliedSummary,
      pendingPrintRequest,
      onClearPrintRequest,
    },
    ref
  ) => {
    const preEval = useMemo(
      () => evaluatePreAssemblyStaffing(preStations, preSettings),
      [preStations, preSettings]
    );

    const generatedLabel = useMemo(() => {
      try {
        return new Intl.DateTimeFormat('es-ES', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date());
      } catch {
        return new Date().toLocaleString();
      }
    }, []);

    const topChartAnalytics = beforeOptimizerAnalytics ?? analytics;
    const bottomChartAnalytics = beforeOptimizerAnalytics
      ? analytics
      : optimizerPlan.afterAnalytics;
    const bottomChartLabel = beforeOptimizerAnalytics
      ? 'Gráfico Optimizado (Plan Aplicado)'
      : 'Gráfico Proyectado (Plan Sugerido del Optimizador)';

    const sharedMaxY = Math.max(
      settings.taktTimeSec + 8,
      topChartAnalytics.effectiveSystemCycleSec + 6,
      bottomChartAnalytics.effectiveSystemCycleSec + 6,
      55
    );

    const optimizerMovesToShow = appliedOptimizerPlan
      ? appliedOptimizerPlan.moves
      : optimizerPlan.moves;
    const optimizerComparisonPlan = appliedOptimizerPlan ?? optimizerPlan;
    const optCycleDelta =
      optimizerComparisonPlan.beforeAnalytics.effectiveSystemCycleSec -
      optimizerComparisonPlan.afterAnalytics.effectiveSystemCycleSec;
    const optEffDelta =
      optimizerComparisonPlan.afterAnalytics.lineEfficiencyPct -
      optimizerComparisonPlan.beforeAnalytics.lineEfficiencyPct;

    const postOptEff = beforeOptimizerAnalytics
      ? analytics.lineEfficiencyPct
      : optimizerPlan.afterAnalytics.lineEfficiencyPct;
    const postOptDelta = beforeOptimizerAnalytics
      ? analytics.lineEfficiencyPct - beforeOptimizerAnalytics.lineEfficiencyPct
      : optimizerPlan.afterAnalytics.lineEfficiencyPct -
        analytics.lineEfficiencyPct;

    const preRedistCount = preEval.transfers.reduce(
      (acc, t) => acc + t.peopleCount,
      0
    );

    const sheet1Ref = useRef<HTMLElement | null>(null);
    const sheet2Ref = useRef<HTMLElement | null>(null);
    const sheet3Ref = useRef<HTMLElement | null>(null);
    const page1CoreRef = useRef<HTMLDivElement | null>(null);
    const topHeaderAndKpisRef = useRef<HTMLDivElement | null>(null);
    const leftChartsColRef = useRef<HTMLDivElement | null>(null);
    const preChartWrapRef = useRef<HTMLDivElement | null>(null);
    const preTableRef = useRef<HTMLDivElement | null>(null);
    const changesSectionRef = useRef<HTMLElement | null>(null);

    const [splitToTwoPages, setSplitToTwoPages] = useState(false);
    const totalReportPages = (splitToTwoPages ? 2 : 1) + 1;
    const [yamazumiSvgHeight, setYamazumiSvgHeight] = useState<number>(138);
    const [showPrintOptions, setShowPrintOptions] = useState(false);
    const [previewPages, setPreviewPages] = useState<string[]>([]);
    const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
    const [isSavingPdf, setIsSavingPdf] = useState(false);
    const [printError, setPrintError] = useState<string | null>(null);
    const [printOrientation, setPrintOrientation] = useState<
      'landscape' | 'portrait'
    >('landscape');
    const [printPaperFormat, setPrintPaperFormat] = useState<'a4' | 'letter'>(
      'a4'
    );
    const [printMarginMm, setPrintMarginMm] = useState<6 | 10>(6);

    const preChangesCount =
      preAppliedSummary && preAppliedSummary.changes.length > 0
        ? preAppliedSummary.changes.length
        : preEval.transfers.length + (preEval.netMissingPeople > 0 ? 1 : 0);

    const evaluatePageLayout = useCallback(() => {
      const sheetEl = sheet1Ref.current;
      const coreEl = page1CoreRef.current;
      const changesEl = changesSectionRef.current;
      if (!sheetEl || !coreEl || !changesEl) return;

      const sheetWidth = sheetEl.clientWidth;
      const { printableW, printableH } = getPrintablePageDimensionsMm(
        printPaperFormat,
        printOrientation,
        printMarginMm
      );

      if (sheetWidth >= 900) {
        const pageCapacityPx = sheetWidth * (printableH / printableW);

        // Sync Left Yamazumi charts height to Right column (Pre-Assembly chart + stations table),
        // without ever exceeding Sheet 1's printable height.
        const topHeadEl = topHeaderAndKpisRef.current;
        const leftColEl = leftChartsColRef.current;
        const preChartEl = preChartWrapRef.current;
        const preTableEl = preTableRef.current;

        if (topHeadEl && leftColEl && preChartEl && preTableEl) {
          const rightContentH =
            preChartEl.offsetHeight + preTableEl.offsetHeight + 10;
          const maxChartsAreaH = Math.max(
            290,
            pageCapacityPx - topHeadEl.offsetHeight - 54
          );
          const targetLeftColH = Math.min(rightContentH, maxChartsAreaH);
          const svgInnerWidth = Math.max(320, leftColEl.clientWidth - 22);
          // 2 cards + 10px gap + ~40px header/padding per card (80px total)
          const targetSvgPxH = Math.max(118, (targetLeftColH - 90) / 2);
          const nextViewBoxH = Math.max(
            124,
            Math.min(265, Math.round(targetSvgPxH * (520 / svgInnerWidth)))
          );
          setYamazumiSvgHeight((prev) =>
            Math.abs(prev - nextViewBoxH) <= 2 ? prev : nextViewBoxH
          );
        }

        // Combined natural height if both sections stay on Hoja 1 (p-5 = 40px + space-y-3.5 = 14px)
        const effectiveChangesH = splitToTwoPages
          ? Math.max(changesEl.offsetHeight * 1.5, changesEl.offsetHeight)
          : changesEl.offsetHeight;
        const combinedHeightPx = coreEl.offsetHeight + effectiveChangesH + 54;
        const shouldSplit = combinedHeightPx > pageCapacityPx;
        setSplitToTwoPages((prev) => (prev === shouldSplit ? prev : shouldSplit));
      } else {
        setYamazumiSvgHeight(138);
        // Fallback estimate on narrow mobile viewports where desktop 2-col layout collapses
        const fallbackSplit =
          printOrientation === 'landscape' &&
          (optimizerMovesToShow.length > 4 ||
            preChangesCount > 4 ||
            preEval.stations.length > 10);
        setSplitToTwoPages((prev) =>
          prev === fallbackSplit ? prev : fallbackSplit
        );
      }
    }, [
      printPaperFormat,
      printOrientation,
      printMarginMm,
      splitToTwoPages,
      optimizerMovesToShow.length,
      preChangesCount,
      preEval.stations.length,
    ]);

    useLayoutEffect(() => {
      evaluatePageLayout();
      const observer = new ResizeObserver(() => {
        evaluatePageLayout();
      });
      if (sheet1Ref.current) observer.observe(sheet1Ref.current);
      if (page1CoreRef.current) observer.observe(page1CoreRef.current);
      if (preChartWrapRef.current) observer.observe(preChartWrapRef.current);
      if (preTableRef.current) observer.observe(preTableRef.current);
      if (changesSectionRef.current) observer.observe(changesSectionRef.current);
      return () => observer.disconnect();
    }, [evaluatePageLayout]);

    const captureReportPages = useCallback(async (): Promise<string[]> => {
      const pages: string[] = [];
      if (sheet1Ref.current) {
        pages.push(
          await toPng(sheet1Ref.current, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            skipFonts: true,
          })
        );
      }
      if (splitToTwoPages && sheet2Ref.current) {
        pages.push(
          await toPng(sheet2Ref.current, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            skipFonts: true,
          })
        );
      }
      if (sheet3Ref.current) {
        pages.push(
          await toPng(sheet3Ref.current, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            skipFonts: true,
          })
        );
      }
      return pages;
    }, [splitToTwoPages]);

    const refreshPrintPreview = useCallback(async () => {
      setIsGeneratingPreview(true);
      try {
        const pages = await captureReportPages();
        setPreviewPages(pages);
      } catch {
        setPreviewPages([]);
      } finally {
        setIsGeneratingPreview(false);
      }
    }, [captureReportPages]);

    const openPrintOptionsScreen = useCallback(async () => {
      setPrintError(null);
      setShowPrintOptions(true);
      await refreshPrintPreview();
    }, [refreshPrintPreview]);

    useEffect(() => {
      if (!showPrintOptions) return;
      let cancelled = false;
      const rafId = window.requestAnimationFrame(() => {
        void (async () => {
          setIsGeneratingPreview(true);
          try {
            const pages = await captureReportPages();
            if (!cancelled) {
              setPreviewPages(pages);
            }
          } catch {
            if (!cancelled) {
              setPreviewPages([]);
            }
          } finally {
            if (!cancelled) {
              setIsGeneratingPreview(false);
            }
          }
        })();
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(rafId);
      };
    }, [
      showPrintOptions,
      splitToTwoPages,
      printOrientation,
      printPaperFormat,
      printMarginMm,
      captureReportPages,
    ]);

    const handlePrint = useCallback(() => {
      let printDialogOpened = false;
      const onBeforePrint = () => {
        printDialogOpened = true;
      };

      window.addEventListener('beforeprint', onBeforePrint, { once: true });

      try {
        window.print();
      } catch {
        // Blocked inside sandboxed iframe; open Print Options screen below
      }

      window.setTimeout(() => {
        window.removeEventListener('beforeprint', onBeforePrint);
        if (!printDialogOpened) {
          void openPrintOptionsScreen();
        }
      }, 150);
    }, [openPrintOptionsScreen]);

    useImperativeHandle(
      ref,
      () => ({
        openPrintDialog: handlePrint,
      }),
      [handlePrint]
    );

    useEffect(() => {
      if (!pendingPrintRequest) return;
      onClearPrintRequest?.();
      const timer = window.setTimeout(() => {
        handlePrint();
      }, 60);
      return () => window.clearTimeout(timer);
    }, [pendingPrintRequest, onClearPrintRequest, handlePrint]);

    const handleSaveConfiguredPdf = async () => {
      if (isSavingPdf) return;
      setIsSavingPdf(true);
      setPrintError(null);
      try {
        const pages =
          previewPages.length > 0 ? previewPages : await captureReportPages();
        if (pages.length === 0) {
          throw new Error('No preview');
        }

        const pdf = new jsPDF({
          orientation: printOrientation,
          unit: 'mm',
          format: printPaperFormat,
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const maxWidth = pageWidth - printMarginMm * 2;
        const maxHeight = pageHeight - printMarginMm * 2;

        pages.forEach((dataUrl, pageIdx) => {
          if (pageIdx > 0) {
            pdf.addPage(printPaperFormat, printOrientation);
          }

          const imgProps = pdf.getImageProperties(dataUrl);
          const scale = Math.min(
            maxWidth / imgProps.width,
            maxHeight / imgProps.height
          );
          const renderWidth = imgProps.width * scale;
          const renderHeight = imgProps.height * scale;
          const offsetX = (pageWidth - renderWidth) / 2;
          const offsetY = (pageHeight - renderHeight) / 2;

          pdf.addImage(
            dataUrl,
            'PNG',
            offsetX,
            offsetY,
            renderWidth,
            renderHeight,
            undefined,
            'FAST'
          );
        });

        pdf.save(`Prologin_Informe_${pages.length}_Hojas.pdf`);
        setShowPrintOptions(false);
      } catch {
        setPrintError(
          'No se pudo generar el archivo PDF. Intenta nuevamente.'
        );
      } finally {
        setIsSavingPdf(false);
      }
    };

    const handleRetryNativePrint = () => {
      let opened = false;
      const onBefore = () => {
        opened = true;
      };
      window.addEventListener('beforeprint', onBefore, { once: true });
      try {
        window.print();
      } catch {
        // Ignored when sandboxed
      }
      window.setTimeout(() => {
        window.removeEventListener('beforeprint', onBefore);
        if (!opened) {
          setPrintError(
            `El navegador restringe el diálogo nativo de impresión dentro de esta vista integrada. Usa "Guardar como PDF (${totalReportPages} Hojas)" para descargarlo e imprimirlo.`
          );
        }
      }, 150);
    };

    const renderSheetHeader = (pageNumber: number, totalPages: number) => (
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 print:text-base">
            Informe Integral de Balanceo y Pre-Ensamble
          </h1>
          <span className="text-xs text-slate-500 print:text-[11px]">
            Generado: {generatedLabel}
          </span>
          {totalPages > 1 && (
            <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums print:text-[11px]">
              · Hoja {pageNumber} de {totalPages}
            </span>
          )}
        </div>
        <div className="font-mono text-xs text-slate-600 tabular-nums print:text-[11px]">
          Línea: {analytics.stations.length} est. · {analytics.totalOperators}{' '}
          pers. · Takt: {settings.taktTimeSec} s · Pre-Ensamble:{' '}
          {preEval.targetUnits} u. en{' '}
          {formatDurationVerbose(preEval.targetTimeSec)}
        </div>
      </header>
    );

    const optimizerGridClass = splitToTwoPages
      ? optimizerMovesToShow.length > 20
        ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-x-3.5 gap-y-1'
        : optimizerMovesToShow.length > 6
          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 gap-x-3.5 gap-y-1'
          : 'grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-3.5 gap-y-1'
      : optimizerMovesToShow.length > 6
        ? 'grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-3 gap-y-1'
        : 'space-y-1';

    const preChangesGridClass = (itemCount: number) =>
      splitToTwoPages
        ? itemCount > 15
          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-x-3.5 gap-y-1'
          : itemCount > 2
            ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 gap-x-3.5 gap-y-1'
            : 'grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-3.5 gap-y-1'
        : 'space-y-1';

    const changesSummarySection = (
      <section
        ref={changesSectionRef}
        aria-label="Resumen de cambios aplicados"
        className={
          splitToTwoPages
            ? 'space-y-3 print:space-y-2'
            : 'grid grid-cols-1 gap-3 lg:grid-cols-2 print:grid-cols-2 print:gap-2'
        }
      >
        {/* Optimizer Results & Applied Changes (Full horizontal band on Hoja 2) */}
        <div
          className={`rounded-lg border border-slate-200 ${
            splitToTwoPages ? 'p-3 print:p-2' : 'p-3.5 print:p-2'
          }`}
        >
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-slate-100 pb-1">
            <h2 className="text-sm font-semibold text-slate-900 print:text-xs">
              Resultados y Cambios del Optimizador (
              {optimizerMovesToShow.length})
            </h2>

            {splitToTwoPages && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-600 tabular-nums print:text-[10px]">
                <span>
                  Ciclo:{' '}
                  {optimizerComparisonPlan.beforeAnalytics.effectiveSystemCycleSec.toFixed(
                    1
                  )}
                  s →{' '}
                  <strong className="text-slate-900">
                    {optimizerComparisonPlan.afterAnalytics.effectiveSystemCycleSec.toFixed(
                      1
                    )}
                    s
                  </strong>{' '}
                  ({optCycleDelta > 0 ? `-${optCycleDelta.toFixed(1)}s` : '0.0s'})
                </span>
                <span>
                  Eficiencia:{' '}
                  {optimizerComparisonPlan.beforeAnalytics.lineEfficiencyPct.toFixed(
                    1
                  )}
                  % →{' '}
                  <strong className="text-slate-900">
                    {optimizerComparisonPlan.afterAnalytics.lineEfficiencyPct.toFixed(
                      1
                    )}
                    %
                  </strong>{' '}
                  (
                  {optEffDelta >= 0
                    ? `+${optEffDelta.toFixed(1)}%`
                    : `${optEffDelta.toFixed(1)}%`}
                  )
                </span>
                <span>
                  Ocio:{' '}
                  {optimizerComparisonPlan.beforeAnalytics.totalIdleTimeSec.toFixed(
                    0
                  )}
                  s →{' '}
                  <strong className="text-slate-900">
                    {optimizerComparisonPlan.afterAnalytics.totalIdleTimeSec.toFixed(
                      0
                    )}
                    s
                  </strong>
                </span>
              </div>
            )}

            <span className="font-mono text-[11px] font-medium text-emerald-700 tabular-nums print:text-[10px]">
              {appliedOptimizerPlan
                ? 'Plan aplicado'
                : optimizerMovesToShow.length > 0
                  ? 'Propuesta pendiente'
                  : 'Línea equilibrada'}
            </span>
          </div>

          {!splitToTwoPages && (
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-600 tabular-nums print:text-[10px]">
              <span>
                Ciclo:{' '}
                {optimizerComparisonPlan.beforeAnalytics.effectiveSystemCycleSec.toFixed(
                  1
                )}
                s →{' '}
                <strong className="text-slate-900">
                  {optimizerComparisonPlan.afterAnalytics.effectiveSystemCycleSec.toFixed(
                    1
                  )}
                  s
                </strong>{' '}
                ({optCycleDelta > 0 ? `-${optCycleDelta.toFixed(1)}s` : '0.0s'})
              </span>
              <span>
                Eficiencia:{' '}
                {optimizerComparisonPlan.beforeAnalytics.lineEfficiencyPct.toFixed(
                  1
                )}
                % →{' '}
                <strong className="text-slate-900">
                  {optimizerComparisonPlan.afterAnalytics.lineEfficiencyPct.toFixed(
                    1
                  )}
                  %
                </strong>{' '}
                (
                {optEffDelta >= 0
                  ? `+${optEffDelta.toFixed(1)}%`
                  : `${optEffDelta.toFixed(1)}%`}
                )
              </span>
              <span>
                Ocio:{' '}
                {optimizerComparisonPlan.beforeAnalytics.totalIdleTimeSec.toFixed(
                  0
                )}
                s →{' '}
                <strong className="text-slate-900">
                  {optimizerComparisonPlan.afterAnalytics.totalIdleTimeSec.toFixed(
                    0
                  )}
                  s
                </strong>
              </span>
            </div>
          )}

          {optimizerMovesToShow.length === 0 ? (
            <p className="text-xs text-slate-500 print:text-[11px]">
              La línea principal ya cumple con el Takt objetivo de{' '}
              {settings.taktTimeSec} segundos sin movimientos pendientes.
            </p>
          ) : (
            <ol
              className={`text-[11px] leading-snug text-slate-700 print:text-[10px] ${optimizerGridClass}`}
            >
              {optimizerMovesToShow.map((mv, idx) => (
                <li key={mv.id} className="flex items-start gap-1">
                  <span className="shrink-0 font-mono text-slate-400 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span className="min-w-0 flex-1">{mv.description}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Pre-Assembly Results & Applied Changes (Full horizontal band on Hoja 2) */}
        <div
          className={`rounded-lg border border-slate-200 ${
            splitToTwoPages ? 'p-3 print:p-2' : 'p-3.5 print:p-2'
          }`}
        >
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-slate-100 pb-1">
            <h2 className="text-sm font-semibold text-slate-900 print:text-xs">
              Resultados y Cambios de Pre-Ensamble
            </h2>

            {splitToTwoPages && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-600 tabular-nums print:text-[10px]">
                {preAppliedSummary && preAppliedSummary.changes.length > 0 ? (
                  <>
                    <span>
                      Cuello Pre-Ensamble:{' '}
                      {formatDurationVerbose(
                        preAppliedSummary.beforeMakespanSec
                      )}{' '}
                      →{' '}
                      <strong className="text-emerald-800">
                        {formatDurationVerbose(
                          preAppliedSummary.afterMakespanSec
                        )}
                      </strong>
                    </span>
                    <span>
                      Personal: {preAppliedSummary.beforeTotalPeople} →{' '}
                      <strong className="text-slate-900">
                        {preAppliedSummary.afterTotalPeople} pers.
                      </strong>
                    </span>
                  </>
                ) : (
                  <span>
                    Actual: {preEval.totalAssignedPeople} pers. · Requerido:{' '}
                    {preEval.totalRequiredPeople} pers. · Tiempo est.:{' '}
                    <strong
                      className={
                        preEval.allStationsMeetTarget
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }
                    >
                      {formatDurationVerbose(preEval.estimatedMakespanSec)}
                    </strong>
                  </span>
                )}
              </div>
            )}

            <span className="font-mono text-[11px] font-medium text-sky-700 tabular-nums print:text-[10px]">
              {preAppliedSummary
                ? `${preAppliedSummary.changes.length} cambios aplicados`
                : `${preEval.transfers.length} redistribuciones`}
            </span>
          </div>

          {preAppliedSummary && preAppliedSummary.changes.length > 0 ? (
            <div className="space-y-1.5">
              {!splitToTwoPages && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-600 tabular-nums print:text-[10px]">
                  <span>
                    Cuello Pre-Ensamble:{' '}
                    {formatDurationVerbose(preAppliedSummary.beforeMakespanSec)}{' '}
                    →{' '}
                    <strong className="text-emerald-800">
                      {formatDurationVerbose(preAppliedSummary.afterMakespanSec)}
                    </strong>
                  </span>
                  <span>
                    Personal: {preAppliedSummary.beforeTotalPeople} →{' '}
                    <strong className="text-slate-900">
                      {preAppliedSummary.afterTotalPeople} pers.
                    </strong>
                  </span>
                </div>
              )}
              <ol
                className={`text-[11px] leading-snug text-slate-700 print:text-[10px] ${preChangesGridClass(
                  preAppliedSummary.changes.length
                )}`}
              >
                {preAppliedSummary.changes.map((chg, idx) => (
                  <li
                    key={`rep-pe-${chg.stationId}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50/50 px-2 py-0.5"
                  >
                    <span className="truncate">
                      <span className="font-mono text-emerald-700">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>{' '}
                      <strong className="font-mono">{chg.code}</strong>{' '}
                      {chg.name}: {chg.beforePeople} → {chg.afterPeople} pers.
                    </span>
                    <span
                      className={`shrink-0 font-mono font-semibold tabular-nums ${
                        chg.deltaPeople > 0 ? 'text-rose-700' : 'text-sky-700'
                      }`}
                    >
                      {chg.deltaPeople > 0
                        ? `+${chg.deltaPeople}p`
                        : `${chg.deltaPeople}p`}
                    </span>
                  </li>
                ))}
              </ol>
              {!preEval.allStationsMeetTarget && (
                <p className="font-mono text-[11px] text-rose-700 print:text-[10px]">
                  Pendiente actual: faltan {preEval.netMissingPeople} pers.
                  adicionales o {preRedistCount} por redistribuir.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              {!splitToTwoPages && (
                <div className="font-mono text-[11px] text-slate-600 tabular-nums print:text-[10px]">
                  Actual: {preEval.totalAssignedPeople} pers. · Requerido:{' '}
                  {preEval.totalRequiredPeople} pers. · Tiempo est.:{' '}
                  <strong
                    className={
                      preEval.allStationsMeetTarget
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }
                  >
                    {formatDurationVerbose(preEval.estimatedMakespanSec)}
                  </strong>
                </div>
              )}
              {preEval.transfers.length === 0 &&
              preEval.netMissingPeople === 0 ? (
                <p className="text-xs text-emerald-700 print:text-[11px]">
                  Todas las estaciones de Pre-Ensamble cumplen el tiempo meta
                  con su dotación actual.
                </p>
              ) : (
                <ol
                  className={`text-[11px] leading-snug text-slate-700 print:text-[10px] ${preChangesGridClass(
                    preEval.transfers.length +
                      (preEval.netMissingPeople > 0 ? 1 : 0)
                  )}`}
                >
                  {preEval.transfers.map((tr, idx) => (
                    <li
                      key={tr.id}
                      className={
                        splitToTwoPages
                          ? 'rounded border border-slate-100 bg-slate-50/50 px-2 py-0.5'
                          : undefined
                      }
                    >
                      <span className="font-mono text-slate-400">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>{' '}
                      Redistribuir {tr.peopleCount}{' '}
                      {tr.peopleCount === 1 ? 'persona' : 'personas'} de{' '}
                      <strong className="font-mono">{tr.fromCode}</strong> a{' '}
                      <strong className="font-mono">{tr.toCode}</strong>
                    </li>
                  ))}
                  {preEval.netMissingPeople > 0 && (
                    <li className="font-medium text-rose-700">
                      Falta asignar +{preEval.netMissingPeople}{' '}
                      {preEval.netMissingPeople === 1
                        ? 'persona adicional'
                        : 'personas adicionales'}{' '}
                      para cumplir {formatDurationVerbose(preEval.targetTimeSec)}
                      .
                    </li>
                  )}
                </ol>
              )}
            </div>
          )}
        </div>
      </section>
    );

    return (
      <div className="space-y-4">
        {/* Sheet 1: Header + 6 KPIs + Charts (+ Changes when everything fits on 1 page) */}
        <article
          ref={sheet1Ref}
          id="printable-report-sheet"
          className="mx-auto max-w-[1340px] space-y-3.5 rounded-xl border border-slate-300 bg-white p-5 shadow-sm print:space-y-2 print:p-0"
        >
          <div ref={page1CoreRef} className="space-y-3.5 print:space-y-2">
            <div ref={topHeaderAndKpisRef} className="space-y-3.5 print:space-y-2">
              {renderSheetHeader(1, totalReportPages)}

          {/* Metrics Grid (6 Selected KPIs) */}
          <section aria-label="Resumen completo de métricas">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-3 lg:grid-cols-6 print:grid-cols-6">
              <div className="bg-white px-3 py-2.5 print:py-1.5">
                <div className="text-xs font-medium text-slate-500 print:text-[10.5px]">
                  Cuello de Botella
                </div>
                <div
                  className={`font-mono text-base font-semibold tabular-nums print:text-sm ${
                    analytics.stationsOverTakt > 0
                      ? 'text-rose-700'
                      : 'text-slate-900'
                  }`}
                >
                  {analytics.effectiveSystemCycleSec.toFixed(1)} s
                </div>
                <div className="truncate font-mono text-[11px] text-slate-500 print:text-[10px]">
                  {analytics.stationsOverTakt > 0
                    ? `${analytics.bottleneckCode} (${analytics.stationsOverTakt} > Takt)`
                    : 'Sin cuello (≤ Takt)'}
                </div>
              </div>

              <div className="bg-white px-3 py-2.5 print:py-1.5">
                <div className="text-xs font-medium text-slate-500 print:text-[10.5px]">
                  Cumplimiento Takt ({settings.taktTimeSec}s)
                </div>
                <div
                  className={`font-mono text-base font-semibold tabular-nums print:text-sm ${
                    analytics.meetsTakt ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {analytics.meetsTakt ? 'Cumple Takt' : 'Sobrepasa Takt'}
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums print:text-[10px]">
                  Margen: {analytics.taktMarginSec >= 0 ? '+' : ''}
                  {analytics.taktMarginSec.toFixed(1)} s
                </div>
              </div>

              <div className="bg-white px-3 py-2.5 print:py-1.5">
                <div className="text-xs font-medium text-slate-500 print:text-[10.5px]">
                  Cadencia de Línea
                </div>
                <div className="font-mono text-base font-semibold text-slate-900 tabular-nums print:text-sm">
                  {liveThroughputPerHour.toFixed(1)} u/h
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums print:text-[10px]">
                  Meta: {analytics.taktThroughputPerHour.toFixed(1)} u/h
                </div>
              </div>

              <div className="bg-white px-3 py-2.5 print:py-1.5">
                <div className="text-xs font-medium text-slate-500 print:text-[10.5px]">
                  Eficiencia Post-Opt.
                </div>
                <div
                  className={`font-mono text-base font-semibold tabular-nums print:text-sm ${
                    beforeOptimizerAnalytics && postOptDelta > 0
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                  }`}
                >
                  {postOptEff.toFixed(1)}%
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums print:text-[10px]">
                  {beforeOptimizerAnalytics ? 'Aplicada' : 'Proyectada'} (
                  {postOptDelta >= 0 ? '+' : ''}
                  {postOptDelta.toFixed(1)}%)
                </div>
              </div>

              <div className="bg-white px-3 py-2.5 print:py-1.5">
                <div className="text-xs font-medium text-slate-500 print:text-[10.5px]">
                  Pre-Ensamble · Est.
                </div>
                <div
                  className={`font-mono text-base font-semibold tabular-nums print:text-sm ${
                    preEval.allStationsMeetTarget
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {formatDurationVerbose(preEval.estimatedMakespanSec)}
                </div>
                <div className="font-mono text-[11px] text-slate-500 print:text-[10px]">
                  {preEval.allStationsMeetTarget
                    ? 'Cumple tiempo meta'
                    : 'Excede meta'}
                </div>
              </div>

              <div className="bg-white px-3 py-2.5 print:py-1.5">
                <div className="text-xs font-medium text-slate-500 print:text-[10.5px]">
                  Tiempo Total Trabajo
                </div>
                <div className="font-mono text-base font-semibold text-slate-900 tabular-nums print:text-sm">
                  {analytics.totalWorkContentSec.toFixed(1)} s
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums print:text-[10px]">
                  {(analytics.totalWorkContentSec / 60).toFixed(2)} min
                </div>
              </div>
            </div>
          </section>
            </div>

          {/* Both Visual Charts Side by Side */}
          <section
            aria-label="Gráficas de Línea y Pre-Ensamble"
            className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2 print:grid-cols-2 print:gap-2"
          >
            <div
              ref={leftChartsColRef}
              className="flex h-full flex-col justify-between gap-2.5 print:gap-1.5"
            >
              <ReportYamazumiSvg
                analytics={topChartAnalytics}
                settings={settings}
                maxY={sharedMaxY}
                svgHeight={yamazumiSvgHeight}
                label={
                  beforeOptimizerAnalytics
                    ? 'Gráfico Original (Antes de Optimizar)'
                    : 'Gráfico Actual de Línea Principal'
                }
              />
              <ReportYamazumiSvg
                analytics={bottomChartAnalytics}
                settings={settings}
                maxY={sharedMaxY}
                svgHeight={yamazumiSvgHeight}
                label={bottomChartLabel}
              />
            </div>

            <div className="flex h-full flex-col justify-between">
              <div ref={preChartWrapRef}>
                <ReportPreAssemblySvg
                  stations={preEval.stations}
                  targetTimeSec={preEval.targetTimeSec}
                  targetUnits={preEval.targetUnits}
                />
              </div>

              {/* Compact Pre-Assembly Station Staffing Table */}
              <div
                ref={preTableRef}
                className="mt-2.5 rounded border border-slate-200 bg-white p-2.5 print:mt-1.5 print:p-1.5"
              >
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-800 print:text-[11px]">
                  <span>Detalle de Estaciones de Pre-Ensamble</span>
                  <span className="font-mono font-normal text-slate-500 tabular-nums">
                    {preEval.stations.length} estaciones
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] leading-snug print:text-[10px]">
                  {preEval.stations.map((st) => (
                    <div
                      key={st.stationId}
                      className="flex items-center justify-between gap-1 border-b border-slate-100 py-0.5"
                    >
                      <span className="truncate text-slate-700">
                        <span className="font-mono font-semibold text-slate-900">
                          {st.code}
                        </span>
                        {st.isSymmetric && (
                          <span className="ml-1 font-mono text-[10px] font-semibold text-sky-700">
                            ×2
                          </span>
                        )}{' '}
                        {st.name}
                      </span>
                      <span
                        className={`shrink-0 font-mono tabular-nums ${
                          st.status === 'shortage'
                            ? 'font-semibold text-rose-700'
                            : st.status === 'surplus'
                              ? 'text-sky-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {st.assignedPeople}/{st.requiredPeople}p ·{' '}
                        {Math.round(st.estimatedTotalSec / 60)}m
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
          </div>

          {!splitToTwoPages && changesSummarySection}
        </article>

        {/* Sheet 2: Automatically rendered with full Sheet 1 parameters when Changes overflow Sheet 1 */}
        {splitToTwoPages && (
          <article
            ref={sheet2Ref}
            id="printable-report-sheet-2"
            className="mx-auto max-w-[1340px] space-y-3.5 rounded-xl border border-slate-300 bg-white p-5 shadow-sm print:space-y-2 print:p-0"
          >
            {renderSheetHeader(2, totalReportPages)}
            {changesSummarySection}
          </article>
        )}

        {/* Sheet 3: Visual Explanation of Optimizer Results & Station Cards */}
        <article
          ref={sheet3Ref}
          id="printable-report-sheet-3"
          className="mx-auto max-w-[1340px] space-y-3.5 rounded-xl border border-slate-300 bg-white p-5 shadow-sm print:space-y-2 print:p-0"
        >
          {renderSheetHeader(totalReportPages, totalReportPages)}
          <ReportOptimizerCardsPage
            plan={optimizerComparisonPlan}
            beforeStations={beforeStations}
            isApplied={Boolean(appliedOptimizerPlan)}
            taktTimeSec={settings.taktTimeSec}
          />
        </article>

        {/* Print Options Screen / Modal */}
        {showPrintOptions && (
          <div
            className="print-hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="print-options-title"
          >
            <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <Printer className="h-4 w-4 text-sky-700" />
                  <h2
                    id="print-options-title"
                    className="text-sm font-semibold text-slate-900"
                  >
                    Opciones de Impresión ({totalReportPages} Hojas)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrintOptions(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  aria-label="Cerrar opciones de impresión"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[1fr_300px]">
                {/* Left: Live 1 or 2-Page Sheet Preview */}
                <div className="flex flex-col items-center justify-start gap-4 overflow-y-auto bg-slate-100 p-5">
                  {isGeneratingPreview ? (
                    <div
                      className={`flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white shadow-sm ${
                        printOrientation === 'landscape'
                          ? 'max-w-[640px] aspect-[297/210]'
                          : 'max-w-[380px] aspect-[210/297]'
                      }`}
                    >
                      <span className="text-xs text-slate-500">
                        Generando vista previa de impresión...
                      </span>
                    </div>
                  ) : previewPages.length > 0 ? (
                    previewPages.map((pageUrl, pageIndex) => (
                      <div
                        key={`preview-page-${pageIndex}`}
                        className="flex w-full flex-col items-center gap-1.5"
                      >
                        {previewPages.length > 1 && (
                          <span className="font-mono text-[11px] font-semibold text-slate-600">
                            Hoja {pageIndex + 1} de {previewPages.length}
                          </span>
                        )}
                        <div
                          className={`flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white shadow-sm ${
                            printOrientation === 'landscape'
                              ? 'max-w-[640px] aspect-[297/210]'
                              : 'max-w-[380px] aspect-[210/297]'
                          }`}
                          style={{
                            padding: printMarginMm === 6 ? '10px' : '18px',
                          }}
                        >
                          <img
                            src={pageUrl}
                            alt={`Vista previa de impresión - Hoja ${pageIndex + 1}`}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <div
                      className={`flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white shadow-sm ${
                        printOrientation === 'landscape'
                          ? 'max-w-[640px] aspect-[297/210]'
                          : 'max-w-[380px] aspect-[210/297]'
                      }`}
                    >
                      <span className="text-xs text-slate-500">
                        Vista previa lista para exportar.
                      </span>
                    </div>
                  )}
                  <p className="font-mono text-[11px] text-slate-500">
                    {printPaperFormat === 'a4'
                      ? 'A4 (297 × 210 mm)'
                      : 'Carta (216 × 279 mm)'}{' '}
                    ·{' '}
                    {printOrientation === 'landscape'
                      ? 'Horizontal'
                      : 'Vertical'}{' '}
                    · Márgenes {printMarginMm} mm · {totalReportPages} hojas
                  </p>
                </div>

                {/* Right: Print Configuration Controls */}
                <div className="flex flex-col justify-between border-t border-slate-200 bg-white p-5 md:border-t-0 md:border-l">
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Orientación
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPrintOrientation('landscape')}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            printOrientation === 'landscape'
                              ? 'border-sky-600 bg-sky-50 text-sky-900'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Horizontal
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintOrientation('portrait')}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            printOrientation === 'portrait'
                              ? 'border-sky-600 bg-sky-50 text-sky-900'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Vertical
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="print-paper-size"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        Tamaño de papel
                      </label>
                      <select
                        id="print-paper-size"
                        value={printPaperFormat}
                        onChange={(e) =>
                          setPrintPaperFormat(e.target.value as 'a4' | 'letter')
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
                      >
                        <option value="a4">A4 (297 × 210 mm)</option>
                        <option value="letter">Carta / Letter (216 × 279 mm)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Márgenes
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPrintMarginMm(6)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            printMarginMm === 6
                              ? 'border-sky-600 bg-sky-50 text-sky-900'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Estrechos (6 mm)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintMarginMm(10)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            printMarginMm === 10
                              ? 'border-sky-600 bg-sky-50 text-sky-900'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Normales (10 mm)
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                      {splitToTwoPages ? (
                        <>
                          La <strong className="text-slate-800">Hoja 2</strong>{' '}
                          conserva el detalle completo del Optimizador y
                          Pre-Ensamble, y la{' '}
                          <strong className="text-slate-800">Hoja 3</strong>{' '}
                          presenta los cambios del Optimizador explicados
                          visualmente por estación.
                        </>
                      ) : (
                        <>
                          La <strong className="text-slate-800">Hoja 1</strong>{' '}
                          incluye los indicadores, gráficas y resumen, y la{' '}
                          <strong className="text-slate-800">Hoja 2</strong>{' '}
                          presenta los cambios del Optimizador explicados
                          visualmente por estación.
                        </>
                      )}
                    </div>

                    {printError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                      >
                        {printError}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 space-y-2 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      disabled={isSavingPdf}
                      onClick={() => void handleSaveConfiguredPdf()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      {isSavingPdf
                        ? 'Generando PDF...'
                        : `Guardar como PDF (${totalReportPages} Hojas)`}
                    </button>
                    <button
                      type="button"
                      onClick={handleRetryNativePrint}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <Printer className="h-4 w-4" />
                      Abrir Impresión del Sistema
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPrintOptions(false)}
                      className="w-full rounded-lg px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

ReportWorkspace.displayName = 'ReportWorkspace';
