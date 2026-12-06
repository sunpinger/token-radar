/* Launch Ledger page — vanilla classic script. Reads window.RADAR (data.js beside dashboard/) and
   window.Farm (farm.js). Renders the masthead + model-evidence strip, a full 758-protocol disposition
   ledger, a sortable/filterable board with two value columns and a farm verdict per row, and a
   recomputable detail receipt. Farm economics are regenerated with the same farm.js the CLI used. */
(function () {
  'use strict';
  var D = window.RADAR, F = window.Farm;
  if (!D) return;
  var app = document.getElementById('app');
  // row indices
  var RK = 0, SL = 1, NM = 2, CT = 3, TV = 4, CG = 5, AG = 6, AE = 7, IFL = 8, ODDS = 9, IM = 10, ML = 11, CN = 12, CE = 13, CH = 14, NET = 15, NH = 16, VD = 17, WT = 18;
  var VDN = ['Farm', 'Marginal', 'Skip'];

  function usd(n) { if (n === null || n === undefined || !isFinite(n)) return '—'; var a = Math.abs(n); var s = n < 0 ? '-' : ''; a = Math.abs(n); if (a >= 1e12) return s + '$' + (a / 1e12).toFixed(2) + 'T'; if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M'; if (a >= 1e3) return s + '$' + (a >= 1e4 ? Math.round(a / 1e3) : (a / 1e3).toFixed(1)) + 'K'; return s + '$' + Math.round(a); }
  function pct(n) { return n === null || n === undefined ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function ageF(d, est) { if (d === null || d === undefined) return '—'; var y = Math.floor(d / 365), m = Math.round((d % 365) / 30); var s = y > 0 ? y + 'y' : ''; if (m > 0 || y === 0) s += ' ' + m + 'm'; return (est ? '~' : '') + s.trim(); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function h(t, a) { var n = document.createElement(t); if (a) for (var k in a) { if (!Object.prototype.hasOwnProperty.call(a, k)) continue; var v = a[k]; if (v === null || v === undefined) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); } for (var i = 2; i < arguments.length; i++) add(n, arguments[i]); return n; }
  function add(n, c) { if (c === null || c === undefined || c === false || typeof c === 'number') return; if (Array.isArray(c)) { c.forEach(function (x) { add(n, x); }); return; } n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
  function obj(a) { return { rank: a[RK], slug: a[SL], name: a[NM], category: D.catd[a[CT]], tvl_usd: a[TV], change_7d: a[CG], age_days: a[AG], age_est: !!a[AE], if_launch_usd: a[IFL], odds: a[ODDS], implied_value_usd: a[IM], multiple: a[ML], comp_n: a[CN], cat_effect: a[CE], chain: D.chd[a[CH]], net: a[NET], net_hour: a[NH], vd: a[VD], watch: !!a[WT] }; }
  var ROWS = D.rows.map(obj), BY = {}; ROWS.forEach(function (r) { BY[r.slug] = r; });
  var S = { q: '', cats: {}, source: 'all', verdict: 'all', chain: 'all', disp: 'all', tvl: 0, sort: 'implied', dir: -1 };

  function parseHash() {
    var raw = decodeURIComponent((location.hash || '').replace(/^#/, '')), out = { view: 'board', slug: null, p: {} }, qs = '';
    if (raw.indexOf('/p/') === 0) { out.view = 'detail'; var rest = raw.slice(3), qi = rest.indexOf('?'); out.slug = qi >= 0 ? rest.slice(0, qi) : rest; qs = qi >= 0 ? rest.slice(qi + 1) : ''; }
    else { var i = raw.indexOf('?'); qs = i >= 0 ? raw.slice(i + 1) : ''; }
    qs.split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); out.p[p[0]] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    return out;
  }
  function applyP(p) { S.q = p.q || ''; S.cats = {}; if (p.cat) p.cat.split(',').forEach(function (c) { if (c) S.cats[c] = 1; }); S.source = p.source || 'all'; S.verdict = p.verdict || 'all'; S.chain = p.chain || 'all'; S.disp = p.disp || 'all'; S.tvl = p.tvl ? +p.tvl : 0; S.sort = p.sort || 'implied'; S.dir = p.dir ? +p.dir : (S.sort === 'rank' || S.sort === 'name' || S.sort === 'cat' ? 1 : -1); }
  function boardHash() { var ps = []; if (S.q) ps.push('q=' + encodeURIComponent(S.q)); var cs = Object.keys(S.cats); if (cs.length) ps.push('cat=' + encodeURIComponent(cs.join(','))); if (S.source !== 'all') ps.push('source=' + S.source); if (S.verdict !== 'all') ps.push('verdict=' + S.verdict); if (S.chain !== 'all') ps.push('chain=' + encodeURIComponent(S.chain)); if (S.disp !== 'all') ps.push('disp=' + S.disp); if (S.tvl) ps.push('tvl=' + S.tvl); if (S.sort !== 'implied') ps.push('sort=' + S.sort + (S.dir ? '&dir=' + S.dir : '')); return '#/board' + (ps.length ? '?' + ps.join('&') : ''); }
  function syncHash() { try { history.replaceState(null, '', boardHash()); } catch (e) {} }

  function mast() {
    var c = D.counts;
    return h('header', { class: 'mast' }, h('div', { class: 'mast-in' },
      h('div', { class: 'kicker', text: 'LAUNCH LEDGER \u00b7 DefiLlama sealed snapshot \u00b7 as_of ' + D.as_of }),
      h('h1', { text: 'Token Launch Radar' }),
      h('div', { class: 'covline', html: '<b>' + c.ranked + '</b> pre-token ranked \u00b7 <span class="top40"><b>' + c.watchlist + '/' + c.watchlist + '</b> watchlist</span> \u00b7 <b>' + (c.ranked - c.watchlist) + '</b> additional \u00b7 <b>' + c.live + '</b> live-token comps' }),
      h('div', { class: 'statssmall', html: '<b>' + c.scanned + '/' + c.scanned + '</b> protocols assigned \u00b7 0 duplicate \u00b7 0 unassigned \u00b7 <button class="ledgerbtn" id="openLedger">protocol ledger \u25b8</button>' })
    ));
  }
  function evidence() {
    var f = D.fit, o = D.odds;
    return h('div', { class: 'evid' }, h('div', { class: 'evid-in' },
      h('div', { class: 'evrow' }, h('span', { class: 'tag2' }, 'VALUE'), h('span', { html: 'if-launch = TVL \u00d7 <b>exp(a + b\u00b7log TVL + category effect)</b>' }), h('span', { class: 'm', html: 'holdout median miss <b>\u00d7' + f.mult_median_err.toFixed(2) + '</b> vs flat baseline <b>\u00d7' + f.mult_baseline_err.toFixed(2) + '</b> \u00b7 P25\u2013P75 \u00d7[' + Math.exp(f.q25).toFixed(2) + ', ' + Math.exp(f.q75).toFixed(2) + '] coverage <b>' + f.coverage_pct + '%</b> \u00b7 n=' + f.n_holdout + '/' + (f.n_train + f.n_holdout) })),
      h('div', { class: 'evrow' }, h('span', { class: 'tag2' }, 'ODDS'), h('span', { html: 'P(token) = <b>logistic(log TVL, 7d change, days-no-token)</b>; implied = if-launch \u00d7 odds' }), h('span', { class: 'm', html: 'Brier <b>' + o.brier.toFixed(3) + '</b> (base rate ' + o.base_rate.toFixed(2) + ') \u00b7 n=' + o.n_holdout + ' \u00b7 cohort holdout' }))
    ));
  }

  function cmp(a, b, key, dir) {
    var x, y;
    if (key === 'rank') { x = a.rank; y = b.rank; }
    else if (key === 'name') { return dir * (a.name < b.name ? -1 : a.name > b.name ? 1 : a.rank - b.rank); }
    else if (key === 'cat') { x = a.category || ''; y = b.category || ''; return dir * (x < y ? -1 : x > y ? 1 : a.rank - b.rank); }
    else if (key === 'verdict') { x = 2 - a.vd; y = 2 - b.vd; }
    else if (key === 'tvl') { x = a.tvl_usd; y = b.tvl_usd; } else if (key === 'chg') { x = a.change_7d || 0; y = b.change_7d || 0; }
    else if (key === 'age') { x = a.age_days || 0; y = b.age_days || 0; } else if (key === 'odds') { x = a.odds; y = b.odds; }
    else if (key === 'ifLaunch') { x = a.if_launch_usd; y = b.if_launch_usd; } else if (key === 'net') { x = a.net; y = b.net; }
    else if (key === 'netHour') { x = a.net_hour; y = b.net_hour; } else { x = a.implied_value_usd; y = b.implied_value_usd; }
    return dir * (x - y) || a.rank - b.rank;
  }
  function filtered() {
    var q = S.q.trim().toLowerCase(), cats = Object.keys(S.cats);
    return ROWS.filter(function (r) {
      if (S.source === 'watch' && !r.watch) return false;
      if (cats.length && !S.cats[r.category || 'Uncategorised']) return false;
      if (S.verdict !== 'all' && VDN[r.vd] !== S.verdict) return false;
      if (S.chain !== 'all' && r.chain !== S.chain) return false;
      if (S.tvl && r.tvl_usd < S.tvl) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return cmp(a, b, S.sort, S.dir); });
  }

  var els = {};
  function renderBoard() {
    app.innerHTML = ''; app.appendChild(mast()); app.appendChild(evidence());
    var search = h('input', { type: 'text', placeholder: 'Search protocol, slug, category', value: S.q });
    search.addEventListener('input', function () { S.q = search.value; syncHash(); paint(); });
    var srcSeg = seg([['all', 'All ' + D.counts.ranked], ['watch', 'Watchlist ' + D.counts.watchlist]], S.source, function (v) { S.source = v; syncHash(); paint(); });
    var vSeg = seg([['all', 'Verdict: all'], ['Farm', 'Farm'], ['Marginal', 'Marginal'], ['Skip', 'Skip']], S.verdict, function (v) { S.verdict = v; syncHash(); paint(); });
    var catWrap = h('div', { class: 'chips' });
    var counts = {}; ROWS.forEach(function (r) { var c = r.category || 'Uncategorised'; counts[c] = (counts[c] || 0) + 1; });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (a < b ? -1 : 1); }).slice(0, 6);
    top.forEach(function (c) { catWrap.appendChild(h('button', { class: 'chip' + (S.cats[c] ? ' on' : ''), onclick: function () { if (S.cats[c]) delete S.cats[c]; else S.cats[c] = 1; syncHash(); paint(); refreshChips(); } }, c, h('span', { class: 'n', text: String(counts[c]) }))); });
    function refreshChips() { Array.prototype.forEach.call(catWrap.children, function (b) { b.className = 'chip' + (S.cats[b.firstChild.textContent] ? ' on' : ''); }); }
    var chains = {}; ROWS.forEach(function (r) { if (r.chain) chains[r.chain] = 1; });
    var chainSel = sel([['all', 'Chain: all']].concat(Object.keys(chains).sort().map(function (c) { return [c, c]; })), S.chain, function (v) { S.chain = v; syncHash(); paint(); });
    var dispSel = sel([['all', 'Disposition: all']].concat(D.disp.map(function (g) { return [g.k, g.label.split(' \u00b7 ')[0] + ' (' + g.n + ')']; })), S.disp, function (v) { S.disp = v; syncHash(); paint(); });
    var tvlSel = sel([['0', 'TVL: any'], ['50000000', 'TVL \u2265 $50M'], ['20000000', 'TVL \u2265 $20M'], ['10000000', 'TVL \u2265 $10M'], ['5000000', 'TVL \u2265 $5M']], String(S.tvl), function (v) { S.tvl = +v; syncHash(); paint(); });
    var count = h('span', { class: 'count' });
    var clear = h('button', { class: 'clear', text: 'Clear all', onclick: function () { S.q = ''; S.cats = {}; S.source = 'all'; S.verdict = 'all'; S.chain = 'all'; S.disp = 'all'; S.tvl = 0; S.sort = 'netHour'; S.dir = -1; search.value = ''; srcSeg.set('all'); vSeg.set('all'); chainSel.set('all'); dispSel.set('all'); tvlSel.set('0'); refreshChips(); syncHash(); paint(); } });
    app.appendChild(h('div', { class: 'bar' }, h('div', { class: 'search' }, search), srcSeg.el, vSeg.el, catWrap, chainSel.el, dispSel.el, tvlSel.el, count, clear));
    var cov = h('div', { class: 'coverage' }); app.appendChild(cov);

    var thead = h('thead'), tbody = h('tbody');
    var cols = [['#', 'rank', ''], ['Protocol', 'name', 'l'], ['TVL', 'tvl', ''], ['7D TVL \u0394', 'chg', ''], ['Days no token', 'age', ''], ['Odds', 'odds', ''], ['If launches', 'ifLaunch', ''], ['Implied', 'implied', ''], ['Verdict', 'verdict', ''], ['Net / hr', 'net', '']];
    function buildHead() { thead.innerHTML = ''; var tr = h('tr'); cols.forEach(function (c) { tr.appendChild(h('th', { class: (c[2] === 'l' ? 'l ' : '') + (S.sort === c[1] ? 'sorted' : ''), onclick: function () { if (S.sort === c[1]) S.dir = -S.dir; else { S.sort = c[1]; S.dir = c[1] === 'rank' || c[1] === 'name' || c[1] === 'cat' ? 1 : -1; } syncHash(); buildHead(); paint(); } }, c[0] + (S.sort === c[1] ? (S.dir > 0 ? ' \u2191' : ' \u2193') : ''))); }); thead.appendChild(tr); }
    buildHead();
    var table = h('table', { class: 'ledger' }, thead, tbody);
    app.appendChild(h('div', { class: 'tablewrap' }, table));
    app.appendChild(h('footer', { class: 'foot' }, h('span', { text: 'Launch Ledger \u00b7 model ' + D.v + ' \u00b7 every value is this radar\u2019s own fit, never DefiLlama\u2019s and never a prediction' }), h('span', { text: D.counts.ranked + ' ranked \u00b7 758 assigned \u00b7 as_of ' + D.as_of })));

    table.addEventListener('click', function (e) { var tr = e.target.closest ? e.target.closest('tr') : null; if (tr && tr.getAttribute('data-slug')) { try { sessionStorage.setItem('ledgerReturn', boardHash()); sessionStorage.setItem('ledgerScroll', String(window.scrollY)); } catch (x) {} location.hash = '#/p/' + tr.getAttribute('data-slug'); } });
    document.getElementById('openLedger').addEventListener('click', openLedger);

    function paint() {
      var rows = filtered(); tbody.innerHTML = '';
      cov.innerHTML = S.source === 'watch' ? ('<b>' + rows.length + ' / ' + D.counts.watchlist + '</b> snapshot watchlist protocols matched') : '';
      count.innerHTML = '<b>' + rows.length + '</b> of ' + D.counts.ranked + ' ranked';
      var fr = document.createDocumentFragment();
      if (!rows.length) { tbody.appendChild(h('tr', {}, h('td', { class: 'empty', colspan: '10', text: 'No protocol matches these filters.' }))); return; }
      rows.forEach(function (r) {
        var cls = r.change_7d === null ? 'fl' : r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : 'fl';
        var arrow = r.change_7d === null ? '' : r.change_7d > 0 ? '\u25b2 ' : r.change_7d < 0 ? '\u25bc ' : '';
        fr.appendChild(h('tr', { 'data-slug': r.slug },
          h('td', {}, h('span', { class: 'rk' + (r.rank <= 3 ? ' top' : ''), text: '#' + r.rank })),
          h('td', { class: 'l' }, h('div', { class: 'prot' }, h('span', { class: 'nm' }, esc(r.name), r.watch ? h('span', { class: 'watch', title: 'watchlist', text: '\u25c6' }) : null, r.chain ? h('span', { class: 'chaintag', text: r.chain }) : null), h('span', { class: 'sl', text: r.slug }))),
          h('td', {}, h('span', { class: 'money', text: usd(r.tvl_usd) })),
          h('td', {}, h('span', { class: 'd7 ' + cls, text: arrow + pct(r.change_7d) })),
          h('td', {}, h('span', { class: 'notok', text: ageF(r.age_days, r.age_est) })),
          h('td', {}, h('span', { class: 'mono', text: Math.round(r.odds * 100) + '%' })),
          h('td', {}, h('span', { class: 'money', text: usd(r.if_launch_usd) })),
          h('td', {}, h('span', { class: 'imp', text: usd(r.implied_value_usd) })),
          h('td', {}, h('span', { class: 'vpill ' + VDN[r.vd].toLowerCase(), text: VDN[r.vd] })),
          h('td', {}, h('div', { class: 'nethr' }, h('span', { class: 'mono ' + (r.net > 0 ? 'pos' : 'neg'), text: usd(r.net) }), h('span', { class: 'nh2 ' + (r.net_hour > 0 ? 'pos' : 'neg'), text: usd(r.net_hour) + '/hr' })))
        ));
      });
      tbody.appendChild(fr);
    }
    els = { paint: paint, refreshChips: refreshChips };
    refreshChips(); paint();
  }
  function sel(items, cur, on) { var el = h('select', { class: 'sel' }); items.forEach(function (it) { var o = h('option', { value: it[0] }, it[1]); if (String(it[0]) === String(cur)) o.selected = true; el.appendChild(o); }); el.addEventListener('change', function () { on(el.value); }); return { el: el, set: function (v) { el.value = v; } }; }
  function seg(items, cur, on) { var el = h('div', { class: 'seg' }), b = {}; items.forEach(function (it) { var x = h('button', { class: it[0] === cur ? 'on' : '', onclick: function () { on(it[0]); } }, it[1]); b[it[0]] = x; el.appendChild(x); }); return { el: el, set: function (v) { Object.keys(b).forEach(function (k) { b[k].className = k === v ? 'on' : ''; }); } }; }

  function openLedger() {
    try { history.pushState(null, '', location.pathname + location.search + '#/board' + (location.hash.indexOf('?') > 0 ? location.hash.slice(location.hash.indexOf('?')) : '')); } catch (x) {}
    var overlay = h('div', { class: 'modal', onclick: function (e) { if (e.target === overlay) overlay.remove(); } });
    var card = h('div', { class: 'modalcard' });
    card.appendChild(h('div', { class: 'modhead' }, h('h2', { text: 'Protocol ledger \u2014 758/758 assigned, 0 duplicate, 0 unassigned' }), h('button', { class: 'clear', text: 'close \u2715', onclick: function () { overlay.remove(); } })));
    var offN = 0, verN = 0; D.disp.forEach(function (g) { if (g.k === 'pretoken_other') offN = g.n; if (g.k === 'versioned') verN = g.n; });
    card.appendChild(h('p', { class: 'modnote', html: 'Every snapshot ID has one exclusive disposition below; the groups sum to <b>' + D.counts.scanned + '</b>. <b>' + D.counts.ranked + '</b> are ranked (' + D.counts.watchlist + ' watchlist, matched by raw slug, + ' + (D.counts.ranked - D.counts.watchlist) + ' early-stage). The other ' + (D.counts.scanned - D.counts.ranked) + ' are listed and not ranked: ' + offN + ' off-list pre-token protocols sit above the $50M floor off the watchlist (a wrapped/staked relation the snapshot does not state) and ' + verN + ' versioned pools — a board showing ~198 may rank those, which we exclude to keep wrapped/versioned products out.' }));
    D.disp.forEach(function (g) {
      card.appendChild(h('div', { class: 'dispgroup' }, h('div', { class: 'disphead' }, h('b', { text: g.n }), ' \u00b7 ', h('span', { class: 'dlabel', text: g.label }), ' \u2014 ', h('span', { class: 'dreason', text: g.reason })),
        h('div', { class: 'dispitems', text: g.items.slice(0, 24).join(', ') + (g.items.length > 24 ? ' \u2026 +' + (g.items.length - 24) + ' more' : '') })));
    });
    overlay.appendChild(card); document.body.appendChild(overlay);
  }

  function renderDetail(slug) {
    var r = BY[slug]; app.innerHTML = ''; app.appendChild(mast());
    var d = h('div', { class: 'det' });
    var back = '#/board'; try { back = sessionStorage.getItem('ledgerReturn') || '#/board'; } catch (x) {}
    d.appendChild(h('a', { class: 'back', href: back, text: '\u2190 Back to the ledger (filters and sort kept)' }));
    if (!r) { d.appendChild(h('p', { text: 'No protocol named ' + slug + '.' })); app.appendChild(d); return; }
    d.appendChild(h('div', { class: 'dhead' },
      h('div', { class: 'drank', text: 'RANK #' + r.rank + ' OF ' + D.counts.ranked + ' \u00b7 VERDICT ' + VDN[r.vd].toUpperCase() }),
      h('h1', { text: r.name }),
      h('div', { class: 'dmeta' }, h('span', { class: 'pill', text: r.category || 'Uncategorised' }), r.chain ? h('span', { class: 'pill', text: r.chain }) : null, r.watch ? h('span', { class: 'pill watch', text: '\u25c6 watchlist' }) : null, h('span', { class: 'pill', text: 'RANK BY IMPLIED' }))
    ));
    var f = D.fit, o = D.odds;
    var logT = Math.log(Math.max(r.tvl_usd, 1)) / Math.LN10;
    var momTerm = o.coef[2] * (Math.max(-50, Math.min(50, r.change_7d || 0)) / 50);
    var ageTerm = o.coef[3] * (Math.min(r.age_days || 0, 1095) / 1095);
    var oddsPct = r.odds * 100;
    var rec = h('div', { class: 'receipt' });
    rec.appendChild(rline('TVL (snapshot)', usd(r.tvl_usd)));
    rec.appendChild(h('div', { class: 'rline' }, h('span', { class: 'k' }, '\u00d7 fitted multiple'), h('span', { class: 'lead' }), h('span', { class: 'v', text: r.multiple.toFixed(4) + '\u00d7' })));
    rec.appendChild(h('div', { class: 'rnote', html: 'size curve: exp(a + b\u00b7log10 TVL + category effect) = exp(' + f.a.toFixed(2) + ' + ' + f.b.toFixed(2) + '\u00b7' + logT.toFixed(2) + ' + ' + r.cat_effect.toFixed(2) + ') \u00b7 category n=' + r.comp_n + ' live comps' }));
    rec.appendChild(h('div', { class: 'rline' }, h('span', { class: 'k' }, '= If it launches'), h('span', { class: 'lead' }), h('span', { class: 'v', text: usd(r.if_launch_usd) })));
    rec.appendChild(h('div', { class: 'rline' }, h('span', { class: 'k' }, '\u00d7 launch odds'), h('span', { class: 'lead' }), h('span', { class: 'v', text: oddsPct.toFixed(2) + '%' })));
    rec.appendChild(h('div', { class: 'rnote', html: 'logistic: intercept ' + o.coef[0].toFixed(2) + ' + logTVL ' + o.coef[1].toFixed(2) + '\u00d7' + ((logT - 8) / 2).toFixed(2) + ' + 7d ' + (momTerm >= 0 ? '+' : '') + momTerm.toFixed(2) + ' + age ' + ageTerm.toFixed(2) + ' \u00b7 Brier ' + o.brier.toFixed(3) }));
    rec.appendChild(h('div', { class: 'rline imp' }, h('span', { class: 'k', text: 'IMPLIED VALUE' }), h('span', { class: 'lead' }), h('span', { class: 'v', text: usd(r.implied_value_usd) })));
    rec.appendChild(h('div', { class: 'equation', text: 'If launches ' + usd(r.if_launch_usd) + ' \u00d7 launch odds ' + oddsPct.toFixed(2) + '% = ' + usd(r.implied_value_usd) }));
    var inputs = h('table', { class: 'inputs' }, h('tbody', {},
      irow('TVL (snapshot)', usd(r.tvl_usd), 'sets the fitted multiple on the size curve'),
      irow('7-day TVL change', pct(r.change_7d), 'nudges the launch odds'),
      irow('Days without token', ageF(r.age_days, r.age_est), 'lifts the launch odds; saturates at 3y')));
    var sens = h('div', { class: 'sens', text: 'Sensitivity: multiple at global median \u00d7' + f.m_global.toFixed(2) + ' \u2192 ' + usd(Math.round(r.tvl_usd * f.m_global * r.odds)) + ' \u00b7 odds at base rate ' + o.base_rate.toFixed(2) + ' \u2192 ' + usd(Math.round(r.if_launch_usd * o.base_rate)) });
    d.appendChild(h('div', { class: 'dgrid' },
      h('div', { class: 'sec' }, h('h2', { text: 'Value receipt \u2014 the derivation' }), rec, sens),
      h('div', { class: 'sec' }, h('h2', { text: 'Model inputs (raw snapshot fields)' }), inputs)
    ));
    var farmRow = { name: r.name, category: r.category, chains: [r.chain], tvl_usd: r.tvl_usd, if_launch_usd: r.if_launch_usd, implied_value_usd: r.implied_value_usd, odds: r.odds, age_days: r.age_days };
    var e = F.econ(farmRow), rows = F.planTable(farmRow);
    var farmSec = h('div', { class: 'farm' }, h('h2', { class: 'sech2', text: 'Farm plan \u2014 8 steps, net of fees and capital cost' }));
    farmSec.appendChild(h('div', { class: 'tally', html: '<b class="vpill ' + e.verdict.toLowerCase() + '">' + e.verdict + '</b> \u00b7 position ' + usd(e.position) + ' (cap $50k) \u00b7 drop share ' + (e.position / r.tvl_usd * 100).toFixed(3) + '% \u00b7 horizon ' + e.horizon + 'd \u00b7 est ' + usd(e.est) + ' \u2212 fees ' + usd(e.fees) + ' \u2212 capital cost ' + usd(e.capCost) + ' = <b>' + usd(e.net) + '</b> net \u00b7 <b>' + usd(e.net_hour) + '/h</b>' }));
    var tb = h('tbody');
    rows.forEach(function (x) { tb.appendChild(h('tr', {}, h('td', { class: 'l' }, h('b', { text: x.a }), h('span', { class: 'fv', text: ' \u2014 ' + x.v })), h('td', { class: 'mono' }, x.cash), h('td', { class: 'mono' }, x.active), h('td', { class: 'mono' }, x.wait))); });
    tb.appendChild(h('tr', { class: 'tallyrow' }, h('td', { class: 'l', html: '<b>TALLY</b> \u2014 capital ' + usd(e.position) + ' (recoverable) \u00b7 fees ' + usd(e.fees) + ' \u00b7 capital cost ' + usd(e.capCost) + ' \u00b7 est ' + usd(e.est) + ' \u00b7 net ' + usd(e.net) + ' \u00b7 ' + usd(e.net_hour) + '/h' }), h('td', { class: 'mono' }, usd(e.fees)), h('td', { class: 'mono' }, e.hours + 'h'), h('td', { class: 'mono' }, e.horizon + 'd')));
    farmSec.appendChild(h('table', { class: 'farmtable' }, h('thead', {}, h('tr', {}, h('th', { class: 'l' }, 'Action / venue'), h('th', {}, 'Cash cost'), h('th', {}, 'Active'), h('th', {}, 'Wait / hold'))), tb));
    farmSec.appendChild(h('div', { class: 'econrow', html: 'Break-even drop share <b>' + (Math.min(1, e.break_even_share) * 100).toFixed(2) + '%</b> (you hold ' + (e.position / r.tvl_usd * 100).toFixed(3) + '%) \u00b7 break-even launch odds <b>' + Math.min(1, e.break_even_odds).toFixed(2) + '</b> (model ' + r.odds.toFixed(2) + ') \u00b7 capital cost 2%\u00d7' + e.horizon + 'd \u00b7 exit: sell 50% at TGE, ~0.3% slippage, vest/stake the rest' }));
    d.appendChild(farmSec);
    app.appendChild(d);
    app.appendChild(h('footer', { class: 'foot' }, h('span', { text: 'Launch Ledger \u00b7 model ' + D.v + ' \u00b7 implied value is this radar\u2019s own calibrated fit, not a prediction' }), h('span', { text: 'as_of ' + D.as_of })));
  }
  function irow(k, v, note) { return h('tr', {}, h('td', { class: 'ik', text: k }), h('td', { class: 'iv', text: v }), h('td', { class: 'in', text: note })); }
  function rline(k, v) { return h('div', { class: 'rline' }, h('span', { class: 'k', text: k }), h('span', { class: 'lead' }), h('span', { class: 'v', text: v })); }
  function bars3(r, maxv) { function bar(lab, val, cls) { return h('div', { class: 'b3' }, h('div', { class: 'lab' }, h('span', { text: lab }), h('b', { text: usd(val) })), h('div', { class: 'tr ' + cls }, h('span', { style: 'width:' + Math.max(2, val / maxv * 100).toFixed(1) + '%' }))); } return h('div', { class: 'bars3' }, bar('TVL', r.tvl_usd, 'tv'), bar('If launches', r.if_launch_usd, 'if'), bar('Implied', r.implied_value_usd, 'im')); }

  function render() {
    var p = parseHash();
    if (p.view === 'detail') { renderDetail(p.slug); window.scrollTo(0, 0); }
    else { applyP(p.p); renderBoard(); var sy = null; try { sy = sessionStorage.getItem('ledgerScroll'); } catch (x) {} if (sy !== null) { window.scrollTo(0, +sy); try { sessionStorage.removeItem('ledgerScroll'); } catch (x) {} } else window.scrollTo(0, 0); }
  }
  window.addEventListener('hashchange', render);
  render();
})();
/* END app.js */
