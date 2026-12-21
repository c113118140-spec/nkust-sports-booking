/* 登入層：Supabase Auth（Email + 密碼）。session 存 localStorage，
   登入後從 profiles 表讀姓名與角色（student / admin）。 */
(function () {
  'use strict';
  var CFG = window.SUPABASE_CONFIG || {};
  var KEY = 'csr_session_v1';
  var session = null;   // {access_token, refresh_token, expires_at, user}
  var profile = null;   // {id, name, role}
  var listeners = [];
  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function save() {
    try {
      if (session) localStorage.setItem(KEY, JSON.stringify(session));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }
  function load() {
    try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { session = null; }
  }
  function authApi(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({
      'apikey': CFG.anonKey,
      'Content-Type': 'application/json'
    }, opts.headers || {});
    if (session && session.access_token && !opts.headers.Authorization) {
      opts.headers.Authorization = 'Bearer ' + session.access_token;
    }
    return fetch(CFG.url.replace(/\/$/, '') + '/auth/v1/' + path, opts).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (body) {
        if (!res.ok) {
          var msg = (body && (body.msg || body.message || body.error_description || body.error)) || ('HTTP ' + res.status);
          throw new Error(translate(msg));
        }
        return body;
      });
    });
  }
  function translate(msg) {
    if (/invalid login credentials/i.test(msg)) return '帳號或密碼不正確';
    if (/already registered|already exists/i.test(msg)) return '這個 Email 已經註冊過了，請直接登入';
    if (/password should be at least/i.test(msg)) return '密碼太短，至少要 6 個字元';
    if (/email not confirmed/i.test(msg)) return 'Email 尚未驗證，請先到信箱點驗證連結';
    if (/invalid email/i.test(msg)) return 'Email 格式不正確';
    return msg;
  }
  function setSession(data) {
    if (!data || !data.access_token) { session = null; profile = null; save(); emit(); return Promise.resolve(null); }
    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || (Math.floor(Date.now() / 1000) + (data.expires_in || 3600)),
      user: data.user
    };
    save();
    return fetchProfile().then(function () { emit(); return profile; });
  }
  function fetchProfile() {
    if (!session || !session.user) { profile = null; return Promise.resolve(null); }
    return fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/profiles?id=eq.' + session.user.id + '&select=*', {
      headers: { 'apikey': CFG.anonKey, 'Authorization': 'Bearer ' + session.access_token }
    }).then(function (res) { return res.json().catch(function () { return []; }); })
      .then(function (rows) {
        profile = rows && rows[0] ? rows[0] : null;
        return profile;
      }).catch(function () { profile = null; return null; });
  }
  function ensureProfile(name) {
    if (!session || !session.user) return Promise.resolve(null);
    return fetchProfile().then(function (p) {
      if (p) return p;
      return fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/profiles', {
        method: 'POST',
        headers: {
          'apikey': CFG.anonKey,
          'Authorization': 'Bearer ' + session.access_token,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({ id: session.user.id, name: name || session.user.email, role: 'student' })
      }).then(function (res) { return res.json().catch(function () { return []; }); })
        .then(function (rows) { profile = rows && rows[0] ? rows[0] : null; return profile; });
    });
  }
  function refresh() {
    if (!session || !session.refresh_token) return Promise.resolve(null);
    return authApi('token?grant_type=refresh_token', {
      method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token })
    }).then(setSession).catch(function () { session = null; profile = null; save(); emit(); return null; });
  }

  load();
  var ready = Promise.resolve(null);
  if (session) {
    if (session.expires_at && session.expires_at * 1000 < Date.now() + 60000) ready = refresh();
    else ready = fetchProfile().then(function () { emit(); });
  }

  window.Auth = {
    ready: ready,
    onChange: function (fn) { listeners.push(fn); },
    user: function () { return session ? session.user : null; },
    profile: function () { return profile; },
    isLoggedIn: function () { return !!session; },
    isAdmin: function () { return !!(profile && profile.role === 'admin'); },
    displayName: function () {
      if (profile && profile.name) return profile.name;
      if (session && session.user) return session.user.email;
      return '';
    },
    accessToken: function () { return session ? session.access_token : null; },
    signUp: function (email, password, name) {
      return authApi('signup', {
        method: 'POST',
        body: JSON.stringify({ email: email, password: password, data: { name: name } })
      }).then(function (data) {
        if (data && data.access_token) {
          return setSession(data).then(function () { return ensureProfile(name); })
            .then(function () { emit(); return { ok: true, needConfirm: false }; });
        }
        return { ok: true, needConfirm: true };
      });
    },
    signIn: function (email, password) {
      return authApi('token?grant_type=password', {
        method: 'POST', body: JSON.stringify({ email: email, password: password })
      }).then(setSession).then(function () {
        var meta = session && session.user && session.user.user_metadata;
        return ensureProfile(meta && meta.name);
      }).then(function () { emit(); return { ok: true }; });
    },
    signOut: function () {
      var done = function () { session = null; profile = null; save(); emit(); };
      if (!session) { done(); return Promise.resolve(); }
      return authApi('logout', { method: 'POST' }).then(done).catch(done);
    }
  };
})();
