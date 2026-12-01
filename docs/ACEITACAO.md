# Verificação dos 50 critérios de aceitação

A coluna **Estado** registra o que foi entregue no código. As suítes citadas identificam onde reproduzir a verificação. Para saber quais passaram em cada navegador, consulte o [relatório de testes](TEST-REPORT.md). A validação com Safari, Apple Pencil e compartilhamento entre aparelhos físicos continua pendente. O [roteiro para iPad e iPhone](IOS-VALIDATION.md) descreve como realizá-la.

## Plano, PDFs e questões

| Nº | Critério | Estado e evidência |
|---:|---|---|
| 1 | Inicialização | Implementado. A entrada React aguarda a abertura do IndexedDB e a criação do plano antes de renderizar a revisão. A suíte de produção abre o build em um subdiretório. |
| 2 | Nove dias e 17 conteúdos | Implementado. Os dias 1 a 8 recebem dois conteúdos cada. O dia 9 recebe um. O teste de inicialização repetida em `src/backup/backup.test.ts` confere a distribuição e os IDs. |
| 3 | Renomear conteúdos | Implementado. O editor do dia altera o título no registro existente. A suíte `study.spec.ts` renomeia um conteúdo e o procura pelo novo nome depois de reabrir. |
| 4 | Reorganizar conteúdos | Implementado. O editor permite escolher dia e posição. A mudança conserva o ID do conteúdo e os vínculos. A suíte do modelo de estudo cobre transferência entre dias e reordenação. |
| 5 | Três espaços de PDF por conteúdo | Implementado. Teoria, Questões e Gabarito têm endereços estáveis para cada um dos 17 conteúdos. Os 51 espaços começam vazios. |
| 6 | Importar PDFs pelo seletor | Implementado. O leitor recebe um arquivo do aparelho, confere tamanho, assinatura e abertura pelo PDF.js. O limite é de 128 MiB por PDF. Arquivos protegidos precisam de uma cópia autorizada e desbloqueada. |
| 7 | Substituir PDFs pela interface | Implementado. O gerenciamento permite substituir, remover ou editar o vínculo. Para exercícios já cadastrados, a aluna identifica a mesma lista, remapeia sua ordem ou inicia uma nova versão. Há testes de substituição e preservação das tentativas em `src/pdf/materials.test.ts`. |
| 8 | Consultar PDFs locais offline | Implementado após o preparo offline. Arquivos importados ficam como binários no IndexedDB. O teste `pdf.spec.ts` abre material local com a rede desligada. Um PDF registrado apenas por endereço precisa de conexão ou de uma cópia local. |
| 9 | Hyperlinks compatíveis | Implementado para destinos internos e links externos HTTP(S) aceitos pelo leitor. O teste de PDF contém exemplos dos dois tipos. Destinos externos dependem do site. Scripts, formulários XFA e mídia incorporada têm restrições. |
| 10 | Preservar posição de leitura | Implementado. O leitor grava página, posição e zoom por versão do material. A suíte do leitor cobre a reabertura na página escolhida. A volta a um documento substituído usa o contexto da versão disponível. |
| 11 | Gerar painel de questões | Implementado. Informar a quantidade cria as questões numeradas. Reduzir a quantidade exige confirmação e arquiva registros excedentes. Há testes de validação, aumento, redução e reativação. |
| 12 | Separar resolução, correção e dúvida | Implementado. Uma tentativa resolvida pode aguardar correção. A dúvida pertence à questão e pode coexistir com um acerto. Os testes do modelo conferem os estados independentes e o denominador da taxa de acertos. |
| 13 | Preservar histórico de tentativas | Implementado. Refazer cria outra tentativa. Retificar o lançamento atual preserva sua identidade. Alterações da lista e de sua numeração preservam os vínculos históricos. Os testes de estudo cobrem também duas tentativas criadas concorrentemente. |
| 14 | Calcular indicadores com dados reais | Implementado. Revisão e Jornada leem os mesmos registros. A taxa inicial usa a primeira tentativa corrigida e a atual usa a última tentativa válida. Sem correções, a interface mostra “Ainda sem dados”. |
| 15 | Atualizar caderno de erros | Implementado. O caderno consulta erros, dúvidas e recuperações das questões ativas. O filtro reage às alterações salvas. O fluxo em `study.spec.ts` marca erro e dúvida e depois consulta a questão recuperada. |
| 16 | Refazer questões em recuperação | Implementado. O modo percorre as pendências e registra uma nova tentativa. Um acerto posterior preserva o erro anterior. A aluna pode remover a dúvida separadamente. |
| 17 | Ocultar gabarito no modo prova | Implementado. A interface de estudo, o gerenciamento e o leitor consultam a preferência de prova, inclusive ao receber uma rota de gabarito. A aluna pode habilitar a calculadora e encerrar a prova para corrigir. Arquivos previamente salvos fora do app continuam acessíveis no sistema. |

## Jornada, foco e ferramentas

| Nº | Critério | Estado e evidência |
|---:|---|---|
| 18 | Nove marcos interativos | Implementado. Cada marco aceita toque ou teclado e abre um painel com conteúdos, questões, progresso e acesso ao dia. A suíte `Journey.test.tsx` seleciona um marco pelo teclado. |
| 19 | Jornada ligada ao progresso real | Implementado. Cada trecho consulta o estado daquele dia. O teste conclui o dia 5 antes do dia 3 e confere que o dia 3 continua pendente. |
| 20 | Trilha ilustrada de natureza | Implementado em SVG local. A paisagem inclui planos de montanha, árvores, flores, riacho, ponte, trilha sinuosa e bandeira no cume. A disposição dos marcos se adapta ao formato vertical. A apreciação estética é visual. |
| 21 | Três modalidades de cronômetro | Implementado. Livre conta para cima. Personalizada e Pomodoro aceitam duração, descanso e número de ciclos. Os testes comparam tempos de cada modalidade. |
| 22 | Recuperar cronômetro após fechar | Implementado. O estado persiste com horários absolutos, pausas e segmentos. Ao reabrir, o app reconstitui as fases e limita o cálculo ao encerramento previsto. Mudanças inesperadas do relógio ou longas lacunas em sessão livre podem exigir revisão. A suspensão real pelo iPadOS permanece no roteiro físico. |
| 23 | Descontar descansos | Implementado. Somente intervalos de foco contribuem para o tempo líquido. A suíte simula descansos, pausa manual, retomada, término do programa e divisão na meia-noite local. |
| 24 | Evitar sessões duplicadas | Implementado. Início e encerramento usam uma transação sobre o mesmo registro ativo. O teste de concorrência dispara pares de comandos. Importações deduplicam por ID, e intervalos de foco sobrepostos contam uma vez. |
| 25 | Cronômetro flutuante entre seções | Implementado. A barra mostra o contador, o estado e o vínculo disponível. Permite recolher, pausar, retomar e voltar à tela de Foco. `Focus.test.tsx` percorre o fluxo entre Foco e Jornada. |
| 26 | Calculadora científica offline | Implementado. O interpretador e o histórico ficam no aparelho. Há testes de operações, precedência, trigonometria e modos angulares. A suíte de ferramentas inclui cálculo após desligar a rede. |
| 27 | Rascunho por toque e caneta | Implementado com validação física pendente. O canvas usa Pointer Events e aproveita pressão e inclinação quando fornecidas. Há modo exclusivo de caneta. Os exercícios automatizados usam ponteiro simulado. A resposta da Apple Pencil e a rejeição de palma variam por aparelho e navegador. |
| 28 | Salvar rascunhos | Implementado. Os traços vetoriais são persistidos por folha. O editor oferece desfazer, refazer e exportar PNG. A suíte de ferramentas reabre a folha offline e confere o traço gravado. |
| 29 | Editar anotações | Implementado. Título, texto e vínculo com o estudo são editáveis. Há salvamento automático e indicação de erro. `autosave.test.tsx` cobre conclusão da gravação, nova tentativa após falha e saída do editor. |
| 30 | Caderno de fórmulas | Implementado. A aluna pode cadastrar expressão, explicação e exemplo, organizar por conteúdo, favoritar e usar LaTeX. A renderização usa KaTeX local. A suíte de ferramentas cria e favorita uma fórmula sem rede. |
| 31 | Flashcards | Implementado. Cartões têm frente, verso, conteúdo, dificuldade e histórico. É possível revisar, virar o cartão e registrar se lembrou. Há testes de priorização e um fluxo de criação e reabertura. |
| 32 | Interface para iPad | Implementado com validação física pendente. A interface larga oferece barra lateral recolhível e painéis adaptáveis. A suíte de produção inclui 768 × 1024, 1024 × 768 e janela reduzida. Split View, VoiceOver e rotação com um PDF real constam no roteiro físico. |
| 33 | Interface para iPhone | Implementado com validação física pendente. Em largura compacta há barra inferior com Revisão, Jornada e Foco, ferramentas auxiliares e trilha vertical. A suíte de produção inclui 375 × 667 e 430 × 932. |
| 34 | Tema claro e escuro | Implementado. A configuração inicial acompanha o sistema. As escolhas claro, escuro e automático são persistidas. O tamanho de texto e a redução de movimento também são configuráveis. |
| 35 | Dois PDFs lado a lado | Implementado a partir de 850 px de largura da janela. O leitor permite escolher o segundo material, ajustar a divisão e economizar memória. `pdf.spec.ts` abre dois painéis. O limite efetivo com PDFs grandes depende da memória disponível. |

## Transferência, instalação e publicação

| Nº | Critério | Estado e evidência |
|---:|---|---|
| 36 | Exportar backup completo | Implementado. O arquivo `.mathbackup` inclui manifesto, registros e PDFs disponíveis no aparelho. Há teste de restauração em outra instalação. O pacote contém dados pessoais sem criptografia e tem limite de 160 MiB. |
| 37 | Fazer transferência rápida | Implementado. A modalidade rápida inclui referências dos materiais e permite selecionar os PDFs a enviar. A prévia identifica binários ausentes. A passagem do arquivo entre os aparelhos é manual. |
| 38 | Exportar somente materiais | Implementado. A modalidade inclui documentos, títulos e organização. Um teste de transferência confere a preservação de teoria estudada, tentativas e favoritos no destino. |
| 39 | Exportar seleção personalizada | Implementado. A aluna escolhe categorias e documentos individuais. A suíte de backup exporta e importa subconjuntos e confere o conteúdo recebido. |
| 40 | Prévia antes da importação | Implementado. O app analisa o arquivo antes de gravar. A tela apresenta origem, categorias, contagens, conflitos, PDFs ausentes e estimativa de espaço. A aplicação das mudanças exige confirmação. |
| 41 | Evitar duplicação na mesclagem | Implementado. Registros possuem IDs estáveis e PDFs usam SHA-256. Os testes repetem importações e conferem a unicidade de tentativas, sessões e arquivos. |
| 42 | Tratar conflitos | Implementado. Revisões por campo permitem combinar edições independentes. Divergências concorrentes e sessões sobrepostas chegam à aluna para decisão. Um timer ativo recebido entra como histórico recuperado até a exportação. |
| 43 | Proteger dados diante de importação inválida | Implementado. Esquema, tipos, inventário, limites e hashes são conferidos. A gravação e o ponto de recuperação local compartilham uma transação. Há testes com pacote adulterado, versão inválida e falha de espaço. |
| 44 | Manifesto PWA | Implementado. O manifesto declara português brasileiro, modo independente, início e escopo relativos e ícones. A suíte de produção lê o manifesto e requisita os ícones no subdiretório de teste. |
| 45 | Service Worker | Implementado. O pós-build gera `dist/sw.js` com inventário dos recursos locais e nome de cache por escopo e versão. Os testes do worker verificam as regras de instalação e atualização. |
| 46 | Uso offline | Implementado após a primeira preparação online em contexto seguro. As três seções, ferramentas, backup e materiais locais usam recursos no dispositivo. A suíte de produção desliga a rede e reabre o app. Uma limpeza dos dados do navegador pode exigir novo preparo e restauração de backup. |
| 47 | Configurar GitHub Pages | Configurado. O workflow em `.github/workflows/pages.yml` instala dependências, verifica tipos e lint, executa testes, gera o build e publica `dist/` após aprovação das verificações. Para publicar em um repositório próprio, seguir o guia de implantação e habilitar GitHub Actions como origem do Pages. |
| 48 | Preservar dados em atualizações | Implementado. A troca do Service Worker atualiza recursos estáticos e preserva o banco local. O app espera operações críticas de gravação antes da recarga. A suíte de produção simula uma segunda versão e verifica o perfil salvo. Manter o mesmo endereço e origem preserva o acesso aos dados daquele navegador. |
| 49 | Documentar instalação | Documentado. Há instruções no app e no guia de implantação para publicar, abrir o endereço no Safari e adicionar à Tela de Início. O roteiro físico inclui os ajustes que variam conforme a versão do sistema. |
| 50 | Relatar resultados dos testes | O relatório de testes reúne os comandos executados, resultados obtidos e verificações pendentes desta entrega. A validação no Safari de aparelhos físicos exige acesso ao hardware. |

Consulte os [resultados de execução](TEST-REPORT.md), o [guia de implantação e instalação](DEPLOYMENT.md) e as [regras do formato de backup](BACKUP-FORMAT.md).
