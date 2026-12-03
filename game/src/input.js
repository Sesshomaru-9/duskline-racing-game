// Keyboard and mouse input. Arrows / WASD drive, Space handbrakes, P pauses,
// R restarts, M mutes, Enter confirms. Mouse clicks are delivered as canvas
// coordinates for the menu buttons.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.clicked = false;
    this.clickX = 0;
    this.clickY = 0;
    this._down = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    this._up = (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    this._move = (e) => {
      const r = canvas.getBoundingClientRect();
      const sx = canvas.width / r.width;
      const sy = canvas.height / r.height;
      this.mouseX = (e.clientX - r.left) * sx;
      this.mouseY = (e.clientY - r.top) * sy;
    };
    this._click = (e) => {
      this._move(e);
      this.clicked = true;
      this.clickX = this.mouseX;
      this.clickY = this.mouseY;
    };
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    canvas.addEventListener('mousemove', this._move);
    canvas.addEventListener('click', this._click);
  }

  get throttle() {
    return (this.keys.has('ArrowUp') || this.keys.has('w')) ? 1 : 0;
  }

  get brake() {
    return (this.keys.has('ArrowDown') || this.keys.has('s')) ? 1 : 0;
  }

  get steer() {
    const left = this.keys.has('ArrowLeft') || this.keys.has('a');
    const right = this.keys.has('ArrowRight') || this.keys.has('d');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  get handbrake() {
    return this.keys.has(' ');
  }

  pressed(code) {
    return this.keys.has(code);
  }

  consumeClick() {
    if (!this.clicked) return null;
    this.clicked = false;
    return { x: this.clickX, y: this.clickY };
  }
}
