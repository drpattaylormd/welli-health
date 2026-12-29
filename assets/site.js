/* Welli Health site script: phone menu, fade-in on scroll, coach partner links (?ref=), coach partner form (Kit). */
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

  /* Coach partner links. A page opened with ?ref=<code> keeps the code for 90 days, and every
     "Book a consult" link (the booking URL is on <body data-consult>) gets ?metadata[ref]=<code>,
     which cal.com saves with the booking so it shows the coach. */
  var REF_RE = /^[a-z0-9._-]{1,60}$/, REF_KEY = 'welli_ref', REF_DAYS = 90;
  function currentRef() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('ref'); } catch (e) {}
    q = q && q.trim().replace(/^@/, '').toLowerCase();
    if (q && REF_RE.test(q)) {
      try { localStorage.setItem(REF_KEY, JSON.stringify({ code: q, expires: Date.now() + REF_DAYS * 864e5 })); } catch (e) {}
      return q;
    }
    try {
      var saved = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
      if (saved && REF_RE.test(saved.code) && saved.expires > Date.now()) return saved.code;
      localStorage.removeItem(REF_KEY);
    } catch (e) {}
    return null;
  }
  var ref = currentRef(), consult = document.body.getAttribute('data-consult');
  if (ref && consult) {
    document.querySelectorAll('a[href^="' + consult + '"]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (h.indexOf('metadata[ref]=') > -1) return;
      a.setAttribute('href', h + (h.indexOf('?') > -1 ? '&' : '?') + 'metadata[ref]=' + ref + '&referred-by=' + ref);
    });
  }

  /* Partner link for a new coach: their Instagram handle, or YouTube if they have no Instagram, or their name if neither.
     Handles keep dots and underscores. Accepts "@handle", "handle" or a profile link. */
  function slug(t) {
    t = String(t || '').toLowerCase();
    if (t.normalize) t = t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    return t.replace(/[^a-z0-9._]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 50).replace(/[-.]+$/, '');
  }
  function socialHandle(t) {
    t = String(t || '').trim();
    if (/^@?(none|no|nope|n\/?a|null|not applicable|don'?t have one|-+|\.+)[.!]?$/i.test(t)) return '';
    var url = t.match(/(?:instagram\.com|youtube\.com)\/(?:(?:c|user)\/)?@?([^\/?#\s]+)/i);
    if (url) return /^(channel|watch|playlist|shorts|p|reel|reels|stories|explore)$/i.test(url[1]) ? '' : slug(url[1]);
    if (/^https?:|^www\.|youtu\.be\//i.test(t)) return '';
    var at = t.match(/(?:^|\s)@([a-z0-9._-]+)/i);
    return slug(at ? at[1] : t);
  }
  function partnerCode(ig, yt, name) { return socialHandle(ig) || socialHandle(yt) || slug(name) || 'coach'; }
  function copyText(text, input, btn) {
    var ok = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy'; }, 2000); };
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(ok, function () { input.select(); }); return; }
    input.select();
    try { if (document.execCommand('copy')) ok(); } catch (e) {}
  }

  /* Spam checks for the coach form. A flagged application skips Kit, and the database files it under blocked. */
  var formsReadyAt = Date.now();
  function looksRandom(t) { t = String(t || '').trim(); return /^[A-Za-z]{12,}$/.test(t) && (t.match(/[a-z][A-Z]/g) || []).length >= 3; }
  function botCheck(f) {
    var val = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value : ''; };
    if (val('fax_line')) return 'trap field filled';
    if (Date.now() - formsReadyAt < 5000) return 'sent too fast';
    var random = ['fields[first_name]', 'fields[partner_goals]', 'fields[partner_expectations]'].filter(function (n) { return looksRandom(val(n)); });
    return random.length >= 2 ? 'random letters' : null;
  }

  /* Coach partner application: posts to the Kit form in the action URL, with the new partner link. */
  document.querySelectorAll('form.partner-form:not(.bw-form)').forEach(function (f) {
    if (f.hasAttribute('data-pending')) {
      f.addEventListener('submit', function (e) { e.preventDefault(); });
      return;
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      /* Spaces alone do not count as an answer */
      f.querySelectorAll('input[required], textarea[required]').forEach(function (el) { if (!el.value.trim()) el.value = ''; });
      if (!f.reportValidity()) return;
      var flagged = botCheck(f);
      var nameEl = f.querySelector('[name="fields[first_name]"]');
      var val = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value : ''; };
      var base = partnerCode(val('fields[instagram]'), val('fields[youtube]'), nameEl && nameEl.value), code = base, link = 'https://welli.health/?ref=' + code;
      var hidden = f.querySelector('[name="fields[partner_link]"]');
      if (!hidden) { hidden = document.createElement('input'); hidden.type = 'hidden'; hidden.name = 'fields[partner_link]'; f.appendChild(hidden); }
      var btn = f.querySelector('button[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
      var done = function () {
        var box = document.createElement('div');
        box.className = 'partner-done'; box.setAttribute('role', 'status');
        box.innerHTML = '<h3>Thanks. We have your application.</h3><p>We read every application ourselves, and we will email you soon.</p>' +
          '<p class="pl-label" id="pl-label">Your partner link</p>' +
          '<div class="pl-row"><input class="pl-link" type="text" readonly aria-labelledby="pl-label"><button class="btn btn-sky btn-sm pl-copy" type="button">Copy</button></div>' +
          '<p class="pl-note">Save this link and start sharing it. We keep a copy on file too.</p>';
        var input = box.querySelector('.pl-link'), copy = box.querySelector('.pl-copy');
        input.value = link;
        input.addEventListener('focus', function () { input.select(); });
        copy.addEventListener('click', function () { copyText(link, input, copy); });
        f.parentNode.replaceChild(box, f);
      };
      /* Also save the application in Supabase (insert only), the master coach list. Best effort. */
      var sbUrl = f.getAttribute('data-sb'), sbKey = f.getAttribute('data-key');
      var fv = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el && el.value.trim() ? el.value.trim() : null; };
      /* If the handle is already taken (409), try handle-2, handle-3 and so on. */
      var saveSb = function (n) {
        if (!sbUrl) return Promise.resolve();
        return fetch(sbUrl, {
          method: 'POST', headers: { 'apikey': sbKey, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
          body: JSON.stringify({ full_name: fv('fields[first_name]'), email: fv('email_address'), phone: fv('fields[phone]'),
            business_name: fv('fields[business_name]'), client_count: fv('fields[client_count]'),
            partner_goals: fv('fields[partner_goals]'), partner_expectations: fv('fields[partner_expectations]'),
            instagram: fv('fields[instagram]'), youtube: fv('fields[youtube]'), partner_code: code, bot_check: flagged })
        }).then(function (r) {
          if (r.status !== 409 || n >= 9) return;
          code = base + '-' + (n + 1); link = 'https://welli.health/?ref=' + code;
          return saveSb(n + 1);
        }).catch(function () {});
      };
      /* Kit goes second so it gets the final link. */
      var toKit = function () {
        if (flagged) return;
        hidden.value = link;
        var kitData = new FormData(f); kitData.delete('fax_line');
        return fetch(f.action, { method: 'POST', body: kitData, mode: 'no-cors' }).catch(function () {});
      };
      saveSb(1).then(toKit).then(done, done);
    });
  });

  /* Blood work order form (/blood-work/): sends the order to Supabase (insert only). */
  document.querySelectorAll('form.bw-form').forEach(function (f) {
    var err = f.querySelector('.bw-error');
    var dob = f.querySelector('[name="date_of_birth"]');
    if (dob) dob.max = new Date().toISOString().slice(0, 10);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      err.hidden = true;
      if (!f.reportValidity()) return;
      var v = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ''; };
      var order = {
        coach_name: v('coach_name'), first_name: v('first_name'), last_name: v('last_name'),
        date_of_birth: v('date_of_birth'), email: v('email'), phone: v('phone'),
        address_line1: v('address_line1'), address_line2: v('address_line2') || null,
        city: v('city'), state: v('state'), zip: v('zip'),
        coach_ref: currentRef(), consent: f.querySelector('[name="consent"]').checked,
        consent_care: f.querySelector('[name="consent_care"]').checked
      };
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending...';
      var key = f.getAttribute('data-key');
      fetch(f.action, {
        method: 'POST',
        headers: { 'apikey': key, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
        body: JSON.stringify(order)
      }).then(function (r) {
        if (!r.ok) throw new Error('status ' + r.status);
        var box = document.createElement('div');
        box.className = 'partner-done'; box.setAttribute('role', 'status'); box.tabIndex = -1;
        box.innerHTML = '<h3>You are all set.</h3><p>We have your order. Your kit ships to the address you gave us, and we will email you if we need anything.</p>';
        f.parentNode.replaceChild(box, f);
        box.focus();
      }).catch(function () {
        btn.disabled = false; btn.textContent = 'Send my kit';
        err.textContent = 'Something went wrong and your order did not go through. Please check your details and try again.';
        err.hidden = false;
      });
    });
  });
})();
