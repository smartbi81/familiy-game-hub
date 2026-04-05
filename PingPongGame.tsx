import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from './types';
import { db, ref, set, onValue, update, remove, get } from './firebase';

interface PingPongProps {
  t: (key: string) => string;
  onBack: () => void;
  currentUser: User;
}

const WIDTH = 400;
const HEIGHT = 700;
const BALL_R = 15;
const PADDLE_W = 80;
const PADDLE_H = 20;
const PADDLE_MARGIN = 40;
const MAX_SCORE = 10;

interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
}

interface PingPongRoom {
  id: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'results';
  players: Record<string, Player>;
  scores: { p1: number, p2: number };
  winner: 'p1' | 'p2' | null;
  guestTarget?: { x: number };
  gameState?: {
    ball: { x: number, y: number, vx: number, vy: number };
    p1: { x: number };
    p2: { x: number };
  };
}

export default function PingPongGame({ t, onBack, currentUser }: PingPongProps) {
  const [mode, setMode] = useState<'menu' | 'single' | 'local' | 'lobby' | 'online'>('menu');
  const [scores, setScores] = useState({ p1: 0, p2: 0 }); // p1 is bottom (red), p2 is top (blue)
  const [winner, setWinner] = useState<'p1' | 'p2' | null>(null);
  
  // Online states
  const [rooms, setRooms] = useState<Record<string, PingPongRoom>>({});
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<PingPongRoom | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const lastSyncRef = useRef<number>(0);
  
  // Physics state
  const state = useRef({
    ball: { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0 },
    p1: { x: WIDTH / 2, targetX: WIDTH / 2 },
    p2: { x: WIDTH / 2, targetX: WIDTH / 2 },
    activePointers: new Map<number, 'p1' | 'p2'>()
  });

  // Listen to all rooms (Lobby)
  useEffect(() => {
    if (mode === 'lobby') {
      const roomsRef = ref(db, 'pingPong/rooms');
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
      const roomRef = ref(db, `pingPong/rooms/${roomId}`);
      const unsubscribe = onValue(roomRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val() as PingPongRoom;
          setRoomState(data);
          
          if (data.status === 'playing') {
            setScores(data.scores);
            setWinner(data.winner);
            
            // If guest, update local state from host's gameState
            if (currentUser.id !== data.hostId && data.gameState) {
              state.current.ball = { ...data.gameState.ball };
              state.current.p1.x = data.gameState.p1.x;
            }
            
            // If host, update p2 target from guestTarget
            if (currentUser.id === data.hostId && data.guestTarget) {
              state.current.p2.targetX = data.guestTarget.x;
            }
          }
        } else {
          // Room deleted
          setRoomId(null);
          setMode('lobby');
          setRoomState(null);
        }
      });
      return () => unsubscribe();
    }
  }, [roomId, currentUser.id]);

  const createRoom = async () => {
    try {
      const existingRooms = (Object.values(rooms) as PingPongRoom[]).filter(r => r.hostId === currentUser.id);
      for (const room of existingRooms) {
        await remove(ref(db, `pingPong/rooms/${room.id}`));
      }

      const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      const newRoom: PingPongRoom = {
        id: newRoomId,
        hostId: currentUser.id,
        status: 'lobby',
        players: {
          [currentUser.id]: {
            id: currentUser.id,
            name: currentUser.name,
            avatar: currentUser.avatar,
            color: currentUser.color
          }
        },
        scores: { p1: 0, p2: 0 },
        winner: null
      };
      await set(ref(db, `pingPong/rooms/${newRoomId}`), newRoom);
      setRoomId(newRoomId);
      setMode('online');
    } catch (error) {
      console.error("Error creating room:", error);
      alert("שגיאת הרשאות: לא ניתן ליצור חדר. אנא ודא שחוקי ה-Firebase (Database Rules) מאפשרים כתיבה.");
    }
  };

  const joinRoom = async (id: string) => {
    try {
      const roomRef = ref(db, `pingPong/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'lobby') return;
      
      await update(ref(db, `pingPong/rooms/${id}/players/${currentUser.id}`), {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        color: currentUser.color
      });
      setRoomId(id);
      setMode('online');
    } catch (error) {
      console.error("Join Room Error:", error);
    }
  };

  const leaveRoom = async () => {
    if (roomId && roomState) {
      if (roomState.hostId === currentUser.id) {
        await remove(ref(db, `pingPong/rooms/${roomId}`));
      } else {
        await remove(ref(db, `pingPong/rooms/${roomId}/players/${currentUser.id}`));
      }
    }
    setRoomId(null);
    setMode('lobby');
    setRoomState(null);
  };

  const deleteRoom = async (id: string) => {
    await remove(ref(db, `pingPong/rooms/${id}`));
  };

  const startOnlineGame = async () => {
    if (!roomId || !roomState) return;
    const playerIds = Object.keys(roomState.players);
    if (playerIds.length < 2) return;
    
    resetBall('p1');
    setScores({ p1: 0, p2: 0 });
    setWinner(null);
    
    await update(ref(db, `pingPong/rooms/${roomId}`), {
      status: 'playing',
      scores: { p1: 0, p2: 0 },
      winner: null,
      gameState: {
        ball: state.current.ball,
        p1: { x: state.current.p1.x },
        p2: { x: state.current.p2.x }
      }
    });
  };

  const resetBall = (scorer: 'p1' | 'p2') => {
    state.current.ball = {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      vx: (Math.random() > 0.5 ? 1 : -1) * (Math.random() * 2 + 2),
      vy: scorer === 'p1' ? -6 : 6 
    };
    state.current.p1.x = WIDTH / 2;
    state.current.p1.targetX = WIDTH / 2;
    state.current.p2.x = WIDTH / 2;
    state.current.p2.targetX = WIDTH / 2;
  };

  const handleScore = (player: 'p1' | 'p2') => {
    if (mode === 'online' && roomState?.hostId !== currentUser.id) return;

    setScores(prev => {
      const newScores = { ...prev, [player]: prev[player] + 1 };
      let newWinner = null;
      if (newScores[player] >= MAX_SCORE) {
        newWinner = player;
        setWinner(player);
      } else {
        resetBall(player);
      }
      
      if (mode === 'online' && roomId) {
        update(ref(db, `pingPong/rooms/${roomId}`), {
          scores: newScores,
          winner: newWinner,
          ...(newWinner ? { status: 'results' } : {})
        });
      }
      return newScores;
    });
  };

  const updatePhysics = () => {
    if (winner || mode === 'menu' || mode === 'lobby' || (mode === 'online' && roomState?.status !== 'playing')) return;

    const { ball, p1, p2 } = state.current;
    const isHost = mode !== 'online' || roomState?.hostId === currentUser.id;

    // --- AI Logic for Single Player ---
    if (mode === 'single') {
      const aiSpeed = 12; // Increased AI speed
      let targetX = WIDTH / 2;

      // AI reacts when the ball is moving towards it
      if (ball.vy < 0) {
        // Simple prediction: where will the ball intersect the paddle's Y?
        // paddle Y is PADDLE_MARGIN
        const timeToReach = (ball.y - PADDLE_MARGIN) / Math.abs(ball.vy);
        let predictedX = ball.x + ball.vx * timeToReach;
        
        // Bounce off walls prediction
        while (predictedX < BALL_R || predictedX > WIDTH - BALL_R) {
          if (predictedX < BALL_R) predictedX = BALL_R + (BALL_R - predictedX);
          if (predictedX > WIDTH - BALL_R) predictedX = (WIDTH - BALL_R) - (predictedX - (WIDTH - BALL_R));
        }
        
        targetX = predictedX;
      }

      const dx = targetX - p2.x;
      if (Math.abs(dx) > aiSpeed) {
        p2.targetX = p2.x + Math.sign(dx) * aiSpeed;
      } else {
        p2.targetX = targetX;
      }
    }

    // --- Update Paddles ---
    const updatePaddle = (paddle: any, isP1: boolean) => {
      if (mode === 'online') {
        if (!isHost && isP1) return;
      }

      paddle.x += (paddle.targetX - paddle.x) * 0.3;
      paddle.x = Math.max(PADDLE_W / 2, Math.min(WIDTH - PADDLE_W / 2, paddle.x));
    };

    updatePaddle(p1, true);
    updatePaddle(p2, false);

    // --- Update Ball ---
    // Speed limit
    const speed = Math.hypot(ball.vx, ball.vy);
    const maxSpeed = 15;
    if (speed > maxSpeed) {
      ball.vx = (ball.vx / speed) * maxSpeed;
      ball.vy = (ball.vy / speed) * maxSpeed;
    }

    ball.x += ball.vx;
    ball.y += ball.vy;

    // --- Wall Collisions ---
    if (ball.x <= BALL_R) {
      ball.x = BALL_R;
      ball.vx *= -1;
    } else if (ball.x >= WIDTH - BALL_R) {
      ball.x = WIDTH - BALL_R;
      ball.vx *= -1;
    }

    // Scoring
    if (ball.y <= 0) {
      if (isHost) handleScore('p1');
      return;
    } else if (ball.y >= HEIGHT) {
      if (isHost) handleScore('p2');
      return;
    }

    // --- Paddle Collisions ---
    const checkPaddleCollision = (paddle: any, isP1: boolean) => {
      const paddleY = isP1 ? HEIGHT - 40 : 40;
      
      // Check if ball is within paddle bounds
      if (
        ball.x + BALL_R > paddle.x - PADDLE_W / 2 &&
        ball.x - BALL_R < paddle.x + PADDLE_W / 2
      ) {
        if (isP1 && ball.y + BALL_R >= paddleY - PADDLE_H / 2 && ball.y - BALL_R <= paddleY + PADDLE_H / 2 && ball.vy > 0) {
          ball.y = paddleY - PADDLE_H / 2 - BALL_R;
          ball.vy *= -1.05; // Increase speed slightly
          ball.vx += (ball.x - paddle.x) * 0.1; // Add spin based on hit position
        } else if (!isP1 && ball.y - BALL_R <= paddleY + PADDLE_H / 2 && ball.y + BALL_R >= paddleY - PADDLE_H / 2 && ball.vy < 0) {
          ball.y = paddleY + PADDLE_H / 2 + BALL_R;
          ball.vy *= -1.05;
          ball.vx += (ball.x - paddle.x) * 0.1;
        }
      }
    };

    checkPaddleCollision(p1, true);
    checkPaddleCollision(p2, false);

    // Sync state to Firebase (Host)
    if (isHost && mode === 'online' && roomId) {
      const now = Date.now();
      if (now - lastSyncRef.current > 50) {
        update(ref(db, `pingPong/rooms/${roomId}/gameState`), {
          ball: state.current.ball,
          p1: { x: state.current.p1.x },
          p2: { x: state.current.p2.x }
        });
        lastSyncRef.current = now;
      }
    }
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.fillStyle = '#4ade80'; // green-400
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Draw Board Lines
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    
    // Center line
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT / 2);
    ctx.lineTo(WIDTH, HEIGHT / 2);
    ctx.stroke();

    // Borders
    ctx.strokeRect(0, 0, WIDTH, HEIGHT);

    const { ball, p1, p2 } = state.current;

    const isGuest = mode === 'online' && roomState?.hostId !== currentUser.id;
    
    ctx.save();
    if (isGuest) {
      ctx.translate(WIDTH, HEIGHT);
      ctx.rotate(Math.PI);
    }

    // Draw Paddles
    const drawPaddle = (x: number, y: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x - PADDLE_W / 2, y - PADDLE_H / 2, PADDLE_W, PADDLE_H, 10);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000000';
      ctx.stroke();
      
      // Handle
      ctx.fillStyle = '#d1d5db';
      ctx.fillRect(x - 10, y + (y > HEIGHT/2 ? PADDLE_H/2 : -PADDLE_H/2 - 20), 20, 20);
      ctx.strokeRect(x - 10, y + (y > HEIGHT/2 ? PADDLE_H/2 : -PADDLE_H/2 - 20), 20, 20);
    };

    drawPaddle(p2.x, 40, '#3b82f6'); // Top (Blue)
    drawPaddle(p1.x, HEIGHT - 40, '#ef4444'); // Bottom (Red)

    // Draw Ball
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    
    ctx.restore();
  };

  const gameLoop = () => {
    updatePhysics();
    draw();
    requestRef.current = requestAnimationFrame(gameLoop);
  };

  useEffect(() => {
    const preventDefault = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    if (mode !== 'menu' && mode !== 'lobby' && !(mode === 'online' && roomState?.status !== 'playing')) {
      document.addEventListener('touchmove', preventDefault, { passive: false });
      requestRef.current = requestAnimationFrame(gameLoop);
    }
    return () => {
      document.removeEventListener('touchmove', preventDefault);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [mode, winner, roomState?.status]);

  // --- Input Handling ---
  const handlePointerEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (winner || mode === 'menu' || mode === 'lobby' || (mode === 'online' && roomState?.status !== 'playing')) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    
    let x = (e.clientX - rect.left) * scaleX;
    let y = (e.clientY - rect.top) * scaleY;

    const isGuest = mode === 'online' && roomState?.hostId !== currentUser.id;
    if (isGuest) {
      x = WIDTH - x;
      y = HEIGHT - y;
    }

    if (e.type === 'pointerdown' || e.type === 'pointermove') {
      let player: 'p1' | 'p2' | null = null;
      
      if (mode === 'online') {
        player = isGuest ? 'p2' : 'p1';
      } else {
        if (y > HEIGHT / 2) {
          player = 'p1';
        } else if (mode === 'local' && y <= HEIGHT / 2) {
          player = 'p2';
        }
      }

      if (player) {
        state.current.activePointers.set(e.pointerId, player);
        state.current[player].targetX = x;
        
        if (mode === 'online' && isGuest && roomId) {
          const now = Date.now();
          if (now - lastSyncRef.current > 30) {
            update(ref(db, `pingPong/rooms/${roomId}`), {
              guestTarget: { x }
            });
            lastSyncRef.current = now;
          }
        }
      }
    } else if (e.type === 'pointerup' || e.type === 'pointercancel') {
      state.current.activePointers.delete(e.pointerId);
    }
  };

  const startGame = (selectedMode: 'single' | 'local') => {
    setMode(selectedMode);
    setScores({ p1: 0, p2: 0 });
    setWinner(null);
    resetBall('p1');
  };

  if (mode === 'menu') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center font-sans" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={onBack} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-arrow-right"></i> {t('backToGames')}
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">פונג קלאסי</h2>
          <div className="w-20"></div>
        </header>
        
        <div className="bg-white p-8 md:p-12 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-md w-full text-center relative">
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 text-6xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)] rotate-12">
            🏓
          </div>
          <p className="text-black font-black mb-8 text-2xl mt-4">איך תרצו לשחק?</p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={() => startGame('single')}
              className="w-full bg-[#fde68a] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex items-center justify-center gap-3 text-xl relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <i className="fa-solid fa-robot text-2xl group-hover:rotate-12 transition-transform"></i> שחקן יחיד (נגד המחשב)
            </button>
            <button 
              onClick={() => startGame('local')}
              className="w-full bg-[#6ee7b7] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex items-center justify-center gap-3 text-xl relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <i className="fa-solid fa-user-group text-2xl group-hover:scale-110 transition-transform"></i> 2 שחקנים (על אותו מסך)
            </button>
            <button 
              onClick={() => setMode('lobby')}
              className="w-full bg-[#93c5fd] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all flex items-center justify-center gap-3 text-xl relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <i className="fa-solid fa-globe text-2xl group-hover:rotate-180 transition-transform duration-500"></i> משחק אונליין
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'lobby') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center" dir="rtl">
        <button onClick={() => setMode('menu')} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> חזור
        </button>
        
        <div className="mb-12 flex flex-col items-center mt-8">
          <div className="w-24 h-24 bg-[#93c5fd] rounded-3xl flex items-center justify-center text-5xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] mb-6 rotate-3 relative overflow-hidden">
            <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
            🏓
          </div>
          <h1 className="text-4xl md:text-6xl font-black text-black tracking-tight mb-4 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">פונג קלאסי</h1>
        </div>

        <button 
          onClick={createRoom}
          className="bg-[#fde68a] text-black px-10 py-5 rounded-2xl font-black text-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all mb-12 w-full max-w-md flex items-center justify-center gap-3 relative overflow-hidden group"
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
                        <div className="text-sm text-black/80 font-bold bg-white/50 px-2 rounded-lg border-2 border-black inline-block">{Object.keys(room.players).length} / 2 שחקנים</div>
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
                        disabled={room.status !== 'lobby' || Object.keys(room.players).length >= 2}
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

  if (mode === 'online' && roomState?.status === 'lobby') {
    const isHost = roomState.hostId === currentUser.id;
    const playersList = Object.values(roomState.players) as Player[];

    return (
      <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center" dir="rtl">
        <button onClick={leaveRoom} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> עזוב חדר
        </button>
        
        <h2 className="text-3xl md:text-5xl font-black text-black mb-4 mt-8 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">קוד חדר: <span className="text-white bg-black px-4 py-1 rounded-2xl border-4 border-white shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] inline-block">{roomState.id}</span></h2>
        <p className="text-black/80 font-bold mb-12 text-xl">מחכים לשחקנים נוספים...</p>

        <div className="flex justify-center gap-8 max-w-3xl w-full mb-12">
          {playersList.map(player => (
            <div key={player.id} className="flex flex-col items-center gap-3 p-6 bg-[#fde68a] rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 transition-transform relative overflow-hidden w-48">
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
            onClick={startOnlineGame}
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

  return (
    <div className="fixed inset-0 z-50 w-full h-full bg-[#aadef0] flex flex-col items-center justify-center p-2 md:p-8 font-sans select-none overflow-hidden touch-none" dir="rtl">
      <div className="w-full max-w-[400px] flex justify-between items-center mb-4 px-4">
        <button onClick={mode === 'online' ? leaveRoom : () => setMode('menu')} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i> עזוב
        </button>
        <div className="bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] font-black text-xl">
          <span className="text-blue-500">{scores.p2}</span> - <span className="text-red-500">{scores.p1}</span>
        </div>
      </div>

      <div 
        className="relative w-full rounded-3xl border-[8px] border-black shadow-[12px_12px_0px_0px_rgba(0,0,0,0.8)] overflow-hidden bg-white touch-none"
        style={{ aspectRatio: '4/7', maxWidth: 'min(400px, calc(75vh * 4 / 7))' }}
      >
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          className="w-full h-full touch-none"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerEvent}
          onPointerMove={handlePointerEvent}
          onPointerUp={handlePointerEvent}
          onPointerCancel={handlePointerEvent}
          onPointerLeave={handlePointerEvent}
        />

        {/* Player Labels */}
        <div className="absolute top-4 left-4 text-blue-500 font-black text-xl opacity-50 rotate-180 pointer-events-none">
          {mode === 'single' ? 'מחשב' : (mode === 'online' ? (roomState?.hostId === currentUser.id ? 'יריב' : 'אתה') : 'שחקן 2')}
        </div>
        <div className="absolute bottom-4 right-4 text-red-500 font-black text-xl opacity-50 pointer-events-none">
          {mode === 'online' ? (roomState?.hostId === currentUser.id ? 'אתה' : 'יריב') : 'שחקן 1'}
        </div>

        {/* Winner Overlay */}
        <AnimatePresence>
          {winner && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center p-6 z-10"
            >
              <div className="bg-white p-8 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-center w-full">
                <div className="text-6xl mb-4 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)] animate-bounce">🏆</div>
                <h3 className={`text-4xl font-black mb-6 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] ${winner === 'p1' ? 'text-red-500' : 'text-blue-500'}`}>
                  {winner === 'p1' ? 'שחקן 1 ניצח!' : (mode === 'single' ? 'המחשב ניצח!' : 'שחקן 2 ניצח!')}
                </h3>
                {mode !== 'online' || roomState?.hostId === currentUser.id ? (
                  <button 
                    onClick={mode === 'online' ? startOnlineGame : () => startGame(mode as 'single' | 'local')}
                    className="w-full bg-[#fde68a] text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all text-xl"
                  >
                    שחק שוב
                  </button>
                ) : (
                  <div className="text-xl font-black text-black/70">מחכה שהמארח יתחיל משחק חדש...</div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
