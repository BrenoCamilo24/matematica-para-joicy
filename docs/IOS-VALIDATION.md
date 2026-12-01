# Validação em iPad e iPhone

A suíte Playwright executa o build em um subdiretório com viewport de iPhone compacto e grande, iPad em retrato e paisagem, janela reduzida e desktop. O relatório de testes acompanha os resultados efetivamente obtidos para esta entrega. Para reproduzir a suíte, gere o build, instale os navegadores Playwright e execute `npm run test:e2e`. Um projeto pode ser selecionado com `npm run test:e2e -- --project=webkit` ou `--project=chromium`.

## Roteiro para os aparelhos físicos

Os itens abaixo ficam para execução em Safari no aparelho. Registre modelo, versão do sistema, data e resultado em uma cópia deste roteiro.

| Fluxo | Como conferir |
|---|---|
| Instalar pelo Safari | Em Compartilhar, adicione o app à Tela de Início. Abra o ícone, aguarde o preparo offline e confirme a leitura dos rótulos com o tamanho de texto preferido. |
| Ler offline | Importe um PDF pessoal pelo seletor de Arquivos. Navegue entre páginas e volte após ativar o modo avião e fechar o aplicativo. Verifique imagem, zoom e página. |
| Abrir materiais externos | Teste um PDF com sumário, hyperlink externo e caracteres acentuados. Confira a mensagem de conexão ao usar uma referência externa estando offline. |
| Multitarefa de iPad | Reduza a janela em Split View, rotacione e retorne à largura anterior com um PDF aberto. Teste dois documentos lado a lado em largura suficiente. |
| Escrever à mão | Com uma Apple Pencil compatível, desenhe no rascunho, teste pressão, toque com o dedo, borracha e desfazer. Saia e confirme os traços ao voltar. |
| Tempo de foco | Inicie uma sessão curta, bloqueie a tela e reabra após o intervalo. Confira fase, duração líquida, pausa manual e contabilização na data local correta. |
| Transferir | Exporte um backup para Arquivos, use AirDrop ou outro canal escolhido e importe no segundo aparelho. Leia a prévia, confira PDFs, questões e o histórico. |
| Limite de espaço | Use arquivos descartáveis de teste. Confira a mensagem de erro quando o sistema recusar uma gravação e a integridade do estudo anterior. |
| Acessibilidade | Ative VoiceOver, aparência escura e reduzir movimento. Acesse os três destinos, controles do leitor, ajustes e campos. Verifique foco e navegação por teclado no iPad. |
| Atualizar durante os estudos | Inicie uma sessão, disponibilize um novo build no mesmo endereço e aplique a atualização após salvar o trabalho. Verifique dados e tempo após reabrir. |

O sistema pode suspender a página enquanto a tela está bloqueada. Alertas em primeiro plano dependem dos recursos e permissões do aparelho. A reconstrução do cronômetro usa os horários persistidos. O teste em aparelhos reais também permite observar limitações de memória com PDFs e pacotes grandes e características de pressão e rejeição de palma da Apple Pencil.
