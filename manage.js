/* لوحة المعالج: مكتبة التمارين + برامج المرضى */
(function () {
  'use strict';

  var CODE_KEY = 'hx_code';
  var code = '';
  try { code = localStorage.getItem(CODE_KEY) || ''; } catch (e) {}

  var state = { exercises: [], plans: [], tab: 'lib' };
  function ar(v) { return String(v == null ? '' : v); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var loginView = document.getElementById('login');
  var consoleView = document.getElementById('console');
  var loginHint = document.getElementById('loginHint');

  // ---------- api ----------
  function api(path, options) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    if (code) headers['x-admin-code'] = code;
    if (options.body) headers['Content-Type'] = 'application/json';
    return fetch(path, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (r.status === 401) {
          signOut();
          throw new Error('unauthorized');
        }
        if (!r.ok || body.ok === false) throw new Error(body.message || 'request_failed');
        return body;
      });
    });
  }

  // ---------- toast ----------
  var toastEl = document.getElementById('toast');
  function toast(text) {
    toastEl.querySelector('span').textContent = text;
    toastEl.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.add('hidden'); }, 2200);
  }

  // ---------- auth ----------
  function signOut() {
    code = '';
    try { localStorage.removeItem(CODE_KEY); } catch (e) {}
    consoleView.style.display = 'none';
    loginView.style.display = '';
  }

  function enterConsole() {
    loginView.style.display = 'none';
    consoleView.style.display = '';
    loadAll();
  }

  document.getElementById('loginBtn').addEventListener('click', function () {
    var value = document.getElementById('code').value.trim();
    if (!value) { loginHint.textContent = 'اكتب رمز الدخول'; return; }
    loginHint.textContent = 'بنحقق…';
    fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: value }),
    }).then(function (r) { return r.json().then(function (b) { return { s: r.status, b: b }; }); })
      .then(function (res) {
        if (res.s === 200 && res.b.ok) {
          code = value;
          try { localStorage.setItem(CODE_KEY, value); } catch (e) {}
          loginHint.textContent = '';
          document.getElementById('code').value = '';
          enterConsole();
        } else {
          loginHint.textContent = res.b.message || 'رمز الدخول غير صحيح';
        }
      })
      .catch(function () { loginHint.textContent = 'مش قادر أوصل للسيرفر، جرّب تاني'; });
  });
  document.getElementById('code').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') document.getElementById('loginBtn').click();
  });
  document.getElementById('logout').addEventListener('click', signOut);

  // ---------- tabs ----------
  var tabLib = document.getElementById('tabLib');
  var tabPlans = document.getElementById('tabPlans');
  var panelLib = document.getElementById('panelLib');
  var panelPlans = document.getElementById('panelPlans');

  function setTab(name) {
    state.tab = name;
    tabLib.setAttribute('aria-selected', name === 'lib' ? 'true' : 'false');
    tabPlans.setAttribute('aria-selected', name === 'plans' ? 'true' : 'false');
    panelLib.classList.toggle('hidden', name !== 'lib');
    panelPlans.classList.toggle('hidden', name !== 'plans');
  }
  tabLib.addEventListener('click', function () { setTab('lib'); });
  tabPlans.addEventListener('click', function () { setTab('plans'); });

  // ---------- data ----------
  function loadAll() {
    api('/api/library').then(function (res) {
      state.exercises = res.exercises || [];
      renderLibrary();
      if (state.plans.length) renderPlans();
    }).catch(function (err) { if (err.message !== 'unauthorized') toast(err.message); });

    api('/api/plans').then(function (res) {
      state.plans = res.plans || [];
      renderPlans();
    }).catch(function (err) { if (err.message !== 'unauthorized') toast(err.message); });
  }

  // ---------- library ----------
  var libList = document.getElementById('libList');
  var libCount = document.getElementById('libCount');

  function metaLine(ex) {
    var bits = [];
    if (ex.sets) bits.push(ar(ex.sets) + ' مجموعات');
    if (ex.reps) bits.push(ar(ex.reps) + ' تكرار');
    if (ex.hold) bits.push('ثبات ' + ar(ex.hold) + ' ث');
    if (!bits.length) bits.push('بدون تفاصيل');
    return bits.join(' · ');
  }

  function renderLibrary() {
    libCount.textContent = state.exercises.length
      ? (state.exercises.length === 1 ? 'تمرين واحد في المكتبة' : ar(state.exercises.length) + ' تمارين في المكتبة')
      : '';
    if (!state.exercises.length) {
      libList.innerHTML = '<div class="card empty"><b>المكتبة فاضية</b>ابدأ بإضافة أول تمرين، وصوّر الحركة بالموبايل واكتب شرحها.</div>';
      return;
    }
    libList.innerHTML = state.exercises.map(function (ex) {
      var thumb = ex.hasImage
        ? '<img src="' + esc(ex.imageUrl) + '" alt="" loading="lazy">'
        : 'بدون صورة';
      return '<div class="item" data-id="' + esc(ex.id) + '">' +
        '<div class="item-thumb">' + thumb + '</div>' +
        '<div class="item-main">' +
          '<div class="item-title">' + esc(ex.name) + '</div>' +
          '<div class="item-meta">' + esc(metaLine(ex)) + '</div>' +
        '</div>' +
        '<div class="item-actions">' +
          '<button class="icon-btn" data-act="edit" aria-label="تعديل">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>' +
          '</button>' +
          '<button class="icon-btn danger" data-act="del" aria-label="حذف">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  libList.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    var id = btn.closest('.item').getAttribute('data-id');
    var ex = state.exercises.filter(function (e) { return e.id === id; })[0];
    if (!ex) return;
    if (btn.getAttribute('data-act') === 'edit') openExerciseSheet(ex);
    else {
      if (!confirm('تحذف التمرين «' + ex.name + '» من المكتبة؟ البرامج اللي فيها التمرين ده هتشيله.')) return;
      api('/api/library', { method: 'POST', body: { action: 'delete', id: id } })
        .then(function () { toast('تم حذف التمرين'); loadAll(); })
        .catch(function (err) { toast(err.message); });
    }
  });

  // ---------- sheet helper ----------
  function openSheet(html) {
    var back = document.createElement('div');
    back.className = 'sheet-backdrop';
    back.innerHTML = '<div class="sheet"><div class="sheet-grip"></div>' + html + '</div>';
    back.addEventListener('click', function (ev) { if (ev.target === back) back.remove(); });
    document.body.appendChild(back);
    document.body.style.overflow = 'hidden';
    var sheet = back.querySelector('.sheet');
    sheet._close = function () { back.remove(); document.body.style.overflow = ''; };
    return sheet;
  }

  function closeSheet(sheet) { if (sheet && sheet._close) sheet._close(); }

  // ---------- image ----------
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var maxDim = 1100;
          var scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          var w = Math.max(1, Math.round(img.width * scale));
          var h = Math.max(1, Math.round(img.height * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var q = 0.75;
          var data = canvas.toDataURL('image/jpeg', q);
          while (data.length > 700000 && q > 0.32) {
            q -= 0.08;
            data = canvas.toDataURL('image/jpeg', q);
          }
          URL.revokeObjectURL(url);
          resolve({ mime: 'image/jpeg', data: data.split(',')[1], preview: data });
        } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }

  // ---------- exercise sheet ----------
  function openExerciseSheet(ex) {
    var isNew = !ex;
    ex = ex || { id: '', name: '', sets: '', reps: '', hold: '', notes: '', imageUrl: null, hasImage: false };
    var picked = null;

    var sheet = openSheet(
      '<h2>' + (isNew ? 'تمرين جديد' : 'تعديل تمرين') + '</h2>' +
      '<div class="field"><label class="label" for="exName">اسم التمرين</label>' +
        '<input class="input" id="exName" value="' + esc(ex.name) + '" placeholder="مثال: رفع الذراعين للأمام"></div>' +
      '<div class="row-3">' +
        '<div class="field"><label class="label" for="exSets">مجموعات</label><input class="input" id="exSets" inputmode="numeric" value="' + esc(ex.sets) + '" placeholder="3"></div>' +
        '<div class="field"><label class="label" for="exReps">تكرار</label><input class="input" id="exReps" inputmode="numeric" value="' + esc(ex.reps) + '" placeholder="10"></div>' +
        '<div class="field"><label class="label" for="exHold">ثبات (ث)</label><input class="input" id="exHold" inputmode="numeric" value="' + esc(ex.hold) + '" placeholder="—"></div>' +
      '</div>' +
      '<div class="field"><label class="label" for="exNotes">شرح التمرين للمريض</label>' +
        '<textarea class="textarea" id="exNotes" placeholder="اكتب خطوات التمرين ببساطة، وعدد المرات في اليوم، وأي تحذير.">' + esc(ex.notes) + '</textarea>' +
        '<div class="hint">ده اللي المريض هيقراه تحت صورة التمرين.</div></div>' +
      '<div class="field"><span class="label">صورة التمرين</span>' +
        '<label class="picker' + (ex.hasImage ? ' has-img' : '') + '" id="picker">' +
          (ex.hasImage ? '<img id="pickerImg" src="' + esc(ex.imageUrl) + '" alt="">' : '') +
          '<div id="pickerText"' + (ex.hasImage ? ' class="hidden"' : '') + '>' +
            '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="margin:0 auto 6px"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>' +
            'صوّر التمرين أو اختار صورة من الجهاز' +
            '<small>أفضل صورة واضحة للحركة من الجانب</small>' +
          '</div>' +
        '</label>' +
        '<input type="file" id="exFile" accept="image/*" class="hidden">' +
      '</div>' +
      '<div class="row" style="margin-top:18px">' +
        '<button class="btn btn-block" id="exSave">حفظ التمرين</button>' +
        '<button class="btn btn-ghost" id="exCancel" style="flex:none">إلغاء</button>' +
      '</div>'
    );

    var fileInput = sheet.querySelector('#exFile');
    var picker = sheet.querySelector('#picker');

    picker.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      compressImage(file).then(function (img) {
        picked = img;
        picker.classList.add('has-img');
        var existing = picker.querySelector('img');
        if (existing) existing.src = img.preview;
        else {
          var el = document.createElement('img');
          el.src = img.preview;
          picker.insertBefore(el, picker.firstChild);
        }
        var text = picker.querySelector('#pickerText');
        if (text) text.classList.add('hidden');
      }).catch(function () { toast('مش قادر أقرا الصورة، جرّب صورة تانية'); });
    });

    sheet.querySelector('#exCancel').addEventListener('click', function () { closeSheet(sheet); });

    sheet.querySelector('#exSave').addEventListener('click', function () {
      var btn = this;
      var name = sheet.querySelector('#exName').value.trim();
      if (!name) { toast('اكتب اسم التمرين'); return; }
      var payload = {
        action: 'save',
        exercise: {
          id: ex.id || undefined,
          name: name,
          sets: sheet.querySelector('#exSets').value,
          reps: sheet.querySelector('#exReps').value,
          hold: sheet.querySelector('#exHold').value,
          notes: sheet.querySelector('#exNotes').value,
        },
      };
      if (picked) payload.exercise.image = { mime: picked.mime, data: picked.data };
      btn.disabled = true;
      btn.textContent = 'بنحفظ…';
      api('/api/library', { method: 'POST', body: payload })
        .then(function () {
          closeSheet(sheet);
          toast('تم حفظ التمرين');
          loadAll();
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = 'حفظ التمرين';
          toast(err.message);
        });
    });
  }

  document.getElementById('addEx').addEventListener('click', function () { openExerciseSheet(null); });

  // ---------- plans ----------
  var planList = document.getElementById('planList');
  var plansCount = document.getElementById('plansCount');

  function linkFor(token) { return location.origin + '/p/' + token; }

  function weekDots(week) {
    return '<div class="week" style="margin-top:8px">' + (week || []).map(function (d, i) {
      var cls = d.total && d.done === d.total ? 'done' : (d.done > 0 ? 'partial' : '');
      return '<div class="week-day' + (i === week.length - 1 ? ' today' : '') + '">' +
        '<div class="week-dot ' + cls + '"></div><span>' + ar(Number(d.date.slice(8, 10))) + '</span></div>';
    }).join('') + '</div>';
  }

  function renderPlans() {
    plansCount.textContent = state.plans.length
      ? (state.plans.length === 1 ? 'مريض واحد' : ar(state.plans.length) + ' مرضى')
      : '';
    if (!state.plans.length) {
      planList.innerHTML = '<div class="card empty"><b>مفيش مرضى لسه</b>اعمل برنامج لمريض، وابعت له الرابط على واتساب.</div>';
      return;
    }
    planList.innerHTML = state.plans.map(function (p) {
      var today = p.today || { done: 0, total: p.itemCount };
      return '<div class="card plan-card" data-token="' + esc(p.token) + '">' +
        '<div class="plan-top">' +
          '<div style="flex:1;min-width:0">' +
            '<h3 class="plan-name">' + esc(p.patientName) + '</h3>' +
            '<div class="plan-sub">' + ar(today.done) + ' من ' + ar(today.total) + ' تمارين النهاردة</div>' +
            '<div class="plan-sub" style="opacity:.75">' +
              (p.lastTickAt ? 'آخر متابعة ' + esc(timeAgo(p.lastTickAt)) : 'لسه ما بدأش') + '</div>' +
          '</div>' +
          '<span class="chip' + (p.active ? '' : ' chip-soft') + '">' + (p.active ? 'شغّال' : 'متوقف') + '</span>' +
        '</div>' +
        weekDots(p.week) +
        '<div class="plan-actions">' +
          '<button class="btn btn-sm" data-act="copy">نسخ الرابط</button>' +
          '<button class="btn btn-sm btn-ghost" data-act="wa">واتساب</button>' +
          '<button class="btn btn-sm btn-ghost" data-act="progress">المتابعة</button>' +
          '<button class="btn btn-sm btn-ghost" data-act="edit">تعديل</button>' +
          '<button class="icon-btn danger" data-act="del" aria-label="حذف">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function timeAgo(iso) {
    var diff = Date.now() - new Date(iso).getTime();
    var mins = Math.round(diff / 60000);
    if (mins < 1) return 'حالاً';
    if (mins < 60) return 'قبل ' + ar(mins) + ' دقيقة';
    var hours = Math.round(mins / 60);
    if (hours < 24) return 'قبل ' + ar(hours) + ' ساعة';
    var days = Math.round(hours / 24);
    return 'قبل ' + ar(days) + ' يوم';
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); resolve(); } catch (e) { reject(e); }
      ta.remove();
    });
  }

  planList.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    var card = btn.closest('.plan-card');
    var token = card.getAttribute('data-token');
    var plan = state.plans.filter(function (p) { return p.token === token; })[0];
    if (!plan) return;
    var act = btn.getAttribute('data-act');

    if (act === 'copy') {
      copyText(linkFor(token)).then(function () { toast('تم نسخ الرابط'); })
        .catch(function () { toast(linkFor(token)); });
    } else if (act === 'wa') {
      var msg = 'أهلاً ' + plan.patientName + '، ده برنامج تمارينك:\n' + linkFor(token) + '\n\nافتح الرابط وعلّم على كل تمرين تخلصه.';
      window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
    } else if (act === 'progress') {
      openProgressSheet(plan);
    } else if (act === 'edit') {
      openPlanSheet(plan);
    } else if (act === 'del') {
      if (!confirm('تحذف برنامج «' + plan.patientName + '»؟ الرابط بتاعه هيتوقف.')) return;
      api('/api/plans', { method: 'POST', body: { action: 'delete', token: token } })
        .then(function () { toast('تم حذف البرنامج'); loadAll(); })
        .catch(function (err) { toast(err.message); });
    }
  });

  function openProgressSheet(plan) {
    var sheet = openSheet('<h2>متابعة ' + esc(plan.patientName) + '</h2>' +
      '<p class="small muted" style="margin-top:-8px">آخر ٧ أيام. النقطة الغامقة = يوم كامل.</p>' +
      weekDots(plan.week) +
      '<div class="field" style="margin-top:18px"><span class="label">الرابط اللي المريض بيفتحه</span>' +
        '<div class="row"><input class="input" readonly value="' + esc(linkFor(plan.token)) + '">' +
        '<button class="btn btn-sm" id="pCopy" style="flex:none">نسخ</button></div></div>' +
      '<div class="row"><a class="btn btn-ghost btn-block" href="' + esc(linkFor(plan.token)) + '" target="_blank" rel="noopener">فتح برنامج المريض</a>' +
      '<button class="btn btn-ghost" id="pClose" style="flex:none">تم</button></div>');

    sheet.querySelector('#pCopy').addEventListener('click', function () {
      copyText(linkFor(plan.token)).then(function () { toast('تم نسخ الرابط'); });
    });
    sheet.querySelector('#pClose').addEventListener('click', function () { closeSheet(sheet); });
  }

  // ---------- plan sheet ----------
  function openPlanSheet(plan) {
    var isNew = !plan;
    plan = plan || { patientName: '', note: '', items: [], token: '' };
    var chosen = {};
    (plan.items || []).forEach(function (it) { chosen[it.exerciseId] = { sets: it.sets, reps: it.reps, hold: it.hold }; });

    if (!state.exercises.length) {
      toast('ضيف تمرين في المكتبة الأول');
      return;
    }

    var rows = state.exercises.map(function (ex) {
      var on = !!chosen[ex.id];
      var thumb = ex.hasImage ? '<img src="' + esc(ex.imageUrl) + '" alt="" loading="lazy">' : '—';
      return '<div class="pick-row' + (on ? ' on' : '') + '" data-id="' + esc(ex.id) + '">' +
        '<div class="pick-check"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></div>' +
        '<div class="item-thumb">' + thumb + '</div>' +
        '<div class="item-main"><div class="item-title" style="font-size:15.5px">' + esc(ex.name) + '</div>' +
          '<div class="item-meta">' + esc(metaLine(ex)) + '</div></div>' +
      '</div>' +
      '<div class="row-3 hidden" data-ov="' + esc(ex.id) + '" style="margin:-4px 0 10px">' +
        '<input class="input" inputmode="numeric" placeholder="مجموعات" value="' + esc(on ? chosen[ex.id].sets : '') + '">' +
        '<input class="input" inputmode="numeric" placeholder="تكرار" value="' + esc(on ? chosen[ex.id].reps : '') + '">' +
        '<input class="input" inputmode="numeric" placeholder="ثبات" value="' + esc(on ? chosen[ex.id].hold : '') + '">' +
      '</div>';
    }).join('');

    var sheet = openSheet(
      '<h2>' + (isNew ? 'برنامج مريض جديد' : 'تعديل برنامج ' + esc(plan.patientName)) + '</h2>' +
      '<div class="field"><label class="label" for="plName">اسم المريض</label>' +
        '<input class="input" id="plName" value="' + esc(plan.patientName) + '" placeholder="مثال: أحمد محمد"></div>' +
      '<div class="field"><label class="label" for="plNote">ملاحظة للمريض (اختياري)</label>' +
        '<input class="input" id="plNote" value="' + esc(plan.note) + '" placeholder="مثال: التمارين مرتين في اليوم، ولو في ألم وقف."></div>' +
      '<div class="field"><span class="label">اختار التمارين</span>' +
        '<div id="pickList">' + rows + '</div></div>' +
      '<div class="row" style="margin-top:14px">' +
        '<button class="btn btn-block" id="plSave">' + (isNew ? 'عمل البرنامج والرابط' : 'حفظ التعديلات') + '</button>' +
        '<button class="btn btn-ghost" id="plCancel" style="flex:none">إلغاء</button>' +
      '</div>'
    );

    sheet.querySelector('#pickList').addEventListener('click', function (ev) {
      var row = ev.target.closest('.pick-row');
      if (!row) return;
      var id = row.getAttribute('data-id');
      var ov = sheet.querySelector('[data-ov="' + id + '"]');
      if (chosen[id]) {
        delete chosen[id];
        row.classList.remove('on');
        if (ov) ov.classList.add('hidden');
      } else {
        var ex = state.exercises.filter(function (e) { return e.id === id; })[0] || {};
        chosen[id] = { sets: ex.sets || '', reps: ex.reps || '', hold: ex.hold || '' };
        row.classList.add('on');
        if (ov) {
          ov.classList.remove('hidden');
          var inputs = ov.querySelectorAll('input');
          inputs[0].value = ex.sets || '';
          inputs[1].value = ex.reps || '';
          inputs[2].value = ex.hold || '';
        }
      }
    });

    sheet.querySelector('#plCancel').addEventListener('click', function () { closeSheet(sheet); });

    sheet.querySelector('#plSave').addEventListener('click', function () {
      var btn = this;
      var name = sheet.querySelector('#plName').value.trim();
      if (!name) { toast('اكتب اسم المريض'); return; }
      var items = Object.keys(chosen).map(function (id) {
        var ov = sheet.querySelector('[data-ov="' + id + '"]');
        var inputs = ov ? ov.querySelectorAll('input') : [];
        return {
          exerciseId: id,
          sets: inputs[0] ? inputs[0].value : '',
          reps: inputs[1] ? inputs[1].value : '',
          hold: inputs[2] ? inputs[2].value : '',
        };
      });
      if (!items.length) { toast('اختار تمرين واحد على الأقل'); return; }

      var body = {
        action: isNew ? 'create' : 'update',
        token: plan.token || undefined,
        patientName: name,
        note: sheet.querySelector('#plNote').value,
        items: items,
      };
      btn.disabled = true;
      btn.textContent = 'بنحفظ…';
      api('/api/plans', { method: 'POST', body: body })
        .then(function (res) {
          closeSheet(sheet);
          loadAll();
          var token = res.token;
          var link = linkFor(token);
          if (isNew) {
            openSheet('<h2>البرنامج جاهز ✓</h2>' +
              '<p class="small muted" style="margin-top:-8px">ابعت الرابط ده للمريض. مش محتاج حساب ولا كلمة سر.</p>' +
              '<div class="field"><input class="input" readonly value="' + esc(link) + '"></div>' +
              '<div class="row"><button class="btn btn-block" id="sCopy">نسخ الرابط</button>' +
              '<a class="btn btn-ghost" href="https://wa.me/?text=' + encodeURIComponent('أهلاً ' + name + '، ده برنامج تمارينك:\n' + link) + '" target="_blank" rel="noopener" style="flex:none">واتساب</a></div>' +
              '<div style="height:10px"></div>' +
              '<a class="btn btn-ghost btn-block" href="' + esc(link) + '" target="_blank" rel="noopener">فتح البرنامج</a>')
              .querySelector('#sCopy').addEventListener('click', function () {
                copyText(link).then(function () { toast('تم نسخ الرابط'); });
              });
          } else {
            toast('تم حفظ التعديلات');
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = isNew ? 'عمل البرنامج والرابط' : 'حفظ التعديلات';
          toast(err.message);
        });
    });
  }

  document.getElementById('addPlan').addEventListener('click', function () { openPlanSheet(null); });

  // ---------- boot ----------
  if (code) {
    fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code }),
    }).then(function (r) { return r.json().then(function (b) { return { s: r.status, b: b }; }); })
      .then(function (res) {
        if (res.s === 200 && res.b.ok) enterConsole();
        else signOut();
      })
      .catch(function () { signOut(); });
  }
})();
