import React, { useState, useEffect } from 'react';
import { User } from './types';
import { db, ref, set, onValue, update, remove, get } from './firebase';

interface CheckersGameProps {
  currentUser: User;
  onBack: () => void;
}

type PlayerType = 'p1' | 'p2';

interface Piece {
  player: PlayerType;
  isKing: boolean;
}

type BoardState = (Piece | null)[][];

interface GameState {
  board: BoardState;
  currentTurn: PlayerType;
  winner: PlayerType | 'draw' | null;
  p1Id: string;
  p2Id: string | null;
  p1Name: string;
  p2Name: string;
  p1Color: string;
  p2Color: string;
  mustJumpFrom: { r: number, c: number } | null;
}

interface Room {
  id: string;
  hostId: string;
  hostName: string;
  status: 'waiting' | 'playing' | 'finished';
  gameState: GameState;
}

const INITIAL_BOARD: BoardState = Array(8).fill(null).map(() => Array(8).fill(null));
for (let r = 0; r < 8; r++) {
  for (let c = 0; c < 8; c++) {
    if ((r + c) % 2 === 1) {
      if (r < 3) INITIAL_BOARD[r][c] = { player: 'p2', isKing: false };
      if (r > 4) INITIAL_BOARD[r][c] = { player: 'p1', isKing: false };
    }
  }
}

export default function CheckersGame({ currentUser, onBack }: CheckersGameProps) {
  const [mode, setMode] = useState<'menu' | 'local' | 'multi-room' | 'multi-playing'>('menu');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Record<string, Room>>({});
  const [isHost, setIsHost] = useState(false);

  // Local game state
  const [localGameState, setLocalGameState] = useState<GameState>({
    board: JSON.parse(JSON.stringify(INITIAL_BOARD)),
    currentTurn: 'p1',
    winner: null,
    p1Id: 'local_p1',
    p2Id: 'local_p2',
    p1Name: 'שחקן 1',
    p2Name: 'שחקן 2',
    p1Color: 'bg-red-500',
    p2Color: 'bg-slate-800',
    mustJumpFrom: null
  });

  // Online game state
  const [onlineGameState, setOnlineGameState] = useState<GameState | null>(null);

  const [selectedPiece, setSelectedPiece] = useState<{r: number, c: number} | null>(null);
  const [validMoves, setValidMoves] = useState<{r: number, c: number, isJump: boolean, jumpR?: number, jumpC?: number}[]>([]);

  // Listen to rooms
  useEffect(() => {
    if (mode === 'menu' || mode === 'multi-room') {
      const roomsRef = ref(db, 'checkers/rooms');
      const unsub = onValue(roomsRef, (snapshot) => {
        const data = snapshot.val();
        setRooms(data || {});
      });
      return () => unsub();
    }
  }, [mode]);

  // Listen to active online game
  useEffect(() => {
    if (mode === 'multi-playing' && roomId) {
      const gameRef = ref(db, `checkers/rooms/${roomId}/gameState`);
      const unsub = onValue(gameRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setOnlineGameState(data);
        } else {
          // Room deleted
          setMode('menu');
          setRoomId(null);
          alert('החדר נסגר על ידי המארח');
        }
      });
      return () => unsub();
    }
  }, [mode, roomId]);

  const activeGameState = mode === 'local' ? localGameState : onlineGameState;
  const myPlayerType = mode === 'local' 
    ? localGameState.currentTurn 
    : (isHost ? 'p1' : 'p2');

  const createRoom = async () => {
    try {
      const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      const newRoom: Room = {
        id: newRoomId,
        hostId: currentUser.id,
        hostName: currentUser.name,
        status: 'waiting',
        gameState: {
          board: JSON.parse(JSON.stringify(INITIAL_BOARD)),
          currentTurn: 'p1',
          winner: null,
          p1Id: currentUser.id,
          p2Id: null,
          p1Name: currentUser.name,
          p2Name: '',
          p1Color: currentUser.color,
          p2Color: 'bg-slate-800',
          mustJumpFrom: null
        }
      };
      await set(ref(db, `checkers/rooms/${newRoomId}`), newRoom);
      setRoomId(newRoomId);
      setIsHost(true);
      setMode('multi-room');
    } catch (error) {
      console.error("Error creating room:", error);
      alert("שגיאת הרשאות: לא ניתן ליצור חדר. אנא ודא שחוקי ה-Firebase מאפשרים כתיבה.");
    }
  };

  const joinRoom = async (id: string) => {
    try {
      const roomRef = ref(db, `checkers/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val() as Room;
      
      if (!room || room.status !== 'waiting') return;

      await update(ref(db, `checkers/rooms/${id}`), {
        status: 'playing',
        'gameState/p2Id': currentUser.id,
        'gameState/p2Name': currentUser.name,
        'gameState/p2Color': currentUser.color
      });

      setRoomId(id);
      setIsHost(false);
      setMode('multi-playing');
    } catch (error) {
      console.error("Error joining room:", error);
      alert("שגיאת הרשאות: לא ניתן להצטרף לחדר.");
    }
  };

  const startGame = async () => {
    if (roomId) {
      await update(ref(db, `checkers/rooms/${roomId}`), { status: 'playing' });
      setMode('multi-playing');
    }
  };

  const startLocalGame = () => {
    setLocalGameState({
      board: JSON.parse(JSON.stringify(INITIAL_BOARD)),
      currentTurn: 'p1',
      winner: null,
      p1Id: 'local_p1',
      p2Id: 'local_p2',
      p1Name: 'שחקן 1',
      p2Name: 'שחקן 2',
      p1Color: 'bg-red-500',
      p2Color: 'bg-slate-800',
      mustJumpFrom: null
    });
    setMode('local');
  };

  const getValidMoves = (board: BoardState, r: number, c: number, player: PlayerType, isKing: boolean, mustJumpOnly: boolean = false) => {
    const moves: {r: number, c: number, isJump: boolean, jumpR?: number, jumpC?: number}[] = [];
    const dirs = isKing ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] :
                 player === 'p1' ? [[-1, 1], [-1, -1]] : [[1, 1], [1, -1]];

    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      
      // Normal move
      if (!mustJumpOnly && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && !board[nr][nc]) {
        moves.push({ r: nr, c: nc, isJump: false });
      }

      // Jump move
      const jr = r + 2 * dr;
      const jc = c + 2 * dc;
      if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && !board[jr][jc]) {
        const jumpedPiece = board[nr][nc];
        if (jumpedPiece && jumpedPiece.player !== player) {
          moves.push({ r: jr, c: jc, isJump: true, jumpR: nr, jumpC: nc });
        }
      }
    }
    return moves;
  };

  const checkAnyJumpsAvailable = (board: BoardState, player: PlayerType) => {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.player === player) {
          const moves = getValidMoves(board, r, c, player, piece.isKing, true);
          if (moves.some(m => m.isJump)) return true;
        }
      }
    }
    return false;
  };

  const handleSquareClick = (r: number, c: number) => {
    if (!activeGameState || activeGameState.winner) return;
    if (activeGameState.currentTurn !== myPlayerType) return;

    const piece = activeGameState.board[r][c];

    // If a piece is already selected, check if we clicked a valid move
    if (selectedPiece) {
      const move = validMoves.find(m => m.r === r && m.c === c);
      if (move) {
        executeMove(selectedPiece.r, selectedPiece.c, move);
        return;
      }
    }

    // Select a piece
    if (piece && piece.player === myPlayerType) {
      // If we must jump from a specific piece, restrict selection
      if (activeGameState.mustJumpFrom && (activeGameState.mustJumpFrom.r !== r || activeGameState.mustJumpFrom.c !== c)) {
        return;
      }

      const anyJumps = checkAnyJumpsAvailable(activeGameState.board, myPlayerType);
      const moves = getValidMoves(activeGameState.board, r, c, myPlayerType, piece.isKing, anyJumps);
      
      // If there are mandatory jumps, we can only select pieces that can jump
      if (anyJumps && !moves.some(m => m.isJump)) {
        return;
      }

      setSelectedPiece({ r, c });
      setValidMoves(moves.filter(m => anyJumps ? m.isJump : true));
    } else {
      setSelectedPiece(null);
      setValidMoves([]);
    }
  };

  const executeMove = async (fromR: number, fromC: number, move: {r: number, c: number, isJump: boolean, jumpR?: number, jumpC?: number}) => {
    if (!activeGameState) return;

    const newBoard = JSON.parse(JSON.stringify(activeGameState.board));
    const piece = newBoard[fromR][fromC];
    
    // Move piece
    newBoard[move.r][move.c] = piece;
    newBoard[fromR][fromC] = null;

    // Handle capture
    if (move.isJump && move.jumpR !== undefined && move.jumpC !== undefined) {
      newBoard[move.jumpR][move.jumpC] = null;
    }

    // King promotion
    let becameKing = false;
    if (!piece.isKing) {
      if ((piece.player === 'p1' && move.r === 0) || (piece.player === 'p2' && move.r === 7)) {
        piece.isKing = true;
        becameKing = true;
      }
    }

    let nextTurn = activeGameState.currentTurn;
    let mustJumpFrom = null;

    // Check for multi-jumps
    if (move.isJump && !becameKing) {
      const furtherJumps = getValidMoves(newBoard, move.r, move.c, piece.player, piece.isKing, true).filter(m => m.isJump);
      if (furtherJumps.length > 0) {
        mustJumpFrom = { r: move.r, c: move.c };
      } else {
        nextTurn = nextTurn === 'p1' ? 'p2' : 'p1';
      }
    } else {
      nextTurn = nextTurn === 'p1' ? 'p2' : 'p1';
    }

    // Check win condition
    let p1Count = 0;
    let p2Count = 0;
    let p1Moves = 0;
    let p2Moves = 0;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = newBoard[r][c];
        if (p) {
          if (p.player === 'p1') {
            p1Count++;
            p1Moves += getValidMoves(newBoard, r, c, 'p1', p.isKing, false).length;
          } else {
            p2Count++;
            p2Moves += getValidMoves(newBoard, r, c, 'p2', p.isKing, false).length;
          }
        }
      }
    }

    let winner = null;
    if (p1Count === 0 || (nextTurn === 'p1' && p1Moves === 0 && !mustJumpFrom)) winner = 'p2';
    else if (p2Count === 0 || (nextTurn === 'p2' && p2Moves === 0 && !mustJumpFrom)) winner = 'p1';

    const newState: GameState = {
      ...activeGameState,
      board: newBoard,
      currentTurn: nextTurn,
      mustJumpFrom,
      winner
    };

    setSelectedPiece(null);
    setValidMoves([]);

    if (mode === 'local') {
      setLocalGameState(newState);
    } else if (roomId) {
      await update(ref(db, `checkers/rooms/${roomId}/gameState`), newState);
    }
  };

  const handleLeave = async () => {
    if (mode === 'multi-playing' || mode === 'multi-room') {
      if (roomId) {
        if (isHost) {
          await remove(ref(db, `checkers/rooms/${roomId}`));
        } else {
          // Just leave
          await update(ref(db, `checkers/rooms/${roomId}`), {
            'gameState/p2Id': null,
            'gameState/p2Name': '',
            status: 'waiting'
          });
        }
      }
    }
    setMode('menu');
    setRoomId(null);
    setOnlineGameState(null);
  };

  if (mode === 'menu') {
    return (
      <div className="min-h-screen bg-slate-50 p-6 flex flex-col items-center" dir="rtl">
        <div className="w-full max-w-md flex justify-between items-center mb-8">
          <button onClick={onBack} className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm border border-slate-200 text-slate-600 hover:bg-slate-50">
            <i className="fa-solid fa-arrow-right"></i>
          </button>
          <h1 className="text-3xl font-black text-slate-800">דמקה</h1>
          <div className="w-12"></div>
        </div>

        <div className="w-full max-w-md space-y-4">
          <button 
            onClick={startLocalGame}
            className="w-full bg-indigo-600 text-white p-6 rounded-3xl font-bold text-xl shadow-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-4"
          >
            <i className="fa-solid fa-user-group"></i>
            שחק באותו מכשיר
          </button>

          <div className="relative py-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-300"></div>
            </div>
            <div className="relative flex justify-center">
              <span className="bg-slate-50 px-4 text-slate-500 font-medium">או שחקו ברשת</span>
            </div>
          </div>

          <button 
            onClick={createRoom}
            className="w-full bg-white text-indigo-600 border-2 border-indigo-600 p-6 rounded-3xl font-bold text-xl shadow-sm hover:bg-indigo-50 transition-all flex items-center justify-center gap-4"
          >
            <i className="fa-solid fa-plus"></i>
            צור חדר חדש
          </button>

          <div className="mt-8">
            <h3 className="text-lg font-bold text-slate-700 mb-4">חדרים פתוחים:</h3>
            {(Object.values(rooms) as Room[]).filter(r => r.status === 'waiting').length === 0 ? (
              <div className="text-center py-8 bg-white rounded-2xl border border-slate-200 text-slate-500">
                אין חדרים פתוחים כרגע
              </div>
            ) : (
              <div className="space-y-3">
                {(Object.values(rooms) as Room[]).filter(r => r.status === 'waiting').map(room => (
                  <button
                    key={room.id}
                    onClick={() => joinRoom(room.id)}
                    className="w-full bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex justify-between items-center hover:border-indigo-300 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold">
                        {room.hostName.charAt(0)}
                      </div>
                      <span className="font-bold text-slate-700">החדר של {room.hostName}</span>
                    </div>
                    <span className="bg-indigo-50 text-indigo-600 px-4 py-2 rounded-xl font-medium text-sm">
                      הצטרף
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'multi-room') {
    const room = rooms[roomId!];
    if (!room) return null;

    return (
      <div className="min-h-screen bg-slate-50 p-6 flex flex-col items-center justify-center" dir="rtl">
        <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full text-center">
          <h2 className="text-3xl font-black text-slate-800 mb-2">החדר מוכן!</h2>
          <p className="text-slate-500 mb-8">ממתין לשחקן נוסף שיצטרף...</p>
          
          <div className="flex justify-center gap-8 mb-8">
            <div className="flex flex-col items-center gap-3">
              <div className={`w-20 h-20 rounded-full ${currentUser.color} flex items-center justify-center text-4xl shadow-inner`}>
                {currentUser.avatar}
              </div>
              <span className="font-bold text-slate-700">{currentUser.name}</span>
            </div>
            
            <div className="flex flex-col items-center justify-center">
              <span className="text-2xl font-black text-slate-300">VS</span>
            </div>

            <div className="flex flex-col items-center gap-3">
              {room.gameState.p2Id ? (
                <>
                  <div className={`w-20 h-20 rounded-full ${room.gameState.p2Color} flex items-center justify-center text-4xl shadow-inner`}>
                    👤
                  </div>
                  <span className="font-bold text-slate-700">{room.gameState.p2Name}</span>
                </>
              ) : (
                <>
                  <div className="w-20 h-20 rounded-full bg-slate-100 border-4 border-dashed border-slate-300 flex items-center justify-center text-4xl animate-pulse">
                    ⏳
                  </div>
                  <span className="font-bold text-slate-400">ממתין...</span>
                </>
              )}
            </div>
          </div>

          {isHost && room.gameState.p2Id && (
            <button 
              onClick={startGame}
              className="w-full bg-green-500 text-white py-4 rounded-2xl font-bold text-xl shadow-lg hover:bg-green-600 transition-all mb-4 animate-bounce"
            >
              התחל משחק!
            </button>
          )}

          <button 
            onClick={handleLeave}
            className="w-full bg-slate-100 text-slate-600 py-4 rounded-2xl font-bold hover:bg-slate-200 transition-all"
          >
            ביטול ויציאה
          </button>
        </div>
      </div>
    );
  }

  if (!activeGameState) return null;

  return (
    <div className="min-h-screen bg-slate-900 p-4 md:p-8 flex flex-col items-center" dir="rtl">
      {/* Header */}
      <div className="w-full max-w-2xl flex justify-between items-center mb-8 bg-slate-800 p-4 rounded-3xl shadow-lg">
        <button onClick={handleLeave} className="w-12 h-12 bg-slate-700 rounded-full flex items-center justify-center text-white hover:bg-slate-600 transition-colors">
          <i className="fa-solid fa-arrow-right"></i>
        </button>
        
        <div className="flex items-center gap-6">
          <div className={`flex items-center gap-3 px-4 py-2 rounded-2xl transition-all ${activeGameState.currentTurn === 'p1' ? 'bg-slate-700 ring-2 ring-white' : 'opacity-50'}`}>
            <span className="font-bold text-white">{activeGameState.p1Name}</span>
            <div className={`w-8 h-8 rounded-full bg-[#DC143C] border-2 border-white shadow-sm`}></div>
          </div>
          
          <span className="text-slate-500 font-black">VS</span>
          
          <div className={`flex items-center gap-3 px-4 py-2 rounded-2xl transition-all ${activeGameState.currentTurn === 'p2' ? 'bg-slate-700 ring-2 ring-white' : 'opacity-50'}`}>
            <div className={`w-8 h-8 rounded-full bg-[#2F4F4F] border-2 border-white shadow-sm`}></div>
            <span className="font-bold text-white">{activeGameState.p2Name}</span>
          </div>
        </div>
      </div>

      {/* Board */}
      <div className="w-full max-w-md aspect-square bg-[#5C3A21] p-2 rounded-xl shadow-2xl">
        <div 
          className="w-full h-full grid grid-cols-8 border-4 border-[#3A2415] rounded-lg overflow-hidden"
          style={{ gridTemplateRows: 'repeat(8, minmax(0, 1fr))' }}
        >
          {activeGameState.board.map((row, r) => (
            row.map((piece, c) => {
              const isDark = (r + c) % 2 === 1;
              const isSelected = selectedPiece?.r === r && selectedPiece?.c === c;
              const isValidMove = validMoves.some(m => m.r === r && m.c === c);
              
              return (
                <div 
                  key={`${r}-${c}`}
                  onClick={() => handleSquareClick(r, c)}
                  className={`
                    relative flex items-center justify-center
                    ${isDark ? 'bg-[#8B5A2B]' : 'bg-[#DEB887]'}
                    ${isSelected ? 'ring-inset ring-4 ring-yellow-400' : ''}
                    ${isValidMove ? 'cursor-pointer' : ''}
                  `}
                >
                  {/* Valid move indicator */}
                  {isValidMove && (
                    <div className="absolute w-4 h-4 bg-yellow-400 rounded-full opacity-50 z-10"></div>
                  )}

                  {/* Piece */}
                  {piece && (
                    <div className={`
                      w-[80%] h-[80%] rounded-full shadow-[0_4px_4px_rgba(0,0,0,0.4)] flex items-center justify-center
                      ${piece.player === 'p1' ? 'bg-[#DC143C]' : 'bg-[#2F4F4F]'}
                      border-[3px] ${piece.player === 'p1' ? 'border-[#8B0000]' : 'border-[#1A2E2E]'}
                      ${piece.player === myPlayerType ? 'cursor-pointer hover:scale-105' : ''}
                      transition-transform z-20
                    `}>
                      {/* Inner styling for piece */}
                      <div className="w-[70%] h-[70%] rounded-full border-2 border-white/10 flex items-center justify-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.2)]">
                        {piece.isKing && <span className="text-white/90 text-sm md:text-base drop-shadow-md">👑</span>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          ))}
        </div>
      </div>

      {/* Status / Winner */}
      <div className="mt-8 text-center">
        {activeGameState.winner ? (
          <div className="bg-white px-8 py-6 rounded-3xl shadow-2xl animate-in zoom-in">
            <h2 className="text-3xl font-black text-slate-800 mb-2">
              {activeGameState.winner === 'p1' ? activeGameState.p1Name : activeGameState.p2Name} ניצח! 🎉
            </h2>
            <button 
              onClick={mode === 'local' ? startLocalGame : handleLeave}
              className="mt-4 bg-indigo-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors"
            >
              {mode === 'local' ? 'משחק חדש' : 'חזור לתפריט'}
            </button>
          </div>
        ) : (
          <div className="text-white text-xl font-bold bg-slate-800 px-6 py-3 rounded-full">
            {activeGameState.currentTurn === myPlayerType ? 'התור שלך!' : 'ממתין ליריב...'}
          </div>
        )}
      </div>
    </div>
  );
}
