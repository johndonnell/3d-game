/**
 * HUDElement - Base class for HUD UI elements
 */

export abstract class HUDElement {
  protected container: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
  }

  getElement(): HTMLDivElement {
    return this.container;
  }

  abstract update(data: any): void;

  dispose(): void {
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}
