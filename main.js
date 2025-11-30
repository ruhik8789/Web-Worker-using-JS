// main.js
const maxInput = document.getElementById('maxInput');
const runMainBtn = document.getElementById('runMain');
const runWorkerBtn = document.getElementById('runWorker');
const cancelBtn = document.getElementById('cancelBtn');
const spinner = document.getElementById('spinner');
const message = document.getElementById('message');
const timeEl = document.getElementById('time');
const countEl = document.getElementById('count');
const primesOut = document.getElementById('primesOut');
const progressBar = document.getElementById('progressBar');
const liveInput = document.getElementById('liveInput');

let worker = null;
let running = false;
let monitorHandle = null;

// UI helpers
function setBusy(isBusy) {
    spinner.classList.toggle('hidden', !isBusy);
    cancelBtn.disabled = !isBusy;
    runMainBtn.disabled = isBusy;
    runWorkerBtn.disabled = isBusy;
}

function write(msg) { message.textContent = msg; }

function updateProgress(p) {
    progressBar.style.width = (p | 0) + '%';
}

// ---------- MAIN THREAD SIEVE (blocks UI!) ----------
function sieveMain(max) {
    // Intentionally synchronous (blocking) to show UI freeze
    const start = performance.now();
    const n = max;
    const sieve = new Uint8Array(n + 1);
    for (let p = 2; p * p <= n; p++) {
        if (sieve[p]) continue;
        for (let multiple = p * p; multiple <= n; multiple += p) {
            sieve[multiple] = 1;
        }
    }
    const primes = [];
    for (let i = 2; i <= n; i++) {
        if (!sieve[i]) primes.push(i);
    }
    const duration = Math.round(performance.now() - start);
    return { primes, duration };
}

// ---------- Worker orchestration ----------
function startWorker(max) {
    if (worker) worker.terminate();
    worker = new Worker('prime-worker.js');

    worker.onmessage = (e) => {
        const { type } = e.data;
        if (type === 'progress') {
            write(`Worker: computing... approx p=${e.data.approxP}`);
            updateProgress(e.data.percent);
        } else if (type === 'result') {
            write(`Worker finished in ${e.data.duration} ms`);
            timeEl.textContent = `Duration: ${e.data.duration} ms`;
            countEl.textContent = `Count: ${e.data.count}`;
            primesOut.textContent = JSON.stringify(e.data.sample, null, 2);
            updateProgress(100);
            setBusy(false);
            running = false;
        } else if (type === 'cancelled') {
            write('Worker cancelled');
            setBusy(false);
            running = false;
        }
    };

    worker.onerror = (err) => {
        console.error('Worker error', err);
        write('Worker error: see console');
        setBusy(false);
        running = false;
    };

    write('Worker started');
    setBusy(true);
    running = true;
    progressBar.style.width = '0%';
    worker.postMessage({ cmd: 'generate', max });
}

// ---------- Cancel ----------
function cancel() {
    if (worker) {
        worker.postMessage({ cmd: 'cancel' });
        // give worker some time to respond
        setTimeout(() => {
            try { worker.terminate(); } catch (e) { }
            worker = null;
        }, 200);
    }
    running = false;
    setBusy(false);
    write('Cancelled');
    updateProgress(0);
}

// ---------- Event handlers ----------
runMainBtn.addEventListener('click', () => {
    const max = parseInt(maxInput.value, 10) || 2000000;
    write('Running on main thread (UI will freeze!)');
    setBusy(true);
    running = true;
    progressBar.style.width = '0%';
    // Synchronous blocking call:
    const start = performance.now();
    const res = sieveMain(max);
    const duration = res.duration;
    timeEl.textContent = `Duration: ${duration} ms`;
    countEl.textContent = `Count: ${res.primes.length}`;
    primesOut.textContent = JSON.stringify(res.primes.slice(0, 20), null, 2);
    write('Main thread finished');
    setBusy(false);
    running = false;
    updateProgress(100);
});

runWorkerBtn.addEventListener('click', () => {
    const max = parseInt(maxInput.value, 10) || 2000000;
    startWorker(max);
});

cancelBtn.addEventListener('click', () => {
    cancel();
});

// ---------- Input -> frame delay monitor (console logging) ----------
let monitorRunning = false;
let obs = null;

function startMonitor() {
    if (monitorRunning) return;
    monitorRunning = true;
    document.getElementById('startMonitor').disabled = true;
    document.getElementById('stopMonitor').disabled = false;
    const handler = () => {
        const t = performance.now();
        requestAnimationFrame(() => {
            const delay = performance.now() - t;
            console.log('input->frame delay', Math.round(delay), 'ms');
        });
    };
    // attach to various user events
    ['click', 'keydown', 'input'].forEach(evt => window.addEventListener(evt, handler, true));
    obs = handler;
}

function stopMonitor() {
    if (!monitorRunning) return;
    monitorRunning = false;
    document.getElementById('startMonitor').disabled = false;
    document.getElementById('stopMonitor').disabled = true;
    ['click', 'keydown', 'input'].forEach(evt => window.removeEventListener(evt, obs, true));
    obs = null;
}

document.getElementById('startMonitor').addEventListener('click', startMonitor);
document.getElementById('stopMonitor').addEventListener('click', stopMonitor);

// simple UI: show keystrokes immediately
liveInput.addEventListener('input', (e) => {
    // intentionally tiny work - show responsiveness
    // if UI is frozen you will see this lag
    // no-op
});
