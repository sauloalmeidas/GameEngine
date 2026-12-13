export const MODEL_FUNCTIONS = Object.freeze([
  {
    id: 'player',
    name: 'Player.func',
    fileName: 'Player.func',
    description: 'Propriedades do personagem principal: movimentacao, pulo, gravidade, colisao, vida e controles nativos.',
    path: '../../Model%20Functions/Player.func'
  },
  {
    id: 'object-collision',
    name: 'ObjectCollision.func',
    fileName: 'ObjectCollision.func',
    description: 'Configuracao de colisao entre objetos, com tipos, alvos e lados de contato.',
    path: '../../Model%20Functions/ObjectCollision.func'
  },
  {
    id: 'enemy',
    name: 'Enemy.func',
    fileName: 'Enemy.func',
    description: 'Configuracao de inimigos: patrulhamento, deteccao, perseguicao, abandono e dano.',
    path: '../../Model%20Functions/Enemy.func'
  },
  {
    id: 'finish-game',
    name: 'FinishGame.func',
    fileName: 'FinishGame.func',
    description: 'Modelo para declarar o evento de conclusao de fase e o conteudo do pop-up de vitoria.',
    path: '../../Model%20Functions/FinishGame.func'
  }
]);

export function getModelFunction(id) {
  return MODEL_FUNCTIONS.find(item => item.id === id) || null;
}

export async function loadModelFunction(id) {
  const modelFunction = getModelFunction(id);
  if (!modelFunction) throw new Error('Modelo de Function não encontrado.');

  const url = new URL(modelFunction.path, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Não foi possível carregar ${modelFunction.name}.`);

  return {
    ...modelFunction,
    content: await response.text()
  };
}
