const { test, expect } = require('@playwright/test');

test('debug page structure', async ({ page }) => {
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/Aventura sobre Ruedas/);
  
  // Evaluar HTML completo
  const html = await page.evaluate(() => document.documentElement.outerHTML);
  // Buscar occurrences de 'canvas' en el HTML
  const canvasMatches = html.match(/<canvas[^>]*>/g);
  console.log('Canvas tags found:', canvasMatches ? canvasMatches.length : 0);
  if (canvasMatches) {
    canvasMatches.forEach((m, i) => {
      console.log(`Canvas ${i+1}:`, m.substring(0, 100));
    });
  }
  
  // Buscar Shadow DOM
  const shadowRoots = await page.evaluate(() => {
    const roots = [];
    function walk(node) {
      if (node.shadowRoot) roots.push(node.shadowRoot);
      node.childNodes.forEach(child => walk(child));
    }
    walk(document.documentElement);
    return roots;
  });
  console.log('Shadow roots found:', shadowRoots.length);
  
  // Buscar elementos con id o class relacionados con juego
  const gameDivs = await page.locator('*').allTextContents().then(texts => 
    texts.filter(t => /juego|game|three|webgl/i.test(t))
  );
  console.log('Elementos relacionados con juego:', gameDivs.length);
});
