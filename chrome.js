// Shared site chrome: the single source of truth for the header (brand + nav) and
// footer on every page (Home swaps the header for floating nav bubbles). Each page loads this with `defer` and keeps only a
// <noscript> copy of the links as a no-JS fallback. To add a page, add it to
// NAV_LINKS here and to the <noscript> nav in each page.
(function () {
  var NAV_LINKS = [
    { page: 'index', href: 'index.html', label: 'Home' },
    { page: 'about', href: 'about.html', label: 'About' },
    { page: 'career', href: 'career.html', label: 'Career' },
    { page: 'contact', href: 'contact.html', label: 'Contact' },
  ];

  // "/", "/index.html", "/career", "/career.html" and "/career/" all map to a
  // page key, so the current page is marked under the local server and under
  // Vercel's clean URLs alike.
  function currentPage() {
    var segments = window.location.pathname.split('/').filter(Boolean);
    var last = segments.length ? segments[segments.length - 1] : '';
    return last.replace(/\.html$/, '') || 'index';
  }

  var current = currentPage();

  // Home has no header: the other pages float as bubbles (see style.css).
  // Every other page gets the fixed header with brand and all the links.
  if (current === 'index') {
    var bubbles = NAV_LINKS.filter(function (link) {
      return link.page !== current;
    })
      .map(function (link, i) {
        return (
          '<a class="bubble bubble-' + (i + 1) + '" href="' + link.href + '">' + link.label + '</a>'
        );
      })
      .join('');
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<nav class="bubbles" aria-label="Site">' + bubbles + '</nav>'
    );
  } else {
    var links = NAV_LINKS.map(function (link) {
      var mark = link.page === current ? ' aria-current="page"' : '';
      return '<li><a href="' + link.href + '"' + mark + '>' + link.label + '</a></li>';
    }).join('');

    document.body.classList.add('has-chrome');
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<header><a class="brand" href="index.html">Chaz<span aria-hidden="true">.</span></a>' +
        '<nav aria-label="Site"><ul>' + links + '</ul></nav></header>'
    );
  }
  // theme.js (blocking, in <head>) has already set the saved theme on <html>, so the
  // switch starts in the right position and the knob doesn't slide on load.
  var dark = document.documentElement.dataset.theme === 'dark';
  document.body.insertAdjacentHTML(
    'beforeend',
    '<footer data-testid="site-footer"><p>Placeholder footer.</p>' +
      '<button type="button" role="switch" aria-checked="' + dark + '" class="theme-toggle" data-testid="theme-toggle">' +
      '<span class="theme-track" aria-hidden="true"><span class="theme-knob"></span></span>Dark mode</button></footer>'
  );

  // The header is fixed. It tucks away while scrolling down and returns on
  // scroll up or keyboard focus. Skipped with prefers-reduced-motion: reduce
  // (it just stays put).
  var header = document.body.firstElementChild;
  if (current === 'index') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var lastY = window.scrollY;
  window.addEventListener(
    'scroll',
    function () {
      var y = window.scrollY;
      var down = y > lastY;
      if (Math.abs(y - lastY) < 4) return;
      header.classList.toggle('is-hidden', down && y > header.offsetHeight);
      lastY = y;
    },
    { passive: true }
  );
  header.addEventListener('focusin', function () {
    header.classList.remove('is-hidden');
  });
})();
