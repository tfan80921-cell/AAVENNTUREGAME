const { test, expect } = require('./console-fixture');

test('capturar logs engine - trigger initialization', async ({ page, consoleLogs }) => {
  // 1. NAVEGAR y esperar carga
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/Aventura sobre Ruedas/);
  await page.waitForTimeout(3000);

  // 2. Intentar dar focus al canvas y triggerear engine init
  // Basado en el pattern: canvas.click() antes de teclado
  const canvas = page.locator('canvas').first();
  
  // Wait for canvas to be visible
  try {
    await canvas.waitFor({ state: 'visible', timeout: 5000 });
  } catch (e) {
    console.log('Canvas no visible dentro de 5s, continuar de todos modos');
  }
  
  // Click en canvas para dar focus
  const box = await canvas.boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(500);
    console.log('Click en canvas completado');
  }

  // 3. Disparar tecla Q para cambiar modo calidad (trigger engine console.log)
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(1000);

  // 4. Esperar log de calidad del engine
  const qualityWait = consoleLogs.waitFor(/Quality mode changed/i, {
    timeout: 8000,
    label: 'cambio calidad engine',
  });
  
  try {
    const qualityLog = await qualityWait;
    console.log('✅ Log calidad engine:', qualityLog.text);
  } catch (e) {
    console.log('❌ No se capturó log calidad engine en timeout');
  }

  // 5. Capturar todos los entries finales
  console.log('\n=== ENTRY FINAL ===');
  consoleLogs.entries.forEach((entry, i) => {
    console.log(`${i + 1}. [${entry.type} +${entry.elapsedMs}ms] ${entry.text}`);
  });

  const pageErrors = consoleLogs.byType('pageerror');
  console.log(`\nErrores de página: ${pageErrors.length}`);

  await expect(page).toHaveTitle(/Aventura sobre Ruedas/);
});
