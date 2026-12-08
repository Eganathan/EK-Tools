/* Shared by every eknath.dev site. */
// Site search: one button in every header, one panel, the same results on every site. Each site publishes /search.json;
// the lists are fetched the first time the panel opens. "/" or Ctrl/Cmd+K opens it from anywhere.
// Matching is Fuse.js, the engine PaperMod searches with (copied to ek-fuse.js), so a small typo still finds the page.
(() => {
  const engine = new URL('ek-fuse.js', document.currentScript.src).href;
  const opener = document.querySelector('.ek-search-open');
  if (!opener) return;
  const here = document.querySelector('.ek-site-header')?.dataset.site || '';
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const sites = [['blog', 'Blog', 'https://md.eknath.dev', 1314], ['projects', 'Projects', 'https://projects.eknath.dev', 1315], ['quickref', 'QuickRef', 'https://qref.eknath.dev', 1313], ['tools', 'Tools', 'https://tools.eknath.dev', 1319], ['design', 'Design', 'https://design.eknath.dev', 1320]]
    .map(([id, name, live, port]) => ({ id, name, base: id === here ? location.origin : local ? `http://localhost:${port}` : live }));
  const main = local ? 'http://localhost:1318' : 'https://eknath.dev';
  const fixed = [{ id: 'landing', site: 'eknath.dev', t: 'Home', url: `${main}/`, d: 'Who Eknath is, and the way into everything else', k: 'about contact', x: '' }];
  let dialog, input, list, note, fuse, pages = null, missing = [], active = 0;

  const loadEngine = () => window.Fuse ? Promise.resolve() : new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = engine; script.onload = resolve; script.onerror = reject; document.head.append(script);
  });

  const load = async () => {
    const [results] = await Promise.all([Promise.allSettled(sites.map(async site => {
      const response = await fetch(`${site.base}/search.json`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(response.status);
      return (await response.json()).map(page => ({ ...page, id: site.id, site: site.name, url: site.base + page.u }));
    })), loadEngine()]);
    missing = sites.filter((_, i) => results[i].status === 'rejected').map(site => site.name);
    pages = fixed.concat(...results.map(result => result.value || []));
    fuse = new window.Fuse(pages, { includeScore: true, ignoreLocation: true, ignoreFieldNorm: true, threshold: 0.2, minMatchCharLength: 2,
      keys: [{ name: 't', weight: 8 }, { name: 'k', weight: 4 }, { name: 'd', weight: 3 }, { name: 'x', weight: 1 }] });
  };

  // Every word has to match somewhere. Pages with a word in the title come first, then Fuse's own ranking.
  const search = terms => {
    let kept = null;
    for (const term of terms) {
      const hits = new Map(fuse.search(term).map(hit => [hit.item, hit.score]));
      kept = new Map([...(kept || hits)].filter(([page]) => hits.has(page)).map(([page, sum]) => [page, kept ? sum + hits.get(page) : sum]));
    }
    const inTitle = page => terms.filter(term => page.t.toLowerCase().includes(term)).length;
    return [...kept].sort(([a, x], [b, y]) => inTitle(b) - inTitle(a) || x - y || (b.id === here) - (a.id === here)).map(([page]) => page);
  };

  const mark = index => {
    const links = [...list.querySelectorAll('a')];
    if (!links.length) return;
    active = (index + links.length) % links.length;
    links.forEach((link, i) => link.setAttribute('aria-current', String(i === active)));
    links[active].scrollIntoView({ block: 'nearest' });
  };

  const show = () => {
    const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const trouble = missing.length ? ` Could not search: ${missing.join(', ')}.` : '';
    list.textContent = '';
    if (!pages) { note.textContent = 'Loading…'; return; }
    if (!terms.length) { note.textContent = `Type to search all the sites.${trouble}`; return; }
    const found = search(terms);
    note.textContent = `${found.length ? `${found.length} found${found.length > 20 ? ', first 20 shown' : ''}.` : 'Nothing found.'}${trouble}`;
    for (const page of found.slice(0, 20)) {
      const item = document.createElement('li'), link = document.createElement('a'), from = document.createElement('em'), title = document.createElement('b'), line = document.createElement('small');
      link.href = page.url; from.textContent = page.site; title.textContent = page.t; line.textContent = page.d || '';
      link.append(from, title, line); item.append(link); list.append(item);
    }
    mark(0);
  };

  const build = () => {
    dialog = document.createElement('dialog');
    dialog.className = 'ek-search';
    dialog.setAttribute('aria-label', 'Search all sites');
    dialog.innerHTML = '<div class="ek-search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" aria-label="Search all sites" placeholder="Search all sites…" autocomplete="off" enterkeyhint="go"><button type="button" aria-label="Close search"><kbd>Esc</kbd></button></div><p class="ek-search-note" role="status"></p><ul></ul>';
    input = dialog.querySelector('input'); list = dialog.querySelector('ul'); note = dialog.querySelector('p');
    input.addEventListener('input', show);
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); mark(active + (event.key === 'ArrowDown' ? 1 : -1)); }
      else if (event.key === 'Enter') list.querySelectorAll('a')[active]?.click();
      else if (event.key === 'Escape') { event.preventDefault(); dialog.close(); }
    });
    dialog.querySelector('button').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog || event.target.closest('a')) dialog.close(); });
    document.body.append(dialog);
  };

  const open = async () => {
    if (!dialog) build();
    if (dialog.open) return;
    dialog.showModal(); input.select(); show();
    if (!pages || missing.length) {
      try { await load(); show(); } catch { note.textContent = 'Search could not load. Close and try again.'; }
    }
  };

  opener.addEventListener('click', open);
  document.addEventListener('keydown', event => {
    const typing = event.target.closest?.('input, textarea, select, [contenteditable]');
    const slash = event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey;
    const command = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
    if (slash || command) { event.preventDefault(); open(); }
  });
})();
