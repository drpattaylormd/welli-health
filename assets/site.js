/* Welli Health site script: phone menu, fade-in on scroll, coach partner form (Kit). */
(function () {
  /* Phone menu */
  var t = document.querySelector('.nav-toggle'), links = document.getElementById('nav-links');
  if (t && links) {
    t.addEventListener('click', function () {
      var open = t.getAttribute('aria-expanded') !== 'true';
      t.setAttribute('aria-expanded', String(open)); document.body.classList.toggle('nav-open', open);
    });
    links.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { t.setAttribute('aria-expanded', 'false'); document.body.classList.remove('nav-open'); }); });
  }

  /* Slow fade-in on scroll. Skipped when the visitor prefers reduced motion. */
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) {
    var els = document.querySelectorAll('main > section:not(:first-child) .wrap > *, .reveal');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    var fold = window.innerHeight;
    els.forEach(function (el) { if (el.getBoundingClientRect().top < fold) return; el.classList.add('fade'); io.observe(el); });
  }

  /* Coach partner application: posts to the Kit form in the action URL. */
  document.querySelectorAll('form.partner-form').forEach(function (f) {
    if (f.hasAttribute('data-pending')) {
      f.addEventListener('submit', function (e) { e.preventDefault(); });
      return;
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!f.reportValidity()) return;
      var btn = f.querySelector('button[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
      var done = function () {
        f.outerHTML = '<div class="partner-done" role="status"><h3>Thank you. Your application is in.</h3><p>We review every application and will reach out by email soon.</p></div>';
      };
      fetch(f.action, { method: 'POST', body: new FormData(f), mode: 'no-cors' }).then(done, done);
    });
  });
})();
