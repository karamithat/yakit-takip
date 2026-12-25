export const categories = ['Bakım', 'Muayene', 'Vergi (MTV)', 'Akü', 'Lastik', 'Onarım', 'Sigorta', 'Kasko', 'Diğer', 'Not'];

export function parseCents(input) {
  const value = input.trim();
  if (!value) return null;
  const normalized = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value)
    ? value.replaceAll('.', '') : value;
  if (!/^\d{1,10}([.,]\d{1,2})?$/.test(normalized)) return NaN;
  return Math.round(Number(normalized.replace(',', '.')) * 100);
}

export function installments({cents, parts, firstDue}) {
  if (!Number.isInteger(parts) || parts < 2 || parts > 120 || !firstDue || !(cents >= parts)) return [];
  const [year, month, day] = firstDue.split('-').map(Number);
  const base = Math.floor(cents / parts);
  return Array.from({length:parts}, (_, i) => {
    // Clamp each due date independently so March restores a January 31 start.
    const last = new Date(Date.UTC(year, month + i, 0));
    last.setUTCDate(Math.min(day, last.getUTCDate()));
    return {date:last.toISOString().slice(0,10), cents:base + (i < cents % parts ? 1 : 0)};
  });
}

export function report(rows, {start, end, category, search}) {
  const query = search.trim().toLocaleLowerCase('tr');
  const records = rows.filter(r => (!start || r.date >= start) && (!end || r.date <= end)
    && (!category || r.category === category) && r.note.toLocaleLowerCase('tr').includes(query))
    .sort((a,b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const groups = new Map(), months = new Map(), dues = new Map();
  let total = 0, count = 0;
  for (const record of records) {
    const {category, date, cents} = record;
    for (const payment of installments(record)) {
      const key = payment.date.slice(0,7);
      dues.set(key, (dues.get(key) || 0) + payment.cents);
    }
    if (cents == null) continue;
    total += cents;
    count++;
    const month = date.slice(0,7);
    groups.set(category, (groups.get(category) || 0) + cents);
    months.set(month, (months.get(month) || 0) + cents);
  }
  return {records, dues:[...dues].sort(([a],[b]) => a.localeCompare(b)), total, count, groups: [...groups].sort((a,b)=>b[1]-a[1]), months: [...months]};
}

export function csv(records) {
  function quote(value) {
    const text = String(value ?? '');
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"','""') + '"';
  }
  return '\uFEFFTarih;Kategori;Tutar (TL);Kilometre;Not;Taksit sayısı;İlk taksit tarihi;Taksit planı (TL)\r\n' + records.map(r =>
    [r.date, r.category, r.cents == null ? '' : (r.cents/100).toFixed(2).replace('.',','), r.odometer, r.note,
      r.parts > 1 ? r.parts : '', r.firstDue,
      installments(r).map(p=>p.date+' '+(p.cents/100).toFixed(2).replace('.',',')).join(' | ')]
      .map(quote).join(';')).join('\r\n');
}
