import React, { useState, useEffect, useRef } from 'react';
import { User } from './types';
import { db, ref, set, onValue, update, remove, push, get } from './firebase';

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
    try {
      const roomRef = ref(db, `drawAndGuess/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'lobby') return;
      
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
        score: room.players?.[currentUser.id]?.score || 0
      });
      setRoomId(id);
      setMode('room');
    } catch (error: any) {
      console.error("Join Room Error:", error);
    }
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
    const maxRounds = playerIds.length * 3;
    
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
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center" dir="rtl">
        <button onClick={onBack} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור
        </button>
        
        <div className="mb-12 flex flex-col items-center mt-8">
          <div className="w-24 h-24 bg-[#fde68a] rounded-3xl flex items-center justify-center text-5xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] mb-6 rotate-3 relative overflow-hidden">
            <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
            🎨
          </div>
          <h1 className="text-4xl md:text-6xl font-black text-black tracking-tight mb-4 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">צייר וגלה</h1>
          <p className="text-lg text-black/80 font-bold max-w-md">ציירו מילים והשאר ינחשו! מי יצייר הכי טוב?</p>
        </div>

        <button 
          onClick={createRoom}
          className="bg-[#93c5fd] text-black px-10 py-5 rounded-2xl font-black text-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all mb-12 w-full max-w-md flex items-center justify-center gap-3 relative overflow-hidden group"
        >
          <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
          <i className="fa-solid fa-plus group-hover:rotate-90 transition-transform"></i> צור חדר חדש
        </button>

        <div className="w-full max-w-2xl">
          <h2 className="text-2xl font-black text-black mb-6 text-right drop-shadow-[1px_1px_0px_rgba(255,255,255,1)]">חדרים פעילים:</h2>
          {Object.keys(rooms).length === 0 ? (
            <div className="bg-white p-8 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] text-black/60 font-bold text-lg">
              אין חדרים פעילים כרגע. צור חדר חדש!
            </div>
          ) : (
            <div className="grid gap-4">
              {Object.values(rooms).map((room: any, index) => {
                const colors = ['bg-[#fde68a]', 'bg-[#93c5fd]', 'bg-[#6ee7b7]', 'bg-[#fca5a5]'];
                const bgColor = colors[index % colors.length];
                return (
                  <div key={room.id} className={`${bgColor} p-6 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] flex items-center justify-between relative overflow-hidden`}>
                    <div className="absolute top-2 left-2 w-1/4 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-white rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] flex items-center justify-center text-xl font-black text-black">
                        {room.id}
                      </div>
                      <div className="text-right">
                        <div className="font-black text-black text-lg bg-white/70 px-2 py-0.5 rounded-lg border-2 border-black inline-block mb-1">החדר של {room.players[room.hostId]?.name || 'מארח'}</div>
                        <div className="text-sm text-black/80 font-bold bg-white/50 px-2 rounded-lg border-2 border-black inline-block">{Object.keys(room.players).length} שחקנים</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {(room.hostId === currentUser.id || currentUser.id === 'abba') && (
                        <button
                          onClick={() => deleteRoom(room.id)}
                          className="bg-white text-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[1px_1px_0px_0px_rgba(0,0,0,0.8)] p-3 rounded-xl transition-all"
                          title="סגור חדר"
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      )}
                      <button 
                        onClick={() => joinRoom(room.id)}
                        disabled={room.status !== 'lobby'}
                        className="bg-white text-black px-6 py-3 rounded-xl font-black border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {room.status === 'lobby' ? 'הצטרף' : 'המשחק התחיל'}
                      </button>
                    </div>
                  </div>
                );
              })}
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
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center" dir="rtl">
        <button onClick={leaveRoom} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> עזוב חדר
        </button>
        
        <h2 className="text-3xl md:text-5xl font-black text-black mb-4 mt-8 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">קוד חדר: <span className="text-white bg-black px-4 py-1 rounded-2xl border-4 border-white shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] inline-block">{roomState.id}</span></h2>
        <p className="text-black/80 font-bold mb-12 text-xl">מחכים לשחקנים נוספים...</p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl w-full mb-12">
          {playersList.map(player => (
            <div key={player.id} className="flex flex-col items-center gap-3 p-6 bg-[#fde68a] rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 transition-transform relative overflow-hidden">
              <div className="absolute top-2 left-2 w-1/4 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <div className={`w-24 h-24 rounded-2xl flex items-center justify-center text-5xl border-4 border-black shadow-[inset_2px_2px_0px_rgba(255,255,255,0.4)] ${player.color}`}>
                {player.avatar}
              </div>
              <span className="font-black text-black text-xl">{player.name}</span>
              {player.id === roomState.hostId && <span className="text-sm bg-white text-black px-3 py-1 rounded-xl font-black border-2 border-black">מארח</span>}
            </div>
          ))}
        </div>

        {isHost ? (
          <button 
            onClick={startGame}
            disabled={playersList.length < 2}
            className="bg-[#6ee7b7] text-black px-12 py-5 rounded-2xl font-black text-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden group"
          >
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            התחל משחק! 🚀
          </button>
        ) : (
          <div className="text-2xl font-black text-black bg-white/70 px-8 py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] animate-pulse">
            מחכים שהמארח יתחיל את המשחק...
          </div>
        )}
      </div>
    );
  }

  // --- RENDER PLAYING / RESULTS ---
  return (
    <div className={`min-h-screen ${roomState.status === 'playing' && timeLeft <= 10 ? 'bg-[#fca5a5] transition-colors duration-500' : 'bg-[#aadef0]'} p-4 md:p-8 flex flex-col`} dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between bg-white p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] mb-4">
        <button onClick={leaveRoom} className="text-black font-black hover:scale-105 transition-transform bg-white px-3 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-right-from-bracket text-xl"></i>
        </button>
        
        <div className="flex items-center gap-6">
          <div className="text-center bg-white px-4 py-1 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <div className="text-xs font-black text-black/70 uppercase tracking-wider">סיבוב</div>
            <div className="text-xl font-black text-black">{roomState.roundNumber} / {Object.keys(roomState.players).length * 3}</div>
          </div>
          <div className="text-center bg-white px-4 py-1 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] min-w-[80px]">
            <div className="text-xs font-black text-black/70 uppercase tracking-wider">זמן</div>
            <div className={`text-2xl font-black ${timeLeft <= 10 ? 'text-[#ef4444] animate-pulse drop-shadow-[1px_1px_0px_rgba(0,0,0,1)]' : 'text-black'}`}>
              {roomState.status === 'playing' ? timeLeft : '--'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 justify-end">
          {playersList.map(p => (
            <div key={p.id} className="relative group">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] ${p.color} ${p.id === roomState.currentDrawerId ? 'ring-4 ring-[#fde68a] ring-offset-2 scale-110' : ''}`}>
                {p.avatar}
              </div>
              <div className="absolute -bottom-2 -left-2 bg-white text-black text-xs font-black px-2 py-0.5 rounded-xl border-2 border-black shadow-[1px_1px_0px_0px_rgba(0,0,0,0.8)]">
                {p.score}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Game Area */}
      <div className="flex-1 flex flex-col md:flex-row gap-4 min-h-0">
        {/* Canvas Section */}
        <div className="flex-1 bg-white rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden relative">
          
          {/* Top Bar of Canvas */}
          <div className="p-4 bg-[#fde68a] border-b-4 border-black flex justify-between items-center relative overflow-hidden">
            <div className="absolute top-2 left-2 w-1/4 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <div className="font-black text-black flex items-center gap-2 text-lg z-10">
              <span className="text-3xl bg-white rounded-xl border-2 border-black p-1 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">{roomState.players[roomState.currentDrawerId]?.avatar}</span>
              <span className="bg-white/70 px-3 py-1 rounded-xl border-2 border-black">{roomState.players[roomState.currentDrawerId]?.name} מצייר/ת...</span>
            </div>
            
            {roomState.status === 'playing' && (
              <div className="text-2xl font-black tracking-widest text-black bg-white px-6 py-2 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] z-10">
                {isDrawer ? roomState.currentWord : roomState.currentWord.replace(/./g, '_ ')}
              </div>
            )}
          </div>

          {/* Canvas */}
          <div className="flex-1 relative bg-white touch-none">
            {roomState.status === 'results' && (
              <div className="absolute inset-0 z-10 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-300">
                <div className="text-3xl font-black text-black mb-2 drop-shadow-[1px_1px_0px_rgba(255,255,255,1)]">המילה הייתה:</div>
                <div className="text-7xl font-black text-[#93c5fd] mb-8 drop-shadow-[4px_4px_0px_rgba(0,0,0,1)]">{roomState.currentWord}</div>
                {roomState.currentDrawerId === '' && (
                  <div className="text-4xl font-black text-black bg-[#fde68a] px-10 py-6 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] animate-bounce">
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
            <div className="p-4 bg-[#aadef0] border-t-4 border-black flex flex-wrap items-center justify-between gap-4 relative overflow-hidden">
              <div className="absolute top-2 left-2 w-1/4 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <div className="flex gap-2 flex-wrap z-10">
                {['#0f172a', '#ef4444', '#3b82f6', '#22c55e', '#eab308', '#ffffff'].map(color => (
                  <button
                    key={color}
                    onClick={() => setDrawColor(color)}
                    className={`w-12 h-12 rounded-full border-4 transition-transform hover:scale-110 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] ${drawColor === color ? 'border-white scale-110 ring-4 ring-black' : 'border-black'}`}
                    style={{ backgroundColor: color }}
                  >
                    {color === '#ffffff' && <i className="fa-solid fa-eraser text-black text-xl"></i>}
                  </button>
                ))}
              </div>
              
              <div className="flex items-center gap-4 flex-wrap w-full md:w-auto justify-between md:justify-end z-10">
                <div className="bg-white px-4 py-2 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] flex items-center">
                  <input 
                    type="range" 
                    min="2" max="20" 
                    value={drawWidth} 
                    onChange={(e) => setDrawWidth(Number(e.target.value))}
                    className="w-24 accent-black"
                  />
                </div>
                <div className="flex gap-2">
                  <button onClick={clearCanvas} className="bg-white text-black px-6 py-3 rounded-2xl font-black border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all">
                    נקה
                  </button>
                  <button onClick={finishRound} className="bg-[#fca5a5] text-black px-6 py-3 rounded-2xl font-black border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all">
                    סיים סיבוב
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Chat / Guesses Section */}
        <div className="w-full md:w-80 bg-white rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] flex flex-col h-40 md:h-auto overflow-hidden relative">
          <div className="p-4 border-b-4 border-black font-black text-black bg-[#93c5fd] text-xl relative overflow-hidden">
            <div className="absolute top-2 left-2 w-1/3 h-2 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <span className="relative z-10">ניחושים</span>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-white">
            {Object.values(roomState.chat || {}).map((msg: any, i) => (
              <div key={i} className={`px-4 py-2 rounded-2xl text-sm font-bold border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] ${msg.isCorrect ? 'bg-[#6ee7b7] text-black' : 'bg-white text-black'}`}>
                <span className="font-black bg-white/50 px-2 rounded-lg border border-black/20 ml-2">{msg.userName}:</span>
                {msg.text}
              </div>
            ))}
          </div>

          {!isDrawer && roomState.status === 'playing' && !roomState.correctGuessers?.[currentUser.id] && (
            <form onSubmit={submitGuess} className="p-4 border-t-4 border-black bg-[#fde68a] flex gap-2 relative overflow-hidden">
              <div className="absolute top-2 left-2 w-1/4 h-2 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <input
                type="text"
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder="הקלד ניחוש..."
                className="flex-1 bg-white border-4 border-black rounded-2xl px-4 py-2 focus:outline-none focus:ring-4 focus:ring-black/20 font-bold text-black z-10"
              />
              <button type="submit" className="bg-[#6ee7b7] text-black w-12 h-12 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] flex items-center justify-center hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all z-10">
                <i className="fa-solid fa-paper-plane text-xl"></i>
              </button>
            </form>
          )}
          
          {roomState.correctGuessers?.[currentUser.id] && (
            <div className="p-4 border-t-4 border-black bg-[#6ee7b7] text-black font-black text-center text-xl relative overflow-hidden">
              <div className="absolute top-2 left-2 w-1/4 h-2 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <span className="relative z-10">ניחשת נכון! ✅</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
