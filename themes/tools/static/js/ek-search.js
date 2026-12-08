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
  const home = local ? 'http://localhost:1318' : 'https://eknath.dev';
  const fixed = [{ id: 'landing', site: 'eknath.dev', t: 'Home', url: `${home}/`, d: 'Who Eknath is, and the way into everything else', k: 'about contact', h: '' }];
  let dialog, input, list, note, fuse, pages = null, missing = [], active = 0;

  const lists = new Map();
  const listOf = site => {
    if (!lists.has(site.id)) lists.set(site.id, fetch(`${site.base}/search.json`, { signal: AbortSignal.timeout(8000) }).then(async response => {
      if (!response.ok) throw new Error(response.status);
      return (await response.json()).map(page => ({ ...page, id: site.id, site: site.name, url: site.base + page.u }));
    }).catch(error => { lists.delete(site.id); throw error; }));
    return lists.get(site.id);
  };

  const row = page => {
    const item = document.createElement('li'), link = document.createElement('a'), from = document.createElement('em'), title = document.createElement('b'), line = document.createElement('small');
    link.href = page.url; from.textContent = page.site; title.textContent = page.t; line.textContent = page.d || '';
    link.append(from, title, line); item.append(link);
    return item;
  };

  const loadEngine = () => window.Fuse ? Promise.resolve() : new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = engine; script.onload = resolve; script.onerror = reject; document.head.append(script);
  });

  const load = async () => {
    const [results] = await Promise.all([Promise.allSettled(sites.map(listOf)), loadEngine()]);
    missing = sites.filter((_, i) => results[i].status === 'rejected').map(site => site.name);
    pages = fixed.concat(...results.map(result => result.value || []));
    fuse = new window.Fuse(pages, { includeScore: true, ignoreLocation: true, ignoreFieldNorm: true, threshold: 0.2, minMatchCharLength: 2,
      keys: [{ name: 't', weight: 8 }, { name: 'k', weight: 4 }, { name: 'd', weight: 3 }, { name: 'h', weight: 2 }] });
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
    list.append(...found.slice(0, 20).map(row));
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

  // Related reading: under an article, up to four pages from the *other* sites that share its subject. Nothing is shown
  // unless the match is solid, since a wrong link is worse than none. To connect two pages, give them a common tag.
  const plain = new Set('a an and are as at be but by can for from how in into is it its my no not of on one or our so than that the then this to up use using was what when which who why with you your all more most new old vs part guide cheatsheet quick reference tool tools posts post blog projects project cheatsheets skills trove references programming platforms ai app apps code build building make small simple first two three google link links number numbers line viewer option options open basic problem solution introduction resources how-to decision decisions journey work'.split(' '));
  const words = text => new Set(((text || '').toLowerCase().match(/[a-z0-9+#]+(?:-[a-z0-9+#]+)*/g) || [])
    .map(word => word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word)
    .filter(word => word.length > 1 && !plain.has(word) && !/^\d+$/.test(word)));
  const relatedTo = (page, all) => {
    const read = entry => {
      const title = words(entry.t), tags = words((entry.k || '').split(' ').slice(0, -1).join(' '));
      return { entry, title, tags, all: new Set([...title, ...tags]) };
    };
    const items = all.map(read), self = read(page), count = new Map();
    for (const item of items) for (const word of item.all) count.set(word, (count.get(word) || 0) + 1);
    const rare = word => Math.log(items.length / (count.get(word) || 1));
    const perSite = {};
    return items.filter(other => other.entry.id !== page.id && other.entry.id !== 'design').map(other => {
      const shared = [...self.all].filter(word => other.all.has(word) && (self.tags.has(word) || other.tags.has(word)));
      const points = shared.reduce((sum, word) => sum + rare(word) * (1 + self.title.has(word) + other.title.has(word)), 0);
      const solid = shared.some(word => rare(word) > 1.8 && self.title.has(word) && other.title.has(word))
        || shared.filter(word => rare(word) > 2 && self.tags.has(word) && other.tags.has(word)).length >= 2;
      return { entry: other.entry, points: solid ? points : 0 };
    }).filter(x => x.points >= 9).sort((a, b) => b.points - a.points)
      .filter(x => (perSite[x.entry.id] = (perSite[x.entry.id] || 0) + 1) <= 2).slice(0, 4).map(x => x.entry);
  };

  const main = document.querySelector('main');
  const mine = sites.find(site => site.id === here && here !== 'design');
  if (!main || !mine || window.top !== window || /[?#&]mode=/.test(location.href) || !('IntersectionObserver' in window)) return;
  const marker = document.createElement('div');
  const comments = main.querySelector('script[src*="giscus.app"], .giscus');
  if (comments) comments.before(marker); else main.append(marker); // above the comments, where there are any
  // Nothing is downloaded until the reader is near the end of the page.
  const watcher = new IntersectionObserver(async entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    watcher.disconnect();
    try {
      const path = decodeURI(location.pathname);
      const page = (await listOf(mine)).find(entry => decodeURI(entry.u) === path);
      if (!page) return; // a list or home page, not an article
      const all = (await Promise.allSettled(sites.map(listOf))).flatMap(result => result.value || []);
      const found = relatedTo(page, all);
      if (!found.length) return;
      const section = document.createElement('section'), heading = document.createElement('h2'), items = document.createElement('ul');
      section.className = 'ek-related'; heading.textContent = 'Related on the other sites';
      items.append(...found.map(row)); section.append(heading, items); marker.replaceWith(section);
    } catch { /* no related links; the article is unaffected */ }
  }, { rootMargin: '600px' });
  watcher.observe(marker);
})();
