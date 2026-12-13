# PixelForge Studio --- Documentação da Engine

**Versão documentada:** MVP 0.5.0\
**Tipo:** editor local de jogos 2D com foco em plataforma\
**Idioma:** português

> Esta documentação descreve o código da versão 0.5.0. Ela separa os
> recursos existentes dos recursos que ainda não fazem parte da Engine.
> Não considere uma possibilidade futura como uma funcionalidade já
> implementada.

## 1. O que é o PixelForge Studio?

O PixelForge Studio é um ambiente local para montar cenas 2D, criar
recursos visuais, configurar objetos e testar uma fase de plataforma
usando arquivos `.func`.

A Engine é composta por duas partes principais:

1.  **Studio/editor:** permite criar projetos, desenhar Models, montar o
    mapa, posicionar instâncias e associar Functions.
2.  **Runtime Play:** interpreta as Functions reconhecidas e executa uma
    prévia jogável da cena.

A versão 0.5.0 é um MVP. Ela já permite montar e jogar fases simples de
plataforma, mas ainda não é uma Engine completa com editor de código
geral, física avançada ou exportação de executáveis.

## 2. Requisitos e inicialização

### Requisitos

-   Windows, macOS ou Linux com navegador moderno.
-   Node.js 18 ou superior (forma recomendada) ou Python 3 para servir
    os arquivos.
-   Chrome, Edge ou Firefox atualizado.
-   Não há dependências npm externas obrigatórias e não é necessário
    acesso à internet depois que os arquivos estiverem disponíveis.

### Windows

1.  Abra a pasta do projeto.
2.  Execute `INICIAR.bat`.
3.  O navegador deverá abrir em `http://localhost:4173`.

### Inicialização manual com Node.js

No terminal, dentro da pasta que contém `package.json`, execute:

``` bash
npm start
```

Depois acesse `http://localhost:4173`.

### Inicialização manual com Python

``` bash
python -m http.server 4173 --bind 127.0.0.1
```

Depois acesse `http://localhost:4173`.

O servidor Node incluído é um servidor estático local. Ele entrega HTML,
CSS, JavaScript, JSON, imagens, arquivos `.func` e Markdown; não é um
servidor de jogo multiplayer nem um backend de contas.

## 3. Visão geral da interface

O fluxo principal é:

`Project Manager → Studio → Play → Studio`

### 3.1 Project Manager

É a tela inicial. Nela é possível:

-   Criar um projeto com **Add New Game**.
-   Abrir um projeto existente.
-   Excluir um projeto armazenado no navegador.
-   Importar um backup JSON de projeto.
-   Visualizar nome, tipo, data de atualização, quantidade de Models e
    quantidade de objetos na cena.

Os projetos recentes são armazenados no dispositivo/navegador atual.

### 3.2 Studio

A tela de edição possui quatro áreas:

-   **Models:** biblioteca de recursos visuais do projeto.
-   **Hierarchy:** lista de instâncias presentes na cena.
-   **Viewport:** área visual para montar e editar o mapa.
-   **Inspector:** propriedades da instância selecionada e associações
    de Functions.
-   **File Explorer:** arquivos do projeto e biblioteca Model Functions.

A barra superior contém retorno ao Project Manager, nome do projeto,
estado de salvamento, Configurar mapa, Play, Exportar e Salvar projeto.

## 4. Projetos, armazenamento e backup

### Armazenamento local

O PixelForge usa IndexedDB do navegador, com banco `PixelForgeStudioDB`
e armazenamento `projects`.

Isso significa:

-   Os projetos ficam no perfil local do navegador e dispositivo.
-   Limpar os dados do site/navegador pode apagar os projetos locais.
-   Projetos não são sincronizados automaticamente entre computadores ou
    navegadores.
-   Recomenda-se exportar backups periodicamente.

### Exportar

O botão **Exportar** gera um arquivo JSON com os dados do projeto. O
nome segue o formato `<nome-do-projeto>.pixelforge.json`.

### Importar

Use **Importar projeto** no Project Manager e selecione um backup JSON
válido. O projeto importado recebe um novo identificador e o sufixo
`(Importado)` no nome.

### Estrutura inicial de um projeto

Um projeto novo contém, em termos conceituais:

``` text
My Game/
├── Scenes/
│   └── Level1.scene
├── Models/
├── Functions/
└── Assets/
```

A cena atual é armazenada em `project.scene` e sincronizada com o
arquivo `Scenes/Level1.scene`.

## 5. Models e recursos visuais

Um **Model** é um recurso visual reutilizável. Uma **instância** é uma
ocorrência desse Model posicionada no mapa.

Exemplo: um Model chamado `Bloco` pode ser usado para criar muitas
instâncias de plataforma. Alterar a posição de uma instância não cria
outro desenho.

### Criar um Model

1.  Na lateral esquerda, clique no botão `+` ao lado de Models.
2.  Escolha o tamanho do canvas oferecido pelo Studio.
3.  Desenhe o recurso no Pixel Art Studio.
4.  Salve o Model.

Os Models guardam nome, dimensões e imagem em formato Data URL (PNG).

### Inserir na cena

Use a ação de adicionar à cena no cartão do Model. A instância será
criada com posição inicial e dimensões derivadas do Model.

### Ações de Model

O painel de Models permite selecionar, editar e excluir um Model, além
de controlar sua visibilidade na cena. Excluir um Model também remove as
instâncias que o utilizam e troca o background para cor sólida caso
aquele Model fosse o background.

## 6. Pixel Art Studio

O Pixel Art Studio cria e edita a imagem de um Model.

### Ferramentas disponíveis

  Ferramenta    Função
  ------------- -----------------------------------------------
  Lápis         Desenha pixels com a cor atual.
  Borracha      Apaga pixels, deixando transparência.
  Balde         Preenche uma região contígua com a cor atual.
  Conta-gotas   Seleciona a cor de um pixel existente.
  Seleção       Marca uma área retangular.
  Linha         Desenha uma linha.
  Retângulo     Desenha o contorno de um retângulo.
  Círculo       Desenha o contorno de uma elipse/círculo.

### Edição e visualização

-   Escolha a cor pelo seletor ou pela paleta.
-   Desfazer e refazer ficam disponíveis durante a sessão de edição.
-   Limpar canvas apaga o desenho.
-   Apagar seleção limpa a região selecionada.
-   A grade pode ser ligada ou desligada.
-   Zoom aumenta e diminui a visualização; não altera os pixels salvos.
-   O editor atual trabalha com **uma camada de desenho por Model**.

A seleção é uma região para apagar; ainda não é uma ferramenta de
mover/copiar pixels.

## 7. Viewport e montagem do mapa

O Viewport representa o mundo 2D em que os objetos serão posicionados.

### Ferramentas de visualização

-   **Selecionar:** seleciona uma instância e permite movê-la ou
    redimensioná-la.
-   **Mover visualização (Pan):** desloca a câmera do editor.
-   **Grade:** mostra ou esconde a grade.
-   **Zoom:** controle deslizante e botões de aumentar/diminuir.
-   **Enquadrar mapa:** ajusta a visualização para mostrar os limites
    completos do mapa.

Também é possível usar o botão do meio do mouse ou a ferramenta Pan para
navegar.

### Selecionar e transformar instâncias

-   Clique em uma instância para selecioná-la.
-   Arraste o corpo para mover.
-   Arraste a alça do canto inferior direito para redimensionar.
-   As posições e dimensões são limitadas pelos limites do mapa.
-   A rotação pode ser alterada pelo Inspector.

O Viewport utiliza coordenadas do mundo. Zoom muda apenas a
visualização, não as dimensões reais do mapa ou dos objetos.

### Configurar mapa

Clique em **Configurar mapa** para definir:

-   Largura do mapa.
-   Altura do mapa.
-   Background por cor sólida ou por um Model.
-   Ajuste do Model de background.

Os três modos de imagem são:

  -----------------------------------------------------------------------
  Modo                                Resultado
  ----------------------------------- -----------------------------------
  `cover`                             Preenche o mapa mantendo a
                                      proporção; partes excedentes podem
                                      ser cortadas.

  `contain`                           Mostra a imagem inteira mantendo a
                                      proporção; pode deixar áreas com a
                                      cor base.

  `tile`                              Repete a imagem em seu tamanho
                                      original.
  -----------------------------------------------------------------------

O background é uma propriedade do mapa, não uma instância comum da cena.

## 8. Hierarchy e Inspector

### Hierarchy

A Hierarchy lista as instâncias da cena. Selecionar um item na lista
também seleciona o objeto no Viewport.

### Inspector

Para uma instância selecionada, o Inspector permite editar:

-   Position X e Position Y.
-   Width e Height.
-   Rotation.
-   Category.
-   Functions associadas.

As categorias disponíveis são:

-   `Player`
-   `Enemies`
-   `Environment`
-   `Blocks`

A categoria ajuda a organizar o objeto e é usada como fallback para
localizar o Player quando não existe uma Function `player()` associada.
Para o fluxo recomendado, associe sempre `Player.func`.

### Associar Functions

1.  Selecione a instância.
2.  No Inspector, localize a seção Functions.
3.  Clique em **Add New Function**.
4.  Marque uma ou mais Functions existentes no projeto.
5.  Confirme a associação.

Uma associação pode ser ativada/desativada pelo checkbox ou removida
pelo botão `×`.

O runtime lê os arquivos associados à instância. O nome declarado na
função `.func` determina a chave de configuração que o runtime procura.
Por isso, preserve os nomes esperados nos modelos oficiais.

## 9. File Explorer e arquivos do projeto

O File Explorer combina:

-   Biblioteca original `Model Functions`, somente leitura no Studio.
-   Pastas e arquivos do projeto atual.

### Pastas iniciais

-   `Scenes`: arquivos de cena.
-   `Models`: referência/organização de Models.
-   `Functions`: arquivos `.func` do projeto.
-   `Assets`: organização de recursos do projeto.

### Arquivos de texto

O editor integrado abre extensões como `.func`, `.txt`, `.json`,
`.scene`, `.md`, `.js`, `.css` e `.html`.

O editor permite:

-   Abrir arquivos em abas.
-   Editar texto.
-   Salvar automaticamente após alterações.
-   Salvar pelo botão ou `Ctrl + S`.
-   Fechar abas.

A presença de um editor para `.js`, `.html` ou `.css` não significa que
esses arquivos sejam executados como scripts do jogo. O runtime de jogo
desta versão interpreta somente as Functions `.func` associadas aos
objetos e reconhecidas por ele.

### Model Functions

A biblioteca original contém:

-   `Player.func`
-   `ObjectCollision.func`
-   `Enemy.func`
-   `FinishGame.func`

Os modelos originais são protegidos contra edição pelo preview da
biblioteca. Copie um modelo para a pasta `Functions` do projeto para
editar uma cópia independente.

## 10. Modo Play

O botão **Play**, ao lado de Configurar mapa, inicia o runtime.

### O que acontece ao iniciar

1.  O runtime lê as instâncias da cena.
2.  Procura e interpreta os arquivos `.func` associados e ativados.
3.  Identifica o Player.
4.  Lê as configurações reconhecidas.
5.  Cria uma sessão temporária do jogo.
6.  Mostra o jogo em uma área expandida e solicita tela cheia ao
    navegador.

Se o navegador bloquear a tela cheia, a área expandida continua
disponível.

### Controles padrão

  Tecla       Ação
  ----------- ----------
  A           Esquerda
  D           Direita
  Backspace   Pular

As teclas são lidas pela configuração `controls` do Player. O HUD ainda
exibe a dica padrão A/D/Backspace.

### HUD e encerramento

O HUD mostra a vida atual e máxima do Player. O botão **Encerrar jogo**
encerra o runtime e retorna ao Studio. O botão do pop-up de
vitória/derrota também retorna ao Studio.

### Sessão temporária

A execução usa cópias das instâncias. Movimentar o Player, mover
inimigos e perder vida durante o Play não deve alterar as posições e os
valores salvos da cena no editor.

## 11. Atalhos

  -----------------------------------------------------------------------
  Atalho                              Ação
  ----------------------------------- -----------------------------------
  `Ctrl + C`                          Copia o Model Function selecionado
                                      na biblioteca ou a instância
                                      selecionada, conforme o contexto.

  `Ctrl + V`                          Cola o Model Function copiado na
                                      pasta `Functions` ou cola a
                                      instância copiada no Viewport,
                                      conforme o contexto.

  `Ctrl + D`                          Duplica a instância selecionada.

  `Delete`                            Exclui a instância selecionada.

  `Ctrl + S`                          Salva o projeto ou o arquivo em
                                      edição.

  `Tab` no editor de texto            Insere dois espaços.

  `Escape`                            Fecha menu de contexto ou modal
                                      comum.
  -----------------------------------------------------------------------

Os atalhos de copiar/colar dependem do contexto e não substituem as
ações específicas dos botões.

## 12. Tutorial: criar um parkour simples

### Etapa 1 --- Criar o projeto

1.  Clique em **Add New Game**.
2.  Informe o nome.
3.  Abra o projeto criado.

### Etapa 2 --- Criar os Models

Crie pelo menos:

-   Um Model visual para o Player.
-   Um ou mais Models de plataforma.
-   Um Model para perigo/inimigo.
-   Um Model para a saída/final da fase.

Os desenhos são livres; a função de gameplay é associada depois, no
Inspector.

### Etapa 3 --- Configurar o mapa

1.  Clique em **Configurar mapa**.
2.  Ajuste largura e altura para a extensão desejada.
3.  Escolha uma cor ou um Model como background.
4.  Aplique as configurações.

### Etapa 4 --- Montar a cena

1.  Adicione as plataformas ao Viewport.
2.  Posicione-as para formar o percurso.
3.  Adicione a instância do Player.
4.  Adicione perigos/inimigos e o objeto de saída.
5.  Ajuste posição e tamanho pelo Viewport ou Inspector.

### Etapa 5 --- Preparar as Functions

1.  No File Explorer, abra `Model Functions`.
2.  Selecione `Player.func` e copie.
3.  Abra a pasta `Functions` do projeto e cole.
4.  Repita para `ObjectCollision.func`, `Enemy.func` e
    `FinishGame.func`.
5.  Abra cada cópia e ajuste os valores desejados.

### Etapa 6 --- Associar

-   Player: categoria `Player`, associe `Player.func`.
-   Plataformas: associe `ObjectCollision.func`.
-   Perigo/inimigo: categoria `Enemies`, associe `Enemy.func`.
-   Saída: associe `FinishGame.func`.

### Etapa 7 --- Testar

Pressione **Play**. Teste saltos, colisões, perigos e a saída. Se algo
não funcionar, encerre o jogo, revise a associação e os valores `.func`,
salve e execute novamente.

## 13. Arquitetura técnica

A aplicação é uma aplicação web local composta por:

  -----------------------------------------------------------------------
  Arquivo                             Responsabilidade
  ----------------------------------- -----------------------------------
  `index.html`                        Estrutura das telas e elementos da
                                      interface.

  `styles.css`                        Aparência e layout.

  `server.js`                         Servidor HTTP local para arquivos
                                      estáticos.

  `src/app.js`                        Fluxo de telas, Project Manager,
                                      Studio, eventos, persistência e
                                      Play.

  `src/core/db.js`                    Acesso ao IndexedDB.

  `src/core/utils.js`                 Criação de projetos, IDs, busca e
                                      navegação na árvore de arquivos.

  `src/core/func-parser.js`           Parser declarativo da linguagem
                                      `.func`.

  `src/core/model-functions.js`       Catálogo e carregamento dos
                                      templates originais.

  `src/studio/pixel-art.js`           Editor de pixel art.

  `src/studio/viewport.js`            Renderização e interação com o mapa
                                      no editor.

  `src/studio/game-runtime.js`        Runtime de jogo e simulação do
                                      Play.

  `Model Functions/*.func`            Templates originais fornecidos pela
                                      Engine.
  -----------------------------------------------------------------------

### Fluxo simplificado do Play

``` text
Clique em Play
      |
      v
app.js inicia createGameRuntime()
      |
      v
Runtime percorre as instâncias da cena
      |
      v
Lê Functions associadas e habilitadas
      |
      v
func-parser.js interpreta cada arquivo
      |
      v
game-runtime.js aplica as configurações reconhecidas
      |
      v
Loop de atualização + renderização no Canvas
      |
      v
Encerrar jogo → stop() → retorna ao Studio
```

## 14. Limitações conhecidas da versão 0.5.0

A versão atual não oferece:

-   Exportação de jogo executável independente.
-   Compilador ou interpretador de JavaScript dentro de `.func`.
-   Condicionais, loops, variáveis, expressões ou chamadas de funções na
    linguagem `.func`.
-   Editor de múltiplas cenas com transições.
-   Sistema de animação/spritesheet.
-   Física avançada, aceleração, atrito, forças ou plataformas móveis.
-   Colisores circulares ou poligonais.
-   Colisão rotacionada; as colisões do runtime são retangulares e
    alinhadas aos eixos.
-   Tipos de colisão `trigger`, `one-way`, `bounce` ou `damage` como
    tipos gerais.
-   Gravidade ou pulo dos inimigos.
-   Inteligência artificial avançada ou navegação entre plataformas.
-   Sistema de áudio, partículas, inventário, checkpoints ou
    multiplayer.
-   Sincronização em nuvem ou contas de usuário.

A rotação de instâncias é uma propriedade visual do editor/runtime, mas
não transforma a área de colisão retangular.

## 15. Solução de problemas

**O projeto não aparece depois de abrir em outro navegador?**\
Os dados ficam no IndexedDB do navegador original. Exporte um backup no
primeiro navegador e importe no outro.

**O Play informa que não encontrou Player?**\
Defina uma instância como categoria `Player` e associe um arquivo
`.func` cuja declaração seja `function player() { ... }`.

**O jogo não inicia e mostra erro de `.func`?**\
Abra os arquivos associados, confira chaves, valores, aspas e fechamento
dos blocos. O parser rejeita caracteres e construções que não pertencem
à gramática declarativa.

**O objeto não bloqueia o Player?**\
Confirme que `ObjectCollision.func` está associado à instância do
obstáculo, que `collision.enabled = true` e que
`collision.type = "solid"`.

**O inimigo não persegue?**\
Confirme que `Enemy.func` está associado ao inimigo, que
`movement.speed` é maior que zero, `behavior.chase.enabled = true` e que
o Player entra no alcance horizontal configurado.

**A saída não mostra a vitória?**\
Confirme que `FinishGame.func` está associada ao objeto e que
`trigger.event` e `action.type` usam os valores reconhecidos pelo
runtime.

**O Play não abre em tela cheia?**\
Alguns navegadores podem bloquear a tela cheia. O jogo ainda pode
permanecer na visualização expandida.

## 16. Princípio de evolução

Ao adicionar recursos, mantenha a distinção entre:

1.  **Editor:** permite criar e organizar conteúdo.
2.  **Parser:** entende a estrutura escrita nos arquivos `.func`.
3.  **Runtime:** executa apenas propriedades e comportamentos
    implementados.
4.  **Documentação:** deve registrar o que está realmente disponível em
    cada versão.

Uma propriedade nova só deve ser anunciada como funcional depois de ser
conectada ao runtime e testada em um projeto real.
