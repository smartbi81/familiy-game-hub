import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User } from './types';
import { db, ref, onValue, set, update, remove, get } from './firebase';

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
        
        if (roomId) {
          const currentRoom = roomsList.find(r => r.id === roomId);
          if (!currentRoom) {
            setRoomId(null);
            setMode('multi-menu');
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
  }, [roomId]);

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
    try {
      const roomRef = ref(db, `memory/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'waiting') return;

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
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center font-sans" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
          <button onClick={onBack} className="bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-4 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2">
            <i className="fa-solid fa-arrow-right"></i> {t('backToGames')}
          </button>
          <h2 className="text-3xl md:text-5xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-wide">משחק זיכרון</h2>
        </header>
        
        <div className="bg-white p-8 md:p-12 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] max-w-md w-full text-center">
          <div className="text-7xl mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.2)]">🧩</div>
          <p className="text-black font-bold mb-8 text-xl">איך תרצו לשחק?</p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={startSinglePlayer}
              className="w-full bg-yellow-400 hover:bg-yellow-300 text-black border-4 border-black font-black py-4 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-3 text-xl"
            >
              <i className="fa-solid fa-user"></i> שחקן יחיד
            </button>
            <button 
              onClick={() => setMode('multi-menu')}
              className="w-full bg-pink-400 hover:bg-pink-300 text-black border-4 border-black font-black py-4 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center justify-center gap-3 text-xl"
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
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center font-sans" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
          <button onClick={() => setMode('menu')} className="bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-4 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2">
            <i className="fa-solid fa-arrow-right"></i> חזור
          </button>
          <h2 className="text-3xl md:text-5xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-wide">חדרי משחק</h2>
        </header>

        <div className="w-full max-w-2xl">
          <button 
            onClick={createRoom}
            className="w-full bg-green-400 hover:bg-green-300 text-black border-4 border-black font-black py-4 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all mb-8 flex items-center justify-center gap-3 text-xl"
          >
            <i className="fa-solid fa-plus"></i> צור חדר חדש
          </button>

          <div className="space-y-4">
            <h3 className="text-2xl font-black text-black mb-4 drop-shadow-[1px_1px_0px_rgba(255,255,255,1)]">חדרים פתוחים:</h3>
            {activeRooms.filter(r => r.status === 'waiting').length === 0 ? (
              <div className="bg-white p-8 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-center text-black font-bold text-lg">
                אין חדרים פתוחים כרגע. צור חדר חדש כדי להתחיל!
              </div>
            ) : (
              activeRooms.filter(r => r.status === 'waiting').map(room => (
                <div key={room.id} className="bg-white p-4 md:p-6 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex justify-between items-center hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-all">
                  <div>
                    <span className="font-black text-black text-xl">החדר של {room.hostName}</span>
                    <div className="text-base text-gray-700 font-bold mt-1">
                      {Object.keys(room.players || {}).length} שחקנים ממתינים
                    </div>
                  </div>
                  <button 
                    onClick={() => joinRoom(room.id)}
                    className="bg-blue-400 text-black border-4 border-black hover:bg-blue-300 px-6 py-2 rounded-xl font-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all"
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
        <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center font-sans" dir="rtl">
          <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
            <button onClick={leaveRoom} className="bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-4 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2">
              <i className="fa-solid fa-sign-out-alt"></i> עזוב חדר
            </button>
            <h2 className="text-3xl md:text-5xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-wide">החדר של {roomState.hostName}</h2>
          </header>

          <div className="bg-white p-8 md:p-12 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] max-w-2xl w-full">
            <h3 className="text-2xl font-black text-black mb-6 text-center">שחקנים בחדר ({Object.keys(roomState.players).length})</h3>
            
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
              {(Object.values(roomState.players) as any[]).map(p => (
                <div key={p.id} className="flex flex-col items-center gap-2 bg-gray-100 p-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                  <div className={`w-16 h-16 rounded-full ${p.color} border-4 border-black flex items-center justify-center text-3xl shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]`}>
                    {p.avatar}
                  </div>
                  <span className="font-black text-black text-lg">{p.name}</span>
                  {p.id === roomState.hostId && <span className="text-sm bg-yellow-400 text-black border-2 border-black px-3 py-1 rounded-full font-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">מארח</span>}
                </div>
              ))}
            </div>

            {roomState.hostId === currentUser.id ? (
              <button 
                onClick={startMultiplayerGame}
                disabled={Object.keys(roomState.players).length < 2}
                className="w-full bg-pink-400 hover:bg-pink-300 disabled:bg-gray-300 disabled:cursor-not-allowed text-black border-4 border-black font-black py-4 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all text-xl"
              >
                {Object.keys(roomState.players).length < 2 ? 'ממתין לעוד שחקנים...' : 'התחל משחק!'}
              </button>
            ) : (
              <div className="text-center p-4 bg-yellow-100 text-black border-4 border-black rounded-2xl font-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] animate-pulse text-xl">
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
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center font-sans" dir="rtl">
        <header className="flex flex-col md:flex-row justify-between items-center mb-6 w-full max-w-3xl gap-4">
          <button onClick={leaveRoom} className="bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-4 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2 self-start md:self-auto">
            <i className="fa-solid fa-sign-out-alt"></i> עזוב
          </button>
          
          <div className="flex flex-wrap gap-4 justify-end w-full md:w-auto">
            {(Object.values(roomState.players) as any[]).map(p => (
              <div key={p.id} className={`flex items-center gap-4 px-5 py-3 rounded-2xl border-4 border-black transition-all ${roomState.currentTurnId === p.id ? 'bg-yellow-300 scale-105 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]' : 'bg-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]'}`}>
                <div className={`w-12 h-12 rounded-full ${p.color} border-4 border-black flex items-center justify-center text-xl shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]`}>
                  {p.avatar}
                </div>
                <div className="flex flex-col">
                  <span className="text-lg font-black text-black leading-none mb-1">{p.name}</span>
                  <span className="text-base font-bold text-gray-800">{p.score} זוגות</span>
                </div>
              </div>
            ))}
          </div>
        </header>

        {roomState.status === 'playing' && (
          <div className="mb-6 text-center">
            <div className={`inline-block px-8 py-3 rounded-2xl border-4 border-black font-black text-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-colors ${isMyTurn ? 'bg-green-400 text-black animate-bounce' : 'bg-white text-black'}`}>
              {isMyTurn ? 'התור שלך!' : `התור של ${currentPlayer?.name || '...'}`}
            </div>
          </div>
        )}

        {roomState.status === 'finished' ? (
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white p-8 md:p-12 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-center max-w-md w-full mt-8"
          >
            <div className="text-7xl mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.2)]">🏆</div>
            <h3 className="text-4xl font-black text-black mb-2 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">המשחק נגמר!</h3>
            <p className="text-black font-bold mb-6 text-xl">
              {roomState.winnerId === 'tie' 
                ? 'תיקו! כולם מנצחים!' 
                : `המנצח הוא ${roomState.players[roomState.winnerId || '']?.name}!`}
            </p>
            
            <div className="space-y-3 mb-8">
              {(Object.values(roomState.players) as any[])
                .sort((a: any, b: any) => b.score - a.score)
                .map((p: any, i: number) => (
                <div key={p.id} className="flex justify-between items-center bg-gray-100 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] p-4 rounded-2xl">
                  <div className="flex items-center gap-3">
                    <span className="font-black text-black text-xl w-6">{i + 1}.</span>
                    <div className={`w-10 h-10 rounded-full ${p.color} border-4 border-black flex items-center justify-center text-lg shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]`}>{p.avatar}</div>
                    <span className="font-black text-black text-lg">{p.name}</span>
                  </div>
                  <span className="font-black text-2xl text-black">{p.score}</span>
                </div>
              ))}
            </div>

            {roomState.hostId === currentUser.id && (
              <button 
                onClick={restartMultiplayerGame}
                className="w-full bg-pink-400 hover:bg-pink-300 text-black border-4 border-black font-black py-4 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all text-xl"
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
                      className={`absolute w-full h-full bg-blue-400 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] border-4 border-black flex items-center justify-center transition-colors ${isMyTurn && !isRevealed ? 'hover:bg-blue-300' : ''}`}
                      style={{ backfaceVisibility: 'hidden' }}
                    >
                      <span className="text-4xl md:text-6xl text-black font-black drop-shadow-[2px_2px_0px_rgba(255,255,255,0.5)]">?</span>
                    </div>
                    
                    {/* Back (Revealed) */}
                    <div 
                      className={`absolute w-full h-full rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] border-4 border-black flex items-center justify-center ${
                        isMatched ? 'bg-green-300' : 'bg-white'
                      }`}
                      style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                    >
                      <span className="text-5xl md:text-7xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">{emoji}</span>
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
    <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center font-sans" dir="rtl">
      <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
        <button onClick={() => setMode('menu')} className="bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-4 py-2 rounded-xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2">
          <i className="fa-solid fa-arrow-right"></i> חזור לתפריט
        </button>
        <div className="text-center">
          <h2 className="text-3xl md:text-5xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-wide">משחק זיכרון</h2>
          <div className="mt-2 inline-block bg-white border-4 border-black rounded-xl px-4 py-1 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <p className="text-black font-black text-lg">מהלכים: <span className="text-pink-500">{singleMoves}</span></p>
          </div>
        </div>
      </header>

      {singleFinished ? (
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white p-8 md:p-12 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-center max-w-md w-full"
        >
          <div className="text-7xl mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.2)]">🎉</div>
          <h3 className="text-4xl font-black text-black mb-2 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">כל הכבוד!</h3>
          <p className="text-black font-bold mb-6 text-xl">סיימת את המשחק ב-<span className="font-black text-pink-500">{singleMoves}</span> מהלכים.</p>
          <div className="bg-yellow-300 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] rounded-2xl p-4 mb-8">
            <p className="text-black font-black text-2xl">ניקוד: {singleScore}</p>
          </div>
          <button 
            onClick={startSinglePlayer}
            className="w-full bg-green-400 hover:bg-green-300 text-black border-4 border-black font-black py-4 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all text-xl"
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
                className="w-full h-full relative cursor-pointer hover:scale-105 transition-transform"
                animate={{ rotateY: card.isFlipped || card.isMatched ? 180 : 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                style={{ transformStyle: 'preserve-3d' }}
              >
                {/* Front (Hidden) */}
                <div 
                  className="absolute w-full h-full bg-blue-400 rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] border-4 border-black flex items-center justify-center hover:bg-blue-300 transition-colors"
                  style={{ backfaceVisibility: 'hidden' }}
                >
                  <span className="text-4xl md:text-6xl text-black font-black drop-shadow-[2px_2px_0px_rgba(255,255,255,0.5)]">?</span>
                </div>
                
                {/* Back (Revealed) */}
                <div 
                  className={`absolute w-full h-full rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] border-4 border-black flex items-center justify-center ${
                    card.isMatched ? 'bg-green-300' : 'bg-white'
                  }`}
                  style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                >
                  <span className="text-5xl md:text-7xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">{card.emoji}</span>
                </div>
              </motion.div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
