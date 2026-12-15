/* صفحة المريض: قائمة تمارين اليوم */
(function () {
  'use strict';

  var token = (location.pathname.match(/\/p\/([A-Za-z0-9_-]+)/) || [])[1] || '';
  var CACHE_KEY = 'hx_plan_' + token;
  var QUEUE_KEY = 'hx_queue_' + token;

  var el = {
    loading: document.getElementById('loading'),
    error: document.getElementById('error'),
    errorTitle: document.getElementById('errorTitle'),
    errorText: document.getElementById('errorText'),
    app: document.getElementById('app'),
    name: document.getElementById('pName'),
    date: document.getElementById('pDate'),
    done: document.getElementById('doneCount'),
    total: document.getElementById('totalCount'),
    bar: document.getElementById('barFill'),
    week: document.getElementById('week'),
    streak: document.getElementById('streak'),
    note: document.getElementById('note'),
    allDone: document.getElementById('allDone'),
    list: document.getElementById('list'),
    saved: document.getElementById('saved'),
    offline: document.getElementById('offline'),
  };

  // أرقام لاتينية: أوضح على الموبايل ومتاحة في كل الخطوط
  function ar(value) { return String(value == null ? '' : value); }

  function fmtDate(iso) {
    try {
      var d = iso ? new Date(iso + 'T12:00:00') : new Date();
      return new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo',
        numberingSystem: 'latn',
      }).format(d);
    } catch (e) { return ''; }
  }

  var state = null;

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function metaChips(item) {
    var out = [];
    if (item.sets) out.push('<span class="chip">' + ar(item.sets) + ' مجموعات</span>');
    if (item.reps) out.push('<span class="chip">' + ar(item.reps) + ' تكرار</span>');
    if (item.hold) out.push('<span class="chip">ثبات ' + ar(item.hold) + ' ثانية</span>');
    return out.join('');
  }

  function render() {
    if (!state) return;
    var items = state.items || [];
    var done = items.filter(function (i) { return i.done; }).length;
    var total = items.length;

    el.name.textContent = state.patientName || '';
    el.date.textContent = fmtDate(state.today);
    el.done.textContent = ar(done);
    el.total.textContent = ar(total);
    el.bar.style.width = total ? Math.round((done / total) * 100) + '%' : '0%';
    el.streak.textContent = state.streak > 1 ? ar(state.streak) + ' أيام متتالية 🔥' : '';

    el.week.innerHTML = (state.week || []).map(function (d, idx) {
      var cls = d.total && d.done === d.total ? 'done' : (d.done > 0 ? 'partial' : '');
      var isToday = idx === (state.week.length - 1);
      return '<div class="week-day' + (isToday ? ' today' : '') + '">' +
        '<div class="week-dot ' + cls + '"></div>' +
        '<span>' + ar(Number(d.date.slice(8, 10))) + '</span></div>';
    }).join('');

    if (state.note) {
      el.note.textContent = state.note;
      el.note.classList.remove('hidden');
    } else {
      el.note.classList.add('hidden');
    }

    el.allDone.classList.toggle('hidden', !(total > 0 && done === total));

    el.list.innerHTML = items.map(function (item) {
      var img = item.imageUrl
        ? '<img src="' + escapeHtml(item.imageUrl) + '" alt="' + escapeHtml(item.name) + '" loading="lazy">'
        : '<div class="ph">مفيش صورة للتمرين ده</div>';
      var notes = item.notes
        ? '<button class="ex-toggle" aria-expanded="false" data-notes="1">طريقة التمرين' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>' +
          '</button>' +
          '<div class="ex-notes hidden">' + escapeHtml(item.notes) + '</div>'
        : '';
      return '<div class="card ex' + (item.done ? ' done' : '') + '" data-id="' + escapeHtml(item.exerciseId) + '">' +
        '<div class="ex-img">' + img + '</div>' +
        '<div class="ex-body">' +
          '<div class="ex-top">' +
            '<div style="flex:1;min-width:0">' +
              '<h3 class="ex-title">' + escapeHtml(item.name) + '</h3>' +
              '<div class="ex-meta">' + metaChips(item) + '</div>' +
            '</div>' +
            '<button class="tick" role="checkbox" aria-checked="' + (item.done ? 'true' : 'false') + '" aria-label="' + escapeHtml(item.name) + '">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>' +
            '</button>' +
          '</div>' +
          notes +
        '</div>' +
      '</div>';
    }).join('');
  }

  function say(text, kind) {
    el.saved.textContent = text || '';
    el.saved.className = 'saved' + (kind ? ' ' + kind : '');
    if (text) {
      clearTimeout(say._t);
      say._t = setTimeout(function () { el.saved.textContent = ''; el.saved.className = 'saved'; }, 2600);
    }
  }

  function cache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function queue() {
    try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveQueue(q) {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
  }

  function applyTick(exerciseId, done) {
    (state.items || []).forEach(function (i) { if (i.exerciseId === exerciseId) i.done = done; });
    var today = (state.week || [])[state.week.length - 1];
    if (today) {
      today.done = state.items.filter(function (i) { return i.done; }).length;
      today.total = state.items.length;
    }
    render();
    cache();
  }

  function pushTick(exerciseId, done) {
    return fetch('/api/tick', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token, exerciseId: exerciseId, done: done }),
    }).then(function (r) {
      if (!r.ok) throw new Error('save failed');
      return r.json();
    });
  }

  function flushQueue() {
    var q = queue();
    if (!q.length) return;
    saveQueue([]);
    q.forEach(function (item) {
      pushTick(item.exerciseId, item.done).then(function () {
        say('تم حفظ متابعتك', 'ok');
      }).catch(function () {
        var back = queue();
        back.push(item);
        saveQueue(back);
      });
    });
  }

  el.list.addEventListener('click', function (ev) {
    var toggle = ev.target.closest('.ex-toggle');
    if (toggle) {
      var notes = toggle.nextElementSibling;
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', open ? 'false' : 'true');
      notes.classList.toggle('hidden', open);
      return;
    }

    var tick = ev.target.closest('.tick');
    if (!tick) return;
    var card = tick.closest('.ex');
    var id = card.getAttribute('data-id');
    var item = (state.items || []).filter(function (i) { return i.exerciseId === id; })[0];
    if (!item) return;
    var next = !item.done;

    applyTick(id, next);
    if (navigator.vibrate) navigator.vibrate(next ? 12 : 6);

    pushTick(id, next).then(function () {
      say('تم الحفظ ✓', 'ok');
    }).catch(function () {
      if (!navigator.onLine) {
        var q = queue();
        q.push({ exerciseId: id, done: next });
        saveQueue(q);
        say('هنحفظها أول ما النت يرجع', 'err');
      } else {
        applyTick(id, !next);
        say('مش عارف أحفظ دلوقتي، جرّب تاني', 'err');
      }
    });
  });

  function showError(code, message) {
    el.loading.classList.add('hidden');
    el.app.classList.add('hidden');
    el.error.classList.remove('hidden');
    if (code === 'inactive') {
      el.errorTitle.textContent = 'البرنامج متوقف';
      el.errorText.textContent = 'البرنامج ده متوقف حالياً. كلّم المعالج.';
    } else {
      el.errorTitle.textContent = 'الرابط مش صحيح';
      el.errorText.textContent = message || 'اتأكد من الرابط اللي بعته لك المعالج.';
    }
  }

  function start(data) {
    state = data;
    cache();
    el.loading.classList.add('hidden');
    el.error.classList.add('hidden');
    el.app.classList.remove('hidden');
    render();
    flushQueue();
  }

  function load() {
    if (!token) return showError('not_found');
    fetch('/api/plan?t=' + encodeURIComponent(token), { cache: 'no-store' })
      .then(function (r) {
        return r.json().then(function (body) { return { status: r.status, body: body }; });
      })
      .then(function (res) {
        if (res.status === 200 && res.body.ok) {
          el.offline.classList.add('hidden');
          start(res.body);
          return;
        }
        if (res.status >= 500) throw new Error('server');
        showError(res.body.code, res.body.message);
      })
      .catch(function () {
        var cached = null;
        try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) {}
        if (cached && cached.items) {
          el.offline.classList.remove('hidden');
          start(cached);
        } else {
          showError('server', 'مش قادر أوصل للسيرفر. جرّب تاني بعد شوية.');
        }
      });
  }

  window.addEventListener('online', function () {
    el.offline.classList.add('hidden');
    flushQueue();
  });
  window.addEventListener('offline', function () { el.offline.classList.remove('hidden'); });

  load();
})();
