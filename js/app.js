/* ================================================================
   DramaLuxe v3 — app.js (Pacote C: organização Opção C)
   Abas Séries/Filmes/Shorts/Minha Lista, destaque, fileiras,
   detalhe com episódios, busca sem acento, menu do perfil.
================================================================ */
(function () {
  'use strict';
  var store = DLXStore.createStore(window.localStorage);
  store.load();

  /* ── catálogo normalizado ─────────────────────────────────────── */
  function normEp(ep) {
    return typeof ep === 'string' ? { platform: 'youtube', id: ep } : ep;
  }
  function isShort(t) { return /^mini-/.test(t.key || '') || /\[Mini/.test(t.title); }
  function isVertical(t) { return isShort(t) && !/16:9/.test(t.desc); }
  var TITLES = [];
  (CATALOG.series || []).forEach(function (t) {
    TITLES.push(Object.assign({}, t, {
      uid: 'series_' + t.key, type: 'series',
      episodes: (t.episodes || []).map(normEp),
      short: isShort(t), vertical: isVertical(t)
    }));
  });
  (CATALOG.movies || []).forEach(function (t) {
    TITLES.push(Object.assign({}, t, {
      key: 'movie-' + t.id, uid: 'movie_' + t.id, type: 'movie',
      episodes: [{ platform: t.platform || 'youtube', id: t.id }],
      short: false, vertical: false
    }));
  });
  var BY_UID = {};
  TITLES.forEach(function (t) { BY_UID[t.uid] = t; });

  var REGION = { 'c-drama': 'Chinês', 'k-drama': 'Coreano', 'j-drama': 'Japonês',
                 'thai-drama': 'Tailandês', 'i-drama': 'Indiano' };
  var GENRE = { romance: 'Romance', fantasy: 'Fantasia', action: 'Ação', comedy: 'Comédia' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plain(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function cleanTitle(t) { return t.title.replace(/^\[Mini\]\s*/, ''); }
  function meta(t) {
    var parts = [];
    if (t.year) parts.push(t.year);
    parts.push(REGION[t.region] || t.region);
    parts.push(t.audio === 'dubbed' ? 'Dublado' : 'Legendado');
    if (t.type === 'series' && !t.short) parts.push(t.episodes.length + ' eps');
    if (t.short) parts.push(t.vertical ? 'Short 9:16' : 'Short 16:9');
    return parts.join(' · ');
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  /* ── cards ────────────────────────────────────────────────────── */
  function progressBar(t) {
    var p = store.progressOf(t.uid);
    if (!p) return '';
    var e = (p.episodes || {})[p.epIdx];
    if (!e || !e.dur) return '';
    var pct = Math.min(100, Math.round(e.t / e.dur * 100));
    return pct > 0 && pct < 100 ? '<div class="progressbar"><i style="width:' + pct + '%"></i></div>' : '';
  }
  function card(t, opts) {
    opts = opts || {};
    var sub = opts.sub || meta(t);
    var inner =
      '<button class="card' + (t.vertical ? ' vertical' : '') + '" data-open="' + t.uid + '">' +
        '<span class="thumb"><img loading="lazy" src="' + esc(t.thumb) + '" alt="">' +
          '<span class="tag">' + (t.audio === 'dubbed' ? 'Dublado' : 'Legendado') + '</span>' +
          '<span class="play">▶</span></span>' +
        '<h3>' + esc(cleanTitle(t)) + '</h3><p class="sub">' + esc(sub) + '</p>' +
        progressBar(t) +
      '</button>';
    if (opts.removable) {
      inner = '<span class="card-wrap">' + inner +
        '<button class="card-remove" data-remove-continue="' + t.uid +
        '" aria-label="Remover do continuar assistindo">✕</button></span>';
    }
    return inner;
  }
  function row(title, list, opts) {
    if (!list.length) return '';
    opts = opts || {};
    return '<section class="row"><h2>' + esc(title) +
      (opts.small ? ' <small>' + esc(opts.small) + '</small>' : '') + '</h2>' +
      '<div class="rail">' + list.map(function (t) { return card(t, opts.cardOpts); }).join('') +
      '</div></section>';
  }
  function byKeywords(words) {
    return TITLES.filter(function (t) {
      var hay = plain(t.title + ' ' + t.desc + ' ' + (t.titleOriginal || ''));
      return words.some(function (w) { return hay.indexOf(w) !== -1; });
    });
  }

  /* ── telas ────────────────────────────────────────────────────── */
  var view = 'home', detailUid = null, shortsFilter = 'all';
  var app = document.getElementById('app');

  function hero() {
    var feat = (CATALOG.featured || []).map(function (k) { return BY_UID['series_' + k]; })
      .filter(Boolean);
    var t = feat[new Date().getDate() % Math.max(1, feat.length)] || TITLES[0];
    if (!t) return '';
    var p = store.progressOf(t.uid);
    return '<section class="hero"><img class="bg" src="' + esc(t.thumb) + '" alt="">' +
      '<div class="hero-body"><span class="badge">Destaque</span>' +
      '<h1>' + esc(cleanTitle(t)) + '</h1><p class="meta">' + esc(meta(t)) +
      (t.rating ? ' · ★ ' + esc(t.rating) : '') + '</p><p>' + esc(t.desc) + '</p>' +
      '<div class="hero-actions">' +
      '<button class="btn btn-primary" data-play="' + t.uid + '">▶ ' +
        (p ? 'Continuar EP ' + (p.epIdx + 1) : 'Assistir') + '</button>' +
      '<button class="btn btn-ghost" data-fav="' + t.uid + '">' +
        (store.isFavorite(t.uid) ? '✓ Na Minha Lista' : '+ Minha Lista') + '</button>' +
      '<button class="btn btn-ghost" data-open="' + t.uid + '">Detalhes</button>' +
      '</div></div></section>';
  }

  function continueRow() {
    var list = store.continueList().map(function (c) {
      var t = BY_UID[c.uid]; if (!t) return null;
      var e = (c.prog.episodes || {})[c.prog.epIdx] || {};
      var left = e.dur && e.t ? Math.max(1, Math.round((e.dur - e.t) / 60)) : 0;
      var sub = (t.type === 'movie' ? 'Filme' : 'EP ' + (c.prog.epIdx + 1) + ' de ' + t.episodes.length) +
        (left ? ' · faltam ' + left + ' min' : '');
      return { t: t, sub: sub };
    }).filter(Boolean);
    if (!list.length) return '';
    return '<section class="row"><h2>Continuar assistindo</h2><div class="rail">' +
      list.map(function (x) { return card(x.t, { sub: x.sub, removable: true }); }).join('') +
      '</div></section>';
  }

  function becauseRow() {
    var hist = store.history();
    if (!hist.length) return '';
    var last = BY_UID[hist[0].uid];
    if (!last) return '';
    var sim = TITLES.filter(function (t) {
      return t.uid !== last.uid && (t.genre === last.genre || t.region === last.region);
    }).slice(0, 14);
    return row('Porque você assistiu ' + cleanTitle(last), sim);
  }

  function home() {
    var series = TITLES.filter(function (t) { return t.type === 'series' && !t.short; });
    var shorts = TITLES.filter(function (t) { return t.short; });
    var favs = store.favorites().map(function (u) { return BY_UID[u]; }).filter(Boolean);
    app.innerHTML = hero() + continueRow() +
      row('Minha Lista', favs) +
      row('Shorts verticais', shorts.filter(function (t) { return t.vertical; }),
          { small: '9:16 dublados' }) +
      row('Dublados completos', TITLES.filter(function (t) {
        return t.audio === 'dubbed' && !t.short; })) +
      row('Romance e CEO / riqueza', byKeywords(['ceo', 'bilionari', 'herdeiro', 'presidente', 'romance'])
        .filter(function (t) { return !t.short; }).slice(0, 16)) +
      row('Sistema e transmigração', byKeywords(['sistema', 'transmigr', 'renasc', 'reencarn'])) +
      row('Cultivo e fantasia', byKeywords(['cultivo', 'imortal', 'seita', 'xianxia'])) +
      row('Ação e guerras', TITLES.filter(function (t) { return t.genre === 'action'; })) +
      row('Comédia', TITLES.filter(function (t) { return t.genre === 'comedy'; })) +
      row('Shorts horizontais', shorts.filter(function (t) { return !t.vertical; }),
          { small: '16:9' }) +
      row('Recém-adicionados', TITLES.slice(-16).reverse()) +
      becauseRow() +
      row('Todas as séries', series);
  }

  function gridPage(title, sub, list, extra) {
    app.innerHTML = '<h1 class="page-title">' + esc(title) + '</h1>' +
      '<p class="page-sub">' + esc(sub) + '</p>' + (extra || '') +
      (list.length
        ? '<div class="grid">' + list.map(function (t) { return card(t); }).join('') + '</div>'
        : '<div class="empty"><div class="big">🎬</div>Nada por aqui ainda.</div>');
  }

  function render() {
    document.querySelectorAll('[data-nav]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-nav') === view);
    });
    if (view === 'home') home();
    else if (view === 'series') gridPage('Séries', 'Doramas completos e parciais, dublados e legendados',
      TITLES.filter(function (t) { return t.type === 'series' && !t.short; }));
    else if (view === 'movies') gridPage('Filmes', 'Filmes completos dublados',
      TITLES.filter(function (t) { return t.type === 'movie'; }));
    else if (view === 'shorts') {
      var chips = '<div class="chips">' +
        [['all', 'Todos'], ['vertical', 'Verticais 9:16'], ['horizontal', 'Horizontais 16:9']]
          .map(function (c) {
            return '<button class="chip' + (shortsFilter === c[0] ? ' active' : '') +
              '" data-shorts-filter="' + c[0] + '">' + c[1] + '</button>';
          }).join('') + '</div>';
      var list = TITLES.filter(function (t) {
        return t.short && (shortsFilter === 'all' ||
          (shortsFilter === 'vertical') === t.vertical);
      });
      gridPage('Shorts', 'Mini-doramas completos: sistema, CEO, vingança e mais', list, chips);
    }
    else if (view === 'mylist') {
      var favs = store.favorites().map(function (u) { return BY_UID[u]; }).filter(Boolean);
      var hist = store.history().map(function (h) { return BY_UID[h.uid]; }).filter(Boolean);
      app.innerHTML = '<h1 class="page-title">Minha Lista</h1>' +
        '<p class="page-sub">Favoritos e histórico de ' + esc(store.activeProfile().name) + '</p>' +
        (favs.length ? '<div class="grid">' + favs.map(function (t) { return card(t); }).join('') + '</div>'
          : '<div class="empty"><div class="big">🔖</div>Toque em “+ Minha Lista” num título para guardar aqui.</div>') +
        row('Histórico', hist) +
        (hist.length ? '<p style="padding:8px 18px"><button class="btn btn-ghost" id="clear-history">Limpar histórico</button></p>' : '');
      var ch = document.getElementById('clear-history');
      if (ch) ch.onclick = function () { store.clearHistory(); render(); };
    }
    else if (view === 'detail') detail(detailUid);
    window.scrollTo(0, 0);
  }

  function detail(uid) {
    var t = BY_UID[uid];
    if (!t) { view = 'home'; render(); return; }
    var p = store.progressOf(uid);
    var rating = store.rating(uid);
    var eps = t.episodes.map(function (ep, i) {
      var e = store.episodeProgress(uid, i);
      var pct = e && e.dur ? Math.min(100, Math.round(e.t / e.dur * 100)) : 0;
      var thumb = ep.platform === 'youtube'
        ? 'https://img.youtube.com/vi/' + ep.id + '/mqdefault.jpg' : t.thumb;
      return '<button class="ep" data-play-ep="' + i + '">' +
        '<img src="' + esc(thumb) + '" alt="" width="86" height="48" loading="lazy" ' +
          'style="border-radius:8px;object-fit:cover">' +
        '<span class="n">EP ' + (i + 1) + '</span><span class="info">' +
          (t.short ? 'Completo' : 'Episódio ' + (i + 1)) +
          '<small>' + (e && e.done ? 'Assistido' : e && e.t > 5
            ? 'Parou em ' + DLXPlayer.fmt(e.t) : 'Não assistido') + '</small>' +
          (pct && pct < 100 ? '<span class="progressbar"><i style="width:' + pct + '%"></i></span>' : '') +
        '</span>' + (e && e.done ? '<span class="done">✓</span>' : '<span>▶</span>') + '</button>';
    }).join('');
    var sim = TITLES.filter(function (x) {
      return x.uid !== uid && x.genre === t.genre && x.short === t.short;
    }).slice(0, 12);
    app.innerHTML =
      '<section class="detail-hero"><img class="bg" src="' + esc(t.thumb) + '" alt=""></section>' +
      '<div class="detail-body"><span class="badge">' +
        (t.short ? 'Short' : t.type === 'movie' ? 'Filme' : 'Série') + '</span>' +
      '<h1>' + esc(cleanTitle(t)) + '</h1>' +
      '<p class="meta-line">' + esc(meta(t)) + ' · ' + esc(GENRE[t.genre] || t.genre) +
        (t.rating ? ' · ★ ' + esc(t.rating) : '') + '</p>' +
      (t.cast ? '<p class="cast">Elenco: ' + esc(t.cast) + '</p>' : '') +
      '<p class="desc">' + esc(t.desc) + '</p>' +
      '<div class="detail-actions">' +
        '<button class="btn btn-primary" data-play="' + uid + '">▶ ' +
          (p && !p.finished ? 'Continuar EP ' + (p.epIdx + 1) + ' de onde parou' : 'Assistir') + '</button>' +
        '<button class="btn btn-ghost" data-fav="' + uid + '">' +
          (store.isFavorite(uid) ? '✓ Na Minha Lista' : '+ Minha Lista') + '</button>' +
      '</div>' +
      '<div class="stars" aria-label="Sua avaliação">' +
        [1, 2, 3, 4, 5].map(function (n) {
          return '<button data-rate="' + n + '" class="' + (n <= rating ? 'on' : '') + '">★</button>';
        }).join('') + '</div></div>' +
      '<h2 style="padding:14px 18px 4px">Episódios</h2><div class="ep-list">' + eps + '</div>' +
      row('Títulos parecidos', sim);
  }

  /* ── reprodução ───────────────────────────────────────────────── */
  function play(uid, epIdx) {
    var t = BY_UID[uid]; if (!t) return;
    var p = store.progressOf(uid);
    if (epIdx == null) epIdx = p && !p.finished ? p.epIdx : 0;
    epIdx = Math.max(0, Math.min(epIdx, t.episodes.length - 1));
    var ep = t.episodes[epIdx];
    store.addHistory(uid, epIdx);
    DLXPlayer.open({
      title: cleanTitle(t),
      epLabel: t.type === 'movie' ? 'Filme' : 'Episódio ' + (epIdx + 1) + ' de ' + t.episodes.length,
      platform: ep.platform, id: ep.id,
      startAt: store.resumeTime(uid, epIdx),
      vertical: t.vertical,
      quality: store.settings().quality,
      autoplayNext: store.settings().autoplayNext,
      hasPrev: epIdx > 0, hasNext: epIdx < t.episodes.length - 1,
      onQuality: function (q) { store.setSetting('quality', q); },
      onProgress: function (sec, dur, done) {
        store.saveProgress(uid, epIdx, sec, dur, done);
        if (done && epIdx >= t.episodes.length - 1) store.markFinished(uid, t.episodes.length);
      },
      onNavigate: function (dir) { play(uid, epIdx + dir); },
      onEndedNoNext: function () { toast('Você terminou ' + cleanTitle(t) + ' 🎉'); },
      onClose: function () { render(); }
    });
  }

  /* ── busca sem acento ─────────────────────────────────────────── */
  var searchbar = document.getElementById('searchbar');
  var searchInput = document.getElementById('search-input');
  function toggleSearch(open) {
    searchbar.hidden = !open;
    if (open) searchInput.focus();
    else if (view === 'search') { view = 'home'; render(); }
  }
  searchInput.addEventListener('input', function () {
    var q = plain(searchInput.value.trim());
    if (!q) { view = 'home'; render(); return; }
    view = 'search';
    var list = TITLES.filter(function (t) {
      var hay = plain([t.title, t.titleOriginal, t.cast, t.desc,
        REGION[t.region], GENRE[t.genre], t.audio === 'dubbed' ? 'dublado' : 'legendado',
        t.short ? 'short mini' : ''].join(' '));
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
    });
    gridPage('Busca', list.length + ' resultado(s) para “' + searchInput.value.trim() + '”', list);
  });

  /* ── perfil / conta ───────────────────────────────────────────── */
  var sheetRoot = document.getElementById('sheet-root');
  function closeSheet() { sheetRoot.innerHTML = ''; }
  function sheet(html) {
    sheetRoot.innerHTML = '<div class="sheet-back"><div class="sheet">' + html + '</div></div>';
    sheetRoot.querySelector('.sheet-back').addEventListener('click', function (e) {
      if (e.target === e.currentTarget) closeSheet();
    });
  }
  function avatarHtml(p) {
    return p.photo ? '<img src="' + esc(p.photo) + '" alt="">' : esc(p.avatar || '👑');
  }
  function refreshTop() {
    var p = store.activeProfile();
    document.getElementById('btn-profile').innerHTML = avatarHtml(p);
    var user = DLXAuth.user();
    document.getElementById('btn-google').hidden = !!user;
  }
  function syncText() {
    var s = DLXAuth.syncState(), user = DLXAuth.user();
    if (user && s === 'sincronizado') return '☁️ Sincronizado com ' + (user.email || 'Google');
    if (user && s === 'sincronizando') return '☁️ Sincronizando…';
    if (user) return '⚠️ Logado, mas a sincronização ainda não foi ativada no Firebase — dados só neste aparelho por enquanto.';
    return 'Dados salvos neste aparelho. Entre com Google para sincronizar.';
  }
  function profileSheet() {
    var user = DLXAuth.user();
    var profs = store.profiles().map(function (p) {
      return '<button class="menu-item" data-profile="' + p.id + '">' +
        '<span class="ava">' + avatarHtml(p) + '</span><span>' + esc(p.name) +
        '<small>' + (p.id === store.activeProfile().id ? 'Perfil atual' : 'Trocar para este perfil') +
        '</small></span></button>';
    }).join('');
    sheet('<h2>Quem está assistindo?</h2>' + profs +
      (store.profiles().length < 6
        ? '<button class="menu-item" id="add-profile"><span class="ava">＋</span><span>Adicionar perfil</span></button>' : '') +
      '<hr style="border-color:var(--line);margin:14px 0">' +
      '<p style="color:var(--muted);margin-bottom:10px">' + esc(syncText()) + '</p>' +
      (user
        ? '<button class="menu-item" id="sign-out"><span class="ava">↩</span><span>Sair da conta Google<small>' +
            esc(user.email || '') + '</small></span></button>'
        : '<button class="menu-item" id="sign-in"><span class="ava">G</span><span>Entrar com Google<small>Sincroniza favoritos, histórico e progresso</small></span></button>') +
      '<button class="menu-item" id="backup"><span class="ava">💾</span><span>Backup dos meus dados<small>Exportar / importar JSON</small></span></button>' +
      '<label class="menu-item"><span class="ava">⏭</span><span>Próximo episódio automático</span>' +
        '<input type="checkbox" id="autoplay-next" style="margin-left:auto;width:22px;height:22px" ' +
        (store.settings().autoplayNext ? 'checked' : '') + '></label>');
    sheetRoot.querySelectorAll('[data-profile]').forEach(function (b) {
      b.onclick = function () {
        store.selectProfile(b.getAttribute('data-profile'));
        closeSheet(); refreshTop(); render();
        toast('Perfil: ' + store.activeProfile().name);
      };
    });
    var add = document.getElementById('add-profile');
    if (add) add.onclick = addProfileSheet;
    var si = document.getElementById('sign-in');
    if (si) si.onclick = doSignIn;
    var so = document.getElementById('sign-out');
    if (so) so.onclick = function () {
      DLXAuth.signOut().then(function () { closeSheet(); refreshTop(); toast('Você saiu. Os dados continuam neste aparelho.'); });
    };
    document.getElementById('backup').onclick = backupSheet;
    document.getElementById('autoplay-next').onchange = function (e) {
      store.setSetting('autoplayNext', e.target.checked);
    };
  }
  function addProfileSheet() {
    var avas = ['🎬', '👑', '🌸', '🐉', '⭐', '🍿', '🦊', '🌙'];
    var sel = avas[0];
    sheet('<h2>Novo perfil</h2><input type="text" id="new-profile-name" placeholder="Nome do perfil" maxlength="24">' +
      '<div class="ava-pick">' + avas.map(function (a, i) {
        return '<button data-ava="' + a + '" class="' + (i === 0 ? 'sel' : '') + '">' + a + '</button>';
      }).join('') + '</div>' +
      '<button class="btn btn-primary" id="create-profile" style="width:100%;justify-content:center">Criar perfil</button>');
    sheetRoot.querySelectorAll('[data-ava]').forEach(function (b) {
      b.onclick = function () {
        sel = b.getAttribute('data-ava');
        sheetRoot.querySelectorAll('[data-ava]').forEach(function (x) { x.classList.remove('sel'); });
        b.classList.add('sel');
      };
    });
    document.getElementById('create-profile').onclick = function () {
      var name = document.getElementById('new-profile-name').value.trim() || 'Perfil';
      var p = store.addProfile(name, sel);
      if (p) { store.selectProfile(p.id); closeSheet(); refreshTop(); render(); }
    };
  }
  function backupSheet() {
    sheet('<h2>Backup</h2><p style="color:var(--muted);margin-bottom:12px">' +
      'Guarde um arquivo com favoritos, histórico, progresso e perfis. Importar mescla sem apagar o atual.</p>' +
      '<button class="btn btn-primary" id="export-backup" style="width:100%;justify-content:center;margin-bottom:10px">Exportar backup</button>' +
      '<label class="btn btn-ghost" style="width:100%;justify-content:center">Importar backup' +
      '<input type="file" id="import-backup" accept="application/json" hidden></label>');
    document.getElementById('export-backup').onclick = function () {
      var blob = new Blob([store.exportBackup()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'dramaluxe-backup.json'; a.click();
      URL.revokeObjectURL(a.href);
    };
    document.getElementById('import-backup').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.text().then(function (txt) {
        try { store.importBackup(txt); closeSheet(); refreshTop(); render(); toast('Backup importado ✓'); }
        catch (err) { toast('Arquivo inválido.'); }
      });
    };
  }
  function doSignIn() {
    DLXAuth.signIn().catch(function (err) { toast(err.message); });
  }

  /* ── eventos globais ──────────────────────────────────────────── */
  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) {
      var v = nav.getAttribute('data-nav');
      if (v === 'search') { toggleSearch(true); return; }
      if (v === 'profile') { profileSheet(); return; }
      view = v; toggleSearch(false); render(); return;
    }
    var open = e.target.closest('[data-open]');
    if (open) { detailUid = open.getAttribute('data-open'); view = 'detail'; render(); return; }
    var playBtn = e.target.closest('[data-play]');
    if (playBtn) { play(playBtn.getAttribute('data-play')); return; }
    var epBtn = e.target.closest('[data-play-ep]');
    if (epBtn) { play(detailUid, parseInt(epBtn.getAttribute('data-play-ep'), 10)); return; }
    var fav = e.target.closest('[data-fav]');
    if (fav) {
      var added = store.toggleFavorite(fav.getAttribute('data-fav'));
      toast(added ? 'Adicionado à Minha Lista 🔖' : 'Removido da Minha Lista');
      render(); return;
    }
    var rem = e.target.closest('[data-remove-continue]');
    if (rem) { store.removeFromContinue(rem.getAttribute('data-remove-continue')); render(); return; }
    var rate = e.target.closest('[data-rate]');
    if (rate) { store.setRating(detailUid, parseInt(rate.getAttribute('data-rate'), 10)); render(); return; }
    var sf = e.target.closest('[data-shorts-filter]');
    if (sf) { shortsFilter = sf.getAttribute('data-shorts-filter'); render(); }
  });
  document.getElementById('btn-search').onclick = function () { toggleSearch(searchbar.hidden); };
  document.getElementById('btn-search-close').onclick = function () { toggleSearch(false); };
  document.getElementById('btn-profile').onclick = profileSheet;
  document.getElementById('btn-google').onclick = doSignIn;

  /* ── início ───────────────────────────────────────────────────── */
  refreshTop(); render();
  DLXAuth.onSync(function () {
    document.getElementById('sync-line').textContent = syncText();
    refreshTop();
  });
  DLXAuth.init(store).then(function (user) {
    refreshTop();
    document.getElementById('sync-line').textContent = syncText();
    if (user) {
      store.ensureGoogleProfile(user.displayName, user.photoURL);
      refreshTop(); render();
    }
  });
  store.onChange(function () { /* persistência/sync cuidam do resto */ });
})();
