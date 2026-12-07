![Outer Orbit logo](images/logo.png)

# Outer Orbit

Anna Cho
AET 330T AI Explorations, Fall 2026
December 7, 2026

Try it: https://annascho239.github.io/project5/ (use a desktop browser)
Repository: https://github.com/annascho239/project5

![A Learn page for Orion: facts on the left, a tappable star chart on the right](images/learn-page.png)

*The Learn page for Orion, with the sky seen from Austin, Texas at 9 PM on January 1, 2025.*

## Overview

Outer Orbit is a web app for exploring the night sky and learning the constellations by playing them. You choose a place and a moment, see which constellations were above the horizon, read about any of them, and then play it: aim a ball that bounces off pegs and light every star in the constellation in as few launches as you can. It is for anyone curious about the sky, with no astronomy knowledge needed. I built it because I wanted people to remember a constellation's real shape because they played it, not because they memorized it.

## Goals

**Experience goals.** My pitch was for Inner Orbit, a wallpaper maker: you entered up to five meaningful people, places, or memories, and they became stars in a personal constellation that you could download as a wallpaper. The experience goal was a calm, playful, personal keepsake. After the pitch I changed direction (see Process). The final experience goal is curiosity and discovery: you should feel like you are looking up from a place and a moment you chose, and leave remembering the shape of a constellation. A constellation counts as discovered only once you have both played it and learned about it.

**Technical goals.** From the pitch, which still hold: one path from input to result that works reliably, shared rules instead of special cases, no accounts or server, and what the user types stays in the page. New goals after the change: show the real sky for any place and time, generate a fair game level from every constellation's real shape, and make all 88 constellations playable on a desktop screen.

## Starting point and tech stack

I started from scratch; the repository began with only the project template. The app is plain HTML, CSS, and JavaScript modules with no framework and no server. Canvas draws the sky map and the game board, and SVG draws the Learn page's star chart. I chose plain code so each part stays small enough to test and explain.

- **Star and constellation data:** the d3-celestial data files (stars from the Extended Hipparcos Compilation, constellation names, lines, and borders from IAU charts). I chose them because they are real, free, and bundled with the site, so the page needs no data service.
- **Luxon** handles time zones, so a time typed for a place is read as that place's local time.
- **Open-Meteo Geocoding** turns a place name into coordinates and a time zone. It is the only network call.
- **GitHub Pages** hosts the site.
- **AI tool:** Claude Code (Claude Sonnet 5.5). I used it to investigate, propose options, write and test code, and draft documents, while I made the decisions.

## Design

The look is a night-sky interface: a midnight-blue base with electric-violet and coral accents, soft glows, and clean system type. These rules come from my pitch. I kept them consistent by defining the colors once as shared tokens in the stylesheets and building every screen (map, Learn, game) from the same cards, buttons, and chips. The logo is a small star orbiting a central ring, which is also the front page's Enter button.

![The sky map for Austin, Texas, with Orion selected](images/sky-map.png)

*The sky map. You drag to look around, zoom, and tap a constellation to Play or Learn about it.*

**Interaction design.** On the map you drag to look around and tap a constellation. On a Learn page you tap a star to see its name and brightness, switch between Facts and Around it, and tap a neighbouring constellation to hop to it, with a small button to hop back. In the game you drag on the board to aim and release to launch, or use the arrow keys and Space. Everything works from the keyboard and the game has an option to show results instantly instead of animating.

**Desktop-first layout.** I made the project desktop-only late in the process. The game board is a fixed 800 by 600 landscape, and the Learn page puts the facts on the left and the chart on the right so it fits on one screen without scrolling.

![Orion as a game level](images/game-level.png)

*Orion as a level: 23 stars to light and invented pegs to bounce off. The red dot is the launcher.*

## How the system works

![A diagram of how the parts connect](images/diagram-system.png)

*Bundled data feeds the sky engine; the player's place and time go through it to the Explore screen, which opens Learn pages and the game.*

When you enter a place and a time, the page asks Open-Meteo for the place's coordinates and time zone. The **sky engine** then works out, for every constellation, whether it is fully, partly, or not above the horizon and where it sits. The **Explore** screen shows the result as a sky map or a list. From there you open **Learn**, which builds its facts from the same bundled data, or **Play**, which builds a game level from the constellation's real shape.

**The core loop.** You aim and launch a ball. A physics engine moves it in fixed time steps at a steady speed with no gravity. It bounces off the walls and the pegs, and any star it touches lights up. The launch ends when the ball leaves the bottom of the board. When every star is lit, the level is won and your launch count is recorded for the session. A constellation becomes discovered once it has been both played and learned about. All of this lives in the page's memory only and is never saved or sent anywhere.

**Keeping it lean.** Decisions live in one place each. The sky maths, the Learn facts, and the game rules are pure modules with no page code in them, which made them easy to test. The chart on a Learn page and the game level come from one shared layout function, so they always agree. Whether a constellation is playable is decided by rules in code, never by a hand-kept list, so changing a rule changed all 88 constellations at once.

## Process and key decisions

The project had three stages. In Phase 2 (Nov 2–9) I built the original wallpaper maker and proved the core path: a memory with a place and time, a real sky for that place and moment, and a 1179 by 2556 PNG. I tested it on my iPhone 15 Pro and it looked good. On Nov 16 I redirected the project into a game and then an explorer, which became the sky map, Learn pages, and play. From Nov 30 to Dec 6 I refined it into the final desktop version and renamed it Outer Orbit.

1. **Pivot from wallpaper to game and explorer (Nov 16).** The alternative was to keep polishing the wallpaper maker. I chose a launcher game built on real constellations because it gave people a reason to keep going and used the strongest part of the project, the real star data and sky maths. The cost was giving up the personal keepsake. The wallpaper maker is still in the repository but is not linked from the front page.
2. **Playability by rule, not by list (Nov 16, extended Dec 6).** At first only 48 of the 88 constellations passed the rules; the rest were too big or too crowded for a phone board. On desktop I wanted all 88. The alternatives were to leave the dense ones learn-only, or to merge stars that sit almost on top of each other. I instead sized each level's stars to fit its closest pair, and let the ball pass through stars smaller than itself so tight clusters like Hydra's cannot shield one another. All 88 are now playable.
3. **No bounce limit (reversed Dec 6).** On Nov 16 I limited a launch to 8 bounces, after measuring that with no limit a single perfect shot could clear a level. On Dec 6 I reversed it, because dense constellations need long paths. The measured effect was that perfect-shot clears rose from 12 to 23 levels, so small levels became easier. I accepted that trade.
4. **Learn pages use only data I already had (Dec 6).** The Agent proposed adding history and mythology for each constellation, sourced from outside. I redirected it: I did not want another source, only more useful data. Learn pages now show the star chart, neighbours from the border data, where and when to see the constellation, named stars, and names in other languages. I also cut a quiz, a "show it in my sky" button, and deep-sky objects, which the catalog cannot place reliably in a constellation.
5. **Rename and desktop only (Dec 6).** As the project became an explorer, "Inner Orbit" no longer fit. I renamed it Outer Orbit and designed for desktop only, which let me use a wider board and a two-column Learn page.

The Studio director approved these changes.

## Testing and results

I verified the project with browser test pages in the `tests/` folder, run in headless Chrome. They cover the sky maths, the game physics, the playability rule for all 88 constellations, the Learn facts, neighbours and star chart for all 88, and the explorer's full flow including keyboard use and a narrow screen. I also looked at screenshots of dense and sparse constellations after each major change.

The checks found real problems. After removing the bounce limit, a long shot sank slightly into a gap between a star and a peg, so I changed the physics to settle contacts in several passes. After making every constellation playable, an explorer test failed because it still assumed some were learn-only. That change had been pushed without that test being re-run; the Agent caught the failure on its next run and rewrote the test. Some tests still fail only in headless Chrome: two animation-timing checks, a resize check, and an older wallpaper-maker test. They fail the same way on the earlier code, so they are not from my changes.

**Peer review.** At the Nov 30 peer review, I got feedback that the interactive sky map and the game direction were better than what I had started with. That matched the direction I had chosen, so I kept building on the map and the game.

**Against my goals.** All 88 constellations are playable and learnable, the page shows the real sky for any place and time, and nothing a user types is stored or sent beyond the place search. The Learn page fits on one screen on a desktop. The pitch's stretch goals were all about the wallpaper maker and were not built after the change, although the game's "show results instantly" option serves the same need as reduced motion. Left unfinished: the quiz, "show it in my sky", written history for each constellation, and a phone layout. I only tested in Chrome.

## Reflection

**What I learned.** I learned a lot about building with AI, including how to use credits reasonably: deciding what to ask for, checking what comes back, and choosing where a change is worth the cost. On the code side, the biggest lesson was that putting rules in code instead of in hand-kept lists let me go from 48 playable constellations to 88 with one change, and reversing the bounce limit was cheap for the same reason.

**What I would do differently.** I would re-run every test after every change. A test I had not re-run caught a mistake late, after the change was already pushed.

**Where it could go next.** I could turn this into a stronger data visualization, building on the real star data and the sky map. I could also finish what I cut: the quiz and the "show it in my sky" button.

## Credits and sources

- **d3-celestial 0.7.35** by Olaf Frohn, BSD-3-Clause: star data, constellation names, lines, and borders, star names, and the all-sky map used by the wallpaper maker. https://github.com/ofrohn/d3-celestial
- **Extended Hipparcos Compilation (XHIP)**, Anderson and Francis, 2012: the stellar source behind d3-celestial's star data. https://arxiv.org/abs/1108.4971
- **IAU constellation charts**, as adjusted by the d3-celestial author: constellation names and lines.
- **D3 3.5.17**, BSD-3-Clause: required by d3-celestial. https://github.com/d3/d3
- **Luxon 3.7.2**, MIT: time zones and local-time handling. https://github.com/moment/luxon
- **Open-Meteo Geocoding API**, with **GeoNames** data (CC BY 4.0): place search. https://open-meteo.com/en/docs/geocoding-api and https://www.geonames.org/
- **Fonts:** the visitor's system fonts. No font files are bundled.
- **AI tool:** Claude Code with Claude Sonnet 5.5 (Anthropic) assisted with research, code, tests, and drafting. I made the decisions and verified the results.
- **Code I wrote or directed:** everything else, including the sky engine, game, Learn pages, derived data files (made by scripts in `tools/`), logo, and screenshots.

Full license texts for the bundled libraries are in `vendor/licenses/`, and details are in `vendor/THIRD_PARTY.md`.
