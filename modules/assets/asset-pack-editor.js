(function () {
  'use strict';

  const {
    PAL,
    PixelBuffer,
    CATEGORIES,
    SPRITE_LIST,
    SPRITE_MAP,
    packSpriteSheet,
    mod
  } = window.RoninAssetPack.__editorInternals;

const state = {
        activeCategory: 'ALL',
        searchQuery: '',
        selectedSpriteName: 'terrain_grass_top',
        inspectorZoom: 4,
        inspectorBg: 'checker',
        showPixelGrid: false,
        showTilePreview: false,
        inspFrame: 0,
        inspPlaying: true,
        lastInspTick: performance.now(),

        // Asset Test Scene state (starts completely empty as required)
        sceneItems: [],
        sceneSelectedId: null,
        sceneSnap: 32,
        sceneZoom: 2,
        sceneBg: 'checker',
        sceneShowGrid: true,
        sceneAnimPlaying: true,
        sceneBrushFlipX: false,
        draggingId: null,
        dragOffsetX: 0,
        dragOffsetY: 0,
        nextInstanceId: 1
      };

      // DOM References
      const el = {
        categoryTabs: document.getElementById('categoryTabs'),
        spriteGrid: document.getElementById('spriteGrid'),
        filteredCountLabel: document.getElementById('filteredCountLabel'),
        searchInput: document.getElementById('searchInput'),
        searchClearBtn: document.getElementById('searchClearBtn'),
        atlasMargin: document.getElementById('atlasMargin'),
        atlasSpacing: document.getElementById('atlasSpacing'),

        inspectorStage: document.getElementById('inspectorStage'),
        inspectorCanvas: document.getElementById('inspectorCanvas'),
        animControlsBar: document.getElementById('animControlsBar'),
        btnAnimPlay: document.getElementById('btnAnimPlay'),
        btnAnimPrev: document.getElementById('btnAnimPrev'),
        btnAnimNext: document.getElementById('btnAnimNext'),
        animFrameReadout: document.getElementById('animFrameReadout'),
        btnTogglePixelGrid: document.getElementById('btnTogglePixelGrid'),
        btnToggleTilePreview: document.getElementById('btnToggleTilePreview'),

        metaName: document.getElementById('metaName'),
        metaCategory: document.getElementById('metaCategory'),
        metaDims: document.getElementById('metaDims'),
        metaAnim: document.getElementById('metaAnim'),
        metaDesc: document.getElementById('metaDesc'),
        metaPalette: document.getElementById('metaPalette'),

        sceneBrushBadge: document.getElementById('sceneBrushBadge'),
        sceneCanvasContainer: document.getElementById('sceneCanvasContainer'),
        sceneCanvas: document.getElementById('sceneCanvas'),
        sceneEmptyHint: document.getElementById('sceneEmptyHint'),
        sceneStatusLeft: document.getElementById('sceneStatusLeft'),
        sceneStatusRight: document.getElementById('sceneStatusRight'),
        btnSceneGridLines: document.getElementById('btnSceneGridLines'),
        btnSceneAnimToggle: document.getElementById('btnSceneAnimToggle'),
        btnSceneClear: document.getElementById('btnSceneClear'),

        apiModal: document.getElementById('apiModal'),
        atlasPreviewCanvas: document.getElementById('atlasPreviewCanvas'),
        atlasStatsReadout: document.getElementById('atlasStatsReadout'),
        atlasJsonOutput: document.getElementById('atlasJsonOutput'),
        apiConsoleInput: document.getElementById('apiConsoleInput'),
        apiConsoleOutput: document.getElementById('apiConsoleOutput'),
        toastBox: document.getElementById('toastBox')
      };

      let toastTimer = null;
      function showToast(msg) {
        el.toastBox.textContent = msg;
        el.toastBox.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.toastBox.classList.remove('show'), 2200);
      }

      // Draw tiny brand crest (16x16 pixel torii emblem)
      function renderBrandCrest() {
        const b = new PixelBuffer(16, 16);
        b.hline(2, 3, 12, PAL.STRAW_HI);
        b.hline(3, 4, 10, PAL.STRAW);
        b.hline(3, 7, 10, PAL.STRAW);
        b.vline(5, 4, 10, PAL.STRAW_HI);
        b.vline(10, 4, 10, PAL.STRAW_HI);
        const c = b.toCanvas();
        const dest = document.getElementById('brandCrestCanvas').getContext('2d');
        dest.imageSmoothingEnabled = false;
        dest.drawImage(c, 0, 0);
      }

      // Category Tabs
      function renderCategoryTabs() {
        el.categoryTabs.innerHTML = '';
        for (const cat of CATEGORIES) {
          const count = cat === 'ALL'
            ? SPRITE_LIST.length
            : SPRITE_LIST.filter((s) => s.category === cat).length;
          const btn = document.createElement('button');
          btn.className = 'cat-tab' + (state.activeCategory === cat ? ' active' : '');
          btn.innerHTML = `<span>${cat}</span><span class="cat-count">${count}</span>`;
          btn.addEventListener('click', () => {
            state.activeCategory = cat;
            renderCategoryTabs();
            renderSpriteGrid();
          });
          el.categoryTabs.appendChild(btn);
        }
      }

      // Filtered Sprite List
      function getFilteredSprites() {
        const q = state.searchQuery.trim().toLowerCase();
        return SPRITE_LIST.filter((sp) => {
          const matchCat = state.activeCategory === 'ALL' || sp.category === state.activeCategory;
          const matchSearch = !q || sp.name.toLowerCase().includes(q) || sp.category.toLowerCase().includes(q);
          return matchCat && matchSearch;
        });
      }

      // Render Sprite Grid
      function renderSpriteGrid() {
        const filtered = getFilteredSprites();
        el.filteredCountLabel.textContent = `${filtered.length} shown`;
        el.spriteGrid.innerHTML = '';

        for (const sp of filtered) {
          const card = document.createElement('div');
          card.className = 'sprite-card' + (state.selectedSpriteName === sp.name ? ' selected' : '');

          const thumbBox = document.createElement('div');
          thumbBox.className = 'sprite-thumb-box checker-sm';

          const thumbCanvas = document.createElement('canvas');
          thumbCanvas.width = sp.width;
          thumbCanvas.height = sp.height;
          const tctx = thumbCanvas.getContext('2d');
          tctx.imageSmoothingEnabled = false;
          tctx.drawImage(sp.frames[0], 0, 0);
          thumbBox.appendChild(thumbCanvas);

          if (sp.animated) {
            const badge = document.createElement('span');
            badge.className = 'badge-frames';
            badge.textContent = `${sp.frameCount}F`;
            thumbBox.appendChild(badge);
          }

          const addBtn = document.createElement('button');
          addBtn.className = 'btn-quick-add';
          addBtn.title = `Insert ${sp.name} into Asset Test Scene`;
          addBtn.textContent = '+';
          addBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            selectSprite(sp.name);
            insertSpriteIntoScene(sp.name);
          });
          thumbBox.appendChild(addBtn);

          const nameDiv = document.createElement('div');
          nameDiv.className = 'sprite-card-name';
          nameDiv.textContent = sp.name;
          nameDiv.title = sp.name;

          const metaDiv = document.createElement('div');
          metaDiv.className = 'sprite-card-meta';
          metaDiv.innerHTML = `<span>${sp.width}×${sp.height}</span><span>${sp.animated ? sp.frameDurationMs + 'ms' : 'STATIC'}</span>`;

          card.appendChild(thumbBox);
          card.appendChild(nameDiv);
          card.appendChild(metaDiv);

          card.addEventListener('click', () => {
            selectSprite(sp.name);
          });

          el.spriteGrid.appendChild(card);
        }
      }

      function selectSprite(name) {
        if (!SPRITE_MAP.has(name)) return;
        state.selectedSpriteName = name;
        state.inspFrame = 0;
        state.lastInspTick = performance.now();
        el.sceneBrushBadge.textContent = `Brush: ${name}`;
        renderSpriteGrid();
        updateInspectorMetadata();
        renderInspectorCanvas();
      }

      // Inspector Metadata & Canvas Rendering
      function updateInspectorMetadata() {
        const sp = SPRITE_MAP.get(state.selectedSpriteName);
        if (!sp) return;

        el.metaName.textContent = sp.name;
        el.metaCategory.textContent = sp.category;
        el.metaDims.textContent = `${sp.width} × ${sp.height} px`;
        el.metaAnim.textContent = sp.animated
          ? `${sp.frameCount} frames @ ${sp.frameDurationMs}ms (${sp.fps} FPS)`
          : 'Single frame (Static)';
        el.metaDesc.textContent = sp.description;

        el.metaPalette.innerHTML = '';
        for (const hex of sp.palette) {
          const sw = document.createElement('span');
          sw.className = 'swatch';
          sw.style.backgroundColor = hex;
          sw.title = `${hex} (Click to copy)`;
          sw.addEventListener('click', () => copyTextToClipboard(hex, `Copied ${hex}`));
          el.metaPalette.appendChild(sw);
        }

        if (sp.animated) {
          el.animControlsBar.style.display = 'flex';
          el.btnAnimPlay.textContent = state.inspPlaying ? 'Pause' : 'Play';
          el.btnAnimPlay.classList.toggle('active', state.inspPlaying);
        } else {
          el.animControlsBar.style.display = 'none';
        }
      }

      function renderInspectorCanvas() {
        const sp = SPRITE_MAP.get(state.selectedSpriteName);
        if (!sp) return;

        const frameIdx = mod(state.inspFrame, sp.frameCount);
        if (sp.animated) {
          el.animFrameReadout.textContent = `Frame ${frameIdx + 1}/${sp.frameCount} • ${sp.frameDurationMs}ms`;
        }

        const reps = state.showTilePreview ? 3 : 1;
        const z = state.inspectorZoom;
        const cw = sp.width * reps * z;
        const ch = sp.height * reps * z;

        const c = el.inspectorCanvas;
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;

        const src = sp.frames[frameIdx];
        for (let ry = 0; ry < reps; ry++) {
          for (let rx = 0; rx < reps; rx++) {
            ctx.drawImage(src, rx * sp.width * z, ry * sp.height * z, sp.width * z, sp.height * z);
          }
        }

        // Optional 1px pixel grid overlay when zoomed >= 4x
        if (state.showPixelGrid && z >= 4) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = 0; x <= cw; x += z) {
            ctx.moveTo(x + 0.5, 0);
            ctx.lineTo(x + 0.5, ch);
          }
          for (let y = 0; y <= ch; y += z) {
            ctx.moveTo(0, y + 0.5);
            ctx.lineTo(cw, y + 0.5);
          }
          ctx.stroke();
        }

        // Tile boundary guides in 3x3 mode
        if (state.showTilePreview) {
          ctx.strokeStyle = 'rgba(199, 170, 123, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(sp.width * z + 0.5, sp.height * z + 0.5, sp.width * z, sp.height * z);
        }
      }

      /* =========================================================================
         7. ASSET TEST SCENE SANDBOX
         ========================================================================= */
      function resizeSceneCanvas() {
        const rect = el.sceneCanvasContainer.getBoundingClientRect();
        el.sceneCanvas.width = Math.max(300, Math.floor(rect.width));
        el.sceneCanvas.height = Math.max(200, Math.floor(rect.height));
        renderSceneCanvas();
      }

      function snapCoord(val) {
        if (!state.sceneSnap || state.sceneSnap <= 0) return Math.round(val);
        return Math.round(val / state.sceneSnap) * state.sceneSnap;
      }

      function insertSpriteIntoScene(name, worldX = null, worldY = null) {
        const sp = SPRITE_MAP.get(name);
        if (!sp) return;

        if (worldX === null || worldY === null) {
          const vw = el.sceneCanvas.width / state.sceneZoom;
          const vh = el.sceneCanvas.height / state.sceneZoom;
          const offset = (state.sceneItems.length % 6) * 16;
          worldX = snapCoord((vw - sp.width) / 2 + offset);
          worldY = snapCoord((vh - sp.height) / 2 + offset);
        } else {
          worldX = snapCoord(worldX);
          worldY = snapCoord(worldY);
        }

        const inst = {
          id: state.nextInstanceId++,
          name: sp.name,
          x: worldX,
          y: worldY,
          flipX: state.sceneBrushFlipX
        };
        state.sceneItems.push(inst);
        state.sceneSelectedId = inst.id;
        updateSceneHud();
        renderSceneCanvas();
      }

      function updateSceneHud() {
        el.sceneEmptyHint.style.display = state.sceneItems.length === 0 ? 'flex' : 'none';
        const sel = state.sceneItems.find((i) => i.id === state.sceneSelectedId);
        el.sceneStatusLeft.textContent = sel
          ? `Instances: ${state.sceneItems.length} • Selected: ${sel.name} @ (${sel.x}, ${sel.y})px${sel.flipX ? ' [FlipX]' : ''}`
          : `Instances: ${state.sceneItems.length} • Selected: None`;
      }

      function renderSceneCanvas(now = performance.now()) {
        const canvas = el.sceneCanvas;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const z = state.sceneZoom;

        ctx.clearRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = false;

        // Optional 32px native tile grid overlay
        if (state.sceneShowGrid) {
          const step = 32 * z;
          ctx.strokeStyle = state.sceneBg === 'checker'
            ? 'rgba(199, 170, 123, 0.14)'
            : 'rgba(199, 170, 123, 0.18)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = 0; x <= w; x += step) {
            ctx.moveTo(x + 0.5, 0);
            ctx.lineTo(x + 0.5, h);
          }
          for (let y = 0; y <= h; y += step) {
            ctx.moveTo(0, y + 0.5);
            ctx.lineTo(w, y + 0.5);
          }
          ctx.stroke();
        }

        // Draw placed instances in layer order
        for (const inst of state.sceneItems) {
          const sp = SPRITE_MAP.get(inst.name);
          if (!sp) continue;
          const frameIdx = (sp.animated && state.sceneAnimPlaying)
            ? Math.floor(now / sp.frameDurationMs) % sp.frameCount
            : 0;

          window.RoninAssetPack.drawAsset(ctx, inst.name, inst.x * z, inst.y * z, z, {
            frame: frameIdx,
            flipX: inst.flipX
          });

          if (inst.id === state.sceneSelectedId) {
            ctx.strokeStyle = '#e6cfa5';
            ctx.lineWidth = 1;
            ctx.strokeRect(inst.x * z + 0.5, inst.y * z + 0.5, sp.width * z - 1, sp.height * z - 1);
          }
        }
      }

      function hitTestScene(wx, wy) {
        for (let i = state.sceneItems.length - 1; i >= 0; i--) {
          const inst = state.sceneItems[i];
          const sp = SPRITE_MAP.get(inst.name);
          if (!sp) continue;
          if (wx >= inst.x && wx < inst.x + sp.width && wy >= inst.y && wy < inst.y + sp.height) {
            return inst;
          }
        }
        return null;
      }

      /* =========================================================================
         8. FILE DOWNLOAD & CLIPBOARD UTILITIES (OFFLINE-SAFE)
         ========================================================================= */
      function triggerDownload(href, filename) {
        const a = document.createElement('a');
        a.href = href;
        a.download = filename;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }

      function exportSingleSpritePng() {
        const sp = SPRITE_MAP.get(state.selectedSpriteName);
        if (!sp) return;
        const frameIdx = mod(state.inspFrame, sp.frameCount);
        const canvas = sp.frames[frameIdx];
        const suffix = sp.animated ? `_f${frameIdx}` : '';
        triggerDownload(canvas.toDataURL('image/png'), `${sp.name}${suffix}.png`);
        showToast(`Exported ${sp.name}${suffix}.png (${sp.width}×${sp.height})`);
      }

      function exportSpritesheetPng() {
        const margin = parseInt(el.atlasMargin.value, 10) || 0;
        const spacing = parseInt(el.atlasSpacing.value, 10) || 0;
        const { canvas, atlas } = packSpriteSheet({ margin, spacing });
        triggerDownload(canvas.toDataURL('image/png'), 'ronin-spritesheet.png');
        showToast(`Exported ronin-spritesheet.png (${atlas.meta.size.w}×${atlas.meta.size.h})`);
      }

      function exportAtlasJson() {
        const margin = parseInt(el.atlasMargin.value, 10) || 0;
        const spacing = parseInt(el.atlasSpacing.value, 10) || 0;
        const { atlas } = packSpriteSheet({ margin, spacing });
        const jsonStr = JSON.stringify(atlas, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        triggerDownload(url, 'ronin-atlas.json');
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        showToast('Exported ronin-atlas.json');
      }

      function copyTextToClipboard(text, successMsg = 'Copied to clipboard') {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          showToast(successMsg);
        } catch (err) {
          showToast('Copy failed');
        }
        document.body.removeChild(ta);
      }

      function refreshAtlasModal() {
        const margin = parseInt(el.atlasMargin.value, 10) || 0;
        const spacing = parseInt(el.atlasSpacing.value, 10) || 0;
        const { canvas, atlas } = packSpriteSheet({ margin, spacing });

        el.atlasStatsReadout.textContent =
          `Packed Size: ${atlas.meta.size.w} × ${atlas.meta.size.h} px • ${atlas.meta.spriteCount} Sprites (${atlas.meta.totalFrames} Frames) • Margin: ${margin}px • Spacing: ${spacing}px`;

        const prev = el.atlasPreviewCanvas;
        prev.width = canvas.width;
        prev.height = canvas.height;
        prev.style.width = `${canvas.width * 2}px`;
        prev.style.height = `${canvas.height * 2}px`;
        const pctx = prev.getContext('2d');
        pctx.imageSmoothingEnabled = false;
        pctx.drawImage(canvas, 0, 0);

        el.atlasJsonOutput.textContent = JSON.stringify(atlas, null, 2);
      }

      /* =========================================================================
         9. EVENT LISTENERS & ANIMATION LOOP
         ========================================================================= */
      function bindEvents() {
        // Search
        el.searchInput.addEventListener('input', () => {
          state.searchQuery = el.searchInput.value;
          el.searchClearBtn.style.display = state.searchQuery ? 'block' : 'none';
          renderSpriteGrid();
        });
        el.searchClearBtn.addEventListener('click', () => {
          state.searchQuery = '';
          el.searchInput.value = '';
          el.searchClearBtn.style.display = 'none';
          renderSpriteGrid();
        });

        // Header Exports
        document.getElementById('btnExportSingle').addEventListener('click', exportSingleSpritePng);
        document.getElementById('btnExportSheet').addEventListener('click', exportSpritesheetPng);
        document.getElementById('btnExportJson').addEventListener('click', exportAtlasJson);
        document.getElementById('btnInsertFromInspector').addEventListener('click', () => {
          insertSpriteIntoScene(state.selectedSpriteName);
        });

        // Inspector Zoom
        document.querySelectorAll('#zoomBtnGroup .btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            document.querySelectorAll('#zoomBtnGroup .btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            state.inspectorZoom = parseInt(btn.dataset.zoom, 10);
            renderInspectorCanvas();
          });
        });

        // Inspector Background
        document.querySelectorAll('#inspBgGroup .btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            document.querySelectorAll('#inspBgGroup .btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            const bg = btn.dataset.bg;
            state.inspectorBg = bg;
            if (bg === 'checker') {
              el.inspectorStage.classList.add('checker-lg');
              el.inspectorStage.style.backgroundColor = '';
            } else {
              el.inspectorStage.classList.remove('checker-lg');
              el.inspectorStage.style.backgroundColor = bg;
            }
          });
        });

        // Pixel Grid & 3x3 Seamless Toggle
        el.btnTogglePixelGrid.addEventListener('click', () => {
          state.showPixelGrid = !state.showPixelGrid;
          el.btnTogglePixelGrid.textContent = `Pixel Grid: ${state.showPixelGrid ? 'ON' : 'OFF'}`;
          el.btnTogglePixelGrid.classList.toggle('active', state.showPixelGrid);
          renderInspectorCanvas();
        });

        el.btnToggleTilePreview.addEventListener('click', () => {
          state.showTilePreview = !state.showTilePreview;
          el.btnToggleTilePreview.textContent = `3×3 Tile Seamless: ${state.showTilePreview ? 'ON' : 'OFF'}`;
          el.btnToggleTilePreview.classList.toggle('active', state.showTilePreview);
          renderInspectorCanvas();
        });

        // Inspector Animation Controls
        el.btnAnimPlay.addEventListener('click', () => {
          state.inspPlaying = !state.inspPlaying;
          state.lastInspTick = performance.now();
          el.btnAnimPlay.textContent = state.inspPlaying ? 'Pause' : 'Play';
          el.btnAnimPlay.classList.toggle('active', state.inspPlaying);
        });

        el.btnAnimPrev.addEventListener('click', () => {
          const sp = SPRITE_MAP.get(state.selectedSpriteName);
          if (!sp) return;
          state.inspPlaying = false;
          el.btnAnimPlay.textContent = 'Play';
          el.btnAnimPlay.classList.remove('active');
          state.inspFrame = mod(state.inspFrame - 1, sp.frameCount);
          renderInspectorCanvas();
        });

        el.btnAnimNext.addEventListener('click', () => {
          const sp = SPRITE_MAP.get(state.selectedSpriteName);
          if (!sp) return;
          state.inspPlaying = false;
          el.btnAnimPlay.textContent = 'Play';
          el.btnAnimPlay.classList.remove('active');
          state.inspFrame = mod(state.inspFrame + 1, sp.frameCount);
          renderInspectorCanvas();
        });

        // Asset Test Scene Controls
        document.querySelectorAll('#sceneSnapGroup .btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            document.querySelectorAll('#sceneSnapGroup .btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            state.sceneSnap = parseInt(btn.dataset.snap, 10);
          });
        });

        document.querySelectorAll('#sceneZoomGroup .btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            document.querySelectorAll('#sceneZoomGroup .btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            state.sceneZoom = parseInt(btn.dataset.szoom, 10);
            renderSceneCanvas();
          });
        });

        document.querySelectorAll('#sceneBgGroup .btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            document.querySelectorAll('#sceneBgGroup .btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            const bg = btn.dataset.sbg;
            state.sceneBg = bg;
            if (bg === 'checker') {
              el.sceneCanvasContainer.classList.add('checker-lg');
              el.sceneCanvasContainer.style.backgroundColor = '';
            } else {
              el.sceneCanvasContainer.classList.remove('checker-lg');
              el.sceneCanvasContainer.style.backgroundColor = bg;
            }
            renderSceneCanvas();
          });
        });

        el.btnSceneGridLines.addEventListener('click', () => {
          state.sceneShowGrid = !state.sceneShowGrid;
          el.btnSceneGridLines.textContent = `32px Grid: ${state.sceneShowGrid ? 'ON' : 'OFF'}`;
          el.btnSceneGridLines.classList.toggle('active', state.sceneShowGrid);
          renderSceneCanvas();
        });

        el.btnSceneAnimToggle.addEventListener('click', () => {
          state.sceneAnimPlaying = !state.sceneAnimPlaying;
          el.btnSceneAnimToggle.textContent = `FX Anim: ${state.sceneAnimPlaying ? 'ON' : 'OFF'}`;
          el.btnSceneAnimToggle.classList.toggle('active', state.sceneAnimPlaying);
          renderSceneCanvas();
        });

        document.getElementById('btnSceneFlip').addEventListener('click', () => {
          const sel = state.sceneItems.find((i) => i.id === state.sceneSelectedId);
          if (sel) {
            sel.flipX = !sel.flipX;
            updateSceneHud();
            renderSceneCanvas();
          } else {
            state.sceneBrushFlipX = !state.sceneBrushFlipX;
            showToast(`Brush Flip X: ${state.sceneBrushFlipX ? 'ON' : 'OFF'}`);
          }
        });

        document.getElementById('btnSceneForward').addEventListener('click', () => {
          const idx = state.sceneItems.findIndex((i) => i.id === state.sceneSelectedId);
          if (idx >= 0 && idx < state.sceneItems.length - 1) {
            const [item] = state.sceneItems.splice(idx, 1);
            state.sceneItems.splice(idx + 1, 0, item);
            renderSceneCanvas();
          }
        });

        document.getElementById('btnSceneBackward').addEventListener('click', () => {
          const idx = state.sceneItems.findIndex((i) => i.id === state.sceneSelectedId);
          if (idx > 0) {
            const [item] = state.sceneItems.splice(idx, 1);
            state.sceneItems.splice(idx - 1, 0, item);
            renderSceneCanvas();
          }
        });

        function deleteSelectedSceneItem() {
          if (state.sceneSelectedId === null) return;
          state.sceneItems = state.sceneItems.filter((i) => i.id !== state.sceneSelectedId);
          state.sceneSelectedId = null;
          updateSceneHud();
          renderSceneCanvas();
        }

        document.getElementById('btnSceneDelete').addEventListener('click', deleteSelectedSceneItem);

        // Two-click safe clear (no confirm() dialog)
        let clearConfirmArmed = false;
        let clearArmTimer = null;
        el.btnSceneClear.addEventListener('click', () => {
          if (state.sceneItems.length === 0) return;
          if (!clearConfirmArmed) {
            clearConfirmArmed = true;
            el.btnSceneClear.textContent = 'Click Again to Clear';
            clearTimeout(clearArmTimer);
            clearArmTimer = setTimeout(() => {
              clearConfirmArmed = false;
              el.btnSceneClear.textContent = 'Clear Scene';
            }, 2500);
          } else {
            clearConfirmArmed = false;
            el.btnSceneClear.textContent = 'Clear Scene';
            state.sceneItems = [];
            state.sceneSelectedId = null;
            updateSceneHud();
            renderSceneCanvas();
            showToast('Cleared Asset Test Scene');
          }
        });

        // Scene Pointer Interactions (Mouse + Touch)
        function getSceneWorldCoords(clientX, clientY) {
          const rect = el.sceneCanvas.getBoundingClientRect();
          const wx = (clientX - rect.left) / state.sceneZoom;
          const wy = (clientY - rect.top) / state.sceneZoom;
          return { wx, wy };
        }

        el.sceneCanvas.addEventListener('pointerdown', (e) => {
          const { wx, wy } = getSceneWorldCoords(e.clientX, e.clientY);
          const hit = hitTestScene(wx, wy);
          if (hit) {
            state.sceneSelectedId = hit.id;
            state.draggingId = hit.id;
            state.dragOffsetX = wx - hit.x;
            state.dragOffsetY = wy - hit.y;
            el.sceneCanvas.setPointerCapture(e.pointerId);
            updateSceneHud();
            renderSceneCanvas();
          } else {
            const sp = SPRITE_MAP.get(state.selectedSpriteName);
            if (!sp) return;
            const placeX = state.sceneSnap > 0 ? Math.floor(wx / state.sceneSnap) * state.sceneSnap : Math.round(wx - sp.width / 2);
            const placeY = state.sceneSnap > 0 ? Math.floor(wy / state.sceneSnap) * state.sceneSnap : Math.round(wy - sp.height / 2);
            insertSpriteIntoScene(sp.name, placeX, placeY);
          }
        });

        el.sceneCanvas.addEventListener('pointermove', (e) => {
          const { wx, wy } = getSceneWorldCoords(e.clientX, e.clientY);
          el.sceneStatusRight.textContent = `Cursor: (${Math.round(wx)}, ${Math.round(wy)}) px`;

          if (state.draggingId !== null) {
            const inst = state.sceneItems.find((i) => i.id === state.draggingId);
            if (inst) {
              inst.x = snapCoord(wx - state.dragOffsetX);
              inst.y = snapCoord(wy - state.dragOffsetY);
              updateSceneHud();
              renderSceneCanvas();
            }
          }
        });

        el.sceneCanvas.addEventListener('pointerup', (e) => {
          if (state.draggingId !== null) {
            state.draggingId = null;
            try { el.sceneCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
          }
        });

        // Keyboard Delete for selected scene object
        window.addEventListener('keydown', (e) => {
          if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
          if (e.key === 'Delete' || e.key === 'Backspace') {
            deleteSelectedSceneItem();
          }
        });

        window.addEventListener('resize', resizeSceneCanvas);

        // API & Atlas Modal
        document.getElementById('btnOpenApiModal').addEventListener('click', () => {
          refreshAtlasModal();
          el.apiModal.classList.add('open');
        });
        document.getElementById('btnCloseApiModal').addEventListener('click', () => {
          el.apiModal.classList.remove('open');
        });
        el.apiModal.addEventListener('click', (e) => {
          if (e.target === el.apiModal) el.apiModal.classList.remove('open');
        });

        document.querySelectorAll('.modal-tab').forEach((tab) => {
          tab.addEventListener('click', () => {
            document.querySelectorAll('.modal-tab').forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            document.querySelectorAll('.modal-pane').forEach((p) => (p.style.display = 'none'));
            document.getElementById(tab.dataset.mtab).style.display = 'flex';
          });
        });

        document.getElementById('btnModalExportSheet').addEventListener('click', exportSpritesheetPng);
        document.getElementById('btnModalExportJson').addEventListener('click', exportAtlasJson);
        document.getElementById('btnCopyJson').addEventListener('click', () => {
          copyTextToClipboard(el.atlasJsonOutput.textContent, 'Copied Atlas JSON');
        });

        document.getElementById('btnRunApiCmd').addEventListener('click', () => {
          const expr = el.apiConsoleInput.value.trim();
          try {
            const fn = new Function('return (' + expr + ')');
            const res = fn();
            el.apiConsoleOutput.textContent = JSON.stringify(res, (k, v) => {
              if (v instanceof HTMLCanvasElement) return `[HTMLCanvasElement ${v.width}x${v.height}]`;
              return v;
            }, 2);
          } catch (err) {
            el.apiConsoleOutput.textContent = `Error: ${err.message}`;
          }
        });
      }

      // Main RAF animation ticker for Inspector & Scene FX sprites
      function animationLoop(now) {
        const sp = SPRITE_MAP.get(state.selectedSpriteName);
        if (sp && sp.animated && state.inspPlaying) {
          if (now - state.lastInspTick >= sp.frameDurationMs) {
            state.inspFrame = (state.inspFrame + 1) % sp.frameCount;
            state.lastInspTick = now;
            renderInspectorCanvas();
          }
        }

        if (state.sceneAnimPlaying && state.sceneItems.some((i) => SPRITE_MAP.get(i.name)?.animated)) {
          renderSceneCanvas(now);
        }

        requestAnimationFrame(animationLoop);
      }

      // Boot Application
      window.addEventListener('DOMContentLoaded', () => {
        const totalFrames = SPRITE_LIST.reduce((acc, s) => acc + s.frameCount, 0);
        document.getElementById('totalCountBadge').textContent = `${SPRITE_LIST.length} SPRITES • ${totalFrames} FRAMES`;

        renderBrandCrest();
        renderCategoryTabs();
        renderSpriteGrid();
        selectSprite('terrain_grass_top');
        bindEvents();
        resizeSceneCanvas();
        updateSceneHud();
        requestAnimationFrame(animationLoop);
      });
    })();