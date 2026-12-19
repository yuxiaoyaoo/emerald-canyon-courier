// Keyboard and mouse controls. Arrow keys / WASD fly the plane, Shift and
// Ctrl work the throttle, and holding the mouse steers toward the pointer
// for players who prefer to point where they want to go.

export class FlightControls {
  constructor(canvas, callbacks) {
    this.keys = new Set();
    this.pointer = null;
    this.callbacks = callbacks;
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.pointer = {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
        down: event.buttons > 0,
      };
    });
    canvas.addEventListener('pointerdown', () => this.callbacks.onFirstInput());
    canvas.addEventListener('pointerleave', () => { this.pointer = null; });
  }

  onKeyDown(event) {
    const handled = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
    if (handled.includes(event.code)) event.preventDefault();
    this.callbacks.onFirstInput();
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === 'Space') this.callbacks.onDropParcel();
    if (event.code === 'KeyC') this.callbacks.onToggleCamera();
    if (event.code === 'KeyP' || event.code === 'Escape') this.callbacks.onTogglePause();
    if (event.code === 'KeyR') this.callbacks.onRestart();
    if (event.code === 'KeyM') this.callbacks.onToggleMute();
    if (event.code === 'Enter') this.callbacks.onConfirm();
  }

  // Current control deflections, each in [-1, 1].
  read() {
    let roll = 0, pitch = 0, throttleDelta = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) roll -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) roll += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) pitch += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) pitch -= 1;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) throttleDelta += 1;
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) throttleDelta -= 1;

    // Mouse steering blends in while the button is held, so a stray pointer
    // position never fights the keyboard.
    if (this.pointer && this.pointer.down) {
      roll += clamp((this.pointer.x - 0.5) * 3.2, -1, 1);
      pitch += clamp((0.46 - this.pointer.y) * 3.0, -1, 1);
    }
    return {
      roll: clamp(roll, -1, 1),
      pitch: clamp(pitch, -1, 1),
      throttleDelta,
    };
  }
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
