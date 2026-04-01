
export interface Point {
  x: number;
  y: number;
}

export interface EvaluationResult {
  score: number;
  message: string;
  isClosed: boolean;
}

export interface User {
  id: string;
  name: string;
  avatar: string;
  color: string;
  image?: string;
}

export interface UserScore {
  bestScore: number;
  totalAttempts: number;
}

export interface Game {
  id: string;
  name: string;
  icon: string;
  description: string;
}

export interface TranslationSet {
  drawCompleteCircle: string;
  perfectCircle: string;
  excellent: string;
  greatJob: string;
  goodEffort: string;
  notBad: string;
  anotherShot: string;
  abstractArt: string;
  clear: string;
  hideGrid: string;
  showGrid: string;
  drawPerfectCircle: string;
  clickAndDrag: string;
  bestScore: string;
  attempts: string;
  tryAgain: string;
  whoAreYou: string;
  chooseGame: string;
  backToGames: string;
  logout: string;
  leaderboard: string;
  totalAttempts: string;
  // Slime Soccer
  gameTitle: string;
  singlePlayer: string;
  multiplayer: string;
  backToMenu: string;
  winMessage: string;
  drawMessage: string;
  soccerGoalMessage: string;
}

export type Locale = 'en-US' | 'es-ES' | 'he-IL';
