# FPS Game

A first-person shooter game built with Three.js featuring multiple levels, diverse weapons, enemy AI, powerups, and immersive audio.

## Features

- **Level System**: Progress through different levels with varied gameplay
- **Weapon System**: Multiple weapons with different ammunition types and secondary fire modes
- **Enemy System**: Various enemy types with AI behaviors
- **Powerup System**: Collectible items that enhance player capabilities
- **Audio System**: Music and sound effects for immersive gameplay
- **Movement System**: Walk, run, crouch, and jump mechanics

## Development

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn

### Installation

```bash
npm install
```

### Running the Game

```bash
npm run dev
```

Open your browser to `http://localhost:3000`

### Building for Production

```bash
npm run build
```

### Testing

```bash
# Run tests once
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with UI
npm run test:ui

# Run tests with coverage
npm run test:coverage
```

## Project Structure

```
├── src/              # Source code
├── tests/            # Test files
│   ├── unit/         # Unit tests
│   └── properties/   # Property-based tests
├── assets/           # Game assets (models, textures, audio)
├── dist/             # Build output
└── index.html        # Entry HTML file
```

## Version

Current version: 0.1.0

See [CHANGELOG.md](CHANGELOG.md) for version history.

## License

ISC
