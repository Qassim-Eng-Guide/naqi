// Reads files in a thread of its own, one at a time: a file that never ends, or fills the
// memory, costs only itself.

import { Worker } from "worker_threads";

const STUCK = 150_000; // no page finished in this time: the file is given up
const IDLE = 300_000; // OCR holds much memory: give it back when nobody asks

export function desk() {
  let worker = null, line = Promise.resolve(), count = 0, idle;
  const run = (task, tell) => new Promise((done, fail) => {
    const w = (worker ??= new Worker(new URL("./open-worker.js", import.meta.url), { stdout: true, resourceLimits: { maxOldGenerationSizeMb: 3000 } })), id = ++count;
    let timer;
    const rest = () => { clearTimeout(timer); timer = setTimeout(() => end(new Error("reading this file took too long and was stopped"), true), STUCK); };
    clearTimeout(idle);
    const end = (error, broken, value) => {
      clearTimeout(timer);
      w.off("message", hear); w.off("error", fall); w.off("exit", fall);
      if (broken) { if (worker === w) worker = null; w.terminate(); }
      idle = setTimeout(close, IDLE);
      idle.unref();
      if (error) fail(error); else done(value);
    };
    const hear = (m) => {
      if (m.id !== id) return;
      if (m.page) { tell?.(m.page, m.total); rest(); } else end(m.error && new Error(m.error), false, m.result);
    };
    const fall = (error) => end(new Error(error?.code === "ERR_WORKER_OUT_OF_MEMORY" ? "this file needs more memory than there is" : `reading this file failed (${error?.message || "stopped"})`), true);
    w.on("message", hear); w.on("error", fall); w.on("exit", fall);
    rest();
    w.postMessage({ id, ...task });
  });
  const close = () => { const w = worker; worker = null; return w?.terminate(); };
  return {
    /** Reads a file, or draws one of its pages, after those asked for before it. `tell(page, total)` runs after every page. */
    read: (task, tell) => (line = line.catch(() => {}).then(() => run(task, tell))),
    close,
  };
}
