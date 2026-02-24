/**
 * HealthDisplay - Displays player health with visual bar
 */

import { HUDElement } from './HUDElement';
import { HUDStyles } from './HUDStyles';

export interface HealthData {
  current: number;
  max: number;
}

export class HealthDisplay extends HUDElement {
  private healthBar: HTMLDivElement;
  private healthBarFill: HTMLDivElement;
  private healthText: HTMLSpanElement;

  constructor() {
    super();
    this.setupContainer();
    this.healthBar = this.createHealthBar();
    this.healthBarFill = this.createHealthBarFill();
    this.healthText = this.createHealthText();
    
    this.healthBar.appendChild(this.healthBarFill);
    this.healthBar.appendChild(this.healthText);
    this.container.appendChild(this.createLabel());
    this.container.appendChild(this.healthBar);
  }

  private setupContainer(): void {
    this.container.style.cssText = `
      position: absolute;
      bottom: ${HUDStyles.positions.bottomLeft.bottom};
      left: ${HUDStyles.positions.bottomLeft.left};
      background: ${HUDStyles.colors.background};
      padding: ${HUDStyles.spacing.large};
      border: ${HUDStyles.borders.width} ${HUDStyles.borders.style} ${HUDStyles.colors.primary};
      border-radius: ${HUDStyles.borders.radius};
    `;
  }

  private createLabel(): HTMLDivElement {
    const label = document.createElement('div');
    label.textContent = 'HEALTH';
    label.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.small};
      color: ${HUDStyles.colors.primary};
      margin-bottom: ${HUDStyles.spacing.small};
      font-family: ${HUDStyles.fonts.family};
    `;
    return label;
  }

  private createHealthBar(): HTMLDivElement {
    const bar = document.createElement('div');
    bar.style.cssText = `
      width: 200px;
      height: 20px;
      background: rgba(255, 0, 0, 0.3);
      border: 1px ${HUDStyles.borders.style} ${HUDStyles.colors.primary};
      position: relative;
      overflow: hidden;
    `;
    return bar;
  }

  private createHealthBarFill(): HTMLDivElement {
    const fill = document.createElement('div');
    fill.style.cssText = `
      height: 100%;
      width: 100%;
      transition: width ${HUDStyles.transitions.fast};
    `;
    return fill;
  }

  private createHealthText(): HTMLSpanElement {
    const text = document.createElement('span');
    text.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-size: ${HUDStyles.fonts.sizes.medium};
      font-weight: bold;
      text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.8);
      font-family: ${HUDStyles.fonts.family};
      color: ${HUDStyles.colors.text};
    `;
    return text;
  }

  update(data: HealthData): void {
    const healthPercent = (data.current / data.max) * 100;
    
    this.updateBarWidth(healthPercent);
    this.updateBarColor(healthPercent);
    this.updateText(data.current, data.max);
  }

  private updateBarWidth(percent: number): void {
    this.healthBarFill.style.width = `${percent}%`;
  }

  private updateBarColor(percent: number): void {
    let color: string;
    
    if (percent > 60) {
      color = 'linear-gradient(90deg, #00ff00, #44ff44)';
    } else if (percent > 30) {
      color = 'linear-gradient(90deg, #ffaa00, #ffcc44)';
    } else {
      color = 'linear-gradient(90deg, #ff0000, #ff4444)';
    }
    
    this.healthBarFill.style.background = color;
  }

  private updateText(current: number, max: number): void {
    this.healthText.textContent = `${Math.ceil(current)} / ${max}`;
  }
}
