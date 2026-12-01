# Transferência manual de estudos

Em **Configurações → Dados locais → Transferência e backup**, dê um nome a cada aparelho para reconhecer a origem dos arquivos. Gestos e ações de compartilhamento variam entre versões do Safari.

1. No aparelho de origem, escolha o tipo de exportação e toque em **Preparar arquivo**.
2. Toque em **Baixar backup** e salve o arquivo .mathbackup nos Arquivos. **Compartilhar** aparece quando o navegador informa que aceita o arquivo. O menu do sistema pode oferecer AirDrop, iCloud Drive e outros destinos.
3. No aparelho de destino, abra a mesma tela, toque em **Escolher arquivo** e localize o pacote.
4. Confira origem, data, categorias, estimativa de espaço e conflitos na prévia. Para cancelar, toque em **Cancelar**. O banco continua intacto até confirmar.
5. Escolha como importar e confirme. Uma cópia local do estado anterior fica em **Recuperação local** até a próxima importação ou redefinição.

| Exportação | Dados enviados |
|---|---|
| Backup completo | Todo o banco de estudos, inclusive PDFs disponíveis localmente, histórico e marcas de exclusão. A identidade física de origem acompanha o manifesto. |
| Transferência rápida | Planejamento, progresso, cadernos, configurações, referências aos documentos e leitura. É possível marcar PDFs específicos. A comparação da lista de PDFs usa o inventário da última exportação local. |
| Somente materiais | Títulos, dias, ordem, arquivos e links cadastrados. Os campos de progresso ficam fora do pacote. |
| Personalizada | Categorias e documentos escolhidos. Inclua as questões e o planejamento relacionados ao transferir anotações vinculadas. |

A mesclagem une registros por ID e arquivos por hash. Uma importação repetida mantém o mesmo número de questões, tentativas e sessões. Para versões concorrentes, escolha o dado local ou o recebido. Em cadernos compatíveis, **Preservar ambas** conserva uma cópia separada. Em sessões sobrepostas é possível preservar os dois registros, escolher um deles e conferir o histórico em Foco. Minutos coincidentes contam uma vez. Um cronômetro ativo transferido entra no histórico até o horário de exportação e o cronômetro ativo no destino continua disponível na mesclagem. Para continuar contando no aparelho novo, inicie uma sessão nele.

Uma restauração integral exige um pacote completo e confirmação de substituição. Antes, use **Preparar cópia de segurança** e salve o arquivo gerado. O aplicativo grava o ponto de recuperação local e aplica a importação na mesma transação. Erros de gravação ou falta de espaço fazem a transação voltar ao estado anterior. A restauração local posterior descarta as edições feitas após aquele ponto.

Se faltar um PDF no destino, envie o arquivo em uma transferência complementar ou abra o espaço do material para importar o original. O endereço externo, quando cadastrado, também está disponível. A quantidade de PDFs ausentes na prévia é calculada com o inventário deste aparelho.

## Layout do arquivo

Formato `matematica-para-joicy`, versão 1. A extensão .mathbackup corresponde a um ZIP com entradas armazenadas, sem recompressão. O próprio app lê os arquivos que gera.

- `manifest.json` identifica pacote, origem, aparelho, horário, versão do aplicativo, modalidade, categorias e inventário.
- `data/rows.json` guarda os registros e as revisões por campo. Traços do rascunho são vetores numéricos.
- `assets/pdfs/<sha256>.pdf` guarda cada PDF uma vez em binário.

A validação confere esquema, tipos, nomes de entrada, manifesto, tamanhos compactado e expandido, unicidade de IDs e caminhos, referências, versões, protocolo dos links e SHA-256 do inventário. O leitor aceita até 512 entradas, 80.000 registros, 24 MiB de JSON de dados e 160 MiB de pacote. Estruturas excessivamente profundas e extensões fora do formato são rejeitadas. A distribuição do aplicativo pelo GitHub Pages não inclui backups.

O arquivo contém materiais privados sem criptografia. Os hashes verificam a integridade dos dados e não autenticam a pessoa que criou o arquivo. Receba backups de origem conhecida. Se o sistema limitar arquivos grandes, use **Personalizada**, selecione menos PDFs por vez e transfira pelos Arquivos. O aplicativo processa o pacote localmente e o espaço disponível no iOS depende da política do sistema.
