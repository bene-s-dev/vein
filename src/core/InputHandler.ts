/**
 * InputHandler.ts
 * Vereinheitlichte Eingabelogik:
 * - Desktop: Tastatur (WASD / Pfeiltasten)
 * - Mobile: Frei platzierbarer Floating-Joystick in dezenten Grautönen + Jetpack-Aufstiegsbutton
 */

import Phaser from 'phaser';
import { isModalActive, closeActiveModal, notifyModalClosed } from './BaseSystem.js';
import { wasModalJustClosed } from '../ui/ModalManager.js';
import { TILE_SIZE, TILE_TYPES } from './GridSystem.js';
import { haptics } from './Haptics.js';
import { showOreInfoModal, showSpecialTileInfoModal } from '../ui/OreInfoModal.js';

export type MoveDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export class InputHandler {
  scene: any;
  currentDirection: MoveDirection | null;
  touchDirection: MoveDirection | null;
  lockedDirection: MoveDirection | null;
  flyButtonPressed: boolean;
  isAutoAscending: boolean;
  isAutoDescending: boolean;

  cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  wasd: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };
  keyEsc: Phaser.Input.Keyboard.Key;
  keyP: Phaser.Input.Keyboard.Key;
  keyB: Phaser.Input.Keyboard.Key;
  keyT: Phaser.Input.Keyboard.Key;
  key1: Phaser.Input.Keyboard.Key;
  key2: Phaser.Input.Keyboard.Key;
  key3: Phaser.Input.Keyboard.Key;
  keyF: Phaser.Input.Keyboard.Key;
  keyR: Phaser.Input.Keyboard.Key;
  keyE: Phaser.Input.Keyboard.Key;
  keyZ: Phaser.Input.Keyboard.Key;
  keySpace: Phaser.Input.Keyboard.Key;
  keyL: Phaser.Input.Keyboard.Key;
  keyM: Phaser.Input.Keyboard.Key;
  keyQ: Phaser.Input.Keyboard.Key;

  lockCandidateStart = 0;
  lockCandidateDir: MoveDirection | null = null;
  _lockReadyDir: MoveDirection | null = null;
  _lockReadyAt = 0;
  activePointerId: number | null = null;
  _lockReadyBuzzed = false;
  _lastDrillTime = 0;
  _lastJoystickLabel: string | null = null;
  _lastJoystickSpeedVisible: boolean | null = null;
  _lastJoystickKmh: string | null = null;
  _onWindowBlur: (() => void) | null = null;
  _onGlobalRelease: (() => void) | null = null;
  _domListeners: Array<{ target: EventTarget; type: string; handler: EventListener; options?: AddEventListenerOptions | boolean }> = [];
  _sceneInputHandlers: Array<{ event: string; handler: (...args: any[]) => void }> = [];
  _timeoutIds: Set<ReturnType<typeof setTimeout>> = new Set();

  private _addDomListener(
    target: EventTarget | null | undefined,
    type: string,
    handler: EventListener,
    options?: AddEventListenerOptions | boolean
  ): void {
    if (!target || typeof (target as any).addEventListener !== 'function') return;
    target.addEventListener(type, handler, options);
    this._domListeners.push({ target, type, handler, options });
  }

  private _registerSceneInput(event: string, handler: (...args: any[]) => void): void {
    if (!this.scene?.input || typeof this.scene.input.on !== 'function') return;
    this.scene.input.on(event, handler);
    this._sceneInputHandlers.push({ event, handler });
  }

  private _scheduleTimeout(fn: () => void, ms: number): void {
    if (typeof setTimeout !== 'function') return;
    const id = setTimeout(() => {
      this._timeoutIds.delete(id);
      fn();
    }, ms);
    this._timeoutIds.add(id);
  }

  constructor(scene: any) {
    this.scene = scene;
    this.currentDirection = null;
    this.touchDirection = null;
    this.lockedDirection = null;
    this.flyButtonPressed = false;
    this.isAutoAscending = false;
    this.isAutoDescending = false;

    // Desktop Tastatur
    this.cursors = scene.input.keyboard.createCursorKeys();
    this.wasd = {
      W: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
      A: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
      S: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
      D: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false)
    };

    this.keyEsc = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC, false);
    this.keyP = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P, false);

    // Gadget Hotkeys
    this.keyB = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.B, false);
    this.keyT = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.T, false);
    this.key1 = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE, false);
    this.key2 = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO, false);
    this.key3 = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE, false);
    this.keyF = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F, false);
    this.keyR = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R, false);
    this.keyE = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, false);
    this.keyZ = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z, false);
    this.keySpace = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false);
    this.keyL = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.L, false);
    this.keyM = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M, false);
    this.keyQ = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q, false);

    if (scene.input.keyboard.removeCapture) {
      scene.input.keyboard.removeCapture([
        Phaser.Input.Keyboard.KeyCodes.W,
        Phaser.Input.Keyboard.KeyCodes.A,
        Phaser.Input.Keyboard.KeyCodes.S,
        Phaser.Input.Keyboard.KeyCodes.D,
        Phaser.Input.Keyboard.KeyCodes.ESC,
        Phaser.Input.Keyboard.KeyCodes.P,
        Phaser.Input.Keyboard.KeyCodes.B,
        Phaser.Input.Keyboard.KeyCodes.T,
        Phaser.Input.Keyboard.KeyCodes.ONE,
        Phaser.Input.Keyboard.KeyCodes.TWO,
        Phaser.Input.Keyboard.KeyCodes.THREE,
        Phaser.Input.Keyboard.KeyCodes.F,
        Phaser.Input.Keyboard.KeyCodes.R,
        Phaser.Input.Keyboard.KeyCodes.E,
        Phaser.Input.Keyboard.KeyCodes.Z,
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.L,
        Phaser.Input.Keyboard.KeyCodes.M,
        Phaser.Input.Keyboard.KeyCodes.Q
      ]);
    }

    const isTypingInInput = () =>
      typeof document !== 'undefined' &&
      Boolean(document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA'));

    const handlePauseKey = () => {
      if (isTypingInInput()) return;
      // Ein Modal (z. B. OreInfo) hat denselben ESC-Event bereits selbst geschlossen.
      if (wasModalJustClosed()) return;
      if (this.scene.hud && this.scene.hud.mapModal && this.scene.hud.mapModal.isOpen) {
        this.scene.hud.mapModal.close();
        return;
      }
      if (isModalActive()) {
        closeActiveModal(this.scene);
        return;
      }
      const modalEl = typeof document !== 'undefined' ? document.getElementById('building-modal') : null;
      const isModalOpen = Boolean(modalEl && modalEl.style.display && modalEl.style.display !== 'none');
      if (isModalOpen) {
        closeActiveModal(this.scene);
      } else if (this.scene.hud && this.scene.hud.openPauseMenu) {
        this.scene.hud.openPauseMenu();
      }
    };

    this.keyEsc.on('down', handlePauseKey);
    this.keyP.on('down', handlePauseKey);

    const triggerDynamite = () => {
      if (isTypingInInput() || isModalActive()) return;
      this.scene.useDynamite?.();
    };

    const triggerFuel = () => {
      if (isTypingInInput() || isModalActive()) return;
      this.scene.player?.useFuelCanister();
    };

    const triggerRepair = () => {
      if (isTypingInInput() || isModalActive()) return;
      this.scene.player?.useRepairKit();
    };

    const triggerInteract = () => {
      if (isTypingInInput() || isModalActive()) return;
      this.scene.baseSystem?.handleStationInteraction?.();
    };

    this.keyB.on('down', triggerDynamite);
    this.keyT.on('down', triggerDynamite);
    this.key1.on('down', triggerDynamite);

    this.keyF.on('down', triggerFuel);
    this.key2.on('down', triggerFuel);

    this.keyR.on('down', triggerRepair);
    this.key3.on('down', triggerRepair);

    this.keyE.on('down', triggerInteract);

    const triggerDetonate = () => {
      if (isTypingInInput() || isModalActive()) return;
      this.scene.detonateAllTnt?.();
    };

    this.keyZ.on('down', triggerDetonate);
    this.keySpace.on('down', triggerDetonate);

    this.keyL.on('down', () => {
      if (isTypingInInput() || isModalActive()) return;
      if (this.scene.player) {
        this.scene.player.setHeadlights(!this.scene.player.headlightsEnabled);
      }
    });

    this.keyM.on('down', () => {
      if (isTypingInInput()) return;
      if (this.scene.hud && this.scene.hud.mapModal) {
        if (this.scene.hud.mapModal.isOpen) {
          this.scene.hud.mapModal.close();
        } else if (!isModalActive()) {
          this.scene.hud.mapModal.open();
        }
      }
    });

    this.keyQ.on('down', () => {
      if (isTypingInInput()) return;
      if (!isModalActive()) {
        this.scene.triggerSeismicPing?.();
      }
    });

    this.setupControls();
  }

  updateJoystickStatus(): void {
    if (typeof document === 'undefined') return;
    const joystickContainer = document.getElementById('floating-joystick');
    const statusText = document.getElementById('joystick-status-text');
    if (!joystickContainer || !statusText) return;

    const player = this.scene?.player;
    const now = Date.now();

    // Auch bei komplett still gehaltenem Finger (Android sendet dann kein pointermove!)
    // nach 380 ms zuverlässig Einrastbereitschaft signalisieren:
    if (
      this.activePointerId !== null &&
      this.lockCandidateStart > 0 &&
      this.lockCandidateDir &&
      player?.directionLockEnabled !== false &&
      (!player || player.fuel > 0) &&
      now - this.lockCandidateStart >= 320
    ) {
      this._lockReadyDir = this.lockCandidateDir;
      this._lockReadyAt = now;
      joystickContainer.classList.add('ready-to-lock');
      if (!this._lockReadyBuzzed) {
        this._lockReadyBuzzed = true;
        haptics.vibrate(7);
      }
    }

    const isActivelyDrilling = Boolean(player && player.state === 'drilling');
    if (isActivelyDrilling) {
      this._lastDrillTime = now;
    }

    const isContinuingDrill = Boolean(this._lastDrillTime && (now - this._lastDrillTime < 500));
    const isDrillMode = isActivelyDrilling || isContinuingDrill;
    const isLocked = Boolean(this.lockedDirection);

    const speedReadout = document.getElementById('joystick-speed-readout');
    const speedValEl = document.getElementById('joystick-speed-val');

    let label = 'Tempomat';
    let showSpeed = false;
    let kmhText = '';

    if (isDrillMode) {
      joystickContainer.classList.add('is-drilling');
      label = 'Dauerbohren';
    } else if (isLocked) {
      joystickContainer.classList.remove('is-drilling');
      label = 'Tempomat';
      showSpeed = true;
      const engineStat = player?.getEngineData?.()?.stat || '';
      const baseKmh = parseFloat(engineStat) || 14;
      let boost = 1.0;
      if (this.lockedDirection === 'UP' || player?.state === 'flying') {
        boost = Math.max(1.0, Number(player?.flightBoostMult) || 1.0);
      } else if (this.lockedDirection === 'DOWN') {
        boost = Math.max(1.0, Number(player?._descentBoostMult) || 1.0);
      }
      kmhText = String(Math.max(1, Math.round(baseKmh * boost)));
    } else {
      joystickContainer.classList.remove('is-drilling');
      label = 'Tempomat';
    }

    if (this._lastJoystickLabel !== label) {
      this._lastJoystickLabel = label;
      statusText.textContent = label;
    }

    if (speedReadout) {
      if (this._lastJoystickSpeedVisible !== showSpeed) {
        this._lastJoystickSpeedVisible = showSpeed;
        speedReadout.style.display = showSpeed ? 'flex' : 'none';
      }
      if (showSpeed && speedValEl && this._lastJoystickKmh !== kmhText) {
        this._lastJoystickKmh = kmhText;
        speedValEl.textContent = kmhText;
      }
    }
  }

  cancelLock(): void {
    this._lastDrillTime = 0;
    if (!this.lockedDirection) return;
    const prevDir = this.lockedDirection;
    this.lockedDirection = null;
    this.isAutoAscending = false;
    this.isAutoDescending = false;
    this.touchDirection = null;
    if (typeof document !== 'undefined') {
      const joystickContainer = document.getElementById('floating-joystick');
      const knob = document.getElementById('joystick-knob');
      if (joystickContainer) {
        joystickContainer.classList.remove('locked-up', 'locked-down', 'locked-left', 'locked-right', 'ready-to-lock', 'is-drilling');
        joystickContainer.style.opacity = '0';
        this._scheduleTimeout(() => {
          if (!this.lockedDirection && joystickContainer) {
            joystickContainer.style.display = 'none';
          }
        }, 150);
      }
      if (knob) {
        knob.style.transform = 'translate(0px, 0px)';
      }
    }
    if (prevDir === 'UP' && this.scene?.player && this.scene.player.state === 'flying') {
      this.scene.player.stopFlying();
    }
  }

  cancelAutoAscend(): void {
    this.cancelLock();
  }

  cancelAutoDescend(): void {
    this.cancelLock();
  }

  /**
   * Setzt hängende Touch-/Pointer-Zustände (z. B. wenn ein Entdeckungs-Popup
   * während des Haltens des Joysticks erscheint und pointerup abfängt) sicher zurück.
   */
  resetInputState(): void {
    this.activePointerId = null;
    this.touchDirection = null;
    this.flyButtonPressed = false;
    this.lockCandidateStart = 0;
    this.lockCandidateDir = null;
    this._lockReadyDir = null;
    this._lockReadyAt = 0;
    this._lockReadyBuzzed = false;
    this.cancelLock();
    if (typeof document !== 'undefined') {
      const joystickContainer = document.getElementById('floating-joystick');
      const knob = document.getElementById('joystick-knob');
      if (joystickContainer) {
        joystickContainer.classList.remove('locked-up', 'locked-down', 'locked-left', 'locked-right', 'ready-to-lock', 'is-drilling');
        joystickContainer.style.opacity = '0';
        joystickContainer.style.display = 'none';
      }
      if (knob) {
        knob.style.transform = 'translate(0px, 0px)';
      }
    }
  }

  setupControls(): void {
    const joystickContainer = typeof document !== 'undefined' ? document.getElementById('floating-joystick') : null;
    const knob = typeof document !== 'undefined' ? document.getElementById('joystick-knob') : null;
    const flyBtn = typeof document !== 'undefined' ? document.getElementById('btn-mobile-fly') : null;

    if (flyBtn) {
      const startFly = (e: Event) => {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        this.flyButtonPressed = true;
        flyBtn.classList.add('active');
      };
      const stopFly = (e?: Event) => {
        if (e && e.cancelable) e.preventDefault();
        if (e) e.stopPropagation();
        this.flyButtonPressed = false;
        flyBtn.classList.remove('active');
      };

      this._addDomListener(flyBtn, 'touchstart', startFly as EventListener, { passive: false });
      this._addDomListener(flyBtn, 'touchend', stopFly as EventListener, { passive: false });
      this._addDomListener(flyBtn, 'touchcancel', stopFly as EventListener, { passive: false });
      this._addDomListener(flyBtn, 'mousedown', startFly as EventListener);
      this._addDomListener(flyBtn, 'mouseup', stopFly as EventListener);
      this._addDomListener(flyBtn, 'mouseleave', stopFly as EventListener);
    }

    let startClientX = 0;
    let startClientY = 0;
    let startWorldX = 0;
    let startWorldY = 0;
    let startTime = 0;
    let hasMovedBeyondTap = false;
    const maxRadius = 40;
    const deadzone = 8;

    const hideJoystick = () => {
      this.activePointerId = null;
      this.touchDirection = null;
      if (this.lockedDirection) {
        return;
      }
      if (joystickContainer) {
        joystickContainer.style.opacity = '0';
        this._scheduleTimeout(() => {
          if (this.activePointerId === null && !this.lockedDirection) {
            joystickContainer.style.display = 'none';
          }
        }, 150);
      }
      if (knob) {
        knob.style.transform = 'translate(0px, 0px)';
      }
    };

    this._registerSceneInput('pointerdown', (pointer: any, currentlyOver: any[]) => {
      if (this.lockedDirection) {
        this.cancelLock();
      }

      if (isModalActive()) {
        this.activePointerId = null;
        this.touchDirection = null;
        const hud = this.scene.hud;
        if (hud && hud.actionFabContainer && hud.actionFabContainer.classList.contains('open')) {
          hud.actionFabContainer.classList.remove('open');
          notifyModalClosed();
        }
        return;
      }
      if (this.activePointerId !== null) return;

      const canvas = this.scene.game?.canvas;
      const evTarget = pointer.event ? pointer.event.target : null;
      if (evTarget && canvas && evTarget !== canvas) {
        return;
      }
      if (evTarget && evTarget.closest && evTarget.closest('#hud-overlay, #hud-action-fab, #building-modal, #ore-info-backdrop, .modal-backdrop, .modal-window, .hud-card, button, input, #toast-container, .game-toast, #orientation-tip, .mobile-fly-btn')) {
        return;
      }

      if (this.scene.player && this.scene.player.sprite) {
        const pWorldX = pointer.worldX;
        const pWorldY = pointer.worldY;
        const dist = Math.hypot(pWorldX - this.scene.player.x, pWorldY - this.scene.player.y);
        if (dist <= 36) {
          this.scene.events.emit('open_driller_menu', 'cargo');
          return;
        }
      }

      if (currentlyOver && currentlyOver.length > 0) {
        const hitBuildingOrNpc = currentlyOver.some((obj) => obj && obj.input && obj.input.enabled);
        if (hitBuildingOrNpc) {
          return;
        }
      }

      this.activePointerId = pointer.id;

      const ev = pointer.event;
      const touchPt = (ev && ev.touches && ev.touches[0]) || (ev && ev.changedTouches && ev.changedTouches[0]) || ev;
      startClientX = (touchPt && touchPt.clientX != null) ? touchPt.clientX : pointer.x;
      startClientY = (touchPt && touchPt.clientY != null) ? touchPt.clientY : pointer.y;
      startWorldX = pointer.worldX;
      startWorldY = pointer.worldY;
      startTime = Date.now();
      hasMovedBeyondTap = false;
      this.lockCandidateStart = 0;
      this.lockCandidateDir = null;
      this._lockReadyDir = null;
      this._lockReadyAt = 0;
      this._lockReadyBuzzed = false;
      if (joystickContainer) joystickContainer.classList.remove('ready-to-lock');

      if (joystickContainer) {
        joystickContainer.style.left = `${startClientX - 48}px`;
        joystickContainer.style.top = `${startClientY - 48}px`;
        joystickContainer.style.display = 'block';
        requestAnimationFrame(() => {
          joystickContainer.style.opacity = '1';
        });
      }
      if (knob) {
        knob.style.transform = 'translate(0px, 0px)';
      }
    });

    this._registerSceneInput('pointermove', (pointer: any) => {
      if (pointer.id !== this.activePointerId) return;

      const mvEv = pointer.event;
      const mvTouch = (mvEv && mvEv.touches && mvEv.touches[0]) || (mvEv && mvEv.changedTouches && mvEv.changedTouches[0]) || mvEv;
      const currentClientX = (mvTouch && mvTouch.clientX != null) ? mvTouch.clientX : pointer.x;
      const currentClientY = (mvTouch && mvTouch.clientY != null) ? mvTouch.clientY : pointer.y;

      let dx = currentClientX - startClientX;
      let dy = currentClientY - startClientY;
      const dist = Math.hypot(dx, dy);

      if (dist > maxRadius) {
        const angle = Math.atan2(dy, dx);
        dx = Math.cos(angle) * maxRadius;
        dy = Math.sin(angle) * maxRadius;
      }

      if (knob) {
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
      }

      if (dist > deadzone) {
        hasMovedBeyondTap = true;
      }

      if (dist < deadzone) {
        this.touchDirection = null;
        this.lockCandidateStart = 0;
        this.lockCandidateDir = null;
        if (joystickContainer) joystickContainer.classList.remove('ready-to-lock');
        return;
      }

      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      let currentDir: MoveDirection;
      if (deg >= -135 && deg <= -45) {
        currentDir = 'UP';
      } else if (deg >= 45 && deg <= 135) {
        currentDir = 'DOWN';
      } else if (deg > -45 && deg < 45) {
        currentDir = 'RIGHT';
      } else {
        currentDir = 'LEFT';
      }
      this.touchDirection = currentDir;

      const isDeflected = dist >= maxRadius * 0.45;
      const nowMove = Date.now();
      if (isDeflected && currentDir) {
        if (this.lockCandidateDir !== currentDir) {
          this.lockCandidateDir = currentDir;
          this.lockCandidateStart = nowMove;
          this._lockReadyDir = null;
          this._lockReadyAt = 0;
          this._lockReadyBuzzed = false;
          if (joystickContainer) joystickContainer.classList.remove('ready-to-lock');
        } else if (nowMove - this.lockCandidateStart >= 320) {
          this._lockReadyDir = currentDir;
          this._lockReadyAt = nowMove;
          if (joystickContainer) joystickContainer.classList.add('ready-to-lock');
          if (!this._lockReadyBuzzed) {
            this._lockReadyBuzzed = true;
            haptics.vibrate(7);
          }
        }
      } else {
        // Auf Android rollt der Daumen beim Abheben leicht zurück:
        // _lockReadyDir/_lockReadyAt kurz erhalten, damit das Einrasten beim Loslassen greift.
        this.lockCandidateStart = 0;
        this.lockCandidateDir = null;
        if (!this._lockReadyAt || (nowMove - this._lockReadyAt) > 280) {
          this._lockReadyDir = null;
          this._lockReadyAt = 0;
          this._lockReadyBuzzed = false;
          if (joystickContainer) joystickContainer.classList.remove('ready-to-lock');
        }
      }
    });

    const handlePointerUp = (pointer: any) => {
      if (pointer && pointer.id !== this.activePointerId) return;

      const upTime = Date.now();
      const upClientX = (pointer && pointer.event && pointer.event.clientX != null) ? pointer.event.clientX : (pointer ? pointer.x : startClientX);
      const upClientY = (pointer && pointer.event && pointer.event.clientY != null) ? pointer.event.clientY : (pointer ? pointer.y : startClientY);
      const tapDist = Math.hypot(upClientX - startClientX, upClientY - startClientY);

      const heldDuration = (this.lockCandidateStart > 0 && this.lockCandidateDir === this.touchDirection)
        ? (upTime - this.lockCandidateStart)
        : 0;
      const hasRecentLockReady = Boolean(this._lockReadyDir && this._lockReadyAt > 0 && (upTime - this._lockReadyAt) <= 280);
      const lockDir: MoveDirection | null = (heldDuration >= 320 && this.touchDirection)
        ? this.touchDirection
        : (hasRecentLockReady ? this._lockReadyDir : null);

      const player = this.scene.player;
      const isLockAllowed = player?.directionLockEnabled !== false;
      const canLock = Boolean(isLockAllowed && lockDir && (!player || player.fuel > 0));

      this.lockCandidateStart = 0;
      this.lockCandidateDir = null;
      this._lockReadyDir = null;
      this._lockReadyAt = 0;
      this._lockReadyBuzzed = false;
      if (joystickContainer) joystickContainer.classList.remove('ready-to-lock');

      if (canLock && lockDir) {
        const dir = lockDir;
        this.lockedDirection = dir;
        this.isAutoAscending = dir === 'UP';
        this.isAutoDescending = dir === 'DOWN';
        this.activePointerId = null;
        haptics.vibrate([10, 22, 14]);

        if (joystickContainer) {
          joystickContainer.classList.remove('locked-up', 'locked-down', 'locked-left', 'locked-right');
          joystickContainer.classList.add('locked-' + dir.toLowerCase());
          joystickContainer.style.opacity = '1';
        }

        if (knob) {
          let kx = 0;
          let ky = 0;
          if (dir === 'UP') ky = -40;
          else if (dir === 'DOWN') ky = 40;
          else if (dir === 'LEFT') kx = -40;
          else if (dir === 'RIGHT') kx = 40;
          knob.style.transform = `translate(${kx}px, ${ky}px)`;
        }
        this.updateJoystickStatus();
        return;
      }

      hideJoystick();

      if (isModalActive()) return;
      const canvas = this.scene.game?.canvas;
      const evTarget = pointer && pointer.event ? pointer.event.target : null;
      if (evTarget && canvas && evTarget !== canvas) return;
      if (evTarget && evTarget.closest && evTarget.closest('#hud-overlay, #hud-action-fab, #building-modal, #ore-info-backdrop, .modal-backdrop, .modal-window, .hud-card, button, input, #toast-container, .game-toast, #orientation-tip, .mobile-fly-btn')) {
        return;
      }

      if (!hasMovedBeyondTap && tapDist < 14 && (upTime - startTime) < 550) {
        if (this.scene.gridSystem) {
          const gx = Math.floor(startWorldX / TILE_SIZE);
          const gy = Math.floor(startWorldY / TILE_SIZE);
          if (gy >= 1) {
            const tile = this.scene.gridSystem.getTile(gx, gy);
            const key = `${gx},${gy}`;
            const isExplored = tile && (tile.explored || (this.scene.gridSystem.exploredTiles && this.scene.gridSystem.exploredTiles.has(key)));
            if (tile && tile.type !== TILE_TYPES.EMPTY && isExplored) {
              if (tile.ore) {
                showOreInfoModal(tile.ore, this.scene);
                return;
              } else if (['tile_boulder', 'tile_cache', 'tile_lava', 'tile_gas', 'tile_mars_water_sample', 'tile_mars_probe', 'tile_mars_alien_blueprint'].includes(tile.type)) {
                showSpecialTileInfoModal(tile.type, this.scene, false);
                return;
              }
            }
          }
        }
      }
    };

    this._registerSceneInput('pointerup', handlePointerUp);
    this._registerSceneInput('pointercancel', handlePointerUp);
    this._registerSceneInput('gameout', handlePointerUp);
    if (typeof window !== 'undefined') {
      this._onWindowBlur = () => this.resetInputState();
      this._addDomListener(window, 'blur', this._onWindowBlur as EventListener);
      // Capture-Phase-Absicherung: Falls während des Haltens ein Modal/Popup erscheint und
      // UI-Shielding pointerup/touchend vom Canvas abschirmt, darf activePointerId niemals hängen bleiben!
      this._onGlobalRelease = () => {
        if (this.activePointerId === null) return;
        if (isModalActive()) {
          hideJoystick();
        }
      };
      this._addDomListener(window, 'pointerup', this._onGlobalRelease as EventListener, { capture: true, passive: true });
      this._addDomListener(window, 'pointercancel', this._onGlobalRelease as EventListener, { capture: true, passive: true });
      this._addDomListener(window, 'touchend', this._onGlobalRelease as EventListener, { capture: true, passive: true });
      this._addDomListener(window, 'touchcancel', this._onGlobalRelease as EventListener, { capture: true, passive: true });
    }
  }

  destroy(): void {
    for (const rec of this._domListeners) {
      try {
        const capture = typeof rec.options === 'boolean' ? rec.options : !!rec.options?.capture;
        rec.target.removeEventListener(rec.type, rec.handler, capture);
      } catch (_) {}
    }
    this._domListeners = [];
    this._onWindowBlur = null;
    this._onGlobalRelease = null;
    for (const { event, handler } of this._sceneInputHandlers) {
      try {
        this.scene?.input?.off?.(event, handler);
      } catch (_) {}
    }
    this._sceneInputHandlers = [];
    for (const id of this._timeoutIds) {
      clearTimeout(id);
    }
    this._timeoutIds.clear();
    this.resetInputState();
  }

  getDirection(): MoveDirection | null {
    this.updateJoystickStatus();

    if (typeof document !== 'undefined' && document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
      return null;
    }

    if (this.flyButtonPressed) {
      return 'UP';
    }

    const keyboardDirection = this.getKeyboardDirection();

    if (this.lockedDirection) {
      if (this.scene?.player && this.scene.player.fuel <= 0) {
        this.cancelLock();
        return null;
      }
      if (this.lockedDirection === 'UP' && this.scene?.player && (this.scene.player.gy <= -1 || (this.scene.player.sprite && this.scene.player.sprite.y <= -16))) {
        this.cancelLock();
        return null;
      }
      const wp = this.scene?.hud?.activeWaypoint;
      if (wp && this.scene?.player) {
        const p = this.scene.player;
        const atTargetY = (this.lockedDirection === 'DOWN' && p.gy >= wp.gy) ||
                          (this.lockedDirection === 'UP' && p.gy <= wp.gy);
        const atTargetX = (this.lockedDirection === 'RIGHT' && p.gx >= wp.gx) ||
                          (this.lockedDirection === 'LEFT' && p.gx <= wp.gx);
        if (atTargetY || atTargetX) {
          this.cancelLock();
          return null;
        }
      }
      // Live-Tastatureingabe bricht den Tempomat und übernimmt sofort die Richtung.
      if (keyboardDirection) {
        this.cancelLock();
        return keyboardDirection;
      }
      return this.lockedDirection;
    }

    if (this.touchDirection) {
      return this.touchDirection;
    }

    return keyboardDirection;
  }

  private getKeyboardDirection(): MoveDirection | null {
    if (this.cursors.left.isDown || this.wasd.A.isDown) return 'LEFT';
    if (this.cursors.right.isDown || this.wasd.D.isDown) return 'RIGHT';
    if (this.cursors.down.isDown || this.wasd.S.isDown) return 'DOWN';
    if (this.cursors.up.isDown || this.wasd.W.isDown) return 'UP';
    return null;
  }
}
