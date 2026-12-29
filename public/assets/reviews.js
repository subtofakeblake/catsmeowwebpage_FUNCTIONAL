/* Reads the reviews from Firebase. Shared by the site and the editor.
   The Firebase key is meant to be public: it only says which project to talk to. */
(() => {
  const config = {
    apiKey: "AIzaSyCOoZ_Eyy_p1gyO-1k8wJPe11g2qkFEaQE",
    authDomain: "cat-sitting-reviews-data.firebaseapp.com",
    projectId: "cat-sitting-reviews-data",
    storageBucket: "cat-sitting-reviews-data.firebasestorage.app",
    messagingSenderId: "207029228993",
    appId: "1:207029228993:web:c3f822c187299641d64b40",
  };
  const read = async () => {
    const out = [];
    let page = "";
    do {
      const url = new URL(`https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents/reviews`);
      url.search = new URLSearchParams({ pageSize: 300, key: config.apiKey, ...(page && { pageToken: page }) });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Reviews ${res.status}`);
      const data = await res.json();
      for (const d of data.documents || []) {
        const f = d.fields || {};
        out.push({
          id: d.name.split("/").pop(),
          author: String(f.author?.stringValue || ""),
          text: String(f.text?.stringValue || ""),
          rating: Math.min(5, Math.max(0, Math.round(Number(f.rating?.integerValue ?? f.rating?.doubleValue) || 0))),
          at: Date.parse(f.createdAt?.timestampValue || "") || 0,
        });
      }
      page = data.nextPageToken || "";
    } while (page);
    return out;
  };
  let pending = null;
  globalThis.CMReviews = {
    config,
    load: () => (pending ||= read().catch((e) => { pending = null; throw e; })),
    forget: () => { pending = null; },
  };
})();
