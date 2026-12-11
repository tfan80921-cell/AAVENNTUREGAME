const { test, expect } = require('@playwright/test');

test('debug canvas structure', async ({ page }) => {
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/Aventura sobre Ruedas/);
  
  // Contar todos los canvas
  const canvasCount = await page.locator('canvas').count();
  console.log('Número de canvas en la página:', canvasCount);
  
  // Inspeccionar el primero
  const firstCanvas = page.locator('canvas').first();
  const box = await firstCanvas.boundingBox();
  console.log('Primer canvas bounding box:', box);
  
  // Intentar click en el primero
  try {
    await firstCanvas.click({ button: 'left' });
    console.log('Click en canvas exitoso');
    await page.waitForTimeout(500);
  } catch (e) {
    console.log('Error al click canvas:', e.message);
  }
  
  // Inspeccionar atributos del canvas
  const title = await firstCanvas.getAttribute('title');
  const role = await firstCanvas.getAttribute('role');
  console.log('Canvas title:', title);
  console.log('Canvas role:', role);
  
  // Intentar find by role group
  const group = page.locator('[role="group"]');
  console.log('Elementos role=group:', await group.count());
});
