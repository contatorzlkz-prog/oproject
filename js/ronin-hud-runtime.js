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
            root: document.getElementById('ronin-hud-root'),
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
            if (!this._els.root || this._els.root.hidden) return;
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
