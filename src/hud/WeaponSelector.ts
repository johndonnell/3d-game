/**
 * WeaponSelector - Displays available weapons and allows selection
 */

import { HUDElement } from './HUDElement';
import { HUDStyles } from './HUDStyles';
import { Weapon } from '../weapons/Weapon';

export interface WeaponSelectorData {
  weapons: Weapon[];
  activeIndex: number;
}

export class WeaponSelector extends HUDElement {
  private weaponSlots: HTMLDivElement[];

  constructor() {
    super();
    this.weaponSlots = [];
    this.setupContainer();
  }

  private setupContainer(): void {
    this.container.style.cssText = `
      position: absolute;
      bottom: ${HUDStyles.positions.bottomRight.bottom};
      right: 280px;
      display: flex;
      gap: ${HUDStyles.spacing.small};
      animation: ${HUDStyles.animations.slideIn};
    `;
  }

  private createWeaponSlot(weapon: Weapon | null, slotNumber: number, isActive: boolean): HTMLDivElement {
    const slot = document.createElement('div');
    
    const isEmpty = weapon === null;
    const borderColor = isActive ? HUDStyles.colors.accent : 'rgba(255, 255, 255, 0.3)';
    const bgColor = isActive 
      ? 'rgba(0, 212, 255, 0.2)' 
      : isEmpty 
        ? 'rgba(0, 0, 0, 0.6)' 
        : 'rgba(0, 0, 0, 0.8)';
    
    slot.style.cssText = `
      width: 70px;
      height: 70px;
      background: ${bgColor};
      border: 2px ${HUDStyles.borders.style} ${borderColor};
      border-radius: ${HUDStyles.borders.radius};
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      position: relative;
      transition: all ${HUDStyles.transitions.fast};
      box-shadow: ${isActive ? HUDStyles.shadows.glow : HUDStyles.shadows.box};
      backdrop-filter: blur(10px);
    `;

    // Slot number
    const number = document.createElement('div');
    number.textContent = slotNumber.toString();
    number.style.cssText = `
      position: absolute;
      top: ${HUDStyles.spacing.tiny};
      left: ${HUDStyles.spacing.tiny};
      font-size: ${HUDStyles.fonts.sizes.small};
      font-weight: ${HUDStyles.fonts.weights.bold};
      font-family: ${HUDStyles.fonts.family};
      color: ${isActive ? HUDStyles.colors.accent : 'rgba(255, 255, 255, 0.5)'};
      text-shadow: ${isActive ? HUDStyles.shadows.text : 'none'};
    `;
    slot.appendChild(number);

    if (weapon) {
      // Weapon icon/name
      const icon = document.createElement('div');
      icon.textContent = this.getWeaponIcon(weapon.name);
      icon.style.cssText = `
        font-size: ${HUDStyles.fonts.sizes.large};
        margin-bottom: ${HUDStyles.spacing.tiny};
        filter: ${isActive ? 'drop-shadow(0 0 5px currentColor)' : 'none'};
      `;
      slot.appendChild(icon);

      // Weapon name
      const name = document.createElement('div');
      name.textContent = weapon.name.substring(0, 8);
      name.style.cssText = `
        font-size: ${HUDStyles.fonts.sizes.tiny};
        font-weight: ${HUDStyles.fonts.weights.medium};
        font-family: ${HUDStyles.fonts.family};
        color: ${isActive ? HUDStyles.colors.text : 'rgba(255, 255, 255, 0.6)'};
        text-transform: uppercase;
        letter-spacing: 0.5px;
      `;
      slot.appendChild(name);
    } else {
      // Empty slot indicator
      const emptyText = document.createElement('div');
      emptyText.textContent = '—';
      emptyText.style.cssText = `
        font-size: ${HUDStyles.fonts.sizes.xlarge};
        color: rgba(255, 255, 255, 0.2);
      `;
      slot.appendChild(emptyText);
    }

    return slot;
  }

  private getWeaponIcon(weaponName: string): string {
    const name = weaponName.toLowerCase();
    if (name.includes('laser') || name.includes('gun')) return '🔫';
    if (name.includes('rifle')) return '🔫';
    if (name.includes('shotgun')) return '💥';
    if (name.includes('rocket')) return '🚀';
    return '⚡';
  }

  update(data: WeaponSelectorData): void {
    // Clear existing slots
    this.container.innerHTML = '';
    this.weaponSlots = [];

    // Create slots for up to 3 weapons
    for (let i = 0; i < 3; i++) {
      const weapon = data.weapons[i] || null;
      const isActive = i === data.activeIndex;
      const slot = this.createWeaponSlot(weapon, i + 1, isActive);
      this.weaponSlots.push(slot);
      this.container.appendChild(slot);
    }
  }
}
