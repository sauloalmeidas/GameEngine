# PixelForge Studio --- Documentação da API e da linguagem `.func`

**Versão documentada:** MVP 0.5.0\
**Escopo:** parser declarativo `.func` e comportamentos que o runtime
Play reconhece.

> Esta documentação é voltada a quem deseja configurar, estudar e
> ampliar os comportamentos de um jogo no PixelForge Studio. Ela
> descreve a API existente no código da versão 0.5.0. Nem toda
> propriedade que o parser consegue ler é utilizada pelo runtime.

## 1. Conceito: arquivo, parser e runtime

O sistema `.func` possui três etapas:

1.  **Arquivo `.func`:** contém uma declaração e propriedades
    organizadas em blocos.
2.  **Parser:** transforma o texto em uma estrutura de dados JavaScript.
    Ele não executa código JavaScript arbitrário.
3.  **Runtime:** procura configurações específicas e aplica os
    comportamentos que foram programados.

Analogia: o parser lê a ficha de configuração; o runtime é o mecanismo
que consulta alguns campos dessa ficha para executar o jogo.

### Um arquivo pode ser lido sem produzir efeito

Se o parser reconhece uma propriedade chamada `acceleration`, isso não
significa que o jogo terá aceleração. O runtime precisa consultar essa
propriedade e implementar seu efeito.

Sempre diferencie: - **Sintaxe aceita:** o parser consegue ler. -
**Propriedade consumida:** o runtime consulta aquele valor. -
**Comportamento implementado:** o valor realmente altera o jogo.

## 2. Gramática aceita pelo parser

A forma geral de um arquivo é:

``` javascript
function nomeDaFunction() {
    grupo {
        propriedade = valor
    }
}
```

### Regras

-   Um arquivo contém uma declaração `function`.
-   A declaração deve usar parênteses vazios: `()`.
-   O corpo é delimitado por `{` e `}`.
-   Um bloco pode conter outros blocos.
-   Uma propriedade simples usa `nome = valor`.
-   Vírgula e ponto e vírgula podem separar declarações.
-   Comentários de linha `//` e bloco `/* ... */` são removidos pelo
    parser.
-   O nome da função é importante: o runtime usa nomes conhecidos para
    identificar as configurações.

### Tipos de valor aceitos

  Tipo                      Exemplo
  ------------------------- --------------------------
  Número inteiro            `life = 100`
  Número decimal            `gravity = 0.6`
  Texto com aspas duplas    `title = "Você venceu!"`
  Texto com aspas simples   `title = 'Você venceu!'`
  Booleano                  `enabled = true`
  Booleano falso            `enabled = false`
  Nulo                      `target = null`

### Construções não aceitas

A gramática atual não oferece:

-   Parâmetros de função: `function player(speed)`.
-   Arrays/listas.
-   Expressões matemáticas: `speed = base + 2`.
-   Variáveis e atribuições entre variáveis.
-   Condicionais `if/else`.
-   Loops `for/while`.
-   Chamadas de funções.
-   Retorno `return`.
-   Operadores lógicos ou de comparação.
-   Código JavaScript embutido.

Use valores literais simples nos arquivos `.func`.

## 3. Como uma Function é associada a um objeto

O arquivo precisa existir dentro dos arquivos do projeto, normalmente na
pasta `Functions`.

1.  Copie o template em `Model Functions`.
2.  Cole em `Functions`.
3.  Abra a cópia no editor.
4.  Faça as alterações.
5.  Selecione a instância no Viewport ou na Hierarchy.
6.  No Inspector, clique em **Add New Function**.
7.  Marque o arquivo e confirme.
8.  Deixe o checkbox da associação ativado.
9.  Pressione Play.

O runtime lê somente arquivos `.func` associados à instância e
habilitados. O preview da biblioteca original não é, por si só, uma
associação à cena.

### Nomes de função reconhecidos

  Declaração dentro do arquivo   Chave usada pelo runtime
  ------------------------------ --------------------------
  `function player()`            `player`
  `function objectCollision()`   `objectCollision`
  `function enemy()`             `enemy`
  `function finishGame()`        `finishGame`

Preserve esses nomes para que os comportamentos nativos encontrem as
configurações.

## 4. Player.func

O Player é a entidade controlada pelo usuário.

### Template oficial

``` javascript
function player() {

    // Propriedades físicas
    movement {
        speed = 5
        jump = 12
        gravity = 0.6
    }

    // Sistema de vida
    life {
        maxLife = 100
        initialLife = 100
    }

    // Colisão do personagem
    collision {
        enabled = true
        type = "solid"
    }

    // Controles nativos
    controls {
        left = "A"
        right = "D"
        jump = "Backspace"
    }

}
```

### Propriedades utilizadas

  ------------------------------------------------------------------------
  Caminho                         Padrão do template Efeito no runtime
  --------------------- ---------------------------- ---------------------
  `movement.speed`                               `5` Velocidade horizontal
                                                     do Player.

  `movement.jump`                               `12` Impulso vertical do
                                                     pulo.

  `movement.gravity`                           `0.6` Gravidade aplicada a
                                                     cada atualização.

  `life.maxLife`                               `100` Vida máxima e
                                                     referência do HUD.

  `life.initialLife`                           `100` Vida ao iniciar a
                                                     sessão.

  `life.currentLife`                             --- Usada como
                                                     alternativa de vida
                                                     inicial somente
                                                     quando `initialLife`
                                                     não estiver definido.

  `collision.enabled`                         `true` Permite ou desativa a
                                                     resolução de colisões
                                                     do Player com
                                                     obstáculos sólidos.

  `controls.left`                              `"A"` Tecla para esquerda.

  `controls.right`                             `"D"` Tecla para direita.

  `controls.jump`                      `"Backspace"` Tecla para pular.
  ------------------------------------------------------------------------

### Exemplo: Player mais rápido e com pulo alto

``` javascript
function player() {
    movement {
        speed = 7
        jump = 15
        gravity = 0.6
    }

    life {
        maxLife = 100
        initialLife = 100
    }

    collision {
        enabled = true
        type = "solid"
    }

    controls {
        left = "A"
        right = "D"
        jump = "Backspace"
    }
}
```

### Como ajustar

-   Aumentar `speed` deixa a movimentação horizontal mais rápida.
-   Aumentar `jump` aumenta o impulso do pulo.
-   Aumentar `gravity` faz a velocidade de queda crescer mais
    rapidamente.
-   `initialLife` não deve ser maior que `maxLife`; o runtime limita a
    vida inicial ao intervalo de zero até a vida máxima.
-   Os controles são convertidos para códigos de tecla. O HUD da versão
    atual continua exibindo a indicação padrão A/D/Backspace.

## 5. ObjectCollision.func

Essa Function configura os obstáculos sólidos usados pelo runtime, como
plataformas e blocos.

### Template oficial

``` javascript
function objectCollision() {
    collision {
        enabled = true
        type = "solid"

        collisionWith {
            player = true
            enemy = true
        }

        sides {
            top = true
            bottom = true
            left = true
            right = true
        }
    }
}
```

### Propriedades utilizadas

  -----------------------------------------------------------------------
  Caminho                             Efeito
  ----------------------------------- -----------------------------------
  `collision.enabled`                 Ativa ou desativa o obstáculo como
                                      alvo de colisão.

  `collision.type`                    O runtime atual só considera
                                      obstáculos cujo tipo seja `solid`.

  `collisionWith.player`              Permite que o Player colida com o
                                      obstáculo.

  `collisionWith.enemy`               Permite que os inimigos colidam com
                                      o obstáculo.

  `collision.sides.top`               Permite bloquear movimento
                                      descendente ao tocar o topo.

  `collision.sides.bottom`            Permite bloquear movimento
                                      ascendente ao tocar a parte
                                      inferior.

  `collision.sides.left`              Permite bloquear movimento
                                      horizontal ao tocar o lado
                                      esquerdo.

  `collision.sides.right`             Permite bloquear movimento
                                      horizontal ao tocar o lado direito.
  -----------------------------------------------------------------------

### Exemplo: plataforma que só segura o Player por cima

``` javascript
function objectCollision() {
    collision {
        enabled = true
        type = "solid"

        collisionWith {
            player = true
            enemy = true
        }

        sides {
            top = true
            bottom = false
            left = false
            right = false
        }
    }
}
```

Esse exemplo usa a resolução de lados já existente: o Player pode subir
por baixo e atravessar pelas laterais, mas o topo pode bloquear sua
queda.

**Importante:** isso ainda não é uma implementação completa de
plataforma `one-way` com detecção de direção e estado anterior. É a
configuração dos lados da colisão retangular atual.

## 6. Enemy.func

A Function Enemy reúne patrulhamento horizontal, detecção, perseguição,
abandono e dano ao Player.

### Template oficial

``` javascript
function enemy() {
    movement {
        speed = 2
    }

    detection {
        target = "player"
        distance = 3
        unit = "blocks"
    }

    abandonment {
        distance = 7
        unit = "blocks"
    }

    damage {
        value = 10
    }

    behavior {
        mode = "patrol_and_chase"

        patrol {
            enabled = true
            leftBlocks = 3
            rightBlocks = 3
        }

        chase {
            enabled = true
        }

        returnToPatrol = true
    }

    collision {
        enabled = true
        type = "solid"
    }
}
```

### Propriedades consumidas pelo runtime

  -----------------------------------------------------------------------
  Caminho                             Efeito
  ----------------------------------- -----------------------------------
  `movement.speed`                    Velocidade horizontal do inimigo.

  `detection.distance`                Distância horizontal em unidades de
                                      grade para iniciar a perseguição.

  `abandonment.distance`              Distância horizontal para abandonar
                                      a perseguição.

  `damage.value`                      Quantidade subtraída da vida do
                                      Player ao contato.

  `behavior.patrol.enabled`           Liga/desliga o patrulhamento
                                      horizontal.

  `behavior.patrol.leftBlocks`        Limite de patrulha à esquerda,
                                      contado a partir da posição
                                      inicial.

  `behavior.patrol.rightBlocks`       Limite de patrulha à direita,
                                      contado a partir da posição
                                      inicial.

  `behavior.chase.enabled`            Permite iniciar perseguição quando
                                      o Player entra na distância de
                                      detecção.

  `behavior.returnToPatrol`           Quando verdadeiro, o inimigo
                                      retorna à posição inicial ao
                                      abandonar a perseguição.

  `collision.enabled`                 Permite ou desativa a participação
                                      do inimigo nas colisões com
                                      obstáculos e no contato de dano.
  -----------------------------------------------------------------------

### Exemplo: inimigo parado que causa 100 de dano

Esse padrão pode ser usado como perigo fixo no percurso, como no teste
de parkour:

``` javascript
function enemy() {
    movement {
        speed = 0
    }

    detection {
        target = "player"
        distance = 0
        unit = "blocks"
    }

    abandonment {
        distance = 0
        unit = "blocks"
    }

    damage {
        value = 100
    }

    behavior {
        mode = "patrol_and_chase"

        patrol {
            enabled = false
            leftBlocks = 0
            rightBlocks = 0
        }

        chase {
            enabled = false
        }

        returnToPatrol = false
    }

    collision {
        enabled = true
        type = "solid"
    }
}
```

Com um Player que começa com 100 de vida, o contato com esse Enemy pode
reduzir a vida a zero. O runtime aplica um intervalo de 850 ms entre
aplicações de dano para evitar subtrair a vida a cada frame.

### Como funciona a distância

O runtime multiplica as distâncias por `gridSize` do projeto para obter
unidades do mundo. A comparação atual é horizontal: considera a
diferença entre os centros X do Player e do inimigo.

A distância de abandono é limitada para não ser menor que a distância de
detecção.

### Propriedades lidas, mas ainda não aplicadas

-   `detection.target`: é lida como dado, mas o runtime atual já procura
    o Player diretamente; alterar esse texto não troca o alvo.
-   `detection.unit`: é lida, mas não muda a conversão. A distância é
    convertida usando a grade do mapa.
-   `behavior.mode`: é lida, mas o runtime não seleciona algoritmos
    diferentes com base nesse valor.
-   `collision.type` do Enemy: é lida, mas não define tipos alternativos
    de colisão.

## 7. FinishGame.func

Associa um evento de contato ao pop-up de conclusão.

### Template oficial

``` javascript
function finishGame() {
    trigger {
        event = "player_collision"
    }

    action {
        type = "show_popup"
    }

    popup {
        title = "Você venceu!"
        message = "Parabéns! Você concluiu a fase."
    }
}
```

### Propriedades utilizadas

  -----------------------------------------------------------------------
  Caminho                 Valor esperado          Efeito
  ----------------------- ----------------------- -----------------------
  `trigger.event`         `"player_collision"`    O runtime monitora a
                                                  sobreposição entre
                                                  Player e objeto de
                                                  conclusão.

  `action.type`           `"show_popup"`          Permite disparar o
                                                  pop-up ao reconhecer o
                                                  contato.

  `popup.title`           Texto                   Título mostrado no
                                                  pop-up.

  `popup.message`         Texto                   Mensagem mostrada no
                                                  pop-up.
  -----------------------------------------------------------------------

### Exemplo: mensagem personalizada

``` javascript
function finishGame() {
    trigger {
        event = "player_collision"
    }

    action {
        type = "show_popup"
    }

    popup {
        title = "Fase concluída!"
        message = "Você completou o parkour. Parabéns!"
    }
}
```

Os valores de `trigger.event` e `action.type` precisam corresponder aos
valores reconhecidos. Não há ainda um editor de eventos genéricos.

## 8. Regras de colisão do runtime atual

O runtime usa retângulos alinhados aos eixos para detectar sobreposição.

### Obstáculos

-   São instâncias que possuem `objectCollision()` associada.
-   Precisam ter `collision.enabled = true`.
-   Precisam usar `collision.type = "solid"`.
-   Podem filtrar Player e Enemy por `collisionWith`.
-   Podem configurar os lados bloqueadores.

### Player

-   Move horizontalmente com as teclas configuradas.
-   Recebe gravidade e pode pular quando está no chão.
-   Colide com os obstáculos sólidos configurados.
-   Os limites esquerdo e direito do mapa restringem sua posição.
-   O limite inferior do mapa funciona como chão.

### Enemy

-   Patrulha e persegue horizontalmente.
-   Usa colisão retangular com os obstáculos.
-   Não possui gravidade nem pulo próprios.
-   O contato com Player pode causar dano.

### Limitações de colisão

-   A rotação visual não gira a área de colisão.
-   Não existem colliders circulares ou poligonais.
-   Não há sensor separado do colisor sólido.
-   `trigger`, `one-way`, `bounce` e outros tipos não existem como
    sistema geral.
-   A colisão entre entidades é mais simples que um sistema completo de
    física.

## 9. Como criar novas variações com os recursos existentes

A forma mais segura de personalizar nesta versão é alterar os valores e
os booleanos já consumidos pelo runtime.

### Parkour com perigos fixos

-   Use uma instância visual para o perigo.
-   Associe `Enemy.func`.
-   Defina `movement.speed = 0`.
-   Defina `behavior.patrol.enabled = false`.
-   Defina `behavior.chase.enabled = false`.
-   Defina `damage.value` de acordo com o desafio.

### Inimigo que patrulha uma área curta

-   Use `movement.speed` moderado.
-   Mantenha `patrol.enabled = true`.
-   Reduza `leftBlocks` e `rightBlocks`.
-   Desative `chase.enabled` se não quiser perseguição.

### Inimigo perseguidor

-   Ative `patrol.enabled` e `chase.enabled`.
-   Defina `detection.distance`.
-   Defina `abandonment.distance` maior que a detecção.
-   Defina `returnToPatrol = true` para voltar à posição inicial depois
    de abandonar.

### Saída de fase

-   Crie uma instância no ponto final.
-   Associe `FinishGame.func`.
-   Personalize `popup.title` e `popup.message`.

### Plataforma com lados seletivos

-   Associe `ObjectCollision.func` à instância da plataforma.
-   Ative a colisão e o tipo `solid`.
-   Ajuste os booleanos de `sides`.

## 10. Como estender a API no código-fonte

Para adicionar uma propriedade de configuração, são necessárias duas
partes:

1.  O parser deve aceitar a forma sintática da propriedade.
2.  O runtime deve consultar a propriedade e implementar o efeito.

O parser atual já aceita novas propriedades simples e blocos aninhados,
desde que sigam sua gramática. Em geral, não é necessário criar uma
regra específica para cada nome de propriedade.

O trabalho principal costuma ser no `src/studio/game-runtime.js`:

-   Identificar a configuração no objeto `entity.configs`.
-   Definir um valor padrão.
-   Validar e limitar o valor quando necessário.
-   Aplicar o comportamento no ciclo de atualização, na resolução de
    colisão ou na renderização.
-   Atualizar a documentação e testar um projeto real.

### Exemplo conceitual de fluxo de leitura

``` javascript
const config = entity.configs.enemy || {};
const movement = config.movement || {};
const speed = Math.max(0, Number(movement.speed ?? 2));
```

Esse padrão lê o bloco `movement`, usa um padrão quando a propriedade
não existe e converte o valor para número. A implementação real deve
ficar no módulo de runtime, não como JavaScript escrito pelo usuário
dentro do `.func`.

### Onde ficam os módulos

  -----------------------------------------------------------------------
  Arquivo                             Responsabilidade
  ----------------------------------- -----------------------------------
  `src/core/func-parser.js`           Tokenização e interpretação da
                                      gramática `.func`.

  `src/core/model-functions.js`       Catálogo e carregamento dos
                                      templates da biblioteca.

  `src/studio/game-runtime.js`        Leitura das Functions associadas,
                                      movimento, colisões, dano, vida,
                                      inimigos, background e loop do
                                      jogo.

  `src/app.js`                        Inicialização do runtime ao clicar
                                      Play, HUD, pop-ups e encerramento.

  `Model Functions/*.func`            Arquivos-modelo distribuídos com a
                                      Engine.
  -----------------------------------------------------------------------

## 11. Diagnóstico de erros comuns

**Erro: caractere não suportado**\
O parser encontrou um símbolo fora da gramática. Remova operadores,
colchetes, expressões ou construções não suportadas.

**Erro: valor não suportado**\
A propriedade recebeu um valor que não é número, string, booleano ou
`null`.

**Erro: bloco não fechado**\
Confira se toda chave `{` possui sua chave `}` correspondente.

**Play não encontra Player**\
Associe `Player.func` a uma instância e confira a declaração
`function player()`. Alternativamente, defina a categoria `Player`, mas
a associação é o caminho recomendado.

**Uma propriedade parece não fazer efeito**\
Verifique se o runtime realmente consome essa propriedade. A leitura
pelo parser não garante execução.

**O arquivo está correto, mas não foi aplicado**\
Confirme se o arquivo está associado à instância e se o checkbox da
associação está ativado. O runtime ignora associações desativadas.

## 12. Matriz de suporte da API 0.5.0

  Recurso                                        Situação
  ---------------------------------------------- ------------------
  Blocos e propriedades declarativas             Implementado
  Números, strings, booleanos e `null`           Implementado
  Comentários e blocos aninhados                 Implementado
  Parser executando JavaScript arbitrário        Não suportado
  Player horizontal, pulo e gravidade            Implementado
  Vida e HUD                                     Implementado
  Colisão retangular sólida                      Implementado
  Lados de colisão dos obstáculos                Implementado
  Patrulhamento e perseguição horizontal         Implementado
  Dano por contato de Enemy                      Implementado
  Pop-up de vitória e derrota                    Implementado
  Colisão circular/poligonal                     Não implementado
  Trigger genérico independente                  Não implementado
  Plataforma one-way completa                    Não implementado
  Bounce/trampolim como comportamento            Não implementado
  Condicionais e loops em `.func`                Não implementado
  Variáveis, expressões e funções customizadas   Não implementado
  Física avançada e navegação de inimigos        Não implementado

## 13. Recomendações para manter os arquivos confiáveis

-   Faça uma cópia antes de experimentar mudanças maiores.
-   Mantenha os nomes de função nativos: `player`, `objectCollision`,
    `enemy`, `finishGame`.
-   Altere primeiro uma propriedade por vez e execute o Play para
    verificar o resultado.
-   Use valores numéricos simples, textos entre aspas e booleanos.
-   Não coloque JavaScript dentro de `.func`: a linguagem não o executa.
-   Quando implementar uma nova propriedade no runtime, atualize o
    template e esta documentação.
-   Teste tanto o caso normal quanto valores extremos, como zero de
    velocidade e zero de dano.

