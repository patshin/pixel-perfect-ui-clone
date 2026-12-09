/** Fixed synthetic fixture expectations; all numbers are invented test data. */
export default async function check({ page, assert }) {
  const initial = await page.locator('tbody tr').evaluateAll(rows => rows.map(row => ({
    company: row.querySelector('.company').textContent,
    amount: Number(row.dataset.amount),
    rate: Number(row.dataset.rate),
  })));
  assert.deepEqual(initial, [
    { company: '示例银行', amount: 6200, rate: 1.12 },
    { company: '示例寿险', amount: 4200, rate: 0.65 },
    { company: '示例租赁', amount: 1800, rate: 1.9 },
    { company: '示例零售', amount: 900, rate: 2.6 },
  ]);
  assert.equal(await page.locator('#asset-total').textContent(), '13,100');
  assert.equal(await page.locator('#npl-total').textContent(), '154.34');
  assert.equal(await page.locator('#npl-rate').textContent(), '1.18%');
  assert.equal(await page.locator('#chart .bar').count(), 4);
  assert.equal(await page.locator('#chart polyline').count(), 1);
  assert.equal(await page.locator('img,canvas').count(), 0);
  const chartValues = await page.locator('#chart .bar').evaluateAll(bars => bars.map(bar => Number(bar.dataset.amount)));
  assert.deepEqual(chartValues, [6200, 4200, 1800, 900]);
  await page.locator('#company').selectOption('示例银行');
  assert.equal(await page.locator('tbody tr').count(), 1);
  assert.equal(await page.locator('#asset-total').textContent(), '6,200');
  assert.equal(await page.locator('#npl-rate').textContent(), '1.12%');
  assert.equal(await page.locator('#chart .bar').count(), 1);
  await page.locator('#reset').click();
  await page.locator('#sort-amount').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('tbody tr:first-child .company').textContent(), '示例零售');
  assert.equal(await page.locator('#amount-heading').getAttribute('aria-sort'), 'ascending');
  await page.locator('#reset').click();
  assert.equal(await page.locator('tbody tr').count(), 4);
  assert.equal(await page.locator('#asset-total').textContent(), '13,100');
}
