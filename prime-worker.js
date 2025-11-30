// prime-worker.js
// This is the worker - runs in separate thread

self.onmessage = function (e) {
    const { cmd, max } = e.data;

    if (cmd === 'generate') {
        generatePrimes(max);
    } else if (cmd === 'cancel') {
        // simple cancellation flag
        // we set a property in self, worker checks and aborts
        self.cancelRequested = true;
    }
};

function generatePrimes(max) {
    self.cancelRequested = false;
    const start = performance.now();

    // Sieve of Eratosthenes
    const n = max;
    const sieve = new Uint8Array(n + 1); // 0 = prime/not crossed out, 1 = crossed out
    const primes = [];

    const reportEvery = Math.max(1, Math.floor(n / 20)); // report progress ~20 steps
    let lastReport = 0;

    for (let p = 2; p * p <= n; p++) {
        if (self.cancelRequested) {
            postMessage({ type: 'cancelled' });
            return;
        }
        if (sieve[p]) continue;
        for (let multiple = p * p; multiple <= n; multiple += p) {
            sieve[multiple] = 1;
        }

        // progress reporting
        if (p - lastReport >= reportEvery) {
            lastReport = p;
            const percent = Math.round((p / Math.sqrt(n)) * 100);
            postMessage({ type: 'progress', percent, approxP: p });
        }
    }

    for (let i = 2; i <= n; i++) {
        if (!sieve[i]) primes.push(i);
    }

    const duration = Math.round(performance.now() - start);
    // send back only first 20 primes and count (avoid huge messages)
    postMessage({ type: 'result', count: primes.length, sample: primes.slice(0, 20), duration });
}
