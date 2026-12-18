/* Waitlist forms post to the Kit form "Welli Health waitlist" (data-kit-form) through Kit's public form endpoint. */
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
      fetch('https://app.kit.com/forms/' + id + '/subscriptions', { method: 'POST', body: body, mode: 'no-cors' }).then(done, done);
    });
  });
})();
