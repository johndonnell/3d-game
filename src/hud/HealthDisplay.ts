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
  private healthIcon: HTMLDivElement;

  constructor() {
    super();
    this.setupContainer();
    this.healthIcon = this.createHealthIcon();
    this.healthBar = this.createHealthBar();
    this.healthBarFill = this.createHealthBarFill();
    this.healthText = this.createHealthText();
    
    this.healthBar.appendChild(this.healthBarFill);
    this.healthBar.appendChild(this.healthText);
    
    const contentWrapper = this.createContentWrapper();
    contentWrapper.appendChild(this.healthIcon);
    contentWrapper.appendChild(this.healthBar);
    
    this.container.appendChild(contentWrapper);
  }

  private setupContainer(): void {
    this.container.style.cssText = `
      position: absolute;
      bottom: ${HUDStyles.positions.bottomLeft.bottom};
      left: ${HUDStyles.positions.bottomLeft.left};
      animation: ${HUDStyles.animations.slideIn};
    `;
  }

  private createContentWrapper(): HTMLDivElement {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      display: flex;
      align-items: center;
      gap: ${HUDStyles.spacing.medium};
      background: ${HUDStyles.colors.backgroundGradient};
      padding: ${HUDStyles.spacing.large};
      border: ${HUDStyles.borders.width} ${HUDStyles.borders.style} ${HUDStyles.colors.accent};
      border-radius: ${HUDStyles.spacing.small};
      box-shadow: ${HUDStyles.shadows.box}, ${HUDStyles.shadows.glow};
      backdrop-filter: blur(10px);
    `;
    return wrapper;
  }

  private createHealthIcon(): HTMLDivElement {
    const icon = document.createElement('div');
    icon.innerHTML = '❤';
    icon.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.huge};
      color: ${HUDStyles.colors.danger};
      text-shadow: ${HUDStyles.shadows.textDanger};
      filter: drop-shadow(0 0 10px ${HUDStyles.colors.danger});
      line-height: 1;
    `;
    return icon;
  }

  private createHealthBar(): HTMLDivElement {
    const bar = document.createElement('div');
    bar.style.cssText = `
      width: 250px;
      height: 32px;
      background: rgba(0, 0, 0, 0.6);
      border: 1px ${HUDStyles.borders.style} rgba(255, 255, 255, 0.2);
      border-radius: ${HUDStyles.borders.radius};
      position: relative;
      overflow: hidden;
      box-shadow: inset 0 2px 10px rgba(0, 0, 0, 0.8);
    `;
    return bar;
  }

  private createHealthBarFill(): HTMLDivElement {
    const fill = document.createElement('div');
    fill.style.cssText = `
      height: 100%;
      width: 100%;
      transition: width ${HUDStyles.transitions.medium}, background ${HUDStyles.transitions.medium};
      position: relative;
      box-shadow: 0 0 20px currentColor;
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
      font-size: ${HUDStyles.fonts.sizes.large};
      font-weight: ${HUDStyles.fonts.weights.black};
      font-family: ${HUDStyles.fonts.family};
      color: ${HUDStyles.colors.text};
      text-shadow: 0 2px 4px rgba(0, 0, 0, 0.9), ${HUDStyles.shadows.text};
      letter-spacing: 1px;
      z-index: 1;
    `;
    return text;
  }

  update(data: HealthData): void {
    const healthPercent = (data.current / data.max) * 100;
    
    this.updateBarWidth(healthPercent);
    this.updateBarColor(healthPercent);
    this.updateText(data.current, data.max);
    this.updatePulse(healthPercent);
  }

  private updateBarWidth(percent: number): void {
    this.healthBarFill.style.width = `${percent}%`;
  }

  private updateBarColor(percent: number): void {
    let gradient: string;
    
    if (percent > 60) {
      gradient = 'linear-gradient(90deg, #00ff41, #00d4ff)';
    } else if (percent > 30) {
      gradient = 'linear-gradient(90deg, #ffaa00, #ff6600)';
    } else {
      gradient = 'linear-gradient(90deg, #ff0844, #ff0000)';
    }
    
    this.healthBarFill.style.background = gradient;
  }

  private updateText(current: number, max: number): void {
    this.healthText.textContent = `${Math.ceil(current)}`;
  }

  private updatePulse(percent: number): void {
    if (percent < 30) {
      this.healthBarFill.style.animation = HUDStyles.animations.pulse;
      this.healthIcon.style.animation = HUDStyles.animations.pulse;
    } else {
      this.healthBarFill.style.animation = 'none';
      this.healthIcon.style.animation = 'none';
    }
  }
}
