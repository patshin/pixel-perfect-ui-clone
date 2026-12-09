/** Independent expected fixture values; do not read expected results from the implementation. */
export default async function({page,assert,check}) {
  const selected=await page.locator('#company').inputValue();
  const expectations={all:{total:'2,800',amounts:[1000,800,600,400],rows:4},bank:{total:'1,000',amounts:[1000],rows:1}};
  assert.ok(Object.hasOwn(expectations,selected));
  const expected=expectations[selected];
  await check('amount-and-rate',async()=>{
    assert.equal(await page.locator('#asset-total').innerText(),expected.total);
    assert.equal(await page.locator('#npl-rate').innerText(),'1.44%');
  });
  await check('table-values',async()=>{
    assert.equal(await page.locator('tbody tr').count(),expected.rows);
    assert.deepEqual(await page.locator('tbody td:nth-child(2)').allTextContents(),expected.amounts.map(n=>n.toLocaleString('zh-CN')));
    assert.deepEqual(await page.locator('tbody td:nth-child(4)').allTextContents(),Array(expected.rows).fill('1.44%'));
  });
  await check('chart-values',async()=>{
    assert.equal(await page.locator('#amount-axis').textContent(),'规模（亿）');
    const bars=await page.locator('.bar').evaluateAll(nodes=>nodes.map(n=>({amount:Number(n.getAttribute('data-amount')),height:Number(n.getAttribute('height')),y:Number(n.getAttribute('y'))})));
    assert.deepEqual(bars.map(b=>b.amount),expected.amounts);
    for(const [i,b] of bars.entries()){assert.equal(b.height,expected.amounts[i]/1000*96);assert.equal(b.y,128-b.height);}
  });
  await check('filter-controls',async()=>{
    await page.locator('#company').selectOption('bank');assert.equal(await page.locator('tbody tr').count(),1);assert.equal(await page.locator('#asset-total').innerText(),'1,000');
    await page.locator('#reset').click();assert.equal(await page.locator('tbody tr').count(),4);assert.equal(await page.locator('#asset-total').innerText(),'2,800');
    await page.locator('#company').selectOption(selected);
  });
}
