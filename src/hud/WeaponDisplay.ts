/**
 * WeaponDisplay - Displays current weapon and ammo information
 */

import { HUDElement } from './HUDElement';
import { HUDStyles } from './HUDStyles';

export interface WeaponData {
  name: string;
  ammo: number;
  weaponId?: string;
}

export class WeaponDisplay extends HUDElement {
  private weaponName: HTMLDivElement;
  private ammoText: HTMLDivElement;
  private ammoLabel: HTMLDivElement;
  private ammoIcon: HTMLDivElement;

  constructor() {
    super();
    this.setupContainer();
    this.weaponName = this.createWeaponName();
    this.ammoLabel = this.createAmmoLabel();
    this.ammoText = this.createAmmoText();
    this.ammoIcon = this.createAmmoIcon();
    
    const ammoWrapper = this.createAmmoWrapper();
    ammoWrapper.appendChild(this.ammoIcon);
    ammoWrapper.appendChild(this.ammoText);
    
    this.container.appendChild(this.weaponName);
    this.container.appendChild(this.ammoLabel);
    this.container.appendChild(ammoWrapper);
  }

  private setupContainer(): void {
    this.container.style.cssText = `
      position: absolute;
      bottom: ${HUDStyles.positions.bottomRight.bottom};
      right: ${HUDStyles.positions.bottomRight.right};
      background: ${HUDStyles.colors.backgroundGradient};
      padding: ${HUDStyles.spacing.large} ${HUDStyles.spacing.xlarge};
      border: ${HUDStyles.borders.width} ${HUDStyles.borders.style} ${HUDStyles.colors.accent};
      border-radius: ${HUDStyles.spacing.small};
      box-shadow: ${HUDStyles.shadows.box}, ${HUDStyles.shadows.glow};
      backdrop-filter: blur(10px);
      min-width: 220px;
      text-align: right;
      animation: ${HUDStyles.animations.slideIn};
    `;
  }

  private createWeaponName(): HTMLDivElement {
    const name = document.createElement('div');
    name.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.medium};
      font-weight: ${HUDStyles.fonts.weights.bold};
      font-family: ${HUDStyles.fonts.family};
      color: ${HUDStyles.colors.accent};
      text-shadow: ${HUDStyles.shadows.text};
      letter-spacing: 2px;
      margin-bottom: ${HUDStyles.spacing.tiny};
      text-transform: uppercase;
    `;
    return name;
  }

  private createAmmoLabel(): HTMLDivElement {
    const label = document.createElement('div');
    label.textContent = 'AMMUNITION';
    label.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.tiny};
      font-weight: ${HUDStyles.fonts.weights.medium};
      font-family: ${HUDStyles.fonts.family};
      color: rgba(255, 255, 255, 0.6);
      letter-spacing: 1px;
      margin-bottom: ${HUDStyles.spacing.small};
    `;
    return label;
  }

  private createAmmoWrapper(): HTMLDivElement {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: ${HUDStyles.spacing.medium};
    `;
    return wrapper;
  }

  private createAmmoIcon(): HTMLDivElement {
    const icon = document.createElement('div');
    icon.innerHTML = '⚡';
    icon.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.xlarge};
      line-height: 1;
      filter: drop-shadow(0 0 10px currentColor);
    `;
    return icon;
  }

  private createAmmoText(): HTMLDivElement {
    const ammo = document.createElement('div');
    ammo.style.cssText = `
      font-size: ${HUDStyles.fonts.sizes.huge};
      font-weight: ${HUDStyles.fonts.weights.black};
      font-family: ${HUDStyles.fonts.family};
      line-height: 1;
      letter-spacing: 2px;
      transition: color ${HUDStyles.transitions.fast}, text-shadow ${HUDStyles.transitions.fast};
    `;
    return ammo;
  }

  update(data: WeaponData): void {
    this.updateWeaponName(data.name);
    this.updateAmmo(data.ammo);
    this.updateAmmoIcon(data.weaponId || 'laser-gun');
  }

  private updateAmmoIcon(weaponId: string): void {
    // Use bullet icon for pistol and machine gun, lightning for laser gun
    if (weaponId === 'pistol' || weaponId === 'machinegun') {
      // Bullet icon using Unicode or custom styling
      this.ammoIcon.innerHTML = '●';
      this.ammoIcon.style.fontSize = HUDStyles.fonts.sizes.large;
      this.ammoIcon.style.transform = 'rotate(90deg)';
      this.ammoIcon.style.display = 'inline-block';
    } else {
      // Lightning bolt for laser gun
      this.ammoIcon.innerHTML = '⚡';
      this.ammoIcon.style.fontSize = HUDStyles.fonts.sizes.xlarge;
      this.ammoIcon.style.transform = 'none';
    }
  }

  private updateWeaponName(name: string): void {
    this.weaponName.textContent = name.toUpperCase();
  }

  private updateAmmo(ammo: number): void {
    this.ammoText.textContent = `${ammo}`;
    
    const color = this.getAmmoColor(ammo);
    const shadow = this.getAmmoShadow(ammo);
    
    this.ammoText.style.color = color;
    this.ammoText.style.textShadow = shadow;
    this.ammoIcon.style.color = color;
    
    // Pulse animation when low
    if (ammo <= 20) {
      this.ammoText.style.animation = HUDStyles.animations.pulse;
      this.ammoIcon.style.animation = HUDStyles.animations.pulse;
    } else {
      this.ammoText.style.animation = 'none';
      this.ammoIcon.style.animation = 'none';
    }
  }

  private getAmmoColor(ammo: number): string {
    if (ammo > 50) {
      return HUDStyles.colors.success;
    } else if (ammo > 20) {
      return HUDStyles.colors.warning;
    } else {
      return HUDStyles.colors.danger;
    }
  }

  private getAmmoShadow(ammo: number): string {
    if (ammo > 50) {
      return HUDStyles.shadows.text;
    } else if (ammo > 20) {
      return '0 0 10px rgba(255, 170, 0, 0.8), 0 0 20px rgba(255, 170, 0, 0.4)';
    } else {
      return HUDStyles.shadows.textDanger;
    }
  }
}
