const test = require('node:test');
const assert = require('node:assert/strict');
const { production, classify, forecastDays, rememberForecast, saveObservation, readMap, LOG_KEY } = require('../model');

test('2 to 8 Brix reduces concentrate and boil time, not syrup yield', () => {
  const base = {rawGallons: 100, sapBrix: 2, evaporationRate: 25};
  const ro = production({...base, roBrix: 8});
  const none = production({...base, roBrix: 0});
  const same = production({...base, roBrix: 2});
  assert.ok(ro.concentrateGallons > 24 && ro.concentrateGallons < 25);
  assert.ok(ro.roWaterGallons > 75 && ro.roWaterGallons < 76);
  assert.ok(ro.boilHours > 0.8 && ro.boilHours < 1);
  assert.equal(none.syrupGallons, ro.syrupGallons);
  assert.deepEqual(none, same);
  assert.ok(Math.abs(none.boilWaterGallons - ro.roWaterGallons - ro.boilWaterGallons) < 1e-9);
  assert.equal(none.concentrateGallons, 100);
  assert.equal(production({...base, roBrix: 1}), null);
  assert.equal(production({...base, roBrix: 8, evaporationRate: 0}), null);
  assert.equal(production({...base, roBrix: 8, rawGallons: 0}).boilHours, 0);
});

test('forecast uses preceding overnight and does not count 34°F as a freeze', () => {
  const period = (isDaytime, temperature, day) => ({
    isDaytime, temperature, temperatureUnit: 'F', startTime: '2027-03-' + day + 'T06:00:00-05:00'
  });
  const rows = forecastDays([period(true, 42, '01'), period(false, 34, '01'),
    period(true, 42, '02'), period(false, 29, '02'), period(true, 43, '03')]);
  assert.deepEqual(rows.map(row => [row.low, row.isRun]), [[null, false], [34, false], [29, true]]);
  assert.equal(classify(42, 34).sapStatus, 'No freeze forecast');
  assert.equal(classify(42, 32).sapStatus, 'Borderline');
  assert.equal(classify(30, 26).sapStatus, 'No thaw forecast');
});

test('zero is distinct from not checked and preserves original forecast across updates', () => {
  const m = new Map();
  const storage = {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
  const row = {date: '2027-03-02', offset:'-05:00', high:42, low:34, ...classify(42,34)};
  rememberForecast(storage, '49085', [row], new Date('2027-03-01T18:00Z'));
  rememberForecast(storage, '49085', [{...row, low:30, ...classify(42,30)}], new Date('2027-03-02T15:00Z'));
  const clock = new Date('2027-03-02T16:00Z');
  const entry = {zip:'49085',date:row.date,gallons:0};
  assert.equal(saveObservation(storage, entry, clock).forecast.low, 34);
  assert.equal(readMap(storage, LOG_KEY)['49085:2027-03-02'].gallons, 0);
  assert.equal(saveObservation(storage, {...entry,gallons:1.5}, clock).forecast.low, 34);
  assert.equal(saveObservation(storage, {...entry,zip:'49022'}, clock).forecast, null);
  assert.equal(saveObservation(storage, {...entry,gallons:-1}, clock), null);
  rememberForecast(storage, '49085', [{...row,date:'2027-03-01'}], new Date('2027-03-03T00:00Z'));
  assert.equal(saveObservation(storage, {...entry,date:'2027-03-01'}, new Date('2027-03-04T00:00Z')).forecast, null);
});
