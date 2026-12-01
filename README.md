# Matemática para Joicy

Um caderno pessoal de revisão de matemática para iPad e iPhone. O plano inicial vai de 1º a 9 de dezembro de 2026, com prova em 10 de dezembro, 17 conteúdos editáveis e 51 espaços para PDFs. A aluna começa com o histórico em branco. Os documentos e o progresso ficam no navegador do aparelho.

## Usar o caderno

- **Revisão.** Abra um dia. Use o botão de edição de um conteúdo para renomeá-lo, mudar sua posição ou dia e informar a quantidade de questões. A estrela guarda o conteúdo em Favoritos. A busca encontra títulos, dias, dificuldades e notas locais. O botão de continuação na capa retoma o contexto salvo.
- **PDFs.** Abra Teoria, Questões ou Gabarito e selecione o arquivo em Arquivos. Também é possível cadastrar um link HTTPS. O leitor lembra página, posição e zoom. Permite busca em PDFs com texto, navegação por links compatíveis e dois documentos lado a lado em telas amplas. Ao trocar uma lista, indique se a edição conserva os exercícios, muda a ordem ou inicia outra versão. A tela explica o efeito antes de confirmar.
- **Questões.** Selecione o número, registre a resolução e depois confira o gabarito. A dúvida é independente do resultado. Corrigir um lançamento modifica a tentativa correspondente. Refazer cria outra tentativa. O Caderno de erros apresenta os itens para recuperar e o Modo prova permite deixar o gabarito oculto até o fim da sessão.
- **Jornada.** Os nove marcos abrem o dia correspondente. Consulte desempenho inicial e atual, dificuldades, tempo por data e conquistas. Abra o relatório para imprimir ou salvar em PDF pelo sistema.
- **Foco.** Escolha cronômetro livre, sessão personalizada ou Pomodoro. Vincule um conteúdo, ajuste os períodos e inicie. A barra flutuante acompanha a navegação. Somente intervalos de estudo entram na meta diária. O padrão é 180 minutos diários e ciclos de 50 minutos de foco e 10 de descanso.
- **Ferramentas.** A calculadora oferece histórico e modos DEG/RAD. Use o rascunho com dedo, mouse ou caneta e exporte uma imagem quando necessário. Guarde anotações, fórmulas e flashcards por conteúdo.
- **Configurações.** Edite o nome da aluna, o tratamento, a mensagem, as datas, as metas e a aparência. Os modos claro, escuro e automático, o tamanho do texto e a redução de animações ficam no próprio dispositivo.

## Transferir ou recuperar estudos

1. Em **Configurações → Dados locais → Transferência e backup**, escolha completo, rápido, materiais ou seletivo.
2. Toque em **Preparar arquivo** e **Baixar backup** ou use o compartilhamento oferecido pelo sistema. Confirme que o arquivo com a extensão `.mathbackup` está no aplicativo Arquivos.
3. No outro aparelho, abra a mesma tela, selecione o arquivo e confira a prévia. A mesclagem conserva campos independentes e solicita decisões quando duas edições concorrem. A restauração integral pede confirmação.
4. Depois da importação, abra um conteúdo e confira as questões e os PDFs. Em caso de engano, a tela de transferência permite recuperar o estado imediatamente anterior à importação. Para recuperar dados após limpeza do navegador ou troca de aparelho, importe um backup guardado fora da aplicação.

## Executar no computador

Requisitos para desenvolver: Node.js 22.13 ou superior, npm e espaço para as dependências. Para usar a versão publicada, basta um navegador recente. Prefira Safari com iOS/iPadOS 16.4 ou mais recente. A tabela de testes identifica os motores efetivamente exercitados.

```sh
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite. Para preparar e conferir a versão que será publicada:

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

Após o build, `npm run release:zip` reúne código, configuração, documentação, testes e arquivos compilados em `dist/entrega/Matematica-para-Joicy.zip`.

A integração offline é ativada no build de produção. O navegador exige HTTPS ou localhost para Service Worker e APIs criptográficas. Para executar as verificações em navegador:

```sh
npx playwright install --with-deps chromium webkit
npm run test:e2e
```

A suíte usa o build em `dist/` e inicia seu próprio servidor de teste. Em Linux com Chromium do sistema, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` pode apontar para o executável instalado.

## Publicar e instalar

O projeto inclui o workflow do GitHub Pages para a branch `main`. Coloque o código e o lockfile em um repositório autorizado, selecione **Settings → Pages → Source → GitHub Actions** e execute o workflow. O endereço só aparece após a publicação terminar. O manual detalha o primeiro envio, os testes, a implantação e a instalação. [Manual de publicação](docs/DEPLOYMENT.md)

No iPad ou iPhone, abra o endereço publicado no **Safari**, toque em **Compartilhar → Adicionar à Tela de Início**, ative **Abrir como App da Web** quando disponível e toque em **Adicionar**. Abra pelo ícone com internet na primeira vez e confira a disponibilidade offline em **Configurações → Instalação**. O ícone instalado pode ter armazenamento separado da aba do navegador. Transfira um backup caso já tenha estudado no Safari.

## Organização e manutenção

| Diretório | Responsabilidade |
|---|---|
| `src/main.tsx`, `Review.tsx`, `Settings.tsx`, `theme.css` | Navegação por hash, revisão, personalização e interface adaptativa |
| `src/db.ts`, `src/backup/` | IndexedDB com Dexie, transações, migrações, validação e arquivos de transferência |
| `src/study/`, `src/pdf/` | Conteúdos, tentativas, métricas e leitor PDF.js |
| `src/journey/`, `src/focus/`, `src/tools/` | Mapa, relatório, cronômetro, calculadora, notas, rascunhos, fórmulas e cartões |
| `public/`, `src/assets/`, `scripts/` | Manifesto, ícones, ilustrações e preparo do cache offline |
| `tests/` e `src/**/*.test.*` | Testes de domínio, persistência, componentes e fluxos no navegador |
| `.github/workflows/`, `dist/`, `docs/` | Automação de publicação, build estático e manuais |

O frontend usa React, TypeScript em modo estrito, Vite, CSS local, PDF.js, KaTeX, Lucide, Dexie, Zod e fflate. Os testes usam Vitest, Testing Library, fake-indexeddb e Playwright. Para alterar a estrutura persistente, crie uma migração e exercite a restauração de dados anteriores. Preserve os IDs dos conteúdos e teste o caminho relativo do worker PDF e do manifesto após atualizar dependências. A versão em produção serve somente arquivos estáticos.

- [Arquitetura](docs/ARCHITECTURE.md)
- [Modelo de dados](docs/DATA-MODEL.md)
- [Formato e limites dos backups](docs/BACKUP-FORMAT.md)
- [Relatório dos testes executados](docs/TEST-REPORT.md)
- [Checklist dos 50 critérios de aceitação](docs/ACEITACAO.md)
- [Validação física no iPad e no iPhone](docs/IOS-VALIDATION.md)

## Limites conhecidos

- PDFs locais funcionam offline depois da preparação da aplicação. Links dependem da disponibilidade do servidor remoto. O CORS pode impedir a cópia interna. PDFs digitalizados sem camada de texto precisam de OCR externo para pesquisa. PDFs criptografados exigem cópia desbloqueada. Mídia, scripts e formulários PDF complexos variam por leitor. O limite por PDF é 128 MiB.
- O navegador pode suspender JavaScript, áudio e vibração em segundo plano. A reabertura reconstrói a sessão pelos horários. Anomalias de relógio ou uma sessão livre aberta por mais de 24 horas sem referência segura exigem revisão manual do tempo.
- O iOS pode remover dados locais por falta de espaço. O backup completo é o meio de recuperação independente. A transferência é manual. O suporte a AirDrop e arquivos grandes depende da folha de compartilhamento e da memória do dispositivo. O importador aceita até 160 MiB por pacote, com até 24 MiB de dados estruturados.
- Pressão e eventos do Apple Pencil dependem do navegador e do hardware. A validação física inclui rejeição de palma, alternância de orientação, retorno após bloqueio e instalação em Tela de Início.
- O modo prova organiza os acessos dentro da interface. Arquivos já presentes no aparelho continuam disponíveis pelo sistema.
- Ao publicar em um repositório público, o código, o nome inicial e os textos incluídos podem ser vistos por outras pessoas. Os PDFs, anotações e backups pessoais são cadastrados depois, no dispositivo. Não os adicione ao repositório.
