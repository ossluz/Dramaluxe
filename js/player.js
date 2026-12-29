/* ================================================================
   DramaLuxe v3 — player.js (Pacotes A + B)
   YouTube IFrame API (tempo/duração/qualidade reais, retomada no
   ponto, fim detectado), Vimeo com retomada, TokyVideo e demais
   plataformas por embed. Player vertical 9:16 para shorts.
================================================================ */
(function (global) {
  'use strict';
  var ytApiPromise = null, vimeoPromise = null;
  var cur = null; // sessão atual

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function loadYT() {
    if (global.YT && global.YT.Player) return Promise.resolve();
    if (!ytApiPromise) {
      ytApiPromise = new Promise(function (resolve) {
        var prev = global.onYouTubeIframeAPIReady;
        global.onYouTubeIframeAPIReady = function () { if (prev) prev(); resolve(); };
        loadScript('https://www.youtube.com/iframe_api');
      });
    }
    return ytApiPromise;
  }
  function loadVimeo() {
    if (global.Vimeo && global.Vimeo.Player) return Promise.resolve();
    if (!vimeoPromise) vimeoPromise = loadScript('https://player.vimeo.com/api/player.js');
    return vimeoPromise;
  }

  var EMBEDS = {
    tokyvideo: function (id) { return 'https://www.tokyvideo.com/embed/' + id; },
    ok: function (id) { return 'https://ok.ru/videoembed/' + id; },
    dailymotion: function (id) { return 'https://www.dailymotion.com/embed/video/' + id + '?autoplay=1'; },
    bilibili: function (id) { return 'https://player.bilibili.com/player.html?bvid=' + id + '&autoplay=1'; },
    vimeo: function (id, start) {
      return 'https://player.vimeo.com/video/' + id + '?autoplay=1' + (start > 5 ? '#t=' + Math.floor(start) + 's' : '');
    }
  };

  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h ? h + ':' : '') + (h && m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function open(opts) {
    close(true);
    var overlay = document.createElement('div');
    overlay.className = 'player-overlay' + (opts.vertical ? ' vertical' : '');
    overlay.innerHTML =
      '<div class="player-top">' +
        '<button class="icon-btn" data-act="close" aria-label="Fechar">✕</button>' +
        '<div class="player-title"><strong></strong><span></span></div>' +
        '<select class="quality" aria-label="Qualidade">' +
          '<option value="hd1080">1080p</option><option value="hd720">720p</option>' +
          '<option value="large">480p</option><option value="medium">360p</option>' +
          '<option value="default">Automática</option></select>' +
      '</div>' +
      '<div class="player-stage"><div id="dlx-player-slot"></div>' +
        '<div class="next-countdown" hidden>' +
          '<p>Próximo episódio em <b>8</b>s</p>' +
          '<div><button data-act="next-now" class="btn btn-primary">Assistir agora</button>' +
          '<button data-act="next-cancel" class="btn btn-ghost">Cancelar</button></div>' +
        '</div></div>' +
      '<div class="player-bottom">' +
        '<button class="btn btn-ghost" data-act="prev">⏮ Anterior</button>' +
        '<span class="player-note"></span>' +
        '<button class="btn btn-ghost" data-act="next">Próximo ⏭</button>' +
      '</div>';
    overlay.querySelector('.player-title strong').textContent = opts.title;
    overlay.querySelector('.player-title span').textContent = opts.epLabel || '';
    var qSel = overlay.querySelector('.quality');
    qSel.value = opts.quality || 'hd1080';
    if (opts.platform !== 'youtube') qSel.hidden = true;
    overlay.querySelector('[data-act="prev"]').disabled = !opts.hasPrev;
    overlay.querySelector('[data-act="next"]').disabled = !opts.hasNext;
    if (opts.startAt > 5) {
      overlay.querySelector('.player-note').textContent = '↩ Retomando de ' + fmt(opts.startAt);
    } else if (opts.platform !== 'youtube' && opts.platform !== 'vimeo') {
      overlay.querySelector('.player-note').textContent = 'Nesta plataforma o app lembra o episódio.';
    }
    document.body.appendChild(overlay);
    document.body.classList.add('no-scroll');

    cur = { opts: opts, overlay: overlay, yt: null, vimeo: null, timer: null,
            lastT: opts.startAt || 0, dur: 0, ended: false, countdown: null };

    overlay.addEventListener('click', function (e) {
      var act = e.target.closest('[data-act]'); if (!act) return;
      var a = act.getAttribute('data-act');
      if (a === 'close') close();
      if (a === 'prev' && opts.onNavigate) { saveNow(); opts.onNavigate(-1); }
      if (a === 'next' && opts.onNavigate) { saveNow(); opts.onNavigate(1); }
      if (a === 'next-now') goNext();
      if (a === 'next-cancel') cancelCountdown();
    });
    qSel.addEventListener('change', function () {
      if (opts.onQuality) opts.onQuality(qSel.value);
      if (cur.yt && cur.yt.setPlaybackQuality) {
        try { cur.yt.setPlaybackQuality(qSel.value); } catch (e) {}
      }
    });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);

    var slot = overlay.querySelector('#dlx-player-slot');
    if (opts.platform === 'youtube') startYouTube(slot, opts);
    else if (opts.platform === 'vimeo') startVimeo(slot, opts);
    else {
      var f = document.createElement('iframe');
      f.src = (EMBEDS[opts.platform] || EMBEDS.tokyvideo)(opts.id, opts.startAt);
      f.allow = 'autoplay; fullscreen; picture-in-picture'; f.allowFullscreen = true;
      f.setAttribute('frameborder', '0');
      slot.appendChild(f);
      if (opts.onProgress) opts.onProgress(opts.startAt || 0, 0, false);
    }
  }

  function startYouTube(slot, opts) {
    loadYT().then(function () {
      if (!cur) return;
      var div = document.createElement('div'); slot.appendChild(div);
      cur.yt = new YT.Player(div, {
        videoId: opts.id,
        playerVars: { autoplay: 1, start: Math.floor(opts.startAt || 0), rel: 0,
                      playsinline: 1, modestbranding: 1, suggestedQuality: opts.quality || 'hd1080' },
        events: {
          onReady: function (e) {
            try { e.target.setPlaybackQuality(opts.quality || 'hd1080'); } catch (err) {}
            cur.dur = e.target.getDuration() || 0;
            startTicker(function () {
              return { t: cur.yt.getCurrentTime(), dur: cur.yt.getDuration() };
            });
          },
          onStateChange: function (e) {
            if (e.data === YT.PlayerState.PAUSED) saveNow();
            if (e.data === YT.PlayerState.ENDED) onEnded();
          }
        }
      });
    });
  }

  function startVimeo(slot, opts) {
    var f = document.createElement('iframe');
    f.src = EMBEDS.vimeo(opts.id, opts.startAt);
    f.allow = 'autoplay; fullscreen; picture-in-picture'; f.allowFullscreen = true;
    f.setAttribute('frameborder', '0');
    slot.appendChild(f);
    loadVimeo().then(function () {
      if (!cur) return;
      cur.vimeo = new Vimeo.Player(f);
      cur.vimeo.getDuration().then(function (d) { cur.dur = d; }).catch(function () {});
      cur.vimeo.on('timeupdate', function (data) {
        cur.lastT = data.seconds; cur.dur = data.duration || cur.dur;
        if (cur.opts.onProgress) cur.opts.onProgress(cur.lastT, cur.dur, false);
      });
      cur.vimeo.on('pause', saveNow);
      cur.vimeo.on('ended', onEnded);
    }).catch(function () {});
  }

  function startTicker(read) {
    clearInterval(cur.timer);
    cur.timer = setInterval(function () {
      if (!cur) return;
      try {
        var r = read();
        if (r && r.t > 0) {
          cur.lastT = r.t; cur.dur = r.dur || cur.dur;
          if (cur.opts.onProgress) cur.opts.onProgress(cur.lastT, cur.dur, false);
        }
      } catch (e) {}
    }, 4000);
  }
  function saveNow() {
    if (!cur || !cur.opts.onProgress) return;
    if (cur.yt && cur.yt.getCurrentTime) {
      try { cur.lastT = cur.yt.getCurrentTime(); cur.dur = cur.yt.getDuration() || cur.dur; } catch (e) {}
    }
    cur.opts.onProgress(cur.lastT, cur.dur, cur.ended);
  }
  function onHide() { if (document.hidden) saveNow(); }

  function onEnded() {
    if (!cur || cur.ended) return;
    cur.ended = true;
    if (cur.opts.onProgress) cur.opts.onProgress(cur.dur || cur.lastT, cur.dur, true);
    if (cur.opts.hasNext && cur.opts.autoplayNext !== false) startCountdown();
    else if (cur.opts.onEndedNoNext) cur.opts.onEndedNoNext();
  }
  function startCountdown() {
    var box = cur.overlay.querySelector('.next-countdown');
    var num = box.querySelector('b'); var left = 8;
    box.hidden = false; num.textContent = left;
    cur.countdown = setInterval(function () {
      left--; num.textContent = left;
      if (left <= 0) goNext();
    }, 1000);
  }
  function cancelCountdown() {
    if (!cur) return;
    clearInterval(cur.countdown);
    cur.overlay.querySelector('.next-countdown').hidden = true;
  }
  function goNext() {
    if (!cur) return;
    cancelCountdown();
    if (cur.opts.onNavigate) cur.opts.onNavigate(1);
  }

  function close(silent) {
    if (!cur) return;
    if (!silent) saveNow();
    clearInterval(cur.timer); clearInterval(cur.countdown);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onHide);
    if (cur.yt && cur.yt.destroy) { try { cur.yt.destroy(); } catch (e) {} }
    cur.overlay.remove();
    document.body.classList.remove('no-scroll');
    var cb = cur.opts.onClose; cur = null;
    if (!silent && cb) cb();
  }

  global.DLXPlayer = { open: open, close: close, fmt: fmt };
})(window);
