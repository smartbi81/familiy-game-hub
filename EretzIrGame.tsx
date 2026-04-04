import React, { useState, useEffect, useRef } from 'react';
import { User } from './types';
import { db, ref, set, onValue, update, remove, get } from './firebase';
import { GoogleGenAI } from '@google/genai';
import { FAMILY_MEMBERS } from './constants';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface EretzIrGameProps {
  t: (key: string) => string;
  onBack: () => void;
  currentUser: User;
}

const CATEGORIES = [
  { id: 'country', name: 'ארץ' },
  { id: 'city', name: 'עיר' },
  { id: 'animal', name: 'חי' },
  { id: 'plant', name: 'צומח' },
  { id: 'object', name: 'דומם' },
  { id: 'food', name: 'מאכל' },
  { id: 'profession', name: 'מקצוע' },
  { id: 'boyName', name: 'שם של ילד' },
  { id: 'girlName', name: 'שם של ילדה' },
  { id: 'famous', name: 'אישיות מפורסמת' }
];

const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ', 'ק', 'ר', 'ש', 'ת'];

const ERETZ_IR_DICTIONARY: Record<string, Record<string, string>> = {
  country: { 'א': 'איטליה', 'ב': 'ברזיל', 'ג': 'גרמניה', 'ד': 'דנמרק', 'ה': 'הודו', 'ו': 'ונצואלה', 'ז': 'זמביה', 'ח': 'חוף השנהב', 'ט': 'טורקיה', 'י': 'יפן', 'כ': 'כווית', 'ל': 'לבנון', 'מ': 'מקסיקו', 'נ': 'נורווגיה', 'ס': 'ספרד', 'ע': 'עיראק', 'פ': 'פולין', 'צ': 'צ\'ילה', 'ק': 'קנדה', 'ר': 'רוסיה', 'ש': 'שוודיה', 'ת': 'תאילנד' },
  city: { 'א': 'אילת', 'ב': 'בת ים', 'ג': 'גבעתיים', 'ד': 'דימונה', 'ה': 'הרצליה', 'ו': 'וושינגטון', 'ז': 'זכרון יעקב', 'ח': 'חיפה', 'ט': 'טבריה', 'י': 'ירושלים', 'כ': 'כרמיאל', 'ל': 'לונדון', 'מ': 'מדריד', 'נ': 'נתניה', 'ס': 'סביון', 'ע': 'עכו', 'פ': 'פריז', 'צ': 'צפת', 'ק': 'קצרין', 'ר': 'רמת גן', 'ש': 'שדרות', 'ת': 'תל אביב' },
  animal: { 'א': 'אריה', 'ב': 'ברווז', 'ג': 'גמל', 'ד': 'דוב', 'ה': 'היפופוטם', 'ו': 'וומבט', 'ז': 'זברה', 'ח': 'חתול', 'ט': 'טווסי', 'י': 'ינשוף', 'כ': 'כלב', 'ל': 'למור', 'מ': 'מרבה רגליים', 'נ': 'נמר', 'ס': 'סוס', 'ע': 'עכבר', 'פ': 'פיל', 'צ': 'צב', 'ק': 'קוף', 'ר': 'ראם', 'ש': 'שועל', 'ת': 'תנין' },
  plant: { 'א': 'אבטיח', 'ב': 'בננה', 'ג': 'גזר', 'ד': 'דלעת', 'ה': 'הדס', 'ו': 'ורד', 'ז': 'זית', 'ח': 'חסה', 'ט': 'טולסי', 'י': 'יסמין', 'כ': 'כרכום', 'ל': 'לימון', 'מ': 'מלפפון', 'נ': 'נענע', 'ס': 'סביון', 'ע': 'עגבניה', 'פ': 'פטרוזיליה', 'צ': 'צנון', 'ק': 'קיווי', 'ר': 'רימון', 'ש': 'שום', 'ת': 'תפוח' },
  object: { 'א': 'ארון', 'ב': 'בקבוק', 'ג': 'גלגל', 'ד': 'דלת', 'ה': 'הגה', 'ו': 'וילון', 'ז': 'זכוכית', 'ח': 'חלון', 'ט': 'טלפון', 'י': 'יהלום', 'כ': 'כיסא', 'ל': 'מנורה', 'מ': 'מחשב', 'נ': 'נעל', 'ס': 'ספר', 'ע': 'עיפרון', 'פ': 'פח', 'צ': 'צלחת', 'ק': 'קומקום', 'ר': 'רדיו', 'ש': 'שולחן', 'ת': 'תמונה' },
  food: { 'א': 'אורז', 'ב': 'בורקס', 'ג': 'גלידה', 'ד': 'דג', 'ה': 'המבורגר', 'ו': 'וופל', 'ז': 'זיתים', 'ח': 'חומוס', 'ט': 'טחינה', 'י': 'יוגורט', 'כ': 'כרוב', 'ל': 'לחם', 'מ': 'מרק', 'נ': 'נקניקיה', 'ס': 'סלט', 'ע': 'עוגה', 'פ': 'פסטה', 'צ': 'צ\'יפס', 'ק': 'קוסקוס', 'ר': 'רביולי', 'ש': 'שניצל', 'ת': 'תירס' },
  profession: { 'א': 'אופה', 'ב': 'בנאי', 'ג': 'גנן', 'ד': 'דייג', 'ה': 'הנדסאי', 'ו': 'וטרינר', 'ז': 'זמר', 'ח': 'חייט', 'ט': 'טייס', 'י': 'ימאי', 'כ': 'כבאי', 'ל': 'ליצן', 'מ': 'מורה', 'נ': 'נגר', 'ס': 'סופר', 'ע': 'עורך דין', 'פ': 'פסל', 'צ': 'צייר', 'ק': 'קבלן', 'ר': 'רופא', 'ש': 'שוטר', 'ת': 'תופרת' },
  boyName: { 'א': 'אורי', 'ב': 'בני', 'ג': 'גל', 'ד': 'דניאל', 'ה': 'הראל', 'ו': 'ולדימיר', 'ז': 'זיו', 'ח': 'חיים', 'ט': 'טל', 'י': 'יוסי', 'כ': 'כרמל', 'ל': 'ליאור', 'מ': 'משה', 'נ': 'נדב', 'ס': 'סער', 'ע': 'עידן', 'פ': 'פלג', 'צ': 'צחי', 'ק': 'קובי', 'ר': 'רועי', 'ש': 'שי', 'ת': 'תומר' },
  girlName: { 'א': 'אביגיל', 'ב': 'בתיה', 'ג': 'גלית', 'ד': 'דנה', 'ה': 'הילה', 'ו': 'ורד', 'ז': 'זהבה', 'ח': 'חן', 'ט': 'טליה', 'י': 'יעל', 'כ': 'כלנית', 'ל': 'לירון', 'מ': 'מיכל', 'נ': 'נועה', 'ס': 'סיון', 'ע': 'עדי', 'פ': 'פנינה', 'צ': 'צופיה', 'ק': 'קרן', 'ר': 'רותם', 'ש': 'שירה', 'ת': 'תמר' },
  famous: { 'א': 'אלברט איינשטיין', 'ב': 'בנימין נתניהו', 'ג': 'גל גדות', 'ד': 'דוד בן גוריון', 'ה': 'הארי פוטר', 'ו': 'וולט דיסני', 'ז': 'זהר ארגוב', 'ח': 'חיים נחמן ביאליק', 'ט': 'טל ברודי', 'י': 'יצחק רבין', 'כ': 'כריסטיאנו רונאלדו', 'ל': 'לאונרדו דיקפריו', 'מ': 'מייקל ג\'ורדן', 'נ': 'נועה קירל', 'ס': 'סטטיק', 'ע': 'עומר אדם', 'פ': 'פאבלו פיקאסו', 'צ': 'צ\'ארלי צ\'פלין', 'ק': 'קובי בראיינט', 'ר': 'רונאלדו', 'ש': 'שלמה ארצי', 'ת': 'תומאס אדיסון' }
};

interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
  score: number;
  isReady: boolean;
  hasFinished: boolean;
}

interface RoomState {
  id: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'validating' | 'results' | 'finished';
  players: Record<string, Player>;
  currentRound: number;
  currentLetter: string;
  usedLetters: string[];
  answers: Record<string, Record<string, string>>; // uid -> categoryId -> word
  roundResults: Record<string, Record<string, { word: string, score: number, isValid: boolean }>>; // uid -> categoryId -> result
  stopTime?: number;
  stopperId?: string;
}

export default function EretzIrGame({ t, onBack, currentUser }: EretzIrGameProps) {
  const [gameVersion, setGameVersion] = useState<'select' | 'classic' | 'lite'>('select');
  const [mode, setMode] = useState<'lobby' | 'room'>('lobby');
  const [activeRooms, setActiveRooms] = useState<RoomState[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [myAnswers, setMyAnswers] = useState<Record<string, string>>({});
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  // Handle join from lobby
  useEffect(() => {
    const joinRoomId = window.history.state?.joinRoomId;
    if (joinRoomId && mode !== 'room') {
      joinRoom(joinRoomId);
      window.history.replaceState({ game: 'eretz-ir' }, '', '#eretz-ir');
    }
  }, [mode]);

  // Fetch active rooms
  useEffect(() => {
    if (mode === 'lobby') {
      const roomsRef = ref(db, 'eretzIr/rooms');
      const unsubscribe = onValue(roomsRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setActiveRooms(Object.values(data));
        } else {
          setActiveRooms([]);
        }
      });
      return () => unsubscribe();
    }
  }, [mode]);

  // Listen to current room
  useEffect(() => {
    if (roomId) {
      const roomRef = ref(db, `eretzIr/rooms/${roomId}`);
      const unsubscribe = onValue(roomRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setRoomState(data);
          if (data.status === 'playing' && !data.stopTime) {
            // Reset answers if new round
            if (Object.keys(myAnswers).length > 0 && !data.answers?.[currentUser.id]) {
               setMyAnswers({});
            }
          }
        } else {
          // Room deleted
          setRoomId(null);
          setMode('lobby');
          setRoomState(null);
        }
      });
      return () => unsubscribe();
    }
  }, [roomId]);

  // Handle Stop Timer
  useEffect(() => {
    if (roomState?.status === 'playing' && roomState.stopTime) {
      const interval = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((roomState.stopTime! - Date.now()) / 1000));
        setTimeLeft(remaining);
        if (remaining === 0) {
          clearInterval(interval);
          if (roomState.hostId === currentUser.id) {
            validateAnswers(roomState);
          }
        }
      }, 1000);
      return () => clearInterval(interval);
    } else {
      setTimeLeft(null);
    }
  }, [roomState?.status, roomState?.stopTime]);

  // Auto-submit answers when status changes to validating or when time is up
  useEffect(() => {
    if (roomState?.status === 'playing' && roomState.stopTime && timeLeft === 0) {
      submitAnswers();
    }
  }, [timeLeft]);

  const createRoom = async () => {
    // Delete any existing rooms hosted by this user
    const existingRooms = activeRooms.filter(r => r.hostId === currentUser.id);
    for (const room of existingRooms) {
      await remove(ref(db, `eretzIr/rooms/${room.id}`));
    }

    const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    const newRoom: RoomState = {
      id: newRoomId,
      hostId: currentUser.id,
      status: 'lobby',
      players: {
        [currentUser.id]: {
          id: currentUser.id,
          name: currentUser.name,
          avatar: currentUser.avatar,
          color: currentUser.color,
          score: 0,
          isReady: true,
          hasFinished: false
        }
      },
      currentRound: 0,
      currentLetter: '',
      usedLetters: [],
      answers: {},
      roundResults: {}
    };

    try {
      await set(ref(db, `eretzIr/rooms/${newRoomId}`), newRoom);
      setRoomId(newRoomId);
      setMode('room');
    } catch (err: any) {
      setFirebaseError(err.message);
    }
  };

  const joinRoom = async (id: string) => {
    try {
      const roomRef = ref(db, `eretzIr/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'lobby') return;

      // Remove user from any other rooms they might be in
      activeRooms.forEach(async (r) => {
        if (r.id !== id && r.players?.[currentUser.id]) {
          await remove(ref(db, `eretzIr/rooms/${r.id}/players/${currentUser.id}`));
        }
      });

      await update(ref(db, `eretzIr/rooms/${id}/players/${currentUser.id}`), {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        color: currentUser.color,
        score: 0,
        isReady: true,
        hasFinished: false
      });
      setRoomId(id);
      setMode('room');
    } catch (err: any) {
      setFirebaseError(err.message);
    }
  };

  const leaveRoom = async () => {
    if (roomId) {
      if (roomState?.hostId === currentUser.id) {
        await remove(ref(db, `eretzIr/rooms/${roomId}`));
      } else {
        await remove(ref(db, `eretzIr/rooms/${roomId}/players/${currentUser.id}`));
      }
    }
    setRoomId(null);
    setMode('lobby');
    setRoomState(null);
  };

  const toggleReady = async () => {
    if (!roomId || !roomState) return;
    const myPlayer = roomState.players[currentUser.id];
    await update(ref(db, `eretzIr/rooms/${roomId}/players/${currentUser.id}`), {
      isReady: !myPlayer?.isReady
    });
  };

  const startRound = async () => {
    if (!roomId || !roomState || roomState.hostId !== currentUser.id) return;
    
    const usedLetters = roomState.usedLetters || [];
    const availableLetters = LETTERS.filter(l => !usedLetters.includes(l));
    if (availableLetters.length === 0) {
      // Game over
      await update(ref(db, `eretzIr/rooms/${roomId}`), { status: 'finished' });
      return;
    }
    
    const randomLetter = availableLetters[Math.floor(Math.random() * availableLetters.length)];
    
    // Reset players finished state
    const updates: Record<string, any> = {};
    Object.keys(roomState.players).forEach(uid => {
      updates[`players/${uid}/hasFinished`] = false;
    });
    
    updates['status'] = 'playing';
    updates['currentLetter'] = randomLetter;
    updates['usedLetters'] = [...(roomState.usedLetters || []), randomLetter];
    updates['currentRound'] = (roomState.currentRound || 0) + 1;
    updates['answers'] = null;
    updates['roundResults'] = null;
    updates['stopTime'] = null;
    updates['stopperId'] = null;

    await update(ref(db, `eretzIr/rooms/${roomId}`), updates);
  };

  const handleAnswerChange = (categoryId: string, value: string) => {
    setMyAnswers(prev => ({ ...prev, [categoryId]: value }));
  };

  const submitAnswers = async () => {
    if (!roomId) return;
    await update(ref(db, `eretzIr/rooms/${roomId}/answers/${currentUser.id}`), myAnswers);
    await update(ref(db, `eretzIr/rooms/${roomId}/players/${currentUser.id}`), { hasFinished: true });
  };

  const callStop = async () => {
    if (!roomId || !roomState || roomState.stopTime) return;
    
    await submitAnswers();
    
    // Give others 5 seconds to finish
    await update(ref(db, `eretzIr/rooms/${roomId}`), {
      stopTime: Date.now() + 5000,
      stopperId: currentUser.id
    });
  };

  const validateAnswers = async (currentState: RoomState) => {
    if (currentState.hostId !== currentUser.id) return;
    
    await update(ref(db, `eretzIr/rooms/${roomId}`), { status: 'validating' });
    
    try {
      const answersToValidate = currentState.answers || {};
      const letter = currentState.currentLetter;
      
      const prompt = `
      You are the judge for the Hebrew game "Eretz Ir" (ארץ עיר).
      The chosen letter for this round is: "${letter}".
      
      Here are the players' answers in JSON format (keys are user IDs, values are objects of categoryId -> word):
      ${JSON.stringify(answersToValidate)}
      
      Rules for validation:
      1. The word MUST start with the letter "${letter}". If it doesn't, it's invalid (score 0).
      2. The word MUST be a valid Hebrew word that fits the category.
      3. Categories:
         - country (ארץ): A valid country name.
         - city (עיר): A valid city name (anywhere in the world, in Hebrew).
         - animal (חי): A valid animal name.
         - plant (צומח): A valid plant, fruit, vegetable, or flower.
         - object (דומם): A valid inanimate object.
         - food (מאכל): A valid food or dish.
         - profession (מקצוע): A valid profession/job.
         - boyName (שם של ילד): A valid male first name.
         - girlName (שם של ילדה): A valid female first name.
         - famous (אישיות מפורסמת): A valid famous person (first or last name starting with the letter is fine).
         
      Scoring rules:
      - If the word is invalid, empty, or doesn't start with the letter: score = 0.
      - If the word is valid AND no other player wrote the EXACT same word: score = 10.
      - If the word is valid BUT another player wrote the EXACT same word: score = 5.
      
      Return ONLY a JSON object with the results. The structure must be exactly:
      {
        "uid1": {
          "country": { "word": "...", "score": 10, "isValid": true },
          "city": { "word": "...", "score": 0, "isValid": false }
        }
      }
      Do not include markdown tags like \`\`\`json. Just the raw JSON.
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const resultsText = response.text.trim();
      const roundResults = JSON.parse(resultsText);

      // Calculate total scores to update players
      const playerUpdates: Record<string, any> = {};
      Object.keys(roundResults).forEach(uid => {
        let roundScore = 0;
        Object.values(roundResults[uid] as Record<string, {score: number}>).forEach(cat => {
          roundScore += cat.score;
        });
        const currentScore = currentState.players[uid]?.score || 0;
        playerUpdates[`players/${uid}/score`] = currentScore + roundScore;
      });

      playerUpdates['roundResults'] = roundResults;
      playerUpdates['status'] = 'results';

      await update(ref(db, `eretzIr/rooms/${roomId}`), playerUpdates);

    } catch (error) {
      console.error("Validation failed", error);
      // Fallback if AI fails
      await update(ref(db, `eretzIr/rooms/${roomId}`), { status: 'results', roundResults: {} });
    }
  };

  const deleteAllRooms = async () => {
    if (currentUser.name === 'אבא') {
      await remove(ref(db, 'eretzIr/rooms'));
    }
  };

  // --- LITE MODE STATES ---
  const [liteStep, setLiteStep] = useState<'setup' | 'playing' | 'results'>('setup');
  const [selectedPlayers, setSelectedPlayers] = useState<User[]>(FAMILY_MEMBERS);
  const [liteScores, setLiteScores] = useState<Record<string, number>>({});
  const [liteTurn, setLiteTurn] = useState(0);
  const [liteTimer, setLiteTimer] = useState(15);
  const [liteCategory, setLiteCategory] = useState<typeof CATEGORIES[0] | null>(null);
  const [liteLetter, setLiteLetter] = useState<string>('');
  const [isTimerActive, setIsTimerActive] = useState(false);
  const [liteShowAnswer, setLiteShowAnswer] = useState(false);
  const [liteLastResult, setLiteLastResult] = useState<'success' | 'fail' | 'timeout' | null>(null);

  // Lite timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (gameVersion === 'lite' && liteStep === 'playing' && isTimerActive && !liteShowAnswer && liteTimer > 0) {
      interval = setInterval(() => {
        setLiteTimer(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [gameVersion, liteStep, isTimerActive, liteShowAnswer, liteTimer]);

  useEffect(() => {
    if (liteTimer === 0 && isTimerActive && !liteShowAnswer) {
      handleLiteAnswer(false, true);
    }
  }, [liteTimer, isTimerActive, liteShowAnswer]);

  const startLiteGame = () => {
    const initialScores: Record<string, number> = {};
    selectedPlayers.forEach(p => initialScores[p.id] = 0);
    setLiteScores(initialScores);
    setLiteTurn(0);
    setLiteShowAnswer(false);
    generateLiteQuestion();
    setLiteStep('playing');
  };

  const generateLiteQuestion = () => {
    const randomCat = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
    const randomLet = LETTERS[Math.floor(Math.random() * LETTERS.length)];
    setLiteCategory(randomCat);
    setLiteLetter(randomLet);
    setLiteTimer(15);
    setIsTimerActive(true);
  };

  const handleLiteAnswer = (correct: boolean, isTimeout: boolean = false) => {
    if (!isTimerActive) return; // Prevent double clicks
    setIsTimerActive(false);
    if (correct) {
      const currentPlayer = selectedPlayers[liteTurn];
      setLiteScores(prev => ({
        ...prev,
        [currentPlayer.id]: (prev[currentPlayer.id] || 0) + 1
      }));
    }
    
    setLiteLastResult(isTimeout ? 'timeout' : (correct ? 'success' : 'fail'));
    setLiteShowAnswer(true);

    setTimeout(() => {
      setLiteShowAnswer(false);
      setLiteTurn(prev => (prev + 1) % selectedPlayers.length);
      generateLiteQuestion();
    }, 3000);
  };

  const endLiteGame = () => {
    setLiteStep('results');
    setIsTimerActive(false);
  };

  // --- RENDER SELECT VERSION ---
  if (gameVersion === 'select') {
    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
        <button onClick={onBack} className="absolute top-4 right-4 md:top-6 md:right-6 text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
          <i className="fa-solid fa-arrow-right"></i> חזור למשחקים
        </button>
        <div className="text-6xl md:text-8xl mb-4 md:mb-6">🌍</div>
        <h2 className="text-3xl md:text-5xl font-black text-slate-900 mb-6 md:mb-12">ארץ עיר</h2>
        <div className="flex flex-col sm:flex-row gap-4 md:gap-6 w-full max-w-xs sm:max-w-none items-center justify-center">
          <button onClick={() => setGameVersion('lite')} className="bg-white p-6 md:p-10 rounded-3xl md:rounded-[2.5rem] shadow-lg border border-slate-100 hover:shadow-xl hover:-translate-y-2 transition-all w-full sm:w-72">
            <div className="text-5xl md:text-6xl mb-2 md:mb-4">⚡</div>
            <h3 className="text-xl md:text-2xl font-black text-slate-800">גרסה קלילה (בע"פ)</h3>
            <p className="text-sm md:text-base text-slate-500 mt-1 md:mt-2">משחק מהיר בסלון, בלי להקליד</p>
          </button>
          <button onClick={() => setGameVersion('classic')} className="bg-amber-500 text-white p-6 md:p-10 rounded-3xl md:rounded-[2.5rem] shadow-lg shadow-amber-200 hover:shadow-xl hover:bg-amber-600 hover:-translate-y-2 transition-all w-full sm:w-72">
            <div className="text-5xl md:text-6xl mb-2 md:mb-4">📱</div>
            <h3 className="text-xl md:text-2xl font-black">גרסה קלאסית</h3>
            <p className="text-sm md:text-base text-amber-100 mt-1 md:mt-2">משחק רשת מלא עם בדיקת AI</p>
          </button>
        </div>
      </div>
    );
  }

  // --- RENDER LITE MODE ---
  if (gameVersion === 'lite') {
    if (liteStep === 'setup') {
      return (
        <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center" dir="rtl">
          <button onClick={() => setGameVersion('select')} className="absolute top-6 right-6 text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-arrow-right"></i> חזור
          </button>
          
          <h2 className="text-4xl font-black text-slate-900 mb-6 mt-8">גרסה קלילה (מנחה)</h2>
          
          <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-100 mb-8 max-w-2xl w-full text-right">
            <h3 className="text-2xl font-black text-indigo-600 mb-3">איך משחקים?</h3>
            <p className="text-slate-600 font-medium text-lg leading-relaxed">
              אחד מכם (המנחה) מחזיק את הטלפון ומקריא את השאלות. <br/>
              בכל תור, המערכת תגריל משתתף, קטגוריה ואות. המנחה יקריא את השאלה (למשל: "דנאור, מדינה באות ק"), ולמשתתף יהיו 15 שניות לענות! <br/>
              המנחה ילחץ "הצליח" או "לא הצליח" והתור יעבור למשתתף הבא.
            </p>
          </div>

          <button 
            onClick={startLiteGame}
            className="bg-amber-500 text-white px-12 py-4 rounded-2xl font-black text-2xl hover:bg-amber-600 transition-all shadow-lg shadow-amber-200"
          >
            התחל משחק! 🚀
          </button>
        </div>
      );
    }

    if (liteStep === 'playing') {
      const currentPlayer = selectedPlayers[liteTurn];
      return (
        <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
          <button onClick={endLiteGame} className="absolute top-6 right-6 text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-flag-checkered"></i> סיים משחק
          </button>

          <div className="bg-white p-8 md:p-12 rounded-[3rem] shadow-xl border border-slate-100 max-w-2xl w-full mb-8 relative overflow-hidden mt-8">
            <div className="absolute top-0 left-0 w-full h-2 bg-slate-100">
              <div className="h-full bg-amber-400 transition-all duration-1000 ease-linear" style={{ width: `${(liteTimer / 15) * 100}%` }}></div>
            </div>
            
            <div className="flex flex-col items-center justify-center space-y-6">
              <div className={`w-20 h-20 rounded-3xl flex items-center justify-center text-4xl shadow-lg ${currentPlayer.color}`}>
                {currentPlayer.avatar}
              </div>
              <h2 className="text-3xl md:text-5xl font-black text-slate-800 leading-tight">
                {currentPlayer.name},<br/>
                <span className="text-indigo-600">{liteCategory?.name}</span> באות <span className="text-rose-500">{liteLetter}</span>
              </h2>
            </div>
            
            <div className={`text-6xl font-black mt-10 ${liteTimer <= 5 ? 'text-rose-500 animate-pulse' : 'text-slate-300'}`}>
              {liteTimer}
            </div>
          </div>

          <div className="flex gap-4 w-full max-w-2xl min-h-[120px] items-center justify-center">
            {liteShowAnswer ? (
              <div className="flex flex-col items-center animate-in fade-in zoom-in duration-300 w-full">
                <div className={`text-3xl font-black mb-4 ${liteLastResult === 'success' ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {liteLastResult === 'success' ? 'כל הכבוד! +1 נקודה' : liteLastResult === 'timeout' ? 'נגמר הזמן!' : 'לא נורא...'}
                </div>
                <div className="bg-indigo-50 border-2 border-indigo-100 rounded-2xl p-6 w-full">
                  <span className="text-slate-500 font-bold block mb-2">לדוגמה:</span>
                  <span className="text-4xl font-black text-indigo-600">
                    {ERETZ_IR_DICTIONARY[liteCategory?.id || '']?.[liteLetter] || 'אין דוגמה זמינה'}
                  </span>
                </div>
              </div>
            ) : (
              <>
                <button onClick={() => handleLiteAnswer(false)} className="flex-1 bg-rose-100 text-rose-600 border-2 border-rose-200 py-6 rounded-3xl font-black text-2xl hover:bg-rose-200 transition-colors shadow-sm">
                  לא הצליח ❌
                </button>
                <button onClick={() => handleLiteAnswer(true)} className="flex-1 bg-emerald-500 text-white py-6 rounded-3xl font-black text-2xl hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-200">
                  הצליח! ✅
                </button>
              </>
            )}
          </div>
        </div>
      );
    }

    if (liteStep === 'results') {
      const sorted = [...selectedPlayers].sort((a, b) => (liteScores[b.id] || 0) - (liteScores[a.id] || 0));
      return (
        <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
          <div className="bg-white p-8 md:p-12 rounded-[3rem] shadow-2xl border border-slate-100 max-w-2xl w-full">
            <div className="text-7xl mb-6">🏆</div>
            <h2 className="text-4xl font-black text-slate-900 mb-8">סיכום נקודות</h2>
            
            <div className="space-y-4 mb-10 text-right">
              {sorted.map((p, index) => (
                <div key={p.id} className="flex items-center justify-between bg-slate-50 p-4 rounded-2xl">
                  <div className="flex items-center gap-4">
                    <span className="text-2xl font-black text-slate-400 w-6 text-center">{index + 1}</span>
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl shadow-sm ${p.color}`}>
                      {p.avatar}
                    </div>
                    <span className="font-bold text-slate-800 text-xl">{p.name}</span>
                  </div>
                  <span className="font-black text-amber-500 text-2xl">{liteScores[p.id] || 0} נק'</span>
                </div>
              ))}
            </div>

            <div className="flex gap-4 justify-center">
              <button onClick={() => setGameVersion('select')} className="bg-slate-100 text-slate-700 px-8 py-4 rounded-2xl font-black text-xl hover:bg-slate-200 transition-all">
                תפריט ראשי
              </button>
              <button onClick={startLiteGame} className="bg-amber-500 text-white px-8 py-4 rounded-2xl font-black text-xl hover:bg-amber-600 transition-all shadow-lg shadow-amber-200">
                משחק חדש 🔄
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  // --- RENDER CLASSIC LOBBY ---
  if (mode === 'lobby') {
    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right" dir="rtl">
        <header className="flex flex-col md:flex-row justify-between items-center gap-4 mb-8 max-w-4xl mx-auto w-full">
          <div className="flex justify-between items-center w-full md:w-auto">
            <button onClick={() => setGameVersion('select')} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
              <i className="fa-solid fa-arrow-right"></i> חזור
            </button>
            <h2 className="text-2xl font-black text-slate-900 md:hidden">חדרי משחק (ארץ עיר)</h2>
          </div>
          <h2 className="hidden md:block text-3xl font-black text-slate-900">חדרי משחק (ארץ עיר)</h2>
          <div className="flex flex-wrap justify-center gap-2 md:gap-3 w-full md:w-auto">
            {currentUser.name === 'אבא' && (
              <button onClick={deleteAllRooms} className="bg-rose-100 text-rose-600 border-2 border-rose-200 px-3 py-2 md:px-4 md:py-3 rounded-xl font-bold hover:bg-rose-200 transition-colors shadow-sm text-sm md:text-base" title="מחק את כל החדרים הפעילים">
                <i className="fa-solid fa-trash"></i> מחיקת חדרים
              </button>
            )}
            <button onClick={() => {
              get(ref(db, 'eretzIr/rooms')).then(snap => {
                const data = snap.val();
                setActiveRooms(data ? Object.values(data) : []);
              }).catch(err => setFirebaseError(err.message));
            }} className="bg-white text-indigo-600 border-2 border-indigo-100 px-3 py-2 md:px-4 md:py-3 rounded-xl font-bold hover:bg-indigo-50 transition-colors shadow-sm text-sm md:text-base">
              <i className="fa-solid fa-sync-alt"></i> רענן
            </button>
            <button onClick={createRoom} className="bg-amber-500 text-white px-4 py-2 md:px-6 md:py-3 rounded-xl font-bold hover:bg-amber-600 transition-colors shadow-md shadow-amber-200 text-sm md:text-base">
              צור חדר חדש +
            </button>
          </div>
        </header>

        {firebaseError && (
          <div className="max-w-4xl mx-auto mb-8 bg-rose-100 text-rose-700 p-4 rounded-xl border border-rose-200 font-bold text-center">
            {firebaseError}
            <button onClick={() => setFirebaseError(null)} className="mr-4 underline">סגור</button>
          </div>
        )}

        <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {activeRooms.length === 0 ? (
            <div className="col-span-full text-center py-20 text-slate-400 font-bold text-xl">
              אין חדרים פעילים כרגע. צור חדר חדש כדי להתחיל!
            </div>
          ) : (
            activeRooms.map(room => (
              <div key={room.id} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col">
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-xl font-black text-slate-800">חדר של {room.players[room.hostId]?.name || 'לא ידוע'}</h3>
                  <span className="bg-slate-100 text-slate-500 text-xs font-bold px-2 py-1 rounded-md">
                    {Object.keys(room.players || {}).length} שחקנים
                  </span>
                </div>
                <div className="flex -space-x-2 space-x-reverse mb-6">
                  {Object.values(room.players || {}).map((p: any) => (
                    <div key={p.id} className={`w-10 h-10 rounded-full flex items-center justify-center text-lg border-2 border-white shadow-sm ${p.color}`} title={p.name}>
                      {p.avatar}
                    </div>
                  ))}
                </div>
                <button onClick={() => joinRoom(room.id)} className="mt-auto bg-amber-50 text-amber-600 font-bold py-3 rounded-xl hover:bg-amber-100 transition-colors">
                  הצטרף לחדר
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // --- RENDER CLASSIC ROOM ---
  if (mode === 'room' && roomState) {
    const myPlayer = roomState.players[currentUser.id];
    const isHost = roomState.hostId === currentUser.id;

    if (roomState.status === 'lobby') {
      return (
        <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
          <button onClick={leaveRoom} className="absolute top-6 right-6 text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-sign-out-alt"></i> עזוב חדר
          </button>
          
          <h2 className="text-4xl font-black text-slate-900 mb-2">החדר של {roomState.players[roomState.hostId]?.name}</h2>
          <p className="text-slate-500 mb-12 font-medium">מחכים שהמארח יתחיל את המשחק...</p>

          <div className="flex flex-wrap justify-center gap-6 mb-12 max-w-3xl">
            {Object.values(roomState.players).map((p: any) => (
              <div key={p.id} className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-white shadow-md border-2 border-emerald-400">
                <div className={`w-24 h-24 rounded-2xl flex items-center justify-center text-5xl shadow-inner ${p.color}`}>
                  {p.avatar}
                </div>
                <span className="font-bold text-slate-800 text-xl">{p.name}</span>
                <span className="text-emerald-500 font-black text-sm bg-emerald-50 px-3 py-1 rounded-full">מוכן!</span>
              </div>
            ))}
          </div>

          <div className="flex gap-4">
            {isHost ? (
              <button 
                onClick={startRound} 
                className="px-12 py-5 rounded-2xl font-black text-2xl transition-all shadow-lg bg-indigo-600 text-white shadow-indigo-200 hover:bg-indigo-700 hover:scale-105"
              >
                התחל משחק! 🚀
              </button>
            ) : (
              <div className="text-xl font-bold text-slate-500 bg-white px-8 py-4 rounded-2xl shadow-sm border border-slate-100">
                ממתין למארח שיתחיל את המשחק...
              </div>
            )}
          </div>
        </div>
      );
    }

    if (roomState.status === 'playing') {
      return (
        <div className={`min-h-screen ${timeLeft !== null && timeLeft <= 3 ? 'bg-rose-100 transition-colors duration-500' : 'bg-slate-50'} p-4 md:p-8 text-right flex flex-col`} dir="rtl">
          <header className="flex justify-between items-center mb-4 max-w-4xl mx-auto w-full">
            <button onClick={leaveRoom} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
              <i className="fa-solid fa-sign-out-alt"></i> עזוב
            </button>
            <div className="flex items-center gap-2 md:gap-4 text-sm md:text-base">
              {roomState.stopTime && (
                <span className="px-3 py-1 md:px-4 md:py-2 rounded-xl font-bold bg-rose-100 text-rose-700 animate-pulse">
                  ⏳ {timeLeft} שניות נותרו!
                </span>
              )}
              <span className="bg-amber-100 text-amber-700 px-3 py-1 md:px-4 md:py-2 rounded-xl font-bold">סיבוב {roomState.currentRound}</span>
              <span className="bg-indigo-100 text-indigo-700 px-3 py-1 md:px-4 md:py-2 rounded-xl font-bold">ניקוד שלי: {myPlayer?.score || 0}</span>
            </div>
          </header>

          <main className="max-w-4xl mx-auto w-full flex-grow flex flex-col">
            <div className="bg-white p-6 md:p-8 rounded-3xl shadow-xl border border-slate-100 mb-6 text-center relative flex flex-col items-center justify-center">
              <span className="text-slate-400 font-bold mb-2">האות שנבחרה:</span>
              <h3 className="text-6xl md:text-8xl font-black text-indigo-600 leading-none">{roomState.currentLetter}</h3>
              
              {roomState.stopperId && (
                <div className="absolute top-4 left-4 bg-rose-500 text-white px-4 py-2 rounded-xl font-black animate-bounce shadow-lg">
                  {roomState.players[roomState.stopperId]?.name} עשה סטופ!
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 overflow-y-auto pb-24">
              {CATEGORIES.map((cat) => (
                <div key={cat.id} className="bg-white p-3 md:p-4 rounded-2xl border-2 border-slate-100 focus-within:border-amber-400 transition-colors flex items-center gap-3 shadow-sm">
                  <label className="font-bold text-slate-700 w-24 shrink-0">{cat.name}</label>
                  <input 
                    type="text" 
                    value={myAnswers[cat.id] || ''}
                    onChange={(e) => handleAnswerChange(cat.id, e.target.value)}
                    disabled={myPlayer?.hasFinished || !!roomState.stopTime}
                    className="flex-grow bg-slate-50 rounded-xl px-4 py-2 outline-none font-medium text-slate-900 disabled:opacity-50"
                    placeholder={`מילה ב-${roomState.currentLetter}...`}
                  />
                </div>
              ))}
            </div>
            
            <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/80 backdrop-blur-md border-t border-slate-200 flex justify-center z-10">
              <button 
                onClick={callStop}
                disabled={myPlayer?.hasFinished || !!roomState.stopTime}
                className={`px-12 py-4 rounded-2xl font-black text-2xl transition-all shadow-lg w-full max-w-md ${myPlayer?.hasFinished || !!roomState.stopTime ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-rose-500 text-white shadow-rose-200 hover:bg-rose-600 hover:scale-105 active:scale-95'}`}
              >
                {myPlayer?.hasFinished ? 'ממתין לאחרים...' : 'סטופ! 🛑'}
              </button>
            </div>
          </main>
        </div>
      );
    }

    if (roomState.status === 'validating') {
      return (
        <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
          <div className="text-8xl mb-8 animate-bounce">⚖️</div>
          <h2 className="text-4xl font-black text-slate-900 mb-4">השופט (AI) בודק את התשובות...</h2>
          <p className="text-xl text-slate-500 font-medium">זה ייקח רק כמה שניות.</p>
        </div>
      );
    }

    if (roomState.status === 'results') {
      const sortedPlayers = Object.values(roomState.players).sort((a: any, b: any) => b.score - a.score) as Player[];
      
      return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-8 text-right flex flex-col" dir="rtl">
          <header className="flex justify-between items-center mb-6 max-w-5xl mx-auto w-full">
            <button onClick={leaveRoom} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
              <i className="fa-solid fa-sign-out-alt"></i> עזוב
            </button>
            <h2 className="text-2xl md:text-3xl font-black text-slate-900">תוצאות סיבוב {roomState.currentRound} (האות {roomState.currentLetter})</h2>
            <div className="w-20"></div>
          </header>

          <main className="max-w-5xl mx-auto w-full flex-grow flex flex-col gap-6">
            <div className="bg-white rounded-[2rem] shadow-xl border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="p-4 font-black text-slate-700 sticky right-0 bg-slate-50 z-10 shadow-[1px_0_0_#e2e8f0]">קטגוריה</th>
                      {sortedPlayers.map((p: any) => (
                        <th key={p.id} className="p-4 font-black text-slate-700 text-center min-w-[120px]">
                          <div className="flex flex-col items-center gap-2">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg shadow-sm ${p.color}`}>
                              {p.avatar}
                            </div>
                            <span>{p.name}</span>
                            <span className="text-indigo-600 text-sm">{p.score} נק'</span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {CATEGORIES.map(cat => (
                      <tr key={cat.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="p-4 font-bold text-slate-800 sticky right-0 bg-white z-10 shadow-[1px_0_0_#f1f5f9]">{cat.name}</td>
                        {sortedPlayers.map((p: any) => {
                          const result = roomState.roundResults?.[p.id]?.[cat.id];
                          const word = result?.word || '-';
                          const score = result?.score || 0;
                          const isValid = result?.isValid;
                          
                          return (
                            <td key={p.id} className="p-4 text-center border-r border-slate-100">
                              <div className="flex flex-col items-center">
                                <span className={`font-medium ${!isValid ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                                  {word}
                                </span>
                                {score > 0 && (
                                  <span className={`text-xs font-black mt-1 px-2 py-0.5 rounded-md ${score === 10 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                    +{score}
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {isHost && (
              <div className="flex justify-center mt-4 mb-8">
                <button 
                  onClick={startRound} 
                  className="bg-indigo-600 text-white px-12 py-5 rounded-2xl font-black text-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 hover:scale-105"
                >
                  סיבוב הבא! 🎲
                </button>
              </div>
            )}
            {!isHost && (
              <div className="text-center mt-4 mb-8 text-slate-500 font-bold animate-pulse">
                ממתין למנהל החדר שיתחיל את הסיבוב הבא...
              </div>
            )}
          </main>
        </div>
      );
    }

    if (roomState.status === 'finished') {
      const sortedPlayers = Object.values(roomState.players).sort((a: any, b: any) => b.score - a.score) as Player[];
      const winner = sortedPlayers[0];

      return (
        <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
          <div className="bg-white p-12 rounded-[3rem] shadow-2xl border border-slate-100 max-w-2xl w-full">
            <div className="text-8xl mb-6">🏆</div>
            <h2 className="text-4xl font-black text-slate-900 mb-2">המשחק נגמר!</h2>
            <p className="text-2xl text-slate-600 mb-8 font-medium">המנצח הגדול הוא <span className="font-black text-indigo-600">{winner?.name}</span>!</p>
            
            <div className="space-y-4 mb-8 text-right">
              {sortedPlayers.map((p: any, index) => (
                <div key={p.id} className="flex items-center justify-between bg-slate-50 p-4 rounded-2xl">
                  <div className="flex items-center gap-4">
                    <span className="text-2xl font-black text-slate-400 w-6 text-center">{index + 1}</span>
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl shadow-sm ${p.color}`}>
                      {p.avatar}
                    </div>
                    <span className="font-bold text-slate-800 text-xl">{p.name}</span>
                  </div>
                  <span className="font-black text-indigo-600 text-xl">{p.score} נק'</span>
                </div>
              ))}
            </div>

            <button onClick={leaveRoom} className="bg-slate-100 text-slate-700 px-8 py-4 rounded-2xl font-black text-xl hover:bg-slate-200 transition-all">
              חזור ללובי
            </button>
          </div>
        </div>
      );
    }
  }

  return null;
}
