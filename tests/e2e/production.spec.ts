import { expect, test, type Page } from '@playwright/test'

async function rendered(page: Page) {
  await expect(page.locator('main').first()).toBeVisible()
  await expect
    .poll(async () => (await page.locator('main').first().innerText()).length)
    .toBeGreaterThan(30)
}

test('manifesto, ícones, workers e componentes são preparados no subdiretório', async ({
  page,
  request,
}) => {
  await page.goto('./')
  await rendered(page)
  const manifest = await (await request.get('./manifest.webmanifest')).json()
  expect(manifest).toMatchObject({
    name: 'Matemática para Joicy',
    lang: 'pt-BR',
    scope: './',
    display: 'standalone',
  })
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status()).toBe(200)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const cached = await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith('joicy-app:'))
    return name ? (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname) : []
  })
  expect(cached.length).toBeGreaterThan(8)
  expect(cached.every((url) => url.startsWith('/revisao-joicy/'))).toBe(true)
  expect(cached.some((url) => /pdf\.worker/.test(url))).toBe(true)
  expect(cached.some((url) => url.endsWith('/index.html'))).toBe(true)
})

test('reabre sem rede e navega entre as três áreas, ferramentas e backup', async ({ page, context }) => {
  await page.goto('./')
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await rendered(page)
  for (const [hash, label] of [
    ['/dia/1', 'Conteúdo 1'],
    ['/jornada', 'Jornada'],
    ['/foco', 'Foco'],
    ['/ferramentas/calculator', 'Calculadora'],
    ['/backup', 'Importar'],
    ['/configuracoes', 'Configurações'],
  ]) {
    await page.evaluate((h) => {
      location.hash = h
    }, hash)
    await expect(page.locator('main').first()).toContainText(label, { ignoreCase: true })
  }
  await context.setOffline(false)
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true)
})

test('plano, Jornada e Foco se adaptam a seis dimensões e ao redimensionamento', async ({ page }) => {
  await page.goto('./')
  await rendered(page)
  for (const [width, height] of [
    [375, 667],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [540, 800],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const routes = [
      ['/revisao', 'Dia 01'],
      ['/jornada', 'Jornada'],
      ['/foco', 'Foco'],
      ['/dia/1', 'Conteúdo 1'],
    ]
    if (width === 375 || width === 540)
      routes.push(
        ['/pdf/topic-01/theory', 'Importar PDF'],
        ['/backup', 'Importar'],
        ['/configuracoes', 'Perfil'],
      )
    for (const [route, text] of routes) {
      await page.evaluate((h) => {
        location.hash = h
      }, route)
      await expect(page.locator('main').first()).toContainText(text, { ignoreCase: true })
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
          message: 'Largura da página em ' + width + ' × ' + height + ', rota ' + route,
        })
        .toBeLessThanOrEqual(1)
    }
  }
  await page.setViewportSize({ width: 375, height: 667 })
  const tabs = page.getByRole('navigation', { name: 'Navegação principal no celular' })
  await tabs.getByRole('link', { name: 'Foco', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Iniciar sessão' })).toBeVisible()
  await tabs.getByRole('link', { name: 'Revisão', exact: true }).click()
  await expect(page.locator('.day-card')).toHaveCount(9)
})

test('a atualização autorizada recarrega a interface e conserva o perfil salvo', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('./#/configuracoes')
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.getByLabel('Nome da aluna').fill('Joicy de teste')
  await page.getByRole('button', { name: 'Salvar perfil' }).click()
  await expect(page.getByText('Perfil salvo neste dispositivo.')).toBeVisible()
  await context.addCookies([{ name: 'joicy_test_release', value: '2', url: baseURL! }])
  await page.getByRole('button', { name: 'Instalação', exact: true }).click()
  await page.getByRole('button', { name: 'Verificar atualização' }).click()
  const apply = page.getByRole('button', { name: 'Aplicar atualização', exact: true }).last()
  await expect(apply).toBeEnabled()
  const reload = page.waitForEvent('domcontentloaded')
  await apply.click()
  await reload
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await expect(page.getByLabel('Nome da aluna')).toHaveValue('Joicy de teste')
  expect(
    await page.evaluate(async () => (await caches.keys()).some((k) => k.includes(':segunda-'))),
  ).toBe(true)
})
