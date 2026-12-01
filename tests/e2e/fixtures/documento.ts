// Documento sintético, criado somente em memória para não distribuir materiais pessoais.
export function twoPagePDF() {
  const stream = (text: string) => {
    const body = 'BT /F1 18 Tf 40 730 Td (' + text + ') Tj ET'
    return '<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream'
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 7 0 R >> >> /Contents 5 0 R /Annots [8 0 R 9 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',
    stream('Aula - pagina um'),
    stream('Exercicios - pagina dois'),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Annot /Subtype /Link /Rect [35 720 250 760] /Border [0 0 0] /A << /S /URI /URI (https://example.org/matematica) >> >>',
    '<< /Type /Annot /Subtype /Link /Rect [35 630 250 670] /Border [0 0 0] /Dest [4 0 R /Fit] >>',
  ]
  let source = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, i) => {
    offsets.push(source.length)
    source += i + 1 + ' 0 obj\n' + object + '\nendobj\n'
  })
  const xref = source.length
  source += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) source += String(offset).padStart(10, '0') + ' 00000 n \n'
  return Buffer.from(
    source + 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n',
    'ascii',
  )
}
