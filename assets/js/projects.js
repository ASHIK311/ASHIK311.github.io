/**
 * Projects Category Filter Controller (projects.html)
 */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const buttons = Array.from(document.querySelectorAll('.filter-btn[data-filter]'));
    const cards = Array.from(document.querySelectorAll('#projects-grid [data-category]'));
    const status = document.getElementById('filter-status');
    if (!buttons.length || !cards.length) return;

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.dataset.filter || 'all';
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));

        let visibleCount = 0;
        cards.forEach((card) => {
          const match = filter === 'all' || card.dataset.category === filter;
          card.hidden = !match;
          if (match) visibleCount += 1;
        });

        if (status) {
          const label = btn.textContent.replace(/\s*\(\d+\)\s*/, '').trim();
          status.textContent =
            filter === 'all'
              ? `Showing all ${visibleCount} projects.`
              : `Showing ${visibleCount} project${visibleCount === 1 ? '' : 's'} in "${label}".`;
        }
      });
    });
  });
})();
