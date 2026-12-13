# GameEngine

# PixelForge Studio — MVP 0.5.0

Studio local para criação e teste inicial de jogos de plataforma 2D. Esta versão adiciona um interpretador declarativo para os quatro modelos `.func` e um runtime de pré-visualização acionado pelo botão **Play**.

## Requisitos

- Navegador moderno (Chrome, Edge ou Firefox).
- Node.js 18+ ou Python 3 para servir os arquivos localmente.
- Não há dependências npm externas nem necessidade de internet.

## Executar no Windows

1. Extraia o ZIP para uma pasta.
2. Dê dois cliques em `INICIAR.bat`.
3. O navegador abrirá em `http://localhost:4173`.

## Executar manualmente

Com Node.js:

```bash
npm start
```

Ou com Python 3:

```bash
python -m http.server 4173 --bind 127.0.0.1
```

Depois, abra `http://localhost:4173`.

## Primeiro jogo

1. Crie um projeto Platformer.
2. Crie Models para o Player, plataformas, inimigos e saída.
3. Insira as instâncias no Viewport e ajuste sua posição e tamanho.
4. Defina a categoria do personagem como `Player`; associe `Player.func`.
5. Associe `ObjectCollision.func` aos blocos sólidos.
6. Defina a categoria do inimigo como `Enemies`; associe `Enemy.func`.
7. Associe `FinishGame.func` ao objeto de saída.
8. Pressione **Play** para executar em tela cheia. Use A/D para mover, Backspace para pular e **Encerrar jogo** para voltar ao Studio.

Consulte [`documentação da api.md`](./documenta%C3%A7%C3%A3o%20da%20api.md) para ver o guia completo da linguagem `.func`, os parâmetros suportados, o funcionamento do runtime e as limitações conhecidas.

## Recursos incluídos

- Project Manager com criação, importação, exportação e exclusão de projetos.
- Models e Pixel Art Studio.
- Viewport 2D com grade, zoom, pan, transformações e limites do mapa.
- Background por cor ou Model com cover, contain e tile.
- Inspector com categorias e associação de Functions.
- File Explorer e editor em abas.
- Biblioteca Model Functions com `Player.func`, `ObjectCollision.func`, `Enemy.func` e `FinishGame.func`.
- Interpretador declarativo `.func` seguro (não executa JavaScript arbitrário).
- Runtime Play com movimento, gravidade, pulo, colisões retangulares, patrulhamento/perseguição horizontal, dano, vida e gatilho de vitória.

## Organização do código

- `src/app.js`: interface do Project Manager e Studio e controle do Play.
- `src/core/db.js`: persistência IndexedDB.
- `src/core/utils.js`: utilitários e estrutura dos projetos.
- `src/core/model-functions.js`: biblioteca de templates.
- `src/core/func-parser.js`: interpretador declarativo `.func`.
- `src/studio/pixel-art.js`: editor de pixel art.
- `src/studio/viewport.js`: viewport de edição.
- `src/studio/game-runtime.js`: runtime de jogo.
- `Model Functions/*.func`: templates originais.

## Persistência

Os projetos ficam no IndexedDB do navegador e podem ser exportados como backup JSON. O runtime usa cópias temporárias dos objetos; a posição e a vida durante a partida não sobrescrevem a cena do editor.
