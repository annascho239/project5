// The star chart on a constellation's Learn page: what the figure looks like, and what the catalog says about
// each star in it. Pure: no DOM, no network (the one data file is loaded by the caller). The shape comes from
// layoutFigure in game-levels.js, so the chart matches the level a player launches into. Every fact is read
// from the vendored catalog data or computed from it; nothing is invented.

import { layoutFigure } from "./game-levels.js";
import { starLabel } from "./learn-facts.js";

export const FIGURE_STARS_PATH = "data/figure-stars.json";

// The chart is drawn on this flat canvas; the constellation is fitted inside the margins, keeping its proportions.
export const CHART = Object.freeze({
  width: 640,
  height: 400,
  region: Object.freeze({ left: 50, right: 590, top: 50, bottom: 350 }),
  minRadius: 3.5,
  maxRadius: 11,
  maxLabels: 6, // named stars labelled at rest, brightest first; a selected star is always labelled
  labelCharWidth: 7.6, // estimated width of one label letter, to keep resting labels from overlapping
  labelHeight: 16,
});

// data/figure-stars.json: for each constellation, [ra, dec, magnitude, name, bayer, flamsteed, hip] per star
// (made by tools/make-figure-stars.py). Returned as id → Map of "ra,dec" → row, so rows join to chart stars exactly.
export async function loadFigureStars(path = FIGURE_STARS_PATH) {
  const document = await (await fetch(path)).json();
  return new Map(
    Object.entries(document.constellations).map(([id, rows]) => [id, new Map(rows.map((row) => [`${row[0]},${row[1]}`, row]))]),
  );
}

// Smaller magnitude is brighter. Dot radius grows with brightness, within fixed limits so faint stars stay tappable.
export function radiusFor(magnitude) {
  if (magnitude == null) return CHART.minRadius;
  const radius = CHART.minRadius + (5.5 - magnitude) * 1.1;
  return Math.max(CHART.minRadius, Math.min(CHART.maxRadius, Math.round(radius * 10) / 10));
}

// A plain-words reading of a magnitude (the naked-eye scale: about 6 is the faintest star in a very dark sky).
export function brightnessWord(magnitude) {
  if (magnitude == null) return "no brightness recorded";
  if (magnitude <= 1.5) return "one of the brightest stars in the whole sky";
  if (magnitude <= 3) return "bright";
  if (magnitude <= 4.5) return "medium, easy to see from a dark place";
  return "faint, hard to see without a very dark sky";
}

const ordinal = (n) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
};

// The chart as data: stars with position, size, and what the catalog says; links; and a text description.
export function buildChartModel(id, catalog, figureStars) {
  const polylines = catalog.lines.get(id);
  const properties = catalog.info.get(id);
  if (!polylines || !properties) throw new Error(`Unknown constellation "${id}".`);
  const rows = figureStars.get(id) || new Map();
  const genitive = (properties.gen || "").replace(/\s+/g, " ").trim();
  const title = (properties.en || properties.name || id).replace(/\s+/g, " ").trim();

  const layout = layoutFigure(polylines, CHART.region);
  const stars = layout.stars.map((position, index) => {
    const [ra, dec] = layout.points[index];
    const row = rows.get(`${ra},${dec}`);
    const magnitude = row && row[2] != null ? row[2] : null;
    const star = row && row[6] != null ? { name: row[3], bayer: row[4], flamsteed: row[5], hip: row[6] } : null;
    return {
      index,
      x: position.x,
      y: position.y,
      magnitude,
      radius: radiusFor(magnitude),
      name: star ? star.name : "",
      label: star ? starLabel(star, genitive) : "Unnamed star (not in the catalog)",
      hasName: Boolean(star && star.name),
    };
  });

  // Rank by brightness: 1 is the brightest; stars with equal magnitude share a rank. Unrecorded stars have none.
  const withMagnitude = stars.filter((star) => star.magnitude != null);
  for (const star of stars) {
    star.rank = star.magnitude == null ? null : 1 + withMagnitude.filter((other) => other.magnitude < star.magnitude).length;
    star.tied = star.rank != null && withMagnitude.filter((other) => other.magnitude === star.magnitude).length > 1;
  }

  // A label's possible places around its dot, in order of preference: above, below, right, left.
  // `box` is the rectangle the text covers, used to keep resting labels apart from each other and from dots.
  const textOf = (star) => (star.hasName ? star.name : star.label);
  function placements(star) {
    const width = textOf(star).length * CHART.labelCharWidth + 6;
    const gap = star.radius + 8;
    const place = (x, y, anchor) => {
      const left = anchor === "end" ? x - width : anchor === "start" ? x : x - width / 2;
      return { x, y, anchor, box: { left, right: left + width, top: y - CHART.labelHeight, bottom: y + 4 } };
    };
    return [
      place(star.x, star.y - gap, "middle"),
      place(star.x, star.y + gap + 8, "middle"),
      place(star.x + gap, star.y + 4, "start"),
      place(star.x - gap, star.y + 4, "end"),
    ];
  }
  const inside = (box) => box.left >= 4 && box.right <= CHART.width - 4 && box.top >= 4 && box.bottom <= CHART.height - 4;
  const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const dotBox = (star) => ({ left: star.x - star.radius, right: star.x + star.radius, top: star.y - star.radius, bottom: star.y + star.radius });

  // Every star gets its preferred place (used when a star is hovered or chosen).
  for (const star of stars) {
    const first = placements(star).find((p) => inside(p.box)) || placements(star)[0];
    star.labelX = first.x; star.labelY = first.y; star.labelAnchor = first.anchor; star.labelBox = first.box;
  }

  // Named stars labelled at rest: brightest first, each in the first place that fits without covering another
  // dot or an already chosen label, up to maxLabels. A star with no clear place is left unlabelled until chosen.
  const labelled = [];
  for (const star of stars.filter((s) => s.hasName).sort((a, b) => a.magnitude - b.magnitude || a.index - b.index)) {
    if (labelled.length >= CHART.maxLabels) break;
    const spot = placements(star).find((p) => inside(p.box)
      && !stars.some((other) => other !== star && overlaps(p.box, dotBox(other)))
      && !labelled.some((other) => overlaps(p.box, other.labelBox)));
    if (!spot) continue;
    star.labelX = spot.x; star.labelY = spot.y; star.labelAnchor = spot.anchor; star.labelBox = spot.box;
    labelled.push(star);
  }
  stars.forEach((star) => { star.showLabel = labelled.includes(star); });

  const brightest = withMagnitude.length ? stars.reduce((best, star) => (star.rank === 1 && (!best || star.index < best.index) ? star : best), null) : null;
  const description =
    `Star chart of ${title}: ${stars.length} ${stars.length === 1 ? "star" : "stars"} joined by ${layout.links.length} ${layout.links.length === 1 ? "line" : "lines"}.` +
    (brightest ? ` The brightest is ${brightest.label}.` : "") +
    " Press a star to see what the catalog says about it.";

  return { id, title, stars, links: layout.links, description, brightestIndex: brightest ? brightest.index : null, total: stars.length };
}

// What to say about one star when it is chosen: a title and short lines, all from the catalog data.
export function starInfo(model, index) {
  const star = model.stars[index];
  const lines = [];
  if (star.magnitude == null) {
    lines.push("The catalog has no brightness for this star.");
  } else {
    lines.push(`Brightness: magnitude ${star.magnitude} (${brightnessWord(star.magnitude)}). Smaller numbers are brighter.`);
    const ranked = model.stars.filter((other) => other.magnitude != null).length;
    if (ranked > 1) {
      lines.push(star.rank === 1 && !star.tied
        ? `The brightest of the ${ranked} stars in this pattern.`
        : `${star.tied ? "Tied for " : ""}${ordinal(star.rank)} brightest of the ${ranked} stars in this pattern.`);
    }
  }
  return { title: star.label, lines };
}
