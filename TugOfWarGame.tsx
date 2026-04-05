import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ref, set, update, onValue, remove, get } from 'firebase/database';
import { db } from './firebase';
import { User } from './types';

interface TugOfWarGameProps {
  t: (key: string) => string;
  onBack: () => void;
  currentUser: User;
}

type Mode = 'menu' | 'local' | 'online_lobby' | 'online_playing';

interface Room {
  id: string;
  hostId: string;
  hostName: string;
  hostColor: string;
  guestId?: string;
  guestName?: string;
  guestColor?: string;
  status: 'waiting' | 'playing' | 'finished';
  p1Taps: number;
  p2Taps: number;
  winner?: 'p1' | 'p2' | null;
}

const MAX_PULL = 100;
const PULL_STEP = 5;

export default function TugOfWarGame({ t, onBack, currentUser }: TugOfWarGameProps) {
  const [mode, setMode] = useState<Mode>('menu');
  
  // Local state
  const [localRopePos, setLocalRopePos] = useState(0);
  const [localWinner, setLocalWinner] = useState<'p1' | 'p2' | null>(null);
  
  // Online state
  const [rooms, setRooms] = useState<Record<string, Room>>({});
  const [roomId, setRoomId] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [roomState, setRoomState] = useState<Room | null>(null);
  
  // Audio refs
  const tapSoundRef = useRef<HTMLAudioElement | null>(null);
  const winSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    tapSoundRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3');
    tapSoundRef.current.volume = 0.2;
    winSoundRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3');
  }, []);

  const playTapSound = () => {
    if (tapSoundRef.current) {
      tapSoundRef.current.currentTime = 0;
      tapSoundRef.current.play().catch(e => console.log('Audio play failed:', e));
    }
  };

  const playWinSound = () => {
    if (winSoundRef.current) {
      winSoundRef.current.currentTime = 0;
      winSoundRef.current.play().catch(e => console.log('Audio play failed:', e));
    }
  };

  // --- Local Mode Logic ---
  const handleLocalTap = (player: 'p1' | 'p2') => {
    if (localWinner) return;
    playTapSound();
    
    setLocalRopePos(prev => {
      const newPos = player === 'p1' ? prev - PULL_STEP : prev + PULL_STEP;
      if (newPos <= -MAX_PULL) {
        setLocalWinner('p1');
        playWinSound();
        return -MAX_PULL;
      }
      if (newPos >= MAX_PULL) {
        setLocalWinner('p2');
        playWinSound();
        return MAX_PULL;
      }
      return newPos;
    });
  };

  const resetLocal = () => {
    setLocalRopePos(0);
    setLocalWinner(null);
  };

  // --- Online Mode Logic ---
  useEffect(() => {
    if (mode === 'online_lobby') {
      const roomsRef = ref(db, 'tugOfWar/rooms');
      const unsubscribe = onValue(roomsRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setRooms(data);
        } else {
          setRooms({});
        }
      }, (error) => {
        console.error("Error fetching rooms:", error);
      });
      return () => unsubscribe();
    }
  }, [mode]);

  useEffect(() => {
    if ((mode === 'online_lobby' || mode === 'online_playing') && roomId) {
      const roomRef = ref(db, `tugOfWar/rooms/${roomId}`);
      const unsubscribe = onValue(roomRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setRoomState(data);
          if (data.status === 'playing' && mode === 'online_lobby') {
            setMode('online_playing');
          }
          if (data.winner && !roomState?.winner) {
            playWinSound();
          }
        } else {
          // Room deleted
          setRoomId(null);
          setRoomState(null);
          setMode('online_lobby');
        }
      }, (error) => {
        console.error("Error fetching room state:", error);
      });
      return () => unsubscribe();
    }
  }, [mode, roomId, roomState?.winner]);

  // Clean up on unmount or back
  useEffect(() => {
    return () => {
      if (roomId && isHost) {
        remove(ref(db, `tugOfWar/rooms/${roomId}`));
      } else if (roomId && !isHost) {
        // Guest leaves
        const roomRef = ref(db, `tugOfWar/rooms/${roomId}`);
        get(roomRef).then((snapshot) => {
          if (snapshot.exists() && snapshot.val().guestId === currentUser.id) {
            update(roomRef, {
              guestId: null,
              guestName: null,
              guestColor: null,
              status: 'waiting'
            });
          }
        });
      }
    };
  }, [roomId, isHost, currentUser.id]);

  const createRoom = async () => {
    const newRoomId = `room_${Date.now()}`;
    const newRoom: Room = {
      id: newRoomId,
      hostId: currentUser.id,
      hostName: currentUser.name,
      hostColor: currentUser.color,
      status: 'waiting',
      p1Taps: 0,
      p2Taps: 0,
    };
    try {
      await set(ref(db, `tugOfWar/rooms/${newRoomId}`), newRoom);
      setRoomId(newRoomId);
      setIsHost(true);
    } catch (error) {
      console.error("Error creating room:", error);
      alert("שגיאת הרשאות: לא ניתן ליצור חדר. אנא ודא שחוקי ה-Firebase (Database Rules) מאפשרים כתיבה.");
    }
  };

  const joinRoom = async (id: string) => {
    const roomRef = ref(db, `tugOfWar/rooms/${id}`);
    try {
      await update(roomRef, {
        guestId: currentUser.id,
        guestName: currentUser.name,
        guestColor: currentUser.color,
        status: 'playing',
        p1Taps: 0,
        p2Taps: 0,
        winner: null
      });
      setRoomId(id);
      setIsHost(false);
      setMode('online_playing');
    } catch (error) {
      console.error("Error joining room:", error);
      alert("שגיאת הרשאות: לא ניתן להצטרף לחדר. אנא ודא שחוקי ה-Firebase (Database Rules) מאפשרים קריאה וכתיבה.");
    }
  };

  const handleOnlineTap = () => {
    if (!roomState || roomState.status !== 'playing' || roomState.winner) return;
    playTapSound();

    const roomRef = ref(db, `tugOfWar/rooms/${roomId}`);
    
    if (isHost) {
      const newTaps = (roomState.p1Taps || 0) + 1;
      const ropePos = ((roomState.p2Taps || 0) - newTaps) * PULL_STEP;
      const updates: any = { p1Taps: newTaps };
      if (ropePos <= -MAX_PULL) {
        updates.winner = 'p1';
        updates.status = 'finished';
      }
      update(roomRef, updates);
    } else {
      const newTaps = (roomState.p2Taps || 0) + 1;
      const ropePos = (newTaps - (roomState.p1Taps || 0)) * PULL_STEP;
      const updates: any = { p2Taps: newTaps };
      if (ropePos >= MAX_PULL) {
        updates.winner = 'p2';
        updates.status = 'finished';
      }
      update(roomRef, updates);
    }
  };

  const resetOnline = () => {
    if (isHost && roomId) {
      update(ref(db, `tugOfWar/rooms/${roomId}`), {
        status: 'playing',
        p1Taps: 0,
        p2Taps: 0,
        winner: null
      });
    }
  };

  const leaveRoom = () => {
    if (isHost && roomId) {
      remove(ref(db, `tugOfWar/rooms/${roomId}`));
    } else if (roomId) {
      update(ref(db, `tugOfWar/rooms/${roomId}`), {
        guestId: null,
        guestName: null,
        guestColor: null,
        status: 'waiting'
      });
    }
    setRoomId(null);
    setRoomState(null);
    setMode('online_lobby');
  };

  // --- Render Helpers ---
  const renderRope = (pos: number, isVertical: boolean = true) => {
    // pos goes from -100 to 100.
    // If vertical, -100 means UP (P1 wins), 100 means DOWN (P2 wins).
    const safePos = typeof pos === 'number' && !isNaN(pos) ? pos : 0;
    const percent = (safePos / MAX_PULL) * 50; // -50% to 50%
    
    return (
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
        {/* Center Line */}
        {isVertical ? (
          <div className="absolute w-full h-2 bg-white/30 top-1/2 -translate-y-1/2 z-0"></div>
        ) : (
          <div className="absolute h-full w-2 bg-white/30 left-1/2 -translate-x-1/2 z-0"></div>
        )}
        
        {/* The Rope */}
        <motion.div 
          className={`relative bg-[#8B4513] rounded-full border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] z-10 flex items-center justify-center
            ${isVertical ? 'w-8 h-[150%]' : 'h-8 w-[150%]'}`}
          animate={{
            y: isVertical ? `${percent}%` : 0,
            x: isVertical ? 0 : `${percent}%`
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        >
          {/* Rope Texture Lines */}
          <div className={`absolute inset-0 opacity-30 ${isVertical ? 'bg-[repeating-linear-gradient(45deg,transparent,transparent_10px,#000_10px,#000_20px)]' : 'bg-[repeating-linear-gradient(45deg,transparent,transparent_10px,#000_10px,#000_20px)]'}`}></div>
          
          {/* The Knot (Center Marker) */}
          <div className={`absolute bg-red-500 border-4 border-black rounded-full shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]
            ${isVertical ? 'w-16 h-16' : 'w-16 h-16'}`}>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-1/2 h-1/2 bg-white/30 rounded-full"></div>
            </div>
          </div>
        </motion.div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#aadef0] flex flex-col font-sans" dir="rtl">
      {/* Header */}
      <header className="p-4 flex justify-between items-center bg-white/60 backdrop-blur-sm border-b-4 border-black shadow-[0px_4px_0px_0px_rgba(0,0,0,0.8)] z-20 relative">
        <button 
          onClick={() => {
            if (mode === 'online_playing' || mode === 'online_lobby') {
              if (roomId) leaveRoom();
              setMode('menu');
            } else if (mode === 'local') {
              setMode('menu');
            } else {
              onBack();
            }
          }}
          className="bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-4 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2"
        >
          <i className="fa-solid fa-arrow-left text-xl"></i>
          <span className="hidden sm:inline">חזור</span>
        </button>
        <h1 className="text-3xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-tight">
          משיכת חבל
        </h1>
        <div className="w-24"></div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        <AnimatePresence mode="wait">
          
          {/* MENU MODE */}
          {mode === 'menu' && (
            <motion.div 
              key="menu"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-1 flex flex-col items-center justify-center p-4 gap-6"
            >
              <div className="bg-white p-8 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] max-w-md w-full text-center">
                <div className="text-8xl mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.2)]">🪢</div>
                <h2 className="text-3xl font-black mb-4">איך משחקים?</h2>
                <p className="text-xl font-bold text-gray-700 mb-8">
                  לחצו על המסך כמה שיותר מהר כדי למשוך את החבל לצד שלכם!
                </p>
                
                <div className="flex flex-col gap-4">
                  <button 
                    onClick={() => { resetLocal(); setMode('local'); }}
                    className="w-full bg-[#fde68a] border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-6 py-4 rounded-2xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-3 text-2xl"
                  >
                    <i className="fa-solid fa-users text-3xl"></i>
                    משחק מקומי (2 שחקנים)
                  </button>
                  <button 
                    onClick={() => setMode('online_lobby')}
                    className="w-full bg-[#93c5fd] border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-6 py-4 rounded-2xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-3 text-2xl"
                  >
                    <i className="fa-solid fa-globe text-3xl"></i>
                    משחק אונליין
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* LOCAL MODE */}
          {mode === 'local' && (
            <motion.div 
              key="local"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col relative"
            >
              {/* Player 1 (Top) */}
              <button 
                className="flex-1 bg-red-400 relative active:bg-red-500 transition-colors touch-none"
                onClick={() => handleLocalTap('p1')}
                disabled={!!localWinner}
              >
                <div className="absolute inset-0 flex items-center justify-center opacity-50">
                  <span className="text-6xl font-black text-white rotate-180 drop-shadow-md">TAP!</span>
                </div>
              </button>

              {/* Player 2 (Bottom) */}
              <button 
                className="flex-1 bg-blue-400 relative active:bg-blue-500 transition-colors touch-none"
                onClick={() => handleLocalTap('p2')}
                disabled={!!localWinner}
              >
                <div className="absolute inset-0 flex items-center justify-center opacity-50">
                  <span className="text-6xl font-black text-white drop-shadow-md">TAP!</span>
                </div>
              </button>

              {/* Rope */}
              {renderRope(localRopePos, true)}

              {/* Winner Overlay */}
              {localWinner && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-30 p-4">
                  <motion.div 
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="bg-white p-8 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-center max-w-sm w-full"
                  >
                    <i className="fa-solid fa-trophy text-6xl text-yellow-400 mb-4 drop-shadow-md"></i>
                    <h2 className="text-4xl font-black mb-6">
                      שחקן {localWinner === 'p1' ? '1 (אדום)' : '2 (כחול)'} ניצח!
                    </h2>
                    <button 
                      onClick={resetLocal}
                      className="w-full bg-green-400 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-6 py-4 rounded-2xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all text-2xl"
                    >
                      שחק שוב
                    </button>
                  </motion.div>
                </div>
              )}
            </motion.div>
          )}

          {/* ONLINE LOBBY */}
          {mode === 'online_lobby' && (
            <motion.div 
              key="online_lobby"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex-1 p-4 max-w-4xl mx-auto w-full flex flex-col gap-6"
            >
              <div className="bg-white p-6 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-3xl font-black">חדרי משחק</h2>
                  {!roomId && (
                    <button 
                      onClick={createRoom}
                      className="bg-green-400 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-4 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2"
                    >
                      <i className="fa-solid fa-plus text-xl"></i>
                      צור חדר
                    </button>
                  )}
                </div>

                {roomId && roomState ? (
                  <div className="bg-yellow-100 p-6 rounded-2xl border-4 border-black text-center">
                    <h3 className="text-2xl font-black mb-4">החדר שלך</h3>
                    <div className="flex justify-center items-center gap-8 mb-6">
                      <div className="flex flex-col items-center">
                        <div className={`w-16 h-16 rounded-2xl ${roomState.hostColor} border-4 border-black mb-2`}></div>
                        <span className="font-bold">{roomState.hostName}</span>
                      </div>
                      <div className="text-4xl font-black">VS</div>
                      <div className="flex flex-col items-center">
                        {roomState.guestId ? (
                          <>
                            <div className={`w-16 h-16 rounded-2xl ${roomState.guestColor} border-4 border-black mb-2`}></div>
                            <span className="font-bold">{roomState.guestName}</span>
                          </>
                        ) : (
                          <>
                            <div className="w-16 h-16 rounded-2xl bg-gray-200 border-4 border-dashed border-gray-400 mb-2 flex items-center justify-center">
                              <span className="text-gray-400 text-2xl">?</span>
                            </div>
                            <span className="font-bold text-gray-500">ממתין...</span>
                          </>
                        )}
                      </div>
                    </div>
                    {isHost && roomState.guestId && (
                      <button 
                        onClick={() => update(ref(db, `tugOfWar/rooms/${roomId}`), { status: 'playing' })}
                        className="bg-blue-400 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-8 py-3 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all text-xl"
                      >
                        התחל משחק!
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {(Object.values(rooms) as Room[]).filter((r) => r.status === 'waiting').length === 0 ? (
                      <div className="text-center py-12 text-gray-500 font-bold text-xl">
                        אין חדרים פנויים כרגע. צור חדר חדש!
                      </div>
                    ) : (
                      Object.entries(rooms)
                        .filter(([_, r]) => (r as Room).status === 'waiting')
                        .map(([id, r]) => {
                          const room = r as Room;
                          return (
                          <div key={id} className="flex items-center justify-between bg-gray-50 p-4 rounded-2xl border-4 border-black">
                            <div className="flex items-center gap-4">
                              <div className={`w-12 h-12 rounded-xl ${room.hostColor} border-2 border-black`}></div>
                              <span className="text-xl font-bold">החדר של {room.hostName}</span>
                            </div>
                            <button 
                              onClick={() => joinRoom(id)}
                              className="bg-blue-400 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-6 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2"
                            >
                              <i className="fa-solid fa-right-to-bracket text-xl"></i>
                              הצטרף
                            </button>
                          </div>
                        )})
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ONLINE PLAYING */}
          {mode === 'online_playing' && roomState && (
            <motion.div 
              key="online_playing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col relative"
            >
              {/* Opponent Area (Top) - Visual only */}
              <div className={`flex-1 ${isHost ? roomState.guestColor : roomState.hostColor} relative opacity-80`}>
                <div className="absolute inset-0 flex flex-col items-center justify-center opacity-50 rotate-180">
                  <span className="text-4xl font-black text-white drop-shadow-md mb-2">
                    {isHost ? roomState.guestName : roomState.hostName}
                  </span>
                  <span className="text-2xl font-bold text-white">מושך...</span>
                </div>
              </div>

              {/* My Area (Bottom) - Tappable */}
              <button 
                className={`flex-1 ${isHost ? roomState.hostColor : roomState.guestColor} relative active:brightness-90 transition-all touch-none`}
                onClick={handleOnlineTap}
                disabled={!!roomState.winner}
              >
                <div className="absolute inset-0 flex flex-col items-center justify-center opacity-80">
                  <span className="text-6xl font-black text-white drop-shadow-md mb-2">TAP!</span>
                  <span className="text-2xl font-bold text-white">
                    {isHost ? roomState.hostName : roomState.guestName} (אתה)
                  </span>
                </div>
              </button>

              {/* Rope */}
              {renderRope(((roomState.p2Taps || 0) - (roomState.p1Taps || 0)) * PULL_STEP, true)}

              {/* Winner Overlay */}
              {roomState.winner && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-30 p-4">
                  <motion.div 
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="bg-white p-8 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-center max-w-sm w-full"
                  >
                    <i className="fa-solid fa-trophy text-6xl text-yellow-400 mb-4 drop-shadow-md"></i>
                    <h2 className="text-4xl font-black mb-6">
                      {roomState.winner === 'p1' ? roomState.hostName : roomState.guestName} ניצח!
                    </h2>
                    {isHost ? (
                      <button 
                        onClick={resetOnline}
                        className="w-full bg-green-400 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-6 py-4 rounded-2xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all text-2xl"
                      >
                        שחק שוב
                      </button>
                    ) : (
                      <p className="text-xl font-bold text-gray-600">
                        ממתין שהמארח יתחיל משחק חדש...
                      </p>
                    )}
                  </motion.div>
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}
