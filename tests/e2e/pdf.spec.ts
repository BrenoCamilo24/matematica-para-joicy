import { expect, test } from '@playwright/test'

import { twoPagePDF } from './fixtures/documento'

test('importa três PDFs, mantém o hyperlink, abre painel duplo e restaura leitura offline', async ({
  page,
  context,
}) => {
  await page.goto('./#/pdf/topic-01/theory')
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  for (const slot of ['Teoria', 'Questões', 'Gabarito']) {
    await page
      .getByRole('navigation', { name: 'Tipos de material' })
      .getByRole('link', { name: slot, exact: true })
      .click()
    await page
      .getByLabel('Selecionar PDF de ' + slot)
      .setInputFiles({ name: slot + '.pdf', mimeType: 'application/pdf', buffer: twoPagePDF() })
    if (slot === 'Gabarito') await page.getByRole('button', { name: 'Mesma lista', exact: true }).click()
    await expect(page.getByText(/Disponível offline/).first()).toBeVisible()
    await expect(page.locator('.pdfViewer canvas').first()).toBeVisible()
  }
  await page
    .getByRole('navigation', { name: 'Tipos de material' })
    .getByRole('link', { name: 'Teoria' })
    .click()
  const link = page.locator('a[href="https://example.org/matematica"]')
  await expect(link.first()).toBeAttached()
  await page.locator('.annotationLayer [data-internal-link] a').first().click()
  await expect(page.getByLabel('Ir para página')).toHaveValue('2')
  await page.getByRole('button', { name: 'Página anterior' }).click()
  await page.getByRole('button', { name: 'Pesquisar no PDF' }).click()
  await page.getByLabel('Palavra no PDF').fill('Exercicios')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByText('1 de 1', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Pesquisar no PDF' }).click()
  await page.getByRole('button', { name: 'Dividir tela' }).click()
  await expect(page.locator('.pdfViewer')).toHaveCount(2)
  await page.getByRole('button', { name: 'Painel único' }).click()
  await page.getByLabel('Ir para página').fill('2')
  await page.getByLabel('Ir para página').press('Enter')
  await expect(page.getByLabel('Ir para página')).toHaveValue('2')
  // Sair pelo atalho garante a gravação da leitura antes de reabrir.
  await page.getByRole('link', { name: /Voltar ao conteúdo/ }).click()
  await page.getByRole('link', { name: /Teoria.*PDF disponível offline/ }).click()
  await expect(page.getByLabel('Ir para página')).toHaveValue('2')
  await page.reload()
  await expect(page.getByLabel('Ir para página')).toHaveValue('2')
  await expect(page.locator('.pdfViewer canvas').first()).toBeVisible()
})

test('preserva a questão ao ler sua página e reencontra notas e rascunhos no histórico', async ({
  page,
}) => {
  await page.goto('./#/pdf/topic-01/questions')
  await page.getByLabel('Selecionar PDF de Questões').setInputFiles({
    name: 'Exercícios.pdf',
    mimeType: 'application/pdf',
    buffer: twoPagePDF(),
  })
  await expect(page.getByLabel('Ir para página')).toHaveValue('1')
  await page.getByRole('link', { name: /Voltar ao conteúdo/ }).click()
  await page.getByRole('button', { name: 'Cadastrar questões' }).click()
  await page.getByLabel('Quantidade de questões').fill('2')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await page.getByRole('button', { name: 'Questão 2, Pendente', exact: true }).click()
  const editor = page.getByRole('region', { name: 'Registros da questão 2' })
  await editor.getByRole('button', { name: 'Histórico (0)' }).click()
  await editor.getByLabel('Página da questão no PDF').fill('2')
  await editor.getByRole('link', { name: 'Questões em PDF' }).click()
  await expect(page.getByLabel('Ir para página')).toHaveValue('2')
  const pdfTabs = page.getByRole('navigation', { name: 'Tipos de material' })
  await pdfTabs.getByRole('link', { name: 'Gabarito' }).click()
  await page.getByRole('link', { name: /Voltar ao conteúdo/ }).click()
  await expect(editor).toBeVisible()

  await editor.getByRole('link', { name: 'Rascunho', exact: true }).click()
  await page.getByRole('button', { name: 'Nova folha' }).click()
  await expect(page.locator('canvas.jt-canvas')).toBeVisible()
  const back = page.getByRole('link', { name: /Conteúdo 1 · Questão 2/ })
  await back.click()
  await editor.getByRole('button', { name: 'Errada', exact: true }).click()
  await editor.getByRole('link', { name: 'Rascunho', exact: true }).click()
  await expect(page.locator('canvas.jt-canvas')).toBeVisible()
  await back.click()

  await editor.getByRole('button', { name: 'Histórico (1)' }).click()
  await editor.getByRole('link', { name: 'Notas desta tentativa (0)' }).click()
  await page.getByRole('button', { name: 'Nova', exact: true }).click()
  await page.getByLabel('Texto', { exact: true }).fill('Conferir o sinal do denominador.')
  await page.getByLabel('Texto', { exact: true }).blur()
  await back.click()
  await editor.getByRole('button', { name: 'Nova tentativa' }).click()
  await editor.getByRole('button', { name: 'Histórico (2)' }).click()
  await editor.getByRole('link', { name: 'Notas desta tentativa (1)' }).click()
  await expect(page.getByLabel('Texto', { exact: true })).toHaveValue('Conferir o sinal do denominador.')
})
