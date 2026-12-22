/* Shared Sugarbush Signal planning heuristics. No network or storage dependencies. */
(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.Sugarbush = model;
})(globalThis, function () {
  const FINISHED_BRIX = 66.9;
  const WATER_LB_PER_GAL = 8.34;
  // Approximate specific gravity for a sucrose solution near room temperature.
  const density = brix => WATER_LB_PER_GAL * (1 + brix / (258.6 - (brix / 258.2) * 227.1));

  function production({ rawGallons, sapBrix, roBrix, evaporationRate }) {
    if (![rawGallons, sapBrix, roBrix, evaporationRate].every(Number.isFinite) ||
      rawGallons < 0 || sapBrix <= 0 || sapBrix >= FINISHED_BRIX ||
      (roBrix !== 0 && (roBrix < sapBrix || roBrix > FINISHED_BRIX)) || evaporationRate <= 0) {
      return null;
    }
    const concentrateBrix = roBrix || sapBrix;
    const rawMass = rawGallons * density(sapBrix);
    const sugarMass = rawMass * sapBrix / 100;
    const concentrateMass = sugarMass / (concentrateBrix / 100);
    const syrupMass = sugarMass / (FINISHED_BRIX / 100);
    const concentrateGallons = concentrateMass / density(concentrateBrix);
    const syrupGallons = syrupMass / density(FINISHED_BRIX);
    const roWaterGallons = Math.max(0, rawMass - concentrateMass) / WATER_LB_PER_GAL;
    const boilWaterGallons = Math.max(0, concentrateMass - syrupMass) / WATER_LB_PER_GAL;
    return { concentrateGallons, syrupGallons, roWaterGallons, boilWaterGallons,
      boilHours: boilWaterGallons / evaporationRate };
  }

  function classify(high, low) {
    const neutral = 'bg-gray-100 text-gray-700';
    if (!Number.isFinite(high) || !Number.isFinite(low))
      return { sapStatus: 'Incomplete forecast', reason: 'Daytime or preceding overnight temperature unavailable.', sapClass: neutral, isRun: false };
    if (low > 32)
      return { sapStatus: 'No freeze forecast', reason: 'A warm day alone is not a freeze–thaw signal.', sapClass: neutral, isRun: false };
    if (high <= 32)
      return { sapStatus: 'No thaw forecast', reason: 'Daytime temperatures stay at or below freezing.', sapClass: neutral, isRun: false };
    if (low === 32 || high < 35 || high > 55)
      return { sapStatus: 'Borderline', reason: 'Near the freezing threshold or outside the planning range.', sapClass: 'bg-amber-100 text-amber-900', isRun: false };
    return { sapStatus: 'Worth checking', reason: 'Below-freezing night and a daytime thaw.', sapClass: 'bg-green-100 text-green-800', isRun: true };
  }

  // The previous night is the relevant freeze before a daytime thaw, not the following night.
  function forecastDays(periods) {
    const rows = [];
    for (let i = 0; i < periods.length && rows.length < 7; i++) {
      const day = periods[i];
      if (!day.isDaytime) continue;
      const night = i > 0 && !periods[i - 1].isDaytime ? periods[i - 1] : null;
      const high = day.temperatureUnit === 'F' && Number.isFinite(day.temperature) ? day.temperature : null;
      const low = night?.temperatureUnit === 'F' && Number.isFinite(night.temperature) ? night.temperature : null;
      const desc = [day.shortForecast, night?.shortForecast].join(' ').toLowerCase();
      const warning = /storm|severe|thunder/.test(desc) ? '⚠️ Storm'
        : /ice|freezing rain/.test(desc) ? '🧊 Ice'
        : parseInt(day.windSpeed, 10) > 25 ? '💨 Wind'
        : /snow/.test(desc) ? '❄️ Snow' : '';
      rows.push({ date: day.startTime?.slice(0, 10), offset: day.startTime?.slice(-6), name: day.name, high, low, warning, ...classify(high, low) });
    }
    return rows;
  }

  const FORECAST_KEY = 'sugarbush_forecasts_v1';
  const LOG_KEY = 'sugarbush_field_log_v1';
  function readMap(storage, key) {
    try {
      const value = JSON.parse(storage.getItem(key) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }

  function rememberForecast(storage, zip, rows, now = new Date()) {
    if (!/^\d{5}$/.test(zip)) return;
    const cache = readMap(storage, FORECAST_KEY);
    const cutoff = new Date(now.getTime() - 45 * 864e5).toISOString().slice(0, 10);
    Object.keys(cache).forEach(key => { if (key.slice(6) < cutoff) delete cache[key]; });
    const capturedAt = now.toISOString();
    for (const row of rows) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date || '')) continue;
      const key = zip + ':' + row.date;
      // Keep the first available outlook and the latest update, never overwrite observations.
      const snapshot = { ...row, capturedAt };
      cache[key] = { first: cache[key]?.first ?? snapshot, latest: snapshot };
    }
    storage.setItem(FORECAST_KEY, JSON.stringify(cache));
  }

  function saveObservation(storage, { zip, date, gallons }, now = new Date()) {
    if (!/^\d{5}$/.test(zip) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(gallons) || gallons < 0) return null;
    const key = zip + ':' + date;
    const log = readMap(storage, LOG_KEY);
    const pair = readMap(storage, FORECAST_KEY)[key];
    const capturedAt = now.toISOString();
    // Use the original outlook, never one captured after the observation day.
    // Updates preserve the original comparison, including no available forecast.
    const first = pair?.first;
    const endOfDay = Date.parse(date + 'T23:59:59.999' + (/^[+-]\d{2}:\d{2}$/.test(first?.offset || '') ? first.offset : 'Z'));
    const forecast = log[key] ? log[key].forecast :
      (first && first.capturedAt <= capturedAt && Date.parse(first.capturedAt) <= endOfDay ? first : null);
    const entry = { zip, date, gallons, forecast, savedAt: capturedAt };
    log[key] = entry;
    storage.setItem(LOG_KEY, JSON.stringify(log));
    return entry;
  }

  return { production, classify, forecastDays, rememberForecast, saveObservation, readMap, LOG_KEY };
});
