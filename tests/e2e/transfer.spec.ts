import { expect, test } from '@playwright/test'
import { twoPagePDF } from './fixtures/documento'

test('transfere cálculo e rascunho para outra instalação, com prévia e repetição offline', async ({
  browser,
  page,
  context,
  baseURL,
}, info) => {
  test.setTimeout(90_000)
  await page.goto('./#/ferramentas/calculator')
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.getByLabel('Expressão', { exact: true }).fill('80 * 15%')
  await page.getByLabel('Expressão', { exact: true }).press('Enter')
  await expect(page.locator('output')).toHaveText('= 12')
  await expect(page.getByRole('button', { name: /80 \* 15% = 12/ })).toBeVisible()
  await page.evaluate(() => {
    location.hash = '/ferramentas/sketch?topic=topic-01'
  })
  await page.getByRole('button', { name: 'Nova folha' }).click()
  const canvas = page.locator('canvas').first()
  await canvas.scrollIntoViewIfNeeded()
  const rect = await canvas.boundingBox()
  if (!rect) throw Error('A folha de rascunho está oculta.')
  const x = rect.x + rect.width / 3,
    y = rect.y + rect.height / 3
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 45, y + 20, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Desfazer traço' })).toBeEnabled()
  await page.evaluate(() => {
    location.hash = '/pdf/topic-01/theory'
  })
  await page
    .getByLabel('Selecionar PDF de Teoria')
    .setInputFiles({ name: 'Material.pdf', mimeType: 'application/pdf', buffer: twoPagePDF() })
  await expect(page.locator('.pdfViewer canvas').first()).toBeVisible()
  await page.evaluate(() => {
    location.hash = '/backup'
  })
  await page.getByRole('button', { name: 'Preparar arquivo' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar backup' }).click()
  const download = await downloadPromise
  const filepath = info.outputPath('transferencia.mathbackup')
  await download.saveAs(filepath)

  const other = await browser.newContext({ baseURL })
  try {
    const target = await other.newPage()
    await target.goto('./#/backup')
    await expect.poll(() => target.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await other.setOffline(true)
    for (let i = 0; i < 2; i++) {
      await target.getByLabel('Arquivo de backup').setInputFiles(filepath)
      const confirm = target.getByRole('button', { name: 'Confirmar importação' })
      await expect(confirm).toBeEnabled()
      await confirm.click()
      await expect(target.getByText(/Importação concluída/)).toBeVisible()
    }
    await target.evaluate(() => {
      location.hash = '/ferramentas/calculator'
    })
    await expect(target.getByRole('button', { name: /80 \* 15% = 12/ })).toHaveCount(1)
    await target.evaluate(() => {
      location.hash = '/ferramentas/sketch?topic=topic-01'
    })
    await expect(target.getByRole('button', { name: 'Desfazer traço' })).toBeEnabled()
    await target.reload()
    await expect(target.getByRole('button', { name: 'Desfazer traço' })).toBeEnabled()
    await target.evaluate(() => {
      location.hash = '/pdf/topic-01/theory'
    })
    await expect(target.getByText(/Disponível offline/).first()).toBeVisible()
    await expect(target.locator('.pdfViewer canvas').first()).toBeVisible()
    await expect(target.getByRole('heading', { name: 'Material', exact: true })).toBeVisible()
  } finally {
    await other.close()
  }
})
