# Sugarbush Signal

Maple sap weather outlook, production estimates, and a local field log. Serve the existing static pages with GitHub Pages or use `python3 -m http.server 8765` for local development. Open `index.html` for the desktop dashboard and `mobile.html` for the mobile dashboard.

## Forecast and field log

The outlook uses the overnight low preceding the daytime high. It is a check-the-buckets cue, not a claim about actual sap flow. GDD is displayed as seasonal context, not converted into syrup grade.

Open **Field log** once with a connection, wait for the offline-ready message, and bookmark it directly. Reopen that bookmark without a connection when needed. The forecast dashboard itself needs internet access. An earlier forecast must have been fetched for the same ZIP and date to appear beside the observed gallons. Each date and ZIP has one editable daily total; saving it again updates the total without replacing the original comparison. Zero explicitly means you checked. The log stays in that browser; export CSV before clearing site data or switching devices.

## Production estimate

In the desktop advanced view, 0 °Brix in the RO field skips reverse osmosis. Otherwise the target must be at least the raw sap Brix. The calculator uses a sugar mass balance and an approximate Brix-to-density conversion, then divides the remaining water by the entered evaporation rate. It assumes no sugar loss and excludes warm-up and finishing time. Fuel cost is optional and uses your own hourly rate. None of these estimates grades or verifies syrup.

## Tests

Run `node --test tests/model.test.js`. For a browser smoke test, load each dashboard, run a forecast, and open the field log. After the ready message appears, disable the network, reopen the log, save zero and then a measured value, reload, and export CSV. Bump the cache version in `field-log-sw.js` when changing its offline assets.
