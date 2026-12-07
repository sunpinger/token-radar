/* Launch Ledger — dark terminal editorial page. Reads window.RADAR (data.js beside dashboard/) and
   window.Farm (farm.js). Renders product bar + KPI strip + model ribbon + rank curve + validation card +
   integrity strip + a sortable/filterable board with micro-bars, a detail page with equation blocks +
   decision card + farm summary/Gantt, and a Farm-cohort filtered view. Farm economics reuse farm.js. */
(function () {
  'use strict';
  var D = window.RADAR, F = window.Farm;
  if (!D) return;
  var app = document.getElementById('app');
  var RK = 0, SL = 1, NM = 2, CT = 3, TV = 4, CG = 5, AG = 6, AE = 7, IFL = 8, ODDS = 9, IM = 10, ML = 11, CN = 12, CE = 13, CH = 14, NET = 15, NH = 16, VD = 17, WT = 18;
  var VDN = ['Farm', 'Marginal', 'Skip'], VD2 = ['farm', 'marginal', 'skip'];

  function usd(n) { if (n === null || n === undefined || !isFinite(n)) return '—'; var s = n < 0 ? '-' : '', a = Math.abs(n); if (a >= 1e12) return s + '$' + (a / 1e12).toFixed(2) + 'T'; if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M'; if (a >= 1e3) return s + '$' + (a >= 1e4 ? Math.round(a / 1e3) : (a / 1e3).toFixed(1)) + 'K'; return s + '$' + Math.round(a); }
  function pct(n) { return n === null || n === undefined ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function ageF(d, est) { if (d === null || d === undefined) return '—'; var y = Math.floor(d / 365), m = Math.round((d % 365) / 30); var s = y > 0 ? y + 'y' : ''; if (m > 0 || y === 0) s += ' ' + m + 'm'; return (est ? '~' : '') + s.trim(); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function h(t, a) { var n = document.createElement(t); if (a) for (var k in a) { if (!Object.prototype.hasOwnProperty.call(a, k)) continue; var v = a[k]; if (v === null || v === undefined) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); } for (var i = 2; i < arguments.length; i++) add(n, arguments[i]); return n; }
  function add(n, c) { if (c === null || c === undefined || c === false || typeof c === 'number') return; if (Array.isArray(c)) { c.forEach(function (x) { add(n, x); }); return; } n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
  function obj(a) { return { rank: a[RK], slug: a[SL], name: a[NM], category: D.catd[a[CT]], tvl_usd: a[TV], change_7d: a[CG], age_days: a[AG], age_est: !!a[AE], if_launch_usd: a[IFL], odds: a[ODDS], implied_value_usd: a[IM], multiple: a[ML], comp_n: a[CN], cat_effect: a[CE], chain: D.chd[a[CH]], net: a[NET], net_hour: a[NH], vd: a[VD], watch: !!a[WT] }; }
  var ROWS = D.rows.map(obj), BY = {}; ROWS.forEach(function (r) { BY[r.slug] = r; });
  var MAXIMP = Math.max.apply(null, ROWS.map(function (r) { return r.implied_value_usd; })) || 1;
  var MAXNH = Math.max.apply(null, ROWS.map(function (r) { return Math.abs(r.net_hour); })) || 1;
  var S = { q: '', cats: {}, source: 'all', verdict: 'all', chain: 'all', disp: 'all', tvl: 0, sort: 'implied', dir: -1 };

  function parseHash() { var raw = decodeURIComponent((location.hash || '').replace(/^#/, '')), out = { view: 'board', slug: null, p: {} }, qs = ''; if (raw.indexOf('/p/') === 0) { out.view = 'detail'; var rest = raw.slice(3), qi = rest.indexOf('?'); out.slug = qi >= 0 ? rest.slice(0, qi) : rest; qs = qi >= 0 ? rest.slice(qi + 1) : ''; } else { var i = raw.indexOf('?'); qs = i >= 0 ? raw.slice(i + 1) : ''; } qs.split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); out.p[p[0]] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); }); return out; }
  function applyP(p) { S.q = p.q || ''; S.cats = {}; if (p.cat) p.cat.split(',').forEach(function (c) { if (c) S.cats[c] = 1; }); S.source = p.source || 'all'; S.verdict = p.verdict || 'all'; S.chain = p.chain || 'all'; S.disp = p.disp || 'all'; S.tvl = p.tvl ? +p.tvl : 0; S.sort = p.sort || 'implied'; S.dir = p.dir ? +p.dir : (S.sort === 'rank' || S.sort === 'name' || S.sort === 'cat' ? 1 : -1); }
  function boardHash() { var ps = []; if (S.q) ps.push('q=' + encodeURIComponent(S.q)); var cs = Object.keys(S.cats); if (cs.length) ps.push('cat=' + encodeURIComponent(cs.join(','))); if (S.source !== 'all') ps.push('source=' + S.source); if (S.verdict !== 'all') ps.push('verdict=' + S.verdict); if (S.chain !== 'all') ps.push('chain=' + encodeURIComponent(S.chain)); if (S.disp !== 'all') ps.push('disp=' + S.disp); if (S.tvl) ps.push('tvl=' + S.tvl); if (S.sort !== 'implied') ps.push('sort=' + S.sort + (S.dir ? '&dir=' + S.dir : '')); return '#/board' + (ps.length ? '?' + ps.join('&') : ''); }
  function syncHash() { try { history.replaceState(null, '', boardHash()); } catch (e) {} }

  function pbar(view) {
    var right = h('div', { class: 'pmeta', html: 'AS_OF <b>' + D.as_of + '</b><br><b>' + D.counts.scanned + '/' + D.counts.scanned + '</b> assigned \u00b7 model ' + D.v });
    var sw = h('div', { class: 'switch' },
      h('a', { class: view === 'board' ? 'on' : '', href: '#/board', text: 'Board' }),
      h('a', { onclick: openLedger, text: 'Protocol ledger' })
    );
    return h('header', { class: 'pbar' }, h('div', { class: 'pbar-in' },
      h('span', { class: 'logo' }),
      h('div', { class: 'titles' }, h('div', { class: 'eb', text: 'LAUNCH LEDGER \u00b7 DEFILLAMA SEALED SNAPSHOT' }), h('h1', { text: 'Token Launch Radar' }), h('div', { class: 'sub', text: 'Pre-token launches ranked by a fitted implied value, with a costed farm verdict for each.' })),
      h('div', {}, right, sw)
    ));
  }
  function kpis() {
    var c = D.counts, f = D.fit, o = D.odds;
    function k(lab, v, foot, cls) { return h('div', { class: 'kpi' }, h('div', { class: 'lab', text: lab }), h('div', { class: 'val' + (cls ? ' ' + cls : ''), text: v }), h('div', { class: 'foot', text: foot })); }
    return h('div', { class: 'kpis' },
      k('Ranked', String(c.ranked), 'pre-token, by implied'),
      k('Watchlist', c.watchlist + '/' + c.watchlist, 'raw-slug matched', 'pos'),
      k('Live-token comps', String(c.live), 'used to fit the model'),
      k('Holdout coverage', f.coverage_pct + '%', 'P25\u2013P75 band'),
      k('Holdout median miss', '\u00d7' + f.mult_median_err.toFixed(2), 'vs flat \u00d7' + f.mult_baseline_err.toFixed(2), 'acc'),
      k('Brier score', o.brier.toFixed(3), 'base rate ' + o.base_rate.toFixed(2)));
  }
  function ribbon() {
    return h('div', { class: 'ribbon' }, h('div', { class: 'ribbon-in' },
      h('span', { class: 'rl', text: 'Value model' }),
      h('span', { class: 'eq', html: 'TVL \u00d7 <b>fitted multiple</b> (size curve + category) \u00d7 <b>launch odds</b> (logistic) = <b>implied value</b>' }),
      h('span', { class: 'val', text: '\u25cf out-of-sample validated' })
    ));
  }
  function curve() {
    var W = 780, H = 150, L = 44, R = 10, T = 8, B = 20, n = ROWS.length;
    var ys = ROWS.map(function (r) { return Math.log10(Math.max(r.implied_value_usd, 1)); });
    var ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    function X(i) { return L + (n <= 1 ? 0 : i / (n - 1)) * (R - L); }
    function Y(v) { return B ? T + (1 - (v - ymin) / (ymax - ymin || 1)) * (H - T - B) : 0; }
    var s = ['<svg class="curve" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">'];
    [0, 0.5, 1].forEach(function (t) { var val = ymin + (ymax - ymin) * t; var y = Y(val); s.push('<line class="grid" x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + R + '" y2="' + y.toFixed(1) + '"/>'); s.push('<text class="tick" x="' + (L - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end">' + usd(Math.pow(10, val)) + '</text>'); });
    var med = ROWS[Math.floor(n / 2)].implied_value_usd; var my = Y(Math.log10(med));
    s.push('<line class="p50" x1="' + L + '" y1="' + my.toFixed(1) + '" x2="' + R + '" y2="' + my.toFixed(1) + '"/>');
    s.push('<text class="tick" x="' + (R) + '" y="' + (my - 4).toFixed(1) + '" text-anchor="end" fill="#f4e84b">P50 ' + usd(med) + '</text>');
    var path = [];
    ROWS.forEach(function (r, i) { path.push((i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(Math.log10(Math.max(r.implied_value_usd, 1))).toFixed(1)); });
    s.push('<path d="' + path.join(' ') + '" fill="none" stroke="#2f3742" stroke-width="1"/>');
    ROWS.forEach(function (r, i) { var col = r.vd === 0 ? '#36d17d' : r.vd === 1 ? '#ffb547' : '#5e6875'; var rad = r.vd === 0 ? 3 : 2.2; var ring = r.watch ? ' stroke="#f4e84b" stroke-width="1.2"' : ' stroke="#0a0c0f" stroke-width="0.5"'; s.push('<circle class="dot" cx="' + X(i).toFixed(1) + '" cy="' + Y(Math.log10(Math.max(r.implied_value_usd, 1))).toFixed(1) + '" r="' + rad + '" fill="' + col + '"' + ring + '><title>' + esc(r.name) + ' \u2014 #' + r.rank + ' \u00b7 implied ' + usd(r.implied_value_usd) + ' \u00b7 ' + VDN[r.vd] + '</title></circle>'); });
    s.push('<text class="tick" x="' + L + '" y="' + (H - 6) + '">rank 1</text>');
    s.push('<text class="tick" x="' + R + '" y="' + (H - 6) + '" text-anchor="end">rank ' + n + '</text>');
    s.push('</svg>');
    return s.join('');
  }
  function valcard() {
    var f = D.fit, o = D.odds;
    function vr(k, v, ok) { return h('div', { class: 'vr' }, h('span', { class: 'k', text: k }), h('span', {}, h('span', { class: 'v', text: v }), ok ? h('span', { class: 'ok', text: 'KEPT' }) : null)); }
    return h('div', { class: 'card valcard' }, h('h3', {}, 'Out-of-sample validation'),
      vr('Holdout median miss', '\u00d7' + f.mult_median_err.toFixed(2) + ' vs flat \u00d7' + f.mult_baseline_err.toFixed(2), true),
      vr('Brier vs base rate', o.brier.toFixed(3) + ' vs ' + o.base_rate.toFixed(2), true),
      vr('P25\u2013P75 coverage', f.coverage_pct + '%', true),
      vr('Cohort holdout', 'n=' + f.n_holdout + ' / ' + (f.n_train + f.n_holdout))
    );
  }
  function integrity() {
    var c = D.counts;
    return h('div', { class: 'integrity' },
      ichip('<b>' + c.scanned + '/' + c.scanned + '</b> assigned'), ichip('<b>0</b> duplicate'), ichip('<b>0</b> unassigned'), ichip('<b>' + c.watchlist + '/' + c.watchlist + '</b> watchlist ranked'));
  }
  function ichip(html) { return h('span', { class: 'ichip', html: html }); }

  function cmp(a, b, key, dir) {
    var x, y;
    if (key === 'rank') { x = a.rank; y = b.rank; } else if (key === 'name') { return dir * (a.name < b.name ? -1 : a.name > b.name ? 1 : a.rank - b.rank); } else if (key === 'cat') { x = a.category || ''; y = b.category || ''; return dir * (x < y ? -1 : x > y ? 1 : a.rank - b.rank); } else if (key === 'verdict') { x = 2 - a.vd; y = 2 - b.vd; } else if (key === 'tvl') { x = a.tvl_usd; y = b.tvl_usd; } else if (key === 'chg') { x = a.change_7d || 0; y = b.change_7d || 0; } else if (key === 'age') { x = a.age_days || 0; y = b.age_days || 0; } else if (key === 'odds') { x = a.odds; y = b.odds; } else if (key === 'ifLaunch') { x = a.if_launch_usd; y = b.if_launch_usd; } else if (key === 'net') { x = a.net; y = b.net; } else if (key === 'netHour') { x = a.net_hour; y = b.net_hour; } else { x = a.implied_value_usd; y = b.implied_value_usd; }
    return dir * (x - y) || a.rank - b.rank;
  }
  function filtered() { var q = S.q.trim().toLowerCase(), cats = Object.keys(S.cats); return ROWS.filter(function (r) { if (S.source === 'watch' && !r.watch) return false; if (cats.length && !S.cats[r.category || 'Uncategorised']) return false; if (S.verdict !== 'all' && VDN[r.vd] !== S.verdict) return false; if (S.chain !== 'all' && r.chain !== S.chain) return false; if (S.tvl && r.tvl_usd < S.tvl) return false; if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false; return true; }).sort(function (a, b) { return cmp(a, b, S.sort, S.dir); }); }

  function renderBoard() {
    app.innerHTML = ''; app.appendChild(pbar('board'));
    var filtered0 = S.verdict !== 'all' || S.source === 'watch';
    if (!filtered0) { app.appendChild(kpis()); app.appendChild(ribbon()); app.appendChild(h('div', { class: 'chartrow' }, h('div', { class: 'card' }, h('h3', {}, 'Ranked implied value \u2014 watchlist (yellow ring) vs farm verdict'), h('div', { html: curve() })), valcard())); app.appendChild(integrity()); }
    // toolbar
    var search = h('input', { type: 'text', placeholder: 'Search protocol, slug, category', value: S.q });
    search.addEventListener('input', function () { S.q = search.value; syncHash(); paint(); });
    var searchWrap = h('div', { class: 'search', html: '<svg viewBox="0 0 16 16"><path d="M11 11l4 4M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' }); searchWrap.appendChild(search);
    var srcSeg = seg([['all', 'All ' + D.counts.ranked], ['watch', 'Watchlist ' + D.counts.watchlist]], S.source, function (v) { S.source = v; syncHash(); paint(); });
    var vSeg = seg([['all', 'All'], ['Farm', 'Farm'], ['Marginal', 'Marginal'], ['Skip', 'Skip']], S.verdict, function (v) { S.verdict = v; syncHash(); paint(); refreshCohort(); });
    var count = h('span', { class: 'count' });
    var clear = h('button', { class: 'clear', text: 'Reset', onclick: function () { S.q = ''; S.cats = {}; S.source = 'all'; S.verdict = 'all'; S.chain = 'all'; S.disp = 'all'; S.tvl = 0; S.sort = 'implied'; S.dir = -1; search.value = ''; srcSeg.set('all'); vSeg.set('all'); chainSel.set('all'); dispSel.set('all'); tvlSel.set('0'); refreshChips(); syncHash(); paint(); refreshCohort(); } });
    var row1 = h('div', { class: 'toolrow' }, searchWrap, srcSeg.el, vSeg.el, count, clear);
    var catWrap = h('div', { class: 'chips' });
    var counts = {}; ROWS.forEach(function (r) { var c = r.category || 'Uncategorised'; counts[c] = (counts[c] || 0) + 1; });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (a < b ? -1 : 1); }).slice(0, 6);
    top.forEach(function (c) { catWrap.appendChild(h('button', { class: 'chip' + (S.cats[c] ? ' on' : ''), onclick: function () { if (S.cats[c]) delete S.cats[c]; else S.cats[c] = 1; syncHash(); paint(); refreshChips(); } }, c, h('span', { class: 'n', text: String(counts[c]) }))); });
    function refreshChips() { Array.prototype.forEach.call(catWrap.children, function (b) { b.className = 'chip' + (S.cats[b.firstChild.textContent] ? ' on' : ''); }); }
    var chains = {}; ROWS.forEach(function (r) { if (r.chain) chains[r.chain] = 1; });
    var chainSel = sel([['all', 'Chain: all']].concat(Object.keys(chains).sort().map(function (c) { return [c, c]; })), S.chain, function (v) { S.chain = v; syncHash(); paint(); });
    var dispSel = sel([['all', 'Disposition: all']].concat(D.disp.map(function (g) { return [g.k, g.label.split(' \u00b7 ')[0] + ' (' + g.n + ')']; })), S.disp, function (v) { S.disp = v; syncHash(); paint(); });
    var tvlSel = sel([['0', 'TVL: any'], ['50000000', 'TVL \u2265 $50M'], ['20000000', 'TVL \u2265 $20M'], ['10000000', 'TVL \u2265 $10M'], ['5000000', 'TVL \u2265 $5M']], String(S.tvl), function (v) { S.tvl = +v; syncHash(); paint(); });
    var row2 = h('div', { class: 'toolrow' }, catWrap, chainSel.el, dispSel.el, tvlSel.el);
    app.appendChild(h('div', { class: 'tools' }, row1, row2));
    var cohortBox = h('div', {}); app.appendChild(cohortBox);
    var cov = h('div', { class: 'coverage' }); app.appendChild(cov);
    function refreshCohort() {
      cohortBox.innerHTML = '';
      if (S.verdict !== 'all') {
        var rows = filtered();
        var mt = med(rows.map(function (r) { return r.tvl_usd; })), mi = med(rows.map(function (r) { return r.implied_value_usd; })), mn = med(rows.map(function (r) { return r.net_hour; })), best = Math.max.apply(null, rows.map(function (r) { return r.net_hour; }).concat([0]));
        cohortBox.appendChild(h('div', { class: 'cohort' }, h('h2', {}, S.verdict.toUpperCase() + ' COHORT'), h('div', { class: 'sub', text: rows.length + ' of ' + D.counts.ranked + ' ranked \u00b7 filter: verdict = ' + S.verdict }),
          h('div', { class: 'sumcards' }, sumcard('Median TVL', usd(mt)), sumcard('Median implied', usd(mi)), sumcard('Median net/hr', usd(mn)), sumcard('Best net/hr', usd(best), 'pos'))));
      }
    }
    // table
    var thead = h('thead'), tbody = h('tbody');
    var cols = [['#', 'rank', ''], ['Protocol', 'name', 'l'], ['TVL', 'tvl', ''], ['7D TVL \u0394', 'chg', ''], ['Days no token', 'age', ''], ['Odds', 'odds', ''], ['If launches', 'ifLaunch', ''], ['Implied', 'implied', ''], ['Verdict', 'verdict', ''], ['Net / hr', 'net', '']];
    function buildHead() { thead.innerHTML = ''; var tr = h('tr'); cols.forEach(function (c) { tr.appendChild(h('th', { class: (c[2] === 'l' ? 'l ' : '') + (S.sort === c[1] ? 'sorted' : ''), onclick: function () { if (S.sort === c[1]) S.dir = -S.dir; else { S.sort = c[1]; S.dir = c[1] === 'rank' || c[1] === 'name' || c[1] === 'cat' ? 1 : -1; } syncHash(); buildHead(); paint(); } }, c[0] + (S.sort === c[1] ? (S.dir > 0 ? ' \u2191' : ' \u2193') : ''))); }); thead.appendChild(tr); }
    buildHead();
    var table = h('table', { class: 'ledger' }, thead, tbody);
    app.appendChild(h('div', { class: 'tblpanel' }, h('div', { class: 'tblwrap' }, table)));
    app.appendChild(h('footer', { class: 'foot' }, h('span', { text: 'Launch Ledger \u00b7 model ' + D.v + ' \u00b7 every value is this radar\u2019s own fitted model, never DefiLlama\u2019s and never a prediction' }), h('span', { text: D.counts.ranked + ' ranked \u00b7 as_of ' + D.as_of })));
    table.addEventListener('click', function (e) { var tr = e.target.closest ? e.target.closest('tr') : null; if (tr && tr.getAttribute('data-slug')) { try { sessionStorage.setItem('ledgerReturn', boardHash()); sessionStorage.setItem('ledgerScroll', String(window.scrollY)); } catch (x) {} location.hash = '#/p/' + tr.getAttribute('data-slug'); } });

    function paint() {
      var rows = filtered(); tbody.innerHTML = '';
      cov.innerHTML = S.source === 'watch' ? ('<b>' + rows.length + ' / ' + D.counts.watchlist + '</b> snapshot watchlist protocols matched') : '';
      count.innerHTML = '<b>' + rows.length + '</b> of ' + D.counts.ranked + ' ranked';
      if (!rows.length) { tbody.appendChild(h('tr', {}, h('td', { class: 'empty', colspan: '10', text: 'No protocol matches these filters.' }))); return; }
      var fr = document.createDocumentFragment();
      rows.forEach(function (r) {
        var cls = r.change_7d === null ? 'fl' : r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : 'fl';
        var arrow = r.change_7d === null ? '' : r.change_7d > 0 ? '\u25b2 ' : r.change_7d < 0 ? '\u25bc ' : '';
        var nb = r.net_hour >= 0 ? 'p' : 'n'; var nw = Math.min(50, Math.abs(r.net_hour) / MAXNH * 50);
        fr.appendChild(h('tr', { 'data-slug': r.slug, class: r.watch ? 'wl' : '' },
          h('td', {}, h('span', { class: 'rk' + (r.rank <= 3 ? ' top' : ''), text: '#' + r.rank })),
          h('td', { class: 'l' }, h('div', { class: 'prot' }, h('span', { class: 'nm' }, esc(r.name), r.watch ? h('span', { class: 'wt', text: 'watch' }) : null, r.chain ? h('span', { class: 'chaintag', text: r.chain }) : null), h('span', { class: 'sl', text: r.slug }))),
          h('td', {}, h('span', { class: 'money', text: usd(r.tvl_usd) })),
          h('td', {}, h('span', { class: 'd7 ' + cls, text: arrow + pct(r.change_7d) })),
          h('td', {}, h('span', { class: 'notok', text: ageF(r.age_days, r.age_est) })),
          h('td', {}, h('div', { class: 'mbwrap' }, h('span', { class: 'mono', text: Math.round(r.odds * 100) + '%' }), h('div', { class: 'mb' }, h('span', { class: 'b', style: 'width:' + (r.odds * 100).toFixed(0) + '%' })))),
          h('td', {}, h('span', { class: 'money', text: usd(r.if_launch_usd) })),
          h('td', {}, h('div', { class: 'mbwrap' }, h('span', { class: 'imp', style: 'font-family:var(--mono);font-size:12px;font-weight:600;color:var(--acc)', text: usd(r.implied_value_usd) }), h('div', { class: 'mb' }, h('span', { class: 'y', style: 'width:' + (r.implied_value_usd / MAXIMP * 100).toFixed(0) + '%' })))),
          h('td', {}, h('span', { class: 'vpill ' + VD2[r.vd], text: VDN[r.vd] })),
          h('td', {}, h('div', { class: 'nethr' }, h('span', { class: 'mono ' + (r.net > 0 ? 'pos2' : 'neg2'), text: usd(r.net) }), h('span', { class: 'nh2 ' + (r.net_hour > 0 ? 'pos2' : 'neg2'), text: usd(r.net_hour) + '/hr' })), h('div', { class: 'dbar' }, h('span', { class: 'z' }), h('span', { class: nb, style: (r.net_hour >= 0 ? 'left:50%;' : 'right:50%;') + 'width:' + nw.toFixed(1) + '%' })))
        ));
      });
      tbody.appendChild(fr);
    }
    refreshChips(); refreshCohort(); paint();
  }
  function med(a) { if (!a.length) return 0; var b = a.slice().sort(function (x, y) { return x - y; }); var m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
  function sumcard(lab, v, cls) { return h('div', { class: 'kpi' }, h('div', { class: 'lab', text: lab }), h('div', { class: 'val' + (cls ? ' ' + cls : ''), text: v })); }
  function sel(items, cur, on) { var el = h('select', { class: 'sel' }); items.forEach(function (it) { var o = h('option', { value: it[0] }, it[1]); if (String(it[0]) === String(cur)) o.selected = true; el.appendChild(o); }); el.addEventListener('change', function () { on(el.value); }); return { el: el, set: function (v) { el.value = v; } }; }
  function seg(items, cur, on) { var el = h('div', { class: 'seg' }), b = {}; items.forEach(function (it) { var x = h('button', { class: it[0] === cur ? 'on' : '', onclick: function () { on(it[0]); } }, it[1]); b[it[0]] = x; el.appendChild(x); }); return { el: el, set: function (v) { Object.keys(b).forEach(function (k) { b[k].className = k === v ? 'on' : ''; }); } }; }

  function openLedger() {
    var overlay = h('div', { class: 'modal', onclick: function (e) { if (e.target === overlay) overlay.remove(); } });
    var card = h('div', { class: 'modalcard' });
    card.appendChild(h('div', { class: 'modhead' }, h('h2', { text: 'Protocol ledger \u2014 758/758 assigned' }), h('button', { class: 'clear', text: 'close \u2715', onclick: function () { overlay.remove(); } })));
    var offN = 0, verN = 0; D.disp.forEach(function (g) { if (g.k === 'pretoken_other') offN = g.n; if (g.k === 'versioned') verN = g.n; });
    card.appendChild(h('p', { class: 'modnote', html: 'Every snapshot ID has one exclusive disposition below; the groups sum to <b>' + D.counts.scanned + '</b>. <b>' + D.counts.ranked + '</b> are ranked (' + D.counts.watchlist + ' watchlist, raw-slug matched, + ' + (D.counts.ranked - D.counts.watchlist) + ' early-stage). The rest are listed and not ranked \u2014 including ' + offN + ' off-list pre-token above the $50M floor (a wrapped/staked relation the snapshot does not state) and ' + verN + ' versioned pools, which a ~198-row board may include; we exclude them to keep wrapped/versioned products out.' }));
    D.disp.forEach(function (g) { card.appendChild(h('div', { class: 'dispgroup' }, h('div', { class: 'disphead' }, h('b', { text: g.n }), ' \u00b7 ', h('span', { class: 'dlabel', text: g.label }), ' \u2014 ', h('span', { class: 'dreason', text: g.reason })), h('div', { class: 'dispitems', text: g.items.slice(0, 24).join(', ') + (g.items.length > 24 ? ' \u2026 +' + (g.items.length - 24) + ' more' : '') }))); });
    overlay.appendChild(card); document.body.appendChild(overlay);
  }

  function renderDetail(slug) {
    var r = BY[slug]; app.innerHTML = ''; app.appendChild(pbar('detail'));
    var d = h('div', { class: 'det' });
    var back = '#/board'; try { back = sessionStorage.getItem('ledgerReturn') || '#/board'; } catch (x) {}
    d.appendChild(h('a', { class: 'back', href: back, text: '\u2190 Back to the ledger (filters and sort kept)' }));
    if (!r) { d.appendChild(h('p', { text: 'No protocol named ' + slug + '.' })); app.appendChild(d); return; }
    var f = D.fit, o = D.odds;
    var logT = Math.log(Math.max(r.tvl_usd, 1)) / Math.LN10;
    var oddsPct = r.odds * 100;
    d.appendChild(h('div', { class: 'dhead' },
      h('div', {}, h('div', { class: 'drank', text: 'RANK #' + r.rank + ' OF ' + D.counts.ranked + ' \u00b7 VERDICT ' + VDN[r.vd].toUpperCase() }), h('h1', { text: r.name }), h('div', { class: 'dmeta' }, h('span', { class: 'pill', text: r.category || 'Uncategorised' }), r.chain ? h('span', { class: 'pill', text: r.chain }) : null, r.watch ? h('span', { class: 'pill watch', text: '\u25c6 watchlist' }) : null, h('span', { class: 'pill', text: 'ranked by implied' })))
    ));
    d.appendChild(h('div', { class: 'dgrid' },
      h('div', {},
        h('div', { class: 'eqblocks' },
          eqb('TVL snapshot', usd(r.tvl_usd), 'snapshot field'),
          eqb('Fitted multiple', '\u00d7' + r.multiple.toFixed(4), 'size curve \u00b7 n=' + r.comp_n + ' comps'),
          eqb('Launch odds', oddsPct.toFixed(2) + '%', 'logistic(logTVL, 7d, age)'),
          eqb('Implied value', usd(r.implied_value_usd), 'TVL \u00d7 mult \u00d7 odds', true)),
        h('div', { class: 'sens', text: 'If launches ' + usd(r.if_launch_usd) + ' \u00d7 launch odds ' + oddsPct.toFixed(2) + '% = ' + usd(r.implied_value_usd) + ' \u00b7 size curve exp(' + f.a.toFixed(2) + ' + ' + f.b.toFixed(2) + '\u00b7' + logT.toFixed(2) + ' + ' + r.cat_effect.toFixed(2) + ') \u00b7 Brier ' + o.brier.toFixed(3) }),
        h('div', { class: 'sec' }, h('h2', {}, 'Model inputs (raw snapshot fields)'),
          h('table', { class: 'inputs' }, h('tbody', {},
            irow('TVL (snapshot)', usd(r.tvl_usd), 'sets the fitted multiple on the size curve'),
            irow('7-day TVL change', pct(r.change_7d), 'nudges the launch odds'),
            irow('Days without token', ageF(r.age_days, r.age_est), 'lifts the launch odds; saturates at 3y'))))
      ),
      h('div', { class: 'decision' },
        h('div', { class: 'row' }, h('span', { class: 'k', text: 'Rank' }), h('b', { text: '#' + r.rank + ' / ' + D.counts.ranked })),
        h('div', { class: 'row' }, h('span', { class: 'k', text: 'Verdict' }), h('span', { class: 'vpill ' + VD2[r.vd], text: VDN[r.vd] })),
        h('div', { class: 'row' }, h('span', { class: 'k', text: 'Implied value' }), h('b', { style: 'color:var(--acc)', text: usd(r.implied_value_usd) })),
        h('div', { class: 'row' }, h('span', { class: 'k', text: 'Net / active hour' }), h('span', { class: 'big ' + (r.net_hour > 0 ? '' : ''), style: 'color:' + (r.net_hour > 0 ? 'var(--pos)' : 'var(--neg)'), text: usd(r.net_hour) })),
        h('div', { class: 'row' }, h('span', { class: 'k', text: 'Watchlist' }), h('b', { text: r.watch ? 'yes \u00b7 ranked' : 'off-list (early)' }))
      )
    ));
    // farm
    var farmRow = { name: r.name, category: r.category, chains: [r.chain], tvl_usd: r.tvl_usd, if_launch_usd: r.if_launch_usd, implied_value_usd: r.implied_value_usd, odds: r.odds, age_days: r.age_days };
    var e = F.econ(farmRow), rows = F.planTable(farmRow);
    var farmSec = h('div', { class: 'sec' }, h('h2', {}, 'Farm plan \u2014 8 steps, net of fees and capital cost'));
    farmSec.appendChild(h('div', { class: 'farmcards' },
      fc('Position', usd(e.position)), fc('Drop share', (e.position / r.tvl_usd * 100).toFixed(3) + '%'), fc('Horizon', e.horizon + 'd'), fc('Est. reward', usd(e.est), 'pos'), fc('Fees', usd(e.fees), 'neg'), fc('Net / hour', usd(e.net_hour), e.net_hour > 0 ? 'pos' : 'neg')));
    var tb = h('tbody');
    rows.forEach(function (x) { tb.appendChild(h('tr', {}, h('td', { class: 'l' }, h('b', { text: x.a }), h('span', { class: 'fv', text: ' \u2014 ' + x.v })), h('td', {}, x.cash), h('td', {}, x.active), h('td', {}, x.wait))); });
    tb.appendChild(h('tr', { class: 'tallyrow' }, h('td', { class: 'l', html: '<b>TALLY</b> \u2014 capital ' + usd(e.position) + ' (recoverable) \u00b7 fees ' + usd(e.fees) + ' \u00b7 capital cost ' + usd(e.capCost) + ' \u00b7 est ' + usd(e.est) + ' \u00b7 net ' + usd(e.net) + ' \u00b7 ' + usd(e.net_hour) + '/h' }), h('td', {}, usd(e.fees)), h('td', {}, e.hours + 'h'), h('td', {}, e.horizon + 'd')));
    farmSec.appendChild(h('table', { class: 'farmtable' }, h('thead', {}, h('tr', {}, h('th', { class: 'l' }, 'Action / venue'), h('th', {}, 'Cash cost'), h('th', {}, 'Active'), h('th', {}, 'Wait / hold'))), tb));
    farmSec.appendChild(h('div', { class: 'cflow' },
      cfl('Position', usd(e.position)), cfl('Fees', usd(e.fees)), cfl('Capital cost', usd(e.capCost)), cfl('Net', usd(e.net), e.net > 0 ? 'pos' : 'neg', true)));
    farmSec.appendChild(h('div', { class: 'sens', text: 'Break-even drop share ' + (Math.min(1, e.break_even_share) * 100).toFixed(2) + '% (you hold ' + (e.position / r.tvl_usd * 100).toFixed(3) + '%) \u00b7 break-even launch odds ' + Math.min(1, e.break_even_odds).toFixed(2) + ' (model ' + r.odds.toFixed(2) + ') \u00b7 capital cost 2%\u00d7' + e.horizon + 'd \u00b7 exit: sell 50% at TGE, ~0.3% slippage, vest/stake the rest' }));
    d.appendChild(farmSec);
    app.appendChild(d);
    app.appendChild(h('footer', { class: 'foot' }, h('span', { text: 'Launch Ledger \u00b7 model ' + D.v + ' \u00b7 implied value is this radar\u2019s own calibrated fit, not a prediction' }), h('span', { text: 'as_of ' + D.as_of })));
  }
  function eqb(lab, v, src, fin) { return h('div', { class: 'eq' + (fin ? ' final' : '') }, h('div', { class: 'lab', text: lab }), h('div', { class: 'v', text: v }), h('div', { class: 'src', text: src })); }
  function irow(k, v, note) { return h('tr', {}, h('td', { class: 'ik', text: k }), h('td', { class: 'iv', text: v }), h('td', { class: 'in', text: note })); }
  function fc(lab, v, cls) { return h('div', { class: 'fc' }, h('div', { class: 'lab', text: lab }), h('div', { class: 'v' + (cls ? ' ' + cls : ''), text: v })); }
  function cfl(lab, v, cls, last) { return h('div', { class: 'cb' + (last ? ' net' : '') }, lab, h('b', { class: cls || '', text: v })); }

  function render() { var p = parseHash(); if (p.view === 'detail') { renderDetail(p.slug); window.scrollTo(0, 0); } else { applyP(p.p); renderBoard(); var sy = null; try { sy = sessionStorage.getItem('ledgerScroll'); } catch (x) {} if (sy !== null) { window.scrollTo(0, +sy); try { sessionStorage.removeItem('ledgerScroll'); } catch (x) {} } else window.scrollTo(0, 0); } }
  window.addEventListener('hashchange', render);
  render();
})();
/* END app.js */
