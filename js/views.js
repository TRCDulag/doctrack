/**
 * views.js: the screens. Each view is async (el, params) and draws into `el`.
 *
 *   inbox     documents with my office: to receive, and on hand to act on
 *   track     my office's documents; scan, or type a full or short tracking number (10-001, 001) or title words
 *   ict       job orders of my section from ICTU (#/ict), and one ICTU job order by its JO No. (#/ict/ICTU-2026-0123)
 *   doc       one document: where it is, its route, and the Receive / Release / Print / Void actions
 *   newdoc    log a new document (originating section)
 *   mine      documents my office sent, with their status
 *   reports   all documents and turnaround figures (Admin only)
 *   account   my password, stored signature + PIN, label print settings
 *   admin     users and offices (Admin)
 */
const Views = (() => {
  const { esc, toast, error, need, modal, confirmBox, busy, minutes, since, badge, whereIs, loading } = UI;
  const go = hash => { location.hash = hash; };
  const isViewer = () => App.user.role === App.cfg.roles.VIEWER;
  const isAdmin = () => App.user.role === App.cfg.roles.ADMIN;
  const officeOptions = (sel, exclude) => App.cfg.offices.filter(o => o !== exclude)
    .map(o => '<option' + (o === sel ? ' selected' : '') + '>' + esc(o) + '</option>').join('');

  const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const count = (n, hot) => '<span class="count' + (hot && n ? ' hot' : '') + '">' + n + '</span>';
  const emptyBox = (title, note) => '<p class="empty">' + title + (note ? ' <span>' + note + '</span>' : '') + '</p>';

  function docItem(d, right) {
    return '<li><a class="item" href="#/doc/' + encodeURIComponent(d.trk) + '" data-trk="' + esc(d.trk) + '"><div class="main-txt"><div class="t">' + esc(d.title) + '</div>' +
      '<div class="s"><span class="mono">' + esc(d.trk) + '</span> &middot; ' + esc(d.docType) + ' &middot; from ' + esc(d.originOffice) + '</div>' +
      '<div class="s">' + badge(d) + '<span>' + esc(whereIs(d)) + '</span></div></div><div class="r">' + (right ? '<span class="when">' + right + '</span>' : '') + CHEV + '</div></a></li>';
  }
  /** Opens what was scanned or typed: a full tracking number opens the document, anything else searches on Track. */
  function openRef(t) {
    if (!t) return;
    const jo = ictRef(t);
    if (jo) return go('#/ict/' + jo);
    const full = QR.extractTrk(t);
    go(full ? '#/doc/' + full : '#/track/' + encodeURIComponent(t));
  }
  // The last answer for each list screen, kept while the app is open (1.5.2). Coming back to a screen shows
  // that at once, then the fresh answer replaces it. An answer that arrives after the user moved on is not drawn.
  let recent = {};
  async function fresh(key, action, body, draw) {
    const here = location.hash;
    const had = recent[key];
    if (had) draw(had);
    let r;
    try { r = await Api.call(action, body); }
    catch (e) {
      if (!had) throw e;
      if (!/^E-AUTH/.test(e.code)) error(e);   // keep showing the last list, and say why it did not update
      return had;
    }
    recent[key] = r;
    if (location.hash === here) draw(r);
    return r;
  }
  const forget = () => { recent = {}; };

  function wireItems(el) {
    // Rows are real links (Ctrl+click, middle-click and Enter all work); this only keeps a plain click inside the app.
    el.querySelectorAll('a[data-trk]').forEach(a => a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault(); go('#/doc/' + a.dataset.trk);
    }));
  }

  // ---------------- inbox ----------------
  async function inbox(el) {
    el.innerHTML = '<div class="page-head"><div><h1>With my office</h1><p class="muted">' + esc(App.user.office) + '</p></div>' +
      '<button class="btn big" data-scan>' + Icons.scan + ' Scan to receive</button></div><div data-body>' + loading + '</div>';
    el.querySelector('[data-scan]').onclick = async () => { openRef(await Scanner.open()); };
    if (isViewer()) el.querySelector('[data-scan]').classList.add('hidden');
    await fresh('inbox', 'inbox', {}, r => drawInbox(el, r));
  }
  function drawInbox(el, r) {
    const toReceive = r.docs.filter(d => d.status === 'In Transit');
    const onHand = r.docs.filter(d => d.status === 'Received');
    App.setBadge(toReceive.length);
    const sec = (title, docs, right, emptyTitle, hot) => '<div class="card"><h2>' + title + ' ' + count(docs.length, hot) + '</h2>' +
      (docs.length ? '<ul class="list">' + docs.map(d => docItem(d, right(d))).join('') + '</ul>' : emptyBox(emptyTitle)) + '</div>';
    el.querySelector('[data-body]').innerHTML =
      sec('To receive', toReceive, d => 'sent ' + esc(since(d.statusSinceMs)) + ' ago', 'No documents to receive.', true) +
      sec('On hand', onHand, d => 'held ' + esc(OfficeTime.format(OfficeTime.between(d.statusSinceMs))) + ' (office hours)', 'No documents on hand.');
    wireItems(el);
  }

  // ---------------- track ----------------
  // Lists my office's documents by default. Typing searches only documents my office is involved in (Admin: all).
  // A short number works: "10-001" (month-number) or "001". If the number matches exactly one document, it opens.
  async function track(el, query) {
    el.innerHTML = '<h1>Track a document</h1><div class="card">' +
      '<button class="btn big block" data-scan>' + Icons.scan + ' Scan QR code</button>' +
      '<p class="muted small" style="text-align:center;margin:12px 0">or type the number (10-001 or 001) or words from the title. An ICTU job order number like ICTU-2026-0123 works too.</p>' +
      '<div class="row"><input type="search" class="grow mono" placeholder="10-001" autocapitalize="characters" data-trk-in>' +
      '<button class="btn" data-go>Find</button></div></div><div data-results>' + loading + '</div>';
    const input = el.querySelector('[data-trk-in]'), out = el.querySelector('[data-results]');
    el.querySelector('[data-scan]').onclick = async () => { openRef(await Scanner.open()); };

    const show = async (q, autoOpen) => {
      out.innerHTML = loading;
      if (!q) return fresh('track', 'find', { q }, draw.bind(null, q));
      const r = await Api.call('find', { q });
      if (autoOpen && r.byNumber && r.docs.length === 1) { go('#/doc/' + r.docs[0].trk); return; }
      draw(q, r);
    };
    const draw = (q, r) => {
      const title = !q ? 'Your office\'s documents' : 'Results for "' + esc(q) + '"';
      const note = !q ? '' : (isAdmin() ? '' : 'Only documents your office sent or received are searched.');
      out.innerHTML = '<div class="card"><h2>' + title + ' ' + count(r.total) + (r.total > r.docs.length ? ' <span class="muted small">newest ' + r.docs.length + ' shown</span>' : '') + '</h2>' +
        (note ? '<p class="small muted" style="margin-top:-6px">' + note + '</p>' : '') +
        (r.docs.length ? '<ul class="list">' + r.docs.map(d => docItem(d, esc(d.loggedAt))).join('') + '</ul>'
          : (q && r.archived ? emptyBox(esc(r.archived)) : q ? emptyBox('No document found.', 'Check the number, or try words from the title.')
            : emptyBox('No documents yet.'))) + '</div>';
      wireItems(out);
    };
    const find = () => {
      const v = input.value.trim();
      const jo = ictRef(v);
      if (jo) { go('#/ict/' + jo); return; }
      const full = QR.extractTrk(v);
      if (full) { go('#/doc/' + full); return; }
      show(v, true).catch(error);
    };
    el.querySelector('[data-go]').onclick = find;
    input.addEventListener('keydown', e => { if (e.key === 'Enter') find(); });
    input.addEventListener('search', () => { if (!input.value) show('', false).catch(error); });   // the (x) clear button
    if (query) input.value = query;
    await show(query || '', !!query);
  }

  // ---------------- ICTU job orders (1.9.0) ----------------
  // Anyone signed in can type an ICTU JO No. in Track: they see its status, last update and office. Users of the job order's own section also see the
  // details and the updates ICTU posted for the requestor, and a list of their section's job orders. ICTU decides what is sent (see Ict.gs).
  // Everything from the server goes in with textContent, never as HTML.
  const ICT_RE = /^ICTU-(\d{4})-(\d{1,6})$/i;
  /** 'ictu-2026-12' or ' ICTU 2026 0012 ' -> 'ICTU-2026-0012'; '' when it is not a JO No. */
  function ictRef(t) {
    const m = ICT_RE.exec(String(t || '').replace(/[\s_]+/g, '').replace(/^ICTU(?=\d)/i, 'ICTU-').replace(/^(ICTU-\d{4})(?=\d)/i, '$1-'));
    return m ? 'ICTU-' + m[1] + '-' + m[2].padStart(4, '0') : '';
  }
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /** '2026-12-05' -> 'Dec 5, 2026'; '2026-12-05 14:30' -> 'Dec 5, 2026 2:30 PM'; anything else as it is. */
  function niceDate(t) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(t || ''));
    if (!m) return String(t || '');
    const d = MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
    return m[4] == null ? d : d + ' ' + ((+m[4]) % 12 || 12) + ':' + m[5] + ' ' + (+m[4] < 12 ? 'AM' : 'PM');
  }
  const ictChipClass = s => /^On Hold/.test(s) ? 'hold' : /^(Resolved)/.test(s) ? 'completed' : /^(Closed|Cancelled|Beyond|Joined)/.test(s) ? 'closed' : /^(Received|Referred)/.test(s) ? 'received' : 'transit';
  /** A DOM element with plain text (never HTML). */
  function h(tag, cls, text, attrs) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k]));
    return e;
  }
  const ictChip = status => h('span', 'badge ' + ictChipClass(status), status);
  const typeText = f => (f.types && f.types.length ? f.types.join(', ') : f.category || 'Job order');

  /** One job order's card: always the short facts; the details and updates when ICTU sent them. */
  function ictCard(r) {
    const card = h('div', 'card');
    const b = r.brief, f = r.full;
    const head = h('h2', null, b.jo); head.classList.add('mono');
    card.appendChild(head);
    const kv = h('dl', 'kv');
    const row = (k, v) => { kv.appendChild(h('dt', null, k)); const dd = h('dd'); if (v instanceof Node) dd.appendChild(v); else dd.textContent = v; kv.appendChild(dd); };
    row('Status', ictChip(b.status));
    row('Last update', niceDate(b.updated));
    row('Office', b.office);
    if (f) {
      row('Request type', typeText(f));
      if (f.category && f.types && f.types.length) row('Category', f.category);
      row('Requested by', f.requester + (f.requested ? ', ' + niceDate(f.requested) : ''));
      if (f.description) row('Description', f.description);
      if (f.priority) row('Priority', f.priority);
      row('Received by ICTU', f.received ? niceDate(f.received) : 'Not yet');
      if (f.target) row('Target date', niceDate(f.target));
      if (f.onHold) row('On hold', 'Yes');
      row('Finished', f.finished ? niceDate(f.finished) : 'Not yet');
    }
    card.appendChild(kv);
    if (f) {
      card.appendChild(h('h3', null, 'Updates from ICTU'));
      card.lastChild.style.margin = '16px 0 6px';
      if (f.updates && f.updates.length) {
        const ul = h('ul', 'list');
        f.updates.forEach(u => { const li = h('li'); const d = h('div', 'item'); const m = h('div', 'main-txt'); m.appendChild(h('div', 't', u.message)); m.appendChild(h('div', 's', niceDate(u.at))); d.appendChild(m); li.appendChild(d); ul.appendChild(li); });
        card.appendChild(ul);
      } else card.appendChild(h('p', 'empty', 'No updates have been posted yet.'));
    } else {
      card.appendChild(h('p', 'muted small', 'The full request is shown only to the section that sent it.'));
    }
    return card;
  }

  async function ictOne(el, jo) {
    el.innerHTML = '<div class="page-head"><div><h1>ICTU job order</h1></div><a class="btn secondary" href="#/ict">My section\'s job orders</a></div><div data-body>' + loading + '</div>';
    const box = el.querySelector('[data-body]');
    const r = await Api.call('ictJO', { jo });
    box.textContent = '';
    if (!r.found) { const c = h('div', 'card'); c.appendChild(h('p', 'empty', 'No ICTU job order with that number.')); box.appendChild(c); return; }
    box.appendChild(ictCard(r));
  }

  async function ict(el, jo) {
    if (jo) return ictOne(el, jo);
    el.innerHTML = '<div class="page-head"><div><h1>ICT job orders</h1><p class="muted"></p></div></div><div data-body>' + loading + '</div>';
    el.querySelector('.muted').textContent = App.user.office;
    const draw = r => {
      const box = el.querySelector('[data-body]'); box.textContent = '';
      const card = h('div', 'card');
      // ICTU handles every job order, so the ICT app sends ICTU all of them.
      const all = /^(ictu|ict unit|information and communications? technology unit)$/i.test(String(App.user.office || '').trim());
      const t = h('h2', null, all ? 'All ICT job orders ' : 'Job orders of my section '); t.appendChild(h('span', 'count', String(r.jos.length)));
      card.appendChild(t);
      if (!r.jos.length) card.appendChild(h('p', 'empty', all ? 'No ICT job orders in the last 90 days.' : 'Your section has no ICT job orders in the last 90 days.'));
      else {
        const ul = h('ul', 'list');
        r.jos.forEach(x => {
          const li = h('li'), a = h('a', 'item', null, { href: '#/ict/' + encodeURIComponent(x.brief.jo) });
          const m = h('div', 'main-txt'), s1 = h('div', 's'), s2 = h('div', 's');
          m.appendChild(h('div', 't', typeText(x.full)));
          s1.appendChild(h('span', 'mono', x.brief.jo)); s1.appendChild(document.createTextNode(' · ' + x.full.requester));
          s2.appendChild(ictChip(x.brief.status)); s2.appendChild(h('span', null, 'Requested ' + niceDate(x.full.requested.slice(0, 10))));
          m.appendChild(s1); m.appendChild(s2); a.appendChild(m);
          const right = h('div', 'r'); right.appendChild(h('span', 'when', 'Updated ' + niceDate(x.brief.updated)));
          right.insertAdjacentHTML('beforeend', CHEV); a.appendChild(right);
          li.appendChild(a); ul.appendChild(li);
        });
        card.appendChild(ul);
        card.appendChild(h('p', 'muted small', 'Open ones, and those finished in the last 90 days. Newest first, up to 100.'));
      }
      box.appendChild(card);
    };
    await fresh('ict', 'ictSectionJOs', {}, draw);
  }

  // ---------------- one document ----------------
  async function doc(el, trk) {
    el.innerHTML = loading;
    let r;
    try { r = await Api.call('getDoc', { trk }); }
    catch (e) {
      // Not found, or not routed to this office (the server answers the same, so nothing about the document is shown).
      if (e.code !== 'E-DOC-01') throw e;
      el.innerHTML = '<div class="err-box warn" role="alert"><span class="ic" aria-hidden="true">!</span><div><b>Document not routed to your office</b>' +
        '<p>' + esc(trk) + ' has not been forwarded to your office and cannot be received here. Kindly return the document to the person who delivered it.</p>' +
        '<p>If you believe this is an error, please verify the tracking number or contact ICTU.</p>' +
        '<button class="btn secondary" data-back>Back to My office</button><span class="code">Code for ICTU: ' + esc(e.code) + '</span></div></div>';
      el.querySelector('[data-back]').onclick = () => go('#/inbox');
      return;
    }
    const d = r.doc, stops = r.stops, last = stops[stops.length - 1];
    const open = d.status === 'In Transit' || d.status === 'Received';
    let heroNote = '';
    if (d.status === 'In Transit') heroNote = 'Sent by ' + last.fromOffice + ' ' + since(last.sentAtMs) + ' ago, not yet received.';
    if (d.status === 'Received') heroNote = 'Received by ' + last.receivedBy + ' ' + since(last.receivedAtMs) + ' ago.';
    if (d.status === 'Completed') heroNote = 'Completed ' + d.completedAt + '. Total time ' + minutes((d.completedAtMs - d.loggedAtMs) / 60000) + '.';
    if (d.status === 'Voided') heroNote = d.remarks;

    const timeline = stops.map(s => {
      const cls = s.releasedAt ? 'done' : (s === last && open ? 'now' : '');
      let meta = '<div class="meta">' + esc(s.movement) + ' by ' + esc(s.sentBy) + ' (' + esc(s.fromOffice) + '), ' + esc(s.sentAt) + '</div>';
      if (s.receivedAt) meta += '<div class="meta">Received by <b>' + esc(s.receivedBy) + '</b>' + (s.receivedFor ? ' for ' + esc(s.receivedFor) : '') +
        ', ' + esc(s.receivedAt) + ' &middot; ' + esc(s.signMethod) + (s.transitMinutes != null ? ' &middot; in transit ' + minutes(s.transitMinutes) : '') + '</div>';
      else if (s === last && open) meta += '<div class="meta"><b>Not yet received</b> &middot; ' + since(s.sentAtMs) + ' so far</div>';
      if (s.releasedAt) meta += '<div class="meta">' + esc(s.action) + (s.returnReason ? ': ' + esc(s.returnReason) : '') + ' &rarr; <b>' + esc(s.outcome) + '</b>, ' +
        esc(s.releasedAt) + ' &middot; held ' + OfficeTime.format(s.heldOffice) + ' (office hours)</div>' + (s.remarks ? '<div class="meta">Remarks: ' + esc(s.remarks) + '</div>' : '');
      else if (s.receivedAt && open) meta += '<div class="meta"><b>Pending action</b> &middot; held ' + OfficeTime.format(OfficeTime.between(s.receivedAtMs)) + ' so far (office hours)</div>';
      return '<li class="' + cls + (s.movement === 'Returned' ? ' ret' : '') + '"' + (cls === 'now' ? ' aria-current="step"' : '') + '><div class="office">' + s.stop + '. ' + esc(s.toOffice) +
        (cls === 'now' ? '<span class="now-tag">Now</span>' : '') + '</div>' + meta + '</li>';
    }).join('');

    const actions = [];
    if (r.canReceive) actions.push('<button class="btn big grow" data-receive>' + Icons.sign + ' Receive and sign</button>');
    if (r.canRelease) actions.push('<button class="btn big grow" data-release>' + Icons.send + ' Release (forward / return / complete)</button>');

    el.innerHTML =
      '<div class="page-head"><div><div class="trk-line">' + esc(d.trk) + '</div><h1>' + esc(d.title) + '</h1></div><div>' + badge(d) + '</div></div>' +
      '<div class="status-hero s-' + (d.status === 'In Transit' && /^Returned/.test(d.lastMovement || '') ? 'returned' : esc(d.status.split(' ').pop().toLowerCase())) + '"><span class="ic">' + (d.status === 'In Transit' ? Icons.send : d.status === 'Received' ? Icons.inbox : d.status === 'Completed' ? CHECK : Icons.folder) + '</span><div class="grow"><div class="where">' + esc(whereIs(d)) + '</div><div class="small muted">' + esc(heroNote) + '</div></div></div>' +
      (actions.length ? '<div class="doc-actions">' + actions.join('') + '</div>' : '') +
      (r.wrongScans && r.wrongScans.length ? '<div class="notice warn wrong-scans"><b>Scanned by an office it was not routed to</b>' +
        r.wrongScans.map(w => '<div>' + esc(w.office) + ' (' + esc(w.by) + '), ' + esc(w.at) + '. ' + esc(w.expected) + ' at that time.</div>').join('') + '</div>' : '') +
      '<div class="grid2"><div class="card"><h2>Route so far</h2><ul class="timeline">' + timeline + '</ul></div>' +
      '<div><div class="card"><h2>Details</h2><dl class="kv">' +
      '<dt>Type</dt><dd>' + esc(d.docType) + '</dd>' + (d.pages ? '<dt>Pages</dt><dd>' + esc(d.pages) + '</dd>' : '') +
      '<dt>From</dt><dd>' + esc(d.originOffice) + '</dd><dt>Logged</dt><dd>' + esc(d.loggedAt) + ' by ' + esc(d.loggedBy) + '</dd>' +
      (d.finalDest ? '<dt>Final destination</dt><dd>' + esc(d.finalDest) + '</dd>' : '') +
      '<dt>Stops</dt><dd>' + d.stops + (d.returns ? ' (' + d.returns + ' returned)' : '') + '</dd>' +
      (d.remarks && d.status !== 'Voided' ? '<dt>Remarks</dt><dd>' + esc(d.remarks) + '</dd>' : '') + '</dl></div>' +
      '<div class="card"><h2>Print</h2><div class="row">' +
      '<button class="btn secondary grow" data-report>' + Icons.print + ' Status report</button>' +
      '<button class="btn secondary grow" data-label>' + Icons.qr + ' Tracking label</button></div>' +
      (r.canVoid ? '<button class="btn danger-text" data-void style="margin-top:12px">Void this entry</button>' : '') + '</div></div></div>';

    const reload = () => doc(el, trk);
    const q = s => el.querySelector(s);
    if (q('[data-receive]')) q('[data-receive]').onclick = () => receiveDialog(d, reload);
    if (q('[data-release]')) q('[data-release]').onclick = () => releaseDialog(d, r.previousOffice, reload);
    q('[data-label]').onclick = () => labelDialog(d.trk);
    q('[data-report]').onclick = e => busy(e.currentTarget, async () => Print.report(await Api.call('report', { trk: d.trk }))).catch(error);
    if (q('[data-void]')) q('[data-void]').onclick = () => voidDialog(d, reload);
  }

  function receiveDialog(d, done) {
    const u = App.user, mates = App.cfg.officeMates;
    const touch = navigator.maxTouchPoints > 0;
    const live = touch || !u.hasSignature;
    modal({
      title: 'Receive ' + d.trk,
      body: '<p class="small muted" style="margin-top:-6px">' + esc(d.title) + '</p>' +
        '<div class="notice info">Confirm the paper copy is in your hands, complete with its attachments, before you sign.</div>' +
        '<div class="choice"><label><input type="radio" name="m" value="live"' + (live ? ' checked' : '') + '> Sign now</label>' +
        '<label><input type="radio" name="m" value="stored"' + (live ? '' : ' checked') + (u.hasSignature ? '' : ' disabled') + '> Stored signature + PIN</label></div>' +
        (u.hasSignature ? '' : '<p class="small muted" style="margin-top:-6px">No stored signature yet. Set it up in Account.</p>') +
        '<div data-live-box><div data-pad></div><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-clear>Clear</button></div></div>' +
        '<label class="f hidden" data-pin-box><span>Your PIN</span><input type="password" inputmode="numeric" autocomplete="off" maxlength="6" data-pin></label>' +
        (mates.length ? '<label class="f"><span>Receiving for someone else? (optional)</span><select data-for><option value="">No, I am the receiver</option>' +
          mates.map(m => '<option>' + esc(m.name) + '</option>').join('') + '</select><small>You sign as yourself. The record shows "received for".</small></label>' : '') +
        '<div class="modal-foot"><button class="btn secondary" data-cancel>Cancel</button><button class="btn" data-ok>Confirm receipt</button></div>',
      onOpen: (box, close) => {
        const pad = SignaturePad.mount(box.querySelector('[data-pad]'));
        const sync = () => {
          const stored = box.querySelector('input[name=m]:checked').value === 'stored';
          box.querySelector('[data-live-box]').classList.toggle('hidden', stored);
          box.querySelector('[data-pin-box]').classList.toggle('hidden', !stored);
        };
        box.querySelectorAll('input[name=m]').forEach(i => i.addEventListener('change', sync)); sync();
        box.querySelector('[data-clear]').onclick = () => pad.clear();
        box.querySelector('[data-cancel]').onclick = () => close();
        box.querySelector('[data-ok]').onclick = e => {
          const method = box.querySelector('input[name=m]:checked').value;
          const body = { trk: d.trk, method, receivedFor: box.querySelector('[data-for]') ? box.querySelector('[data-for]').value : '' };
          if (method === 'live') { if (pad.isEmpty()) return need(box.querySelector('[data-pad]'), 'Please sign in the box first.'); body.signature = pad.toDataURL(); }
          else { body.pin = box.querySelector('[data-pin]').value; if (!/^\d{4,6}$/.test(body.pin)) return need(box.querySelector('[data-pin]'), 'Enter your 4 to 6 digit PIN.'); }
          busy(e.currentTarget, async () => {
            const res = await Api.call('receive', body);
            close(); toast('Received ' + res.trk + ' at ' + res.receivedAt + '.'); done();
          }).catch(error);
        };
      }
    });
  }

  function releaseDialog(d, previousOffice, done) {
    const lists = App.cfg.lists;
    const actions = (lists['Action'] || []).map(a => '<option>' + esc(a.label) + '</option>').join('');
    const reasons = (lists['Return Reason'] || []).map(a => '<option value="' + esc(a.code) + '" data-needs="' + (a.needsRemarks ? 1 : 0) + '">' +
      esc(a.code + ' - ' + a.label) + '</option>').join('');
    const isOrigin = d.originOffice === App.user.office;
    const prevIsOrigin = previousOffice === d.originOffice;
    modal({
      title: 'Release ' + d.trk,
      body: '<p class="small muted" style="margin-top:-6px">' + esc(d.title) + '</p>' +
        '<div class="choice"><label><input type="radio" name="n" value="forward" checked> Forward</label>' +
        (isOrigin ? '' : '<label><input type="radio" name="n" value="return"> Return</label>') +
        '<label><input type="radio" name="n" value="complete"> Complete</label></div>' +
        '<div data-sec="forward complete"><label class="f"><span>Action taken</span><select data-action><option value="">Choose\u2026</option>' + actions + '</select></label></div>' +
        '<div data-sec="forward"><label class="f"><span>Forward to</span><select data-to><option value="">Choose the next office\u2026</option>' +
        officeOptions('', App.user.office) + '</select>' +
        (d.finalDest ? '<small>Final destination named by the origin: ' + esc(d.finalDest) + '</small>' : '') + '</label></div>' +
        '<div data-sec="return"><span class="small" style="font-weight:600;color:var(--navy)">Return to</span><div class="choice">' +
        '<label><input type="radio" name="rt" value="previous" checked> <span>Previous office<br><small class="muted">' + esc(previousOffice) + '</small></span></label>' +
        (prevIsOrigin ? '' : '<label><input type="radio" name="rt" value="origin"> <span>Originating office<br><small class="muted">' + esc(d.originOffice) + '</small></span></label>') +
        '</div><label class="f"><span>Reason for return</span><select data-reason><option value="">Choose\u2026</option>' + reasons + '</select></label></div>' +
        '<div data-sec="complete"><div class="notice warn">Completing ends the route here. The originating office will see it as Completed.</div></div>' +
        '<label class="f"><span data-rem-label>Remarks (optional)</span><textarea data-remarks maxlength="1000"></textarea></label>' +
        '<div class="modal-foot"><button class="btn secondary" data-cancel>Cancel</button><button class="btn" data-ok>Release</button></div>',
      onOpen: (box, close) => {
        const next = () => box.querySelector('input[name=n]:checked').value;
        const sync = () => {
          box.querySelectorAll('[data-sec]').forEach(s => s.classList.toggle('hidden', s.dataset.sec.split(' ').indexOf(next()) < 0));
          const opt = box.querySelector('[data-reason]').selectedOptions[0];
          const needs = next() === 'return' && opt && opt.dataset.needs === '1';
          box.querySelector('[data-rem-label]').textContent = needs ? 'Remarks (required for this reason)' : 'Remarks (optional)';
          box.querySelector('[data-ok]').textContent = next() === 'forward' ? 'Forward' : next() === 'return' ? 'Return' : 'Mark completed';
        };
        box.querySelectorAll('input[name=n]').forEach(i => i.addEventListener('change', sync));
        box.querySelector('[data-reason]').addEventListener('change', sync); sync();
        box.querySelector('[data-cancel]').onclick = () => close();
        box.querySelector('[data-ok]').onclick = e => {
          const body = { trk: d.trk, next: next(), remarks: box.querySelector('[data-remarks]').value.trim() };
          if (body.next !== 'return') { body.actionTaken = box.querySelector('[data-action]').value; if (!body.actionTaken) return need(box.querySelector('[data-action]'), 'Choose the action taken.'); }
          if (body.next === 'forward') { body.toOffice = box.querySelector('[data-to]').value; if (!body.toOffice) return need(box.querySelector('[data-to]'), 'Choose the office to forward to.'); }
          if (body.next === 'return') {
            body.returnTo = (box.querySelector('input[name=rt]:checked') || {}).value || 'previous';
            body.reasonCode = box.querySelector('[data-reason]').value;
            if (!body.reasonCode) return need(box.querySelector('[data-reason]'), 'Choose the reason for return.');
            const opt = box.querySelector('[data-reason]').selectedOptions[0];
            if (opt.dataset.needs === '1' && !body.remarks) return need(box.querySelector('[data-remarks]'), 'Remarks are required for this reason.');
          }
          busy(e.currentTarget, async () => {
            const res = await Api.call('release', body);
            close(); toast(res.trk + ': ' + res.outcome + '.'); done();
          }).catch(error);
        };
      }
    });
  }

  function voidDialog(d, done) {
    modal({
      title: 'Void ' + d.trk,
      body: '<p>Voiding keeps the record but marks it cancelled. Use it for a wrong or duplicate entry.</p>' +
        '<label class="f"><span>Reason</span><textarea data-reason maxlength="500"></textarea></label>' +
        '<div class="modal-foot"><button class="btn secondary" data-cancel>Cancel</button><button class="btn danger" data-ok>Void entry</button></div>',
      onOpen: (box, close) => {
        box.querySelector('[data-cancel]').onclick = () => close();
        box.querySelector('[data-ok]').onclick = e => {
          const reason = box.querySelector('[data-reason]').value.trim();
          if (!reason) return need(box.querySelector('[data-reason]'), 'Please give a reason.');
          busy(e.currentTarget, async () => { await Api.call('voidDoc', { trk: d.trk, reason }); close(); toast(d.trk + ' voided.'); done(); }).catch(error);
        };
      }
    });
  }

  /** Corner picker + print. Settings start from the office's saved choice. */
  function labelDialog(trk) {
    const s = Object.assign({}, App.cfg.label);
    const corners = ['UL', 'UR', 'LL', 'LR'];
    modal({
      title: 'Print tracking label',
      body: '<div class="row" style="align-items:flex-start;gap:16px"><div class="qr-preview">' + QR.svg(trk) +
        '<div class="mono" style="text-align:center;font-weight:700">' + esc(trk) + '</div></div>' +
        '<div class="grow"><p class="small" style="margin-top:0">Put the document\'s <b>first page</b> in the printer. Only this small QR code and number are printed, in the corner you pick.</p></div></div>' +
        '<label class="f"><span>Paper</span><select data-paper>' + Object.keys(Print.PAPER).map(k => '<option value="' + k + '"' + (k === s.paper ? ' selected' : '') + '>' + Print.PAPER_NAMES[k] + '</option>').join('') + '</select></label>' +
        '<div class="choice"><label><input type="radio" name="o" value="portrait"' + (s.orientation !== 'landscape' ? ' checked' : '') + '> Portrait</label>' +
        '<label><input type="radio" name="o" value="landscape"' + (s.orientation === 'landscape' ? ' checked' : '') + '> Landscape</label></div>' +
        '<span class="small" style="font-weight:600;color:var(--navy)">Corner (keep it clear of the header and text)</span>' +
        '<div class="choice" style="grid-template-columns:1fr 1fr">' + corners.map(c => '<label><input type="radio" name="c" value="' + c + '"' + (c === s.corner ? ' checked' : '') + '> ' + Print.CORNERS[c] + '</label>').join('') + '</div>' +
        '<label class="f" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-remember checked style="width:18px;height:18px"> <span style="margin:0;font-weight:500">Remember as my office\'s default</span></label>' +
        '<p class="small muted">Size: 2 cm QR code with the number in 8 pt bold, 1 cm from the page edges. Fine-tune the position in My Account &gt; Label settings.</p>' +
        '<div class="modal-foot"><button class="btn secondary" data-cancel>Cancel</button><button class="btn" data-ok>' + Icons.print + ' Print label</button></div>',
      onOpen: (box, close) => {
        box.querySelector('[data-cancel]').onclick = () => close();
        box.querySelector('[data-ok]').onclick = async () => {
          s.paper = box.querySelector('[data-paper]').value;
          s.orientation = box.querySelector('input[name=o]:checked').value;
          s.corner = box.querySelector('input[name=c]:checked').value;
          const remember = box.querySelector('[data-remember]').checked;
          close();
          Print.label(trk, s, false);
          if (remember && !isViewer()) {
            App.cfg.label = Object.assign({}, s);
            Api.call('saveLabel', { label: s }).catch(error);
          }
        };
      }
    });
  }

  // ---------------- new document ----------------
  async function newdoc(el) {
    if (isViewer()) { el.innerHTML = '<div class="notice warn">Viewer accounts cannot log documents.</div>'; return; }
    const types = (App.cfg.lists['Document Type'] || []).map(t => '<option>' + esc(t.label) + '</option>').join('');
    el.innerHTML = '<h1>Log a document</h1><p class="muted">Choose only the <b>first</b> office. Each office picks the next one.</p>' +
      '<form class="card" data-form autocomplete="off">' +
      '<label class="f"><span>Title / subject</span><input type="text" name="title" maxlength="300" required>' +
      '<small>Keep it general. Do not include patient or client names, diagnoses or case numbers.</small></label>' +
      '<div class="grid2"><label class="f"><span>Document type</span><select name="docType" required><option value="">Choose\u2026</option>' + types + '</select></label>' +
      '<label class="f"><span>Pages / attachments (optional)</span><input type="text" name="pages" maxlength="100" placeholder="e.g. 3 pages, 2 attachments"></label></div>' +
      '<div class="grid2"><label class="f"><span>Send to (first office)</span><select name="firstOffice" required><option value="">Choose\u2026</option>' + officeOptions('', App.user.office) + '</select></label>' +
      '<label class="f"><span>Final destination (optional)</span><select name="finalDest"><option value="">Not specified</option>' + officeOptions('', '') + '</select>' +
      '<small>Only if you already know where it must end up.</small></label></div>' +
      '<label class="f"><span>Remarks (optional)</span><textarea name="remarks" maxlength="1000"></textarea></label>' +
      '<button class="btn big block" type="submit">Log and get tracking number</button></form>';
    const form = el.querySelector('[data-form]');
    // One id per filled-in form: if the first try times out and they press again, the server knows it is the same document.
    const reqId = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    form.onsubmit = e => {
      e.preventDefault();
      const doc = Object.fromEntries(new FormData(form).entries());
      if (!doc.title.trim()) return need(form.title, 'Type the title or subject.');
      if (!doc.docType) return need(form.docType, 'Choose the document type.');
      if (!doc.firstOffice) return need(form.firstOffice, 'Choose the first office to send it to.');
      busy(form.querySelector('[type=submit]'), async () => {
        const r = await Api.call('logDoc', { doc, reqId });
        el.innerHTML = '<div class="card" style="text-align:center"><div class="notice ok">Logged and sent to ' + esc(doc.firstOffice) + '.</div>' +
          '<div class="qr-preview">' + QR.svg(r.trk) + '</div><div class="big-trk">' + esc(r.trk) + '</div>' +
          '<p class="muted">Print the label on the document\'s first page, then bring the paper copy to ' + esc(doc.firstOffice) + '.</p>' +
          '<div class="row" style="justify-content:center"><button class="btn big" data-label>' + Icons.qr + ' Print label</button>' +
          '<a class="btn secondary big" href="#/doc/' + esc(r.trk) + '">Open document</a><a class="btn ghost" href="#/new" data-again>Log another</a></div></div>';
        el.querySelector('[data-label]').onclick = () => labelDialog(r.trk);
        el.querySelector('[data-again]').onclick = e2 => { e2.preventDefault(); newdoc(el); };
      }).catch(error);
    };
  }

  // ---------------- my office's documents ----------------
  async function mine(el) {
    el.innerHTML = '<div class="page-head"><div><h1>Sent by my office</h1><p class="muted">' + esc(App.user.office) + '</p></div>' +
      '<select data-filter style="max-width:220px"><option value="">All</option><option value="open">Still moving</option>' +
      '<option>Completed</option><option>Voided</option></select></div><div class="card" data-body>' + loading + '</div>';
    let r;
    const draw = () => {
      const f = el.querySelector('[data-filter]').value;
      const docs = r.docs.filter(d => !f || (f === 'open' ? (d.status === 'In Transit' || d.status === 'Received') : d.status === f));
      el.querySelector('[data-body]').innerHTML = docs.length ? '<ul class="list">' + docs.map(d => docItem(d,
        (d.status === 'In Transit' || d.status === 'Received') ? (d.status === 'Received' ? esc(OfficeTime.format(OfficeTime.between(d.statusSinceMs))) + ' there (office hours)' : esc(since(d.statusSinceMs)) + ' there') : esc(d.statusSince))).join('') + '</ul>'
        : emptyBox(f ? 'No documents with this status.' : 'No documents sent yet.');
      wireItems(el);
    };
    el.querySelector('[data-filter]').onchange = draw;
    await fresh('mine', 'myOffice', { days: 180 }, x => { r = x; draw(); });
  }

  // ---------------- reports (Admin, Viewer) ----------------
  async function reports(el) {
    if (!isAdmin()) { el.innerHTML = '<div class="notice warn">Reports are for Admin accounts.</div>'; return; }
    const today = new Date(), first = new Date(today.getFullYear(), today.getMonth(), 1);
    const iso = x => new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    el.innerHTML = '<div class="page-head"><div><h1>Reports</h1></div></div><div class="card"><div class="filters">' +
      '<label class="f"><span>From</span><input type="date" data-from value="' + iso(first) + '"></label>' +
      '<label class="f"><span>To</span><input type="date" data-to value="' + iso(today) + '"></label>' +
      '<label class="f"><span>Status</span><select data-status><option value="">All</option><option>In Transit</option><option>Received</option><option>Completed</option><option>Voided</option></select></label>' +
      '<label class="f"><span>Office</span><select data-office><option value="">All offices</option>' + officeOptions('', '') + '</select></label>' +
      '<label class="f"><span>Search</span><input type="search" data-q placeholder="Tracking no., title, type\u2026"></label>' +
      '<button class="btn" data-run>Show</button></div></div><div data-out></div>';
    const run = async () => {
      const out = el.querySelector('[data-out]');
      out.innerHTML = loading;
      const p = { from: el.querySelector('[data-from]').value, to: el.querySelector('[data-to]').value };
      const [s, list] = await Promise.all([Api.call('stats', p), Api.call('search', Object.assign({
        status: el.querySelector('[data-status]').value, office: el.querySelector('[data-office]').value, q: el.querySelector('[data-q]').value }, p))]);
      const t = s.totals;
      out.innerHTML = '<div class="stats">' + [['Logged', t.logged], ['In transit', t.inTransit], ['Received, pending', t.received], ['Completed', t.completed], ['Voided', t.voided]]
        .map(x => '<div class="stat"><b>' + x[1] + '</b><span>' + x[0] + '</span></div>').join('') + '</div>' +
        '<div class="card"><h2>Time held per office</h2><p class="small muted">Time held counts 8:00 AM to 5:00 PM, Monday to Friday only, without the no-work days.</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Office</th><th class="num">Received</th><th class="num">Average time held (office hours)</th><th class="num">Pending now</th><th class="num">Returns made</th></tr></thead><tbody>' +
        (s.offices.map(o => '<tr><td>' + esc(o.office) + '</td><td class="num">' + o.received + '</td><td class="num">' + (o.avgHeldMinutes == null ? '<span class="muted">\u2013</span>' : OfficeTime.format(o.avgHeldMinutes)) +
          '</td><td class="num">' + o.pending + '</td><td class="num">' + o.returnsMade + '</td></tr>').join('') || '<tr><td colspan="5" class="muted">No office has received documents in these dates.</td></tr>') +
        '</tbody></table></div></div>' +
        (s.reasons.length ? '<div class="card"><h2>Return reasons</h2><table class="tbl"><tbody>' + s.reasons.map(x => '<tr><td>' + esc(x.reason) + '</td><td class="num" style="width:60px">' + x.count + '</td></tr>').join('') + '</tbody></table></div>' : '') +
        '<div class="card"><h2>Documents ' + count(list.total) + (list.total > 500 ? ' <span class="muted small">newest 500 shown</span>' : '') + '</h2>' +
        (list.docs.length ? '<ul class="list">' + list.docs.map(d => docItem(d, esc(d.loggedAt))).join('') + '</ul>' : emptyBox('No documents match these filters.', 'Try a wider date range, or choose All.')) + '</div>';
      wireItems(out);
    };
    el.querySelector('[data-run]').onclick = e => busy(e.currentTarget, run).catch(error);
    run().catch(error);
  }

  // ---------------- my account ----------------
  async function account(el) {
    const u = App.user, s = App.cfg.label;
    el.innerHTML = '<h1>My account</h1>' +
      '<div class="card"><dl class="kv"><dt>Name</dt><dd>' + esc(u.name) + '</dd><dt>Position</dt><dd>' + esc(u.position) + '</dd>' +
      '<dt>Office</dt><dd>' + esc(u.office) + '</dd><dt>Role</dt><dd>' + esc(u.role) + '</dd><dt>Username</dt><dd class="mono">' + esc(u.username) + '</dd></dl></div>' +
      '<div class="card"><h2>Stored signature and PIN</h2><p class="small muted">For signing on a desktop without a touchscreen. Your PIN is personal: never share it, not even with your secretary.</p>' +
      '<div data-sig>' + (u.hasSignature ? '<div class="notice ok">Your stored signature is set up.' + (u.pinLocked ? ' <b>PIN locked: ask ICTU to reset it.</b>' : '') + '</div>' : '<div class="notice warn">Not set up yet.</div>') + '</div>' +
      '<button class="btn secondary" data-set-sig>' + (u.hasSignature ? 'Replace signature and PIN' : 'Set up signature and PIN') + '</button></div>' +
      (isViewer() ? '' : '<div class="card"><h2>Label settings for ' + esc(u.office) + '</h2><p class="small muted">Saved for everyone in your office. Print a test on plain paper to check the position, then adjust.</p>' +
      '<div class="grid2"><label class="f"><span>Paper</span><select data-paper>' + Object.keys(Print.PAPER).map(k => '<option value="' + k + '"' + (k === s.paper ? ' selected' : '') + '>' + Print.PAPER_NAMES[k] + '</option>').join('') + '</select></label>' +
      '<label class="f"><span>Orientation</span><select data-orient><option value="portrait">Portrait</option><option value="landscape"' + (s.orientation === 'landscape' ? ' selected' : '') + '>Landscape</option></select></label></div>' +
      '<label class="f"><span>Corner</span><select data-corner>' + Object.keys(Print.CORNERS).map(c => '<option value="' + c + '"' + (c === s.corner ? ' selected' : '') + '>' + Print.CORNERS[c] + '</option>').join('') + '</select></label>' +
      '<div class="grid2"><label class="f"><span>Move right (mm, negative = left)</span><input type="number" step="0.5" min="-30" max="30" data-ox value="' + s.offsetX + '"></label>' +
      '<label class="f"><span>Move down (mm, negative = up)</span><input type="number" step="0.5" min="-30" max="30" data-oy value="' + s.offsetY + '"></label></div>' +
      '<div class="row"><button class="btn secondary" data-test>Print test page</button><button class="btn" data-save-label>Save</button></div></div>') +
      '<div class="card"><h2>Change password</h2><form data-pw autocomplete="off">' +
      '<label class="f"><span>Current password</span><input type="password" name="oldPassword" autocomplete="current-password"></label>' +
      '<label class="f"><span>New password</span><input type="password" name="newPassword" autocomplete="new-password"><small>At least 8 characters, with letters and numbers.</small></label>' +
      '<button class="btn" type="submit">Change password</button></form></div>' +
      '<button class="btn secondary block" data-logout>Log out</button>' +
      '<p class="small muted" style="text-align:center;margin-top:16px">' + esc(App.cfg.app.name) + ' v' + esc(App.cfg.app.version) + ' &middot; app ' + esc(App.VERSION) + '</p>';

    const q = x => el.querySelector(x);
    q('[data-set-sig]').onclick = () => signatureSetup(() => account(el));
    const labelNow = () => ({ paper: q('[data-paper]').value, orientation: q('[data-orient]').value, corner: q('[data-corner]').value,
      offsetX: Number(q('[data-ox]').value) || 0, offsetY: Number(q('[data-oy]').value) || 0 });
    if (q('[data-test]')) {
      q('[data-test]').onclick = () => Print.label('DT-0000-00-000', labelNow(), true);
      q('[data-save-label]').onclick = e => busy(e.currentTarget, async () => {
        await Api.call('saveLabel', { label: labelNow() }); App.cfg.label = labelNow(); toast('Label settings saved for ' + u.office + '.');
      }).catch(error);
    }
    q('[data-pw]').onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries());
      busy(e.target.querySelector('[type=submit]'), async () => { await Api.call('changePassword', f); e.target.reset(); toast('Password changed.'); }).catch(error);
    };
    q('[data-logout]').onclick = () => App.logout();
  }

  function signatureSetup(done) {
    modal({
      title: 'Stored signature and PIN',
      body: '<p class="small">Sign the way you sign official documents. This stored signature is stamped only when you enter your PIN, and the record marks it "Stored signature (PIN)".</p>' +
        '<div class="choice"><label><input type="radio" name="src" value="draw" checked> Draw it</label>' +
        '<label><input type="radio" name="src" value="upload"> Upload a picture</label></div>' +
        '<div data-draw-box><div data-pad></div><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-clear>Clear</button></div></div>' +
        '<div class="hidden" data-upload-box><p class="small muted" style="margin-top:0">Sign in dark ink on plain white paper, then take a clear photo or scan (PNG or JPG). The white background is removed for you.</p>' +
        '<input type="file" accept="image/png,image/jpeg" class="hidden" data-file>' +
        '<button class="btn secondary block" data-pick>Choose a picture</button>' +
        '<div class="sig-preview hidden" data-preview><small class="muted">This is how your signature will look on receipts.</small></div></div>' +
        '<div class="grid2"><label class="f"><span>New PIN (4 to 6 digits)</span><input type="password" inputmode="numeric" maxlength="6" data-pin autocomplete="off"></label>' +
        '<label class="f"><span>Repeat PIN</span><input type="password" inputmode="numeric" maxlength="6" data-pin2 autocomplete="off"></label></div>' +
        '<label class="f"><span>Your password (to confirm it is you)</span><input type="password" data-pw autocomplete="current-password"></label>' +
        '<div class="notice info small">Privacy notice: your signature image and a scrambled (hashed) copy of your PIN are stored in the office\'s private Google account, ' +
        'only to record document receipts, as allowed by the Data Privacy Act (RA 10173). Ask ICTU to see or correct your record.</div>' +
        '<div class="modal-foot"><button class="btn secondary" data-cancel>Cancel</button><button class="btn" data-ok>Save</button></div>',
      onOpen: (box, close) => {
        const pad = SignaturePad.mount(box.querySelector('[data-pad]'));
        const file = box.querySelector('[data-file]'), preview = box.querySelector('[data-preview]');
        let uploaded = '';
        const source = () => box.querySelector('input[name=src]:checked').value;
        box.querySelectorAll('input[name=src]').forEach(r => r.onchange = () => {
          box.querySelector('[data-draw-box]').classList.toggle('hidden', source() !== 'draw');
          box.querySelector('[data-upload-box]').classList.toggle('hidden', source() !== 'upload');
        });
        box.querySelector('[data-clear]').onclick = () => pad.clear();
        box.querySelector('[data-pick]').onclick = () => file.click();
        file.onchange = async () => {
          const f = file.files[0]; file.value = '';
          if (!f) return;
          try {
            uploaded = await SignaturePad.fromImageFile(f);
            let img = preview.querySelector('img');
            if (!img) { img = new Image(); img.alt = 'Your signature as it will be stamped'; preview.prepend(img); }   // added once a picture is chosen, so no empty image shows
            img.src = uploaded; preview.classList.remove('hidden');
            box.querySelector('[data-pick]').textContent = 'Choose a different picture';
          } catch (err) { uploaded = ''; preview.classList.add('hidden'); toast(err.message, true); }
        };
        box.querySelector('[data-cancel]').onclick = () => close();
        box.querySelector('[data-ok]').onclick = e => {
          const pin = box.querySelector('[data-pin]').value;
          const upload = source() === 'upload';
          if (upload && !uploaded) return toast('Choose a picture of your signature first.', true);
          if (!upload && pad.isEmpty()) return need(box.querySelector('[data-pad]'), 'Please sign in the box first.');
          if (!/^\d{4,6}$/.test(pin)) return need(box.querySelector('[data-pin]'), 'The PIN must be 4 to 6 digits.');
          if (pin !== box.querySelector('[data-pin2]').value) return need(box.querySelector('[data-pin2]'), 'The two PINs do not match.');
          if (/^(\d)\1+$/.test(pin) || '0123456789'.indexOf(pin) >= 0) return toast('Choose a PIN that is harder to guess.', true);
          busy(e.currentTarget, async () => {
            const r = await Api.call('setSignature', { signature: upload ? uploaded : pad.toDataURL(), pin, password: box.querySelector('[data-pw]').value });
            App.user = r.user; close(); toast('Stored signature and PIN saved.'); done();
          }).catch(error);
        };
      }
    });
  }

  // ---------------- admin ----------------
  async function admin(el) {
    if (!isAdmin()) { el.innerHTML = '<div class="notice warn">Admin only.</div>'; return; }
    el.innerHTML = '<div class="page-head"><h1>Admin</h1><button class="btn" data-new>+ New user</button></div>' +
      '<div class="card"><h2>Users</h2><input type="search" placeholder="Search name, office, username\u2026" data-q style="margin-bottom:10px"><div class="tbl-wrap" data-users>' + loading + '</div></div>' +
      '<div class="card"><h2>Offices</h2><div data-offices>' + loading + '</div>' +
      '<div class="row" style="margin-top:10px"><input type="text" class="grow" placeholder="New office name\u2026" data-new-office>' +
      '<input type="text" style="max-width:110px" placeholder="Code\u2026" data-new-code><button class="btn secondary" data-add-office>Add</button></div></div>' +
      '<div class="card" data-hours><h2>Office hours and No-work days</h2>' + loading + '</div>' +
      '<div class="card" data-backup><h2>Backup and archive</h2>' + loading + '</div>' +
      '<p class="small muted">Document types, actions and return reasons are edited in the Lists tab of the Google Sheet.</p>';
    backupCard(el.querySelector('[data-backup]'));
    hoursCard(el.querySelector('[data-hours]'));
    const [users, offices] = await Promise.all([Api.call('listUsers'), Api.call('listOffices')]);
    const drawUsers = () => {
      const q = el.querySelector('[data-q]').value.toLowerCase();
      const rows = users.users.filter(x => !q || [x.name, x.username, x.office, x.role].join(' ').toLowerCase().indexOf(q) >= 0);
      el.querySelector('[data-users]').innerHTML = '<table class="tbl users"><thead><tr><th>Name</th><th>Office</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>' +
        rows.map(x => '<tr><td><b>' + esc(x.name) + '</b><br><span class="mono small muted">' + esc(x.username) + '</span></td><td>' + esc(x.office) + '</td><td>' + esc(x.role) + '</td>' +
          '<td>' + esc(x.status) + (x.mustChange ? '<br><small class="muted">temp password</small>' : '') + (x.pinLocked ? '<br><small style="color:var(--red)">PIN locked</small>' : '') +
          (x.hasSignature ? '' : '<br><small class="muted">no stored signature</small>') + '</td>' +
          '<td><button class="btn secondary" data-u="' + esc(x.username) + '">Manage</button></td></tr>').join('') + '</tbody></table>';
      el.querySelectorAll('[data-u]').forEach(b => b.onclick = () => manageUser(users.users.filter(x => x.username === b.dataset.u)[0], () => admin(el)));
    };
    el.querySelector('[data-q]').oninput = drawUsers; drawUsers();
    el.querySelector('[data-offices]').innerHTML = '<table class="tbl"><tbody>' + offices.offices.map(o => '<tr><td>' + esc(o.office) + '</td><td class="mono">' + esc(o.code) + '</td>' +
      '<td>' + (o.active ? 'Active' : '<span class="muted">Inactive</span>') + '</td><td style="text-align:right"><button class="btn ghost" data-o="' + esc(o.office) + '" data-active="' + (o.active ? 1 : 0) + '">' +
      (o.active ? 'Deactivate' : 'Activate') + '</button></td></tr>').join('') + '</tbody></table>';
    el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => busy(b, async () => {
      await Api.call('saveOffice', { office: b.dataset.o, active: b.dataset.active !== '1' }); await App.refreshConfig(); admin(el);
    }).catch(error));
    el.querySelector('[data-add-office]').onclick = e => {
      const name = el.querySelector('[data-new-office]').value.trim();
      if (!name) return need(el.querySelector('[data-new-office]'), 'Type the office name.');
      busy(e.currentTarget, async () => {
        await Api.call('saveOffice', { office: name, code: el.querySelector('[data-new-code]').value.trim(), active: true });
        await App.refreshConfig(); toast('Office added.'); admin(el);
      }).catch(error);
    };
    el.querySelector('[data-new]').onclick = () => userForm(null, () => admin(el));
  }

  // ---------------- office hours and no-work days (Admin) ----------------
  // Every change is saved at once (the whole list is sent), then the page's copy used for "so far" counts is refreshed.
  async function hoursCard(box) {
    let days;
    try { days = (await Api.call('noWorkDays')).days; }
    catch (e) { box.innerHTML = '<h2>Office hours and No-work days</h2><div class="notice warn">' + esc(e.message) + '</div>'; return; }
    const year = new Date().getFullYear();
    const years = [year - 1, year, year + 1];
    let saving = false;   // one save at a time, so a quick second click cannot bring back a removed day
    const save = async list => {
      if (saving) { toast('Please wait, still saving.'); return; }
      saving = true;
      try {
        const r = await Api.call('saveNoWorkDays', { days: list });
        days = r.days; draw();   // the server's list is the truth, even if the refresh below fails
        try { await App.refreshConfig(); } catch (e) { /* counts on other screens catch up at the next sign-in */ }
      } finally { saving = false; }
    };
    const draw = () => {
      box.innerHTML = '<h2>Office hours and No-work days</h2>' +
        '<p>Time held counts 8:00 AM to 5:00 PM, Monday to Friday only.</p>' +
        '<p class="small muted">Weekends and the days below are not counted. This applies to every time held shown in the app, including older documents.</p>' +
        (days.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Name (optional)</th><th></th></tr></thead><tbody>' +
          days.map(x => '<tr><td class="mono">' + esc(x.date) + '</td><td>' + esc(x.name) + '</td><td style="text-align:right"><button class="btn ghost" data-rm="' + esc(x.date) + '">Remove</button></td></tr>').join('') + '</tbody></table></div>'
          : '<p class="empty">No no-work days yet.</p>') +
        '<div class="row" style="margin-top:10px"><input type="date" data-nd aria-label="Date"><input type="text" class="grow" maxlength="80" placeholder="Name, for example Christmas Day (optional)" data-nn aria-label="Name">' +
        '<button class="btn secondary" data-add>Add day</button></div>' +
        '<div class="row" style="margin-top:10px"><select data-hy aria-label="Year">' + years.map(y => '<option' + (y === year ? ' selected' : '') + '>' + y + '</option>').join('') + '</select>' +
        '<button class="btn secondary" data-ph>Add Philippine holidays for <span data-hyt>' + year + '</span></button></div>' +
        '<p class="small muted">This adds the regular holidays only. Type in Maundy Thursday, Good Friday, Eid\u2019l Fitr, Eid\u2019l Adha and any special non-working days yourself, as the proclamation gives them.</p>';
      box.querySelector('[data-hy]').onchange = e => { box.querySelector('[data-hyt]').textContent = e.target.value; };
      box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => busy(b, () => save(days.filter(x => x.date !== b.dataset.rm))).catch(error));
      box.querySelector('[data-add]').onclick = e => {
        const d = box.querySelector('[data-nd]');
        if (!d.value) return need(d, 'Pick the date.');
        if (days.some(x => x.date === d.value)) return need(d, 'That date is already on the list.');
        busy(e.currentTarget, () => save(days.concat([{ date: d.value, name: box.querySelector('[data-nn]').value.trim() }]))).then(() => toast('Day added.')).catch(error);
      };
      box.querySelector('[data-ph]').onclick = e => busy(e.currentTarget, async () => {
        const r = await Api.call('philippineHolidays', { year: Number(box.querySelector('[data-hy]').value) });
        const have = {}; days.forEach(x => { have[x.date] = 1; });
        const add = r.days.filter(x => !have[x.date]);
        if (!add.length) return toast('Those holidays are already on the list.');
        await save(days.concat(add)); toast(add.length + ' holidays added.');
      }).catch(error);
    };
    draw();
  }

  // ---------------- backup and archive (Admin) ----------------
  async function backupCard(box, note) {
    let st;
    try { st = await Api.call('backupStatus'); } catch (e) { box.innerHTML = '<h2>Backup and archive</h2>' + (note || '') + '<div class="notice warn">' + esc(e.message) + '</div>'; return; }
    const thisYear = new Date().getFullYear();
    const years = []; for (let y = thisYear - 1; y >= thisYear - 6; y--) years.push(y);
    const daily = st.dailyOn === null ? 'Not set up yet' : st.dailyOn ? 'On, every night at about 1:00 AM' : 'Off';
    box.innerHTML = '<h2>Backup and archive</h2>' +
      '<p>A backup is a full copy of this Sheet, kept in a private Drive folder. The newest ' + esc(st.keep) + ' are kept.</p>' +
      '<dl class="kv"><dt>Last backup</dt><dd>' + (st.last ? esc(st.last) : 'No backup yet') + '</dd>' +
      '<dt>Daily backup</dt><dd>' + esc(daily) + '</dd>' +
      '<dt>Backups kept</dt><dd>' + esc(st.kept) + '</dd>' +
      '<dt>Folder</dt><dd>' + (st.folderUrl ? '<a href="' + esc(st.folderUrl) + '" target="_blank" rel="noopener">Open the backup folder</a>' : 'Made on the first backup') + '</dd></dl>' +
      (st.folderShared ? '<p class="notice warn">The backup folder is shared. Make it private in Google Drive.</p>' : '') +
      '<div class="row"><button class="btn" data-bk>Back up now</button>' +
      '<button class="btn secondary" data-daily>' + (st.dailyOn ? 'Turn daily backup off' : 'Turn daily backup on') + '</button></div>' +
      '<h3 style="margin-top:18px">Archive a year</h3>' +
      '<p class="small muted">Moves the finished documents of a past year, with their route and audit lines, to their own Sheet in the backup folder. This keeps the app quick. Documents still open stay where they are. Only years before ' + thisYear + ' can be archived.</p>' +
      '<div class="row"><select data-year aria-label="Year to archive">' + years.map(y => '<option>' + y + '</option>').join('') + '</select>' +
      '<button class="btn secondary" data-check>Check</button></div><div data-arc></div>';
    box.querySelector('[data-bk]').onclick = e => busy(e.currentTarget, async () => {
      await Api.call('backupNow'); toast('Backed up.'); backupCard(box);
    }).catch(error);
    box.querySelector('[data-daily]').onclick = e => busy(e.currentTarget, async () => {
      await Api.call('setDailyBackup', { on: !st.dailyOn }); toast(st.dailyOn ? 'Daily backup is off.' : 'Daily backup is on.'); backupCard(box);
    }).catch(error);
    const out = box.querySelector('[data-arc]');
    if (note) out.innerHTML = note;
    box.querySelector('[data-check]').onclick = e => busy(e.currentTarget, async () => {
      const year = Number(box.querySelector('[data-year]').value);
      const p = await Api.call('archivePreview', { year });
      if (!p.documents && !p.auditRows && !p.routeRows && !p.wrongScans) { out.innerHTML = '<p class="notice">Nothing to archive for ' + year + '.' + (p.stillOpen ? ' ' + esc(p.stillOpen) + ' open documents stay.' : '') + '</p>'; return; }
      out.innerHTML = '<div class="notice"><p><b>' + year + ' would move:</b></p><ul>' +
        '<li>' + esc(p.documents) + ' finished documents</li><li>' + esc(p.routeRows) + ' route lines</li><li>' + esc(p.auditRows) + ' audit lines</li>' +
        '<li>' + esc(p.wrongScans) + ' wrong-office scans</li></ul><p>' + esc(p.stillOpen) + ' documents of ' + year + ' are still open and will stay.</p></div>' +
        '<button class="btn danger" data-go>Archive ' + year + '</button>';
      out.querySelector('[data-go]').onclick = async ev => {
        const goBtn = ev.currentTarget;   // read before the await: currentTarget is cleared once the handler yields
        const ok = await confirmBox('Archive ' + year + '?',
          'The finished documents of ' + year + ' will be moved out of this Sheet into their own archive file. A backup is made first. People who look up one of those numbers will be told it was archived. This cannot be undone from the app. Go ahead?', 'Archive ' + year, true);
        if (!ok) return;
        busy(goBtn, async () => {
          const r = await Api.call('archiveYear', { year, confirm: true });
          const result = '<div class="notice ' + (r.partial ? 'warn' : '') + '"><p>' + esc(r.message) + '</p><p>' + esc(r.documents) + ' documents, ' + esc(r.routeRows) + ' route lines and ' + esc(r.auditRows) + ' audit lines moved.</p>' +
            (r.partial ? '<p>It stopped to stay within the time limit. Press Check, then Archive ' + year + ' again to continue.</p>' : '') +
            (r.fileUrl ? '<p><a href="' + esc(r.fileUrl) + '" target="_blank" rel="noopener">Open the archive file</a></p>' : '') + '</div>';
          backupCard(box, result);   // reload the status and clear the old Check result
        }).catch(error);
      };
    }).catch(error);
  }

  function showTempPassword(username, pw) {
    modal({ title: 'Temporary password',
      body: '<p>Give these to the user in person or by private message. They must change the password at first login. This password is shown only once.</p>' +
        '<dl class="kv"><dt>Username</dt><dd class="mono">' + esc(username) + '</dd><dt>Password</dt><dd class="mono" style="font-size:1.3rem">' + esc(pw) + '</dd></dl>' +
        '<div class="modal-foot"><button class="btn" data-ok>Done</button></div>',
      onOpen: (box, close) => { box.querySelector('[data-ok]').onclick = () => close(); } });
  }

  function userForm(u, done) {
    const roles = App.cfg.roles;
    modal({
      title: u ? 'Edit ' + u.username : 'New user',
      body: '<form data-f autocomplete="off">' + (u ? '' : '<label class="f"><span>Pick from the employee masterlist (optional)</span>' +
        '<input type="search" list="emp-list" data-emp placeholder="Loading the masterlist\u2026" disabled><datalist id="emp-list"></datalist>' +
        '<small data-emp-note>Type a surname, then choose the person. You can still change any detail below.</small></label>' +
        '<label class="f"><span>Username</span><input type="text" name="username" placeholder="e.g. TRCD_DelacruzJM" autocapitalize="off"><small>Letters, numbers, dots or underscores. Not case sensitive when logging in.</small></label>') +
        '<label class="f"><span>Full name</span><input type="text" name="name" value="' + esc(u ? u.name : '') + '"></label>' +
        '<label class="f"><span>Designation</span><input type="text" name="position" value="' + esc(u ? u.position : '') + '"></label>' +
        '<label class="f"><span>Office (section or division)</span><select name="office">' +
        (u ? '' : '<option value="">Choose\u2026</option>') +
        (u && App.cfg.offices.indexOf(u.office) < 0 ? '<option value="' + esc(u.office) + '" selected>' + esc(u.office) + ' (inactive)</option>' : '') +
        officeOptions(u ? u.office : '', '') + '</select></label>' +
        '<label class="f"><span>Role</span><select name="role">' + [roles.USER, roles.VIEWER, roles.ADMIN].map(r => '<option' + (u && u.role === r ? ' selected' : '') + '>' + esc(r) + '</option>').join('') + '</select>' +
        '<small>Section User: logs, receives and releases documents. Viewer: looks up and prints only. Admin: ICTU.</small></label>' +
        '<div class="modal-foot"><button type="button" class="btn secondary" data-cancel>Cancel</button><button class="btn" type="submit">' + (u ? 'Save' : 'Create user') + '</button></div></form>',
      onOpen: (box, close) => {
        box.querySelector('[data-cancel]').onclick = () => close();
        const f = box.querySelector('[data-f]');
        if (!u) employeePicker(box, f);
        f.onsubmit = e => {
          e.preventDefault();
          const user = Object.fromEntries(new FormData(f).entries());
          if (u) user.username = u.username;
          if (u && user.office === u.office) delete user.office;   // unchanged, so an inactive office is not rejected
          if (!u && !user.office) return need(f.office, 'Choose the office.');
          busy(f.querySelector('[type=submit]'), async () => {
            if (u) { await Api.call('updateUser', { user }); close(); toast('Saved.'); done(); }
            else {
              const isNew = App.cfg.offices.indexOf(user.office) < 0;
              if (isNew) await Api.call('saveOffice', { office: user.office, code: officeCode(user.office), active: true });
              const r = await Api.call('createUser', { user });
              if (isNew) await App.refreshConfig();
              close(); done(); showTempPassword(r.username, r.tempPassword);
            }
          }).catch(error);
        };
      }
    });
  }

  /** "Health Information Management Section" -> "HIMS" (short code for a new office). */
  const officeCode = name => name.replace(/\(.*\)/g, ' ').split(/[\s\/]+/).filter(w => w && !/^(of|the|and|for|in|on|to)$/i.test(w))
    .map(w => w.charAt(0).toUpperCase()).join('').slice(0, 6);

  /** Fills the New user form from the Masterlist tab: name, designation, office and a suggested username. */
  async function employeePicker(box, f) {
    const input = box.querySelector('[data-emp]'), list = box.querySelector('#emp-list'), note = box.querySelector('[data-emp-note]');
    let emps = [], r;
    try { r = await Api.call('listEmployees'); emps = r.employees;
      if (r.missing || !emps.length) { input.placeholder = 'No masterlist yet'; note.textContent = 'To pick from the masterlist, paste it into a tab named "Masterlist" in the Google Sheet.'; return; }
    } catch (e) { input.placeholder = 'Masterlist not available'; note.textContent = e.message; return; }
    const label = e => e.surname + ', ' + e.first + ' \u00b7 ' + (e.section || 'No section') + (e.hasAccount ? ' (has an account)' : '');
    list.innerHTML = emps.map(e => '<option value="' + esc(label(e)) + '">').join('');
    // Masterlist sections that are not offices yet: offered in the Office list, and created when the user is saved.
    const fresh = (r.sections || []).filter(x => App.cfg.offices.indexOf(x) < 0);
    if (fresh.length) f.office.insertAdjacentHTML('beforeend', '<optgroup label="From the masterlist (new office, added when you save)">' +
      fresh.map(x => '<option value="' + esc(x) + '">' + esc(x) + '</option>').join('') + '</optgroup>');
    input.disabled = false; input.placeholder = 'Type a surname\u2026';
    input.oninput = () => {
      const e = emps.filter(x => label(x) === input.value)[0];
      if (!e) return;
      f.username.value = e.username; f.name.value = e.name; f.position.value = e.position;
      f.office.value = e.office || e.section || '';
      note.innerHTML = esc(e.section ? 'Masterlist section: ' + e.section + '. ' : '') +
        (e.office ? 'Office filled in.' : e.section ? 'This section is not an office yet. It will be added as a new office when you save.' : '<b>Choose the office below.</b>') +
        (e.hasAccount ? ' <b>This person may already have an account.</b>' : '');
    };
  }

  function manageUser(u, done) {
    const act = async (kind, confirmText) => {
      if (confirmText && !(await confirmBox('Confirm', confirmText, 'Yes', kind === 'disable'))) return;
      try {
        const r = await Api.call('userAction', { username: u.username, kind });
        done();
        if (r.tempPassword) showTempPassword(u.username, r.tempPassword); else toast('Done.');
      } catch (e) { error(e); }
    };
    modal({
      title: u.name,
      body: '<p class="small muted">' + esc(u.username + ' · ' + u.office + ' · ' + u.role + ' · ' + u.status) + (u.lastLogin ? ' · last login ' + esc(u.lastLogin) : '') + '</p>' +
        '<div style="display:grid;gap:8px">' +
        '<button class="btn secondary" data-k="edit">Edit name, office or role</button>' +
        '<button class="btn secondary" data-k="password">Reset password (also unlocks)</button>' +
        '<button class="btn secondary" data-k="pin">Reset PIN</button>' +
        '<button class="btn secondary" data-k="signature">Clear stored signature and PIN</button>' +
        (u.status === 'Disabled' ? '<button class="btn" data-k="enable">Enable account</button>' : '<button class="btn danger" data-k="disable">Disable account</button>') +
        (u.status !== 'Disabled' ? '<button class="btn secondary" data-k="enable">Unlock account</button>' : '') + '</div>',
      onOpen: (box, close) => {
        box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
          const k = b.dataset.k; close();
          if (k === 'edit') return userForm(u, done);
          const msgs = { password: 'Give ' + u.name + ' a new temporary password?', pin: 'Reset the PIN of ' + u.name + '? They will need to set up their signature and a new PIN again in Account. Only do this when they ask in person.',
            signature: 'Clear the stored signature and PIN of ' + u.name + '?', disable: 'Disable ' + u.name + '? They are signed out at once.' };
          act(k, msgs[k]);
        });
      }
    });
  }

  return { inbox, track, ict, doc, newdoc, mine, reports, account, admin, signatureSetup, forget };
})();
