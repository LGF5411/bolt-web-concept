/* Pricing lab: an illustrative demand and margin model for shared scooters. Made-up parameters, not Bolt data. */
(() => {
  const $ = (s) => document.querySelector(s);
  const MIN = [4, 10, 22];               // trip lengths, minutes
  const REF = { u: 1, p: 0.15 };         // reference price the base demand is measured at
  const CITIES = {
    capital:  { base: [2.2, 2.8, 1.0], eps: [2.6, 2.0, 1.6], fixed: 3.4, cap: 18 },
    commuter: { base: [1.3, 2.4, 1.2], eps: [2.4, 1.9, 1.5], fixed: 3.0, cap: 16 },
    tourist:  { base: [0.9, 1.6, 2.0], eps: [2.0, 1.5, 1.2], fixed: 3.6, cap: 16 }
  };
  const GUARD = { tenMax: 3.0, ridesMin: 3 };
  const U = Array.from({ length: 16 }, (_, i) => +(i * 0.1).toFixed(2));          // 0 … 1.5
  const P = Array.from({ length: 17 }, (_, i) => +(0.07 + i * 0.02).toFixed(2));  // 0.07 … 0.39
  const eur = (v) => (v < 0 ? '−€' : '€') + Math.abs(v).toFixed(2);

  function model(c, u, p) {
    let D = 0, rev = 0, cost = 0, short = 0;
    MIN.forEach((t, i) => {
      const price = u + p * t, ref = REF.u + REF.p * t;
      const d = c.base[i] * Math.pow(price / ref, -c.eps[i]);
      if (i === 0) short = d / c.base[i];
      D += d; rev += d * price; cost += d * (0.30 + 0.035 * t);
    });
    const served = c.cap * (1 - Math.exp(-D / c.cap));
    const k = served / D;
    const margin = k * (rev - cost) - c.fixed;
    const ten = u + p * 10;
    return { margin, rides: served, ten, miss: 1 - k, short, ok: ten <= GUARD.tenMax && served >= GUARD.ridesMin };
  }

  const svg = $('#heat'), tip = $('#tip');
  const uIn = $('#unlock'), pIn = $('#ppm');
  const W = 720, CW = 38, CH = 22, X0 = 44, Y0 = 8;
  const H = Y0 + U.length * CH + 30;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };

  // hatch pattern for cells that break a guardrail
  const defs = el('defs', {});
  const pat = el('pattern', { id: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  pat.appendChild(el('rect', { width: 6, height: 6, fill: 'transparent' }));
  pat.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#0E1010', 'stroke-width': 1.4, 'stroke-opacity': .55 }));
  defs.appendChild(pat); svg.appendChild(defs);

  const cells = [], hatches = [];
  U.forEach((u, yi) => {
    const y = Y0 + (U.length - 1 - yi) * CH;   // high unlock fee on top
    if (yi % 3 === 0) { const t = el('text', { x: X0 - 6, y: y + CH / 2 + 4, 'text-anchor': 'end' }); t.textContent = '€' + u.toFixed(2); svg.appendChild(t); }
    P.forEach((p, xi) => {
      const x = X0 + xi * CW;
      const r = el('rect', { x: x + 1, y: y + 1, width: CW - 2, height: CH - 2, rx: 3, class: 'cell' });
      r.dataset.u = u; r.dataset.p = p; svg.appendChild(r); cells.push(r);
      const h = el('rect', { x: x + 1, y: y + 1, width: CW - 2, height: CH - 2, rx: 3, fill: 'url(#hatch)', 'pointer-events': 'none' });
      svg.appendChild(h); hatches.push(h);
    });
  });
  P.forEach((p, xi) => { if (xi % 2 === 0) { const t = el('text', { x: X0 + xi * CW + CW / 2, y: Y0 + U.length * CH + 16, 'text-anchor': 'middle' }); t.textContent = '€' + p.toFixed(2); svg.appendChild(t); } });
  const cur = el('rect', { width: CW, height: CH, rx: 4, fill: 'none', stroke: '#0E1010', 'stroke-width': 2.5, 'pointer-events': 'none' });
  const best = el('rect', { width: CW, height: CH, rx: 4, fill: 'none', stroke: '#0E1010', 'stroke-width': 2.5, 'stroke-dasharray': '4 3', 'pointer-events': 'none' });
  svg.append(best, cur);

  // diverging colour: orange for loss, grey at zero, green for profit
  const mix = (a, b, t) => '#' + [0, 2, 4].map(i => Math.round(parseInt(a.substr(i + 1, 2), 16) * (1 - t) + parseInt(b.substr(i + 1, 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const colour = (m, max) => m >= 0 ? mix("#E6E9E7", "#1F6B45", Math.pow(Math.min(1, m / max), 2.2)) : mix('#E6E9E7', '#B4541B', Math.min(1, -m / max));

  let city, grid, bestCell, freeCell, baseline;
  const pos = (u, p) => ({ x: X0 + Math.round((p - 0.07) / 0.02) * CW, y: Y0 + (U.length - 1 - Math.round(u / 0.1)) * CH });

  function paintGrid() {
    grid = cells.map(r => ({ r, u: +r.dataset.u, p: +r.dataset.p, ...model(city, +r.dataset.u, +r.dataset.p) }));
    const max = Math.max(...grid.map(g => Math.abs(g.margin)));
    bestCell = grid.filter(g => g.ok).sort((a, b) => b.margin - a.margin)[0];
    freeCell = grid.slice().sort((a, b) => b.margin - a.margin)[0];
    grid.forEach((g, i) => { g.r.setAttribute('fill', colour(g.margin, max)); hatches[i].style.display = g.ok ? 'none' : ''; });
    if (bestCell) { const b = pos(bestCell.u, bestCell.p); best.setAttribute('x', b.x); best.setAttribute('y', b.y); }
    baseline = model(city, REF.u, REF.p);
  }

  function delta(v, b, fmt) {
    const d = v - b; if (Math.abs(d) < 1e-6) return 'Same as today’s example price';
    const s = (d > 0 ? '+' : '−') + fmt(Math.abs(d)) + ' vs today’s example price';
    return s;
  }

  function update() {
    const u = +uIn.value, p = +pIn.value;
    $('#unlockOut').textContent = eur(u); $('#ppmOut').textContent = eur(p);
    const m = model(city, u, p);
    $('#kMargin').textContent = eur(m.margin);
    $('#kRides').textContent = m.rides.toFixed(1);
    $('#kTen').textContent = eur(m.ten);
    $('#kMiss').textContent = Math.round(m.miss * 100) + '%';
    $('#kMarginD').textContent = delta(m.margin, baseline.margin, v => '€' + v.toFixed(2));
    $('#kRidesD').textContent = delta(m.rides, baseline.rides, v => v.toFixed(1));
    $('#kTenD').textContent = m.ten > GUARD.tenMax ? 'Above the €3.00 affordability guardrail' : 'Within the €3.00 guardrail';
    $('#kMissD').textContent = 'Open the app, no scooter nearby';
    const c = pos(u, p); cur.setAttribute('x', c.x); cur.setAttribute('y', c.y);

    const shortChg = Math.round((m.short - 1) * 100);
    let s = '';
    if (bestCell) {
      const gap = bestCell.margin - m.margin;
      s = gap < 0.05
        ? `<b>This is the best price inside the guardrails</b> for this city type: ${eur(bestCell.u)} to unlock and ${eur(bestCell.p)} a minute.`
        : `<b>Recommended: ${eur(bestCell.u)} unlock + ${eur(bestCell.p)}/min</b>, ${eur(gap)} more margin per scooter per day than your price, with ${bestCell.rides.toFixed(1)} rides per scooter.`;
    }
    if (bestCell && freeCell && freeCell !== bestCell && freeCell.margin - bestCell.margin > 0.01) s += ` Without guardrails the model would pick ${eur(freeCell.u)} + ${eur(freeCell.p)}/min, a ${eur(freeCell.ten)} ten-minute ride, for only ${eur(freeCell.margin - bestCell.margin)} more a day. Trust is worth more.`;
    if (!m.ok) s += m.ten > GUARD.tenMax ? ' Your price breaks the affordability guardrail.' : ' Your price leaves scooters idle: under 3 rides a day.';
    else if (m.miss > 0.3) s += ` At this price ${Math.round(m.miss * 100)}% of riders find no scooter: a signal to add fleet, not to cut price.`;
    if (Math.abs(shortChg) >= 10) s += ` Short 4-minute trips ${shortChg > 0 ? 'grow' : 'fall'} by ${Math.abs(shortChg)}%: the unlock fee decides them.`;
    $('#insight').innerHTML = s;
  }

  function setCity() { city = CITIES[document.querySelector('input[name=city]:checked').value]; paintGrid(); update(); }
  document.querySelectorAll('input[name=city]').forEach(r => r.addEventListener('change', setCity));
  uIn.addEventListener('input', update); pIn.addEventListener('input', update);
  $('#useBest').addEventListener('click', () => { if (!bestCell) return; uIn.value = bestCell.u; pIn.value = bestCell.p; update(); });

  svg.addEventListener('click', (e) => { const r = e.target.closest('.cell'); if (!r) return; uIn.value = r.dataset.u; pIn.value = r.dataset.p; update(); });
  svg.addEventListener('pointermove', (e) => {
    const r = e.target.closest('.cell'); if (!r) { tip.hidden = true; return; }
    const g = grid[cells.indexOf(r)];
    tip.innerHTML = `${eur(g.u)} unlock + ${eur(g.p)}/min<br>Margin <b>${eur(g.margin)}</b> · ${g.rides.toFixed(1)} rides · 10 min <b>${eur(g.ten)}</b>${g.ok ? '' : '<br>Breaks a guardrail'}`;
    const box = svg.parentElement.getBoundingClientRect(), rb = r.getBoundingClientRect();
    tip.style.left = Math.min(Math.max(rb.left - box.left + rb.width / 2, 110), box.width - 110) + 'px';
    tip.style.top = (rb.top - box.top) + 'px'; tip.hidden = false;
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  setCity();
})();
