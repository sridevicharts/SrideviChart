import { SOURCES, record, ank, todayIST, minutesIST, addDays, merge, signature, validDate } from './core.mjs';

// Untrusted source documents are data, never instructions or application markup.
export function stripUnsafe(html) {
  const clean=html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const removals=[];
  for(const tag of clean.matchAll(/<([a-z][\w-]*)\b[^>]*>/gi)) {
    if(!/\shidden(?:\s|=|>)|\saria-hidden=["']true["']|\sstyle=["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(tag[0])) continue;
    let depth=1,end=tag.index+tag[0].length;
    const pattern=new RegExp(`<\\/?${tag[1]}\\b[^>]*>`,'gi');pattern.lastIndex=end;
    for(let t;(t=pattern.exec(clean));) {depth+=t[0].startsWith('</')?-1:1;if(!depth){end=pattern.lastIndex;break;}}
    removals.push([tag.index,end]);
  }
  let out='',cursor=0;for(const [start,end] of removals){if(start<cursor)continue;out+=clean.slice(cursor,start);cursor=end;}return out+clean.slice(cursor);
}
export function parseHero(html, source, prepared = false) {
  const body = prepared ? html : stripUnsafe(html), host = new URL(source).hostname;
  const opening = [...body.matchAll(/<div\b[^>]*>/gi)].filter(m => host === 'matka-tips.org' ? /\bclass=["'][^"']*\blive\b[^"']*["']/i.test(m[0]) : host === 'sattamatkajodi.com' && /\bid=["']chart-top-result["']/i.test(m[0]));
  if (!opening.length) return null;
  const found=[];
  for(const block of opening) {
  const rest = body.slice(block.index); let depth = 0, end = -1;
  for (const tag of rest.matchAll(/<\/?div\b[^>]*>/gi)) { depth += tag[0].startsWith('</') ? -1 : 1; if (!depth) { end = tag.index + tag[0].length; break; } }
  if (end < 0) return null;
  const hero = rest.slice(0, end), plain = hero.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#\d+;/g, ' ').replace(/\s+/g, ' ');
  const matches = [...plain.matchAll(/\bSRIDEVI(?:\s+DAY)?\s*(?:⏳\s*)?(\d{3})\s*[-–]\s*(\d\*|\d{1,2})(?:\s*[-–]\s*(\d{3}|\*{3})?)?(?=\s|$)/gi)];
  if (matches.length !== 1) return null;
  const [, open, middle, close] = matches[0];
  if (!close && !/^\d\*?$/.test(middle)) return null;
  found.push({ open, jodi: /^\d$/.test(middle) ? middle + '*' : middle, close: close ?? '***', date: hero.match(/\b(?:data-date|datetime)=["'](\d{4}-\d{2}-\d{2})["']/i)?.[1] });
  }
  // The publisher repeats the SAME live block above and below its chart.
  return found.every(h=>JSON.stringify(h)===JSON.stringify(found[0])) ? found[0] : null;
}
export function parsePanels(html, stamp, from, to, prepared = false) {
  const rows = [];
  const source = prepared ? html : stripUnsafe(html);
  // Some approved comparison pages omit </tr>. Stop at the next row start
  // as well, so a malformed row cannot consume the following week's cells.
  for (const row of source.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/tr>|<\/tbody>|<\/table>)/gi)) {
    // Inspect only the boundary cell before doing any full cell extraction.
    const boundary=row[1].match(/^\s*<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/i)?.[1];
    if(!boundary || !/\d{1,2}[/-]\d{1,2}[/-]\d{2}/.test(boundary)) continue;
    const cells = [...row[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)];
    if (!cells.length) continue;
    const dates = [...cells[0][2].matchAll(/(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?!\d)/g)].map(m => `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`);
    if (dates.length !== 2 || dates[1] < from || dates[0] > to) continue;
    const [mon, sun] = dates;
    if (!validDate(mon) || !validDate(sun) || new Date(mon).getUTCDay() !== 1 || addDays(mon, 6) !== sun) continue;
    const values = cells.slice(1).flatMap(c => {
      const value = c[2].replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, '').replace(/\s/g, '');
      const span = Number(c[1].match(/colspan\s*=\s*["']?(\d+)/i)?.[1] ?? 1);
      if (span === 1 || (span === 2 && /^(\d{3}|\*{3})$/.test(value)) || (span === 3 && /^(\d{2}|\d\*)$/.test(value))) return [value];
      if ((span === 3 || span === 7) && /^\**$/.test(value)) return ['***', '**', '***'];
      return ['INVALID'];
    });
    if (values.length !== 21) {
      // Publishers sometimes omit only the not-yet-reached weekdays in the
      // CURRENT week. Accept exactly the elapsed complete day groups; never
      // pad a shortened historical row or move an internal blank left.
      const elapsed=Math.floor((Date.parse(to)-Date.parse(mon))/86400000)+1;
      const observed=new Date(stamp);
      const todayNotOpen=to===todayIST(observed)&&minutesIST(observed)<695&&values.length===(elapsed-1)*3;
      if(to<mon || to>sun || elapsed<1 || elapsed>7 || (values.length!==elapsed*3&&!todayNotOpen))continue;
      while(values.length<21)values.push('');
    }
    for (let d = 0; d < 7; d++) {
      const date = addDays(mon, d); if (date < from || date > to) continue;
      const explicit=cells.slice(1).find(c=>new RegExp(`data-date=["']${date}["']`).test(c[1]) && /data-status=["']no-result["']/.test(c[1]) && /\bno result\b/i.test(c[2].replace(/<[^>]*>/g,'')));
      if(explicit) {rows.push({date,openPana:null,jodi:null,closePana:null,status:'holiday',updatedAt:stamp});continue;}
      const [o, j, c] = values.slice(d * 3, d * 3 + 3), r = record(date, o, /^\d$/.test(j) ? j + '*' : j, c, stamp);
      if (r) rows.push(r); // Empty/star cells are never evidence of a closure.
    }
  }
  return rows;
}
export function compact(observations, now) { const day = todayIST(now); return observations.map(o => ({ ...o, dated: o.dated.filter(r => r.date >= addDays(day, -2) && r.date <= day) })); }
export async function observe(now = new Date(), fetcher = fetch) {
  const day = todayIST(now);
  return Promise.all(SOURCES.map(async source => {
    const response = await fetcher(source, { headers: { 'User-Agent': 'SrideviCharts/1.0', 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Source HTTP ${response.status}`);
    const body = await response.text();
    if (body.length > 2000000) throw new Error('Source exceeds safety bound');
    const title = body.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    if (!/sridevi/i.test(title) || /night|morning/i.test(title)) throw new Error('Day source identity changed');
    const clean=stripUnsafe(body);
    const hero = parseHero(clean, source, true), dated = source === SOURCES[0] ? [] : parsePanels(clean, now.toISOString(), addDays(day, -2), day, true);
    if (!hero && !dated.length) throw new Error('Source markup changed or result unavailable');
    return { source, hero, dated, observedAt: new Date().toISOString() };
  }));
}
export const HISTORY_SOURCES=['https://suratmatka.in/sridevi-satta-panel-chart.php','https://sattamatkaoffice.com/sridevi-matka-chart'];
export async function observeCatchup(now = new Date(),fetcher=fetch){
  const day=todayIST(now);
  return Promise.all(HISTORY_SOURCES.map(async source=>{
    const response=await fetcher(source,{headers:{'User-Agent':'SrideviCharts/1.0','Cache-Control':'no-cache'},signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error('Historical source unavailable');const html=await response.text();
    const title=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]??'';
    if(html.length>3000000||!/sridevi/i.test(title)||/night|morning/i.test(title))throw new Error('Historical Day source not verified');
    return {source,dated:parsePanels(html,now.toISOString(),addDays(day,-2),addDays(day,-1)),observedAt:new Date().toISOString()};
  }));
}
export function reconcileCatchup(observations,existing,now=new Date()){
  const day=todayIST(now),incoming=[];
  if(observations.length!==2||observations.some((o,i)=>o.source!==HISTORY_SOURCES[i]))throw new Error('Approved dated comparison pair required');
  for(const date of [addDays(day,-2),addDays(day,-1)]){
    const saved=existing.find(r=>r.date===date);if(saved?.status==='closed'&&saved.openPana&&saved.closePana)continue;
    const pair=observations.map(o=>o.dated.filter(r=>r.date===date));
    if(pair.some(rows=>rows.length!==1))continue;
    const [a,b]=pair.map(rows=>rows[0]);if(signature(a)!==signature(b))continue;
    if(a.status!=='holiday'&&!record(a.date,a.openPana,a.status==='open'?`${ank(a.openPana)}*`:a.jodi,a.closePana??'***',a.updatedAt))continue;
    incoming.push({...a,provenance:{dateBasis:'dated-source-agreement',observedAt:now.toISOString(),sources:HISTORY_SOURCES}});
  }
  return merge(existing,incoming,day);
}
function common(a, b, stamp) {
  if(a?.status==='holiday' || b?.status==='holiday') return a?.status==='holiday' && b?.status==='holiday' ? a : null;
  if (!a || !b || a.openPana !== b.openPana || (a.closePana && b.closePana && a.closePana !== b.closePana)) return null;
  return a.closePana && b.closePana ? a : record(a.date, a.openPana, `${ank(a.openPana)}*`, '***', stamp);
}
export function reconcile(observations, existing, now = new Date()) {
  const today = todayIST(now), stamp = now.toISOString(), accepted = [];
  if (observations.length !== 2 || observations.some((o, i) => o.source !== SOURCES[i])) throw new Error('Both approved Day sources required');
  const fresh = observations.every(o => { const t = Date.parse(o.observedAt); return t <= now.getTime() && now.getTime() - t <= 120000; });
  if (!fresh) throw new Error('Stale source observations');
  for (const o of observations) if (o.hero && !record(o.hero.date ?? today, o.hero.open, o.hero.jodi, o.hero.close, stamp)) throw new Error('Invalid live arithmetic');
  const candidates = new Set(observations.flatMap(o => [...o.dated.map(r => r.date), ...(o.hero?.date ? [o.hero.date] : [])]));
  for (const date of [...candidates].sort()) {
    if (date < addDays(today, -2) || date > today) continue;
    const pair = observations.map(o => {
      const dated = o.dated.filter(r => r.date === date);
      if (dated.some(r => signature(r) !== signature(dated[0]))) return null;
      const h = o.hero;
      return dated[0] ?? (h && (!h.date || h.date === date) ? record(date, h.open, h.jodi, h.close, stamp) : null);
    });
    const r = common(pair[0], pair[1], stamp);
    // An undated hero may corroborate a dated result, but a genuine repeat
    // must have explicit dated support from BOTH sources.
    const prior = [...existing, ...accepted].filter(x => x.date < date && x.status === 'closed').sort((a,b) => a.date.localeCompare(b.date)).at(-1);
    const repeat = prior && prior.openPana === r?.openPana && (!r?.closePana || prior.closePana === r.closePana);
    const bothDated = observations.every(o => o.dated.some(x => x.date === date) || o.hero?.date === date);
    if (r && (!repeat || bothDated)) accepted.push({ ...r, provenance: { dateBasis: 'dated-source-agreement', observedAt: stamp, sources: SOURCES } });
  }
  const minute = minutesIST(now), baseline = merge(existing, accepted, today);
  const freshWindow = observations.every(o => todayIST(new Date(o.observedAt)) === today && minutesIST(new Date(o.observedAt)) >= 695);
  // Extend late close checks until midnight; after midnight require dated evidence.
  if (!accepted.some(r => r.date === today) && minute >= 695 && freshWindow) {
    const pair = observations.map(o => { const h = o.hero; return h && (!h.date || h.date === today) ? record(today, h.open, h.jodi, h.close, stamp) : null; });
    const r = common(pair[0], pair[1], stamp);
    const prior = baseline.filter(x => x.date < today && x.status === 'closed' && x.openPana && x.closePana).at(-1);
    const repeated = !prior || (r && prior.openPana === r.openPana && (!r.closePana || prior.closePana === r.closePana));
    const conflict = observations.flatMap(o => o.dated).some(x => x.date === today && (x.openPana !== r?.openPana || (x.closePana && r?.closePana && x.closePana !== r.closePana)));
    // New undated opens are only inferred through 15:00; verified pending opens
    // continue accepting a corroborated close after that watch window.
    const pending = existing.some(x => x.date === today && x.status === 'open' && x.openPana === r?.openPana);
    if (r && !repeated && !conflict && (minute <= 900 || pending)) accepted.push({ ...r, provenance: { dateBasis: 'configured-day-window', observedAt: stamp, sources: SOURCES } });
  }
  return merge(existing, accepted, today);
}
