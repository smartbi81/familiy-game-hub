import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User } from './types';
import { db, ref, onValue, set, update, remove, get } from './firebase';

interface TicTacToeProps {
  t: (key: string) => string;
  onBack: () => void;
  currentUser: User;
}

type PlayerSymbol = 'X' | 'O' | null;

interface TicTacToePlayer {
  id: string;
  name: string;
  avatar: string;
  color: string;
  symbol: 'X' | 'O';
  score: number;
}

interface TicTacToeRoom {
  id: string;
  hostId: string;
  hostName: string;
  status: 'waiting' | 'playing' | 'finished';
  players: Record<string, TicTacToePlayer>;
  board: PlayerSymbol[];
  currentTurnId: string;
  winnerId: string | 'tie' | null;
  winningLine: number[] | null;
}

const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // Cols
  [0, 4, 8], [2, 4, 6]             // Diagonals
];

export default function TicTacToeGame({ t, onBack, currentUser }: TicTacToeProps) {
  const [mode, setMode] = useState<'menu' | 'single' | 'multi-menu' | 'multi-room'>('menu');
  
  // Single Player State
  const [singleBoard, setSingleBoard] = useState<PlayerSymbol[]>(Array(9).fill(null));
  const [singleIsPlayerTurn, setSingleIsPlayerTurn] = useState(true);
  const [singleWinner, setSingleWinner] = useState<'X' | 'O' | 'tie' | null>(null);
  const [singleWinningLine, setSingleWinningLine] = useState<number[] | null>(null);
  const [singleScores, setSingleScores] = useState({ player: 0, computer: 0 });

  // Multiplayer State
  const [activeRooms, setActiveRooms] = useState<TicTacToeRoom[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  
  const roomState = roomId ? activeRooms.find(r => r.id === roomId) || null : null;

  // Handle join from lobby
  useEffect(() => {
    const joinRoomId = window.history.state?.joinRoomId;
    if (joinRoomId && mode !== 'multi-room') {
      joinRoom(joinRoomId);
      window.history.replaceState({ game: 'tictactoe' }, '', '#tictactoe');
    }
  }, [mode]);

  // Listen to rooms
  useEffect(() => {
    const roomsRef = ref(db, 'tictactoe/rooms');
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
  const checkWinner = (board: PlayerSymbol[]) => {
    for (let i = 0; i < WINNING_LINES.length; i++) {
      const [a, b, c] = WINNING_LINES[i];
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: WINNING_LINES[i] };
      }
    }
    if (!board.includes(null)) return { winner: 'tie', line: null };
    return null;
  };

  const startSinglePlayer = () => {
    setSingleBoard(Array(9).fill(null));
    setSingleIsPlayerTurn(true);
    setSingleWinner(null);
    setSingleWinningLine(null);
    setMode('single');
  };

  const handleSingleClick = (index: number) => {
    if (singleBoard[index] || singleWinner || !singleIsPlayerTurn) return;

    const newBoard = [...singleBoard];
    newBoard[index] = 'X';
    setSingleBoard(newBoard);
    
    const result = checkWinner(newBoard);
    if (result) {
      setSingleWinner(result.winner as any);
      setSingleWinningLine(result.line);
      if (result.winner === 'X') setSingleScores(s => ({ ...s, player: s.player + 1 }));
      return;
    }

    setSingleIsPlayerTurn(false);
    
    // Computer turn
    setTimeout(() => {
      const emptyIndices = newBoard.map((val, idx) => val === null ? idx : null).filter(val => val !== null) as number[];
      if (emptyIndices.length > 0) {
        // Simple AI: pick random empty spot
        const randomIndex = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
        newBoard[randomIndex] = 'O';
        setSingleBoard([...newBoard]);
        
        const compResult = checkWinner(newBoard);
        if (compResult) {
          setSingleWinner(compResult.winner as any);
          setSingleWinningLine(compResult.line);
          if (compResult.winner === 'O') setSingleScores(s => ({ ...s, computer: s.computer + 1 }));
        } else {
          setSingleIsPlayerTurn(true);
        }
      }
    }, 600);
  };

  // --- Multiplayer Logic ---
  const createRoom = async () => {
    const newRoomId = Math.random().toString(36).substring(2, 8);
    
    const newRoom: TicTacToeRoom = {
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
          symbol: 'X',
          score: 0
        }
      },
      board: Array(9).fill(null),
      currentTurnId: currentUser.id,
      winnerId: null,
      winningLine: null
    };

    await set(ref(db, `tictactoe/rooms/${newRoomId}`), newRoom);
    setRoomId(newRoomId);
    setMode('multi-room');
  };

  const joinRoom = async (id: string) => {
    try {
      const roomRef = ref(db, `tictactoe/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'waiting') return;
      if (Object.keys(room.players || {}).length >= 2) return;

      await update(ref(db, `tictactoe/rooms/${id}/players/${currentUser.id}`), {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        color: currentUser.color,
        symbol: 'O',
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
      await remove(ref(db, `tictactoe/rooms/${roomId}`));
    } else {
      const updates: any = {};
      updates[`players/${currentUser.id}`] = null;
      await update(ref(db, `tictactoe/rooms/${roomId}`), updates);
    }

    setRoomId(null);
    setMode('menu');
  };

  const startMultiplayerGame = async () => {
    if (!roomId || roomState?.hostId !== currentUser.id) return;
    
    const playerIds = Object.keys(roomState.players);
    const firstTurnId = playerIds[Math.floor(Math.random() * playerIds.length)];

    await update(ref(db, `tictactoe/rooms/${roomId}`), {
      status: 'playing',
      currentTurnId: firstTurnId,
      board: Array(9).fill(null),
      winnerId: null,
      winningLine: null
    });
  };

  const handleMultiClick = (index: number) => {
    if (!roomState || roomState.status !== 'playing') return;
    if (roomState.currentTurnId !== currentUser.id) return;
    
    const currentBoard = Array(9).fill(null).map((_, i) => roomState.board ? roomState.board[i] || null : null);
    if (currentBoard[index] !== null) return;
    
    const mySymbol = roomState.players[currentUser.id].symbol;
    const newBoard = [...currentBoard];
    newBoard[index] = mySymbol;
    
    const result = checkWinner(newBoard);
    
    if (result) {
      const updates: any = {
        board: newBoard,
        status: 'finished',
        winningLine: result.line
      };
      
      if (result.winner === 'tie') {
        updates.winnerId = 'tie';
      } else {
        updates.winnerId = currentUser.id;
        updates[`players/${currentUser.id}/score`] = (roomState.players[currentUser.id].score || 0) + 1;
      }
      
      update(ref(db, `tictactoe/rooms/${roomId}`), updates);
    } else {
      const playerIds = Object.keys(roomState.players);
      const nextPlayerId = playerIds.find(id => id !== currentUser.id) || currentUser.id;
      
      update(ref(db, `tictactoe/rooms/${roomId}`), {
        board: newBoard,
        currentTurnId: nextPlayerId
      });
    }
  };

  const restartMultiplayerGame = async () => {
    if (!roomId || roomState?.hostId !== currentUser.id) return;
    
    const playerIds = Object.keys(roomState.players);
    const firstTurnId = playerIds[Math.floor(Math.random() * playerIds.length)];

    await update(ref(db, `tictactoe/rooms/${roomId}`), {
      status: 'playing',
      currentTurnId: firstTurnId,
      board: Array(9).fill(null),
      winnerId: null,
      winningLine: null
    });
  };

  // --- Renderers ---
  const renderCell = (value: PlayerSymbol, index: number, onClick: () => void, isWinningCell: boolean) => (
    <motion.button
      key={index}
      whileHover={!value ? { scale: 1.05 } : {}}
      whileTap={!value ? { scale: 0.95 } : {}}
      onClick={onClick}
      className={`aspect-square bg-white rounded-3xl border-[4px] border-black flex items-center justify-center text-5xl md:text-7xl font-black transition-all relative overflow-hidden ${
        isWinningCell ? 'bg-[#6ee7b7] shadow-[inset_4px_4px_0px_rgba(255,255,255,0.5)]' :
        !value ? 'shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 cursor-pointer' : 
        'shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]'
      }`}
    >
      <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
      {value === 'X' && <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-[#93c5fd] drop-shadow-[2px_2px_0px_rgba(0,0,0,1)]"><i className="fa-solid fa-xmark"></i></motion.div>}
      {value === 'O' && <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-[#fca5a5] drop-shadow-[2px_2px_0px_rgba(0,0,0,1)]"><i className="fa-regular fa-circle"></i></motion.div>}
    </motion.button>
  );

  if (mode === 'menu') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={onBack} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-arrow-right"></i> {t('backToGames')}
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">איקס עיגול</h2>
          <div className="w-20"></div>
        </header>
        
        <div className="bg-white p-8 md:p-12 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-md w-full text-center relative">
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 text-6xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)] rotate-12"><i className="fa-solid fa-xmarks-lines text-[#93c5fd]"></i></div>
          <p className="text-black font-black mb-8 text-2xl mt-4">איך תרצו לשחק?</p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={startSinglePlayer}
              className="w-full bg-[#fde68a] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex items-center justify-center gap-3 text-xl relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <i className="fa-solid fa-robot text-2xl group-hover:rotate-12 transition-transform"></i> שחק נגד המחשב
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
                        <i className="fa-solid fa-users ml-1"></i> {Object.keys(room.players || {}).length}/2 שחקנים
                      </div>
                    </div>
                    <button 
                      onClick={() => joinRoom(room.id)}
                      disabled={Object.keys(room.players || {}).length >= 2}
                      className="bg-white text-black disabled:opacity-50 px-6 py-3 rounded-xl font-black border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all"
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
            <h3 className="text-2xl font-black text-black mb-8 text-center border-b-4 border-black pb-4">שחקנים בחדר ({Object.keys(roomState.players).length}/2)</h3>
            
            <div className="flex justify-center gap-8 mb-12">
              {(Object.values(roomState.players) as any[]).map(p => (
                <div key={p.id} className="flex flex-col items-center gap-3 bg-[#fde68a] p-6 rounded-3xl min-w-[140px] border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 transition-transform">
                  <div className={`w-24 h-24 rounded-2xl ${p.color} flex items-center justify-center text-5xl border-4 border-black shadow-[inset_2px_2px_0px_rgba(255,255,255,0.4)] relative`}>
                    {p.avatar}
                    <div className="absolute -bottom-3 -right-3 w-10 h-10 bg-white rounded-full flex items-center justify-center border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] font-black text-xl">
                      {p.symbol === 'X' ? <span className="text-[#93c5fd] drop-shadow-[1px_1px_0px_rgba(0,0,0,1)]">X</span> : <span className="text-[#fca5a5] drop-shadow-[1px_1px_0px_rgba(0,0,0,1)]">O</span>}
                    </div>
                  </div>
                  <span className="font-black text-black text-xl mt-2">{p.name}</span>
                  {p.id === roomState.hostId && <span className="text-sm bg-white text-black px-3 py-1 rounded-xl font-black border-2 border-black">מארח</span>}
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
                {Object.keys(roomState.players).length < 2 ? 'ממתין לשחקן שני...' : 'התחל משחק!'}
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

    const isMyTurn = roomState.currentTurnId === currentUser.id;
    const currentPlayer = roomState.players[roomState.currentTurnId];

    return (
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-6 w-full max-w-md bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={leaveRoom} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-sign-out-alt"></i> עזוב
          </button>
          
          <div className="flex flex-wrap gap-2 justify-end">
            {(Object.values(roomState.players) as any[]).map(p => (
              <div key={p.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] ${roomState.currentTurnId === p.id && roomState.status === 'playing' ? 'bg-[#fde68a] scale-105' : 'bg-white opacity-80'}`}>
                <span className={`font-black text-lg drop-shadow-[1px_1px_0px_rgba(0,0,0,1)] ${p.symbol === 'X' ? 'text-[#93c5fd]' : 'text-[#fca5a5]'}`}>{p.symbol}</span>
                <span className="text-sm font-black text-black">{p.name}</span>
                <span className="text-sm font-black bg-white px-2 py-0.5 rounded-lg border-2 border-black">{p.score}</span>
              </div>
            ))}
          </div>
        </header>

        {roomState.status === 'playing' && (
          <div className="mb-6 text-center">
            <div className={`inline-block px-6 py-2 rounded-2xl font-black text-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] transition-colors ${isMyTurn ? 'bg-[#6ee7b7] text-black animate-pulse' : 'bg-white text-black'}`}>
              {isMyTurn ? 'התור שלך!' : `התור של ${currentPlayer?.name || '...'}`}
            </div>
          </div>
        )}

        <div className="bg-white p-4 md:p-8 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-md w-full relative">
          {roomState.status === 'finished' && (
            <div className="absolute inset-0 z-10 bg-white/90 backdrop-blur-sm rounded-[2.5rem] flex flex-col items-center justify-center p-8 text-center animate-in fade-in">
              <div className="text-8xl mb-4 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.3)] animate-bounce">
                {roomState.winnerId === 'tie' ? '🤝' : '🏆'}
              </div>
              <h3 className="text-4xl font-black text-black mb-2 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">
                {roomState.winnerId === 'tie' ? 'תיקו!' : `המנצח הוא ${roomState.players[roomState.winnerId!].name}!`}
              </h3>
              
              {roomState.hostId === currentUser.id && (
                <button 
                  onClick={restartMultiplayerGame}
                  className="mt-8 w-full bg-[#fde68a] text-black font-black py-5 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all text-2xl relative overflow-hidden group"
                >
                  <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
                  שחק שוב
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 md:gap-4">
            {Array(9).fill(null).map((_, index) => {
              const cell = roomState.board ? roomState.board[index] || null : null;
              return renderCell(
                cell, 
                index, 
                () => handleMultiClick(index),
                roomState.winningLine?.includes(index) || false
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // --- Single Player Render ---
  return (
    <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
      <header className="flex justify-between items-center mb-8 w-full max-w-md bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
        <button onClick={() => setMode('menu')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור לתפריט
        </button>
        <div className="flex gap-2">
          <div className="bg-[#93c5fd] px-3 py-1.5 rounded-xl text-black font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            אתה (X): {singleScores.player}
          </div>
          <div className="bg-[#fca5a5] px-3 py-1.5 rounded-xl text-black font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            מחשב (O): {singleScores.computer}
          </div>
        </div>
      </header>

      {!singleWinner && (
        <div className="mb-6 text-center">
          <div className={`inline-block px-6 py-2 rounded-2xl font-black text-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] transition-colors ${singleIsPlayerTurn ? 'bg-[#6ee7b7] text-black' : 'bg-white text-black'}`}>
            {singleIsPlayerTurn ? 'התור שלך!' : 'המחשב חושב...'}
          </div>
        </div>
      )}

      <div className="bg-white p-4 md:p-8 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-md w-full relative">
        {singleWinner && (
          <div className="absolute inset-0 z-10 bg-white/90 backdrop-blur-sm rounded-[2.5rem] flex flex-col items-center justify-center p-8 text-center animate-in fade-in">
            <div className="text-8xl mb-4 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.3)] animate-bounce">
              {singleWinner === 'tie' ? '🤝' : singleWinner === 'X' ? '🎉' : '🤖'}
            </div>
            <h3 className="text-4xl font-black text-black mb-2 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">
              {singleWinner === 'tie' ? 'תיקו!' : singleWinner === 'X' ? 'ניצחת!' : 'המחשב ניצח!'}
            </h3>
            
            <button 
              onClick={startSinglePlayer}
              className="mt-8 w-full bg-[#fde68a] text-black font-black py-5 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all text-2xl relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
              שחק שוב
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 md:gap-4">
          {singleBoard.map((cell, index) => renderCell(
            cell, 
            index, 
            () => handleSingleClick(index),
            singleWinningLine?.includes(index) || false
          ))}
        </div>
      </div>
    </div>
  );
}
