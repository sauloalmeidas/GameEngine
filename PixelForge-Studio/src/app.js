import { listProjects, saveProject, deleteProject } from './core/db.js';
import { uid, makeProject, escapeHTML, formatDate, findNode, findParent, walkFiles, walkPath, getExtension } from './core/utils.js';
import { openPixelEditor } from './studio/pixel-art.js';
import { createViewportController } from './studio/viewport.js';
import { MODEL_FUNCTIONS, loadModelFunction } from './core/model-functions.js';
import { createGameRuntime } from './studio/game-runtime.js';

const $ = (selector, root = document) => root.querySelector(selector);
const managerView = $('#manager-view');
const studioView = $('#studio-view');
const modalHost = $('#modal-host');
const contextMenu = $('#context-menu');
const toastHost = $('#toast-host');

const state = {
  projects: [], project: null, selectedInstanceId: null, selectedModelId: null,
  currentFolderId: null, selectedFileId: null, openTabs: [], activeTabId: null,
  currentFileView: 'folder', saveTimer: null, viewport: null, fileContext: null,
  instanceClipboard: null, instancePasteCount: 0,
  selectedModelFunctionId: null, libraryClipboard: null, gameRuntime: null
};

modalHost.addEventListener('click', event => {
  if (event.target.closest('[data-modal-close]')) closeModal();
  if (event.target.id === 'generic-backdrop') closeModal();
});

function toast(message, kind = 'success') {
  const item = document.createElement('div'); item.className = `toast ${kind}`; item.textContent = message;
  toastHost.append(item); setTimeout(() => item.remove(), 2800);
}
function setSaving(saving) {
  const badge = $('#save-indicator'); if (!badge) return;
  badge.classList.toggle('saving', saving); badge.innerHTML = `<i></i> ${saving ? 'Salvando…' : 'Salvo'}`;
}
async function persistNow(showToast = false) {
  if (!state.project) return;
  syncSceneFile();
  clearTimeout(state.saveTimer); state.project.lastModified = new Date().toISOString(); setSaving(true);
  try {
    await saveProject(state.project);
    const index = state.projects.findIndex(project => project.id === state.project.id);
    if (index >= 0) state.projects[index] = state.project; else state.projects.unshift(state.project);
    state.projects.sort((a,b)=>new Date(b.lastModified)-new Date(a.lastModified));
    setSaving(false); if (showToast) toast('Projeto salvo localmente.');
  } catch (error) { setSaving(false); toast(`Falha ao salvar: ${error.message}`, 'error'); }
}
function syncSceneFile() {
  if (!state.project) return;
  const scenes = state.project.files.children.find(item => item.name === 'Scenes' && item.type === 'folder');
  const sceneFile = scenes?.children.find(item => item.name === `${state.project.scene.name || 'Level1'}.scene`);
  if (sceneFile) sceneFile.content = JSON.stringify(state.project.scene, null, 2);
}
function persistSoon() {
  if (!state.project) return;
  syncSceneFile();
  state.project.lastModified = new Date().toISOString(); setSaving(true);
  clearTimeout(state.saveTimer); state.saveTimer = setTimeout(() => persistNow(false), 260);
}
function showModal(content, wide = false) {
  modalHost.innerHTML = `<div class="modal-backdrop" id="generic-backdrop"><section class="modal ${wide ? 'wide' : ''}">${content}</section></div>`;
}
function closeModal() { modalHost.innerHTML = ''; }
function modalFrame(title, subtitle, body, footer, wide = false) {
  return `<div class="modal-header"><div><h3>${title}</h3>${subtitle ? `<p>${subtitle}</p>` : ''}</div><button class="modal-close" data-modal-close aria-label="Fechar">×</button></div><div class="modal-body">${body}</div><div class="modal-footer">${footer}</div>`;
}
function askConfirm(title, text, confirmLabel = 'Excluir') {
  return new Promise(resolve => {
    showModal(modalFrame(escapeHTML(title), escapeHTML(text), '', `<button class="button button-quiet" data-choice="cancel">Cancelar</button><button class="button button-primary" data-choice="confirm">${confirmLabel}</button>`));
    modalHost.querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => { const result = button.dataset.choice === 'confirm'; closeModal(); resolve(result); }));
    $('[data-modal-close]', modalHost)?.addEventListener('click', () => { closeModal(); resolve(false); });
    $('#generic-backdrop', modalHost)?.addEventListener('click', event => { if (event.target.id === 'generic-backdrop') { closeModal(); resolve(false); } });
  });
}

async function refreshProjects() {
  try { state.projects = await listProjects(); }
  catch (error) { toast(`Não foi possível abrir os projetos locais: ${error.message}`, 'error'); state.projects = []; }
  renderManager();
}
function renderManager() {
  const grid = $('#project-grid'), empty = $('#empty-projects');
  $('#project-count').textContent = `${state.projects.length} ${state.projects.length === 1 ? 'projeto' : 'projetos'}`;
  empty.classList.toggle('hidden', state.projects.length > 0);
  grid.innerHTML = state.projects.map(project => {
    const firstModel = project.models?.[0];
    return `<article class="project-card" data-open-project="${project.id}">
      <div class="project-thumb"><div class="thumb-glow"></div>${firstModel?.imageDataUrl ? `<img src="${firstModel.imageDataUrl}" alt="Miniatura do projeto"/>` : `<div class="thumb-art"><svg viewBox="0 0 50 70" width="50" height="70"><path fill="#839cff" d="M15 5h20v10h8v20H33v10H17V35H7V15h8z"/><path fill="#dce5ff" d="M17 18h6v7h-6zm12 0h6v7h-6z"/><path fill="#4b5d83" d="M17 44h7v20h-7zm10 0h7v20h-7z"/></svg></div>`}</div>
      <div class="project-card-body"><div class="project-card-title"><h3>${escapeHTML(project.name)}</h3><span class="project-type">${escapeHTML(project.gameType || 'Platformer')}</span></div><div class="project-meta"><span>Atualizado ${formatDate(project.lastModified)}</span><span>${project.models?.length || 0} Models</span></div></div>
      <div class="project-card-footer"><span>${project.scene?.instances?.length || 0} objetos na cena</span><button class="project-delete" data-delete-project="${project.id}" title="Excluir projeto">Excluir</button></div>
    </article>`;
  }).join('');
}

function openProject(id) {
  const project = state.projects.find(item => item.id === id);
  if (!project) return;
  state.project = project;
  // Migração leve para projetos criados antes da configuração de background.
  project.settings ||= { mapWidth: 2400, mapHeight: 640, gridSize: 32 };
  project.settings.background ||= { type: 'color', color: '#182332', modelId: null, fit: 'cover' };
  state.selectedInstanceId = null; state.selectedModelId = null;
  state.instanceClipboard = null; state.instancePasteCount = 0;
  state.currentFolderId = project.files.id; state.selectedFileId = null; state.openTabs = []; state.activeTabId = null; state.currentFileView = 'folder';
  managerView.classList.add('hidden'); studioView.classList.remove('hidden');
  $('#topbar-context').textContent = 'STUDIO / PLATFORMER';
  $('#studio-project-name').textContent = project.name;
  renderStudio();
  requestAnimationFrame(() => { state.viewport?.resize(); state.viewport?.fitMap(); });
}
function backToManager() {
  if (state.project) persistNow(false);
  studioView.classList.add('hidden'); managerView.classList.remove('hidden');
  $('#topbar-context').textContent = 'PROJECT MANAGER';
  refreshProjects();
}

function startGame() {
  if (!state.project || state.gameRuntime) return;
  const gameView = $('#game-view');
  $('#game-popup').classList.add('hidden');
  try {
    const runtime = createGameRuntime({
      project: state.project,
      canvas: $('#game-canvas'),
      lifeElement: $('#game-life-fill'),
      lifeTextElement: $('#game-life-text'),
      onPopup: ({ type, title, message }) => {
        $('#game-popup-eyebrow').textContent = type === 'victory' ? 'LEVEL COMPLETE' : 'GAME OVER';
        $('#game-popup-title').textContent = title;
        $('#game-popup-message').textContent = message;
        $('#game-popup').classList.remove('hidden');
      }
    });

    // A solicitação de tela cheia ocorre diretamente a partir do clique do usuário.
    studioView.classList.add('hidden');
    gameView.classList.remove('hidden');
    $('#topbar-context').textContent = 'PLAY MODE';
    state.gameRuntime = runtime;
    const fullscreenRequest = gameView.requestFullscreen?.({ navigationUI: 'hide' });
    if (fullscreenRequest?.catch) fullscreenRequest.catch(() => toast('O navegador não permitiu tela cheia. O jogo continuará em modo expandido.'));
    runtime.start();
  } catch (error) {
    toast(`Não foi possível executar o jogo: ${error.message}`, 'error');
  }
}

async function endGame() {
  if (state.gameRuntime) {
    state.gameRuntime.stop();
    state.gameRuntime = null;
  }
  $('#game-popup').classList.add('hidden');
  $('#game-view').classList.add('hidden');
  if (document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch { /* O modo expandido continua disponível sem fullscreen nativo. */ }
  }
  studioView.classList.remove('hidden');
  $('#topbar-context').textContent = 'STUDIO / PLATFORMER';
  requestAnimationFrame(() => { state.viewport?.resize(); state.viewport?.draw(); });
}

function renderStudio() {
  if (!state.project) return;
  $('#studio-project-name').textContent = state.project.name;
  $('#map-size-label').textContent = `MAP ${state.project.settings.mapWidth} × ${state.project.settings.mapHeight}`;
  $('#model-count').textContent = state.project.models.length;
  $('#instance-count').textContent = state.project.scene.instances.length;
  renderModels(); renderHierarchy(); renderInspector(); renderFileExplorer();
  $('#viewport-hint').classList.toggle('hidden', state.project.scene.instances.length > 0);
  state.viewport?.draw();
}
function renderModels() {
  const container = $('#models-list');
  if (!state.project.models.length) {
    container.innerHTML = `<div class="no-items">Nenhum Model criado.<br/>Clique em <b>＋</b> para desenhar.</div>`; return;
  }
  container.innerHTML = state.project.models.map(model => `<div class="model-card ${state.selectedModelId===model.id?'selected':''}" data-model-card="${model.id}">
    <div class="model-thumb"><img src="${model.imageDataUrl}" alt="${escapeHTML(model.name)}"/></div>
    <div><div class="model-name" title="${escapeHTML(model.name)}">${escapeHTML(model.name)}</div><div class="model-dims">${model.width} × ${model.height} px</div><button class="model-insert" data-action="insert-model" data-id="${model.id}">＋ Adicionar à cena</button></div>
    <div class="model-actions"><button class="mini-action" data-action="toggle-model" data-id="${model.id}" title="${model.visible===false?'Mostrar':'Ocultar'}">${model.visible===false?'◌':'◉'}</button><button class="mini-action" data-action="edit-model" data-id="${model.id}" title="Editar">✎</button><button class="mini-action danger" data-action="delete-model" data-id="${model.id}" title="Excluir">×</button></div>
  </div>`).join('');
}
function renderHierarchy() {
  const container = $('#hierarchy-list');
  if (!state.project.scene.instances.length) { container.innerHTML = `<div class="no-items">A cena ainda está vazia.</div>`; return; }
  container.innerHTML = state.project.scene.instances.map(instance => {
    const model = state.project.models.find(item=>item.id===instance.modelId);
    const title = instance.name || model?.name || 'Object';
    return `<div class="hierarchy-item ${state.selectedInstanceId===instance.id?'selected':''}" data-select-instance="${instance.id}"><span class="object-icon">▧</span><span>${escapeHTML(title)}</span><small>${escapeHTML(instance.category || 'Environment')}</small></div>`;
  }).join('');
}
function getSelectedInstance() { return state.project?.scene.instances.find(item=>item.id===state.selectedInstanceId) || null; }
function renderInspector() {
  const container = $('#inspector-content'), instance = getSelectedInstance();
  if (!instance) {
    container.innerHTML = `<div class="inspector-empty"><span>⌖</span><strong>Nenhum objeto selecionado</strong><p>Selecione um elemento no Viewport ou na Hierarchy para editar suas propriedades.</p></div>`; return;
  }
  const model = state.project.models.find(item=>item.id===instance.modelId);
  const associations = instance.functions || [];
  container.innerHTML = `
    <div class="inspector-object"><div class="inspector-object-thumb">${model?`<img src="${model.imageDataUrl}" alt=""/>`:'▧'}</div><div><strong>${escapeHTML(instance.name || model?.name || 'Object')}</strong><small>${escapeHTML(model?.name || 'Model removido')}</small></div></div>
    <section class="inspector-section"><div class="inspector-section-title"><span>TRANSFORM</span><span>▦</span></div><div class="field-grid">
      ${field('Position X','x',instance.x)}${field('Position Y','y',instance.y)}${field('Width','width',instance.width)}${field('Height','height',instance.height)}${field('Rotation','rotation',instance.rotation,'number','full')}
      <div class="field full"><label>Category</label><select data-inspector-prop="category">${['Player','Enemies','Environment','Blocks'].map(value=>`<option ${instance.category===value?'selected':''}>${value}</option>`).join('')}</select></div>
    </div></section>
    <section class="inspector-section"><div class="inspector-section-title"><span>FUNCTIONS</span><span>${associations.length}</span></div>
      ${associations.length ? associations.map(association=>{const file=findNode(state.project.files,association.fileId);return file?`<div class="function-row"><input type="checkbox" data-function-toggle="${association.fileId}" ${association.enabled!==false?'checked':''} title="Ativar/desativar"/><span class="function-name">ƒ ${escapeHTML(file.name)}</span><button data-function-remove="${association.fileId}" title="Remover associação">×</button></div>`:''}).join('') : `<div class="function-empty">Nenhuma Function associada a este objeto.</div>`}
      <button class="inspector-add" id="add-function-btn">＋ Add New Function</button>
    </section>
    <div class="inspector-instance-actions"><button class="button button-quiet button-small" id="copy-instance-btn" title="Copiar objeto (Ctrl+C)">Copiar</button><button class="button button-quiet button-small" id="duplicate-instance-btn" title="Duplicar objeto (Ctrl+D)">Duplicar</button></div><button class="button button-quiet button-small danger-button" style="width:100%" id="delete-instance-btn">Excluir instância</button>`;
}
function field(label, prop, value, type='number', extra='') { return `<div class="field ${extra}"><label>${label}</label><input type="${type}" step="${prop==='rotation'?'1':'1'}" data-inspector-prop="${prop}" value="${Number(value)||0}" /></div>`; }

function addInstance(modelId) {
  const model = state.project.models.find(item=>item.id===modelId); if (!model) return;
  const count = state.project.scene.instances.length;
  const instance = { id:uid('instance'), modelId, name:model.name, x:100+count*38, y:120+count*22, width:model.width*3, height:model.height*3, rotation:0, category:'Environment', functions:[] };
  state.project.scene.instances.push(instance); state.selectedInstanceId = instance.id; state.selectedModelId = modelId;
  renderStudio(); persistSoon();
  toast(`${model.name} adicionado à cena.`);
}
function copySelectedInstance(showFeedback = true) {
  const instance = getSelectedInstance();
  if (!instance) return false;
  state.instanceClipboard = JSON.parse(JSON.stringify(instance));
  state.instancePasteCount = 0;
  if (showFeedback) toast(`“${instance.name || 'Objeto'}” copiado.`);
  return true;
}
function pasteCopiedInstance() {
  const project = state.project;
  const source = state.instanceClipboard;
  if (!project || !source) { toast('Nenhum objeto copiado.', 'error'); return false; }
  const instance = JSON.parse(JSON.stringify(source));
  const model = project.models.find(item => item.id === instance.modelId);
  if (!model) { toast('O Model original deste objeto não está mais disponível.', 'error'); return false; }
  instance.id = uid('instance');
  state.instancePasteCount += 1;
  const offset = 24 * state.instancePasteCount;
  instance.x = Math.max(0, Math.min(project.settings.mapWidth - instance.width, source.x + offset));
  instance.y = Math.max(0, Math.min(project.settings.mapHeight - instance.height, source.y + offset));
  instance.functions = (source.functions || []).map(item => ({ ...item }));
  const baseName = source.name || model.name || 'Object';
  instance.name = `${baseName} Copy${state.instancePasteCount > 1 ? ` ${state.instancePasteCount}` : ''}`;
  project.scene.instances.push(instance);
  state.selectedInstanceId = instance.id;
  state.selectedModelId = instance.modelId;
  renderStudio();
  persistSoon();
  toast('Objeto colado na cena.');
  return true;
}
function duplicateSelectedInstance() {
  if (!copySelectedInstance(false)) return false;
  return pasteCopiedInstance();
}
function openInstanceContextMenu(event, instanceId) {
  event.preventDefault();
  state.fileContext = null;
  contextMenu.innerHTML = instanceId
    ? `<button data-instance-action="copy">Copiar objeto <span class="context-shortcut">Ctrl+C</span></button><button data-instance-action="duplicate">Duplicar objeto <span class="context-shortcut">Ctrl+D</span></button><div class="context-separator"></div><button class="danger" data-instance-action="delete">Excluir objeto <span class="context-shortcut">Del</span></button>`
    : `<button data-instance-action="paste" ${state.instanceClipboard ? '' : 'disabled'}>Colar objeto <span class="context-shortcut">Ctrl+V</span></button>`;
  contextMenu.classList.remove('hidden');
  const menuWidth = 205;
  const menuHeight = instanceId ? 116 : 42;
  contextMenu.style.left = `${Math.max(6, Math.min(event.clientX, window.innerWidth - menuWidth - 6))}px`;
  contextMenu.style.top = `${Math.max(6, Math.min(event.clientY, window.innerHeight - menuHeight - 6))}px`;
}
function deleteSelectedInstance() {
  const instance = getSelectedInstance();
  if (!instance) return;
  state.project.scene.instances = state.project.scene.instances.filter(item => item.id !== instance.id);
  state.selectedInstanceId = null;
  renderStudio();
  persistSoon();
}

function openModelSizeModal() {
  showModal(modalFrame('Criar novo Model','Escolha as dimensões do canvas.',`<div class="modal-field"><label>Tamanho do canvas</label><div class="size-options"><button class="size-option" data-size="16">16 × 16</button><button class="size-option active" data-size="32">32 × 32</button><button class="size-option" data-size="64">64 × 64</button></div></div><p class="modal-note">Você poderá desenhar o recurso no Pixel Art Studio e reutilizá-lo em várias instâncias.</p>`,`<button class="button button-quiet" data-modal-close>Cancelar</button><button class="button button-primary" id="continue-pixel">Continuar</button>`));
  let selectedSize=32;
  modalHost.querySelectorAll('[data-size]').forEach(button=>button.addEventListener('click',()=>{selectedSize=Number(button.dataset.size);modalHost.querySelectorAll('[data-size]').forEach(item=>item.classList.toggle('active',item===button));}));
  $('#continue-pixel',modalHost).addEventListener('click',()=>{closeModal();launchPixelEditor(null,selectedSize);});
}
function launchPixelEditor(model, size=32) {
  openPixelEditor({ host:modalHost, model, width:size, height:size, onCancel:()=>{}, onSave:data=>requestAnimationFrame(()=>askModelName(data)) });
}
function askModelName(data) {
  const existing = data.id ? state.project.models.find(item=>item.id===data.id) : null;
  showModal(modalFrame(existing?'Salvar alterações do Model':'Salvar novo Model', 'Dê um nome para este recurso.',`<div class="modal-field"><label>Nome do Model</label><input id="model-name-input" maxlength="48" value="${escapeHTML(existing?.name || data.name || 'NewModel')}" placeholder="Ex.: Player"/><div class="modal-error hidden" id="model-name-error"></div></div>`,`<button class="button button-quiet" data-modal-close>Cancelar</button><button class="button button-primary" id="confirm-model-save">Salvar Model</button>`));
  $('#confirm-model-save',modalHost).addEventListener('click',async()=>{
    const name=$('#model-name-input',modalHost).value.trim();if(!name){$('#model-name-error',modalHost).textContent='Informe um nome.';$('#model-name-error',modalHost).classList.remove('hidden');return;}
    let model;
    if(existing){Object.assign(existing,{name,width:data.width,height:data.height,imageDataUrl:data.imageDataUrl});model=existing;}
    else {model={...data,id:uid('model'),name,visible:true,createdAt:new Date().toISOString()};state.project.models.push(model);}
    syncModelFile(model);state.selectedModelId=model.id;closeModal();renderStudio();await persistNow();toast(`Model “${name}” salvo.`);
  });
}
function syncModelFile(model) {
  const folder=state.project.files.children.find(node=>node.name==='Models'&&node.type==='folder');if(!folder)return;
  let file=folder.children.find(node=>node.modelId===model.id);
  if(!file){file={id:uid('file'),name:`${model.name}.png`,type:'file',extension:'png',content:'',dataUrl:model.imageDataUrl,modelId:model.id};folder.children.push(file);}
  else {file.name=`${model.name}.png`;file.dataUrl=model.imageDataUrl;}
}
async function deleteModel(modelId) {
  const model=state.project.models.find(item=>item.id===modelId);if(!model)return;
  if(!await askConfirm('Excluir Model',`“${model.name}” e todas as instâncias que o utilizam serão removidos.`))return;
  state.project.models=state.project.models.filter(item=>item.id!==modelId);
  state.project.scene.instances=state.project.scene.instances.filter(item=>item.modelId!==modelId);
  const folder=state.project.files.children.find(node=>node.name==='Models');if(folder)folder.children=folder.children.filter(node=>node.modelId!==modelId);
  if(state.selectedModelId===modelId)state.selectedModelId=null;
  if(state.project.settings.background?.modelId===modelId){
    state.project.settings.background={type:'color',color:state.project.settings.background.color||'#182332',modelId:null,fit:'cover'};
  }
  if(state.selectedInstanceId&&!getSelectedInstance())state.selectedInstanceId=null;
  renderStudio();persistSoon();toast('Model excluído.');
}

function openMapSettings() {
  const settings=state.project.settings;
  const background=settings.background || {type:'color',color:'#182332',modelId:null,fit:'cover'};
  const models=state.project.models;
  const safeColor=/^#[0-9a-f]{6}$/i.test(background.color||'')?background.color:'#182332';
  const modelOptions=models.map(model=>`<option value="${model.id}" ${background.modelId===model.id?'selected':''}>${escapeHTML(model.name)} (${model.width} × ${model.height})</option>`).join('');
  const previewRatio=Math.max(0.001,Math.max(1,settings.mapWidth)/Math.max(1,settings.mapHeight));
  const previewWidth=Math.min(420,180*previewRatio);
  const previewHeight=previewWidth/previewRatio;
  const body=`
    <div class="map-settings-layout">
      <div class="map-settings-controls">
        <div class="field-grid">
          <div class="modal-field"><label for="map-width-input">Largura do mapa (unidades)</label><input id="map-width-input" type="number" min="320" max="50000" step="32" value="${settings.mapWidth}"/></div>
          <div class="modal-field"><label for="map-height-input">Altura do mapa (unidades)</label><input id="map-height-input" type="number" min="240" max="10000" step="32" value="${settings.mapHeight}"/></div>
        </div>
        <section class="map-background-section">
          <div class="map-section-heading">BACKGROUND DO MAPA</div>
          <div class="modal-field"><label for="map-bg-type">Origem do background</label><select id="map-bg-type"><option value="color" ${background.type!=='model'?'selected':''}>Cor sólida</option><option value="model" ${background.type==='model'?'selected':''} ${models.length?'':'disabled'}>Usar um Model</option></select></div>
          <div class="modal-field" id="map-bg-color-wrap"><label for="map-bg-color">Cor base / áreas restantes</label><div class="map-color-picker"><input id="map-bg-color" type="color" value="${safeColor}"/><span id="map-bg-color-value">${safeColor.toUpperCase()}</span></div></div>
          <div id="map-bg-model-wrap" class="${background.type==='model'?'':'hidden'}">
            <div class="modal-field"><label for="map-bg-model">Model utilizado</label><select id="map-bg-model" ${models.length?'':'disabled'}>${models.length?modelOptions:'<option value="">Nenhum Model disponível</option>'}</select>${models.length?'':'<p class="modal-note">Crie um Model na lateral esquerda para utilizá-lo como background.</p>'}</div>
            <div class="modal-field"><label for="map-bg-fit">Ajuste da imagem</label><select id="map-bg-fit"><option value="cover" ${(background.fit||'cover')==='cover'?'selected':''}>Preencher a área (cortar o excedente)</option><option value="contain" ${background.fit==='contain'?'selected':''}>Mostrar imagem inteira (pode deixar margens)</option><option value="tile" ${background.fit==='tile'?'selected':''}>Repetir no tamanho original</option></select></div>
          </div>
        </section>
        <p class="modal-note">O Model nunca é achatado ou esticado para preencher o mapa. Escolha entre preencher com corte proporcional, mostrar a imagem inteira ou repetir em seu tamanho original.</p>
      </div>
      <div class="map-background-preview-panel">
        <div class="map-section-heading">PRÉ-VISUALIZAÇÃO</div>
        <div class="map-background-preview-wrap"><div id="map-bg-preview" class="map-background-preview" style="width:${previewWidth}px;height:${previewHeight}px;background-color:${safeColor}"></div></div>
        <div class="map-preview-caption" id="map-bg-preview-caption">Visualização proporcional ao mapa ${settings.mapWidth} × ${settings.mapHeight}.</div>
      </div>
    </div>
    <p class="modal-note">A largura e a altura são unidades do mundo. O zoom altera apenas a visualização e não modifica as dimensões armazenadas.</p>`;
  showModal(modalFrame('Configurar mapa','Defina os limites e a aparência do mundo 2D.',body,`<button class="button button-quiet" data-modal-close>Cancelar</button><button class="button button-primary" id="save-map-settings">Aplicar configurações</button>`,true),true);

  const updateBackgroundPreview=()=>{
    const type=$('#map-bg-type',modalHost).value;
    const color=$('#map-bg-color',modalHost).value;
    const modelId=$('#map-bg-model',modalHost)?.value;
    const fit=$('#map-bg-fit',modalHost).value;
    const modelWidth=Math.max(1,Number($('#map-width-input',modalHost).value)||settings.mapWidth);
    const modelHeight=Math.max(1,Number($('#map-height-input',modalHost).value)||settings.mapHeight);
    const ratio=modelWidth/modelHeight;
    const previewWidth=Math.min(420,180*ratio);
    const previewHeight=previewWidth/ratio;
    const model=state.project.models.find(item=>item.id===modelId);
    $('#map-bg-color-wrap',modalHost).classList.remove('hidden');
    $('#map-bg-preview',modalHost).style.width=`${previewWidth}px`;
    $('#map-bg-preview',modalHost).style.height=`${previewHeight}px`;
    $('#map-bg-model-wrap',modalHost).classList.toggle('hidden',type!=='model');
    const preview=$('#map-bg-preview',modalHost);
    preview.style.backgroundColor=color;
    preview.innerHTML='';
    if(type==='model' && model?.imageDataUrl){
      if(fit==='tile'){
        preview.style.backgroundImage=`url("${model.imageDataUrl}")`;
        preview.style.backgroundRepeat='repeat';
        preview.style.backgroundSize='auto';
      }else{
        const image=document.createElement('img');
        image.src=model.imageDataUrl;
        image.alt=`Prévia do Model ${model.name}`;
        image.style.objectFit=fit==='contain'?'contain':'cover';
        preview.append(image);
        preview.style.backgroundImage='none';
        preview.style.backgroundRepeat='no-repeat';
      }
      $('#map-bg-preview-caption',modalHost).textContent=`${model.name} • ${model.width} × ${model.height} px • ${fit==='cover'?'preenchimento proporcional com corte':fit==='contain'?'imagem inteira sem corte':'repetição em escala original'}.`;
    }else{
      preview.style.backgroundImage='none';
      preview.style.backgroundRepeat='no-repeat';
      $('#map-bg-preview-caption',modalHost).textContent=type==='model'?'Selecione um Model disponível.':`Cor sólida ${color.toUpperCase()}.`;
    }
    $('#map-bg-color-value',modalHost).textContent=color.toUpperCase();
  };
  ['map-bg-type','map-bg-model','map-bg-fit','map-bg-color','map-width-input','map-height-input'].forEach(id=>{const control=$(`#${id}`,modalHost);control?.addEventListener('input',updateBackgroundPreview);control?.addEventListener('change',updateBackgroundPreview);});
  updateBackgroundPreview();

  $('#save-map-settings',modalHost).addEventListener('click',()=>{
    const width=Math.max(320,Math.min(50000,Math.round(Number($('#map-width-input').value)||2400)));
    const height=Math.max(240,Math.min(10000,Math.round(Number($('#map-height-input').value)||640)));
    const type=$('#map-bg-type').value;
    const color=$('#map-bg-color').value;
    const fit=$('#map-bg-fit').value;
    const modelId=$('#map-bg-model')?.value||null;
    if(type==='model'&&!state.project.models.some(item=>item.id===modelId)){
      toast('Selecione um Model válido para o background.','error');return;
    }
    const dimensionsChanged=width!==settings.mapWidth||height!==settings.mapHeight;
    settings.mapWidth=width;settings.mapHeight=height;
    settings.background=type==='model'?{type:'model',modelId,fit,color}:{type:'color',color,modelId:null,fit:'cover'};
    closeModal();renderStudio();
    if(dimensionsChanged)state.viewport?.fitMap();
    persistSoon();toast(`Configurações do mapa aplicadas: ${width} × ${height}.`);
  });
}

// File Explorer: project files plus the read-only Model Functions library.
function currentFolder() { return findNode(state.project.files,state.currentFolderId) || state.project.files; }
function getFunctionsFolder() {
  return state.project?.files?.children?.find(item => item.type === 'folder' && item.name === 'Functions') || null;
}
function renderModelFunctionsTree() {
  const entries = MODEL_FUNCTIONS.map(item => `
    <div class="tree-node tree-library-entry ${state.selectedModelFunctionId===item.id && state.currentFileView==='library'?'active':''}" data-library-file="${item.id}" title="${escapeHTML(item.description)}">
      <span class="tree-caret">›</span><span class="tree-icon">ƒ</span><span>${escapeHTML(item.name)}</span>
    </div>`).join('');
  return `<div class="tree-section-label">BIBLIOTECA DA ENGINE</div>
    <div class="tree-node tree-library-root ${state.currentFileView==='library'&&!state.selectedModelFunctionId?'active':''}" data-library-root="true"><span class="tree-caret">▾</span><span class="tree-icon">▰</span><span>Model Functions</span></div>
    <div class="tree-library-children">${entries}</div>
    <div class="tree-section-label project-tree-label">PROJETO · ${escapeHTML(state.project.name)}</div>
    ${renderTreeNodes(state.project.files,0)}`;
}
function renderLibraryIndex() {
  const main=$('#file-main');
  main.innerHTML=`<div class="file-main-toolbar"><div class="file-breadcrumb">PixelForge Studio / Model Functions</div><span>MODELOS ORIGINAIS · SOMENTE LEITURA</span></div>
    <div class="library-index"><div class="library-intro"><span class="panel-kicker">ENGINE LIBRARY</span><h3>Model Functions</h3><p>Selecione um modelo para consultar seu arquivo. Copie-o para a pasta Functions do projeto para criar uma versão independente.</p></div>
    <div class="library-cards">${MODEL_FUNCTIONS.map(item=>`<button class="library-card" data-library-open="${item.id}"><span class="library-card-icon">ƒ</span><span class="library-card-copy"><b>${escapeHTML(item.name)}</b><small>${escapeHTML(item.description)}</small></span><span class="library-card-arrow">›</span></button>`).join('')}</div></div>`;
}
async function renderModelFunctionPreview() {
  const main=$('#file-main');
  const id=state.selectedModelFunctionId;
  const modelFunction=MODEL_FUNCTIONS.find(item=>item.id===id);
  if(!modelFunction){renderLibraryIndex();return;}
  main.innerHTML=`<div class="file-main-toolbar"><div class="file-breadcrumb">PixelForge Studio / Model Functions / ${escapeHTML(modelFunction.name)}</div><span>MODELO ORIGINAL · SOMENTE LEITURA</span></div><div class="library-loading">Carregando ${escapeHTML(modelFunction.name)}…</div>`;
  try {
    const loaded=await loadModelFunction(id);
    if(state.currentFileView!=='library'||state.selectedModelFunctionId!==id)return;
    main.innerHTML=`<div class="file-main-toolbar"><div class="file-breadcrumb">Model Functions / ${escapeHTML(loaded.name)}</div><div class="library-actions"><button class="button button-quiet button-xs" id="copy-library-function">Copiar <span class="context-shortcut">Ctrl+C</span></button><button class="button button-primary button-xs" id="paste-library-function">Copiar para Functions</button></div></div>
      <div class="library-preview"><div class="library-preview-heading"><div><span class="panel-kicker">FUNCTION TEMPLATE</span><h3>${escapeHTML(loaded.name)}</h3><p>${escapeHTML(loaded.description)}</p></div><span class="library-readonly">ORIGINAL PROTEGIDO</span></div>
      <pre class="library-code"><code>${escapeHTML(loaded.content)}</code></pre><div class="library-preview-footer">O arquivo original não é editado aqui. A cópia no projeto pode ser modificada livremente.</div></div>`;
    $('#copy-library-function').addEventListener('click',()=>copyModelFunction(loaded));
    $('#paste-library-function').addEventListener('click',()=>{state.libraryClipboard=loaded;pasteLibraryFunction(true);});
  } catch(error) {
    if(state.currentFileView==='library'&&state.selectedModelFunctionId===id){
      main.innerHTML=`<div class="file-main-toolbar"><div class="file-breadcrumb">Model Functions / ${escapeHTML(modelFunction.name)}</div></div><div class="file-empty">${escapeHTML(error.message)}<br/>Confira se a pasta Model Functions está presente na instalação.</div>`;
    }
  }
}
function copyModelFunction(modelFunction) {
  state.libraryClipboard={...modelFunction};
  toast(`${modelFunction.name} copiado. Abra a pasta Functions e use Ctrl+V.`);
}
function pasteLibraryFunction(forceFunctions=false) {
  if(!state.project||!state.libraryClipboard){toast('Nenhum Model Function foi copiado.','error');return false;}
  const target=forceFunctions?getFunctionsFolder():currentFolder();
  if(!target||target.type!=='folder'){toast('Selecione uma pasta do projeto para colar a Function.','error');return false;}
  if(!forceFunctions&&target.id!==getFunctionsFolder()?.id){toast('Abra a pasta Functions do projeto antes de usar Ctrl+V.','error');return false;}
  const source=state.libraryClipboard;
  const original=source.fileName||source.name;
  const dot=original.lastIndexOf('.');
  const base=dot>0?original.slice(0,dot):original;
  const extension=dot>0?original.slice(dot+1):'func';
  let name=original;
  let suffix=2;
  while(target.children.some(item=>item.name.toLowerCase()===name.toLowerCase())){
    name=`${base} (${suffix++}).${extension}`;
  }
  const file={id:uid('file'),name,type:'file',extension:'func',content:source.content,sourceModelFunctionId:source.id};
  target.children.push(file);
  state.currentFolderId=target.id;
  state.selectedFileId=file.id;
  state.openTabs=state.openTabs.filter(tab=>tab.fileId!==file.id);
  state.openTabs.push({fileId:file.id});
  state.activeTabId=file.id;
  state.currentFileView='editor';
  renderFileExplorer();
  persistSoon();
  toast(`${name} foi copiado para Functions.`);
  return true;
}
function renderFileExplorer() {
  if (!state.project) return;
  const folder=currentFolder();
  $('#file-tree').innerHTML=renderModelFunctionsTree();
  const path=walkPath(state.project.files,folder.id)||[];
  const fileMain=$('#file-main');
  if(state.currentFileView==='library'){renderModelFunctionPreview();return;}
  if(state.currentFileView==='editor'&&state.activeTabId){renderCodeEditor();return;}
  if (!$('#file-list') || !$('#file-main-hint')) {
    fileMain.innerHTML = `<div class="file-main-toolbar"><div id="file-breadcrumb" class="file-breadcrumb">${escapeHTML(state.project.name)} /</div><span id="file-main-hint">Clique duas vezes em um arquivo para abrir.</span></div><div id="file-list" class="file-list"></div>`;
  }
  $('#file-breadcrumb').textContent=`${state.project.name} / ${path.join(' / ')}`;
  $('#file-main-hint').textContent='Clique duas vezes em um arquivo para abrir.';
  const items=folder.children||[];
  $('#file-list').innerHTML=items.length?items.map(item=>{
    const folderItem=item.type==='folder',ext=item.extension||getExtension(item.name);const icon=folderItem?'▰':ext==='func'?'ƒ':ext==='png'?'▧':ext==='scene'?'◇':'▤';
    return `<div class="file-item ${state.selectedFileId===item.id?'selected':''}" data-file-item="${item.id}" data-file-type="${item.type}"><div class="file-icon ${folderItem?'folder':ext==='func'?'code':''}">${icon}</div><div style="min-width:0"><div class="file-name">${escapeHTML(item.name)}</div><div class="file-ext">${folderItem?'PASTA':(ext||'ARQUIVO').toUpperCase()}</div></div></div>`;
  }).join(''):`<div class="file-empty">Esta pasta está vazia.<br/>Use “＋ Pasta” ou “＋ Arquivo” para adicionar itens.</div>`;
}
function renderTreeNodes(folder,depth) {
  const root=depth===0;
  return (root?folder.children:folder.children).map(item=>{
    if(item.type!=='folder')return '';
    return `<div class="tree-node ${state.currentFolderId===item.id?'active':''}" data-open-folder="${item.id}" style="padding-left:${7+depth*12}px"><span class="tree-caret">›</span><span class="tree-icon">▰</span><span>${escapeHTML(item.name)}</span></div>${item.children?.length?renderTreeNodes(item,depth+1):''}`;
  }).join('');
}
function openFile(fileId) {
  const file=findNode(state.project.files,fileId);if(!file||file.type!=='file')return;
  if(file.extension==='png'||getExtension(file.name)==='png'){
    if(file.dataUrl){showModal(modalFrame(escapeHTML(file.name),'Pré-visualização do recurso',`<div style="min-height:170px;display:grid;place-items:center;background:#111923;border-radius:6px"><img src="${file.dataUrl}" style="max-width:100%;max-height:250px;image-rendering:pixelated"/></div>`,`<button class="button button-primary" data-modal-close>Fechar</button>`));}
    else toast('Este arquivo não possui pré-visualização.', 'error');return;
  }
  if(!['func','txt','json','scene','md','js','css','html'].includes(file.extension||getExtension(file.name))){toast('Este tipo de arquivo não possui editor de texto integrado.');return;}
  if(!state.openTabs.some(tab=>tab.fileId===fileId))state.openTabs.push({fileId});
  state.activeTabId=fileId;state.currentFileView='editor';state.selectedFileId=fileId;renderFileExplorer();
}
function renderCodeEditor() {
  const main=$('#file-main'), file=findNode(state.project.files,state.activeTabId);
  if(!file){state.currentFileView='folder';state.activeTabId=null;renderFileExplorer();return;}
  const tabs=state.openTabs.map(tab=>{const item=findNode(state.project.files,tab.fileId);if(!item)return '';return `<button class="editor-tab ${tab.fileId===state.activeTabId?'active':''}" data-editor-tab="${tab.fileId}">${escapeHTML(item.name)}　<span data-close-tab="${tab.fileId}">×</span></button>`;}).join('');
  const lines=String(file.content||'').split('\n').length;
  main.innerHTML=`<div class="file-main-toolbar"><div class="file-breadcrumb">${escapeHTML(file.name)}</div><div style="display:flex;gap:6px"><button class="button button-quiet button-xs" id="back-to-files">← Arquivos</button><button class="button button-primary button-xs" id="save-open-file">Salvar arquivo</button></div></div><div class="code-editor-view"><div class="editor-tabs">${tabs}</div><div class="editor-workarea"><div class="line-numbers" id="editor-line-numbers">${Array.from({length:lines},(_,i)=>i+1).join('\n')}</div><textarea class="code-textarea" id="code-textarea" spellcheck="false" autocapitalize="off" autocomplete="off">${escapeHTML(file.content||'')}</textarea></div><div class="editor-footer"><span>${(file.extension||getExtension(file.name)||'TEXT').toUpperCase()} · UTF-8 · ${lines} linhas</span><span>CTRL + S para salvar</span></div></div>`;
  const textarea=$('#code-textarea');
  textarea.addEventListener('input',()=>{file.content=textarea.value;$('#editor-line-numbers').textContent=Array.from({length:textarea.value.split('\n').length},(_,i)=>i+1).join('\n');$('.editor-footer span').textContent=`${(file.extension||getExtension(file.name)||'TEXT').toUpperCase()} · UTF-8 · ${textarea.value.split('\n').length} linhas`;persistSoon();});
  textarea.addEventListener('keydown',event=>{
    if(event.key==='Tab'){event.preventDefault();const start=textarea.selectionStart,end=textarea.selectionEnd;textarea.setRangeText('  ',start,end,'end');textarea.dispatchEvent(new Event('input'));}
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();persistNow(true);}
  });
  $('#save-open-file').addEventListener('click',()=>{file.content=textarea.value;persistNow(true);});
  $('#back-to-files').addEventListener('click',()=>{state.currentFileView='folder';state.activeTabId=null;renderFileExplorer();});
  main.querySelectorAll('[data-editor-tab]').forEach(tab=>tab.addEventListener('click',event=>{
    const closeId=event.target.closest('[data-close-tab]')?.dataset.closeTab;
    if(closeId){state.openTabs=state.openTabs.filter(item=>item.fileId!==closeId);if(state.activeTabId===closeId)state.activeTabId=state.openTabs.at(-1)?.fileId||null;if(!state.activeTabId)state.currentFileView='folder';renderFileExplorer();return;}
    state.activeTabId=tab.dataset.editorTab;renderFileExplorer();
  }));
}
function showCreateItemModal(type, parentId=state.currentFolderId) {
  const isFolder=type==='folder',label=isFolder?'pasta':'arquivo';
  showModal(modalFrame(isFolder?'Criar pasta':'Criar arquivo',`O item será criado em ${walkPath(state.project.files,parentId)?.join(' / ')||state.project.name}.`, `<div class="modal-field"><label>Nome do ${label}</label><input id="new-item-name" maxlength="90" placeholder="${isFolder?'Ex.: Functions':'Ex.: player.func'}"/><div class="modal-error hidden" id="new-item-error"></div></div>${isFolder?'':'<p class="modal-note">Para criar uma Function, use a extensão <b>.func</b>. O editor salva o conteúdo como texto.</p>'}`,`<button class="button button-quiet" data-modal-close>Cancelar</button><button class="button button-primary" id="create-item-confirm">Criar</button>`));
  const confirm=()=>{
    const name=$('#new-item-name').value.trim();const error=$('#new-item-error');
    if(!name||/[\\/]/.test(name)){error.textContent='Informe um nome válido, sem barras.';error.classList.remove('hidden');return;}
    const parent=findNode(state.project.files,parentId);if(!parent||parent.type!=='folder')return;
    if(parent.children.some(item=>item.name.toLowerCase()===name.toLowerCase())){error.textContent='Já existe um item com esse nome nesta pasta.';error.classList.remove('hidden');return;}
    if(isFolder)parent.children.push({id:uid('folder'),name,type:'folder',children:[]});
    else {const extension=getExtension(name);parent.children.push({id:uid('file'),name,type:'file',extension,content:''});}
    closeModal();state.currentFolderId=parent.id;state.currentFileView='folder';renderFileExplorer();persistSoon();toast(`${isFolder?'Pasta':'Arquivo'} criado.`);
  };
  $('#create-item-confirm',modalHost).addEventListener('click',confirm);
  $('#new-item-name',modalHost).addEventListener('keydown',event=>{if(event.key==='Enter')confirm();});
}
function renameNode(id) {
  const node=findNode(state.project.files,id);if(!node)return;
  showModal(modalFrame('Renomear item','O nome será atualizado em toda a estrutura do projeto.',`<div class="modal-field"><label>Novo nome</label><input id="rename-input" value="${escapeHTML(node.name)}" maxlength="90"/></div>`,`<button class="button button-quiet" data-modal-close>Cancelar</button><button class="button button-primary" id="rename-confirm">Renomear</button>`));
  $('#rename-confirm',modalHost).addEventListener('click',()=>{const name=$('#rename-input').value.trim();const parent=findParent(state.project.files,id);if(!name||/[\\/]/.test(name)||parent?.children.some(item=>item.id!==id&&item.name.toLowerCase()===name.toLowerCase())){toast('Nome inválido ou já utilizado nesta pasta.','error');return;}node.name=name;if(node.type==='file')node.extension=getExtension(name);state.currentFileView='folder';state.activeTabId=null;closeModal();renderFileExplorer();persistSoon();});
}
async function deleteNode(id) {
  const node=findNode(state.project.files,id),parent=findParent(state.project.files,id);if(!node||!parent)return;
  if(!await askConfirm('Excluir item',`Deseja excluir “${node.name}”? Esta ação não pode ser desfeita.`))return;
  const removedIds=new Set();(function collect(item){removedIds.add(item.id);(item.children||[]).forEach(collect);})(node);
  parent.children=parent.children.filter(item=>item.id!==id);
  for(const instance of state.project.scene.instances)instance.functions=(instance.functions||[]).filter(association=>!removedIds.has(association.fileId));
  state.openTabs=state.openTabs.filter(tab=>!removedIds.has(tab.fileId));if(removedIds.has(state.activeTabId)){state.activeTabId=null;state.currentFileView='folder';}
  if(removedIds.has(state.currentFolderId))state.currentFolderId=parent.id;
  renderStudio();persistSoon();toast('Item excluído.');
}
function openContextMenu(event, context) {
  event.preventDefault();state.fileContext=context;
  const isFile=context.type==='file';const target=context.id?findNode(state.project.files,context.id):null;
  contextMenu.innerHTML=`${!target||target.type==='folder'?'<button data-context-action="new-file">＋ Create New File</button><button data-context-action="new-folder">＋ Create New Folder</button>':''}${target?`<div class="context-separator"></div>${isFile?'<button data-context-action="open">Abrir</button>':''}<button data-context-action="rename">Renomear</button><button class="danger" data-context-action="delete">Excluir</button>`:''}`;
  contextMenu.classList.remove('hidden');const x=Math.min(event.clientX,window.innerWidth-190),y=Math.min(event.clientY,window.innerHeight-150);contextMenu.style.left=`${x}px`;contextMenu.style.top=`${y}px`;
}
function closeContextMenu(){contextMenu.classList.add('hidden');}

function showFunctionPicker() {
  const instance=getSelectedInstance();if(!instance)return;
  const funcs=[];walkFiles(state.project.files,(item,path)=>{if(item.type==='file'&&(item.extension==='func'||getExtension(item.name)==='func'))funcs.push({item,path});});
  if(!funcs.length){showModal(modalFrame('Add New Function','Crie um arquivo `.func` no File Explorer antes de associá-lo.',`<div class="function-empty">Crie uma Function primeiro.</div>`,`<button class="button button-quiet" data-modal-close>Fechar</button><button class="button button-primary" id="go-create-function">Abrir File Explorer</button>`));$('#go-create-function',modalHost).addEventListener('click',()=>{closeModal();state.currentFolderId=state.project.files.children.find(item=>item.name==='Functions')?.id||state.project.files.id;state.currentFileView='folder';renderFileExplorer();});return;}
  const current=(instance.functions||[]).map(item=>item.fileId);
  showModal(modalFrame('Add New Function','Selecione uma ou mais Functions para associar ao objeto.',`<div>${funcs.map(({item,path})=>`<label class="function-choice"><input type="checkbox" value="${item.id}" ${current.includes(item.id)?'checked':''}/><b>ƒ ${escapeHTML(item.name)}</b><span>${escapeHTML(path.slice(0,-1).join('/')||'/')}</span></label>`).join('')}</div><p class="modal-note">As Functions compatíveis serão interpretadas ao pressionar Play. Associe Player.func, Enemy.func, ObjectCollision.func e FinishGame.func aos objetos correspondentes.</p>`,`<button class="button button-quiet" data-modal-close>Cancelar</button><button class="button button-primary" id="confirm-functions">Associar selecionadas</button>`));
  $('#confirm-functions',modalHost).addEventListener('click',()=>{const selected=[...modalHost.querySelectorAll('input[type=checkbox]:checked')].map(input=>input.value);instance.functions=selected.map(fileId=>{const old=(instance.functions||[]).find(item=>item.fileId===fileId);return old||{fileId,enabled:true};});closeModal();renderInspector();persistSoon();toast('Associações atualizadas.');});
}

function downloadProject(project) {
  const blob=new Blob([JSON.stringify({format:'PixelForgeProject',version:1,project},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`${project.name.replace(/[^a-z0-9-_]/gi,'_')}.pixelforge.json`;anchor.click();URL.revokeObjectURL(url);toast('Backup do projeto exportado.');
}
async function importProjectFile(file) {
  try {
    const parsed=JSON.parse(await file.text());const project=parsed.project||parsed;
    if(!project.name||!project.files||!project.scene||!Array.isArray(project.models))throw new Error('O arquivo não parece ser um projeto PixelForge válido.');
    project.id=uid('project');project.name=`${project.name} (Importado)`;project.lastModified=new Date().toISOString();
    project.settings ||= {mapWidth:2400,mapHeight:640,gridSize:32};
    project.settings.background ||= {type:'color',color:'#182332',modelId:null,fit:'cover'};
    await saveProject(project);state.projects=await listProjects();renderManager();toast('Projeto importado com sucesso.');
  }catch(error){toast(error.message||'Falha ao importar projeto.','error');}
}

// Global application events.
$('#new-project-btn').addEventListener('click',showCreateProjectModal);
$('#empty-create-btn').addEventListener('click',showCreateProjectModal);
function showCreateProjectModal(){
  showModal(modalFrame('Add New Game','Configure seu novo projeto.',`<div class="modal-field"><label>Nome do jogo</label><input id="project-name-input" maxlength="48" placeholder="Ex.: MyGame" value="MyGame"/><div class="modal-error hidden" id="project-name-error"></div></div><div class="modal-field"><label>Tipo de jogo</label><select disabled><option>Platformer</option></select></div>`,`<button class="button button-quiet" data-modal-close>Cancelar</button><button class="button button-primary" id="create-project-confirm">Criar projeto</button>`));
  const create=async()=>{const name=$('#project-name-input').value.trim();if(!name){$('#project-name-error').textContent='Informe o nome do jogo.';$('#project-name-error').classList.remove('hidden');return;}const project=makeProject(name);try{await saveProject(project);state.projects=await listProjects();closeModal();openProject(project.id);toast(`Projeto “${name}” criado.`);}catch(error){toast(`Erro ao criar projeto: ${error.message}`,'error');}};
  $('#create-project-confirm',modalHost).addEventListener('click',create);$('#project-name-input',modalHost).addEventListener('keydown',event=>{if(event.key==='Enter')create();});
}
$('#import-project-btn').addEventListener('click',()=>$('#import-project-input').click());
$('#import-project-input').addEventListener('change',event=>{const file=event.target.files?.[0];if(file)importProjectFile(file);event.target.value='';});
$('#project-grid').addEventListener('click',async event=>{
  const deleteButton=event.target.closest('[data-delete-project]');if(deleteButton){event.stopPropagation();const project=state.projects.find(item=>item.id===deleteButton.dataset.deleteProject);if(project&&await askConfirm('Excluir projeto',`O projeto “${project.name}” será removido deste navegador.`)){await deleteProject(project.id);refreshProjects();toast('Projeto excluído.');}return;}
  const card=event.target.closest('[data-open-project]');if(card)openProject(card.dataset.openProject);
});
$('#back-to-manager').addEventListener('click',backToManager);
$('#add-model-btn').addEventListener('click',openModelSizeModal);
$('#models-list').addEventListener('click',event=>{
  const action=event.target.closest('[data-action]');if(action){const id=action.dataset.id;const model=state.project.models.find(item=>item.id===id);if(action.dataset.action==='insert-model')addInstance(id);if(action.dataset.action==='toggle-model'){model.visible=model.visible===false?true:false;renderStudio();persistSoon();}if(action.dataset.action==='edit-model')launchPixelEditor(model);if(action.dataset.action==='delete-model')deleteModel(id);return;}
  const card=event.target.closest('[data-model-card]');if(card){state.selectedModelId=card.dataset.modelCard;renderModels();}
});
$('#hierarchy-list').addEventListener('click',event=>{const item=event.target.closest('[data-select-instance]');if(!item)return;state.selectedInstanceId=item.dataset.selectInstance;renderHierarchy();renderInspector();state.viewport?.focus();state.viewport?.draw();});
$('#inspector-content').addEventListener('input',event=>{
  const prop=event.target.dataset.inspectorProp;if(!prop)return;const instance=getSelectedInstance();if(!instance)return;
  if(prop==='category') instance.category=event.target.value;
  else {
    const value=Number(event.target.value);if(!Number.isFinite(value))return;
    if(prop==='x') instance.x=Math.max(0,Math.min(state.project.settings.mapWidth-instance.width,value));
    else if(prop==='y') instance.y=Math.max(0,Math.min(state.project.settings.mapHeight-instance.height,value));
    else if(prop==='width') instance.width=Math.max(1,Math.min(state.project.settings.mapWidth-instance.x,value));
    else if(prop==='height') instance.height=Math.max(1,Math.min(state.project.settings.mapHeight-instance.y,value));
    else instance.rotation=value;
    event.target.value=instance[prop];
  }
  state.viewport?.draw();if(prop==='category')renderHierarchy();persistSoon();
});
$('#inspector-content').addEventListener('change',event=>{if(event.target.dataset.functionToggle){const instance=getSelectedInstance();const association=instance?.functions.find(item=>item.fileId===event.target.dataset.functionToggle);if(association){association.enabled=event.target.checked;persistSoon();}}});
$('#inspector-content').addEventListener('click',event=>{
  if(event.target.closest('#add-function-btn'))showFunctionPicker();
  if(event.target.closest('#copy-instance-btn'))copySelectedInstance();
  if(event.target.closest('#duplicate-instance-btn'))duplicateSelectedInstance();
  const remove=event.target.closest('[data-function-remove]');if(remove){const instance=getSelectedInstance();instance.functions=instance.functions.filter(item=>item.fileId!==remove.dataset.functionRemove);renderInspector();persistSoon();}
  if(event.target.closest('#delete-instance-btn'))deleteSelectedInstance();
});
$('#map-settings-btn').addEventListener('click',openMapSettings);
$('#play-game-btn').addEventListener('click',startGame);
$('#game-quit-btn').addEventListener('click',endGame);
$('#game-popup-end').addEventListener('click',endGame);
$('#export-current-btn').addEventListener('click',()=>downloadProject(state.project));
$('#save-project-btn').addEventListener('click',()=>persistNow(true));
$('#new-folder-btn').addEventListener('click',()=>showCreateItemModal('folder'));
$('#new-file-btn').addEventListener('click',()=>showCreateItemModal('file'));
$('#refresh-files-btn').addEventListener('click',renderFileExplorer);
$('#file-tree').addEventListener('click',event=>{
  const libraryFile=event.target.closest('[data-library-file]');
  if(libraryFile){state.selectedModelFunctionId=libraryFile.dataset.libraryFile;state.currentFileView='library';state.activeTabId=null;renderFileExplorer();return;}
  if(event.target.closest('[data-library-root]')){state.selectedModelFunctionId=null;state.currentFileView='library';state.activeTabId=null;renderFileExplorer();return;}
  const node=event.target.closest('[data-open-folder]');
  if(node){state.currentFolderId=node.dataset.openFolder;state.currentFileView='folder';state.activeTabId=null;renderFileExplorer();}
});
$('#file-main').addEventListener('click',event=>{
  const libraryOpen=event.target.closest('[data-library-open]');
  if(libraryOpen){state.selectedModelFunctionId=libraryOpen.dataset.libraryOpen;state.currentFileView='library';renderFileExplorer();return;}
  const item=event.target.closest('[data-file-item]');if(!item)return;state.selectedFileId=item.dataset.fileItem;
  if(item.dataset.fileType==='folder'){state.currentFolderId=item.dataset.fileItem;state.currentFileView='folder';renderFileExplorer();return;}
  $('#file-main').querySelectorAll('.file-item').forEach(row=>row.classList.toggle('selected',row===item));
});
$('#file-main').addEventListener('dblclick',event=>{const item=event.target.closest('[data-file-item]');if(!item)return;const node=findNode(state.project.files,item.dataset.fileItem);if(node?.type==='folder'){state.currentFolderId=node.id;renderFileExplorer();}else if(node)openFile(node.id);});
$('#file-main').addEventListener('contextmenu',event=>{const item=event.target.closest('[data-file-item]');openContextMenu(event,item?{id:item.dataset.fileItem,type:item.dataset.fileType}:{id:null,type:'background',parentId:state.currentFolderId});});
$('#file-tree').addEventListener('contextmenu',event=>{const item=event.target.closest('[data-open-folder]');if(item)openContextMenu(event,{id:item.dataset.openFolder,type:'folder'});});
contextMenu.addEventListener('click',event=>{
  const instanceAction=event.target.closest('[data-instance-action]')?.dataset.instanceAction;
  if(instanceAction){closeContextMenu();if(instanceAction==='copy')copySelectedInstance();if(instanceAction==='duplicate')duplicateSelectedInstance();if(instanceAction==='paste')pasteCopiedInstance();if(instanceAction==='delete')deleteSelectedInstance();return;}
  const action=event.target.closest('[data-context-action]')?.dataset.contextAction;if(!action)return;const ctx=state.fileContext;closeContextMenu();if(action==='new-file')showCreateItemModal('file',ctx.type==='folder'?ctx.id:(ctx.parentId||state.currentFolderId));if(action==='new-folder')showCreateItemModal('folder',ctx.type==='folder'?ctx.id:(ctx.parentId||state.currentFolderId));if(action==='rename')renameNode(ctx.id);if(action==='delete')deleteNode(ctx.id);if(action==='open')openFile(ctx.id);
});
document.addEventListener('click',event=>{if(event.button===0&&!event.target.closest('#context-menu'))closeContextMenu();});
function isTextEditingTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA') return true;
  if (target.tagName !== 'INPUT') return false;
  // Range controls (como o zoom) não recebem texto. Deixá-los fora desta
  // verificação evita que o foco do slider bloqueie os atalhos do Viewport.
  return !['range', 'button', 'submit', 'reset', 'checkbox', 'radio', 'color', 'file'].includes((target.type || 'text').toLowerCase());
}
document.addEventListener('keydown', event => {
  const typing = isTextEditingTarget(event.target);
  const mod = (event.ctrlKey || event.metaKey) && !event.altKey;
  const key = String(event.key || '').toLowerCase();
  if (!typing && state.project && mod && key === 'c' && state.currentFileView==='library' && state.selectedModelFunctionId) {
    event.preventDefault();
    loadModelFunction(state.selectedModelFunctionId).then(copyModelFunction).catch(error=>toast(error.message,'error'));
    return;
  }
  if (!typing && state.project && mod && key === 'v' && state.libraryClipboard && (state.currentFileView==='folder'||state.currentFileView==='library')) {
    event.preventDefault(); pasteLibraryFunction(false); return;
  }
  if (!typing && state.project && mod && key === 'c' && state.selectedInstanceId) {
    event.preventDefault(); copySelectedInstance(); return;
  }
  if (!typing && state.project && mod && key === 'v' && state.instanceClipboard) {
    event.preventDefault(); pasteCopiedInstance(); return;
  }
  if (!typing && state.project && mod && key === 'd' && state.selectedInstanceId) {
    event.preventDefault(); duplicateSelectedInstance(); return;
  }
  if (event.key === 'Delete' && !typing && state.project && state.selectedInstanceId) {
    event.preventDefault(); deleteSelectedInstance(); return;
  }
  if (event.key === 'Escape') {
    closeContextMenu();
    if (modalHost.innerHTML && !modalHost.querySelector('.pixel-modal')) closeModal();
  }
  if (mod && key === 's' && state.project && !$('#code-textarea') && !typing) {
    event.preventDefault(); persistNow(true);
  }
});
$('#select-tool-btn').addEventListener('click',()=>{state.viewport?.setTool('select');$('#select-tool-btn').classList.add('active');$('#pan-tool-btn').classList.remove('active');});
$('#pan-tool-btn').addEventListener('click',()=>{state.viewport?.setTool('pan');$('#pan-tool-btn').classList.add('active');$('#select-tool-btn').classList.remove('active');});
$('#grid-toggle-btn').addEventListener('click',()=>{const visible=state.viewport?.toggleGrid();$('#grid-toggle-btn').classList.toggle('active',visible);});
$('#zoom-in-btn').addEventListener('click',()=>{if(state.viewport)state.viewport.setZoom(state.viewport.getZoom()*1.15);});
$('#zoom-out-btn').addEventListener('click',()=>{if(state.viewport)state.viewport.setZoom(state.viewport.getZoom()/1.15);});
$('#viewport-zoom-slider').addEventListener('input',event=>state.viewport?.setZoom(Number(event.target.value)/100));
$('#fit-map-btn').addEventListener('click',()=>state.viewport?.fitMap());

// Drag handles let the user tune the left and right work areas.
let panelResize = null;
$('.studio-workspace').addEventListener('pointerdown', event => {
  const handle = event.target.closest('[data-resize]'); if (!handle) return;
  const workspace = $('.studio-workspace'); const rect = workspace.getBoundingClientRect();
  panelResize = { side: handle.dataset.resize, rect, startX: event.clientX, left: parseFloat(getComputedStyle(workspace).getPropertyValue('--left-width')) || 238, right: parseFloat(getComputedStyle(workspace).getPropertyValue('--right-width')) || 285, handle };
  handle.classList.add('dragging'); handle.setPointerCapture(event.pointerId); event.preventDefault();
});
$('.studio-workspace').addEventListener('pointermove', event => {
  if (!panelResize) return; const p = panelResize;
  if (p.side === 'left') { const width = Math.max(170, Math.min(360, event.clientX - p.rect.left)); $('.studio-workspace').style.setProperty('--left-width', `${width}px`); }
  else { const width = Math.max(210, Math.min(390, p.rect.right - event.clientX)); $('.studio-workspace').style.setProperty('--right-width', `${width}px`); }
  state.viewport?.resize();
});
function finishPanelResize() { if (!panelResize) return; panelResize.handle.classList.remove('dragging'); panelResize = null; state.viewport?.resize(); }
$('.studio-workspace').addEventListener('pointerup', finishPanelResize);
$('.studio-workspace').addEventListener('pointercancel', finishPanelResize);

state.viewport=createViewportController({canvas:$('#scene-canvas'),stage:$('#viewport-stage'),getProject:()=>state.project,getSelection:()=>state.selectedInstanceId,setSelection:id=>{state.selectedInstanceId=id;renderHierarchy();renderInspector();},onChange:()=>{renderInspector();renderHierarchy();persistSoon();},onCursor:p=>$('#cursor-position').textContent=`X: ${Math.round(p.x)}   Y: ${Math.round(p.y)}`,onZoom:z=>{const percent=Math.round(z*100);$('#viewport-zoom-label').textContent=`${percent}%`;$('#viewport-zoom-slider').value=Math.max(1,Math.min(250,percent));},onContextMenu:(event,id)=>openInstanceContextMenu(event,id)});

await refreshProjects();
