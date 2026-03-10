import { withDebounce } from "./utils.js";

const presetSelect = document.querySelector("#gamePreset");
const resetButton = document.querySelector("#resetGame");
const matrixInputs = document.querySelector("#matrixInputs");
const matrixRoot = document.querySelector("#gameMatrix");
const dominantLabel = document.querySelector("#dominantStrategyLabel");
const nashLabel = document.querySelector("#nashLabel");
const feedback = document.querySelector("#gameFeedback");

const labels = {
  rows: ["Cooperate", "Defect"],
  cols: ["Cooperate", "Defect"],
};

const baseline = [
  [{ a: 4, b: 4 }, { a: 1, b: 5 }],
  [{ a: 5, b: 1 }, { a: 2, b: 2 }],
];

const prisoners = [
  [{ a: 3, b: 3 }, { a: 0, b: 5 }],
  [{ a: 5, b: 0 }, { a: 1, b: 1 }],
];

let state = JSON.parse(JSON.stringify(baseline));

function cloneMatrix(matrix) {
  return JSON.parse(JSON.stringify(matrix));
}

function bestResponses(matrix) {
  const result = {
    a: Array.from({ length: 2 }, () => Array(2).fill(false)),
    b: Array.from({ length: 2 }, () => Array(2).fill(false)),
  };

  for (let col = 0; col < 2; col += 1) {
    const top = matrix[0][col].a;
    const bottom = matrix[1][col].a;
    const max = Math.max(top, bottom);
    for (let row = 0; row < 2; row += 1) {
      if (matrix[row][col].a === max) result.a[row][col] = true;
    }
  }

  for (let row = 0; row < 2; row += 1) {
    const left = matrix[row][0].b;
    const right = matrix[row][1].b;
    const max = Math.max(left, right);
    for (let col = 0; col < 2; col += 1) {
      if (matrix[row][col].b === max) result.b[row][col] = true;
    }
  }

  return result;
}

function dominantStrategy(matrix, player) {
  if (player === "A") {
    const firstBetter = matrix[0][0].a >= matrix[1][0].a && matrix[0][1].a >= matrix[1][1].a;
    const secondBetter = matrix[1][0].a >= matrix[0][0].a && matrix[1][1].a >= matrix[0][1].a;
    if (firstBetter && (!secondBetter || matrix[0][0].a > matrix[1][0].a || matrix[0][1].a > matrix[1][1].a)) return labels.rows[0];
    if (secondBetter && (!firstBetter || matrix[1][0].a > matrix[0][0].a || matrix[1][1].a > matrix[0][1].a)) return labels.rows[1];
    return null;
  }

  const firstBetter = matrix[0][0].b >= matrix[0][1].b && matrix[1][0].b >= matrix[1][1].b;
  const secondBetter = matrix[0][1].b >= matrix[0][0].b && matrix[1][1].b >= matrix[1][0].b;
  if (firstBetter && (!secondBetter || matrix[0][0].b > matrix[0][1].b || matrix[1][0].b > matrix[1][1].b)) return labels.cols[0];
  if (secondBetter && (!firstBetter || matrix[0][1].b > matrix[0][0].b || matrix[1][1].b > matrix[1][0].b)) return labels.cols[1];
  return null;
}

function buildInputEditor() {
  matrixInputs.innerHTML = "";
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const wrapper = document.createElement("div");
      wrapper.className = "matrix-input";
      const label = document.createElement("label");
      label.textContent = `${labels.rows[row]} / ${labels.cols[col]}`;
      const input = document.createElement("input");
      input.value = `${state[row][col].a}, ${state[row][col].b}`;
      input.dataset.row = String(row);
      input.dataset.col = String(col);
      input.addEventListener(
        "input",
        withDebounce((event) => {
          const current = event.target;
          const [a, b] = current.value.split(",").map((item) => Number(item.trim()));
          if (Number.isFinite(a) && Number.isFinite(b)) {
            state[row][col] = { a, b };
            render();
          }
        }),
      );
      wrapper.append(label, input);
      matrixInputs.appendChild(wrapper);
    }
  }
}

function render() {
  const responses = bestResponses(state);
  const aDominant = dominantStrategy(state, "A");
  const bDominant = dominantStrategy(state, "B");
  const nashCells = [];

  matrixRoot.innerHTML = "";

  const corner = document.createElement("div");
  corner.className = "corner";
  corner.textContent = "A \\ B";
  matrixRoot.appendChild(corner);

  labels.cols.forEach((labelText) => {
    const label = document.createElement("div");
    label.className = "axis-label";
    label.textContent = labelText;
    matrixRoot.appendChild(label);
  });

  labels.rows.forEach((rowLabel, row) => {
    const axis = document.createElement("div");
    axis.className = "axis-label";
    axis.textContent = rowLabel;
    matrixRoot.appendChild(axis);

    for (let col = 0; col < 2; col += 1) {
      const cell = document.createElement("div");
      cell.className = "cell";

      const isNash = responses.a[row][col] && responses.b[row][col];
      if (isNash) {
        cell.classList.add("nash");
        nashCells.push(`${rowLabel} / ${labels.cols[col]}`);
      }

      const badge = document.createElement("div");
      badge.className = "cell-label";
      badge.textContent = `${rowLabel} / ${labels.cols[col]}`;

      const lineA = document.createElement("div");
      lineA.className = "payoff-line";
      lineA.innerHTML = `<span class="payoff-name">A</span><span class="payoff-value ${responses.a[row][col] ? "underlined" : ""}">${state[row][col].a}</span>`;

      const lineB = document.createElement("div");
      lineB.className = "payoff-line";
      lineB.innerHTML = `<span class="payoff-name">B</span><span class="payoff-value ${responses.b[row][col] ? "underlined" : ""}">${state[row][col].b}</span>`;

      cell.append(badge, lineA, lineB);
      matrixRoot.appendChild(cell);
    }
  });

  dominantLabel.textContent = [
    aDominant ? `A: ${aDominant}` : null,
    bDominant ? `B: ${bDominant}` : null,
  ]
    .filter(Boolean)
    .join(" | ") || "None";

  nashLabel.textContent = nashCells.join(", ") || "None";

  if (aDominant || bDominant) {
    feedback.textContent = `系统已按 Underlining Method 自动标出最佳响应。${aDominant ? `玩家 A 拥有占优策略：${aDominant}。` : ""}${bDominant ? ` 玩家 B 拥有占优策略：${bDominant}。` : ""}纳什均衡是双方都没有单方面偏离动机的位置。`;
  } else {
    feedback.textContent = "当前矩阵中没有明显的占优策略，但仍可能存在 Nash Equilibrium。观察同时被两位玩家下划线的格子，就是稳定策略组合。";
  }
}

function applyPreset(name) {
  state = cloneMatrix(name === "prisoners" ? prisoners : baseline);
  buildInputEditor();
  render();
}

presetSelect.addEventListener("change", () => {
  applyPreset(presetSelect.value);
});

resetButton.addEventListener("click", () => {
  presetSelect.value = "baseline";
  applyPreset("baseline");
});

buildInputEditor();
render();
