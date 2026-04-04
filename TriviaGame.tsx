import React, { useState, useEffect } from 'react';
import { triviaCategories, CategoryData, TriviaQuestion } from './triviaQuestions';
import { db, ref, onValue, set, update, get, remove } from './firebase';
import { User } from './types';
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface TriviaGameProps {
  t: (key: string) => string;
  onBack: () => void;
  onScoreFinish?: (score: number) => void;
  currentUser: User;
}

interface RoomPlayer {
  id: string;
  name: string;
  avatar: string;
  color: string;
  score: number;
  isReady: boolean;
  hasAnswered: boolean;
  lastAnswerCorrect: boolean;
}

interface RoomState {
  id: string;
  hostId: string;
  categoryId: string;
  status: 'waiting' | 'playing' | 'finished';
  currentQuestionIndex: number;
  questionStartTime: number;
  showAnswer: boolean;
  players: Record<string, RoomPlayer>;
  customTopic?: string;
  customQuestions?: TriviaQuestion[];
}

const shuffleArray = <T,>(array: T[]): T[] => {
  const newArray = [...array];
  for (let i = newArray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
  }
  return newArray;
};

const generateCustomQuestions = async (topic: string): Promise<TriviaQuestion[]> => {
  const prompt = `Generate 10 trivia questions in Hebrew about the topic: "${topic}".
  Return a JSON array of objects. Each object must have:
  - "question": the question string
  - "correctAnswer": the correct answer string
  - "incorrectAnswers": an array of exactly 3 incorrect answer strings`;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            correctAnswer: { type: Type.STRING },
            incorrectAnswers: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ["question", "correctAnswer", "incorrectAnswers"]
        }
      }
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from Gemini");
  const parsed = JSON.parse(text);
  return parsed.map((q: any, i: number) => ({
    id: `custom-${i}`,
    ...q
  }));
};

export default function TriviaGame({ t, onBack, onScoreFinish, currentUser }: TriviaGameProps) {
  const [mode, setMode] = useState<'select' | 'single' | 'multi-lobby' | 'multi-create-cat' | 'multi-create-difficulty' | 'multi-create-custom-topic' | 'multi-room'>('select');
  
  // Single Player State
  const [step, setStep] = useState<'category' | 'difficulty' | 'custom-topic-input' | 'playing' | 'result'>('category');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'easy' | 'hard'>('easy');
  const [selectedCategory, setSelectedCategory] = useState<CategoryData | null>(null);
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  
  // Shared Playing State
  const [currentOptions, setCurrentOptions] = useState<string[]>([]);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [isAnswerCorrect, setIsAnswerCorrect] = useState<boolean | null>(null);
  const [timeLeft, setTimeLeft] = useState(10);

  // Multiplayer State
  const [activeRooms, setActiveRooms] = useState<RoomState[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);

  const isHost = roomState?.hostId === currentUser.id;

  // --- HANDLE JOIN FROM LOBBY ---
  useEffect(() => {
    const joinRoomId = window.history.state?.joinRoomId;
    if (joinRoomId && mode !== 'multi-room') {
      joinRoom(joinRoomId);
      // Clear the state so it doesn't trigger again
      window.history.replaceState({ game: 'trivia' }, '', '#trivia');
    }
  }, [mode]);

  // --- MULTIPLAYER LOBBY LISTENER ---
  useEffect(() => {
    if (mode === 'multi-lobby') {
      setFirebaseError(null);
      const unsub = onValue(ref(db, 'trivia/rooms'), (snap) => {
        const data = snap.val();
        setActiveRooms(data ? Object.values(data) : []);
      }, (error) => {
        console.error("Firebase Lobby Error:", error);
        setFirebaseError(error.message);
      });
      return () => unsub();
    }
  }, [mode]);

  // --- MULTIPLAYER ROOM LISTENER ---
  useEffect(() => {
    if (roomId && mode === 'multi-room') {
      const unsub = onValue(ref(db, `trivia/rooms/${roomId}`), (snap) => {
        const data = snap.val();
        if (data) {
          setRoomState(data);
        } else {
          // Room deleted
          setRoomId(null);
          setRoomState(null);
          setMode('multi-lobby');
        }
      });
      return () => unsub();
    }
  }, [roomId, mode]);

  // --- SINGLE PLAYER TIMER ---
  useEffect(() => {
    if (mode === 'single' && step === 'playing' && selectedAnswer === null) {
      const timer = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [currentQuestionIndex, step, mode, selectedAnswer]);

  useEffect(() => {
    if (mode === 'single' && step === 'playing' && timeLeft <= 0 && selectedAnswer === null) {
      setSelectedAnswer('TIMEOUT');
      setIsAnswerCorrect(false);
      setTimeout(() => {
        setSelectedAnswer(null);
        if (currentQuestionIndex + 1 < questions.length) {
          setCurrentQuestionIndex(prev => prev + 1);
        } else {
          setStep('result');
          if (onScoreFinish) onScoreFinish(score);
        }
      }, 1500);
    }
  }, [timeLeft, mode, step, selectedAnswer, currentQuestionIndex, questions.length, score, onScoreFinish]);

  // --- MULTIPLAYER TIMER ---
  useEffect(() => {
    if (mode === 'multi-room' && roomState?.status === 'playing' && !roomState.showAnswer) {
      const interval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - roomState.questionStartTime) / 1000);
        setTimeLeft(Math.max(0, 10 - elapsed));
      }, 500);
      return () => clearInterval(interval);
    }
  }, [mode, roomState?.status, roomState?.showAnswer, roomState?.questionStartTime]);

  // --- MULTIPLAYER HOST AUTO-ADVANCE ---
  useEffect(() => {
    if (mode === 'multi-room' && isHost && roomState?.status === 'playing' && !roomState.showAnswer) {
      const players = Object.values(roomState.players || {}) as any[];
      const allAnswered = players.length > 0 && players.every(p => p.hasAnswered);
      const elapsed = Math.floor((Date.now() - (roomState.questionStartTime || 0)) / 1000);
      
      if (allAnswered || elapsed >= 10) {
        update(ref(db, `trivia/rooms/${roomId}`), { showAnswer: true });
      }
    }
  }, [mode, isHost, roomState?.status, roomState?.showAnswer, roomState?.players, roomState?.questionStartTime, timeLeft, roomId]);

  useEffect(() => {
    if (mode === 'multi-room' && isHost && roomState?.status === 'playing' && roomState.showAnswer) {
      const timer = setTimeout(() => {
        const totalQuestions = roomState.customQuestions?.length || 10;
        if (roomState.currentQuestionIndex < totalQuestions - 1) {
          const updates: any = {
            currentQuestionIndex: roomState.currentQuestionIndex + 1,
            showAnswer: false,
            questionStartTime: Date.now()
          };
          Object.keys(roomState.players || {}).forEach(pid => {
            updates[`players/${pid}/hasAnswered`] = false;
            updates[`players/${pid}/lastAnswerCorrect`] = false;
          });
          update(ref(db, `trivia/rooms/${roomId}`), updates);
        } else {
          update(ref(db, `trivia/rooms/${roomId}`), { status: 'finished' });
        }
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [mode, isHost, roomState?.status, roomState?.showAnswer, roomState?.currentQuestionIndex, roomId]);

  // --- SETUP OPTIONS ---
  useEffect(() => {
    if (mode === 'single' && step === 'playing' && questions.length > 0) {
      const currentQ = questions[currentQuestionIndex];
      setCurrentOptions(shuffleArray([currentQ.correctAnswer, ...currentQ.incorrectAnswers]));
      setSelectedAnswer(null);
      setIsAnswerCorrect(null);
      setTimeLeft(10);
    }
  }, [mode, step, currentQuestionIndex, questions]);

  useEffect(() => {
    if (mode === 'multi-room' && roomState?.status === 'playing') {
      const currentQ = roomState.customQuestions?.[roomState.currentQuestionIndex] 
        || triviaCategories.find(c => c.id === roomState.categoryId)?.easyQuestions[roomState.currentQuestionIndex];
      if (currentQ) {
        setCurrentOptions(shuffleArray([currentQ.correctAnswer, ...currentQ.incorrectAnswers]));
        setSelectedAnswer(null);
      }
    }
  }, [mode, roomState?.status, roomState?.currentQuestionIndex, roomState?.categoryId]);

  // --- SINGLE PLAYER ACTIONS ---
  const handleSingleCategorySelect = async (category: CategoryData) => {
    setSelectedCategory(category);
    setCustomTopicInput('');
    
    if (category.id === 'custom-topic') {
      setStep('custom-topic-input');
    } else {
      setStep('difficulty');
    }
  };

  const handleDifficultySelect = (difficulty: 'easy' | 'hard') => {
    setSelectedDifficulty(difficulty);
    if (selectedCategory) {
      const categoryQuestions = difficulty === 'easy' ? selectedCategory.easyQuestions : selectedCategory.hardQuestions;
      setQuestions(shuffleArray(categoryQuestions).slice(0, 10)); // Ensure 10 questions
      setCurrentQuestionIndex(0);
      setScore(0);
      setStep('playing');
    }
  };

  const handleGenerateCustom = async () => {
    if (!customTopicInput.trim()) {
      setFirebaseError("אנא הזן נושא");
      return;
    }
    setIsGenerating(true);
    try {
      const generated = await generateCustomQuestions(customTopicInput);
      setQuestions(generated);
      setCurrentQuestionIndex(0);
      setScore(0);
      setStep('playing');
    } catch (e) {
      console.error("Failed to generate questions", e);
      setFirebaseError("שגיאה ביצירת שאלות. נסה שוב.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSingleAnswerClick = (answer: string) => {
    if (selectedAnswer !== null) return;
    const currentQ = questions[currentQuestionIndex];
    const correct = answer === currentQ.correctAnswer;
    setSelectedAnswer(answer);
    setIsAnswerCorrect(correct);
    if (correct) setScore(prev => prev + 1);

    setTimeout(() => {
      setSelectedAnswer(null);
      if (currentQuestionIndex + 1 < questions.length) {
        setCurrentQuestionIndex(prev => prev + 1);
      } else {
        setStep('result');
        if (onScoreFinish) onScoreFinish(score + (correct ? 1 : 0));
      }
    }, 1500);
  };

  // --- MULTIPLAYER ACTIONS ---
  const createRoom = async (categoryToUse?: CategoryData, difficultyToUse?: 'easy' | 'hard') => {
    const cat = categoryToUse || selectedCategory;
    const diff = difficultyToUse || selectedDifficulty;
    if (cat?.id === 'custom-topic' && !customTopicInput.trim()) {
      setFirebaseError("אנא הזן נושא");
      return;
    }
    
    setIsGenerating(true);
    let generatedQuestions: TriviaQuestion[] | undefined;
    
    if (cat?.id === 'custom-topic') {
      try {
        generatedQuestions = await generateCustomQuestions(customTopicInput);
      } catch (e) {
        console.error("Failed to generate questions", e);
        setFirebaseError("שגיאה ביצירת שאלות. נסה שוב.");
        setIsGenerating(false);
        return;
      }
    } else {
      const categoryQuestions = (diff === 'easy' ? cat!.easyQuestions : cat!.hardQuestions) as TriviaQuestion[];
      generatedQuestions = shuffleArray(categoryQuestions).slice(0, 10);
    }

    // Delete any existing rooms hosted by this user
    const existingRooms = activeRooms.filter(r => r.hostId === currentUser.id);
    for (const room of existingRooms) {
      await remove(ref(db, `trivia/rooms/${room.id}`));
    }

    const newRoomId = Math.random().toString(36).substring(2, 9);
    const newRoom: RoomState = {
      id: newRoomId,
      hostId: currentUser.id,
      categoryId: cat!.id,
      status: 'waiting',
      currentQuestionIndex: 0,
      questionStartTime: 0,
      showAnswer: false,
      players: {
        [currentUser.id]: {
          id: currentUser.id,
          name: currentUser.name,
          avatar: currentUser.avatar,
          color: currentUser.color,
          score: 0,
          isReady: true,
          hasAnswered: false,
          lastAnswerCorrect: false
        }
      }
    };
    
    if (generatedQuestions) {
      newRoom.customQuestions = generatedQuestions;
      if (selectedCategory?.id === 'custom-topic') {
        newRoom.customTopic = customTopicInput;
      }
    }

    try {
      await set(ref(db, `trivia/rooms/${newRoomId}`), newRoom);
      setRoomId(newRoomId);
      setMode('multi-room');
    } catch (error: any) {
      console.error("Create Room Error:", error);
      setFirebaseError("שגיאה ביצירת חדר: " + error.message + "\n(בדוק הרשאות Firebase)");
    } finally {
      setIsGenerating(false);
    }
  };

  const joinRoom = async (id: string) => {
    try {
      const roomRef = ref(db, `trivia/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'waiting') return;

      // Remove user from any other rooms they might be in
      activeRooms.forEach(async (r) => {
        if (r.id !== id && r.players?.[currentUser.id]) {
          await remove(ref(db, `trivia/rooms/${r.id}/players/${currentUser.id}`));
        }
      });

      await update(ref(db, `trivia/rooms/${id}/players/${currentUser.id}`), {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        color: currentUser.color,
        score: 0,
        isReady: true,
        hasAnswered: false,
        lastAnswerCorrect: false
      });
      setRoomId(id);
      setMode('multi-room');
    } catch (error: any) {
      console.error("Join Room Error:", error);
      setFirebaseError("שגיאה בהצטרפות לחדר: " + error.message);
    }
  };

  const deleteAllRooms = async () => {
    if (currentUser.name !== 'אבא') return;
    try {
      await remove(ref(db, 'trivia/rooms'));
      setActiveRooms([]);
    } catch (error: any) {
      console.error("Delete All Rooms Error:", error);
      setFirebaseError(error.message);
    }
  };

  const leaveRoom = () => {
    if (roomId) {
      if (isHost) {
        remove(ref(db, `trivia/rooms/${roomId}`));
      } else {
        remove(ref(db, `trivia/rooms/${roomId}/players/${currentUser.id}`));
      }
    }
    setRoomId(null);
    setMode('multi-lobby');
  };

  const toggleReady = () => {
    if (!roomId) return;
    const isReady = roomState?.players[currentUser.id]?.isReady;
    update(ref(db, `trivia/rooms/${roomId}/players/${currentUser.id}`), { isReady: !isReady });
  };

  const startMultiGame = () => {
    if (!roomId || !isHost) return;
    update(ref(db, `trivia/rooms/${roomId}`), {
      status: 'playing',
      currentQuestionIndex: 0,
      questionStartTime: Date.now(),
      showAnswer: false
    });
  };

  const handleMultiAnswerClick = (answer: string) => {
    if (!roomId || !roomState || roomState.players[currentUser.id]?.hasAnswered || roomState.showAnswer) return;
    
    const currentQ = roomState.customQuestions?.[roomState.currentQuestionIndex] 
      || triviaCategories.find(c => c.id === roomState.categoryId)?.easyQuestions[roomState.currentQuestionIndex];
    const isCorrect = answer === currentQ?.correctAnswer;
    const myPlayer = roomState.players[currentUser.id];
    
    update(ref(db, `trivia/rooms/${roomId}/players/${currentUser.id}`), {
      hasAnswered: true,
      lastAnswerCorrect: isCorrect,
      score: isCorrect ? myPlayer.score + 1 : myPlayer.score
    });
    
    setSelectedAnswer(answer);
  };

  // --- RENDERERS ---

  if (mode === 'select') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
        <button onClick={onBack} className="absolute top-4 right-4 md:top-6 md:right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור למשחקים
        </button>
        <div className="text-6xl md:text-8xl mb-4 md:mb-6 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">🧠</div>
        <h2 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-tight mb-8 md:mb-16">טריוויה</h2>
        <div className="flex flex-col sm:flex-row gap-4 md:gap-6 w-full max-w-xs sm:max-w-none items-center justify-center">
          <button onClick={() => { setMode('single'); setStep('category'); }} className="bg-[#fde68a] p-6 md:p-10 rounded-3xl md:rounded-[2.5rem] border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all w-full sm:w-72 relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <div className="text-5xl md:text-6xl mb-2 md:mb-4 group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">👤</div>
            <h3 className="text-xl md:text-2xl font-black text-black bg-white/70 px-3 py-1 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] inline-block">שחקן יחיד</h3>
            <p className="text-sm md:text-base text-black/70 font-bold mt-3 md:mt-4">שחק נגד השעון</p>
          </button>
          <button onClick={() => setMode('multi-lobby')} className="bg-[#93c5fd] p-6 md:p-10 rounded-3xl md:rounded-[2.5rem] border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all w-full sm:w-72 relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <div className="text-5xl md:text-6xl mb-2 md:mb-4 group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">🌍</div>
            <h3 className="text-xl md:text-2xl font-black text-black bg-white/70 px-3 py-1 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] inline-block">משחק רשת</h3>
            <p className="text-sm md:text-base text-black/70 font-bold mt-3 md:mt-4">שחק מול המשפחה</p>
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'single' && step === 'category') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-right flex flex-col" dir="rtl">
        <header className="flex justify-between items-center mb-8 max-w-4xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={() => setMode('select')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-arrow-right"></i> חזור
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">בחר נושא</h2>
          <div className="w-20"></div>
        </header>
        <div className="max-w-4xl mx-auto grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-4 md:gap-6 pb-12 w-full">
          {triviaCategories.map((cat, index) => {
            const colors = ['bg-[#fde68a]', 'bg-[#93c5fd]', 'bg-[#6ee7b7]', 'bg-[#fca5a5]', 'bg-[#c4b5fd]', 'bg-[#fdba74]', 'bg-[#f9a8d4]', 'bg-[#7dd3fc]'];
            const bgColor = colors[index % colors.length];
            return (
              <button key={cat.id} onClick={() => handleSingleCategorySelect(cat)} className={`${bgColor} p-4 md:p-6 rounded-3xl border-[4px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex flex-col items-center text-center gap-2 md:gap-4 group relative overflow-hidden aspect-square justify-center`}>
                <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
                <div className="text-4xl md:text-6xl group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">{cat.icon}</div>
                <span className="font-black text-black text-xs md:text-sm bg-white/70 px-2 py-1 rounded-lg border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] mt-auto">{cat.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'single' && step === 'difficulty') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
        <button onClick={() => setStep('category')} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור לנושאים
        </button>
        <div className="text-6xl md:text-8xl mb-6 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">{selectedCategory?.icon}</div>
        <h2 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] mb-12">בחר רמת קושי</h2>
        
        <div className="flex flex-col sm:flex-row gap-6 max-w-2xl w-full justify-center">
          <button onClick={() => handleDifficultySelect('easy')} className="bg-[#6ee7b7] p-8 rounded-[2.5rem] border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all w-full sm:w-64 flex flex-col items-center gap-4 relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <div className="text-6xl group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">😊</div>
            <span className="font-black text-3xl text-black bg-white/70 px-6 py-2 rounded-xl border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">קל</span>
          </button>
          <button onClick={() => handleDifficultySelect('hard')} className="bg-[#fca5a5] p-8 rounded-[2.5rem] border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all w-full sm:w-64 flex flex-col items-center gap-4 relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <div className="text-6xl group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">🔥</div>
            <span className="font-black text-3xl text-black bg-white/70 px-6 py-2 rounded-xl border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">קשה</span>
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'single' && step === 'custom-topic-input') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
        <button onClick={() => setStep('category')} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור לנושאים
        </button>
        <div className="text-6xl md:text-8xl mb-6 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">{selectedCategory?.icon}</div>
        <h2 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] mb-12">הזן נושא לשאלות</h2>
        
        <div className="mb-12 max-w-md w-full">
          <input 
            type="text" 
            placeholder="הקלד נושא (למשל: חלל, כדורגל, חיות...)" 
            value={customTopicInput}
            onChange={(e) => setCustomTopicInput(e.target.value)}
            className="w-full text-center text-2xl font-bold p-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] focus:outline-none focus:translate-y-1 focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all bg-white"
          />
        </div>

        {isGenerating ? (
          <div className="text-2xl font-black text-black bg-white/70 px-6 py-3 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] animate-pulse">
            <i className="fa-solid fa-spinner fa-spin ml-3"></i>
            מייצר שאלות, אנא המתן...
          </div>
        ) : (
          <button onClick={handleGenerateCustom} className="bg-[#fde68a] text-black px-12 py-6 rounded-3xl text-3xl font-black border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            התחל משחק ✨
          </button>
        )}
      </div>
    );
  }

  if (mode === 'single' && step === 'playing' && questions.length > 0) {
    const currentQ = questions[currentQuestionIndex];
    return (
      <div className={`min-h-screen ${timeLeft <= 3 ? 'bg-[#fca5a5] transition-colors duration-500' : 'bg-[#aadef0]'} p-4 md:p-12 text-right flex flex-col`} dir="rtl">
        <header className="flex justify-between items-center mb-4 md:mb-8 max-w-3xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={() => setMode('select')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-times"></i> צא
          </button>
          <div className="flex items-center gap-2 md:gap-4 text-sm md:text-base">
            <span className={`px-3 py-2 rounded-xl font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] ${timeLeft <= 3 ? 'bg-[#f87171] text-white animate-pulse' : 'bg-white text-black'}`}>
              ⏳ {timeLeft} שניות
            </span>
            <span className="bg-[#93c5fd] text-black px-3 py-2 rounded-xl font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">שאלה {currentQuestionIndex + 1}/{questions.length}</span>
            <span className="bg-[#fde68a] text-black px-3 py-2 rounded-xl font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">ניקוד: {score}</span>
          </div>
        </header>
        <main className="max-w-3xl mx-auto w-full flex-grow flex flex-col justify-center">
          <div className="w-full bg-white h-6 rounded-full mb-6 overflow-hidden border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]" dir="rtl">
            <div 
              className={`h-full transition-all duration-1000 ease-linear ${timeLeft <= 3 ? 'bg-[#f87171]' : 'bg-[#60a5fa]'}`}
              style={{ width: `${(timeLeft / 10) * 100}%` }}
            ></div>
          </div>
          <div className="bg-white p-6 md:p-12 rounded-3xl md:rounded-[2.5rem] border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] mb-6 md:mb-10 text-center relative overflow-hidden">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-slate-100 rounded-full rotate-[-15deg]"></div>
            <div className="text-4xl md:text-6xl mb-4 md:mb-6 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">{selectedCategory?.icon}</div>
            <h3 className="text-2xl md:text-4xl font-black text-black leading-snug">{currentQ.question}</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            {currentOptions.map((option, index) => {
              let btnClass = "bg-white border-[4px] border-black text-black hover:-translate-y-1 shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]";
              if (selectedAnswer !== null) {
                if (option === currentQ.correctAnswer) btnClass = "bg-[#34d399] border-[4px] border-black text-black scale-105 shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]";
                else if (option === selectedAnswer) btnClass = "bg-[#f87171] border-[4px] border-black text-black opacity-80 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] translate-y-1";
                else btnClass = "bg-slate-200 border-[4px] border-black text-black opacity-50 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] translate-y-1";
              }
              return (
                <button key={index} disabled={selectedAnswer !== null} onClick={() => handleSingleAnswerClick(option)} className={`p-4 md:p-6 rounded-2xl md:rounded-3xl text-xl md:text-2xl font-black transition-all duration-300 ${btnClass}`}>
                  {option}
                </button>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  if (mode === 'single' && step === 'result') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
        <div className="bg-white p-12 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-2xl w-full relative overflow-hidden">
          <div className="absolute top-4 left-4 w-1/2 h-6 bg-slate-100 rounded-full rotate-[-15deg]"></div>
          <div className="text-8xl mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.2)]">{score === questions.length ? '🏆' : '👏'}</div>
          <h2 className="text-5xl font-black text-black mb-6 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">{score === questions.length ? 'מושלם!' : 'כל הכבוד!'}</h2>
          <p className="text-2xl text-black/70 mb-10 font-black">הצלחת לענות נכון על <span className="text-black bg-[#fde68a] px-4 py-1 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] text-4xl mx-2">{score}</span> מתוך {questions.length} שאלות!</p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <button onClick={() => { setMode('select'); setStep('category'); }} className="bg-[#6ee7b7] text-black px-8 py-4 rounded-2xl font-black text-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all">שחק שוב</button>
            <button onClick={onBack} className="bg-white text-black px-8 py-4 rounded-2xl font-black text-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all">חזור למסך הראשי</button>
          </div>
        </div>
      </div>
    );
  }

  // --- MULTIPLAYER LOBBY ---
  if (mode === 'multi-lobby') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-right flex flex-col" dir="rtl">
        <header className="flex flex-col md:flex-row justify-between items-center gap-4 mb-8 max-w-4xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <div className="flex justify-between items-center w-full md:w-auto">
            <button onClick={() => setMode('select')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
              <i className="fa-solid fa-arrow-right"></i> חזור
            </button>
            <h2 className="text-2xl font-black text-black md:hidden drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">חדרי משחק</h2>
          </div>
          <h2 className="hidden md:block text-3xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">חדרי משחק (Kahoot)</h2>
          <div className="flex flex-wrap justify-center gap-2 md:gap-3 w-full md:w-auto">
            {currentUser.name === 'אבא' && (
              <button onClick={deleteAllRooms} className="bg-[#fca5a5] text-black border-2 border-black px-3 py-2 md:px-4 md:py-3 rounded-xl font-black hover:-translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] text-sm md:text-base" title="מחק את כל החדרים הפעילים">
                <i className="fa-solid fa-trash"></i> מחיקת חדרים
              </button>
            )}
            <button onClick={() => {
              get(ref(db, 'trivia/rooms')).then(snap => {
                const data = snap.val();
                setActiveRooms(data ? Object.values(data) : []);
              }).catch(err => setFirebaseError(err.message));
            }} className="bg-white text-black border-2 border-black px-3 py-2 md:px-4 md:py-3 rounded-xl font-black hover:-translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] text-sm md:text-base">
              <i className="fa-solid fa-sync-alt"></i> רענן
            </button>
            <button onClick={() => setMode('multi-create-cat')} className="bg-[#6ee7b7] text-black px-4 py-2 md:px-6 md:py-3 rounded-xl font-black border-2 border-black hover:-translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] text-sm md:text-base">
              צור חדר חדש +
            </button>
          </div>
        </header>

        {firebaseError && (
          <div className="max-w-4xl mx-auto mb-8 bg-[#fca5a5] text-black p-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] font-black text-center">
            שגיאת חיבור: {firebaseError}
            <br/><span className="text-sm font-bold">ייתכן שיש בעיית הרשאות (Firebase Rules) שמונעת קריאה/כתיבה.</span>
          </div>
        )}

        <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
          {activeRooms.filter(r => r.status === 'waiting').length === 0 && (
            <div className="col-span-full text-center p-12 bg-white rounded-3xl border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)]">
              <div className="text-6xl mb-4 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">✨</div>
              <h3 className="text-2xl font-black text-black/50">אין חדרים פתוחים כרגע. צור חדר חדש!</h3>
            </div>
          )}
          {activeRooms.filter(r => r.status === 'waiting').map((room, index) => {
            const cat = triviaCategories.find(c => c.id === room.categoryId);
            const colors = ['bg-[#fde68a]', 'bg-[#93c5fd]', 'bg-[#6ee7b7]', 'bg-[#fca5a5]', 'bg-[#c4b5fd]'];
            const bgColor = colors[index % colors.length];
            return (
              <div key={room.id} className={`${bgColor} p-6 rounded-3xl border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] flex flex-col relative overflow-hidden group`}>
                <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
                <div className="flex items-center gap-4 mb-4">
                  <div className="text-4xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)] group-hover:scale-110 transition-transform">{cat?.icon}</div>
                  <div>
                    <h3 className="font-black text-xl text-black bg-white/70 px-2 py-1 rounded-lg border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
                      {cat?.id === 'custom-topic' ? `נושא מותאם: ${room.customTopic}` : cat?.name}
                    </h3>
                  </div>
                </div>
                <div className="text-black/80 font-bold text-sm mb-6 bg-white/50 px-3 py-2 rounded-xl border-2 border-black inline-block self-start">
                  <i className="fa-solid fa-users ml-2"></i> {Object.keys(room.players || {}).length} שחקנים ממתינים
                </div>
                <button onClick={() => joinRoom(room.id)} className="mt-auto bg-white text-black font-black py-3 rounded-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all">
                  הצטרף לחדר
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'multi-create-cat') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-right flex flex-col" dir="rtl">
        <header className="flex justify-between items-center mb-8 max-w-4xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={() => setMode('multi-lobby')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-arrow-right"></i> ביטול
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">בחר נושא לחדר</h2>
          <div className="w-20"></div>
        </header>
        <div className="max-w-4xl mx-auto grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-4 md:gap-6 pb-12 w-full">
          {triviaCategories.map((cat, index) => {
            const colors = ['bg-[#fde68a]', 'bg-[#93c5fd]', 'bg-[#6ee7b7]', 'bg-[#fca5a5]', 'bg-[#c4b5fd]', 'bg-[#fdba74]', 'bg-[#f9a8d4]', 'bg-[#7dd3fc]'];
            const bgColor = colors[index % colors.length];
            return (
              <button key={cat.id} onClick={() => { 
                setSelectedCategory(cat); 
                setCustomTopicInput(''); 
                if (cat.id === 'custom-topic') {
                  setMode('multi-create-custom-topic'); 
                } else {
                  setMode('multi-create-difficulty');
                }
              }} className={`${bgColor} p-4 md:p-6 rounded-3xl border-[4px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex flex-col items-center text-center gap-2 md:gap-4 group relative overflow-hidden aspect-square justify-center`}>
                <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
                <div className="text-4xl md:text-6xl group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">{cat.icon}</div>
                <span className="font-black text-black text-xs md:text-sm bg-white/70 px-2 py-1 rounded-lg border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] mt-auto">{cat.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'multi-create-difficulty') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
        <button onClick={() => setMode('multi-create-cat')} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור לנושאים
        </button>
        <div className="text-6xl md:text-8xl mb-6 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">{selectedCategory?.icon}</div>
        <h2 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] mb-12">בחר רמת קושי לחדר</h2>
        
        <div className="flex flex-col sm:flex-row gap-6 max-w-2xl w-full justify-center">
          <button onClick={() => { setSelectedDifficulty('easy'); createRoom(selectedCategory!, 'easy'); }} className="bg-[#6ee7b7] p-8 rounded-[2.5rem] border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all w-full sm:w-64 flex flex-col items-center gap-4 relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <div className="text-6xl group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">😊</div>
            <span className="font-black text-3xl text-black bg-white/70 px-6 py-2 rounded-xl border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">קל</span>
          </button>
          <button onClick={() => { setSelectedDifficulty('hard'); createRoom(selectedCategory!, 'hard'); }} className="bg-[#fca5a5] p-8 rounded-[2.5rem] border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all w-full sm:w-64 flex flex-col items-center gap-4 relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <div className="text-6xl group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">🔥</div>
            <span className="font-black text-3xl text-black bg-white/70 px-6 py-2 rounded-xl border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">קשה</span>
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'multi-create-custom-topic') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
        <button onClick={() => setMode('multi-create-cat')} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור
        </button>
        <div className="text-6xl md:text-8xl mb-6 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">{selectedCategory?.icon}</div>
        <h2 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] mb-12">הזן נושא לשאלות</h2>
        
        <div className="mb-12 max-w-md w-full">
          <input 
            type="text" 
            placeholder="הקלד נושא (למשל: חלל, כדורגל, חיות...)" 
            value={customTopicInput}
            onChange={(e) => setCustomTopicInput(e.target.value)}
            className="w-full text-center text-2xl font-bold p-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] focus:outline-none focus:translate-y-1 focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all bg-white"
          />
        </div>

        {isGenerating ? (
          <div className="text-2xl font-black text-black bg-white/70 px-6 py-3 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] animate-pulse">
            <i className="fa-solid fa-spinner fa-spin ml-3"></i>
            מייצר שאלות, אנא המתן...
          </div>
        ) : (
          <button onClick={() => createRoom()} className="bg-[#fde68a] text-black px-12 py-6 rounded-3xl text-3xl font-black border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden group">
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            צור חדר ✨
          </button>
        )}
      </div>
    );
  }

  if (mode === 'multi-room' && roomState) {
    if (roomState.status === 'waiting') {
      const players = Object.values(roomState.players || {}) as any[];
      const myPlayer = roomState.players[currentUser.id];

      return (
        <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
          <button onClick={leaveRoom} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-sign-out-alt"></i> עזוב חדר
          </button>
          <h2 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] mb-4">חדר המתנה</h2>
          <p className="text-black/80 font-bold mb-12 text-xl bg-white/50 px-4 py-2 rounded-xl border-2 border-black inline-block">ממתינים לשאר השחקנים...</p>
          
          <div className="flex flex-wrap justify-center gap-6 mb-12 max-w-3xl">
            {players.map((p: any) => (
              <div key={p.id} className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 transition-transform">
                <div className={`w-20 h-20 rounded-2xl ${p.color} flex items-center justify-center text-4xl border-2 border-black shadow-[inset_2px_2px_0px_rgba(255,255,255,0.4)]`}>{p.avatar}</div>
                <span className="font-black text-black text-lg">{p.name}</span>
                <span className="bg-[#6ee7b7] text-black px-3 py-1 rounded-lg font-black text-sm border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]"><i className="fa-solid fa-check"></i> מוכן</span>
              </div>
            ))}
          </div>

          {isHost ? (
            <button onClick={startMultiGame} className="bg-[#fde68a] text-black px-12 py-6 rounded-3xl text-3xl font-black border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden group">
              <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
              התחל משחק!
            </button>
          ) : (
            <div className="text-xl font-black text-black bg-white/70 px-8 py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] animate-pulse">
              ממתין למארח שיתחיל את המשחק...
            </div>
          )}
        </div>
      );
    }

    if (roomState.status === 'playing') {
      const currentQ = roomState.customQuestions?.[roomState.currentQuestionIndex] 
        || triviaCategories.find(c => c.id === roomState.categoryId)?.easyQuestions[roomState.currentQuestionIndex];
      const myPlayer = roomState.players[currentUser.id];

      return (
        <div className={`min-h-screen ${timeLeft <= 3 ? 'bg-[#fca5a5] transition-colors duration-500' : 'bg-[#aadef0]'} p-4 md:p-12 text-right flex flex-col`} dir="rtl">
          <header className="flex justify-between items-center mb-4 md:mb-8 max-w-4xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
            <button onClick={leaveRoom} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
              <i className="fa-solid fa-sign-out-alt"></i> עזוב
            </button>
            <div className="flex items-center gap-2 md:gap-4 text-sm md:text-base">
              <span className={`px-2 py-1 md:px-4 md:py-2 rounded-xl font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] ${timeLeft <= 3 ? 'bg-[#fca5a5] text-black animate-pulse' : 'bg-white text-black'}`}>
                ⏳ {timeLeft} שניות
              </span>
              <span className="bg-[#93c5fd] text-black px-2 py-1 md:px-4 md:py-2 rounded-xl font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">שאלה {roomState.currentQuestionIndex + 1}/{roomState.customQuestions?.length || 10}</span>
              <span className="bg-[#fde68a] text-black px-2 py-1 md:px-4 md:py-2 rounded-xl font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">ניקוד שלי: {myPlayer?.score || 0}</span>
            </div>
          </header>

          <main className="max-w-4xl mx-auto w-full flex-grow flex flex-col justify-center">
            <div className="w-full bg-white border-4 border-black h-6 rounded-full mb-6 overflow-hidden shadow-[inset_2px_2px_0px_rgba(0,0,0,0.2)]" dir="rtl">
              <div 
                className={`h-full transition-all duration-1000 ease-linear ${timeLeft <= 3 ? 'bg-[#fca5a5]' : 'bg-[#6ee7b7]'}`}
                style={{ width: `${(timeLeft / 10) * 100}%` }}
              ></div>
            </div>
            <div className="bg-white p-6 md:p-12 rounded-3xl md:rounded-[2.5rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] mb-6 md:mb-8 text-center relative">
              <div className="absolute -top-6 -right-6 text-6xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)] rotate-12">❓</div>
              <h3 className="text-xl md:text-4xl font-black text-black leading-snug">{currentQ?.question}</h3>
              
              {/* Show who answered */}
              <div className="absolute -bottom-5 md:-bottom-6 left-1/2 -translate-x-1/2 flex gap-1 md:gap-2">
                {Object.values(roomState.players || {}).map((p: any) => (
                  <div key={p.id} className={`w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center text-lg md:text-xl border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all ${p.hasAnswered ? p.color : 'bg-slate-200 grayscale opacity-50'}`}>
                    {p.avatar}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 mt-4 md:mt-8">
              {currentOptions.map((option, index) => {
                const colors = ['bg-[#fca5a5]', 'bg-[#93c5fd]', 'bg-[#fde68a]', 'bg-[#6ee7b7]'];
                const bgColor = colors[index % colors.length];
                
                let btnClass = `${bgColor} p-4 md:p-6 rounded-2xl border-[4px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] text-lg md:text-xl font-black text-black transition-all relative overflow-hidden `;
                
                if (roomState.showAnswer) {
                  if (option === currentQ?.correctAnswer) btnClass += "ring-8 ring-[#6ee7b7] scale-105 z-10 ";
                  else if (option === selectedAnswer) btnClass += "opacity-50 grayscale ";
                  else btnClass += "opacity-50 ";
                } else if (selectedAnswer === option) {
                  btnClass += "ring-8 ring-black scale-105 z-10 ";
                } else if (myPlayer?.hasAnswered) {
                  btnClass += "opacity-50 grayscale ";
                } else {
                  btnClass += "hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] ";
                }

                return (
                  <button key={index} disabled={myPlayer?.hasAnswered || roomState.showAnswer} onClick={() => handleMultiAnswerClick(option)} className={btnClass}>
                    <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
                    {option}
                    {roomState.showAnswer && option === currentQ?.correctAnswer && <i className="fa-solid fa-check absolute left-4 top-1/2 -translate-y-1/2 text-3xl text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]"></i>}
                    {roomState.showAnswer && selectedAnswer === option && option !== currentQ?.correctAnswer && <i className="fa-solid fa-xmark absolute left-4 top-1/2 -translate-y-1/2 text-3xl text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]"></i>}
                  </button>
                );
              })}
            </div>
            
            {myPlayer?.hasAnswered && !roomState.showAnswer && (
              <div className="text-center mt-4 md:mt-8 text-black font-black bg-white/70 px-6 py-3 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] animate-pulse text-sm md:text-base self-center">
                ממתין לשאר השחקנים...
              </div>
            )}
          </main>
        </div>
      );
    }

    if (roomState.status === 'finished') {
      const sortedPlayers = Object.values(roomState.players || {}).sort((a: any, b: any) => b.score - a.score) as any[];
      const winner = sortedPlayers[0];

      return (
        <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center" dir="rtl">
          <div className="bg-white p-12 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-3xl w-full relative">
            <div className="absolute -top-12 left-1/2 -translate-x-1/2 text-8xl drop-shadow-[4px_4px_0px_rgba(0,0,0,0.3)] animate-bounce">🏆</div>
            <h2 className="text-4xl md:text-6xl font-black text-black mt-8 mb-4 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">המשחק הסתיים!</h2>
            <p className="text-2xl md:text-3xl text-black mb-12 font-black bg-[#fde68a] px-6 py-3 rounded-2xl border-4 border-black inline-block shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">המנצח הוא <span className="text-black">{winner?.name}</span>!</p>
            
            <div className="flex flex-col gap-4 mb-12">
              {sortedPlayers.map((p, i) => (
                <div key={p.id} className={`flex justify-between items-center p-4 md:p-6 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] ${i === 0 ? 'bg-[#fde68a] scale-105' : 'bg-white'}`}>
                  <div className="flex items-center gap-4">
                    <span className="text-2xl md:text-4xl w-10 text-center">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}</span>
                    <div className={`w-12 h-12 rounded-xl ${p.color} flex items-center justify-center text-2xl border-2 border-black shadow-[inset_2px_2px_0px_rgba(255,255,255,0.4)]`}>{p.avatar}</div>
                    <span className="font-black text-black text-xl md:text-2xl">{p.name}</span>
                  </div>
                  <span className="font-black text-black text-xl md:text-2xl bg-white/50 px-4 py-2 rounded-xl border-2 border-black">{p.score} <span className="text-sm">נק'</span></span>
                </div>
              ))}
            </div>
            
            <div className="flex justify-center gap-4">
              <button onClick={leaveRoom} className="bg-[#6ee7b7] text-black px-12 py-6 rounded-3xl text-3xl font-black border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden group">
                <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
                חזור ללובי
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  return null;
}
