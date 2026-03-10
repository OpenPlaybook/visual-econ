const SVG_NS = "http://www.w3.org/2000/svg";

export const CHART = {
  width: 620,
  height: 430,
  margin: { top: 24, right: 24, bottom: 58, left: 72 },
};

export function createSvgElement(tag, attributes = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return node;
}

export function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function linePointsToPath(points) {
  return points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
}

export function areaPointsToPath(points) {
  return `${linePointsToPath(points)} Z`;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function round(value, decimals = 2) {
  return Number(value.toFixed(decimals));
}

export function makeScale(domainMin, domainMax, rangeMin, rangeMax) {
  const domainSpan = domainMax - domainMin;
  const rangeSpan = rangeMax - rangeMin;
  return (value) => rangeMin + ((value - domainMin) / domainSpan) * rangeSpan;
}

export function drawAxes(svg, { xMax, yMax, xLabel, yLabel, gridLines = 5 }) {
  const { width, height, margin } = CHART;
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const xScale = makeScale(0, xMax, margin.left, margin.left + plotWidth);
  const yScale = makeScale(0, yMax, height - margin.bottom, margin.top);

  for (let i = 0; i <= gridLines; i += 1) {
    const xValue = (xMax / gridLines) * i;
    const yValue = (yMax / gridLines) * i;

    const vertical = createSvgElement("line", {
      x1: xScale(xValue),
      y1: margin.top,
      x2: xScale(xValue),
      y2: height - margin.bottom,
      class: "grid-line",
    });
    svg.appendChild(vertical);

    const horizontal = createSvgElement("line", {
      x1: margin.left,
      y1: yScale(yValue),
      x2: width - margin.right,
      y2: yScale(yValue),
      class: "grid-line",
    });
    svg.appendChild(horizontal);

    if (i < gridLines) {
      const xText = createSvgElement("text", {
        x: xScale(xValue),
        y: height - margin.bottom + 22,
        class: "small-label",
        "text-anchor": "middle",
      });
      xText.textContent = round(xValue, 0);
      svg.appendChild(xText);

      const yText = createSvgElement("text", {
        x: margin.left - 14,
        y: yScale(yValue) + 4,
        class: "small-label",
        "text-anchor": "end",
      });
      yText.textContent = round(yValue, 0);
      svg.appendChild(yText);
    }
  }

  svg.appendChild(
    createSvgElement("line", {
      x1: margin.left,
      y1: height - margin.bottom,
      x2: width - margin.right,
      y2: height - margin.bottom,
      class: "axis",
    }),
  );

  svg.appendChild(
    createSvgElement("line", {
      x1: margin.left,
      y1: height - margin.bottom,
      x2: margin.left,
      y2: margin.top,
      class: "axis",
    }),
  );

  const xText = createSvgElement("text", {
    x: margin.left + plotWidth / 2,
    y: height - 16,
    class: "label",
    "text-anchor": "middle",
  });
  xText.textContent = xLabel;
  svg.appendChild(xText);

  const yText = createSvgElement("text", {
    x: 24,
    y: margin.top + plotHeight / 2,
    class: "label",
    transform: `rotate(-90 24 ${margin.top + plotHeight / 2})`,
    "text-anchor": "middle",
  });
  yText.textContent = yLabel;
  svg.appendChild(yText);

  return { xScale, yScale, plotWidth, plotHeight };
}

export function appendPath(svg, points, className) {
  const path = createSvgElement("path", {
    d: linePointsToPath(points),
    class: className,
  });
  svg.appendChild(path);
  return path;
}

export function appendArea(svg, points, className) {
  const path = createSvgElement("path", {
    d: areaPointsToPath(points),
    class: className,
  });
  svg.appendChild(path);
  return path;
}

export function appendText(svg, x, y, text, className = "label", anchor = "start") {
  const node = createSvgElement("text", { x, y, class: className, "text-anchor": anchor });
  node.textContent = text;
  svg.appendChild(node);
  return node;
}

export function appendCircle(svg, cx, cy, className, r = 6) {
  const node = createSvgElement("circle", { cx, cy, r, class: className });
  svg.appendChild(node);
  return node;
}

export function appendGuideLine(svg, x1, y1, x2, y2, className = "grid-line dashed") {
  const line = createSvgElement("line", { x1, y1, x2, y2, class: className });
  svg.appendChild(line);
  return line;
}

export function withDebounce(callback, wait = 80) {
  let timeoutId = null;
  return (...args) => {
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => callback(...args), wait);
  };
}
