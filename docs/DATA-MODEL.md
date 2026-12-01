# Dados locais e integridade

O IndexedDB `matematica-para-joicy` usa Dexie. A versão 3 possui as tabelas `rows`, `meta` e `binaries`. A migração da versão 1 acrescenta os metadados de revisão ausentes. A versão 3 lê materiais que a versão 2 armazenou como Blob e os converte na gravação do material, importação, redefinição ou recuperação.

| Tipo em `rows` | Conteúdo |
|---|---|
| `settings` | Perfil, preferências de aparência e foco, datas de revisão e de prova, meta e contexto de leitura ou estudo. |
| `topic` | Título, posição, dia, teoria estudada, favorito, edição da lista e justificativa de conclusão manual. Os IDs `topic-01` a `topic-17` são estáveis entre instalações. |
| `document`, `asset`, `reading` | O espaço é identificado por conteúdo e função. O PDF local é identificado por SHA-256, armazenado como ArrayBuffer em `binaries` e apresentado ao leitor como Blob. A posição de leitura pertence à versão específica do documento. Os 51 espaços começam disponíveis para preenchimento. |
| `question`, `attempt`, `completion` | Questão de uma versão de lista, tentativas individuais e eventos de conclusão. Uma questão arquivada conserva seu histórico. |
| `timer`, `session` | Um registro de cronômetro ativo e sessões encerradas com intervalos de foco, descanso e pausa. |
| `note`, `formula`, `flashcard`, `flashcardReview`, `sketch`, `calculation` | Produção da aluna, histórico, revisões e traços vetoriais das folhas. |
| `transfer` | Histórico de pacotes exportados e importados. |

A tabela `meta` guarda a identidade e o nome deste dispositivo e um único ponto de recuperação anterior à última importação ou redefinição. A restauração de outro aparelho mantém a identidade do aparelho que recebe o arquivo.

Cada registro possui `id`, `kind`, `rev`, `origin`, `createdAt`, `updatedAt`, `deleted` e `__clock`. O último campo reúne vetores de versão por campo editável. Uma escrita local incrementa a posição do próprio dispositivo no vetor correspondente. Os relógios de parede servem para exibição. A mesclagem compara a ancestralidade das alterações. Campos editados em paralelo podem convergir independentemente. Alterações concorrentes com valores divergentes exigem decisão explícita.

As funções `batch` e `atomic` aplicam alterações relacionadas dentro de uma única transação de leitura e escrita. A segunda permite decidir a alteração com base no estado mais recente dentro da mesma transação. A interface recebe o novo estado depois do commit. O canal BroadcastChannel e a atualização ao retornar à janela mantêm a visualização coerente entre abas do mesmo aparelho. A exclusão lógica preserva evidências para a mesclagem.

O Safari pode recusar a gravação direta de Blob ou File no IndexedDB. Ao abrir o aplicativo, o cache lê os metadados. O leitor busca apenas o PDF aberto e a exportação busca apenas os binários incluídos no pacote. A versão 3 prepara os bytes antes da transação final, relê os registros sob o bloqueio de escrita e grava o ArrayBuffer junto com a referência ao hash. O ponto de recuperação usa os mesmos bytes por referência. O arquivo binário pode ser liberado quando a instalação e o último ponto de recuperação tiverem deixado de referenciá-lo. Um pacote rápido leva a referência mesmo sem incluir o PDF. O progresso e a posição de leitura podem então ser restaurados antes de transferir o material.

Um backup exportado para Arquivos é a cópia independente do banco. O ponto de recuperação também está no IndexedDB e acompanha o destino dos dados locais se o sistema remover o armazenamento do site.
