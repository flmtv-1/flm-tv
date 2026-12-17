/* FLM TV · FLM MAKERS · VERSION 2026-12-16
   Shared by flm-visionaries.html and the FLM VISIONARIES row on home.html and tv.html.
   (The category is called FLM Visionaries on the site; the Jellyfin library stays FLM MAKERS.)

   HOW SHOWS AND FILMS GET HERE (no code changes needed):
   Any Jellyfin library whose name starts with FLM MAKERS is read, as long as ENTER FLM may see it.
     FLM MAKERS         type Shows    V:\FLM MAKERS\SERIES
     FLM MAKERS FILMS   type Movies   V:\FLM MAKERS\STUDENT FILMS, SHORT FILMS, FEATURE FILMS, DOCUMENTARIES
   The folder a film sits in decides its tab on flm-visionaries.html.
 */
window.FLMMakers = (function () {
  'use strict';
  var LIBRARY_ID = '4dee708b73ad4dc6a05aaf9ccacae5fa';   // the FLM MAKERS library in Jellyfin (Dec 16 2026)
  var LIBRARY_NAME = 'FLM MAKERS';                        // used if that library is ever rebuilt with a new id
  var SERVER = location.origin + '/jellyfin';
  var FIELDS = 'Overview,Genres,Tags,Studios,People,ProductionLocations,DateCreated,Path';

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

  // Same Jellyfin connection as the other rows on home.html and tv.html.
  // If that key is ever replaced, change it here too.
  var API_KEY = '62131ee22c0141c6b651be75a7444350';
  var VIEWER_ID = '2562494c1df24f8789cd0ad8a38a7bf4';   // ENTER FLM: only what this viewer may see is shown

  async function api(path, params, again) {
    var q = new URLSearchParams(Object.assign({ api_key: API_KEY }, params || {})).toString();
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 12000);
    try {
      var res = await fetch(SERVER + '/Users/' + VIEWER_ID + path + '?' + q, { credentials: 'omit', signal: c.signal, headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('library ' + res.status);
      return await res.json();
    } catch (e) {
      if (again) throw e;
      return api(path, params, true);   // one more try, like the rest of the site
    } finally { clearTimeout(t); }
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
  // the category folder a film file sits in
  function folderCat(path) {
    var m = /[\\\/](STUDENT FILMS|SHORT FILMS|FEATURE FILMS|SERIES|DOCUMENTARIES)[\\\/]/i.exec(path || '');
    return m ? catFor(m[1]) : null;
  }
  function film(it, key, episodes) {
    var tags = it.Tags || [];
    if (!key) key = folderCat(it.Path);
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
      year: it.ProductionYear || '', rating: it.OfficialRating || '', isSeries: it.Type === 'Series',
      runtime: episodes ? episodes.length + (episodes.length === 1 ? ' episode' : ' episodes') : runtime(it.RunTimeTicks),
      seeking: tags.filter(function (t) { return /^seeking\b/i.test(t); }).map(function (t) { return t.replace(/^seeking[:\s]*/i, '').toLowerCase(); }),
      spotlight: tags.some(function (t) { return /^spotlight$/i.test(t); }),
      added: it.DateCreated || '', still: image(src), stillWide: image(src, true), poster: poster(src),
      watch: 'movie-frame.html?id=' + (it.Type !== 'Series' && episodes && episodes[0] ? episodes[0].Id : it.Id),
      episodes: (episodes || []).map(function (e) { return { title: e.Name, runtime: runtime(e.RunTimeTicks), watch: 'movie-frame.html?id=' + e.Id }; })
    };
  }

  async function loadAll() {
    var views = (await api('/Views')).Items || [];
    function squash(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    var libs = views.filter(function (v) { return v.Id === LIBRARY_ID || squash(v.Name).indexOf(squash(LIBRARY_NAME)) === 0; });
    if (!libs.length) { console.info('FLM VISIONARIES: no library starting with "' + LIBRARY_NAME + '" is visible to ENTER FLM yet (Jellyfin: Users > ENTER FLM > Access).'); return []; }
    var films = [];
    async function addShow(show) {
      var eps = await videos(show.Id, show.Type === 'Series' ? 'ParentIndexNumber,IndexNumber,SortName' : 'SortName');
      if (eps.length) films.push(film(show, 'series', eps));
    }
    async function addItem(it) {
      if (it.Type === 'Series') return addShow(it);
      if (!it.IsFolder) { films.push(film(it, null)); return; }
      var key = catFor(it.Name);
      if (key !== 'series') { (await videos(it.Id)).forEach(function (v) { films.push(film(v, key)); }); return; }
      await Promise.all((await children(it.Id)).map(function (show) {
        if (!show.IsFolder) { films.push(film(show, 'series')); return null; }
        return addShow(show);
      }));
    }
    await Promise.all(libs.map(async function (lib) { await Promise.all((await children(lib.Id)).map(addItem)); }));
    // trailers kept with the film or show
    await Promise.all(films.map(async function (f) {
      try {
        var t = await api('/Items/' + f.id + '/LocalTrailers'); t = Array.isArray(t) ? t : (t.Items || []);
        if (t[0]) f.trailer = SERVER + '/Videos/' + t[0].Id + '/stream?static=true&api_key=' + API_KEY;
      } catch (e) {}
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
