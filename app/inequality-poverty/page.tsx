"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { ChartFrame } from "../../components/chart-frame";
import {
  CHART,
  areaPointsToPath,
  clamp,
  getChartScales,
  linePointsToPath,
  round,
  type Point,
} from "../../components/chart-utils";
import {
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
  primaryButtonClass,
  rangeClass,
  surfaceClass,
} from "../../components/ui-classes";

type LessonStep = "shares" | "lorenz" | "policy";
type PolicyType = "none" | "progressive" | "proportional" | "regressive";
type MetricKey =
  | "shares-bottom"
  | "shares-top"
  | "shares-multiple"
  | "lorenz-population"
  | "lorenz-ideal"
  | "lorenz-actual"
  | "lorenz-gap"
  | "policy-type"
  | "policy-bottom"
  | "policy-top"
  | "policy-effect";

const lessonSteps: Array<{
  id: LessonStep;
  title: string;
  summary: string;
  description: string;
  chartTitle: string;
  chartSubtitle: string;
}> = [
  {
    id: "shares",
    title: "步骤一：市场结果与收入份额",
    summary: "先看自由市场里，收入是如何在五等分人群之间分配的。",
    description:
      "市场会按照个人拥有的生产要素、技能、教育和资本来分配收入。由于起点不同，初次分配往往并不平均，结果就是少数高收入群体拿走了更大的一块蛋糕，而底层群体只分到很薄的一层。",
    chartTitle: "收入五等分份额 (Income Quintiles)",
    chartSubtitle: "拖动不平等程度，观察最穷 20% 与最富 20% 的收入份额如何被不断拉开。",
  },
  {
    id: "lorenz",
    title: "步骤二：认识洛伦兹曲线",
    summary: "再把收入差距映射成标准图形，读懂不平等的几何含义。",
    description:
      "洛伦兹曲线把“累计人口占比”和“累计收入占比”连在一起。45 度对角线代表绝对平等，而真实世界里的曲线通常会向下弯。曲线离对角线越远，说明底层人群累积收入越慢，不平等越严重。",
    chartTitle: "洛伦兹曲线 (Lorenz Curve)",
    chartSubtitle: "拖动累计人口游标，对比理想平等状态下应得的收入份额，与现实中实际拥有的收入份额。",
  },
  {
    id: "policy",
    title: "步骤三：税收与再分配",
    summary: "最后加入税制与福利转移，看政府如何缩小或扩大贫富差距。",
    description:
      "政府既可以通过税收改变不同收入群体承担的负担，也可以通过转移支付把资源重新分配给低收入群体。累进税和福利补助会让洛伦兹曲线向平等线靠拢；累退税则会把曲线进一步向外推开。",
    chartTitle: "政策干预对收入分配的改变",
    chartSubtitle: "保留税前基准曲线，再叠加税后与转移支付后的新曲线，观察不平等是被缓和还是被放大。",
  },
];

const baseline = {
  step: "shares" as LessonStep,
  inequalityLevel: 50,
  populationCursor: 50,
  policyType: "progressive" as PolicyType,
  transferLevel: 0,
};

const equalShares = [20, 20, 20, 20, 20];
const extremeShares = [4, 8, 12, 22, 54];
const barColors = ["#8ab4ff", "#67c9c0", "#f3bb6b", "#f0915e", "#d45f83"];

function buildShares(inequalityLevel: number): number[] {
  const ratio = clamp(inequalityLevel, 0, 100) / 100;
  return equalShares.map((share, index) => share + (extremeShares[index] - share) * ratio);
}

function normalizeShares(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total === 0) {
    return [...equalShares];
  }
  return values.map((value) => (Math.max(0, value) / total) * 100);
}

function cumulativeShares(shares: number[]): number[] {
  const values = [0];
  let running = 0;
  for (const share of shares) {
    running += share;
    values.push(running);
  }
  return values;
}

function lorenzValueAt(cumulative: number[], populationPercent: number): number {
  const clamped = clamp(populationPercent, 0, 100);
  if (clamped === 100) {
    return 100;
  }

  const segment = Math.min(4, Math.floor(clamped / 20));
  const segmentStartX = segment * 20;
  const segmentEndX = (segment + 1) * 20;
  const segmentStartY = cumulative[segment];
  const segmentEndY = cumulative[segment + 1];
  const ratio = (clamped - segmentStartX) / (segmentEndX - segmentStartX || 1);

  return segmentStartY + (segmentEndY - segmentStartY) * ratio;
}

function buildLorenzPoints(
  cumulative: number[],
  xScale: (value: number) => number,
  yScale: (value: number) => number,
): Point[] {
  return cumulative.map((incomeShare, index) => ({
    x: xScale(index * 20),
    y: yScale(incomeShare),
  }));
}

function buildEqualityPoints(
  xScale: (value: number) => number,
  yScale: (value: number) => number,
): Point[] {
  return [0, 20, 40, 60, 80, 100].map((value) => ({
    x: xScale(value),
    y: yScale(value),
  }));
}

function buildLorenzArea(
  cumulative: number[],
  xScale: (value: number) => number,
  yScale: (value: number) => number,
): Point[] {
  const top = [0, 20, 40, 60, 80, 100].map((value) => ({
    x: xScale(value),
    y: yScale(value),
  }));
  const bottom = cumulative.map((incomeShare, index) => ({
    x: xScale(index * 20),
    y: yScale(incomeShare),
  }));

  return [...top, ...bottom.reverse()];
}

function lorenzGapArea(cumulative: number[]): number {
  let area = 0;
  for (let index = 0; index < 5; index += 1) {
    const x1 = index * 20;
    const x2 = (index + 1) * 20;
    const equality1 = x1;
    const equality2 = x2;
    const lorenz1 = cumulative[index];
    const lorenz2 = cumulative[index + 1];
    area += ((equality1 - lorenz1) + (equality2 - lorenz2)) * (x2 - x1) * 0.5;
  }
  return area;
}

function buildPostPolicyShares(
  pretaxShares: number[],
  policyType: PolicyType,
  transferLevel: number,
): number[] {
  const taxRateMap: Record<PolicyType, number[]> = {
    none: [0, 0, 0, 0, 0],
    progressive: [0.02, 0.05, 0.1, 0.16, 0.24],
    proportional: [0.1, 0.1, 0.1, 0.1, 0.1],
    regressive: [0.18, 0.14, 0.1, 0.06, 0.02],
  };

  const transferWeights = [0.44, 0.28, 0.16, 0.08, 0.04];
  const taxRates = taxRateMap[policyType];
  const afterTax = pretaxShares.map((share, index) => share * (1 - taxRates[index]));
  const taxPool = pretaxShares.reduce((sum, share, index) => sum + share * taxRates[index], 0);
  const transferPool = policyType === "none" ? 0 : taxPool * (clamp(transferLevel, 0, 100) / 100);
  const afterTransfer = afterTax.map((income, index) => income + transferPool * transferWeights[index]);

  return normalizeShares(afterTransfer);
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${round(value, 2).toFixed(2)}%`;
}

function statusPill(kind: "good" | "warn" | "loss", text: string) {
  const className =
    kind === "good"
      ? "bg-emerald-100 text-emerald-700"
      : kind === "warn"
        ? "bg-amber-100 text-amber-700"
        : "bg-rose-100 text-rose-700";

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

export default function InequalityPovertyPage() {
  const [step, setStep] = useState<LessonStep>(baseline.step);
  const [inequalityLevel, setInequalityLevel] = useState<number>(baseline.inequalityLevel);
  const [populationCursor, setPopulationCursor] = useState<number>(baseline.populationCursor);
  const [policyType, setPolicyType] = useState<PolicyType>(baseline.policyType);
  const [transferLevel, setTransferLevel] = useState<number>(baseline.transferLevel);
  const [hoveredMetric, setHoveredMetric] = useState<MetricKey | null>(null);

  const activeStep = lessonSteps.find((item) => item.id === step) ?? lessonSteps[0];

  const pretaxShares = buildShares(inequalityLevel);
  const pretaxCumulative = cumulativeShares(pretaxShares);
  const postPolicyShares = buildPostPolicyShares(pretaxShares, policyType, transferLevel);
  const postPolicyCumulative = cumulativeShares(postPolicyShares);

  const bottomShare = pretaxShares[0];
  const topShare = pretaxShares[4];
  const concentrationMultiple = topShare / bottomShare;

  const lorenzCursor = clamp(populationCursor, 0, 100);
  const idealIncomeShare = lorenzCursor;
  const actualIncomeShare = lorenzValueAt(pretaxCumulative, lorenzCursor);
  const inequalityGap = idealIncomeShare - actualIncomeShare;

  const bottomChange = postPolicyShares[0] - pretaxShares[0];
  const topChange = postPolicyShares[4] - pretaxShares[4];
  const pretaxGapArea = lorenzGapArea(pretaxCumulative);
  const postPolicyGapArea = lorenzGapArea(postPolicyCumulative);
  const policyEffect =
    Math.abs(postPolicyGapArea - pretaxGapArea) < 6
      ? "维持分配结构不变 (Neutral)"
      : postPolicyGapArea < pretaxGapArea
        ? "缩小贫富差距 (More Equal)"
        : "扩大贫富差距 (Less Equal)";

  const lorenzScales = getChartScales({ xMax: 100, yMax: 100 });
  const equalityPoints = buildEqualityPoints(lorenzScales.xScale, lorenzScales.yScale);
  const lorenzPoints = buildLorenzPoints(pretaxCumulative, lorenzScales.xScale, lorenzScales.yScale);
  const lorenzArea = buildLorenzArea(pretaxCumulative, lorenzScales.xScale, lorenzScales.yScale);
  const postPolicyPoints = buildLorenzPoints(postPolicyCumulative, lorenzScales.xScale, lorenzScales.yScale);

  const barScales = getChartScales({ xMax: 5, yMax: 60 });
  const bandWidth = barScales.plotWidth / 5;
  const barWidth = bandWidth * 0.62;

  const q1X = CHART.margin.left + (bandWidth - barWidth) / 2;
  const q5X = CHART.margin.left + bandWidth * 4 + (bandWidth - barWidth) / 2 + barWidth;
  const q1Top = barScales.yScale(bottomShare);
  const q5Top = barScales.yScale(topShare);

  const policyCurveColor =
    policyType === "progressive"
      ? "rgba(22,163,74,0.96)"
      : policyType === "proportional"
        ? "rgba(59,130,246,0.92)"
        : policyType === "regressive"
          ? "rgba(225,29,72,0.94)"
          : "rgba(117,126,140,0.94)";

  const policyStatus =
    policyEffect === "缩小贫富差距 (More Equal)"
      ? statusPill("good", "More Equal")
      : policyEffect === "扩大贫富差距 (Less Equal)"
        ? statusPill("loss", "Less Equal")
        : statusPill("warn", "Neutral");

  const metrics =
    step === "shares" ? (
      <>
        <MetricCard
          metricKey="shares-bottom"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="底层 20% 人口收入份额"
          value={`${round(bottomShare, 2).toFixed(2)}%`}
          accentClassName="text-sky-700"
        />
        <MetricCard
          metricKey="shares-top"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="顶层 20% 人口收入份额"
          value={`${round(topShare, 2).toFixed(2)}%`}
          accentClassName="text-rose-700"
        />
        <MetricCard
          metricKey="shares-multiple"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="财富集中度倍数"
          value={`${round(concentrationMultiple, 2).toFixed(2)}x`}
          accentClassName="text-amber-700"
        >
          <div className="mt-2">{statusPill(concentrationMultiple > 3 ? "loss" : "warn", "顶层 / 底层 对比")}</div>
        </MetricCard>
      </>
    ) : step === "lorenz" ? (
      <>
        <MetricCard
          metricKey="lorenz-population"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="累计人口 (游标位置)"
          value={`${round(lorenzCursor, 1).toFixed(1)}%`}
          accentClassName="text-slate-700"
        />
        <MetricCard
          metricKey="lorenz-ideal"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="理想应得收入比例"
          value={`${round(idealIncomeShare, 2).toFixed(2)}%`}
          accentClassName="text-sky-700"
        />
        <MetricCard
          metricKey="lorenz-actual"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="实际拥有收入比例"
          value={`${round(actualIncomeShare, 2).toFixed(2)}%`}
          accentClassName="text-emerald-700"
        />
        <MetricCard
          metricKey="lorenz-gap"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="不平等的缺口"
          value={`${round(inequalityGap, 2).toFixed(2)}%`}
          accentClassName="text-rose-700"
        >
          <div className="mt-2">{statusPill(inequalityGap > 20 ? "loss" : "warn", "理想 - 实际")}</div>
        </MetricCard>
      </>
    ) : (
      <>
        <MetricCard
          metricKey="policy-type"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="政策类型判定"
          value={
            policyType === "progressive"
              ? "累进税 Progressive"
              : policyType === "proportional"
                ? "比例税 Proportional"
                : policyType === "regressive"
                  ? "累退税 Regressive"
                  : "无干预 None"
          }
          accentClassName="text-slate-700"
        >
          <div className="mt-2">
            {policyType === "progressive"
              ? statusPill("good", "高收入群体适用更高税率")
              : policyType === "regressive"
                ? statusPill("loss", "低收入群体负担更重")
                : statusPill("warn", "相对份额变化有限")}
          </div>
        </MetricCard>
        <MetricCard
          metricKey="policy-bottom"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="底层群体份额变动"
          value={formatSigned(bottomChange)}
          accentClassName={bottomChange >= 0 ? "text-emerald-700" : "text-rose-700"}
        />
        <MetricCard
          metricKey="policy-top"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="顶层群体份额变动"
          value={formatSigned(topChange)}
          accentClassName={topChange <= 0 ? "text-emerald-700" : "text-rose-700"}
        />
        <MetricCard
          metricKey="policy-effect"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="最终政策效果评价"
          value={policyEffect}
          accentClassName="text-[var(--ink)] text-lg"
        >
          <div className="mt-2">{policyStatus}</div>
        </MetricCard>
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
          <div className="mb-2 text-xs uppercase tracking-[0.16em] text-[var(--accent)]">Unit 6.5</div>
          <h1 className="mb-3 text-4xl leading-none tracking-[0.01em] [font-family:'Iowan_Old_Style','Palatino_Linotype','Book_Antiqua',Georgia,serif] sm:text-5xl">
            不平等与贫困
          </h1>
          <p className="max-w-4xl text-base leading-7 text-[var(--muted)]">
            从收入五等分到洛伦兹曲线，再到税收与转移支付，连起来理解 AP Micro 里“政府不只纠正效率问题，也会介入公平问题”的完整逻辑。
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
          {step === "shares" ? (
            <label className={labelStackClass}>
              <span className="font-bold">市场不平等程度</span>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={inequalityLevel}
                onChange={(event) => setInequalityLevel(Number(event.target.value))}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{inequalityLevel}</strong>
            </label>
          ) : step === "lorenz" ? (
            <label className={labelStackClass}>
              <span className="font-bold">累计人口游标</span>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={populationCursor}
                onChange={(event) => setPopulationCursor(Number(event.target.value))}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{populationCursor}%</strong>
            </label>
          ) : (
            <>
              <label className={labelStackClass}>
                <span className="font-bold">税收系统类型</span>
                <select
                  value={policyType}
                  onChange={(event) => setPolicyType(event.target.value as PolicyType)}
                  className={inputClass}
                >
                  <option value="none">无干预</option>
                  <option value="progressive">累进税制 Progressive</option>
                  <option value="proportional">比例税制 Proportional</option>
                  <option value="regressive">累退税制 Regressive</option>
                </select>
              </label>

              <label className={labelStackClass}>
                <span className="font-bold">转移支付力度 (福利补助)</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={transferLevel}
                  onChange={(event) => setTransferLevel(Number(event.target.value))}
                  className={rangeClass}
                />
                <strong className="text-[var(--accent)]">{transferLevel}</strong>
              </label>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setHoveredMetric(null);
              if (step === "shares") {
                setInequalityLevel(baseline.inequalityLevel);
              } else if (step === "lorenz") {
                setPopulationCursor(baseline.populationCursor);
              } else {
                setPolicyType(baseline.policyType);
                setTransferLevel(baseline.transferLevel);
              }
            }}
            className={primaryButtonClass}
          >
            重置
          </button>
        </aside>

        <section className={`${surfaceClass} rounded-[24px] p-5 sm:p-6`}>
          <div className="mb-4">
            <h2 className="text-3xl tracking-[0.01em] [font-family:'Iowan_Old_Style','Palatino_Linotype','Book_Antiqua',Georgia,serif]">
              {activeStep.chartTitle}
            </h2>
            <p className="mt-2 max-w-4xl text-base leading-7 text-[var(--muted)]">{activeStep.chartSubtitle}</p>
          </div>

          <div className="rounded-[24px] border border-[var(--line)] bg-white/75 p-3 sm:p-4">
            {step === "shares" ? (
              <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} className={chartSvgClass} role="img">
                {Array.from({ length: 7 }, (_, index) => index * 10).map((value) => (
                  <g key={`shares-grid-${value}`}>
                    <line
                      x1={CHART.margin.left}
                      y1={barScales.yScale(value)}
                      x2={CHART.width - CHART.margin.right}
                      y2={barScales.yScale(value)}
                      className={gridLineClass}
                    />
                    {value < 60 ? (
                      <text x={CHART.margin.left - 14} y={barScales.yScale(value) + 4} className={chartSmallLabelClass} textAnchor="end">
                        {value}
                      </text>
                    ) : null}
                  </g>
                ))}

                <line
                  x1={CHART.margin.left}
                  y1={CHART.height - CHART.margin.bottom}
                  x2={CHART.width - CHART.margin.right}
                  y2={CHART.height - CHART.margin.bottom}
                  className="stroke-[rgba(31,42,55,0.6)] [stroke-width:2]"
                />
                <line
                  x1={CHART.margin.left}
                  y1={CHART.height - CHART.margin.bottom}
                  x2={CHART.margin.left}
                  y2={CHART.margin.top}
                  className="stroke-[rgba(31,42,55,0.6)] [stroke-width:2]"
                />

                {pretaxShares.map((share, index) => {
                  const left = CHART.margin.left + bandWidth * index + (bandWidth - barWidth) / 2;
                  const top = barScales.yScale(share);
                  const highlighted =
                    (index === 0 && (hoveredMetric === "shares-bottom" || hoveredMetric === "shares-multiple")) ||
                    (index === 4 && (hoveredMetric === "shares-top" || hoveredMetric === "shares-multiple"));

                  return (
                    <g key={`bar-${index}`}>
                      <rect
                        x={left}
                        y={top}
                        width={barWidth}
                        height={CHART.height - CHART.margin.bottom - top}
                        rx="16"
                        fill={barColors[index]}
                        opacity={highlighted ? 1 : 0.85}
                        className={highlighted ? "animate-pulse" : ""}
                      />
                      <text x={left + barWidth / 2} y={top - 8} textAnchor="middle" className={chartSmallLabelClass}>
                        {round(share, 1).toFixed(1)}%
                      </text>
                      <text
                        x={left + barWidth / 2}
                        y={CHART.height - CHART.margin.bottom + 24}
                        textAnchor="middle"
                        className={chartSmallLabelClass}
                      >
                        {`Q${index + 1}`}
                      </text>
                    </g>
                  );
                })}

                {hoveredMetric === "shares-multiple" ? (
                  <>
                    <line
                      x1={q1X}
                      y1={q1Top}
                      x2={q5X}
                      y2={q5Top}
                      className={`${dashedClass} [stroke:#f59e0b] [stroke-width:4]`}
                    />
                    <text
                      x={(q1X + q5X) / 2}
                      y={(q1Top + q5Top) / 2 - 10}
                      textAnchor="middle"
                      className={chartLabelClass}
                    >
                      {`${round(concentrationMultiple, 2).toFixed(2)}x`}
                    </text>
                  </>
                ) : null}

                <rect
                  x={CHART.width - 214}
                  y={CHART.margin.top + 8}
                  width="190"
                  height="44"
                  rx="16"
                  fill="rgba(255,255,255,0.88)"
                  stroke="rgba(31,42,55,0.08)"
                />
                <text x={CHART.width - 198} y={CHART.margin.top + 27} className={chartLabelClass}>
                  100% = Q1 + Q2 + Q3 + Q4 + Q5
                </text>
                <text x={CHART.margin.left + barScales.plotWidth / 2} y={CHART.height - 16} textAnchor="middle" className={chartLabelClass}>
                  人口分组 (从最穷 20% 到最富 20%)
                </text>
                <text
                  x={24}
                  y={CHART.margin.top + barScales.plotHeight / 2}
                  textAnchor="middle"
                  className={chartLabelClass}
                  transform={`rotate(-90 24 ${CHART.margin.top + barScales.plotHeight / 2})`}
                >
                  占总收入的百分比 (%)
                </text>
              </svg>
            ) : (
              <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} className={chartSvgClass} role="img">
                <defs>
                  <marker
                    id="policy-arrow"
                    markerWidth="10"
                    markerHeight="10"
                    refX="8"
                    refY="5"
                    orient="auto"
                    markerUnits="strokeWidth"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill={policyCurveColor} />
                  </marker>
                </defs>

                <ChartFrame
                  xMax={100}
                  yMax={100}
                  xLabel="累计人口百分比 (Cumulative % of Population)"
                  yLabel="累计收入百分比 (Cumulative % of Income)"
                />

                {step === "lorenz" ? (
                  <path
                    d={areaPointsToPath(lorenzArea)}
                    fill="rgba(251,146,60,0.16)"
                    className={hoveredMetric === "lorenz-gap" ? "animate-pulse" : ""}
                  />
                ) : null}

                <path
                  d={linePointsToPath(equalityPoints)}
                  className={`${curveClass} ${hoveredMetric === "lorenz-ideal" ? "stroke-[5]" : ""}`}
                  stroke="rgba(148,163,184,0.95)"
                />

                <path
                  d={linePointsToPath(lorenzPoints)}
                  className={`${curveClass} ${
                    hoveredMetric === "lorenz-actual" || hoveredMetric === "lorenz-gap" ? "stroke-[5]" : ""
                  }`}
                  stroke="rgba(245,158,11,0.96)"
                />

                {step === "lorenz" ? (
                  <>
                    <line
                      x1={lorenzScales.xScale(lorenzCursor)}
                      y1={CHART.height - CHART.margin.bottom}
                      x2={lorenzScales.xScale(lorenzCursor)}
                      y2={lorenzScales.yScale(idealIncomeShare)}
                      className={`${dashedClass} [stroke:#94a3b8] ${
                        hoveredMetric === "lorenz-population" || hoveredMetric === "lorenz-ideal" ? "[stroke-width:4]" : "[stroke-width:3]"
                      }`}
                    />
                    <line
                      x1={lorenzScales.xScale(lorenzCursor)}
                      y1={lorenzScales.yScale(actualIncomeShare)}
                      x2={lorenzScales.xScale(lorenzCursor)}
                      y2={lorenzScales.yScale(idealIncomeShare)}
                      className={`[stroke:#ef4444] ${
                        hoveredMetric === "lorenz-gap" ? "[stroke-width:6]" : "[stroke-width:4]"
                      }`}
                    />
                    <circle
                      cx={lorenzScales.xScale(lorenzCursor)}
                      cy={lorenzScales.yScale(idealIncomeShare)}
                      r="7"
                      fill="rgba(148,163,184,0.98)"
                      className={markerStrokeClass}
                    />
                    <circle
                      cx={lorenzScales.xScale(lorenzCursor)}
                      cy={lorenzScales.yScale(actualIncomeShare)}
                      r="7"
                      fill="rgba(245,158,11,0.96)"
                      className={markerStrokeClass}
                    />
                    <text
                      x={lorenzScales.xScale(lorenzCursor) + 10}
                      y={lorenzScales.yScale(idealIncomeShare) - 8}
                      className={chartSmallLabelClass}
                    >
                      理想
                    </text>
                    <text
                      x={lorenzScales.xScale(lorenzCursor) + 10}
                      y={lorenzScales.yScale(actualIncomeShare) + 18}
                      className={chartSmallLabelClass}
                    >
                      实际
                    </text>
                    <text x={lorenzScales.xScale(74)} y={lorenzScales.yScale(92)} className={chartLabelClass}>
                      Line of Perfect Equality
                    </text>
                    <text x={lorenzScales.xScale(58)} y={lorenzScales.yScale(42)} className={chartLabelClass}>
                      Lorenz Curve
                    </text>
                  </>
                ) : (
                  <>
                    <path
                      d={linePointsToPath(lorenzPoints)}
                      className={`${curveClass} ${dashedClass}`}
                      stroke="rgba(148,163,184,0.88)"
                    />
                    <path
                      d={linePointsToPath(postPolicyPoints)}
                      className={`${curveClass} ${
                        hoveredMetric === "policy-type" || hoveredMetric === "policy-effect" ? "stroke-[5]" : ""
                      }`}
                      stroke={policyCurveColor}
                    />

                    {[20, 40, 60, 80].map((value) => {
                      const beforeY = lorenzValueAt(pretaxCumulative, value);
                      const afterY = lorenzValueAt(postPolicyCumulative, value);
                      const significant = Math.abs(afterY - beforeY) > 0.8;
                      if (!significant) {
                        return null;
                      }

                      return (
                        <line
                          key={`policy-arrow-${value}`}
                          x1={lorenzScales.xScale(value)}
                          y1={lorenzScales.yScale(beforeY)}
                          x2={lorenzScales.xScale(value)}
                          y2={lorenzScales.yScale(afterY)}
                          stroke={policyCurveColor}
                          strokeWidth={hoveredMetric === "policy-effect" ? 5 : 3}
                          markerEnd="url(#policy-arrow)"
                          opacity={hoveredMetric === "policy-effect" || hoveredMetric === "policy-type" ? 1 : 0.8}
                        />
                      );
                    })}

                    {(hoveredMetric === "policy-bottom" || hoveredMetric === "policy-type") && Math.abs(bottomChange) > 0.1 ? (
                      <>
                        <line
                          x1={lorenzScales.xScale(20)}
                          y1={lorenzScales.yScale(pretaxCumulative[1])}
                          x2={lorenzScales.xScale(20)}
                          y2={lorenzScales.yScale(postPolicyCumulative[1])}
                          className="[stroke:#16a34a] [stroke-width:5]"
                        />
                        <circle
                          cx={lorenzScales.xScale(20)}
                          cy={lorenzScales.yScale(postPolicyCumulative[1])}
                          r="7"
                          fill={policyCurveColor}
                          className={markerStrokeClass}
                        />
                      </>
                    ) : null}

                    {(hoveredMetric === "policy-top" || hoveredMetric === "policy-type") && Math.abs(topChange) > 0.1 ? (
                      <>
                        <line
                          x1={lorenzScales.xScale(80)}
                          y1={lorenzScales.yScale(pretaxCumulative[4])}
                          x2={lorenzScales.xScale(80)}
                          y2={lorenzScales.yScale(postPolicyCumulative[4])}
                          className="[stroke:#e11d48] [stroke-width:5]"
                        />
                        <circle
                          cx={lorenzScales.xScale(80)}
                          cy={lorenzScales.yScale(postPolicyCumulative[4])}
                          r="7"
                          fill={policyCurveColor}
                          className={markerStrokeClass}
                        />
                      </>
                    ) : null}

                    <text x={lorenzScales.xScale(60)} y={lorenzScales.yScale(34)} className={chartLabelClass}>
                      税前 Lorenz
                    </text>
                    <text x={lorenzScales.xScale(52)} y={lorenzScales.yScale(58)} className={chartLabelClass}>
                      税后 / 转移后
                    </text>
                  </>
                )}
              </svg>
            )}
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{metrics}</div>
        </section>
      </main>
    </div>
  );
}
