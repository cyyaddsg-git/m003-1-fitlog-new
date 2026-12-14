(function(){
  const seed = window.__SEED || {};
  const store = window.__STORE = {}; Object.entries(seed.docs || {}).forEach(([k, v]) => { store[k] = { payload: JSON.stringify(v) }; });
  const doc = (n) => ({ get: async () => { if (window.__slow) await new Promise((r) => setTimeout(r, 900)); return { exists: !!store[n], data: () => store[n] }; }, set: async (v) => { store[n] = v; }, delete: async () => { delete store[n]; }, collection: () => ({ doc }) });
  const fs = () => ({ collection: () => ({ doc: () => ({ collection: () => ({ doc }) }) }) });
  fs.FieldValue = { serverTimestamp: () => 0 };
  const user = { uid: 'u1', displayName: 'YY Test', email: seed.email || 'someone@example.com', getIdToken: async () => 't' };
  window.firebase = { apps: [], initializeApp(){}, auth: Object.assign(() => ({ onAuthStateChanged(cb){ setTimeout(() => cb(user), 0); }, getRedirectResult: async () => null, signOut(){} }), { GoogleAuthProvider: function(){ this.setCustomParameters=()=>{}; } }), firestore: fs };
})();
