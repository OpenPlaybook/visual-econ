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

type LessonStep = "scarcity" | "allocation" | "systems";
type SystemType = "market" | "command" | "mixed";
type MetricKey =
  | "scarcity-remaining"
  | "scarcity-output"
  | "allocation-consumer"
  | "allocation-capital"
  | "allocation-opp"
  | "systems-decision"
  | "systems-signal";

const lessonSteps: Array<{
  id: LessonStep;
  title: string;
  summary: string;
  description: string;
}> = [
  {
    id: "scarcity",
    title: "步骤一：认识稀缺性",
    summary: "先看生产要素有限，产出不能无限扩张。",
    description:
      "土地、劳动和资本都是有限的。随着投入增加，产出会提高，但社会能调动的资源总量存在上限。稀缺不是暂时不够，而是无法同时满足所有想要的用途。",
  },
  {
    id: "allocation",
    title: "步骤二：资源配置抉择",
    summary: "把有限资源在消费品与资本品之间重新分配。",
    description:
      "社会必须回答生产什么。把更多资源投向一种产品，就意味着另一种产品会减少。这个步骤让学生直接看到 Trade-off 和 Opportunity Cost 的雏形。",
  },
  {
    id: "systems",
    title: "步骤三：经济系统对比",
    summary: "比较谁来决定资源流向，以及靠什么信号来协调。",
    description:
      "资源配置并不会自动完成。指令经济依赖中央计划，市场经济依赖价格信号，混合经济则同时使用市场机制和政策规则。制度不同，资源流动的路径也不同。",
  },
];

const baseline = {
  step: "scarcity" as LessonStep,
  resourceInput: 0,
  allocationBias: 50,
  previousAllocationBias: 50,
  systemType: "market" as SystemType,
  demandPulse: 0,
};

const TOTAL_RESOURCES = 100;
const SCARCITY_Y_MAX = 110;
const TOPOLOGY = {
  resources: { x: 112, y: 114 },
  hub: { x: 312, y: 114 },
  firms: { x: 510, y: 114 },
  consumers: { x: 510, y: 306 },
} as const;

function outputFromInput(input: number): number {
  return 1.35 * input - 0.0035 * input * input;
}

function capitalGoodsFromConsumerGoods(consumerGoods: number): number {
  return Math.sqrt(Math.max(0, TOTAL_RESOURCES ** 2 - consumerGoods ** 2));
}

function buildLinePoints(
  max: number,
  step: number,
  fn: (value: number) => number,
  xScale: (value: number) => number,
  yScale: (value: number) => number,
): Point[] {
  const points: Point[] = [];
  for (let value = 0; value <= max; value += step) {
    points.push({ x: xScale(value), y: yScale(fn(value)) });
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

export default function ScarcityPage() {
  const [step, setStep] = useState<LessonStep>(baseline.step);
  const [resourceInput, setResourceInput] = useState<number>(baseline.resourceInput);
  const [allocationBias, setAllocationBias] = useState<number>(baseline.allocationBias);
  const [previousAllocationBias, setPreviousAllocationBias] = useState<number>(
    baseline.previousAllocationBias,
  );
  const [systemType, setSystemType] = useState<SystemType>(baseline.systemType);
  const [demandPulse, setDemandPulse] = useState<number>(baseline.demandPulse);
  const [hoveredMetric, setHoveredMetric] = useState<MetricKey | null>(null);

  const activeStep = lessonSteps.find((item) => item.id === step) ?? lessonSteps[0];

  const remainingResources = TOTAL_RESOURCES - resourceInput;
  const totalOutput = outputFromInput(resourceInput);

  const scarcityScales = getChartScales({ xMax: TOTAL_RESOURCES, yMax: SCARCITY_Y_MAX });
  const scarcityCurve = buildLinePoints(
    TOTAL_RESOURCES,
    2,
    outputFromInput,
    scarcityScales.xScale,
    scarcityScales.yScale,
  );
  const scarcityInputX = scarcityScales.xScale(resourceInput);
  const scarcityOutputY = scarcityScales.yScale(totalOutput);
  const scarcityLimitX = scarcityScales.xScale(TOTAL_RESOURCES);
  const scarcityRemainingArea: Point[] = [
    { x: scarcityInputX, y: CHART.margin.top },
    { x: scarcityLimitX, y: CHART.margin.top },
    { x: scarcityLimitX, y: CHART.height - CHART.margin.bottom },
    { x: scarcityInputX, y: CHART.height - CHART.margin.bottom },
  ];

  const consumerGoods = allocationBias;
  const capitalGoods = capitalGoodsFromConsumerGoods(consumerGoods);
  const previousConsumerGoods = previousAllocationBias;
  const previousCapitalGoods = capitalGoodsFromConsumerGoods(previousConsumerGoods);
  const allocationScales = getChartScales({ xMax: TOTAL_RESOURCES, yMax: TOTAL_RESOURCES });
  const ppcCurve = buildLinePoints(
    TOTAL_RESOURCES,
    2,
    capitalGoodsFromConsumerGoods,
    allocationScales.xScale,
    allocationScales.yScale,
  );
  const allocationPointX = allocationScales.xScale(consumerGoods);
  const allocationPointY = allocationScales.yScale(capitalGoods);
  const previousPointX = allocationScales.xScale(previousConsumerGoods);
  const previousPointY = allocationScales.yScale(previousCapitalGoods);
  const allocationChange = consumerGoods - previousConsumerGoods;
  const capitalChange = capitalGoods - previousCapitalGoods;
  const opportunityCost = Math.abs(capitalChange);
  const opportunityText =
    allocationChange === 0
      ? "还没有形成新的权衡变化"
      : allocationChange > 0
        ? `多生产 ${round(Math.abs(allocationChange), 1)} 单位消费品，要少 ${round(
            opportunityCost,
            1,
          )} 单位资本品`
        : `多保留 ${round(Math.abs(capitalChange), 1)} 单位资本品，要少 ${round(
            Math.abs(allocationChange),
            1,
          )} 单位消费品`;

  const systemMeta = {
    market: {
      title: "价格信号协调资源配置",
      subtitle: "消费者偏好和价格变化把资源拉向更受欢迎的用途。",
      hubLabel: "价格信号",
      decisionMaker: demandPulse > 0 ? "分散的买者与卖者（需求已被推高）" : "分散的买者与卖者",
      allocationSignal: demandPulse > 0 ? "市场价格 + 消费者需求变化" : "市场价格",
      pill: statusPill("good", demandPulse > 0 ? "需求已上升" : "市场自发协调"),
      accent: "fill-[rgba(76,183,171,0.2)] stroke-[var(--accent-2)]",
    },
    command: {
      title: "中央计划决定资源流向",
      subtitle: "由政府直接回答生产什么、如何生产、为谁生产。",
      hubLabel: "中央计划",
      decisionMaker: "政府机构",
      allocationSignal: "国家计划与配额",
      pill: statusPill("warn", "用户选择被计划锁定"),
      accent: "fill-[rgba(209,95,131,0.2)] stroke-[var(--accent-3)]",
    },
    mixed: {
      title: "市场与政策共同决定配置",
      subtitle: "价格信号仍然工作，但规则、补贴和监管会一起塑造结果。",
      hubLabel: "市场 + 政策",
      decisionMaker: "市场参与者 + 政策制定者",
      allocationSignal: demandPulse > 0 ? "价格信号 + 监管规则 + 需求变化" : "价格信号 + 监管规则",
      pill: statusPill("neutral", "混合协调"),
      accent: "fill-[rgba(191,91,44,0.18)] stroke-[var(--accent)]",
    },
  }[systemType];

  const chartTitle =
    step === "scarcity"
      ? "生产要素与产出限制"
      : step === "allocation"
        ? "生产的权衡 (Trade-offs)"
        : systemMeta.title;
  const chartSubtitle =
    step === "scarcity"
      ? "增加要素投入以提高产出，但资源总量本身是有限的。"
      : step === "allocation"
        ? "调整资源在消费品与资本品之间的分配，观察当前产出组合如何沿着边界移动。"
        : systemMeta.subtitle;

  const metrics =
    step === "scarcity" ? (
      <>
        <MetricCard
          metricKey="scarcity-remaining"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="剩余可用资源 Remaining Resources"
          value={round(remainingResources, 0).toFixed(0)}
          accentClassName={remainingResources === 0 ? "text-rose-700" : ""}
        >
          <div className="mt-2">
            {statusPill(
              remainingResources === 0 ? "warn" : "neutral",
              remainingResources === 0 ? "资源已耗尽" : "仍有未使用资源",
            )}
          </div>
        </MetricCard>
        <MetricCard
          metricKey="scarcity-output"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="当前总产出 Total Output"
          value={round(totalOutput, 1).toFixed(1)}
        />
      </>
    ) : step === "allocation" ? (
      <>
        <MetricCard
          metricKey="allocation-consumer"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="消费品产量 Consumer Goods"
          value={round(consumerGoods, 1).toFixed(1)}
        />
        <MetricCard
          metricKey="allocation-capital"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="资本品产量 Capital Goods"
          value={round(capitalGoods, 1).toFixed(1)}
        />
        <MetricCard
          metricKey="allocation-opp"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="放弃的代价 Opportunity Cost Proxy"
          value={round(opportunityCost, 1).toFixed(1)}
          accentClassName={allocationChange !== 0 ? "text-rose-700" : ""}
        >
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{opportunityText}</p>
        </MetricCard>
      </>
    ) : (
      <>
        <MetricCard
          metricKey="systems-decision"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="决策主体 Decision Maker"
          value={systemMeta.decisionMaker}
        />
        <MetricCard
          metricKey="systems-signal"
          hoveredMetric={hoveredMetric}
          setHoveredMetric={setHoveredMetric}
          label="资源配置信号 Allocation Signal"
          value={systemMeta.allocationSignal}
        >
          <div className="mt-2">{systemMeta.pill}</div>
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
            Unit 1.1 / 1.2
          </div>
          <h1 className="mb-3 text-4xl leading-none tracking-[0.01em] [font-family:'Iowan_Old_Style','Palatino_Linotype','Book_Antiqua',Georgia,serif] sm:text-5xl">
            稀缺性与资源配置
          </h1>
          <p className="max-w-4xl text-base leading-7 text-[var(--muted)]">
            从“资源有限”出发，逐步过渡到“社会必须分配资源”，再比较不同经济系统如何回答生产什么、如何生产以及为谁生产。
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
          {step === "scarcity" ? (
            <label className={labelStackClass}>
              <span className="font-bold">要素投入量 Input</span>
              <input
                type="range"
                min="0"
                max={TOTAL_RESOURCES}
                step="1"
                value={resourceInput}
                onChange={(event) => setResourceInput(Number(event.target.value))}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{resourceInput}</strong>
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                把更多土地、劳动和资本投入生产，会提高产出；但当投入逼近 100 时，社会已经没有额外资源可再调动。
              </p>
            </label>
          ) : step === "allocation" ? (
            <label className={labelStackClass}>
              <span className="font-bold">资源分配倾向</span>
              <input
                type="range"
                min="0"
                max={TOTAL_RESOURCES}
                step="1"
                value={allocationBias}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setPreviousAllocationBias(allocationBias);
                  setAllocationBias(next);
                }}
                className={rangeClass}
              />
              <strong className="text-[var(--accent)]">{allocationBias}</strong>
              <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                左端表示把资源更多分给消费品，右端表示更多分给资本品。每次调整都会推动当前产出组合沿边界重新定位。
              </p>
            </label>
          ) : (
            <>
              <label className={labelStackClass}>
                <span className="font-bold">经济系统类型</span>
                <select
                  value={systemType}
                  onChange={(event) => {
                    setSystemType(event.target.value as SystemType);
                    setDemandPulse(0);
                  }}
                  className={inputClass}
                >
                  <option value="market">自由市场 Free Market</option>
                  <option value="command">指令经济 Command Economy</option>
                  <option value="mixed">混合经济 Mixed Economy</option>
                </select>
                <p className="m-0 text-sm leading-6 text-[var(--muted)]">
                  切换以后，图里的决策中枢、箭头方向和信号标签都会重排。
                </p>
              </label>

              <button
                type="button"
                onClick={() => setDemandPulse((value) => (value === 0 ? 1 : 0))}
                disabled={systemType === "command"}
                className="mb-5 w-full rounded-2xl border border-[var(--line)] bg-white/80 px-4 py-3 text-left font-semibold transition enabled:hover:border-[var(--accent)] enabled:hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {demandPulse > 0 ? "恢复中性需求" : "增加消费品需求"}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setHoveredMetric(null);
              if (step === "scarcity") {
                setResourceInput(baseline.resourceInput);
              } else if (step === "allocation") {
                setAllocationBias(baseline.allocationBias);
                setPreviousAllocationBias(baseline.previousAllocationBias);
              } else {
                setSystemType(baseline.systemType);
                setDemandPulse(baseline.demandPulse);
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
              {chartTitle}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{chartSubtitle}</p>
          </div>

          {step === "systems" ? (
            <svg
              viewBox={`0 0 ${CHART.width} ${CHART.height}`}
              className={chartSvgClass}
              aria-label="Economic systems topology chart"
            >
              <defs>
                <marker
                  id="scarcity-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(31,42,55,0.6)" />
                </marker>
              </defs>

              <rect
                x={CHART.margin.left}
                y={CHART.margin.top}
                width={CHART.width - CHART.margin.left - CHART.margin.right}
                height={CHART.height - CHART.margin.top - CHART.margin.bottom}
                rx="28"
                className="fill-[rgba(255,255,255,0.58)]"
              />

              <line
                x1={TOPOLOGY.resources.x + 48}
                y1={TOPOLOGY.resources.y}
                x2={TOPOLOGY.hub.x - 62}
                y2={TOPOLOGY.hub.y}
                className="[stroke:rgba(31,42,55,0.35)] [stroke-width:3]"
                markerEnd="url(#scarcity-arrow)"
              />
              <line
                x1={TOPOLOGY.hub.x + 62}
                y1={TOPOLOGY.hub.y}
                x2={TOPOLOGY.firms.x - 52}
                y2={TOPOLOGY.firms.y}
                className="[stroke:rgba(31,42,55,0.35)] [stroke-width:3]"
                markerEnd="url(#scarcity-arrow)"
              />
              <line
                x1={TOPOLOGY.firms.x}
                y1={TOPOLOGY.firms.y + 52}
                x2={TOPOLOGY.consumers.x}
                y2={TOPOLOGY.consumers.y - 52}
                className="[stroke:rgba(31,42,55,0.35)] [stroke-width:3]"
                markerEnd="url(#scarcity-arrow)"
              />

              {systemType !== "command" ? (
                <line
                  x1={TOPOLOGY.consumers.x - 42}
                  y1={TOPOLOGY.consumers.y - 18}
                  x2={TOPOLOGY.hub.x + 22}
                  y2={TOPOLOGY.hub.y + 36}
                  className={`[stroke-width:3] ${demandPulse > 0 ? "[stroke:var(--accent)]" : "[stroke:rgba(31,42,55,0.35)]"} ${demandPulse > 0 ? "" : dashedClass}`}
                  markerEnd="url(#scarcity-arrow)"
                />
              ) : (
                <line
                  x1={TOPOLOGY.hub.x}
                  y1={TOPOLOGY.hub.y + 52}
                  x2={TOPOLOGY.consumers.x - 24}
                  y2={TOPOLOGY.consumers.y - 48}
                  className="[stroke:rgba(31,42,55,0.35)] [stroke-width:3]"
                  markerEnd="url(#scarcity-arrow)"
                />
              )}

              <g
                className={`transition ${
                  hoveredMetric === "systems-decision"
                    ? "scale-[1.03]"
                    : ""
                }`}
              >
                <circle
                  cx={TOPOLOGY.hub.x}
                  cy={TOPOLOGY.hub.y}
                  r="64"
                  className={`${systemMeta.accent} [stroke-width:3]`}
                />
                <text x={TOPOLOGY.hub.x} y={TOPOLOGY.hub.y - 6} textAnchor="middle" className={chartLabelClass}>
                  {systemMeta.hubLabel}
                </text>
                <text x={TOPOLOGY.hub.x} y={TOPOLOGY.hub.y + 18} textAnchor="middle" className={chartSmallLabelClass}>
                  Decision Hub
                </text>
              </g>

              <g className={hoveredMetric === "systems-signal" ? "opacity-100" : "opacity-90"}>
                <rect
                  x={TOPOLOGY.resources.x - 46}
                  y={TOPOLOGY.resources.y - 42}
                  width="92"
                  height="84"
                  rx="22"
                  className="fill-[rgba(191,91,44,0.12)] stroke-[rgba(191,91,44,0.35)] [stroke-width:2]"
                />
                <text x={TOPOLOGY.resources.x} y={TOPOLOGY.resources.y - 6} textAnchor="middle" className={chartLabelClass}>
                  资源
                </text>
                <text x={TOPOLOGY.resources.x} y={TOPOLOGY.resources.y + 16} textAnchor="middle" className={chartSmallLabelClass}>
                  Resources
                </text>

                <rect
                  x={TOPOLOGY.firms.x - 48}
                  y={TOPOLOGY.firms.y - 42}
                  width="96"
                  height="84"
                  rx="22"
                  className="fill-[rgba(76,183,171,0.12)] stroke-[rgba(76,183,171,0.35)] [stroke-width:2]"
                />
                <text x={TOPOLOGY.firms.x} y={TOPOLOGY.firms.y - 6} textAnchor="middle" className={chartLabelClass}>
                  企业
                </text>
                <text x={TOPOLOGY.firms.x} y={TOPOLOGY.firms.y + 16} textAnchor="middle" className={chartSmallLabelClass}>
                  Firms
                </text>

                <rect
                  x={TOPOLOGY.consumers.x - 60}
                  y={TOPOLOGY.consumers.y - 42}
                  width="120"
                  height="84"
                  rx="22"
                  className="fill-[rgba(209,95,131,0.12)] stroke-[rgba(209,95,131,0.35)] [stroke-width:2]"
                />
                <text x={TOPOLOGY.consumers.x} y={TOPOLOGY.consumers.y - 6} textAnchor="middle" className={chartLabelClass}>
                  消费者
                </text>
                <text x={TOPOLOGY.consumers.x} y={TOPOLOGY.consumers.y + 16} textAnchor="middle" className={chartSmallLabelClass}>
                  Consumers
                </text>
              </g>

              <text x={212} y={96} textAnchor="middle" className={chartSmallLabelClass}>
                要素流入
              </text>
              <text x={412} y={96} textAnchor="middle" className={chartSmallLabelClass}>
                配置指令
              </text>
              <text x={528} y={214} textAnchor="middle" className={chartSmallLabelClass}>
                商品与服务
              </text>
              <text
                x={402}
                y={254}
                textAnchor="middle"
                className={`${chartSmallLabelClass} ${hoveredMetric === "systems-signal" || demandPulse > 0 ? "fill-[var(--accent)]" : ""}`}
              >
                {systemType === "command"
                  ? "计划与配额反馈"
                  : demandPulse > 0
                    ? "需求上升推动资源转向"
                    : "价格与偏好反馈"}
              </text>
            </svg>
          ) : (
            <svg
              viewBox={`0 0 ${CHART.width} ${CHART.height}`}
              className={chartSvgClass}
              aria-label="Scarcity and resource allocation chart"
            >
              {step === "scarcity" ? (
                <ChartFrame
                  xMax={TOTAL_RESOURCES}
                  yMax={SCARCITY_Y_MAX}
                  xLabel="生产要素投入 (Resources / Inputs)"
                  yLabel="总产出量 (Total Output)"
                />
              ) : (
                <ChartFrame
                  xMax={TOTAL_RESOURCES}
                  yMax={TOTAL_RESOURCES}
                  xLabel="消费品产出 (Consumer Goods)"
                  yLabel="资本品产出 (Capital Goods)"
                />
              )}

              {step === "scarcity" ? (
                <>
                  <path d={linePointsToPath(scarcityCurve)} className={`${curveClass} ${accentCurveClass}`} />
                  <path
                    d={areaPointsToPath(scarcityRemainingArea)}
                    className={`${
                      hoveredMetric === "scarcity-remaining"
                        ? "fill-[rgba(191,91,44,0.22)]"
                        : "fill-[rgba(31,42,55,0.06)]"
                    }`}
                  />
                  <line
                    x1={scarcityLimitX}
                    y1={CHART.margin.top}
                    x2={scarcityLimitX}
                    y2={CHART.height - CHART.margin.bottom}
                    className="[stroke:var(--accent)] [stroke-width:3] [stroke-dasharray:8_6]"
                  />
                  <circle
                    cx={scarcityInputX}
                    cy={scarcityOutputY}
                    r="7"
                    className={`${markerStrokeClass} ${pointMarkerClass}`}
                  />
                  <line
                    x1={scarcityInputX}
                    y1={CHART.height - CHART.margin.bottom}
                    x2={scarcityInputX}
                    y2={scarcityOutputY}
                    className={`${gridLineClass} ${dashedClass}`}
                  />
                  <line
                    x1={CHART.margin.left}
                    y1={scarcityOutputY}
                    x2={scarcityInputX}
                    y2={scarcityOutputY}
                    className={`${gridLineClass} ${dashedClass}`}
                  />
                  <text x={scarcityLimitX - 8} y={CHART.margin.top + 16} textAnchor="end" className={chartSmallLabelClass}>
                    资源极限
                  </text>
                  <text x={scarcityInputX} y={CHART.height - CHART.margin.bottom + 22} textAnchor="middle" className={chartSmallLabelClass}>
                    Input
                  </text>
                  <text x={CHART.margin.left - 10} y={scarcityOutputY + 4} textAnchor="end" className={chartSmallLabelClass}>
                    Output
                  </text>
                  <text x={scarcityScales.xScale(70)} y={scarcityScales.yScale(outputFromInput(70) + 8)} className={chartLabelClass}>
                    Total Output
                  </text>
                </>
              ) : (
                <>
                  <path d={linePointsToPath(ppcCurve)} className={`${curveClass} ${accentCurveClass}`} />
                  <circle
                    cx={allocationPointX}
                    cy={allocationPointY}
                    r="8"
                    className={`${markerStrokeClass} ${pointMarkerClass}`}
                  />
                  <line
                    x1={allocationPointX}
                    y1={CHART.height - CHART.margin.bottom}
                    x2={allocationPointX}
                    y2={allocationPointY}
                    className={`${gridLineClass} ${dashedClass}`}
                  />
                  <line
                    x1={CHART.margin.left}
                    y1={allocationPointY}
                    x2={allocationPointX}
                    y2={allocationPointY}
                    className={`${gridLineClass} ${dashedClass}`}
                  />
                  <text x={allocationPointX + 8} y={allocationPointY - 10} className={chartSmallLabelClass}>
                    当前组合
                  </text>
                  <text x={allocationPointX} y={CHART.height - CHART.margin.bottom + 22} textAnchor="middle" className={chartSmallLabelClass}>
                    消费品
                  </text>
                  <text x={CHART.margin.left - 10} y={allocationPointY + 4} textAnchor="end" className={chartSmallLabelClass}>
                    资本品
                  </text>
                  <text x={allocationScales.xScale(62)} y={allocationScales.yScale(capitalGoodsFromConsumerGoods(62) + 8)} className={chartLabelClass}>
                    PPC 雏形
                  </text>

                  {hoveredMetric === "allocation-opp" ? (
                    <>
                      <circle
                        cx={previousPointX}
                        cy={previousPointY}
                        r="7"
                        className="fill-[rgba(31,42,55,0.72)] stroke-white [stroke-width:2]"
                      />
                      <line
                        x1={previousPointX}
                        y1={previousPointY}
                        x2={allocationPointX}
                        y2={previousPointY}
                        className="[stroke:var(--accent)] [stroke-width:4] [stroke-dasharray:8_6]"
                      />
                      <line
                        x1={allocationPointX}
                        y1={previousPointY}
                        x2={allocationPointX}
                        y2={allocationPointY}
                        className="[stroke:#c64861] [stroke-width:4] [stroke-dasharray:8_6]"
                      />
                    </>
                  ) : null}
                </>
              )}

              {hoveredMetric === "scarcity-output" && step === "scarcity" ? (
                <g className="pointer-events-none">
                  <circle
                    cx={scarcityInputX}
                    cy={scarcityOutputY}
                    r="10"
                    className="fill-[var(--accent)] stroke-white [stroke-width:3]"
                  />
                  <line
                    x1={CHART.margin.left}
                    y1={scarcityOutputY}
                    x2={scarcityInputX}
                    y2={scarcityOutputY}
                    className="[stroke:var(--accent)] [stroke-width:4] [stroke-dasharray:8_6]"
                  />
                </g>
              ) : null}

              {hoveredMetric === "allocation-consumer" && step === "allocation" ? (
                <g className="pointer-events-none">
                  <line
                    x1={allocationPointX}
                    y1={CHART.height - CHART.margin.bottom}
                    x2={allocationPointX}
                    y2={allocationPointY}
                    className="[stroke:var(--accent)] [stroke-width:4] [stroke-dasharray:8_6]"
                  />
                  <circle
                    cx={allocationPointX}
                    cy={allocationPointY}
                    r="10"
                    className="fill-[var(--accent)] stroke-white [stroke-width:3]"
                  />
                </g>
              ) : null}

              {hoveredMetric === "allocation-capital" && step === "allocation" ? (
                <g className="pointer-events-none">
                  <line
                    x1={CHART.margin.left}
                    y1={allocationPointY}
                    x2={allocationPointX}
                    y2={allocationPointY}
                    className="[stroke:var(--accent)] [stroke-width:4] [stroke-dasharray:8_6]"
                  />
                  <circle
                    cx={allocationPointX}
                    cy={allocationPointY}
                    r="10"
                    className="fill-[var(--accent)] stroke-white [stroke-width:3]"
                  />
                </g>
              ) : null}
            </svg>
          )}

          <div className="mt-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics}</div>
          </div>
        </section>
      </main>
    </div>
  );
}
