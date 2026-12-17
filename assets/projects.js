// One vector illustration per project, shared by the takeover and the masthead.
(() => {
  const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
  const circle = r => `<circle r="${r}"/>`;
  const art = {
    'space-academy-atlas': circle(92) +
      repeat(4, i => `<ellipse rx="${20 + i * 22}" ry="92"/>`) +
      `<path d="M-92 0H92 M-80 -45H80 M-80 45H80"/>
       <g transform="rotate(-28)">
         <ellipse rx="136" ry="36"/>
         <circle cx="115" cy="19" r="6" fill="currentColor"/>
       </g>`,

    'rocket-flight-lab': repeat(9, i =>
      `<path d="M-123 103 Q-36 ${-188 + i * 18} 120 ${-72 + i * 22}"/>`) +
      '<path fill="currentColor" d="M18 -102L87 -109 34 -66 39 -87Z"/>',

    'vex-robotics': repeat(20, i =>
      `<path transform="rotate(${18 * i})" d="M-15 -93L-9 -111H9L15 -93"/>`) +
      circle(94) + circle(76) + circle(35) +
      repeat(8, i => `<circle cy="-56" r="12" transform="rotate(${45 * i})"/>`),

    'model-aviation': `<g transform="rotate(31)">
      <path d="M0 -118 Q10 -112 10 -44L114 19V33L10 10 6 77 39 99V107L0 100
               -39 107V99L-6 77 -10 10 -114 33V19L-10 -44Q-10 -112 0 -118Z"/>
      <path stroke-dasharray="4 4" d="M0 -130V125 M-128 0H128"/>${circle(96)}
    </g>`,

    mindbloom: repeat(16, i =>
      `<ellipse cy="-54" rx="27" ry="57" transform="rotate(${22.5 * i})"/>`) +
      '<circle r="11" fill="currentColor"/>',

    'focus-coach': repeat(12, i =>
      `<circle r="${30 + i * 7}" opacity="${1 - i * .06}"/>`) +
      '<circle r="12" fill="currentColor"/>',

    'financial-literacy': repeat(3, i =>
      `<g transform="translate(${i * 75 - 75} ${70 - i * 40})">
        ${repeat(3 + i * 3, j => `<ellipse cy="${-j * 10}" rx="34" ry="13"/>`)}
      </g>`) + '<path d="M-110 8L-32 -68 -8 -50 55 -113M24 -113H55V-82"/>',

    'roblox-projects': repeat(10, i =>
      `<rect x="-86" y="-86" width="172" height="172" transform="rotate(${i * 9}) scale(${1 - i * .08})"/>`)
  };

  function mark(id) {
    return `<svg class="project-mark" aria-hidden="true" viewBox="-145 -145 290 290"
      fill="none" stroke="currentColor" stroke-width="1.5">${art[id]}</svg>`;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'portfolio:takeover';
  const hero = document.querySelector('.case-top');
  const id = document.body.dataset.theme;

  // Carry the mark's screen position across the document change. Direct visits
  // and browsers that block session storage just show the regular masthead.
  function dockMark(svg) {
    let from;
    try {
      from = JSON.parse(sessionStorage.getItem(storageKey));
      sessionStorage.removeItem(storageKey);
    } catch { return; }
    if (from?.id !== id || Date.now() - from.time > 8000 || reduced.matches || !svg.animate) return;
    const rect = svg.getBoundingClientRect();
    const dx = from.x - rect.x - rect.width / 2;
    const dy = from.y - rect.y - rect.height / 2;
    document.body.classList.add('arriving');
    svg.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${from.width / rect.width})` },
      { transform: 'none' }
    ], { duration: 520, easing: 'cubic-bezier(.2,.76,.18,1)' });
    // Let the delayed text finish, then restore the regular non-animated layout.
    setTimeout(() => document.body.classList.remove('arriving'), 650);
  }

  if (hero && Object.hasOwn(art, id)) {
    hero.insertAdjacentHTML('beforeend', mark(id));
    dockMark(hero.querySelector('.project-mark'));
  }

  let cover;
  let prefetch;
  let resetTimer;
  function clearCover() {
    clearTimeout(resetTimer);
    cover?.remove();
    prefetch?.remove();
    cover = prefetch = null;
  }
  window.addEventListener('pagehide', clearCover);

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="/projects/"]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || link.target || link.hasAttribute('download') ||
        reduced.matches || !Element.prototype.animate || !CSS.supports('clip-path', 'circle(1px)')) return;
    const key = link.pathname.split('/')[2];
    if (!Object.hasOwn(art, key)) return;
    event.preventDefault();
    if (cover) return;

    // Fetch the same-origin page while the circle expands from the tap or focused link.
    prefetch = document.createElement('link');
    prefetch.rel = 'prefetch';
    prefetch.href = link.href;
    document.head.append(prefetch);
    const rect = link.getBoundingClientRect();
    const x = event.detail ? event.clientX : rect.left + rect.width / 2;
    const y = event.detail ? event.clientY : rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    cover = document.createElement('div');
    cover.className = 'project-cover';
    cover.dataset.theme = key;
    cover.setAttribute('aria-hidden', 'true');
    cover.innerHTML = mark(key);
    document.body.append(cover);
    const reveal = cover.animate(
      [0, radius + 2].map(r => ({ clipPath: `circle(${r}px at ${x}px ${y}px)` })),
      { duration: 560, easing: 'cubic-bezier(.45,0,.18,1)' }
    );
    reveal.finished.then(() => {
      if (!cover) return;
      const { left, top, width } = cover.firstElementChild.getBoundingClientRect();
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({
          id: key, time: Date.now(), x: left + width / 2, y: top + width / 2, width
        }));
      } catch { /* Storage is optional. */ }
      location.assign(link.href);
      // Restore the current page if navigation is stopped before it completes.
      resetTimer = setTimeout(clearCover, 8000);
    }, clearCover);
  });
})();
