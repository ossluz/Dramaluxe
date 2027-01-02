/* ================================================================
   DramaLuxe v3 — app.js
   Abertura animada → login (se não logado) → Quem está assistindo?
   → seções sem misturar (Doramas/Animes/Filmes/Séries/Shorts/
   Minha Lista), perfis com faixa etária e painel do responsável.
================================================================ */
(function () {
  'use strict';
  window.DLX_VERSION = '20270102-21'; // marcador anti-mistura de versões
  var store = DLXStore.createStore(window.localStorage);
  store.load();

  /* ── catálogo normalizado ─────────────────────────────────────── */
  function normEp(ep) {
    if (typeof ep === 'string') return { platform: 'youtube', id: ep };
    /* Objeto sem platform é YouTube: sem isto ele caía no embed
       reserva do TokyVideo com ID do YouTube e abria tela branca. */
    return ep && ep.platform ? ep : Object.assign({}, ep, { platform: 'youtube' });
  }
  function epNumber(t, i) {
    var ep = (t.episodes || [])[i] || {};
    return ep.number || (i + 1);
  }
  function epName(t, i) {
    var ep = (t.episodes || [])[i] || {};
    return ep.label || ('Episódio ' + epNumber(t, i));
  }
  function isShort(t) { return /^mini-/.test(t.key || '') || /\[Mini/.test(t.title); }
  function isVertical(t) { return isShort(t) && !/16:9/.test(t.desc); }
  var TITLES = [];
  function addSeries(t, defaultSection) {
    var sh = isShort(t);
    var sec = t.secao || (sh ? 'shorts' : defaultSection);
    TITLES.push(Object.assign({}, t, {
      uid: 'series_' + t.key, type: 'series',
      episodes: (t.episodes || []).map(normEp),
      short: sh, vertical: isVertical(t),
      secao: sec, idade: DLXStore.effectiveAge(Object.assign({}, t, { secao: sec })),
      animeTipo: sec === 'animes' ? DLXStore.animeType(t) : null
    }));
  }
  (CATALOG.series || []).forEach(function (t) { addSeries(t, 'doramas'); });
  (CATALOG.animes || []).forEach(function (t) { addSeries(t, 'animes'); });
  (CATALOG.desenhos || []).forEach(function (t) { addSeries(t, 'desenhos'); });
  (CATALOG.tokusatsu || []).forEach(function (t) { addSeries(t, 'tokusatsu'); });
  (CATALOG.movies || []).forEach(function (t) {
    TITLES.push(Object.assign({}, t, {
      key: 'movie-' + t.id, uid: 'movie_' + t.id, type: 'movie',
      episodes: [{ platform: t.platform || 'youtube', id: t.id }],
      short: false, vertical: false,
      secao: t.secao || 'filmes', idade: DLXStore.effectiveAge(t),
      animeTipo: t.secao === 'animes'
        ? DLXStore.animeType(Object.assign({}, t, { type: 'movie' })) : null
    }));
  });
  var BY_UID = {};
  TITLES.forEach(function (t) { BY_UID[t.uid] = t; });

  var REGION = { 'c-drama': 'Chinês', 'k-drama': 'Coreano', 'j-drama': 'Japonês',
                 'thai-drama': 'Tailandês', 'i-drama': 'Indiano',
                 'j-anime': 'Anime japonês', 'c-anime': 'Donghua chinês',
                 'br-anime': 'Desenho brasileiro', 'kids': 'Infantil',
                 'j-tokusatsu': 'Tokusatsu japonês', 'turca': 'Novela turca',
                 'brasileira': 'Brasileira', 'ocidental': 'Ocidental' };
  var GENRE = { romance: 'Romance', fantasy: 'Fantasia', action: 'Ação', comedy: 'Comédia',
                kids: 'Infantil', cultivo: 'Cultivo', sistema: 'Sistema', drama: 'Drama',
                musica: 'Música e dança', culinaria: 'Culinária',
                acao: 'Ação', comedia: 'Comédia', infantil: 'Infantil',
                infantojuvenil: 'Infantojuvenil', ficcao: 'Ficção',
                documentario: 'Documentário' };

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
    parts.push(t.audio === 'dubbed' ? 'Dublado' : (t.audio === 'spanish' ? 'Espanhol — exceção' : 'Legendado'));
    if (t.type === 'series' && !t.short) parts.push(t.episodes.length + ' eps');
    if (t.short) parts.push(t.vertical ? 'Short 9:16' : 'Short 16:9');
    if (t.short && t.vertical && t.audio === 'dubbed') parts.push('dublagem IA');
    if (t.short && !t.vertical) parts.push('pessoas reais');
    return parts.join(' · ');
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  /* ── aparelho: perfil lembrado, convidado, som da abertura ───── */
  var DEVICE_KEY = 'dlx_device_v1';
  var device = {};
  try { device = JSON.parse(window.localStorage.getItem(DEVICE_KEY) || '{}'); } catch (e) {}
  function saveDevice() {
    try { window.localStorage.setItem(DEVICE_KEY, JSON.stringify(device)); } catch (e) {}
  }
  function profile() { return store.activeProfile(); }
  function isKids() { return profile().ageBand === 'crianca8'; }
  function isMinor() { return profile().ageBand !== 'adulto'; }
  function visible(t) { return DLXStore.canWatch(profile(), t); }
  function visibleTitles() { return TITLES.filter(visible); }
  function sectionTitles(sec) {
    return visibleTitles().filter(function (t) { return t.secao === sec; });
  }
  var SECTIONS = [
    { id: 'doramas', label: 'Doramas', icon: '🎭' },
    { id: 'shorts', label: 'Shorts', icon: '📱' },
    { id: 'animes', label: 'Animes', icon: '🌸' },
    { id: 'tokusatsu', label: 'Tokusatsu', icon: '🦸' },
    { id: 'desenhos', label: 'Desenhos', icon: '🧸' },
    { id: 'filmes', label: 'Filmes', icon: '🎬' },
    { id: 'series', label: 'Séries', icon: '📺' },
    { id: 'mylist', label: 'Minha Lista', icon: '🔖' }
  ];
  function allowedSections() {
    if (isKids()) return SECTIONS.filter(function (x) {
      return ['desenhos', 'animes', 'filmes', 'mylist'].indexOf(x.id) !== -1;
    });
    return SECTIONS;
  }
  function defaultView() { return isKids() ? 'kids' : 'doramas'; }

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
        '<span class="thumb">' +
          (t.vertical ? '<span class="thumb-blur" style="background-image:url(\'' + esc(t.thumb) + '\')"></span>' : '') +
          '<img loading="lazy" src="' + esc(t.thumb) + '" alt="">' +
          '<span class="tag">' + (t.audio === 'dubbed' ? 'Dublado' : (t.audio === 'spanish' ? 'Espanhol' : 'Legendado')) + '</span>' +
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
  function byKeywords(words, pool) {
    return (pool || visibleTitles()).filter(function (t) {
      var hay = plain(t.title + ' ' + t.desc + ' ' + (t.titleOriginal || ''));
      return words.some(function (w) { return hay.indexOf(w) !== -1; });
    });
  }

  /* ── telas ────────────────────────────────────────────────────── */
  var view = 'doramas', detailUid = null, shortsFilter = 'all', shortsCat = 'all', entered = false;
  var animeFilter = 'serie-anime';
  var app = document.getElementById('app');

  /* ── destaque (carrossel): swipe, mouse, setas, pontinhos, auto ── */
  var heroIdx = null, heroTimer = null, heroAnim = '';
  var heroSuppressClickUntil = 0, heroMouseDrag = null;
  var HERO_AUTO_MS = 7000, HERO_RESUME_MS = 10000, HERO_SWIPE_PX = 48;
  /* Trailer/prévia no destaque de cada seção (pedido do dono):
     sem trailer oficial no catálogo, a prévia é um trecho do
     episódio 1 (ou do filme), rotulada honestamente. A prévia
     entra muda e sozinha depois de um respiro, menos no perfil
     de criança/desenhos (botão), com movimento reduzido ou
     economia de dados — nesses casos só pelo botão. */
  var heroSection = 'doramas', heroIdxBySection = {}, heroPoolBySection = {};
  var heroPreviewUid = null, heroPreviewTimer = null, detailPreview = false;
  var HERO_PREVIEW_DELAY_MS = 3000;
  function previewSource(t) {
    if (!t) return null;
    if (t.trailer) {
      var tr = normEp(t.trailer);
      return { platform: tr.platform, id: tr.id, trailer: true,
               label: 'Trailer', button: '▶ Ver trailer' };
    }
    var ep = (t.episodes || [])[0];
    if (!ep || !ep.id) return null;
    return { platform: ep.platform, id: ep.id, trailer: false,
             label: t.type === 'movie' ? 'Prévia do filme · sem trailer oficial'
                                        : 'Prévia do episódio 1 · sem trailer oficial',
             button: t.type === 'movie' ? '▶ Ver prévia' : '▶ Prévia do EP 1' };
  }
  function previewEmbedUrl(src) {
    if (!src) return '';
    var id = encodeURIComponent(src.id);
    if (src.platform === 'youtube') {
      return 'https://www.youtube-nocookie.com/embed/' + id +
        '?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1&controls=1' +
        (src.trailer ? '' : '&start=15');
    }
    if (src.platform === 'vimeo') {
      return 'https://player.vimeo.com/video/' + id + '?autoplay=1&muted=1&playsinline=1';
    }
    if (src.platform === 'dailymotion') {
      return 'https://www.dailymotion.com/embed/video/' + id + '?autoplay=1&mute=1';
    }
    if (src.platform === 'tokyvideo') return 'https://www.tokyvideo.com/br/embed/' + id;
    if (src.platform === 'ok') return 'https://ok.ru/videoembed/' + id;
    if (src.platform === 'bilibili') {
      return 'https://player.bilibili.com/player.html?bvid=' + id + '&autoplay=1&muted=1';
    }
    return '';
  }
  function previewCanAutoplay(t) {
    var src = previewSource(t);
    return !!src && ['youtube', 'vimeo', 'dailymotion'].indexOf(src.platform) !== -1;
  }
  function previewFrame(t, cls) {
    var src = previewSource(t);
    if (!src) return '';
    return '<iframe class="' + cls + '" src="' + esc(previewEmbedUrl(src)) + '" ' +
      'title="' + esc(src.label + ' — ' + cleanTitle(t)) + '" ' +
      'allow="autoplay; encrypted-media; picture-in-picture; fullscreen" ' +
      'allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
      '<span class="preview-label">' + esc(src.label) + '</span>';
  }
  function featuredList(sec, pool) {
    sec = sec || heroSection || 'doramas';
    if (sec === 'doramas' && !pool) {
      return (CATALOG.featured || []).map(function (k) { return BY_UID['series_' + k]; })
        .filter(function (t) { return t && t.secao === 'doramas' && visible(t); });
    }
    var list = (pool || heroPoolBySection[sec] || sectionTitles(sec))
      .filter(function (t) { return t && visible(t) && previewSource(t); });
    if (sec === 'shorts') {
      list = list.slice().sort(function (a, b) {
        return (a.vertical ? 1 : 0) - (b.vertical ? 1 : 0);
      });
    }
    return list.slice().sort(function (a, b) {
      var ra = parseFloat(a.rating) || 0, rb = parseFloat(b.rating) || 0;
      if (sec === 'shorts' && !!a.vertical !== !!b.vertical) return a.vertical ? 1 : -1;
      return rb - ra || (b.episodes || []).length - (a.episodes || []).length;
    }).slice(0, 9);
  }
  function heroTitle(sec, pool) {
    var feat = featuredList(sec, pool);
    if (!feat.length) return null;
    var idx = heroIdxBySection[sec];
    if (idx == null || idx >= feat.length) {
      idx = new Date().getDate() % feat.length;
      heroIdxBySection[sec] = idx;
    }
    return feat[idx];
  }
  function hero(sec, pool) {
    sec = sec || 'doramas';
    heroSection = sec;
    if (pool) heroPoolBySection[sec] = pool;
    var feat = featuredList(sec, pool);
    var t = heroTitle(sec, pool);
    if (!t) return '';
    heroIdx = heroIdxBySection[sec];
    var previewing = heroPreviewUid === t.uid;
    var src = previewSource(t);
    var p = store.progressOf(t.uid);
    var art = t.hero ? t.hero + '?v=' + window.DLX_VERSION : null; // capa exclusiva, versionada
    var dots = feat.length > 1
      ? '<div class="hero-dots" role="tablist" aria-label="Destaques">' + feat.map(function (f, i) {
          return '<button type="button" role="tab" data-hero-dot="' + i + '"' +
            ' class="' + (i === heroIdx ? 'on' : '') + '"' +
            ' aria-selected="' + (i === heroIdx) + '"' +
            ' aria-label="Destaque ' + (i + 1) + ' de ' + feat.length + ': ' +
            esc(cleanTitle(f)) + '"></button>';
        }).join('') + '</div>' : '';
    var nav = feat.length > 1
      ? '<button type="button" class="hero-nav hero-prev" data-hero-nav="-1" ' +
          'aria-label="Destaque anterior">‹</button>' +
        '<button type="button" class="hero-nav hero-next" data-hero-nav="1" ' +
          'aria-label="Próximo destaque">›</button>' : '';
    var heroImg = art || t.thumb || '';
    var heroFallback = art && t.thumb
      ? ' onerror="if(this.dataset.fb){this.remove()}else{this.dataset.fb=1;this.src=\'' + esc(t.thumb) + '\';var b=this.parentNode.querySelector(\'.bg-blur\');if(b)b.src=this.src;this.closest(\'.hero\').classList.remove(\'hero-art\')}"'
      : ' onerror="this.remove()"';
    var anim = heroAnim; heroAnim = '';
    /* Arte inteira, sem corte: .hero-media tem a proporção 16:9 da capa
       (no celular ela ocupa a largura toda e o texto vai abaixo; no
       computador, arte e texto ficam lado a lado). A cópia desfocada
       (.bg-blur) só preenche as sobras quando a caixa é mais larga ou
       mais alta que 16:9 — a capa em si vai com object-fit:contain. */
    return '<section class="hero' + (art ? ' hero-art' : '') +
      (anim ? ' hero-anim-' + anim : '') + '" data-hero data-hero-section="' + sec + '" ' +
      'style="background:radial-gradient(120% 90% at 85% 10%,rgba(236,72,153,.45),transparent 55%),radial-gradient(100% 80% at 10% 0%,rgba(168,85,247,.5),transparent 60%),linear-gradient(160deg,#2a1245,#12081f 70%)" ' +
      'aria-roledescription="carrossel" aria-label="Destaques">' +
      '<div class="hero-media">' +
      (previewing ? previewFrame(t, 'hero-preview') +
        '<button type="button" class="preview-close" data-hero-preview-close ' +
        'aria-label="Fechar prévia">✕</button>'
        : (heroImg ? '<img class="bg-blur" draggable="false" aria-hidden="true" alt="" src="' +
        esc(heroImg) + '" onerror="this.remove()">' +
        '<img class="bg" draggable="false" src="' + esc(heroImg) + '" alt="' +
        (art ? esc(cleanTitle(t)) : '') + '"' + heroFallback + '>' : '')) +
      nav + '</div>' +
      '<div class="hero-body"><span class="badge">Destaque' +
        (sec !== 'doramas' ? ' · ' + esc((SECTIONS.filter(function (x) {
          return x.id === sec; })[0] || {}).label || sec) : '') + '</span>' +
      (art ? '' : '<h1>' + esc(cleanTitle(t)) + '</h1>') +
      '<p class="meta">' + esc(meta(t)) +
      (t.rating ? ' · ★ ' + esc(t.rating) : '') + '</p><p>' + esc(t.desc) + '</p>' +
      '<div class="hero-actions">' +
      '<button class="btn btn-primary" data-play="' + t.uid + '">▶ ' +
        (p ? 'Continuar EP ' + (p.epIdx + 1) : 'Assistir') + '</button>' +
      (src ? '<button class="btn btn-ghost" data-hero-trailer="' + t.uid + '">' +
        (previewing ? '■ Fechar prévia' : esc(src.button)) + '</button>' : '') +
      '<button class="btn btn-ghost" data-fav="' + t.uid + '">' +
        (store.isFavorite(t.uid) ? '✓ Na Minha Lista' : '+ Minha Lista') + '</button>' +
      '<button class="btn btn-ghost" data-open="' + t.uid + '">Detalhes</button>' +
      '</div>' + dots + '</div></section>';
  }
  function stopHeroAuto() {
    if (heroTimer) { clearTimeout(heroTimer); heroTimer = null; }
  }
  function stopHeroPreviewTimer() {
    if (heroPreviewTimer) { clearTimeout(heroPreviewTimer); heroPreviewTimer = null; }
  }
  function heroAutoPreviewAllowed() {
    if (isKids() || heroSection === 'desenhos') return false;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    var conn = navigator.connection || {};
    if (conn.saveData) return false;
    return true;
  }
  function scheduleHeroPreview() {
    stopHeroPreviewTimer();
    if (heroPreviewUid || !heroAutoPreviewAllowed()) return;
    var t = heroTitle(heroSection);
    if (!t || !previewCanAutoplay(t)) return;
    heroPreviewTimer = setTimeout(function () {
      heroPreviewTimer = null;
      var el = app.querySelector('[data-hero]');
      var rect = el ? el.getBoundingClientRect() : null;
      if (!el || document.hidden || (rect.height > 0 && rect.bottom <= 0)) return;
      var cur = heroTitle(heroSection);
      if (!cur || cur.uid !== t.uid) return;
      heroPreviewUid = cur.uid;
      stopHeroAuto(); // prévia tocando: destaque não troca sozinho
      refreshHero();
    }, HERO_PREVIEW_DELAY_MS);
  }
  function setHeroPreview(uid) {
    heroPreviewUid = uid || null;
    stopHeroPreviewTimer();
    if (heroPreviewUid) stopHeroAuto();
    refreshHero();
    if (!heroPreviewUid) { scheduleHeroAuto(HERO_RESUME_MS); scheduleHeroPreview(); }
  }
  function scheduleHeroAuto(delay) {
    stopHeroAuto();
    if (heroPreviewUid) return; // prévia tocando pausa a rotação
    if (!app.querySelector('[data-hero]') || featuredList(heroSection).length < 2) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    heroTimer = setTimeout(function () {
      heroTimer = null;
      var el = app.querySelector('[data-hero]');
      // Pausa (sem avançar) se a aba está oculta ou o destaque já saiu da tela,
      // para não trocar a capa nem empurrar a página enquanto a pessoa lê abaixo.
      var rect = el ? el.getBoundingClientRect() : null;
      if (!el || document.hidden || (rect.height > 0 && rect.bottom <= 0)) {
        scheduleHeroAuto(HERO_AUTO_MS); return;
      }
      goHero(heroIdx + 1, 'next', false);
    }, delay == null ? HERO_AUTO_MS : delay);
  }
  function refreshHero() {
    var el = app.querySelector('[data-hero]');
    if (!el) { scheduleHeroAuto(); return; }
    el.outerHTML = hero(heroSection);
    bindHero();
  }
  function goHero(idx, dir, manual) {
    var n = featuredList(heroSection).length;
    if (n < 2) return;
    heroPreviewUid = null; // trocou o destaque, a prévia troca junto
    stopHeroPreviewTimer();
    heroIdx = ((idx % n) + n) % n;
    heroIdxBySection[heroSection] = heroIdx;
    heroAnim = dir || 'next';
    refreshHero();
    scheduleHeroPreview();
    // Interagiu: a rotação pausa e só retoma depois de um respiro maior.
    scheduleHeroAuto(manual ? HERO_RESUME_MS : HERO_AUTO_MS);
  }
  function bindHero() {
    var el = app.querySelector('[data-hero]');
    if (!el || el._heroBound) return;
    el._heroBound = true;
    var startX = 0, startY = 0, tracking = false, horizontal = false, fromMouse = false;

    function begin(x, y, mouse) {
      startX = x; startY = y; tracking = true; horizontal = false; fromMouse = !!mouse;
      stopHeroAuto(); stopHeroPreviewTimer(); // pausa ao interagir
    }
    function move(x, y, e) {
      if (!tracking) return;
      var dx = x - startX, dy = y - startY;
      if (!horizontal && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        horizontal = true;
        el.classList.add('hero-dragging');
      }
      if (horizontal && e && e.cancelable) e.preventDefault(); // gesto é do carrossel, não da página
    }
    function end(x, y) {
      if (!tracking) return;
      tracking = false;
      if (fromMouse) heroMouseDrag = null;
      el.classList.remove('hero-dragging');
      var dx = x - startX, dy = y - startY;
      if (horizontal && Math.abs(dx) >= HERO_SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
        heroSuppressClickUntil = Date.now() + 600; // swipe não vira clique nos botões
        goHero(heroIdx + (dx < 0 ? 1 : -1), dx < 0 ? 'next' : 'prev', true);
      } else {
        scheduleHeroAuto(HERO_RESUME_MS); // toque/arrasto curto: retoma depois
      }
    }
    function cancel() {
      if (!tracking) return;
      tracking = false;
      el.classList.remove('hero-dragging');
      scheduleHeroAuto(HERO_RESUME_MS);
    }

    /* toque: touch-action:pan-y no CSS mantém a rolagem vertical da página */
    el.addEventListener('touchstart', function (e) {
      var t = e.changedTouches && e.changedTouches[0];
      if (t) begin(t.clientX, t.clientY, false);
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      var t = e.changedTouches && e.changedTouches[0];
      if (t) move(t.clientX, t.clientY, e);
    }, { passive: false });
    el.addEventListener('touchend', function (e) {
      var t = e.changedTouches && e.changedTouches[0];
      if (t) end(t.clientX, t.clientY); else cancel();
    }, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });

    /* mouse: arrastar (clique normal nos botões continua funcionando).
       move/up ficam no document para o arrasto terminar fora do hero,
       registrados uma única vez apontando para o gesto atual. */
    el.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      heroMouseDrag = { move: move, end: end };
      begin(e.clientX, e.clientY, true);
    });
    if (!bindHero._mouseWired) {
      bindHero._mouseWired = true;
      document.addEventListener('mousemove', function (e) {
        if (heroMouseDrag) heroMouseDrag.move(e.clientX, e.clientY, e);
      });
      document.addEventListener('mouseup', function (e) {
        if (!heroMouseDrag) return;
        var d = heroMouseDrag; heroMouseDrag = null;
        d.end(e.clientX, e.clientY);
      });
    }

    /* swipe não dispara Assistir/Minha Lista/Detalhes nem pontinho/seta */
    el.addEventListener('click', function (e) {
      if (Date.now() < heroSuppressClickUntil) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);

    el.querySelectorAll('[data-hero-trailer]').forEach(function (b) {
      b.addEventListener('click', function () {
        var uid = b.getAttribute('data-hero-trailer');
        setHeroPreview(heroPreviewUid === uid ? null : uid);
      });
    });
    el.querySelectorAll('[data-hero-preview-close]').forEach(function (b) {
      b.addEventListener('click', function () { setHeroPreview(null); });
    });
    el.querySelectorAll('[data-hero-dot]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = parseInt(b.getAttribute('data-hero-dot'), 10);
        if (i !== heroIdx) goHero(i, i > heroIdx ? 'next' : 'prev', true);
        else scheduleHeroAuto(HERO_RESUME_MS);
      });
    });
    el.querySelectorAll('[data-hero-nav]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = parseInt(b.getAttribute('data-hero-nav'), 10);
        goHero(heroIdx + d, d > 0 ? 'next' : 'prev', true);
      });
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); goHero(heroIdx + 1, 'next', true); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goHero(heroIdx - 1, 'prev', true); }
    });
    el.addEventListener('mouseenter', stopHeroAuto);
    el.addEventListener('mouseleave', function () { scheduleHeroAuto(HERO_RESUME_MS); });
    el.addEventListener('focusin', stopHeroAuto);
    el.addEventListener('focusout', function () { scheduleHeroAuto(HERO_RESUME_MS); });
  }

  function continueRow() {
    var list = store.continueList().map(function (c) {
      var t = BY_UID[c.uid]; if (!t || !visible(t)) return null;
      var e = (c.prog.episodes || {})[c.prog.epIdx] || {};
      var left = e.dur && e.t ? Math.max(1, Math.round((e.dur - e.t) / 60)) : 0;
      var sub = (t.type === 'movie' ? 'Filme' : 'EP ' + epNumber(t, c.prog.epIdx) + ' de ' + t.episodes.length) +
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
    if (!last || !visible(last)) return '';
    var sim = visibleTitles().filter(function (t) {
      return t.uid !== last.uid && (t.genre === last.genre || t.region === last.region);
    }).slice(0, 14);
    return row('Porque você assistiu ' + cleanTitle(last), sim);
  }

  function doramasHome() {
    var pool = sectionTitles('doramas');
    var favs = store.favorites().map(function (u) { return BY_UID[u]; })
      .filter(function (t) { return t && t.secao === 'doramas' && visible(t); });
    app.innerHTML = hero() + continueRow() +
      row('Minha Lista', favs) +
      row('📱 Shorts verticais 9:16', sectionTitles('shorts').filter(function (t) { return t.vertical; }),
        { small: 'mini-doramas completos · dublagem IA' }) +
      row('Shorts horizontais 16:9', sectionTitles('shorts').filter(function (t) { return !t.vertical; }),
        { small: 'pessoas reais · legendado oficial' }) +
      row('Dublados completos', pool.filter(function (t) { return t.audio === 'dubbed'; })) +
      row('Romance e CEO / riqueza', byKeywords(['ceo', 'bilionari', 'herdeiro', 'presidente', 'romance'], pool).slice(0, 16)) +
      row('Sistema e transmigração', byKeywords(['sistema', 'transmigr', 'renasc', 'reencarn'], pool)) +
      row('Cultivo e fantasia', byKeywords(['cultivo', 'imortal', 'seita', 'xianxia'], pool)) +
      row('Ação e guerras', pool.filter(function (t) { return t.genre === 'action'; })) +
      row('Comédia', pool.filter(function (t) { return t.genre === 'comedy'; })) +
      row('Música e dança', visibleTitles().filter(function (t) {
        return t.genre === 'musica' && (t.secao === 'doramas' || t.secao === 'shorts'); })) +
      row('🍳 Culinária', visibleTitles().filter(function (t) {
        return t.genre === 'culinaria' || (t.genres || []).indexOf('culinaria') !== -1; })) +
      row('Recém-adicionados', pool.slice(-16).reverse()) +
      becauseRow() +
      row('Todos os doramas', pool);
    bindHero();
    scheduleHeroAuto();
    scheduleHeroPreview();
  }

  function kidsHome() {
    var pool = visibleTitles();
    var favs = store.favorites().map(function (u) { return BY_UID[u]; })
      .filter(function (t) { return t && visible(t); });
    app.innerHTML =
      '<section class="kids-hero"><div class="kids-ava">' + avatarHtml(profile()) + '</div>' +
      '<h1>Olá, ' + esc(profile().name) + '! 🌈</h1>' +
      '<p>Escolha o que você quer assistir</p></section>' +
      hero('desenhos') +
      continueRow() +
      row('🧸 Desenhos animados', sectionTitles('desenhos')) +
      row('⭐ Liberados para você', pool) +
      row('🌸 Séries de anime', sectionTitles('animes').filter(function (t) {
        return t.animeTipo === 'serie-anime'; })) +
      row('🎬 Filmes de anime', sectionTitles('animes').filter(function (t) {
        return t.animeTipo === 'filme-anime'; })) +
      row('💿 OVA', sectionTitles('animes').filter(function (t) {
        return t.animeTipo === 'ova'; })) +
      row('🎬 Filmes', sectionTitles('filmes')) +
      row('🔖 Minha Lista', favs) +
      (pool.length ? '' :
        '<div class="empty kids-empty"><div class="big">🧸</div>' +
        'Ainda não tem nada liberado aqui.<br>Peça para um adulto liberar no painel do responsável.</div>');
    bindHero();
    scheduleHeroAuto();
  }

  function gridPage(title, sub, list, extra, emptyHtml, heroSec) {
    app.innerHTML = (heroSec ? hero(heroSec, list) : '') +
      '<h1 class="page-title">' + esc(title) + '</h1>' +
      '<p class="page-sub">' + esc(sub) + '</p>' + (extra || '') +
      (list.length
        ? '<div class="grid">' + list.map(function (t) { return card(t); }).join('') + '</div>'
        : (emptyHtml || '<div class="empty"><div class="big">🎬</div>Nada por aqui ainda.</div>'));
    if (heroSec) { bindHero(); scheduleHeroAuto(); scheduleHeroPreview(); }
  }

  function buildNav() {
    var secs = allowedSections();
    document.getElementById('tabs').innerHTML =
      (isKids() ? '<button data-nav="kids">Início</button>' : '') +
      secs.map(function (x) {
        return '<button data-nav="' + x.id + '">' + x.label + '</button>';
      }).join('');
    document.getElementById('bottomnav').innerHTML =
      '<button data-nav="' + defaultView() + '"><span>🏠</span>Início</button>' +
      secs.filter(function (x) { return x.id !== 'mylist'; }).map(function (x) {
        return '<button data-nav="' + x.id + '"><span>' + x.icon + '</span>' + x.label + '</button>';
      }).join('') +
      '<button data-nav="search"><span>🔍</span>Buscar</button>' +
      '<button data-nav="mylist"><span>🔖</span>Minha Lista</button>' +
      '<button data-nav="profile"><span>👤</span>Perfil</button>';
    document.body.classList.toggle('kids', isKids());
  }

  var lastRenderedView = null;
  function render() {
    if (!entered) return;
    if (view !== lastRenderedView) {
      heroPreviewUid = null; detailPreview = false;
      stopHeroPreviewTimer();
      lastRenderedView = view;
    }
    stopHeroAuto();
    buildNav();
    document.querySelectorAll('[data-nav]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-nav') === view);
    });
    if (view === 'kids') kidsHome();
    else if (view === 'doramas') doramasHome();
    else if (view === 'animes') {
      var animeAll = sectionTitles('animes');
      var chipsA = '<div class="chips">' +
        Object.keys(DLXStore.ANIME_TYPES).map(function (k) {
          var n = animeAll.filter(function (t) { return t.animeTipo === k; }).length;
          return '<button class="chip' + (animeFilter === k ? ' active' : '') +
            '" data-anime-filter="' + k + '">' + DLXStore.ANIME_TYPES[k] +
            (n ? ' · ' + n : '') + '</button>';
        }).join('') + '</div>';
      var subs = {
        'serie-anime': 'Séries de anime, episódio a episódio',
        'filme-anime': 'Filmes de anime completos',
        'ova': 'OVA — Original Video Animation, poucos capítulos'
      };
      gridPage('Animes', subs[animeFilter] +
        (isMinor() ? ' · liberados para a sua idade' : ''),
        animeAll.filter(function (t) { return t.animeTipo === animeFilter; }),
        chipsA,
        '<div class="empty"><div class="big">🌸</div>Nenhum título em ' +
        DLXStore.ANIME_TYPES[animeFilter] + ' ainda.<br>' +
        'Quando entrar no catálogo, aparece só nesta sub-aba, sem misturar.</div>',
        'animes');
    }
    else if (view === 'tokusatsu') gridPage('Tokusatsu',
      'Live-action japonês: heróis, monstros e robôs gigantes' +
      (isMinor() ? ' · liberados para a sua idade (a partir de 11 anos)' : ''),
      sectionTitles('tokusatsu'), '',
      '<div class="empty"><div class="big">🦸</div>Nenhum tokusatsu liberado aqui ainda.</div>',
      'tokusatsu');
    else if (view === 'desenhos') gridPage('Desenhos animados',
      'Desenho infantil, separado de anime — para até 10 anos',
      sectionTitles('desenhos'), '',
      '<div class="empty"><div class="big">🧸</div>Nenhum desenho liberado aqui ainda.</div>',
      'desenhos');
    else if (view === 'series') gridPage('Séries',
      'Séries que não são dorama nem anime, separadas aqui',
      sectionTitles('series'), '',
      '<div class="empty"><div class="big">📺</div>Nenhuma série nesta seção ainda.<br>' +
      'Os doramas ficam na aba Doramas.</div>', 'series');
    else if (view === 'filmes') gridPage('Filmes', 'Filmes completos dublados',
      sectionTitles('filmes'), '', '', 'filmes');
    else if (view === 'shorts') {
      var CATS = [['all','Todas'],['riqueza','💰 Riqueza/CEO'],['romance','❤️ Romance'],
        ['drama','🎭 Drama'],['vinganca','⚔️ Vingança'],['sistema','🖥️ Sistema'],
        ['transmigracao','🌀 Transmigração'],['cultivo','🧘 Cultivo'],
        ['artes-marciais','🥋 Artes marciais'],['acao','💥 Luta/Ação'],
        ['aventura','🗺️ Aventura'],['comedia','😂 Comédia'],
        ['culinaria','🍳 Culinária'],['musica','🎵 Música']];
      var allShorts = sectionTitles('shorts');
      var fmt = allShorts.filter(function (t) {
        return shortsFilter === 'all' || (shortsFilter === 'vertical') === t.vertical;
      });
      var chips = '<div class="chips">' +
        [['all', 'Todos'], ['vertical', 'Verticais 9:16'], ['horizontal', 'Horizontais 16:9']]
          .map(function (c) {
            return '<button class="chip' + (shortsFilter === c[0] ? ' active' : '') +
              '" data-shorts-filter="' + c[0] + '">' + c[1] + '</button>';
          }).join('') + '</div><div class="chips">' +
        CATS.map(function (c) {
          var n = c[0] === 'all' ? fmt.length
            : fmt.filter(function (t) { return (t.genres || []).indexOf(c[0]) !== -1; }).length;
          return '<button class="chip' + (shortsCat === c[0] ? ' active' : '') +
            '" data-shorts-cat="' + c[0] + '">' + c[1] + ' · ' + n + '</button>';
        }).join('') + '</div>';
      var list = fmt.filter(function (t) {
        return shortsCat === 'all' || (t.genres || []).indexOf(shortsCat) !== -1;
      });
      /* Verticais e horizontais nunca misturados na mesma grade:
         cada formato tem sua fileira uniforme (9:16 ou 16:9). */
      var verts = list.filter(function (t) { return t.vertical; });
      var hors = list.filter(function (t) { return !t.vertical; });
      app.innerHTML = hero('shorts', list) +
        '<h1 class="page-title">Shorts</h1>' +
        '<p class="page-sub">Mini-doramas completos num vídeo só. Verticais 9:16: dublagem IA. Horizontais 16:9: pessoas reais, legendado oficial.</p>' +
        chips +
        (verts.length
          ? '<section class="row"><h2>📱 Verticais 9:16 <small>' + verts.length + ' títulos</small></h2>' +
            '<div class="grid grid-vertical">' + verts.map(function (t) { return card(t); }).join('') + '</div></section>'
          : '') +
        (hors.length
          ? '<section class="row"><h2>🖥️ Horizontais 16:9 <small>' + hors.length + ' títulos</small></h2>' +
            '<div class="grid grid-horizontal">' + hors.map(function (t) { return card(t); }).join('') + '</div></section>'
          : '') +
        (!list.length ? '<div class="empty"><div class="big">📱</div>Nenhum short nesta categoria ainda.</div>' : '');
      bindHero(); scheduleHeroAuto(); scheduleHeroPreview();
    }
    else if (view === 'mylist') {
      var favs = store.favorites().map(function (u) { return BY_UID[u]; })
        .filter(function (t) { return t && visible(t); });
      var hist = store.history().map(function (h) { return BY_UID[h.uid]; })
        .filter(function (t) { return t && visible(t); });
      app.innerHTML = (favs.length ? hero('mylist', favs) : '') +
        '<h1 class="page-title">Minha Lista</h1>' +
        '<p class="page-sub">Favoritos e histórico de ' + esc(profile().name) + '</p>' +
        (favs.length ? '<div class="grid">' + favs.map(function (t) { return card(t); }).join('') + '</div>'
          : '<div class="empty"><div class="big">🔖</div>Toque em “+ Minha Lista” num título para guardar aqui.</div>') +
        row('Histórico', hist) +
        (hist.length ? '<p style="padding:8px 18px"><button class="btn btn-ghost" id="clear-history">Limpar histórico</button></p>' : '');
      var ch = document.getElementById('clear-history');
      if (ch) ch.onclick = function () { store.clearHistory(); render(); };
      if (favs.length) { bindHero(); scheduleHeroAuto(); scheduleHeroPreview(); }
    }
    else if (view === 'detail') detail(detailUid);
    else if (view === 'search') { /* busca desenha direto */ }
    window.scrollTo(0, 0);
  }

  function detail(uid) {
    var t = BY_UID[uid];
    if (!t || !visible(t)) { view = defaultView(); render(); return; }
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
        '<span class="n">' + (ep.label ? '★' : 'EP ' + epNumber(t, i)) + '</span><span class="info">' +
          (t.short ? 'Completo' : epName(t, i)) +
          '<small>' + (e && e.done ? 'Assistido' : e && e.t > 5
            ? 'Parou em ' + DLXPlayer.fmt(e.t) : 'Não assistido') + '</small>' +
          (pct && pct < 100 ? '<span class="progressbar"><i style="width:' + pct + '%"></i></span>' : '') +
        '</span>' + (e && e.done ? '<span class="done">✓</span>' : '<span>▶</span>') + '</button>';
    }).join('');
    var sim = visibleTitles().filter(function (x) {
      return x.uid !== uid && x.secao === t.secao &&
        (!t.animeTipo || x.animeTipo === t.animeTipo) && x.genre === t.genre;
    }).slice(0, 12);
    var dsrc = previewSource(t);
    app.innerHTML =
      '<section class="detail-hero' + (detailPreview && dsrc ? ' previewing' : '') + '">' +
        (detailPreview && dsrc
          ? previewFrame(t, 'detail-preview') +
            '<button type="button" class="preview-close" data-detail-trailer ' +
            'aria-label="Fechar prévia">✕</button>'
          : '<img class="bg" src="' + esc(t.thumb) + '" alt="">') +
      '</section>' +
      '<div class="detail-body"><span class="badge">' +
        (t.animeTipo ? DLXStore.ANIME_TYPES[t.animeTipo]
          : t.short ? 'Short' : t.type === 'movie' ? 'Filme' : 'Série') + '</span>' +
      '<h1>' + esc(cleanTitle(t)) + '</h1>' +
      '<p class="meta-line">' + esc(meta(t)) + ' · ' + esc(GENRE[t.genre] || t.genre) +
        (t.rating ? ' · ★ ' + esc(t.rating) : '') + '</p>' +
      (t.cast ? '<p class="cast">Elenco: ' + esc(t.cast) + '</p>' : '') +
      '<p class="desc">' + esc(t.desc) + '</p>' +
      '<div class="detail-actions">' +
        '<button class="btn btn-primary" data-play="' + uid + '">▶ ' +
          (p && !p.finished ? 'Continuar EP ' + epNumber(t, p.epIdx) + ' de onde parou' : 'Assistir') + '</button>' +
        (dsrc ? '<button class="btn btn-ghost" data-detail-trailer>' +
          (detailPreview ? '■ Fechar prévia' : esc(dsrc.button)) + '</button>' : '') +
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
    var t = BY_UID[uid]; if (!t || !visible(t)) return;
    heroPreviewUid = null; detailPreview = false; stopHeroPreviewTimer();
    var pv = app.querySelector('.hero-preview, .detail-preview');
    if (pv) pv.remove();
    var p = store.progressOf(uid);
    if (epIdx == null) epIdx = p && !p.finished ? p.epIdx : 0;
    epIdx = Math.max(0, Math.min(epIdx, t.episodes.length - 1));
    var ep = t.episodes[epIdx];
    store.addHistory(uid, epIdx);
    DLXPlayer.open({
      title: cleanTitle(t),
      epLabel: t.type === 'movie' ? 'Filme' : epName(t, epIdx) + ' de ' + t.episodes.length,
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
    else if (view === 'search') { view = defaultView(); render(); }
  }
  searchInput.addEventListener('input', function () {
    var q = plain(searchInput.value.trim());
    if (!q) { view = defaultView(); render(); return; }
    view = 'search';
    var list = visibleTitles().filter(function (t) {
      var hay = plain([t.title, t.titleOriginal, t.cast, t.desc,
        REGION[t.region], GENRE[t.genre], (t.genres || []).join(' '),
        t.genre === 'musica' ? 'musica danca' : '', t.genre === 'culinaria' ? 'culinaria comida chef' : '', t.audio === 'dubbed' ? 'dublado' : (t.audio === 'spanish' ? 'espanhol excecao' : 'legendado'),
        t.short ? 'short mini' : '',
        t.animeTipo ? 'anime ' + DLXStore.ANIME_TYPES[t.animeTipo] : ''].join(' '));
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
  function bandLabel(p) {
    return (DLXStore.AGE_BANDS[p.ageBand] || DLXStore.AGE_BANDS.adulto).label;
  }
  /* PIN do responsável para sair de perfil de criança (<13) */
  function guardExitKids(next) {
    if (['crianca8', 'crianca10'].indexOf(profile().ageBand) === -1) { next(); return; }
    if (!store.hasGuardianPin()) { next(); return; }
    sheet('<h2>🔒 Área do responsável</h2>' +
      '<p style="color:var(--muted);margin-bottom:10px">Digite o PIN para sair do perfil de ' +
      esc(profile().name) + '.</p>' +
      '<input type="password" inputmode="numeric" id="pin-input" placeholder="PIN" maxlength="8">' +
      '<button class="btn btn-primary" id="pin-ok" style="width:100%;justify-content:center">Confirmar</button>');
    document.getElementById('pin-ok').onclick = function () {
      if (store.checkGuardianPin(document.getElementById('pin-input').value)) {
        closeSheet(); next();
      } else toast('PIN incorreto.');
    };
  }

  function profileSheet() {
    var user = DLXAuth.user();
    var profs = store.profiles().map(function (p) {
      return '<button class="menu-item" data-profile="' + p.id + '">' +
        '<span class="ava">' + avatarHtml(p) + '</span><span>' + esc(p.name) +
        '<small>' + esc(bandLabel(p)) +
        (p.id === profile().id ? ' · perfil atual' : ' · trocar') +
        '</small></span></button>';
    }).join('');
    sheet('<h2>Quem está assistindo?</h2>' + profs +
      (store.profiles().length < 6
        ? '<button class="menu-item" id="add-profile"><span class="ava">＋</span><span>Adicionar perfil<small>Adulto, adolescente ou criança</small></span></button>' : '') +
      '<button class="menu-item" id="edit-profiles"><span class="ava">✏️</span><span>Editar perfis<small>Nome, avatar e faixa de idade</small></span></button>' +
      (!isMinor()
        ? '<button class="menu-item" id="guardian"><span class="ava">🛡️</span><span>Painel do responsável<small>Liberar/bloquear títulos e PIN da criança</small></span></button>' : '') +
      '<hr style="border-color:var(--line);margin:14px 0">' +
      '<p style="color:var(--muted);margin-bottom:10px">' + esc(syncText()) + '</p>' +
      (user
        ? '<button class="menu-item" id="sign-out"><span class="ava">↩</span><span>Sair da conta Google<small>' +
            esc(user.email || '') + '</small></span></button>'
        : '<button class="menu-item" id="sign-in"><span class="ava">G</span><span>Entrar com Google<small>Sincroniza favoritos, histórico e progresso</small></span></button>') +
      '<button class="menu-item" id="backup"><span class="ava">💾</span><span>Backup dos meus dados<small>Exportar / importar JSON</small></span></button>' +
      '<label class="menu-item"><span class="ava">⏭</span><span>Próximo episódio automático</span>' +
        '<input type="checkbox" id="autoplay-next" style="margin-left:auto;width:22px;height:22px" ' +
        (store.settings().autoplayNext ? 'checked' : '') + '></label>' +
      '<label class="menu-item"><span class="ava">🔔</span><span>Som da abertura</span>' +
        '<input type="checkbox" id="splash-sound" style="margin-left:auto;width:22px;height:22px" ' +
        (device.splashSound ? 'checked' : '') + '></label>');
    sheetRoot.querySelectorAll('[data-profile]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-profile');
        if (id === profile().id) { closeSheet(); return; }
        guardExitKids(function () { enterProfile(id, false); });
      };
    });
    var add = document.getElementById('add-profile');
    if (add) add.onclick = function () { guardExitKids(function () { profileFormSheet(null); }); };
    document.getElementById('edit-profiles').onclick = function () {
      guardExitKids(editProfilesSheet);
    };
    var g = document.getElementById('guardian');
    if (g) g.onclick = guardianSheet;
    var si = document.getElementById('sign-in');
    if (si) si.onclick = doSignIn;
    var so = document.getElementById('sign-out');
    if (so) so.onclick = function () {
      guardExitKids(function () {
        DLXAuth.signOut().then(function () {
          device.guest = false; device.rememberedProfileId = '';
          saveDevice(); closeSheet(); showLogin();
          toast('Você saiu. Os dados continuam neste aparelho.');
        });
      });
    };
    document.getElementById('backup').onclick = backupSheet;
    document.getElementById('autoplay-next').onchange = function (e) {
      store.setSetting('autoplayNext', e.target.checked);
    };
    document.getElementById('splash-sound').onchange = function (e) {
      device.splashSound = e.target.checked; saveDevice();
    };
  }

  function editProfilesSheet() {
    sheet('<h2>Editar perfis</h2>' + store.profiles().map(function (p) {
      return '<button class="menu-item" data-edit-profile="' + p.id + '">' +
        '<span class="ava">' + avatarHtml(p) + '</span><span>' + esc(p.name) +
        '<small>' + esc(bandLabel(p)) + '</small></span><span style="margin-left:auto">✏️</span></button>';
    }).join(''));
    sheetRoot.querySelectorAll('[data-edit-profile]').forEach(function (b) {
      b.onclick = function () {
        var p = store.profiles().filter(function (x) {
          return x.id === b.getAttribute('data-edit-profile');
        })[0];
        profileFormSheet(p);
      };
    });
  }

  function profileFormSheet(existing) {
    var avas = ['🎬', '👑', '🌸', '🐉', '⭐', '🍿', '🦊', '🌙', '🧸', '🚀'];
    var sel = existing ? existing.avatar : avas[0];
    var band = existing ? existing.ageBand : 'adulto';
    sheet('<h2>' + (existing ? 'Editar perfil' : 'Novo perfil') + '</h2>' +
      '<input type="text" id="profile-name" placeholder="Nome do perfil" maxlength="24" value="' +
        esc(existing ? existing.name : '') + '">' +
      '<div class="ava-pick">' + avas.map(function (a) {
        return '<button data-ava="' + a + '" class="' + (a === sel ? 'sel' : '') + '">' + a + '</button>';
      }).join('') + '</div>' +
      '<p style="color:var(--muted);margin:8px 0">Faixa de idade — o perfil de criança fica ' +
      'dentro da sua conta, sem e-mail próprio, e só vê o que a classificação permite ' +
      'ou o que você liberar no painel do responsável.</p>' +
      '<div class="age-pick">' + Object.keys(DLXStore.AGE_BANDS).map(function (k) {
        return '<button data-band="' + k + '" class="' + (k === band ? 'sel' : '') + '">' +
          esc(DLXStore.AGE_BANDS[k].label) + '</button>';
      }).join('') + '</div>' +
      '<button class="btn btn-primary" id="save-profile" style="width:100%;justify-content:center">' +
      (existing ? 'Salvar' : 'Criar perfil') + '</button>');
    sheetRoot.querySelectorAll('[data-ava]').forEach(function (b) {
      b.onclick = function () {
        sel = b.getAttribute('data-ava');
        sheetRoot.querySelectorAll('[data-ava]').forEach(function (x) { x.classList.remove('sel'); });
        b.classList.add('sel');
      };
    });
    sheetRoot.querySelectorAll('[data-band]').forEach(function (b) {
      b.onclick = function () {
        band = b.getAttribute('data-band');
        sheetRoot.querySelectorAll('[data-band]').forEach(function (x) { x.classList.remove('sel'); });
        b.classList.add('sel');
      };
    });
    document.getElementById('save-profile').onclick = function () {
      var name = document.getElementById('profile-name').value.trim() || 'Perfil';
      if (existing) {
        store.updateProfile(existing.id, { name: name, avatar: sel, ageBand: band });
        closeSheet(); refreshTop();
        if (!entered) showProfiles();
        else { view = defaultView(); render(); }
        toast('Perfil atualizado ✓');
      } else {
        var p = store.addProfile(name, sel, '', band);
        if (p) enterProfile(p.id, false);
      }
    };
  }

  /* Painel do responsável: liberações por perfil menor + PIN */
  function guardianSheet() {
    var minors = store.profiles().filter(function (p) { return p.ageBand !== 'adulto'; });
    if (!minors.length) {
      sheet('<h2>🛡️ Painel do responsável</h2>' +
        '<p style="color:var(--muted)">Crie primeiro um perfil de criança ou adolescente ' +
        '(Adicionar perfil → faixa de idade). Depois você libera aqui, título a título, ' +
        'o que ele pode assistir.</p>');
      return;
    }
    var targetId = minors[0].id;
    function draw(filter) {
      var target = store.profiles().filter(function (p) { return p.id === targetId; })[0];
      var q = plain(filter || '');
      var list = TITLES.filter(function (t) {
        return !q || plain(t.title).indexOf(q) !== -1;
      });
      sheet('<h2>🛡️ Painel do responsável</h2>' +
        '<p style="color:var(--muted);margin-bottom:10px">Automático = vale a classificação ' +
        'do título (doramas atuais são adultos). Liberado = aparece mesmo acima da idade. ' +
        'Bloqueado = nunca aparece, nem na busca.</p>' +
        '<div class="chips" style="padding:0 0 10px">' + minors.map(function (p) {
          return '<button class="chip' + (p.id === targetId ? ' active' : '') +
            '" data-guard-target="' + p.id + '">' + esc(p.avatar) + ' ' + esc(p.name) +
            ' · ' + esc(bandLabel(p)) + '</button>';
        }).join('') + '</div>' +
        '<input type="text" id="guard-search" placeholder="Buscar título…" value="' + esc(filter || '') + '">' +
        '<div class="guard-list">' + list.map(function (t) {
          var mode = store.titleAccess(targetId, t.uid);
          var auto = DLXStore.canWatch(
            { ageBand: target.ageBand, allowedUids: [], blockedUids: [] }, t);
          return '<div class="guard-item"><img src="' + esc(t.thumb) + '" alt="">' +
            '<span class="gi"><strong>' + esc(cleanTitle(t)) + '</strong>' +
            '<small>' + esc(t.animeTipo ? DLXStore.ANIME_TYPES[t.animeTipo] : t.secao) +
            ' · classificação ' +
            (t.idade === 0 ? 'Livre' : t.idade + ' anos') +
            ' · automático: ' + (auto ? 'liberado' : 'oculto') + '</small></span>' +
            '<select data-guard-access="' + t.uid + '">' +
            '<option value="auto"' + (mode === 'auto' ? ' selected' : '') + '>Automático</option>' +
            '<option value="allowed"' + (mode === 'allowed' ? ' selected' : '') + '>Liberado</option>' +
            '<option value="blocked"' + (mode === 'blocked' ? ' selected' : '') + '>Bloqueado</option>' +
            '</select></div>';
        }).join('') + '</div>' +
        '<hr style="border-color:var(--line);margin:16px 0">' +
        '<h3>PIN para sair do perfil de criança</h3>' +
        '<p style="color:var(--muted);margin:6px 0 10px">' +
        (store.hasGuardianPin() ? 'PIN ativo. Digite um novo para trocar, ou deixe vazio e salve para remover.'
                                 : 'Opcional. Com PIN, sair do perfil de criança pede o código.') + '</p>' +
        '<input type="password" inputmode="numeric" id="guard-pin" placeholder="PIN (4 a 8 números)" maxlength="8">' +
        '<button class="btn btn-primary" id="guard-pin-save" style="width:100%;justify-content:center">Salvar PIN</button>');
      sheetRoot.querySelectorAll('[data-guard-target]').forEach(function (b) {
        b.onclick = function () { targetId = b.getAttribute('data-guard-target'); draw(''); };
      });
      var gs = document.getElementById('guard-search');
      gs.oninput = function () {
        var v = gs.value; draw(v);
        var n = document.getElementById('guard-search');
        n.focus(); n.setSelectionRange(v.length, v.length);
      };
      sheetRoot.querySelectorAll('[data-guard-access]').forEach(function (selEl) {
        selEl.onchange = function () {
          store.setTitleAccess(targetId, selEl.getAttribute('data-guard-access'), selEl.value);
          toast('Liberação atualizada ✓');
        };
      });
      document.getElementById('guard-pin-save').onclick = function () {
        var pin = document.getElementById('guard-pin').value.trim();
        if (pin && !/^\d{4,8}$/.test(pin)) { toast('PIN precisa ter de 4 a 8 números.'); return; }
        store.setGuardianPin(pin);
        toast(pin ? 'PIN ativado 🔒' : 'PIN removido.');
        draw('');
      };
    }
    draw('');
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
    DLXAuth.signIn().catch(function (err) {
      toast(err.message);
      /* Erro visível também na tela de login, não só no toast que some. */
      if (!entered && gateRoot.innerHTML) showLogin();
    });
  }

  /* ── eventos globais ──────────────────────────────────────────── */
  document.addEventListener('click', function (e) {
    if (Date.now() < heroSuppressClickUntil && e.target.closest &&
        e.target.closest('[data-hero]')) return; // clique fantasma do swipe
    var nav = e.target.closest('[data-nav]');
    if (nav) {
      var v = nav.getAttribute('data-nav');
      if (v === 'search') { toggleSearch(true); return; }
      if (v === 'profile') { profileSheet(); return; }
      if (v !== 'kids' && !allowedSections().some(function (x) { return x.id === v; })) {
        view = defaultView();
      } else view = v;
      toggleSearch(false); render(); return;
    }
    var dtrailer = e.target.closest('[data-detail-trailer]');
    if (dtrailer) { detailPreview = !detailPreview; render(); return; }
    var open = e.target.closest('[data-open]');
    if (open) {
      detailUid = open.getAttribute('data-open'); detailPreview = false;
      heroPreviewUid = null; stopHeroPreviewTimer();
      view = 'detail'; render(); return;
    }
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
    if (sf) { shortsFilter = sf.getAttribute('data-shorts-filter'); render(); return; }
    var sc = e.target.closest('[data-shorts-cat]');
    if (sc) { shortsCat = sc.getAttribute('data-shorts-cat'); render(); return; }
    var af = e.target.closest('[data-anime-filter]');
    if (af) { animeFilter = af.getAttribute('data-anime-filter'); render(); }
  });
  document.getElementById('btn-search').onclick = function () { toggleSearch(searchbar.hidden); };
  document.getElementById('btn-search-close').onclick = function () { toggleSearch(false); };
  document.getElementById('btn-profile').onclick = profileSheet;
  document.getElementById('btn-google').onclick = doSignIn;

  /* ── abertura + entrada estilo Netflix ────────────────────────── */
  var gateRoot = document.getElementById('gate-root');
  function playSplashSound() {
    if (!device.splashSound) return;
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      [523.25, 783.99].forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.16);
        g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.16 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.5);
        o.connect(g); g.connect(ctx.destination);
        o.start(ctx.currentTime + i * 0.16); o.stop(ctx.currentTime + i * 0.16 + 0.55);
      });
    } catch (e) {}
  }
  function enterApp() {
    entered = true;
    gateRoot.innerHTML = '';
    document.body.classList.remove('gate');
    view = defaultView();
    refreshTop(); render();
  }
  function enterProfile(id, remember) {
    store.selectProfile(id);
    if (remember) device.rememberedProfileId = id;
    saveDevice(); closeSheet(); enterApp();
    toast('Olá, ' + profile().name + ' 👋');
  }
  function showLogin() {
    entered = false;
    document.body.classList.add('gate');
    gateRoot.innerHTML =
      '<div class="gate-screen"><div class="gate-logo"><span class="logo-mark">▶</span>Drama<em>Luxe</em></div>' +
      '<h1>Bem-vindo de volta</h1>' +
      '<p>Entre com Google para sincronizar o que você assiste, ' +
      'continuar de onde parou e usar os perfis da família.</p>' +
      '<button class="btn btn-google gate-btn" id="gate-google"><span class="g">G</span> Entrar com Google</button>' +
      '<button class="btn btn-ghost gate-btn" id="gate-guest">Entrar como convidado neste aparelho</button>' +
      (DLXAuth.lastError && DLXAuth.lastError()
        ? '<small style="color:#fda4af">' + esc(DLXAuth.lastError().message) + '</small>' : '') +
      '<small>Convidado: favoritos, histórico e progresso ficam só neste aparelho.</small></div>';
    document.getElementById('gate-google').onclick = doSignIn;
    document.getElementById('gate-guest').onclick = function () {
      device.guest = true; saveDevice(); showProfiles();
    };
  }
  function showProfiles() {
    entered = false;
    document.body.classList.add('gate');
    var remembered = device.rememberedProfileId;
    gateRoot.innerHTML =
      '<div class="gate-screen"><div class="gate-logo"><span class="logo-mark">▶</span>Drama<em>Luxe</em></div>' +
      '<h1>Quem está assistindo?</h1><div class="profile-grid">' +
      store.profiles().map(function (p) {
        return '<button class="profile-card' + (p.ageBand === 'crianca8' ? ' kids-card' : '') +
          '" data-gate-profile="' + p.id + '"><span class="profile-ava">' + avatarHtml(p) +
          '</span><strong>' + esc(p.name) + '</strong><small>' + esc(bandLabel(p)) + '</small></button>';
      }).join('') +
      (store.profiles().length < 6
        ? '<button class="profile-card add" id="gate-add"><span class="profile-ava">＋</span>' +
          '<strong>Adicionar</strong><small>Novo perfil</small></button>' : '') +
      '</div>' +
      '<label class="remember"><input type="checkbox" id="gate-remember" ' +
      (remembered ? 'checked' : '') + '> Entrar direto no perfil escolhido neste aparelho</label>' +
      '<button class="gate-manage" id="gate-manage">Editar perfis</button></div>';
    gateRoot.querySelectorAll('[data-gate-profile]').forEach(function (b) {
      b.onclick = function () {
        var remember = document.getElementById('gate-remember').checked;
        if (!remember) device.rememberedProfileId = '';
        enterProfile(b.getAttribute('data-gate-profile'), remember);
      };
    });
    var add = document.getElementById('gate-add');
    if (add) add.onclick = function () { profileFormSheet(null); };
    document.getElementById('gate-manage').onclick = editProfilesSheet;
  }
  function afterSplash(user) {
    var splash = document.getElementById('splash');
    if (splash) splash.classList.add('done');
    setTimeout(function () { if (splash) splash.remove(); }, 450);
    if (user || device.guest) {
      var remembered = store.profiles().filter(function (p) {
        return p.id === device.rememberedProfileId;
      })[0];
      if (remembered) { enterProfile(remembered.id, true); return; }
      showProfiles();
    } else {
      showLogin();
    }
  }

  refreshTop();
  playSplashSound();
  DLXAuth.onSync(function () {
    document.getElementById('sync-line').textContent = syncText();
    refreshTop();
  });
  DLXAuth.onUser(function (user) {
    refreshTop();
    document.getElementById('sync-line').textContent = syncText();
    if (user) {
      store.ensureGoogleProfile(user.displayName, user.photoURL);
      device.guest = false; saveDevice();
      if (!entered && gateRoot.innerHTML) showProfiles();
      else if (entered) render();
    }
  });
  var splashWait = new Promise(function (res) { setTimeout(res, 1500); });
  /* Atualização automática na abertura: confere a versão publicada
     ainda no splash; se houver nova, mostra "Atualizando…", limpa
     caches e recarrega sozinho (a promessa não resolve nesta versão
     velha). Igual/offline: resolve e segue para login/perfis. */
  var updateWait;
  try {
    updateWait = window.__dlxAutoUpdate
      ? Promise.resolve(window.__dlxAutoUpdate()).catch(function () { return false; })
      : Promise.resolve(false);
  } catch (e) { updateWait = Promise.resolve(false); }
  var updateTimeout = new Promise(function (res) {
    setTimeout(function () { res(false); }, 6000);
  });
  var authWait;
  try { authWait = Promise.resolve(DLXAuth.init(store)); }
  catch (e) { authWait = Promise.resolve(null); }
  setTimeout(function () {
    if (!window.__dlxUpdating && !entered && !gateRoot.innerHTML)
      afterSplash(DLXAuth.user());
  }, 7000);
  var authTimeout = new Promise(function (res) {
    setTimeout(function () { res(DLXAuth.user()); }, 4500);
  });
  Promise.all([splashWait, Promise.race([authWait, authTimeout]),
               Promise.race([updateWait, updateTimeout])]).then(function (r) {
    if (window.__dlxUpdating) return; /* recarregando na versão nova */
    afterSplash(r[1] || DLXAuth.user());
  });
})();
