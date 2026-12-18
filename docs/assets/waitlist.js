/* Waitlist forms. Until a Kit form id is set (data-kit-form on the <form>), the form only
   thanks the visitor. With an id it posts to Kit's public form endpoint (no API key needed). */
(function () {
  document.querySelectorAll('form.waitlist').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = f.querySelector('input[type=email]').value.trim();
      if (!email) return;
      var id = f.getAttribute('data-kit-form');
      var done = function () { f.outerHTML = '<p class="waitlist-done">Thanks. You are on the list, and we will be in touch.</p>'; };
      if (!id) return done();
      var body = new FormData(); body.append('email_address', email);
      var tag = f.getAttribute('data-kit-tag'); if (tag) body.append('tags[]', tag);
      fetch('https://app.kit.com/forms/' + id + '/subscriptions', { method: 'POST', body: body, mode: 'no-cors' }).then(done, done);
    });
  });
})();
