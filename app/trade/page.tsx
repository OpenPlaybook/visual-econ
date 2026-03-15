"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { ChartFrame } from "../../components/chart-frame";
import {
  CHART,
  clamp,
  getChartScales,
  linePointsToPath,
  round,
  type Point,
} from "../../components/chart-utils";
import {
  accentCurveClass,
  chartLabelClass,
  chartSmallLabelClass,
  chartSvgClass,
  curveClass,
  dashedClass,
  gridLineClass,
  inputClass,
  labelStackClass,
  markerStrokeClass,
  metricLabelClass,
  pointMarkerClass,
  primaryButtonClass,
  rangeClass,
  surfaceClass,
} from "../../components/ui-classes";

type LessonStep = "advantage" | "terms" | "gains";
type DataType = "output" | "input";
type MetricKey =
  | "advantage-a-cost"
  | "advantage-b-cost"
  | "advantage-absolute"
  | "advantage-comparative"
  | "terms-rate"
  | "terms-exporter"
  | "terms-importer"
  | "gains-a-consumption"
  | "gains-b-consumption"
  | "gains-a-net"
  | "gains-b-net";

type Country = {
  id: "A" | "B";
  name: string;
  outputMaxX: number;
  outputMaxY: number;
  inputPerX: number;
  inputPerY: number;
  accentLine: string;
  accentFill: string;
};

const countries: Country[] = [
  {
    id: "A",
    name: "A国",
    outputMaxX: 120,
    outputMaxY: 120,
    inputPerX: 2,
    inputPerY: 2,
    accentLine: "stroke-[var(--accent)]",
    accentFill: "fill-[rgba(191,91,44,0.16)]",
  },
  {
    id: "B",
    name: "B国",
    outputMaxX: 60,
    outputMaxY: 90,
    inputPerX: 3,
    inputPerY: 2,
    accentLine: "stroke-[var(--accent-2)]",
    accentFill: "fill-[rgba(76,183,171,0.18)]",
  },
];

const lessonSteps: Array<{
  id: LessonStep;
  title: string;
  summary: string;
  description: string;
}> = [
  {
    id: "advantage",
    title: "步骤一：发现比较优势",
    summary: "先比较生产能力和机会成本，决定谁更该生产哪种商品。",
    description:
      "绝对优势看谁能生产更多，比较优势看谁放弃得更少。即使一国在两种商品上都更高效，只要机会成本不同，贸易和专业化就仍然有意义。",
  },
  {
    id: "terms",
    title: "步骤二：寻找贸易条件",
    summary: "把交换比例放到两国国内机会成本之间，才能让双方都愿意交易。",
    description:
      "贸易条件是一个区间而不是单一点。只要国际交换比例落在两国国内成本之间，出口国会觉得比自己国内生产更划算，进口国也会觉得比自己国内制造更省。",
  },
  {
    id: "gains",
    title: "步骤三：贸易的福利",
    summary: "看贸易后消费点如何跑到原本国内 PPC 之外。",
    description:
      "当 A 国专门生产 X、B 国专门生产 Y，再按互利的贸易条件交换时，两国都可以在原先自给自足做不到的位置上消费。这就是 Gains from Trade。",
  },
];

const baseline = {
  step: "advantage" as LessonStep,
  dataType: "output" as DataType,
  autarkyShare: 50,
  termsOfTrade: 1,
  tradeVolume: 0,
};

const PPC_MAX = 140;

function opportunityCostOfX(country: Country, dataType: DataType): number {
  return dataType === "output"
    ? country.outputMaxY / country.outputMaxX
    : country.inputPerX / country.inputPerY;
}

function ppcLine(country: Country, xScale: (value: number) => number, yScale: (value: number) => number): Point[] {
  return [
    { x: xScale(0), y: yScale(country.outputMaxY) },
    { x: xScale(country.outputMaxX), y: yScale(0) },
  ];
}

function autarkyPoint(country: Country, share: number) {
  const ratio = share / 100;
  return {
    x: country.outputMaxX * ratio,
    y: country.outputMaxY * (1 - ratio),
  };
}

function statusPill(kind: "neutral" | "good" | "warn", text: string) {
  const className =
    kind === "good"
      ? "bg-emerald-100 text-emerald-700"
      : kind === "warn"
        ? "bg-amber-100 text-amber-700"
        : "bg-[rgba(31,42,55,0.08)] text-[var(--ink)]";

  return (
    <span className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      {text}
    </span>
  );
}

function MetricCard({
  metricKey,
  hoveredMetric,
  setHoveredMetric,
  label,
  value,
  accentClassName,
  children,
}: {
  metricKey: MetricKey;
  hoveredMetric: MetricKey | null;
  setHoveredMetric: (value: MetricKey | null) => void;
  label: string;
  value: string;
  accentClassName?: string;
  children?: ReactNode;
}) {
  const active = hoveredMetric === metricKey;

  return (
    <div
      className={`rounded-2xl border bg-white/70 p-4 transition ${
        active
          ? "border-[var(--accent)] shadow-[0_14px_30px_rgba(191,91,44,0.16)]"
          : "border-[var(--line)]"
      }`}
      onMouseEnter={() => setHoveredMetric(metricKey)}
      onMouseLeave={() => setHoveredMetric(null)}
    >
      <span className={metricLabelClass}>{label}</span>
      <strong className={`text-xl ${accentClassName ?? ""}`}>{value}</strong>
      {children}
    </div>
  );
}

function CountryPpcChart({
  title,
  country,
  point,
  hovered,
  costHighlight,
  extraPoint,
  cpcLine,
  gainArrows,
}: {
  title: string;
  country: Country;
  point?: { x: number; y: number; label: string; glow?: boolean };
  hovered?: boolean;
  costHighlight?: boolean;
  extraPoint?: { x: number; y: number; label: string; glow?: boolean };
  cpcLine?: Array<{ x: number; y: number }>;
  gainArrows?: {
    autarky: { x: number; y: number };
    consumption: { x: number; y: number };
  };
}) {
  const { xScale, yScale } = getChartScales({ xMax: PPC_MAX, yMax: PPC_MAX });
  const frontier = ppcLine(country, xScale, yScale);
  const basePoint = point
    ? { x: xScale(point.x), y: yScale(point.y), label: point.label, glow: point.glow }
    : null;
  const secondPoint = extraPoint
    ? { x: xScale(extraPoint.x), y: yScale(extraPoint.y), label: extraPoint.label, glow: extraPoint.glow }
    : null;
  const costY = country.outputMaxY - opportunityCostOfX(country, "output");

  return (
    <div className="rounded-[22px] border border-[var(--line)] bg-white/65 p-3">
      <div className="mb-2 text-sm font-semibold">{title}</div>
      <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} className={chartSvgClass} aria-label={`${country.name} PPC chart`}>
        <ChartFrame
          xMax={PPC_MAX}
          yMax={PPC_MAX}
          xLabel="商品 X 数量 (Good X)"
          yLabel="商品 Y 数量 (Good Y)"
        />

        <path
          d={linePointsToPath(frontier)}
          className={`${curveClass} ${country.accentLine} ${hovered ? "[stroke-width:5]" : ""}`}
        />
        <text
          x={xScale(country.outputMaxX * 0.6)}
          y={yScale(country.outputMaxY * 0.38)}
          className={chartLabelClass}
        >
          {country.name} PPC
        </text>

        {costHighlight ? (
          <>
            <line
              x1={xScale(0)}
              y1={yScale(country.outputMaxY)}
              x2={xScale(1)}
              y2={yScale(country.outputMaxY)}
              className="[stroke:#2f8f68] [stroke-width:4]"
            />
            <line
              x1={xScale(1)}
              y1={yScale(country.outputMaxY)}
              x2={xScale(1)}
              y2={yScale(costY)}
              className="[stroke:#c64861] [stroke-width:4]"
            />
            <text x={xScale(8)} y={yScale(country.outputMaxY - 2)} className="fill-[#2f8f68] text-[12px] font-semibold">
              1X
            </text>
            <text x={xScale(2.2)} y={yScale((country.outputMaxY + costY) / 2)} className="fill-[#c64861] text-[12px] font-semibold">
              OC
            </text>
          </>
        ) : null}

        {cpcLine ? (
          <path
            d={linePointsToPath(
              cpcLine.map((item) => ({ x: xScale(item.x), y: yScale(item.y) })),
            )}
            className={`${curveClass} ${dashedClass} [stroke:rgba(31,42,55,0.5)]`}
          />
        ) : null}

        {basePoint ? (
          <>
            <circle
              cx={basePoint.x}
              cy={basePoint.y}
              r={basePoint.glow ? "10" : "8"}
              className={`${markerStrokeClass} ${pointMarkerClass}`}
            />
            <text x={basePoint.x + 8} y={basePoint.y - 10} className={chartSmallLabelClass}>
              {basePoint.label}
            </text>
          </>
        ) : null}

        {secondPoint ? (
          <>
            <circle
              cx={secondPoint.x}
              cy={secondPoint.y}
              r={secondPoint.glow ? "10" : "7"}
              className={`${markerStrokeClass} fill-[rgba(76,183,171,0.86)]`}
            />
            <text x={secondPoint.x + 8} y={secondPoint.y - 10} className={chartSmallLabelClass}>
              {secondPoint.label}
            </text>
          </>
        ) : null}

        {gainArrows ? (
          <>
            <line
              x1={xScale(gainArrows.autarky.x)}
              y1={yScale(gainArrows.autarky.y)}
              x2={xScale(gainArrows.consumption.x)}
              y2={yScale(gainArrows.autarky.y)}
              className="[stroke:#2f8f68] [stroke-width:4]"
            />
            <line
              x1={xScale(gainArrows.consumption.x)}
              y1={yScale(gainArrows.autarky.y)}
              x2={xScale(gainArrows.consumption.x)}
              y2={yScale(gainArrows.consumption.y)}
              className="[stroke:#2f8f68] [stroke-width:4]"
            />
          </>
        ) : null}
      </svg>
    </div>
  );
}

export default function TradePage() {
  const [step, setStep] = useState<LessonStep>(baseline.step);
  const [dataType, setDataType] = useState<DataType>(baseline.dataType);
  const [autarkyShare, setAutarkyShare] = useState<number>(baseline.autarkyShare);
  const [termsOfTrade, setTermsOfTrade] = useState<number>(baseline.termsOfTrade);
  const [tradeVolume, setTradeVolume] = useState<number>(baseline.tradeVolume);
  const [hoveredMetric, setHoveredMetric] = useState<MetricKey | null>(null);

  const activeStep = lessonSteps.find((item) => item.id === step) ?? lessonSteps[0];
  const countryA = countries[0];
  const countryB = countries[1];

  const aCostX = opportunityCostOfX(countryA, dataType);
  const bCostX = opportunityCostOfX(countryB, dataType);
  const lowerBound = Math.min(aCostX, bCostX);
  const upperBound = Math.max(aCostX, bCostX);
  const mutuallyBeneficial = termsOfTrade > lowerBound && termsOfTrade < upperBound;
  const exporterGain = round(termsOfTrade - aCostX, 2);
  const importerSaving = round(bCostX - termsOfTrade, 2);

  const autarkyA = autarkyPoint(countryA, autarkyShare);
  const autarkyB = autarkyPoint(countryB, autarkyShare);

  const maxTradeVolume = Math.max(0, Math.min(countryA.outputMaxX, countryB.outputMaxY / Math.max(termsOfTrade, 0.01)));
  const safeTradeVolume = clamp(tradeVolume, 0, round(maxTradeVolume, 1));
  const aConsumption = {
    x: countryA.outputMaxX - safeTradeVolume,
    y: termsOfTrade * safeTradeVolume,
  };
  const bConsumption = {
    x: safeTradeVolume,
    y: countryB.outputMaxY - termsOfTrade * safeTradeVolume,
  };

  const aNetGain = {
    x: round(aConsumption.x - autarkyA.x, 1),
    y: round(aConsumption.y - autarkyA.y, 1),
  };
  const bNetGain = {
    x: round(bConsumption.x - autarkyB.x, 1),
    y: round(bConsumption.y - autarkyB.y, 1),
  };

  const rangeMin = Math.max(0, lowerBound - 0.6);
  const rangeMax = upperBound + 0.6;
  const rangeScales = getChartScales({ xMax: round(rangeMax - rangeMin, 2), yMax: 1 });
  const normalizeRange = (value: number) => value - rangeMin;
  const indicatorX = rangeScales.xScale(normalizeRange(termsOfTrade));
  const aBoundX = rangeScales.xScale(normalizeRange(lowerBound));
  const bBoundX = rangeScales.xScale(normalizeRange(upperBound));

  const metrics =
    step === "advantage" ? (
      <>
        <MetricCard
          metricKey="advantage-a-cost"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="A国机会成本 Cost of 1X"
          value={`${round(aCostX, 2)} Y`}
        />
        <MetricCard
          metricKey="advantage-b-cost"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="B国机会成本 Cost of 1X"
          value={`${round(bCostX, 2)} Y`}
        />
        <MetricCard
          metricKey="advantage-absolute"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="绝对优势方"
          value={
            dataType === "output"
              ? "A国（两种商品都能生产更多）"
              : "A国（两种商品都耗费更少资源）"
          }
        />
        <MetricCard
          metricKey="advantage-comparative"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="商品 X 的比较优势方"
          value={aCostX < bCostX ? "A国" : "B国"}
          accentClassName="text-emerald-700"
        />
      </>
    ) : step === "terms" ? (
      <>
        <MetricCard
          metricKey="terms-rate"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="设定的贸易条件"
          value={`1X = ${round(termsOfTrade, 2)}Y`}
        >
          <div className="mt-2">
            {statusPill(
              mutuallyBeneficial ? "good" : "warn",
              mutuallyBeneficial ? "双方互利" : "超出互利区间",
            )}
          </div>
        </MetricCard>
        <MetricCard
          metricKey="terms-exporter"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="出口国每单位净获利"
          value={`${exporterGain >= 0 ? "+" : ""}${exporterGain.toFixed(2)}Y`}
          accentClassName={exporterGain >= 0 ? "text-emerald-700" : "text-rose-700"}
        />
        <MetricCard
          metricKey="terms-importer"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="进口国每单位净节省"
          value={`${importerSaving >= 0 ? "+" : ""}${importerSaving.toFixed(2)}Y`}
          accentClassName={importerSaving >= 0 ? "text-emerald-700" : "text-rose-700"}
        />
      </>
    ) : (
      <>
        <MetricCard
          metricKey="gains-a-consumption"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="A国贸易后消费组合"
          value={`(${round(aConsumption.x, 1)}, ${round(aConsumption.y, 1)})`}
        />
        <MetricCard
          metricKey="gains-b-consumption"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="B国贸易后消费组合"
          value={`(${round(bConsumption.x, 1)}, ${round(bConsumption.y, 1)})`}
        />
        <MetricCard
          metricKey="gains-a-net"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="A国净福利增加 Gains"
          value={`(+${round(aNetGain.x, 1)}, ${aNetGain.y >= 0 ? "+" : ""}${round(aNetGain.y, 1)})`}
          accentClassName={aNetGain.x >= 0 && aNetGain.y >= 0 ? "text-emerald-700" : "text-amber-700"}
        />
        <MetricCard
          metricKey="gains-b-net"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="B国净福利增加 Gains"
          value={`(+${round(bNetGain.x, 1)}, ${bNetGain.y >= 0 ? "+" : ""}${round(bNetGain.y, 1)})`}
          accentClassName={bNetGain.x >= 0 && bNetGain.y >= 0 ? "text-emerald-700" : "text-amber-700"}
        />
      </>
    );

  return (
    <div className="mx-auto w-[min(1240px,calc(100vw-20px))] px-0 py-3 sm:w-[min(1240px,calc(100vw-32px))] sm:py-6">
      <header
        className={`${surfaceClass} mb-5 flex flex-col gap-5 rounded-[28px] px-5 py-5 sm:px-8 sm:py-7 lg:flex-row lg:items-start`}
      >
        <Link
          href="/"
          className="inline-flex h-fit items-center rounded-full bg-[rgba(31,42,55,0.06)] px-4 py-3 text-sm font-semibold text-inherit no-underline transition hover:bg-[rgba(31,42,55,0.1)]"
        >
          ← 返回主页
        </Link>
        <div className="min-w-0">
          <div className="mb-2 text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
            Unit 1.4
          </div>
          <h1 className="mb-3 text-4xl leading-none tracking-[0.01em] [font-family:'Iowan_Old_Style','Palatino_Linotype','Book_Antiqua',Georgia,serif] sm:text-5xl">
            比较优势与国际贸易
          </h1>
          <p className="max-w-4xl text-base leading-7 text-[var(--muted)]">
            先比较机会成本，再谈互利的贸易条件，最后让两国的消费点真正冲出各自原有的生产可能性边界。
          </p>
        </div>
      </header>

      <section className={`${surfaceClass} mb-5 rounded-[24px] px-5 py-5 sm:px-6`}>
        <div className="grid gap-3 lg:grid-cols-3">
          {lessonSteps.map((item) => {
            const active = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setHoveredMetric(null);
                  setStep(item.id);
                }}
                className={`rounded-[22px] border px-4 py-4 text-left transition ${
                  active
                    ? "border-[var(--accent)] bg-[rgba(191,91,44,0.12)]"
                    : "border-[var(--line)] bg-white/65 hover:bg-white/80"
                }`}
              >
                <div className="font-semibold">{item.title}</div>
                <div className="mt-2 text-sm leading-6 text-[var(--muted)]">{item.summary}</div>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-base leading-7 text-[var(--muted)]">{activeStep.description}</p>
      </section>

      <main className="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className={`${surfaceClass} rounded-[24px] p-6`}>
          {step === "advantage" ? (
            <>
              <label className={labelStackClass}>
                <span className="font-bold">题目数据类型</span>
                <select
                  value={dataType}
                  onChange={(event) => setDataType(event.target.value as DataType)}
                  className={inputClass}
                >
                  <option value="output">产出型 Output</option>
                  <option value="input">投入型 Input</option>
                </select>
              </label>

              <label className={labelStackClass}>
                <span className="font-bold">自给自足生产点</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={autarkyShare}
                  onChange={(event) => setAutarkyShare(Number(event.target.value))}
                  className={rangeClass}
                />
                <strong className="text-[var(--accent)]">{autarkyShare}%</strong>
              </label>

              <div className="rounded-2xl border border-[var(--line)] bg-white/60 p-4 text-sm leading-6 text-[var(--muted)]">
                <div className="font-semibold text-[var(--ink)]">当前题型数据</div>
                {dataType === "output" ? (
                  <div className="mt-2">
                    <div>A国：最多可产 120X 或 120Y</div>
                    <div>B国：最多可产 60X 或 90Y</div>
                  </div>
                ) : (
                  <div className="mt-2">
                    <div>A国：1X 需 2 小时，1Y 需 2 小时</div>
                    <div>B国：1X 需 3 小时，1Y 需 2 小时</div>
                  </div>
                )}
              </div>
            </>
          ) : step === "terms" ? (
            <label className={labelStackClass}>
              <span className="font-bold">设定贸易条件 Terms of Trade</span>
              <input
                type="range"
                min={rangeMin}
                max={rangeMax}
                step="0.01"
                value={termsOfTrade}
                onChange={(event) => setTermsOfTrade(Number(event.target.value))}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{round(termsOfTrade, 2)} Y / 1X</strong>
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                互利区间是 `({round(lowerBound, 2)}, {round(upperBound, 2)})`。滑块超出区间时，至少有一方会觉得不如国内自己生产。
              </p>
            </label>
          ) : (
            <label className={labelStackClass}>
              <span className="font-bold">贸易交换量 Trade Volume</span>
              <input
                type="range"
                min="0"
                max={round(maxTradeVolume, 1)}
                step="0.1"
                value={safeTradeVolume}
                onChange={(event) => setTradeVolume(Number(event.target.value))}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{round(safeTradeVolume, 1)} 单位 X</strong>
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                A 国出口 X，B 国按当前贸易条件拿出 Y 来交换。消费点会沿着贸易后的消费可能性线向 PPC 界外移动。
              </p>
            </label>
          )}

          <button
            type="button"
            onClick={() => {
              setHoveredMetric(null);
              if (step === "advantage") {
                setDataType(baseline.dataType);
                setAutarkyShare(baseline.autarkyShare);
              } else if (step === "terms") {
                setTermsOfTrade(baseline.termsOfTrade);
              } else {
                setTradeVolume(baseline.tradeVolume);
              }
            }}
            className={primaryButtonClass}
          >
            重置
          </button>
        </aside>

        <section className={`${surfaceClass} min-w-0 rounded-[24px] p-4 sm:p-5`}>
          <div className="mb-4">
            <h2 className="text-2xl [font-family:'Iowan_Old_Style','Palatino_Linotype','Book_Antiqua',Georgia,serif]">
              {step === "advantage"
                ? "生产可能性边界 (A国 vs B国)"
                : step === "terms"
                  ? "寻找互利的交换比率"
                  : "贸易的红利 (Gains from Trade)"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              {step === "advantage"
                ? "比较两国的 PPC 斜率。斜率差异代表机会成本不同，也正是比较优势的来源。"
                : step === "terms"
                  ? "拖动指示器，观察贸易条件是否落在两国国内机会成本区间之内。"
                  : "回到双国 PPC 图，看贸易后消费点如何突破原来自给自足时的国内边界。"}
            </p>
          </div>

          {step === "terms" ? (
            <svg
              viewBox={`0 0 ${CHART.width} ${CHART.height}`}
              className={chartSvgClass}
              aria-label="Terms of trade range chart"
            >
              <line
                x1={CHART.margin.left}
                y1={CHART.height / 2}
                x2={CHART.width - CHART.margin.right}
                y2={CHART.height / 2}
                className="[stroke:rgba(31,42,55,0.4)] [stroke-width:4]"
              />
              <line
                x1={aBoundX}
                y1={CHART.height / 2 - 18}
                x2={aBoundX}
                y2={CHART.height / 2 + 18}
                className="[stroke:var(--accent)] [stroke-width:4]"
              />
              <line
                x1={bBoundX}
                y1={CHART.height / 2 - 18}
                x2={bBoundX}
                y2={CHART.height / 2 + 18}
                className="[stroke:var(--accent-2)] [stroke-width:4]"
              />
              <line
                x1={aBoundX}
                y1={CHART.height / 2}
                x2={bBoundX}
                y2={CHART.height / 2}
                className="[stroke:rgba(76,183,171,0.34)] [stroke-width:10]"
              />
              <circle
                cx={indicatorX}
                cy={CHART.height / 2}
                r="12"
                className={`${markerStrokeClass} ${mutuallyBeneficial ? "fill-[var(--accent-2)]" : "fill-[var(--accent)]"}`}
              />

              <text x={aBoundX} y={CHART.height / 2 - 28} textAnchor="middle" className={chartSmallLabelClass}>
                A 国内成本
              </text>
              <text x={bBoundX} y={CHART.height / 2 - 28} textAnchor="middle" className={chartSmallLabelClass}>
                B 国内成本
              </text>
              <text x={indicatorX} y={CHART.height / 2 + 34} textAnchor="middle" className={chartLabelClass}>
                1X = {round(termsOfTrade, 2)}Y
              </text>
              <text x={aBoundX} y={CHART.height / 2 + 58} textAnchor="middle" className={chartSmallLabelClass}>
                {round(lowerBound, 2)}
              </text>
              <text x={bBoundX} y={CHART.height / 2 + 58} textAnchor="middle" className={chartSmallLabelClass}>
                {round(upperBound, 2)}
              </text>

              {hoveredMetric === "terms-exporter" ? (
                <line
                  x1={Math.min(aBoundX, indicatorX)}
                  y1={CHART.height / 2}
                  x2={Math.max(aBoundX, indicatorX)}
                  y2={CHART.height / 2}
                  className="[stroke:#2f8f68] [stroke-width:12]"
                />
              ) : null}

              {hoveredMetric === "terms-importer" ? (
                <line
                  x1={Math.min(indicatorX, bBoundX)}
                  y1={CHART.height / 2}
                  x2={Math.max(indicatorX, bBoundX)}
                  y2={CHART.height / 2}
                  className="[stroke:#2f8f68] [stroke-width:12]"
                />
              ) : null}
            </svg>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <CountryPpcChart
                title="A国"
                country={countryA}
                point={
                  step === "advantage"
                    ? {
                        x: autarkyA.x,
                        y: autarkyA.y,
                        label: "自给自足点",
                        glow:
                          hoveredMetric === "advantage-a-cost" ||
                          hoveredMetric === "advantage-absolute" ||
                          hoveredMetric === "advantage-comparative",
                      }
                    : {
                        x: countryA.outputMaxX,
                        y: 0,
                        label: "专门化生产点",
                        glow: hoveredMetric === "gains-a-consumption" || hoveredMetric === "gains-a-net",
                      }
                }
                hovered={
                  hoveredMetric === "advantage-a-cost" ||
                  hoveredMetric === "advantage-absolute" ||
                  hoveredMetric === "advantage-comparative"
                }
                costHighlight={hoveredMetric === "advantage-a-cost"}
                extraPoint={
                  step === "gains"
                    ? {
                        x: aConsumption.x,
                        y: aConsumption.y,
                        label: "消费点",
                        glow: hoveredMetric === "gains-a-consumption" || hoveredMetric === "gains-a-net",
                      }
                    : undefined
                }
                cpcLine={
                  step === "gains"
                    ? [
                        { x: countryA.outputMaxX, y: 0 },
                        { x: 0, y: termsOfTrade * countryA.outputMaxX },
                      ]
                    : undefined
                }
                gainArrows={
                  step === "gains" && hoveredMetric === "gains-a-net"
                    ? { autarky: autarkyA, consumption: aConsumption }
                    : undefined
                }
              />

              <CountryPpcChart
                title="B国"
                country={countryB}
                point={
                  step === "advantage"
                    ? {
                        x: autarkyB.x,
                        y: autarkyB.y,
                        label: "自给自足点",
                        glow: hoveredMetric === "advantage-b-cost",
                      }
                    : {
                        x: 0,
                        y: countryB.outputMaxY,
                        label: "专门化生产点",
                        glow: hoveredMetric === "gains-b-consumption" || hoveredMetric === "gains-b-net",
                      }
                }
                hovered={hoveredMetric === "advantage-b-cost"}
                costHighlight={hoveredMetric === "advantage-b-cost"}
                extraPoint={
                  step === "gains"
                    ? {
                        x: bConsumption.x,
                        y: bConsumption.y,
                        label: "消费点",
                        glow: hoveredMetric === "gains-b-consumption" || hoveredMetric === "gains-b-net",
                      }
                    : undefined
                }
                cpcLine={
                  step === "gains"
                    ? [
                        { x: 0, y: countryB.outputMaxY },
                        { x: countryB.outputMaxY / Math.max(termsOfTrade, 0.01), y: 0 },
                      ]
                    : undefined
                }
                gainArrows={
                  step === "gains" && hoveredMetric === "gains-b-net"
                    ? { autarky: autarkyB, consumption: bConsumption }
                    : undefined
                }
              />
            </div>
          )}

          <div className="mt-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics}</div>
          </div>
        </section>
      </main>
    </div>
  );
}
