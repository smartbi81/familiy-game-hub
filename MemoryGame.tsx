import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User } from './types';
import { db, ref, onValue, set, update, remove } from './firebase';

interface MemoryGameProps {
  t: (key: string) => string;
  onBack: () => void;
  onScoreFinish?: (score: number) => void;
  currentUser: User;
}

interface Card {
  id: number;
  emoji: string;
  isFlipped: boolean;
  isMatched: boolean;
}

interface MemoryPlayer {
  id: string;
  name: string;
  avatar: string;
  color: string;
  score: number;
}

interface MemoryRoom {
  id: string;
  hostId: string;
  hostName: string;
  status: 'waiting' | 'playing' | 'finished';
  players: Record<string, MemoryPlayer>;
  cards: string[];
  currentTurnId: string;
  flippedIndices: number[];
  matchedIndices: number[];
  winnerId: string | null;
}

const EMOJIS = ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼'];

export default function MemoryGame({ t, onBack, onScoreFinish, currentUser }: MemoryGameProps) {
  const [mode, setMode] = useState<'menu' | 'single' | 'multi-menu' | 'multi-room'>('menu');
  
  // Single Player State
  const [singleCards, setSingleCards] = useState<Card[]>([]);
  const [singleFlipped, setSingleFlipped] = useState<number[]>([]);
  const [singleMoves, setSingleMoves] = useState(0);
  const [singleMatches, setSingleMatches] = useState(0);
  const [singleFinished, setSingleFinished] = useState(false);
  const [singleScore, setSingleScore] = useState(0);

  // Multiplayer State
  const [activeRooms, setActiveRooms] = useState<MemoryRoom[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  
  const roomState = roomId ? activeRooms.find(r => r.id === roomId) || null : null;

  // Handle join from lobby
  useEffect(() => {
    const joinRoomId = window.history.state?.joinRoomId;
    if (joinRoomId && mode !== 'multi-room') {
      joinRoom(joinRoomId);
      window.history.replaceState({ game: 'memory' }, '', '#memory');
    }
  }, [mode]);

  // Listen to rooms
  useEffect(() => {
    const roomsRef = ref(db, 'memory/rooms');
    const unsubscribe = onValue(roomsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const roomsList = Object.keys(data).map(key => ({
          id: key,
          ...data[key]
        }));
        setActiveRooms(roomsList);
      } else {
        setActiveRooms([]);
      }
    });
    return () => unsubscribe();
  }, []);

  // Handle room deletion or kicking
  useEffect(() => {
    if (roomId && mode === 'multi-room') {
      const room = activeRooms.find(r => r.id === roomId);
      if (!room) {
        // Room was deleted
        setRoomId(null);
        setMode('multi-menu');
      }
      // Removed the kick logic here because it causes a race condition when joining
    }
  }, [activeRooms, roomId, mode]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (roomId && roomState) {
        if (roomState.hostId === currentUser.id) {
          remove(ref(db, `memory/rooms/${roomId}`));
        } else {
          remove(ref(db, `memory/rooms/${roomId}/players/${currentUser.id}`));
        }
      }
    };
  }, [roomId, roomState, currentUser.id]);

  // --- Single Player Logic ---
  const startSinglePlayer = () => {
    const shuffledEmojis = [...EMOJIS, ...EMOJIS]
      .sort(() => Math.random() - 0.5)
      .map((emoji, index) => ({
        id: index,
        emoji,
        isFlipped: false,
        isMatched: false,
      }));
    setSingleCards(shuffledEmojis);
    setSingleFlipped([]);
    setSingleMoves(0);
    setSingleMatches(0);
    setSingleFinished(false);
    setSingleScore(0);
    setMode('single');
  };

  const handleSingleCardClick = (index: number) => {
    if (singleFlipped.length === 2 || singleCards[index].isFlipped || singleCards[index].isMatched) {
      return;
    }

    const newCards = [...singleCards];
    newCards[index].isFlipped = true;
    setSingleCards(newCards);

    const newFlipped = [...singleFlipped, index];
    setSingleFlipped(newFlipped);

    if (newFlipped.length === 2) {
      setSingleMoves((prev) => prev + 1);
      const [first, second] = newFlipped;

      if (newCards[first].emoji === newCards[second].emoji) {
        setTimeout(() => {
          const matchedCards = [...newCards];
          matchedCards[first].isMatched = true;
          matchedCards[second].isMatched = true;
          setSingleCards(matchedCards);
          setSingleFlipped([]);
          setSingleMatches((prev) => prev + 1);
        }, 500);
      } else {
        setTimeout(() => {
          const resetCards = [...newCards];
          resetCards[first].isFlipped = false;
          resetCards[second].isFlipped = false;
          setSingleCards(resetCards);
          setSingleFlipped([]);
        }, 1000);
      }
    }
  };

  useEffect(() => {
    if (mode === 'single' && singleMatches === EMOJIS.length && singleMatches > 0) {
      setSingleFinished(true);
      const calculatedScore = Math.max(10, 1000 - ((singleMoves - EMOJIS.length) * 20));
      setSingleScore(calculatedScore);
      if (onScoreFinish) {
        onScoreFinish(calculatedScore);
      }
    }
  }, [singleMatches, singleMoves, mode, onScoreFinish]);

  // --- Multiplayer Logic ---
  const createRoom = async () => {
    const newRoomId = Math.random().toString(36).substring(2, 8);
    const shuffledEmojis = [...EMOJIS, ...EMOJIS].sort(() => Math.random() - 0.5);
    
    const newRoom: MemoryRoom = {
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
      cards: shuffledEmojis,
      currentTurnId: currentUser.id,
      flippedIndices: [],
      matchedIndices: [],
      winnerId: null
    };

    await set(ref(db, `memory/rooms/${newRoomId}`), newRoom);
    setRoomId(newRoomId);
    setMode('multi-room');
  };

  const joinRoom = async (id: string) => {
    const room = activeRooms.find(r => r.id === id);
    if (!room || room.status !== 'waiting') return;

    try {
      await update(ref(db, `memory/rooms/${id}/players/${currentUser.id}`), {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        color: currentUser.color,
        score: 0
      });
      setRoomId(id);
      setMode('multi-room');
    } catch (error: any) {
      console.error("Join Room Error:", error);
    }
  };

  const leaveRoom = async () => {
    if (!roomId || !roomState) {
      setMode('menu');
      return;
    }

    if (roomState.hostId === currentUser.id) {
      await remove(ref(db, `memory/rooms/${roomId}`));
    } else {
      const updates: any = {};
      updates[`players/${currentUser.id}`] = null;
      
      if (roomState.currentTurnId === currentUser.id && roomState.status === 'playing') {
        const playerIds = Object.keys(roomState.players).filter(id => id !== currentUser.id);
        if (playerIds.length > 0) {
          updates.currentTurnId = playerIds[0];
          updates.flippedIndices = [];
        }
      }
      await update(ref(db, `memory/rooms/${roomId}`), updates);
    }

    setRoomId(null);
    setMode('menu');
  };

  const startMultiplayerGame = async () => {
    if (!roomId || roomState?.hostId !== currentUser.id) return;
    
    const playerIds = Object.keys(roomState.players);
    // Randomize first turn
    const firstTurnId = playerIds[Math.floor(Math.random() * playerIds.length)];

    await update(ref(db, `memory/rooms/${roomId}`), {
      status: 'playing',
      currentTurnId: firstTurnId,
      flippedIndices: [],
      matchedIndices: [],
      winnerId: null
    });
  };

  const handleMultiCardClick = (index: number) => {
    if (!roomState || roomState.status !== 'playing') return;
    if (roomState.currentTurnId !== currentUser.id) return;
    
    const flipped = roomState.flippedIndices || [];
    const matched = roomState.matchedIndices || [];
    
    if (flipped.length >= 2) return;
    if (flipped.includes(index)) return;
    if (matched.includes(index)) return;

    const newFlipped = [...flipped, index];
    update(ref(db, `memory/rooms/${roomId}`), {
      flippedIndices: newFlipped
    });

    if (newFlipped.length === 2) {
      const [idx1, idx2] = newFlipped;
      const isMatch = roomState.cards[idx1] === roomState.cards[idx2];

      setTimeout(() => {
        if (isMatch) {
          const newMatched = [...matched, idx1, idx2];
          const myScore = (roomState.players[currentUser.id]?.score || 0) + 1;
          
          const updates: any = {
            flippedIndices: [],
            matchedIndices: newMatched,
            [`players/${currentUser.id}/score`]: myScore
          };

          if (newMatched.length === roomState.cards.length) {
            updates.status = 'finished';
            let maxScore = -1;
            let winnerId: string | null = null;
            const players = { ...roomState.players };
            players[currentUser.id].score = myScore;
            
            (Object.values(players) as any[]).forEach(p => {
              if (p.score > maxScore) {
                maxScore = p.score;
                winnerId = p.id;
              } else if (p.score === maxScore) {
                winnerId = 'tie';
              }
            });
            updates.winnerId = winnerId;
          }

          update(ref(db, `memory/rooms/${roomId}`), updates);
        } else {
          const playerIds = Object.keys(roomState.players);
          const currentIndex = playerIds.indexOf(currentUser.id);
          const nextPlayerId = playerIds[(currentIndex + 1) % playerIds.length];

          update(ref(db, `memory/rooms/${roomId}`), {
            flippedIndices: [],
            currentTurnId: nextPlayerId
          });
        }
      }, 1000);
    }
  };

  const restartMultiplayerGame = async () => {
    if (!roomId || roomState?.hostId !== currentUser.id) return;
    const shuffledEmojis = [...EMOJIS, ...EMOJIS].sort(() => Math.random() - 0.5);
    
    const updates: any = {
      status: 'playing',
      cards: shuffledEmojis,
      flippedIndices: [],
      matchedIndices: [],
      winnerId: null
    };

    // Reset scores
    Object.keys(roomState.players).forEach(pid => {
      updates[`players/${pid}/score`] = 0;
    });

    await update(ref(db, `memory/rooms/${roomId}`), updates);
  };

  // --- Renderers ---
  if (mode === 'menu') {
    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
          <button onClick={onBack} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-arrow-right"></i> {t('backToGames')}
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-slate-800">משחק זיכרון</h2>
        </header>
        
        <div className="bg-white p-8 md:p-12 rounded-[2.5rem] shadow-xl border border-slate-100 max-w-md w-full text-center">
          <div className="text-6xl mb-6">🧩</div>
          <p className="text-slate-600 mb-8 text-lg">איך תרצו לשחק?</p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={startSinglePlayer}
              className="w-full bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-bold py-4 rounded-2xl transition-all flex items-center justify-center gap-3"
            >
              <i className="fa-solid fa-user"></i> שחקן יחיד
            </button>
            <button 
              onClick={() => setMode('multi-menu')}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-3"
            >
              <i className="fa-solid fa-users"></i> משחק מרובה משתתפים
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'multi-menu') {
    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
          <button onClick={() => setMode('menu')} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-arrow-right"></i> חזור
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-slate-800">חדרי משחק</h2>
        </header>

        <div className="w-full max-w-2xl">
          <button 
            onClick={createRoom}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 transition-all mb-8 flex items-center justify-center gap-2"
          >
            <i className="fa-solid fa-plus"></i> צור חדר חדש
          </button>

          <div className="space-y-4">
            <h3 className="text-xl font-bold text-slate-700 mb-4">חדרים פתוחים:</h3>
            {activeRooms.filter(r => r.status === 'waiting').length === 0 ? (
              <div className="bg-white p-8 rounded-3xl border border-slate-100 text-center text-slate-500">
                אין חדרים פתוחים כרגע. צור חדר חדש כדי להתחיל!
              </div>
            ) : (
              activeRooms.filter(r => r.status === 'waiting').map(room => (
                <div key={room.id} className="bg-white p-4 md:p-6 rounded-3xl border border-slate-100 shadow-sm flex justify-between items-center hover:shadow-md transition-shadow">
                  <div>
                    <span className="font-bold text-slate-800 text-lg">החדר של {room.hostName}</span>
                    <div className="text-sm text-slate-500 mt-1">
                      {Object.keys(room.players || {}).length} שחקנים ממתינים
                    </div>
                  </div>
                  <button 
                    onClick={() => joinRoom(room.id)}
                    className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 px-6 py-2 rounded-xl font-bold transition-colors"
                  >
                    הצטרף
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'multi-room') {
    if (!roomState) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="animate-spin text-6xl">🧩</div>
        </div>
      );
    }

    if (roomState.status === 'waiting') {
      return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
          <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
            <button onClick={leaveRoom} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
              <i className="fa-solid fa-sign-out-alt"></i> עזוב חדר
            </button>
            <h2 className="text-2xl md:text-4xl font-black text-slate-800">החדר של {roomState.hostName}</h2>
          </header>

          <div className="bg-white p-8 md:p-12 rounded-[2.5rem] shadow-xl border border-slate-100 max-w-2xl w-full">
            <h3 className="text-xl font-bold text-slate-700 mb-6 text-center">שחקנים בחדר ({Object.keys(roomState.players).length})</h3>
            
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
              {(Object.values(roomState.players) as any[]).map(p => (
                <div key={p.id} className="flex flex-col items-center gap-2 bg-slate-50 p-4 rounded-2xl">
                  <div className={`w-16 h-16 rounded-full ${p.color} flex items-center justify-center text-3xl shadow-sm`}>
                    {p.avatar}
                  </div>
                  <span className="font-bold text-slate-700">{p.name}</span>
                  {p.id === roomState.hostId && <span className="text-xs bg-indigo-100 text-indigo-600 px-2 py-1 rounded-full font-bold">מארח</span>}
                </div>
              ))}
            </div>

            {roomState.hostId === currentUser.id ? (
              <button 
                onClick={startMultiplayerGame}
                disabled={Object.keys(roomState.players).length < 2}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold py-4 rounded-2xl shadow-lg transition-all"
              >
                {Object.keys(roomState.players).length < 2 ? 'ממתין לעוד שחקנים...' : 'התחל משחק!'}
              </button>
            ) : (
              <div className="text-center p-4 bg-indigo-50 text-indigo-700 rounded-2xl font-bold animate-pulse">
                ממתין שהמארח יתחיל את המשחק...
              </div>
            )}
          </div>
        </div>
      );
    }

    // Playing or Finished
    const isMyTurn = roomState.currentTurnId === currentUser.id;
    const currentPlayer = roomState.players[roomState.currentTurnId];

    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-6 w-full max-w-3xl">
          <button onClick={leaveRoom} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-sign-out-alt"></i> עזוב
          </button>
          
          <div className="flex gap-4 overflow-x-auto pb-2">
            {(Object.values(roomState.players) as any[]).map(p => (
              <div key={p.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${roomState.currentTurnId === p.id ? 'bg-indigo-100 ring-2 ring-indigo-400 scale-105' : 'bg-white border border-slate-200 opacity-70'}`}>
                <div className={`w-8 h-8 rounded-full ${p.color} flex items-center justify-center text-sm`}>
                  {p.avatar}
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-800 leading-none">{p.name}</span>
                  <span className="text-sm font-black text-indigo-600">{p.score} זוגות</span>
                </div>
              </div>
            ))}
          </div>
        </header>

        {roomState.status === 'playing' && (
          <div className="mb-6 text-center">
            <div className={`inline-block px-6 py-2 rounded-full font-bold text-lg shadow-sm transition-colors ${isMyTurn ? 'bg-emerald-100 text-emerald-700 animate-pulse' : 'bg-white text-slate-600 border border-slate-200'}`}>
              {isMyTurn ? 'התור שלך!' : `התור של ${currentPlayer?.name || '...'}`}
            </div>
          </div>
        )}

        {roomState.status === 'finished' ? (
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white p-8 md:p-12 rounded-[2.5rem] shadow-xl border border-slate-100 text-center max-w-md w-full mt-8"
          >
            <div className="text-6xl mb-6">🏆</div>
            <h3 className="text-3xl font-black text-slate-800 mb-2">המשחק נגמר!</h3>
            <p className="text-slate-600 mb-6 text-lg">
              {roomState.winnerId === 'tie' 
                ? 'תיקו! כולם מנצחים!' 
                : `המנצח הוא ${roomState.players[roomState.winnerId || '']?.name}!`}
            </p>
            
            <div className="space-y-3 mb-8">
              {(Object.values(roomState.players) as any[])
                .sort((a: any, b: any) => b.score - a.score)
                .map((p: any, i: number) => (
                <div key={p.id} className="flex justify-between items-center bg-slate-50 p-3 rounded-xl">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-400 w-4">{i + 1}.</span>
                    <div className={`w-8 h-8 rounded-full ${p.color} flex items-center justify-center text-sm`}>{p.avatar}</div>
                    <span className="font-bold text-slate-700">{p.name}</span>
                  </div>
                  <span className="font-black text-indigo-600">{p.score}</span>
                </div>
              ))}
            </div>

            {roomState.hostId === currentUser.id && (
              <button 
                onClick={restartMultiplayerGame}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 transition-all active:scale-95"
              >
                שחק שוב
              </button>
            )}
          </motion.div>
        ) : (
          <div className="grid grid-cols-4 gap-3 md:gap-4 max-w-2xl w-full">
            {roomState.cards.map((emoji, index) => {
              const isFlipped = roomState.flippedIndices?.includes(index);
              const isMatched = roomState.matchedIndices?.includes(index);
              const isRevealed = isFlipped || isMatched;

              return (
                <div 
                  key={index} 
                  className={`aspect-square perspective-1000 ${isMyTurn && !isRevealed ? 'cursor-pointer hover:scale-105 transition-transform' : ''}`}
                  onClick={() => handleMultiCardClick(index)}
                >
                  <motion.div
                    className="w-full h-full relative"
                    animate={{ rotateY: isRevealed ? 180 : 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    {/* Front (Hidden) */}
                    <div 
                      className={`absolute w-full h-full bg-white rounded-2xl shadow-md border-2 flex items-center justify-center transition-colors ${isMyTurn && !isRevealed ? 'border-indigo-200 hover:bg-indigo-50' : 'border-slate-200'}`}
                      style={{ backfaceVisibility: 'hidden' }}
                    >
                      <span className="text-3xl md:text-5xl text-slate-300">?</span>
                    </div>
                    
                    {/* Back (Revealed) */}
                    <div 
                      className={`absolute w-full h-full rounded-2xl shadow-md border-2 flex items-center justify-center ${
                        isMatched ? 'bg-emerald-50 border-emerald-200' : 'bg-indigo-50 border-indigo-200'
                      }`}
                      style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                    >
                      <span className="text-4xl md:text-6xl">{emoji}</span>
                    </div>
                  </motion.div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // --- Single Player Render ---
  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
      <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
        <button onClick={() => setMode('menu')} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
          <i className="fa-solid fa-arrow-right"></i> חזור לתפריט
        </button>
        <div className="text-center">
          <h2 className="text-2xl md:text-4xl font-black text-slate-800">משחק זיכרון</h2>
          <p className="text-slate-500 font-medium">מהלכים: <span className="text-indigo-600 font-bold">{singleMoves}</span></p>
        </div>
      </header>

      {singleFinished ? (
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white p-8 md:p-12 rounded-[2.5rem] shadow-xl border border-slate-100 text-center max-w-md w-full"
        >
          <div className="text-6xl mb-6">🎉</div>
          <h3 className="text-3xl font-black text-slate-800 mb-2">כל הכבוד!</h3>
          <p className="text-slate-600 mb-6 text-lg">סיימת את המשחק ב-<span className="font-bold text-indigo-600">{singleMoves}</span> מהלכים.</p>
          <div className="bg-amber-50 rounded-2xl p-4 mb-8">
            <p className="text-amber-800 font-bold">ניקוד: {singleScore}</p>
          </div>
          <button 
            onClick={startSinglePlayer}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 transition-all active:scale-95"
          >
            שחק שוב
          </button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-4 gap-3 md:gap-4 max-w-2xl w-full">
          {singleCards.map((card, index) => (
            <div 
              key={card.id} 
              className="aspect-square perspective-1000"
              onClick={() => handleSingleCardClick(index)}
            >
              <motion.div
                className="w-full h-full relative cursor-pointer"
                animate={{ rotateY: card.isFlipped || card.isMatched ? 180 : 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                style={{ transformStyle: 'preserve-3d' }}
              >
                {/* Front (Hidden) */}
                <div 
                  className="absolute w-full h-full bg-white rounded-2xl shadow-md border-2 border-slate-200 flex items-center justify-center hover:bg-slate-50 transition-colors"
                  style={{ backfaceVisibility: 'hidden' }}
                >
                  <span className="text-3xl md:text-5xl text-slate-300">?</span>
                </div>
                
                {/* Back (Revealed) */}
                <div 
                  className={`absolute w-full h-full rounded-2xl shadow-md border-2 flex items-center justify-center ${
                    card.isMatched ? 'bg-emerald-50 border-emerald-200' : 'bg-indigo-50 border-indigo-200'
                  }`}
                  style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                >
                  <span className="text-4xl md:text-6xl">{card.emoji}</span>
                </div>
              </motion.div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
