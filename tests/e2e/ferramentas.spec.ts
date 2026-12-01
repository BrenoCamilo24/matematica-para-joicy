import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('rascunho vetorial preserva traços, desfaz, refaz e exporta a folha offline', async ({
  page,
  context,
}) => {
  await page.goto('./#/ferramentas/sketch?topic=topic-01')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Nova folha' }).click()
  const canvas = page.getByLabel('Folha de rascunho.', { exact: false })
  await expect(canvas).toBeVisible()
  await canvas.scrollIntoViewIfNeeded()
  const rect = await canvas.boundingBox()
  if (!rect) throw new Error('Folha sem dimensão')
  await page.mouse.move(rect.x + rect.width * 0.1, rect.y + rect.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.6, rect.y + rect.height * 0.3, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Desfazer traço' })).toBeEnabled()
  await expect(page.locator('.jt-sheet [role=status]')).toHaveText('Salvo neste dispositivo')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Desfazer traço' })).toBeEnabled()
  await page.getByRole('button', { name: 'Desfazer traço' }).click()
  await expect(page.getByRole('button', { name: 'Refazer traço' })).toBeEnabled()
  await page.getByRole('button', { name: 'Refazer traço' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar PNG' }).click()
  const png = await download
  // WebKit replaces spaces with underscores in the suggested local file name.
  expect(png.suggestedFilename()).toMatch(/^Folha[ _]1\.png$/)
  const file = await png.path()
  if (!file) throw new Error('Arquivo PNG ausente')
  const bytes = await readFile(file)
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([2000, 1480])
  await page.getByRole('button', { name: 'Nova folha' }).click()
  await expect(page.locator('.jt-sheetselect select option')).toHaveCount(2)
})

test('cadastra fórmula LaTeX e executa cálculo científico com a rede desligada', async ({
  page,
  context,
}) => {
  await page.goto('./#/ferramentas/formulas?topic=topic-01')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Nova fórmula' }).click()
  await page.getByLabel('Título', { exact: true }).fill('Área do círculo')
  await page.getByLabel('Fórmula', { exact: true }).fill('A=\\pi r^2')
  await page.getByLabel('Usar LaTeX').check()
  await page.getByLabel('Explicação', { exact: true }).fill('r é o raio do círculo.')
  await page.getByRole('button', { name: 'Salvar fórmula' }).click()
  await expect(page.locator('article .katex')).toBeVisible()
  await page.getByRole('button', { name: 'Favoritar fórmula' }).click()
  await page.getByRole('button', { name: 'Favoritas', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Área do círculo' })).toBeVisible()
  await page.evaluate(() => {
    location.hash = '/ferramentas/calculator'
  })
  await page.getByLabel('Expressão', { exact: true }).fill('2(5+sen(30))')
  await page.getByRole('button', { name: '=', exact: true }).click()
  await expect(page.locator('output')).toHaveText('= 11')
  await page.reload()
  await expect(page.getByRole('button', { name: /Graus.*sen\(30\).*11/ })).toBeVisible()
})
