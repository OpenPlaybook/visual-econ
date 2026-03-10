import {
  CHART,
  appendCircle,
  appendGuideLine,
  appendPath,
  appendText,
  clamp,
  clearNode,
  createSvgElement,
  drawAxes,
  round,
  withDebounce,
} from "./utils.js";

const controls = {
  curveType: document.querySelector("#curveType"),
  resourceLevel: document.querySelector("#resourceLevel"),
  resourceLevelValue: document.querySelector("#resourceLevelValue"),
  pointMode: document.querySelector("#pointMode"),
  pointX: document.querySelector("#pointX"),
  pointXValue: document.querySelector("#pointXValue"),
  reset: document.querySelector("#resetPpc"),
};

const outputs = {
  classification: document.querySelector("#ppcClassification"),
  opportunityCost: document.querySelector("#ppcOpportunityCost"),
  feedback: document.querySelector("#ppcFeedback"),
  chart: document.querySelector("#ppcChart"),
};

const baseline = {
  curveType: "constant",
  resourceLevel: 100,
  pointMode: "frontier",
  pointX: 40,
};

let dragState = {
  active: false,
};

function frontierY(curveType, resourceLevel, x) {
  const max = resourceLevel;
  const safeX = clamp(x, 0, max);
  if (curveType === "constant") {
    return max - safeX;
  }
  return Math.sqrt(Math.max(0, max ** 2 - safeX ** 2));
}

function slopeAt(curveType, resourceLevel, x) {
  const safeX = clamp(x, 1, resourceLevel - 1);
  if (curveType === "constant") {
    return -1;
  }
  const y = frontierY(curveType, resourceLevel, safeX);
  return -(safeX / Math.max(y, 0.001));
}

function getPoint(mode, curveType, resourceLevel, x) {
  const frontier = frontierY(curveType, resourceLevel, x);
  if (mode === "inside") {
    return { x, y: frontier * 0.68, classification: "Inefficient" };
  }
  if (mode === "outside") {
    return { x, y: frontier + resourceLevel * 0.16, classification: "Unattainable" };
  }
  return { x, y: frontier, classification: "Productively Efficient" };
}

function inferModeFromPoint(curveType, resourceLevel, x, y) {
  const frontier = frontierY(curveType, resourceLevel, x);
  const tolerance = resourceLevel * 0.04;
  if (Math.abs(y - frontier) <= tolerance) return "frontier";
  if (y < frontier) return "inside";
  return "outside";
}

function dataFromPointer(event) {
  const rect = outputs.chart.getBoundingClientRect();
  const relativeX = ((event.clientX - rect.left) / rect.width) * CHART.width;
  const relativeY = ((event.clientY - rect.top) / rect.height) * CHART.height;
  const plotWidth = CHART.width - CHART.margin.left - CHART.margin.right;
  const plotHeight = CHART.height - CHART.margin.top - CHART.margin.bottom;

  const rawX = ((relativeX - CHART.margin.left) / plotWidth) * 130;
  const rawY = ((CHART.height - CHART.margin.bottom - relativeY) / plotHeight) * 130;

  return {
    x: clamp(rawX, 0, Number(controls.resourceLevel.value)),
    y: clamp(rawY, 0, 130),
  };
}

function syncFromDraggedPoint(event) {
  const curveType = controls.curveType.value;
  const resourceLevel = Number(controls.resourceLevel.value);
  const { x, y } = dataFromPointer(event);
  const mode = inferModeFromPoint(curveType, resourceLevel, x, y);

  controls.pointX.value = String(Math.round(x));
  controls.pointMode.value = mode;
  render();
}

function render() {
  const curveType = controls.curveType.value;
  const resourceLevel = Number(controls.resourceLevel.value);
  const pointMode = controls.pointMode.value;
  const pointX = Number(controls.pointX.value);
  const point = getPoint(pointMode, curveType, resourceLevel, pointX);
  const frontier = frontierY(curveType, resourceLevel, pointX);
  const slope = slopeAt(curveType, resourceLevel, pointX);
  const opportunityCost = Math.abs(slope);

  controls.resourceLevelValue.textContent = resourceLevel;
  controls.pointXValue.textContent = pointX;
  outputs.classification.textContent = point.classification;
  outputs.opportunityCost.textContent = `${round(opportunityCost)} units of Good B`;

  let message = `当前为了多生产 1 单位 Good A，大约需要放弃 ${round(opportunityCost)} 单位 Good B。`;
  if (pointMode === "frontier") {
    message +=
      " 这个点位于 PPC 曲线上，说明资源被充分利用，因此具备 Productive Efficiency；但它是否 Allocatively Efficient，还要看社会真正想要哪一种产出组合。你也可以直接拖动图上的点来观察分类如何变化。";
  } else if (pointMode === "inside") {
    message += " 这个点落在曲线内部，说明资源闲置或配置不当，属于 Inefficient。";
  } else {
    message += " 这个点位于曲线之外，说明以当前资源和技术水平还无法实现，属于 Unattainable。";
  }
  outputs.feedback.textContent = message;

  clearNode(outputs.chart);
  const { xScale, yScale } = drawAxes(outputs.chart, {
    xMax: 130,
    yMax: 130,
    xLabel: "Good A",
    yLabel: "Good B",
  });

  const points = [];
  for (let x = 0; x <= resourceLevel; x += 2) {
    points.push({ x: xScale(x), y: yScale(frontierY(curveType, resourceLevel, x)) });
  }
  appendPath(outputs.chart, points, "curve curve-ppc");

  const pointSvgX = xScale(point.x);
  const pointSvgY = yScale(point.y);
  appendGuideLine(outputs.chart, pointSvgX, yScale(0), pointSvgX, pointSvgY);
  appendGuideLine(outputs.chart, xScale(0), pointSvgY, pointSvgX, pointSvgY);
  const marker = appendCircle(outputs.chart, pointSvgX, pointSvgY, "point-marker draggable-point", 8);
  appendText(outputs.chart, pointSvgX + 12, pointSvgY - 12, point.classification);
  marker.style.cursor = "grab";

  appendText(outputs.chart, xScale(resourceLevel) - 10, yScale(2), "Economic Growth ↑", "small-label", "end");

  if (curveType === "constant") {
    const growthLine = createSvgElement("line", {
      x1: xScale(0),
      y1: yScale(100),
      x2: xScale(100),
      y2: yScale(0),
      class: "grid-line dashed",
    });
    outputs.chart.appendChild(growthLine);
  }

  appendText(outputs.chart, CHART.margin.left, CHART.margin.top - 8, curveType === "constant" ? "Constant Opportunity Cost" : "Increasing Opportunity Cost");
  appendText(outputs.chart, pointSvgX + 12, pointSvgY + 18, `A=${round(point.x, 0)}, B=${round(point.y, 0)}`, "small-label");

  if (pointMode !== "frontier") {
    const frontierPointY = yScale(frontier);
    appendCircle(outputs.chart, pointSvgX, frontierPointY, "equilibrium-point", 5);
    appendText(outputs.chart, pointSvgX + 10, frontierPointY - 10, "Frontier reference", "small-label");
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
  controls.curveType.value = baseline.curveType;
  controls.resourceLevel.value = baseline.resourceLevel;
  controls.pointMode.value = baseline.pointMode;
  controls.pointX.value = baseline.pointX;
  render();
});

outputs.chart.addEventListener("pointerdown", (event) => {
  dragState.active = true;
  outputs.chart.setPointerCapture(event.pointerId);
  syncFromDraggedPoint(event);
});

outputs.chart.addEventListener("pointermove", (event) => {
  if (!dragState.active) return;
  syncFromDraggedPoint(event);
});

outputs.chart.addEventListener("pointerup", (event) => {
  dragState.active = false;
  outputs.chart.releasePointerCapture(event.pointerId);
});

outputs.chart.addEventListener("pointerleave", () => {
  dragState.active = false;
});

render();
