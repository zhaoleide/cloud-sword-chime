/**
 * Translucent Song-Yuan ink-ring floating virtual joystick & unsheathe seal button
 * for touch devices (auto-hidden on desktop mouse environments so screenshots stay clean).
 */
export class TouchControls {
  readonly root: HTMLDivElement;
  moveX = 0;
  moveZ = 0;

  private readonly stickZone: HTMLDivElement;
  private readonly stickThumb: HTMLDivElement;
  private readonly dashBtn: HTMLButtonElement;
  private activePointerId: number | null = null;
  private centerX = 0;
  private centerY = 0;
  private isTouchEnabled = false;
  private onDash: () => void;
  private onCastTreasure?: (idx: 0 | 1) => void;
  private readonly cleanup: () => void;

  constructor(onDash: () => void, onCastTreasure?: (idx: 0 | 1) => void) {
    this.onDash = onDash;
    this.onCastTreasure = onCastTreasure;
    this.root = document.createElement("div");
    this.root.className = "touch-controls";
    this.root.style.display = "none";
    this.root.innerHTML = `
      <div class="touch-stick-zone pointer-on" data-stick-zone>
        <div class="touch-stick-ring">
          <div class="touch-stick-thumb" data-stick-thumb></div>
        </div>
      </div>
      <div class="touch-treasure-pair pointer-on">
        <button class="touch-treasure-btn" data-touch-treasure="0" type="button">E</button>
        <button class="touch-treasure-btn" data-touch-treasure="1" type="button">Q</button>
      </div>
      <button class="touch-dash-btn pointer-on" data-touch-dash type="button">拔剑</button>
    `;

    this.stickZone = this.root.querySelector("[data-stick-zone]")!;
    this.stickThumb = this.root.querySelector("[data-stick-thumb]")!;
    this.dashBtn = this.root.querySelector("[data-touch-dash]")!;

    if (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches) {
      this.isTouchEnabled = true;
    }

    const onFirstTouch = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        this.isTouchEnabled = true;
      }
    };
    window.addEventListener("pointerdown", onFirstTouch, { passive: true });
    this.cleanup = () => {
      window.removeEventListener("pointerdown", onFirstTouch);
    };

    this.stickZone.addEventListener("pointerdown", (e) => {
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      this.stickZone.setPointerCapture(e.pointerId);
      const rect = this.stickZone.getBoundingClientRect();
      this.centerX = rect.left + rect.width * 0.5;
      this.centerY = rect.top + rect.height * 0.5;
      this.updateStick(e.clientX, e.clientY);
    });

    this.stickZone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.updateStick(e.clientX, e.clientY);
    });

    const releaseStick = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      this.moveX = 0;
      this.moveZ = 0;
      this.stickThumb.style.transform = "translate(0px, 0px)";
    };
    this.stickZone.addEventListener("pointerup", releaseStick);
    this.stickZone.addEventListener("pointercancel", releaseStick);
    this.stickZone.addEventListener("lostpointercapture", releaseStick);

    this.dashBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.onDash();
    });
    this.root.querySelectorAll("[data-touch-treasure]").forEach((el) => {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const idx = Number((el as HTMLElement).dataset.touchTreasure || 0) as 0 | 1;
        this.onCastTreasure?.(idx);
      });
    });
  }

  private updateStick(clientX: number, clientY: number): void {
    const maxR = 44;
    let dx = clientX - this.centerX;
    let dy = clientY - this.centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    this.stickThumb.style.transform = `translate(${dx}px, ${dy}px)`;
    this.moveX = dist > 6 ? dx / maxR : 0;
    this.moveZ = dist > 6 ? dy / maxR : 0;
  }

  setVisible(playing: boolean): void {
    this.root.style.display = this.isTouchEnabled && playing ? "block" : "none";
    if (!playing) {
      this.moveX = 0;
      this.moveZ = 0;
      this.activePointerId = null;
      this.stickThumb.style.transform = "translate(0px, 0px)";
    }
  }

  dispose(): void {
    this.cleanup();
  }
}
