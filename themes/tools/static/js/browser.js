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
  const fromAddress = () => (location.hash === '#browser' ? 'browser' : 'link');
  links.forEach(l => l.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const key = l.dataset.area;
    history.pushState({ area: key }, '', key === 'browser' ? '#browser' : location.pathname + location.search);
    show(key);
  }));
  addEventListener('popstate', () => show(fromAddress()));
  addEventListener('hashchange', () => show(fromAddress()));
  show(fromAddress());
})();
