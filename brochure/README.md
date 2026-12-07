# Outer Orbit brochure

A six-page, letter-size brochure laid out to match the UT Austin brochure template
(`09-17-V01-WSH_Brochure_8.5x11_TEMPLATE.pdf` in the project root).

- `Outer-Orbit-brochure.pdf` is the finished brochure.
- `brochure.html` is its source: one `<section class="page">` per page, on the template's 952 × 1232 grid.
- `assets/` holds the UT logos (cropped from the template) and screenshots of the app
  (the sky map for Austin, Texas at 9 PM on January 1, 2025; the Orion Learn page; the Orion game level).

## Rebuild the PDF

From the project root, start a local server and print the page with Chrome:

```
python3 -m http.server 8765
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer \
  --print-to-pdf=brochure/Outer-Orbit-brochure.pdf http://localhost:8765/brochure/brochure.html
```

## Notes

- The template's font (Myriad) is not installed here, so the brochure uses Helvetica Neue for big titles and Avenir Next for text.
- This is a rebuild of the template's look, not the original template file.
