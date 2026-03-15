"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import { ChartFrame } from "../../components/chart-frame";
import {
  CHART,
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
  supplyCurveClass,
  demandCurveClass,
} from "../../components/ui-classes";

type LessonStep = "demand" | "supply" | "shifts";
type ShiftMarket = "demand" | "supply";
type DemandDeterminant = "income" | "substitutes";
type SupplyDeterminant = "input-cost" | "technology";
type MetricKey =
  | "demand-price"
  | "demand-quantity"
  | "supply-price"
  | "supply-quantity"
  | "shift-q1"
  | "shift-q2"
  | "shift-delta"
  | "shift-conclusion";

const lessonSteps: Array<{
  id: LessonStep;
  title: string;
  summary: string;
  description: string;
}> = [
  {
    id: "demand",
    title: "步骤一：认识需求法则",
    summary: "观察价格变化如何让消费者沿着需求曲线移动。",
    description:
      "需求法则指出，在其他条件不变时，价格与需求量呈反向关系。价格越低，消费者愿意购买的数量越多，因此需求曲线向下倾斜。",
  },
  {
    id: "supply",
    title: "步骤二：认识供给法则",
    summary: "观察价格变化如何让生产者沿着供给曲线移动。",
    description:
      "供给法则指出，在其他条件不变时，价格与供给量呈正向关系。价格越高，生产者越愿意提供更多数量，因此供给曲线向上倾斜。",
  },
  {
    id: "shifts",
    title: "步骤三：点的滑动与线的平移",
    summary: "区分自身价格变动带来的沿线移动，和决定因素变化带来的整线平移。",
    description:
      "商品自身价格变化只会让点沿着既有曲线滑动。收入、替代品价格、投入成本、技术水平这类非价格决定因素改变时，在同一价格下的数量已经变化，因此整条曲线必须平移。",
  },
];

const baseline = {
  step: "demand" as LessonStep,
  demandPrice: 50,
  supplyPrice: 50,
  shiftMarket: "demand" as ShiftMarket,
  demandDeterminant: "income" as DemandDeterminant,
  supplyDeterminant: "input-cost" as SupplyDeterminant,
  shiftStrength: 50,
};

const AXIS_MAX = 100;
const FIXED_SHIFT_PRICE = 50;

function demandQuantity(price: number, shift = 0): number {
  return 100 + shift - price;
}

function supplyQuantity(price: number, shift = 0): number {
  return price - shift;
}

function demandPoints(shift = 0): Point[] {
  return [
    { x: 0, y: 100 + shift },
    { x: 100 + shift, y: 0 },
  ];
}

function supplyPoints(shift = 0): Point[] {
  return [
    { x: Math.max(0, shift), y: 0 },
    { x: Math.min(100, 100 + shift), y: 100 },
  ];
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

export default function DemandSupplyPage() {
  const [step, setStep] = useState<LessonStep>(baseline.step);
  const [demandPriceValue, setDemandPriceValue] = useState<number>(baseline.demandPrice);
  const [supplyPriceValue, setSupplyPriceValue] = useState<number>(baseline.supplyPrice);
  const [shiftMarket, setShiftMarket] = useState<ShiftMarket>(baseline.shiftMarket);
  const [demandDeterminant, setDemandDeterminant] = useState<DemandDeterminant>(
    baseline.demandDeterminant,
  );
  const [supplyDeterminant, setSupplyDeterminant] = useState<SupplyDeterminant>(
    baseline.supplyDeterminant,
  );
  const [shiftStrength, setShiftStrength] = useState<number>(baseline.shiftStrength);
  const [hoveredMetric, setHoveredMetric] = useState<MetricKey | null>(null);

  const activeStep = lessonSteps.find((item) => item.id === step) ?? lessonSteps[0];
  const { xScale, yScale } = getChartScales({ xMax: AXIS_MAX, yMax: AXIS_MAX });

  const currentDemandQ = demandQuantity(demandPriceValue);
  const currentSupplyQ = supplyQuantity(supplyPriceValue);

  const shiftDelta = useMemo(() => {
    const normalized = (shiftStrength - 50) / 50;
    if (shiftMarket === "demand") {
      if (demandDeterminant === "income") {
        return normalized * 24;
      }
      return normalized * 24;
    }

    if (supplyDeterminant === "input-cost") {
      return -normalized * 24;
    }
    return normalized * 24;
  }, [shiftStrength, shiftMarket, demandDeterminant, supplyDeterminant]);

  const baseQ =
    shiftMarket === "demand"
      ? demandQuantity(FIXED_SHIFT_PRICE)
      : supplyQuantity(FIXED_SHIFT_PRICE);
  const shiftedQ =
    shiftMarket === "demand"
      ? demandQuantity(FIXED_SHIFT_PRICE, shiftDelta)
      : supplyQuantity(FIXED_SHIFT_PRICE, shiftDelta);
  const deltaQ = shiftedQ - baseQ;
  const shiftDirection = deltaQ > 0 ? "increase" : deltaQ < 0 ? "decrease" : "none";
  const conclusion =
    shiftMarket === "demand"
      ? shiftDirection === "increase"
        ? "需求增加 Increase in Demand"
        : shiftDirection === "decrease"
          ? "需求减少 Decrease in Demand"
          : "需求不变 No Change in Demand"
      : shiftDirection === "increase"
        ? "供给增加 Increase in Supply"
        : shiftDirection === "decrease"
          ? "供给减少 Decrease in Supply"
          : "供给不变 No Change in Supply";

  const banner =
    step === "demand"
      ? "Change in Quantity Demanded! (沿着曲线滑动)"
      : step === "supply"
        ? "Change in Quantity Supplied! (沿着曲线滑动)"
        : conclusion;

  const bannerKind =
    step === "shifts"
      ? shiftDirection === "none"
        ? "neutral"
        : shiftDirection === "increase"
          ? "good"
          : "warn"
      : "neutral";

  const metrics =
    step === "demand" ? (
      <>
        <MetricCard
          metricKey="demand-price"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="当前价格 P"
          value={round(demandPriceValue, 1).toFixed(1)}
        />
        <MetricCard
          metricKey="demand-quantity"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="需求量 Qd"
          value={round(currentDemandQ, 1).toFixed(1)}
        />
      </>
    ) : step === "supply" ? (
      <>
        <MetricCard
          metricKey="supply-price"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="当前价格 P"
          value={round(supplyPriceValue, 1).toFixed(1)}
        />
        <MetricCard
          metricKey="supply-quantity"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="供给量 Qs"
          value={round(currentSupplyQ, 1).toFixed(1)}
        />
      </>
    ) : (
      <>
        <MetricCard
          metricKey="shift-q1"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="基准数量 Q1"
          value={round(baseQ, 1).toFixed(1)}
        />
        <MetricCard
          metricKey="shift-q2"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="新数量 Q2"
          value={round(shiftedQ, 1).toFixed(1)}
        />
        <MetricCard
          metricKey="shift-delta"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="变动量 ΔQ"
          value={`${deltaQ >= 0 ? "+" : ""}${round(deltaQ, 1).toFixed(1)}`}
          accentClassName={
            deltaQ > 0 ? "text-emerald-700" : deltaQ < 0 ? "text-rose-700" : ""
          }
        />
        <MetricCard
          metricKey="shift-conclusion"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="结论提示"
          value={conclusion}
        >
          <div className="mt-2">
            {statusPill(bannerKind, shiftDirection === "none" ? "没有平移" : "整条曲线平移")}
          </div>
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
          <div className="mb-2 text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
            Unit 2.1 / 2.2
          </div>
          <h1 className="mb-3 text-4xl leading-none tracking-[0.01em] [font-family:'Iowan_Old_Style','Palatino_Linotype','Book_Antiqua',Georgia,serif] sm:text-5xl">
            需求与供给模型
          </h1>
          <p className="max-w-4xl text-base leading-7 text-[var(--muted)]">
            先分别看需求与供给对自身价格的反应，再用决定因素变化把“沿着曲线移动”和“整条曲线平移”彻底分开。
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

        <div className="mt-4 flex flex-col gap-3">
          <p className="text-base leading-7 text-[var(--muted)]">{activeStep.description}</p>
          <div>{statusPill(bannerKind, banner)}</div>
        </div>
      </section>

      <main className="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className={`${surfaceClass} rounded-[24px] p-6`}>
          {step === "demand" ? (
            <label className={labelStackClass}>
              <span className="font-bold">商品价格 Price</span>
              <input
                type="range"
                min="10"
                max="90"
                step="1"
                value={demandPriceValue}
                onChange={(event) => setDemandPriceValue(Number(event.target.value))}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{demandPriceValue}</strong>
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                拖动自身价格时，点 A 只能沿着同一条需求曲线滑动。价格下降，对应的需求量会上升。
              </p>
            </label>
          ) : step === "supply" ? (
            <label className={labelStackClass}>
              <span className="font-bold">商品价格 Price</span>
              <input
                type="range"
                min="10"
                max="90"
                step="1"
                value={supplyPriceValue}
                onChange={(event) => setSupplyPriceValue(Number(event.target.value))}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{supplyPriceValue}</strong>
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                拖动自身价格时，点 B 沿着供给曲线上下移动。价格升高，对应的供给量会增加。
              </p>
            </label>
          ) : (
            <>
              <label className={labelStackClass}>
                <span className="font-bold">目标市场与曲线</span>
                <select
                  value={shiftMarket}
                  onChange={(event) => setShiftMarket(event.target.value as ShiftMarket)}
                  className={inputClass}
                >
                  <option value="demand">需求市场</option>
                  <option value="supply">供给市场</option>
                </select>
              </label>

              <label className={labelStackClass}>
                <span className="font-bold">外部决定因素</span>
                <select
                  value={shiftMarket === "demand" ? demandDeterminant : supplyDeterminant}
                  onChange={(event) => {
                    if (shiftMarket === "demand") {
                      setDemandDeterminant(event.target.value as DemandDeterminant);
                    } else {
                      setSupplyDeterminant(event.target.value as SupplyDeterminant);
                    }
                  }}
                  className={inputClass}
                >
                  {shiftMarket === "demand" ? (
                    <>
                      <option value="income">消费者收入（Normal Good）</option>
                      <option value="substitutes">替代品价格</option>
                    </>
                  ) : (
                    <>
                      <option value="input-cost">投入成本</option>
                      <option value="technology">生产技术</option>
                    </>
                  )}
                </select>
              </label>

              <label className={labelStackClass}>
                <span className="font-bold">因素变化幅度</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={shiftStrength}
                  onChange={(event) => setShiftStrength(Number(event.target.value))}
                  className={rangeClass}
                />
                <strong className="text-[var(--accent)]">{shiftStrength}</strong>
                <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                  这一步会锁定价格线 `P₁`，只让曲线自己左右平移。你看到的是在同一价格下数量变化了多少。
                </p>
              </label>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setHoveredMetric(null);
              if (step === "demand") {
                setDemandPriceValue(baseline.demandPrice);
              } else if (step === "supply") {
                setSupplyPriceValue(baseline.supplyPrice);
              } else {
                setShiftMarket(baseline.shiftMarket);
                setDemandDeterminant(baseline.demandDeterminant);
                setSupplyDeterminant(baseline.supplyDeterminant);
                setShiftStrength(baseline.shiftStrength);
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
              {step === "demand"
                ? "需求曲线与反向关系"
                : step === "supply"
                  ? "供给曲线与正向关系"
                  : "需求与供给的曲线平移 (Shifts)"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              {step === "demand"
                ? "拖动价格滑块，观察需求量如何沿着需求曲线变化。"
                : step === "supply"
                  ? "拖动价格滑块，观察供给量如何沿着供给曲线变化。"
                  : "调整非价格决定因素，观察整条曲线如何在固定价格下平行位移。"}
            </p>
          </div>

          <svg
            viewBox={`0 0 ${CHART.width} ${CHART.height}`}
            className={chartSvgClass}
            aria-label="Demand and supply chart"
          >
            <ChartFrame
              xMax={AXIS_MAX}
              yMax={AXIS_MAX}
              xLabel={
                step === "demand"
                  ? "需求量 (Quantity Demanded, Qd)"
                  : step === "supply"
                    ? "供给量 (Quantity Supplied, Qs)"
                    : "数量 (Quantity, Q)"
              }
              yLabel="价格 (Price, P)"
            />

            {step === "demand" ? (
              <>
                <path
                  d={linePointsToPath(
                    demandPoints().map((point) => ({ x: xScale(point.x), y: yScale(point.y) })),
                  )}
                  className={`${curveClass} ${demandCurveClass}`}
                />
                <circle
                  cx={xScale(currentDemandQ)}
                  cy={yScale(demandPriceValue)}
                  r="8"
                  className={`${markerStrokeClass} ${pointMarkerClass}`}
                />
                <text x={xScale(currentDemandQ) + 8} y={yScale(demandPriceValue) - 10} className={chartSmallLabelClass}>
                  A
                </text>
                <line
                  x1={xScale(currentDemandQ)}
                  y1={yScale(0)}
                  x2={xScale(currentDemandQ)}
                  y2={yScale(demandPriceValue)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <line
                  x1={xScale(0)}
                  y1={yScale(demandPriceValue)}
                  x2={xScale(currentDemandQ)}
                  y2={yScale(demandPriceValue)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <text x={xScale(58)} y={yScale(45)} className={chartLabelClass}>
                  Demand
                </text>

                {hoveredMetric === "demand-price" ? (
                  <line
                    x1={xScale(0)}
                    y1={yScale(demandPriceValue)}
                    x2={xScale(currentDemandQ)}
                    y2={yScale(demandPriceValue)}
                    className="[stroke:var(--accent)] [stroke-width:5] [stroke-dasharray:8_6]"
                  />
                ) : null}

                {hoveredMetric === "demand-quantity" ? (
                  <line
                    x1={xScale(currentDemandQ)}
                    y1={yScale(0)}
                    x2={xScale(currentDemandQ)}
                    y2={yScale(demandPriceValue)}
                    className="[stroke:var(--accent)] [stroke-width:5] [stroke-dasharray:8_6]"
                  />
                ) : null}
              </>
            ) : step === "supply" ? (
              <>
                <path
                  d={linePointsToPath(
                    supplyPoints().map((point) => ({ x: xScale(point.x), y: yScale(point.y) })),
                  )}
                  className={`${curveClass} ${supplyCurveClass}`}
                />
                <circle
                  cx={xScale(currentSupplyQ)}
                  cy={yScale(supplyPriceValue)}
                  r="8"
                  className={`${markerStrokeClass} ${pointMarkerClass}`}
                />
                <text x={xScale(currentSupplyQ) + 8} y={yScale(supplyPriceValue) - 10} className={chartSmallLabelClass}>
                  B
                </text>
                <line
                  x1={xScale(currentSupplyQ)}
                  y1={yScale(0)}
                  x2={xScale(currentSupplyQ)}
                  y2={yScale(supplyPriceValue)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <line
                  x1={xScale(0)}
                  y1={yScale(supplyPriceValue)}
                  x2={xScale(currentSupplyQ)}
                  y2={yScale(supplyPriceValue)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <text x={xScale(64)} y={yScale(68)} className={chartLabelClass}>
                  Supply
                </text>

                {hoveredMetric === "supply-price" ? (
                  <line
                    x1={xScale(0)}
                    y1={yScale(supplyPriceValue)}
                    x2={xScale(currentSupplyQ)}
                    y2={yScale(supplyPriceValue)}
                    className="[stroke:var(--accent)] [stroke-width:5] [stroke-dasharray:8_6]"
                  />
                ) : null}

                {hoveredMetric === "supply-quantity" ? (
                  <line
                    x1={xScale(currentSupplyQ)}
                    y1={yScale(0)}
                    x2={xScale(currentSupplyQ)}
                    y2={yScale(supplyPriceValue)}
                    className="[stroke:var(--accent)] [stroke-width:5] [stroke-dasharray:8_6]"
                  />
                ) : null}
              </>
            ) : (
              <>
                <path
                  d={linePointsToPath(
                    (shiftMarket === "demand" ? demandPoints() : supplyPoints()).map((point) => ({
                      x: xScale(point.x),
                      y: yScale(point.y),
                    })),
                  )}
                  className={`${curveClass} ${dashedClass} [stroke:rgba(31,42,55,0.38)]`}
                />
                <path
                  d={linePointsToPath(
                    (shiftMarket === "demand" ? demandPoints(shiftDelta) : supplyPoints(shiftDelta)).map(
                      (point) => ({
                        x: xScale(point.x),
                        y: yScale(point.y),
                      }),
                    ),
                  )}
                  className={`${curveClass} ${accentCurveClass}`}
                />
                <text x={xScale(58)} y={yScale(shiftMarket === "demand" ? 40 : 70)} className={chartSmallLabelClass}>
                  {shiftMarket === "demand" ? "D1" : "S1"}
                </text>
                <text
                  x={xScale(Math.max(18, Math.min(85, 58 + shiftDelta * 0.5)))}
                  y={yScale(shiftMarket === "demand" ? 34 : 64)}
                  className={chartLabelClass}
                >
                  {shiftMarket === "demand" ? "D2" : "S2"}
                </text>

                <line
                  x1={xScale(0)}
                  y1={yScale(FIXED_SHIFT_PRICE)}
                  x2={xScale(AXIS_MAX)}
                  y2={yScale(FIXED_SHIFT_PRICE)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <text x={xScale(0) - 10} y={yScale(FIXED_SHIFT_PRICE) + 4} textAnchor="end" className={chartSmallLabelClass}>
                  P1
                </text>
                <line
                  x1={xScale(baseQ)}
                  y1={yScale(0)}
                  x2={xScale(baseQ)}
                  y2={yScale(FIXED_SHIFT_PRICE)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <line
                  x1={xScale(shiftedQ)}
                  y1={yScale(0)}
                  x2={xScale(shiftedQ)}
                  y2={yScale(FIXED_SHIFT_PRICE)}
                  className={`${gridLineClass} ${dashedClass}`}
                />
                <text x={xScale(baseQ)} y={yScale(0) + 22} textAnchor="middle" className={chartSmallLabelClass}>
                  Q1
                </text>
                <text x={xScale(shiftedQ)} y={yScale(0) + 22} textAnchor="middle" className={chartSmallLabelClass}>
                  Q2
                </text>

                {[0.2, 0.45, 0.7].map((ratio) => {
                  const y = yScale(80 - ratio * 30);
                  const startBaseX = shiftMarket === "demand" ? xScale(26 + ratio * 32) : xScale(18 + ratio * 22);
                  const endBaseX = startBaseX + (xScale(Math.abs(shiftDelta)) - xScale(0)) * (deltaQ >= 0 ? 1 : -1);

                  return (
                    <line
                      key={ratio}
                      x1={startBaseX}
                      y1={y}
                      x2={endBaseX}
                      y2={y}
                      className={`${
                        hoveredMetric === "shift-delta"
                          ? deltaQ >= 0
                            ? "[stroke:#2f8f68] [stroke-width:6]"
                            : "[stroke:#c64861] [stroke-width:6]"
                          : deltaQ >= 0
                            ? "[stroke:rgba(76,183,171,0.7)] [stroke-width:4]"
                            : "[stroke:rgba(198,72,97,0.72)] [stroke-width:4]"
                      }`}
                    />
                  );
                })}

                <line
                  x1={xScale(baseQ)}
                  y1={yScale(FIXED_SHIFT_PRICE - 8)}
                  x2={xScale(shiftedQ)}
                  y2={yScale(FIXED_SHIFT_PRICE - 8)}
                  className={`${
                    deltaQ >= 0
                      ? "[stroke:#2f8f68] [stroke-width:6]"
                      : "[stroke:#c64861] [stroke-width:6]"
                  }`}
                />
                <text
                  x={(xScale(baseQ) + xScale(shiftedQ)) / 2}
                  y={yScale(FIXED_SHIFT_PRICE - 13)}
                  textAnchor="middle"
                  className={chartSmallLabelClass}
                >
                  增量 ΔQ
                </text>

                {hoveredMetric === "shift-conclusion" ? (
                  <text
                    x={xScale(50)}
                    y={yScale(92)}
                    textAnchor="middle"
                    className={`${
                      shiftDirection === "increase"
                        ? "fill-[#2f8f68]"
                        : shiftDirection === "decrease"
                          ? "fill-[#c64861]"
                          : "fill-[var(--ink)]"
                    } text-[14px] font-semibold`}
                  >
                    {conclusion}
                  </text>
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
