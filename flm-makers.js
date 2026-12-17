/* FLM TV · FLM VISIONARIES loader · VERSION 2026-12-17
   Shared by flm-visionaries.html and the FLM VISIONARIES row on home.html.

   WHERE SHOWS COME FROM (no code changes needed to add more):
     NEW CREATORS ORIGINALS   type Shows   V:\12 NEW CREATORS ORIGINALS   one card per series
   If that library is ever remade, it is found again by name (NEW CREATORS... or CREATORS ORIGINALS...),
   as long as ENTER FLM is allowed to see it.
 */
window.FLMMakers = (function () {
  'use strict';
  var LIBRARY_IDS = ['3936a07d38aa0d97b26fe63ca67c9d36'];      // NEW CREATORS ORIGINALS
  var LIBRARY_NAMES = ['NEW CREATORS', 'CREATORS ORIGINALS'];   // used if it is remade and gets a new id
  var home = LIBRARY_IDS[0];                                    // the library View All opens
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
  async function contents(id) {   // shows and films in a library, however deep the folders go
    var d = await api('/Items', { ParentId: id, Recursive: true, IncludeItemTypes: 'Series,Movie,Video', SortBy: 'SortName', Fields: FIELDS, ImageTypeLimit: 1, Limit: 500 });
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
      runtime: episodes && episodes.length ? episodes.length + (episodes.length === 1 ? ' episode' : ' episodes') : runtime(it.RunTimeTicks),
      seeking: tags.filter(function (t) { return /^seeking\b/i.test(t); }).map(function (t) { return t.replace(/^seeking[:\s]*/i, '').toLowerCase(); }),
      spotlight: tags.some(function (t) { return /^spotlight$/i.test(t); }),
      added: it.DateCreated || '', still: image(src), stillWide: image(src, true), poster: poster(src),
      watch: 'movie-frame.html?id=' + (it.Type !== 'Series' && episodes && episodes[0] ? episodes[0].Id : it.Id),
      episodes: (episodes || []).map(function (e) { return { title: e.Name, runtime: runtime(e.RunTimeTicks), watch: 'movie-frame.html?id=' + e.Id }; })
    };
  }

  function squash(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function words(s) { return String(s || '').replace(/[_.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, ''); }
  // Episode files sitting in a film library: which show, which episode?
  var EP = /^(.*?)[\s._-]*S(\d{1,2})[\s._-]*E(\d{1,3})[\s._-]*(.*)$/i;
  function episodeOf(it) {
    var path = it.Path || '', file = path.split(/[\\\/]/).pop().replace(/\.[a-z0-9]{2,4}$/i, '');
    var m = EP.exec(file) || EP.exec(it.Name || '');
    var f = /[\\\/]SERIES[\\\/]([^\\\/]+)[\\\/]/i.exec(path), folder = f ? f[1] : '';
    if (!m && !folder) return null;
    var fm = EP.exec(folder), show = words((fm ? fm[1] : folder) || (m && m[1]));
    if (!show) return null;
    return { it: it, show: show, s: m ? +m[2] : 0, e: m ? +m[3] : 0, name: words(m ? m[4] : '') || (m ? '' : it.Name || '') };
  }
  function gather(list) {   // one card for the show, each episode once
    list.sort(function (a, b) { return (a.s - b.s) || (a.e - b.e) || (b.name.length - a.name.length); });
    var seen = {}, eps = list.filter(function (x) { var k = x.e ? x.s + 'x' + x.e : x.it.Id; if (seen[k]) return false; seen[k] = 1; return true; });
    var pic = list.filter(function (x) { return x.e && image(x.it); })[0] || list.filter(function (x) { return image(x.it); })[0] || list[0];
    // a loose file can carry the wrong film's details, so only its picture is used
    var f = film({ Id: eps[0].it.Id, Name: list[0].show, Type: 'Video', ImageTags: pic.it.ImageTags, BackdropImageTags: pic.it.BackdropImageTags, DateCreated: pic.it.DateCreated }, 'series', eps.map(function (x) { return x.it; }));
    f.still = image(pic.it); f.stillWide = image(pic.it, true); f.poster = poster(pic.it);
    f.episodes.forEach(function (e, i) { var x = eps[i]; if (x.e) e.title = 'Season ' + x.s + ', Episode ' + x.e + (x.name ? ': ' + x.name : ''); });
    return f;
  }

  async function loadAll() {
    var ids = LIBRARY_IDS.slice();
    var views = await api('/Views').then(function (d) { return d.Items || []; }).catch(function () { return []; });
    views.forEach(function (v) {
      if (ids.indexOf(v.Id) < 0 && LIBRARY_NAMES.some(function (n) { return squash(v.Name).indexOf(squash(n)) === 0; })) ids.push(v.Id);
    });
    // one library missing or remade must not hide the other
    var failed = 0, last, lists = await Promise.all(ids.map(function (id) { return contents(id).catch(function (e) { failed++; last = e; return []; }); }));
    var full = ids.filter(function (id, i) { return lists[i].length; })[0]; if (full) home = full;
    var items = [], had = {};
    lists.forEach(function (l) { l.forEach(function (it) { if (!had[it.Id]) { had[it.Id] = 1; items.push(it); } }); });
    if (!items.length && failed === ids.length) throw last;

    var films = [], shows = {}, real = {};
    items.forEach(function (it) { if (it.Type === 'Series') real[squash(it.Name)] = 1; });
    await Promise.all(items.map(async function (it) {
      if (it.Type === 'Series') {
        var eps = await videos(it.Id, 'ParentIndexNumber,IndexNumber,SortName').catch(function () { return null; });
        if (!eps || eps.length) films.push(film(it, 'series', eps || []));   // a show with no episodes yet waits
        return;
      }
      var ep = episodeOf(it);
      if (!ep) { films.push(film(it, null)); return; }
      var k = squash(ep.show);
      if (!real[k]) (shows[k] = shows[k] || []).push(ep);   // already in the Shows library: that card wins
    }));
    Object.keys(shows).forEach(function (k) { films.push(gather(shows[k])); });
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
  function listUrl(name) { return 'category-detail.html?id=' + home + '&name=' + encodeURIComponent(name); }   // same page as every other category
  return { load: load, CATS: CATS, esc: esc, listUrl: listUrl };
})();
