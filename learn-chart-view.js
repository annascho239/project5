// Draws the Learn page's star chart (from learn-chart.js) as SVG and handles choosing a star.
// Every star is a button: Tab to reach it, Enter or Space to choose it, Escape to clear. The chosen star's
// facts appear in the card under the chart, which is a polite live region so screen readers hear them.

import { CHART, starInfo } from "./learn-chart.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const HIT_RADIUS = 16; // a tap or click anywhere this close to a star chooses it, even for faint ones
const HINT = "Tap or press a star to see what the catalog says about it.";

function svg(tag, attributes = {}, text = null) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text != null) element.textContent = text;
  return element;
}

// Fills `container` with the chart and its info card. Returns { select(index|null), selected(), destroy() }.
export function mountLearnChart(container, model) {
  container.replaceChildren();

  const chart = svg("svg", {
    class: "chart-svg",
    viewBox: `0 0 ${CHART.width} ${CHART.height}`,
    role: "group",
    "aria-label": model.description,
  });

  const lineLayer = svg("g", { class: "chart-links" });
  for (const [a, b] of model.links) {
    const from = model.stars[a];
    const to = model.stars[b];
    lineLayer.append(svg("line", { x1: from.x, y1: from.y, x2: to.x, y2: to.y }));
  }
  chart.append(lineLayer);

  const starLayer = svg("g", { class: "chart-stars" });
  const nodes = model.stars.map((star) => {
    const group = svg("g", {
      class: "chart-star",
      role: "button",
      tabindex: 0,
      "aria-pressed": "false",
      "aria-label": star.magnitude == null ? star.label : `${star.label}, magnitude ${star.magnitude}`,
      "data-index": star.index,
    });
    group.append(
      svg("circle", { class: "chart-hit", cx: star.x, cy: star.y, r: Math.max(HIT_RADIUS, star.radius) }),
      svg("circle", { class: "chart-glow", cx: star.x, cy: star.y, r: star.radius * 2 }),
      svg("circle", { class: "chart-dot", cx: star.x, cy: star.y, r: star.radius }),
      svg("circle", { class: "chart-ring", cx: star.x, cy: star.y, r: star.radius + 5 }),
    );
    // The label's place is decided in the model, so resting labels never overlap.
    const label = svg("text", {
      class: "chart-label",
      x: star.labelX,
      y: star.labelY,
      "text-anchor": star.labelAnchor,
    }, star.hasName ? star.name : star.label);
    label.setAttribute("data-rest", star.showLabel ? "true" : "false");
    group.append(label);
    starLayer.append(group);
    return group;
  });
  chart.append(starLayer);

  const info = document.createElement("div");
  info.className = "chart-info";
  info.setAttribute("role", "status");
  info.setAttribute("aria-live", "polite");

  container.append(chart, info);

  let selectedIndex = null;

  function renderInfo() {
    info.replaceChildren();
    if (selectedIndex == null) {
      const hint = document.createElement("p");
      hint.className = "chart-hint";
      hint.textContent = HINT;
      info.append(hint);
      return;
    }
    const { title, lines } = starInfo(model, selectedIndex);
    const heading = document.createElement("h3");
    heading.textContent = title;
    info.append(heading, ...lines.map((line) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = line;
      return paragraph;
    }));
  }

  function select(index) {
    selectedIndex = index;
    nodes.forEach((node, i) => {
      const chosen = i === index;
      node.setAttribute("aria-pressed", String(chosen));
      node.classList.toggle("is-selected", chosen);
    });
    chart.dataset.selected = index == null ? "" : String(index);
    renderInfo();
  }

  chart.addEventListener("click", (event) => {
    const node = event.target.closest(".chart-star");
    if (!node) { select(null); return; } // a click on empty space clears the choice
    const index = Number(node.dataset.index);
    select(index === selectedIndex ? null : index);
  });
  chart.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selectedIndex != null) { select(null); return; }
    if (event.key !== "Enter" && event.key !== " ") return;
    const node = event.target.closest(".chart-star");
    if (!node) return;
    event.preventDefault();
    const index = Number(node.dataset.index);
    select(index === selectedIndex ? null : index);
  });

  select(null);
  return { select, selected: () => selectedIndex, destroy: () => container.replaceChildren() };
}
