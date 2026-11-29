(function (global) {
      'use strict';

      // ==========================================================================
      // 1. STRICT HD PIXEL ART PALETTE & INTEGER RENDERING PRIMITIVES
      // ==========================================================================
      const PALETTE = Object.freeze({
        VOID:        '#070a0e',
        NIGHT_DEEP:  '#080c10',
        NIGHT_MID:   '#0d141b',
        CEDAR_DARK:  '#131e26',
        CEDAR_MID:   '#1a2930',
        CEDAR_LEAF:  '#18272b',
        MOSS_DARK:   '#1a2b29',
        WOOD_DARK:   '#1e1916',
        WOOD_MID:    '#2c2420',
        SOIL_DARK:   '#121417',
        SOIL_WET:    '#0c0f13',
        SOIL_MID:    '#1c2026',
        SLATE_DARK:  '#233240',
        SLATE_MID:   '#364a5e',
        SLATE_LIGHT: '#4e6882',
        WATER_DIM:   '#6e8ca8',
        WATER_BRIGHT:'#93b1cc',
        WATER_CREST: '#bdd4e8',
        STRAW_DIM:   '#9c8d66',
        STRAW_GLINT: '#c4b382'
      });

      const VIRTUAL_WIDTH = 560;
      const VIRTUAL_HEIGHT = 315;

      /**
       * Low-level integer pixel drawing helpers.
       * Guarantees crisp 1px pixel art without anti-aliasing or blur.
       */
      const PixelRenderer = {
        /** Draw a single crisp pixel at integer coordinates */
        px(ctx, x, y, color) {
          ctx.fillStyle = color;
          ctx.fillRect(x | 0, y | 0, 1, 1);
        },

        /** Draw an integer rectangle */
        rect(ctx, x, y, w, h, color) {
          ctx.fillStyle = color;
          ctx.fillRect(x | 0, y | 0, w | 0, h | 0);
        },

        /**
         * Bresenham integer line rasterizer for diagonal rain streaks and rivulets.
         * Avoids subpixel anti-aliased strokes from ctx.lineTo().
         */
        line(ctx, x0, y0, x1, y1, color, thickness = 1) {
          x0 |= 0;
          y0 |= 0;
          x1 |= 0;
          y1 |= 0;
          ctx.fillStyle = color;

          const dx = Math.abs(x1 - x0);
          const dy = Math.abs(y1 - y0);
          const sx = x0 < x1 ? 1 : -1;
          const sy = y0 < y1 ? 1 : -1;
          let err = dx - dy;

          while (true) {
            ctx.fillRect(x0, y0, thickness, 1);
            if (x0 === x1 && y0 === y1) break;
            const e2 = err << 1;
            if (e2 > -dy) {
              err -= dy;
              x0 += sx;
            }
            if (e2 < dx) {
              err += dx;
              y0 += sy;
            }
          }
        },

        /**
         * Integer Midpoint Ellipse algorithm for pixel-art concentric puddle ripples.
         * Supports dashed/broken pixel ring rendering as ripples dissipate.
         */
        pixelEllipse(ctx, cx, cy, rx, ry, color, dashMask = 0, phase = 0, clipMinX = 0, clipMaxX = VIRTUAL_WIDTH) {
          cx |= 0;
          cy |= 0;
          rx |= 0;
          ry |= 0;
          if (rx <= 0 || ry <= 0) return;

          ctx.fillStyle = color;
          let x = 0;
          let y = ry;
          const rx2 = rx * rx;
          const ry2 = ry * ry;
          const twoRx2 = 2 * rx2;
          const twoRy2 = 2 * ry2;
          let px = 0;
          let py = twoRx2 * y;
          let step = phase;

          const plot4 = (ox, oy) => {
            if (dashMask > 0 && ((step++ & dashMask) === 0)) return;
            const lx = cx - ox;
            const rxPos = cx + ox;
            const ty = cy - oy;
            const by = cy + oy;
            if (rxPos >= clipMinX && rxPos <= clipMaxX) {
              ctx.fillRect(rxPos, ty, 1, 1);
              if (oy !== 0) ctx.fillRect(rxPos, by, 1, 1);
            }
            if (ox !== 0 && lx >= clipMinX && lx <= clipMaxX) {
              ctx.fillRect(lx, ty, 1, 1);
              if (oy !== 0) ctx.fillRect(lx, by, 1, 1);
            }
          };

          // Region 1
          let p = Math.round(ry2 - (rx2 * ry) + (0.25 * rx2));
          while (px < py) {
            plot4(x, y);
            x++;
            px += twoRy2;
            if (p < 0) {
              p += ry2 + px;
            } else {
              y--;
              py -= twoRx2;
              p += ry2 + px - py;
            }
          }

          // Region 2
          p = Math.round(ry2 * (x + 0.5) * (x + 0.5) + rx2 * (y - 1) * (y - 1) - rx2 * ry2);
          while (y >= 0) {
            plot4(x, y);
            y--;
            py -= twoRx2;
            if (p > 0) {
              p += rx2 - py;
            } else {
              x++;
              px += twoRy2;
              p += rx2 - py + px;
            }
          }
        }
      };

      // ==========================================================================
      // 2. MATH & CONTINUOUS SWEPT-SEGMENT COLLISION HELPERS
      // ==========================================================================
      const MathUtils = {
        clamp(v, min, max) {
          return v < min ? min : (v > max ? max : v);
        },

        lerp(a, b, t) {
          return a + (b - a) * t;
        },

        /** Fast deterministic hash for pixel textures */
        hash2D(x, y) {
          let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
          n = (n ^ (n >>> 13)) >>> 0;
          n = Math.imul(n, 1274126177) >>> 0;
          return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
        },

        /**
         * Swept ray/segment intersection between movement vector P0->P1 and surface A->B.
         * Returns parametric t in [0, 1] along P0->P1 or -1 if no hit.
         */
        segmentIntersect(p0x, p0y, p1x, p1y, ax, ay, bx, by) {
          const s1x = p1x - p0x;
          const s1y = p1y - p0y;
          const s2x = bx - ax;
          const s2y = by - ay;

          const denom = (-s2x * s1y + s1x * s2y);
          if (Math.abs(denom) < 1e-6) return -1;

          const invDenom = 1 / denom;
          const s = (-s1y * (p0x - ax) + s1x * (p0y - ay)) * invDenom;
          if (s < 0 || s > 1) return -1;

          const t = (s2x * (p0y - ay) - s2y * (p0x - ax)) * invDenom;
          if (t >= 0 && t <= 1) {
            return t;
          }
          return -1;
        }
      };

      // ==========================================================================
      // 3. WORLD SURFACES & MATERIAL COLLISION TOPOLOGY
      // ==========================================================================
      const SURFACE_MATERIALS = Object.freeze({
        TELHADO: 'TELHADO', // Sloped Japanese kawara roof tiles
        MADEIRA: 'MADEIRA', // Weathered wooden beams & platform
        GALHOS:  'GALHOS',  // Cedar branches & needle foliage
        PEDRA:   'PEDRA',   // Mossy boulders & carved flagstones
        TERRA:   'TERRA',   // Damp forest earth
        POCA:    'POCA'     // Water puddles
      });

      class WorldSurfaces {
        constructor() {
          this.segments = [];
          this.puddles = [];
          this.dripEmitters = [];
          this.runoffPaths = [];
          this.width = VIRTUAL_WIDTH;
          this.height = VIRTUAL_HEIGHT;
          this.groundY = VIRTUAL_HEIGHT - 48;
          this.setEnvironmentSurfaces({});
        }

        addSegment(ax, ay, bx, by, material, layerMask = 3, slopeDir = 0) {
          const dx = bx - ax, dy = by - ay;
          const len = Math.hypot(dx, dy) || 1;
          let nx = dy / len, ny = -dx / len;
          if (ny > 0) { nx = -nx; ny = -ny; }
          this.segments.push({
            ax, ay, bx, by, minX: Math.min(ax, bx) - 1,
            maxX: Math.max(ax, bx) + 1, minY: Math.min(ay, by) - 1,
            maxY: Math.max(ay, by) + 1, nx, ny, material, layerMask, slopeDir
          });
        }

        setEnvironmentSurfaces({
          width = this.width, height = this.height, groundY = this.groundY,
          roofEmitters = [], puddles = [], rocks = [], platforms = [], canopies = []
        } = {}) {
          this.width = Math.max(1, Math.round(width || this.width));
          this.height = Math.max(1, Math.round(height || this.height));
          this.groundY = Math.max(1, Math.min(this.height, Math.round(groundY || this.groundY)));
          this.segments.length = 0;
          this.puddles.length = 0;
          this.dripEmitters.length = 0;
          this.runoffPaths.length = 0;

          const normalized = (puddles || []).map((p, id) => {
            const x1 = Number.isFinite(p.x1) ? p.x1 : p.x;
            const x2 = Number.isFinite(p.x2) ? p.x2 : p.x + p.w;
            if (!Number.isFinite(x1) || !Number.isFinite(x2) || x2 <= x1) return null;
            return {
              id, x1: Math.max(0, Math.round(x1)), x2: Math.min(this.width, Math.round(x2)),
              y: Number.isFinite(p.y) ? Math.round(p.y) : this.groundY,
              depth: Number.isFinite(p.depth) ? Math.max(2, Math.round(p.depth)) : 5,
              lanternWeight: Number.isFinite(p.lanternWeight) ? p.lanternWeight : 0.25
            };
          }).filter(Boolean).sort((a, b) => a.x1 - b.x1);
          this.puddles = normalized;

          let cursor = 0;
          for (const puddle of this.puddles) {
            if (puddle.x1 > cursor) this.addSegment(cursor, this.groundY, puddle.x1, this.groundY, SURFACE_MATERIALS.TERRA, 3, 0);
            this.addSegment(puddle.x1, puddle.y, puddle.x2, puddle.y, SURFACE_MATERIALS.POCA, 3, 0);
            cursor = Math.max(cursor, puddle.x2);
          }
          if (cursor < this.width) this.addSegment(cursor, this.groundY, this.width, this.groundY, SURFACE_MATERIALS.TERRA, 3, 0);

          for (const platform of platforms || []) {
            const x = Number(platform.x), y = Number(platform.y);
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            const span = Math.max(1, (Number(platform.units) || 1) * 32);
            const wood = String(platform.tile || "").includes("wood");
            this.addSegment(x, y, x + span, y,
              wood ? SURFACE_MATERIALS.MADEIRA : SURFACE_MATERIALS.PEDRA, 3, 0);
          }
          for (const rock of rocks || []) {
            const x = Number(rock.x), y = Number(rock.y), w = Number(rock.w);
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w)) {
              this.addSegment(x, y, x + w, y, SURFACE_MATERIALS.PEDRA, 3, 0);
            }
          }

          const addEmitter = (e, material) => {
            const x = Number(e.x), y = Number(e.y);
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            const span = Math.max(5, Number(e.span) || 20);
            const ax = Math.max(0, x - span), ay = y - Math.max(2, Math.round(span * 0.22));
            this.addSegment(ax, ay, x, y, material, material === SURFACE_MATERIALS.GALHOS ? 1 : 3, 1);
            this.dripEmitters.push({
              x, y, source: material, baseRate: Math.max(0.12, Number(e.rate) || 0.55),
              charge: MathUtils.hash2D(x, y) * 0.75, bonusFeed: 0
            });
            this.runoffPaths.push({
              points: [[ax, ay], [Math.round((ax + x) * 0.5), Math.round((ay + y) * 0.5)], [x, y]],
              speed: material === SURFACE_MATERIALS.GALHOS ? 16 : 26, material
            });
          };
          for (const e of roofEmitters || []) addEmitter(e, SURFACE_MATERIALS.TELHADO);
          for (const canopy of canopies || []) {
            const x = Number(canopy.x), y = Number(canopy.y), w = Math.max(8, Number(canopy.w) || 28);
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            this.addSegment(x, y, x + w, y - 3, SURFACE_MATERIALS.GALHOS, 1, -1);
            addEmitter({ x: x + w * 0.72, y: y - 3, span: Math.min(16, w * 0.35), rate: canopy.rate || 0.42 }, SURFACE_MATERIALS.GALHOS);
          }
        }

        raycast(x0, y0, x1, y1, layerBit, outHit) {
          let bestT = 2, bestSeg = null;
          const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
          const minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
          for (const seg of this.segments) {
            if ((seg.layerMask & layerBit) === 0) continue;
            if (maxX < seg.minX || minX > seg.maxX || maxY < seg.minY || minY > seg.maxY) continue;
            const t = MathUtils.segmentIntersect(x0, y0, x1, y1, seg.ax, seg.ay, seg.bx, seg.by);
            if (t >= 0 && t < bestT) { bestT = t; bestSeg = seg; }
          }
          if (!bestSeg) { outHit.hit = false; return false; }
          outHit.hit = true; outHit.t = bestT;
          outHit.x = x0 + (x1 - x0) * bestT; outHit.y = y0 + (y1 - y0) * bestT;
          outHit.segment = bestSeg;
          return true;
        }

        getPuddleAt(x) {
          for (const puddle of this.puddles) if (x >= puddle.x1 && x <= puddle.x2) return puddle;
          return null;
        }
      }

      // 4. ZERO-GC OBJECT POOL ENGINE
      // ==========================================================================
      class ParticlePool {
        constructor(capacity, factoryFn) {
          this.capacity = capacity;
          this.items = new Array(capacity);
          this.activeCount = 0;
          for (let i = 0; i < capacity; i++) {
            this.items[i] = factoryFn();
            this.items[i].active = false;
          }
        }

        acquire() {
          if (this.activeCount >= this.capacity) return null;
          const item = this.items[this.activeCount];
          item.active = true;
          this.activeCount++;
          return item;
        }

        release(index) {
          const lastIdx = this.activeCount - 1;
          if (index < 0 || index > lastIdx) return;
          const dead = this.items[index];
          dead.active = false;
          if (index !== lastIdx) {
            this.items[index] = this.items[lastIdx];
            this.items[lastIdx] = dead;
          }
          this.activeCount--;
        }

        clear() {
          for (let i = 0; i < this.activeCount; i++) {
            this.items[i].active = false;
          }
          this.activeCount = 0;
        }
      }

      // ==========================================================================
      // 5. FOUR-PLANE RAIN & GROUND WATER ENGINE
      // ==========================================================================
      const INTENSITY_PRESETS = Object.freeze({
        OFF: {
          name: 'OFF',
          distantRate: 0,
          midRate: 0,
          nearRate: 0,
          speedMult: 0.75,
          dripMult: 0.05,
          runoffMult: 0.05,
          wetTarget: 0.10
        },
        GAROA: {
          name: 'GAROA',
          distantRate: 65,
          midRate: 48,
          nearRate: 10,
          speedMult: 0.82,
          dripMult: 0.45,
          runoffMult: 0.40,
          wetTarget: 0.42
        },
        NORMAL: {
          name: 'NORMAL',
          distantRate: 175,
          midRate: 135,
          nearRate: 28,
          speedMult: 1.0,
          dripMult: 1.0,
          runoffMult: 1.0,
          wetTarget: 0.72
        },
        FORTE: {
          name: 'FORTE',
          distantRate: 320,
          midRate: 255,
          nearRate: 54,
          speedMult: 1.16,
          dripMult: 1.65,
          runoffMult: 1.55,
          wetTarget: 0.92
        },
        TEMPESTADE: {
          name: 'TEMPESTADE',
          distantRate: 480,
          midRate: 390,
          nearRate: 85,
          speedMult: 1.34,
          dripMult: 2.35,
          runoffMult: 2.15,
          wetTarget: 1.0
        }
      });

      class RainSystem {
        constructor(surfaces) {
          this.surfaces = surfaces;

          // Plane 1: DISTANT (Plano Distante - small, slow, low-contrast)
          this.distantPool = new ParticlePool(650, () => ({
            active: false, x: 0, y: 0, vx: 0, vy: 0, len: 4, maxY: 255, shade: 0
          }));

          // Plane 2: MIDGROUND (Plano Intermediário - medium, collides with all props)
          this.midPool = new ParticlePool(550, () => ({
            active: false, x: 0, y: 0, vx: 0, vy: 0, len: 8, shade: 0
          }));

          // Plane 3: FOREGROUND (Plano Próximo - fewer, larger, faster, higher contrast)
          this.nearPool = new ParticlePool(180, () => ({
            active: false, x: 0, y: 0, vx: 0, vy: 0, len: 13, shade: 0
          }));

          // Plane 4: GROUND_WATER (Água Próxima ao Chão - bouncing splash droplets & spray)
          this.groundWaterPool = new ParticlePool(420, () => ({
            active: false,
            x: 0, y: 0,
            vx: 0, vy: 0,
            life: 0, maxLife: 0.3,
            size: 1,
            color: PALETTE.WATER_DIM,
            canRipple: false
          }));

          this.distantAcc = 0;
          this.midAcc = 0;
          this.nearAcc = 0;
          this._hitScratch = { hit: false, t: 0, x: 0, y: 0, segment: null };
        }

        clear() {
          this.distantPool.clear();
          this.midPool.clear();
          this.nearPool.clear();
          this.groundWaterPool.clear();
          this.distantAcc = 0;
          this.midAcc = 0;
          this.nearAcc = 0;
        }

        /** Pre-populate rain in mid-air on startup or reset so rain is immediately active */
        seedInitialRain(params, windVel, cameraX = 0, viewportWidth = VIRTUAL_WIDTH, groundY = VIRTUAL_HEIGHT - 48) {
          const seedLayer = (pool, count, minVy, maxVy, minLen, maxLen, windFactor, cameraFactor, distant) => {
            for (let i = 0; i < count; i++) {
              const p = pool.acquire();
              if (!p) break;
              p.x = cameraX * cameraFactor + Math.random() * (viewportWidth + 160) - 80;
              p.y = Math.random() * Math.max(1, groundY - (distant ? 24 : 5));
              p.vy = (minVy + Math.random() * (maxVy - minVy)) * params.speedMult;
              p.vx = windVel * windFactor + (Math.random() - 0.5) * 10;
              p.len = Math.round(minLen + Math.random() * (maxLen - minLen));
              p.shade = Math.random() > 0.35 ? 1 : 0;
              if (distant) p.maxY = groundY - 22 + Math.random() * 12;
            }
          };
          seedLayer(this.distantPool, Math.round(params.distantRate * 0.9), 145, 200, 3, 5, 0.45, 0.25, true);
          seedLayer(this.midPool, Math.round(params.midRate * 0.65), 290, 365, 6, 10, 0.85, 1, false);
          seedLayer(this.nearPool, Math.round(params.nearRate * 0.45), 440, 535, 11, 16, 1.25, 1.35, false);
        }

        spawnGroundDroplet(x, y, vx, vy, maxLife, color, size = 1, canRipple = false) {
          const p = this.groundWaterPool.acquire();
          if (!p) return;
          p.x = x;
          p.y = y;
          p.vx = vx;
          p.vy = vy;
          p.life = 0;
          p.maxLife = maxLife;
          p.color = color;
          p.size = size;
          p.canRipple = canRipple;
        }

        update(dt, params, windVel, impactSystem, puddleSystem, features, cameraX = 0, viewportWidth = VIRTUAL_WIDTH) {
          const hit = this._hitScratch, margin = 140;
          const groundY = this.surfaces.groundY, worldHeight = this.surfaces.height;
          const left = (factor) => cameraX * factor - margin;
          const right = (factor) => cameraX * factor + viewportWidth + margin;

          this.distantAcc += params.distantRate * dt;
          while (this.distantAcc >= 1) {
            this.distantAcc -= 1;
            const p = this.distantPool.acquire(); if (!p) break;
            p.x = cameraX * 0.25 + Math.random() * (viewportWidth + margin * 2) - margin;
            p.y = -6 - Math.random() * 14; p.vy = (145 + Math.random() * 55) * params.speedMult;
            p.vx = windVel * 0.45 + (Math.random() - 0.5) * 8; p.len = 3 + ((Math.random() * 3) | 0);
            p.maxY = groundY - 22 + Math.random() * 12; p.shade = Math.random() > 0.45 ? 1 : 0;
          }
          for (let i = this.distantPool.activeCount - 1; i >= 0; i--) {
            const p = this.distantPool.items[i];
            p.x += (p.vx + windVel * 0.25) * dt; p.y += p.vy * dt;
            if (p.y > p.maxY || p.x < left(0.25) || p.x > right(0.25)) this.distantPool.release(i);
          }

          this.midAcc += params.midRate * dt;
          while (this.midAcc >= 1) {
            this.midAcc -= 1;
            const p = this.midPool.acquire(); if (!p) break;
            p.x = cameraX + Math.random() * (viewportWidth + margin * 2) - margin;
            p.y = -10 - Math.random() * 18; p.vy = (290 + Math.random() * 75) * params.speedMult;
            p.vx = windVel * 0.85 + (Math.random() - 0.5) * 14; p.len = 6 + ((Math.random() * 5) | 0);
            p.shade = Math.random() > 0.35 ? 1 : 0;
          }
          for (let i = this.midPool.activeCount - 1; i >= 0; i--) {
            const p = this.midPool.items[i], nx = p.x + (p.vx + windVel * 0.35) * dt, ny = p.y + p.vy * dt;
            if (this.surfaces.raycast(p.x, p.y, nx, ny, 1, hit)) {
              impactSystem.onRainImpact(hit.x, hit.y, hit.segment, p.vx, p.vy, 1, this, puddleSystem, features);
              this.midPool.release(i); continue;
            }
            p.x = nx; p.y = ny;
            if (p.y > worldHeight + 12 || p.x < left(1) || p.x > right(1)) this.midPool.release(i);
          }

          this.nearAcc += params.nearRate * dt;
          while (this.nearAcc >= 1) {
            this.nearAcc -= 1;
            const p = this.nearPool.acquire(); if (!p) break;
            p.x = cameraX * 1.35 + Math.random() * (viewportWidth + margin * 2) - margin;
            p.y = -16 - Math.random() * 20; p.vy = (445 + Math.random() * 95) * params.speedMult;
            p.vx = windVel * 1.25 + (Math.random() - 0.5) * 18; p.len = 11 + ((Math.random() * 6) | 0);
            p.shade = Math.random() > 0.4 ? 1 : 0;
          }
          for (let i = this.nearPool.activeCount - 1; i >= 0; i--) {
            const p = this.nearPool.items[i], nx = p.x + (p.vx + windVel * 0.45) * dt, ny = p.y + p.vy * dt;
            if (this.surfaces.raycast(p.x, p.y, nx, ny, 2, hit)) {
              impactSystem.onRainImpact(hit.x, hit.y, hit.segment, p.vx, p.vy, 1.45, this, puddleSystem, features);
              this.nearPool.release(i); continue;
            }
            p.x = nx; p.y = ny;
            if (p.y > worldHeight + 16 || p.x < left(1.35) || p.x > right(1.35)) this.nearPool.release(i);
          }

          for (let i = this.groundWaterPool.activeCount - 1; i >= 0; i--) {
            const d = this.groundWaterPool.items[i];
            d.life += dt;
            if (d.life >= d.maxLife) { this.groundWaterPool.release(i); continue; }
            d.vx += windVel * 0.4 * dt; d.vy += 330 * dt;
            const prevY = d.y; d.x += d.vx * dt; d.y += d.vy * dt;
            if (d.vy > 0 && prevY < groundY && d.y >= groundY) {
              if (d.canRipple && features.puddles) {
                const puddle = this.surfaces.getPuddleAt(d.x);
                if (puddle) puddleSystem.spawnRipple(d.x, puddle.y, 4 + Math.random() * 3, puddle, 0.55);
              }
              this.groundWaterPool.release(i);
            }
          }
        }

        renderDistant(ctx) {
          const items = this.distantPool.items;
          const count = this.distantPool.activeCount;
          for (let i = 0; i < count; i++) {
            const p = items[i];
            const dx = (p.vx / p.vy) * p.len;
            const color = p.shade ? PALETTE.SLATE_MID : PALETTE.SLATE_DARK;
            PixelRenderer.line(ctx, p.x - dx, p.y - p.len, p.x, p.y, color, 1);
          }
        }

        renderMidground(ctx) {
          const items = this.midPool.items;
          const count = this.midPool.activeCount;
          for (let i = 0; i < count; i++) {
            const p = items[i];
            const dx = (p.vx / p.vy) * p.len;
            const color = p.shade ? PALETTE.WATER_DIM : PALETTE.SLATE_LIGHT;
            PixelRenderer.line(ctx, p.x - dx, p.y - p.len, p.x, p.y, color, 1);
          }
        }

        renderForeground(ctx) {
          const items = this.nearPool.items;
          const count = this.nearPool.activeCount;
          for (let i = 0; i < count; i++) {
            const p = items[i];
            const dx = (p.vx / p.vy) * p.len;
            const bodyColor = p.shade ? PALETTE.WATER_BRIGHT : PALETTE.WATER_DIM;
            PixelRenderer.line(ctx, p.x - dx, p.y - p.len, p.x, p.y, bodyColor, 1);
            // Crisp bright tip pixel for foreground depth
            PixelRenderer.px(ctx, p.x, p.y, PALETTE.WATER_CREST);
          }
        }

        renderGroundWater(ctx) {
          const items = this.groundWaterPool.items;
          const count = this.groundWaterPool.activeCount;
          for (let i = 0; i < count; i++) {
            const d = items[i];
            const fade = d.life / d.maxLife;
            const col = fade > 0.72 ? PALETTE.SLATE_LIGHT : d.color;
            PixelRenderer.rect(ctx, d.x, d.y, d.size, 1, col);
          }
        }
      }

      // ==========================================================================
      // 6. MATERIAL-AWARE IMPACT & SPLASH SYSTEM
      // ==========================================================================
      class ImpactAndSplashSystem {
        constructor(surfaces) {
          this.surfaces = surfaces;
          // Pool for transient surface impact crowns, wet glints & soil stains
          this.impactPool = new ParticlePool(300, () => ({
            active: false,
            x: 0, y: 0,
            life: 0, maxLife: 0.16,
            type: 'CROWN', // 'CROWN' | 'GLINT' | 'SOIL_STAIN' | 'LEAF_SHIMMER'
            dirX: 0
          }));

          // Surface wetness level [0..1]
          this.wetness = 0.72;
        }

        clear() {
          this.impactPool.clear();
          this.wetness = 0.65;
        }

        update(dt, targetWetness) {
          // Smoothly approach target surface wetness based on rain intensity
          const rate = targetWetness > this.wetness ? 0.18 : 0.04;
          this.wetness = MathUtils.lerp(this.wetness, targetWetness, Math.min(1, rate * dt * 4));

          for (let i = this.impactPool.activeCount - 1; i >= 0; i--) {
            const item = this.impactPool.items[i];
            item.life += dt;
            if (item.life >= item.maxLife) {
              this.impactPool.release(i);
            }
          }
        }

        spawnImpactEffect(x, y, type, maxLife, dirX = 0) {
          const item = this.impactPool.acquire();
          if (!item) return;
          item.x = x;
          item.y = y;
          item.life = 0;
          item.maxLife = maxLife;
          item.type = type;
          item.dirX = dirX;
        }

        /**
         * Handles exact surface collision response tailored to each material.
         */
        onRainImpact(x, y, segment, inVx, inVy, energy, rainSystem, puddleSystem, features) {
          const mat = segment.material;

          switch (mat) {
            case SURFACE_MATERIALS.POCA: {
              if (!features.puddles) {
                if (features.groundEffects) {
                  this.spawnSoilSplash(x, y, energy, rainSystem);
                }
                return;
              }
              const puddle = this.surfaces.getPuddleAt(x);
              if (puddle) {
                const maxRx = (6 + Math.random() * 7) * Math.min(1.45, energy);
                puddleSystem.spawnRipple(x, puddle.y, maxRx, puddle, 0.85 * energy);
              }
              // Small vertical rebounding droplets from puddle surface
              if (features.groundEffects) {
                const count = energy > 1.2 ? 3 : 2;
                for (let i = 0; i < count; i++) {
                  const spread = (Math.random() - 0.5) * 34;
                  const jumpVy = -(36 + Math.random() * 38) * Math.min(1.3, energy);
                  const col = i === 0 ? PALETTE.WATER_BRIGHT : PALETTE.WATER_DIM;
                  rainSystem.spawnGroundDroplet(
                    x, y - 1, spread, jumpVy,
                    0.22 + Math.random() * 0.14,
                    col, 1, i === 0
                  );
                }
              }
              break;
            }

            case SURFACE_MATERIALS.TERRA: {
              if (!features.groundEffects) return;
              this.spawnSoilSplash(x, y, energy, rainSystem);
              break;
            }

            case SURFACE_MATERIALS.PEDRA: {
              if (!features.groundEffects) return;
              // Crisp rebounding droplets deflected along rock surface normal
              const count = energy > 1.2 ? 4 : 3;
              for (let i = 0; i < count; i++) {
                const tangent = (Math.random() - 0.5) * 46 + segment.slopeDir * 16;
                const bounceSpeed = (34 + Math.random() * 36) * Math.min(1.3, energy);
                const vx = segment.nx * bounceSpeed + tangent;
                const vy = segment.ny * bounceSpeed - 12;
                const col = i === 0 ? PALETTE.WATER_BRIGHT : PALETTE.SLATE_LIGHT;
                rainSystem.spawnGroundDroplet(
                  x + segment.nx, y + segment.ny,
                  vx, vy,
                  0.20 + Math.random() * 0.16,
                  col, 1, true
                );
              }
              this.spawnImpactEffect(x, y - 1, 'GLINT', 0.24);
              break;
            }

            case SURFACE_MATERIALS.MADEIRA: {
              if (!features.groundEffects) return;
              for (let i = 0; i < 2; i++) {
                const vx = (Math.random() - 0.5) * 28 + 10;
                const vy = -(24 + Math.random() * 24);
                rainSystem.spawnGroundDroplet(x, y - 1, vx, vy, 0.18 + Math.random() * 0.1, PALETTE.WATER_DIM, 1, false);
              }
              this.spawnImpactEffect(x, y - 1, 'CROWN', 0.14);
              break;
            }

            case SURFACE_MATERIALS.TELHADO: {
              // Roof tiles deflect water down-slope and feed eave drips
              if (features.groundEffects) {
                for (let i = 0; i < 2; i++) {
                  const vx = 18 + Math.random() * 28;
                  const vy = -(18 + Math.random() * 22);
                  rainSystem.spawnGroundDroplet(x, y - 1, vx, vy, 0.16 + Math.random() * 0.1, PALETTE.WATER_DIM, 1, false);
                }
                this.spawnImpactEffect(x, y - 1, 'CROWN', 0.13, 1);
              }
              break;
            }

            case SURFACE_MATERIALS.GALHOS: {
              // Cedar needles absorb momentum, shimmer briefly, and shed occasional mist
              if (features.groundEffects) {
                this.spawnImpactEffect(x, y + 1, 'LEAF_SHIMMER', 0.28);
                if (Math.random() < 0.35) {
                  rainSystem.spawnGroundDroplet(
                    x + (Math.random() - 0.5) * 4,
                    y + 3,
                    (Math.random() - 0.5) * 14,
                    12 + Math.random() * 18,
                    0.22,
                    PALETTE.SLATE_LIGHT,
                    1,
                    false
                  );
                }
              }
              break;
            }
          }
        }

        spawnSoilSplash(x, y, energy, rainSystem) {
          const count = energy > 1.2 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const vx = (Math.random() - 0.5) * 26;
            const vy = -(26 + Math.random() * 26) * Math.min(1.25, energy);
            const col = i === 0 ? PALETTE.WATER_DIM : PALETTE.SLATE_LIGHT;
            rainSystem.spawnGroundDroplet(x, y - 1, vx, vy, 0.18 + Math.random() * 0.12, col, 1, false);
          }
          this.spawnImpactEffect(x, y - 1, 'CROWN', 0.15);
          if (Math.random() < 0.45) {
            this.spawnImpactEffect(x, y, 'SOIL_STAIN', 0.85);
          }
        }

        render(ctx) {
          const items = this.impactPool.items;
          const count = this.impactPool.activeCount;
          for (let i = 0; i < count; i++) {
            const item = items[i];
            const t = item.life / item.maxLife;
            const ix = item.x | 0;
            const iy = item.y | 0;

            if (item.type === 'CROWN') {
              // Tiny 3-pixel splash crown that opens and fades
              const spread = t < 0.4 ? 1 : 2;
              const col = t < 0.45 ? PALETTE.WATER_BRIGHT : PALETTE.SLATE_LIGHT;
              PixelRenderer.px(ctx, ix - spread, iy, col);
              PixelRenderer.px(ctx, ix + spread + item.dirX, iy, col);
              if (t < 0.35) {
                PixelRenderer.px(ctx, ix, iy - 1, PALETTE.WATER_CREST);
              }
            } else if (item.type === 'GLINT') {
              // Crisp wet stone specular pixel
              const col = t < 0.4 ? PALETTE.WATER_CREST : PALETTE.WATER_DIM;
              PixelRenderer.px(ctx, ix, iy, col);
              if (t < 0.3) PixelRenderer.px(ctx, ix + 1, iy, PALETTE.SLATE_LIGHT);
            } else if (item.type === 'LEAF_SHIMMER') {
              // Subtle needle-tip water bead glint
              const col = t < 0.5 ? PALETTE.WATER_DIM : PALETTE.SLATE_MID;
              PixelRenderer.px(ctx, ix, iy, col);
            } else if (item.type === 'SOIL_STAIN') {
              // Dark damp spot on earth
              PixelRenderer.rect(ctx, ix - 1, iy, 3, 1, PALETTE.SOIL_WET);
            }
          }
        }
      }

      // ==========================================================================
      // 7. PIXEL-ART PUDDLE & CONCENTRIC RIPPLE SYSTEM
      // ==========================================================================
      class PuddleAndRippleSystem {
        constructor(surfaces) {
          this.surfaces = surfaces;
          this.ripplePool = new ParticlePool(160, () => ({
            active: false,
            x: 0,
            y: 0,
            rx: 1,
            maxRx: 10,
            speed: 14,
            strength: 1.0,
            puddle: null,
            phase: 0
          }));
          this.time = 0;
        }

        clear() {
          this.ripplePool.clear();
          this.time = 0;
        }

        spawnRipple(x, y, maxRx, puddle, strength = 1.0) {
          if (!puddle) return;
          const r = this.ripplePool.acquire();
          if (!r) return;
          r.x = MathUtils.clamp(x, puddle.x1 + 2, puddle.x2 - 2);
          r.y = puddle.y + 1 + ((Math.random() * Math.max(1, puddle.depth - 2)) | 0);
          r.rx = 1.5;
          r.maxRx = MathUtils.clamp(maxRx, 4, 18);
          r.speed = 11 + Math.random() * 5;
          r.strength = strength;
          r.puddle = puddle;
          r.phase = (Math.random() * 8) | 0;
        }

        update(dt, windVel) {
          this.time += dt;
          for (let i = this.ripplePool.activeCount - 1; i >= 0; i--) {
            const r = this.ripplePool.items[i];
            r.rx += r.speed * dt;
            r.x += windVel * 0.03 * dt; // Slight surface wind drift
            if (r.rx >= r.maxRx) {
              this.ripplePool.release(i);
            }
          }
        }

        render(ctx, enabled) {
          if (!enabled) return;

          const puddles = this.surfaces.puddles;
          const t = this.time;

          // 1. Render puddle basins, mirror reflections, and subtle surface shimmer
          for (let i = 0; i < puddles.length; i++) {
            const p = puddles[i];
            const w = p.x2 - p.x1;

            // Recessed dark water surface
            PixelRenderer.rect(ctx, p.x1, p.y, w, p.depth, PALETTE.NIGHT_MID);
            PixelRenderer.rect(ctx, p.x1 + 1, p.y + 1, w - 2, p.depth - 1, PALETTE.SLATE_DARK);

            // Reflected cedar tree vertical columns & distant Torii tint
            for (let x = p.x1 + 3; x < p.x2 - 3; x += 2) {
              const treeReflect = MathUtils.hash2D(x >> 2, i + 17);
              if (treeReflect > 0.48) {
                const waveShift = Math.round(Math.sin(t * 2.4 + x * 0.25) * 0.7);
                const col = treeReflect > 0.78 ? PALETTE.CEDAR_MID : PALETTE.CEDAR_DARK;
                PixelRenderer.rect(ctx, x + waveShift, p.y + 1, 1, p.depth - 2, col);
              }
            }

            // Rare pale straw-gold reflections from the distant Toro stone lantern
            if (p.lanternWeight > 0.15) {
              const lanternX = 315;
              const startX = Math.max(p.x1 + 4, lanternX - 24);
              const endX = Math.min(p.x2 - 4, lanternX + 24);
              for (let x = startX; x <= endX; x += 3) {
                const dist = Math.abs(x - lanternX);
                const prob = (1 - dist / 26) * p.lanternWeight;
                const shimmer = Math.sin(t * 3.8 + x * 0.6);
                if (shimmer > 0.25 && MathUtils.hash2D(x, (t * 6) | 0) < prob) {
                  const row = 1 + ((x + ((t * 2) | 0)) % Math.max(1, p.depth - 2));
                  const strawCol = dist < 9 && shimmer > 0.65 ? PALETTE.STRAW_GLINT : PALETTE.STRAW_DIM;
                  PixelRenderer.px(ctx, x, p.y + row, strawCol);
                }
              }
            }

            // Wet rim bevel along puddle edges
            PixelRenderer.rect(ctx, p.x1 + 1, p.y, w - 2, 1, PALETTE.SLATE_MID);

            // Animated horizontal micro-wave shimmer
            const shimmerCount = Math.max(2, (w / 24) | 0);
            for (let s = 0; s < shimmerCount; s++) {
              const sx = p.x1 + 4 + (((s * 23 + t * 5.5) % (w - 10)) | 0);
              const sy = p.y + 1 + (s % Math.max(1, p.depth - 2));
              PixelRenderer.rect(ctx, sx, sy, 2, 1, PALETTE.SLATE_LIGHT);
            }
          }

          // 2. Render expanding pixel-art concentric elliptical ripples
          const ripples = this.ripplePool.items;
          const rCount = this.ripplePool.activeCount;
          for (let i = 0; i < rCount; i++) {
            const r = ripples[i];
            const progress = r.rx / r.maxRx;
            const rxInt = Math.round(r.rx);
            // Perspective foreshortening (~3.3:1) for side-view water surface
            const ryInt = Math.max(1, Math.round(rxInt * 0.30));

            let color = PALETTE.WATER_BRIGHT;
            let dashMask = 0;

            if (progress > 0.75) {
              color = PALETTE.SLATE_MID;
              dashMask = 1; // Broken pixel ring as ripple dissipates
            } else if (progress > 0.50) {
              color = PALETTE.SLATE_LIGHT;
              dashMask = 3;
            } else if (progress > 0.25) {
              color = PALETTE.WATER_DIM;
            } else if (r.strength > 0.75) {
              color = PALETTE.WATER_CREST;
            }

            PixelRenderer.pixelEllipse(
              ctx,
              r.x,
              r.y,
              rxInt,
              ryInt,
              color,
              dashMask,
              r.phase,
              r.puddle.x1 + 1,
              r.puddle.x2 - 1
            );
          }
        }
      }

      // ==========================================================================
      // 8. ACCUMULATING DRIPS (GOTEIRAS) & RUNOFF STREAMS (ESCOAMENTO)
      // ==========================================================================
      class DripAndRunoffSystem {
        constructor(surfaces) {
          this.surfaces = surfaces;
          this.fallingDripPool = new ParticlePool(120, () => ({
            active: false,
            x: 0, y: 0,
            vx: 0, vy: 0,
            tailLen: 2
          }));
          this.runoffTime = 0;
          this._hitScratch = { hit: false, t: 0, x: 0, y: 0, segment: null };
        }

        clear() {
          this.fallingDripPool.clear();
          this.runoffTime = 0;
          const emitters = this.surfaces.dripEmitters;
          for (let i = 0; i < emitters.length; i++) {
            emitters[i].charge = MathUtils.hash2D(emitters[i].x, emitters[i].y) * 0.75;
          }
        }

        update(dt, params, windVel, rainSystem, impactSystem, puddleSystem, features) {
          this.runoffTime += dt * Math.max(0.15, params.runoffMult);

          if (!features.drips) return;

          // 1. Accumulate moisture at drip emitters & release heavy drops under gravity
          const emitters = this.surfaces.dripEmitters;
          for (let i = 0; i < emitters.length; i++) {
            const e = emitters[i];
            e.charge += e.baseRate * params.dripMult * 0.42 * dt;
            if (e.charge >= 1.0) {
              e.charge -= 1.0;
              const d = this.fallingDripPool.acquire();
              if (d) {
                d.x = e.x;
                d.y = e.y + 2;
                d.vx = windVel * 0.12;
                d.vy = 28; // Initial detachment speed
                d.tailLen = 2;
              }
            }
          }

          // 2. Integrate falling drips with gravity & exact surface collision
          const gravity = 460;
          const hit = this._hitScratch;
          for (let i = this.fallingDripPool.activeCount - 1; i >= 0; i--) {
            const d = this.fallingDripPool.items[i];
            d.vx += windVel * 0.38 * dt;
            d.vy += gravity * dt;
            d.tailLen = Math.min(6, 2 + ((d.vy / 85) | 0));

            const nx = d.x + d.vx * dt;
            const ny = d.y + d.vy * dt;

            if (this.surfaces.raycast(d.x, d.y, nx, ny, 3, hit)) {
              // Heavy drip impact generates distinct ripple/splash
              impactSystem.onRainImpact(hit.x, hit.y, hit.segment, d.vx, d.vy, 1.35, rainSystem, puddleSystem, features);
              this.fallingDripPool.release(i);
              continue;
            }

            d.x = nx;
            d.y = ny;
            if (d.y > this.surfaces.height + 10) {
              this.fallingDripPool.release(i);
            }
          }
        }

        render(ctx, params, features) {
          // 1. Render animated surface runoff rivulets (escoamento)
          if (params.runoffMult > 0.08) {
            const paths = this.surfaces.runoffPaths;
            for (let i = 0; i < paths.length; i++) {
              const path = paths[i];
              const pts = path.points;
              for (let s = 0; s < pts.length - 1; s++) {
                const ax = pts[s][0];
                const ay = pts[s][1];
                const bx = pts[s + 1][0];
                const by = pts[s + 1][1];
                const segLen = Math.hypot(bx - ax, by - ay) || 1;
                const spacing = 11;
                const offset = (this.runoffTime * path.speed + i * 3.7) % spacing;

                for (let dist = offset; dist < segLen; dist += spacing) {
                  const t = dist / segLen;
                  const rx = Math.round(ax + (bx - ax) * t);
                  const ry = Math.round(ay + (by - ay) * t);
                  const col = path.material === SURFACE_MATERIALS.TELHADO
                    ? PALETTE.WATER_DIM
                    : PALETTE.SLATE_LIGHT;
                  PixelRenderer.px(ctx, rx, ry, col);
                  if (dist + 1 < segLen) {
                    const t2 = (dist + 1) / segLen;
                    PixelRenderer.px(
                      ctx,
                      Math.round(ax + (bx - ax) * t2),
                      Math.round(ay + (by - ay) * t2),
                      PALETTE.SLATE_MID
                    );
                  }
                }
              }
            }
          }

          if (!features.drips) return;

          // 2. Render visually accumulating droplets clinging to eaves, wood, and cedar tips
          const emitters = this.surfaces.dripEmitters;
          for (let i = 0; i < emitters.length; i++) {
            const e = emitters[i];
            const c = e.charge;
            if (c < 0.32) continue;

            const ex = e.x | 0;
            const ey = e.y | 0;
            if (c < 0.65) {
              // Small forming bead
              PixelRenderer.px(ctx, ex, ey, PALETTE.WATER_DIM);
            } else if (c < 0.88) {
              // Swelling teardrop
              PixelRenderer.px(ctx, ex, ey, PALETTE.SLATE_LIGHT);
              PixelRenderer.px(ctx, ex, ey + 1, PALETTE.WATER_BRIGHT);
            } else {
              // Heavy drop about to detach
              PixelRenderer.px(ctx, ex, ey, PALETTE.SLATE_LIGHT);
              PixelRenderer.rect(ctx, ex, ey + 1, 2, 1, PALETTE.WATER_BRIGHT);
              PixelRenderer.px(ctx, ex, ey + 2, PALETTE.WATER_CREST);
            }
          }

          // 3. Render falling drips
          const drips = this.fallingDripPool.items;
          const count = this.fallingDripPool.activeCount;
          for (let i = 0; i < count; i++) {
            const d = drips[i];
            const dx = d.x | 0;
            const dy = d.y | 0;
            PixelRenderer.rect(ctx, dx, dy - d.tailLen + 1, 1, d.tailLen, PALETTE.WATER_DIM);
            PixelRenderer.px(ctx, dx, dy, PALETTE.WATER_CREST);
          }
        }
      }

      // ==========================================================================
      // 9. FEUDAL JAPANESE CEDAR FOREST SCENE RENDERER (OFFSCREEN CACHED + DYNAMIC)
      // ==========================================================================
      // 10. RONIN WEATHER PUBLIC ENGINE API
      // ==========================================================================
      class RoninWeatherEngine {
        constructor() {
          this.surfaces = new WorldSurfaces();
          this.rain = new RainSystem(this.surfaces);
          this.impacts = new ImpactAndSplashSystem(this.surfaces);
          this.puddles = new PuddleAndRippleSystem(this.surfaces);
          this.drips = new DripAndRunoffSystem(this.surfaces);
          this.enabled = true; this.paused = false; this.timeScale = 1; this.elapsed = 0;
          this.viewportWidth = 480; this.viewportHeight = 270; this.cameraX = 0;
          this.intensityKey = "NORMAL"; this.targetPreset = INTENSITY_PRESETS.NORMAL;
          this.currentParams = {
            distantRate: this.targetPreset.distantRate, midRate: this.targetPreset.midRate,
            nearRate: this.targetPreset.nearRate, speedMult: this.targetPreset.speedMult,
            dripMult: this.targetPreset.dripMult, runoffMult: this.targetPreset.runoffMult,
            wetTarget: this.targetPreset.wetTarget
          };
          this.windDirection = 1; this.windStrength = 0.25; this.effectiveWindVel = 32;
          this.features = { groundEffects: true, drips: true, puddles: true };
          this.recomputeWind(0); this.reset();
        }
        setViewport(width, height) {
          this.viewportWidth = Math.max(320, Math.floor(Number(width) || 480));
          this.viewportHeight = Math.max(180, Math.floor(Number(height) || 270));
        }
        setEnvironmentSurfaces(data = {}) { this.surfaces.setEnvironmentSurfaces(data); this.reset(); }
        seedInitialPuddleRipples() {
          if (!this.features.puddles) return;
          for (const p of this.surfaces.puddles) {
            const mid = (p.x1 + p.x2) * 0.5;
            this.puddles.spawnRipple(mid - 8, p.y, 7, p, 0.75);
            this.puddles.spawnRipple(mid + 9, p.y, 9, p, 0.85);
          }
        }
        recomputeWind(time) {
          const gust = 1 + Math.sin(time * 0.85) * 0.16 + Math.cos(time * 2.1) * 0.08;
          this.effectiveWindVel = this.windDirection * this.windStrength * 145 * gust;
        }
        update(deltaTime, context = {}) {
          if (!this.enabled || this.paused) return;
          if (Number.isFinite(context.cameraX)) this.cameraX = context.cameraX;
          if (Number.isFinite(context.viewportWidth)) this.viewportWidth = context.viewportWidth;
          if (Number.isFinite(context.viewportHeight)) this.viewportHeight = context.viewportHeight;
          const dt = MathUtils.clamp(Number(deltaTime) || 0, 0, 0.05) * this.timeScale;
          if (dt <= 0) return;
          this.elapsed += dt; this.recomputeWind(this.elapsed);
          const blend = Math.min(1, dt * 2.6), cur = this.currentParams, tgt = this.targetPreset;
          cur.distantRate = MathUtils.lerp(cur.distantRate, tgt.distantRate, blend);
          cur.midRate = MathUtils.lerp(cur.midRate, tgt.midRate, blend);
          cur.nearRate = MathUtils.lerp(cur.nearRate, tgt.nearRate, blend);
          cur.speedMult = MathUtils.lerp(cur.speedMult, tgt.speedMult, blend);
          cur.dripMult = MathUtils.lerp(cur.dripMult, tgt.dripMult, blend);
          cur.runoffMult = MathUtils.lerp(cur.runoffMult, tgt.runoffMult, blend);
          cur.wetTarget = MathUtils.lerp(cur.wetTarget, tgt.wetTarget, blend);
          this.rain.update(dt, cur, this.effectiveWindVel, this.impacts, this.puddles,
            this.features, this.cameraX, this.viewportWidth);
          this.impacts.update(dt, cur.wetTarget);
          this.puddles.update(dt, this.effectiveWindVel);
          this.drips.update(dt, cur, this.effectiveWindVel, this.rain,
            this.impacts, this.puddles, this.features);
        }
        renderPlane(ctx, plane, cameraX = this.cameraX) {
          if (!this.enabled) return;
          const factor = plane === 0 ? 0.25 : (plane === 2 ? 1.35 : 1);
          ctx.save(); ctx.translate(-cameraX * factor, 0);
          if (plane === 0) this.rain.renderDistant(ctx);
          else if (plane === 1) this.rain.renderMidground(ctx);
          else if (plane === 2) this.rain.renderForeground(ctx);
          ctx.restore();
        }
        renderGround(ctx, cameraX = this.cameraX) {
          if (!this.enabled) return;
          ctx.save(); ctx.translate(-cameraX, 0);
          if (this.features.puddles) this.puddles.render(ctx, true);
          this.drips.render(ctx, this.currentParams, this.features);
          this.impacts.render(ctx);
          if (this.features.groundEffects) this.rain.renderGroundWater(ctx);
          ctx.restore();
        }
        render(ctx, cameraX = this.cameraX) {
          this.renderPlane(ctx, 0, cameraX); this.renderGround(ctx, cameraX);
          this.renderPlane(ctx, 1, cameraX); this.renderPlane(ctx, 2, cameraX);
        }
        setIntensity(level) {
          const key = String(level).toUpperCase();
          if (INTENSITY_PRESETS[key]) { this.intensityKey = key; this.targetPreset = INTENSITY_PRESETS[key]; }
        }
        setWind(direction, strength) {
          this.windDirection = MathUtils.clamp(Math.round(direction), -1, 1);
          this.windStrength = MathUtils.clamp(Number(strength), 0, 1);
          this.recomputeWind(this.elapsed);
        }
        setEnabled(value) { this.enabled = Boolean(value); }
        setPaused(value) { this.paused = Boolean(value); }
        setTimeScale(scale) { this.timeScale = MathUtils.clamp(Number(scale), 0.1, 3); }
        setFeatureEnabled(feature, value) {
          if (!Object.prototype.hasOwnProperty.call(this.features, feature)) return;
          this.features[feature] = Boolean(value);
          if (feature === "puddles" && !value) this.puddles.clear();
          if (feature === "puddles" && value) this.seedInitialPuddleRipples();
        }
        spawnSplash(x, y, color = PALETTE.WATER_DIM) {
          this.impacts.spawnImpactEffect(x, y, "CROWN", 0.16);
          this.rain.spawnGroundDroplet(x - 1, y - 1, -18 * this.windDirection, -28, 0.18, color, 1, false);
          this.rain.spawnGroundDroplet(x + 1, y - 1, 18 * this.windDirection, -24, 0.18, color, 1, false);
          const p = this.features.puddles && this.surfaces.getPuddleAt(x);
          if (p) this.puddles.spawnRipple(x, p.y, 8, p, 0.7);
        }
        reset() {
          this.elapsed = 0; this.rain.clear(); this.impacts.clear(); this.puddles.clear(); this.drips.clear();
          const p = this.targetPreset;
          this.currentParams = {
            distantRate: p.distantRate, midRate: p.midRate, nearRate: p.nearRate,
            speedMult: p.speedMult, dripMult: p.dripMult, runoffMult: p.runoffMult, wetTarget: p.wetTarget
          };
          this.recomputeWind(0);
          this.rain.seedInitialRain(this.currentParams, this.effectiveWindVel,
            this.cameraX, this.viewportWidth, this.surfaces.groundY);
          this.seedInitialPuddleRipples();
        }
        getActiveParticleCount() {
          return this.rain.distantPool.activeCount + this.rain.midPool.activeCount +
            this.rain.nearPool.activeCount + this.rain.groundWaterPool.activeCount +
            this.impacts.impactPool.activeCount + this.puddles.ripplePool.activeCount +
            this.drips.fallingDripPool.activeCount;
        }
      }

      // ==========================================================================
      // 11. STANDALONE DEMO LOOP & COMPACT HUD BINDINGS
      // ==========================================================================
      window.addEventListener('DOMContentLoaded', () => {
        const canvas = document.getElementById('ronin-canvas');
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.imageSmoothingEnabled = false;

        // Telemetry DOM nodes
        const elFps = document.getElementById('stat-fps');
        const elParticles = document.getElementById('stat-particles');
        const elIntensity = document.getElementById('stat-intensity');
        const elWind = document.getElementById('stat-wind');

        // Control DOM nodes
        const dock = document.getElementById('control-dock');
        const btnToggleHud = document.getElementById('btn-toggle-hud');
        const intensityBtns = document.querySelectorAll('#intensity-buttons .px-btn');
        const windDirBtns = document.querySelectorAll('.wind-dir-btn');
        const sliderWind = document.getElementById('slider-wind');
        const valWind = document.getElementById('val-wind');
        const sliderSpeed = document.getElementById('slider-speed');
        const valSpeed = document.getElementById('val-speed');
        const btnPause = document.getElementById('btn-pause');
        const btnReset = document.getElementById('btn-reset');
        const btnGround = document.getElementById('toggle-ground');
        const btnDrips = document.getElementById('toggle-drips');
        const btnPuddles = document.getElementById('toggle-puddles');

        function updateWindReadout() {
          const st = global.RoninWeather.getState();
          const arrow = st.windDirection < 0 ? '←' : (st.windDirection > 0 ? '→' : '•');
          elWind.textContent = `${arrow} ${st.windStrength.toFixed(2)}`;
        }

        // Intensity preset buttons
        intensityBtns.forEach((btn) => {
          btn.addEventListener('click', () => {
            const level = btn.getAttribute('data-intensity');
            global.RoninWeather.setIntensity(level);
            intensityBtns.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            elIntensity.textContent = level;
          });
        });

        // Wind direction buttons
        windDirBtns.forEach((btn) => {
          btn.addEventListener('click', () => {
            const dir = Number(btn.getAttribute('data-dir'));
            const strength = Number(sliderWind.value) / 100;
            global.RoninWeather.setWind(dir, strength);
            windDirBtns.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            updateWindReadout();
          });
        });

        // Wind strength slider
        sliderWind.addEventListener('input', () => {
          const pct = Number(sliderWind.value);
          valWind.textContent = `${pct}%`;
          const st = global.RoninWeather.getState();
          global.RoninWeather.setWind(st.windDirection, pct / 100);
          updateWindReadout();
        });

        // Simulation speed slider
        sliderSpeed.addEventListener('input', () => {
          const mult = Number(sliderSpeed.value) / 100;
          valSpeed.textContent = `${mult.toFixed(2).replace(/\.00$/, '.0')}x`;
          global.RoninWeather.setTimeScale(mult);
        });

        // Pause / Resume
        btnPause.addEventListener('click', () => {
          const st = global.RoninWeather.getState();
          const nextPaused = !st.paused;
          global.RoninWeather.setPaused(nextPaused);
          btnPause.textContent = nextPaused ? 'RETOMAR' : 'PAUSAR';
          btnPause.classList.toggle('active', nextPaused);
        });

        // Reset simulation
        btnReset.addEventListener('click', () => {
          global.RoninWeather.reset();
        });

        // Feature toggles
        function bindFeatureToggle(btn, featureKey, labelText) {
          btn.addEventListener('click', () => {
            const st = global.RoninWeather.getState();
            const nextVal = !st.features[featureKey];
            global.RoninWeather.setFeatureEnabled(featureKey, nextVal);
            btn.textContent = `${labelText}: ${nextVal ? 'ON' : 'OFF'}`;
            btn.classList.toggle('toggle-on', nextVal);
          });
        }

        bindFeatureToggle(btnGround, 'groundEffects', 'Efeitos de Chão');
        bindFeatureToggle(btnDrips, 'drips', 'Goteiras');
        bindFeatureToggle(btnPuddles, 'puddles', 'Poças');

        // Collapsible control dock (button & keyboard shortcut H)
        const toggleDock = () => dock.classList.toggle('collapsed');
        btnToggleHud.addEventListener('click', toggleDock);
        window.addEventListener('keydown', (e) => {
          if (e.key === 'h' || e.key === 'H') {
            toggleDock();
          } else if (e.code === 'Space') {
            e.preventDefault();
            btnPause.click();
          }
        });

        // Main fixed-step / delta-time render loop
        let lastTime = performance.now();
        let fpsFrames = 0;
        let fpsTimer = 0;

        function frame(now) {
          const dt = (now - lastTime) * 0.001;
          lastTime = now;

          global.RoninWeather.update(dt);
          global.RoninWeather.render(ctx);

          // Update discrete telemetry every 250ms
          fpsFrames++;
          fpsTimer += dt;
          if (fpsTimer >= 0.25) {
            const fps = Math.round(fpsFrames / fpsTimer);
            elFps.textContent = String(fps);
            elParticles.textContent = String(global.RoninWeather.getActiveParticleCount());
            fpsFrames = 0;
            fpsTimer = 0;
          }

          requestAnimationFrame(frame);
        }

        updateWindReadout();
        requestAnimationFrame(frame);
      });
          const engine = new RoninWeatherEngine();
      const legacyPresets = Object.freeze({
        light: { label: "LEVE", engine: "GAROA", audioMult: 0.65 },
        normal: { label: "NORMAL", engine: "NORMAL", audioMult: 1 },
        heavy: { label: "INTENSA", engine: "FORTE", audioMult: 1.35 }
      });
      const legacy = {
        presets: { light: { label: "LEVE" }, normal: { label: "NORMAL" }, heavy: { label: "INTENSA" } },
        intensity: "normal",
        setIntensity(key) {
          const preset = legacyPresets[String(key || "").toLowerCase()];
          if (!preset) return;
          this.intensity = String(key).toLowerCase();
          engine.setIntensity(preset.engine);
          global.RoninAudio?.setIntensityMultiplier(preset.audioMult);
        },
        getIntensity() { return this.intensity; },
        setPixelScale() {},
        setViewport(w, h) { engine.setViewport(w, h); },
        setEnvironmentSurfaces(data) { engine.setEnvironmentSurfaces(data); },
        update(dt, context) { engine.update(dt, context); },
        renderPlane(ctx, plane, cameraX) { engine.renderPlane(ctx, plane, cameraX); },
        renderGround(ctx, cameraX) { engine.renderGround(ctx, cameraX); },
        render(ctx, cameraX) { engine.render(ctx, cameraX); },
        spawnSplash(x, y, color) { engine.spawnSplash(x, y, color); },
        setEnabled(value) { engine.setEnabled(value); },
        getActiveParticleCount() { return engine.getActiveParticleCount(); }
      };
      global.RoninWeatherSystem = legacy;
      global.RoninWeather = {
        update: (dt, context) => engine.update(dt, context),
        render: (ctx, cameraX) => engine.render(ctx, cameraX),
        renderPlane: (ctx, plane, cameraX) => engine.renderPlane(ctx, plane, cameraX),
        renderGround: (ctx, cameraX) => engine.renderGround(ctx, cameraX),
        setIntensity: (value) => engine.setIntensity(value),
        setWind: (dir, strength) => engine.setWind(dir, strength),
        setEnabled: (value) => engine.setEnabled(value),
        setPaused: (value) => engine.setPaused(value),
        setTimeScale: (value) => engine.setTimeScale(value),
        setFeatureEnabled: (feature, value) => engine.setFeatureEnabled(feature, value),
        setViewport: (w, h) => engine.setViewport(w, h),
        setEnvironmentSurfaces: (data) => engine.setEnvironmentSurfaces(data),
        reset: () => engine.reset(),
        getActiveParticleCount: () => engine.getActiveParticleCount(),
        getState: () => ({
          intensity: engine.intensityKey, windDirection: engine.windDirection,
          windStrength: engine.windStrength, paused: engine.paused,
          timeScale: engine.timeScale, features: { ...engine.features }
        })
      };
    })(window);
