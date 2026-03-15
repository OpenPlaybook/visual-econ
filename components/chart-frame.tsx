import { CHART, getChartScales, round } from "./chart-utils";
import {
  axisClass,
  chartLabelClass,
  chartSmallLabelClass,
  gridLineClass,
} from "./ui-classes";

type ChartFrameProps = {
  xMax: number;
  yMax: number;
  xLabel: string;
  yLabel: string;
  gridLines?: number;
};

export function ChartFrame({
  xMax,
  yMax,
  xLabel,
  yLabel,
  gridLines = 5,
}: ChartFrameProps) {
  const { plotWidth, plotHeight, xScale, yScale } = getChartScales({ xMax, yMax });
  const ticks = Array.from({ length: gridLines + 1 }, (_, index) => index);

  return (
    <>
      {ticks.map((tick) => {
        const xValue = (xMax / gridLines) * tick;
        const yValue = (yMax / gridLines) * tick;

        return (
          <g key={`grid-${tick}`}>
            <line
              x1={xScale(xValue)}
              y1={CHART.margin.top}
              x2={xScale(xValue)}
              y2={CHART.height - CHART.margin.bottom}
              className={gridLineClass}
            />
            <line
              x1={CHART.margin.left}
              y1={yScale(yValue)}
              x2={CHART.width - CHART.margin.right}
              y2={yScale(yValue)}
              className={gridLineClass}
            />
            {tick < gridLines ? (
              <>
                <text
                  x={xScale(xValue)}
                  y={CHART.height - CHART.margin.bottom + 22}
                  className={chartSmallLabelClass}
                  textAnchor="middle"
                >
                  {round(xValue, 0)}
                </text>
                <text
                  x={CHART.margin.left - 14}
                  y={yScale(yValue) + 4}
                  className={chartSmallLabelClass}
                  textAnchor="end"
                >
                  {round(yValue, 0)}
                </text>
              </>
            ) : null}
          </g>
        );
      })}

      <line
        x1={CHART.margin.left}
        y1={CHART.height - CHART.margin.bottom}
        x2={CHART.width - CHART.margin.right}
        y2={CHART.height - CHART.margin.bottom}
        className={axisClass}
      />
      <line
        x1={CHART.margin.left}
        y1={CHART.height - CHART.margin.bottom}
        x2={CHART.margin.left}
        y2={CHART.margin.top}
        className={axisClass}
      />
      <text
        x={CHART.margin.left + plotWidth / 2}
        y={CHART.height - 16}
        className={chartLabelClass}
        textAnchor="middle"
      >
        {xLabel}
      </text>
      <text
        x={24}
        y={CHART.margin.top + plotHeight / 2}
        className={chartLabelClass}
        textAnchor="middle"
        transform={`rotate(-90 24 ${CHART.margin.top + plotHeight / 2})`}
      >
        {yLabel}
      </text>
    </>
  );
}
