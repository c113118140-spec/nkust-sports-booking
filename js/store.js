/* 資料層：有 Supabase 設定時讀寫共用資料庫（多人同步）；
   沒有設定時退回 localStorage 單機示範模式。
   讀取走快取（同步），寫入為 async；每 5 秒重新抓資料同步其他人的變更。 */
(function () {
  'use strict';
  var KEY = 'csr_demo_v1';
  var CFG = window.SUPABASE_CONFIG || {};
  var ONLINE = !!(CFG.url && CFG.anonKey);
  var listeners = [];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return dateStr(d); }
  function startOf(date, hour) { var p = date.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], hour, 0, 0); }
  function uid() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function seed() {
    var now = new Date().toISOString();
    function r(f, d, h, who) { return { id: uid(), facilityId: f, date: d, hour: h, student: who, status: 'active', createdAt: now }; }
    return {
      facilities: [
        { id: 'f1', name: '籃球場 A', type: '籃球', icon: '🏀', location: '體育館 1 樓', open: 8, close: 21, status: 'open' },
        { id: 'f2', name: '羽球場 B', type: '羽球', icon: '🏸', location: '體育館 2 樓', open: 9, close: 20, status: 'open' },
        { id: 'f3', name: '排球場 C', type: '排球', icon: '🏐', location: '戶外運動場西側', open: 8, close: 18, status: 'open' }
      ],
      reservations: [r('f1', addDays(1), 18, '王小明'), r('f1', addDays(1), 19, '陳小美'), r('f2', addDays(1), 15, '陳小美')]
    };
  }
  var data = { facilities: [], reservations: [], closures: [] };
  function loadLocal() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); if (d && Array.isArray(d.facilities) && Array.isArray(d.reservations)) return d; }
    } catch (e) {}
    var s = seed();
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
    return s;
  }
  function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } }
  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ 'apikey': CFG.anonKey, 'Authorization': 'Bearer ' + ((window.Auth && Auth.accessToken()) || CFG.anonKey), 'Content-Type': 'application/json' }, opts.headers || {});
    return fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/' + path, opts).then(function (res) {
      if (res.status === 204) return null;
      return res.json().catch(function () { return null; }).then(function (body) {
        if (!res.ok) { var err = new Error((body && body.message) || ('HTTP ' + res.status)); err.status = res.status; throw err; }
        return body;
      });
    });
  }
  function mapFacility(f) { return { id: f.id, name: f.name, type: f.type, icon: f.icon, location: f.location, open: f.open_hour, close: f.close_hour, status: f.status }; }
  function mapReservation(r) { return { id: r.id, facilityId: r.facility_id, date: r.date, hour: r.hour, student: r.student, userId: r.user_id, status: r.status, createdAt: r.created_at }; }
  function refresh() {
    if (!ONLINE) return Promise.resolve(false);
    return Promise.all([api('facilities?select=*&order=id'), api('reservations?select=*&order=date,hour'), api('closures?select=*&order=date').catch(function(){return [];})])
      .then(function (res) {
        var next = { facilities: (res[0] || []).map(mapFacility), reservations: (res[1] || []).map(mapReservation), closures: (res[2] || []).map(function(c){return {id:c.id,facilityId:c.facility_id,date:c.date,hour:c.hour};}) };
        var changed = JSON.stringify(next) !== JSON.stringify(data);
        data = next;
        if (changed) emit();
        return changed;
      }).catch(function () { return false; });
  }
  var ready;
  if (ONLINE) {
    ready = refresh().then(function () {
      setInterval(function () { if (!document.hidden) refresh(); }, 5000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
    });
  } else { data = loadLocal(); ready = Promise.resolve(); }

  var Store = {
    online: ONLINE, ready: ready, refresh: refresh,
    onChange: function (fn) { listeners.push(fn); },
    dateStr: dateStr, startOf: startOf,
    today: function () { return dateStr(new Date()); },
    facilities: function () { return data.facilities; },
    facility: function (id) { return data.facilities.filter(function (f) { return f.id === id; })[0]; },
    hours: function (f) { var a = []; for (var h = f.open; h < f.close; h++) a.push(h); return a; },
    activeAt: function (fid, date, hour) {
      return data.reservations.filter(function (r) { return r.facilityId === fid && r.date === date && r.hour === hour && r.status === 'active'; })[0];
    },
    slotStatus: function (f, date, hour) {
      if (f.status !== 'open') return 'closed';
      if (Store.isClosed(f.id, date, hour)) return 'closed';
      if (startOf(date, hour) <= new Date()) return 'past';
      if (Store.activeAt(f.id, date, hour)) return 'booked';
      return 'free';
    },
    hasStarted: function (r) { return startOf(r.date, r.hour) <= new Date(); },
    all: function () { return data.reservations.slice(); },
    closures: function () { return (data.closures||[]).slice(); },
    isClosed: function (fid, date, hour) { return (data.closures||[]).some(function(c){return c.facilityId===fid && c.date===date && (c.hour===null || c.hour===hour);}); },
    reservationsOf: function (name) {
      return data.reservations.filter(function (r) { return r.student === name; })
        .sort(function (a, b) { return startOf(b.date, b.hour) - startOf(a.date, a.hour); });
    },
    reservationsOn: function (date) {
      return data.reservations.filter(function (r) { return r.date === date && r.status === 'active'; })
        .sort(function (a, b) { return a.hour - b.hour; });
    },
    addClosure: function (fid, date, hour) {
      return api('closures', { method:'POST', headers:{'Prefer':'return=representation'}, body: JSON.stringify({facility_id:fid, date:date, hour:hour}) })
        .then(function(){ return refresh(); }).then(function(){ return {ok:true}; })
        .catch(function(e){ return {ok:false, msg: e.status===409 ? '這個日期時段已經設為暫停了' : '設定失敗，請確認已建立 closures 資料表'}; });
    },
    removeClosure: function (id) {
      return api('closures?id=eq.'+id, { method:'DELETE' })
        .then(function(){ return refresh(); }).then(function(){ return {ok:true}; })
        .catch(function(){ return {ok:false, msg:'恢復失敗'}; });
    },
    studentNames: function () {
      var s = [];
      data.reservations.forEach(function (r) { if (s.indexOf(r.student) < 0) s.push(r.student); });
      return s;
    },
    create: function (fid, date, hour, name) {
      if (ONLINE && !(window.Auth && Auth.isLoggedIn()))
        return Promise.resolve({ ok: false, msg: '請先登入才能預約', needLogin: true });
      var f = Store.facility(fid);
      if (!f) return Promise.resolve({ ok: false, msg: '找不到場地' });
      if (!name) return Promise.resolve({ ok: false, msg: '請輸入預約人姓名' });
      if (hour < f.open || hour >= f.close) return Promise.resolve({ ok: false, msg: '該時段不在開放時間內' });
      if (f.status !== 'open') return Promise.resolve({ ok: false, msg: '此場地目前未開放預約' });
      if (Store.isClosed(fid, date, hour)) return Promise.resolve({ ok: false, msg: '此時段已設為暫停開放' });
      if (startOf(date, hour) <= new Date()) return Promise.resolve({ ok: false, msg: '無法預約過去或已開始的時段' });
      if (Store.activeAt(fid, date, hour)) return Promise.resolve({ ok: false, msg: '該時段已被預約，請重新選擇' });
      if (!ONLINE) {
        var rec = { id: uid(), facilityId: fid, date: date, hour: hour, student: name, status: 'active', createdAt: new Date().toISOString() };
        data.reservations.push(rec);
        if (!saveLocal()) { data.reservations.pop(); return Promise.resolve({ ok: false, msg: '預約失敗，請稍後再試' }); }
        return Promise.resolve({ ok: true, reservation: rec });
      }
      return api('reservations', { method: 'POST', headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({ facility_id: fid, date: date, hour: hour, student: name, user_id: Auth.user().id }) })
        .then(function (rows) { return refresh().then(function () { return { ok: true, reservation: rows && rows[0] ? mapReservation(rows[0]) : null }; }); })
        .catch(function (err) {
          return refresh().then(function () {
            return { ok: false, msg: err.status === 409 ? '該時段剛被其他人預約，請重新選擇' : '預約失敗，請稍後再試' };
          });
        });
    },
    cancel: function (id) {
      var r = data.reservations.filter(function (x) { return x.id === id; })[0];
      if (!r) return Promise.resolve({ ok: false, msg: '找不到此預約' });
      if (r.status === 'cancelled') return Promise.resolve({ ok: false, msg: '此預約已取消' });
      if (Store.hasStarted(r)) return Promise.resolve({ ok: false, msg: '無法取消已開始的預約' });
      if (!ONLINE) {
        r.status = 'cancelled';
        if (!saveLocal()) { r.status = 'active'; return Promise.resolve({ ok: false, msg: '取消失敗，請稍後再試' }); }
        return Promise.resolve({ ok: true });
      }
      return api('reservations?id=eq.' + encodeURIComponent(id), { method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled', cancelled_at: new Date().toISOString() }) })
        .then(function () { return refresh(); }).then(function () { return { ok: true }; })
        .catch(function () { return { ok: false, msg: '取消失敗，請稍後再試' }; });
    },
    setStatus: function (fid, status) {
      var f = Store.facility(fid); if (!f) return Promise.resolve(false);
      if (!ONLINE) { f.status = status; return Promise.resolve(saveLocal()); }
      return api('facilities?id=eq.' + encodeURIComponent(fid), { method: 'PATCH', body: JSON.stringify({ status: status }) })
        .then(function () { return refresh(); }).then(function () { return true; }).catch(function () { return false; });
    },
    setHours: function (fid, open, close) {
      var f = Store.facility(fid);
      if (!f || !(open >= 0 && close <= 24 && open < close)) return Promise.resolve(false);
      if (!ONLINE) { f.open = open; f.close = close; return Promise.resolve(saveLocal()); }
      return api('facilities?id=eq.' + encodeURIComponent(fid), { method: 'PATCH', body: JSON.stringify({ open_hour: open, close_hour: close }) })
        .then(function () { return refresh(); }).then(function () { return true; }).catch(function () { return false; });
    },
    addFacility: function (o) {
      if (!ONLINE) {
        data.facilities.push({ id: 'f' + Date.now().toString(36), name: o.name, type: o.type, icon: '🏟️', location: o.location, open: o.open, close: o.close, status: 'open' });
        return Promise.resolve(saveLocal());
      }
      return api('facilities', { method: 'POST',
        body: JSON.stringify({ id: 'f' + Date.now().toString(36), name: o.name, type: o.type, icon: '🏟️', location: o.location, open_hour: o.open, close_hour: o.close, status: 'open' }) })
        .then(function () { return refresh(); }).then(function () { return true; }).catch(function () { return false; });
    },
    reset: function () {
      if (!ONLINE) { data = seed(); return Promise.resolve(saveLocal()); }
      return api('reservations?id=not.is.null', { method: 'DELETE' })
        .then(function () { return refresh(); }).then(function () { return true; }).catch(function () { return false; });
    }
  };
  window.Store = Store;
})();
