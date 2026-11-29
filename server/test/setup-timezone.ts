// Jest `setupFiles` entry — runs inside every test WORKER process before
// any test file's own imports. Belt-and-suspenders alongside
// global-setup.ts setting this in the parent process (workers should
// inherit it via process.env either way, but this doesn't rely on that).
process.env.TZ = 'UTC';
