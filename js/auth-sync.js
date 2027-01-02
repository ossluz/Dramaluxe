/* ================================================================
   DramaLuxe v3 — auth-sync.js (Pacotes A + D)
   Login Google por POPUP em todas as plataformas e sincronização
   real via Firestore. Se o Firestore não estiver ativado no
   console, o app segue 100% local sem quebrar.

   POR QUE NÃO REDIRECT (loop de login no iPhone, 02/01/2027):
   o app roda em ossluz.github.io e o authDomain é
   dramaluxe-streaming.firebaseapp.com — domínios diferentes.
   O signInWithRedirect guarda o resultado num iframe cross-origin
   do authDomain; Safari/iOS (ITP) e Chrome particionam esse
   storage, então getRedirectResult() volta null e
   onAuthStateChanged reporta null: o dono escolhia a conta,
   voltava e caía na tela de login de novo, sem erro nenhum.
   É o caso documentado pelo Firebase para apps fora do Firebase
   Hosting; a correção oficial (Opção 2) é signInWithPopup, que
   entrega a credencial por postMessage entre janelas e não
   depende de storage de terceiro. Redirect só volta a ser opção
   se um dia o app for servido do próprio domínio do Firebase
   (Hosting) ou com proxy /__/auth no domínio do app.
================================================================ */
(function (global) {
  'use strict';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var user = null, db = null, ready = false, syncState = 'local', lastError = null;
  var onUserCbs = [], onSyncCbs = [], pushTimer = null, unsubDoc = null, storeRef = null;

  function emitUser() { onUserCbs.forEach(function (f) { try { f(user); } catch (e) {} }); }
  function setSync(s) {
    syncState = s;
    onSyncCbs.forEach(function (f) { try { f(s, user); } catch (e) {} });
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent); }
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  }

  function init(store) {
    storeRef = store;
    if (!global.FIREBASE_CONFIG || !global.FIREBASE_CONFIG.apiKey) { setSync('local'); return Promise.resolve(null); }
    return loadScript(SDK + 'firebase-app-compat.js')
      .then(function () { return loadScript(SDK + 'firebase-auth-compat.js'); })
      .then(function () { return loadScript(SDK + 'firebase-firestore-compat.js').catch(function () { return null; }); })
      .then(function () {
        if (!firebase.apps.length) firebase.initializeApp(global.FIREBASE_CONFIG);
        try { db = firebase.firestore(); } catch (e) { db = null; }
        /* Persistência local explícita: a sessão sobrevive a fechar
           e reabrir o app/PWA no aparelho. */
        return firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL)
          .catch(function () { return null; })
          .then(function () {
            /* Só para colher um retorno antigo de redirect, se houver;
               erro aqui não é mais engolido em silêncio. */
            return firebase.auth().getRedirectResult().catch(function (err) {
              lastError = friendly(err); return null;
            });
          });
      })
      .then(function () {
        return new Promise(function (resolve) {
          var first = true;
          firebase.auth().onAuthStateChanged(function (u) {
            user = u || null; ready = true; emitUser();
            if (user) startSync(); else { stopSync(); setSync('local'); }
            if (first) { first = false; resolve(user); }
          });
        });
      })
      .catch(function () { setSync('local'); return null; });
  }

  function signIn() {
    if (!global.firebase) return Promise.reject(new Error('Firebase não carregou. Verifique a internet.'));
    var provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    lastError = null;
    /* Popup em TODAS as plataformas, inclusive iPhone/PWA — ver o
       cabeçalho: redirect neste domínio volta sem sessão (loop).
       Nunca cair para redirect como "reserva": é justamente o
       caminho quebrado aqui. */
    var popup = firebase.auth().signInWithPopup(provider);
    /* No iOS o popup abre em outra aba/folha; se a promessa nunca
       assentar depois que o dono volta ao app, não deixar a tela
       muda: confere se a sessão chegou e, se não, avisa o caminho. */
    var guarded = new Promise(function (resolve, reject) {
      var settled = false, backTimer = null;
      function settle(fn, val) {
        if (settled) return; settled = true;
        document.removeEventListener('visibilitychange', onVisible);
        if (backTimer) clearTimeout(backTimer);
        fn(val);
      }
      function onVisible() {
        if (document.visibilityState !== 'visible' || settled) return;
        if (backTimer) clearTimeout(backTimer);
        backTimer = setTimeout(function () {
          var u = firebase.auth().currentUser;
          if (u) settle(resolve, { user: u });
          else settle(reject, new Error(
            'O login não voltou para o app. Toque em Entrar com Google de novo; ' +
            'se repetir, abra o DramaLuxe pelo Safari (não pelo ícone) e entre por lá uma vez.'));
        }, 12000);
      }
      /* Só vigia depois da troca inicial de aba do popup. */
      setTimeout(function () {
        if (!settled) document.addEventListener('visibilitychange', onVisible);
      }, 1500);
      popup.then(function (cred) { settle(resolve, cred); },
                 function (err) { settle(reject, friendly(err)); });
    });
    return guarded.catch(function (err) { lastError = err; throw err; });
  }
  function friendly(err) {
    var code = err && err.code || '';
    if (code === 'auth/unauthorized-domain')
      return new Error('Este endereço ainda não foi autorizado no Firebase (Authentication → Configurações → Domínios autorizados).');
    if (code === 'auth/operation-not-allowed')
      return new Error('Login com Google ainda não foi ativado no Firebase (Authentication → Método de login → Google).');
    if (code === 'auth/popup-blocked')
      return new Error('O navegador bloqueou a janela de login. Permita pop-ups para este site e toque em Entrar com Google de novo.');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request')
      return new Error('A janela de login foi fechada antes de concluir. Toque em Entrar com Google e escolha a conta até o fim.');
    return new Error('Erro ao entrar: ' + (err && err.message || code || 'tente de novo'));
  }
  function signOut() {
    stopSync();
    return global.firebase ? firebase.auth().signOut() : Promise.resolve();
  }

  /* ── Firestore: users/{uid} = { state, updatedAt } ────────────── */
  function docRef() { return db.collection('users').doc(user.uid); }
  function startSync() {
    if (!db || !storeRef) { setSync('sem-firestore'); return; }
    setSync('sincronizando');
    storeRef.setPersistHook(schedulePush);
    unsubDoc = docRef().onSnapshot(function (snap) {
      var remote = snap.exists ? (snap.data() || {}).state : null;
      if (remote && remote.version === 3) {
        var merged = global.DLXStore.mergeStates(storeRef.getState(), remote);
        if (JSON.stringify(merged) !== JSON.stringify(storeRef.getState())) {
          storeRef.replaceState(merged);
        }
      } else {
        pushNow(); // primeira entrada: sobe o que já existe no aparelho
      }
      setSync('sincronizado');
    }, function () { setSync('sem-firestore'); });
  }
  function stopSync() {
    if (unsubDoc) { unsubDoc(); unsubDoc = null; }
    if (storeRef) storeRef.setPersistHook(null);
  }
  function schedulePush() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, 1500);
  }
  function pushNow() {
    if (!db || !user || !storeRef) return;
    docRef().set({ state: storeRef.getState(), updatedAt: Date.now() }, { merge: true })
      .then(function () { setSync('sincronizado'); })
      .catch(function () { setSync('sem-firestore'); });
  }

  global.DLXAuth = {
    init: init, signIn: signIn, signOut: signOut,
    user: function () { return user; },
    isReady: function () { return ready; },
    syncState: function () { return syncState; },
    lastError: function () { return lastError; },
    onUser: function (f) { onUserCbs.push(f); if (ready) f(user); },
    onSync: function (f) { onSyncCbs.push(f); f(syncState, user); }
  };
})(window);
