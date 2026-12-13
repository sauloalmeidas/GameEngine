export function createViewportController({ canvas, stage, getProject, getSelection, setSelection, onChange, onCursor, onZoom, onContextMenu }) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0, zoom: .7 };
  let gridVisible = true;
  let tool = 'select';
  let drag = null;
  let spaceDown = false;
  let fitMode = true;
  const imageCache = new Map();
  let cssWidth = 0, cssHeight = 0, dpr = 1;

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function mapBounds() {
    const project = getProject();
    return project ? { width: project.settings.mapWidth, height: project.settings.mapHeight } : { width: 0, height: 0 };
  }
  function clampCamera() {
    const bounds = mapBounds();
    const visibleWidth = cssWidth / camera.zoom;
    const visibleHeight = cssHeight / camera.zoom;
    const minX = Math.min(0, bounds.width - visibleWidth);
    const minY = Math.min(0, bounds.height - visibleHeight);
    const maxX = Math.max(0, bounds.width - visibleWidth);
    const maxY = Math.max(0, bounds.height - visibleHeight);
    camera.x = clamp(camera.x, minX, maxX);
    camera.y = clamp(camera.y, minY, maxY);
  }
  function resize() {
    const rect = stage.getBoundingClientRect();
    cssWidth = Math.max(1, rect.width);
    cssHeight = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    if (fitMode) fitMap(); else { clampCamera(); draw(); }
  }
  function worldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: camera.x + (event.clientX - rect.left) / camera.zoom,
      y: camera.y + (event.clientY - rect.top) / camera.zoom
    };
  }
  function getImage(model) {
    if (!model?.imageDataUrl) return null;
    let image = imageCache.get(model.id);
    if (!image || image.dataset.source !== model.imageDataUrl) {
      image = new Image();
      image.dataset.source = model.imageDataUrl;
      imageCache.set(model.id, image);
      image.onload = draw;
      image.src = model.imageDataUrl;
    }
    return image.complete && image.naturalWidth ? image : null;
  }
  function draw() {
    if (!cssWidth || !cssHeight) return;
    const project = getProject();
    if (!project) return;
    const width = project.settings.mapWidth;
    const height = project.settings.mapHeight;
    const gridSize = project.settings.gridSize || 32;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    onZoom?.(camera.zoom);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    ctx.fillStyle = '#111923';
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    ctx.save();
    ctx.translate(-camera.x * camera.zoom, -camera.y * camera.zoom);
    ctx.scale(camera.zoom, camera.zoom);
    const background = project.settings.background || { type: 'color', color: '#182332', fit: 'cover' };
    const backgroundColor = /^#[0-9a-f]{6}$/i.test(background.color || '') ? background.color : '#182332';
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);

    // Um Model pode ser usado como fundo sem deformação: cover preserva a
    // proporção e corta apenas o excedente; contain mostra a imagem inteira;
    // tile repete a arte em sua escala original.
    if (background.type === 'model' && background.modelId) {
      const backgroundModel = project.models.find(item => item.id === background.modelId);
      const backgroundImage = getImage(backgroundModel);
      if (backgroundImage) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        if (background.fit === 'tile') {
          const pattern = ctx.createPattern(backgroundImage, 'repeat');
          if (pattern) {
            ctx.fillStyle = pattern;
            ctx.fillRect(0, 0, width, height);
          }
        } else {
          const scaleX = width / backgroundImage.naturalWidth;
          const scaleY = height / backgroundImage.naturalHeight;
          const scale = background.fit === 'contain' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
          const drawWidth = backgroundImage.naturalWidth * scale;
          const drawHeight = backgroundImage.naturalHeight * scale;
          const drawX = (width - drawWidth) / 2;
          const drawY = (height - drawHeight) / 2;
          ctx.drawImage(backgroundImage, drawX, drawY, drawWidth, drawHeight);
        }
        ctx.restore();
      }
    }

    if (gridVisible) {
      ctx.strokeStyle = '#2b3a4e';
      ctx.lineWidth = 1 / camera.zoom;
      ctx.beginPath();
      const startX = Math.max(0, Math.floor(camera.x / gridSize) * gridSize);
      const endX = Math.min(width, camera.x + cssWidth / camera.zoom + gridSize);
      const startY = Math.max(0, Math.floor(camera.y / gridSize) * gridSize);
      const endY = Math.min(height, camera.y + cssHeight / camera.zoom + gridSize);
      for (let x = startX; x <= endX; x += gridSize) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
      for (let y = startY; y <= endY; y += gridSize) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
      ctx.stroke();
    }

    // Limites do mapa: permanecem visíveis em qualquer nível de zoom.
    ctx.strokeStyle = '#8ca6df';
    ctx.lineWidth = 2 / camera.zoom;
    ctx.setLineDash([10 / camera.zoom, 6 / camera.zoom]);
    ctx.strokeRect(0, 0, width, height);
    ctx.setLineDash([]);
    ctx.fillStyle = '#8196b6';
    ctx.font = `${11 / camera.zoom}px monospace`;
    ctx.fillText(`WORLD  ${width} × ${height}`, 8, 16);

    const selectedId = getSelection();
    for (const instance of project.scene.instances) {
      const model = project.models.find(item => item.id === instance.modelId);
      if (!model || model.visible === false) continue;
      const image = getImage(model);
      ctx.save();
      ctx.translate(instance.x + instance.width / 2, instance.y + instance.height / 2);
      ctx.rotate((instance.rotation || 0) * Math.PI / 180);
      if (image) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, -instance.width / 2, -instance.height / 2, instance.width, instance.height);
      } else {
        ctx.fillStyle = '#7787a0';
        ctx.fillRect(-instance.width / 2, -instance.height / 2, instance.width, instance.height);
      }
      ctx.restore();

      if (instance.id === selectedId) {
        ctx.save();
        ctx.translate(instance.x + instance.width / 2, instance.y + instance.height / 2);
        ctx.rotate((instance.rotation || 0) * Math.PI / 180);
        ctx.strokeStyle = '#a7bcff';
        ctx.lineWidth = 2 / camera.zoom;
        ctx.setLineDash([5 / camera.zoom, 3 / camera.zoom]);
        ctx.strokeRect(-instance.width / 2, -instance.height / 2, instance.width, instance.height);
        ctx.setLineDash([]);
        const handle = 8 / camera.zoom;
        ctx.fillStyle = '#d9e2ff';
        ctx.fillRect(instance.width / 2 - handle / 2, instance.height / 2 - handle / 2, handle, handle);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function hitTest(point) {
    const project = getProject();
    if (!project) return null;
    for (let i = project.scene.instances.length - 1; i >= 0; i--) {
      const instance = project.scene.instances[i];
      const model = project.models.find(item => item.id === instance.modelId);
      if (!model || model.visible === false) continue;
      // Converte o ponto para o espaço local para respeitar objetos rotacionados.
      const cx = instance.x + instance.width / 2;
      const cy = instance.y + instance.height / 2;
      const angle = -(instance.rotation || 0) * Math.PI / 180;
      const dx = point.x - cx;
      const dy = point.y - cy;
      const localX = dx * Math.cos(angle) - dy * Math.sin(angle);
      const localY = dx * Math.sin(angle) + dy * Math.cos(angle);
      if (Math.abs(localX) <= instance.width / 2 && Math.abs(localY) <= instance.height / 2) return instance;
    }
    return null;
  }
  function isResizeHandle(instance, point) {
    const cx = instance.x + instance.width / 2;
    const cy = instance.y + instance.height / 2;
    const angle = -(instance.rotation || 0) * Math.PI / 180;
    const dx = point.x - cx;
    const dy = point.y - cy;
    const localX = dx * Math.cos(angle) - dy * Math.sin(angle);
    const localY = dx * Math.sin(angle) + dy * Math.cos(angle);
    const threshold = 12 / camera.zoom;
    return Math.abs(localX - instance.width / 2) < threshold && Math.abs(localY - instance.height / 2) < threshold;
  }

  canvas.addEventListener('pointerdown', event => {
    // O canvas recebe foco ao interagir com o mapa, evitando que um campo
    // anterior do Inspector continue capturando Ctrl+C / Ctrl+V / Ctrl+D.
    canvas.focus({ preventScroll: true });
    if (event.button === 1 || tool === 'pan' || spaceDown) {
      drag = { kind: 'pan', startX: event.clientX, startY: event.clientY, cameraX: camera.x, cameraY: camera.y };
      stage.classList.add('pan-mode');
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (event.button !== 0) return;
    const point = worldPoint(event);
    onCursor?.(point);
    const found = hitTest(point);
    if (found) {
      setSelection(found.id);
      const kind = isResizeHandle(found, point) ? 'resize' : 'move';
      drag = {
        kind, id: found.id, startX: point.x, startY: point.y,
        originalX: found.x, originalY: found.y,
        originalW: found.width, originalH: found.height
      };
      canvas.setPointerCapture(event.pointerId);
    } else {
      setSelection(null);
      drag = null;
    }
    draw();
  });
  canvas.addEventListener('pointermove', event => {
    const point = worldPoint(event);
    onCursor?.(point);
    if (!drag) return;
    if (drag.kind === 'pan') {
      camera.x = drag.cameraX - (event.clientX - drag.startX) / camera.zoom;
      camera.y = drag.cameraY - (event.clientY - drag.startY) / camera.zoom;
      clampCamera();
      fitMode = false;
    } else {
      const project = getProject();
      const instance = project?.scene.instances.find(item => item.id === drag.id);
      if (!instance) return;
      const dx = point.x - drag.startX;
      const dy = point.y - drag.startY;
      if (drag.kind === 'move') {
        instance.x = clamp(Math.round(drag.originalX + dx), 0, Math.max(0, project.settings.mapWidth - instance.width));
        instance.y = clamp(Math.round(drag.originalY + dy), 0, Math.max(0, project.settings.mapHeight - instance.height));
      } else {
        instance.width = clamp(Math.round(drag.originalW + dx), 1, Math.max(1, project.settings.mapWidth - instance.x));
        instance.height = clamp(Math.round(drag.originalH + dy), 1, Math.max(1, project.settings.mapHeight - instance.y));
      }
    }
    draw();
  });
  function finishDrag() {
    if (!drag) return;
    const changed = drag.kind !== 'pan';
    drag = null;
    stage.classList.remove('pan-mode');
    if (changed) onChange?.();
    draw();
  }
  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);

  canvas.addEventListener('contextmenu', event => {
    event.preventDefault();
    const found = hitTest(worldPoint(event));
    setSelection(found?.id || null);
    draw();
    onContextMenu?.(event, found?.id || null);
  });

  function zoomAt(nextZoom, screenX = null, screenY = null) {
    const rect = canvas.getBoundingClientRect();
    const localX = screenX === null ? cssWidth / 2 : screenX - rect.left;
    const localY = screenY === null ? cssHeight / 2 : screenY - rect.top;
    const anchorX = camera.x + localX / camera.zoom;
    const anchorY = camera.y + localY / camera.zoom;
    camera.zoom = clamp(nextZoom, .005, 2.5);
    camera.x = anchorX - localX / camera.zoom;
    camera.y = anchorY - localY / camera.zoom;
    fitMode = false;
    clampCamera();
    draw();
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomAt(camera.zoom * factor, event.clientX, event.clientY);
  }, { passive: false });

  window.addEventListener('keydown', event => {
    if (event.code === 'Space' && !isTyping()) {
      spaceDown = true;
      stage.classList.add('pan-mode');
    }
  });
  window.addEventListener('keyup', event => {
    if (event.code === 'Space') {
      spaceDown = false;
      if (!drag) stage.classList.remove('pan-mode');
    }
  });
  function isTyping() {
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  }
  window.addEventListener('resize', resize);
  resize();

  function fitMap() {
    const project = getProject();
    if (!project || !cssWidth || !cssHeight) return;
    const width = Math.max(1, project.settings.mapWidth);
    const height = Math.max(1, project.settings.mapHeight);
    const padding = 48;
    // Enquadra o mapa inteiro, inclusive em mundos muito maiores que a viewport.
    camera.zoom = clamp(Math.min((cssWidth - padding) / width, (cssHeight - padding) / height, 1), .005, 1);
    camera.x = (width - cssWidth / camera.zoom) / 2;
    camera.y = (height - cssHeight / camera.zoom) / 2;
    fitMode = true;
    draw();
  }

  return {
    draw,
    resize,
    focus() { canvas.focus({ preventScroll: true }); },
    setTool(value) { tool = value; stage.classList.toggle('pan-mode', value === 'pan'); },
    setGrid(value) { gridVisible = value; draw(); },
    toggleGrid() { gridVisible = !gridVisible; draw(); return gridVisible; },
    setZoom(value) { zoomAt(value); },
    getZoom() { return camera.zoom; },
    fitMap,
    centerOn(x, y) {
      camera.x = x - cssWidth / (2 * camera.zoom);
      camera.y = y - cssHeight / (2 * camera.zoom);
      fitMode = false;
      clampCamera();
      draw();
    }
  };
}
