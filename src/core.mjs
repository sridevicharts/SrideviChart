export const SOURCES = ['https://matka-tips.org/record-chart/sridevi-jodi', 'https://sattamatkajodi.com/record/sridevi-satta-penal-chart.php'];
export const FIRST = '2018-03-05';
const dateFormatter=new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const minuteFormatter=new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const todayIST = (now = new Date()) => dateFormatter.format(now);
export function minutesIST(now = new Date()) { const [h, m] = minuteFormatter.format(now).split(':').map(Number); return h * 60 + m; }
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const mondayOf = day => addDays(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7));
export const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export const ank = p => [...p].reduce((n, d) => n + Number(d), 0) % 10;
export function validPana(p) { if (!/^\d{3}$/.test(p)) return false; const d = [...p].map(x => x === '0' ? 10 : Number(x)); return d[0] <= d[1] && d[1] <= d[2]; }
export const isDouble = s => /^(\d)\1$/.test(s ?? '');
export function record(date, open, jodi, close, stamp) {
  if (!validDate(date) || !validPana(open)) return null;
  if (close === '***' && jodi === `${ank(open)}*`) return { date, openPana: open, jodi: null, closePana: null, status: 'open', updatedAt: stamp };
  if (!validPana(close) || jodi !== `${ank(open)}${ank(close)}`) return null;
  return { date, openPana: open, jodi, closePana: close, status: 'closed', updatedAt: stamp };
}
export function display(r) {
  if (!r || r.status === 'pending' || r.status === 'holiday') return { open: '***', jodi: '**', close: '***' };
  return { open: r.openPana ?? '***', jodi: r.status === 'open' ? `${ank(r.openPana)}*` : r.jodi ?? '**', close: r.closePana ?? '***' };
}
export const signature = r => JSON.stringify([r?.date, r?.status, r?.openPana, r?.jodi, r?.closePana]);
export function validateArchive(rows) {
  const dates = new Set();
  for (const r of rows) {
    if (!validDate(r.date) || dates.has(r.date)) throw new Error(`Invalid/duplicate date: ${r.date}`);
    dates.add(r.date);
    if (r.status === 'holiday') { if (r.openPana || r.closePana || r.jodi) throw new Error(`Invalid closure ${r.date}`); continue; }
    if (r.status === 'closed' && !r.openPana && !r.closePana && /^\d{2}$/.test(r.jodi)) continue;
    if (!record(r.date, r.openPana, r.status === 'open' ? `${ank(r.openPana ?? '')}*` : r.jodi, r.closePana ?? '***', r.updatedAt)) throw new Error(`Invalid result: ${r.date}`);
  }
  return rows;
}
export function merge(existing, incoming, today) {
  const map = new Map(existing.map(r => [r.date, r]));
  for (const r of incoming) {
    if (r.date > today) continue;
    const old = map.get(r.date);
    if (old && signature(old) === signature(r)) continue;
    if (old?.status === 'holiday') throw new Error(`Confirmed no-result conflict ${r.date}`);
    if (old?.status === 'closed' && old.openPana && old.closePana) {
      if (old.openPana !== r.openPana || (r.closePana && old.closePana !== r.closePana)) throw new Error(`Settled result conflict ${r.date}`);
      continue;
    }
    if (old?.openPana && old.openPana !== r.openPana) throw new Error(`Open conflict ${r.date}`);
    if (old?.jodi && old.jodi !== r.jodi) throw new Error(`Jodi conflict ${r.date}`);
    if (old?.status === 'closed' && r.status !== 'closed') continue;
    map.set(r.date, r);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export function pollDelay(rows, now = new Date()) {
  const today = todayIST(now), minute = minutesIST(now), current = rows.find(r => r.date === today), yesterday = rows.find(r => r.date === addDays(today, -1));
  if (current?.status === 'open' || yesterday?.status === 'open') return 120000;
  if (current?.status === 'closed' || current?.status === 'holiday') return 1800000;
  return minute >= 695 && minute <= 900 ? 120000 : 900000;
}
