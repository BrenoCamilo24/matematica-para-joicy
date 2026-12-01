# Relatório de testes de produção

Os testes utilizam dados temporários gerados em memória, perfis de navegador isolados e um PDF sintético de duas páginas com links. O plano inicial entregue à aluna começa com o progresso zerado.

## Resultados da versão de entrega

| Verificação | Resultado |
|---|---|
| Instalação limpa com o lockfile, em uma segunda pasta | `npm ci` instalou 270 pacotes. |
| Tipos e lint | `tsc --noEmit` e ESLint terminaram com código 0. |
| Domínio, componentes, persistência e Service Worker | 125 de 125 testes Vitest passaram em 15 arquivos. |
| Navegação em Chromium 156 no Linux | 12 de 12 cenários Playwright passaram no build final. |
| Navegação em WebKit 27.2 no Linux | 12 de 12 cenários Playwright passaram no mesmo build. |
| Build estático | Vite gerou a distribuição. O Service Worker preparou 334 recursos da versão `99a76cd481ab050d5a62`. |

A primeira rodada detectou uma incompatibilidade do WebKit ao gravar um PDF como Blob no IndexedDB. A versão de entrega armazena os bytes em uma tabela própria e só os lê ao abrir ou exportar o PDF escolhido. Um teste do banco verifica que a inicialização com materiais cadastrados não lê os binários. O leitor e a transferência também são exercitados nos navegadores.

## Ambiente e reprodução

A validação foi feita em Linux com Node.js 24.22.3 e Playwright 1.65.1. Os testes de interface carregam os arquivos de `dist` em `/revisao-joicy/`, com o mesmo modelo de caminhos de um projeto no GitHub Pages. O servidor de teste aceita conexões apenas em localhost. Para testar offline, a suíte espera um Service Worker ativo e desconecta o contexto do navegador antes de reabrir a aplicação.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Em uma máquina Linux nova, o comando `npx playwright install --with-deps chromium webkit` também prepara as bibliotecas do sistema. O navegador Chromium deste ambiente foi iniciado com o executável instalado na máquina. O WebKit utilizou o MiniBrowser distribuído pelo Playwright.

## Cobertura

| Área | Exercício da suíte |
|---|---|
| Plano e desempenho | Estado inicial dos 17 conteúdos em nove dias, identidade dos registros, mudança de dia e posição, contagem de questões, tentativas iniciais e atuais, conclusão com justificativa e recuperação de erros. |
| Tempo | Iniciar, interromper, retomar e finalizar sessões. Abrir outra seção com o cronômetro flutuante. Reconstruir estados por timestamps, separar foco e descanso e dividir tempo na virada de data. |
| Transferência | Prévia, conflitos, seleção, restauração, registros duplicados e operações transacionais. No navegador, duas instalações isoladas trocam um arquivo real, com importação repetida e leitura dos dados na instalação receptora. |
| Matemática e escrita | Cálculos científicos, histórico, fórmula em LaTeX, favoritos, anotação e flashcard. Desenhar, desfazer, refazer e exportar rascunho PNG com conferência da imagem. |
| Leitura | Selecionar PDFs para teoria, questões e gabarito. Renderizar páginas via PDF.js, exibir dois materiais, pesquisar texto, verificar o destino de link externo, seguir um destino interno e restaurar a página com a rede desligada. |
| Offline e atualização | Validar escopo e ícones do manifesto, cache de componentes e worker do leitor, navegabilidade em modo avião simulado. Disponibilizar uma geração diferente do Service Worker, aplicá-la e conferir a preservação do perfil local. |
| Layout | Exercitar as dimensões de 375 × 667, 430 × 932, 768 × 1024, 1024 × 768, 540 × 800 e 1440 × 900. Conferir navegação e largura do documento após redimensionar. |

A execução final aprovou **149 testes automatizados** (125 no Vitest e 24 no Playwright), com **zero falhas e zero testes ignorados** nessas suítes. O roteiro em aparelhos físicos permanece pendente.

## Alcance da validação

A execução em Chromium e WebKit para Linux exercita APIs reais de navegador, IndexedDB, canvas, arquivos e Service Workers. O bloqueio de tela do iOS, a instalação pelo menu de compartilhamento, o AirDrop, a pressão e rejeição de palma da Apple Pencil, a liberação de armazenamento pelo sistema e o comportamento sob baixa memória dependem do aparelho. As verificações manuais estão em `docs/IOS-VALIDATION.md`.

A suíte automatizada utiliza PDFs e backups pequenos. A capacidade para arquivos grandes varia com o espaço livre, a memória e a versão do sistema. A publicação em um repositório GitHub autorizado também depende da execução efetiva do workflow nessa conta.
