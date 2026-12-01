# Arquitetura

A unidade de distribuição é a pasta `dist/`. Um servidor HTTPS serve HTML, JavaScript, CSS, imagens, fontes, ícones e documentos de suporte do PDF.js. O uso cotidiano dispensa conta, banco remoto e chaves. Todo conteúdo pessoal entra pela interface depois da instalação.

## Inicialização e navegação

1. O navegador carrega a interface React. A abertura do IndexedDB conclui as migrações e a inicialização dos 17 conteúdos antes de mostrar o plano.
2. A rota fica depois de `#/`, preservando o botão Voltar e permitindo abrir diretamente uma tela em um servidor estático. A barra lateral e a navegação inferior compartilham os mesmos três destinos principais.
3. O estado de leitura, os cartões expandidos, a questão selecionada e a última rota de estudo ficam no banco. O leitor, as ferramentas e os módulos de análise usam carregamento sob demanda.
4. O Service Worker de produção prepara o cache de recursos versionados. O banco de estudos e o cache da aplicação têm ciclos de vida independentes. Uma atualização detectada espera a decisão da aluna e o fim das gravações críticas.

## Estatísticas

`src/study/model.ts` deriva os indicadores das questões ativas e tentativas. Uma tentativa nova preserva a anterior. A taxa inicial usa a primeira correção por questão e a atual usa a tentativa válida mais recente. Sem denominador, o painel exibe “Ainda sem dados”. Uma conclusão automática exige teoria estudada e uma lista válida, com pelo menos uma questão e correção de todas as questões ativas. Uma justificativa permite a conclusão manual e sua reversão.

A Jornada consulta as mesmas funções do painel de revisão. O calendário dos nove dias identifica o planejamento, enquanto o tempo líquido usa os intervalos de estudo distribuídos por data civil local. O relatório oferece a impressão do sistema.

## Materiais e produção da aluna

Os três espaços de documento de um conteúdo têm identidade estável. O binário usa hash SHA-256 e pode ser compartilhado entre espaços. O leitor carrega o worker e os recursos auxiliares locais do PDF.js. Anotações, fórmulas, tentativas e rascunhos utilizam os vínculos com os IDs do conteúdo e da questão, independentes do título e da ordem.

A calculadora interpreta uma gramática matemática local. O editor de fórmulas usa KaTeX, com fontes embarcadas. Os traços do rascunho preservam coordenadas e pressão quando disponível. O quadro é reconstruído a partir dos traços e pode ser exportado como PNG.

## Tempo e concorrência

O cronômetro materializa o estado ao abrir, retomar ou alterar uma sessão. Intervalos de foco e descanso têm referências de tempo próprias. As contagens da interface avançam a partir desse modelo, inclusive depois de suspensão. Uma transação no banco coordena alterações concorrentes do cronômetro entre abas. No histórico, descansos, pausas e intervalos sobrepostos são tratados pelo cálculo do tempo líquido.

## Transferência e dados

O pacote contém registros estruturados e os binários selecionados. O importador valida o inventário, a integridade, a versão e as referências antes da alteração. A prévia identifica mudanças concorrentes. A aplicação recalcula as decisões no momento da gravação e conserva um ponto local de recuperação. [Modelo de dados](DATA-MODEL.md) · [Formato de backup](BACKUP-FORMAT.md)

## Verificação de uma versão

Rode a checagem estática, os testes Vitest, o build e os testes Playwright do README. Use a matriz física para instalação pela Tela de Início, orientação, pressão da caneta, compartilhamento e retomada após bloqueio. O workflow usa as mesmas verificações antes de enviar o artefato estático para Pages. [Relatório de testes](TEST-REPORT.md) · [Validação Apple](IOS-VALIDATION.md)
