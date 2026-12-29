# Pension Valuation Simulator

A one-page calculator for a final salary pension plan with one participant. It works out normal cost, accrued liability, fund and unfunded liability year by year, and updates as you type.

Live site: https://pension-valuation-simulator.vercel.app

## What it does

- **Three cost methods:** Individual Level Premium (ILP), Projected Unit Credit (PUC) and Entry Age Normal (EAN)
- **Four scenarios:** expected salary growth, a one-time salary shock, a change of assumptions and early retirement
- **Two mortality and interest bases:** Illustrative Life Table at 6% and 7%
- Charts, year-by-year tables, worked steps, a sensitivity table and the formulas behind each method
- An Excel download with your own inputs and live formulas
- A link that keeps your inputs, saved cases, and a dark and a light theme

## Run it locally

There is no build step. Serve the folder and open http://127.0.0.1:8123:

```
python -m http.server 8123 --bind 127.0.0.1
```

Opening `index.html` directly works for the calculator, but not for the Excel download.

## Publishing

Every push to `main` is published to the live site by Vercel.

## Files

| File | Purpose |
|---|---|
| `engine.js` | All calculations and input checks, independent of the page |
| `app.js` | Inputs, results, charts and panels |
| `excel.js` | Fills the workbook in the browser for the download |
| `multi-method-valuation.xlsx` | Workbook template with the same calculations |
| `index.html`, `style.css` | Page and styles |
| `prism-light.webp`, `prism-dark.webp` | Background light of the two themes |
| `katex/` | KaTeX, used for the formulas (MIT license, see `katex/LICENSE`) |

## Notes

Mortality rates come from Bowers et al. (1997), *Actuarial Mathematics*. The simulator was made for study and is not actuarial advice.
