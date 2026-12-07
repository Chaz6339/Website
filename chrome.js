// Shared site chrome: the single source of truth for the header, nav and
// footer on every page. Each page loads this with `defer` and keeps only a
// <noscript> copy of the links as a no-JS fallback. To add a page, add it to
// NAV_LINKS here and to the <noscript> nav in each page.
(function () {
  var NAV_LINKS = [
    { page: 'index', href: 'index.html', label: 'Home' },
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
  var links = NAV_LINKS.map(function (link) {
    var mark = link.page === current ? ' aria-current="page"' : '';
    return '<li><a href="' + link.href + '"' + mark + '>' + link.label + '</a></li>';
  }).join('');

  document.body.insertAdjacentHTML(
    'afterbegin',
    '<header><nav aria-label="Site"><ul>' + links + '</ul></nav></header>'
  );
  document.body.insertAdjacentHTML(
    'beforeend',
    '<footer data-testid="site-footer"><p>Placeholder footer.</p></footer>'
  );
})();
