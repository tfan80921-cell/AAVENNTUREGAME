const base = require('@playwright/test');

const test = base.test.extend({
  consoleLogs: async ({ page }, use) => {
    const startTime = Date.now();
    const entries = [];
    const waiters = [];

    function flushWaiters() {
      for (let i = waiters.length - 1; i >= 0; i--) {
        const waiter = waiters[i];
        const match = entries.find((entry) => waiter.predicate(entry.text, entry));
        if (match) {
          waiters.splice(i, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(match);
        }
      }
    }

    function onConsole(msg) {
      const entry = {
        elapsedMs: Date.now() - startTime,
        type: msg.type(),
        text: msg.text(),
        location: msg.location?.url || '',
      };
      entries.push(entry);

      // Imprime en vivo en la salida del runner para depuración inmediata
      console.log(`[browser:${entry.type} +${entry.elapsedMs}ms] ${entry.text}`);
      flushWaiters();
    }

    function onPageError(err) {
      const entry = {
        elapsedMs: Date.now() - startTime,
        type: 'pageerror',
        text: err?.message || String(err),
        location: '',
      };
      entries.push(entry);
      console.error(`[browser:pageerror +${entry.elapsedMs}ms] ${entry.text}`);
    }

    page.on('console', onConsole);
    page.on('pageerror', onPageError);

    const api = {
      entries,
      byType(type) {
        return entries.filter((e) => e.type === type);
      },
      waitFor(predicate, { timeout = 8000, label = 'log esperado' } = {}) {
        const matcher =
          typeof predicate === 'string'
            ? (text) => text.includes(predicate)
            : predicate instanceof RegExp
              ? (text) => predicate.test(text)
              : predicate;

        const existing = entries.find((e) => matcher(e.text, e));
        if (existing) return Promise.resolve(existing);

        return new Promise((resolve, reject) => {
          const waiter = {
            predicate: matcher,
            resolve,
            timer: setTimeout(() => {
              const idx = waiters.indexOf(waiter);
              if (idx !== -1) waiters.splice(idx, 1);
              const recent = entries.slice(-10).map((e) => `[${e.type}] ${e.text}`);
              reject(
                new Error(
                  `Timeout (${timeout}ms) esperando ${label}.\nÚltimos logs:\n${recent.join('\n')}`
                )
              );
            }, timeout),
          };
          waiters.push(waiter);
        });
      },
    };

    try {
      await use(api);
    } finally {
      for (const waiter of waiters) {
        clearTimeout(waiter.timer);
      }
      waiters.length = 0;
      page.off('console', onConsole);
      page.off('pageerror', onPageError);

      await base.test.info().attach('browser-console.json', {
        body: JSON.stringify(entries, null, 2),
        contentType: 'application/json',
      });
    }
  },
});

module.exports = { test, expect: base.expect };
