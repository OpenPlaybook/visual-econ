"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { ChartFrame } from "../../components/chart-frame";
import {
  CHART,
  areaPointsToPath,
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
  demandCurveClass,
  gridLineClass,
  inputClass,
  labelStackClass,
  markerStrokeClass,
  metricLabelClass,
  pointMarkerClass,
  primaryButtonClass,
  rangeClass,
  surfaceClass,
  supplyCurveClass,
} from "../../components/ui-classes";

type LessonStep = "ped" | "determinants" | "pes";
type SubstituteMode = "none" | "some" | "many";
type TimeMode = "immediate" | "short" | "long";
type MetricKey =
  | "ped-pct-p"
  | "ped-pct-q"
  | "ped-coef"
  | "ped-tr"
  | "det-loss"
  | "det-tr"
  | "pes-coef"
  | "pes-delta";

const lessonSteps: Array<{
  id: LessonStep;
  title: string;
  summary: string;
  description: string;
}> = [
  {
    id: "ped",
    title: "步骤一：需求弹性与总收益",
    summary: "沿线性需求曲线滑动，看弹性与总收益矩形如何一起变化。",
    description:
      "在线性需求曲线上，斜率不变，但弹性会从上端的富有弹性一路下降到下端的缺乏弹性。总收益矩形会先变大、在中点达到最大、再变小。",
  },
  {
    id: "determinants",
    title: "步骤二：需求弹性的决定因素",
    summary: "改变替代品条件，比较同样涨价会导致多大数量损失。",
    description:
      "替代品越多，消费者越容易改买别的商品，需求就越富有弹性。曲线会更平缓，同样的涨价会带来更大的销量损失。",
  },
  {
    id: "pes",
    title: "步骤三：供给价格弹性",
    summary: "把视角转到生产者，重点看时间如何改变供给反应。",
    description:
      "在极短期里厂商几乎来不及增加产量，供给非常缺乏弹性；时间越长，厂商越能扩张产能，供给曲线就越平缓，PES 也越高。",
  },
];

const baseline = {
  step: "ped" as LessonStep,
  pedPrice: 80,
  pedPrevPrice: 80,
  substituteMode: "some" as SubstituteMode,
  trialPriceIncrease: 0,
  timeMode: "short" as TimeMode,
  pesPrice: 50,
};

const AXIS_MAX = 100;
const BASE_PRICE = 50;
const BASE_Q = 50;

function demandLinePoints(
  xScale: (value: number) => number,
  yScale: (value: number) => number,
): Point[] {
  return [
    { x: xScale(0), y: yScale(100) },
    { x: xScale(100), y: yScale(0) },
  ];
}

function qFromDemandPrice(price: number): number {
  return 100 - price;
}

function midpointPercentChange(newValue: number, oldValue: number): number {
  const midpoint = (newValue + oldValue) / 2;
  if (midpoint === 0) return 0;
  return ((newValue - oldValue) / midpoint) * 100;
}

function trFor(price: number, quantity: number): number {
  return price * quantity;
}

function determinantResponse(mode: SubstituteMode): number {
  if (mode === "none") return 0.35;
  if (mode === "some") return 1;
  return 2.4;
}

function rotatedDemandPoint(price: number, mode: SubstituteMode): number {
  const response = determinantResponse(mode);
  const quantity = BASE_Q + response * (BASE_PRICE - price);
  return Math.max(0, Math.min(100, quantity));
}

function determinantCurvePoints(
  mode: SubstituteMode,
  xScale: (value: number) => number,
  yScale: (value: number) => number,
): Point[] {
  const points: Point[] = [];
  for (let price = 0; price <= 100; price += 2) {
    points.push({ x: xScale(rotatedDemandPoint(price, mode)), y: yScale(price) });
  }
  return points;
}

function supplyResponse(mode: TimeMode): number {
  if (mode === "immediate") return 0;
  if (mode === "short") return 1;
  return 2.2;
}

function qFromSupplyPrice(price: number, mode: TimeMode): number {
  return BASE_Q + supplyResponse(mode) * (price - BASE_PRICE);
}

function supplyCurvePoints(
  mode: TimeMode,
  xScale: (value: number) => number,
  yScale: (value: number) => number,
): Point[] {
  const response = supplyResponse(mode);
  if (response === 0) {
    return [
      { x: xScale(BASE_Q), y: yScale(0) },
      { x: xScale(BASE_Q), y: yScale(100) },
    ];
  }

  const points: Point[] = [];
  for (let price = 0; price <= 100; price += 2) {
    const q = Math.max(0, Math.min(100, qFromSupplyPrice(price, mode)));
    points.push({ x: xScale(q), y: yScale(price) });
  }
  return points;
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

export default function ElasticityPage() {
  const [step, setStep] = useState<LessonStep>(baseline.step);
  const [pedPrice, setPedPrice] = useState<number>(baseline.pedPrice);
  const [pedPrevPrice, setPedPrevPrice] = useState<number>(baseline.pedPrevPrice);
  const [substituteMode, setSubstituteMode] = useState<SubstituteMode>(baseline.substituteMode);
  const [trialPriceIncrease, setTrialPriceIncrease] = useState<number>(baseline.trialPriceIncrease);
  const [timeMode, setTimeMode] = useState<TimeMode>(baseline.timeMode);
  const [pesPrice, setPesPrice] = useState<number>(baseline.pesPrice);
  const [hoveredMetric, setHoveredMetric] = useState<MetricKey | null>(null);

  const activeStep = lessonSteps.find((item) => item.id === step) ?? lessonSteps[0];
  const { xScale, yScale } = getChartScales({ xMax: AXIS_MAX, yMax: AXIS_MAX });

  const pedQ = qFromDemandPrice(pedPrice);
  const pedTR = trFor(pedPrice, pedQ);
  const pedElasticity = pedQ === 0 ? 99 : pedPrice / pedQ;
  const pctDeltaP = midpointPercentChange(pedPrice, pedPrevPrice);
  const pctDeltaQ = midpointPercentChange(pedQ, qFromDemandPrice(pedPrevPrice));
  const midpointQ = 50;
  const midpointP = 50;

  const determinantNewPrice = BASE_PRICE + trialPriceIncrease;
  const determinantBaseQ = BASE_Q;
  const determinantNewQ = rotatedDemandPoint(determinantNewPrice, substituteMode);
  const determinantPercentLoss = midpointPercentChange(determinantNewQ, determinantBaseQ);
  const determinantBaseTR = trFor(BASE_PRICE, determinantBaseQ);
  const determinantNewTR = trFor(determinantNewPrice, determinantNewQ);
  const determinantRevenueLoss = determinantBaseTR - determinantNewTR;

  const pesCurrentQ = Math.max(0, Math.min(100, qFromSupplyPrice(pesPrice, timeMode)));
  const pesDeltaQ = round(pesCurrentQ - BASE_Q, 2);
  const pesElasticity =
    timeMode === "immediate" || pesCurrentQ === 0 ? 0 : supplyResponse(timeMode) * (pesPrice / pesCurrentQ);

  const metrics =
    step === "ped" ? (
      <>
        <MetricCard
          metricKey="ped-pct-p"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="价格变动百分比 %ΔP"
          value={`${pctDeltaP >= 0 ? "+" : ""}${round(pctDeltaP, 2).toFixed(2)}%`}
        />
        <MetricCard
          metricKey="ped-pct-q"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="需求量变动百分比 %ΔQd"
          value={`${pctDeltaQ >= 0 ? "+" : ""}${round(pctDeltaQ, 2).toFixed(2)}%`}
        />
        <MetricCard
          metricKey="ped-coef"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="需求价格弹性系数 PED"
          value={round(Math.abs(pedElasticity), 2).toFixed(2)}
          accentClassName={
            pedElasticity > 1 ? "text-sky-700" : pedElasticity < 1 ? "text-rose-700" : "text-emerald-700"
          }
        >
          <div className="mt-2">
            {statusPill(
              pedElasticity > 1 ? "neutral" : pedElasticity < 1 ? "warn" : "good",
              pedElasticity > 1 ? "富有弹性" : pedElasticity < 1 ? "缺乏弹性" : "单位弹性",
            )}
          </div>
        </MetricCard>
        <MetricCard
          metricKey="ped-tr"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="当前总收益 TR"
          value={round(pedTR, 0).toFixed(0)}
          accentClassName="text-emerald-700"
        />
      </>
    ) : step === "determinants" ? (
      <>
        <MetricCard
          metricKey="det-loss"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="销量损失比率 %ΔQd"
          value={`${round(determinantPercentLoss, 2).toFixed(2)}%`}
          accentClassName={Math.abs(determinantPercentLoss) > 20 ? "text-rose-700" : ""}
        />
        <MetricCard
          metricKey="det-tr"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="预估总收益流失量"
          value={`${determinantRevenueLoss >= 0 ? "+" : ""}${round(determinantRevenueLoss, 0).toFixed(0)}`}
          accentClassName={determinantRevenueLoss >= 0 ? "text-rose-700" : "text-emerald-700"}
        >
          <div className="mt-2">
            {statusPill(
              determinantRevenueLoss >= 0 ? "warn" : "good",
              determinantRevenueLoss >= 0 ? "涨价伤害收入" : "涨价反而增加收入",
            )}
          </div>
        </MetricCard>
      </>
    ) : (
      <>
        <MetricCard
          metricKey="pes-coef"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="供给价格弹性系数 PES"
          value={round(pesElasticity, 2).toFixed(2)}
          accentClassName={pesElasticity > 1 ? "text-emerald-700" : ""}
        >
          <div className="mt-2">
            {statusPill(
              timeMode === "immediate" ? "warn" : pesElasticity > 1 ? "good" : "neutral",
              timeMode === "immediate" ? "极短期完全无弹性" : pesElasticity > 1 ? "长期高弹性" : "短期反应有限",
            )}
          </div>
        </MetricCard>
        <MetricCard
          metricKey="pes-delta"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="供给响应量 ΔQs"
          value={`${pesDeltaQ >= 0 ? "+" : ""}${round(pesDeltaQ, 2).toFixed(2)}`}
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
            Unit 2.3 / 2.4
          </div>
          <h1 className="mb-3 text-4xl leading-none tracking-[0.01em] [font-family:'Iowan_Old_Style','Palatino_Linotype','Book_Antiqua',Georgia,serif] sm:text-5xl">
            价格弹性：需求与供给
          </h1>
          <p className="max-w-4xl text-base leading-7 text-[var(--muted)]">
            从线性需求曲线上的 PED 与总收益测试出发，再看真实世界里替代品和时间如何改变需求与供给的弹性。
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
          {step === "ped" ? (
            <label className={labelStackClass}>
              <span className="font-bold">商品价格 Price</span>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={pedPrice}
                onChange={(event) => {
                  setPedPrevPrice(pedPrice);
                  setPedPrice(Number(event.target.value));
                }}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{pedPrice}</strong>
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                当前点会沿着同一条线性需求曲线滑动。总收益矩形会先扩大，在中点达到最大，再随着继续降价而缩小。
              </p>
            </label>
          ) : step === "determinants" ? (
            <>
              <label className={labelStackClass}>
                <span className="font-bold">替代品数量</span>
                <select
                  value={substituteMode}
                  onChange={(event) => setSubstituteMode(event.target.value as SubstituteMode)}
                  className={inputClass}
                >
                  <option value="none">无替代品</option>
                  <option value="some">少量替代品</option>
                  <option value="many">众多完美替代品</option>
                </select>
              </label>

              <label className={labelStackClass}>
                <span className="font-bold">试探性涨价</span>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="1"
                  value={trialPriceIncrease}
                  onChange={(event) => setTrialPriceIncrease(Number(event.target.value))}
                  className={rangeClass}
                />
                <strong className="text-[var(--accent)]">+{trialPriceIncrease}</strong>
              </label>
            </>
          ) : (
            <>
              <label className={labelStackClass}>
                <span className="font-bold">允许调整的时间</span>
                <select
                  value={timeMode}
                  onChange={(event) => setTimeMode(event.target.value as TimeMode)}
                  className={inputClass}
                >
                  <option value="immediate">极短期 (Moment / Immediate)</option>
                  <option value="short">短期 (Short Run)</option>
                  <option value="long">长期 (Long Run)</option>
                </select>
              </label>

              <label className={labelStackClass}>
                <span className="font-bold">市场价格波动</span>
                <input
                  type="range"
                  min="20"
                  max="90"
                  step="1"
                  value={pesPrice}
                  onChange={(event) => setPesPrice(Number(event.target.value))}
                  className={rangeClass}
                />
                <strong className="text-[var(--accent)]">{pesPrice}</strong>
              </label>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setHoveredMetric(null);
              if (step === "ped") {
                setPedPrice(baseline.pedPrice);
                setPedPrevPrice(baseline.pedPrevPrice);
              } else if (step === "determinants") {
                setSubstituteMode(baseline.substituteMode);
                setTrialPriceIncrease(baseline.trialPriceIncrease);
              } else {
                setTimeMode(baseline.timeMode);
                setPesPrice(baseline.pesPrice);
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
              {step === "ped"
                ? "线性需求曲线上的弹性演变"
                : step === "determinants"
                  ? "需求曲线的陡峭程度与弹性比较"
                  : "时间对供给弹性的影响"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              {step === "ped"
                ? "拖动价格滑块，观察 PED 与总收益矩形面积如何一起变化。"
                : step === "determinants"
                  ? "切换替代品条件，再施加同样涨价，比较销量缩减到底有多大。"
                  : "给厂商更多调整时间，观察同样价格变化下的供给响应量如何被放大。"}
            </p>
          </div>

          <svg
            viewBox={`0 0 ${CHART.width} ${CHART.height}`}
            className={chartSvgClass}
            aria-label="Elasticity chart"
          >
            <ChartFrame
              xMax={AXIS_MAX}
              yMax={AXIS_MAX}
              xLabel={step === "pes" ? "供给量 (Quantity, Qs)" : "需求量 (Quantity, Qd)"}
              yLabel="价格 (Price, P)"
            />

            {step === "ped" ? (
              <>
                <path
                  d={linePointsToPath(demandLinePoints(xScale, yScale))}
                  className={`${curveClass} ${demandCurveClass}`}
                />
                <rect
                  x={xScale(0)}
                  y={yScale(pedPrice)}
                  width={xScale(pedQ) - xScale(0)}
                  height={yScale(0) - yScale(pedPrice)}
                  className={`${
                    hoveredMetric === "ped-tr"
                      ? "fill-[rgba(76,183,171,0.32)]"
                      : "fill-[rgba(76,183,171,0.16)]"
                  }`}
                />
                <circle
                  cx={xScale(pedQ)}
                  cy={yScale(pedPrice)}
                  r="8"
                  className={`${markerStrokeClass} ${pointMarkerClass}`}
                />
                <text x={xScale(pedQ) + 8} y={yScale(pedPrice) - 10} className={chartSmallLabelClass}>
                  M
                </text>
                <line
                  x1={xScale(midpointQ)}
                  y1={yScale(0)}
                  x2={xScale(midpointQ)}
                  y2={yScale(midpointP)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <line
                  x1={xScale(0)}
                  y1={yScale(midpointP)}
                  x2={xScale(midpointQ)}
                  y2={yScale(midpointP)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <text x={xScale(midpointQ) + 8} y={yScale(midpointP) - 10} className={chartSmallLabelClass}>
                  PED = 1
                </text>
                <text x={xScale(pedQ / 2)} y={yScale(pedPrice / 2)} textAnchor="middle" className="fill-[var(--accent-2)] text-[16px] font-bold">
                  TR = {round(pedTR, 0)}
                </text>

                {hoveredMetric === "ped-coef" ? (
                  <>
                    <line
                      x1={xScale(qFromDemandPrice(pedPrevPrice))}
                      y1={yScale(0)}
                      x2={xScale(pedQ)}
                      y2={yScale(0)}
                      className="[stroke:#2f8f68] [stroke-width:5]"
                    />
                    <line
                      x1={xScale(0)}
                      y1={yScale(pedPrevPrice)}
                      x2={xScale(0)}
                      y2={yScale(pedPrice)}
                      className="[stroke:#c64861] [stroke-width:5]"
                    />
                  </>
                ) : null}
              </>
            ) : step === "determinants" ? (
              <>
                <path
                  d={linePointsToPath(determinantCurvePoints(substituteMode, xScale, yScale))}
                  className={`${curveClass} ${demandCurveClass}`}
                />
                <circle
                  cx={xScale(BASE_Q)}
                  cy={yScale(BASE_PRICE)}
                  r="7"
                  className={`${markerStrokeClass} fill-[rgba(31,42,55,0.8)]`}
                />
                <circle
                  cx={xScale(determinantNewQ)}
                  cy={yScale(determinantNewPrice)}
                  r="8"
                  className={`${markerStrokeClass} ${pointMarkerClass}`}
                />
                <line
                  x1={xScale(BASE_Q)}
                  y1={yScale(determinantNewPrice)}
                  x2={xScale(determinantNewQ)}
                  y2={yScale(determinantNewPrice)}
                  className="[stroke:#c64861] [stroke-width:6]"
                />
                <text
                  x={(xScale(BASE_Q) + xScale(determinantNewQ)) / 2}
                  y={yScale(determinantNewPrice) - 10}
                  textAnchor="middle"
                  className="fill-[#c64861] text-[13px] font-semibold"
                >
                  -ΔQ
                </text>
                <line
                  x1={xScale(0)}
                  y1={yScale(BASE_PRICE)}
                  x2={xScale(BASE_Q)}
                  y2={yScale(BASE_PRICE)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <line
                  x1={xScale(0)}
                  y1={yScale(determinantNewPrice)}
                  x2={xScale(determinantNewQ)}
                  y2={yScale(determinantNewPrice)}
                  className={`${gridLineClass} ${dashedClass}`}
                />

                {hoveredMetric === "det-tr" ? (
                  <>
                    <rect
                      x={xScale(0)}
                      y={yScale(determinantNewPrice)}
                      width={xScale(determinantNewQ) - xScale(0)}
                      height={yScale(BASE_PRICE) - yScale(determinantNewPrice)}
                      className="fill-[rgba(76,183,171,0.28)]"
                    />
                    <rect
                      x={xScale(determinantNewQ)}
                      y={yScale(0)}
                      width={xScale(BASE_Q) - xScale(determinantNewQ)}
                      height={yScale(BASE_PRICE) - yScale(0)}
                      className="fill-[rgba(198,72,97,0.24)]"
                    />
                  </>
                ) : null}
              </>
            ) : (
              <>
                <path
                  d={linePointsToPath(supplyCurvePoints("immediate", xScale, yScale))}
                  className={`${curveClass} ${dashedClass} [stroke:rgba(31,42,55,0.38)]`}
                />
                <path
                  d={linePointsToPath(supplyCurvePoints("short", xScale, yScale))}
                  className={`${curveClass} ${dashedClass} [stroke:rgba(31,42,55,0.45)]`}
                />
                <path
                  d={linePointsToPath(supplyCurvePoints("long", xScale, yScale))}
                  className={`${curveClass} ${dashedClass} [stroke:rgba(31,42,55,0.52)]`}
                />
                <path
                  d={linePointsToPath(supplyCurvePoints(timeMode, xScale, yScale))}
                  className={`${curveClass} ${supplyCurveClass}`}
                />
                <line
                  x1={xScale(0)}
                  y1={yScale(BASE_PRICE)}
                  x2={xScale(AXIS_MAX)}
                  y2={yScale(BASE_PRICE)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <line
                  x1={xScale(0)}
                  y1={yScale(pesPrice)}
                  x2={xScale(AXIS_MAX)}
                  y2={yScale(pesPrice)}
                  className={`${gridLineClass} ${dashedClass}`}
                />

                {(["immediate", "short", "long"] as TimeMode[]).map((mode, index) => {
                  const q = Math.max(0, Math.min(100, qFromSupplyPrice(pesPrice, mode)));
                  return (
                    <line
                      key={mode}
                      x1={xScale(BASE_Q)}
                      y1={yScale(pesPrice - index * 3)}
                      x2={xScale(q)}
                      y2={yScale(pesPrice - index * 3)}
                      className={`${
                        mode === timeMode
                          ? "[stroke:#2f8f68] [stroke-width:6]"
                          : "[stroke:rgba(76,183,171,0.58)] [stroke-width:4]"
                      }`}
                    />
                  );
                })}

                <text x={xScale(BASE_Q) + 6} y={yScale(88)} className={chartSmallLabelClass}>
                  S immediate
                </text>
                <text x={xScale(70)} y={yScale(74)} className={chartSmallLabelClass}>
                  S short-run
                </text>
                <text x={xScale(83)} y={yScale(58)} className={chartSmallLabelClass}>
                  S long-run
                </text>

                {hoveredMetric === "pes-coef" && timeMode === "long" && pesElasticity > 1 ? (
                  <>
                    <rect
                      x={xScale(58)}
                      y={yScale(92)}
                      width="120"
                      height="42"
                      rx="18"
                      className="fill-[rgba(76,183,171,0.18)] stroke-[rgba(76,183,171,0.45)] [stroke-width:2]"
                    />
                    <text x={xScale(78)} y={yScale(76)} className="fill-[var(--accent-2)] text-[13px] font-semibold">
                      Factory Expansion
                    </text>
                  </>
                ) : null}
              </>
            )}
          </svg>

          <div className="mt-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics}</div>
          </div>
        </section>
      </main>
    </div>
  );
}
