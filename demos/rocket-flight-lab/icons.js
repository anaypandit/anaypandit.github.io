'use strict';
const icons = {
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m11-5v5h-5"/>',
  activity: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  camera:
    '<rect x="2" y="6" width="20" height="14" rx="3"/><path d="m7 6 2-3h6l2 3"/><circle cx="12" cy="13" r="3.5"/>',
  chart: '<path d="M3 3v17h18M6 14l4-5 4 3 6-7"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
  focus: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><circle cx="12" cy="12" r="3.5"/>',
  timeline:
    '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><path d="M6 7v10m6-12h8m-8 7h5m-5 7h8"/>',
  sliders:
    '<path d="M3 6h7m5 0h6M3 17h2m5 0h11"/><circle cx="12.5" cy="6" r="2.5"/><circle cx="7.5" cy="17" r="2.5"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="3.5"/>',
  reset: '<path d="M3 5v5h5m-5 0a8 8 0 1 1 1 7"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  external: '<path d="M6 18 18 6M7 6h11v11"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  github:
    '<path d="M9 21v-3c-3 .6-3.5-1-4.5-2.5M15 21v-3c0-.9-.3-1.5-.8-1.9 3-.4 5.8-1.6 5.8-6.2a5 5 0 0 0-1.3-3.5 4.8 4.8 0 0 0-.2-3.3s-1.3-.4-3.7 1.3a12 12 0 0 0-6.6 0C5.8 2.7 4.6 3.1 4.6 3.1a4.8 4.8 0 0 0-.3 3.3A5 5 0 0 0 3 9.9c0 4.6 2.8 5.8 5.8 6.2-.5.4-.8 1.1-.8 1.9"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  pin: '<path d="m15 3 6 6-3 1-4 4v3l-2 2-7-7 2-2h3l4-4zM4 20l5-5"/>',
  book: '<path d="M12 6c-3-2-7-3-10-2v14c3-1 7 0 10 2 3-2 7-3 10-2V4c-3-1-7 0-10 2zm0 0v14"/>',
  check: '<path d="m12 2 8 3v6c0 5-4 8-8 11-4-3-8-6-8-11V5z"/><path d="m8 12 3 3 5-6"/>',
  link: '<path d="m9 15 6-6m-5-2 2-2a4 4 0 0 1 6 6l-2 2m-2 4-2 2a4 4 0 0 1-6-6l2-2"/>',
};
function icon(name) {
  return (
    '<svg class="icon ' + name + '" viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>'
  );
}
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.outerHTML = icon(el.dataset.icon);
});
