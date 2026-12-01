# Publicar e instalar Matemática para Joicy

A aplicação roda integralmente no navegador. O GitHub Pages entrega os arquivos estáticos por HTTPS. O conteúdo inicial inclui o nome de Joicy e a dedicatória. As alterações feitas no aplicativo, as tentativas, os rascunhos e os PDFs importados ficam no armazenamento daquela instalação.

## 1. Preparar o repositório

1. Descompacte o pacote do projeto no computador. Localize a pasta que contém `package.json`, `src`, `public` e `.github`. Alguns gerenciadores de arquivos ocultam nomes que começam com ponto.
2. Entre no GitHub com uma conta autorizada a hospedar o projeto. Na opção **New repository**, escolha o nome do repositório. Para usar o GitHub Pages no plano gratuito pessoal, escolha um repositório público. Em um repositório público, qualquer pessoa poderá ler o código e os textos incluídos.
3. Em **GitHub Desktop**, selecione **File → Clone repository**, escolha o repositório e uma pasta local. Abra a pasta clonada no gerenciador de arquivos.
4. Copie para ela o conteúdo da pasta do projeto, inclusive `.github/workflows/pages.yml`, `.gitignore` e `package-lock.json`. O arquivo `package.json` e o diretório `.github` devem ficar na raiz, sem uma pasta intermediária. Copie apenas os arquivos de desenvolvimento. PDFs pessoais, arquivos de transferência, `node_modules`, `dist`, `.openai` e pastas de relatórios locais podem ficar fora.
5. No GitHub Desktop, confira a lista **Changes**, descreva a alteração em **Summary**, escolha **Commit to main** e depois **Push origin**. Se a branch principal tiver outro nome, altere `branches: [main]` em `.github/workflows/pages.yml` para corresponder.

## 2. Ativar o GitHub Pages

1. Na página do repositório, abra **Settings → Pages**. Em **Build and deployment → Source**, selecione **GitHub Actions**. Para fazer essa alteração é necessário acesso de administração ao repositório.
2. Abra **Actions → Publicar Matemática para Joicy → Run workflow**. Se o GitHub pedir a ativação do Actions, habilite-o para esse repositório e execute o workflow na branch que contém o projeto.
3. Aguarde as etapas **verificar** e **publicar**. A primeira instala as dependências fixadas no lockfile, verifica os tipos, executa lint e testes, monta a versão de produção e testa o resultado em Chromium e WebKit. A segunda publica a pasta `dist`.
4. Quando as duas etapas tiverem a marca verde, abra **Settings → Pages → Visit site**. Esse é o endereço real para enviar a Joicy. Também é possível abrir o resultado pela área **Deployments → github-pages**.
5. Faça o primeiro acesso com internet. Abra a Revisão, confira os nove dias e aguarde a preparação offline antes de desconectar o aparelho.

Se uma etapa falhar, abra seu nome em **Actions** e leia a primeira etapa vermelha. Confira a presença do lockfile e da pasta oculta `.github` caso o workflow não apareça. Uma mensagem de erro de permissão em **publicar** exige conferir a origem **GitHub Actions** e as regras do repositório para o ambiente **github-pages**. Anote o erro exibido antes de tentar novamente.

## 3. Instalar no iPad ou iPhone

1. Abra o endereço HTTPS publicado **no Safari do próprio aparelho**, conectado à internet.
2. Toque em **Compartilhar**, o ícone de um quadrado com uma seta para cima. No iPad ele costuma ficar na barra superior. No iPhone a posição varia conforme a versão e o layout do Safari.
3. Role a lista de ações e toque em **Adicionar à Tela de Início**. Se a ação estiver oculta, procure-a em **Editar Ações** ou no menu **Mais**, conforme a versão.
4. Confira o nome do ícone. Se aparecer **Abrir como App da Web**, habilite essa opção. Toque em **Adicionar** e abra o novo ícone na Tela de Início.
5. No primeiro uso pelo ícone, mantenha a conexão até o aplicativo indicar a disponibilidade offline. Ative o modo avião e reabra um dia para verificar a preparação. Volte a ativar a conexão depois do teste.

O processo utiliza a instalação de aplicativos web do Safari e dispensa App Store, Xcode, conta de desenvolvedor Apple e contratação de servidor. Importe os materiais e faça as revisões sempre pela instalação escolhida. Dependendo da versão do sistema, a aba do Safari e o aplicativo instalado podem ter armazenamentos separados. Use a transferência manual se precisar mudar entre eles.

## 4. Conferir uma alteração antes de publicar

Instale Node.js 22.13 ou mais recente e abra um terminal na pasta de `package.json`.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

Abra o endereço que o último comando imprimir. Para executar os testes em navegadores, mantenha o build em `dist`, abra outro terminal na mesma pasta e execute os comandos abaixo. Em Linux, `npx playwright install --with-deps chromium webkit` também instala as bibliotecas de sistema quando o administrador permite essa operação.

```sh
npx playwright install chromium webkit
npm run test:e2e
```

O teste serve o build em um subdiretório temporário para verificar os caminhos usados no GitHub Pages. A versão de desenvolvimento roda com `npm run dev`. A preparação offline só é habilitada no build de produção em HTTPS ou localhost.

## 5. Atualizar sem perder os estudos

1. Antes de uma alteração importante, exporte um backup completo pelo aplicativo instalado e guarde-o em Arquivos.
2. Envie a alteração ao repositório. O fluxo de publicação executa novamente.
3. Abra o aplicativo com internet. Quando a atualização aparecer, conclua gravações e transferências em andamento e escolha atualizar. O novo Service Worker troca os arquivos da interface e preserva o banco de estudos.
4. Se o endereço, o domínio ou a instalação mudar, exporte os dados na instalação antiga e importe na nova. Confira a prévia antes de aplicar a transferência.

O iOS pode liberar dados locais ao precisar de espaço ou quando a usuária limpa os dados do site. Guarde backups periódicos fora do armazenamento do navegador. Conteúdo acessado apenas por link pode depender da rede, do site de origem e das permissões de leitura entre domínios.
