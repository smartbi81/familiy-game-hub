import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User } from './types';
import { db, ref, onValue, set, update, remove } from './firebase';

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
      } else {
        setActiveRooms([]);
      }
    });
    return () => unsubscribe();
  }, []);

  // Handle room deletion
  useEffect(() => {
    if (roomId && mode === 'multi-room') {
      const room = activeRooms.find(r => r.id === roomId);
      if (!room) {
        // Room was deleted
        setRoomId(null);
        setMode('multi-menu');
      }
    }
  }, [activeRooms, roomId, mode]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (roomId && roomState) {
        if (roomState.hostId === currentUser.id) {
          remove(ref(db, `tictactoe/rooms/${roomId}`));
        } else {
          remove(ref(db, `tictactoe/rooms/${roomId}/players/${currentUser.id}`));
        }
      }
    };
  }, [roomId, roomState, currentUser.id]);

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
    const room = activeRooms.find(r => r.id === id);
    if (!room || room.status !== 'waiting') return;
    if (Object.keys(room.players || {}).length >= 2) return;

    try {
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
    if (roomState.board[index] !== null) return;
    
    const mySymbol = roomState.players[currentUser.id].symbol;
    const newBoard = [...roomState.board];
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
      whileHover={!value ? { scale: 1.05 } : {}}
      whileTap={!value ? { scale: 0.95 } : {}}
      onClick={onClick}
      className={`aspect-square bg-white rounded-2xl shadow-sm border-2 flex items-center justify-center text-5xl md:text-7xl font-black transition-colors ${
        isWinningCell ? 'bg-emerald-100 border-emerald-400 text-emerald-600' :
        !value ? 'border-slate-200 hover:bg-slate-50 cursor-pointer' : 
        value === 'X' ? 'border-indigo-100 text-indigo-500' : 'border-rose-100 text-rose-500'
      }`}
    >
      {value === 'X' && <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}><i className="fa-solid fa-xmark"></i></motion.div>}
      {value === 'O' && <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}><i className="fa-regular fa-circle"></i></motion.div>}
    </motion.button>
  );

  if (mode === 'menu') {
    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl">
          <button onClick={onBack} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-arrow-right"></i> {t('backToGames')}
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-slate-800">איקס עיגול</h2>
        </header>
        
        <div className="bg-white p-8 md:p-12 rounded-[2.5rem] shadow-xl border border-slate-100 max-w-md w-full text-center">
          <div className="text-6xl mb-6 text-indigo-500"><i className="fa-solid fa-xmarks-lines"></i></div>
          <p className="text-slate-600 mb-8 text-lg">איך תרצו לשחק?</p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={startSinglePlayer}
              className="w-full bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-bold py-4 rounded-2xl transition-all flex items-center justify-center gap-3"
            >
              <i className="fa-solid fa-robot"></i> שחק נגד המחשב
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
                      {Object.keys(room.players || {}).length}/2 שחקנים
                    </div>
                  </div>
                  <button 
                    onClick={() => joinRoom(room.id)}
                    disabled={Object.keys(room.players || {}).length >= 2}
                    className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 disabled:opacity-50 px-6 py-2 rounded-xl font-bold transition-colors"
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
          <div className="animate-spin text-6xl">❌</div>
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
            <h3 className="text-xl font-bold text-slate-700 mb-6 text-center">שחקנים בחדר ({Object.keys(roomState.players).length}/2)</h3>
            
            <div className="flex justify-center gap-8 mb-8">
              {(Object.values(roomState.players) as any[]).map(p => (
                <div key={p.id} className="flex flex-col items-center gap-2 bg-slate-50 p-6 rounded-3xl min-w-[120px]">
                  <div className={`w-20 h-20 rounded-full ${p.color} flex items-center justify-center text-4xl shadow-sm relative`}>
                    {p.avatar}
                    <div className="absolute -bottom-2 -right-2 w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-md font-black text-lg">
                      {p.symbol === 'X' ? <span className="text-indigo-500">X</span> : <span className="text-rose-500">O</span>}
                    </div>
                  </div>
                  <span className="font-bold text-slate-700 mt-2">{p.name}</span>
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
                {Object.keys(roomState.players).length < 2 ? 'ממתין לשחקן שני...' : 'התחל משחק!'}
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

    const isMyTurn = roomState.currentTurnId === currentUser.id;
    const currentPlayer = roomState.players[roomState.currentTurnId];

    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
        <header className="flex justify-between items-center mb-6 w-full max-w-md">
          <button onClick={leaveRoom} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
            <i className="fa-solid fa-sign-out-alt"></i> עזוב
          </button>
          
          <div className="flex gap-4">
            {(Object.values(roomState.players) as any[]).map(p => (
              <div key={p.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${roomState.currentTurnId === p.id && roomState.status === 'playing' ? 'bg-indigo-100 ring-2 ring-indigo-400 scale-105' : 'bg-white border border-slate-200 opacity-70'}`}>
                <span className={`font-black ${p.symbol === 'X' ? 'text-indigo-500' : 'text-rose-500'}`}>{p.symbol}</span>
                <span className="text-sm font-bold text-slate-800">{p.name}</span>
                <span className="text-sm font-black bg-slate-100 px-2 rounded-md">{p.score}</span>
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

        <div className="bg-white p-4 md:p-8 rounded-[2.5rem] shadow-xl border border-slate-100 max-w-md w-full relative">
          {roomState.status === 'finished' && (
            <div className="absolute inset-0 z-10 bg-white/80 backdrop-blur-sm rounded-[2.5rem] flex flex-col items-center justify-center p-8 text-center animate-in fade-in">
              <div className="text-6xl mb-4">
                {roomState.winnerId === 'tie' ? '🤝' : '🏆'}
              </div>
              <h3 className="text-3xl font-black text-slate-800 mb-2">
                {roomState.winnerId === 'tie' ? 'תיקו!' : `המנצח הוא ${roomState.players[roomState.winnerId!].name}!`}
              </h3>
              
              {roomState.hostId === currentUser.id && (
                <button 
                  onClick={restartMultiplayerGame}
                  className="mt-6 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 transition-all active:scale-95"
                >
                  שחק שוב
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 md:gap-4">
            {roomState.board.map((cell, index) => renderCell(
              cell, 
              index, 
              () => handleMultiClick(index),
              roomState.winningLine?.includes(index) || false
            ))}
          </div>
        </div>
      </div>
    );
  }

  // --- Single Player Render ---
  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-12 text-right flex flex-col items-center" dir="rtl">
      <header className="flex justify-between items-center mb-8 w-full max-w-md">
        <button onClick={() => setMode('menu')} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
          <i className="fa-solid fa-arrow-right"></i> חזור לתפריט
        </button>
        <div className="flex gap-4">
          <div className="bg-indigo-50 px-3 py-1.5 rounded-xl text-indigo-700 font-bold">
            אתה (X): {singleScores.player}
          </div>
          <div className="bg-rose-50 px-3 py-1.5 rounded-xl text-rose-700 font-bold">
            מחשב (O): {singleScores.computer}
          </div>
        </div>
      </header>

      {!singleWinner && (
        <div className="mb-6 text-center">
          <div className={`inline-block px-6 py-2 rounded-full font-bold text-lg shadow-sm transition-colors ${singleIsPlayerTurn ? 'bg-emerald-100 text-emerald-700' : 'bg-white text-slate-600 border border-slate-200'}`}>
            {singleIsPlayerTurn ? 'התור שלך!' : 'המחשב חושב...'}
          </div>
        </div>
      )}

      <div className="bg-white p-4 md:p-8 rounded-[2.5rem] shadow-xl border border-slate-100 max-w-md w-full relative">
        {singleWinner && (
          <div className="absolute inset-0 z-10 bg-white/80 backdrop-blur-sm rounded-[2.5rem] flex flex-col items-center justify-center p-8 text-center animate-in fade-in">
            <div className="text-6xl mb-4">
              {singleWinner === 'tie' ? '🤝' : singleWinner === 'X' ? '🎉' : '🤖'}
            </div>
            <h3 className="text-3xl font-black text-slate-800 mb-2">
              {singleWinner === 'tie' ? 'תיקו!' : singleWinner === 'X' ? 'ניצחת!' : 'המחשב ניצח!'}
            </h3>
            
            <button 
              onClick={startSinglePlayer}
              className="mt-6 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl shadow-lg shadow-indigo-200 transition-all active:scale-95"
            >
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
