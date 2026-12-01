# Embed Studio 2.6

Editor de mensagens para Discord com modelos de RPG, prévia clicável, webhooks salvos e formulários compartilháveis com envio de fotos.

## Abrir no computador

1. Extraia o ZIP e abra o terminal na pasta que contém o arquivo `package.json`.
2. Use o Node.js 22.13 ou superior. Os módulos do editor e do recorte de GIF já estão incluídos no ZIP.
3. Faça uma cópia de `.env.example` chamada `.env`. No PowerShell, use `Copy-Item .env.example .env`.
4. Gere uma chave com o comando abaixo e cole o resultado depois de `STUDIO_ADMIN_KEY=` no arquivo `.env`.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

5. Execute `npm start` e abra [o editor local](http://127.0.0.1:8787/). No PowerShell, `npm.cmd start` também funciona.

## Instalar no Android

1. Abra o endereço HTTPS do editor no Chrome do Android.
2. Toque em **Instalar app** no topo do editor e confirme. Se o Chrome ainda não tiver apresentado a janela, use o menu ⋮ e toque em **Instalar app** ou **Instalar e criar atalho**.
3. Abra **Embed Studio** pela tela inicial ou pela lista de apps. Ele abre em uma janela própria.

Após abrir o editor online pela primeira vez, você pode editar rascunhos, usar os modelos e selecionar imagens locais offline. Enviar ao Discord, consultar formulários publicados ou receber respostas exige conexão. Imagens externas precisam estar acessíveis para aparecer na prévia. [Ajuda do Chrome para instalar aplicativos web](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid)

O endereço local `127.0.0.1` só acessa o servidor que roda no próprio aparelho. Para instalar no celular, use o endereço HTTPS da hospedagem. A instalação do editor também funciona no GitHub Pages quando todos os arquivos estáticos desta versão são publicados juntos.

## Criar a mensagem do Discord

Em **Modelos → RPG**, escolha um dos sete exemplos e adapte títulos, campos, cores e texto. Na **Prévia do Discord**, clique no conteúdo que quer alterar. O editor seleciona o embed e abre o campo correspondente.

Passe o mouse sobre uma linha para ver as ações daquele ponto. **Adicionar coluna** cria um campo lado a lado. **Adicionar texto em linha inteira** insere um campo abaixo da linha. Nas áreas de mídia, escolha **Enviar imagem ou GIF** ou **Colar uma URL**. No celular, abra **Prévia** e toque no botão de adicionar da área desejada. Pelo teclado, use Tab até o botão e Enter ou Espaço para ver as opções.

Desative **Mostrar ações** para ver a composição sem os espaços de edição. Essa opção só afeta a prévia.

Em **Campos** ou na **Prévia**, escolha **Adicionar linha de 3 colunas** e preencha o título e o texto de cada coluna. Para aproveitar campos existentes, abra **Opções da linha** no primeiro deles e escolha **Colocar este e os próximos 2 em colunas**. Você também pode marcar **Mostrar lado a lado** nos três campos consecutivos. A ficha de exemplo traz **Vínculo** em largura inteira e **Origem**, **Classe** e **Nível** em três campos lado a lado.

O Studio envia cada coluna como um campo nativo. A prévia abre **Em colunas**. Selecione **Tela estreita** para ver como fica se o Discord empilhar os campos. Rascunhos do Studio da versão anterior mantêm os campos originais editáveis. Se você reabrir uma publicação que já foi enviada como bloco de texto, recrie as colunas a partir do rascunho original ou preencha os campos novamente. [Campos de embed do Discord](https://docs.discord.com/developers/resources/message#embed-field-structure)

O botão **Enviar imagem ou GIF** aparece em todos os campos de mídia. Use-o no **avatar do remetente**, no **ícone do autor**, na **imagem principal**, na **miniatura** ou no **ícone do rodapé**. Todos também aceitam URL. PNG, JPG, GIF e WebP aparecem na prévia. O editor aceita até 10 MB por arquivo e 25 MB de anexos por mensagem, sujeitos aos limites do Discord.

Depois de selecionar um arquivo, clique em **Ajustar recorte**. Escolha uma proporção, use o zoom e arraste a imagem para enquadrá-la. Os controles de posição também funcionam pelo teclado. Clique em **Aplicar recorte** para usar o resultado no embed. Enquanto edita o rascunho local, você pode reabrir o ajuste e escolher **Restaurar original**. O recurso também funciona nas imagens fixas dos modelos e nas fotos ou GIFs enviados pelo jogador no formulário.

O recorte de GIF mantém os quadros, os tempos e a repetição. Arquivos com muitos quadros ou dimensões grandes podem exigir uma versão menor. O editor recorta WebP estático. Para ajustar uma animação WebP, carregue uma versão em GIF. Os módulos de recorte e suas licenças estão em `assets`.

As imagens e os GIFs do embed são enviados como anexos. Para usar um arquivo no **avatar do remetente**, abra o editor no servidor Node com `PUBLIC_ORIGIN` apontando para o endereço HTTPS público do site e use a chave de administração. O servidor hospeda o arquivo para que o Discord possa buscar o avatar. No editor estático do GitHub Pages, use uma URL para o avatar do remetente.

Os arquivos usados pelo editor e pelos rascunhos ficam no navegador. O JSON exporta as referências das imagens locais. Se importar em outro navegador, selecione os arquivos novamente.

Em **Webhooks → Adicionar webhook**, dê um nome ao destino e cole a URL que o Discord mostra em **Configurações do canal → Integrações → Webhooks**. Em **Enviar mensagem**, escolha o webhook salvo. Use um canal de texto para receber respostas de formulários.

## Editar uma mensagem publicada

1. No Discord, abra o menu da mensagem e selecione **Copiar link da mensagem**.
2. No Studio, clique em **Abrir mensagem enviada**, cole o link e selecione o webhook que publicou a mensagem. Você também pode informar o ID da mensagem. Se usar apenas o ID para um tópico ou fórum, informe o ID do tópico.
3. Faça as alterações na prévia ou no editor e clique em **Salvar no Discord**. A atualização é aplicada ao mesmo post. O nome e o avatar do remetente continuam sendo os da publicação original. [Edição de mensagens de webhook do Discord](https://docs.discord.com/developers/resources/webhook#edit-webhook-message)

Depois de um envio pelo Studio, o botão **Editar esta mensagem** abre a publicação a partir da confirmação. Ao escolher **Sair da edição**, o Studio recupera a mensagem que você estava preparando antes. A edição publicada precisa de conexão e usa o webhook original.

## Publicar um formulário

1. Abra **Formulários** e conecte-se usando a chave de administração do servidor.
2. Use a ficha de personagem de exemplo ou escolha **Novo em branco**. Defina o título, o nome no link e as perguntas. É possível usar texto curto, texto longo e foto, com até 20 perguntas. Cada foto aceita até 8 MB e pode ocupar a imagem principal ou a miniatura do embed.
3. Na seção **Modelo do embed de resposta**, escreva o embed de saída ou copie aquele selecionado no editor. Uma pergunta com chave `nome` preenche `{{nome}}` no título, na descrição, no nome do autor, no rodapé ou nos campos do embed. Use **Adicionar linha de 3 colunas** e coloque uma variável no valor de cada campo para mostrar as três respostas lado a lado. Respostas de texto que você deixar sem variável são incluídas como campos adicionais. Para qualquer imagem fixa do modelo, envie um arquivo ou informe uma URL. Se o jogador anexar uma foto para a mesma área, a foto substitui a imagem fixa naquela resposta.
4. Escolha o webhook que receberá as respostas e clique em **Publicar formulário**. Copie o link ou clique em **Adicionar botão à mensagem** para usar o link numa publicação do Discord.
5. O jogador abre o link, preenche o modal no site e envia. O servidor usa o webhook para publicar o embed com as respostas e as fotos. Edite o formulário em **Formulários publicados** para manter o mesmo link ou despublique para desativá-lo.

## Hospedar os links para os jogadores

Execute `npm start` em uma hospedagem de Node.js com HTTPS e mantenha o processo online. Configure `HOST=0.0.0.0` se a plataforma precisar acessar o processo pelo IP interno. Use a porta fornecida pela hospedagem e defina `PUBLIC_ORIGIN` com o endereço HTTPS final do site, sem caminho. Monte um volume privado e persistente em `STUDIO_DATA_DIR`. Use uma instância do servidor por volume. Se houver proxy reverso, permita requisições multipart de pelo menos 17 MiB.

Compartilhe o link que o editor hospedado gerar. Um endereço `127.0.0.1` só abre no computador em que o servidor está rodando. O editor estático continua funcionando no GitHub Pages para editar e enviar mensagens. A publicação e a coleta dos formulários precisam do processo Node.

O navegador guarda os webhooks cadastrados apenas naquele site e perfil. Para um formulário publicado, o servidor guarda o webhook de destino em `forms.json` no volume privado. Os avatares e os arquivos fixos de modelos publicados ficam na pasta `media` do volume. Quem tiver o link do arquivo hospedado pode abri-lo. As respostas e fotos dos jogadores são encaminhadas ao Discord durante o envio e não são arquivadas pelo site. Mantenha a chave de administração, o arquivo `.env` e o volume fora de pastas públicas.

## Referências para os modelos de RPG

- **PhD20** mostra um embed usado para narrar um descanso longo. A mesma estrutura serve para recapitulações, itens encontrados e acontecimentos do cenário. Inspirou o diário, o bilhete e a gazeta. [Chronicle RPG Adventures with Discord Embeds](https://phd20.com/blog/chronicle-rpgs-with-discord-embeds/)
- **Avrae** usa embeds de ficha no Discord. A organização por informações curtas orientou a ficha de personagem e o arquivo de NPC. [Comandos do Avrae](https://avrae.io/commands/)
- **Discohook** permite experimentar a hierarquia de autor, título, cor, campos, rodapé e imagem antes do envio. Essa composição orientou o mural de missões e a convocação. [Editor do Discohook](https://discohook.app/) · [Projeto Discohook](https://github.com/discohook/discohook)

Envio de arquivos e limites de mensagem. [Webhooks do Discord](https://docs.discord.com/developers/resources/webhook) · [Mensagens do Discord](https://docs.discord.com/developers/resources/message)

## Testes

Execute `npm test` para verificar a ordem dos campos na prévia, a geometria do recorte, a publicação com chave, o envio multipart simulado, a persistência e os arquivos de instalação. O teste usa um servidor HTTP local e simula o Discord.
