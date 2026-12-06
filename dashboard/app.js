/* Launch Ledger page — vanilla classic script. Reads window.RADAR (data.js) and window.Farm (farm.js),
   renders the masthead, model strip, filterable/sortable ledger, a rail, and a per-protocol detail receipt.
   Farm plans are regenerated with the same farm.js the CLI used, so page, screenshot and board.json agree. */
(function () {
  'use strict';
  var D = window.RADAR, F = window.Farm;
  if (!D) return;
  var app = document.getElementById('app');
  var RK = 0, SL = 1, NM = 2, CT = 3, TV = 4, CG = 5, AG = 6, AE = 7, IM = 8, ML = 9, MS = 10, CN = 11, PM = 12, CH = 13, WT = 14;

  function usd(n) { if (n === null || n === undefined || !isFinite(n)) return '—'; var a = Math.abs(n); if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T'; if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M'; if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K'; return '$' + Math.round(n); }
  function pct(n) { return n === null || n === undefined ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function ageF(d, est) { if (d === null || d === undefined) return '—'; var y = Math.floor(d / 365), m = Math.round((d % 365) / 30); var s = y > 0 ? y + 'y' : ''; if (m > 0 || y === 0) s += ' ' + m + 'm'; return (est ? '~' : '') + s.trim(); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function h(t, a) { var n = document.createElement(t); if (a) for (var k in a) { if (!Object.prototype.hasOwnProperty.call(a, k)) continue; var v = a[k]; if (v === null || v === undefined) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); } for (var i = 2; i < arguments.length; i++) add(n, arguments[i]); return n; }
  function add(n, c) { if (c === null || c === undefined || c === false || typeof c === 'number') return; if (Array.isArray(c)) { c.forEach(function (x) { add(n, x); }); return; } n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
  function obj(a) { return { rank: a[RK], slug: a[SL], name: a[NM], category: D.catd[a[CT]], tvl_usd: a[TV], change_7d: a[CG], age_days: a[AG], age_est: !!a[AE], implied_value_usd: a[IM], multiple: a[ML], mult_source: ['CAT', 'CHN', 'GLB'][a[MS]], comp_n: a[CN], parent_m: a[PM], w: a[CN] >= 3 ? 1 : a[CN] > 0 ? a[CN] / (a[CN] + 3) : 0, chain: D.chd[a[CH]], watch: !!a[WT] }; }
  var ROWS = D.rows.map(obj), BY = {}; ROWS.forEach(function (r) { BY[r.slug] = r; });
  var MOMW = 60, PFL = 0.75, PRA = 0.25, PDAYS = 1095;
  function momentum(chg) { return 1 + Math.max(-MOMW, Math.min(MOMW, chg === null ? 0 : chg)) / 300; }
  function patience(age) { return PFL + PRA * (Math.min(age || 0, PDAYS) / PDAYS); }
  function catChip(c) { for (var i = 0; i < D.cats.length; i++) if (D.cats[i][0] === c) return D.cats[i]; return null; }
  var S = { q: '', cats: {}, source: 'all', mom: 'all', tvl: 0, sort: 'imp', dir: -1 };

  function parseHash() {
    var raw = decodeURIComponent((location.hash || '').replace(/^#/, '')), out = { view: 'board', slug: null, p: {} }, qs = '';
    if (raw.indexOf('/p/') === 0) { out.view = 'detail'; var rest = raw.slice(3), qi = rest.indexOf('?'); out.slug = qi >= 0 ? rest.slice(0, qi) : rest; qs = qi >= 0 ? rest.slice(qi + 1) : ''; }
    else { var i = raw.indexOf('?'); qs = i >= 0 ? raw.slice(i + 1) : ''; }
    qs.split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); out.p[p[0]] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    return out;
  }
  function applyP(p) { S.q = p.q || ''; S.cats = {}; if (p.cat) p.cat.split(',').forEach(function (c) { if (c) S.cats[c] = 1; }); S.source = p.source || 'all'; S.mom = p.mom || 'all'; S.tvl = p.tvl ? +p.tvl : 0; S.sort = p.sort || 'imp'; S.dir = p.dir ? +p.dir : (S.sort === 'rank' || S.sort === 'name' || S.sort === 'cat' ? 1 : -1); }
  function boardHash() { var ps = []; if (S.q) ps.push('q=' + encodeURIComponent(S.q)); var cs = Object.keys(S.cats); if (cs.length) ps.push('cat=' + encodeURIComponent(cs.join(','))); if (S.source !== 'all') ps.push('source=' + S.source); if (S.mom !== 'all') ps.push('mom=' + S.mom); if (S.tvl) ps.push('tvl=' + S.tvl); if (S.sort !== 'imp') ps.push('sort=' + S.sort + (S.dir ? '&dir=' + S.dir : '')); return '#/board' + (ps.length ? '?' + ps.join('&') : ''); }
  function syncHash() { try { history.replaceState(null, '', boardHash()); } catch (e) {} }

  function mast() {
    var c = D.counts;
    return h('header', { class: 'mast' }, h('div', { class: 'mast-in' },
      h('div', { class: 'kicker', text: 'LAUNCH LEDGER \u00b7 DefiLlama sealed snapshot \u00b7 as_of ' + D.as_of }),
      h('h1', { text: 'Token Launch Radar' }),
      h('div', { class: 'stats', html: '<b>' + c.scanned + '</b> scanned \u00b7 <b>' + c.live + '</b> live tokens kept as comps \u00b7 <b>' + c.wrappers + '</b> wrappers excluded \u00b7 <span class="o"><b>' + c.ranked + '</b> pre-token ranked</span> \u00b7 <b>' + c.watchlist + '</b> watchlist @ ' + usd(D.floor) + ' floor' })
    ));
  }
  function strip() {
    var chips = h('div', { class: 'mchips' });
    D.cats.forEach(function (c) { chips.appendChild(h('span', { class: 'mchip', html: '<b>' + esc(c[0].toUpperCase()) + '</b> ' + c[1].toFixed(2) + '\u00d7 <span class="t">n' + c[2] + '\u00b7' + c[3] + '</span>' })); });
    var det = h('details', { class: 'calpop' }, h('summary', {}, 'Calibration \u00b7 category multiples (\u00d7 \u00b7 n \u00b7 source)'), chips);
    return h('div', { class: 'strip' }, h('div', { class: 'strip-in' },
      h('div', { class: 'formula', html: 'implied = <b>TVL</b> \u00d7 multiple \u00d7 <b>momentum</b> \u00d7 <b>patience</b>' }),
      h('div', { class: 'calib', text: D.model.n_live + ' live-token comparables \u00b7 ' + D.model.m_global.toFixed(2) + '\u00d7 global median' }),
      det
    ));
  }

  function cmp(a, b, key, dir) {
    var x, y;
    if (key === 'rank') { x = a.rank; y = b.rank; }
    else if (key === 'name') { return dir * (a.name < b.name ? -1 : a.name > b.name ? 1 : a.rank - b.rank); }
    else if (key === 'cat') { x = a.category || ''; y = b.category || ''; return dir * (x < y ? -1 : x > y ? 1 : a.rank - b.rank); }
    else if (key === 'tvl') { x = a.tvl_usd; y = b.tvl_usd; }
    else if (key === 'chg') { x = a.change_7d === null ? -1e9 : a.change_7d; y = b.change_7d === null ? -1e9 : b.change_7d; }
    else if (key === 'age') { x = a.age_days || 0; y = b.age_days || 0; }
    else if (key === 'mult') { x = a.multiple; y = b.multiple; }
    else { x = a.implied_value_usd; y = b.implied_value_usd; }
    return dir * (x - y) || a.rank - b.rank;
  }
  function filtered() {
    var q = S.q.trim().toLowerCase(), cats = Object.keys(S.cats);
    var list = ROWS.filter(function (r) {
      if (S.source === 'watch' && !r.watch) return false;
      if (cats.length && !S.cats[r.category || 'Uncategorised']) return false;
      if (S.mom === 'pos' && !(r.change_7d > 0)) return false;
      if (S.mom === 'neg' && !(r.change_7d < 0)) return false;
      if (S.tvl && r.tvl_usd < S.tvl) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    return list.sort(function (a, b) { return cmp(a, b, S.sort, S.dir); });
  }

  function renderBoard() {
    app.innerHTML = '';
    app.appendChild(mast()); app.appendChild(strip());
    // filter bar
    var search = h('input', { type: 'text', placeholder: 'Search protocol, slug, category', value: S.q });
    search.addEventListener('input', function () { S.q = search.value; syncHash(); paint(); });
    var srcSeg = seg([['all', 'All ' + D.counts.ranked], ['watch', 'Watchlist ' + D.counts.watchlist]], S.source, function (v) { S.source = v; syncHash(); paint(); renderActive(); });
    var momSeg = seg([['all', 'Momentum: all'], ['pos', '+ 7d'], ['neg', '\u2212 7d']], S.mom, function (v) { S.mom = v; syncHash(); paint(); renderActive(); });
    var tvlSel = h('select', { class: 'sel' }, h('option', { value: '0' }, 'TVL floor: any'));
    [50e6, 20e6, 10e6, 5e6, 2e6].forEach(function (v) { var o = h('option', { value: String(v) }, 'TVL \u2265 ' + usd(v)); if (S.tvl === v) o.selected = true; tvlSel.appendChild(o); });
    tvlSel.addEventListener('change', function () { S.tvl = +tvlSel.value; syncHash(); paint(); renderActive(); });
    var catWrap = h('div', { class: 'chips' });
    var counts = {}; ROWS.forEach(function (r) { var c = r.category || 'Uncategorised'; counts[c] = (counts[c] || 0) + 1; });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (a < b ? -1 : 1); }).slice(0, 8);
    top.forEach(function (c) {
      catWrap.appendChild(h('button', { class: 'chip' + (S.cats[c] ? ' on' : ''), onclick: function () { if (S.cats[c]) delete S.cats[c]; else S.cats[c] = 1; syncHash(); paint(); renderActive(); refreshChips(); } }, c + '', h('span', { class: 'n', text: String(counts[c]) })));
    });
    function refreshChips() { Array.prototype.forEach.call(catWrap.children, function (b) { b.className = 'chip' + (S.cats[b.firstChild.textContent] ? ' on' : ''); }); }
    var count = h('span', { class: 'count' });
    var clear = h('button', { class: 'clear', text: 'Clear all', onclick: function () { S.q = ''; S.cats = {}; S.source = 'all'; S.mom = 'all'; S.tvl = 0; S.sort = 'rank'; S.dir = 1; search.value = ''; srcSeg.set('all'); momSeg.set('all'); tvlSel.value = '0'; refreshChips(); syncHash(); paint(); renderActive(); } });
    var bar = h('div', { class: 'bar' }, h('div', { class: 'search' }, search), srcSeg.el, momSeg.el, catWrap, tvlSel, count, clear);
    app.appendChild(bar);
    var cov = h('div', { class: 'coverage' }); app.appendChild(cov);
    var active = h('div', { class: 'activef' }); app.appendChild(active);

    // table
    var thead = h('thead'), tbody = h('tbody');
    var cols = [['#', 'rank', ''], ['Protocol', 'name', 'l'], ['Category', 'cat', 'l'], ['TVL', 'tvl', ''], ['7D', 'chg', ''], ['No-token', 'age', ''], ['Mult', 'mult', ''], ['Implied value', 'imp', '']];
    function buildHead() {
      thead.innerHTML = '';
      var tr = h('tr');
      cols.forEach(function (c) {
        var th = h('th', { class: (c[2] === 'l' ? 'l ' : '') + (S.sort === c[1] ? 'sorted' : ''), onclick: function () { if (S.sort === c[1]) S.dir = -S.dir; else { S.sort = c[1]; S.dir = c[1] === 'rank' || c[1] === 'name' || c[1] === 'cat' ? 1 : -1; } syncHash(); buildHead(); paint(); } }, c[0] + (S.sort === c[1] ? (S.dir > 0 ? ' \u2191' : ' \u2193') : ''));
        tr.appendChild(th);
      });
      thead.appendChild(tr);
    }
    buildHead();
    var tw = h('div', { class: 'tblwrap' }, h('table', { class: 'ledger' }, thead, tbody));

    // rail
    var rail = h('div', { class: 'rail' });
    var catMini = h('table', { class: 'catmini' });
    top.forEach(function (c) { catMini.appendChild(h('tr', {}, h('td', { text: c }), h('td', { text: String(counts[c]) }))); });
    rail.appendChild(h('div', { class: 'railsec' }, h('h2', { text: 'By category' }), catMini));
    var comps = h('div', { class: 'compmini' });
    D.comps.slice(0, 5).forEach(function (c) { comps.appendChild(h('div', { class: 'crow' }, h('span', { class: 'cn', text: c[0] }), h('span', { class: 'cm', text: c[4].toFixed(2) + '\u00d7' }), h('span', { class: 'cs', text: 'TVL ' + usd(c[2]) + ' \u00b7 mcap ' + usd(c[3]) + ' \u00b7 ' + c[5] }))); });
    rail.appendChild(h('div', { class: 'railsec' }, h('h2', { text: 'Comparators (live tokens)' }), comps));

    var grid = h('div', { class: 'grid' }, tw, rail); app.appendChild(grid);
    app.appendChild(h('footer', { class: 'foot' }, h('span', { text: 'Launch Ledger \u00b7 model ' + D.v + ' \u00b7 every value is this radar\u2019s own calibration, never DefiLlama\u2019s' }), h('span', { text: D.counts.ranked + ' pre-token protocols \u00b7 ' + D.counts.live + ' live comps' })));

    tw.addEventListener('click', function (e) { var tr = e.target.closest ? e.target.closest('tr') : null; if (tr && tr.getAttribute('data-slug')) location.hash = '#/p/' + tr.getAttribute('data-slug'); });

    function paint() {
      var rows = filtered(); tbody.innerHTML = ''; cov.innerHTML = S.source === 'watch' ? ('<b>' + rows.length + ' / ' + D.counts.watchlist + '</b> snapshot watchlist protocols matched') : '';
      count.innerHTML = 'Showing <b>' + rows.length + '</b> of <b>' + D.counts.ranked + '</b>';
      if (!rows.length) { tbody.appendChild(h('tr', {}, h('td', { class: 'empty', colspan: '8', text: 'No protocol matches these filters.' }))); return; }
      var fr = document.createDocumentFragment();
      rows.forEach(function (r) {
        var cls = r.change_7d === null ? 'fl' : r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : 'fl';
        var arrow = r.change_7d === null ? '' : r.change_7d > 0 ? '\u25b2 ' : r.change_7d < 0 ? '\u25bc ' : '';
        fr.appendChild(h('tr', { 'data-slug': r.slug },
          h('td', {}, h('span', { class: 'rk' + (r.rank <= 3 ? ' top' : ''), text: '#' + r.rank })),
          h('td', { class: 'l' }, h('div', { class: 'prot' }, h('span', { class: 'nm' }, esc(r.name), r.watch ? h('span', { class: 'watch', title: 'on watchlist', text: '\u25c6' }) : null, r.chain ? h('span', { class: 'chaintag', text: r.chain }) : null), h('span', { class: 'sl', text: r.slug }))),
          h('td', { class: 'l' }, h('span', { class: 'cat', text: r.category || '—' })),
          h('td', {}, h('span', { class: 'money', text: usd(r.tvl_usd) })),
          h('td', {}, h('span', { class: 'd7 ' + cls, text: arrow + pct(r.change_7d) })),
          h('td', {}, h('span', { class: 'notok', text: ageF(r.age_days, r.age_est) })),
          h('td', {}, h('span', { class: 'mlt', html: r.multiple.toFixed(2) + '\u00d7<span class="tag">' + r.mult_source + '</span>' })),
          h('td', {}, h('span', { class: 'imp', text: usd(r.implied_value_usd) }))
        ));
      });
      tbody.appendChild(fr);
    }
    function renderActive() {
      active.innerHTML = '';
      var any = S.q || Object.keys(S.cats).length || S.source !== 'all' || S.mom !== 'all' || S.tvl;
      if (!any) return;
      Object.keys(S.cats).forEach(function (c) { active.appendChild(afchip(c, function () { delete S.cats[c]; syncHash(); paint(); renderActive(); refreshChips(); })); });
      if (S.source !== 'all') active.appendChild(afchip('Watchlist only', function () { S.source = 'all'; srcSeg.set('all'); syncHash(); paint(); renderActive(); }));
      if (S.mom !== 'all') active.appendChild(afchip('Momentum ' + (S.mom === 'pos' ? '+' : '\u2212'), function () { S.mom = 'all'; momSeg.set('all'); syncHash(); paint(); renderActive(); }));
      if (S.tvl) active.appendChild(afchip('TVL \u2265 ' + usd(S.tvl), function () { S.tvl = 0; tvlSel.value = '0'; syncHash(); paint(); renderActive(); }));
      if (S.q) active.appendChild(afchip('\u201c' + S.q + '\u201d', function () { S.q = ''; search.value = ''; syncHash(); paint(); renderActive(); }));
    }
    window.__refreshChips = refreshChips;
    refreshChips(); paint();
  }
  function afchip(label, onx) { return h('span', { class: 'afchip' }, label + ' ', h('b', { text: '\u2715', onclick: onx })); }
  function seg(items, cur, onpick) {
    var el = h('div', { class: 'seg' }), btns = {};
    items.forEach(function (it) { var b = h('button', { class: it[0] === cur ? 'on' : '', onclick: function () { onpick(it[0]); } }, it[1]); btns[it[0]] = b; el.appendChild(b); });
    return { el: el, set: function (v) { Object.keys(btns).forEach(function (k) { btns[k].className = k === v ? 'on' : ''; }); } };
  }

  function renderDetail(slug) {
    var r = BY[slug]; app.innerHTML = ''; app.appendChild(mast());
    var d = h('div', { class: 'det' });
    if (!r) { d.appendChild(h('a', { class: 'back', href: '#/board', text: '\u2190 Back to the ledger' })); d.appendChild(h('p', { text: 'No protocol named ' + slug + '.' })); app.appendChild(d); return; }
    d.appendChild(h('a', { class: 'back', href: '#/board', text: '\u2190 Back to the ledger' }));
    d.appendChild(h('div', { class: 'dhead' },
      h('div', { class: 'drank', text: 'RANK #' + r.rank + ' OF ' + D.counts.ranked }),
      h('h1', { text: r.name }),
      h('div', { class: 'dmeta' }, h('span', { class: 'pill', text: r.category || 'Uncategorised' }), r.chain ? h('span', { class: 'pill', text: r.chain }) : null, r.watch ? h('span', { class: 'pill watch', text: '\u25c6 watchlist' }) : null, h('span', { class: 'pill', text: 'multiple ' + r.mult_source }))
    ));
    var chip = catChip(r.category || 'Uncategorised');
    var mm = r.multiple, mom = momentum(r.change_7d), pat = patience(r.age_days), imp = r.implied_value_usd;
    var catRawMult = chip ? (r.comp_n > 0 ? chip[4] : r.parent_m) : D.model.m_global;
    var catMedImp = Math.round(r.tvl_usd * catRawMult * mom * pat);
    // receipt
    var rec = h('div', { class: 'receipt' });
    rec.appendChild(rline('TVL (snapshot)', usd(r.tvl_usd)));
    rec.appendChild(rline('\u00d7 multiple ' + mm.toFixed(2) + '\u00d7', r.category + ', n=' + r.comp_n + ', ' + r.mult_source));
    if (chip) rec.appendChild(h('div', { class: 'rnote', html: (r.comp_n >= 3 ? 'category comp median <b>' + chip[4].toFixed(2) + '\u00d7</b> (n=' + r.comp_n + '), full weight \u2192 effective <b>' + mm.toFixed(2) + '\u00d7</b>' : 'category comp median <b>' + chip[4].toFixed(2) + '\u00d7</b> (n=' + r.comp_n + ') shrunk weight w=' + r.w.toFixed(2) + ' toward parent <b>' + r.parent_m.toFixed(2) + '\u00d7</b> \u2192 effective <b>' + mm.toFixed(2) + '\u00d7</b>') }));
    rec.appendChild(rline('\u00d7 momentum ' + mom.toFixed(2) + '\u00d7', pct(r.change_7d) + ' 7d, clamped'));
    rec.appendChild(rline('\u00d7 patience ' + pat.toFixed(2) + '\u00d7', ageF(r.age_days, r.age_est) + ' no token'));
    rec.appendChild(h('div', { class: 'rline imp' }, h('span', { class: 'k', text: 'IMPLIED LAUNCH VALUE' }), h('span', { class: 'lead' }), h('span', { class: 'v', text: usd(imp) })));
    var mom0 = Math.round(r.tvl_usd * mm * 1 * pat), multGlob = Math.round(r.tvl_usd * D.model.m_global * mom * pat);
    rec.appendChild(h('div', { class: 'sens', text: 'Sensitivity: momentum at 0% \u2192 ' + usd(mom0) + ' \u00b7 multiple at global ' + D.model.m_global.toFixed(2) + '\u00d7 \u2192 ' + usd(multGlob) }));
    // three-bar comparison
    var maxv = Math.max(r.tvl_usd, imp, catMedImp);
    var bars = h('div', { class: 'bars3' },
      b3('TVL', r.tvl_usd, 'tv', maxv), b3('Implied value', imp, 'im', maxv), b3('Category-median multiple (' + catRawMult.toFixed(2) + '\u00d7, n=' + (chip ? chip[2] : 0) + ')', catMedImp, 'cm', maxv)
    );
    d.appendChild(h('div', { class: 'dgrid' },
      h('div', { class: 'sec' }, h('h2', { text: 'Value receipt \u2014 the derivation' }), rec),
      h('div', { class: 'sec' }, h('h2', { text: 'TVL vs implied vs category median' }), bars)
    ));
    // farm plan
    var rowForFarm = { name: r.name, category: r.category, chains: [r.chain], tvl_usd: r.tvl_usd, implied_value_usd: imp, age_days: r.age_days };
    var deposit = F.depositFor(r.tvl_usd), hold = F.holdDaysFor(r.age_days), retro = F.retroPct(r.category), fees = F.feesFor(rowForFarm, deposit, hold), est = Math.round(imp * retro * (deposit / r.tvl_usd));
    var steps = F.plan(rowForFarm);
    var farm = h('div', { class: 'farm' }, h('h2', { style: 'font-family:var(--mono);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase;color:var(--mute);margin:0 0 10px', text: 'Farm plan \u2014 ' + steps.length + ' concrete steps' }));
    farm.appendChild(h('div', { class: 'tally', html: 'Capital <b>' + usd(deposit) + '</b> (recoverable) \u00b7 fees \u2248 <b>' + usd(fees) + '</b> \u00b7 \u2248 ' + Math.max(3, Math.round(2 + hold / 30)) + 'h active + <b>' + hold + 'd</b> holding \u00b7 est. allocation <b>' + usd(est) + '</b> (' + Math.round(retro * 100) + '% retro pool)' }));
    var ol = h('ol', { class: 'farmsteps' });
    steps.forEach(function (s) { var m = s.match(/\((\u2248[^)]*)\)\s*$/); var txt = m ? s.replace(/\s*\([^)]*\)\s*$/, '') : s; var li = h('li', {}, h('span', { class: 'tx', text: txt })); if (m) li.appendChild(h('span', { class: 'chipcost', text: m[1] })); ol.appendChild(li); });
    farm.appendChild(ol); d.appendChild(farm);
    // signals + methodology/comps
    var sig = h('div', { class: 'signals' });
    sig.appendChild(sigrow('Momentum', mom.toFixed(3) + '\u00d7 (' + pct(r.change_7d) + ' 7d)'));
    sig.appendChild(sigrow('Patience', pat.toFixed(3) + '\u00d7 (' + ageF(r.age_days, r.age_est) + ')'));
    sig.appendChild(sigrow('Multiple', mm.toFixed(3) + '\u00d7 \u00b7 source ' + r.mult_source + ' \u00b7 n=' + r.comp_n));
    sig.appendChild(sigrow('Comps in category', r.comp_n > 0 ? (r.comp_n + ' live tokens \u00b7 median ' + (chip ? chip[1].toFixed(2) : mm.toFixed(2)) + '\u00d7') : ('no category comps \u2014 ' + (r.mult_source === 'CHN' ? 'chain' : 'global') + ' median ' + D.model.m_global.toFixed(2) + '\u00d7')));
    d.appendChild(h('div', { class: 'dgrid', style: 'margin-top:22px' },
      h('div', { class: 'sec' }, h('h2', { text: 'Signals' }), sig),
      h('div', { class: 'sec' }, h('h2', { text: 'How this is built' }), h('p', { class: 'sens', style: 'font-size:11px;color:var(--ink2);line-height:1.7', html: 'The multiple is the median FDV/TVL of the snapshot\u2019s live tokens in this category (' + r.comp_n + ' comps), shrunk toward the chain or global median when the sample is thin. Momentum is the observed 7-day TVL change, clamped to \u00b160%. Patience rewards protocols that have run longer without a token (saturating at 3 years). implied = TVL \u00d7 multiple \u00d7 momentum \u00d7 patience. No protocol name is hardcoded: every figure above is a snapshot field.' }))
    ));
    app.appendChild(d);
    app.appendChild(h('footer', { class: 'foot' }, h('span', { text: 'Launch Ledger \u00b7 model ' + D.v + ' \u00b7 implied value is this radar\u2019s own calibration, not a prediction' }), h('span', { text: 'as_of ' + D.as_of })));
  }
  function rline(k, v) { return h('div', { class: 'rline' }, h('span', { class: 'k', text: k }), h('span', { class: 'lead' }), h('span', { class: 'v', text: v })); }
  function b3(lab, val, cls, maxv) { return h('div', { class: 'b3' }, h('div', { class: 'lab' }, h('span', { text: lab }), h('b', { text: usd(val) })), h('div', { class: 'tr ' + cls }, h('span', { style: 'width:' + Math.max(2, val / maxv * 100).toFixed(1) + '%' }))); }
  function sigrow(k, v) { return h('div', { class: 'sig' }, h('span', { text: k }), h('b', { text: v })); }

  function render() { var p = parseHash(); if (p.view === 'detail') renderDetail(p.slug); else { applyP(p.p); renderBoard(); } window.scrollTo(0, 0); }
  window.addEventListener('hashchange', render);
  render();
})();
/* END app.js */
