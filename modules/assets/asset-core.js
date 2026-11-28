(function (window) {
      'use strict';

      /* =========================================================================
         1. STRICT FEUDAL JAPAN PALETTE & DETERMINISTIC PIXEL-ART ENGINE
         ========================================================================= */
      const PAL = {
        INK:        '#0c101c', // Deepest blue-black outline / crevice
        NAVY_DARK:  '#18243d', // Deep slate shadow
        NAVY:       '#273b61', // Dark navy slate
        SLATE:      '#4c5569', // Charcoal stone grey
        STONE_MID:  '#636e85', // Mid weathered granite
        STONE_HI:   '#7b879e', // Weathered stone highlight
        STONE_TOP:  '#9ea9bf', // Crisp top-left stone highlight

        STRAW_SH:   '#8a6f45', // Aged straw / paper shadow
        STRAW:      '#c7aa7b', // Aged straw / thatch / dry bamboo / shoji
        STRAW_HI:   '#e6cfa5', // Sunlit straw / paper / lantern glow

        CRIMSON_SH: '#570f17', // Deep lacquered shadow
        CRIMSON:    '#941e2a', // Dark lacquered crimson
        CRIMSON_HI: '#c73241', // Lit vermilion lacquer highlight

        WOOD_DEEP:  '#331e0f', // Deep bark / crevice
        WOOD_SH:    '#4d2f18', // Dark cedar shadow
        WOOD_MID:   '#664222', // Mid cedar wood
        BRONZE:     '#9e6e3c', // Bronze / warm cedar
        WOOD_HI:    '#c99459', // Top-left sunlit wood / bronze gleam

        SOIL_DEEP:  '#1c120e', // Deep earth shadow
        SOIL:       '#291c16', // Rich dark soil
        LOAM:       '#4a3325', // Mid loam earth
        CLAY:       '#6e4e3a', // Lit clay / dry earth

        PINE_DEEP:  '#12241b', // Deepest foliage shadow
        PINE:       '#1a3326', // Deep pine shadow
        MOSS:       '#2d543e', // Mid moss / forest leaf
        SAGE:       '#4d8059', // Bamboo / sunlit mid leaf
        LEAF_HI:    '#76ab7b', // Top-left sunlit leaf tip

        SAKURA_SH:  '#9e475c', // Shadowed cherry blossom
        SAKURA:     '#d98296', // Mid cherry blossom
        SAKURA_HI:  '#f2b8c6'  // Sunlit blossom petal
      };

      const CATEGORIES = [
        'ALL',
        'TERRAIN & TILES',
        'VEGETATION',
        'JAPANESE ARCHITECTURE',
        'OBJECTS & PROPS',
        'ENVIRONMENTAL EFFECTS'
      ];

      // Deterministic hash for natural pixel cluster variation
      function hash2(x, y, seed = 0) {
        let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
        n = (n ^ (n >>> 13)) >>> 0;
        n = Math.imul(n, 1274126177) >>> 0;
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
      }

      function mod(n, m) {
        return ((n % m) + m) % m;
      }

      /**
       * PixelBuffer: Integer-aligned 2D pixel grid ensuring zero anti-aliasing,
       * crisp pixel clusters, top-left lighting helpers, and exact outlines.
       */
      class PixelBuffer {
        constructor(width, height) {
          this.w = width;
          this.h = height;
          this.pixels = new Array(width * height).fill(null);
        }

        set(x, y, col) {
          const ix = Math.round(x);
          const iy = Math.round(y);
          if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
          this.pixels[iy * this.w + ix] = col;
        }

        get(x, y) {
          const ix = Math.round(x);
          const iy = Math.round(y);
          if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return null;
          return this.pixels[iy * this.w + ix];
        }

        fillRect(x, y, w, h, col) {
          const x0 = Math.round(x);
          const y0 = Math.round(y);
          for (let dy = 0; dy < Math.round(h); dy++) {
            for (let dx = 0; dx < Math.round(w); dx++) {
              this.set(x0 + dx, y0 + dy, col);
            }
          }
        }

        hline(x, y, len, col) {
          this.fillRect(x, y, len, 1, col);
        }

        vline(x, y, len, col) {
          this.fillRect(x, y, 1, len, col);
        }

        line(x0, y0, x1, y1, col) {
          x0 = Math.round(x0); y0 = Math.round(y0);
          x1 = Math.round(x1); y1 = Math.round(y1);
          const dx = Math.abs(x1 - x0);
          const dy = Math.abs(y1 - y0);
          const sx = x0 < x1 ? 1 : -1;
          const sy = y0 < y1 ? 1 : -1;
          let err = dx - dy;
          while (true) {
            this.set(x0, y0, col);
            if (x0 === x1 && y0 === y1) break;
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x0 += sx; }
            if (e2 < dx) { err += dx; y0 += sy; }
          }
        }

        ellipse(cx, cy, rx, ry, col) {
          const x0 = Math.floor(cx - rx);
          const x1 = Math.ceil(cx + rx);
          const y0 = Math.floor(cy - ry);
          const y1 = Math.ceil(cy + ry);
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const nx = (x - cx) / rx;
              const ny = (y - cy) / ry;
              if (nx * nx + ny * ny <= 1.0) {
                this.set(x, y, col);
              }
            }
          }
        }

        // Top-left lit organic pixel cluster for foliage, stones, and earth volumes
        shadedCluster(cx, cy, rx, ry, palette, seed = 1) {
          const { deep, sh, mid, hi } = palette;
          const x0 = Math.floor(cx - rx - 1);
          const x1 = Math.ceil(cx + rx + 1);
          const y0 = Math.floor(cy - ry - 1);
          const y1 = Math.ceil(cy + ry + 1);
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const n = (hash2(x, y, seed) - 0.5) * 0.28;
              const nx = (x - cx) / rx;
              const ny = (y - cy) / ry;
              const dist = nx * nx + ny * ny + n;
              if (dist <= 1.0) {
                // Directional light vector from top-left (-0.7, -0.7)
                const light = -nx * 0.65 - ny * 0.65 + (hash2(x, y, seed + 7) - 0.5) * 0.25;
                let col = mid;
                if (light > 0.35 && hi) col = hi;
                else if (light < -0.35 && deep) col = deep;
                else if (light < -0.1 && sh) col = sh;
                this.set(x, y, col);
              }
            }
          }
        }

        // Integer scanline polygon fill (zero anti-aliasing)
        poly(pts, col) {
          let minY = this.h, maxY = 0;
          for (const p of pts) {
            if (p[1] < minY) minY = Math.floor(p[1]);
            if (p[1] > maxY) maxY = Math.ceil(p[1]);
          }
          minY = Math.max(0, minY);
          maxY = Math.min(this.h - 1, maxY);
          for (let y = minY; y <= maxY; y++) {
            const nodes = [];
            let j = pts.length - 1;
            for (let i = 0; i < pts.length; i++) {
              const yi = pts[i][1], yj = pts[j][1];
              const xi = pts[i][0], xj = pts[j][0];
              if ((yi < y + 0.5 && yj >= y + 0.5) || (yj < y + 0.5 && yi >= y + 0.5)) {
                nodes.push(xi + ((y + 0.5 - yi) / (yj - yi)) * (xj - xi));
              }
              j = i;
            }
            nodes.sort((a, b) => a - b);
            for (let i = 0; i < nodes.length; i += 2) {
              if (i + 1 >= nodes.length) break;
              const startX = Math.max(0, Math.round(nodes[i]));
              const endX = Math.min(this.w - 1, Math.round(nodes[i + 1]));
              for (let x = startX; x <= endX; x++) {
                this.set(x, y, col);
              }
            }
          }
        }

        // Crisp 1px orthogonal outline around opaque pixels
        outline(outlineColor = PAL.INK, skipBottomRow = false) {
          const copy = this.pixels.slice();
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (let y = 0; y < this.h; y++) {
            if (skipBottomRow && y === this.h - 1) continue;
            for (let x = 0; x < this.w; x++) {
              if (copy[y * this.w + x] !== null) continue;
              for (const [dx, dy] of dirs) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && ny >= 0 && nx < this.w && ny < this.h) {
                  if (copy[ny * this.w + nx] !== null) {
                    this.pixels[y * this.w + x] = outlineColor;
                    break;
                  }
                }
              }
            }
          }
        }

        getPalette() {
          const set = new Set();
          for (const c of this.pixels) {
            if (c) set.add(c);
          }
          return Array.from(set);
        }

        toCanvas() {
          const canvas = document.createElement('canvas');
          canvas.width = this.w;
          canvas.height = this.h;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          const img = ctx.createImageData(this.w, this.h);
          const data = img.data;
          const rgbCache = {};
          for (let i = 0; i < this.pixels.length; i++) {
            const hex = this.pixels[i];
            if (!hex) continue;
            let rgb = rgbCache[hex];
            if (!rgb) {
              const v = parseInt(hex.slice(1), 16);
              rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
              rgbCache[hex] = rgb;
            }
            const o = i * 4;
            data[o] = rgb[0];
            data[o + 1] = rgb[1];
            data[o + 2] = rgb[2];
            data[o + 3] = 255;
          }
          ctx.putImageData(img, 0, 0);
          return canvas;
        }
      }

      /* =========================================================================
         2. HANDCRAFTED SPRITE GENERATORS (53 UNIQUE SPRITES)
         ========================================================================= */

      // Shared seamless soil texture generator (32x32 periodic in X and Y)
      function paintSeamlessSoil(buf, yStart = 0, seed = 11) {
        const clods = [
          [5, 5, 4], [16, 4, 5], [27, 6, 4],
          [10, 14, 5], [22, 15, 4], [2, 17, 3],
          [6, 25, 4], [17, 26, 5], [28, 25, 4]
        ];
        for (let y = yStart; y < 32; y++) {
          for (let x = 0; x < 32; x++) {
            buf.set(x, y, PAL.SOIL);
          }
        }
        // Paint periodic earth clods with top-left highlight & bottom-right shadow
        for (const [cx, cy, r] of clods) {
          for (let dy = -r - 1; dy <= r + 1; dy++) {
            for (let dx = -r - 1; dx <= r + 1; dx++) {
              const wx = mod(cx + dx, 32);
              const wy = mod(cy + dy, 32);
              if (wy < yStart) continue;
              const d = (dx * dx + dy * dy) / (r * r) + (hash2(wx, wy, seed) - 0.5) * 0.25;
              if (d <= 1.0) {
                if (dx + dy <= -2) buf.set(wx, wy, PAL.CLAY);
                else if (dx + dy <= 1) buf.set(wx, wy, PAL.LOAM);
                else buf.set(wx, wy, PAL.SOIL_DEEP);
              }
            }
          }
        }
        // Crisp pebbles & soil grit
        const pebbles = [[8, 9], [24, 11], [13, 21], [29, 19], [3, 29]];
        for (const [px, py] of pebbles) {
          if (py >= yStart && py < 31 && px < 31) {
            buf.set(px, py, PAL.STONE_HI);
            buf.set(px + 1, py, PAL.SLATE);
            buf.set(px, py + 1, PAL.SLATE);
            buf.set(px + 1, py + 1, PAL.INK);
          }
        }
      }

      // Shared seamless stone masonry generator (Ishigaki feudal blocks, periodic 32x32)
      function paintSeamlessMasonry(buf, withMoss = false) {
        buf.fillRect(0, 0, 32, 32, PAL.INK);
        // Periodic stone blocks (x, y, w, h) wrapping cleanly across 32x32
        const stones = [
          { x: 0,  y: 1,  w: 14, h: 9 },
          { x: 15, y: 1,  w: 16, h: 9 },
          { x: -6, y: 11, w: 13, h: 9 },
          { x: 8,  y: 11, w: 16, h: 9 },
          { x: 25, y: 11, w: 13, h: 9 },
          { x: 1,  y: 21, w: 18, h: 10 },
          { x: 20, y: 21, w: 11, h: 10 }
        ];
        for (let idx = 0; idx < stones.length; idx++) {
          const s = stones[idx];
          for (let dy = 0; dy < s.h; dy++) {
            for (let dx = 0; dx < s.w; dx++) {
              const wx = mod(s.x + dx, 32);
              const wy = mod(s.y + dy, 32);
              let col = PAL.SLATE;
              if (dy === 0 || dx === 0) col = PAL.STONE_TOP;
              else if (dy === 1 || dx === 1) col = PAL.STONE_HI;
              else if (dy >= s.h - 1 || dx >= s.w - 1) col = PAL.NAVY_DARK;
              else if (dy >= s.h - 2 || dx >= s.w - 2) col = PAL.NAVY;
              else if (hash2(wx, wy, idx + 40) > 0.72) col = PAL.STONE_MID;
              buf.set(wx, wy, col);
            }
          }
        }
        if (withMoss) {
          const mossPatches = [
            [4, 1, 5, 3], [19, 1, 6, 4], [11, 11, 7, 3],
            [28, 11, 5, 3], [6, 21, 6, 4], [22, 21, 5, 3]
          ];
          for (const [mx, my, mw, mh] of mossPatches) {
            for (let dy = 0; dy < mh; dy++) {
              for (let dx = 0; dx < mw; dx++) {
                if (dx === 0 && dy === mh - 1) continue;
                if (dx === mw - 1 && dy === mh - 1) continue;
                const wx = mod(mx + dx, 32);
                const wy = mod(my + dy, 32);
                const col = dy === 0 ? PAL.LEAF_HI : (dy === 1 ? PAL.SAGE : PAL.MOSS);
                buf.set(wx, wy, col);
              }
            }
          }
        }
      }

      // Shared grass cap profile function (periodic in x mod 32)
      function grassBottomY(x) {
        const wx = mod(x, 32);
        const wave = [10,11,12,11,10,9,10,11,13,12,10,9,9,10,11,12,11,10,9,10,12,13,11,10,9,10,11,12,11,10,9,10];
        return wave[wx];
      }

      function paintGrassTurfStrip(buf, xStart, xEnd, altVariant = false) {
        for (let x = xStart; x <= xEnd; x++) {
          const wx = mod(x, 32);
          const bot = grassBottomY(wx);
          const top = (wx % 4 === 0) ? 2 : (wx % 2 === 0 ? 3 : 4);
          // Dark top outline above grass blades
          buf.set(x, top - 1, PAL.INK);
          for (let y = top; y <= bot; y++) {
            let col = PAL.MOSS;
            if (y <= top + 1) col = PAL.LEAF_HI;
            else if (y <= top + 4) col = PAL.SAGE;
            else if (y >= bot - 1) col = PAL.PINE;
            buf.set(x, y, col);
          }
          // Crisp dark overhang tooth under grass lip
          buf.set(x, bot + 1, PAL.INK);
          if (wx % 5 === 2) buf.set(x, bot + 2, PAL.SOIL_DEEP);
        }
        // Decorative blades & clovers
        for (let x = xStart + 1; x < xEnd; x += 4) {
          const wx = mod(x, 32);
          buf.set(x, 1, PAL.LEAF_HI);
          buf.set(x, 0, PAL.INK);
          if (altVariant && wx % 8 === 1) {
            buf.set(x + 1, 2, PAL.SAKURA_HI);
            buf.set(x + 2, 2, PAL.SAKURA);
          }
        }
      }

      /* -------------------------------------------------------------------------
         CATEGORY A: TERRAIN & TILES (14 sprites, all 32x32)
         ------------------------------------------------------------------------- */
      function buildTerrainTiles() {
        const cat = 'TERRAIN & TILES';
        const list = [];

        // 1. terrain_dirt_center
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessSoil(b, 0, 11);
          list.push({ name: 'terrain_dirt_center', category: cat, desc: 'Seamless rich soil fill tile with pebbles and top-left lit earth clods.', buf: b });
        }

        // 2. terrain_dirt_alt
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessSoil(b, 0, 29);
          // Buried slate stones & root tendrils
          b.shadedCluster(10, 11, 4, 3, { deep: PAL.INK, sh: PAL.NAVY, mid: PAL.SLATE, hi: PAL.STONE_HI }, 3);
          b.shadedCluster(24, 23, 4, 3, { deep: PAL.INK, sh: PAL.NAVY, mid: PAL.SLATE, hi: PAL.STONE_HI }, 7);
          b.line(4, 20, 9, 23, PAL.WOOD_MID);
          b.line(18, 6, 22, 9, PAL.WOOD_MID);
          list.push({ name: 'terrain_dirt_alt', category: cat, desc: 'Seamless subsurface earth variant with embedded slate boulders and root fibers.', buf: b });
        }

        // 3. terrain_grass_top
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessSoil(b, 9, 11);
          paintGrassTurfStrip(b, 0, 31, false);
          list.push({ name: 'terrain_grass_top', category: cat, desc: 'Horizontally seamless overhanging moss-grass turf cap atop rich soil.', buf: b });
        }

        // 4. terrain_grass_top_alt
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessSoil(b, 9, 17);
          paintGrassTurfStrip(b, 0, 31, true);
          list.push({ name: 'terrain_grass_top_alt', category: cat, desc: 'Horizontally seamless grass cap variant with wild blossom specks and taller blades.', buf: b });
        }

        // 5. terrain_corner_outer_left
        {
          const b = new PixelBuffer(32, 32);
          // Fill soil right of x=4
          for (let y = 9; y < 32; y++) {
            for (let x = 4; x < 32; x++) {
              const clod = hash2(x, y, 11);
              b.set(x, y, clod > 0.65 ? PAL.LOAM : (clod < 0.2 ? PAL.SOIL_DEEP : PAL.SOIL));
            }
          }
          // Left cliff wall outline & bark/earth edge
          for (let y = 6; y < 32; y++) {
            const edgeX = y < 12 ? 3 : 4;
            b.set(edgeX, y, PAL.INK);
            b.set(edgeX + 1, y, PAL.CLAY);
            b.set(edgeX + 2, y, PAL.LOAM);
          }
          paintGrassTurfStrip(b, 4, 31, false);
          // Rounded left grass cap wrap
          b.shadedCluster(6, 7, 3, 4, { deep: PAL.INK, sh: PAL.PINE, mid: PAL.SAGE, hi: PAL.LEAF_HI }, 5);
          b.set(3, 5, PAL.INK); b.set(3, 6, PAL.INK); b.set(3, 7, PAL.INK);
          list.push({ name: 'terrain_corner_outer_left', category: cat, desc: 'Outer left cliff edge corner with rounded sunlit moss overhang.', buf: b });
        }

        // 6. terrain_corner_outer_right
        {
          const b = new PixelBuffer(32, 32);
          for (let y = 9; y < 32; y++) {
            for (let x = 0; x < 28; x++) {
              const clod = hash2(x, y, 11);
              b.set(x, y, clod > 0.65 ? PAL.LOAM : (clod < 0.2 ? PAL.SOIL_DEEP : PAL.SOIL));
            }
          }
          for (let y = 6; y < 32; y++) {
            const edgeX = y < 12 ? 28 : 27;
            b.set(edgeX, y, PAL.INK);
            b.set(edgeX - 1, y, PAL.SOIL_DEEP);
            b.set(edgeX - 2, y, PAL.SOIL);
          }
          paintGrassTurfStrip(b, 0, 27, false);
          b.shadedCluster(25, 7, 3, 4, { deep: PAL.INK, sh: PAL.PINE, mid: PAL.MOSS, hi: PAL.SAGE }, 6);
          b.set(28, 5, PAL.INK); b.set(28, 6, PAL.INK); b.set(28, 7, PAL.INK);
          list.push({ name: 'terrain_corner_outer_right', category: cat, desc: 'Outer right cliff edge corner with shadowed moss overhang.', buf: b });
        }

        // 7. terrain_corner_inner_left
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessSoil(b, 9, 11);
          // Rising left earth wall (x=0..11)
          for (let y = 0; y < 12; y++) {
            for (let x = 0; x < 12; x++) {
              b.set(x, y, hash2(x, y, 19) > 0.55 ? PAL.LOAM : PAL.SOIL);
            }
            b.set(11, y, PAL.SOIL_DEEP);
            b.set(12, y, PAL.INK);
          }
          paintGrassTurfStrip(b, 13, 31, false);
          // Moss tuft tucked in inner corner
          b.shadedCluster(13, 8, 3, 3, { deep: PAL.PINE, sh: PAL.MOSS, mid: PAL.SAGE, hi: PAL.LEAF_HI }, 9);
          list.push({ name: 'terrain_corner_inner_left', category: cat, desc: 'Inner L-junction tile connecting horizontal grass to a rising left earth wall.', buf: b });
        }

        // 8. terrain_corner_inner_right
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessSoil(b, 9, 11);
          // Rising right earth wall (x=20..31)
          for (let y = 0; y < 12; y++) {
            for (let x = 20; x < 32; x++) {
              b.set(x, y, hash2(x, y, 23) > 0.55 ? PAL.LOAM : PAL.SOIL);
            }
            b.set(20, y, PAL.CLAY);
            b.set(19, y, PAL.INK);
          }
          paintGrassTurfStrip(b, 0, 18, false);
          b.shadedCluster(18, 8, 3, 3, { deep: PAL.PINE, sh: PAL.MOSS, mid: PAL.SAGE, hi: PAL.LEAF_HI }, 10);
          list.push({ name: 'terrain_corner_inner_right', category: cat, desc: 'Inner L-junction tile connecting horizontal grass to a rising right earth wall.', buf: b });
        }

        // 9. terrain_stone_wall
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessMasonry(b, false);
          list.push({ name: 'terrain_stone_wall', category: cat, desc: 'Seamless feudal castle Ishigaki stone masonry block with chiseled bevels.', buf: b });
        }

        // 10. terrain_stone_moss
        {
          const b = new PixelBuffer(32, 32);
          paintSeamlessMasonry(b, true);
          list.push({ name: 'terrain_stone_moss', category: cat, desc: 'Seamless weathered stone masonry overgrown with creeping forest moss.', buf: b });
        }

        // 11. terrain_rock_cliff
        {
          const b = new PixelBuffer(32, 32);
          b.fillRect(0, 0, 32, 32, PAL.NAVY_DARK);
          for (let y = 0; y < 32; y++) {
            for (let x = 0; x < 32; x++) {
              const band = mod(x + y * 2, 16);
              const n = hash2(mod(x, 32), mod(y, 32), 51);
              if (band === 0 || band === 8) b.set(x, y, PAL.INK);
              else if (band === 1 || band === 9) b.set(x, y, PAL.STONE_HI);
              else if (band < 5) b.set(x, y, n > 0.4 ? PAL.SLATE : PAL.NAVY);
              else b.set(x, y, n > 0.6 ? PAL.NAVY : PAL.NAVY_DARK);
            }
          }
          list.push({ name: 'terrain_rock_cliff', category: cat, desc: 'Seamless stratified dark navy-slate cliff face tile.', buf: b });
        }

        // 12. terrain_platform_wood
        {
          const b = new PixelBuffer(32, 32);
          // Top outline & plank body (y=0..11)
          b.hline(0, 0, 32, PAL.INK);
          b.hline(0, 1, 32, PAL.WOOD_HI);
          b.hline(0, 2, 32, PAL.BRONZE);
          b.fillRect(0, 3, 32, 4, PAL.WOOD_MID);
          b.hline(0, 7, 32, PAL.WOOD_SH);
          b.hline(0, 8, 32, PAL.WOOD_DEEP);
          b.hline(0, 9, 32, PAL.INK);
          // Plank grain & nail rivets
          for (let x = 0; x < 32; x += 8) {
            b.vline(x, 1, 8, PAL.WOOD_SH);
            b.set(x + 2, 2, PAL.STONE_TOP);
            b.set(x + 2, 6, PAL.SLATE);
          }
          // Iron support brackets at ends
          b.fillRect(2, 9, 4, 6, PAL.INK);
          b.fillRect(3, 10, 2, 4, PAL.NAVY);
          b.set(3, 10, PAL.STONE_HI);
          b.fillRect(26, 9, 4, 6, PAL.INK);
          b.fillRect(27, 10, 2, 4, PAL.NAVY);
          b.set(27, 10, PAL.STONE_HI);
          list.push({ name: 'terrain_platform_wood', category: cat, desc: 'One-way weathered cedar plank platform with iron brackets.', buf: b });
        }

        // 13. terrain_platform_stone
        {
          const b = new PixelBuffer(32, 32);
          b.hline(0, 0, 32, PAL.INK);
          b.hline(0, 1, 32, PAL.STONE_TOP);
          b.hline(0, 2, 32, PAL.STONE_HI);
          b.fillRect(0, 3, 32, 5, PAL.SLATE);
          b.hline(0, 8, 32, PAL.NAVY);
          b.hline(0, 9, 32, PAL.NAVY_DARK);
          b.hline(0, 10, 32, PAL.INK);
          // Carved temple dentils / corbels
          for (let x = 2; x < 30; x += 6) {
            b.fillRect(x, 10, 4, 4, PAL.INK);
            b.fillRect(x + 1, 11, 2, 2, PAL.SLATE);
            b.set(x + 1, 11, PAL.STONE_HI);
            b.vline(x + 2, 2, 6, PAL.NAVY_DARK);
          }
          list.push({ name: 'terrain_platform_stone', category: cat, desc: 'Carved granite temple ledge platform with beveled top lip and corbels.', buf: b });
        }

        // 14. terrain_stairs_stone
        {
          const b = new PixelBuffer(32, 32);
          // 4 diagonal steps rising left-to-right (each 8x8)
          for (let step = 0; step < 4; step++) {
            const sx = step * 8;
            const sy = 24 - step * 8;
            // Solid stone fill below tread
            b.fillRect(sx, sy, 32 - sx, 32 - sy, PAL.SLATE);
            // Top tread highlight
            b.hline(sx, sy, 8, PAL.INK);
            b.hline(sx + 1, sy + 1, 7, PAL.STONE_TOP);
            b.hline(sx + 1, sy + 2, 7, PAL.STONE_HI);
            // Left riser
            b.vline(sx, sy, 8, PAL.INK);
            b.vline(sx + 1, sy + 1, 7, PAL.STONE_HI);
            // Masonry block joint lines
            b.hline(sx + 2, sy + 7, 30 - sx, PAL.NAVY_DARK);
            b.vline(sx + 8, sy + 2, 30 - sy, PAL.NAVY);
          }
          list.push({ name: 'terrain_stairs_stone', category: cat, desc: 'Seamless diagonal carved granite staircase tile (4 stepped treads).', buf: b });
        }

        return list;
      }

      /* -------------------------------------------------------------------------
         CATEGORY B: VEGETATION (11 sprites, varied native dimensions)
         ------------------------------------------------------------------------- */
      function buildVegetation() {
        const cat = 'VEGETATION';
        const list = [];

        // 15. veg_bush_small (32x32)
        {
          const b = new PixelBuffer(32, 32);
          const p = { deep: PAL.PINE_DEEP, sh: PAL.PINE, mid: PAL.MOSS, hi: PAL.SAGE };
          const pLit = { deep: PAL.PINE, sh: PAL.MOSS, mid: PAL.SAGE, hi: PAL.LEAF_HI };
          b.shadedCluster(10, 21, 7, 6, p, 3);
          b.shadedCluster(22, 22, 7, 5, p, 5);
          b.shadedCluster(16, 15, 8, 6, pLit, 8);
          b.shadedCluster(11, 13, 5, 4, pLit, 12);
          b.outline(PAL.INK);
          b.hline(6, 28, 20, PAL.INK);
          list.push({ name: 'veg_bush_small', category: cat, desc: 'Multi-cluster forest shrub with layered top-left sunlit leaf volumes.', buf: b });
        }

        // 16. veg_grass_tuft (32x16)
        {
          const b = new PixelBuffer(32, 16);
          const blades = [
            [6, 14, 2, 6, PAL.SAGE],
            [9, 14, 6, 3, PAL.LEAF_HI],
            [13, 14, 12, 2, PAL.LEAF_HI],
            [16, 14, 17, 1, PAL.LEAF_HI],
            [19, 14, 23, 3, PAL.SAGE],
            [23, 14, 28, 5, PAL.MOSS],
            [25, 14, 30, 8, PAL.PINE]
          ];
          for (const [x0, y0, x1, y1, tipCol] of blades) {
            b.line(x0, y0, x1, y1, tipCol);
            b.line(x0 + 1, y0, Math.round((x0 + x1) / 2) + 1, Math.round((y0 + y1) / 2), PAL.MOSS);
            b.set(x0, y0, PAL.PINE);
            b.set(x0 + 1, y0, PAL.PINE_DEEP);
          }
          b.outline(PAL.INK);
          list.push({ name: 'veg_grass_tuft', category: cat, desc: 'Wind-bent wild grass blades with crisp sunlit tips.', buf: b });
        }

        // 17. veg_roots_hanging (32x32)
        {
          const b = new PixelBuffer(32, 32);
          const roots = [
            [[5,0],[6,7],[4,14],[6,21],[5,26]],
            [[11,0],[12,9],[14,17],[12,25],[13,30]],
            [[19,0],[18,8],[16,15],[18,22],[17,27]],
            [[26,0],[25,6],[27,13],[25,19]]
          ];
          for (const pts of roots) {
            for (let i = 0; i < pts.length - 1; i++) {
              const [x0, y0] = pts[i];
              const [x1, y1] = pts[i + 1];
              const thick = i < 2 ? 2 : 1;
              b.line(x0, y0, x1, y1, PAL.BRONZE);
              if (thick > 1) {
                b.line(x0 + 1, y0, x1 + 1, y1, PAL.WOOD_MID);
                b.line(x0 + 2, y0, x1 + 2, y1, PAL.WOOD_DEEP);
              }
            }
          }
          b.outline(PAL.INK);
          list.push({ name: 'veg_roots_hanging', category: cat, desc: 'Gnarled overhanging tree roots for cliff ceilings and earthen ledges.', buf: b });
        }

        // 18. veg_bamboo_stalk (32x64)
        {
          const b = new PixelBuffer(32, 64);
          // Main culm x=14..18
          for (let y = 1; y < 63; y++) {
            b.set(14, y, PAL.LEAF_HI);
            b.set(15, y, PAL.SAGE);
            b.set(16, y, PAL.MOSS);
            b.set(17, y, PAL.PINE);
            // Nodal rings every 15px
            if (y % 15 === 0) {
              b.hline(13, y, 6, PAL.LEAF_HI);
              b.hline(13, y + 1, 6, PAL.PINE_DEEP);
            }
          }
          // Bamboo leaf clusters off nodes
          const drawLeaf = (x0, y0, dx, dy) => {
            b.line(x0, y0, x0 + dx, y0 + dy, PAL.LEAF_HI);
            b.line(x0, y0 + 1, x0 + Math.round(dx * 0.8), y0 + dy + 1, PAL.MOSS);
          };
          drawLeaf(13, 15, -7, -3); drawLeaf(13, 16, -8, 1); drawLeaf(13, 16, -5, 4);
          drawLeaf(18, 30, 8, -3);  drawLeaf(18, 31, 9, 1);  drawLeaf(18, 31, 6, 4);
          drawLeaf(13, 45, -7, -2); drawLeaf(13, 46, -6, 2);
          b.outline(PAL.INK);
          list.push({ name: 'veg_bamboo_stalk', category: cat, desc: 'Segmented green bamboo culm with raised nodal rings and leaf sprays.', buf: b });
        }

        // 19. veg_bamboo_cluster (48x64)
        {
          const b = new PixelBuffer(48, 64);
          // Rear angled culm
          for (let y = 2; y < 63; y++) {
            const cx = 27 + Math.round((32 - y) * 0.14);
            b.set(cx, y, PAL.SAGE);
            b.set(cx + 1, y, PAL.MOSS);
            b.set(cx + 2, y, PAL.PINE);
            if (y % 16 === 4) {
              b.hline(cx - 1, y, 5, PAL.LEAF_HI);
              b.hline(cx - 1, y + 1, 5, PAL.PINE_DEEP);
            }
          }
          // Foreground straight culm
          for (let y = 1; y < 63; y++) {
            b.set(16, y, PAL.LEAF_HI);
            b.set(17, y, PAL.SAGE);
            b.set(18, y, PAL.MOSS);
            b.set(19, y, PAL.PINE);
            if (y % 14 === 2) {
              b.hline(15, y, 6, PAL.LEAF_HI);
              b.hline(15, y + 1, 6, PAL.PINE_DEEP);
            }
          }
          // Upper canopy leaf sprays
          const sprays = [
            [15, 16, -9, -4], [15, 17, -10, 1], [15, 17, -7, 5],
            [20, 16, 8, -5],  [20, 17, 9, 0],
            [31, 10, 10, -4], [31, 11, 11, 1], [31, 12, 8, 5],
            [27, 20, -8, -3], [27, 21, -7, 2]
          ];
          for (const [x0, y0, dx, dy] of sprays) {
            b.line(x0, y0, x0 + dx, y0 + dy, PAL.LEAF_HI);
            b.line(x0, y0 + 1, x0 + Math.round(dx * 0.75), y0 + dy + 1, PAL.MOSS);
          }
          b.outline(PAL.INK);
          list.push({ name: 'veg_bamboo_cluster', category: cat, desc: 'Dual bamboo stalks with layered upper foliage sprays.', buf: b });
        }

        // 20. veg_wildflowers (32x24)
        {
          const b = new PixelBuffer(32, 24);
          const stems = [[7, 22, 5, 10], [12, 22, 11, 7], [17, 22, 18, 9], [23, 22, 25, 11]];
          for (const [x0, y0, x1, y1] of stems) {
            b.line(x0, y0, x1, y1, PAL.MOSS);
          }
          // Grass base
          b.line(10, 22, 6, 17, PAL.SAGE);
          b.line(15, 22, 15, 15, PAL.LEAF_HI);
          b.line(20, 22, 24, 16, PAL.SAGE);
          // Blossom heads
          const blooms = [
            [5, 9, PAL.STRAW_HI, PAL.STRAW],
            [11, 6, PAL.CRIMSON_HI, PAL.CRIMSON],
            [18, 8, PAL.STRAW_HI, PAL.STRAW],
            [25, 10, PAL.SAKURA_HI, PAL.SAKURA]
          ];
          for (const [fx, fy, cHi, cMid] of blooms) {
            b.fillRect(fx - 1, fy - 1, 3, 3, cMid);
            b.set(fx - 1, fy - 1, cHi);
            b.set(fx, fy - 2, cHi);
            b.set(fx + 2, fy, cMid);
            b.set(fx, fy, PAL.BRONZE);
          }
          b.outline(PAL.INK);
          list.push({ name: 'veg_wildflowers', category: cat, desc: 'Cluster of forest wildflowers in aged ivory and muted crimson.', buf: b });
        }

        // 21. veg_ground_fern (32x24)
        {
          const b = new PixelBuffer(32, 24);
          // Arching fronds from center crown (16, 21)
          const fronds = [
            [[16,21],[11,16],[6,14],[2,15]],
            [[16,21],[12,13],[8,8],[4,7]],
            [[16,21],[15,12],[14,6],[13,3]],
            [[16,21],[18,12],[20,6],[22,4]],
            [[16,21],[21,14],[26,10],[30,11]],
            [[16,21],[21,17],[26,16],[30,18]]
          ];
          for (let f = 0; f < fronds.length; f++) {
            const pts = fronds[f];
            const lit = f < 4;
            for (let i = 0; i < pts.length - 1; i++) {
              const [x0, y0] = pts[i];
              const [x1, y1] = pts[i + 1];
              b.line(x0, y0, x1, y1, lit ? PAL.LEAF_HI : PAL.SAGE);
              b.line(x0, y0 + 1, x1, y1 + 1, PAL.MOSS);
              // Pinnae leaflets
              const mx = Math.round((x0 + x1) / 2);
              const my = Math.round((y0 + y1) / 2);
              b.set(mx, my - 1, lit ? PAL.LEAF_HI : PAL.SAGE);
              b.set(mx, my + 2, PAL.PINE);
            }
          }
          b.outline(PAL.INK);
          list.push({ name: 'veg_ground_fern', category: cat, desc: 'Spreading woodland fern with arching pinnate fronds.', buf: b });
        }

        // 22. veg_dead_branch (48x32)
        {
          const b = new PixelBuffer(48, 32);
          // Main crooked bough
          b.line(4, 27, 19, 21, PAL.WOOD_MID);
          b.line(4, 26, 19, 20, PAL.BRONZE);
          b.line(4, 25, 19, 19, PAL.WOOD_HI);
          b.line(4, 28, 19, 22, PAL.WOOD_DEEP);

          b.line(19, 21, 35, 14, PAL.WOOD_MID);
          b.line(19, 20, 35, 13, PAL.BRONZE);
          b.line(19, 19, 35, 12, PAL.STRAW);
          b.line(19, 22, 35, 15, PAL.WOOD_DEEP);

          b.line(35, 13, 44, 7, PAL.STRAW);
          b.line(35, 14, 44, 8, PAL.WOOD_MID);

          // Upper forked twig
          b.line(21, 19, 15, 10, PAL.BRONZE);
          b.line(20, 19, 14, 10, PAL.WOOD_HI);
          b.line(15, 10, 10, 6, PAL.STRAW);
          b.line(17, 13, 21, 8, PAL.BRONZE);

          // Lower broken spur
          b.line(29, 16, 36, 21, PAL.WOOD_MID);
          b.line(29, 17, 36, 22, PAL.WOOD_DEEP);

          b.outline(PAL.INK);
          list.push({ name: 'veg_dead_branch', category: cat, desc: 'Crooked weathered dead hardwood branch with sun-bleached bark splits.', buf: b });
        }

        // 23. veg_fallen_log (64x32)
        {
          const b = new PixelBuffer(64, 32);
          // Main horizontal trunk body x=12..60, y=13..28
          b.fillRect(12, 13, 48, 15, PAL.WOOD_MID);
          b.fillRect(12, 13, 48, 3, PAL.WOOD_HI);
          b.fillRect(12, 16, 48, 3, PAL.BRONZE);
          b.fillRect(12, 24, 48, 4, PAL.WOOD_DEEP);
          // Bark grain ridges
          for (let x = 15; x < 58; x += 6) {
            b.hline(x, 18, 4, PAL.WOOD_DEEP);
            b.hline(x + 2, 21, 5, PAL.WOOD_SH);
            b.hline(x + 1, 14, 3, PAL.STRAW);
          }
          // Cut circular end on left (cx=11, cy=20, rx=6, ry=7)
          b.ellipse(11, 20, 6, 7, PAL.BRONZE);
          b.ellipse(11, 20, 4, 5, PAL.STRAW);
          b.ellipse(11, 20, 2, 3, PAL.WOOD_MID);
          b.set(11, 20, PAL.WOOD_DEEP);
          // Moss cushions draped over top
          b.shadedCluster(24, 13, 7, 3, { deep: PAL.PINE, sh: PAL.MOSS, mid: PAL.SAGE, hi: PAL.LEAF_HI }, 4);
          b.shadedCluster(44, 13, 8, 3, { deep: PAL.PINE, sh: PAL.MOSS, mid: PAL.SAGE, hi: PAL.LEAF_HI }, 9);
          b.outline(PAL.INK);
          b.hline(8, 29, 52, PAL.INK);
          list.push({ name: 'veg_fallen_log', category: cat, desc: 'Moss-draped fallen cedar trunk showing concentric heartwood rings on its cut end.', buf: b });
        }

        // 24. veg_sakura_petals_pile (32x16)
        {
          const b = new PixelBuffer(32, 16);
          const petals = [
            [6, 12, PAL.SAKURA_SH], [8, 11, PAL.SAKURA], [10, 10, PAL.SAKURA_HI],
            [12, 11, PAL.SAKURA], [14, 9, PAL.SAKURA_HI], [16, 10, PAL.SAKURA_HI],
            [18, 11, PAL.SAKURA], [20, 10, PAL.SAKURA_HI], [22, 11, PAL.SAKURA],
            [25, 12, PAL.SAKURA_SH], [11, 12, PAL.SAKURA_SH], [15, 12, PAL.SAKURA],
            [19, 12, PAL.SAKURA_SH], [4, 13, PAL.SAKURA], [27, 13, PAL.SAKURA_HI],
            [13, 8, PAL.SAKURA_HI], [17, 8, PAL.SAKURA]
          ];
          for (const [px, py, col] of petals) {
            b.fillRect(px, py, 2, 2, col);
          }
          b.outline(PAL.INK);
          list.push({ name: 'veg_sakura_petals_pile', category: cat, desc: 'Wind-gathered drift of fallen cherry blossom petals.', buf: b });
        }

        // 25. veg_sakura_tree_small (96x96)
        {
          const b = new PixelBuffer(96, 96);
          // Gnarled trunk & exposed roots
          b.poly([[36,92],[42,74],[44,54],[52,54],[53,74],[60,92]], PAL.WOOD_MID);
          b.poly([[38,92],[43,74],[45,54],[48,54],[47,74],[43,92]], PAL.BRONZE);
          b.line(43, 74, 45, 55, PAL.WOOD_HI);
          b.poly([[49,54],[52,54],[53,74],[59,92],[54,92],[50,74]], PAL.WOOD_DEEP);
          // Sweeping main boughs
          b.poly([[44,56],[30,44],[24,46],[42,60]], PAL.WOOD_SH);
          b.line(43, 56, 28, 43, PAL.BRONZE);
          b.poly([[51,56],[67,43],[72,46],[52,61]], PAL.WOOD_DEEP);
          b.line(51, 55, 67, 42, PAL.WOOD_MID);
          b.poly([[46,55],[47,36],[51,36],[50,55]], PAL.WOOD_MID);

          // Layered sakura blossom canopy clusters (back to front, top-left sunlit)
          const sakDark = { deep: PAL.CRIMSON_SH, sh: PAL.SAKURA_SH, mid: PAL.SAKURA, hi: PAL.SAKURA_HI };
          const sakBright = { deep: PAL.SAKURA_SH, sh: PAL.SAKURA, mid: PAL.SAKURA_HI, hi: PAL.STRAW_HI };

          b.shadedCluster(24, 42, 16, 12, sakDark, 31);
          b.shadedCluster(72, 41, 16, 12, sakDark, 32);
          b.shadedCluster(48, 39, 20, 14, sakDark, 33);
          b.shadedCluster(32, 28, 17, 13, sakBright, 34);
          b.shadedCluster(63, 28, 16, 12, sakDark, 35);
          b.shadedCluster(48, 21, 19, 13, sakBright, 36);
          b.shadedCluster(39, 17, 12, 9, sakBright, 37);

          b.outline(PAL.INK);
          b.hline(34, 93, 28, PAL.INK);
          list.push({ name: 'veg_sakura_tree_small', category: cat, desc: 'Ornamental gnarled cherry blossom tree with layered sunlit sakura canopy.', buf: b });
        }

        return list;
      }

      /* -------------------------------------------------------------------------
         CATEGORY C: JAPANESE ARCHITECTURE (12 sprites, varied dimensions)
         ------------------------------------------------------------------------- */
      function buildArchitecture() {
        const cat = 'JAPANESE ARCHITECTURE';
        const list = [];

        // 26. arch_torii_gate (96x96)
        {
          const b = new PixelBuffer(96, 96);
          // Stone Kamebara bases
          b.fillRect(21, 82, 12, 11, PAL.SLATE);
          b.fillRect(21, 82, 3, 11, PAL.STONE_HI);
          b.fillRect(30, 82, 3, 11, PAL.NAVY_DARK);
          b.hline(20, 92, 14, PAL.INK);

          b.fillRect(63, 82, 12, 11, PAL.SLATE);
          b.fillRect(63, 82, 3, 11, PAL.STONE_HI);
          b.fillRect(72, 82, 3, 11, PAL.NAVY_DARK);
          b.hline(62, 92, 14, PAL.INK);

          // Twin vermilion Hashira pillars (slightly tapered inward toward top)
          for (let y = 18; y <= 82; y++) {
            const lean = Math.round((82 - y) * 0.045);
            // Left pillar
            const lx = 24 + lean;
            b.fillRect(lx, y, 7, 1, PAL.CRIMSON);
            b.set(lx, y, PAL.CRIMSON_HI);
            b.set(lx + 1, y, PAL.CRIMSON_HI);
            b.set(lx + 5, y, PAL.CRIMSON_SH);
            b.set(lx + 6, y, PAL.CRIMSON_SH);
            // Right pillar
            const rx = 65 - lean;
            b.fillRect(rx, y, 7, 1, PAL.CRIMSON);
            b.set(rx, y, PAL.CRIMSON_HI);
            b.set(rx + 5, y, PAL.CRIMSON_SH);
            b.set(rx + 6, y, PAL.CRIMSON_SH);
          }

          // Lower Nuki tie beam & Kusabi wooden wedges
          b.fillRect(14, 32, 68, 5, PAL.CRIMSON);
          b.hline(14, 32, 68, PAL.CRIMSON_HI);
          b.hline(14, 36, 68, PAL.CRIMSON_SH);
          b.fillRect(23, 31, 2, 7, PAL.WOOD_DEEP);
          b.fillRect(33, 31, 2, 7, PAL.WOOD_DEEP);
          b.fillRect(61, 31, 2, 7, PAL.WOOD_DEEP);
          b.fillRect(71, 31, 2, 7, PAL.WOOD_DEEP);

          // Central Gakuzuka plaque strut
          b.fillRect(45, 21, 6, 11, PAL.CRIMSON);
          b.fillRect(43, 22, 10, 9, PAL.NAVY_DARK);
          b.fillRect(44, 23, 8, 7, PAL.BRONZE);
          b.vline(48, 24, 5, PAL.STRAW_HI);

          // Upper Shimaki & upturned Kasagi roof lintel
          for (let x = 6; x < 90; x++) {
            const dist = Math.abs(x - 48);
            const curve = dist > 26 ? Math.floor((dist - 26) * 0.25) : 0;
            const topY = 12 - curve;
            // Dark slate roof cap
            b.fillRect(x, topY, 1, 4, PAL.NAVY);
            b.set(x, topY, PAL.STONE_HI);
            b.set(x, topY + 3, PAL.NAVY_DARK);
            // Vermilion Kasagi beam underneath
            if (x >= 10 && x < 86) {
              b.fillRect(x, topY + 4, 1, 5, PAL.CRIMSON);
              b.set(x, topY + 4, PAL.CRIMSON_HI);
              b.set(x, topY + 8, PAL.CRIMSON_SH);
            }
          }

          b.outline(PAL.INK);
          list.push({ name: 'arch_torii_gate', category: cat, desc: 'Weathered vermilion and dark-slate Shinto Torii gate with stone Kamebara bases.', buf: b });
        }

        // 27. arch_torii_pillar_mod (32x64)
        {
          const b = new PixelBuffer(32, 64);
          // Stone plinth base          b.fillRect(9, 52, 14, 10, PAL.SLATE);
          b.fillRect(9, 52, 3, 10, PAL.STONE_HI);
          b.fillRect(20, 52, 3, 10, PAL.NAVY_DARK);
          b.hline(9, 52, 14, PAL.STONE_TOP);
          // Vermilion pillar shaft
          b.fillRect(11, 2, 10, 50, PAL.CRIMSON);
          b.fillRect(11, 2, 2, 50, PAL.CRIMSON_HI);
          b.fillRect(19, 2, 2, 50, PAL.CRIMSON_SH);
          // Iron collar band
          b.fillRect(10, 14, 12, 4, PAL.NAVY);
          b.hline(10, 14, 12, PAL.STONE_HI);
          b.set(13, 16, PAL.STONE_TOP);
          b.set(18, 16, PAL.STONE_TOP);
          b.outline(PAL.INK);
          list.push({ name: 'arch_torii_pillar_mod', category: cat, desc: 'Modular weathered vermilion torii pillar with iron collar and stone plinth.', buf: b });
        }

        // 28. arch_wooden_fence (48x32)
        {
          const b = new PixelBuffer(48, 32);
          // Horizontal rails (seamless across x=0..47)
          b.fillRect(0, 8, 48, 3, PAL.WOOD_MID);
          b.hline(0, 8, 48, PAL.WOOD_HI);
          b.fillRect(0, 23, 48, 3, PAL.WOOD_MID);
          b.hline(0, 23, 48, PAL.WOOD_HI);
          // Vertical slats every 6px
          for (let sx = 1; sx < 48; sx += 6) {
            b.fillRect(sx, 4, 4, 26, PAL.BRONZE);
            b.vline(sx, 4, 26, PAL.WOOD_HI);
            b.vline(sx + 3, 4, 26, PAL.WOOD_SH);
            b.hline(sx, 3, 4, PAL.INK);
            b.hline(sx, 30, 4, PAL.INK);
            // Iron nails on rails
            b.set(sx + 1, 9, PAL.STONE_TOP);
            b.set(sx + 1, 24, PAL.STONE_TOP);
          }
          // Outline top/bottom of rails where gaps exist
          for (let x = 0; x < 48; x++) {
            if (b.get(x, 7) === null) b.set(x, 7, PAL.INK);
            if (b.get(x, 11) === null) b.set(x, 11, PAL.INK);
            if (b.get(x, 22) === null) b.set(x, 22, PAL.INK);
            if (b.get(x, 26) === null) b.set(x, 26, PAL.INK);
          }
          list.push({ name: 'arch_wooden_fence', category: cat, desc: 'Horizontally tileable traditional cedar-slat fence with iron fasteners.', buf: b });
        }

        // 29. arch_wooden_post (32x48)
        {
          const b = new PixelBuffer(32, 48);
          // Stone plinth
          b.fillRect(10, 38, 12, 8, PAL.SLATE);
          b.hline(10, 38, 12, PAL.STONE_TOP);
          b.vline(10, 38, 8, PAL.STONE_HI);
          // Timber post
          b.fillRect(12, 7, 8, 31, PAL.BRONZE);
          b.vline(12, 7, 31, PAL.WOOD_HI);
          b.vline(13, 7, 31, PAL.WOOD_HI);
          b.vline(18, 7, 31, PAL.WOOD_SH);
          b.vline(19, 7, 31, PAL.WOOD_DEEP);
          // Mortise slots
          b.fillRect(14, 15, 4, 4, PAL.WOOD_DEEP);
          b.fillRect(14, 28, 4, 4, PAL.WOOD_DEEP);
          // Pitched iron weather cap
          b.poly([[9,7],[16,3],[23,7]], PAL.NAVY);
          b.line(9, 7, 16, 3, PAL.STONE_HI);
          b.outline(PAL.INK);
          list.push({ name: 'arch_wooden_post', category: cat, desc: 'Mortised cedar structural post with stone plinth and pitched iron cap.', buf: b });
        }

        // 30. arch_kawara_roof_mid (32x32)
        {
          const b = new PixelBuffer(32, 32);
          // Horizontally seamless curved clay roof tiles (y=4..29)
          for (let y = 4; y <= 27; y++) {
            const slope = Math.floor((y - 4) * 0.25);
            for (let x = 0; x < 32; x++) {
              const colMod = mod(x + slope, 8);
              let col = PAL.NAVY;
              if (colMod === 0) col = PAL.INK;
              else if (colMod === 1) col = PAL.STONE_HI;
              else if (colMod === 2) col = PAL.SLATE;
              else if (colMod >= 6) col = PAL.NAVY_DARK;
              // Horizontal tile overlap courses
              if (y === 11 || y === 19) col = PAL.INK;
              if (y === 12 || y === 20) col = PAL.STONE_TOP;
              b.set(x, y, col);
            }
          }
          b.hline(0, 3, 32, PAL.INK);
          // Round Nokimarugawara eave end-caps along bottom
          for (let ex = 2; ex < 32; ex += 8) {
            b.ellipse(ex + 2, 27, 3, 3, PAL.SLATE);
            b.set(ex + 1, 26, PAL.STONE_TOP);
            b.set(ex + 2, 27, PAL.NAVY_DARK);
          }
          b.hline(0, 30, 32, PAL.INK);
          list.push({ name: 'arch_kawara_roof_mid', category: cat, desc: 'Horizontally tileable curved Kawara clay roof tiles with round eave caps.', buf: b });
        }

        // 31. arch_kawara_roof_edge (48x48)
        {
          const b = new PixelBuffer(48, 48);
          // Sweeping upturned roof slope from top-right (46, 8) down-left to (4, 34)
          for (let x = 4; x < 47; x++) {
            const t = (x - 4) / 42;
            const topY = Math.round(33 - Math.pow(t, 1.35) * 25);
            const botY = Math.min(41, topY + 12);
            for (let y = topY; y <= botY; y++) {
              const course = (y - topY);
              let col = PAL.NAVY;
              if (course === 0) col = PAL.STONE_TOP;
              else if (course === 1) col = PAL.STONE_HI;
              else if (course === 5 || course === 9) col = PAL.INK;
              else if (course === 6 || course === 10) col = PAL.SLATE;
              else if (course >= botY - topY - 1) col = PAL.NAVY_DARK;
              b.set(x, y, col);
            }
          }
          // Ornamental upturned Oni-gawara tip on left
          b.fillRect(3, 27, 5, 7, PAL.SLATE);
          b.fillRect(3, 27, 2, 4, PAL.STONE_TOP);
          // Shadowed wooden rafters underneath
          b.fillRect(14, 37, 32, 6, PAL.WOOD_SH);
          b.hline(14, 37, 32, PAL.WOOD_DEEP);
          for (let rx = 16; rx < 45; rx += 6) {
            b.fillRect(rx, 38, 3, 4, PAL.BRONZE);
          }
          b.outline(PAL.INK);
          list.push({ name: 'arch_kawara_roof_edge', category: cat, desc: 'Upturned temple roof eave corner with ornamental ridge tip and wooden rafters.', buf: b });
        }

        // 32. arch_temple_wall (64x64)
        {
          const b = new PixelBuffer(64, 64);
          // Aged Shikkui plaster base
          b.fillRect(2, 2, 60, 50, PAL.STRAW);
          for (let y = 3; y < 51; y++) {
            for (let x = 3; x < 61; x++) {
              const n = hash2(x, y, 71);
              if (n > 0.78) b.set(x, y, PAL.STRAW_HI);
              else if (n < 0.16) b.set(x, y, PAL.STRAW_SH);
            }
          }
          // Stone foundation course (y=52..62)
          b.fillRect(2, 52, 60, 10, PAL.SLATE);
          b.hline(2, 52, 60, PAL.STONE_TOP);
          for (let sx = 12; sx < 60; sx += 14) {
            b.vline(sx, 52, 10, PAL.NAVY_DARK);
            b.vline(sx + 1, 53, 9, PAL.STONE_HI);
          }
          // Heavy timber frame posts & crossbeams
          b.fillRect(2, 2, 5, 50, PAL.WOOD_MID);
          b.vline(2, 2, 50, PAL.BRONZE);
          b.fillRect(57, 2, 5, 50, PAL.WOOD_MID);
          b.vline(61, 2, 50, PAL.WOOD_DEEP);
          b.fillRect(2, 2, 60, 4, PAL.WOOD_MID);
          b.hline(2, 2, 60, PAL.BRONZE);
          b.fillRect(2, 26, 60, 4, PAL.WOOD_MID);
          b.hline(2, 26, 60, PAL.BRONZE);
          // Grilled upper transom window
          b.fillRect(16, 10, 32, 12, PAL.INK);
          for (let gx = 19; gx < 47; gx += 4) {
            b.vline(gx, 10, 12, PAL.BRONZE);
          }
          b.outline(PAL.INK);
          list.push({ name: 'arch_temple_wall', category: cat, desc: 'Aged Shikkui plaster and heavy timber-framed temple wall with stone base.', buf: b });
        }

        // 33. arch_shoji_door (48x64)
        {
          const b = new PixelBuffer(48, 64);
          // Outer cedar frame
          b.fillRect(3, 2, 42, 60, PAL.WOOD_MID);
          b.vline(3, 2, 60, PAL.WOOD_HI);
          b.hline(3, 2, 42, PAL.WOOD_HI);
          b.vline(44, 2, 60, PAL.WOOD_DEEP);
          // Translucent aged paper panels
          b.fillRect(7, 6, 34, 42, PAL.STRAW_HI);
          b.fillRect(7, 36, 34, 12, PAL.STRAW);
          // Kumiko wooden lattice grid
          for (let lx = 15; lx <= 33; lx += 9) {
            b.vline(lx, 6, 42, PAL.BRONZE);
          }
          for (let ly = 14; ly <= 40; ly += 8) {
            b.hline(7, ly, 34, PAL.BRONZE);
          }
          // Lower wooden kickboard (Koshita)
          b.fillRect(7, 49, 34, 9, PAL.BRONZE);
          b.hline(7, 49, 34, PAL.WOOD_HI);
          b.hline(7, 57, 34, PAL.WOOD_SH);
          // Recessed bronze pull (Hikite)
          b.fillRect(35, 31, 3, 5, PAL.INK);
          b.set(36, 32, PAL.WOOD_HI);
          b.outline(PAL.INK);
          list.push({ name: 'arch_shoji_door', category: cat, desc: 'Sliding wooden lattice Shoji screen door with aged translucent paper panels.', buf: b });
        }

        // 34. arch_pillar_ornate (32x64)
        {
          const b = new PixelBuffer(32, 64);
          // Stepped Masugumi bracket capital at top
          b.fillRect(4, 2, 24, 4, PAL.CRIMSON);
          b.hline(4, 2, 24, PAL.CRIMSON_HI);
          b.fillRect(7, 6, 18, 4, PAL.BRONZE);
          b.hline(7, 6, 18, PAL.WOOD_HI);
          // Vermilion shaft
          b.fillRect(10, 10, 12, 43, PAL.CRIMSON);
          b.fillRect(10, 10, 2, 43, PAL.CRIMSON_HI);
          b.fillRect(20, 10, 2, 43, PAL.CRIMSON_SH);
          // Bronze ornamental bands
          b.fillRect(9, 13, 14, 3, PAL.BRONZE);
          b.hline(9, 13, 14, PAL.WOOD_HI);
          b.fillRect(9, 49, 14, 3, PAL.BRONZE);
          b.hline(9, 49, 14, PAL.WOOD_HI);
          // Stepped stone base
          b.fillRect(7, 53, 18, 4, PAL.STONE_HI);
          b.fillRect(5, 57, 22, 5, PAL.SLATE);
          b.hline(5, 57, 22, PAL.STONE_TOP);
          b.outline(PAL.INK);
          list.push({ name: 'arch_pillar_ornate', category: cat, desc: 'Ornate vermilion and bronze-banded temple column with bracket capital.', buf: b });
        }

        // 35. arch_stone_steps (64x48)
        {
          const b = new PixelBuffer(64, 48);
          // 6 broad stone steps rising from bottom-front (y=46) to top-back (y=6)
          for (let s = 0; s < 6; s++) {
            const y = 40 - s * 7;
            const inset = s * 2;
            const x0 = 4 + inset;
            const w = 56 - inset * 2;
            // Side stringer cheeks
            b.fillRect(x0, y - 2, 4, 9, PAL.NAVY);
            b.vline(x0, y - 2, 9, PAL.STONE_HI);
            b.fillRect(x0 + w - 4, y - 2, 4, 9, PAL.NAVY_DARK);
            // Tread top & riser
            b.fillRect(x0 + 4, y, w - 8, 3, PAL.STONE_TOP);
            b.hline(x0 + 4, y + 2, w - 8, PAL.STONE_HI);
            b.fillRect(x0 + 4, y + 3, w - 8, 4, PAL.SLATE);
            b.hline(x0 + 4, y + 6, w - 8, PAL.NAVY_DARK);
          }
          // Moss accents on step corners
          b.fillRect(8, 39, 4, 2, PAL.MOSS);
          b.set(8, 39, PAL.LEAF_HI);
          b.fillRect(48, 25, 4, 2, PAL.MOSS);
          b.outline(PAL.INK);
          list.push({ name: 'arch_stone_steps', category: cat, desc: 'Weathered wide granite temple staircase with stepped stringer walls and moss.', buf: b });
        }

        // 36. arch_toro_lantern (32x48)
        {
          const b = new PixelBuffer(32, 48);
          // Hoju finial
          b.fillRect(15, 2, 2, 3, PAL.STONE_TOP);
          b.fillRect(14, 5, 4, 2, PAL.STONE_HI);
          // Curved pagoda roof
          b.poly([[5,14],[16,7],[27,14]], PAL.SLATE);
          b.line(5, 14, 16, 7, PAL.STONE_TOP);
          b.hline(4, 14, 24, PAL.STONE_HI);
          b.hline(6, 15, 20, PAL.NAVY_DARK);
          // Fire-box (Hibukuro) with warm inner glow
          b.fillRect(10, 16, 12, 9, PAL.SLATE);
          b.fillRect(12, 17, 8, 7, PAL.STRAW);
          b.fillRect(14, 18, 4, 5, PAL.STRAW_HI);
          b.vline(10, 16, 9, PAL.STONE_TOP);
          // Middle platform
          b.fillRect(8, 25, 16, 3, PAL.STONE_HI);
          b.hline(8, 27, 16, PAL.NAVY);
          // Cylindrical shaft
          b.fillRect(13, 28, 6, 12, PAL.SLATE);
          b.vline(13, 28, 12, PAL.STONE_TOP);
          b.vline(18, 28, 12, PAL.NAVY_DARK);
          // Hexagonal base pedestal
          b.fillRect(9, 40, 14, 3, PAL.STONE_HI);
          b.fillRect(7, 43, 18, 3, PAL.SLATE);
          b.outline(PAL.INK);
          list.push({ name: 'arch_toro_lantern', category: cat, desc: 'Carved granite Toro shrine lantern with glowing fire-box and pagoda roof.', buf: b });
        }

        // 37. arch_hanging_lantern (32x32)
        {
          const b = new PixelBuffer(32, 32);
          // Iron chain / hook at top
          b.vline(15, 1, 5, PAL.STONE_HI);
          b.vline(16, 1, 5, PAL.NAVY);
          // Top wooden cap
          b.fillRect(11, 6, 10, 2, PAL.WOOD_MID);
          b.hline(11, 6, 10, PAL.BRONZE);
          // Paper lantern body
          b.ellipse(16, 14, 6, 6, PAL.STRAW);
          b.ellipse(15, 14, 4, 5, PAL.STRAW_HI);
          // Horizontal bamboo ribs
          b.hline(10, 11, 12, PAL.STRAW_SH);
          b.hline(10, 14, 12, PAL.STRAW_SH);
          b.hline(10, 17, 12, PAL.STRAW_SH);
          // Bottom wooden ring & crimson tassel
          b.fillRect(11, 20, 10, 2, PAL.WOOD_DEEP);
          b.vline(15, 22, 7, PAL.CRIMSON_HI);
          b.vline(16, 22, 8, PAL.CRIMSON);
          b.outline(PAL.INK);
          list.push({ name: 'arch_hanging_lantern', category: cat, desc: 'Dark-wood and aged-paper Chochin hanging lantern with crimson silk tassel.', buf: b });
        }

        return list;
      }

      /* -------------------------------------------------------------------------
         CATEGORY D: OBJECTS & PROPS (10 sprites, varied dimensions)
         ------------------------------------------------------------------------- */
      function buildProps() {
        const cat = 'OBJECTS & PROPS';
        const list = [];

        // 38. prop_wood_crate (32x32)
        {
          const b = new PixelBuffer(32, 32);
          b.fillRect(4, 5, 24, 24, PAL.WOOD_MID);
          // Horizontal plank grooves
          b.hline(7, 11, 18, PAL.WOOD_DEEP);
          b.hline(7, 17, 18, PAL.WOOD_DEEP);
          b.hline(7, 23, 18, PAL.WOOD_DEEP);
          // Diagonal brace
          b.line(7, 25, 24, 8, PAL.BRONZE);
          b.line(7, 24, 23, 8, PAL.WOOD_HI);
          // Outer frame stiles
          b.fillRect(4, 5, 24, 3, PAL.BRONZE);
          b.hline(4, 5, 24, PAL.WOOD_HI);
          b.fillRect(4, 26, 24, 3, PAL.WOOD_SH);
          b.fillRect(4, 5, 3, 24, PAL.BRONZE);
          b.vline(4, 5, 24, PAL.WOOD_HI);
          b.fillRect(25, 5, 3, 24, PAL.WOOD_SH);
          // Iron corner brackets & rivets
          const corners = [[4,5],[25,5],[4,26],[25,26]];
          for (const [cx, cy] of corners) {
            b.fillRect(cx, cy, 3, 3, PAL.NAVY);
            b.set(cx + 1, cy + 1, PAL.STONE_TOP);
          }
          b.outline(PAL.INK);
          list.push({ name: 'prop_wood_crate', category: cat, desc: 'Reinforced cedar supply crate with diagonal brace and riveted iron corners.', buf: b });
        }

        // 39. prop_barrel (32x32)
        {
          const b = new PixelBuffer(32, 32);
          for (let y = 5; y <= 28; y++) {
            const dy = (y - 16.5) / 11.5;
            const halfW = Math.round(10 - dy * dy * 2.5);
            const x0 = 16 - halfW;
            const w = halfW * 2;
            b.fillRect(x0, y, w, 1, PAL.WOOD_MID);
            b.fillRect(x0, y, 3, 1, PAL.WOOD_HI);
            b.fillRect(x0 + 3, y, 3, 1, PAL.BRONZE);
            b.fillRect(x0 + w - 3, y, 3, 1, PAL.WOOD_DEEP);
          }
          // Vertical stave lines
          for (let y = 6; y <= 27; y++) {
            b.set(12, y, PAL.WOOD_SH);
            b.set(16, y, PAL.WOOD_SH);
            b.set(20, y, PAL.WOOD_DEEP);
          }
          // Recessed top lid
          b.fillRect(9, 5, 14, 2, PAL.WOOD_DEEP);
          // Oxidized iron hoops
          b.fillRect(6, 10, 20, 2, PAL.NAVY);
          b.hline(6, 10, 10, PAL.STONE_HI);
          b.fillRect(6, 22, 20, 2, PAL.NAVY);
          b.hline(6, 22, 10, PAL.STONE_HI);
          b.outline(PAL.INK);
          list.push({ name: 'prop_barrel', category: cat, desc: 'Staved cedar barrel bound with oxidized iron hoops.', buf: b });
        }

        // 40. prop_ancient_urn (32x32)
        {
          const b = new PixelBuffer(32, 32);
          // Flared rim & neck
          b.fillRect(10, 5, 12, 2, PAL.WOOD_HI);
          b.fillRect(11, 7, 10, 3, PAL.BRONZE);
          // Pot-bellied ceramic/bronze body
          b.ellipse(16, 19, 9, 10, PAL.WOOD_MID);
          b.ellipse(14, 18, 6, 8, PAL.BRONZE);
          b.ellipse(12, 16, 3, 5, PAL.WOOD_HI);
          // Decorative relief band
          b.hline(8, 14, 16, PAL.NAVY);
          b.hline(8, 15, 16, PAL.STONE_HI);
          // Hairline antique crack
          b.line(18, 17, 16, 22, PAL.INK);
          b.line(16, 22, 19, 25, PAL.INK);
          // Foot ring
          b.fillRect(11, 28, 10, 2, PAL.WOOD_DEEP);
          b.outline(PAL.INK);
          list.push({ name: 'prop_ancient_urn', category: cat, desc: 'Antique glazed bronze-clay urn with decorative collar band and hairline crack.', buf: b });
        }

        // 41. prop_woven_basket (32x24)
        {
          const b = new PixelBuffer(32, 24);
          // Tapered basket body
          for (let y = 7; y <= 21; y++) {
            const t = (y - 7) / 14;
            const halfW = Math.round(12 - t * 3);
            const x0 = 16 - halfW;
            for (let x = x0; x < x0 + halfW * 2; x++) {
              const weave = ((x + y) % 4 < 2);
              let col = weave ? PAL.STRAW : PAL.STRAW_SH;
              if (x < x0 + 3 && weave) col = PAL.STRAW_HI;
              if (x >= x0 + halfW * 2 - 3) col = PAL.WOOD_SH;
              b.set(x, y, col);
            }
          }
          // Thick braided rim
          b.fillRect(3, 5, 26, 3, PAL.STRAW_HI);
          b.hline(3, 7, 26, PAL.STRAW_SH);
          for (let x = 4; x < 28; x += 3) {
            b.set(x, 6, PAL.BRONZE);
          }
          b.outline(PAL.INK);
          list.push({ name: 'prop_woven_basket', category: cat, desc: 'Hand-woven aged straw harvest basket with braided rim.', buf: b });
        }

        // 42. prop_wooden_signpost (32x48)
        {
          const b = new PixelBuffer(32, 48);
          // Vertical timber post
          b.fillRect(14, 10, 4, 36, PAL.WOOD_MID);
          b.vline(14, 10, 36, PAL.BRONZE);
          b.vline(17, 10, 36, PAL.WOOD_DEEP);
          // Notice board
          b.fillRect(5, 11, 22, 13, PAL.BRONZE);
          b.hline(5, 11, 22, PAL.WOOD_HI);
          b.hline(5, 23, 22, PAL.WOOD_SH);
          // Aged paper notice & kanji brush strokes
          b.fillRect(8, 13, 16, 9, PAL.STRAW_HI);
          b.vline(12, 14, 7, PAL.INK);
          b.hline(11, 16, 3, PAL.INK);
          b.vline(18, 14, 7, PAL.INK);
          b.hline(17, 18, 3, PAL.INK);
          // Small pitched shingle roof cap
          b.poly([[3,10],[16,4],[29,10]], PAL.NAVY);
          b.line(3, 10, 16, 4, PAL.STONE_HI);
          b.outline(PAL.INK);
          list.push({ name: 'prop_wooden_signpost', category: cat, desc: 'Weathered wooden Japanese trail signpost with calligraphy board and roof cap.', buf: b });
        }

        // 43. prop_hokora_shrine (48x48)
        {
          const b = new PixelBuffer(48, 48);
          // Stone plinth base
          b.fillRect(8, 39, 32, 6, PAL.SLATE);
          b.hline(8, 39, 32, PAL.STONE_TOP);
          // Wooden sanctuary box
          b.fillRect(12, 20, 24, 19, PAL.WOOD_MID);
          b.vline(12, 20, 19, PAL.BRONZE);
          b.vline(35, 20, 19, PAL.WOOD_DEEP);
          // Inner dark sanctuary niche & mirror
          b.fillRect(18, 24, 12, 13, PAL.INK);
          b.ellipse(24, 29, 2, 2, PAL.STRAW_HI);
          // Pitched dark shingle roof
          b.poly([[5,20],[24,7],[43,20]], PAL.NAVY);
          b.line(5, 20, 24, 7, PAL.STONE_TOP);
          b.line(6, 20, 24, 8, PAL.STONE_HI);
          b.hline(6, 20, 36, PAL.NAVY_DARK);
          // Braided Shimenawa straw rope & white Shide paper zigzags
          b.hline(12, 22, 24, PAL.STRAW_HI);
          b.hline(13, 23, 22, PAL.STRAW);
          b.fillRect(16, 24, 2, 4, PAL.STRAW_HI);
          b.fillRect(23, 24, 2, 4, PAL.STRAW_HI);
          b.fillRect(30, 24, 2, 4, PAL.STRAW_HI);
          b.outline(PAL.INK);
          list.push({ name: 'prop_hokora_shrine', category: cat, desc: 'Miniature roadside Hokora spirit shrine with sacred Shimenawa rope.', buf: b });
        }

        // 44. prop_jizo_statue (32x48)
        {
          const b = new PixelBuffer(32, 48);
          // Stone pedestal
          b.fillRect(8, 39, 16, 6, PAL.SLATE);
          b.hline(8, 39, 16, PAL.STONE_TOP);
          b.fillRect(10, 36, 12, 3, PAL.STONE_HI);
          // Robed body
          b.poly([[9,36],[10,21],[22,21],[23,36]], PAL.SLATE);
          b.poly([[9,36],[10,21],[14,21],[13,36]], PAL.STONE_HI);
          // Faded crimson bib (Yodarekake)
          b.poly([[11,21],[21,21],[19,29],[13,29]], PAL.CRIMSON);
          b.line(11, 21, 13, 29, PAL.CRIMSON_HI);
          // Clasped hands
          b.fillRect(14, 29, 4, 4, PAL.STONE_TOP);
          // Rounded bald head
          b.ellipse(16, 14, 5, 6, PAL.SLATE);
          b.ellipse(14, 13, 3, 4, PAL.STONE_HI);
          b.set(13, 11, PAL.STONE_TOP);
          // Gentle closed eyes
          b.hline(13, 14, 2, PAL.NAVY_DARK);
          b.hline(17, 14, 2, PAL.NAVY_DARK);
          // Moss patch on shoulder/base
          b.fillRect(8, 38, 3, 2, PAL.MOSS);
          b.set(20, 20, PAL.SAGE);
          b.outline(PAL.INK);
          list.push({ name: 'prop_jizo_statue', category: cat, desc: 'Moss-speckled carved stone Jizo guardian statue wearing a faded crimson bib.', buf: b });
        }

        // 45. prop_scroll_rack (32x32)
        {
          const b = new PixelBuffer(32, 32);
          // Lacquered stand base & upright posts
          b.fillRect(4, 26, 24, 3, PAL.CRIMSON);
          b.hline(4, 26, 24, PAL.CRIMSON_HI);
          b.fillRect(7, 9, 3, 17, PAL.WOOD_DEEP);
          b.fillRect(22, 9, 3, 17, PAL.WOOD_DEEP);
          // 4 rolled parchment scrolls with crimson ties
          const ys = [10, 14, 18, 22];
          for (const sy of ys) {
            b.fillRect(6, sy, 20, 3, PAL.STRAW);
            b.hline(6, sy, 20, PAL.STRAW_HI);
            b.fillRect(15, sy, 2, 3, PAL.CRIMSON_HI);
            b.set(5, sy + 1, PAL.BRONZE);
            b.set(26, sy + 1, PAL.BRONZE);
          }
          b.outline(PAL.INK);
          list.push({ name: 'prop_scroll_rack', category: cat, desc: 'Lacquered tabletop stand holding rolled parchment scrolls tied in crimson.', buf: b });
        }

        // 46. prop_iron_chest (48x32)
        {
          const b = new PixelBuffer(48, 32);
          // Cedar chest body
          b.fillRect(5, 13, 38, 16, PAL.WOOD_MID);
          b.fillRect(5, 13, 3, 16, PAL.BRONZE);
          b.fillRect(40, 13, 3, 16, PAL.WOOD_DEEP);
          // Arched lid
          b.fillRect(5, 7, 38, 6, PAL.BRONZE);
          b.hline(6, 6, 36, PAL.WOOD_HI);
          b.hline(5, 12, 38, PAL.WOOD_DEEP);
          // Wide dark iron & bronze straps
          const straps = [8, 22, 36];
          for (const sx of straps) {
            b.fillRect(sx, 6, 4, 23, PAL.NAVY);
            b.vline(sx, 6, 23, PAL.STONE_HI);
            b.set(sx + 1, 8, PAL.WOOD_HI);
            b.set(sx + 1, 25, PAL.WOOD_HI);
          }
          // Ornate central lockplate
          b.fillRect(21, 11, 6, 7, PAL.BRONZE);
          b.hline(21, 11, 6, PAL.WOOD_HI);
          b.fillRect(23, 13, 2, 3, PAL.INK);
          b.outline(PAL.INK);
          list.push({ name: 'prop_iron_chest', category: cat, desc: 'Heavy cedar and iron-strapped feudal treasure chest with bronze lockplate.', buf: b });
        }

        // 47. prop_katana_stand (32x32)
        {
          const b = new PixelBuffer(32, 32);
          // Wooden rack uprights & base feet
          b.fillRect(7, 27, 6, 2, PAL.WOOD_DEEP);
          b.fillRect(19, 27, 6, 2, PAL.WOOD_DEEP);
          b.fillRect(9, 8, 2, 19, PAL.WOOD_MID);
          b.fillRect(21, 8, 2, 19, PAL.WOOD_MID);
          b.hline(11, 23, 10, PAL.WOOD_SH);
          // Upper blade (sheathed)
          b.line(3, 11, 28, 10, PAL.NAVY);
          b.line(3, 12, 28, 11, PAL.INK);
          b.vline(21, 9, 4, PAL.BRONZE); // Tsuba guard
          b.line(22, 10, 28, 10, PAL.CRIMSON_HI); // Hilt wrap
          // Lower blade (sheathed)
          b.line(4, 18, 27, 17, PAL.CRIMSON);
          b.line(4, 19, 27, 18, PAL.CRIMSON_SH);
          b.vline(20, 16, 4, PAL.WOOD_HI); // Tsuba guard
          b.line(21, 17, 27, 17, PAL.STRAW); // Hilt wrap
          b.outline(PAL.INK);
          list.push({ name: 'prop_katana_stand', category: cat, desc: 'Dual-tier wooden Katana-kake weapon stand holding two sheathed blades.', buf: b });
        }

        return list;
      }

      /* -------------------------------------------------------------------------
         CATEGORY E: ENVIRONMENTAL EFFECTS — Frame-by-Frame Animations (6 sprites)
         ------------------------------------------------------------------------- */
      function buildEffects() {
        const cat = 'ENVIRONMENTAL EFFECTS';
        const list = [];

        // 48. fx_wind_leaf (32x32, 6 frames, 120ms)
        {
          const frames = [];
          const positions = [
            [4, 8, 0], [9, 12, 1], [15, 11, 2], [20, 15, 3], [24, 20, 1], [27, 24, 0]
          ];
          for (const [lx, ly, rot] of positions) {
            const b = new PixelBuffer(32, 32);
            if (rot === 0) {
              b.ellipse(lx, ly, 3, 2, PAL.SAGE);
              b.set(lx - 1, ly - 1, PAL.LEAF_HI);
              b.set(lx + 2, ly + 1, PAL.MOSS);
              b.set(lx - 3, ly, PAL.PINE);
            } else if (rot === 1) {
              b.line(lx - 2, ly - 2, lx + 2, ly + 2, PAL.LEAF_HI);
              b.line(lx - 1, ly - 1, lx + 2, ly + 1, PAL.SAGE);
              b.set(lx + 1, ly + 2, PAL.MOSS);
            } else if (rot === 2) {
              b.ellipse(lx, ly, 2, 3, PAL.MOSS);
              b.set(lx - 1, ly - 1, PAL.LEAF_HI);
              b.set(lx, ly + 2, PAL.PINE);
            } else {
              b.line(lx - 2, ly + 2, lx + 2, ly - 2, PAL.LEAF_HI);
              b.line(lx - 1, ly + 2, lx + 2, ly - 1, PAL.SAGE);
            }
            b.outline(PAL.INK);
            frames.push(b);
          }
          list.push({
            name: 'fx_wind_leaf',
            category: cat,
            desc: '6-frame tumbling forest leaf drifting along a wind curve.',
            frameDurationMs: 120,
            frames
          });
        }

        // 49. fx_dust_mote (32x32, 5 frames, 160ms)
        {
          const frames = [];
          const motes = [
            [8, 22, 0], [16, 15, 2], [23, 24, 1], [12, 9, 3]
          ];
          for (let f = 0; f < 5; f++) {
            const b = new PixelBuffer(32, 32);
            for (const [mx, my, phase] of motes) {
              const y = my - f;
              const x = mx + Math.round(Math.sin((f + phase) * 1.3));
              const bright = (f + phase) % 3 === 0;
              b.set(x, y, bright ? PAL.STRAW_HI : PAL.STRAW);
              if (bright) {
                b.set(x - 1, y, PAL.STRAW_SH);
                b.set(x + 1, y, PAL.STRAW_SH);
                b.set(x, y - 1, PAL.STRAW_SH);
                b.set(x, y + 1, PAL.STRAW_SH);
              }
            }
            frames.push(b);
          }
          list.push({
            name: 'fx_dust_mote',
            category: cat,
            desc: '5-frame ambient sunlit dust motes rising and shimmering gently.',
            frameDurationMs: 160,
            frames
          });
        }

        // 50. fx_incense_smoke (32x48, 6 frames, 140ms)
        {
          const frames = [];
          for (let f = 0; f < 6; f++) {
            const b = new PixelBuffer(32, 48);
            const phase = (f / 6) * Math.PI * 2;
            for (let y = 43; y >= 6; y--) {
              const t = (43 - y) / 37; // 0 at bottom, 1 at top
              const sway = Math.round(Math.sin(t * 5.2 - phase) * (1.2 + t * 3.2));
              const cx = 16 + sway;
              if (t < 0.35) {
                b.set(cx, y, PAL.STRAW);
                b.set(cx + 1, y, PAL.STONE_HI);
              } else if (t < 0.72) {
                if (y % 2 === 0 || t < 0.55) {
                  b.set(cx, y, PAL.STONE_TOP);
                  b.set(cx - 1, y, PAL.STONE_HI);
                  b.set(cx + 1, y, PAL.SLATE);
                }
              } else {
                if ((y + f) % 3 === 0) {
                  b.set(cx, y, PAL.STONE_HI);
                } else if ((y + f) % 4 === 1) {
                  b.set(cx + 1, y, PAL.SLATE);
                }
              }
            }
            frames.push(b);
          }
          list.push({
            name: 'fx_incense_smoke',
            category: cat,
            desc: '6-frame looping incense smoke wisp curling upward and dissipating.',
            frameDurationMs: 140,
            frames
          });
        }

        // 51. fx_lantern_flame (16x24, 4 frames, 100ms)
        {
          const frames = [];
          const shapes = [
            { tipX: 8, tipY: 4, rx: 3, ry: 5 },
            { tipX: 7, tipY: 3, rx: 3, ry: 6 },
            { tipX: 8, tipY: 5, rx: 4, ry: 5 },
            { tipX: 9, tipY: 3, rx: 3, ry: 6 }
          ];
          for (const s of shapes) {
            const b = new PixelBuffer(16, 24);
            // Outer warm crimson-amber aura
            b.ellipse(8, 15, s.rx, s.ry, PAL.CRIMSON_HI);
            b.line(8, 12, s.tipX, s.tipY, PAL.CRIMSON_HI);
            // Mid straw-gold body
            b.ellipse(8, 16, s.rx - 1, s.ry - 2, PAL.STRAW);
            b.line(8, 13, s.tipX, s.tipY + 2, PAL.STRAW);
            // Bright inner core
            b.ellipse(8, 17, 1, 2, PAL.STRAW_HI);
            b.set(8, 14, PAL.STRAW_HI);
            frames.push(b);
          }
          list.push({
            name: 'fx_lantern_flame',
            category: cat,
            desc: '4-frame flickering warm candle and lantern flame core.',
            frameDurationMs: 100,
            frames
          });
        }

        // 52. fx_water_drip (16x32, 5 frames, 110ms)
        {
          const frames = [];
          for (let f = 0; f < 5; f++) {
            const b = new PixelBuffer(16, 32);
            if (f === 0) {
              // Forming drop at ceiling
              b.hline(6, 1, 4, PAL.NAVY);
              b.fillRect(7, 2, 2, 3, PAL.STONE_HI);
              b.set(7, 4, PAL.STONE_TOP);
            } else if (f === 1) {
              // Detaching teardrop
              b.vline(7, 6, 5, PAL.STONE_HI);
              b.fillRect(7, 8, 2, 3, PAL.STONE_TOP);
            } else if (f === 2) {
              // Falling droplet
              b.vline(7, 15, 6, PAL.STONE_HI);
              b.fillRect(7, 18, 2, 3, PAL.STONE_TOP);
            } else if (f === 3) {
              // Splash crown on surface
              b.hline(4, 28, 8, PAL.STONE_HI);
              b.line(5, 27, 3, 24, PAL.STONE_TOP);
              b.line(10, 27, 12, 24, PAL.STONE_TOP);
              b.set(7, 25, PAL.STONE_TOP);
            } else {
              // Fading droplets
              b.set(2, 26, PAL.SLATE);
              b.set(13, 26, PAL.SLATE);
              b.hline(5, 29, 6, PAL.NAVY);
            }
            frames.push(b);
          }
          list.push({
            name: 'fx_water_drip',
            category: cat,
            desc: '5-frame cave/eave water droplet forming, falling, and splashing.',
            frameDurationMs: 110,
            frames
          });
        }

        // 53. fx_sakura_petal (32x32, 6 frames, 130ms)
        {
          const frames = [];
          const steps = [
            [14, 4, 0], [18, 9, 1], [20, 14, 2], [15, 19, 1], [11, 23, 0], [13, 27, 2]
          ];
          for (const [px, py, pose] of steps) {
            const b = new PixelBuffer(32, 32);
            if (pose === 0) {
              b.fillRect(px, py, 3, 2, PAL.SAKURA);
              b.set(px, py, PAL.SAKURA_HI);
              b.set(px + 2, py + 1, PAL.SAKURA_SH);
            } else if (pose === 1) {
              b.line(px - 1, py - 1, px + 1, py + 1, PAL.SAKURA_HI);
              b.set(px, py + 1, PAL.SAKURA);
              b.set(px + 1, py, PAL.SAKURA_SH);
            } else {
              b.fillRect(px, py, 2, 3, PAL.SAKURA);
              b.set(px, py, PAL.SAKURA_HI);
              b.set(px + 1, py + 2, PAL.SAKURA_SH);
            }
            b.outline(PAL.INK);
            frames.push(b);
          }
          list.push({
            name: 'fx_sakura_petal',
            category: cat,
            desc: '6-frame cherry blossom petal fluttering side-to-side as it descends.',
            frameDurationMs: 130,
            frames
          });
        }

        return list;
      }

      /* =========================================================================
         3. ASSEMBLE & NORMALIZE ALL 53 SPRITE DEFINITIONS
         ========================================================================= */
      const RAW_SPRITES = [
        ...buildTerrainTiles(),
        ...buildVegetation(),
        ...buildArchitecture(),
        ...buildProps(),
        ...buildEffects()
      ];

      function calculateOpaqueBounds(canvases, width, height) {
        let left = width, top = height, right = -1, bottom = -1;
        for (const canvas of canvases) {
          const context = canvas.getContext("2d", { willReadFrequently: true });
          const pixels = context.getImageData(0, 0, width, height).data;
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              if (pixels[(y * width + x) * 4 + 3] <= 8) continue;
              if (x < left) left = x;
              if (y < top) top = y;
              if (x > right) right = x;
              if (y > bottom) bottom = y;
            }
          }
        }
        if (right < left || bottom < top) return { left: 0, top: 0, right: width, bottom: height, width, height };
        return { left, top, right: right + 1, bottom: bottom + 1, width: right - left + 1, height: bottom - top + 1 };
      }

      const SPRITE_MAP = new Map();
      const SPRITE_LIST = RAW_SPRITES.map((item) => {
        const frameBuffers = item.frames ? item.frames : [item.buf];
        const frameCanvases = frameBuffers.map((fb) => fb.toCanvas());
        const paletteSet = new Set();
        frameBuffers.forEach((fb) => fb.getPalette().forEach((c) => paletteSet.add(c)));

        const width = frameBuffers[0].w;
        const height = frameBuffers[0].h;
        const frameCount = frameCanvases.length;
        const frameDurationMs = item.frameDurationMs || 0;
        const opaqueBounds = calculateOpaqueBounds(frameCanvases, width, height);

        const record = {
          name: item.name,
          category: item.category,
          description: item.desc,
          width,
          height,
          frameCount,
          frameDurationMs,
          fps: frameDurationMs > 0 ? +(1000 / frameDurationMs).toFixed(2) : 0,
          animated: frameCount > 1,
          frames: frameCanvases,
          opaqueBounds,
          palette: Array.from(paletteSet)
        };
        SPRITE_MAP.set(record.name, record);
        return record;
      });

      /* =========================================================================
         4. ATLAS BIN PACKER (CONFIGURABLE MARGIN & SPACING)
         ========================================================================= */
      function packSpriteSheet(options = {}) {
        const margin = Math.max(0, Math.min(32, parseInt(options.margin ?? 2, 10) || 0));
        const spacing = Math.max(0, Math.min(32, parseInt(options.spacing ?? 2, 10) || 0));

        // Flatten all frames for shelf packing
        const items = [];
        for (const sp of SPRITE_LIST) {
          for (let f = 0; f < sp.frameCount; f++) {
            items.push({
              sprite: sp,
              frameIndex: f,
              w: sp.width,
              h: sp.height,
              canvas: sp.frames[f]
            });
          }
        }

        // Sort tallest first for compact shelf packing
        const sorted = items.slice().sort((a, b) => (b.h - a.h) || (b.w - a.w));
        const maxRowWidth = 512;

        let curX = margin;
        let curY = margin;
        let rowHeight = 0;
        let usedWidth = margin;

        for (const entry of sorted) {
          if (curX > margin && curX + entry.w + margin > maxRowWidth) {
            curX = margin;
            curY += rowHeight + spacing;
            rowHeight = 0;
          }
          entry.x = curX;
          entry.y = curY;
          curX += entry.w + spacing;
          if (curX - spacing + margin > usedWidth) {
            usedWidth = curX - spacing + margin;
          }
          if (entry.h > rowHeight) {
            rowHeight = entry.h;
          }
        }

        const totalWidth = Math.max(32, usedWidth);
        const totalHeight = Math.max(32, curY + rowHeight + margin);

        const sheetCanvas = document.createElement('canvas');
        sheetCanvas.width = totalWidth;
        sheetCanvas.height = totalHeight;
        const ctx = sheetCanvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;

        // Group back into per-sprite atlas entries
        const frameLookup = new Map();
        for (const entry of sorted) {
          ctx.drawImage(entry.canvas, entry.x, entry.y);
          const key = `${entry.sprite.name}::${entry.frameIndex}`;
          frameLookup.set(key, entry);
        }

        const atlasSprites = {};
        for (const sp of SPRITE_LIST) {
          const packedFrames = [];
          for (let f = 0; f < sp.frameCount; f++) {
            const p = frameLookup.get(`${sp.name}::${f}`);
            packedFrames.push({
              index: f,
              x: p.x,
              y: p.y,
              width: sp.width,
              height: sp.height,
              durationMs: sp.frameDurationMs
            });
          }
          atlasSprites[sp.name] = {
            name: sp.name,
            category: sp.category,
            x: packedFrames[0].x,
            y: packedFrames[0].y,
            width: sp.width,
            height: sp.height,
            frameCount: sp.frameCount,
            frameDurationMs: sp.frameDurationMs,
            fps: sp.fps,
            frames: packedFrames
          };
        }

        const atlas = {
          meta: {
            app: 'RONIN ASSET LIBRARY',
            version: '1.0.0',
            image: 'ronin-spritesheet.png',
            size: { w: totalWidth, h: totalHeight },
            margin,
            spacing,
            spriteCount: SPRITE_LIST.length,
            totalFrames: items.length
          },
          sprites: atlasSprites
        };

        return { canvas: sheetCanvas, atlas };
      }

      /* =========================================================================
         5. REUSABLE GAME ENGINE API: window.RoninAssetPack
         ========================================================================= */
      window.RoninAssetPack = {
        version: '1.1.0',

        listCategories() {
          return CATEGORIES.slice(1);
        },

        getStats() {
          return {
            spriteCount: SPRITE_LIST.length,
            totalFrames: SPRITE_LIST.reduce((total, sprite) => total + sprite.frameCount, 0)
          };
        },

        listAssets() {
          return SPRITE_LIST.map((s) => s.name);
        },

        getAsset(name) {
          const sp = SPRITE_MAP.get(name);
          if (!sp) return null;
          return {
            name: sp.name,
            category: sp.category,
            width: sp.width,
            height: sp.height,
            frameCount: sp.frameCount,
            frameDurationMs: sp.frameDurationMs,
            fps: sp.fps,
            image: sp.frames[0],
            frames: sp.frames.slice()
          };
        },

        getCategory(categoryName) {
          const norm = String(categoryName || '').trim().toUpperCase();
          if (norm === 'ALL') return SPRITE_LIST.map((s) => this.getAsset(s.name));
          return SPRITE_LIST
            .filter((s) => s.category.toUpperCase() === norm)
            .map((s) => this.getAsset(s.name));
        },

        getSpriteSheet(options = {}) {
          return packSpriteSheet(options);
        },

        getAnimation(name) {
          const sp = SPRITE_MAP.get(name);
          if (!sp) return null;
          return {
            name: sp.name,
            category: sp.category,
            width: sp.width,            height: sp.height,
            frameCount: sp.frameCount,
            frameDurationMs: sp.frameDurationMs,
            fps: sp.fps,
            frames: sp.frames.slice()
          };
        },

        getMetadata(name) {
          const sp = SPRITE_MAP.get(name);
          if (!sp) return null;
          return {
            name: sp.name,
            category: sp.category,
            description: sp.description,
            width: sp.width,
            height: sp.height,
            opaqueBounds: { ...sp.opaqueBounds },
            anchorX: sp.anchorX ?? 0,
            groundAnchorY: sp.groundAnchorY ?? sp.opaqueBounds.bottom,
            topSurfaceY: sp.topSurfaceY ?? null,
            artVersion: sp.artVersion || "1.x",
            animated: sp.animated,
            frameCount: sp.frameCount,
            frameDurationMs: sp.frameDurationMs,
            fps: sp.fps,
            palette: sp.palette.slice()
          };
        },

        drawAsset(ctx, name, x, y, scale = 1, options = {}) {
          const sp = SPRITE_MAP.get(name);
          if (!sp || !ctx || !Number.isFinite(x) || !Number.isFinite(y)) return false;
          const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
          const requestedFrame = Number.isFinite(options.frame) ? Math.floor(options.frame) : 0;
          const frameIdx = mod(requestedFrame, sp.frameCount);
          const img = sp.frames[frameIdx];
          const dw = sp.width * safeScale;
          const dh = sp.height * safeScale;

          ctx.save();
          ctx.imageSmoothingEnabled = false;
          if (options.flipX) {
            ctx.translate(Math.round(x + dw), Math.round(y));
            ctx.scale(-1, 1);
            ctx.drawImage(img, 0, 0, dw, dh);
          } else {
            ctx.drawImage(img, Math.round(x), Math.round(y), dw, dh);
          }
          ctx.restore();
          return true;
        }
      };

      Object.defineProperty(window.RoninAssetPack, '__editorInternals', {
        enumerable: false,
        configurable: false,
        value: Object.freeze({
          PAL,
          PixelBuffer,
          CATEGORIES,
          SPRITE_LIST,
          SPRITE_MAP,
          packSpriteSheet,
          mod
        })
      });
    })(window);