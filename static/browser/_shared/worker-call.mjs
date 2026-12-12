// Run a job in a Web Worker, like withContext(Dispatchers.Default) on Android: the page keeps painting and answering taps while a long job runs on another thread.
// A worker cannot touch the page or share its variables; the job and the answer travel as messages, and a big buffer is handed over (transferred) without a copy.
// If the browser cannot start a worker, the job runs on the page instead (Browser Tool Spec Appendix A), so the tool still works.
//
//   const job = runInWorker(new URL('./worker.mjs', import.meta.url), message, { onProgress, transfer: [buffer], fallback: async (msg, onProgress) => result })
//   await job            -> the result the worker sent as { type: 'done', ... }
//   job.cancel()         -> stops the worker at once (a new choice made while the old job still runs)
export function runInWorker(url, message, { onProgress, transfer = [], fallback } = {}) {
  let worker, cancelled = false;
  const job = new Promise((resolve, reject) => {
    const useFallback = async why => {
      if (!fallback || cancelled) return reject(Object.assign(new Error(why), { unavailable: true }));
      try { resolve(await fallback(message, onProgress)); } catch (e) { reject(e); }
    };
    try { worker = new Worker(url, { type: 'module' }); } catch (e) { useFallback('This browser could not start a background worker.'); return; }
    worker.onmessage = e => {
      const d = e.data ?? {};
      if (d.type === 'progress') onProgress?.(d);
      else if (d.type === 'done') { resolve(d); worker.terminate(); }
      else if (d.type === 'error') { reject(new Error(d.message || 'The background job failed.')); worker.terminate(); }
    };
    worker.onerror = e => { worker.terminate(); useFallback(e?.message || 'The background worker could not load.'); };   // a worker that cannot load is not an error for the visitor: do the job here
    worker.postMessage(message, transfer);
  });
  job.cancel = () => { cancelled = true; worker?.terminate(); };
  return job;
}
// The worker side: call this from a worker file with the job function. It reports progress and the result, and turns a thrown error into an error message.
export function serve(handle) {
  if (typeof WorkerGlobalScope === 'undefined' || !(globalThis instanceof WorkerGlobalScope)) return;   // when the file is loaded on the page or in a test, do nothing
  globalThis.onmessage = async e => {
    try { const result = await handle(e.data, p => globalThis.postMessage({ type: 'progress', ...p })); globalThis.postMessage({ type: 'done', ...result }); }
    catch (err) { globalThis.postMessage({ type: 'error', message: err?.message || String(err) }); }
  };
}
