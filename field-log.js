(() => {
  const el = id => document.getElementById(id);
  const form = el('entry-form');
  const status = el('status');
  const date = el('date');
  const zip = el('zip');
  const gallons = el('gallons');
  const now = new Date();
  const localDate = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  date.value = date.max = localDate;
  try { zip.value = localStorage.getItem('sugarbush_last_zip') || ''; } catch {}

  function entries() {
    try {
      return Object.values(Sugarbush.readMap(localStorage, Sugarbush.LOG_KEY))
        .sort((a, b) => b.date.localeCompare(a.date) || a.zip.localeCompare(b.zip));
    } catch { return []; }
  }

  function addLine(parent, value, tag = 'p') {
    const line = document.createElement(tag);
    line.textContent = value;
    parent.append(line);
    return line;
  }

  function render() {
    const list = el('entries');
    const saved = entries();
    list.replaceChildren();
    el('export').disabled = saved.length === 0;
    if (!saved.length) return addLine(list, 'No observations yet.', 'li');
    for (const entry of saved) {
      const item = document.createElement('li');
      addLine(item, entry.date + ' · ZIP ' + entry.zip + ' · ' +
        (entry.gallons === 0 ? 'Checked, no sap' : entry.gallons + ' gal collected'), 'strong');
      const f = entry.forecast;
      addLine(item, f
        ? 'Saved outlook: ' + f.sapStatus + ' · high ' + (f.high == null ? '—' : f.high + '°F') +
          ' / prior night ' + (f.low == null ? '—' : f.low + '°F') +
          ' · captured ' + new Date(f.capturedAt).toLocaleString()
        : 'No earlier outlook saved for this date and ZIP.');
      list.append(item);
    }
  }

  function save(amount) {
    if (!form.reportValidity()) return;
    if (!Number.isFinite(amount) || amount < 0) {
      status.textContent = 'Enter gallons collected, or select Checked, no sap.';
      gallons.focus();
      return;
    }
    try {
      if (!Sugarbush.saveObservation(localStorage, { zip: zip.value, date: date.value, gallons: amount })) {
        status.textContent = 'Check the date, ZIP code and gallons.';
        return;
      }
      gallons.value = '';
      status.textContent = 'Saved on this device for ' + date.value + '. Saving again replaces that day’s total.';
      render();
    } catch {
      status.textContent = 'Could not save on this device. Keep a separate note and check browser storage.';
    }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    save(gallons.value.trim() === '' ? NaN : Number(gallons.value));
  });
  el('save-zero').addEventListener('click', () => {
    gallons.value = '';
    save(0);
  });
  el('export').addEventListener('click', () => {
    const rows = [['Date', 'ZIP', 'Gallons', 'Checked no sap', 'Saved outlook', 'High F', 'Prior night low F', 'Outlook captured']];
    for (const e of entries()) rows.push([e.date, e.zip, e.gallons, e.gallons === 0 ? 'yes' : 'no',
      e.forecast?.sapStatus, e.forecast?.high, e.forecast?.low, e.forecast?.capturedAt]);
    const csv = rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sugarbush-field-log.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  render();

  const offline = el('offline-status');
  if (!('serviceWorker' in navigator)) {
    offline.textContent = 'Offline reopening is unavailable here. Keep this page open to log without a signal.';
    return;
  }
  navigator.serviceWorker.register('./field-log-sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => { offline.textContent = 'Ready to reopen offline in this browser. Bookmark this page.'; })
    .catch(() => { offline.textContent = 'Offline setup did not complete. Keep this page open or try again online.'; });
})();
