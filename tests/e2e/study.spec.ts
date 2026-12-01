import { expect, test } from '@playwright/test'

test('edita e corrige offline, recupera um erro e conserva as tentativas após reabrir', async ({
  page,
  context,
}) => {
  await page.goto('./#/dia/1?topic=topic-01')
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Editar Conteúdo 1', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Editar conteúdo' })
  await dialog.getByLabel('Nome do conteúdo').fill('Razão e proporção')
  await dialog.getByLabel('Quantidade de questões').fill('1')
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click()
  await page.getByRole('button', { name: 'Teoria estudada' }).click()
  await page.getByRole('button', { name: 'Marcar resolvida' }).click()
  await expect(page.getByRole('button', { name: /Questão 1, Aguardando correção/i })).toBeVisible()
  await page.getByRole('button', { name: 'Errada', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Errada', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'Marcar dúvida', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Com dúvida', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.evaluate(() => {
    location.hash = '/erros'
  })
  await page.getByRole('button', { name: 'Iniciar recuperação' }).click()
  await page.getByRole('button', { name: 'Correta', exact: true }).click()
  await expect(page.getByRole('button', { name: /Histórico \(2\)/ })).toBeVisible()
  await page
    .getByRole('region', { name: 'Registros da questão 1' })
    .getByRole('button', { name: 'Com dúvida', exact: true })
    .click()
  await expect(page.getByRole('button', { name: 'Marcar dúvida', exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Recuperadas', exact: true }).click()
  await expect(page.locator('article').filter({ hasText: 'Razão e proporção' })).toContainText(
    'Recuperada',
  )
  await page.evaluate(() => {
    location.hash = '/dia/1?topic=topic-01'
  })
  await expect(page.getByRole('button', { name: /Razão e proporção.*Concluído/ })).toBeVisible()
  await page.getByRole('button', { name: 'Modo prova', exact: true }).click()
  await page.getByRole('button', { name: 'Começar prova' }).click()
  await expect(page.getByRole('link', { name: /Gabarito/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Encerrar modo prova', exact: true }).click()
  await page.getByRole('button', { name: 'Encerrar e corrigir' }).click()
  await expect(page.getByRole('link', { name: 'Gabarito', exact: true }).first()).toBeVisible()
})

test('temporizador flutuante recupera sessão, pausa e histórico', async ({ page }) => {
  await page.goto('./#/foco')
  await page.getByRole('button', { name: 'Livre', exact: true }).click()
  await page.getByRole('button', { name: 'Iniciar sessão' }).click()
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible()
  await page.evaluate(() => {
    location.hash = '/jornada'
  })
  await page.getByRole('button', { name: 'Pausar cronômetro' }).click()
  await expect(page.getByRole('button', { name: 'Retomar cronômetro' })).toBeVisible()
  await page.reload()
  await page.getByRole('link', { name: 'Abrir cronômetro' }).click()
  await page.getByRole('button', { name: 'Retomar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Revisar tempo' })).toBeVisible()
})

test('grava anotações e cartões no contexto do conteúdo', async ({ page }) => {
  await page.goto('./#/ferramentas/notes?topic=topic-01')
  await page.getByRole('button', { name: 'Nova', exact: true }).click()
  await page.getByLabel('Título', { exact: true }).fill('Propriedade das frações')
  await page
    .getByRole('textbox', { name: 'Texto', exact: true })
    .fill('Multiplicar os dois termos por 2 conserva a razão.')
  await page.getByLabel('Título', { exact: true }).click()
  await expect(page.getByRole('button', { name: /Propriedade das frações/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Texto', exact: true })).toHaveValue(/conserva a razão/)
  await page.evaluate(() => {
    location.hash = '/ferramentas/flashcards?topic=topic-01'
  })
  await page.getByRole('button', { name: 'Novo cartão' }).click()
  await page.getByLabel('Frente', { exact: true }).fill('Quanto é 25% de 40?')
  await page.getByLabel('Verso', { exact: true }).fill('10')
  await page.getByRole('button', { name: 'Salvar cartão' }).click()
  const savedCard = page.getByRole('heading', { name: 'Quanto é 25% de 40?', exact: true })
  await expect(savedCard).toBeVisible()
  await page.reload()
  await expect(savedCard).toBeVisible()
})
