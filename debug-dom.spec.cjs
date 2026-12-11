const { test, expect } = require('@playwright/test');

test('inspeccionar DOM completo - qué hay en body', async ({ page }) => {
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  const html = await page.evaluate(() => document.documentElement.outerHTML);
  
  // Buscar canvas en el HTML
  const canvasMatches = html.match(/<canvas[^>]*>/g);
  console.log('Canvas tags in HTML:', canvasMatches ? canvasMatches.length : 0);
  
  if (canvasMatches) {
    canvasMatches.forEach((m, i) => {
      console.log(`Canvas ${i+1}:`, m.substring(0, 200));
    });
  }
  
  // Buscar elementos con three en el body
  const hasThree = /three|Three|THREE/i.test(html);
  console.log('¿Contiene THREE?', hasThree);
  
  // Buscar script tags
  const scripts = html.match(/<script[^>]*>/g);
  console.log('Script tags:', scripts ? scripts.length : 0);
  if (scripts) {
    scripts.forEach((s, i) => {
      const srcMatch = s.match(/src="([^"]+)"/);
      if (srcMatch) {
        console.log(`Script ${i+1}: ${srcMatch[1]}`);
      }
    });
  }
  
  // Buscar errors en consola o mensajes
  const pre = await page.locator('pre').first().textContent();
  if (pre) {
    console.log('Contenido <pre>:', pre.substring(0, 500));
  }
  
  // Título de la página
  const title = await page.title();
  console.log('Título:', title);
});
