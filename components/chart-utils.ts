export type Point = {
  x: number;
  y: number;
};

export type ScaleFn = (value: number) => number;

export const CHART = {
  width: 620,
  height: 430,
  margin: { top: 24, right: 24, bottom: 58, left: 72 },
} as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, decimals = 2): number {
  return Number(value.toFixed(decimals));
}

export function makeScale(
  domainMin: number,
  domainMax: number,
  rangeMin: number,
  rangeMax: number,
): ScaleFn {
  const domainSpan = domainMax - domainMin;
  const rangeSpan = rangeMax - rangeMin;

  return (value: number) => rangeMin + ((value - domainMin) / domainSpan) * rangeSpan;
}

export function getChartScales({
  xMax,
  yMax,
}: {
  xMax: number;
  yMax: number;
}): {
  plotWidth: number;
  plotHeight: number;
  xScale: ScaleFn;
  yScale: ScaleFn;
} {
  const plotWidth = CHART.width - CHART.margin.left - CHART.margin.right;
  const plotHeight = CHART.height - CHART.margin.top - CHART.margin.bottom;

  return {
    plotWidth,
    plotHeight,
    xScale: makeScale(0, xMax, CHART.margin.left, CHART.margin.left + plotWidth),
    yScale: makeScale(0, yMax, CHART.height - CHART.margin.bottom, CHART.margin.top),
  };
}

export function linePointsToPath(points: Point[]): string {
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
}

export function areaPointsToPath(points: Point[]): string {
  return `${linePointsToPath(points)} Z`;
}
