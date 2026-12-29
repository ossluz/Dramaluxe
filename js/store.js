/* ================================================================
   DramaLuxe v3 — store.js
   Dados por perfil + migração das chaves antigas dlx_* (nunca apaga)
   + mescla local/nuvem para a sincronização (Pacote D).
   Lógica pura testável em Node (ver tests/store.test.js).
================================================================ */
(function (global) {
  'use strict';

  var V3_KEY = 'dlx_v3';

  function now() { return Date.now(); }
  function uid(prefix) { return prefix + '_' + now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }

  function emptyProfileData() {
    return { favorites: [], history: [], progress: {}, ratings: {}, removedContinue: {} };
  }

  function emptyState() {
    var p = { id: uid('prof'), name: 'Oseias', avatar: '👑', photo: '', createdAt: now() };
    var data = {}; data[p.id] = emptyProfileData();
    return {
      version: 3,
      profiles: [p],
      activeProfileId: p.id,
      data: data,
      settings: { quality: 'hd1080', autoplayNext: true },
      updatedAt: now()
    };
  }

  /* Migra o formato antigo (global, sem perfil) para o perfil ativo.
     Formatos antigos:
       dlx_favorites: [uid]                    uid = series_<key> | movie_<id>
       dlx_history:   [{uid|seriesKey, epIdx, ts, ...}]
       dlx_progress:  {uid:{epIdx,lastWatched,timestamp}}
       dlx_ratings:   {uid:stars}
       dlx_profiles_v2 / dlx_active_profile / dlx_quality
     As chaves antigas NÃO são apagadas. */
  function migrateLegacy(legacy) {
    legacy = legacy || {};
    var state = emptyState();
    var profiles = Array.isArray(legacy.profiles_v2) && legacy.profiles_v2.length
      ? legacy.profiles_v2 : null;
    if (profiles) {
      state.profiles = profiles.map(function (p) {
        return {
          id: p.id || uid('prof'),
          name: p.name || 'Perfil',
          avatar: p.avatar || '👑',
          photo: p.photo || p.photoURL || '',
          createdAt: p.createdAt || now()
        };
      });
      var active = state.profiles.filter(function (p) { return p.id === legacy.active_profile; })[0];
      state.activeProfileId = active ? active.id : state.profiles[0].id;
      state.data = {};
      state.profiles.forEach(function (p) { state.data[p.id] = emptyProfileData(); });
    }
    var d = state.data[state.activeProfileId];

    if (Array.isArray(legacy.favorites)) {
      d.favorites = legacy.favorites.filter(function (x) { return typeof x === 'string'; });
    }
    if (Array.isArray(legacy.history)) {
      d.history = legacy.history.map(function (h) {
        var u = h.uid || (h.seriesKey ? 'series_' + h.seriesKey : null);
        if (!u) return null;
        return { uid: u, epIdx: h.epIdx || 0, ts: h.ts || h.lastWatched || now() };
      }).filter(Boolean);
    }
    if (legacy.progress && typeof legacy.progress === 'object') {
      Object.keys(legacy.progress).forEach(function (u) {
        var p = legacy.progress[u] || {};
        var epIdx = p.epIdx || 0;
        var eps = {};
        if (p.timestamp > 5) {
          eps[epIdx] = { t: p.timestamp, dur: 0, done: false, updatedAt: p.lastWatched || now() };
        }
        d.progress[u] = {
          epIdx: epIdx, lastWatched: p.lastWatched || now(), finished: false, episodes: eps
        };
      });
    }
    if (legacy.ratings && typeof legacy.ratings === 'object') d.ratings = clone(legacy.ratings);
    if (legacy.quality) state.settings.quality = legacy.quality;
    state.updatedAt = now();
    return state;
  }

  /* Mescla dois estados (local x nuvem) sem perder nada:
     favoritos = união; histórico = união por uid+epIdx (mais recente);
     progresso por episódio = vence updatedAt maior; avaliações = local
     vence em conflito apenas se a nuvem não tiver; perfis = união por id. */
  function mergeStates(a, b) {
    if (!a) return clone(b);
    if (!b) return clone(a);
    var out = clone(a);
    (b.profiles || []).forEach(function (p) {
      if (!out.profiles.some(function (x) { return x.id === p.id; })) out.profiles.push(clone(p));
    });
    out.profiles.forEach(function (p) {
      if (!out.data[p.id]) out.data[p.id] = emptyProfileData();
      var bd = (b.data || {})[p.id];
      if (!bd) return;
      var ad = out.data[p.id];
      (bd.favorites || []).forEach(function (f) {
        if (ad.favorites.indexOf(f) === -1) ad.favorites.push(f);
      });
      var histKey = {};
      ad.history.forEach(function (h) { histKey[h.uid + '|' + h.epIdx] = h; });
      (bd.history || []).forEach(function (h) {
        var k = h.uid + '|' + h.epIdx;
        if (!histKey[k] || h.ts > histKey[k].ts) histKey[k] = clone(h);
      });
      ad.history = Object.keys(histKey).map(function (k) { return histKey[k]; })
        .sort(function (x, y) { return y.ts - x.ts; }).slice(0, 120);
      Object.keys(bd.progress || {}).forEach(function (u) {
        var bp = bd.progress[u];
        var ap = ad.progress[u];
        if (!ap) { ad.progress[u] = clone(bp); return; }
        Object.keys(bp.episodes || {}).forEach(function (e) {
          var be = bp.episodes[e], ae = (ap.episodes || {})[e];
          if (!ae || (be.updatedAt || 0) > (ae.updatedAt || 0)) {
            ap.episodes = ap.episodes || {}; ap.episodes[e] = clone(be);
          }
        });
        if ((bp.lastWatched || 0) > (ap.lastWatched || 0)) {
          ap.epIdx = bp.epIdx; ap.lastWatched = bp.lastWatched; ap.finished = !!bp.finished;
        }
      });
      Object.keys(bd.ratings || {}).forEach(function (u) {
        if (!ad.ratings[u]) ad.ratings[u] = bd.ratings[u];
      });
      Object.keys(bd.removedContinue || {}).forEach(function (u) {
        if (!ad.removedContinue[u] || bd.removedContinue[u] > ad.removedContinue[u]) {
          ad.removedContinue[u] = bd.removedContinue[u];
        }
      });
    });
    out.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0, now());
    return out;
  }

  /* ── Store com persistência local ─────────────────────────────── */
  function createStore(storage) {
    var state = null;
    var listeners = [];
    var onPersist = null; // gancho da sincronização

    function read(key) {
      try { var v = storage.getItem(key); return v ? JSON.parse(v) : null; }
      catch (e) { return null; }
    }
    function persist() {
      state.updatedAt = now();
      try { storage.setItem(V3_KEY, JSON.stringify(state)); } catch (e) {}
      listeners.forEach(function (fn) { try { fn(state); } catch (e) {} });
      if (onPersist) { try { onPersist(clone(state)); } catch (e) {} }
    }
    function load() {
      state = read(V3_KEY);
      if (!state || state.version !== 3) {
        state = migrateLegacy({
          favorites: read('dlx_favorites'),
          history: read('dlx_history'),
          progress: read('dlx_progress'),
          ratings: read('dlx_ratings'),
          profiles_v2: read('dlx_profiles_v2'),
          active_profile: read('dlx_active_profile'),
          quality: read('dlx_quality')
        });
        persist();
      }
      if (!state.data[state.activeProfileId]) {
        state.data[state.activeProfileId] = emptyProfileData();
      }
      return state;
    }
    function data() { return state.data[state.activeProfileId]; }

    return {
      load: load,
      getState: function () { return state; },
      replaceState: function (s) { state = s; persist(); },
      onChange: function (fn) { listeners.push(fn); },
      setPersistHook: function (fn) { onPersist = fn; },
      activeProfile: function () {
        return state.profiles.filter(function (p) { return p.id === state.activeProfileId; })[0]
          || state.profiles[0];
      },
      profiles: function () { return state.profiles; },
      selectProfile: function (id) {
        if (state.profiles.some(function (p) { return p.id === id; })) {
          state.activeProfileId = id;
          if (!state.data[id]) state.data[id] = emptyProfileData();
          persist();
        }
      },
      addProfile: function (name, avatar, photo) {
        if (state.profiles.length >= 6) return null;
        var p = { id: uid('prof'), name: name || 'Perfil', avatar: avatar || '🎬',
                  photo: photo || '', createdAt: now() };
        state.profiles.push(p); state.data[p.id] = emptyProfileData(); persist();
        return p;
      },
      ensureGoogleProfile: function (name, photo) {
        var p = this.activeProfile();
        if (photo && !p.photo) { p.photo = photo; }
        if (name && (p.name === 'Oseias' || p.name === 'Perfil')) { /* mantém nome do dono */ }
        persist();
        return p;
      },
      /* favoritos / minha lista */
      isFavorite: function (u) { return data().favorites.indexOf(u) !== -1; },
      toggleFavorite: function (u) {
        var d = data(), i = d.favorites.indexOf(u);
        if (i === -1) d.favorites.unshift(u); else d.favorites.splice(i, 1);
        persist(); return i === -1;
      },
      favorites: function () { return data().favorites.slice(); },
      /* histórico */
      addHistory: function (u, epIdx) {
        var d = data();
        d.history = d.history.filter(function (h) { return h.uid !== u; });
        d.history.unshift({ uid: u, epIdx: epIdx || 0, ts: now() });
        d.history = d.history.slice(0, 120); persist();
      },
      history: function () { return data().history.slice(); },
      clearHistory: function () { data().history = []; persist(); },
      /* progresso por episódio */
      saveProgress: function (u, epIdx, t, dur, done) {
        var d = data();
        var p = d.progress[u] || { epIdx: epIdx, lastWatched: now(), finished: false, episodes: {} };
        p.epIdx = epIdx; p.lastWatched = now();
        p.episodes = p.episodes || {};
        var prev = p.episodes[epIdx] || {};
        p.episodes[epIdx] = {
          t: Math.max(0, Math.floor(t || 0)),
          dur: Math.floor(dur || prev.dur || 0),
          done: !!done || !!prev.done && (t || 0) >= (prev.t || 0),
          updatedAt: now()
        };
        if (done) p.episodes[epIdx].done = true;
        delete d.removedContinue[u];
        d.progress[u] = p; persist();
      },
      markFinished: function (u, totalEps) {
        var d = data(); var p = d.progress[u];
        if (!p) return;
        p.finished = true; p.lastWatched = now(); persist();
      },
      progressOf: function (u) { return data().progress[u] || null; },
      episodeProgress: function (u, epIdx) {
        var p = data().progress[u];
        return p && p.episodes ? (p.episodes[epIdx] || null) : null;
      },
      resumeTime: function (u, epIdx) {
        var e = this.episodeProgress(u, epIdx);
        if (!e || e.done) return 0;
        if (e.dur && e.t / e.dur > 0.95) return 0;
        return e.t > 5 ? e.t : 0;
      },
      continueList: function () {
        var d = data();
        return Object.keys(d.progress)
          .filter(function (u) { return !d.progress[u].finished && !d.removedContinue[u]; })
          .map(function (u) { return { uid: u, prog: d.progress[u] }; })
          .sort(function (a, b) { return b.prog.lastWatched - a.prog.lastWatched; })
          .slice(0, 20);
      },
      removeFromContinue: function (u) {
        data().removedContinue[u] = now(); persist();
      },
      /* avaliações */
      rating: function (u) { return data().ratings[u] || 0; },
      setRating: function (u, stars) { data().ratings[u] = stars; persist(); },
      /* ajustes */
      settings: function () { return state.settings; },
      setSetting: function (k, v) { state.settings[k] = v; persist(); },
      exportBackup: function () { return JSON.stringify(state, null, 2); },
      importBackup: function (json) {
        var s = JSON.parse(json);
        if (!s || s.version !== 3) throw new Error('Backup inválido');
        state = mergeStates(state, s); persist();
      }
    };
  }

  var api = { V3_KEY: V3_KEY, emptyState: emptyState, emptyProfileData: emptyProfileData,
              migrateLegacy: migrateLegacy, mergeStates: mergeStates, createStore: createStore };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.DLXStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
