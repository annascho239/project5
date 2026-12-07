// The explore page: one page, four screens (sky form, explore, learn, play), so what the player typed
// stays in memory the whole time and never goes into a web address or storage. Rules and data live in the
// modules imported here; this file connects them to the screens and manages focus and the Back button.

import { loadCatalog } from "./game-levels.js";
import { mountGame } from "./game-view.js";
import { buildPlayableLevel, quickAssess } from "./game-pool.js";
import { learnRows, loadStarFacts } from "./learn-facts.js";
import { aroundRows, loadBorders } from "./learn-around.js";
import { buildChartModel, loadFigureStars } from "./learn-chart.js";
import { mountLearnChart } from "./learn-chart-view.js";
import { describeMoment } from "./memory.js";
import { mountMemoryForm } from "./memory-form.js";
import { mountSkyMap } from "./sky-map.js";
import { compassName, visibleConstellations } from "./sky-engine.js";

const TITLES = {
  memory: "Outer Orbit — Explore a night sky",
  explore: "Your sky — Outer Orbit",
  learn: "Learn — Outer Orbit",
  play: "Play — Outer Orbit",
};
const DIFFICULTY_ORDER = { Easy: 0, Medium: 1, Hard: 2 };

const $ = (selector) => document.querySelector(selector);
const views = {
  memory: $("#view-memory"),
  explore: $("#view-explore"),
  learn: $("#view-learn"),
  play: $("#view-play"),
};
const loadStatus = $("#load-status");

const escapeText = (text) => {
  const span = document.createElement("span");
  span.textContent = text;
  return span.innerHTML;
};
const clean = (text) => (text || "").replace(/\s+/g, " ").trim();
const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

// Everything the player has chosen, in memory only.
const session = {
  memory: null, // the resolved memory, once Explore constellations has been pressed
  sky: [], // constellations at least partly above the horizon then
  assessments: new Map(), // id → playability verdict (a property of the constellation, never of the sky)
  bests: new Map(), // id → fewest launches that filled it this session
  learned: new Set(), // ids whose Learn screen has been opened this session
  instant: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  mode: "map", // how "Your sky" is shown: "map" or "list"
};
let starTable = null; // rows of [hip, right ascension, declination, magnitude], loaded when first needed
let skyMap = null;
const skyById = new Map(); // id → the sky entry for this memory
let catalog = null;
let figureStars = null; // data for the Learn page star chart; the page works without it
let adjacency = null; // id → neighbouring ids, for the Around it tab; the page works without it
let learnTrail = []; // constellations already visited on the way to this Learn page, oldest first
let currentLearnId = null; // the constellation the Learn page is showing
let starFacts = null;
let current = null; // the view now showing
let gameHandle = null;
let memoryForm = null;
let returnTo = null; // the card button to focus when coming back to the list

function names(id) {
  const properties = catalog.info.get(id);
  const latin = clean(properties.name);
  return { latin, english: clean(properties.en) || latin };
}

function assess(id) {
  if (!session.assessments.has(id)) session.assessments.set(id, quickAssess(id, catalog));
  return session.assessments.get(id);
}

/* ---------- Showing a view ---------- */

function show(view, id = null, { push = true, trail } = {}) {
  if (view !== "memory" && !session.memory) view = "memory";
  if ((view === "learn" || view === "play") && !(id && catalog.info.has(id))) view = "explore";
  if (view === "play") {
    if (!assess(id).playable) view = "learn"; // every constellation is playable today; this guards the rule, not the sky
  }

  if (current === "play" && view !== "play" && gameHandle) {
    gameHandle.destroy();
    gameHandle = null;
  }
  for (const [name, element] of Object.entries(views)) element.hidden = name !== view;
  const previous = current;
  current = view;
  document.title = TITLES[view];

  // The constellations opened one after another through neighbour buttons. Learn offers a way back along
  // this trail; any other way of arriving (a card, the map, leaving Learn) starts a fresh one.
  learnTrail = view === "learn" ? [...(trail ?? [])] : [];

  if (push && !(history.state && history.state.view === view && history.state.id === id)) {
    history.pushState({ view, id, trail: learnTrail }, ""); // kept in the history so the browser's Back button agrees
  }

  window.scrollTo(0, 0); // before focusing, so a restored focus can scroll its own card into view

  if (view === "memory") {
    if (previous !== null) memoryForm.focusHeading(); // not on first load: leave focus where the browser put it
  } else if (view === "explore") {
    renderExplore();
    focusAfterReturn(previous);
  } else if (view === "learn") {
    session.learned.add(id); // opening Learn counts as learning, for now
    renderLearn(id);
    $("#learn-heading").focus({ preventScroll: true });
  } else if (view === "play") mountPlay(id);
}

function focusAfterReturn(previous) {
  if (session.mode === "map" && skyMap) {
    if (previous && previous !== "explore" && returnTo && skyMap.getSelected() === returnTo.id && skyMap.focusSheetAction(returnTo.action)) return;
    $("#explore-heading").focus({ preventScroll: true });
    return;
  }
  if (previous && previous !== "explore" && returnTo) {
    const button = $(`#explore-groups button[data-id="${CSS.escape(returnTo.id)}"][data-action="${returnTo.action}"]`);
    if (button) {
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: "center" });
      return;
    }
  }
  $("#explore-heading").focus({ preventScroll: true });
}

/* ---------- The explore list ---------- */

function entryFor(skyItem) {
  return { ...skyItem, ...names(skyItem.id), assessment: assess(skyItem.id) };
}

function positionText(entry) {
  if (entry.status === "partial") return `${entry.starsAbove} of ${entry.starCount} stars above the horizon`;
  return `about ${Math.round(entry.center.altitude)}° up, ${compassName(entry.center.azimuth)}`;
}

// What the player has done with a constellation. A constellation is discovered once it has been both
// played and learned about. Visibility in the sky does not matter: every constellation can be played.
function progressFor(id) {
  const best = session.bests.get(id) ?? null;
  const learned = session.learned.has(id);
  const played = best != null;
  return { best, played, learned, discovered: played && learned, goldLine: played };
}

// The note on a card or sheet that says how far along a constellation is.
function progressNote({ best, played, learned, discovered }) {
  if (discovered) return `✓ Discovered: played in ${plural(best, "launch", "launches")} and learned about`;
  if (played) return `✓ Played in ${plural(best, "launch", "launches")}. Learn about it to discover it.`;
  if (learned) return "✓ Learned about. Play it to discover it.";
  return "";
}

function cardMarkup(entry) {
  const { id, english, latin, assessment } = entry;
  const progress = progressFor(id);
  const best = progress.best;
  const sub = english !== latin ? `<p class="card-sub">${escapeText(latin)}</p>` : "";
  const chips = [
    `<span class="chip">${plural(entry.starCount, "star")}</span>`,
    `<span class="chip">${assessment.difficulty}</span>`,
    `<span class="chip">${escapeText(positionText(entry))}</span>`,
  ].join("");
  let note = "";
  if (progress.played || progress.learned) note = `<p class="card-note card-done">${escapeText(progressNote(progress))}</p>`;

  const playButton = `<button class="button button-primary" type="button" data-action="play" data-id="${escapeText(id)}" aria-label="Play ${escapeText(english)}">${best != null ? "Play again" : "Play"}</button>`;
  return `
    <li class="constellation-card">
      <div>
        <h4>${escapeText(english)}</h4>
        ${sub}
        <p class="card-meta">${chips}</p>
        ${note}
      </div>
      <div class="card-actions">
        ${playButton}
        <button class="button" type="button" data-action="learn" data-id="${escapeText(id)}" aria-label="Learn about ${escapeText(english)}">Learn</button>
      </div>
    </li>`;
}

function groupMarkup({ id, title, note, entries, empty }) {
  const cards = entries.length
    ? `<ul class="constellation-list">${entries.map((entry) => cardMarkup(entry)).join("")}</ul>`
    : `<p class="group-note">${escapeText(empty)}</p>`;
  return `
    <section class="group" aria-labelledby="${id}">
      <h3 id="${id}">${escapeText(title)} (${entries.length})</h3>
      <p class="group-note">${escapeText(note)}</p>
      ${cards}
    </section>`;
}

function renderExplore() {
  const { memory } = session;
  const moment = describeMoment(memory.instant, memory.place.timezone);
  const inView = session.sky.map(entryFor);
  const byName = (a, b) => a.english.localeCompare(b.english);
  const easiestFirst = (a, b) => DIFFICULTY_ORDER[a.assessment.difficulty] - DIFFICULTY_ORDER[b.assessment.difficulty] || a.starCount - b.starCount || byName(a, b);
  const full = inView.filter((e) => e.status === "full").sort(easiestFirst);
  const partial = inView.filter((e) => e.status === "partial").sort(easiestFirst);

  $("#explore-summary").textContent =
    `${memory.place.label}, ${moment.dateText} at ${moment.timeText} (${moment.zoneText}). These constellations were above the horizon at that moment.`;
  const discovered = inView.filter((e) => progressFor(e.id).discovered).length;
  $("#explore-counts").textContent =
    `${discovered} of ${inView.length} discovered. ${full.length} fully above the horizon and ${partial.length} partly above it. You can play and learn about all of them.`;
  if (skyMap) skyMap.refresh();
  $("#explore-groups").innerHTML = [
    groupMarkup({
      id: "group-full", title: "Fully above the horizon", entries: full,
      note: "Every star was up. Easier ones come first.",
      empty: "None.",
    }),
    groupMarkup({
      id: "group-partial", title: "Partly above the horizon", entries: partial,
      note: "Only some of their stars were up at that moment, but you can still play and learn about them.",
      empty: "None.",
    }),
  ].join("");
}

$("#explore-groups").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  returnTo = { id: button.dataset.id, action: button.dataset.action };
  show(button.dataset.action === "play" ? "play" : "learn", button.dataset.id);
});

/* ---------- The map and the list ---------- */

function describeForMap(id) {
  const entry = skyById.get(id);
  const { english, latin } = names(id);
  const assessment = assess(id);
  const playable = assessment.playable;
  return {
    english,
    latin,
    status: entry.status,
    starCount: entry.starCount,
    playable,
    difficulty: assessment.difficulty,
    positionText: positionText(entry),
    reason: assessment.reason,
    ...progressFor(id),
    note: progressNote(progressFor(id)),
  };
}

function setMode(mode) {
  session.mode = mode;
  $("#sky-map-panel").hidden = mode !== "map";
  $("#explore-groups").hidden = mode !== "list";
  $("#show-map").setAttribute("aria-pressed", String(mode === "map"));
  $("#show-list").setAttribute("aria-pressed", String(mode === "list"));
  if (mode === "map" && skyMap) skyMap.refresh();
}
$("#show-map").addEventListener("click", () => setMode("map"));
$("#show-list").addEventListener("click", () => setMode("list"));

async function loadStarTable() {
  const document_ = await (await fetch("data/stars-compact.json")).json();
  return document_.stars;
}

/* ---------- Learn ---------- */

function renderLearn(id) {
  const { memory } = session;
  const { english, latin } = names(id);
  const entry = session.sky.find((item) => item.id === id);
  const moment = describeMoment(memory.instant, memory.place.timezone);

  $("#learn-heading").textContent = english === latin ? english : `${english} (${latin})`;
  $("#learn-lede").textContent = `What the star catalog says, and where it sat in the sky over ${memory.place.label} on ${moment.dateText} at ${moment.timeText}.`;
  const rows = learnRows(id, catalog, starFacts, {
    observer: { latitude: memory.place.latitude, longitude: memory.place.longitude },
    date: memory.instant,
    timeZone: memory.place.timezone,
  });
  $("#learn-facts").replaceChildren(
    ...rows.flatMap(([name, value]) => {
      const term = document.createElement("dt");
      term.textContent = name;
      const detail = document.createElement("dd");
      detail.textContent = value;
      return [term, detail];
    }),
  );
  // The star chart is an extra: if its data could not be loaded, the facts still show without it.
  const chartModel = figureStars ? buildChartModel(id, catalog, figureStars) : null;
  $("#learn-chart").hidden = !chartModel;
  if (chartModel) mountLearnChart($("#learn-chart"), chartModel);

  renderAround(id, chartModel);
  selectLearnTab("facts"); // every constellation opens on the Facts tab

  // After following a neighbour, a small button leads back to the constellation we came from.
  currentLearnId = id;
  const cameFrom = learnTrail[learnTrail.length - 1];
  $("#learn-back-trail").hidden = !cameFrom;
  if (cameFrom) {
    const previousName = names(cameFrom).english;
    $("#learn-back-trail").textContent = `← Back to ${previousName}`;
    $("#learn-back-trail").setAttribute("aria-label", `Back to ${previousName}, the constellation you were learning about`);
  }

  const canPlay = assess(id).playable;
  $("#learn-play").hidden = !canPlay;
  $("#learn-play").dataset.id = id;
  $("#learn-play").setAttribute("aria-label", `Play ${english}`);
}

// The "Around it" tab: where it is, when to see it, its named stars, its neighbours, and other names.
// Each neighbour is a button that opens that constellation's Learn page.
function renderAround(id, chartModel) {
  const rows = aroundRows(id, catalog, adjacency, chartModel);
  $("#learn-around").replaceChildren(
    ...rows.flatMap((row) => {
      const term = document.createElement("dt");
      term.textContent = row.label;
      const detail = document.createElement("dd");
      if (row.neighbours) {
        detail.className = "neighbour-list";
        for (const neighbour of row.neighbours) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "neighbour-chip";
          button.dataset.id = neighbour.id;
          button.textContent = neighbour.english;
          button.setAttribute("aria-label", `Learn about ${neighbour.english}, a neighbour of ${names(id).english}`);
          detail.append(button);
        }
        if (row.neighbours.length === 0) detail.textContent = "None listed in the catalog.";
      } else {
        detail.textContent = row.text;
      }
      return [term, detail];
    }),
  );
}

$("#learn-around").addEventListener("click", (event) => {
  const chip = event.target.closest(".neighbour-chip");
  if (!chip) return;
  returnTo = { id: chip.dataset.id, action: "learn" };
  show("learn", chip.dataset.id, { trail: [...learnTrail, currentLearnId] });
});

$("#learn-back-trail").addEventListener("click", () => {
  const previous = learnTrail[learnTrail.length - 1];
  if (previous) show("learn", previous, { trail: learnTrail.slice(0, -1) });
});

// Facts / Around it tabs: click or arrow keys switch; only the selected tab is in the Tab order.
function selectLearnTab(name, { focus = false } = {}) {
  for (const tabName of ["facts", "around"]) {
    const selected = tabName === name;
    const tab = $(`#tab-${tabName}`);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $(`#learn-${tabName}`).hidden = !selected;
    if (selected && focus) tab.focus();
  }
}
for (const tabName of ["facts", "around"]) $(`#tab-${tabName}`).addEventListener("click", () => selectLearnTab(tabName));
$(".learn-tabs").addEventListener("keydown", (event) => {
  const order = ["facts", "around"];
  const current = order.find((name) => $(`#tab-${name}`).getAttribute("aria-selected") === "true");
  let next = null;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") next = order[(order.indexOf(current) + 1) % order.length];
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = order[(order.indexOf(current) + order.length - 1) % order.length];
  else if (event.key === "Home") next = order[0];
  else if (event.key === "End") next = order[order.length - 1];
  if (!next) return;
  event.preventDefault();
  selectLearnTab(next, { focus: true });
});

$("#learn-play").addEventListener("click", () => show("play", $("#learn-play").dataset.id));
$("#learn-back").addEventListener("click", () => show("explore"));
$("#learn-back-top").addEventListener("click", () => show("explore"));

/* ---------- Play ---------- */

function mountPlay(id) {
  const level = buildPlayableLevel(id, catalog);
  gameHandle = mountGame(views.play, {
    levels: [level],
    picker: false,
    nextLevel: false,
    bests: session.bests,
    winFacts: null,
    winActions: [
      { id: "back", label: "Back to constellations" },
      { id: "learn", label: "Learn about it" },
    ],
    onAction: (action) => {
      if (action === "back") show("explore");
      else if (action === "learn") show("learn", id);
    },
    instant: session.instant,
    onInstantChange: (value) => { session.instant = value; },
    headingTag: "h2",
    eyebrow: "Star Launcher",
    leadingHtml: '<nav class="top-nav" aria-label="Game"><button type="button" class="link-button" data-action="back">← Back to constellations</button></nav>',
  });
  gameHandle.focusBoard();
}

$("#edit-memory").addEventListener("click", () => show("memory"));

/* ---------- Starting out ---------- */

async function startExploring(memory) {
  session.memory = memory;
  session.sky = visibleConstellations(
    catalog.lines,
    { latitude: memory.place.latitude, longitude: memory.place.longitude },
    memory.instant,
  ).filter((item) => item.status !== "none");
  skyById.clear();
  session.sky.forEach((item) => skyById.set(item.id, entryFor(item)));
  returnTo = null;

  // The map needs the star table (about 126 KB). If it cannot be loaded, the list still works.
  if (!skyMap) {
    try {
      starTable = starTable || (await loadStarTable());
      skyMap = mountSkyMap($("#sky-map-panel"), {
        lines: catalog.lines,
        stars: starTable,
        describe: describeForMap,
        onAction: (id, action) => {
          returnTo = { id, action };
          show(action === "play" ? "play" : "learn", id);
        },
      });
    } catch {
      setMode("list");
      $("#show-map").hidden = true;
    }
  }
  if (skyMap) {
    skyMap.setSky({ observer: { latitude: memory.place.latitude, longitude: memory.place.longitude }, date: memory.instant, entries: session.sky });
    setMode(session.mode);
  }
  show("explore");
}

window.addEventListener("popstate", (event) => {
  const state = event.state || { view: "memory", id: null };
  show(state.view, state.id, { push: false, trail: state.trail });
});

async function start() {
  try {
    [catalog, starFacts] = await Promise.all([loadCatalog(), loadStarFacts()]);
  } catch {
    loadStatus.textContent = "The constellation data could not be loaded. Reload the page to try again.";
    loadStatus.dataset.tone = "error";
    return;
  }
  try {
    figureStars = await loadFigureStars();
  } catch {
    figureStars = null;
  }
  try {
    adjacency = await loadBorders();
  } catch {
    adjacency = null;
  }
  loadStatus.hidden = true;
  memoryForm = mountMemoryForm(views.memory, { onExplore: startExploring });
  setMode("map");
  history.replaceState({ view: "memory", id: null }, "");
  show("memory", null, { push: false });
}

start();
