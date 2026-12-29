/* ================================================================
   DramaLuxe v3 — auth-sync.js (Pacotes A + D)
   Login Google robusto no iOS (popup → redirect) e sincronização
   real via Firestore. Se o Firestore não estiver ativado no
   console, o app segue 100% local sem quebrar.
================================================================ */
(function (global) {
  'use strict';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var user = null, db = null, ready = false, syncState = 'local';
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
        return firebase.auth().getRedirectResult().catch(function () { return null; });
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
    // No iPhone/PWA o popup é frágil: vai direto de redirect.
    if (isIOS() || isStandalone()) return firebase.auth().signInWithRedirect(provider);
    return firebase.auth().signInWithPopup(provider).catch(function (err) {
      var code = err && err.code || '';
      if (/popup|blocked|cancelled/.test(code)) return firebase.auth().signInWithRedirect(provider);
      throw friendly(err);
    });
  }
  function friendly(err) {
    var code = err && err.code || '';
    if (code === 'auth/unauthorized-domain')
      return new Error('Este endereço ainda não foi autorizado no Firebase (Authentication → Configurações → Domínios autorizados).');
    if (code === 'auth/operation-not-allowed')
      return new Error('Login com Google ainda não foi ativado no Firebase (Authentication → Método de login → Google).');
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
    onUser: function (f) { onUserCbs.push(f); if (ready) f(user); },
    onSync: function (f) { onSyncCbs.push(f); f(syncState, user); }
  };
})(window);
