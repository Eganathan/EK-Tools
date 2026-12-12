// Browser tools and the area switch on the home page.
(() => {
  // Browser tools: load the page script of the tool and let it draw into its box. The file never leaves the device.
  document.querySelectorAll('[data-browser-tool]').forEach(async root => {
    try { const mod = await import(root.dataset.page); root.textContent = ''; mod.mount(root); }
    catch { root.innerHTML = '<p class="tool-loading">This tool could not be loaded. Reload the page, or try another browser.</p>'; }
  });
  // The home page has one panel per area; the switch flips them in place and keeps the address in step (#browser opens the Browser panel).
  const panels = [...document.querySelectorAll('[data-area-panel]')];
  const links = [...document.querySelectorAll('.ek-area[data-area]')];
  if (panels.length < 2 || !links.length) return;
  const show = key => {
    const known = panels.some(p => p.dataset.areaPanel === key) ? key : panels[0].dataset.areaPanel;
    panels.forEach(p => { p.hidden = p.dataset.areaPanel !== known; });
    links.forEach(l => (l.dataset.area === known ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current')));
    const title = panels.find(p => !p.hidden)?.dataset.title; if (title) document.title = title;
  };
  const fromAddress = () => { const h = location.hash.slice(1), el = h && document.getElementById(h); return h === 'browser' || (el && el.closest('[data-area-panel="browser"]')) ? 'browser' : 'link'; };   // #browser, or a group inside it, opens the Browser panel
  links.forEach(l => l.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const key = l.dataset.area;
    history.pushState({ area: key }, '', key === 'browser' ? '#browser' : location.pathname + location.search);
    show(key);
  }));
  addEventListener('popstate', () => show(fromAddress()));
  const jump = () => { const h = location.hash.slice(1), el = h && h !== 'browser' && document.getElementById(h); if (el) el.scrollIntoView(); };   // the group was hidden when the browser first tried to scroll to it
  addEventListener('hashchange', () => { show(fromAddress()); jump(); });
  show(fromAddress()); jump();
})();

// A tool's own page: a sample with three actions. The sample is the playground in result-only mode inside a frame; Edit opens the
// playground with the same sample, Preview opens the result alone, Copy puts the playground link on the clipboard.
(() => {
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  for (const card of document.querySelectorAll('[data-sample-card]')) {
    const samples = JSON.parse(card.dataset.samples), play = card.dataset.play, q = s => card.querySelector(s);
    const frameBox = q('[data-frame]'), frame = frameBox.querySelector('iframe'), chips = q('[data-chips]'), note = q('[data-note]');
    const edit = q('[data-edit]'), prev = q('[data-preview]'), copy = q('[data-copy]');
    const set = i => {
      const s = samples[i], link = String(s.link).replace(/^\?/, '');
      frame.src = `${play}#${link}&mode=present&credit=off`;
      edit.href = `${play}#${link}`; prev.href = `${play}#${link}&mode=present`;
      note.textContent = s.note || '';
      const pick = chips.querySelector('select'); if (pick) pick.value = String(i);
      copy.dataset.url = new URL(`${play}#${link}`, location.href).href;
      copy.textContent = 'Copy link';
    };
    chips.innerHTML = samples.length > 1 ? `<label class="sample-pick"><span>Sample</span><select class="ek-select" aria-label="Choose a sample">${samples.map((s, i) => `<option value="${i}">${esc(s.label)}</option>`).join('')}</select></label>` : '';
    chips.querySelector('select')?.addEventListener('change', e => set(Number(e.target.value)));
    copy.addEventListener('click', () => navigator.clipboard?.writeText(copy.dataset.url).then(() => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy link'; }, 1800); }, () => { copy.textContent = 'Could not copy'; }));
    card.classList.add('is-live'); frameBox.hidden = false; q('[data-actions]').hidden = false;
    set(0);
  }
  // The frame reports how tall the result is.
  addEventListener('message', e => {
    if (e.data?.type !== 'ek-tool-size') return;
    for (const f of document.querySelectorAll('[data-sample-card] iframe')) if (f.contentWindow === e.source) f.style.height = `${Math.max(220, Math.min(560, e.data.height))}px`;
  });
})();
