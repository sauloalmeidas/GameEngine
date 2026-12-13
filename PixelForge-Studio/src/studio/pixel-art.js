const PALETTE = ['#111827','#273449','#53657f','#8fa2c0','#e7edf7','#f4b5a9','#e77775','#b94958','#ed9a4d','#f2cb71','#f4eaa1','#98c98d','#4a9b73','#76c8bc','#5d9bd7','#4561a8','#8c75c9','#c49ad7','#f0c4da','#ffffff'];

export function openPixelEditor({ host, model = null, width = 32, height = width, onSave, onCancel }) {
  const size = model?.width || width;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = model?.height || height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  let activeTool = 'pencil';
  let color = '#f2cb71';
  let pixelScale = size >= 64 ? 8 : 16;
  let showGrid = true;
  let drawing = false;
  let startPoint = null;
  let lastPoint = null;
  let snapshot = null;
  let selection = null;
  let undoStack = [];
  let redoStack = [];
  let previewPoint = null;

  host.innerHTML = `
    <div class="modal-backdrop" id="pixel-backdrop">
      <section class="modal pixel-modal">
        <div class="modal-header"><div><h3>Pixel Art Studio</h3><p>${model ? `Editando ${escapeText(model.name)}` : `Novo canvas ${canvas.width} × ${canvas.height}`}</p></div><button class="modal-close" id="pixel-close" aria-label="Fechar">×</button></div>
        <div class="pixel-body">
          <aside class="pixel-tools">
            <h4>FERRAMENTAS</h4>
            <div class="tool-grid">
              ${toolButton('pencil','✎','Lápis')}${toolButton('eraser','▱','Borracha')}
              ${toolButton('fill','▨','Balde')}${toolButton('picker','◉','Conta-gotas')}
              ${toolButton('select','▧','Seleção')}${toolButton('line','／','Linha')}
              ${toolButton('rect','□','Retângulo')}${toolButton('circle','○','Círculo')}
            </div>
            <h4>EDIÇÃO</h4>
            <div class="pixel-actions">
              <button id="pixel-undo">↶ Desfazer</button><button id="pixel-redo">↷ Refazer</button>
              <button id="pixel-clear">Limpar canvas</button><button id="pixel-delete-selection">Apagar seleção</button>
              <button id="pixel-grid-toggle">Grade: ligada</button><button id="pixel-zoom-out">Zoom −</button>
              <button id="pixel-zoom-in">Zoom +</button><button id="pixel-reset-zoom">Reset zoom</button>
            </div>
          </aside>
          <div class="pixel-canvas-wrap">
            <div class="pixel-stage-scroll"><div class="pixel-stage" id="pixel-stage"><canvas id="pixel-canvas"></canvas><div class="pixel-grid" id="pixel-grid"></div><div class="pixel-selection" id="pixel-selection"></div></div></div>
            <div class="pixel-bottom-toolbar"><span id="pixel-size-label">${canvas.width} × ${canvas.height} PX</span><span id="pixel-coord">X: — Y: —</span><span id="pixel-zoom-label">${pixelScale}px / pixel</span></div>
          </div>
          <aside class="pixel-side"><h4>COLOR</h4><div class="color-row"><input type="color" id="pixel-color" value="${color}"/><span class="color-value" id="pixel-color-value">${color.toUpperCase()}</span></div><h4>PALETA</h4><div class="palette" id="pixel-palette">${PALETTE.map(c => `<button class="swatch" data-color="${c}" title="${c}" style="background:${c}"></button>`).join('')}</div><h4>CAMADAS</h4><p class="pixel-help">Esta versão trabalha com uma camada de desenho por Model. Use a seleção para marcar uma região e “Apagar seleção” para limpá-la.</p><p class="pixel-help">Dica: use o zoom para desenhar com precisão. A grade não altera os pixels exportados.</p></aside>
        </div>
        <div class="modal-footer"><button class="button button-quiet" id="pixel-cancel">Cancelar</button><button class="button button-primary" id="pixel-save">Salvar Model</button></div>
      </section>
    </div>`;

  const pixelCanvas = host.querySelector('#pixel-canvas');
  const stage = host.querySelector('#pixel-stage');
  const grid = host.querySelector('#pixel-grid');
  const selectionEl = host.querySelector('#pixel-selection');
  const colorInput = host.querySelector('#pixel-color');
  pixelCanvas.width = canvas.width; pixelCanvas.height = canvas.height;
  const pctx = pixelCanvas.getContext('2d', { willReadFrequently: true });
  pctx.imageSmoothingEnabled = false;
  if (model?.imageDataUrl) {
    const image = new Image();
    image.onload = () => { pctx.clearRect(0,0,pixelCanvas.width,pixelCanvas.height); pctx.drawImage(image,0,0,pixelCanvas.width,pixelCanvas.height); pushUndo(); };
    image.src = model.imageDataUrl;
  }
  function escapeText(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function toolButton(id, icon, label) { return `<button class="pixel-tool ${id==='pencil'?'active':''}" data-tool="${id}"><b>${icon}</b> ${label}</button>`; }
  function setZoom() {
    pixelCanvas.style.width = `${pixelCanvas.width * pixelScale}px`;
    pixelCanvas.style.height = `${pixelCanvas.height * pixelScale}px`;
    stage.style.width = `${pixelCanvas.width * pixelScale}px`;
    stage.style.height = `${pixelCanvas.height * pixelScale}px`;
    grid.style.display = showGrid ? 'block' : 'none';
    grid.style.setProperty('--pixel-size', `${pixelScale}px`);
    host.querySelector('#pixel-zoom-label').textContent = `${pixelScale}px / pixel`;
    updateSelection();
  }
  function imageData() { return pctx.getImageData(0,0,pixelCanvas.width,pixelCanvas.height); }
  function pushUndo() { undoStack.push(imageData()); if (undoStack.length > 45) undoStack.shift(); redoStack = []; updateHistoryButtons(); }
  function restore(data) { pctx.putImageData(data,0,0); }
  function updateHistoryButtons() {
    host.querySelector('#pixel-undo').disabled = undoStack.length < 2;
    host.querySelector('#pixel-redo').disabled = redoStack.length === 0;
  }
  function point(event) {
    const rect = pixelCanvas.getBoundingClientRect();
    return { x: Math.max(0,Math.min(pixelCanvas.width-1,Math.floor((event.clientX-rect.left)*pixelCanvas.width/rect.width))), y: Math.max(0,Math.min(pixelCanvas.height-1,Math.floor((event.clientY-rect.top)*pixelCanvas.height/rect.height))) };
  }
  function applyColor(x,y,eraser=false) {
    if (eraser) pctx.clearRect(x,y,1,1);
    else { pctx.fillStyle=color; pctx.fillRect(x,y,1,1); }
  }
  function drawShape(tool, a, b) {
    const x1 = Math.min(a.x,b.x), y1 = Math.min(a.y,b.y), x2 = Math.max(a.x,b.x), y2 = Math.max(a.y,b.y);
    pctx.strokeStyle = color; pctx.lineWidth = 1; pctx.lineCap = 'square'; pctx.lineJoin = 'miter';
    if (tool === 'line') {
      pctx.beginPath(); pctx.moveTo(a.x+.5,a.y+.5); pctx.lineTo(b.x+.5,b.y+.5); pctx.stroke();
    } else if (tool === 'rect') pctx.strokeRect(x1+.5,y1+.5,Math.max(0,x2-x1),Math.max(0,y2-y1));
    else if (tool === 'circle') {
      const rx = Math.max(.5,(x2-x1)/2), ry = Math.max(.5,(y2-y1)/2);
      pctx.beginPath(); pctx.ellipse((x1+x2)/2+.5,(y1+y2)/2+.5,rx,ry,0,0,Math.PI*2); pctx.stroke();
    }
  }
  function floodFill(x,y) {
    const data = imageData(); const pixels = data.data; const width = data.width, height = data.height;
    const index = (y*width+x)*4; const target = [pixels[index],pixels[index+1],pixels[index+2],pixels[index+3]];
    const replacement = hexToRgba(color);
    if (target.every((v,i)=>v===replacement[i])) return;
    const stack=[[x,y]], seen=new Uint8Array(width*height);
    while(stack.length){const [cx,cy]=stack.pop();if(cx<0||cy<0||cx>=width||cy>=height)continue;const pi=cy*width+cx;if(seen[pi])continue;seen[pi]=1;const k=pi*4;if(pixels[k]!==target[0]||pixels[k+1]!==target[1]||pixels[k+2]!==target[2]||pixels[k+3]!==target[3])continue;pixels[k]=replacement[0];pixels[k+1]=replacement[1];pixels[k+2]=replacement[2];pixels[k+3]=255;stack.push([cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]);}
    restore(data);
  }
  function hexToRgba(hex) { return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16),255]; }
  function updateSelection() {
    if (!selection) { selectionEl.style.display='none'; return; }
    selectionEl.style.display='block'; selectionEl.style.left=`${selection.x*pixelScale}px`;selectionEl.style.top=`${selection.y*pixelScale}px`;
    selectionEl.style.width=`${(selection.w+1)*pixelScale}px`;selectionEl.style.height=`${(selection.h+1)*pixelScale}px`;
  }
  function setTool(tool) { activeTool=tool;host.querySelectorAll('[data-tool]').forEach(el=>el.classList.toggle('active',el.dataset.tool===tool)); }
  function close() { host.innerHTML=''; onCancel?.(); }

  if (undoStack.length===0) pushUndo();
  setZoom();
  host.querySelectorAll('[data-tool]').forEach(button=>button.addEventListener('click',()=>setTool(button.dataset.tool)));
  colorInput.addEventListener('input',()=>{color=colorInput.value;host.querySelector('#pixel-color-value').textContent=color.toUpperCase();});
  host.querySelector('#pixel-palette').addEventListener('click',event=>{const swatch=event.target.closest('[data-color]');if(!swatch)return;color=swatch.dataset.color;colorInput.value=color;host.querySelector('#pixel-color-value').textContent=color.toUpperCase();});
  pixelCanvas.addEventListener('pointerdown',event=>{
    event.preventDefault();pixelCanvas.setPointerCapture(event.pointerId);const p=point(event);host.querySelector('#pixel-coord').textContent=`X: ${p.x}  Y: ${p.y}`;
    if(activeTool==='picker'){const px=pctx.getImageData(p.x,p.y,1,1).data;if(px[3]){color='#'+[px[0],px[1],px[2]].map(v=>v.toString(16).padStart(2,'0')).join('');colorInput.value=color;host.querySelector('#pixel-color-value').textContent=color.toUpperCase();}return;}
    if(activeTool==='fill'){floodFill(p.x,p.y);pushUndo();return;}
    drawing=true;startPoint=p;lastPoint=p;previewPoint=p;snapshot=imageData();
    if(activeTool==='pencil'||activeTool==='eraser')applyColor(p.x,p.y,activeTool==='eraser');
    if(activeTool==='select'){selection={x:p.x,y:p.y,w:0,h:0};updateSelection();}
  });
  pixelCanvas.addEventListener('pointermove',event=>{
    const p=point(event);host.querySelector('#pixel-coord').textContent=`X: ${p.x}  Y: ${p.y}`;
    if(!drawing)return;
    if(activeTool==='pencil'||activeTool==='eraser'){
      const dx=p.x-lastPoint.x,dy=p.y-lastPoint.y,steps=Math.max(Math.abs(dx),Math.abs(dy),1);
      for(let i=1;i<=steps;i++){const x=Math.round(lastPoint.x+dx*i/steps),y=Math.round(lastPoint.y+dy*i/steps);applyColor(x,y,activeTool==='eraser');}
      lastPoint=p;
    }else if(activeTool==='select'){selection={x:Math.min(startPoint.x,p.x),y:Math.min(startPoint.y,p.y),w:Math.abs(p.x-startPoint.x),h:Math.abs(p.y-startPoint.y)};updateSelection();}
    else {restore(snapshot);drawShape(activeTool,startPoint,p);previewPoint=p;}
  });
  function finishDrawing(event){
    if(!drawing)return;drawing=false;const p=event?point(event):previewPoint;
    if(['line','rect','circle'].includes(activeTool)){restore(snapshot);drawShape(activeTool,startPoint,p);pushUndo();}
    else if(activeTool==='pencil'||activeTool==='eraser')pushUndo();
    else if(activeTool==='select'){selection={x:Math.min(startPoint.x,p.x),y:Math.min(startPoint.y,p.y),w:Math.abs(p.x-startPoint.x),h:Math.abs(p.y-startPoint.y)};updateSelection();}
    snapshot=null;
  }
  pixelCanvas.addEventListener('pointerup',finishDrawing);pixelCanvas.addEventListener('pointercancel',finishDrawing);
  host.querySelector('#pixel-undo').addEventListener('click',()=>{if(undoStack.length<2)return;redoStack.push(undoStack.pop());restore(undoStack.at(-1));updateHistoryButtons();});
  host.querySelector('#pixel-redo').addEventListener('click',()=>{if(!redoStack.length)return;const next=redoStack.pop();undoStack.push(next);restore(next);updateHistoryButtons();});
  host.querySelector('#pixel-clear').addEventListener('click',()=>{pushUndo();pctx.clearRect(0,0,pixelCanvas.width,pixelCanvas.height);selection=null;updateSelection();pushUndo();});
  host.querySelector('#pixel-delete-selection').addEventListener('click',()=>{if(!selection)return;pushUndo();pctx.clearRect(selection.x,selection.y,selection.w+1,selection.h+1);selection=null;updateSelection();pushUndo();});
  host.querySelector('#pixel-grid-toggle').addEventListener('click',event=>{showGrid=!showGrid;grid.style.display=showGrid?'block':'none';event.currentTarget.textContent=`Grade: ${showGrid?'ligada':'desligada'}`;});
  host.querySelector('#pixel-zoom-in').addEventListener('click',()=>{pixelScale=Math.min(32,pixelScale+2);setZoom();});
  host.querySelector('#pixel-zoom-out').addEventListener('click',()=>{pixelScale=Math.max(2,pixelScale-2);setZoom();});
  host.querySelector('#pixel-reset-zoom').addEventListener('click',()=>{pixelScale=size>=64?8:16;setZoom();});
  host.querySelector('#pixel-close').addEventListener('click',close);host.querySelector('#pixel-cancel').addEventListener('click',close);
  host.querySelector('#pixel-backdrop').addEventListener('click',event=>{if(event.target.id==='pixel-backdrop')close();});
  host.querySelector('#pixel-save').addEventListener('click',()=>{
    const imageDataUrl=pixelCanvas.toDataURL('image/png');
    onSave({ id:model?.id||null, name:model?.name||'', width:pixelCanvas.width, height:pixelCanvas.height, imageDataUrl });
    host.innerHTML='';
  });
  updateHistoryButtons();
}
