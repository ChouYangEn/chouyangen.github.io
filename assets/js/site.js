(() => {
  'use strict';
  import(new URL('../../core/style-switcher.js', document.currentScript.src)); // 暫時：挑設計用的側邊清單
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  const grid = document.getElementById('gallery-grid');
  const filters = document.getElementById('gallery-filters');
  if (!grid || !filters) return;

  let projects = [];
  let activeFilter = 'all';
  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

  function render() {
    const visible = projects.filter(p => activeFilter === 'all' || p.category === activeFilter);
    if (!visible.length) {
      grid.innerHTML = '<p class="gallery-empty">Nothing here yet. Check back soon.</p>';
      return;
    }
    grid.innerHTML = visible.map(p => {
      const external = /^https?:\/\//i.test(p.url || '');
      const target = external ? ' target="_blank" rel="noopener noreferrer"' : '';
      const kind = p.kind === 'claude' ? 'CLAUDE ARTIFACT' : p.kind === 'github' ? 'GITHUB PROJECT' : p.kind === 'artifact' ? 'LOCAL ARTIFACT' : 'PROJECT';
      return `<a class="gallery-card" href="${safe(p.url)}"${target} data-category="${safe(p.category)}">
        <div class="gallery-art ${safe(p.visual || 'pastel-blue')}"><span>${safe(p.symbol || '✦')}</span><small>${kind}</small></div>
        <div class="gallery-info"><div><h3>${safe(p.title)}</h3><p>${safe(p.subtitle || p.description || '')}</p></div><span class="card-arrow">↗</span></div>
      </a>`;
    }).join('');
  }

  filters.addEventListener('click', event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    activeFilter = button.dataset.filter;
    filters.querySelectorAll('button[data-filter]').forEach(item => {
      const selected = item === button;
      item.classList.toggle('is-active', selected);
      item.setAttribute('aria-pressed', String(selected));
    });
    render();
  });

  fetch('data/projects.json')
    .then(response => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json(); })
    .then(config => {
      projects = (Array.isArray(config.projects) ? config.projects : [])
        .filter(p => p && p.title && p.url && p.category)
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      render();
    })
    .catch(error => {
      console.error('Unable to load data/projects.json', error);
      grid.innerHTML = '<p class="gallery-empty">Gallery 設定讀取失敗。請確認網站是透過 GitHub Pages 或本機 HTTP server 開啟，而不是直接用 file:// 開啟。</p>';
    });
})();
