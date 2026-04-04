import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from './types';
import { db, ref, onValue, set, update, remove, get, runTransaction } from './firebase';

interface ReactionGameProps {
  t: (key: string) => string;
  onBack: () => void;
  currentUser: User;
}

interface ReactionPlayer {
  id: string;
  name: string;
  avatar: string;
  color: string;
  score: number;
}

interface ReactionRoom {
  id: string;
  hostId: string;
  hostName: string;
  status: 'waiting' | 'playing';
  players: Record<string, ReactionPlayer>;
  gameState: {
    state: 'waiting' | 'get_ready' | 'go' | 'round_over';
    winnerId: string | null;
    winningTime: number | null;
    falseStarts: Record<string, boolean>;
  };
}

export default function ReactionGame({ t, onBack, currentUser }: ReactionGameProps) {
  const [mode, setMode] = useState<'menu' | 'single' | 'multi-menu' | 'multi-room'>('menu');
  
  // Single Player State
  const [singleState, setSingleState] = useState<'idle' | 'get_ready' | 'go' | 'result' | 'false_start'>('idle');
  const [singleReactionTime, setSingleReactionTime] = useState<number | null>(null);
  const [singleBestTime, setSingleBestTime] = useState<number | null>(null);
  const singleTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const singleGoTimeRef = useRef<number>(0);

  // Multiplayer State
  const [activeRooms, setActiveRooms] = useState<ReactionRoom[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [localGoTime, setLocalGoTime] = useState<number>(0);
  
  const roomState = roomId ? activeRooms.find(r => r.id === roomId) || null : null;
  const hostTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Handle join from lobby
  useEffect(() => {
    const joinRoomId = window.history.state?.joinRoomId;
    if (joinRoomId && mode !== 'multi-room') {
      joinRoom(joinRoomId);
      window.history.replaceState({ game: 'reaction' }, '', '#reaction');
    }
  }, [mode]);

  // Listen to rooms
  useEffect(() => {
    const roomsRef = ref(db, 'reaction/rooms');
    const unsubscribe = onValue(roomsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const roomsList = Object.keys(data).map(key => ({
          id: key,
          ...data[key]
        }));
        setActiveRooms(roomsList);
        
        if (roomId) {
          const currentRoom = roomsList.find(r => r.id === roomId);
          if (!currentRoom) {
            setRoomId(null);
            setMode('multi-menu');
          } else {
            // Track when 'go' state starts locally
            if (currentRoom.gameState.state === 'go' && localGoTime === 0) {
              setLocalGoTime(Date.now());
            } else if (currentRoom.gameState.state !== 'go') {
              setLocalGoTime(0);
            }
          }
        }
      } else {
        setActiveRooms([]);
        if (roomId) {
          setRoomId(null);
          setMode('multi-menu');
        }
      }
    });
    return () => unsubscribe();
  }, [roomId, localGoTime]);

  // Cleanup timeouts
  useEffect(() => {
    return () => {
      if (singleTimeoutRef.current) clearTimeout(singleTimeoutRef.current);
      if (hostTimeoutRef.current) clearTimeout(hostTimeoutRef.current);
    };
  }, []);

  // --- Single Player Logic ---
  const startSingleRound = () => {
    setSingleState('get_ready');
    setSingleReactionTime(null);
    
    const delay = Math.floor(Math.random() * 3000) + 2000; // 2 to 5 seconds
    
    if (singleTimeoutRef.current) clearTimeout(singleTimeoutRef.current);
    
    singleTimeoutRef.current = setTimeout(() => {
      setSingleState('go');
      singleGoTimeRef.current = Date.now();
    }, delay);
  };

  const handleSingleClick = () => {
    if (singleState === 'get_ready') {
      if (singleTimeoutRef.current) clearTimeout(singleTimeoutRef.current);
      setSingleState('false_start');
    } else if (singleState === 'go') {
      const reaction = Date.now() - singleGoTimeRef.current;
      setSingleReactionTime(reaction);
      setSingleState('result');
      if (!singleBestTime || reaction < singleBestTime) {
        setSingleBestTime(reaction);
      }
    }
  };

  // --- Multiplayer Logic ---
  const createRoom = async () => {
    try {
      const newRoomId = Math.random().toString(36).substring(2, 8);
      
      const newRoom: ReactionRoom = {
        id: newRoomId,
        hostId: currentUser.id,
        hostName: currentUser.name,
        status: 'waiting',
        players: {
          [currentUser.id]: {
            id: currentUser.id,
            name: currentUser.name,
            avatar: currentUser.avatar,
            color: currentUser.color,
            score: 0
          }
        },
        gameState: {
          state: 'waiting',
          winnerId: null,
          winningTime: null,
          falseStarts: {}
        }
      };

      await set(ref(db, `reaction/rooms/${newRoomId}`), newRoom);
      setRoomId(newRoomId);
      setMode('multi-room');
    } catch (error) {
      console.error("Error creating room:", error);
      alert("שגיאת הרשאות: לא ניתן ליצור חדר. אנא ודא שחוקי ה-Firebase (Database Rules) מאפשרים כתיבה.");
    }
  };

  const joinRoom = async (id: string) => {
    try {
      const roomRef = ref(db, `reaction/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'waiting') return;

      await update(ref(db, `reaction/rooms/${id}/players/${currentUser.id}`), {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        color: currentUser.color,
        score: 0
      });
      setRoomId(id);
      setMode('multi-room');
    } catch (error: any) {
      console.error("Error joining room:", error);
    }
  };

  const leaveRoom = async () => {
    if (!roomId || !roomState) {
      setMode('menu');
      return;
    }

    if (roomState.hostId === currentUser.id) {
      await remove(ref(db, `reaction/rooms/${roomId}`));
    } else {
      const updates: any = {};
      updates[`players/${currentUser.id}`] = null;
      await update(ref(db, `reaction/rooms/${roomId}`), updates);
    }

    setRoomId(null);
    setMode('menu');
  };

  const startMultiplayerGame = async () => {
    if (!roomId || roomState?.hostId !== currentUser.id) return;
    
    await update(ref(db, `reaction/rooms/${roomId}`), {
      status: 'playing',
      'gameState/state': 'waiting',
      'gameState/winnerId': null,
      'gameState/winningTime': null,
      'gameState/falseStarts': {}
    });
  };

  const startMultiplayerRound = async () => {
    if (!roomId || roomState?.hostId !== currentUser.id) return;

    await update(ref(db, `reaction/rooms/${roomId}/gameState`), {
      state: 'get_ready',
      winnerId: null,
      winningTime: null,
      falseStarts: {}
    });

    const delay = Math.floor(Math.random() * 3000) + 2000; // 2 to 5 seconds
    
    if (hostTimeoutRef.current) clearTimeout(hostTimeoutRef.current);
    
    hostTimeoutRef.current = setTimeout(async () => {
      // Check if room still exists and we are still in get_ready
      const snapshot = await get(ref(db, `reaction/rooms/${roomId}/gameState/state`));
      if (snapshot.val() === 'get_ready') {
        await update(ref(db, `reaction/rooms/${roomId}/gameState`), {
          state: 'go'
        });
      }
    }, delay);
  };

  const handleMultiClick = async () => {
    if (!roomId || !roomState) return;
    
    const state = roomState.gameState.state;
    const isFalseStart = roomState.gameState.falseStarts?.[currentUser.id];

    if (isFalseStart) return; // Already false started

    if (state === 'get_ready') {
      await set(ref(db, `reaction/rooms/${roomId}/gameState/falseStarts/${currentUser.id}`), true);
    } else if (state === 'go') {
      const reactionTime = Date.now() - localGoTime;
      
      const roomRef = ref(db, `reaction/rooms/${roomId}`);
      runTransaction(roomRef, (room) => {
        if (room && room.gameState && room.gameState.state === 'go' && !room.gameState.winnerId) {
          room.gameState.winnerId = currentUser.id;
          room.gameState.winningTime = reactionTime;
          room.gameState.state = 'round_over';
          if (room.players[currentUser.id]) {
            room.players[currentUser.id].score = (room.players[currentUser.id].score || 0) + 1;
          }
        }
        return room;
      });
    }
  };

  // --- Renderers ---
  if (mode === 'menu') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={onBack} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-arrow-right"></i> {t('backToGames')}
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">משחק תגובה</h2>
          <div className="w-20"></div>
        </header>
        
        <div className="bg-white p-8 md:p-12 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-md w-full text-center relative">
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 text-6xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)] rotate-12">
            <i className="fa-solid fa-bolt text-yellow-400"></i>
          </div>
          <p className="text-black font-black mb-8 text-2xl mt-4">איך תרצו לשחק?</p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={() => setMode('single')}
              className="w-full bg-[#fde68a] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex items-center justify-center gap-3 text-xl relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <i className="fa-solid fa-stopwatch text-2xl group-hover:rotate-12 transition-transform"></i> אימון אישי
            </button>
            <button 
              onClick={() => setMode('multi-menu')}
              className="w-full bg-[#6ee7b7] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex items-center justify-center gap-3 text-xl relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <i className="fa-solid fa-users text-2xl group-hover:scale-110 transition-transform"></i> משחק מרובה משתתפים
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'multi-menu') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={() => setMode('menu')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-arrow-right"></i> חזור
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">חדרי משחק</h2>
          <div className="w-20"></div>
        </header>

        <div className="w-full max-w-2xl">
          <button 
            onClick={createRoom}
            className="w-full bg-[#93c5fd] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all mb-8 flex items-center justify-center gap-2 text-xl relative overflow-hidden group"
          >
            <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
            <i className="fa-solid fa-plus group-hover:rotate-90 transition-transform"></i> צור חדר חדש
          </button>

          <div className="space-y-4">
            <h3 className="text-2xl font-black text-black mb-4 drop-shadow-[1px_1px_0px_rgba(255,255,255,1)]">חדרים פתוחים:</h3>
            {activeRooms.filter(r => r.status === 'waiting').length === 0 ? (
              <div className="bg-white p-8 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] text-center text-black font-bold text-lg">
                אין חדרים פתוחים כרגע. צור חדר חדש כדי להתחיל!
              </div>
            ) : (
              activeRooms.filter(r => r.status === 'waiting').map((room, index) => {
                const colors = ['bg-[#fde68a]', 'bg-[#93c5fd]', 'bg-[#6ee7b7]', 'bg-[#fca5a5]'];
                const bgColor = colors[index % colors.length];
                return (
                  <div key={room.id} className={`${bgColor} p-4 md:p-6 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] flex justify-between items-center relative overflow-hidden`}>
                    <div className="absolute top-2 left-2 w-1/4 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
                    <div>
                      <span className="font-black text-black text-xl bg-white/70 px-2 py-1 rounded-lg border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">החדר של {room.hostName}</span>
                      <div className="text-sm text-black/80 font-bold mt-3 bg-white/50 px-3 py-1 rounded-xl border-2 border-black inline-block">
                        <i className="fa-solid fa-users ml-1"></i> {Object.keys(room.players || {}).length} שחקנים
                      </div>
                    </div>
                    <button 
                      onClick={() => joinRoom(room.id)}
                      className="bg-white text-black px-6 py-3 rounded-xl font-black border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all"
                    >
                      הצטרף
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'multi-room') {
    if (!roomState) {
      return (
        <div className="min-h-screen bg-[#aadef0] flex items-center justify-center">
          <div className="animate-spin text-6xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">⏳</div>
        </div>
      );
    }

    if (roomState.status === 'waiting') {
      return (
        <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
          <header className="flex justify-between items-center mb-8 w-full max-w-2xl bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
            <button onClick={leaveRoom} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
              <i className="fa-solid fa-sign-out-alt"></i> עזוב חדר
            </button>
            <h2 className="text-2xl md:text-3xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">החדר של {roomState.hostName}</h2>
            <div className="w-20"></div>
          </header>

          <div className="bg-white p-8 md:p-12 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-2xl w-full">
            <h3 className="text-2xl font-black text-black mb-8 text-center border-b-4 border-black pb-4">שחקנים בחדר ({Object.keys(roomState.players).length})</h3>
            
            <div className="flex flex-wrap justify-center gap-6 mb-12">
              {(Object.values(roomState.players) as any[]).map(p => (
                <div key={p.id} className="flex flex-col items-center gap-3 bg-[#fde68a] p-4 rounded-3xl min-w-[120px] border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 transition-transform">
                  <div className={`w-20 h-20 rounded-2xl ${p.color} flex items-center justify-center text-4xl border-4 border-black shadow-[inset_2px_2px_0px_rgba(255,255,255,0.4)]`}>
                    {p.avatar}
                  </div>
                  <span className="font-black text-black text-lg mt-2">{p.name}</span>
                  {p.id === roomState.hostId && <span className="text-xs bg-white text-black px-2 py-1 rounded-lg font-black border-2 border-black">מארח</span>}
                </div>
              ))}
            </div>

            {roomState.hostId === currentUser.id ? (
              <button 
                onClick={startMultiplayerGame}
                disabled={Object.keys(roomState.players).length < 2}
                className="w-full bg-[#6ee7b7] disabled:bg-slate-300 disabled:text-slate-500 text-black font-black py-5 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] disabled:hover:translate-y-0 disabled:hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] transition-all text-2xl relative overflow-hidden group"
              >
                <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
                {Object.keys(roomState.players).length < 2 ? 'ממתין לעוד שחקנים...' : 'התחל משחק!'}
              </button>
            ) : (
              <div className="text-center p-6 bg-white/70 text-black border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] rounded-2xl font-black text-xl animate-pulse">
                ממתין שהמארח יתחיל את המשחק...
              </div>
            )}
          </div>
        </div>
      );
    }

    // Playing state
    const gameState = roomState.gameState;
    const isFalseStart = gameState.falseStarts?.[currentUser.id];
    
    let bgColor = 'bg-white';
    let message = '';
    let subMessage = '';
    let canClick = false;

    if (gameState.state === 'waiting') {
      bgColor = 'bg-gray-200';
      message = 'מוכנים?';
      subMessage = roomState.hostId === currentUser.id ? 'לחץ כדי להתחיל את הסיבוב' : 'ממתין למארח...';
    } else if (gameState.state === 'get_ready') {
      bgColor = 'bg-red-500';
      message = 'היכון...';
      subMessage = 'חכה לירוק!';
      canClick = true;
    } else if (gameState.state === 'go') {
      bgColor = 'bg-green-500';
      message = 'לחץ עכשיו!!!';
      subMessage = '';
      canClick = true;
    } else if (gameState.state === 'round_over') {
      bgColor = 'bg-blue-400';
      const winner = roomState.players[gameState.winnerId!];
      message = winner?.id === currentUser.id ? 'ניצחת!' : `${winner?.name} ניצח!`;
      subMessage = `זמן תגובה: ${gameState.winningTime}ms`;
    }

    if (isFalseStart && gameState.state !== 'round_over') {
      bgColor = 'bg-gray-400';
      message = 'מוקדם מדי!';
      subMessage = 'פסלת את עצמך לסיבוב זה';
      canClick = false;
    }

    return (
      <div className="min-h-screen bg-[#aadef0] flex flex-col" dir="rtl">
        <header className="flex justify-between items-center p-4 bg-white/60 backdrop-blur-sm border-b-4 border-black shadow-[0_4px_0px_0px_rgba(0,0,0,0.8)] z-10">
          <button onClick={leaveRoom} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-sign-out-alt"></i> עזוב
          </button>
          
          <div className="flex flex-wrap gap-2 justify-end">
            {(Object.values(roomState.players) as any[]).sort((a, b) => b.score - a.score).map(p => (
              <div key={p.id} className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
                <span className="text-xl">{p.avatar}</span>
                <span className="text-sm font-black text-black">{p.name}</span>
                <span className="text-sm font-black bg-[#fde68a] px-2 py-0.5 rounded-lg border-2 border-black">{p.score}</span>
              </div>
            ))}
          </div>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center p-4">
          <motion.div 
            className={`w-full max-w-2xl aspect-square md:aspect-video rounded-[3rem] border-[8px] border-black shadow-[12px_12px_0px_0px_rgba(0,0,0,0.8)] flex flex-col items-center justify-center cursor-pointer transition-colors duration-200 relative overflow-hidden ${bgColor}`}
            onClick={() => {
              if (canClick) handleMultiClick();
            }}
            whileTap={canClick ? { scale: 0.95 } : {}}
          >
            <div className="absolute top-4 left-4 w-1/3 h-6 bg-white/30 rounded-full rotate-[-15deg]"></div>
            
            <AnimatePresence mode="wait">
              <motion.div
                key={gameState.state + (isFalseStart ? 'false' : '')}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 1.5, opacity: 0 }}
                className="text-center z-10"
              >
                <h2 className="text-5xl md:text-8xl font-black text-white drop-shadow-[4px_4px_0px_rgba(0,0,0,1)] mb-4" style={{ WebkitTextStroke: '2px black' }}>
                  {message}
                </h2>
                {subMessage && (
                  <p className="text-2xl md:text-4xl font-black text-white drop-shadow-[2px_2px_0px_rgba(0,0,0,1)]" style={{ WebkitTextStroke: '1px black' }}>
                    {subMessage}
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {gameState.state === 'waiting' && roomState.hostId === currentUser.id && (
            <button 
              onClick={startMultiplayerRound}
              className="mt-8 bg-[#fde68a] text-black font-black px-8 py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all text-2xl"
            >
              התחל סיבוב
            </button>
          )}

          {gameState.state === 'round_over' && roomState.hostId === currentUser.id && (
            <button 
              onClick={startMultiplayerRound}
              className="mt-8 bg-[#6ee7b7] text-black font-black px-8 py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all text-2xl"
            >
              סיבוב הבא
            </button>
          )}
        </div>
      </div>
    );
  }

  // --- Single Player Render ---
  let singleBgColor = 'bg-white';
  let singleMessage = '';
  let singleSubMessage = '';

  if (singleState === 'idle') {
    singleBgColor = 'bg-gray-200';
    singleMessage = 'מוכן?';
    singleSubMessage = 'לחץ כדי להתחיל';
  } else if (singleState === 'get_ready') {
    singleBgColor = 'bg-red-500';
    singleMessage = 'היכון...';
    singleSubMessage = 'חכה לירוק!';
  } else if (singleState === 'go') {
    singleBgColor = 'bg-green-500';
    singleMessage = 'לחץ עכשיו!!!';
  } else if (singleState === 'result') {
    singleBgColor = 'bg-blue-400';
    singleMessage = `${singleReactionTime}ms`;
    singleSubMessage = 'לחץ כדי לנסות שוב';
  } else if (singleState === 'false_start') {
    singleBgColor = 'bg-gray-400';
    singleMessage = 'מוקדם מדי!';
    singleSubMessage = 'לחץ כדי לנסות שוב';
  }

  return (
    <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
      <header className="flex justify-between items-center mb-8 w-full max-w-2xl bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
        <button onClick={() => setMode('menu')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור לתפריט
        </button>
        <div className="flex gap-2">
          {singleBestTime && (
            <div className="bg-[#fde68a] px-4 py-2 rounded-xl text-black font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
              שיא אישי: {singleBestTime}ms
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 w-full max-w-2xl flex flex-col items-center justify-center">
        <motion.div 
          className={`w-full aspect-square md:aspect-video rounded-[3rem] border-[8px] border-black shadow-[12px_12px_0px_0px_rgba(0,0,0,0.8)] flex flex-col items-center justify-center cursor-pointer transition-colors duration-200 relative overflow-hidden ${singleBgColor}`}
          onClick={() => {
            if (singleState === 'idle' || singleState === 'result' || singleState === 'false_start') {
              startSingleRound();
            } else {
              handleSingleClick();
            }
          }}
          whileTap={{ scale: 0.95 }}
        >
          <div className="absolute top-4 left-4 w-1/3 h-6 bg-white/30 rounded-full rotate-[-15deg]"></div>
          
          <AnimatePresence mode="wait">
            <motion.div
              key={singleState}
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.5, opacity: 0 }}
              className="text-center z-10"
            >
              <h2 className="text-5xl md:text-8xl font-black text-white drop-shadow-[4px_4px_0px_rgba(0,0,0,1)] mb-4" style={{ WebkitTextStroke: '2px black' }}>
                {singleMessage}
              </h2>
              {singleSubMessage && (
                <p className="text-2xl md:text-4xl font-black text-white drop-shadow-[2px_2px_0px_rgba(0,0,0,1)]" style={{ WebkitTextStroke: '1px black' }}>
                  {singleSubMessage}
                </p>
              )}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
