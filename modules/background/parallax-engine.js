(function (global) {
      "use strict";

      /* =======================================================================
         1. STRICT FEUDAL JAPAN TWILIGHT COLOR PALETTE
            Zero cyan, zero neon, zero smooth gradients.
            Every tone aligns with the wandering samurai world aesthetic.
         ======================================================================= */
      const PALETTE = {
        // Deep night & twilight sky / deep shadows
        VOID_NAVY:      "#0c101c",
        NIGHT_INDIGO:   "#13192b",
        TWILIGHT_BLUE:  "#1e2d4a",
        SLATE_BLUE:     "#273b61",

        // Bluish-grey stone, temple roof tiles & atmospheric mist
        STONE_DARK:     "#343d4f",
        STONE_MID:      "#4c5569",
        STONE_LIGHT:    "#68738a",

        // Aged wood, cedar bark, straw & moonlight highlights
        WOOD_DEEP:      "#2a2118",
        WOOD_DARK:      "#473826",
        WOOD_AGED:      "#7d6644",
        STRAW_PALE:     "#c7aa7b",

        // Dark crimson shrine accents & subtle lantern glow (no cyan!)
        CRIMSON_DARK:   "#69141d",
        CRIMSON_MID:    "#941e2a",
        EMBER_WARM:     "#c45c33",

        // Aged bronze ornaments & lantern fittings
        BRONZE_DARK:    "#5c3f21",
        BRONZE_AGED:    "#9e6e3c"
      };

      /* =======================================================================
         2. ORDERED BAYER DITHERING & PIXEL-BUFFER ENGINE
            Enables crisp pixel clusters, dithered transitions, and authentic
            retro pixel-art shading without vector gradients.
         ======================================================================= */
      const BAYER_4X4 = [
        [ 0,  8,  2, 10],
        [12,  4, 14,  6],
        [ 3, 11,  1,  9],
        [15,  7, 13,  5]
      ];

      /**
       * Converts a hex string (#rrggbb) into a 32-bit little-endian ABGR integer
       * for fast direct ImageData manipulation.
       */
      function hexToUint32(hex) {
        const clean = hex.replace("#", "");
        const r = parseInt(clean.substring(0, 2), 16);
        const g = parseInt(clean.substring(2, 4), 16);
        const b = parseInt(clean.substring(4, 6), 16);
        return (255 << 24) | (b << 16) | (g << 8) | r;
      }

      const C32 = {};
      Object.keys(PALETTE).forEach((k) => {
        C32[k] = hexToUint32(PALETTE[k]);
      });

      /**
       * Deterministic Mulberry32 PRNG for repeatable organic pixel clusters.
       */
      function createRng(seed) {
        let a = seed >>> 0;
        return function () {
          a |= 0;
          a = (a + 0x6D2B79F5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }

      /**
       * Periodic 1D hash noise so patterns wrap seamlessly across tileW.
       */
      function periodicNoise1D(x, period, seed) {
        const scaled = (((x % period) + period) % period) / period;
        const segments = Math.max(4, Math.floor(period / 16));
        const pos = scaled * segments;
        const i0 = Math.floor(pos) % segments;
        const i1 = (i0 + 1) % segments;
        const frac = pos - Math.floor(pos);
        const smooth = frac * frac * (3 - 2 * frac);

        const hash = (idx) => {
          let n = (idx * 374761393 + seed * 668265263) | 0;
          n = (n ^ (n >> 13)) * 1274126177;
          return ((n ^ (n >> 16)) >>> 0) / 4294967296;
        };

        return hash(i0) * (1 - smooth) + hash(i1) * smooth;
      }

      /**
       * Offscreen pixel surface wrapper providing crisp integer pixel ops,
       * Bayer dithering, organic pixel-cluster foliage, and seamless X wrapping.
       */
      class PixelSurface {
        constructor(width, height, wrapX = true) {
          this.width = width;
          this.height = height;
          this.wrapX = wrapX;
          this.canvas = document.createElement("canvas");
          this.canvas.width = width;
          this.canvas.height = height;
          this.ctx = this.canvas.getContext("2d");
          this.ctx.imageSmoothingEnabled = false;
          this.imgData = this.ctx.createImageData(width, height);
          this.pixels = new Uint32Array(this.imgData.data.buffer);
        }

        commit() {
          this.ctx.putImageData(this.imgData, 0, 0);
        }

        normX(x) {
          x = Math.floor(x);
          if (!this.wrapX) return x;
          return ((x % this.width) + this.width) % this.width;
        }

        px(x, y, col32) {
          y = Math.floor(y);
          if (y < 0 || y >= this.height) return;
          x = Math.floor(x);
          if (this.wrapX) {
            x = ((x % this.width) + this.width) % this.width;
          } else if (x < 0 || x >= this.width) {
            return;
          }
          this.pixels[y * this.width + x] = col32;
        }

        getPx(x, y) {
          y = Math.floor(y);
          if (y < 0 || y >= this.height) return 0;
          x = Math.floor(x);
          if (this.wrapX) {
            x = ((x % this.width) + this.width) % this.width;
          } else if (x < 0 || x >= this.width) {
            return 0;
          }
          return this.pixels[y * this.width + x];
        }

        rect(x, y, w, h, col32) {
          const x0 = Math.floor(x);
          const y0 = Math.floor(y);
          const x1 = Math.floor(x + w);
          const y1 = Math.floor(y + h);
          for (let py = y0; py < y1; py++) {
            if (py < 0 || py >= this.height) continue;
            for (let px = x0; px < x1; px++) {
              this.px(px, py, col32);
            }
          }
        }

        /**
         * Fills a rectangle using 4x4 ordered Bayer dithering between colA and colB
         * based on normalized vertical progress t in [0, 1].
         */
        ditherBandV(x, y, w, h, colA, colB, power = 1.0) {
          const x0 = Math.floor(x);
          const y0 = Math.floor(y);
          const x1 = Math.floor(x + w);
          const y1 = Math.floor(y + h);
          const span = Math.max(1, y1 - y0);

          for (let py = y0; py < y1; py++) {
            if (py < 0 || py >= this.height) continue;
            const t = Math.pow((py - y0) / span, power);
            const threshold = t * 16;
            const by = ((py % 4) + 4) % 4;
            for (let px = x0; px < x1; px++) {
              const bx = ((px % 4) + 4) % 4;
              const col = BAYER_4X4[by][bx] < threshold ? colB : colA;
              this.px(px, py, col);
            }
          }
        }

        /**
         * Draws a jagged, pixel-clustered organic mass (foliage bough, boulder,
         * mist cloud, or moss patch) with directional top-left moonlit highlights
         * and bottom-right shadow clusters. Never produces smooth geometric ovals.
         */
        pixelCluster(cx, cy, rx, ry, seed, paletteSet) {
          const rng = createRng(seed);
          const lobes = 5 + Math.floor(rng() * 4);
          const lobeData = [];
          for (let i = 0; i < lobes; i++) {
            const ang = (i / lobes) * Math.PI * 2 + rng() * 0.6;
            lobeData.push({
              ox: Math.cos(ang) * rx * (0.28 + rng() * 0.35),
              oy: Math.sin(ang) * ry * (0.25 + rng() * 0.35),
              lrx: rx * (0.48 + rng() * 0.38),
              lry: ry * (0.45 + rng() * 0.38)
            });
          }

          const minX = Math.floor(cx - rx * 1.45);
          const maxX = Math.ceil(cx + rx * 1.45);
          const minY = Math.floor(cy - ry * 1.45);
          const maxY = Math.ceil(cy + ry * 1.45);

          for (let py = minY; py <= maxY; py++) {
            if (py < 0 || py >= this.height) continue;
            for (let px = minX; px <= maxX; px++) {
              // Quantize slightly in 2px micro-clusters for chunky pixel texture
              const qx = px;
              const qy = py;

              let minField = 999;
              for (let i = 0; i < lobeData.length; i++) {
                const l = lobeData[i];
                const dx = (qx - (cx + l.ox)) / l.lrx;
                const dy = (qy - (cy + l.oy)) / l.lry;
                const d = dx * dx + dy * dy;
                if (d < minField) minField = d;
              }

              // Pixel-stepped edge perturbation
              const edgeJitter =
                (periodicNoise1D(px * 3 + py * 5, 256, seed) - 0.5) * 0.42 +
                (((px * 73856093) ^ (py * 19349663) ^ seed) & 3) * 0.06;

              if (minField + edgeJitter <= 1.0) {
                // Determine directional shading (light source from upper-left)
                const nx = (px - cx) / Math.max(1, rx);
                const ny = (py - cy) / Math.max(1, ry);
                const shadeScore = nx * 0.45 + ny * 0.75 + edgeJitter * 0.6;

                let chosenColor = paletteSet.mid;
                if (shadeScore < -0.32 && paletteSet.highlight) {
                  chosenColor = paletteSet.highlight;
                } else if (shadeScore < -0.05 && paletteSet.light) {
                  chosenColor = paletteSet.light;
                } else if (shadeScore > 0.36 && paletteSet.deep) {
                  chosenColor = paletteSet.deep;
                } else if (shadeScore > 0.14 && paletteSet.dark) {
                  chosenColor = paletteSet.dark;
                }
                this.px(px, py, chosenColor);
              }
            }
          }
        }
      }

      /* =======================================================================
         3. SCENE CONFIGURATION & LAYER DEFINITIONS
            Logical height = 270px (16:9 pixel-art standard).
            Tile width = 1536px for wide, non-repetitive, seamless horizontal loops.
         ======================================================================= */
      const LOGICAL_HEIGHT = 270;
      const TILE_WIDTH = 1536;
      const DAY_CYCLE_SECONDS = 540;
      const SKY_KEYFRAMES = [
        { at: 0.00, top: "#0b1425", mid: "#17253e", horizon: "#29374f", glow: "#39445b", daylight: 0.00, warmth: 0.10 },
        { at: 0.13, top: "#25233d", mid: "#5a4058", horizon: "#c27b69", glow: "#e5a078", daylight: 0.16, warmth: 0.95 },
        { at: 0.25, top: "#4f7898", mid: "#8eacb5", horizon: "#d9b68f", glow: "#efbd91", daylight: 0.62, warmth: 0.62 },
        { at: 0.40, top: "#4b91bf", mid: "#8fb9ca", horizon: "#d5d4c4", glow: "#e9dfc5", daylight: 0.98, warmth: 0.22 },
        { at: 0.58, top: "#4b83aa", mid: "#86aab8", horizon: "#d1c2a8", glow: "#e2c6a0", daylight: 0.86, warmth: 0.42 },
        { at: 0.70, top: "#536a88", mid: "#a36e68", horizon: "#e2a071", glow: "#f2b17c", daylight: 0.55, warmth: 0.96 },
        { at: 0.80, top: "#303452", mid: "#765168", horizon: "#c77c68", glow: "#e5a080", daylight: 0.22, warmth: 0.96 },
        { at: 0.89, top: "#111b32", mid: "#293149", horizon: "#5c5065", glow: "#786074", daylight: 0.04, warmth: 0.30 },
        { at: 1.00, top: "#0b1425", mid: "#17253e", horizon: "#29374f", glow: "#39445b", daylight: 0.00, warmth: 0.10 }
      ];
      function hexRgb(hex) {
        const value = String(hex).replace("#", "");
        return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
      }
      function blendHex(a, b, amount) {
        const t = Math.max(0, Math.min(1, amount)), ca = hexRgb(a), cb = hexRgb(b);
        return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, "0")).join("");
      }
      function colorRgba(hex, alpha) {
        const [r, g, b] = hexRgb(hex);
        return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
      }
      function smoothStep(t) {
        const x = Math.max(0, Math.min(1, t));
        return x * x * (3 - 2 * x);
      }

      // The near path and its ground-attached dressing are part of the playable
      // world plane. They must move at the same rate as the gameplay camera;
      // otherwise crates, posts and the floor visibly slide against each other.
      const DEFAULT_LAYER_SPEEDS = Object.freeze({
        sky:           0.00,
        clouds:        0.05,
        far:           0.12,
        distantForest: 0.25,
        midground:     0.45,
        near:          1.00,
        foreground:    1.00
      });

      const LAYER_ORDER = [
        "sky",
        "clouds",
        "far",
        "distantForest",
        "midground",
        "near",
        "foreground"
      ];

      /* =======================================================================
         4. PROCEDURAL PIXEL-ART LAYER GENERATORS
         ======================================================================= */

      /**
       * LAYER 1: SKY (Speed: 0.00)
       * Deep nocturnal/twilight sky (#0c101c -> #273b61) with ordered Bayer
       * dithering bands, a veiled pale crescent moon (#c7aa7b / #4c5569),
       * crisp pixel stars, and stratified nocturnal pixel clouds.
       */
      function buildSkyLayer() {
        // Runtime draws the sky as a smooth gradient; this transparent layer
        // contains only stars so they can fade naturally with daylight.
        const surf = new PixelSurface(TILE_WIDTH, LOGICAL_HEIGHT, true);
        const rng = createRng(104729);
        for (let i = 0; i < 165; i++) {
          const sx = Math.floor(rng() * TILE_WIDTH);
          const sy = Math.floor(rng() * 125);
          const bright = rng();
          if (bright > 0.92) {
            surf.px(sx, sy, C32.STRAW_PALE);
            surf.px(sx - 1, sy, C32.STONE_LIGHT);
            surf.px(sx + 1, sy, C32.STONE_LIGHT);
            surf.px(sx, sy - 1, C32.STONE_LIGHT);
            surf.px(sx, sy + 1, C32.STONE_LIGHT);
          } else if (bright > 0.55) surf.px(sx, sy, C32.STONE_LIGHT);
          else surf.px(sx, sy, C32.STONE_MID);
        }
        surf.commit();
        return surf;
      }

      function buildCloudLayer() {
        const surf = new PixelSurface(TILE_WIDTH, LOGICAL_HEIGHT, true);
        // Stratified pixel-cluster twilight clouds
        const cloudSpecs = [
          { x: 90,  y: 44, w: 120, h: 10 },
          { x: 270, y: 62, w: 145, h: 9 },  // Wispy cloud crossing lower moon
          { x: 520, y: 38, w: 160, h: 12 },
          { x: 780, y: 72, w: 190, h: 14 },
          { x: 1040, y: 48, w: 150, h: 11 },
          { x: 1320, y: 66, w: 175, h: 13 },
          { x: 190, y: 112, w: 210, h: 15 },
          { x: 650, y: 122, w: 240, h: 16 },
          { x: 1150, y: 116, w: 220, h: 14 }
        ];
        
        cloudSpecs.forEach((c, idx) => {
          const steps = Math.floor(c.w / 10);
          for (let s = 0; s < steps; s++) {
            const norm = s / steps;
            const taper = Math.sin(norm * Math.PI);
            const rx = 8 + taper * 14;
            const ry = 2 + taper * (c.h * 0.55);
            const cx = c.x + s * 10;
            const cy = c.y + Math.sin(norm * 6 + idx) * 2;
            surf.pixelCluster(cx, cy, rx, ry, 7000 + idx * 97 + s, {
              highlight: C32.STONE_MID,
              light: C32.SLATE_BLUE,
              mid: C32.TWILIGHT_BLUE,
              dark: C32.NIGHT_INDIGO,
              deep: C32.NIGHT_INDIGO
            });
          }
        });
        
        
        surf.commit();
        return surf;
      }

      /**
       * LAYER 3: FAR (Speed: 0.12)
       * Distant Japanese mountain ranges with atmospheric perspective.
       */
      function buildFarMountainsLayer() {
        const surf = new PixelSurface(TILE_WIDTH, LOGICAL_HEIGHT, true);

        // Two overlapping mountain ridges (back ridge paler/mistier, front ridge deeper)
        const backRidgeY = new Int32Array(TILE_WIDTH);
        const frontRidgeY = new Int32Array(TILE_WIDTH);

        for (let x = 0; x < TILE_WIDTH; x++) {
          const t = (x / TILE_WIDTH) * Math.PI * 2;
          // Periodic harmonic sum for jagged alpine silhouettes
          const hBack =
            116 -
            Math.sin(t * 2 + 0.4) * 24 -
            Math.cos(t * 5 - 0.8) * 14 -
            Math.abs(Math.sin(t * 9 + 1.1)) * 9 -
            (periodicNoise1D(x, TILE_WIDTH, 202) - 0.5) * 8;
          backRidgeY[x] = Math.floor(hBack);

          const hFront =
            138 -
            Math.cos(t * 3 - 0.3) * 22 -
            Math.sin(t * 6 + 1.2) * 13 -
            Math.abs(Math.cos(t * 11 - 0.5)) * 8 -
            (periodicNoise1D(x, TILE_WIDTH, 309) - 0.5) * 7;
          frontRidgeY[x] = Math.floor(hFront);
        }

        // Render Back Mountain Range
        for (let x = 0; x < TILE_WIDTH; x++) {
          const topY = backRidgeY[x];
          const slope = backRidgeY[(x + 2) % TILE_WIDTH] - backRidgeY[(x - 2 + TILE_WIDTH) % TILE_WIDTH];
          for (let y = topY; y < 230; y++) {
            const depth = y - topY;
            const by = y & 3;
            const bx = x & 3;

            if (depth < 3 && slope > 0) {
              // Moonlit ridge rim
              surf.px(x, y, C32.STONE_MID);
            } else if (slope > 1 && depth < 26) {
              surf.px(x, y, BAYER_4X4[by][bx] < 10 ? C32.SLATE_BLUE : C32.STONE_DARK);
            } else if (y > 145) {
              // Valley mist dither
              const mistT = Math.min(1, (y - 145) / 45);
              surf.px(x, y, BAYER_4X4[by][bx] < mistT * 14 ? C32.STONE_DARK : C32.SLATE_BLUE);
            } else {
              surf.px(x, y, C32.SLATE_BLUE);
            }
          }
        }

        // Tiny distant mountain pagoda silhouette perched on a peak near x = 490
        const peakX = 490;
        const peakY = backRidgeY[peakX];
        // Pagoda base & 3 tiny stepped tiers
        surf.rect(peakX - 5, peakY - 4, 11, 5, C32.TWILIGHT_BLUE);
        surf.rect(peakX - 8, peakY - 6, 17, 2, C32.TWILIGHT_BLUE);
        surf.rect(peakX - 4, peakY - 9, 9, 3, C32.TWILIGHT_BLUE);
        surf.rect(peakX - 7, peakY - 11, 15, 2, C32.TWILIGHT_BLUE);
        surf.rect(peakX - 3, peakY - 14, 7, 3, C32.TWILIGHT_BLUE);
        surf.rect(peakX - 5, peakY - 16, 11, 2, C32.TWILIGHT_BLUE);
        // Spire (sorin)
        surf.rect(peakX, peakY - 21, 1, 5, C32.STONE_MID);

        // Render Front Mountain Range (closer atmospheric layer)
        for (let x = 0; x < TILE_WIDTH; x++) {
          const topY = frontRidgeY[x];
          const slope = frontRidgeY[(x + 2) % TILE_WIDTH] - frontRidgeY[(x - 2 + TILE_WIDTH) % TILE_WIDTH];
          for (let y = topY; y < 235; y++) {
            const depth = y - topY;
            const by = y & 3;
            const bx = x & 3;

            if (depth < 2 && slope >= 0) {
              surf.px(x, y, C32.SLATE_BLUE);
            } else if (slope > 1 && depth < 22) {
              surf.px(x, y, C32.SLATE_BLUE);
            } else if (y > 165) {
              const mistT = Math.min(1, (y - 165) / 40);
              surf.px(x, y, BAYER_4X4[by][bx] < mistT * 13 ? C32.SLATE_BLUE : C32.TWILIGHT_BLUE);
            } else {
              surf.px(x, y, C32.TWILIGHT_BLUE);
            }
          }
        }

        surf.commit();
        return surf;
      }

      /**
       * Helper: Draws a traditional Japanese Cedar (Sugi) silhouette or detailed tree
       * with layered horizontal boughs and conical needle clusters.
       */
      function drawJapaneseCedar(surf, baseX, baseY, height, maxRadius, seed, palette, drawBarkDetail = false) {
        const rng = createRng(seed);
        const topY = baseY - height;
        const trunkW = Math.max(2, Math.round(maxRadius * 0.22));

        // Central trunk
        for (let y = topY + Math.floor(height * 0.12); y <= baseY; y++) {
          const progress = (y - topY) / height;
          const flare = progress > 0.85 ? Math.floor((progress - 0.85) * 18) : 0;
          const w = trunkW + flare;
          const halfW = Math.floor(w / 2);

          for (let dx = -halfW; dx <= halfW; dx++) {
            let col = palette.trunkMid || palette.mid;
            if (drawBarkDetail) {
              if (dx === -halfW) {
                col = palette.barkLight || palette.light;
              } else if (dx >= halfW - 1) {
                col = palette.trunkDeep || palette.deep;
              } else if (((y + dx * 3 + seed) & 7) === 0) {
                col = palette.trunkDeep || palette.deep;
              }
            }
            surf.px(baseX + dx, y, col);
          }
        }

        // Spire crown
        surf.pixelCluster(baseX, topY + 4, Math.max(3, maxRadius * 0.22), 6, seed + 1, palette);

        // Tiered drooping cedar boughs from top to 76% down the trunk
        const tiers = Math.max(5, Math.floor(height / 14));
        for (let t = 0; t < tiers; t++) {
          const frac = (t + 0.5) / tiers;
          const tierY = Math.floor(topY + 8 + frac * (height * 0.72));
          // Conical envelope with natural organic irregularity
          const tierRadius = maxRadius * (0.28 + Math.pow(frac, 0.78) * 0.78) * (0.86 + rng() * 0.28);

          // Center bough cluster
          surf.pixelCluster(
            baseX + (rng() - 0.5) * 3,
            tierY,
            tierRadius * 0.55,
            4 + frac * 3.5,
            seed + t * 17 + 3,
            palette
          );

          // Left & right drooping side branches
          const sideSpread = tierRadius * 0.62;
          surf.pixelCluster(
            baseX - sideSpread,
            tierY + 2 + rng() * 2,
            tierRadius * 0.48,
            3.5 + frac * 3,
            seed + t * 17 + 7,
            palette
          );
          surf.pixelCluster(
            baseX + sideSpread,
            tierY + 2 + rng() * 2,
            tierRadius * 0.48,
            3.5 + frac * 3,
            seed + t * 17 + 11,
            palette
          );
        }
      }

      /**
       * Helper: Draws a traditional Japanese curved tiled roof (Irimoya / Kawara)
       * with upturned eaves, ridge cap, tile striations, and bronze finials.
       */
      function drawTempleRoof(surf, centerX, eaveY, halfWidth, height, isForegroundStyle = true) {
        const ridgeHalfW = Math.floor(halfWidth * 0.56);

        // Build roof silhouette row by row with concave Japanese roof curve
        for (let dy = 0; dy <= height; dy++) {
          const t = dy / height; // 0 at ridge, 1 at eaves
          // Concave sweeping curve (steep near top, flaring outward at eaves)
          const curve = Math.pow(t, 1.45);
          const curHalfW = Math.floor(ridgeHalfW + (halfWidth - ridgeHalfW) * curve);
          // Slight upward kick at the very tips of the eaves
          const tipLift = t > 0.84 ? Math.floor(((t - 0.84) / 0.16) * 4) : 0;
          const drawY = eaveY - height + dy - tipLift;

          for (let dx = -curHalfW; dx <= curHalfW; dx++) {
            const x = centerX + dx;
            let col = isForegroundStyle ? C32.SLATE_BLUE : C32.TWILIGHT_BLUE;

            if (dy < 3) {
              // Main ridge beam (omune)
              col = isForegroundStyle ? C32.STONE_MID : C32.SLATE_BLUE;
            } else if (Math.abs(dx) >= curHalfW - 2) {
              // Moonlit eave border
              col = isForegroundStyle ? C32.STONE_LIGHT : C32.STONE_MID;
            } else if (dy >= height - 2) {
              // Dark underside shadow under eaves
              col = C32.NIGHT_INDIGO;
            } else if (isForegroundStyle) {
              // Vertical kawara roof tile ribs
              const rib = ((dx % 5) + 5) % 5;
              if (rib === 0) {
                col = C32.NIGHT_INDIGO;
              } else if (rib === 1 && dx < 0) {
                col = C32.STONE_MID;
              } else if (dy % 6 === 0) {
                col = C32.STONE_DARK;
              }
            }

            surf.px(x, drawY, col);
          }
        }

        // Ridge ornament finials (Shachihoko / Onigawara in aged bronze)
        if (isForegroundStyle) {
          const ridgeY = eaveY - height;
          surf.rect(centerX - ridgeHalfW - 2, ridgeY - 1, ridgeHalfW * 2 + 5, 3, C32.STONE_MID);
          // Left & right bronze roof-ridge ornaments
          [-ridgeHalfW - 1, ridgeHalfW + 1].forEach((ox) => {
            surf.rect(centerX + ox - 1, ridgeY - 5, 3, 5, C32.BRONZE_AGED);
            surf.px(centerX + ox, ridgeY - 6, C32.STRAW_PALE);
            surf.px(centerX + ox + (ox < 0 ? -1 : 1), ridgeY - 4, C32.BRONZE_DARK);
          });
        }
      }

      /**
       * LAYER 3: DISTANT FOREST (Speed: 0.18)
       * Multi-tiered misty forest silhouettes (#13192b, #1e2d4a, #273b61) with
       * distant temple rooftops peeking through valley mist.
       */
      function buildDistantForestLayer() {
        const surf = new PixelSurface(TILE_WIDTH, LOGICAL_HEIGHT, true);
        const rng = createRng(4481);

        // Far canopy treeline base
        for (let x = 0; x < TILE_WIDTH; x++) {
          const t = (x / TILE_WIDTH) * Math.PI * 2;
          const topY = Math.floor(
            154 -
            Math.sin(t * 4 + 0.7) * 10 -
            Math.cos(t * 9 - 0.4) * 7 -
            periodicNoise1D(x, TILE_WIDTH, 512) * 10
          );
          for (let y = topY; y < 240; y++) {
            surf.px(x, y, C32.TWILIGHT_BLUE);
          }
        }

        // Distant temple roofs emerging above the misty forest at x = 680 and x = 1190
        drawTempleRoof(surf, 680, 152, 34, 13, false);
        surf.rect(656, 152, 48, 12, C32.NIGHT_INDIGO);
        drawTempleRoof(surf, 680, 162, 42, 11, false);

        drawTempleRoof(surf, 1190, 158, 28, 11, false);
        surf.rect(1170, 158, 40, 10, C32.NIGHT_INDIGO);

        // Array of distant cedar silhouettes
        const farCedarPalette = {
          highlight: C32.STONE_DARK,
          light:     C32.SLATE_BLUE,
          mid:       C32.TWILIGHT_BLUE,
          dark:      C32.NIGHT_INDIGO,
          deep:      C32.NIGHT_INDIGO
        };

        for (let i = 0; i < 42; i++) {
          const tx = Math.floor((i / 42) * TILE_WIDTH + (rng() - 0.5) * 18);
          const th = 55 + Math.floor(rng() * 48);
          const tr = 12 + Math.floor(rng() * 10);
          drawJapaneseCedar(surf, tx, 228, th, tr, 900 + i * 31, farCedarPalette, false);
        }

        // Low dithered mist band separating distant forest from midground
        surf.ditherBandV(0, 186, TILE_WIDTH, 26, C32.TWILIGHT_BLUE, C32.SLATE_BLUE, 1.1);
        surf.rect(0, 212, TILE_WIDTH, 32, C32.NIGHT_INDIGO);

        surf.commit();
        return surf;
      }

      /**
       * Helper: Draws the Ancient Weathered Torii Gate (Landmark A)
       * Constructed from dark crimson weathered timber (#69141d, #941e2a),
       * exposed aged wood (#7d6644, #473826), and mossy stone pedestals (#4c5569).
       */
      function drawAncientTorii(surf, centerX, groundY) {
        const pillarOffset = 28;
        const pillarH = 74;
        const topY = groundY - pillarH;

        // Stone pedestals (Kamebara) at base of pillars
        [-pillarOffset, pillarOffset].forEach((ox) => {
          const px = centerX + ox;
          surf.rect(px - 6, groundY - 12, 12, 12, C32.STONE_DARK);
          surf.rect(px - 5, groundY - 14, 10, 3, C32.STONE_MID);
          surf.px(px - 5, groundY - 14, C32.STONE_LIGHT);
          surf.px(px - 4, groundY - 14, C32.STONE_LIGHT);
        });

        // Main vertical pillars (Hashira) with slight weathered lean & peeled paint
        [-pillarOffset, pillarOffset].forEach((ox, idx) => {
          const px = centerX + ox;
          for (let y = topY + 6; y < groundY - 14; y++) {
            const lean = idx === 0 ? Math.floor((groundY - y) * 0.02) : 0;
            const x0 = px - 3 + lean;
            // Left rim light, crimson body, right dark shadow, exposed aged wood patches
            surf.px(x0, y, C32.CRIMSON_MID);
            surf.px(x0 + 1, y, C32.CRIMSON_MID);
            surf.px(x0 + 2, y, C32.CRIMSON_DARK);
            surf.px(x0 + 3, y, C32.CRIMSON_DARK);
            surf.px(x0 + 4, y, C32.WOOD_DEEP);

            // Weathered bark/wood exposure patches
            if ((y + idx * 13) % 19 < 4) {
              surf.px(x0 + 1, y, C32.WOOD_AGED);
              surf.px(x0 + 2, y, C32.WOOD_DARK);
            }
          }
        });

        // Lower tie beam (Nuki) passing through pillars with wedges (Kusabi)
        const nukiY = topY + 18;
        surf.rect(centerX - pillarOffset - 11, nukiY, (pillarOffset + 11) * 2, 4, C32.CRIMSON_DARK);
        surf.rect(centerX - pillarOffset - 11, nukiY, (pillarOffset + 11) * 2, 1, C32.CRIMSON_MID);
        // Dark timber wedges
        surf.rect(centerX - pillarOffset - 5, nukiY - 1, 2, 6, C32.WOOD_DEEP);
        surf.rect(centerX - pillarOffset + 4, nukiY - 1, 2, 6, C32.WOOD_DEEP);
        surf.rect(centerX + pillarOffset - 5, nukiY - 1, 2, 6, C32.WOOD_DEEP);
        surf.rect(centerX + pillarOffset + 4, nukiY - 1, 2, 6, C32.WOOD_DEEP);

        // Central strut (Gakuzuka) & weathered wooden plaque
        surf.rect(centerX - 2, topY + 7, 4, 11, C32.CRIMSON_DARK);
        surf.rect(centerX - 4, topY + 9, 8, 8, C32.WOOD_DEEP);
        surf.rect(centerX - 3, topY + 10, 6, 6, C32.WOOD_AGED);

        // Upper curved lintel (Kasagi & Shimaki) with chipped left end
        const lintelHalfW = 46;
        for (let dx = -lintelHalfW; dx <= lintelHalfW; dx++) {
          const distNorm = Math.abs(dx) / lintelHalfW;
          const upwardCurve = Math.floor(Math.pow(distNorm, 2.2) * 6);
          const ly = topY + 4 - upwardCurve;

          // Chipped decay on far-right tip
          if (dx > lintelHalfW - 4 && (dx & 1) === 0) continue;

          surf.px(centerX + dx, ly, C32.STONE_MID); // Moonlit top edge
          surf.px(centerX + dx, ly + 1, C32.CRIMSON_MID);
          surf.px(centerX + dx, ly + 2, C32.CRIMSON_MID);
          surf.px(centerX + dx, ly + 3, C32.CRIMSON_DARK);
          surf.px(centerX + dx, ly + 4, C32.WOOD_DARK);
          surf.px(centerX + dx, ly + 5, C32.WOOD_DEEP);
        }

        // Hanging sacred straw rope (Shimenawa) & crimson/straw paper zigzags (Shide)
        for (let dx = -22; dx <= 22; dx++) {
          const sag = Math.floor((1 - (dx / 22) * (dx / 22)) * 4);
          const sy = nukiY + 4 + sag;
          surf.px(centerX + dx, sy, C32.STRAW_PALE);
          surf.px(centerX + dx, sy + 1, C32.WOOD_AGED);
        }
        [-14, 0, 14].forEach((sx, i) => {
          const sy = nukiY + 8 + (i === 1 ? 1 : 0);
          surf.px(centerX + sx, sy, C32.STRAW_PALE);
          surf.px(centerX + sx + 1, sy + 1, C32.CRIMSON_MID);
          surf.px(centerX + sx, sy + 2, C32.STRAW_PALE);
          surf.px(centerX + sx - 1, sy + 3, C32.CRIMSON_DARK);
        });
      }

      /**
       * Helper: Draws the Abandoned Mountain Temple (Landmark B - Main Focal Point)
       * Features weathered stone foundation & steps, aged timber pillars,
       * tattered shoji lattice doors, double-tiered curved kawara tiled roofs,
       * bronze finials, and tattered crimson banners.
       */
      function drawAbandonedTemple(surf, centerX, groundY) {
        const baseW = 136;
        const halfBase = baseW / 2;
        const foundationH = 18;
        const foundTop = groundY - foundationH;

        // 1. Stone Foundation (Ishigaki) with individual ashlar stone blocks
        surf.rect(centerX - halfBase, foundTop, baseW, foundationH, C32.STONE_DARK);
        surf.rect(centerX - halfBase - 2, foundTop, baseW + 4, 2, C32.STONE_LIGHT);

        for (let row = 0; row < 3; row++) {
          const ry = foundTop + 2 + row * 5;
          const offset = (row % 2) * 7;
          for (let bx = -halfBase + offset; bx < halfBase - 4; bx += 14) {
            surf.rect(centerX + bx, ry, 12, 4, C32.STONE_MID);
            surf.px(centerX + bx, ry, C32.STONE_LIGHT);
            surf.rect(centerX + bx, ry + 4, 13, 1, C32.NIGHT_INDIGO);
          }
        }

        // Central Stone Stairway leading down toward the forest path
        const stairW = 28;
        for (let s = 0; s < 5; s++) {
          const sy = foundTop + s * 4;
          const sw = stairW + s * 2;
          surf.rect(centerX - sw / 2, sy, sw, 2, C32.STONE_LIGHT);
          surf.rect(centerX - sw / 2, sy + 2, sw, 2, C32.STONE_DARK);
        }

        // 2. Wooden Veranda Balustrade (Kōran)
        const wallH = 38;
        const wallTop = foundTop - wallH;
        const hallHalfW = 54;

        surf.rect(centerX - halfBase + 2, foundTop - 7, baseW - 4, 2, C32.WOOD_AGED);
        surf.rect(centerX - halfBase + 2, foundTop - 3, baseW - 4, 2, C32.WOOD_DARK);
        for (let px = -halfBase + 6; px <= halfBase - 6; px += 12) {
          surf.rect(centerX + px, foundTop - 9, 2, 9, C32.WOOD_AGED);
          surf.px(centerX + px, foundTop - 10, C32.BRONZE_AGED);
        }

        // 3. Temple Main Hall Walls, Shoji Lattice & Dark Interior Shadow
        surf.rect(centerX - hallHalfW, wallTop, hallHalfW * 2, wallH, C32.WOOD_DEEP);

        // Shoji sliding screens (partially broken/weathered)
        [-32, -12, 12, 32].forEach((sx, idx) => {
          const panelW = 14;
          const panelH = 26;
          const py = foundTop - panelH - 1;
          surf.rect(centerX + sx - panelW / 2, py, panelW, panelH, C32.WOOD_DARK);
          // Pale aged paper panes with missing/torn dark holes
          for (let gx = 0; gx < 3; gx++) {
            for (let gy = 0; gy < 5; gy++) {
              const isTorn = (idx === 1 && gy === 2 && gx === 1) || (idx === 2 && gy === 3);
              const paneCol = isTorn ? C32.VOID_NAVY : C32.STRAW_PALE;
              surf.rect(
                centerX + sx - panelW / 2 + 2 + gx * 4,
                py + 2 + gy * 5,
                2,
                3,
                paneCol
              );
            }
          }
        });

        // Heavy vertical wooden pillars
        [-52, -22, 0, 22, 52].forEach((px) => {
          surf.rect(centerX + px - 2, wallTop, 4, wallH, C32.WOOD_DARK);
          surf.rect(centerX + px - 2, wallTop, 1, wallH, C32.WOOD_AGED);
        });

        // 4. Lower Sweeping Temple Roof (Mokoshi / Lower Eaves)
        drawTempleRoof(surf, centerX, wallTop + 3, 76, 17, true);

        // 5. Upper Clerestory & Grand Main Roof
        const upperTop = wallTop - 24;
        surf.rect(centerX - 38, upperTop, 76, 14, C32.WOOD_DEEP);
        [-34, -12, 12, 34].forEach((px) => {
          surf.rect(centerX + px - 1, upperTop, 3, 14, C32.WOOD_AGED);
        });
        drawTempleRoof(surf, centerX, upperTop + 2, 62, 22, true);

        // 6. Tattered Dark Crimson Shrine Banners hanging from eaves
        [-62, 62].forEach((bx, bIdx) => {
          const banTop = wallTop + 4;
          const banLen = 19 + bIdx * 3;
          for (let y = 0; y < banLen; y++) {
            const sway = Math.floor(Math.sin(y * 0.25 + bIdx) * 1.2);
            const w = y > banLen - 4 ? 2 : 4;
            surf.rect(centerX + bx - 2 + sway, banTop + y, w, 1, C32.CRIMSON_DARK);
            if (y % 2 === 0) {
              surf.px(centerX + bx - 2 + sway, banTop + y, C32.CRIMSON_MID);
            }
          }
        });

        // 7. Hanging Aged-Bronze Temple Lanterns under eaves with warm crimson-amber glow
        [-42, 42].forEach((lx) => {
          const ly = wallTop + 4;
          surf.px(centerX + lx, ly, C32.BRONZE_DARK);
          surf.rect(centerX + lx - 2, ly + 1, 5, 1, C32.BRONZE_AGED);
          surf.rect(centerX + lx - 1, ly + 2, 3, 3, C32.CRIMSON_MID);
          surf.px(centerX + lx, ly + 3, C32.EMBER_WARM);
          surf.rect(centerX + lx - 2, ly + 5, 5, 1, C32.BRONZE_AGED);
        });
      }

      /**
       * Helper: Draws a Ruined Wayside Shrine & Stone Wall (Landmark C)
       */
      function drawWaysideShrine(surf, centerX, groundY) {
        // Low crumbling stone wall extending to left and right
        for (let dx = -70; dx <= 70; dx++) {
          const h = 11 + Math.floor(Math.sin(dx * 0.14) * 2) - (Math.abs(dx) > 55 ? 4 : 0);
          for (let y = 0; y < h; y++) {
            let col = C32.STONE_DARK;
            if (y === h - 1) col = C32.STONE_LIGHT;
            else if (((dx + y * 5) & 7) < 3) col = C32.STONE_MID;
            surf.px(centerX + dx, groundY - y, col);
          }
        }

        // Small wooden Hokora shrine on stone plinth
        const plinthY = groundY - 12;
        surf.rect(centerX - 16, plinthY - 6, 32, 6, C32.STONE_MID);
        surf.rect(centerX - 16, plinthY - 6, 32, 1, C32.STONE_LIGHT);

        surf.rect(centerX - 11, plinthY - 24, 22, 18, C32.WOOD_DEEP);
        surf.rect(centerX - 11, plinthY - 24, 2, 18, C32.WOOD_AGED);
        surf.rect(centerX + 9, plinthY - 24, 2, 18, C32.WOOD_DARK);
        // Inner crimson shrine altar glow
        surf.rect(centerX - 3, plinthY - 18, 6, 8, C32.CRIMSON_DARK);
        surf.rect(centerX - 1, plinthY - 16, 2, 4, C32.CRIMSON_MID);

        drawTempleRoof(surf, centerX, plinthY - 23, 21, 9, true);
      }

      /**
       * LAYER 4: MIDGROUND (Speed: 0.38)
       * Giant ancient cedar forest trunks & canopies, the weathered Torii gate,
       * the abandoned mountain temple focal centerpiece, and the wayside shrine.
       */
      function buildMidgroundLayer() {
        const surf = new PixelSurface(TILE_WIDTH, LOGICAL_HEIGHT, true);
        const rng = createRng(7717);

        // Soft wooded embankment behind the stone path (y = 204..245)
        for (let x = 0; x < TILE_WIDTH; x++) {
          const t = (x / TILE_WIDTH) * Math.PI * 2;
          const hillY = Math.floor(
            208 - Math.sin(t * 3 + 0.5) * 6 - Math.cos(t * 7) * 4
          );
          for (let y = hillY; y < 245; y++) {
            const by = y & 3;
            const bx = x & 3;
            if (y < hillY + 4) {
              surf.px(x, y, BAYER_4X4[by][bx] < 8 ? C32.SLATE_BLUE : C32.TWILIGHT_BLUE);
            } else {
              surf.px(x, y, C32.NIGHT_INDIGO);
            }
          }
        }

        // Midground Cedar Palette with bark detail
        const midCedarPalette = {
          highlight:  C32.STONE_MID,
          light:      C32.SLATE_BLUE,
          mid:        C32.TWILIGHT_BLUE,
          dark:       C32.NIGHT_INDIGO,
          deep:       C32.VOID_NAVY,
          trunkMid:   C32.WOOD_DARK,
          barkLight:  C32.WOOD_AGED,
          trunkDeep:  C32.WOOD_DEEP
        };

        // Giant Cedars distributed carefully so Landmarks (x=260, x=760, x=1220) stay clear & framed
        const cedarPositions = [
          { x: 60,   h: 168, r: 28 },
          { x: 145,  h: 152, r: 24 },
          { x: 375,  h: 175, r: 30 },
          { x: 470,  h: 145, r: 22 },
          { x: 575,  h: 182, r: 32 },
          { x: 945,  h: 180, r: 31 },
          { x: 1055, h: 156, r: 25 },
          { x: 1365, h: 172, r: 29 },
          { x: 1465, h: 150, r: 23 }
        ];

        cedarPositions.forEach((c, i) => {
          drawJapaneseCedar(surf, c.x, 222, c.h, c.r, 3100 + i * 53, midCedarPalette, true);
        });

        // Undergrowth bushes & boulders along the midground embankment
        for (let i = 0; i < 36; i++) {
          const bx = Math.floor((i / 36) * TILE_WIDTH + rng() * 20);
          // Keep temple front entrance clear
          if (Math.abs(bx - 760) < 72 || Math.abs(bx - 260) < 35) continue;
          surf.pixelCluster(bx, 214 + (rng() - 0.5) * 4, 11 + rng() * 8, 6 + rng() * 4, 4200 + i, {
            highlight: C32.SLATE_BLUE,
            light: C32.TWILIGHT_BLUE,
            mid: C32.NIGHT_INDIGO,
            dark: C32.VOID_NAVY,
            deep: C32.VOID_NAVY
          });
        }

        // Architectural Landmarks
        drawAncientTorii(surf, 260, 220);
        drawAbandonedTemple(surf, 760, 221);
        drawWaysideShrine(surf, 1220, 220);

        surf.commit();
        return surf;
      }

      /**
       * Helper: Draws an Ancient Stone & Aged-Bronze Tōrō Lantern
       * Includes a subtle warm crimson-ember inner flame (#941e2a / #c45c33)
       * and pixel-dithered warm light cast onto adjacent stone bevels.
       */      function drawStoneLantern(surf, x, groundY, scale = 1.0) {
        const s = scale;
        // Base pedestal (Kiso)
        surf.rect(x - 6 * s, groundY - 4 * s, 12 * s, 4 * s, C32.STONE_DARK);
        surf.rect(x - 5 * s, groundY - 5 * s, 10 * s, 1 * s, C32.STONE_LIGHT);

        // Pillar shaft (Sao)
        surf.rect(x - 2 * s, groundY - 18 * s, 4 * s, 13 * s, C32.STONE_MID);
        surf.rect(x - 2 * s, groundY - 18 * s, 1 * s, 13 * s, C32.STONE_LIGHT);
        surf.rect(x + 1 * s, groundY - 18 * s, 1 * s, 13 * s, C32.STONE_DARK);

        // Middle platform (Chūdai)
        surf.rect(x - 5 * s, groundY - 21 * s, 10 * s, 3 * s, C32.STONE_MID);
        surf.rect(x - 5 * s, groundY - 21 * s, 10 * s, 1 * s, C32.STONE_LIGHT);

        // Firebox (Hibukuro) with bronze lattice & glowing ember core
        surf.rect(x - 4 * s, groundY - 27 * s, 8 * s, 6 * s, C32.BRONZE_DARK);
        surf.rect(x - 2 * s, groundY - 26 * s, 4 * s, 4 * s, C32.CRIMSON_MID);
        surf.rect(x - 1 * s, groundY - 25 * s, 2 * s, 2 * s, C32.EMBER_WARM);

        // Curved umbrella roof (Kasa)
        surf.rect(x - 7 * s, groundY - 29 * s, 14 * s, 2 * s, C32.STONE_MID);
        surf.rect(x - 5 * s, groundY - 31 * s, 10 * s, 2 * s, C32.STONE_LIGHT);
        surf.rect(x - 3 * s, groundY - 32 * s, 6 * s, 1 * s, C32.STONE_MID);

        // Aged-bronze lotus jewel finial (Hōju)
        surf.rect(x - 1 * s, groundY - 35 * s, 3 * s, 3 * s, C32.BRONZE_AGED);
        surf.px(x, groundY - 36 * s, C32.STRAW_PALE);
      }

      /**
       * Helper: Draws a massive near-plane Cedar Trunk with gnarled exposed roots
       * gripping the edge of the stone path without blocking the central walkway.
       */
      function drawNearCedarTrunk(surf, centerX, groundY, halfWidth, seed) {
        const rng = createRng(seed);

        // Trunk rising all the way past top of screen (y = 0..groundY)
        for (let y = 0; y <= groundY - 4; y++) {
          const flare = y > groundY - 28 ? Math.floor(((y - (groundY - 28)) / 28) * 6) : 0;
          const w = halfWidth + flare;

          for (let dx = -w; dx <= w; dx++) {
            const norm = dx / w;
            let col = C32.WOOD_DARK;

            if (norm < -0.72) {
              col = C32.WOOD_AGED; // Moonlit left bark edge
            } else if (norm < -0.55 && ((y + dx * 2) & 3) === 0) {
              col = C32.STRAW_PALE;
            } else if (norm > 0.45) {
              col = C32.WOOD_DEEP;
            } else if (norm > 0.78) {
              col = C32.VOID_NAVY;
            }

            // Vertical bark furrows
            const furrow = ((dx * 3 + Math.floor(y * 0.25) + seed) % 7 + 7) % 7;
            if (furrow === 0 && norm < 0.4) {
              col = C32.WOOD_DEEP;
            } else if (furrow === 1 && norm < -0.1) {
              col = C32.WOOD_AGED;
            }

            surf.px(centerX + dx, y, col);
          }
        }

        // Gnarled spreading surface roots at the base
        [-1, 1].forEach((dir) => {
          const rootLen = halfWidth + 14 + Math.floor(rng() * 10);
          for (let r = 0; r < rootLen; r++) {
            const t = r / rootLen;
            const rx = centerX + dir * (halfWidth * 0.4 + r);
            const ry = groundY - Math.floor((1 - t * t) * 9) + Math.floor(Math.sin(r * 0.4) * 1.5);
            const thick = Math.max(2, Math.floor((1 - t) * 6));
            for (let ty = 0; ty < thick; ty++) {
              const col = ty === 0 ? C32.WOOD_AGED : ty < thick - 1 ? C32.WOOD_DARK : C32.WOOD_DEEP;
              surf.px(rx, ry + ty, col);
            }
          }
        });

        // High overhanging cedar foliage boughs near top of screen (y = 0..55)
        const nearFoliagePalette = {
          highlight: C32.SLATE_BLUE,
          light:     C32.TWILIGHT_BLUE,
          mid:       C32.NIGHT_INDIGO,
          dark:      C32.VOID_NAVY,
          deep:      C32.VOID_NAVY
        };
        surf.pixelCluster(centerX - halfWidth * 1.4, 24, 34, 14, seed + 101, nearFoliagePalette);
        surf.pixelCluster(centerX + halfWidth * 1.4, 32, 32, 13, seed + 202, nearFoliagePalette);
        surf.pixelCluster(centerX, 12, 42, 16, seed + 303, nearFoliagePalette);
      }

      /**
       * LAYER 5: NEAR (Speed: 0.68)
       * Continuous weathered stone flagstone path across the lower playable plane
       * (y = 219..252), sculpted tōrō stone/bronze lanterns, thick cedar trunks
       * with gnarled roots, mossy boulders, bamboo stalks, and Japanese ferns.
       */
      function buildNearLayer() {
        const surf = new PixelSurface(TILE_WIDTH, LOGICAL_HEIGHT, true);
        const rng = createRng(8821);

        const pathTopY = 220;
        const pathBottomY = 254;

        // 1. Thick framing cedar trunks set behind the stone path edge
        const nearTrunks = [
          { x: 110,  w: 11 },
          { x: 520,  w: 13 },
          { x: 960,  w: 12 },
          { x: 1390, w: 11 }
        ];
        nearTrunks.forEach((tr, idx) => {
          drawNearCedarTrunk(surf, tr.x, pathTopY + 2, tr.w, 6000 + idx * 71);
        });

        // 2. Bamboo grove stalks & Japanese ferns along the back border of the path
        const bambooClusters = [215, 640, 1085, 1475];
        bambooClusters.forEach((bx, cIdx) => {
          for (let s = 0; s < 5; s++) {
            const sx = bx + (s - 2) * 7 + Math.floor((rng() - 0.5) * 3);
            const sh = 65 + Math.floor(rng() * 45);
            for (let y = pathTopY - sh; y <= pathTopY; y++) {
              const node = (y % 14) === 0;
              surf.px(sx, y, node ? C32.STRAW_PALE : C32.WOOD_AGED);
              surf.px(sx + 1, y, node ? C32.WOOD_AGED : C32.WOOD_DARK);
              // Bamboo leaf sprays at nodes
              if (node && y < pathTopY - 18) {
                const dir = ((y + s) & 1) === 0 ? 1 : -1;
                for (let l = 1; l <= 7; l++) {
                  surf.px(sx + dir * l, y - Math.floor(l * 0.3), C32.TWILIGHT_BLUE);
                  if (l > 2) surf.px(sx + dir * l, y - Math.floor(l * 0.3) + 1, C32.SLATE_BLUE);
                }
              }
            }
          }
        });

        // Mossy boulders and fern clusters along path shoulders
        for (let i = 0; i < 34; i++) {
          const rx = Math.floor((i / 34) * TILE_WIDTH + rng() * 24);
          // Leave clear space directly around lanterns
          if (Math.abs(rx - 310) < 16 || Math.abs(rx - 730) < 16 || Math.abs(rx - 1150) < 16) continue;

          if (i % 2 === 0) {
            // Mossy boulder
            surf.pixelCluster(rx, pathTopY - 1, 9 + rng() * 7, 5 + rng() * 3, 7100 + i, {
              highlight: C32.STONE_LIGHT,
              light: C32.STONE_MID,
              mid: C32.STONE_DARK,
              dark: C32.SLATE_BLUE,
              deep: C32.NIGHT_INDIGO
            });
          } else {
            // Japanese fern fan
            for (let frond = -3; frond <= 3; frond++) {
              const fLen = 8 + Math.abs(frond) * 2;
              for (let step = 0; step < fLen; step++) {
                const fx = rx + Math.round(frond * step * 0.35);
                const fy = pathTopY - step + Math.floor((step * step) / (fLen * 1.4));
                surf.px(fx, fy, step > fLen - 3 ? C32.SLATE_BLUE : C32.TWILIGHT_BLUE);
              }
            }
          }
        }

        // 3. Sculpted Ancient Stone & Aged-Bronze Lanterns (Tōrō)
        const lanternPositions = [310, 730, 1150];
        lanternPositions.forEach((lx) => {
          drawStoneLantern(surf, lx, pathTopY + 1, 1.0);
        });

        // 4. Continuous Weathered Flagstone Path (Walkable Surface Plane)
        // Base stone bed
        surf.rect(0, pathTopY, TILE_WIDTH, pathBottomY - pathTopY, C32.NIGHT_INDIGO);
        // Subtle top curb edge
        surf.rect(0, pathTopY, TILE_WIDTH, 1, C32.STONE_DARK);

        // Seamless rows of hand-fitted beveled flagstones
        const rowDefs = [
          { y: pathTopY + 1,  h: 6, avgW: 24, seed: 9101 },
          { y: pathTopY + 8,  h: 7, avgW: 30, seed: 9202 },
          { y: pathTopY + 16, h: 8, avgW: 34, seed: 9303 },
          { y: pathTopY + 25, h: 9, avgW: 28, seed: 9404 }
        ];

        rowDefs.forEach((row) => {
          const rRng = createRng(row.seed);
          let curX = 0;
          const slabs = [];
          while (curX < TILE_WIDTH) {
            let w = row.avgW + Math.floor((rRng() - 0.5) * 12);
            if (TILE_WIDTH - (curX + w) < 16) {
              w = TILE_WIDTH - curX; // Perfect seamless closure at x = 1536
            }
            slabs.push({ x: curX, w });
            curX += w;
          }

          slabs.forEach((slab) => {
            const sx0 = slab.x + 1;
            const sw = Math.max(4, slab.w - 2);
            const sy0 = row.y;
            const sh = row.h;

            // Main stone slab face
            surf.rect(sx0, sy0, sw, sh, C32.STONE_MID);
            // Moonlit upper bevel highlight
            surf.rect(sx0, sy0, sw, 1, C32.STONE_LIGHT);
            surf.px(sx0, sy0 + 1, C32.STONE_LIGHT);
            // Chiseled lower shadow edge
            surf.rect(sx0, sy0 + sh - 1, sw, 1, C32.STONE_DARK);
            surf.rect(sx0 + sw - 1, sy0 + 1, 1, sh - 1, C32.STONE_DARK);

            // Subtle surface weathering speckles & mossy cracks
            for (let mx = sx0 + 2; mx < sx0 + sw - 2; mx += 3) {
              if (((mx * 17 + sy0 * 31) & 7) === 0) {
                surf.px(mx, sy0 + Math.floor(sh / 2), C32.STONE_DARK);
              }
            }
          });
        });

        // Warm subtle lantern glow cast onto the flagstones directly beneath each Tōrō
        lanternPositions.forEach((lx) => {
          for (let dy = 1; dy <= 16; dy++) {
            const span = 18 - dy;
            for (let dx = -span; dx <= span; dx++) {
              const px = lx + dx;
              const py = pathTopY + dy;
              const current = surf.getPx(px, py);
              if (current === C32.STONE_LIGHT || current === C32.STONE_MID) {
                const dist = Math.sqrt(dx * dx + dy * dy * 1.6);
                const by = py & 3;
                const bx = px & 3;
                if (dist < 8 && BAYER_4X4[by][bx] < 10) {
                  surf.px(px, py, C32.WOOD_AGED);
                } else if (dist < 14 && BAYER_4X4[by][bx] < 6) {
                  surf.px(px, py, C32.CRIMSON_DARK);
                }
              }
            }
          }
        });

        // Dark earth & moss bank below the stone path (y = 254..270)
        surf.ditherBandV(0, pathBottomY, TILE_WIDTH, 6, C32.STONE_DARK, C32.NIGHT_INDIGO);
        surf.rect(0, pathBottomY + 6, TILE_WIDTH, LOGICAL_HEIGHT - (pathBottomY + 6), C32.VOID_NAVY);

        surf.commit();
        return surf;
      }

      /**
       * LAYER 6: FOREGROUND (Speed: 0.95)
       * Close-to-camera dark silhouetted framing elements (#0c101c and #13192b
       * with subtle #1e2d4a rim highlights): overhanging gnarled cedar/pine
       * boughs along the top edges and dark rocks, tall grass blades, and fern
       * fronds tucked along the very bottom border so the central playable
       * stone path stays completely clear and readable.
       */
      function buildForegroundLayer() {
        const surf = new PixelSurface(TILE_WIDTH, LOGICAL_HEIGHT, true);
        const rng = createRng(9931);

        const fgPalette = {
          highlight: C32.TWILIGHT_BLUE,
          light:     C32.NIGHT_INDIGO,
          mid:       C32.VOID_NAVY,
          dark:      C32.VOID_NAVY,
          deep:      C32.VOID_NAVY
        };

        // 1. Overhanging gnarled cedar boughs along the top frame (y = 0..42)
        const overhangPositions = [180, 590, 990, 1410];
        overhangPositions.forEach((ox, idx) => {
          const dir = idx % 2 === 0 ? 1 : -1;
          // Gnarled branch limb curving inward from top edge
          for (let step = 0; step < 68; step++) {
            const t = step / 68;
            const bx = ox + dir * step;
            const by = Math.floor(4 + Math.sin(t * Math.PI * 0.75) * 20);
            const thick = Math.max(2, Math.floor((1 - t) * 6));
            for (let ty = 0; ty < thick; ty++) {
              surf.px(bx, by + ty, ty === thick - 1 ? C32.NIGHT_INDIGO : C32.VOID_NAVY);
            }
            if (step % 14 === 6) {
              surf.pixelCluster(
                bx,
                by + 4,
                16 - t * 6,
                7 - t * 2,
                8500 + idx * 31 + step,
                fgPalette
              );
            }
          }
        });

        // 2. Bottom-border dark boulders, ferns, and swaying grass silhouettes (y = 247..270)
        // Strictly kept below y = 246 so the walkable stone path is 100% unobstructed.
        for (let x = 0; x < TILE_WIDTH; x += 3) {
          const h = 5 + Math.floor(periodicNoise1D(x, TILE_WIDTH, 991) * 8);
          for (let y = LOGICAL_HEIGHT - h; y < LOGICAL_HEIGHT; y++) {
            surf.px(x, y, C32.VOID_NAVY);
            surf.px(x + 1, y, C32.VOID_NAVY);
            surf.px(x + 2, y, y === LOGICAL_HEIGHT - h ? C32.NIGHT_INDIGO : C32.VOID_NAVY);
          }
        }

        // Foreground silhouette boulders & tall grass blades
        for (let i = 0; i < 48; i++) {
          const gx = Math.floor((i / 48) * TILE_WIDTH + rng() * 22);
          if (i % 4 === 0) {
            surf.pixelCluster(gx, 263, 14 + rng() * 10, 7 + rng() * 4, 9100 + i, fgPalette);
          } else {
            // Cluster of 4-6 sharp tall grass / reed blades
            const blades = 4 + Math.floor(rng() * 3);
            for (let b = 0; b < blades; b++) {
              const bx = gx + (b - 2) * 3;
              const bh = 11 + Math.floor(rng() * 11);
              const curve = (rng() - 0.4) * 5;
              for (let y = 0; y < bh; y++) {
                const t = y / bh;
                const px = Math.round(bx + curve * t * t);
                const py = LOGICAL_HEIGHT - 1 - y;
                surf.px(px, py, t > 0.7 ? C32.NIGHT_INDIGO : C32.VOID_NAVY);
                if (t < 0.5) surf.px(px + 1, py, C32.VOID_NAVY);
              }
            }
          }
        }

        surf.commit();
        return surf;
      }

      /* =======================================================================
         5. ANIMATED ATMOSPHERIC MIST WISPS (Between Midground & Near Layers)
            Provides subtle organic motion even when camera is stationary,
            reinforcing the lonely, mysterious feudal Japanese atmosphere.
         ======================================================================= */
      /* =======================================================================
         6. REUSABLE MODULE API: window.RoninParallaxBackground
            Completely decoupled from any preview UI or character logic.
            Can be embedded directly into any HTML5 Canvas 2D game engine.
         ======================================================================= */
      class RoninParallaxBackgroundController {
        constructor() {
          this.cameraX = 0;
          this.elapsedTime = DAY_CYCLE_SECONDS * 0.31;
          this.cloudWindSpeed = 5.2;
          this.viewportWidth = 960;
          this.viewportHeight = 540;
          this.renderScale = 1;

          this.speeds = Object.assign({}, DEFAULT_LAYER_SPEEDS);
          this.layers = {};

          // Internal crisp pixel-art render buffer (270px logical height)
          this.bufferCanvas = document.createElement("canvas");
          this.bufferCanvas.width = 480;
          this.bufferCanvas.height = LOGICAL_HEIGHT;
          this.bufferCtx = this.bufferCanvas.getContext("2d");
          this.bufferCtx.imageSmoothingEnabled = false;

          this._initialized = false;
        }

        /**
         * Lazily pre-renders all 6 independent offscreen layer canvases once.
         */
        init() {
          if (this._initialized) return;
          this.layers.sky = buildSkyLayer();
          this.layers.clouds = null; // Runtime clouds are time-tinted and wind-driven.
          this.layers.far = buildFarMountainsLayer();
          this.layers.distantForest = buildDistantForestLayer();
          this.layers.midground = buildMidgroundLayer();
          this.layers.near = buildNearLayer();
          this.layers.foreground = buildForegroundLayer();
          this._initialized = true;
        }

        /**
         * Sets integer backing-pixel density. At 2x, camera motion can advance
         * in half logical pixels while all rendered pixels remain sharp.
         */
        setRenderScale(scale) {
          const next = Math.max(1, Math.floor(Number(scale) || 1));
          if (next === this.renderScale) return;
          this.renderScale = next;
          this.resize(this.viewportWidth, this.viewportHeight);
        }

        /**
         * Updates the internal high-density buffer while retaining the
         * 270px logical coordinate system used by sprites and physics.
         */
        resize(width, height) {
          const w = Math.max(1, Math.floor(width || window.innerWidth));
          const h = Math.max(1, Math.floor(height || window.innerHeight));
          this.viewportWidth = w;
          this.viewportHeight = h;

          const scale = h / LOGICAL_HEIGHT;
          const logicalW = Math.max(1, Math.ceil(w / scale));
          const backingWidth = logicalW * this.renderScale;
          const backingHeight = LOGICAL_HEIGHT * this.renderScale;
          if (
            this.bufferCanvas.width !== backingWidth ||
            this.bufferCanvas.height !== backingHeight
          ) {
            this.bufferCanvas.width = backingWidth;
            this.bufferCanvas.height = backingHeight;
          }
          this.bufferCtx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
          this.bufferCtx.imageSmoothingEnabled = false;
        }

        /**
         * Sets horizontal camera coordinate in logical pixels.
         */
        setCameraX(x) {
          if (Number.isFinite(x)) {
            // Camera position is quantized to one backing pixel, not one
            // whole logical pixel, so 2x output supports half-pixel travel.
            this.cameraX = Math.round(x * this.renderScale) / this.renderScale;
          }
        }

        getCameraX() {
          return this.cameraX;
        }

        /**
         * Advances subtle ambient animations (drifting clouds & forest mist).
         * Accepts deltaTime in either seconds (e.g. 0.016) or milliseconds (e.g. 16.6).
         */
        update(deltaTime) {
          if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
          const dtSec = deltaTime > 1 ? deltaTime / 1000 : deltaTime;
          this.elapsedTime += dtSec;
        }

        /**
         * Sets the parallax scroll multiplier for a specific layer.
         */
        setLayerSpeed(layerName, speed) {
          if (
            Object.prototype.hasOwnProperty.call(this.speeds, layerName) &&
            Number.isFinite(speed)
          ) {
            this.speeds[layerName] = speed;
          }
        }

        getLayerSpeed(layerName) {
          return this.speeds[layerName];
        }

        setLayerSpeeds(speedMap) {
          if (!speedMap || typeof speedMap !== "object") return;
          Object.keys(speedMap).forEach((name) => {
            this.setLayerSpeed(name, speedMap[name]);
          });
        }

        getLayerSpeeds() {
          return Object.assign({}, this.speeds);
        }

        getLayerOrder() {
          return LAYER_ORDER.slice();
        }

        resetLayerSpeeds() {
          this.speeds = Object.assign({}, DEFAULT_LAYER_SPEEDS);
        }

        _getSkyState() {
          const phase = ((this.elapsedTime / DAY_CYCLE_SECONDS) % 1 + 1) % 1;
          let left = SKY_KEYFRAMES[0], right = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];
          for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
            if (phase >= SKY_KEYFRAMES[i].at && phase <= SKY_KEYFRAMES[i + 1].at) {
              left = SKY_KEYFRAMES[i]; right = SKY_KEYFRAMES[i + 1]; break;
            }
          }
          const t = smoothStep((phase - left.at) / Math.max(0.0001, right.at - left.at));
          const daylight = left.daylight + (right.daylight - left.daylight) * t;
          const warmth = left.warmth + (right.warmth - left.warmth) * t;
          let label = "NOITE";
          if (phase >= 0.13 && phase < 0.27) label = "AMANHECER";
          else if (phase >= 0.27 && phase < 0.60) label = "DIA";
          else if (phase >= 0.60 && phase < 0.77) label = "TARDE";
          else if (phase >= 0.77 && phase < 0.89) label = "ANOITECER";
          return { phase, daylight, warmth, label, top: blendHex(left.top, right.top, t), mid: blendHex(left.mid, right.mid, t), horizon: blendHex(left.horizon, right.horizon, t), glow: blendHex(left.glow, right.glow, t) };
        }

        getTimeState() {
          const state = this._getSkyState();
          return { label: state.label, daylight: state.daylight, phase: state.phase };
        }

        _drawGradientSky(ctx, logicalW, state) {
          const gradient = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
          gradient.addColorStop(0, state.top);
          gradient.addColorStop(0.48, state.mid);
          gradient.addColorStop(0.78, state.horizon);
          gradient.addColorStop(1, blendHex(state.horizon, state.mid, 0.18));
          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, logicalW, LOGICAL_HEIGHT);
          const glow = ctx.createLinearGradient(0, 120, 0, 226);
          glow.addColorStop(0, colorRgba(state.glow, 0));
          glow.addColorStop(0.72, colorRgba(state.glow, 0.16 + state.warmth * 0.06));
          glow.addColorStop(1, colorRgba(state.glow, 0));
          ctx.fillStyle = glow;
          ctx.fillRect(0, 116, logicalW, 112);
        }

        _drawCelestial(ctx, logicalW, state) {
          const phase = state.phase;
          if (state.daylight > 0.20) {
            const progress = Math.max(0, Math.min(1, (phase - 0.16) / 0.64));
            const x = logicalW * (0.08 + progress * 0.84) - this.cameraX * 0.015;
            const y = 90 - Math.sin(progress * Math.PI) * 42;
            const halo = ctx.createRadialGradient(x, y, 2, x, y, 34);
            halo.addColorStop(0, colorRgba(state.glow, 0.30));
            halo.addColorStop(1, colorRgba(state.glow, 0));
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = blendHex("#f1d8b0", "#fff1d6", state.daylight);
            ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.fill();
          } else {
            const nightProgress = phase > 0.84 ? (phase - 0.84) / 0.16 : phase / 0.16;
            const x = logicalW * (0.72 + Math.sin(nightProgress * Math.PI) * 0.12) - this.cameraX * 0.01;
            const y = 55 + Math.sin(nightProgress * Math.PI * 2) * 8;
            const halo = ctx.createRadialGradient(x, y, 2, x, y, 29);
            halo.addColorStop(0, "rgba(196, 207, 222, 0.16)");
            halo.addColorStop(1, "rgba(196, 207, 222, 0)");
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(x, y, 29, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#d8d8cf";
            ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = state.top;
            ctx.beginPath(); ctx.arc(x + 4, y - 2, 7, 0, Math.PI * 2); ctx.fill();
          }
        }

        _drawCloudShape(ctx, x, y, width, height, color, alpha) {
          ctx.save();
          ctx.globalAlpha = alpha;
          const fill = ctx.createLinearGradient(0, y, 0, y + height);
          fill.addColorStop(0, colorRgba(blendHex(color, "#ffffff", 0.16), 0.92));
          fill.addColorStop(1, colorRgba(blendHex(color, "#1b263c", 0.22), 0.78));
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(x, y + height * 0.78);
          ctx.bezierCurveTo(x + width * 0.08, y + height * 0.56, x + width * 0.12, y + height * 0.22, x + width * 0.30, y + height * 0.36);
          ctx.bezierCurveTo(x + width * 0.40, y - height * 0.10, x + width * 0.58, y + height * 0.02, x + width * 0.66, y + height * 0.36);
          ctx.bezierCurveTo(x + width * 0.83, y + height * 0.18, x + width * 0.93, y + height * 0.50, x + width, y + height * 0.72);
          ctx.lineTo(x + width, y + height * 0.92);
          ctx.lineTo(x, y + height * 0.92);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }

        _drawClouds(ctx, logicalW, state) {
          const baseColor = blendHex("#4b566e", "#e7e2d4", state.daylight);
          const cloudColor = blendHex(baseColor, "#e2a17f", state.warmth * 0.30);
          const clouds = [
            { x: 65, y: 45, w: 108, h: 16, a: 0.72 },
            { x: 290, y: 84, w: 145, h: 21, a: 0.52 },
            { x: 535, y: 50, w: 126, h: 17, a: 0.68 },
            { x: 765, y: 105, w: 170, h: 22, a: 0.43 },
            { x: 1030, y: 58, w: 138, h: 18, a: 0.66 },
            { x: 1275, y: 91, w: 164, h: 20, a: 0.48 },
            { x: 1480, y: 42, w: 105, h: 15, a: 0.54 }
          ];
          const drift = this.elapsedTime * this.cloudWindSpeed;
          const cameraOffset = this.cameraX * 0.028;
          for (const cloud of clouds) {
            const wrapped = ((cloud.x + drift - cameraOffset) % TILE_WIDTH + TILE_WIDTH) % TILE_WIDTH;
            for (const copy of [-TILE_WIDTH, 0, TILE_WIDTH]) {
              const x = wrapped + copy;
              if (x + cloud.w < -10 || x > logicalW + 10) continue;
              this._drawCloudShape(ctx, x, cloud.y, cloud.w, cloud.h, cloudColor, cloud.a);
            }
          }
        }

        /**
         * Draws a seamless layer with temporal sub-pixel blending.
         * Two crisp copies one backing pixel apart are alpha-weighted so slow
         * distant planes do not sit still for several frames and then jump.
         */
        _drawWrappedLayer(targetCtx, layerSurface, speed, logicalW, extraOffset = 0) {
          const scrollX = this.cameraX * speed + extraOffset;
          const backingScroll = scrollX * this.renderScale;
          const basePixel = Math.floor(backingScroll);
          const fraction = backingScroll - basePixel;
          const tileWidthBacking = TILE_WIDTH * this.renderScale;

          const drawAtBackingPixel = (pixelOffset, alpha) => {
            if (alpha <= 0.001) return;
            const normalized = ((pixelOffset % tileWidthBacking) + tileWidthBacking) % tileWidthBacking;
            let drawX = -normalized / this.renderScale;

            targetCtx.save();
            targetCtx.globalAlpha = alpha;
            while (drawX < logicalW) {
              targetCtx.drawImage(layerSurface.canvas, drawX, 0);
              drawX += TILE_WIDTH;
            }
            targetCtx.restore();
          };

          if (fraction < 0.001) {
            drawAtBackingPixel(basePixel, 1);
          } else {
            drawAtBackingPixel(basePixel, 1 - fraction);
            drawAtBackingPixel(basePixel + 1, fraction);
          }
        }

        /**
         * Renders the complete 6-layer parallax scene onto any target Canvas 2D context.
         */
        render(ctx, width, height) {
          this.init();
          const targetW = Math.max(1, Math.floor(width || ctx.canvas.width || this.viewportWidth));
          const targetH = Math.max(1, Math.floor(height || ctx.canvas.height || this.viewportHeight));
          if (targetW !== this.viewportWidth || targetH !== this.viewportHeight) this.resize(targetW, targetH);

          const bCtx = this.bufferCtx;
          const logicalW = Math.max(1, Math.floor(this.bufferCanvas.width / this.renderScale));
          const state = this._getSkyState();
          bCtx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
          bCtx.imageSmoothingEnabled = true;
          bCtx.clearRect(0, 0, logicalW, LOGICAL_HEIGHT);

          this._drawGradientSky(bCtx, logicalW, state);
          this._drawCelestial(bCtx, logicalW, state);
          const starAlpha = Math.max(0, Math.min(1, 1.08 - state.daylight * 1.72));
          if (starAlpha > 0.01) {
            bCtx.save();
            bCtx.globalAlpha = starAlpha;
            bCtx.imageSmoothingEnabled = false;
            this._drawWrappedLayer(bCtx, this.layers.sky, 0, logicalW);
            bCtx.restore();
          }

          bCtx.imageSmoothingEnabled = true;
          this._drawClouds(bCtx, logicalW, state);
          bCtx.imageSmoothingEnabled = false;
          for (const name of ["far", "distantForest", "midground", "near", "foreground"]) {
            this._drawWrappedLayer(bCtx, this.layers[name], this.speeds[name], logicalW);
          }

          if (state.warmth > 0.55) {
            bCtx.save();
            bCtx.globalCompositeOperation = "screen";
            bCtx.globalAlpha = 0.035 + state.warmth * 0.035;
            bCtx.fillStyle = "#d68d70";
            bCtx.fillRect(0, 0, logicalW, LOGICAL_HEIGHT);
            bCtx.restore();
          } else if (state.daylight > 0.55) {
            bCtx.save();
            bCtx.globalCompositeOperation = "screen";
            bCtx.globalAlpha = 0.025 + state.daylight * 0.025;
            bCtx.fillStyle = "#a8cad8";
            bCtx.fillRect(0, 0, logicalW, LOGICAL_HEIGHT);
            bCtx.restore();
          } else {
            bCtx.save();
            bCtx.globalCompositeOperation = "multiply";
            bCtx.globalAlpha = 0.045;
            bCtx.fillStyle = "#17243d";
            bCtx.fillRect(0, 0, logicalW, LOGICAL_HEIGHT);
            bCtx.restore();
          }

          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(this.bufferCanvas, 0, 0, this.bufferCanvas.width, this.bufferCanvas.height, 0, 0, targetW, targetH);
          ctx.restore();
        }
      }

      // Expose reusable singleton API on window
      global.RoninParallaxBackground = new RoninParallaxBackgroundController();
    })(window);