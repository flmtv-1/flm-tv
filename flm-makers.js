/* FLM TV · FLM MAKERS · VERSION 2026-12-16
   Shared by flm-visionaries.html and the FLM VISIONARIES row on home.html and tv.html.
   (The category is called FLM Visionaries on the site; the Jellyfin library stays FLM MAKERS.)

   HOW FILMS GET HERE (no code changes needed):
   1. In Jellyfin there is one library named exactly:  FLM MAKERS
   2. Inside it, folders:  STUDENT FILMS, SHORT FILMS, FEATURE FILMS, SERIES, DOCUMENTARIES
      (in SERIES, give every show its own folder)
   3. The user ENTER FLM is allowed to see that library.
   Anything dropped in those folders shows up on the site by itself.

   This file signs in as the public ENTER FLM viewer. It holds no admin key on purpose. */
window.FLMMakers = (function () {
  'use strict';
  var LIBRARY_NAME = 'FLM MAKERS';
  var SERVER = location.origin + '/jellyfin';
  var VIEWER = 'ENTER FLM';
  var STORE = 'flmMakersViewer';
  var FIELDS = 'Overview,Genres,Tags,Studios,People,ProductionLocations,DateCreated';

  var CATS = [
    { key: 'student', label: 'Student films', one: 'Student film', match: /STUDENT/ },
    { key: 'short', label: 'Shorts', one: 'Short', match: /SHORT/ },
    { key: 'feature', label: 'Features', one: 'Feature', match: /FEATURE/ },
    { key: 'series', label: 'Series and pilots', one: 'Series', match: /SERIES|PILOT|SHOW/ },
    { key: 'doc', label: 'Documentaries', one: 'Documentary', match: /DOC/ }
  ];
  function cat(key) { return CATS.filter(function (c) { return c.key === key; })[0]; }
  function catFor(name) {
    var n = String(name || '').toUpperCase();
    var hit = CATS.filter(function (c) { return c.match.test(n); })[0];
    return hit ? hit.key : null;
  }

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function timed(url, opts) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 12000);
    opts = opts || {}; opts.signal = c.signal; opts.credentials = 'omit';
    return fetch(url, opts).finally(function () { clearTimeout(t); });
  }

  var session = null;
  async function signIn(fresh) {
    if (session && !fresh) return session;
    if (!fresh) {
      try { session = JSON.parse(get(STORE)); } catch (e) {}
      if (session && session.token && session.user) return session;
    }
    var dev = get('flmMakersDevice');
    if (!dev) { dev = 'flm-makers-' + Math.random().toString(36).slice(2, 12); set('flmMakersDevice', dev); }
    var res = await timed(SERVER + '/Users/AuthenticateByName', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Emby-Authorization': 'MediaBrowser Client="FLM Television Network", Device="Web Browser", DeviceId="' + dev + '", Version="1.0.0"'
      },
      body: JSON.stringify({ Username: VIEWER, Pw: '' })
    });
    if (!res.ok) throw new Error('viewer sign-in ' + res.status);
    var d = await res.json();
    session = { token: d.AccessToken, user: d.User.Id };
    set(STORE, JSON.stringify(session));
    return session;
  }

  async function api(path, params, again) {
    var s = await signIn(again);
    var q = new URLSearchParams(params || {}).toString();
    var res = await timed(SERVER + '/Users/' + s.user + path + (q ? '?' + q : ''), {
      headers: { 'Accept': 'application/json', 'X-Emby-Token': s.token }
    });
    if (res.status === 401 && !again) return api(path, params, true);
    if (!res.ok) throw new Error('library ' + res.status);
    return res.json();
  }
  async function children(id) {
    var d = await api('/Items', { ParentId: id, SortBy: 'SortName', Fields: FIELDS, ImageTypeLimit: 1 });
    return d.Items || [];
  }
  async function videos(id, order) {
    var d = await api('/Items', { ParentId: id, Recursive: true, MediaTypes: 'Video', IsFolder: false,
      SortBy: order || 'DateCreated', SortOrder: order ? 'Ascending' : 'Descending', Fields: FIELDS, ImageTypeLimit: 1, Limit: 300 });
    return d.Items || [];
  }

  function image(it, wide) {
    var w = wide ? 1280 : 720, t = it.ImageTags || {};
    function u(type, tag) { return SERVER + '/Items/' + it.Id + '/Images/' + type + '?tag=' + tag + '&maxWidth=' + w + '&quality=82&format=webp'; }
    if ((it.BackdropImageTags || []).length) return u('Backdrop', it.BackdropImageTags[0]);
    if (t.Thumb) return u('Thumb', t.Thumb);
    if (t.Primary) return u('Primary', t.Primary);
    return '';
  }
  function poster(it) {
    var t = it.ImageTags || {};
    return t.Primary ? SERVER + '/Items/' + it.Id + '/Images/Primary?tag=' + t.Primary + '&fillWidth=400&fillHeight=600&quality=85&format=webp' : image(it);
  }
  function runtime(ticks) {
    var m = Math.round((ticks || 0) / 600000000);
    if (!ticks) return '';
    if (m < 1) return 'under 1 min';
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }
  function film(it, key, episodes) {
    var tags = it.Tags || [];
    var mins = (it.RunTimeTicks || 0) / 600000000;
    if (!key) key = catFor(tags.join(' ')) || (mins && mins <= 40 ? 'short' : 'feature');
    var keys = [key];
    if (key !== 'student' && tags.some(function (t) { return /student/i.test(t); })) keys.push('student');
    var src = image(it) ? it : (episodes || []).filter(function (e) { return image(e); })[0] || it;
    return {
      id: it.Id, title: it.Name || 'Untitled', cats: keys, format: cat(key).one,
      logline: (it.Overview || '').replace(/<[^>]+>/g, ' ').trim(),
      director: (it.People || []).filter(function (p) { return p.Type === 'Director'; }).map(function (p) { return p.Name; }).join(' and '),
      school: (it.Studios || []).map(function (s) { return s.Name; }).join(', '),
      location: (it.ProductionLocations || []).join(', '),
      genres: (it.Genres || []).join(', '),
      year: it.ProductionYear || '',
      runtime: episodes ? episodes.length + (episodes.length === 1 ? ' episode' : ' episodes') : runtime(it.RunTimeTicks),
      seeking: tags.filter(function (t) { return /^seeking\b/i.test(t); }).map(function (t) { return t.replace(/^seeking[:\s]*/i, '').toLowerCase(); }),
      spotlight: tags.some(function (t) { return /^spotlight$/i.test(t); }),
      added: it.DateCreated || '', still: image(src), stillWide: image(src, true), poster: poster(src),
      watch: 'movie-frame.html?id=' + (episodes && episodes[0] ? episodes[0].Id : it.Id),
      episodes: (episodes || []).map(function (e) { return { title: e.Name, runtime: runtime(e.RunTimeTicks), watch: 'movie-frame.html?id=' + e.Id }; })
    };
  }

  async function loadAll() {
    var views = (await api('/Views')).Items || [];
    function squash(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    var lib = views.filter(function (v) { return squash(v.Name) === squash(LIBRARY_NAME); })[0];
    if (!lib) { console.info('FLM MAKERS: no Jellyfin library named "' + LIBRARY_NAME + '" is visible to ' + VIEWER + ' yet.'); return []; }
    var top = await children(lib.Id), films = [];
    await Promise.all(top.map(async function (it) {
      if (!it.IsFolder) { films.push(film(it, null)); return; }
      var key = catFor(it.Name);
      if (key !== 'series') {
        (await videos(it.Id)).forEach(function (v) { films.push(film(v, key)); });
        return;
      }
      await Promise.all((await children(it.Id)).map(async function (show) {
        if (!show.IsFolder) { films.push(film(show, 'series')); return; }
        var eps = await videos(show.Id, 'SortName');
        if (eps.length) films.push(film(show, 'series', eps));
      }));
    }));
    films.sort(function (a, b) { return (b.spotlight - a.spotlight) || String(b.added).localeCompare(String(a.added)); });
    return films;
  }

  var pending = null;
  function load(fresh) {
    if (window.FLM_MAKERS_SAMPLES) return Promise.resolve(window.FLM_MAKERS_SAMPLES);
    if (!pending || fresh) { pending = loadAll(); pending.catch(function () { pending = null; }); }
    return pending;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  return { load: load, CATS: CATS, esc: esc };
})();
