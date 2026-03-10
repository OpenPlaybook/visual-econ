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
  demandShift: document.querySelector("#demandShift"),
  demandShiftValue: document.querySelector("#demandShiftValue"),
  supplyShift: document.querySelector("#supplyShift"),
  supplyShiftValue: document.querySelector("#supplyShiftValue"),
  interventionType: document.querySelector("#interventionType"),
  policyPrice: document.querySelector("#policyPrice"),
  policyPriceValue: document.querySelector("#policyPriceValue"),
  reset: document.querySelector("#resetSd"),
};

const outputs = {
  price: document.querySelector("#equilibriumPrice"),
  quantity: document.querySelector("#equilibriumQuantity"),
  dwl: document.querySelector("#dwlValue"),
  feedback: document.querySelector("#sdFeedback"),
  chart: document.querySelector("#sdChart"),
};

const baseline = {
  demandShift: 0,
  supplyShift: 0,
  interventionType: "none",
  policyPrice: 55,
};

const params = {
  demandIntercept: 88,
  demandSlope: 0.9,
  supplyIntercept: 18,
  supplySlope: 0.7,
};

function demandPrice(q, shift) {
  return params.demandIntercept + shift - params.demandSlope * q;
}

function supplyPrice(q, shift) {
  return params.supplyIntercept + shift + params.supplySlope * q;
}

function demandQuantity(p, shift) {
  return (params.demandIntercept + shift - p) / params.demandSlope;
}

function supplyQuantity(p, shift) {
  return (p - (params.supplyIntercept + shift)) / params.supplySlope;
}

function equilibrium(shiftD, shiftS) {
  const q = (params.demandIntercept + shiftD - params.supplyIntercept - shiftS) / (params.demandSlope + params.supplySlope);
  return { q, p: demandPrice(q, shiftD) };
}

function triangleArea(base, height) {
  return 0.5 * Math.max(base, 0) * Math.max(height, 0);
}

function render() {
  const demandShift = Number(controls.demandShift.value);
  const supplyShift = Number(controls.supplyShift.value);
  const interventionType = controls.interventionType.value;
  const policyPrice = Number(controls.policyPrice.value);
  const eq = equilibrium(demandShift, supplyShift);

  controls.demandShiftValue.textContent = demandShift > 0 ? `+${demandShift}` : `${demandShift}`;
  controls.supplyShiftValue.textContent = supplyShift > 0 ? `+${supplyShift}` : `${supplyShift}`;
  controls.policyPriceValue.textContent = policyPrice;
  outputs.price.textContent = round(eq.p).toFixed(2);
  outputs.quantity.textContent = round(eq.q).toFixed(2);

  let actualPrice = eq.p;
  let actualQuantity = eq.q;
  let interventionMessage = "市场当前处于均衡状态，Total Surplus 最大化，实现 Allocative Efficiency。";
  let shortageOrSurplus = 0;
  let quantityLabel = "实际交易量 = 均衡数量。";

  if (interventionType === "floor" && policyPrice > eq.p) {
    actualPrice = policyPrice;
    actualQuantity = Math.max(0, Math.min(demandQuantity(policyPrice, demandShift), supplyQuantity(policyPrice, supplyShift)));
    shortageOrSurplus = Math.max(0, supplyQuantity(policyPrice, supplyShift) - demandQuantity(policyPrice, demandShift));
    interventionMessage = `价格下限高于均衡价格，市场出现过剩（Surplus）${round(shortageOrSurplus)}。交易量下降，社会总剩余流失。`;
    quantityLabel = `在 Price Floor 下，真正成交量由需求方决定，因此 Q_actual = Q_demand @ floor。`;
  } else if (interventionType === "ceiling" && policyPrice < eq.p) {
    actualPrice = policyPrice;
    actualQuantity = Math.max(0, Math.min(demandQuantity(policyPrice, demandShift), supplyQuantity(policyPrice, supplyShift)));
    shortageOrSurplus = Math.max(0, demandQuantity(policyPrice, demandShift) - supplyQuantity(policyPrice, supplyShift));
    interventionMessage = `价格上限低于均衡价格，市场出现短缺（Shortage）${round(shortageOrSurplus)}。交易量下降，产生 Deadweight Loss。`;
    quantityLabel = `在 Price Ceiling 下，真正成交量由供给方决定，因此 Q_actual = Q_supply @ ceiling。`;
  } else if (interventionType !== "none") {
    interventionMessage = "当前政策价格并未真正约束市场，结果仍停留在原均衡附近。";
  }

  const demandAtActual = demandPrice(actualQuantity, demandShift);
  const supplyAtActual = supplyPrice(actualQuantity, supplyShift);
  const dwl = interventionType === "none" ? 0 : 0.5 * Math.abs(eq.q - actualQuantity) * Math.abs(demandAtActual - supplyAtActual);
  const cs = triangleArea(actualQuantity, demandPrice(0, demandShift) - actualPrice);
  const ps = triangleArea(actualQuantity, actualPrice - supplyPrice(0, supplyShift));
  outputs.dwl.textContent = round(dwl).toFixed(2);
  outputs.feedback.textContent = `${interventionMessage} ${quantityLabel} 当前 Consumer Surplus ≈ ${round(cs)}，Producer Surplus ≈ ${round(ps)}。`;

  clearNode(outputs.chart);
  const { xScale, yScale } = drawAxes(outputs.chart, {
    xMax: 100,
    yMax: 100,
    xLabel: "Q (Quantity)",
    yLabel: "P (Price)",
  });

  const demandPoints = [];
  const supplyPoints = [];
  for (let q = 0; q <= 100; q += 2) {
    demandPoints.push({ x: xScale(q), y: yScale(demandPrice(q, demandShift)) });
    supplyPoints.push({ x: xScale(q), y: yScale(supplyPrice(q, supplyShift)) });
  }

  appendPath(outputs.chart, demandPoints, "curve curve-demand");
  appendPath(outputs.chart, supplyPoints, "curve curve-supply");
  appendText(outputs.chart, xScale(6), yScale(demandPrice(6, demandShift) + 4), "Demand", "label");
  appendText(outputs.chart, xScale(72), yScale(supplyPrice(72, supplyShift) - 4), "Supply", "label");

  const eqX = xScale(eq.q);
  const eqY = yScale(eq.p);
  appendCircle(outputs.chart, eqX, eqY, "equilibrium-point", 7);
  appendGuideLine(outputs.chart, eqX, yScale(0), eqX, eqY);
  appendGuideLine(outputs.chart, xScale(0), eqY, eqX, eqY);
  appendText(outputs.chart, eqX + 10, eqY - 12, "Equilibrium", "small-label");

  const actualX = xScale(actualQuantity);
  const actualY = yScale(actualPrice);
  const demandInterceptY = yScale(demandPrice(0, demandShift));
  const supplyInterceptY = yScale(supplyPrice(0, supplyShift));

  const csArea = [
    { x: xScale(0), y: demandInterceptY },
    { x: actualX, y: yScale(demandPrice(actualQuantity, demandShift)) },
    { x: actualX, y: actualY },
    { x: xScale(0), y: actualY }
  ];

  const psArea = [
    { x: xScale(0), y: supplyInterceptY },
    { x: actualX, y: actualY },
    { x: actualX, y: yScale(supplyPrice(actualQuantity, supplyShift)) },
    { x: xScale(0), y: supplyInterceptY }
  ];

  appendArea(outputs.chart, csArea, "zone-fill-cs");
  appendArea(outputs.chart, psArea, "zone-fill-ps");

  if (dwl > 0.01) {
    const dwlArea = [
      { x: actualX, y: yScale(demandAtActual) },
      { x: actualX, y: yScale(supplyAtActual) },
      { x: eqX, y: eqY },
    ];
    appendArea(outputs.chart, dwlArea, "zone-fill-dwl");
    appendText(outputs.chart, actualX + 16, yScale((demandAtActual + supplyAtActual) / 2), "DWL", "small-label");
  }

  if (interventionType !== "none") {
    appendGuideLine(outputs.chart, xScale(0), actualY, xScale(100), actualY, "axis dashed");
    appendText(outputs.chart, xScale(1), actualY - 10, interventionType === "floor" ? "Price Floor" : "Price Ceiling", "small-label");
    appendGuideLine(outputs.chart, actualX, yScale(0), actualX, actualY, "axis dashed");
    appendText(outputs.chart, actualX + 8, yScale(6), "Q_actual", "small-label");
    if (shortageOrSurplus > 0) {
      const altQuantity =
        interventionType === "floor"
          ? demandQuantity(policyPrice, demandShift)
          : demandQuantity(policyPrice, demandShift);
      const opposingQuantity =
        interventionType === "floor"
          ? supplyQuantity(policyPrice, supplyShift)
          : supplyQuantity(policyPrice, supplyShift);
      appendGuideLine(outputs.chart, xScale(Math.max(0, altQuantity)), yScale(0), xScale(Math.max(0, altQuantity)), actualY, "grid-line dashed");
      appendGuideLine(outputs.chart, xScale(Math.max(0, opposingQuantity)), yScale(0), xScale(Math.max(0, opposingQuantity)), actualY, "grid-line dashed");
    }
  }

  appendText(outputs.chart, xScale(8), yScale(eq.p + 10), "CS", "label");
  appendText(outputs.chart, xScale(8), yScale(eq.p - 14), "PS", "label");
  appendText(outputs.chart, actualX + 10, actualY + 16, `P=${round(actualPrice)}, Q=${round(actualQuantity)}`, "small-label");
}

const debouncedRender = withDebounce(render);

Object.values(controls).forEach((control) => {
  if (control instanceof HTMLElement && control !== controls.reset) {
    control.addEventListener("input", debouncedRender);
    control.addEventListener("change", debouncedRender);
  }
});

controls.reset.addEventListener("click", () => {
  controls.demandShift.value = baseline.demandShift;
  controls.supplyShift.value = baseline.supplyShift;
  controls.interventionType.value = baseline.interventionType;
  controls.policyPrice.value = baseline.policyPrice;
  render();
});

render();
