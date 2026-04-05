
import { TranslationSet, User, Game } from './types';

export const FAMILY_MEMBERS: User[] = [
  { id: 'abba', name: 'אבא', avatar: '👨', color: 'bg-blue-500' },
  { id: 'imma', name: 'אמא', avatar: '👩', color: 'bg-pink-500' },
  { id: 'manor', name: 'מנור', avatar: '👧', color: 'bg-yellow-400' },
  { id: 'danaor', name: 'דנאור', avatar: '👦', color: 'bg-green-500' }
];

export const GAMES: Game[] = [
  { 
    id: 'draw-circle', 
    name: 'עיגול מושלם', 
    icon: '⭕', 
    description: 'נסה לצייר את העיגול הכי מדויק בעולם' 
  },
  {
    id: 'trivia',
    name: 'טריוויה',
    icon: '🧠',
    description: 'בחן את הידע שלך במגוון נושאים! מבראול סטארס ועד מדע וחלל. ענה נכון וצבור נקודות.'
  },
  {
    id: 'eretz-ir',
    name: 'ארץ עיר',
    icon: '🌍',
    description: 'המשחק הקלאסי עכשיו בטלפון! מי יצעק סטופ ראשון?'
  },
  {
    id: 'alias',
    name: 'אליאס (Alias)',
    icon: '🗣️',
    description: 'משחק מילים משפחתי מהיר ומצחיק - נחשו את המילה!'
  },
  {
    id: 'draw-and-guess',
    name: 'צייר וגלה',
    icon: '🎨',
    description: 'ציירו מילים והשאר ינחשו! מי יצייר הכי טוב?'
  },
  {
    id: 'clicker',
    name: 'מלך הקליקים',
    icon: '⚡',
    description: 'כמה פעמים תצליחו ללחוץ ב-10 שניות? משחק זריזות ממכר!'
  },
  {
    id: 'memory',
    name: 'משחק זיכרון',
    icon: '🧩',
    description: 'מצאו את כל הזוגות בכמה שפחות מהלכים! משחק קלאסי לאימון המוח.'
  },
  {
    id: 'tictactoe',
    name: 'איקס עיגול',
    icon: '❌',
    description: 'המשחק הקלאסי! שחקו נגד המחשב או נגד בני המשפחה ברשת.'
  },
  {
    id: 'reaction',
    name: 'משחק תגובה',
    icon: '⚡',
    description: 'מי ילחץ ראשון כשהמסך הופך לירוק? משחק מהירות ממכר!'
  },
  {
    id: 'air-hockey',
    name: 'הוקי אוויר',
    icon: '🏒',
    description: 'הוקי אוויר לשני שחקנים על אותו מסך! מי יבקיע ראשון 7 גולים?'
  },
  {
    id: 'tug-of-war',
    name: 'משיכת חבל',
    icon: '🪢',
    description: 'לחצו כמה שיותר מהר כדי למשוך את החבל לצד שלכם!'
  },
  {
    id: 'checkers',
    name: 'דמקה',
    icon: '🏁',
    description: 'משחק דמקה קלאסי לשני שחקנים. נסו לאכול את כל החיילים של היריב!'
  },
  {
    id: 'ping-pong',
    name: 'פונג קלאסי',
    icon: '🏓',
    description: 'משחק פונג קלאסי. שחקו נגד המחשב, חבר על אותו מסך או ברשת!'
  }
];

export const TRANSLATIONS: Record<string, any> = {
  "en-US": {
    "drawCompleteCircle": "Draw a complete circle!",
    "perfectCircle": "Perfect circle! You're a true artist! ✨",
    "excellent": "Excellent! Almost perfect! 🎯",
    "greatJob": "Great job! Very circular! 👏",
    "goodEffort": "Good effort! Keep practicing! 💪",
    "notBad": "Not bad! Try drawing slower? 🖊️",
    "anotherShot": "Give it another shot! Practice makes perfect! 🔄",
    "abstractArt": "Hmm, that looks more like abstract art! 🎨",
    "clear": "Clear",
    "hideGrid": "Hide Grid",
    "showGrid": "Show Grid",
    "drawPerfectCircle": "Draw a perfect circle",
    "clickAndDrag": "Click and drag to draw your circle",
    "bestScore": "Best score",
    "attempts": "Attempts",
    "tryAgain": "Try Again",
    "whoAreYou": "Who are you?",
    "chooseGame": "Choose a game",
    "backToGames": "Back to Games",
    "logout": "Change User",
    "leaderboard": "Leaderboard",
    "totalAttempts": "Total Plays",
    "newPersonalBest": "New Personal Best! 🌟",
    "newFamilyRecord": "NEW FAMILY RECORD! 👑",
    "gameTitle": "Slime Soccer",
    "singlePlayer": "Single Player",
    "multiplayer": "2 Players",
    "backToMenu": "Menu",
    "winMessage": "Wins!",
    "drawMessage": "Draw!",
    "soccerGoalMessage": "GOAL!"
  },
  "he-IL": {
    "drawCompleteCircle": "ציירו עיגול שלם!",
    "perfectCircle": "עיגול מושלם! אתם אמנים אמיתיים! ✨",
    "excellent": "מצוין! כמעט מושלם! 🎯",
    "greatJob": "עבודה נהדרת! מאוד מעגלי! 👏",
    "goodEffort": "מאמץ יפה! המשיכו להתאמן! 💪",
    "notBad": "לא רע! אולי תנסו לצייר לאט יותר? 🖊️",
    "anotherShot": "נסו שוב! אימון מביא לשלמות! 🔄",
    "abstractArt": "חממ, זה נראה יותר כמו אמנות מופשטת! 🎨",
    "clear": "נקה",
    "hideGrid": "הסתר רשת",
    "showGrid": "הצג רשת",
    "drawPerfectCircle": "ציירו עיגול מושלם",
    "clickAndDrag": "לחצו וגררו כדי לצייר את העיגול",
    "bestScore": "שיא",
    "attempts": "נסיונות",
    "tryAgain": "נסה שוב",
    "whoAreYou": "מי אתם?",
    "chooseGame": "בחרו משחק",
    "backToGames": "חזרה למשחקים",
    "logout": "החלף משתמש",
    "leaderboard": "לוח תוצאות",
    "totalAttempts": "סה\"כ משחקים",
    "newPersonalBest": "שיא אישי חדש! 🌟",
    "newFamilyRecord": "שיא משפחתי חדש! 👑",
    "gameTitle": "סליים סוקר",
    "singlePlayer": "שחקן יחיד",
    "multiplayer": "זוגות",
    "backToMenu": "תפריט",
    "winMessage": "מנצח/ת!",
    "drawMessage": "תיקו!",
    "soccerGoalMessage": "גווווול!"
  }
};
