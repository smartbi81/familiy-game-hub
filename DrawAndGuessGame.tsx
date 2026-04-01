import React, { useState, useEffect, useRef } from 'react';
import { User } from './types';
import { db, ref, set, onValue, update, remove, push } from './firebase';

interface DrawAndGuessGameProps {
  t: (key: string) => string;
  onBack: () => void;
  currentUser: User;
}

const WORDS = [
  // חיות
  'כלב', 'חתול', 'אריה', 'פיל', 'קוף', 'נחש', 'ציפור', 'דג', 'פרפר', 'סוס',
  'פרה', 'תרנגולת', 'ברווז', 'צב', 'ארנב', 'ג\'ירפה', 'זברה', 'פינגווין', 'דולפין', 'לוויתן',
  'ינשוף', 'עכביש', 'דבורה', 'נמלה', 'חיפושית', 'חילזון', 'צפרדע', 'תנין', 'כריש', 'תמנון',
  
  // אוכל ושתייה
  'פיצה', 'המבורגר', 'גלידה', 'עוגה', 'תפוח', 'בננה', 'אבטיח', 'ענבים', 'תות', 'תפוז',
  'לימון', 'גזר', 'עגבניה', 'מלפפון', 'בצל', 'שום', 'לחם', 'גבינה', 'ביצה', 'סלט',
  'מרק', 'פסטה', 'סושי', 'פנקייק', 'שוקולד', 'סוכריה', 'קפה', 'תה', 'מיץ', 'מים',
  
  // חפצים בבית
  'מיטה', 'שולחן', 'כיסא', 'ספה', 'טלוויזיה', 'מקרר', 'תנור', 'מיקרוגל', 'מחשב', 'טלפון',
  'שעון', 'משקפיים', 'ספר', 'מחברת', 'עיפרון', 'עט', 'מספריים', 'דבק', 'מפתח', 'מנעול',
  'מנורה', 'פנס', 'מראה', 'מסרק', 'מברשת', 'סבון', 'מגבת', 'שמיכה', 'כרית', 'שטיח',
  
  // בגדים ואביזרים
  'חולצה', 'מכנסיים', 'שמלה', 'חצאית', 'מעיל', 'סוודר', 'כובע', 'צעיף', 'כפפות', 'גרביים',
  'נעליים', 'מגפיים', 'סנדלים', 'תיק', 'ארנק', 'חגורה', 'עניבה', 'טבעת', 'שרשרת', 'צמיד',
  
  // טבע וחוץ
  'שמש', 'ירח', 'כוכב', 'ענן', 'גשם', 'שלג', 'ברק', 'קשת', 'עץ', 'פרח',
  'דשא', 'עלה', 'אבן', 'הר', 'ים', 'נהר', 'אגם', 'חוף', 'חול', 'אש',
  
  // כלי תחבורה
  'מכונית', 'אופניים', 'אופנוע', 'אוטובוס', 'רכבת', 'מטוס', 'מסוק', 'סירה', 'אוניה', 'צוללת',
  'טרקטור', 'משאית', 'אמבולנס', 'כבאי', 'משטרה', 'קורקינט', 'סקייטבורד', 'כדור פורח', 'חללית',
  
  // מקומות
  'בית', 'בית ספר', 'גן', 'פארק', 'גן חיות', 'בריכה', 'קניון', 'חנות', 'מסעדה',
  'בית חולים', 'תחנת דלק', 'בנק', 'דואר', 'ספריה', 'מוזיאון', 'קולנוע', 'תיאטרון', 'אצטדיון', 'טירה',
  
  // שונות
  'כדור', 'בלון', 'מתנה', 'כתר', 'קסם', 'מפלצת', 'רובוט', 'חייזר', 'מלאך', 'שד',
  'גיבור על', 'נסיכה', 'אביר', 'פיראט', 'נינג\'ה', 'ליצן', 'רופא', 'מורה'
];

interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
  score: number;
}

interface Line {
  color: string;
  width: number;
  points: { x: number, y: number }[];
}

interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  isCorrect: boolean;
}

interface RoomState {
  id: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'results';
  players: Record<string, Player>;
  currentDrawerId: string;
  currentWord: string;
  roundEndTime: number;
  roundNumber: number;
  lines?: Record<string, Line>;
  chat?: Record<string, ChatMessage>;
  correctGuessers?: Record<string, boolean>;
}

export default function DrawAndGuessGame({ t, onBack, currentUser }: DrawAndGuessGameProps) {
  const [mode, setMode] = useState<'lobby' | 'room'>('lobby');
  const [rooms, setRooms] = useState<Record<string, RoomState>>({});
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  
  const [guessInput, setGuessInput] = useState('');
  const [timeLeft, setTimeLeft] = useState(0);
  
  // Canvas states
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawColor, setDrawColor] = useState('#0f172a'); // slate-900
  const [drawWidth, setDrawWidth] = useState(5);
  const currentLineRef = useRef<Line | null>(null);

  // Handle join from lobby
  useEffect(() => {
    const joinRoomId = window.history.state?.joinRoomId;
    if (joinRoomId && mode !== 'room') {
      joinRoom(joinRoomId);
      window.history.replaceState({ game: 'draw-and-guess' }, '', '#draw-and-guess');
    }
  }, [mode]);

  // Listen to all rooms (Lobby)
  useEffect(() => {
    if (mode === 'lobby') {
      const roomsRef = ref(db, 'drawAndGuess/rooms');
      const unsubscribe = onValue(roomsRef, (snapshot) => {
        if (snapshot.exists()) {
          setRooms(snapshot.val());
        } else {
          setRooms({});
        }
      });
      return () => unsubscribe();
    }
  }, [mode]);

  // Listen to specific room
  useEffect(() => {
    if (roomId) {
      const roomRef = ref(db, `drawAndGuess/rooms/${roomId}`);
      const unsubscribe = onValue(roomRef, (snapshot) => {
        if (snapshot.exists()) {
          setRoomState(snapshot.val());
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

  // Timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (roomState?.status === 'playing' && roomState.roundEndTime) {
      interval = setInterval(() => {
        const now = Date.now();
        const remaining = Math.max(0, Math.floor((roomState.roundEndTime - now) / 1000));
        setTimeLeft(remaining);
        
        // Host handles round end
        if (remaining === 0 && currentUser.id === roomState.hostId) {
          endRound(roomState);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [roomState?.status, roomState?.roundEndTime, currentUser.id, roomState?.hostId]);

  // Draw lines from Firebase
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !roomState) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (roomState.lines) {
      Object.values(roomState.lines).forEach((line: any) => {
        if (line.points.length === 0) return;
        ctx.beginPath();
        ctx.strokeStyle = line.color;
        ctx.lineWidth = line.width;
        ctx.moveTo(line.points[0].x, line.points[0].y);
        for (let i = 1; i < line.points.length; i++) {
          ctx.lineTo(line.points[i].x, line.points[i].y);
        }
        ctx.stroke();
      });
    }
  }, [roomState?.lines]);

  const createRoom = async () => {
    // Delete any existing rooms hosted by this user
    const existingRooms = (Object.values(rooms) as RoomState[]).filter(r => r.hostId === currentUser.id);
    for (const room of existingRooms) {
      await remove(ref(db, `drawAndGuess/rooms/${room.id}`));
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
          score: 0
        }
      },
      currentDrawerId: '',
      currentWord: '',
      roundEndTime: 0,
      roundNumber: 0
    };
    await set(ref(db, `drawAndGuess/rooms/${newRoomId}`), newRoom);
    setRoomId(newRoomId);
    setMode('room');
  };

  const joinRoom = async (id: string) => {
    const room = rooms[id];
    if (!room) return;
    
    // Remove user from any other rooms they might be in
    ;(Object.values(rooms) as RoomState[]).forEach(async (r) => {
      if (r.id !== id && r.players?.[currentUser.id]) {
        await remove(ref(db, `drawAndGuess/rooms/${r.id}/players/${currentUser.id}`));
      }
    });

    await update(ref(db, `drawAndGuess/rooms/${id}/players/${currentUser.id}`), {
      id: currentUser.id,
      name: currentUser.name,
      avatar: currentUser.avatar,
      color: currentUser.color,
      score: room.players[currentUser.id]?.score || 0
    });
    setRoomId(id);
    setMode('room');
  };

  const leaveRoom = async () => {
    if (roomId && roomState) {
      if (roomState.hostId === currentUser.id) {
        await remove(ref(db, `drawAndGuess/rooms/${roomId}`));
      } else {
        await remove(ref(db, `drawAndGuess/rooms/${roomId}/players/${currentUser.id}`));
      }
    }
    setRoomId(null);
    setMode('lobby');
    setRoomState(null);
  };

  const deleteRoom = async (id: string) => {
    await remove(ref(db, `drawAndGuess/rooms/${id}`));
  };

  const startGame = async () => {
    if (!roomId || !roomState) return;
    const playerIds = Object.keys(roomState.players).sort();
    if (playerIds.length < 2) {
      console.error("צריך לפחות 2 שחקנים כדי להתחיל");
      return;
    }
    
    // Reset scores
    const updates: any = {};
    playerIds.forEach(id => {
      updates[`players/${id}/score`] = 0;
    });
    await update(ref(db, `drawAndGuess/rooms/${roomId}`), updates);
    
    startNextRound(roomState, playerIds[0], 1);
  };

  const startNextRound = async (room: RoomState, drawerId: string, roundNum: number) => {
    const randomWord = WORDS[Math.floor(Math.random() * WORDS.length)];
    
    await update(ref(db, `drawAndGuess/rooms/${room.id}`), {
      status: 'playing',
      currentDrawerId: drawerId,
      currentWord: randomWord,
      roundEndTime: Date.now() + 60000, // 60 seconds
      roundNumber: roundNum,
      lines: null,
      chat: null,
      correctGuessers: null
    });
  };

  const endRound = async (room: RoomState) => {
    if (room.status !== 'playing') return;
    
    const playerIds = Object.keys(room.players).sort();
    const nextRoundNumber = room.roundNumber + 1;
    const maxRounds = playerIds.length * 2;
    
    if (nextRoundNumber <= maxRounds) {
      // Next player's turn
      const nextDrawerIndex = (nextRoundNumber - 1) % playerIds.length;
      await update(ref(db, `drawAndGuess/rooms/${room.id}`), { status: 'results' });
      setTimeout(() => {
        startNextRound(room, playerIds[nextDrawerIndex], nextRoundNumber);
      }, 5000);
    } else {
      // Game over
      await update(ref(db, `drawAndGuess/rooms/${room.id}`), { status: 'results', currentDrawerId: '' });
    }
  };

  const finishRound = () => {
    if (roomState) {
      endRound(roomState);
    }
  };

  // Canvas Drawing Handlers
  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (roomState?.currentDrawerId !== currentUser.id || roomState.status !== 'playing') return;
    e.preventDefault();
    setIsDrawing(true);
    const { x, y } = getCoordinates(e);
    currentLineRef.current = { color: drawColor, width: drawWidth, points: [{ x, y }] };
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentLineRef.current || roomState?.currentDrawerId !== currentUser.id || roomState.status !== 'playing') return;
    e.preventDefault();
    const { x, y } = getCoordinates(e);
    currentLineRef.current.points.push({ x, y });
    
    // Draw locally for immediate feedback
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && currentLineRef.current.points.length > 1) {
      const points = currentLineRef.current.points;
      ctx.beginPath();
      ctx.strokeStyle = drawColor;
      ctx.lineWidth = drawWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(points[points.length - 2].x, points[points.length - 2].y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const stopDrawing = () => {
    if (!isDrawing || !currentLineRef.current || !roomId) return;
    setIsDrawing(false);
    
    // Push line to Firebase
    if (currentLineRef.current.points.length > 0) {
      push(ref(db, `drawAndGuess/rooms/${roomId}/lines`), currentLineRef.current);
    }
    currentLineRef.current = null;
  };

  const clearCanvas = async () => {
    if (roomId && roomState?.currentDrawerId === currentUser.id) {
      await remove(ref(db, `drawAndGuess/rooms/${roomId}/lines`));
    }
  };

  const submitGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guessInput.trim() || !roomId || !roomState || roomState.status !== 'playing') return;
    
    const isDrawer = roomState.currentDrawerId === currentUser.id;
    if (isDrawer) return;

    const alreadyGuessed = roomState.correctGuessers?.[currentUser.id];
    if (alreadyGuessed) return;

    const guess = guessInput.trim();
    const isCorrect = guess === roomState.currentWord;
    
    const chatRef = ref(db, `drawAndGuess/rooms/${roomId}/chat`);
    await push(chatRef, {
      userId: currentUser.id,
      userName: currentUser.name,
      text: isCorrect ? 'ניחש/ה נכונה!' : guess,
      isCorrect
    });

    if (isCorrect) {
      // Calculate points
      const numCorrect = Object.keys(roomState.correctGuessers || {}).length;
      const points = numCorrect === 0 ? 10 : 5; // First gets 10, others 5
      
      const updates: any = {};
      updates[`correctGuessers/${currentUser.id}`] = true;
      updates[`players/${currentUser.id}/score`] = (roomState.players[currentUser.id]?.score || 0) + points;
      
      // Give drawer 5 points for each correct guess
      updates[`players/${roomState.currentDrawerId}/score`] = (roomState.players[roomState.currentDrawerId]?.score || 0) + 5;
      
      await update(ref(db, `drawAndGuess/rooms/${roomId}`), updates);
      
      // Check if everyone guessed
      const numPlayers = Object.keys(roomState.players).length;
      if (numCorrect + 1 >= numPlayers - 1 && currentUser.id === roomState.hostId) {
        // Everyone guessed, end round early
        endRound(roomState);
      }
    }
    
    setGuessInput('');
  };

  // --- RENDER LOBBY ---
  if (mode === 'lobby') {
    return (
      <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center" dir="rtl">
        <button onClick={onBack} className="absolute top-6 right-6 text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
          <i className="fa-solid fa-arrow-right"></i> חזור
        </button>
        
        <div className="mb-12 flex flex-col items-center mt-8">
          <div className="w-24 h-24 bg-indigo-500 rounded-3xl flex items-center justify-center text-5xl shadow-lg shadow-indigo-200 mb-6 rotate-3">
            🎨
          </div>
          <h1 className="text-4xl md:text-6xl font-black text-slate-900 tracking-tight mb-4">צייר וגלה</h1>
          <p className="text-lg text-slate-600 font-medium max-w-md">ציירו מילים והשאר ינחשו! מי יצייר הכי טוב?</p>
        </div>

        <button 
          onClick={createRoom}
          className="bg-indigo-600 text-white px-10 py-5 rounded-2xl font-black text-2xl hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 hover:-translate-y-1 mb-12 w-full max-w-md flex items-center justify-center gap-3"
        >
          <i className="fa-solid fa-plus"></i> צור חדר חדש
        </button>

        <div className="w-full max-w-2xl">
          <h2 className="text-2xl font-bold text-slate-800 mb-6 text-right">חדרים פעילים:</h2>
          {Object.keys(rooms).length === 0 ? (
            <div className="bg-white p-8 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-medium">
              אין חדרים פעילים כרגע. צור חדר חדש!
            </div>
          ) : (
            <div className="grid gap-4">
              {Object.values(rooms).map((room: any) => (
                <div key={room.id} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex items-center justify-between hover:shadow-md transition-shadow">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-xl font-black text-slate-400">
                      {room.id}
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-800 text-lg">החדר של {room.players[room.hostId]?.name || 'מארח'}</div>
                      <div className="text-sm text-slate-500">{Object.keys(room.players).length} שחקנים</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(room.hostId === currentUser.id || currentUser.id === 'abba') && (
                      <button
                        onClick={() => deleteRoom(room.id)}
                        className="text-rose-400 hover:text-rose-600 p-2 transition-colors"
                        title="סגור חדר"
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    )}
                    <button 
                      onClick={() => joinRoom(room.id)}
                      disabled={room.status !== 'lobby'}
                      className="bg-slate-100 text-slate-700 px-6 py-3 rounded-xl font-bold hover:bg-slate-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {room.status === 'lobby' ? 'הצטרף' : 'המשחק התחיל'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!roomState) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin text-4xl">🎨</div></div>;

  const isHost = roomState.hostId === currentUser.id;
  const isDrawer = roomState.currentDrawerId === currentUser.id;
  const playersList = Object.values(roomState.players).sort((a: any, b: any) => b.score - a.score) as Player[];

  // --- RENDER WAITING ROOM ---
  if (roomState.status === 'lobby') {
    return (
      <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center" dir="rtl">
        <button onClick={leaveRoom} className="absolute top-6 right-6 text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
          <i className="fa-solid fa-arrow-right"></i> עזוב חדר
        </button>
        
        <h2 className="text-3xl md:text-5xl font-black text-slate-900 mb-4 mt-8">קוד חדר: <span className="text-indigo-600">{roomState.id}</span></h2>
        <p className="text-slate-500 font-medium mb-12">מחכים לשחקנים נוספים...</p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl w-full mb-12">
          {playersList.map(player => (
            <div key={player.id} className="flex flex-col items-center gap-3 p-4 bg-white rounded-3xl shadow-sm border border-slate-100">
              <div className={`w-20 h-20 rounded-2xl flex items-center justify-center text-4xl shadow-inner ${player.color}`}>
                {player.avatar}
              </div>
              <span className="font-bold text-slate-800 text-lg">{player.name}</span>
              {player.id === roomState.hostId && <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-1 rounded-md font-bold">מארח</span>}
            </div>
          ))}
        </div>

        {isHost ? (
          <button 
            onClick={startGame}
            disabled={playersList.length < 2}
            className="bg-indigo-600 text-white px-12 py-4 rounded-2xl font-black text-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            התחל משחק! 🚀
          </button>
        ) : (
          <div className="text-xl font-bold text-slate-500 animate-pulse">
            מחכים שהמארח יתחיל את המשחק...
          </div>
        )}
      </div>
    );
  }

  // --- RENDER PLAYING / RESULTS ---
  return (
    <div className={`h-[100dvh] ${roomState.status === 'playing' && timeLeft <= 10 ? 'bg-rose-100 transition-colors duration-500' : 'bg-slate-50'} p-2 md:p-8 flex flex-col overflow-hidden`} dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between bg-white p-2 md:p-4 rounded-2xl shadow-sm border border-slate-100 mb-2 md:mb-4 shrink-0">
        <button onClick={leaveRoom} className="text-slate-400 hover:text-rose-500 transition-colors">
          <i className="fa-solid fa-right-from-bracket text-xl"></i>
        </button>
        
        <div className="flex items-center gap-6">
          <div className="text-center">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">סיבוב</div>
            <div className="text-xl font-black text-slate-800">{roomState.roundNumber} / {Object.keys(roomState.players).length * 2}</div>
          </div>
          <div className="w-px h-8 bg-slate-200"></div>
          <div className="text-center">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">זמן</div>
            <div className={`text-2xl font-black ${timeLeft <= 10 ? 'text-rose-500 animate-pulse' : 'text-slate-800'}`}>
              {roomState.status === 'playing' ? timeLeft : '--'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {playersList.map(p => (
            <div key={p.id} className="relative group shrink-0">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shadow-sm ${p.color} ${p.id === roomState.currentDrawerId ? 'ring-4 ring-indigo-400 ring-offset-2' : ''}`}>
                {p.avatar}
              </div>
              <div className="absolute -bottom-2 -left-2 bg-slate-800 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                {p.score}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Game Area */}
      <div className="flex-1 flex flex-col md:flex-row gap-2 md:gap-4 min-h-0 overflow-hidden">
        {/* Canvas Section */}
        <div className="flex-1 bg-white rounded-2xl md:rounded-3xl shadow-sm border border-slate-100 flex flex-col overflow-hidden relative min-h-0">
          
          {/* Top Bar of Canvas */}
          <div className="p-2 md:p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
            <div className="font-bold text-slate-700 flex items-center gap-2">
              <span className="text-2xl">{roomState.players[roomState.currentDrawerId]?.avatar}</span>
              {roomState.players[roomState.currentDrawerId]?.name} מצייר/ת...
            </div>
            
            {roomState.status === 'playing' && (
              <div className="text-2xl font-black tracking-widest text-indigo-600 bg-indigo-50 px-6 py-2 rounded-xl">
                {isDrawer ? roomState.currentWord : roomState.currentWord.replace(/./g, '_ ')}
              </div>
            )}
          </div>

          {/* Canvas */}
          <div className="flex-1 relative bg-white touch-none">
            {roomState.status === 'results' && (
              <div className="absolute inset-0 z-10 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-300">
                <div className="text-2xl font-bold text-slate-500 mb-2">המילה הייתה:</div>
                <div className="text-6xl font-black text-indigo-600 mb-8">{roomState.currentWord}</div>
                {roomState.currentDrawerId === '' && (
                  <div className="text-3xl font-black text-slate-800 bg-amber-100 px-8 py-4 rounded-3xl">
                    המשחק נגמר! המנצח: {playersList[0].name} 🏆
                  </div>
                )}
              </div>
            )}
            
            <canvas
              ref={canvasRef}
              width={800}
              height={600}
              className="w-full h-full object-contain cursor-crosshair"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseOut={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
            />
          </div>

          {/* Drawing Tools (Only for Drawer) */}
          {isDrawer && roomState.status === 'playing' && (
            <div className="p-2 md:p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 md:gap-4 shrink-0">
              <div className="flex gap-2 flex-wrap">
                {['#0f172a', '#ef4444', '#3b82f6', '#22c55e', '#eab308', '#ffffff'].map(color => (
                  <button
                    key={color}
                    onClick={() => setDrawColor(color)}
                    className={`w-10 h-10 rounded-full shadow-sm border-2 transition-transform hover:scale-110 ${drawColor === color ? 'border-indigo-500 scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: color }}
                  >
                    {color === '#ffffff' && <i className="fa-solid fa-eraser text-slate-400"></i>}
                  </button>
                ))}
              </div>
              
              <div className="flex items-center gap-4 flex-wrap w-full md:w-auto justify-between md:justify-end">
                <input 
                  type="range" 
                  min="2" max="20" 
                  value={drawWidth} 
                  onChange={(e) => setDrawWidth(Number(e.target.value))}
                  className="w-24 accent-indigo-500"
                />
                <div className="flex gap-2">
                  <button onClick={clearCanvas} className="bg-slate-200 text-slate-600 px-4 py-2 rounded-xl font-bold hover:bg-slate-300 transition-colors">
                    נקה
                  </button>
                  <button onClick={finishRound} className="bg-rose-500 text-white px-4 py-2 rounded-xl font-bold hover:bg-rose-600 transition-colors shadow-sm shadow-rose-200">
                    סיים סיבוב
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Chat / Guesses Section */}
        <div className="w-full md:w-80 bg-white rounded-2xl md:rounded-3xl shadow-sm border border-slate-100 flex flex-col h-[35%] md:h-auto shrink-0 md:shrink">
          <div className="p-2 md:p-4 border-b border-slate-100 font-black text-slate-800 shrink-0">
            ניחושים
          </div>
          
          <div className="flex-1 overflow-y-auto p-2 md:p-4 flex flex-col gap-2 min-h-0">
            {Object.values(roomState.chat || {}).map((msg: any, i) => (
              <div key={i} className={`px-3 py-2 rounded-xl text-sm ${msg.isCorrect ? 'bg-emerald-100 text-emerald-800 font-bold' : 'bg-slate-50 text-slate-700'}`}>
                <span className="font-bold opacity-70 ml-2">{msg.userName}:</span>
                {msg.text}
              </div>
            ))}
          </div>

          {!isDrawer && roomState.status === 'playing' && !roomState.correctGuessers?.[currentUser.id] && (
            <form onSubmit={submitGuess} className="p-2 md:p-3 border-t border-slate-100 flex gap-2 shrink-0">
              <input
                type="text"
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder="הקלד ניחוש..."
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 md:px-4 md:py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button type="submit" className="bg-indigo-600 text-white w-10 h-10 rounded-xl flex items-center justify-center hover:bg-indigo-700 transition-colors shrink-0">
                <i className="fa-solid fa-paper-plane"></i>
              </button>
            </form>
          )}
          
          {roomState.correctGuessers?.[currentUser.id] && (
            <div className="p-2 md:p-4 border-t border-slate-100 bg-emerald-50 text-emerald-600 font-bold text-center shrink-0">
              ניחשת נכון! ✅
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
