import {
  appendArea,
  appendCircle,
  appendGuideLine,
  appendPath,
  appendText,
  clearNode,
  drawAxes,
  round,
  withDebounce,
} from "./utils.js";

const controls = {
  scenario: document.querySelector("#externalityScenario"),
  gap: document.querySelector("#externalityGap"),
  gapValue: document.querySelector("#externalityGapValue"),
  policyTool: document.querySelector("#policyTool"),
  policyMagnitude: document.querySelector("#policyMagnitude"),
  policyMagnitudeValue: document.querySelector("#policyMagnitudeValue"),
  reset: document.querySelector("#resetExternalities"),
};

const outputs = {
  marketQuantity: document.querySelector("#marketQuantity"),
  socialQuantity: document.querySelector("#socialQuantity"),
  dwl: document.querySelector("#externalityDwl"),
  feedback: document.querySelector("#externalityFeedback"),
  chart: document.querySelector("#externalityChart"),
};

const baseline = {
  scenario: "negative-production",
  gap: 10,
  policyTool: "none",
  policyMagnitude: 0,
};

const params = {
  demandIntercept: 84,
  demandSlope: 0.9,
  supplyIntercept: 12,
  supplySlope: 0.75,
};

function lineDown(intercept, slope, q) {
  return intercept - slope * q;
}

function lineUp(intercept, slope, q) {
  return intercept + slope * q;
}

function solve(interceptDown, slopeDown, interceptUp, slopeUp) {
  const q = (interceptDown - interceptUp) / (slopeDown + slopeUp);
  const p = interceptDown - slopeDown * q;
  return { q, p };
}

function triangleArea(base, height) {
  return 0.5 * Math.max(base, 0) * Math.max(height, 0);
}

function render() {
  const scenario = controls.scenario.value;
  const gap = Number(controls.gap.value);
  const policyTool = controls.policyTool.value;
  const policyMagnitude = Number(controls.policyMagnitude.value);

  controls.gapValue.textContent = gap;
  controls.policyMagnitudeValue.textContent = policyMagnitude;

  const isNegativeProduction = scenario === "negative-production";
  const policyApplicable =
    (isNegativeProduction && policyTool === "tax") ||
    (!isNegativeProduction && policyTool === "subsidy");
  const policyShift = policyApplicable ? policyMagnitude : 0;

  let marketEq;
  let socialEq;
  let policyEq = null;
  let message;

  clearNode(outputs.chart);
  const { xScale, yScale } = drawAxes(outputs.chart, {
    xMax: 100,
    yMax: 100,
    xLabel: "Q (Quantity)",
    yLabel: "P / Cost / Benefit",
  });

  const demandLine = [];
  const supplyLine = [];
  const socialLine = [];
  const privateLine = [];

  if (isNegativeProduction) {
    const demandIntercept = params.demandIntercept;
    const demandSlope = params.demandSlope;
    const mpcIntercept = params.supplyIntercept;
    const mpcSlope = params.supplySlope;
    const mscIntercept = mpcIntercept + gap;

    marketEq = solve(demandIntercept, demandSlope, mpcIntercept, mpcSlope);
    socialEq = solve(demandIntercept, demandSlope, mscIntercept, mpcSlope);

    const policyIntercept = mpcIntercept + (policyTool === "tax" ? policyShift : 0);
    policyEq = solve(demandIntercept, demandSlope, policyIntercept, mpcSlope);

    for (let q = 0; q <= 100; q += 2) {
      demandLine.push({ x: xScale(q), y: yScale(lineDown(demandIntercept, demandSlope, q)) });
      privateLine.push({ x: xScale(q), y: yScale(lineUp(mpcIntercept, mpcSlope, q)) });
      socialLine.push({ x: xScale(q), y: yScale(lineUp(mscIntercept, mpcSlope, q)) });
      if (policyTool === "tax") {
        supplyLine.push({ x: xScale(q), y: yScale(lineUp(policyIntercept, mpcSlope, q)) });
      }
    }

    message =
      policyTool === "tax"
        ? `当前通过 Pigouvian Tax 将 MPC 向上推近 MSC。税额越接近 ${gap}，市场数量越接近社会最优产量。`
        : policyTool === "subsidy"
          ? "当前场景是负外部性生产，课堂上通常需要用 Pigouvian Tax 而不是 Subsidy 来内生化社会成本。"
        : "当 MSC 高于 MPC 时，市场会生产过多。负外部性让私人决策低估了真实社会成本，于是出现过量生产与 Deadweight Loss。";
  } else {
    const mpbIntercept = params.demandIntercept - gap;
    const msbIntercept = params.demandIntercept;
    const demandSlope = params.demandSlope;
    const mscIntercept = params.supplyIntercept;
    const supplySlope = params.supplySlope;

    marketEq = solve(mpbIntercept, demandSlope, mscIntercept, supplySlope);
    socialEq = solve(msbIntercept, demandSlope, mscIntercept, supplySlope);

    const policyIntercept = mpbIntercept + (policyTool === "subsidy" ? policyShift : 0);
    policyEq = solve(policyIntercept, demandSlope, mscIntercept, supplySlope);

    for (let q = 0; q <= 100; q += 2) {
      privateLine.push({ x: xScale(q), y: yScale(lineDown(mpbIntercept, demandSlope, q)) });
      socialLine.push({ x: xScale(q), y: yScale(lineDown(msbIntercept, demandSlope, q)) });
      demandLine.push({ x: xScale(q), y: yScale(lineUp(mscIntercept, supplySlope, q)) });
      if (policyTool === "subsidy") {
        supplyLine.push({ x: xScale(q), y: yScale(lineDown(policyIntercept, demandSlope, q)) });
      }
    }

    message =
      policyTool === "subsidy"
        ? `当前通过 Subsidy 将 MPB 向上推近 MSB。补贴越接近 ${gap}，市场数量越接近社会最优产量。`
        : policyTool === "tax"
          ? "当前场景是正外部性消费，课堂上通常需要用 Subsidy 而不是 Tax 来把私人边际收益推近社会边际收益。"
        : "当 MSB 高于 MPB 时，市场会消费不足。正外部性意味着私人收益低估了真实社会收益，于是出现供给不足与 Deadweight Loss。";
  }

  const actualEq = policyTool === "none" ? marketEq : policyEq;
  const privateDwlHeight = isNegativeProduction
    ? lineUp(params.supplyIntercept + gap, params.supplySlope, marketEq.q) - lineDown(params.demandIntercept, params.demandSlope, marketEq.q)
    : lineDown(params.demandIntercept, params.demandSlope, marketEq.q) - lineUp(params.supplyIntercept, params.supplySlope, marketEq.q);
  const actualDwlHeight = isNegativeProduction
    ? lineUp(params.supplyIntercept + gap, params.supplySlope, actualEq.q) - lineDown(params.demandIntercept, params.demandSlope, actualEq.q)
    : lineDown(params.demandIntercept, params.demandSlope, actualEq.q) - lineUp(params.supplyIntercept, params.supplySlope, actualEq.q);
  const marketDwl = triangleArea(Math.abs(socialEq.q - marketEq.q), Math.abs(privateDwlHeight));
  const actualDwl = triangleArea(Math.abs(socialEq.q - actualEq.q), Math.abs(actualDwlHeight));
  const welfareGap = Math.max(0, marketDwl - actualDwl);

  outputs.marketQuantity.textContent = round(actualEq.q).toFixed(2);
  outputs.socialQuantity.textContent = round(socialEq.q).toFixed(2);
  outputs.dwl.textContent = round(actualDwl).toFixed(2);
  outputs.feedback.textContent = `${message} Socially Optimal Quantity 在 ${round(socialEq.q)} 附近。当前政策使 DWL 相比无干预减少约 ${round(welfareGap)}。`;

  if (isNegativeProduction) {
    appendPath(outputs.chart, demandLine, "curve curve-demand");
    appendPath(outputs.chart, privateLine, "curve curve-mpc");
    appendPath(outputs.chart, socialLine, "curve curve-msc");
    if (policyTool === "tax") appendPath(outputs.chart, supplyLine, "curve curve-ppc");

    appendText(outputs.chart, xScale(8), yScale(lineDown(params.demandIntercept, params.demandSlope, 8) + 2), "MSB = MPB", "label");
    appendText(outputs.chart, xScale(62), yScale(lineUp(params.supplyIntercept, params.supplySlope, 62) - 12), "MPC", "label");
    appendText(outputs.chart, xScale(62), yScale(lineUp(params.supplyIntercept + gap, params.supplySlope, 62) + 12), "MSC", "label");
    if (policyTool === "tax") appendText(outputs.chart, xScale(56), yScale(lineUp(params.supplyIntercept + policyShift, params.supplySlope, 56) - 8), "MPC + Tax", "small-label");
  } else {
    appendPath(outputs.chart, privateLine, "curve curve-demand");
    appendPath(outputs.chart, socialLine, "curve curve-msb");
    appendPath(outputs.chart, demandLine, "curve curve-supply");
    if (policyTool === "subsidy") appendPath(outputs.chart, supplyLine, "curve curve-ppc");

    appendText(outputs.chart, xScale(8), yScale(lineDown(params.demandIntercept - gap, params.demandSlope, 8) - 10), "MPB", "label");
    appendText(outputs.chart, xScale(8), yScale(lineDown(params.demandIntercept, params.demandSlope, 8) + 12), "MSB", "label");
    appendText(outputs.chart, xScale(66), yScale(lineUp(params.supplyIntercept, params.supplySlope, 66) - 6), "MSC = MPC", "label");
    if (policyTool === "subsidy") appendText(outputs.chart, xScale(14), yScale(lineDown(params.demandIntercept - gap + policyShift, params.demandSlope, 14) - 8), "MPB + Subsidy", "small-label");
  }

  const marketX = xScale(actualEq.q);
  const marketY = yScale(actualEq.p);
  const socialX = xScale(socialEq.q);
  const socialY = yScale(socialEq.p);
  appendCircle(outputs.chart, marketX, marketY, "equilibrium-point", 7);
  appendCircle(outputs.chart, socialX, socialY, "social-point", 7);
  appendGuideLine(outputs.chart, marketX, yScale(0), marketX, marketY);
  appendGuideLine(outputs.chart, socialX, yScale(0), socialX, socialY);
  appendText(outputs.chart, marketX + 8, marketY - 10, policyTool === "none" ? "Market Outcome" : "Policy Outcome", "small-label");
  appendText(outputs.chart, socialX + 8, socialY - 10, "Social Optimum", "small-label");

  const dwlArea = isNegativeProduction
    ? [
        { x: xScale(actualEq.q), y: yScale(lineDown(params.demandIntercept, params.demandSlope, actualEq.q)) },
        { x: xScale(actualEq.q), y: yScale(lineUp(params.supplyIntercept + gap, params.supplySlope, actualEq.q)) },
        { x: xScale(socialEq.q), y: yScale(socialEq.p) },
      ]
    : [
        { x: xScale(actualEq.q), y: yScale(lineDown(params.demandIntercept, params.demandSlope, actualEq.q)) },
        { x: xScale(actualEq.q), y: yScale(lineUp(params.supplyIntercept, params.supplySlope, actualEq.q)) },
        { x: xScale(socialEq.q), y: yScale(socialEq.p) },
      ];

  if (actualDwl > 0.01) {
    appendArea(outputs.chart, dwlArea, "zone-fill-ext");
    appendText(outputs.chart, xScale((actualEq.q + socialEq.q) / 2) + 8, yScale((actualEq.p + socialEq.p) / 2), "DWL", "small-label");
  }
}

const debouncedRender = withDebounce(render);

Object.values(controls).forEach((control) => {
  if (control instanceof HTMLElement && control !== controls.reset) {
    control.addEventListener("input", debouncedRender);
    control.addEventListener("change", debouncedRender);
  }
});

controls.reset.addEventListener("click", () => {
  controls.scenario.value = baseline.scenario;
  controls.gap.value = baseline.gap;
  controls.policyTool.value = baseline.policyTool;
  controls.policyMagnitude.value = baseline.policyMagnitude;
  render();
});

render();
