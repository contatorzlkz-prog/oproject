/*
 * RONIN Gameplay Runtime
 * Combines the supplied parallax engine, procedural Asset Pack, 96x96 samurai
 * sprite bank and approved rain/impact system into one playable browser scene.
 * The menu controller remains responsible for title transitions and save IO.
 */
(function (global) {
  'use strict';

  const WORLD_WIDTH = 2304;
  const GROUND_Y = 220;
  const GRAVITY = 470;
  const MOVE_SPEED = 104;
  const JUMP_SPEED = -205;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const round = Math.round;

  class RoninAnimator {
    constructor() {
      this.id = 'idle';
      this.frame = 0;
      this.clock = 0;
      this.locked = false;
      this.comboBuffered = false;
      this.frozen = false;
    }

    play(id, locked = false) {
      if (!global.RoninCharacterSprites?.getAnimation(id)) return;
      if (this.id === id) {
        this.locked = this.locked || locked;
        return;
      }
      this.id = id;
      this.frame = 0;
      this.clock = 0;
      this.locked = Boolean(locked);
      this.frozen = false;
    }

    update(dt, player, onFrame) {
      const spec = global.RoninCharacterSprites?.getAnimation(this.id);
      if (!spec || this.frozen) return;
      this.clock += dt;
      const frameDuration = 1 / Math.max(1, spec.fps || 8);
      let safety = 0;
      while (this.clock >= frameDuration && safety++ < 4) {
        this.clock -= frameDuration;
        const previous = this.frame;
        this.frame += 1;
        if (this.frame >= spec.frames.length) {
          if (this.id === 'attack1' && this.comboBuffered) {
            this.comboBuffered = false;
            this.play('attack2', true);
            if (onFrame) onFrame('attack2', 0);
            break;
          }
          if (spec.loop) {
            this.frame = 0;
          } else {
            const finished = this.id;
            this.locked = false;
            if (!player.onGround) this.play(player.vy < 0 ? 'jump' : 'fall', false);
            else this.play(finished === 'landing' ? 'idle' : 'idle', false);
          }
        }
        if (onFrame && this.frame !== previous) onFrame(this.id, this.frame);
      }
    }

    getCanvas(facing) {
      return global.RoninCharacterSprites?.getFrame(this.id, this.frame, facing) || null;
    }
  }

  class RoninGameplayRuntime {
    constructor(controller) {
      this.controller = controller;
      this.scene = controller.scene;
      this.width = this.scene.width || 480;
      this.height = this.scene.height || 270;
      this.time = 0;
      this.cameraX = 0;
      this.targetCameraX = 0;
      this.cameraVelocityX = 0;
      this.renderScale = Math.max(1, Math.floor(global.RoninPixelScale || 1));
      this.renderCameraX = 0;
      this.mode = 'title';
      this.wasTransitioning = false;
      this.gameStarted = false;
      this.paused = false;
      this.animator = new RoninAnimator();
      this.player = this.createPlayer(132, GROUND_Y);
      this.health = 5;
      this.lastLocation = '';
      this.lastPrompt = false;
      this.interactedShrine = false;
      this.decorMeta = new Map();
      this.fx = { slashes: [], kunais: [], sparks: [], dust: [] };
      this.lastAnimFrame = 'idle:0';
      this.superCharge = 0;
      this.superCooldown = 0;
      this.superCharging = false;
      this.superUsedUntilRelease = false;

      // One-way ledges assembled from the actual supplied terrain sprites.
      this.platforms = [
        { x: 300, y: 188, units: 4, tile: 'terrain_platform_stone' },
        { x: 510, y: 164, units: 4, tile: 'terrain_platform_wood' },
        { x: 760, y: 190, units: 5, tile: 'terrain_platform_stone' },
        { x: 1060, y: 170, units: 4, tile: 'terrain_platform_wood' },
        { x: 1330, y: 188, units: 5, tile: 'terrain_platform_stone' },
        { x: 1670, y: 164, units: 4, tile: 'terrain_platform_wood' },
        { x: 1930, y: 190, units: 5, tile: 'terrain_platform_stone' }
      ];

      // Three depth bands: small distant silhouettes, readable architecture, grounded foreground props.
      this.decorations = [
        { name: 'veg_sugi_cedar_large', x: 28, bottom: GROUND_Y, scale: 0.72, layer: 'back' },
        { name: 'arch_toro_lantern', x: 278, bottom: GROUND_Y, scale: 0.92, layer: 'back' },
        { name: 'arch_torii_gate', x: 438, bottom: GROUND_Y, scale: 0.94, layer: 'back' },
        { name: 'veg_maple_tree_red', x: 628, bottom: GROUND_Y, scale: 0.88, layer: 'back', fps: 2 },
        { name: 'veg_sugi_cedar_large', x: 1000, bottom: GROUND_Y, scale: 0.68, layer: 'back' },
        { name: 'prop_hokora_shrine', x: 1100, bottom: GROUND_Y, scale: 0.96, layer: 'back', interact: true },
        { name: 'prop_wind_chime', x: 1118, bottom: GROUND_Y - 36, scale: 0.86, layer: 'back', fps: 3, phase: 0.4 },
        { name: 'arch_wooden_fence', x: 1235, bottom: GROUND_Y, scale: 0.92, layer: 'back' },
        { name: 'arch_shimenawa_rope', x: 1222, bottom: GROUND_Y - 28, scale: 0.92, layer: 'back' },
        { name: 'veg_maple_tree_red', x: 1380, bottom: GROUND_Y, scale: 0.86, layer: 'back', fps: 2, phase: 0.8 },
        { name: 'veg_sakura_tree_small', x: 1500, bottom: GROUND_Y, scale: 0.96, layer: 'back' },
        { name: 'veg_sugi_cedar_large', x: 1818, bottom: GROUND_Y, scale: 0.72, layer: 'back' },
        { name: 'prop_wooden_signpost', x: 1960, bottom: GROUND_Y, scale: 0.92, layer: 'back' },
        { name: 'arch_torii_gate', x: 2040, bottom: GROUND_Y, scale: 0.84, layer: 'back' },
        { name: 'veg_bamboo_cluster', x: 184, bottom: GROUND_Y, scale: 0.90, layer: 'front' },
        { name: 'veg_fern_patch', x: 232, bottom: GROUND_Y, scale: 1.00, layer: 'front' },
        { name: 'prop_wood_crate', x: 356, bottom: GROUND_Y, scale: 0.90, layer: 'front' },
        { name: 'prop_moss_boulder', x: 548, bottom: GROUND_Y, scale: 0.96, layer: 'front' },
        { name: 'arch_toro_lantern', x: 748, bottom: GROUND_Y, scale: 0.92, layer: 'front', fps: 4 },
        { name: 'veg_reed_clump', x: 806, bottom: GROUND_Y, scale: 0.96, layer: 'front', fps: 2, phase: 0.5 },
        { name: 'prop_iron_brazier', x: 900, bottom: GROUND_Y, scale: 0.94, layer: 'front', fps: 6, phase: 0.3 },
        { name: 'veg_fern_patch', x: 980, bottom: GROUND_Y, scale: 0.92, layer: 'front' },
        { name: 'prop_stone_steps', x: 1038, bottom: GROUND_Y, scale: 0.92, layer: 'back' },
        { name: 'prop_kitsune_statue', x: 1158, bottom: GROUND_Y, scale: 0.86, layer: 'front' },
        { name: 'veg_bush_small', x: 1188, bottom: GROUND_Y, scale: 0.96, layer: 'front' },
        { name: 'veg_fern_patch', x: 1470, bottom: GROUND_Y, scale: 0.94, layer: 'front' },
        { name: 'arch_toro_lantern', x: 1600, bottom: GROUND_Y, scale: 0.90, layer: 'front', fps: 4, phase: 0.6 },
        { name: 'veg_reed_clump', x: 1690, bottom: GROUND_Y, scale: 0.94, layer: 'front', fps: 2, phase: 1.3 },
        { name: 'prop_moss_boulder', x: 1775, bottom: GROUND_Y, scale: 0.94, layer: 'front' },
        { name: 'prop_sake_barrel', x: 1850, bottom: GROUND_Y, scale: 0.90, layer: 'front' },
        { name: 'veg_mushroom_cluster', x: 2170, bottom: GROUND_Y, scale: 0.96, layer: 'front' }
      ];

      this.puddles = [
        { x: 130, w: 42 }, { x: 390, w: 34 }, { x: 720, w: 46 },
        { x: 1020, w: 48 }, { x: 1450, w: 44 }, { x: 1810, w: 52 }, { x: 2140, w: 38 }
      ];
      this.rocks = [
        { x: 235, y: 214, w: 16, h: 6 }, { x: 585, y: 214, w: 18, h: 6 },
        { x: 930, y: 214, w: 16, h: 6 }, { x: 1370, y: 214, w: 18, h: 6 },
        { x: 1740, y: 214, w: 16, h: 6 }
      ];
      this.bindTouchActions();
      this.configureWorldSurfaces();
    }

    createPlayer(x, y) {
      return {
        x, y, prevY: y, vx: 0, vy: 0, facing: 1, onGround: true,
        dashTime: 0, rollTime: 0, stepTimer: 0, jumpReleased: true,
        invulnerable: 0, actionCooldown: 0
      };
    }

    install() {
      const scene = this.scene;
      const baseResize = scene.resize.bind(scene);
      scene.resize = (w, h) => {
        baseResize(w, h);
        this.resize(w, h);
      };
      scene.update = (dt, input) => this.update(dt, input || this.controller.inputState);
      scene.render = (ctx) => this.render(ctx);
      this.resize(scene.width, scene.height);

      global.addEventListener('ronin:gameplay-start', (event) => this.beginGame(event.detail || {}));
      global.addEventListener('ronin:open-settings', () => { this.paused = true; });
      global.addEventListener('ronin:title-screen-show', () => this.endGame());
      this.controller.scene.samurai.x = this.player.x;
      this.controller.scene.samurai.y = this.player.y;
      this.controller.scene.samurai.state = 'idle';
      return this;
    }

    resize(width, height) {
      this.width = Math.max(320, Math.floor(width || 480));
      this.height = Math.max(180, Math.floor(height || 270));
      this.renderScale = Math.max(1, Math.floor(global.RoninPixelScale || this.renderScale || 1));
      if (global.RoninParallaxBackground) {
        global.RoninParallaxBackground.setRenderScale?.(this.renderScale);
        global.RoninParallaxBackground.resize(this.width, this.height);
      }
      global.RoninWeatherSystem?.setPixelScale?.(this.renderScale);
      global.RoninWeatherSystem?.setViewport?.(this.width, this.height);
      this.configureWorldSurfaces();
    }

    updateCamera(targetX, dt, response = 15) {
      const maxCameraX = Math.max(0, WORLD_WIDTH - this.width);
      const target = round(clamp(Number(targetX) || 0, 0, maxCameraX));
      this.targetCameraX = target;

      // Closed-form critically damped spring. Unlike explicit integration,
      // this remains stable and frame-rate independent on slower computers.
      const omega = response;
      const offset = this.cameraX - target;
      const impulse = this.cameraVelocityX + omega * offset;
      const decay = Math.exp(-omega * dt);

      const nextOffset = (offset + impulse * dt) * decay;
      const nextVelocity = (this.cameraVelocityX - omega * impulse * dt) * decay;
      this.cameraX = target + nextOffset;
      this.cameraVelocityX = nextVelocity;

      // Stop all residual sub-pixel motion once the camera has settled.
      if (Math.abs(nextOffset) <= 0.20 && Math.abs(nextVelocity) <= 1.25) {
        this.cameraX = target;
        this.cameraVelocityX = 0;
      }

      this.cameraX = clamp(this.cameraX, 0, maxCameraX);
      this.renderCameraX = round(this.cameraX * this.renderScale) / this.renderScale;
    }

    configureWorldSurfaces() {
      if (!global.RoninWeatherSystem) return;
      const canopies = this.decorations
        .filter((d) => d.layer === 'back' && ['veg_sugi_cedar_large', 'veg_maple_tree_red'].includes(d.name))
        .map((d) => {
          const meta = this.getAssetMeta(d.name);
          const opaqueTop = meta?.opaqueBounds?.top ?? 0;
          const opaqueBottom = meta?.opaqueBounds?.bottom ?? meta?.height ?? 32;
          const visibleHeight = Math.max(8, opaqueBottom - opaqueTop);
          return {
            x: d.x + (meta?.width || 32) * d.scale * 0.18,
            y: d.bottom - visibleHeight * d.scale + opaqueTop * d.scale + 10,
            w: Math.max(14, (meta?.width || 32) * d.scale * 0.58),
            rate: 0.38
          };
        });
      global.RoninWeatherSystem.setEnvironmentSurfaces({
        width: WORLD_WIDTH,
        height: this.height,
        groundY: GROUND_Y,
        platforms: this.platforms,
        rocks: this.rocks,
        canopies,
        roofEmitters: [
          { x: 450, y: 132, targetY: GROUND_Y },
          { x: 480, y: 134, targetY: GROUND_Y },
          { x: 1118, y: 178, targetY: GROUND_Y },
          { x: 2058, y: 132, targetY: GROUND_Y }
        ],
        puddles: this.puddles
      });
    }

    beginGame(detail) {
      const saved = detail.save || this.controller._readSaveData?.();
      for (const key of Object.keys(this.controller.inputState || {})) this.controller.inputState[key] = false;
      const startX = detail.isContinue && saved && Number.isFinite(saved.x) ? saved.x : 132;
      this.player = this.createPlayer(clamp(startX, 40, WORLD_WIDTH - 40), GROUND_Y);
      this.animator.play('idle', false);
      this.fx.slashes.length = 0;
      this.fx.kunais.length = 0;
      this.fx.sparks.length = 0;
      this.fx.dust.length = 0;
      this.superCharge = 0;
      this.superCooldown = 0;
      this.superCharging = false;
      this.superUsedUntilRelease = false;
      this.animator.frozen = false;
      this.cameraX = 0;
      this.targetCameraX = 0;
      this.cameraVelocityX = 0;
      this.renderCameraX = 0;
      this.gameStarted = true;
      this.paused = false;
      this.interactedShrine = false;
      this.lastLocation = '';
      this.lastPrompt = false;
      this.pendingAction = null;
      this.pendingActionUntil = 0;
      if (global.RoninHUD) {
        global.RoninHUD.setHealth(this.health, 5);
        global.RoninHUD.setWeapon('katana', true);
        global.RoninHUD.showLocation('Trilha da Chuva');
        global.RoninHUD.showContextPrompt(null);
      }
      this.syncScenePlayer();
    }

    endGame() {
      this.gameStarted = false;
      this.paused = false;
      for (const key of Object.keys(this.controller.inputState || {})) this.controller.inputState[key] = false;
      this.player = this.createPlayer(132, GROUND_Y);
      this.animator.play('idle', false);
      this.superCharge = 0;
      this.superCooldown = 0;
      this.superCharging = false;
      this.superUsedUntilRelease = false;
      this.animator.frozen = false;
      this.cameraX = 0;
      this.targetCameraX = 0;
      this.cameraVelocityX = 0;
      this.renderCameraX = 0;
      this.lastPrompt = false;
      if (global.RoninHUD?._initialized) global.RoninHUD.showContextPrompt(null);
    }

    bindTouchActions() {
      const bind = (id, key) => {
        const button = document.getElementById(id);
        if (!button) return;
        const press = (e) => {
          e.preventDefault();
          this.controller.inputState[key] = true;
          button.setPointerCapture?.(e.pointerId);
        };
        const release = (e) => {
          e.preventDefault();
          if (key === 'left' || key === 'right' || key === 'jump') this.controller.inputState[key] = false;
        };
        button.addEventListener('pointerdown', press);
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('lostpointercapture', release);
      };
      bind('touch-left', 'left');
      bind('touch-right', 'right');
      bind('touch-jump', 'jump');
      for (const [id, key] of [['touch-dash','dash'],['touch-roll','roll'],['touch-attack','attack']]) {
        bind(id, key);
      }
    }

    update(dt, input) {
      dt = clamp(Number(dt) || 0, 0, 0.05);
      this.time += dt;
      const mode = this.scene.mode;

      if (global.RoninParallaxBackground) global.RoninParallaxBackground.update(dt);

      const touchControls = document.getElementById('ronin-touch-controls');
      if (touchControls) touchControls.hidden = mode !== 'gameplay';

      if (mode === 'title') {
        this.gameStarted = false;
        this.player.x = 132;
        this.player.y = GROUND_Y;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.onGround = true;
        this.animator.play('idle', false);
        // Keep the title composition anchored; rain and weather provide motion.
        this.cameraX = 0;
        this.targetCameraX = 0;
        this.cameraVelocityX = 0;
        this.renderCameraX = 0;
      } else if (mode === 'transition') {
        if (!this.wasTransitioning) this.animator.play('attack1', true);
        this.wasTransitioning = true;
        this.updateCamera(this.player.x - this.width * 0.34, dt, 12);
      } else if (mode === 'gameplay' && this.gameStarted) {
        this.wasTransitioning = false;
        if (!this.paused && !(global.RoninHUD?._state?.paused)) this.updatePlayer(dt, input || {});
        this.updateLocationAndContext(input || {});
        if (input) input.interact = false;
        this.updateCamera(this.player.x - this.width * 0.38, dt, 15);
      }

      this.animator.update(dt, this.player, (id, frame) => this.onAnimationFrame(id, frame));
      this.updateEffects(dt);
      this.syncScenePlayer();

      if (global.RoninWeatherSystem) {
        global.RoninWeatherSystem.update(dt, {
          cameraX: this.cameraX,
          samuraiHatBox: {
            x: this.player.x - 17,
            y: this.player.y - 82,
            w: 34,
            h: 7
          },
          rocks: this.rocks,
          viewportWidth: this.width,
          viewportHeight: this.height
        });
      }
    }

    updatePlayer(dt, input) {
      const p = this.player;
      const moveDir = (input.left ? -1 : 0) + (input.right ? 1 : 0);
      if (moveDir) p.facing = moveDir;

      // L charges the existing lightning2 animation, then releases its cleave.
      this.superCooldown = Math.max(0, this.superCooldown - dt);
      if (!input.superHeld) this.superUsedUntilRelease = false;

      if (input.superHeld && !this.superUsedUntilRelease && !this.superCharging &&
          this.superCooldown <= 0 && !this.animator.locked && p.onGround) {
        this.superCharging = true;
        this.superCharge = 0;
        this.animator.play('lightning2', true);
        this.animator.frame = 3;
        this.animator.clock = 0;
        this.animator.frozen = true;
      }

      if (this.superCharging) {
        if (!input.superHeld) {
          this.superCharging = false;
          this.superCharge = 0;
          this.animator.frozen = false;
          this.animator.locked = false;
        } else {
          this.superCharge += dt;
          if (this.superCharge >= 0.72) {
            this.superCharging = false;
            this.superUsedUntilRelease = true;
            this.superCooldown = 4.2;
            this.animator.frozen = false;
            this.animator.frame = 3;
            this.animator.clock = 0;
          }
        }
      }

      // One-shot actions are consumed here, so a held key cannot retrigger forever.
      if (input.jump && p.onGround && p.jumpReleased && !this.animator.locked) {
        p.vy = JUMP_SPEED;
        p.onGround = false;
        p.jumpReleased = false;
        this.animator.play('jump', false);
        this.spawnDust(p.x, p.y, 2);
        this.playStepSound();
      }
      if (!input.jump) p.jumpReleased = true;

      if (input.dash && p.dashTime <= 0 && !this.animator.locked) {
        p.dashTime = 0.19;
        this.animator.play('dash', true);
        this.spawnDust(p.x, p.y, 2);
      }
      if (input.roll && p.onGround && p.rollTime <= 0 && !this.animator.locked) {
        p.rollTime = 0.42;
        this.animator.play('roll', true);
        this.spawnDust(p.x, p.y, 2);
      }
      const bufferAction = (id) => {
        this.pendingAction = id;
        this.pendingActionUntil = this.time + 0.45;
      };
      const superBusy = this.superCharging || (this.animator.id === 'lightning2' && this.animator.locked);
      if (input.attack && !superBusy) {
        if (this.animator.id === 'attack1' && this.animator.locked) this.animator.comboBuffered = true;
        else if (!this.animator.locked) this.animator.play('attack1', true);
        else bufferAction('attack1');
      }
      if (input.kunai && !superBusy) {
        if (!this.animator.locked) this.animator.play('throw', true);
        else bufferAction('throw');
      }
      if (input.lightning && !superBusy) {
        if (!this.animator.locked) this.animator.play('lightning1', true);
        else bufferAction('lightning1');
      }

      // Brief input buffer keeps quick presses responsive during landing/recovery.
      if (this.pendingAction && this.time > this.pendingActionUntil) this.pendingAction = null;
      if (this.pendingAction && !this.animator.locked) {
        const nextAction = this.pendingAction;
        this.pendingAction = null;
        this.animator.play(nextAction, true);
      }

      // Clear one-shot flags after they have been consumed or buffered.
      input.dash = false; input.roll = false; input.attack = false;
      input.kunai = false; input.lightning = false;

      p.prevY = p.y;
      p.dashTime = Math.max(0, p.dashTime - dt);
      p.rollTime = Math.max(0, p.rollTime - dt);
      p.invulnerable = Math.max(0, p.invulnerable - dt);
      p.actionCooldown = Math.max(0, p.actionCooldown - dt);

      if (p.dashTime > 0) {
        p.vx = p.facing * 245;
      } else if (p.rollTime > 0) {
        p.vx = p.facing * 142;
      } else if (this.animator.locked) {
        p.vx *= Math.pow(0.2, dt);
      } else {
        const target = moveDir * MOVE_SPEED;
        const acceleration = moveDir ? (p.onGround ? 17 : 7) : (p.onGround ? 22 : 3);
        p.vx += (target - p.vx) * Math.min(1, dt * acceleration);
        if (!moveDir && Math.abs(p.vx) < 2.5) p.vx = 0;
      }

      p.x = clamp(p.x + p.vx * dt, 16, WORLD_WIDTH - 16);

      const support = this.findSupport(p.x, p.y);
      if (p.onGround && !support) p.onGround = false;
      if (!p.onGround) {
        p.vy += GRAVITY * dt;
        p.y += p.vy * dt;
        const landing = this.findLanding(p.x, p.prevY, p.y);
        if (landing !== null) {
          p.y = landing;
          p.vy = 0;
          p.onGround = true;
          p.dashTime = 0;
          p.rollTime = 0;
          this.animator.locked = false;
          this.animator.play('landing', true);
          this.spawnDust(p.x, p.y, 2);
          this.playStepSound();
        }
      } else {
        p.vy = 0;
      }

      if (!this.animator.locked) {
        if (!p.onGround) this.animator.play(p.vy < -10 ? 'jump' : 'fall', false);
        else if (Math.abs(p.vx) > 12) this.animator.play('run', false);
        else this.animator.play('idle', false);
      }

      if (p.onGround && Math.abs(p.vx) > 20) {
        p.stepTimer += dt;
        if (p.stepTimer > 0.34) {
          p.stepTimer = 0;
          this.playStepSound();
        }
      } else p.stepTimer = 0;
    }

    findSupport(x, y) {
      if (y >= GROUND_Y - 1) return true;
      return this.platforms.some((pl) => x >= pl.x - 8 && x <= pl.x + pl.units * 32 + 8 && Math.abs(y - pl.y) <= 1.5);
    }

    findLanding(x, previousY, nextY) {
      if (previousY <= GROUND_Y && nextY >= GROUND_Y) return GROUND_Y;
      for (const pl of this.platforms) {
        const right = pl.x + pl.units * 32;
        if (x >= pl.x - 8 && x <= right + 8 && previousY <= pl.y && nextY >= pl.y) return pl.y;
      }
      return null;
    }

    onAnimationFrame(id, frame) {
      const p = this.player;
      if (id === 'run' && (frame === 0 || frame === 4)) this.spawnDust(p.x - p.facing * 5, p.y, 1);
      if (id === 'attack1' && frame === 2) this.fx.slashes.push({ x: p.x + p.facing * 12, y: p.y - 43, dir: p.facing, age: 0, max: 0.24, kind: 'horizontal' });
      if (id === 'attack2' && frame === 2) this.fx.slashes.push({ x: p.x + p.facing * 14, y: p.y - 48, dir: p.facing, age: 0, max: 0.27, kind: 'diagonal' });
      if (id === 'throw' && frame === 2) this.fx.kunais.push({ x: p.x + p.facing * 16, y: p.y - 47, vx: p.facing * 220, vy: -12, age: 0, trail: [] });
      if (id === 'lightning1' && frame === 2) {
        this.fx.slashes.push({ x: p.x + p.facing * 30, y: p.y - 48, dir: p.facing, age: 0, max: 0.22, kind: 'electric' });
      }
      if (id === 'lightning2' && frame === 4) {
        this.fx.slashes.push({ x: p.x + p.facing * 24, y: p.y - 46, dir: p.facing, age: 0, max: 0.38, kind: 'super' });
      }
    }

    updateLocationAndContext(input) {
      const x = this.player.x;
      const location = x < 600 ? 'Trilha da Chuva' : (x < 1200 ? 'Bosque de Kiri' : 'Santuário Antigo');
      if (location !== this.lastLocation) {
        this.lastLocation = location;
        global.RoninHUD?.showLocation(location);
      }
      const shrine = this.decorations.find((d) => d.interact);
      const near = shrine && Math.abs(x - (shrine.x + 20)) < 58;
      if (near !== this.lastPrompt) {
        this.lastPrompt = near;
        global.RoninHUD?.showContextPrompt(near && !this.interactedShrine ? 'Examinar altar' : null, 'E');
      }
      if (near && input.interact && !this.interactedShrine) {
        this.interactedShrine = true;
        global.RoninHUD?.showContextPrompt(null);
        global.RoninHUD?.showLocation('Altar da Chuva');
      }
    }

    spawnDust(x, y, count = 4) {
      for (let i = 0; i < count; i++) {
        this.fx.dust.push({ x: x + (Math.random() - .5) * 12, y: y - 2, vx: (Math.random() - .5) * 32, vy: -10 - Math.random() * 28, age: 0, max: .22 + Math.random() * .12 });
      }
    }

    playStepSound() {
      if (global.RoninAudio?.playStep) global.RoninAudio.playStep();
    }

    updateEffects(dt) {
      for (const key of Object.keys(this.fx)) {
        const list = this.fx[key];
        for (let i = list.length - 1; i >= 0; i--) {
          const f = list[i];
          f.age += dt;
          if (key === 'kunais') {
            f.trail.push({ x: f.x, y: f.y });
            if (f.trail.length > 5) f.trail.shift();
            f.x += f.vx * dt;
            f.y += f.vy * dt;
            f.vy += 180 * dt;
            if (f.age > 3 || f.x < this.cameraX - 30 || f.x > this.cameraX + this.width + 30) list.splice(i, 1);
          } else if (key === 'dust') {
            f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 90 * dt; f.vx *= .96;
            if (f.age >= f.max) list.splice(i, 1);
          } else if (f.age >= (f.max || .25)) list.splice(i, 1);
        }
      }
    }

    syncScenePlayer() {
      const s = this.scene.samurai;
      if (!s) return;
      s.x = this.player.x;
      s.y = this.player.y;
      s.vx = this.player.vx;
      s.vy = this.player.vy;
      s.facing = this.player.facing;
      s.onGround = this.player.onGround;
      s.state = this.animator.id;
      this.scene.cameraX = this.renderCameraX;
      this.scene.targetCameraX = this.targetCameraX;
    }

    getAssetMeta(name) {
      if (!this.decorMeta.has(name)) this.decorMeta.set(name, global.RoninAssetPack?.getMetadata(name) || null);
      return this.decorMeta.get(name);
    }

    drawAsset(ctx, name, worldX, bottomY, scale = 1, options = {}) {
      const meta = this.getAssetMeta(name);
      if (!meta || !global.RoninAssetPack) return;
      const x = round((worldX - this.renderCameraX) * this.renderScale) / this.renderScale;
      const visibleBottom = meta.opaqueBounds?.bottom ?? meta.height;
      const y = round(bottomY - visibleBottom * scale);
      if (x + meta.width * scale < -64 || x > this.width + 64) return;
      global.RoninAssetPack.drawAsset(ctx, name, x, y, scale, options);
    }

    drawPlatformSupports(ctx, platform) {
      const width = platform.units * 32;
      const scale = platform.y < 178 ? 1.1 : 0.78;
      const supportBottom = GROUND_Y + 2;

      // Support posts are real Asset Pack sprites, drawn behind the ledge.
      // Two posts support short spans; long spans receive a centre pier too.
      const supportXs = [platform.x + 8, platform.x + width - 40];
      if (platform.units >= 5) supportXs.splice(1, 0, platform.x + width / 2 - 16);

      for (const worldX of supportXs) {
        const screenX = round((worldX - this.renderCameraX) * this.renderScale) / this.renderScale;
        if (screenX < -48 || screenX > this.width + 48) continue;
        this.drawAsset(ctx, 'arch_wooden_post', worldX, supportBottom, scale);
      }
    }

    drawPlatforms(ctx) {
      for (const pl of this.platforms) {
        const left = round((pl.x - this.renderCameraX) * this.renderScale) / this.renderScale;
        const span = pl.units * 32;
        if (left > this.width + 48 || left + span < -48) continue;

        // Draw structural supports first so the platform visibly rests on them.
        this.drawPlatformSupports(ctx, pl);

        for (let i = 0; i < pl.units; i++) {
          const x = round((pl.x + i * 32 - this.renderCameraX) * this.renderScale) / this.renderScale;
          if (x < -36 || x > this.width + 36) continue;
          const platformMeta = global.RoninAssetPack?.getMetadata(pl.tile);
          const surfaceOffset = Number.isFinite(platformMeta?.topSurfaceY) ? platformMeta.topSurfaceY : 0;
          global.RoninAssetPack?.drawAsset(ctx, pl.tile, round(x), pl.y - surfaceOffset, 1);
        }
      }
    }

    drawDecorations(ctx, layer) {
      for (const d of this.decorations) {
        if (d.layer !== layer) continue;
        const meta = this.getAssetMeta(d.name);
        const fps = d.fps || meta?.fps || 0;
        const frame = meta && meta.frameCount > 1
          ? Math.floor((this.time + (d.phase || 0)) * Math.max(1, fps)) % meta.frameCount
          : 0;
        this.drawAsset(ctx, d.name, d.x, d.bottom, d.scale, { frame });
      }
    }

    drawSlash(ctx, slash) {
      const t = slash.age / slash.max;
      const alpha = 1 - t;
      ctx.save();
      ctx.globalAlpha = alpha;
      const cx = round((slash.x - this.renderCameraX) * this.renderScale) / this.renderScale;
      if (slash.kind === 'electric') {
        ctx.fillStyle = '#00b8d4';
        for (let i = 0; i < 8; i++) {
          const px = cx + slash.dir * (i * 5);
          const py = round(slash.y + Math.sin(i * 1.5 + t * 7) * 4);
          ctx.fillRect(px, py, 2, 2);
        }
      } else if (slash.kind === 'super') {
        ctx.fillStyle = '#b8c7db';
        for (let i = 0; i < 13; i++) {
          const u = i / 12;
          const px = cx + slash.dir * (6 + u * 66);
          const py = round(slash.y - Math.sin(u * Math.PI) * 19);
          ctx.fillRect(round(px), py, 2, 2);
        }
        ctx.fillStyle = '#e2d3b3';
        ctx.fillRect(round(cx + slash.dir * 69), round(slash.y - 2), 3, 2);
      } else {
        ctx.fillStyle = '#e2d3b3';
        for (let i = 0; i < 16; i++) {
          const u = i / 15;
          const arc = Math.sin(u * Math.PI);
          const dx = slash.dir * (8 + u * 37);
          const dy = slash.kind === 'diagonal' ? (-u * 18 - arc * 9) : (-arc * 12);
          const x = cx + round(dx);
          const y = round(slash.y + dy);
          ctx.fillRect(x, y, Math.max(1, round(arc * 3)), 2);
        }
      }
      ctx.restore();
    }

    render(ctx) {
      const W = this.width, H = this.height;
      ctx.imageSmoothingEnabled = false;
      const cameraX = this.renderCameraX = round(this.cameraX * this.renderScale) / this.renderScale;
      if (global.RoninParallaxBackground) {
        global.RoninParallaxBackground.setCameraX(cameraX);
        global.RoninParallaxBackground.render(ctx, W, H);
      } else {
        ctx.fillStyle = '#0c101c'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#273b61'; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      }

      // Far rain first; props and player remain crisp above the environment.
      global.RoninWeatherSystem?.renderPlane(ctx, 0, cameraX);
      this.drawDecorations(ctx, 'back');
      this.drawPlatforms(ctx);
      // Water surfaces sit behind the ronin; foreground rain is drawn later.
      global.RoninWeatherSystem?.renderGround?.(ctx, cameraX);

      // The actual 96x96 hand-built sprite bank replaces the menu's placeholder ronin.
      const player = this.player;
      const sprite = this.animator.getCanvas(player.facing);
      if (sprite) {
        const sx = round((player.x - cameraX) * this.renderScale) / this.renderScale;
        const sy = round(player.y);
        const shadowWidth = Math.max(8, 18 - Math.max(0, GROUND_Y - player.y) * .12);
        ctx.fillStyle = 'rgba(4,6,11,.55)';
        ctx.fillRect(round(sx - shadowWidth / 2), round(sy - 1), round(shadowWidth), 2);
        ctx.drawImage(sprite, round(sx - 48), round(sy - 84), 96, 96);
      }

      // Front foliage frames the path but never covers the character's body.
      this.drawDecorations(ctx, 'front');
      global.RoninWeatherSystem?.renderPlane(ctx, 1, cameraX);
      global.RoninWeatherSystem?.renderPlane(ctx, 2, cameraX);

      for (const d of this.fx.dust) {
        ctx.fillStyle = '#8699ad';
        ctx.fillRect(round((d.x - cameraX) * this.renderScale) / this.renderScale, round(d.y), 1, 1);
      }
      for (const slash of this.fx.slashes) this.drawSlash(ctx, slash);
      for (const k of this.fx.kunais) {
        const x = round((k.x - cameraX) * this.renderScale) / this.renderScale, y = round(k.y);
        ctx.fillStyle = '#941e2a'; ctx.fillRect(x - 5, y, 2, 1);
        ctx.fillStyle = '#8699ad'; ctx.fillRect(x - 2, y - 1, 7, 2);
        ctx.fillStyle = '#e2d3b3'; ctx.fillRect(x + 4, y, 2, 1);
        ctx.fillStyle = '#4c5569';
        for (const tr of k.trail) ctx.fillRect(round((tr.x - cameraX) * this.renderScale) / this.renderScale, round(tr.y), 2, 1);
      }
      for (const s of this.fx.sparks) {
        ctx.fillStyle = '#00b8d4';
        ctx.fillRect(round((s.x - cameraX) * this.renderScale) / this.renderScale, round(s.y), 1, 1);
      }

      // Keep the menu/game canvas crisp regardless of browser scaling.
      ctx.imageSmoothingEnabled = false;
    }
  }

  global.RoninGameplayRuntime = {
    instance: null,
    init(controller = global.RoninTitleScreen) {
      if (!controller || !controller.scene) return null;
      if (this.instance) return this.instance;
      this.instance = new RoninGameplayRuntime(controller).install();
      return this.instance;
    }
  };

  global.addEventListener('DOMContentLoaded', () => global.RoninGameplayRuntime.init());
})(window);