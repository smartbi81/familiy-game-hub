import { brawlStars } from './trivia-data/brawl-stars';
import { minecraft } from './trivia-data/minecraft';
import { roblox } from './trivia-data/roblox';
import { superheroes } from './trivia-data/superheroes';
import { animation } from './trivia-data/animation';
import { generalKnowledge } from './trivia-data/general-knowledge';
import { math } from './trivia-data/math';
import { scienceSpace } from './trivia-data/science-space';
import { geography } from './trivia-data/geography';
import { natureAnimals } from './trivia-data/nature-animals';
import { zelda } from './trivia-data/zelda';
import { mario } from './trivia-data/mario';
import { kupaRashit } from './trivia-data/kupa-rashit';

export type Difficulty = 'easy' | 'hard';

export interface TriviaQuestion {
  id: string;
  question: string;
  correctAnswer: string;
  incorrectAnswers: string[];
}

export interface CategoryData {
  id: string;
  name: string;
  icon: string;
  easyQuestions: TriviaQuestion[];
  hardQuestions: TriviaQuestion[];
}

// Compact format to save space: [category_id, name, icon, easy_questions, hard_questions]
// Question format: [question, correct, wrong1, wrong2, wrong3]
const rawData: any[] = [
  brawlStars,
  minecraft,
  roblox,
  superheroes,
  animation,
  generalKnowledge,
  math,
  scienceSpace,
  geography,
  natureAnimals,
  zelda,
  mario,
  kupaRashit
];

export const triviaCategories: CategoryData[] = [
  ...rawData.map(cat => ({
    id: cat[0],
    name: cat[1],
    icon: cat[2],
    easyQuestions: cat[3].map((q: any, i: number) => ({
      id: `${cat[0]}-e${i}`,
      question: q[0],
      correctAnswer: q[1],
      incorrectAnswers: [q[2], q[3], q[4]]
    })),
    hardQuestions: cat[4].map((q: any, i: number) => ({
      id: `${cat[0]}-h${i}`,
      question: q[0],
      correctAnswer: q[1],
      incorrectAnswers: [q[2], q[3], q[4]]
    }))
  })),
  {
    id: 'custom-topic',
    name: 'בחירת נושא',
    icon: '✨',
    easyQuestions: [],
    hardQuestions: []
  }
];
