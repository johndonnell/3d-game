/**
 * Core type definitions and enums for the FPS game
 */

export enum EntityType {
  PLAYER = 'PLAYER',
  ENEMY = 'ENEMY',
  POWERUP = 'POWERUP',
  PROJECTILE = 'PROJECTILE',
  PROP = 'PROP',
}

export enum GameState {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAME_OVER = 'GAME_OVER',
  LEVEL_TRANSITION = 'LEVEL_TRANSITION',
}

export enum AmmoType {
  PISTOL = 'PISTOL',
  RIFLE = 'RIFLE',
  SHOTGUN = 'SHOTGUN',
  ROCKET = 'ROCKET',
  ENERGY = 'ENERGY',
}

export enum EnemyType {
  GRUNT = 'GRUNT',
  SOLDIER = 'SOLDIER',
  HEAVY = 'HEAVY',
  SNIPER = 'SNIPER',
  BOSS = 'BOSS',
}

export enum AIState {
  IDLE = 'IDLE',
  PATROL = 'PATROL',
  CHASE = 'CHASE',
  ATTACK = 'ATTACK',
  RETREAT = 'RETREAT',
}

export enum PowerupType {
  HEALTH = 'HEALTH',
  ARMOR = 'ARMOR',
  AMMO = 'AMMO',
  DAMAGE_BOOST = 'DAMAGE_BOOST',
  SPEED_BOOST = 'SPEED_BOOST',
  INVINCIBILITY = 'INVINCIBILITY',
}

export enum Action {
  MOVE_FORWARD = 'MOVE_FORWARD',
  MOVE_BACKWARD = 'MOVE_BACKWARD',
  MOVE_LEFT = 'MOVE_LEFT',
  MOVE_RIGHT = 'MOVE_RIGHT',
  JUMP = 'JUMP',
  CROUCH = 'CROUCH',
  RUN = 'RUN',
  FIRE_PRIMARY = 'FIRE_PRIMARY',
  FIRE_SECONDARY = 'FIRE_SECONDARY',
  RELOAD = 'RELOAD',
  SWITCH_WEAPON_1 = 'SWITCH_WEAPON_1',
  SWITCH_WEAPON_2 = 'SWITCH_WEAPON_2',
  SWITCH_WEAPON_3 = 'SWITCH_WEAPON_3',
  SWITCH_WEAPON_4 = 'SWITCH_WEAPON_4',
  PAUSE = 'PAUSE',
}

export enum RenderQuality {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  ULTRA = 'ULTRA',
}

export type FireModeType = 'single' | 'burst' | 'automatic' | 'charged';
export type LevelObjectiveType = 'eliminate_all' | 'reach_exit' | 'collect_items' | 'survive_time';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type Difficulty = 'easy' | 'normal' | 'hard';
