/* =========================================================================
       TITLE-SCREEN.JS — MODULAR ARCHITECTURE FOR RONIN
       Includes:
       1. Strict Feudal Palette & Crisp Pixel Primitives
       2. Procedural Web Audio Ambience & Katana/Wood SFX (window.RoninAudio)
       3. Unified Reusable Weather System (window.RoninWeatherSystem)
       4. 6-Layer Parallax Environment & Pixel Samurai Renderer
       5. Title Screen API & State Controller (window.RoninTitleScreen)
       6. Cinematic Transition & Playable Gameplay Demo + Delayed HUD Init
       ========================================================================= */
    (function () {
      'use strict';

      /* -----------------------------------------------------------------------
         1. STRICT COLOR PALETTE & PIXEL PRIMITIVES
         ----------------------------------------------------------------------- */
      const PALETTE = Object.freeze({
        VOID: '#090d14',
        ABYSS: '#0d131d',
        NAVY_DEEP: '#141f30',
        NAVY_MID: '#1b2940',
        SLATE_DARK: '#39495c',
        SLATE_MID: '#5b6e82',
        SLATE_LIGHT: '#8699ad',
        STRAW_AGED: '#cbb892',
        STRAW_BRIGHT: '#e2d3b3',
        CRIMSON_DEEP: '#7a1c1c',
        CRIMSON_BRIGHT: '#992424',
        BRONZE_DARK: '#8c6d46',
        BRONZE_LIGHT: '#a88558'
      });

      const SAVE_STORAGE_KEY = 'ronin_save_v1';

      function pxRect(ctx, x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      }

      // Integer Bresenham line so angled raindrops, roofs, and blades stay 100% pixel-sharp
      function pxLine(ctx, x0, y0, x1, y1, color, pixelScale = 1) {
        x0 = Math.round(x0 * pixelScale);
        y0 = Math.round(y0 * pixelScale);
        x1 = Math.round(x1 * pixelScale);
        y1 = Math.round(y1 * pixelScale);
        const pixelSize = 1 / Math.max(1, pixelScale);
        ctx.fillStyle = color;
        const dx = Math.abs(x1 - x0);
        const dy = Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1;
        const sy = y0 < y1 ? 1 : -1;
        let err = dx - dy;

        while (true) {
          ctx.fillRect(x0 / pixelScale, y0 / pixelScale, pixelSize, pixelSize);
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 > -dy) {
            err -= dy;
            x0 += sx;
          }
          if (e2 < dx) {
            err += dx;
            y0 += sy;
          }
        }
      }

      /* -----------------------------------------------------------------------
         2. PROCEDURAL WEB AUDIO ENGINE (RAIN AMBIENCE & FEUDAL UI SFX)
         ----------------------------------------------------------------------- */
      const RoninAudio = {
        ctx: null,
        masterGain: null,
        rainGain: null,
        sfxGain: null,
        isUnlocked: false,
        masterVolume: 0.75,
        rainVolume: 0.80,
        intensityMultiplier: 1.0,

        unlock() {
          if (this.isUnlocked) {
            if (this.ctx && this.ctx.state === 'suspended') {
              this.ctx.resume().catch(() => {});
            }
            return;
          }
          try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();

            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.masterVolume;
            this.masterGain.connect(this.ctx.destination);

            this.rainGain = this.ctx.createGain();
            this.rainGain.gain.value = this.rainVolume * 0.22 * this.intensityMultiplier;
            this.rainGain.connect(this.masterGain);

            this.sfxGain = this.ctx.createGain();
            this.sfxGain.gain.value = 0.55;
            this.sfxGain.connect(this.masterGain);

            this._startRainBed();
            this.isUnlocked = true;
          } catch (err) {
            // Audio fails gracefully if blocked
          }
        },

        _startRainBed() {
          if (!this.ctx) return;
          const bufferSize = this.ctx.sampleRate * 3;
          const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
          const data = buffer.getChannelData(0);

          // Pink-ish noise for natural rain texture
          let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
          for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
            b6 = white * 0.115926;
          }

          const noiseSource = this.ctx.createBufferSource();
          noiseSource.buffer = buffer;
          noiseSource.loop = true;

          const lowpass = this.ctx.createBiquadFilter();
          lowpass.type = 'lowpass';
          lowpass.frequency.value = 1350;

          const highpass = this.ctx.createBiquadFilter();
          highpass.type = 'highpass';
          highpass.frequency.value = 240;

          noiseSource.connect(highpass);
          highpass.connect(lowpass);
          lowpass.connect(this.rainGain);
          noiseSource.start(0);
        },

        setMasterVolume(val) {
          this.masterVolume = Math.max(0, Math.min(1, val));
          if (this.masterGain && this.ctx) {
            this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.03);
          }
        },

        setRainVolume(val) {
          this.rainVolume = Math.max(0, Math.min(1, val));
          this._syncRainGain();
        },

        setIntensityMultiplier(mult) {
          this.intensityMultiplier = mult;
          this._syncRainGain();
        },

        _syncRainGain() {
          if (this.rainGain && this.ctx) {
            const target = this.rainVolume * 0.22 * this.intensityMultiplier;
            this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
          }
        },

        playNav() {
          if (!this.isUnlocked || !this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(210, now);
          osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);

          gain.gain.setValueAtTime(0.28, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

          osc.connect(gain);
          gain.connect(this.sfxGain);
          osc.start(now);
          osc.stop(now + 0.055);
        },

        playBack() {
          if (!this.isUnlocked || !this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(75, now + 0.07);

          gain.gain.setValueAtTime(0.24, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

          osc.connect(gain);
          gain.connect(this.sfxGain);
          osc.start(now);
          osc.stop(now + 0.08);
        },

        playConfirm() {
          if (!this.isUnlocked || !this.ctx) return;
          const now = this.ctx.currentTime;
          // Crisp bronze tsuba ring
          [520, 785].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = idx === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(idx === 0 ? 0.22 : 0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            osc.connect(gain);
            gain.connect(this.sfxGain);
            osc.start(now);
            osc.stop(now + 0.19);
          });
        },

        playUnsheathe() {
          if (!this.isUnlocked || !this.ctx) return;
          const now = this.ctx.currentTime;

          // Steel draw hiss (bandpass noise sweep)
          const bufLen = Math.floor(this.ctx.sampleRate * 0.36);
          const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < bufLen; i++) {
            ch[i] = (Math.random() * 2 - 1) * Math.sin((i / bufLen) * Math.PI);
          }

          const src = this.ctx.createBufferSource();
          src.buffer = buf;

          const filter = this.ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.Q.value = 9;
          filter.frequency.setValueAtTime(1400, now);
          filter.frequency.exponentialRampToValueAtTime(4200, now + 0.28);

          const gain = this.ctx.createGain();
          gain.gain.setValueAtTime(0.01, now);
          gain.gain.linearRampToValueAtTime(0.45, now + 0.12);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

          src.connect(filter);
          filter.connect(gain);
          gain.connect(this.sfxGain);
          src.start(now);

          // Tsuba click at start of draw
          const click = this.ctx.createOscillator();
          const clickGain = this.ctx.createGain();
          click.type = 'triangle';
          click.frequency.setValueAtTime(980, now);
          click.frequency.exponentialRampToValueAtTime(320, now + 0.04);
          clickGain.gain.setValueAtTime(0.35, now);
          clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
          click.connect(clickGain);
          clickGain.connect(this.sfxGain);
          click.start(now);
          click.stop(now + 0.05);
        },

        playStep() {
          if (!this.isUnlocked || !this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
          osc.frequency.exponentialRampToValueAtTime(52, now + 0.04);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
          osc.connect(gain);
          gain.connect(this.sfxGain);
          osc.start(now);
          osc.stop(now + 0.05);
        }
      };

      window.RoninAudio = RoninAudio;

      /* -----------------------------------------------------------------------
         3. UNIFIED REUSABLE WEATHER SYSTEM (window.RoninWeatherSystem)
         Shared between Main Menu and Gameplay with Object Pooling, DeltaTime,
         Multi-plane Parallax, Roof Drips, Pixel Splashes, Puddle Ripples, Mist.
         ----------------------------------------------------------------------- */
      class WeatherSystem {
        constructor() {
          this.presets = {
            light: {
              label: 'LEVE',
              activeDrops: 75,
              windAngle: -0.15,
              speedScale: 0.85,
              dripInterval: 1.45,
              audioMult: 0.65
            },
            normal: {
              label: 'NORMAL',
              activeDrops: 150,
              windAngle: -0.23,
              speedScale: 1.0,
              dripInterval: 0.85,
              audioMult: 1.0
            },
            heavy: {
              label: 'INTENSA',
              activeDrops: 250,
              windAngle: -0.33,
              speedScale: 1.22,
              dripInterval: 0.45,
              audioMult: 1.35
            }
          };

          this.intensity = 'normal';
          this.pixelScale = 1;
          this.MAX_DROPS = 260;
          this.MAX_SPLASHES = 48;
          this.MAX_RIPPLES = 14;
          this.MAX_DRIPS = 24;

          this.drops = [];
          this.splashes = [];
          this.ripples = [];
          this.drips = [];
          this.mistBands = [];
          this._mistLayoutWidth = 0;

          this.roofEmitters = [];
          this.puddles = [];
          this.groundY = 224;
          this.worldWidth = 480;
          this.worldHeight = 270;
          this.dripTimer = 0;

          this._initPools();
        }

        _initPools() {
          for (let i = 0; i < this.MAX_DROPS; i++) {
            // Distribute across 3 depth planes: 0 = far, 1 = mid (gameplay), 2 = near camera
            const plane = i % 5 === 0 ? 2 : (i % 2 === 0 ? 1 : 0);
            this.drops.push({
              x: Math.random() * 640 - 80,
              y: Math.random() * 270,
              plane,
              speed: plane === 2 ? 275 + Math.random() * 45 : (plane === 1 ? 185 + Math.random() * 35 : 115 + Math.random() * 25),
              length: plane === 2 ? 10 + Math.floor(Math.random() * 4) : (plane === 1 ? 6 + Math.floor(Math.random() * 3) : 3 + Math.floor(Math.random() * 2))
            });
          }

          for (let i = 0; i < this.MAX_SPLASHES; i++) {
            this.splashes.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.18, color: PALETTE.SLATE_LIGHT });
          }

          for (let i = 0; i < this.MAX_RIPPLES; i++) {
            this.ripples.push({ active: false, x: 0, y: 0, radius: 1, maxRadius: 8, life: 0, maxLife: 0.65 });
          }

          for (let i = 0; i < this.MAX_DRIPS; i++) {
            this.drips.push({ active: false, x: 0, y: 0, vy: 0, swell: 0, maxSwell: 0.35, targetY: 224 });
          }

        }

        setPixelScale(scale) {
          this.pixelScale = Math.max(1, Math.floor(Number(scale) || 1));
        }

        setIntensity(key) {
          if (!this.presets[key]) return;
          this.intensity = key;
          RoninAudio.setIntensityMultiplier(this.presets[key].audioMult);
        }

        getIntensity() {
          return this.intensity;
        }

        ensureMistLayout(width) {
          const worldWidth = Math.max(480, Math.round(width || this.worldWidth || 480));
          if (this._mistLayoutWidth === worldWidth && this.mistBands.length) return;

          // Keep similar mist density in every 480px viewport, even though
          // the playable world is much wider than the title-screen viewport.
          const farCount = Math.max(3, Math.ceil(worldWidth / 220));
          const nearCount = Math.max(4, Math.ceil(worldWidth / 165));
          this.mistBands = [];

          for (let i = 0; i < farCount; i++) {
            const offset = ((i * 29) % 33) - 16;
            const x = (((i + 0.5) / farCount) * worldWidth + offset + worldWidth) % worldWidth;
            this.mistBands.push({
              x: Math.round(x),
              y: 132 + (i % 3) * 17,
              w: 110 + (i % 4) * 16,
              h: 4 + (i % 2),
              speed: 4.2 + (i % 4) * 0.9,
              plane: 0
            });
          }

          for (let i = 0; i < nearCount; i++) {
            const offset = ((i * 37) % 39) - 19;
            const x = (((i + 0.5) / nearCount) * worldWidth + offset + worldWidth) % worldWidth;
            this.mistBands.push({
              x: Math.round(x),
              y: 184 + (i % 3) * 9,
              w: 86 + (i % 4) * 18,
              h: 3 + (i % 3),
              speed: 4.4 + (i % 4) * 0.85,
              plane: 1
            });
          }
          this._mistLayoutWidth = worldWidth;
        }

        setEnvironmentSurfaces({ width, height, groundY, roofEmitters, puddles }) {
          this.worldWidth = Math.max(480, Math.round(width || this.worldWidth || 480));
          this.worldHeight = height;
          this.groundY = groundY;
          this.roofEmitters = roofEmitters || [];
          this.puddles = puddles || [];
          this.ensureMistLayout(this.worldWidth);
        }

        spawnSplash(x, y, color = PALETTE.SLATE_LIGHT) {
          // Spawn 2 tiny 1px droplets arcing left and right
          let spawned = 0;
          for (let i = 0; i < this.MAX_SPLASHES && spawned < 2; i++) {
            const s = this.splashes[i];
            if (!s.active) {
              s.active = true;
              s.x = x;
              s.y = y - 1;
              const dir = spawned === 0 ? -1 : 1;
              s.vx = dir * (14 + Math.random() * 14);
              s.vy = -(22 + Math.random() * 16);
              s.life = 0;
              s.maxLife = 0.14 + Math.random() * 0.06;
              s.color = color;
              spawned++;
            }
          }
        }

        spawnRipple(x, y) {
          for (let i = 0; i < this.MAX_RIPPLES; i++) {
            const r = this.ripples[i];
            if (!r.active) {
              r.active = true;
              r.x = x;
              r.y = y;
              r.radius = 1;
              r.maxRadius = 6 + Math.floor(Math.random() * 4);
              r.life = 0;
              r.maxLife = 0.58 + Math.random() * 0.2;
              return;
            }
          }
        }

        _spawnRoofDrip() {
          if (!this.roofEmitters.length) return;
          const emitter = this.roofEmitters[Math.floor(Math.random() * this.roofEmitters.length)];
          for (let i = 0; i < this.MAX_DRIPS; i++) {
            const d = this.drips[i];
            if (!d.active) {
              d.active = true;
              d.x = emitter.x;
              d.y = emitter.y;
              d.vy = 0;
              d.swell = 0;
              d.maxSwell = 0.25 + Math.random() * 0.2;
              d.targetY = emitter.targetY || this.groundY;
              return;
            }
          }
        }

        update(dt, context) {
          const preset = this.presets[this.intensity];
          const activeCount = preset.activeDrops;
          const sinA = Math.sin(preset.windAngle);
          const cosA = Math.cos(preset.windAngle);
          const camX = context.cameraX || 0;
          const samuraiBox = context.samuraiHatBox || null;
          const rocks = context.rocks || [];

          // 1. Update the single world-space mist system with seamless wrapping.
          const mistPeriod = Math.max(1, this.worldWidth);
          for (let i = 0; i < this.mistBands.length; i++) {
            const m = this.mistBands[i];
            m.x = ((m.x + m.speed * dt) % mistPeriod + mistPeriod) % mistPeriod;
          }

          // 2. Update Raindrops
          const spanW = this.worldWidth + 160;
          for (let i = 0; i < activeCount; i++) {
            const d = this.drops[i];
            const spd = d.speed * preset.speedScale;
            d.x += sinA * spd * dt;
            d.y += cosA * spd * dt;

            // Wrap horizontally around camera view
            const parallaxFactor = d.plane === 0 ? 0.25 : (d.plane === 1 ? 1.0 : 1.35);
            const screenX = d.x - camX * parallaxFactor;
            if (screenX < -60) d.x += spanW;
            if (screenX > this.worldWidth + 80) d.x -= spanW;

            // Ground & Surface collision for Mid-Plane (gameplay plane) drops
            if (d.plane === 1) {
              let collided = false;

              // Check Samurai Kasa Hat collision
              if (
                samuraiBox &&
                d.x >= samuraiBox.x &&
                d.x <= samuraiBox.x + samuraiBox.w &&
                d.y >= samuraiBox.y &&
                d.y <= samuraiBox.y + 4
              ) {
                if (Math.random() < 0.45) {
                  this.spawnSplash(d.x, samuraiBox.y, PALETTE.STRAW_AGED);
                }
                collided = true;
              }

              // Check foreground rocks
              if (!collided) {
                for (let r = 0; r < rocks.length; r++) {
                  const rk = rocks[r];
                  if (d.x >= rk.x && d.x <= rk.x + rk.w && d.y >= rk.y && d.y <= rk.y + 4) {
                    // Solid rocks absorb the drop; no stray one-pixel particles.
                    collided = true;
                    break;
                  }
                }
              }

              // Check Ground Flagstones & Puddles
              if (!collided && d.y >= this.groundY) {
                // Check if inside any puddle
                let inPuddle = false;
                for (let p = 0; p < this.puddles.length; p++) {
                  const pud = this.puddles[p];
                  if (d.x >= pud.x && d.x <= pud.x + pud.w) {
                    inPuddle = true;
                    if (Math.random() < 0.18) {
                      this.spawnRipple(d.x, this.groundY + 1);
                    }
                    break;
                  }
                }
                // Dry flagstones absorb the drop quietly. Only real puddles
                // generate visible water motion, keeping the path free of
                // random airborne pixels.
                collided = true;
              }

              if (collided) {
                d.y = -Math.random() * 35;
                d.x = camX * parallaxFactor + Math.random() * spanW - 60;
              }
            } else if (d.y > this.worldHeight + 12) {
              d.y = -Math.random() * 30;
              d.x = camX * parallaxFactor + Math.random() * spanW - 60;
            }
          }

          // 3. Roof Drip Emitters
          this.dripTimer += dt;
          if (this.dripTimer >= preset.dripInterval) {
            this.dripTimer = 0;
            this._spawnRoofDrip();
          }

          for (let i = 0; i < this.MAX_DRIPS; i++) {
            const drip = this.drips[i];
            if (!drip.active) continue;
            if (drip.swell < drip.maxSwell) {
              drip.swell += dt;
            } else {
              drip.vy += 290 * dt;
              drip.y += drip.vy * dt;
              if (drip.y >= drip.targetY) {
                const puddle = this.puddles.find((item) => drip.x >= item.x && drip.x <= item.x + item.w);
                if (puddle) this.spawnRipple(drip.x, drip.targetY);
                drip.active = false;
              }
            }
          }

          // 4. Update Splashes
          for (let i = 0; i < this.MAX_SPLASHES; i++) {
            const s = this.splashes[i];
            if (!s.active) continue;
            s.life += dt;
            if (s.life >= s.maxLife) {
              s.active = false;
              continue;
            }
            s.vy += 150 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
          }

          // 5. Update Puddle Ripples
          for (let i = 0; i < this.MAX_RIPPLES; i++) {
            const r = this.ripples[i];
            if (!r.active) continue;
            r.life += dt;
            if (r.life >= r.maxLife) {
              r.active = false;
              continue;
            }
            const progress = r.life / r.maxLife;
            r.radius = 1 + progress * (r.maxRadius - 1);
          }
        }

        renderMistBands(ctx, plane, cameraX, parallax, color) {
          const period = Math.max(1, this.worldWidth);
          const viewportWidth = (ctx.canvas?.width || 480) / this.pixelScale;
          ctx.fillStyle = color;
          const snap = (value) => Math.round(value * this.pixelScale) / this.pixelScale;

          for (const mist of this.mistBands) {
            if (mist.plane !== plane) continue;
            const rawX = mist.x - cameraX * parallax;
            const wrappedX = ((rawX % period) + period) % period;

            // Half-logical-pixel movement maps to a whole backing pixel at 2x.
            for (const sxBase of [wrappedX - period, wrappedX, wrappedX + period]) {
              const sx = snap(sxBase);
              if (sx + mist.w < 0 || sx > viewportWidth) continue;
              ctx.fillRect(sx, Math.round(mist.y), mist.w, mist.h);
            }
          }
        }

        renderPlane(ctx, planeIndex, cameraX) {
          const preset = this.presets[this.intensity];
          const activeCount = preset.activeDrops;
          const sinA = Math.sin(preset.windAngle);
          const cosA = Math.cos(preset.windAngle);

          if (planeIndex === 0) {
            this.renderMistBands(ctx, 0, cameraX, 0.18, 'rgba(27, 41, 64, 0.34)');
          }

          // Render Raindrops belonging to planeIndex
          const parallaxFactor = planeIndex === 0 ? 0.25 : (planeIndex === 1 ? 1.0 : 1.35);
          const snapX = (value) => Math.round(value * this.pixelScale) / this.pixelScale;
          const color = planeIndex === 0
            ? PALETTE.SLATE_DARK
            : (planeIndex === 1 ? PALETTE.SLATE_MID : PALETTE.SLATE_LIGHT);

          for (let i = 0; i < activeCount; i++) {
            const d = this.drops[i];
            if (d.plane !== planeIndex) continue;
            const x0 = snapX(d.x - cameraX * parallaxFactor);
            const y0 = Math.round(d.y);
            if (planeIndex === 1 && y0 >= this.groundY - 14) continue;
            if (x0 < -16 || x0 > this.worldWidth + 16) continue;
            const x1 = snapX(x0 - sinA * d.length);
            const y1 = Math.round(y0 - cosA * d.length);
            pxLine(ctx, x0, y0, x1, y1, color, this.pixelScale);
          }

          // Mid-plane renders Roof Drips, Splashes, Ripples & Near Mist
          if (planeIndex === 1) {
            // Roof Drips (attached to Layer 4 parallax factor 0.38)
            for (let i = 0; i < this.MAX_DRIPS; i++) {
              const drip = this.drips[i];
              if (!drip.active) continue;
              const sx = snapX(drip.x - cameraX * 0.38);
              const sy = Math.round(drip.y);
              if (drip.swell < drip.maxSwell) {
                pxRect(ctx, sx, sy, 1, 2, PALETTE.SLATE_LIGHT);
              } else {
                pxRect(ctx, sx, sy - 2, 1, 3, PALETTE.SLATE_LIGHT);
              }
            }

            // Pixel Splashes
            for (let i = 0; i < this.MAX_SPLASHES; i++) {
              const s = this.splashes[i];
              if (!s.active) continue;
              ctx.fillStyle = s.color;
              ctx.fillRect(snapX(s.x - cameraX), Math.round(s.y), 1 / this.pixelScale, 1 / this.pixelScale);
            }

            // Concentric Puddle Ripples (1px pixel ellipses)
            for (let i = 0; i < this.MAX_RIPPLES; i++) {
              const r = this.ripples[i];
              if (!r.active) continue;
              const alphaRatio = 1 - r.life / r.maxLife;
              const col = alphaRatio > 0.45 ? PALETTE.SLATE_LIGHT : PALETTE.SLATE_DARK;
              const cx = snapX(r.x - cameraX);
              const cy = Math.round(r.y);
              const rx = Math.max(2, Math.round(r.radius));
              const ry = Math.max(1, Math.round(rx * 0.24));
              const pixel = 1 / this.pixelScale;
              ctx.fillStyle = col;
              // Four connected sides read as a tiny water ring, not loose dots.
              const lineX = snapX(cx - rx + 1);
              const lineW = Math.max(pixel, (rx * 2 - 1));
              ctx.fillRect(lineX, cy - ry, lineW, pixel);
              ctx.fillRect(lineX, cy + ry, lineW, pixel);
              ctx.fillRect(snapX(cx - rx), cy, pixel, pixel);
              ctx.fillRect(snapX(cx + rx), cy, pixel, pixel);
            }

            // Low ground mist is omitted so loose-looking pixels do not slide
            // along the bottom edge of the playable path.
          }
        }
      }

      window.RoninWeatherSystem = new WeatherSystem();

      /* -----------------------------------------------------------------------
         4. 6-LAYER FEUDAL PARALLAX WORLD & PIXEL SAMURAI RENDERER
         ----------------------------------------------------------------------- */
      class RoninScene {
        constructor() {
          this.width = 480;
          this.height = 270;
          this.groundY = 224;
          this.time = 0;
          this.cameraX = 0;
          this.targetCameraX = 0;
          this.mode = 'title'; // 'title' | 'transition' | 'gameplay'

          // Samurai State
          this.samurai = {
            x: 112,
            y: 224,
            vx: 0,
            vy: 0,
            facing: 1, // 1 = right, -1 = left
            onGround: true,
            state: 'idle', // 'idle' | 'run' | 'jump' | 'draw'
            stepTimer: 0
          };

          // Foreground Rocks & Puddles on the Stone Terrace
          this.rocks = [
            { x: 54, y: 218, w: 14, h: 6 },
            { x: 256, y: 219, w: 12, h: 5 },
            { x: 398, y: 217, w: 16, h: 7 },
            { x: 540, y: 218, w: 14, h: 6 }
          ];

          this.puddles = [
            { x: 148, w: 42 },
            { x: 288, w: 54 },
            { x: 446, w: 48 }
          ];

          this.reeds = [
            { x: 34, h: 20, phase: 0.2 },
            { x: 39, h: 26, phase: 1.1 },
            { x: 43, h: 17, phase: 2.0 },
            { x: 242, h: 22, phase: 0.7 },
            { x: 247, h: 28, phase: 1.9 },
            { x: 378, h: 24, phase: 0.4 },
            { x: 383, h: 19, phase: 1.5 },
            { x: 515, h: 25, phase: 0.9 }
          ];
        }

        resize(logicalW, logicalH) {
          this.width = logicalW;
          this.height = logicalH;
          this.groundY = logicalH - 46;

          if (this.mode === 'title') {
            this.samurai.x = Math.max(64, Math.round(logicalW * 0.24));
            this.samurai.y = this.groundY;
          } else {
            this.samurai.y = Math.min(this.samurai.y, this.groundY);
          }

          // Update surface coordinates for the unified weather system
          const toriiX = Math.round(logicalW * 0.56);
          const templeX = Math.round(logicalW * 0.84);
          window.RoninWeatherSystem.setEnvironmentSurfaces({
            width: logicalW,
            height: logicalH,
            groundY: this.groundY,
            roofEmitters: [
              { x: toriiX - 24, y: this.groundY - 76, targetY: this.groundY },
              { x: toriiX + 24, y: this.groundY - 76, targetY: this.groundY },
              { x: templeX - 18, y: this.groundY - 64, targetY: this.groundY },
              { x: templeX + 12, y: this.groundY - 52, targetY: this.groundY }
            ],
            puddles: this.puddles
          });
        }

        getSamuraiHatBox() {
          return {
            x: this.samurai.x - 10,
            y: this.samurai.y - 39,
            w: 20,
            h: 5
          };
        }

        update(dt, inputState) {
          this.time += dt;

          if (this.mode === 'title') {
            // Subtle breathing camera micro-drift
            this.targetCameraX = Math.sin(this.time * 0.35) * 3;
            this.cameraX += (this.targetCameraX - this.cameraX) * Math.min(1, dt * 2.5);
            this.samurai.state = 'idle';
            this.samurai.y = this.groundY;
          } else if (this.mode === 'transition') {
            // Cinematic camera settle toward samurai while drawing blade
            this.targetCameraX = this.samurai.x - Math.round(this.width * 0.34);
            this.cameraX += (this.targetCameraX - this.cameraX) * Math.min(1, dt * 3.2);
            this.samurai.state = 'draw';
          } else if (this.mode === 'gameplay') {
            const moveSpeed = 86;
            const gravity = 460;
            const jumpImpulse = -182;

            let moveDir = 0;
            if (inputState.left) moveDir -= 1;
            if (inputState.right) moveDir += 1;

            this.samurai.vx = moveDir * moveSpeed;
            if (moveDir !== 0) {
              this.samurai.facing = moveDir;
            }

            if (inputState.jump && this.samurai.onGround) {
              this.samurai.vy = jumpImpulse;
              this.samurai.onGround = false;
              RoninAudio.playStep();
            }

            this.samurai.x += this.samurai.vx * dt;
            this.samurai.vy += gravity * dt;
            this.samurai.y += this.samurai.vy * dt;

            // Clamp playable stone terrace bounds
            this.samurai.x = Math.max(28, Math.min(620, this.samurai.x));

            if (this.samurai.y >= this.groundY) {
              if (!this.samurai.onGround) {
                RoninAudio.playStep();
                window.RoninWeatherSystem.spawnSplash(this.samurai.x, this.groundY, PALETTE.SLATE_LIGHT);
              }
              this.samurai.y = this.groundY;
              this.samurai.vy = 0;
              this.samurai.onGround = true;
            }

            if (!this.samurai.onGround) {
              this.samurai.state = 'jump';
            } else if (Math.abs(this.samurai.vx) > 2) {
              this.samurai.state = 'run';
              this.samurai.stepTimer += dt;
              if (this.samurai.stepTimer >= 0.28) {
                this.samurai.stepTimer = 0;
                RoninAudio.playStep();
              }
            } else {
              this.samurai.state = 'idle';
              this.samurai.stepTimer = 0.2;
            }

            // Smooth camera follow
            this.targetCameraX = Math.max(-20, Math.min(260, this.samurai.x - Math.round(this.width * 0.36)));
            this.cameraX += (this.targetCameraX - this.cameraX) * Math.min(1, dt * 5.0);
          }

          window.RoninWeatherSystem.update(dt, {
            cameraX: this.cameraX,
            samuraiHatBox: this.getSamuraiHatBox(),
            rocks: this.rocks
          });
        }

        render(ctx) {
          const W = this.width;
          const H = this.height;
          const gY = this.groundY;
          const camX = this.cameraX;
          const weather = window.RoninWeatherSystem;

          // ===================================================================
          // LAYER 1: NOCTURNAL SKY, VEILED CRESCENT MOON & HIGH CLOUDS (0.02x)
          // ===================================================================
          pxRect(ctx, 0, 0, W, H, PALETTE.VOID);

          // High nocturnal cloud strata
          const cloudDrift = Math.floor(this.time * 1.4 - camX * 0.02);
          pxRect(ctx, 0, Math.round(H * 0.14), W, 14, PALETTE.ABYSS);
          pxRect(ctx, 0, Math.round(H * 0.26), W, 18, PALETTE.NAVY_DEEP);

          // Veiled Crescent Moon (Upper-left/center sky, no neon glow)
          const moonX = Math.round(W * 0.38 - camX * 0.02);
          const moonY = Math.round(H * 0.21);
          pxRect(ctx, moonX - 6, moonY - 6, 12, 12, PALETTE.STRAW_AGED);
          pxRect(ctx, moonX - 7, moonY - 4, 14, 8, PALETTE.STRAW_AGED);
          pxRect(ctx, moonX - 4, moonY - 7, 8, 14, PALETTE.STRAW_AGED);
          // Shadow bite for crescent
          pxRect(ctx, moonX - 3, moonY - 7, 10, 11, PALETTE.VOID);
          pxRect(ctx, moonX - 2, moonY - 8, 10, 11, PALETTE.VOID);
          // Thin drifting cloud wisp partially veiling moon
          const wispX = ((cloudDrift % (W + 120)) + W + 120) % (W + 120) - 60;
          pxRect(ctx, wispX, moonY + 1, 56, 2, PALETTE.NAVY_DEEP);
          pxRect(ctx, (wispX + 190) % (W + 80) - 40, moonY - 4, 44, 2, PALETTE.ABYSS);

          // ===================================================================
          // LAYER 2: DISTANT MISTY MOUNTAIN SILHOUETTES (0.08x)
          // ===================================================================
          const mShift = Math.round(camX * 0.08);
          this._drawMountainRidge(ctx, -40 - mShift, gY - 24, [
            [0, 52], [48, 18], [94, 44], [156, 8], [224, 48],
            [292, 16], [358, 42], [430, 12], [510, 46], [580, 24]
          ], PALETTE.NAVY_DEEP, PALETTE.NAVY_MID);

          // ===================================================================
          // LAYER 3: MID-DISTANCE PINE RIDGE & DISTANT PAGODA (0.18x)
          // ===================================================================
          const pShift = Math.round(camX * 0.18);
          pxRect(ctx, 0, gY - 46, W, 46, PALETTE.NAVY_MID);

          // Distant Pagoda Silhouette on misty ridge
          const pagX = Math.round(W * 0.44) - pShift;
          const pagBaseY = gY - 46;
          pxRect(ctx, pagX - 7, pagBaseY - 28, 14, 28, PALETTE.NAVY_MID);
          // 3 tiered pagoda roofs
          for (let tier = 0; tier < 3; tier++) {
            const ry = pagBaseY - 12 - tier * 8;
            const rw = 24 - tier * 4;
            pxRect(ctx, pagX - Math.floor(rw / 2), ry, rw, 2, PALETTE.NAVY_DEEP);
            pxRect(ctx, pagX - Math.floor(rw / 2) - 2, ry - 1, 3, 1, PALETTE.NAVY_DEEP);
            pxRect(ctx, pagX + Math.floor(rw / 2) - 1, ry - 1, 3, 1, PALETTE.NAVY_DEEP);
          }
          // Spire (sorin)
          pxRect(ctx, pagX, pagBaseY - 36, 1, 8, PALETTE.SLATE_DARK);

          // Rolling pine silhouettes along ridge
          for (let tx = -20 - (pShift % 18); tx < W + 24; tx += 18) {
            const th = 12 + ((Math.abs(tx + pShift) * 7) % 10);
            const ty = gY - 45;
            for (let row = 0; row < th; row += 2) {
              const span = Math.max(1, Math.floor((row / th) * 9));
              pxRect(ctx, tx - span, ty - th + row, span * 2 + 1, 2, PALETTE.NAVY_DEEP);
            }
          }

          // Far Rain Plane (Plane 0) & Valley Mist
          weather.renderPlane(ctx, 0, camX);

          // ===================================================================
          // LAYER 4: WEATHERED TORII GATE, TEMPLE EAVES & SWAYING LANTERNS (0.38x)
          // ===================================================================
          const l4Shift = Math.round(camX * 0.38);
          const toriiX = Math.round(W * 0.56) - l4Shift;
          this._drawToriiGate(ctx, toriiX, gY - 6);

          const templeX = Math.round(W * 0.84) - l4Shift;
          this._drawTempleEaves(ctx, templeX, gY - 6);

          // ===================================================================
          // LAYER 5: FOREGROUND WET STONE TERRACE, PUDDLES, REEDS & SAMURAI (1.0x)
          // ===================================================================
          const fgShift = Math.round(camX);

          // Swaying bamboo / pampas reeds in wind
          for (let i = 0; i < this.reeds.length; i++) {
            const rd = this.reeds[i];
            const rx = rd.x - fgShift;
            if (rx < -12 || rx > W + 12) continue;
            const sway = Math.round(Math.sin(this.time * 2.2 + rd.phase) * 2.2 + 1);
            pxLine(ctx, rx, gY, rx + sway, gY - rd.h, PALETTE.SLATE_DARK);
            pxLine(ctx, rx + sway, gY - rd.h, rx + sway + 2, gY - rd.h - 3, PALETTE.SLATE_MID);
          }

          // Stone Terrace Base
          pxRect(ctx, 0, gY, W, H - gY, PALETTE.ABYSS);
          // Top wet stone lip highlight
          pxRect(ctx, 0, gY, W, 1, PALETTE.SLATE_DARK);
          pxRect(ctx, 0, gY + 1, W, 2, PALETTE.NAVY_MID);

          // Carved Flagstone Blocks
          const stoneW = 28;
          const startBlock = Math.floor(fgShift / stoneW) - 1;
          const endBlock = startBlock + Math.ceil(W / stoneW) + 3;
          for (let b = startBlock; b <= endBlock; b++) {
            const bx = b * stoneW - fgShift;
            pxRect(ctx, bx, gY + 3, stoneW - 1, 10, PALETTE.NAVY_DEEP);
            pxRect(ctx, bx, gY + 3, stoneW - 1, 1, PALETTE.SLATE_DARK);
            pxRect(ctx, bx + 14, gY + 14, stoneW - 1, 12, PALETTE.NAVY_DEEP);
            pxRect(ctx, bx + 14, gY + 14, stoneW - 1, 1, PALETTE.SLATE_DARK);
          }

          // Shallow Rain Puddles on Flagstones (reflecting lantern & sky)
          for (let i = 0; i < this.puddles.length; i++) {
            const pud = this.puddles[i];
            const px = pud.x - fgShift;
            if (px + pud.w < 0 || px > W) continue;
            pxRect(ctx, px, gY, pud.w, 2, PALETTE.NAVY_MID);
            pxRect(ctx, px + 3, gY + 1, pud.w - 6, 1, PALETTE.SLATE_DARK);
            // Subtle reflected warm lantern glint in center puddle
            if (i === 1) {
              const shimmer = Math.round(Math.sin(this.time * 3.5) * 2);
              pxRect(ctx, px + 18 + shimmer, gY, 5, 1, PALETTE.BRONZE_DARK);
            }
          }

          // Mossy Foreground Rocks
          for (let i = 0; i < this.rocks.length; i++) {
            const rk = this.rocks[i];
            const rx = rk.x - fgShift;
            if (rx + rk.w < 0 || rx > W) continue;
            pxRect(ctx, rx + 1, rk.y, rk.w - 2, rk.h, PALETTE.NAVY_MID);
            pxRect(ctx, rx, rk.y + 2, rk.w, rk.h - 2, PALETTE.NAVY_DEEP);
            pxRect(ctx, rx + 2, rk.y, rk.w - 4, 1, PALETTE.SLATE_MID);
          }

          // Render Pixel-Art Samurai Character
          this._drawSamurai(ctx, Math.round(this.samurai.x - fgShift), Math.round(this.samurai.y));
          // Mid-Plane Raindrops, Roof Drips, Splashes & Puddle Ripples
          weather.renderPlane(ctx, 1, camX);

          // ===================================================================
          // LAYER 6: NEAR-CAMERA FRAMING & FOREGROUND RAIN STREAKS (1.35x)
          // ===================================================================
          const nearShift = Math.round(camX * 1.35);
          // Overhanging ancient pine branch silhouette in top-left corner
          const branchX = -nearShift;
          if (branchX > -120) {
            pxRect(ctx, branchX, 0, 74, 5, PALETTE.VOID);
            pxRect(ctx, branchX, 5, 52, 4, PALETTE.VOID);
            pxRect(ctx, branchX + 46, 4, 34, 4, PALETTE.VOID);
            // Pine needle clusters
            pxRect(ctx, branchX + 14, 9, 26, 5, PALETTE.VOID);
            pxRect(ctx, branchX + 54, 8, 28, 5, PALETTE.VOID);
            pxRect(ctx, branchX + 74, 3, 18, 4, PALETTE.VOID);
          }

          // Near-camera fast rain streaks
          weather.renderPlane(ctx, 2, camX);
        }

        _drawMountainRidge(ctx, offsetX, baseY, points, fillCol, ridgeCol) {
          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.moveTo(offsetX + points[0][0], baseY + 60);
          for (let i = 0; i < points.length; i++) {
            ctx.lineTo(offsetX + points[i][0], baseY + points[i][1]);
          }
          ctx.lineTo(offsetX + points[points.length - 1][0], baseY + 60);
          ctx.closePath();
          ctx.fill();

          // Crisp 1px pixel ridge highlight
          for (let i = 0; i < points.length - 1; i++) {
            pxLine(
              ctx,
              offsetX + points[i][0],
              baseY + points[i][1],
              offsetX + points[i + 1][0],
              baseY + points[i + 1][1],
              ridgeCol
            );
          }
        }

        _drawToriiGate(ctx, cx, baseY) {
          // Stone pedestals (Kamebara)
          pxRect(ctx, cx - 22, baseY - 6, 7, 6, PALETTE.SLATE_DARK);
          pxRect(ctx, cx + 15, baseY - 6, 7, 6, PALETTE.SLATE_DARK);

          // Main weathered crimson-and-shadow pillars (Hashira)
          pxRect(ctx, cx - 20, baseY - 68, 4, 62, PALETTE.CRIMSON_DEEP);
          pxRect(ctx, cx - 20, baseY - 68, 1, 62, PALETTE.CRIMSON_BRIGHT);
          pxRect(ctx, cx + 16, baseY - 68, 4, 62, PALETTE.CRIMSON_DEEP);
          pxRect(ctx, cx + 16, baseY - 68, 1, 62, PALETTE.CRIMSON_BRIGHT);

          // Lower tie beam (Nuki) with bronze wedges
          pxRect(ctx, cx - 26, baseY - 54, 52, 3, PALETTE.CRIMSON_DEEP);
          pxRect(ctx, cx - 22, baseY - 54, 2, 3, PALETTE.BRONZE_DARK);
          pxRect(ctx, cx + 20, baseY - 54, 2, 3, PALETTE.BRONZE_DARK);

          // Center strut (Gakuzuka) & Plaque
          pxRect(ctx, cx - 2, baseY - 66, 4, 12, PALETTE.NAVY_DEEP);
          pxRect(ctx, cx - 3, baseY - 63, 6, 7, PALETTE.BRONZE_DARK);
          pxRect(ctx, cx - 2, baseY - 62, 4, 5, PALETTE.VOID);

          // Upper lintel (Shimaki & Kasagi) with upturned ends
          pxRect(ctx, cx - 30, baseY - 69, 60, 3, PALETTE.CRIMSON_DEEP);
          pxRect(ctx, cx - 33, baseY - 72, 66, 3, PALETTE.NAVY_DEEP);
          pxRect(ctx, cx - 35, baseY - 74, 4, 2, PALETTE.NAVY_DEEP);
          pxRect(ctx, cx + 31, baseY - 74, 4, 2, PALETTE.NAVY_DEEP);
          pxRect(ctx, cx - 33, baseY - 72, 66, 1, PALETTE.SLATE_DARK);

          // Swaying Bronze Hanging Lantern suspended under right side of torii
          const sway = Math.round(Math.sin(this.time * 1.65) * 1.4);
          const lx = cx + 11 + sway;
          const ly = baseY - 51;
          pxLine(ctx, cx + 11, baseY - 51, lx, ly + 4, PALETTE.BRONZE_DARK);
          // Lantern roof
          pxRect(ctx, lx - 3, ly + 4, 7, 2, PALETTE.BRONZE_DARK);
          // Warm candle core (strictly aged-straw pixels, no blur/neon)
          pxRect(ctx, lx - 2, ly + 6, 5, 5, PALETTE.BRONZE_DARK);
          pxRect(ctx, lx - 1, ly + 7, 3, 3, PALETTE.STRAW_BRIGHT);
          // Lantern base
          pxRect(ctx, lx - 2, ly + 11, 5, 1, PALETTE.BRONZE_DARK);
        }

        _drawTempleEaves(ctx, cx, baseY) {
          // Stone temple foundation & timber wall
          pxRect(ctx, cx - 24, baseY - 4, 58, 4, PALETTE.SLATE_DARK);
          pxRect(ctx, cx - 18, baseY - 52, 46, 48, PALETTE.NAVY_DEEP);
          // Sliding shoji lattice (dimly lit interior)
          pxRect(ctx, cx - 8, baseY - 40, 22, 34, PALETTE.ABYSS);
          pxRect(ctx, cx - 6, baseY - 38, 18, 30, PALETTE.NAVY_MID);
          pxRect(ctx, cx + 2, baseY - 38, 1, 30, PALETTE.BRONZE_DARK);
          pxRect(ctx, cx - 6, baseY - 24, 18, 1, PALETTE.BRONZE_DARK);

          // Curved tiled temple roof eaves
          pxRect(ctx, cx - 28, baseY - 56, 64, 4, PALETTE.VOID);
          pxRect(ctx, cx - 24, baseY - 60, 56, 4, PALETTE.NAVY_DEEP);
          pxRect(ctx, cx - 18, baseY - 64, 44, 4, PALETTE.NAVY_MID);
          pxRect(ctx, cx - 28, baseY - 56, 64, 1, PALETTE.SLATE_DARK);

          // Second swaying bronze lantern hanging from temple eave
          const sway = Math.round(Math.sin(this.time * 1.65 + 0.9) * 1.5);
          const lx = cx - 22 + sway;
          const ly = baseY - 52;
          pxLine(ctx, cx - 22, baseY - 52, lx, ly + 5, PALETTE.BRONZE_DARK);
          pxRect(ctx, lx - 3, ly + 5, 7, 2, PALETTE.BRONZE_DARK);
          pxRect(ctx, lx - 2, ly + 7, 5, 5, PALETTE.BRONZE_DARK);
          pxRect(ctx, lx - 1, ly + 8, 3, 3, PALETTE.STRAW_AGED);
        }

        _drawSamurai(ctx, x, footY) {
          const f = this.samurai.facing;
          const st = this.samurai.state;

          // Subtle idle breathing cycle (1px rise/fall every ~2.8s)
          const breath = st === 'idle' ? (Math.sin(this.time * 2.2) > 0.35 ? -1 : 0) : 0;
          const runBob = st === 'run' ? Math.abs(Math.round(Math.sin(this.time * 14) * 2)) : 0;
          const bodyY = footY + breath - runBob;

          // Wind flutter phase for crimson scarf & haori hem
          const wind1 = Math.round(Math.sin(this.time * 4.4) * 1.4);
          const wind2 = Math.round(Math.cos(this.time * 5.2) * 1.6);

          // 1. Ground contact shadow
          pxRect(ctx, x - 8, footY - 1, 16, 2, PALETTE.VOID);

          // 2. Fluttering Dark Crimson Scarf Tails behind neck
          const scarfX = x - f * 5;
          const scarfY = bodyY - 26;
          pxRect(ctx, scarfX - f * 4, scarfY + wind1, 5, 2, PALETTE.CRIMSON_DEEP);
          pxRect(ctx, scarfX - f * 8, scarfY + 1 + wind2, 5, 2, PALETTE.CRIMSON_BRIGHT);

          // 3. Legs & Hakama Trousers
          if (st === 'run') {
            const stride = Math.round(Math.sin(this.time * 14) * 4);
            // Back leg
            pxRect(ctx, x - 3 - stride, footY - 12, 4, 10, PALETTE.NAVY_DEEP);
            pxRect(ctx, x - 3 - stride, footY - 2, 4, 2, PALETTE.STRAW_AGED); // tabi/sandal
            // Front leg
            pxRect(ctx, x - 1 + stride, footY - 12, 4, 10, PALETTE.NAVY_MID);
            pxRect(ctx, x - 1 + stride, footY - 2, 4, 2, PALETTE.STRAW_AGED);
          } else if (st === 'jump') {
            pxRect(ctx, x - 5, bodyY - 13, 4, 9, PALETTE.NAVY_DEEP);
            pxRect(ctx, x + 1, bodyY - 11, 4, 8, PALETTE.NAVY_MID);
          } else {
            // Heroic wide ronin idle stance
            pxRect(ctx, x - 6, footY - 13, 5, 11, PALETTE.NAVY_DEEP);
            pxRect(ctx, x + 1, footY - 13, 5, 11, PALETTE.NAVY_MID);
            // Straw sandals & tabi wraps
            pxRect(ctx, x - 6, footY - 2, 5, 2, PALETTE.STRAW_AGED);
            pxRect(ctx, x + 1, footY - 2, 5, 2, PALETTE.STRAW_AGED);
          }

          // 4. Layered Haori Cloak & Torso
          pxRect(ctx, x - 7, bodyY - 26, 14, 15, PALETTE.NAVY_DEEP);
          pxRect(ctx, x - 6, bodyY - 25, 12, 13, PALETTE.NAVY_MID);
          // Shoulder ridge highlight
          pxRect(ctx, x - 7, bodyY - 26, 14, 2, PALETTE.SLATE_DARK);
          // Fluttering lower cloak hem
          pxRect(ctx, x - 8 - f * Math.max(0, wind1), bodyY - 14, 4, 4, PALETTE.NAVY_DEEP);

          // Aged-straw chest tie cords
          pxRect(ctx, x + f * 1, bodyY - 22, 2, 1, PALETTE.STRAW_AGED);
          pxRect(ctx, x + f * 1, bodyY - 20, 2, 1, PALETTE.STRAW_AGED);

          // 5. Dark Crimson Obi Sash
          pxRect(ctx, x - 6, bodyY - 16, 12, 3, PALETTE.CRIMSON_DEEP);
          pxRect(ctx, x - 4, bodyY - 16, 8, 1, PALETTE.CRIMSON_BRIGHT);

          // 6. Katana at Left Hip (Curved Saya + Aged-Bronze Tsuba + Hilt)
          const swordRearX = x - f * 13;
          const swordRearY = bodyY - 13;
          const swordFrontX = x + f * 4;
          const swordFrontY = bodyY - 17;
          pxLine(ctx, swordRearX, swordRearY, swordFrontX, swordFrontY, PALETTE.VOID);
          pxLine(ctx, swordRearX, swordRearY - 1, swordFrontX, swordFrontY - 1, PALETTE.SLATE_DARK);
          // Aged-bronze tsuba guard
          pxRect(ctx, swordFrontX, swordFrontY - 2, 2, 3, PALETTE.BRONZE_LIGHT);
          // Hilt (tsuka)
          pxLine(ctx, swordFrontX + f * 1, swordFrontY - 1, swordFrontX + f * 6, swordFrontY - 3, PALETTE.STRAW_AGED);

          // Cinematic sword-draw glint during transition
          if (st === 'draw') {
            pxRect(ctx, swordFrontX + f * 2, swordFrontY - 3, 2, 2, PALETTE.STRAW_BRIGHT);
          }

          // 7. Head, Crimson Neck Wrap & Woven Straw Kasa Hat
          pxRect(ctx, x - 4, bodyY - 31, 8, 5, PALETTE.NAVY_DEEP);
          // Jaw & face under hat shadow
          pxRect(ctx, x - 3 + f * 1, bodyY - 30, 5, 4, PALETTE.STRAW_AGED);
          // Crimson collar wrap
          pxRect(ctx, x - 4, bodyY - 27, 8, 2, PALETTE.CRIMSON_DEEP);

          // Woven Straw Kasa Hat (Conical silhouette)
          const hatY = bodyY - 36;
          pxRect(ctx, x - 3, hatY - 3, 6, 1, PALETTE.STRAW_BRIGHT);
          pxRect(ctx, x - 6, hatY - 2, 12, 2, PALETTE.STRAW_AGED);
          pxRect(ctx, x - 9, hatY, 18, 2, PALETTE.BRONZE_LIGHT);
          pxRect(ctx, x - 11, hatY + 2, 22, 2, PALETTE.BRONZE_DARK);
          // Dark under-brim shadow
          pxRect(ctx, x - 9, hatY + 4, 18, 1, PALETTE.VOID);
        }
      }

      /* -----------------------------------------------------------------------
         5. TITLE SCREEN CONTROLLER & PUBLIC API (window.RoninTitleScreen)
         ----------------------------------------------------------------------- */
      class TitleScreenController {
        constructor() {
          this.rootEl = document.getElementById('ronin-title-screen');
          this.canvas = document.getElementById('ronin-canvas');
          this.ctx = this.canvas.getContext('2d', { alpha: false });
          this.inkCurtain = document.getElementById('ink-curtain');
          this.hudEl = document.getElementById('ronin-hud-root');

          this.menuButtons = Array.from(this.rootEl.querySelectorAll('.menu-item'));
          this.continueBtn = this.rootEl.querySelector('[data-action="continue"]');
          this.continueTag = document.getElementById('continue-status-tag');

          // Modals
          this.settingsModal = document.getElementById('settings-modal');
          this.creditsModal = document.getElementById('credits-modal');
          this.settingRows = Array.from(this.settingsModal.querySelectorAll('.setting-row'));

          this.selectedIndex = 0;
          this.settingIndex = 0;
          this.activeOverlay = 'none'; // 'none' | 'settings' | 'credits'
          this.isVisible = true;
          this.isTransitioning = false;
          this.hudInitialized = false;
          this.continueAvailable = false;

          // Callbacks
          this.callbacks = {
            onNewGame: null,
            onContinue: null,
            onOpenSettings: null,
            onOpenCredits: null
          };

          // Input state for gameplay demo
          this.inputState = { left: false, right: false, jump: false, dash: false, roll: false, attack: false, kunai: false, lightning: false, superHeld: false, interact: false };

          this.scene = new RoninScene();
          this.renderScale = 1;
          this._rafId = null;
          this._lastTime = 0;

          this._boundResize = this._handleResize.bind(this);
          this._boundFullscreen = () => { this._handleResize(); this._renderSettingsUI(); };
          this._boundKeyDown = this._handleKeyDown.bind(this);
          this._boundKeyUp = this._handleKeyUp.bind(this);
          this._boundBlur = () => {
            Object.keys(this.inputState).forEach((key) => { this.inputState[key] = false; });
          };
        }

        init(options = {}) {
          Object.assign(this.callbacks, options);

          // Check real save state in localStorage (no fake save invented)
          const hasValidSave = this._checkSaveExists();
          this.setContinueAvailable(hasValidSave);

          this._bindMenuEvents();
          this._bindSettingsEvents();
          this._bindCreditsEvents();
          this._bindGameplayEvents();

          window.addEventListener('resize', this._boundResize);
          document.addEventListener('fullscreenchange', this._boundFullscreen);
          window.addEventListener('keydown', this._boundKeyDown);
          window.addEventListener('keyup', this._boundKeyUp);
          window.addEventListener('blur', this._boundBlur);

          // Unlock Web Audio on first user gesture
          const unlockOnce = () => {
            RoninAudio.unlock();
            window.removeEventListener('pointerdown', unlockOnce);
            window.removeEventListener('keydown', unlockOnce);
          };
          window.addEventListener('pointerdown', unlockOnce);
          window.addEventListener('keydown', unlockOnce);

          this._handleResize();
          this._updateMenuSelectionUI();
          this._renderSettingsUI();

          if (!this._rafId) {
            this._lastTime = performance.now();
            this._rafId = requestAnimationFrame(this._loop.bind(this));
          }
        }

        show() {
          this.isVisible = true;
          this.isTransitioning = false;
          this.scene.mode = 'title';
          window.dispatchEvent(new CustomEvent('ronin:title-screen-show'));
          this.scene.resize(this.scene.width, this.scene.height);

          // Ensure HUD is hidden while in the title screen
          this.hudEl.hidden = true;
          if (window.RoninHUD && window.RoninHUD._initialized) {
            window.RoninHUD.showContextPrompt(null);
            window.RoninHUD.setPaused(false);
          }

          // Re-verify real save state whenever returning to title screen
          this.setContinueAvailable(this._checkSaveExists());

          this.rootEl.classList.remove('is-hidden');
          this.rootEl.classList.add('is-visible');
          this._updateMenuSelectionUI();
        }

        hide() {
          this.isVisible = false;
          this.rootEl.classList.remove('is-visible');
          this.rootEl.classList.add('is-hidden');
        }

        setContinueAvailable(available) {
          this.continueAvailable = Boolean(available);
          if (this.continueAvailable) {
            this.continueBtn.classList.remove('is-disabled');
            this.continueBtn.setAttribute('aria-disabled', 'false');
            this.continueTag.textContent = 'SALVO';
          } else {
            this.continueBtn.classList.add('is-disabled');
            this.continueBtn.setAttribute('aria-disabled', 'true');
            this.continueTag.textContent = '—';
            if (this.selectedIndex === 1) {
              this.selectedIndex = 0;
              this._updateMenuSelectionUI();
            }
          }
        }

        destroy() {
          if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
          }
          window.removeEventListener('resize', this._boundResize);
          document.removeEventListener('fullscreenchange', this._boundFullscreen);
          window.removeEventListener('keydown', this._boundKeyDown);
          window.removeEventListener('keyup', this._boundKeyUp);
          window.removeEventListener('blur', this._boundBlur);
        }

        _checkSaveExists() {
          try {
            const raw = localStorage.getItem(SAVE_STORAGE_KEY);
            if (!raw) return false;
            const parsed = JSON.parse(raw);
            return Boolean(parsed && typeof parsed.x === 'number' && parsed.chapter);
          } catch (e) {
            return false;
          }
        }

        _writeSaveData(xPos) {
          try {
            const payload = {
              chapter: 'I - Chuva Noturna',
              x: Math.round(xPos),
              hp: 100,
              updatedAt: Date.now()
            };
            localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
          } catch (e) {
            // Ignore storage errors in restricted environments
          }
        }

        _readSaveData() {
          try {
            const raw = localStorage.getItem(SAVE_STORAGE_KEY);
            return raw ? JSON.parse(raw) : null;
          } catch (e) {
            return null;
          }
        }

        _handleResize() {
          const vw = Math.max(1, Math.floor(window.innerWidth || document.documentElement.clientWidth || 480));
          const vh = Math.max(1, Math.floor(window.innerHeight || document.documentElement.clientHeight || 270));
          const logicalH = 270;
          const logicalW = Math.max(320, Math.ceil(logicalH * (vw / vh)));
          const pixelScale = 1;
          this.renderScale = pixelScale;
          window.RoninPixelScale = pixelScale;
          this.canvas.width = logicalW;
          this.canvas.height = logicalH;
          this.canvas.style.width = vw + 'px';
          this.canvas.style.height = vh + 'px';
          this.canvas.style.left = '0px';
          this.canvas.style.top = '0px';
          this.canvas.style.transform = 'none';
          this.ctx.imageSmoothingEnabled = false;
          this.ctx.setTransform(1, 0, 0, 1, 0, 0);
          if (window.RoninParallaxBackground?.setRenderScale) window.RoninParallaxBackground.setRenderScale(pixelScale);
          if (window.RoninWeatherSystem?.setPixelScale) window.RoninWeatherSystem.setPixelScale(pixelScale);
          this.scene.resize(logicalW, logicalH);
        }

        _loop(now) {
          const dt = Math.min(0.05, Math.max(0, (now - this._lastTime) / 1000));
          this._lastTime = now;

          // Canvas resizing resets the transform; restore the integer render scale.
          this.ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
          this.ctx.imageSmoothingEnabled = false;
          this.scene.update(dt, this.inputState);
          this.scene.render(this.ctx);

          this._rafId = requestAnimationFrame(this._loop.bind(this));
        }

        _bindMenuEvents() {
          this.menuButtons.forEach((btn, idx) => {
            btn.addEventListener('mouseenter', () => {
              if (!this.isVisible || this.activeOverlay !== 'none' || this.isTransitioning) return;
              if (btn.classList.contains('is-disabled')) return;
              if (this.selectedIndex !== idx) {
                this.selectedIndex = idx;
                RoninAudio.playNav();
                this._updateMenuSelectionUI();
              }
            });

            btn.addEventListener('click', () => {
              if (!this.isVisible || this.activeOverlay !== 'none' || this.isTransitioning) return;
              if (btn.classList.contains('is-disabled')) {
                RoninAudio.playBack();
                return;
              }
              this.selectedIndex = idx;
              this._updateMenuSelectionUI();
              this._triggerSelectedAction();
            });
          });
        }

        _moveMenuSelection(delta) {
          const count = this.menuButtons.length;
          let next = this.selectedIndex;
          for (let step = 0; step < count; step++) {
            next = (next + delta + count) % count;
            if (!this.menuButtons[next].classList.contains('is-disabled')) {
              break;
            }
          }
          if (next !== this.selectedIndex) {
            this.selectedIndex = next;
            RoninAudio.playNav();
            this._updateMenuSelectionUI();
          }
        }

        _updateMenuSelectionUI() {
          this.menuButtons.forEach((btn, idx) => {
            btn.classList.toggle('is-selected', idx === this.selectedIndex);
          });
        }

        _triggerSelectedAction() {
          const btn = this.menuButtons[this.selectedIndex];
          if (!btn || btn.classList.contains('is-disabled')) return;
          const action = btn.dataset.action;

          if (action === 'new-game') {
            this._startGameplayTransition(false);
          } else if (action === 'continue') {
            this._startGameplayTransition(true);
          } else if (action === 'settings') {
            this._openSettings();
          } else if (action === 'credits') {
            this._openCredits();
          }
        }

        /* ---------------------------------------------------------------------
           CINEMATIC TRANSITION & DELAYED GAMEPLAY HUD INITIALIZATION
           --------------------------------------------------------------------- */
        _startGameplayTransition(isContinue) {
          if (this.isTransitioning) return;
          this.isTransitioning = true;

          // 1. Katana unsheathe sound & event dispatch
          RoninAudio.playUnsheathe();
          const eventName = isContinue ? 'ronin:continue-game' : 'ronin:new-game';
          window.dispatchEvent(new CustomEvent(eventName));
          if (isContinue && typeof this.callbacks.onContinue === 'function') {
            this.callbacks.onContinue();
          } else if (!isContinue && typeof this.callbacks.onNewGame === 'function') {
            this.callbacks.onNewGame();
          }

          // 2. Fade/retract title & menu and initiate camera settle
          this.hide();
          this.scene.mode = 'transition';

          // 3. Ink curtain wipe after initial camera settle
          setTimeout(() => {
            this.inkCurtain.classList.add('active');
          }, 420);

          // 4. Prepare gameplay state, save progress, and initialize HUD ONLY NOW
          setTimeout(() => {
            if (isContinue) {
              const saved = this._readSaveData();
              this.scene.samurai.x = saved && typeof saved.x === 'number' ? saved.x : 112;
            } else {
              this.scene.samurai.x = 112;
              this._writeSaveData(112);
            }

            this.scene.samurai.y = this.scene.groundY;
            this.scene.samurai.vx = 0;
            this.scene.samurai.vy = 0;
            this.scene.samurai.state = 'idle';
            this.scene.mode = 'gameplay';
            this.isTransitioning = false;

            // Prepare the real HUD (including its exit callback) before the
            // gameplay runtime receives the start event and updates HUD state.
            this._initGameplayHUD();
            window.dispatchEvent(new CustomEvent('ronin:gameplay-start', { detail: { isContinue, save: this._readSaveData() } }));

            this.inkCurtain.classList.remove('active');
          }, 880);
        }

        _initGameplayHUD() {
          this.hudEl.hidden = false;
          if (!this.hudInitialized && window.RoninHUD) {
            this.hudInitialized = true;
            window.RoninHUD.init({
              onExit: () => this._returnFromGameplayToTitle()
            });
            window.RoninHUD.setHealth(5, 5);
            window.RoninHUD.setWeapon('katana', true);
            window.RoninHUD.showLocation('Trilha da Chuva');
          }
        }

        _returnFromGameplayToTitle() {
          if (this.scene.mode !== 'gameplay' || this.isTransitioning) return;
          this.isTransitioning = true;
          RoninAudio.playBack();

          // Persist current position so CONTINUAR reflects real progress
          this._writeSaveData(this.scene.samurai.x);
          this.hudEl.hidden = true;
          if (window.RoninHUD && window.RoninHUD._initialized) {
            window.RoninHUD.setPaused(false);
            window.RoninHUD.showContextPrompt(null);
          }
          for (const key of Object.keys(this.inputState)) this.inputState[key] = false;

          this.inkCurtain.classList.add('active');
          setTimeout(() => {
            this.show();
            this.inkCurtain.classList.remove('active');
          }, 420);
        }

        /* ---------------------------------------------------------------------
           SETTINGS & CREDITS OVERLAYS
           --------------------------------------------------------------------- */
        _openSettings() {
          RoninAudio.playConfirm();
          this.activeOverlay = 'settings';
          this.settingIndex = 0;
          this.settingsModal.classList.add('is-open');
          this._renderSettingsUI();

          window.dispatchEvent(new CustomEvent('ronin:open-settings'));
          if (typeof this.callbacks.onOpenSettings === 'function') {
            this.callbacks.onOpenSettings();
          }
        }

        _closeSettings() {
          RoninAudio.playBack();
          this.activeOverlay = 'none';
          this.settingsModal.classList.remove('is-open');
        }

        _openCredits() {
          RoninAudio.playConfirm();
          this.activeOverlay = 'credits';
          this.creditsModal.classList.add('is-open');

          window.dispatchEvent(new CustomEvent('ronin:open-credits'));
          if (typeof this.callbacks.onOpenCredits === 'function') {
            this.callbacks.onOpenCredits();
          }
        }

        _closeCredits() {
          RoninAudio.playBack();
          this.activeOverlay = 'none';
          this.creditsModal.classList.remove('is-open');
        }

        _bindSettingsEvents() {
          // Build 10-segment pixel bars for Master & Rain volume
          ['masterVolume', 'rainVolume'].forEach((key) => {
            const container = document.getElementById(`bar-${key}`);
            for (let i = 0; i < 10; i++) {
              const seg = document.createElement('span');
              seg.className = 'pixel-bar-seg';
              seg.addEventListener('click', (e) => {
                e.stopPropagation();
                const newVal = (i + 1) / 10;
                if (key === 'masterVolume') RoninAudio.setMasterVolume(newVal);
                if (key === 'rainVolume') RoninAudio.setRainVolume(newVal);
                RoninAudio.playNav();
                this._renderSettingsUI();
              });
              container.appendChild(seg);
            }
          });

          this.settingRows.forEach((row, idx) => {
            row.addEventListener('mouseenter', () => {
              this.settingIndex = idx;
              this._renderSettingsUI();
            });
            row.addEventListener('click', () => {
              this.settingIndex = idx;
              this._adjustCurrentSetting(1);
            });
          });

          document.getElementById('btn-rainIntensity').addEventListener('click', (e) => {
            e.stopPropagation();
            this._cycleRainIntensity(1);
          });

          document.getElementById('btn-fullscreen').addEventListener('click', (e) => {
            e.stopPropagation();
            this._toggleFullscreen();
          });

          document.getElementById('btn-close-settings').addEventListener('click', () => {
            this._closeSettings();
          });

          this.settingsModal.addEventListener('click', (e) => {
            if (e.target === this.settingsModal) this._closeSettings();
          });
        }

        _adjustCurrentSetting(dir) {
          const row = this.settingRows[this.settingIndex];
          if (!row) return;
          const key = row.dataset.settingKey;

          if (key === 'masterVolume') {
            const next = Math.round((RoninAudio.masterVolume + dir * 0.1) * 10) / 10;
            RoninAudio.setMasterVolume(Math.max(0, Math.min(1, next)));
            RoninAudio.playNav();
          } else if (key === 'rainVolume') {
            const next = Math.round((RoninAudio.rainVolume + dir * 0.1) * 10) / 10;
            RoninAudio.setRainVolume(Math.max(0, Math.min(1, next)));
            RoninAudio.playNav();
          } else if (key === 'rainIntensity') {
            this._cycleRainIntensity(dir);
            return;
          } else if (key === 'fullscreen') {
            this._toggleFullscreen();
            return;
          }
          this._renderSettingsUI();
        }

        _cycleRainIntensity(dir) {
          const order = ['light', 'normal', 'heavy'];
          const cur = window.RoninWeatherSystem.getIntensity();
          const next = order[(order.indexOf(cur) + dir + order.length) % order.length];
          window.RoninWeatherSystem.setIntensity(next);
          RoninAudio.playNav();
          this._renderSettingsUI();
        }

        _toggleFullscreen() {
          RoninAudio.playNav();
          const syncViewport = () => requestAnimationFrame(() => {
            this._handleResize();
            this._renderSettingsUI();
          });
          try {
            const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
            if (request && typeof request.then === 'function') request.then(syncViewport).catch(syncViewport);
            else syncViewport();
          } catch (e) { syncViewport(); }
        }

        _renderSettingsUI() {
          this.settingRows.forEach((row, idx) => {
            row.classList.toggle('is-focused', idx === this.settingIndex);
          });

          const masterPct = Math.round(RoninAudio.masterVolume * 100);
          document.getElementById('val-masterVolume').textContent = `${masterPct}%`;
          const masterSegs = document.getElementById('bar-masterVolume').children;
          for (let i = 0; i < masterSegs.length; i++) {
            masterSegs[i].classList.toggle('is-filled', i < Math.round(RoninAudio.masterVolume * 10));
          }

          const rainPct = Math.round(RoninAudio.rainVolume * 100);
          document.getElementById('val-rainVolume').textContent = `${rainPct}%`;
          const rainSegs = document.getElementById('bar-rainVolume').children;
          for (let i = 0; i < rainSegs.length; i++) {
            rainSegs[i].classList.toggle('is-filled', i < Math.round(RoninAudio.rainVolume * 10));
          }

          const intensityKey = window.RoninWeatherSystem.getIntensity();
          const intensityLabel = window.RoninWeatherSystem.presets[intensityKey].label;
          document.getElementById('btn-rainIntensity').textContent = intensityLabel;

          const isFs = Boolean(document.fullscreenElement);
          document.getElementById('btn-fullscreen').textContent = isFs ? 'ATIVADO' : 'DESATIVADO';
        }

        _bindCreditsEvents() {
          document.getElementById('btn-close-credits').addEventListener('click', () => {
            this._closeCredits();
          });
          this.creditsModal.addEventListener('click', (e) => {
            if (e.target === this.creditsModal) this._closeCredits();
          });
        }

        /* ---------------------------------------------------------------------
           KEYBOARD & TOUCH INPUT HANDLING
           --------------------------------------------------------------------- */
        _handleKeyDown(e) {
          const code = e.code;

          // Gameplay Demo Controls
          if (this.scene.mode === 'gameplay') {
            // The HUD owns pause navigation; movement/actions are ignored while paused.
            if (window.RoninHUD && window.RoninHUD._state && window.RoninHUD._state.paused) return;
            if (code === 'Escape') { e.preventDefault(); return; }
            if (code === 'ArrowLeft' || code === 'KeyA') this.inputState.left = true;
            if (code === 'ArrowRight' || code === 'KeyD') this.inputState.right = true;
            if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') this.inputState.jump = true;
            if (code === 'KeyL') this.inputState.superHeld = true;
            if (!e.repeat) {
              if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyC') this.inputState.dash = true;
              if (code === 'KeyS' || code === 'ArrowDown') this.inputState.roll = true;
              if (code === 'KeyZ') this.inputState.attack = true;
              if (code === 'KeyX') this.inputState.kunai = true;
              if (code === 'KeyE') this.inputState.interact = true;
            }
            return;
          }

          if (!this.isVisible || this.isTransitioning) return;

          // Settings Overlay Navigation
          if (this.activeOverlay === 'settings') {
            if (code === 'Escape') {
              e.preventDefault();
              this._closeSettings();
            } else if (code === 'ArrowUp' || code === 'KeyW') {
              e.preventDefault();
              this.settingIndex = (this.settingIndex - 1 + this.settingRows.length) % this.settingRows.length;
              RoninAudio.playNav();
              this._renderSettingsUI();
            } else if (code === 'ArrowDown' || code === 'KeyS') {
              e.preventDefault();
              this.settingIndex = (this.settingIndex + 1) % this.settingRows.length;
              RoninAudio.playNav();
              this._renderSettingsUI();
            } else if (code === 'ArrowLeft' || code === 'KeyA') {
              e.preventDefault();
              this._adjustCurrentSetting(-1);
            } else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Enter' || code === 'Space') {
              e.preventDefault();
              this._adjustCurrentSetting(1);
            }
            return;
          }

          // Credits Overlay Navigation
          if (this.activeOverlay === 'credits') {
            if (code === 'Escape' || code === 'Enter' || code === 'Space') {
              e.preventDefault();
              this._closeCredits();
            }
            return;
          }

          // Main Menu Navigation (W/S, Up/Down, Enter/Space)
          if (code === 'ArrowUp' || code === 'KeyW') {
            e.preventDefault();
            this._moveMenuSelection(-1);
          } else if (code === 'ArrowDown' || code === 'KeyS') {
            e.preventDefault();
            this._moveMenuSelection(1);
          } else if (code === 'Enter' || code === 'Space') {
            e.preventDefault();
            this._triggerSelectedAction();
          }
        }

        _handleKeyUp(e) {
          const code = e.code;
          if (code === 'ArrowLeft' || code === 'KeyA') this.inputState.left = false;
          if (code === 'ArrowRight' || code === 'KeyD') this.inputState.right = false;
          if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') this.inputState.jump = false;
          if (code === 'KeyL') this.inputState.superHeld = false;
        }

        _bindGameplayEvents() {
          const returnButton = document.getElementById('btn-return-title');
          if (returnButton) returnButton.addEventListener('click', () => this._returnFromGameplayToTitle());

          const bindTouch = (id, key) => {
            const el = document.getElementById(id);
            el.addEventListener('touchstart', (e) => {
              e.preventDefault();
              this.inputState[key] = true;
            }, { passive: false });
            el.addEventListener('touchend', (e) => {
              e.preventDefault();
              this.inputState[key] = false;
            }, { passive: false });
          };

          bindTouch('touch-left', 'left');
          bindTouch('touch-right', 'right');
          bindTouch('touch-jump', 'jump');
          const bindAction = (id, key) => {
            const el = document.getElementById(id);
            if (!el) return;
            const down = (e) => { e.preventDefault(); this.inputState[key] = true; };
            el.addEventListener('pointerdown', down);
          };
          bindAction('touch-dash', 'dash');
          bindAction('touch-attack', 'attack');
          bindAction('touch-roll', 'roll');
          bindAction('touch-kunai', 'kunai');
          bindAction('touch-lightning', 'lightning');
        }
      }

      window.RoninTitleScreen = new TitleScreenController();

      window.addEventListener('DOMContentLoaded', () => {
        window.RoninTitleScreen.init();
      });
    })();