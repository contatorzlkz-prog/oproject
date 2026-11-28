/* ==========================================================================
       ui-hud.js — API REUTILIZÁVEL DO HUD (window.RoninHUD)
       Responsável exclusivamente pela apresentação visual de estados recebidos.
       Não controla física, câmera, combate ou movimentação.
       ========================================================================== */
    (function (global) {
      'use strict';

      // Ícones pixel-art 16x16 (shape-rendering="crispEdges") exclusivos do universo RONIN
      const WEAPON_LIBRARY = {
        katana: {
          name: 'KATANA',
          svg: `
            <svg viewBox="0 0 16 16" shape-rendering="crispEdges">
              <rect x="13" y="1" width="2" height="1" fill="#c7aa7b"/>
              <rect x="12" y="2" width="2" height="1" fill="#c7aa7b"/>
              <rect x="11" y="3" width="2" height="1" fill="#c7aa7b"/>
              <rect x="10" y="3" width="1" height="1" fill="#4c5569"/>
              <rect x="10" y="4" width="2" height="1" fill="#c7aa7b"/>
              <rect x="9" y="4" width="1" height="1" fill="#4c5569"/>
              <rect x="9" y="5" width="2" height="1" fill="#c7aa7b"/>
              <rect x="8" y="5" width="1" height="1" fill="#4c5569"/>
              <rect x="8" y="6" width="2" height="1" fill="#c7aa7b"/>
              <rect x="7" y="6" width="1" height="1" fill="#4c5569"/>
              <rect x="7" y="7" width="2" height="1" fill="#c7aa7b"/>
              <rect x="6" y="7" width="1" height="1" fill="#4c5569"/>
              <rect x="6" y="8" width="2" height="1" fill="#c7aa7b"/>
              <rect x="4" y="8" width="2" height="1" fill="#c7aa7b"/>
              <rect x="5" y="9" width="2" height="2" fill="#c7aa7b"/>
              <rect x="3" y="10" width="2" height="2" fill="#273b61"/>
              <rect x="2" y="11" width="2" height="2" fill="#4c5569"/>
              <rect x="1" y="12" width="2" height="2" fill="#273b61"/>
              <rect x="1" y="13" width="1" height="2" fill="#c7aa7b"/>
            </svg>`
        },
        wakizashi: {
          name: 'WAKIZASHI',
          svg: `
            <svg viewBox="0 0 16 16" shape-rendering="crispEdges">
              <rect x="11" y="3" width="2" height="1" fill="#c7aa7b"/>
              <rect x="10" y="4" width="2" height="1" fill="#c7aa7b"/>
              <rect x="9" y="5" width="2" height="1" fill="#c7aa7b"/>
              <rect x="8" y="5" width="1" height="1" fill="#4c5569"/>
              <rect x="8" y="6" width="2" height="1" fill="#c7aa7b"/>
              <rect x="7" y="6" width="1" height="1" fill="#4c5569"/>
              <rect x="7" y="7" width="2" height="1" fill="#c7aa7b"/>
              <rect x="6" y="7" width="1" height="1" fill="#4c5569"/>
              <rect x="6" y="8" width="2" height="1" fill="#c7aa7b"/>
              <rect x="4" y="8" width="2" height="1" fill="#c7aa7b"/>
              <rect x="5" y="9" width="2" height="2" fill="#c7aa7b"/>
              <rect x="3" y="10" width="2" height="2" fill="#273b61"/>
              <rect x="2" y="11" width="2" height="2" fill="#4c5569"/>
              <rect x="2" y="13" width="1" height="1" fill="#c7aa7b"/>
            </svg>`
        },
        yari: {
          name: 'YARI',
          svg: `
            <svg viewBox="0 0 16 16" shape-rendering="crispEdges">
              <rect x="14" y="1" width="1" height="1" fill="#c7aa7b"/>
              <rect x="13" y="1" width="2" height="2" fill="#c7aa7b"/>
              <rect x="12" y="2" width="2" height="2" fill="#c7aa7b"/>
              <rect x="11" y="3" width="2" height="2" fill="#c7aa7b"/>
              <rect x="9" y="3" width="2" height="1" fill="#c7aa7b"/>
              <rect x="12" y="5" width="1" height="2" fill="#c7aa7b"/>
              <rect x="10" y="4" width="2" height="2" fill="#273b61"/>
              <rect x="9" y="6" width="1" height="1" fill="#4c5569"/>
              <rect x="8" y="7" width="1" height="1" fill="#4c5569"/>
              <rect x="7" y="8" width="1" height="1" fill="#c7aa7b"/>
              <rect x="6" y="9" width="1" height="1" fill="#4c5569"/>
              <rect x="5" y="10" width="1" height="1" fill="#4c5569"/>
              <rect x="4" y="11" width="1" height="1" fill="#4c5569"/>
              <rect x="3" y="12" width="1" height="1" fill="#4c5569"/>
              <rect x="2" y="13" width="1" height="1" fill="#4c5569"/>
              <rect x="1" y="14" width="1" height="1" fill="#c7aa7b"/>
            </svg>`
        },
        tanto: {
          name: 'TANTO',
          svg: `
            <svg viewBox="0 0 16 16" shape-rendering="crispEdges">
              <rect x="11" y="3" width="2" height="1" fill="#c7aa7b"/>
              <rect x="10" y="4" width="3" height="1" fill="#c7aa7b"/>
              <rect x="9" y="5" width="3" height="1" fill="#c7aa7b"/>
              <rect x="8" y="6" width="3" height="1" fill="#c7aa7b"/>
              <rect x="8" y="6" width="1" height="1" fill="#4c5569"/>
              <rect x="7" y="7" width="3" height="1" fill="#c7aa7b"/>
              <rect x="7" y="7" width="1" height="1" fill="#4c5569"/>
              <rect x="6" y="8" width="2" height="2" fill="#c7aa7b"/>
              <rect x="4" y="9" width="2" height="2" fill="#273b61"/>
              <rect x="3" y="10" width="2" height="2" fill="#4c5569"/>
              <rect x="3" y="12" width="1" height="1" fill="#c7aa7b"/>
            </svg>`
        },
        yumi: {
          name: 'YUMI',
          svg: `
            <svg viewBox="0 0 16 16" shape-rendering="crispEdges">
              <rect x="8" y="1" width="2" height="1" fill="#c7aa7b"/>
              <rect x="6" y="2" width="2" height="1" fill="#c7aa7b"/>
              <rect x="5" y="3" width="1" height="2" fill="#c7aa7b"/>
              <rect x="4" y="5" width="1" height="5" fill="#c7aa7b"/>
              <rect x="5" y="10" width="1" height="2" fill="#c7aa7b"/>
              <rect x="6" y="12" width="2" height="1" fill="#c7aa7b"/>
              <rect x="8" y="13" width="1" height="1" fill="#c7aa7b"/>
              <rect x="9" y="2" width="1" height="11" fill="#4c5569"/>
              <rect x="3" y="7" width="10" height="1" fill="#c7aa7b"/>
              <rect x="13" y="6" width="1" height="3" fill="#c7aa7b"/>
              <rect x="14" y="7" width="1" height="1" fill="#c7aa7b"/>
              <rect x="2" y="6" width="2" height="1" fill="#273b61"/>
              <rect x="2" y="8" width="2" height="1" fill="#273b61"/>
            </svg>`
        }
      };

      // Micro-sintetizador de áudio sutil (sem arquivos externos, opcional)
      const AudioFeedback = {
        ctx: null,
        playTick(freq, duration, type) {
          if (!RoninHUD._state.settings.sound) return;
          try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this.ctx) this.ctx = new AudioCtx();
            if (this.ctx.state === 'suspended') this.ctx.resume();

            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type || 'triangle';
            osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
            gain.gain.setValueAtTime(0.025, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + duration);
          } catch (_) {
            // Silencioso caso o navegador bloqueie áudio antes de interação
          }
        }
      };

      const RoninHUD = {
        _initialized: false,
        _els: {},
        _timers: {
          locationHide: null,
          damageFlash: null,
          damageShake: null,
          weaponSwitch: null
        },
        _state: {
          health: { current: 5, max: 5 },
          weapon: 'katana',
          location: null,
          prompt: null,
          paused: false,
          pauseView: 'main', // 'main' | 'settings'
          pauseIndex: 0,
          settings: {
            sound: true,
            shake: true
          },
          onExit: null
        },

        /**
         * Inicializa referências do DOM, eventos de teclado/mouse e estado visual base.
         */
        init(options = {}) {
          if (this._initialized) return this;

          this._els = {
            vitality: document.getElementById('hud-vitality'),
            vitalitySegments: document.getElementById('hud-vitality-segments'),
            damageFlash: document.getElementById('hud-damage-flash'),
            location: document.getElementById('hud-location'),
            locationName: document.getElementById('hud-location-name'),
            prompt: document.getElementById('hud-prompt'),
            promptKey: document.getElementById('hud-prompt-key'),
            promptText: document.getElementById('hud-prompt-text'),
            weapon: document.getElementById('hud-weapon'),
            weaponIcon: document.getElementById('hud-weapon-icon'),
            weaponName: document.getElementById('hud-weapon-name'),
            pause: document.getElementById('hud-pause'),
            pauseMainMenu: document.getElementById('pause-main-menu'),
            pauseSettingsMenu: document.getElementById('pause-settings-menu'),
            pauseStatusNote: document.getElementById('pause-status-note'),
            settingSoundVal: document.getElementById('setting-sound-val'),
            settingShakeVal: document.getElementById('setting-shake-val')
          };

          if (typeof options.onExit === 'function') {
            this._state.onExit = options.onExit;
          }

          this._bindPauseEvents();
          this._bindKeyboardEvents();
          this._initialized = true;

          // Renderiza estado inicial limpo
          this._renderHealthSegments(this._state.health.current, this._state.health.max, -1);
          this.setWeapon(this._state.weapon, true);
          this.setPaused(false);

          return this;
        },

        /**
         * Atualiza vitalidade por segmentos discretos e dispara feedback sutil ao perder HP.
         */
        setHealth(current, max) {
          if (!this._initialized) this.init();

          const safeMax = Math.max(1, Math.min(10, Math.round(max ?? this._state.health.max)));
          const safeCurrent = Math.max(0, Math.min(safeMax, Math.round(current)));
          const prevCurrent = this._state.health.current;
          const tookDamage = safeCurrent < prevCurrent;

          this._state.health = { current: safeCurrent, max: safeMax };

          const lostIndex = tookDamage ? safeCurrent : -1;
          this._renderHealthSegments(safeCurrent, safeMax, lostIndex);

          // Estado crítico: <= 1 segmento ou <= 30% da vitalidade máxima
          const isDanger = safeCurrent > 0 && (safeCurrent <= 1 || safeCurrent / safeMax <= 0.3);
          const isDepleted = safeCurrent === 0;

          this._els.vitality.classList.toggle('is-danger', isDanger);
          this._els.vitality.classList.toggle('is-depleted', isDepleted);

          if (tookDamage) {
            this._triggerDamageFeedback();
          } else if (safeCurrent > prevCurrent) {
            AudioFeedback.playTick(520, 0.07, 'triangle');
          }
        },

        /**
         * Atualiza o ícone pixel art e o nome da arma atual com micro-transição.
         */
        setWeapon(weapon, skipAnimation = false) {
          if (!this._initialized) this.init();

          const key = typeof weapon === 'string'
            ? weapon.toLowerCase().trim()
            : (weapon && weapon.id ? String(weapon.id).toLowerCase() : 'katana');

          const data = WEAPON_LIBRARY[key] || {
            name: (typeof weapon === 'object' && weapon.name) ? weapon.name : String(weapon).toUpperCase(),
            svg: WEAPON_LIBRARY.katana.svg
          };

          this._state.weapon = key;

          if (skipAnimation) {
            this._els.weaponIcon.innerHTML = data.svg;
            this._els.weaponName.textContent = data.name;
            return;
          }

          clearTimeout(this._timers.weaponSwitch);
          this._els.weapon.classList.add('is-switching');
          AudioFeedback.playTick(420, 0.05, 'square');

          this._timers.weaponSwitch = setTimeout(() => {
            this._els.weaponIcon.innerHTML = data.svg;
            this._els.weaponName.textContent = data.name;
            this._els.weapon.classList.remove('is-switching');
          }, 95);
        },

        /**
         * Exibe temporariamente o nome da região ao entrar em uma nova área.
         */
        showLocation(name) {
          if (!this._initialized) this.init();

          if (!name) {
            this._els.location.classList.remove('is-visible');
            return;
          }

          clearTimeout(this._timers.locationHide);
          this._state.location = String(name);
          this._els.locationName.textContent = this._state.location.toUpperCase();

          // Reinicia suavemente a transição caso já esteja visível
          this._els.location.classList.remove('is-visible');
          void this._els.location.offsetWidth;
          this._els.location.classList.add('is-visible');
          AudioFeedback.playTick(310, 0.12, 'sine');

          this._timers.locationHide = setTimeout(() => {
            this._els.location.classList.remove('is-visible');
            this._state.location = null;
          }, 2700);
        },

        /**
         * Exibe uma indicação discreta de interação próxima; oculta se text for vazio/null.
         */
        showContextPrompt(text, key = 'E') {
          if (!this._initialized) this.init();

          if (!text) {
            this._state.prompt = null;
            this._els.prompt.classList.remove('is-visible');
            return;
          }

          this._state.prompt = { text: String(text), key: String(key || 'E') };
          this._els.promptKey.textContent = this._state.prompt.key.toUpperCase();
          this._els.promptText.textContent = this._state.prompt.text;
          this._els.prompt.classList.add('is-visible');
        },

        /**
         * Alterna a interface compacta de Pausa (Continuar, Configurações, Sair).
         */
        setPaused(isPaused) {
          if (!this._initialized) this.init();

          const nextState = Boolean(isPaused);
          this._state.paused = nextState;
          this._els.pause.classList.toggle('is-visible', nextState);
          this._els.pause.setAttribute('aria-hidden', String(!nextState));

          if (nextState) {
            this._setPauseView('main');
            this._els.pauseStatusNote.classList.add('is-hidden');
            AudioFeedback.playTick(260, 0.08, 'triangle');
          } else {
            AudioFeedback.playTick(360, 0.06, 'triangle');
          }
        },

        /**
         * Atualiza múltiplos estados do HUD em uma única chamada do loop do jogo.
         */
        update(state = {}) {
          if (!this._initialized) this.init();

          if (state.health && typeof state.health.current === 'number') {
            this.setHealth(state.health.current, state.health.max ?? this._state.health.max);
          }
          if (state.weapon !== undefined) {
            this.setWeapon(state.weapon);
          }
          if (state.location !== undefined) {
            this.showLocation(state.location);
          }
          if (state.prompt !== undefined) {
            if (state.prompt === null) {
              this.showContextPrompt(null);
            } else {
              this.showContextPrompt(state.prompt.text, state.prompt.key);
            }
          }
          if (typeof state.paused === 'boolean' && state.paused !== this._state.paused) {
            this.setPaused(state.paused);
          }
        },

        /* ------------------- Métodos Internos de Apresentação ------------------- */

        _renderHealthSegments(current, max, justLostIndex) {
          const container = this._els.vitalitySegments;
          container.setAttribute('aria-valuemax', String(max));
          container.setAttribute('aria-valuenow', String(current));
          container.innerHTML = '';

          for (let i = 0; i < max; i++) {
            const seg = document.createElement('span');
            seg.className = 'vitality-segment';
            if (i < current) {
              seg.classList.add('is-active');
            } else if (i === justLostIndex) {
              seg.classList.add('is-just-lost');
              setTimeout(() => seg.classList.remove('is-just-lost'), 190);
            }
            container.appendChild(seg);
          }
        },

        _triggerDamageFeedback() {
          clearTimeout(this._timers.damageFlash);
          clearTimeout(this._timers.damageShake);

          this._els.damageFlash.classList.add('is-active');
          this._timers.damageFlash = setTimeout(() => {
            this._els.damageFlash.classList.remove('is-active');
          }, 90);

          if (this._state.settings.shake) {
            this._els.vitality.classList.remove('is-shaking');
            void this._els.vitality.offsetWidth;
            this._els.vitality.classList.add('is-shaking');
            this._timers.damageShake = setTimeout(() => {
              this._els.vitality.classList.remove('is-shaking');
            }, 170);
          }

          AudioFeedback.playTick(145, 0.11, 'sawtooth');
        },

        _setPauseView(view) {
          this._state.pauseView = view;
          this._state.pauseIndex = 0;

          const isMain = view === 'main';
          this._els.pauseMainMenu.classList.toggle('is-hidden', !isMain);
          this._els.pauseSettingsMenu.classList.toggle('is-hidden', isMain);
          this._updatePauseSelection();
        },

        _getActivePauseButtons() {
          const list = this._state.pauseView === 'main'
            ? this._els.pauseMainMenu
            : this._els.pauseSettingsMenu;
          return Array.from(list.querySelectorAll('.pause-item-btn'));
        },

        _updatePauseSelection() {
          const buttons = this._getActivePauseButtons();
          buttons.forEach((btn, idx) => {
            btn.classList.toggle('is-selected', idx === this._state.pauseIndex);
          });
        },

        _handlePauseAction(btn) {
          const action = btn.dataset.action;
          const setting = btn.dataset.setting;

          if (action === 'resume') {
            this.setPaused(false);
            return;
          }

          if (action === 'settings') {
            AudioFeedback.playTick(440, 0.05, 'triangle');
            this._setPauseView('settings');
            return;
          }

          if (action === 'back') {
            AudioFeedback.playTick(340, 0.05, 'triangle');
            this._setPauseView('main');
            return;
          }

          if (action === 'exit') {
            AudioFeedback.playTick(210, 0.12, 'triangle');
            if (this._state.onExit) {
              this._state.onExit();
            } else {
              this._els.pauseStatusNote.textContent = 'SESSÃO ENCERRADA';
              this._els.pauseStatusNote.classList.remove('is-hidden');
              setTimeout(() => {
                this.setPaused(false);
              }, 850);
            }
            return;
          }

          if (setting === 'sound') {
            this._state.settings.sound = !this._state.settings.sound;
            this._els.settingSoundVal.textContent = this._state.settings.sound ? 'ON' : 'OFF';
            AudioFeedback.playTick(480, 0.05, 'triangle');
          }

          if (setting === 'shake') {
            this._state.settings.shake = !this._state.settings.shake;
            this._els.settingShakeVal.textContent = this._state.settings.shake ? 'ON' : 'OFF';
            AudioFeedback.playTick(480, 0.05, 'triangle');
          }
        },

        _bindPauseEvents() {
          const allButtons = [
            ...this._els.pauseMainMenu.querySelectorAll('.pause-item-btn'),
            ...this._els.pauseSettingsMenu.querySelectorAll('.pause-item-btn')
          ];

          allButtons.forEach((btn) => {
            btn.addEventListener('mouseenter', () => {
              const group = this._getActivePauseButtons();
              const idx = group.indexOf(btn);
              if (idx !== -1 && idx !== this._state.pauseIndex) {
                this._state.pauseIndex = idx;
                this._updatePauseSelection();
                AudioFeedback.playTick(380, 0.03, 'triangle');
              }
            });

            btn.addEventListener('click', () => {
              this._handlePauseAction(btn);
            });
          });
        },

        _bindKeyboardEvents() {
          window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              if (this._state.paused && this._state.pauseView === 'settings') {
                this._setPauseView('main');
              } else {
                this.setPaused(!this._state.paused);
              }
              return;
            }

            if (!this._state.paused) return;

            const buttons = this._getActivePauseButtons();
            if (!buttons.length) return;

            if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
              e.preventDefault();
              this._state.pauseIndex = (this._state.pauseIndex - 1 + buttons.length) % buttons.length;
              this._updatePauseSelection();
              AudioFeedback.playTick(380, 0.03, 'triangle');
            } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
              e.preventDefault();
              this._state.pauseIndex = (this._state.pauseIndex + 1) % buttons.length;
              this._updatePauseSelection();
              AudioFeedback.playTick(380, 0.03, 'triangle');
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              const activeBtn = buttons[this._state.pauseIndex];
              if (activeBtn) this._handlePauseAction(activeBtn);
            }
          });
        }
      };

      global.RoninHUD = RoninHUD;
    })(window);

    /* ==========================================================================
       CENÁRIO DE GAMEPLAY DE TESTE & SANDBOX DE DEMONSTRAÇÃO
       (Totalmente externo à API window.RoninHUD)
       ========================================================================== */
    window.addEventListener('DOMContentLoaded', () => {
      // 1. Inicializa o HUD
      window.RoninHUD.init();

      // Mostra brevemente a região inicial após a abertura
      setTimeout(() => {
        window.RoninHUD.showLocation('Santuário de Kiri');
      }, 450);

      // 2. Cenário Atmosférico Pixel Art (Japão Feudal Noturno — apenas as 6 cores)
      const canvas = document.getElementById('gameplay-stage');
      const ctx = canvas.getContext('2d');
      const PIXEL_SCALE = 3;
      let width = 0;
      let height = 0;

      const rainDrops = [];
      const mistBands = [
        { x: 0, yRatio: 0.64, speed: 6, widthRatio: 0.45, height: 8 },
        { x: 180, yRatio: 0.72, speed: -4, widthRatio: 0.55, height: 6 }
      ];

      function resizeCanvas() {
        width = Math.ceil(window.innerWidth / PIXEL_SCALE);
        height = Math.ceil(window.innerHeight / PIXEL_SCALE);
        canvas.width = width;
        canvas.height = height;

        rainDrops.length = 0;
        const dropCount = Math.floor((width * height) / 950);
        for (let i = 0; i < dropCount; i++) {
          rainDrops.push({
            x: Math.random() * width,
            y: Math.random() * height,
            len: 3 + Math.floor(Math.random() * 4),
            speed: 115 + Math.random() * 55
          });
        }
      }

      window.addEventListener('resize', resizeCanvas);
      resizeCanvas();

      let lastTime = performance.now();

      function renderScene(now) {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        const t = now * 0.001;

        // Céu noturno (#0c101c)
        ctx.fillStyle = '#0c101c';
        ctx.fillRect(0, 0, width, height);

        // Lua discreta (#c7aa7b e sombra #13192b)
        const moonX = Math.floor(width * 0.74);
        const moonY = Math.floor(height * 0.22);
        ctx.fillStyle = '#c7aa7b';
        ctx.fillRect(moonX, moonY, 9, 9);
        ctx.fillStyle = '#0c101c';
        ctx.fillRect(moonX - 2, moonY - 1, 7, 7);

        // Cadeia de montanhas distantes (#13192b)
        ctx.fillStyle = '#13192b';
        const baseHorizon = Math.floor(height * 0.68);
        for (let x = 0; x < width; x++) {
          const ridge =
            Math.sin(x * 0.018) * 18 +
            Math.cos(x * 0.043 + 1.2) * 9 +
            Math.sin(x * 0.09) * 3;
          const topY = Math.floor(baseHorizon - 28 - ridge);
          ctx.fillRect(x, topY, 1, height - topY);
        }

        // Silhueta distante de Torii no cume esquerdo (#273b61)
        const toriiX = Math.floor(width * 0.24);
        const toriiY = Math.floor(baseHorizon - 42);
        ctx.fillStyle = '#273b61';
        ctx.fillRect(toriiX - 8, toriiY, 17, 2);     // Kasagi
        ctx.fillRect(toriiX - 6, toriiY + 3, 13, 1);  // Nuki
        ctx.fillRect(toriiX - 4, toriiY + 1, 2, 11);  // Pilar esquerdo
        ctx.fillRect(toriiX + 3, toriiY + 1, 2, 11);  // Pilar direito

        // Névoa rasteira (#273b61)
        ctx.fillStyle = '#273b61';
        mistBands.forEach((band) => {
          band.x += band.speed * dt;
          const bw = Math.floor(width * band.widthRatio);
          if (band.x > width) band.x = -bw;
          if (band.x < -bw) band.x = width;
          ctx.fillRect(Math.floor(band.x), Math.floor(height * band.yRatio), bw, band.height);
        });

        // Solo e plano médio (#13192b e linha #273b61)
        const groundY = Math.floor(height * 0.78);
        ctx.fillStyle = '#273b61';
        ctx.fillRect(0, groundY, width, 2);
        ctx.fillStyle = '#13192b';
        ctx.fillRect(0, groundY + 2, width, height - groundY);

        // Lanternas de pedra distantes (#273b61 + chama mínima #c7aa7b)
        const lanterns = [Math.floor(width * 0.34), Math.floor(width * 0.66)];
        lanterns.forEach((lx, idx) => {
          ctx.fillStyle = '#273b61';
          ctx.fillRect(lx, groundY - 7, 3, 7);
          ctx.fillRect(lx - 1, groundY - 8, 5, 1);
          // Oscilação sutil de chama
          if (Math.sin(t * 5 + idx * 2.1) > -0.6) {
            ctx.fillStyle = '#c7aa7b';
            ctx.fillRect(lx + 1, groundY - 6, 1, 2);
          }
        });

        // Bambus nas extremidades laterais (sem obstruir o centro do gameplay)
        const bambooClusters = [
          { x: 14, h: 95, phase: 0.2 },
          { x: 24, h: 120, phase: 1.1 },
          { x: width - 18, h: 110, phase: 0.7 },
          { x: width - 29, h: 85, phase: 1.9 }
        ];
        ctx.fillStyle = '#273b61';
        bambooClusters.forEach((b) => {
          const sway = Math.round(Math.sin(t * 1.4 + b.phase) * 1.5);
          for (let seg = 0; seg < b.h; seg += 12) {
            const offset = Math.round((seg / b.h) * sway);
            ctx.fillRect(b.x + offset, groundY - seg - 10, 2, 11);
          }
        });

        // Chuva pixelada fina (#4c5569)
        ctx.fillStyle = '#4c5569';
        for (let i = 0; i < rainDrops.length; i++) {
          const d = rainDrops[i];
          d.y += d.speed * dt;
          d.x -= d.speed * 0.14 * dt;
          if (d.y > height) {
            d.y = -d.len;
            d.x = Math.random() * width;
          }
          if (d.x < 0) d.x += width;
          ctx.fillRect(Math.floor(d.x), Math.floor(d.y), 1, d.len);
        }

        requestAnimationFrame(renderScene);
      }

      requestAnimationFrame(renderScene);

      // 3. Lógica dos Controles Externos de Preview
      let currentHP = 5;
      const maxHP = 5;

      const sandboxPanel = document.getElementById('preview-sandbox-panel');
      const sandboxToggle = document.getElementById('sandbox-toggle-btn');

      function toggleSandbox() {
        const hidden = sandboxPanel.classList.toggle('is-hidden');
        sandboxToggle.textContent = hidden ? 'SANDBOX [H]' : 'OCULTAR SANDBOX [H]';
      }

      sandboxToggle.addEventListener('click', toggleSandbox);

      window.addEventListener('keydown', (e) => {
        if (e.key === 'h' || e.key === 'H') {
          toggleSandbox();
        }
      });

      document.querySelectorAll('[data-demo="damage"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentHP = Math.max(0, currentHP - 1);
          window.RoninHUD.setHealth(currentHP, maxHP);
        });
      });

      document.querySelectorAll('[data-demo="heal"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentHP = Math.min(maxHP, currentHP + 1);
          window.RoninHUD.setHealth(currentHP, maxHP);
        });
      });

      const weaponButtons = document.querySelectorAll('[data-weapon]');
      weaponButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          weaponButtons.forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          window.RoninHUD.setWeapon(btn.dataset.weapon);
        });
      });

      document.querySelectorAll('[data-location]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.RoninHUD.showLocation(btn.dataset.location);
        });
      });

      document.querySelectorAll('[data-prompt-text]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.RoninHUD.showContextPrompt(btn.dataset.promptText, btn.dataset.promptKey);
        });
      });

      document.querySelectorAll('[data-prompt-clear]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.RoninHUD.showContextPrompt(null);
        });
      });

      document.querySelectorAll('[data-demo="pause"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.RoninHUD.setPaused(true);
        });
      });
    });