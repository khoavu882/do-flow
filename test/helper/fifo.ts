'use strict';
// A real FIFO for a test, and a guard that keeps a regression from hanging the suite. The code under test reads synchronously,
// so a regression blocks the event loop and no timer in the test thread could fire; a worker thread (no process) therefore
// opens the FIFO for writing after `ms`, which lets a blocked reader's open return, so the test fails on elapsed time instead of hanging.

const childProcess = require('node:child_process');
const fs = require('node:fs');
const { Worker } = require('node:worker_threads');

/** Replaces `file` with a FIFO. Returns false (leaving `file` as it was) where `mkfifo` is not available. */
function makeFifo(file: string): boolean {
  if (process.platform === 'win32') return false;
  const probe = `${file}.fifo-probe`;
  try { childProcess.execFileSync('mkfifo', [probe], { stdio: 'ignore' }); } catch { return false; }
  fs.rmSync(file, { force: true });
  fs.renameSync(probe, file);
  return true;
}

const WRITER = `
const fs = require('node:fs');
const { workerData } = require('node:worker_threads');
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, workerData.ms);
// Each open blocks until a reader exists: a reader blocked in its own open (the regression) is released, and the next one after it.
for (;;) fs.closeSync(fs.openSync(workerData.file, fs.constants.O_WRONLY));
`;

/** Starts the unblocking writer; the returned function stops it. It holds a non-blocking reader open while the worker ends, so a
 * worker that reached its open after the test finished is not left blocked either. */
function unblockAfter(file: string, ms: number): () => Promise<void> {
  const worker = new Worker(WRITER, { eval: true, workerData: { file, ms } });
  worker.unref();
  return async () => {
    const ended = worker.terminate();
    const reader = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try { await ended; } finally { fs.closeSync(reader); }
  };
}

module.exports = { makeFifo, unblockAfter };
