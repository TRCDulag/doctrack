/**
 * officetime.js: office time (1.8.0). Time held counts only 8:00 AM to 5:00 PM, Monday to Friday,
 * and skips the no-work days (holidays) that ICTU keeps in the Admin screen.
 *
 * officeMinutes() is an identical copy of officeMinutes_() in apps-script/Util.gs; dev/test-backend.js
 * checks that the two agree. Times are Manila text 'yyyy-MM-dd HH:mm' (the Philippines has no daylight saving).
 */
const OfficeTime = (() => {
  function officeMinutes(from, to, noWork) {
    const txt = t => String(t || '');
    const p = t => { const m = txt(t).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? { u: Date.UTC(+m[1], +m[2] - 1, +m[3]), min: +m[4] * 60 + +m[5] } : null; };
    const a = p(from), b = p(to);
    if (!a || !b) return '';
    if (b.u < a.u || (b.u === a.u && b.min <= a.min)) return 0;
    const off = {}; (noWork || []).forEach(x => { off[typeof x === 'string' ? x : x && x.date] = 1; });
    let total = 0;
    for (let u = a.u, i = 0; u <= b.u && i < 20000; u += 864e5, i++) {
      const dow = new Date(u).getUTCDay(), key = new Date(u).toISOString().slice(0, 10);
      if (dow === 0 || dow === 6 || off[key]) continue;
      const s = u === a.u ? Math.max(a.min, 480) : 480, e = u === b.u ? Math.min(b.min, 1020) : 1020;
      if (e > s) total += e - s;
    }
    return total;
  }

  /** Manila clock text for a time in milliseconds. */
  const manila = ms => isFinite(ms) ? new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : '';

  const noWork = () => ((window.App && App.cfg && App.cfg.noWork) || []);

  /** Office minutes from one time (ms) to another (ms, default now), using the saved no-work days. */
  const between = (fromMs, toMs) => fromMs ? officeMinutes(manila(fromMs), manila(toMs == null ? Date.now() : toMs), noWork()) : '';

  /** "35 min", "2 h 10 min", "1 office day 2 h 5 min" (one office day is 9 hours). */
  function format(m) {
    if (m == null || m === '' || isNaN(m)) return '';
    m = Math.max(0, Math.round(m));
    if (m < 60) return m + ' min';
    if (m < 540) return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
    const d = Math.floor(m / 540), h = Math.floor((m % 540) / 60), r = m % 60;
    return d + ' office day' + (d === 1 ? '' : 's') + (h ? ' ' + h + ' h' : '') + (r ? ' ' + r + ' min' : '');
  }

  return { officeMinutes, manila, between, format };
})();
