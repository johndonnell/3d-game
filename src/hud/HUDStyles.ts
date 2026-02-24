/**
 * HUDStyles - Centralized styling constants for HUD elements
 */

export const HUDStyles = {
  colors: {
    primary: '#00ff41',
    secondary: '#00d4ff',
    danger: '#ff0844',
    warning: '#ffaa00',
    success: '#00ff41',
    text: '#ffffff',
    textShadow: '#000000',
    background: 'rgba(0, 0, 0, 0.85)',
    backgroundGradient: 'linear-gradient(135deg, rgba(0, 20, 40, 0.95), rgba(0, 0, 0, 0.95))',
    accent: '#00d4ff',
    glow: 'rgba(0, 212, 255, 0.5)',
  },

  fonts: {
    family: "'Orbitron', 'Rajdhani', 'Exo 2', 'Roboto', sans-serif",
    sizes: {
      tiny: '10px',
      small: '12px',
      medium: '16px',
      large: '24px',
      xlarge: '32px',
      huge: '48px',
    },
    weights: {
      normal: '400',
      medium: '500',
      bold: '700',
      black: '900',
    },
  },

  spacing: {
    tiny: '4px',
    small: '8px',
    medium: '12px',
    large: '16px',
    xlarge: '24px',
  },

  borders: {
    width: '2px',
    radius: '4px',
    style: 'solid',
  },

  shadows: {
    text: '0 0 10px rgba(0, 212, 255, 0.8), 0 0 20px rgba(0, 212, 255, 0.4)',
    textDanger: '0 0 10px rgba(255, 8, 68, 0.8), 0 0 20px rgba(255, 8, 68, 0.4)',
    box: '0 4px 20px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
    glow: '0 0 20px rgba(0, 212, 255, 0.6), 0 0 40px rgba(0, 212, 255, 0.3)',
  },

  positions: {
    bottomLeft: {
      bottom: '30px',
      left: '30px',
    },
    bottomRight: {
      bottom: '30px',
      right: '30px',
    },
  },

  transitions: {
    fast: '0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    medium: '0.3s cubic-bezier(0.4, 0, 0.2, 1)',
  },

  animations: {
    pulse: 'hudPulse 2s ease-in-out infinite',
    slideIn: 'hudSlideIn 0.5s cubic-bezier(0.4, 0, 0.2, 1)',
  },
};
