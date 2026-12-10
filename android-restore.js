"use strict";

const AndroidRestore = (() => {
  const databaseName = "hikki_fit_media_v1";
  const storeName = "exercise_media";
  // Exercise IDs are strings. An array key keeps the journal outside their key space.
  const journalKey = ["hikki-restore", 1];

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  async function transact(mode, operation) {
    const db = await openDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const options = mode === "readwrite" ? { durability: "strict" } : undefined;
        const tx = db.transaction(storeName, mode, options);
        tx.onabort = () => reject(tx.error || new Error("Transação de restauração interrompida"));
        tx.oncomplete = () => resolve(request?.result);
        let request;
        try {
          request = operation(tx.objectStore(storeName));
        } catch (error) {
          tx.abort();
          reject(error);
        }
      });
    } finally {
      db.close();
    }
  }

  function apply(values) {
    // Release space before writing replacements so quota recovery can restore the old set.
    for (const key of Object.keys(values)) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(values)) {
      if (value !== null) localStorage.setItem(key, value);
    }
  }

  async function finish(journal) {
    if (journal.version !== 1) throw new Error("Versão desconhecida do diário de restauração");
    try {
      apply(journal.next);
      await transact("readwrite", store => {
        // Aborting this transaction preserves both the previous media and the journal.
        if (Array.isArray(journal.media)) store.clear();
        for (const id of journal.media?.delete || []) store.delete(id);
        for (const [id, media] of (Array.isArray(journal.media) ? journal.media : journal.media?.upsert || [])) {
          store.put(media, id);
        }
        // Replay localStorage on the next launch even if it lost a pending disk write.
        store.put({ version: 1, committed: true, next: journal.next }, journalKey);
      });
    } catch (error) {
      try {
        apply(journal.previous);
        await transact("readwrite", store => store.delete(journalKey));
      } catch (rollbackError) {
        // Keep the journal to retry before any screen reads or writes app data.
        throw new AggregateError([error, rollbackError], "Recuperação pendente");
      }
      throw error;
    }
  }

  async function recover() {
    const journal = await transact("readonly", store => store.get(journalKey));
    if (!journal) return;
    if (journal.version !== 1) throw new Error("Versão desconhecida do diário de restauração");
    if (!journal.committed) {
      try {
        await finish(journal);
      } catch (error) {
        const pending = await transact("readonly", store => store.get(journalKey));
        if (pending) throw error;
        return;
      }
    }
    apply(journal.next);
    await transact("readwrite", store => store.delete(journalKey));
  }

  async function restore(next, media) {
    const previous = Object.fromEntries(Object.keys(next).map(key => [key, localStorage.getItem(key)]));
    const journal = { version: 1, previous, next, media };
    // add fails if another restoration already holds the journal.
    await transact("readwrite", store => store.add(journal, journalKey));
    await finish(journal);
  }

  return { restore, recover };
})();
