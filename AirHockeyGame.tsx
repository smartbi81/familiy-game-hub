import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from './types';
import { db, ref, set, onValue, update, remove, get } from './firebase';

interface AirHockeyProps {
  t: (key: string) => string;
  onBack: () => void;
  currentUser: User;
}

const WIDTH = 400;
const HEIGHT = 700;
const PUCK_R = 20;
const STRIKER_R = 40;
const GOAL_W = 160;
const MAX_SCORE = 10;

interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
}

interface AirHockeyRoom {
  id: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'results';
  players: Record<string, Player>;
  scores: { p1: number, p2: number };
  winner: 'p1' | 'p2' | null;
  guestTarget?: { x: number, y: number };
  gameState?: {
    puck: { x: number, y: number, vx: number, vy: number };
    p1: { x: number, y: number };
    p2: { x: number, y: number };
  };
}

export default function AirHockeyGame({ t, onBack, currentUser }: AirHockeyProps) {
  const [mode, setMode] = useState<'menu' | 'single' | 'local' | 'lobby' | 'online'>('menu');
  const [scores, setScores] = useState({ p1: 0, p2: 0 }); // p1 is bottom (red), p2 is top (blue)
  const [winner, setWinner] = useState<'p1' | 'p2' | null>(null);
  
  // Online states
  const [rooms, setRooms] = useState<Record<string, AirHockeyRoom>>({});
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<AirHockeyRoom | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const lastSyncRef = useRef<number>(0);
  
  // Physics state (kept in ref to avoid React re-renders during 60fps loop)
  const state = useRef({
    puck: { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0 },
    p1: { x: WIDTH / 2, y: HEIGHT - 100, vx: 0, vy: 0, targetX: WIDTH / 2, targetY: HEIGHT - 100 },
    p2: { x: WIDTH / 2, y: 100, vx: 0, vy: 0, targetX: WIDTH / 2, targetY: 100 },
    activePointers: new Map<number, 'p1' | 'p2'>()
  });

  // Listen to all rooms (Lobby)
  useEffect(() => {
    if (mode === 'lobby') {
      const roomsRef = ref(db, 'airHockey/rooms');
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
      const roomRef = ref(db, `airHockey/rooms/${roomId}`);
      const unsubscribe = onValue(roomRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val() as AirHockeyRoom;
          setRoomState(data);
          
          if (data.status === 'playing') {
            setScores(data.scores);
            setWinner(data.winner);
            
            // If guest, update local state from host's gameState
            if (currentUser.id !== data.hostId && data.gameState) {
              state.current.puck = { ...data.gameState.puck };
              state.current.p1.x = data.gameState.p1.x;
              state.current.p1.y = data.gameState.p1.y;
              // Do not overwrite p2 (guest's striker) to avoid jitter, guest is visually authoritative over their own striker
            }
            
            // If host, update p2 target from guestTarget
            if (currentUser.id === data.hostId && data.guestTarget) {
              state.current.p2.targetX = data.guestTarget.x;
              state.current.p2.targetY = data.guestTarget.y;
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
      const existingRooms = (Object.values(rooms) as AirHockeyRoom[]).filter(r => r.hostId === currentUser.id);
      for (const room of existingRooms) {
        await remove(ref(db, `airHockey/rooms/${room.id}`));
      }

      const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      const newRoom: AirHockeyRoom = {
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
      await set(ref(db, `airHockey/rooms/${newRoomId}`), newRoom);
      setRoomId(newRoomId);
      setMode('online');
    } catch (error) {
      console.error("Error creating room:", error);
      alert("שגיאת הרשאות: לא ניתן ליצור חדר. אנא ודא שחוקי ה-Firebase (Database Rules) מאפשרים כתיבה.");
    }
  };

  const joinRoom = async (id: string) => {
    try {
      const roomRef = ref(db, `airHockey/rooms/${id}`);
      const snapshot = await get(roomRef);
      const room = snapshot.val();
      
      if (!room || room.status !== 'lobby') return;
      
      await update(ref(db, `airHockey/rooms/${id}/players/${currentUser.id}`), {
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
        await remove(ref(db, `airHockey/rooms/${roomId}`));
      } else {
        await remove(ref(db, `airHockey/rooms/${roomId}/players/${currentUser.id}`));
      }
    }
    setRoomId(null);
    setMode('lobby');
    setRoomState(null);
  };

  const deleteRoom = async (id: string) => {
    await remove(ref(db, `airHockey/rooms/${id}`));
  };

  const startOnlineGame = async () => {
    if (!roomId || !roomState) return;
    const playerIds = Object.keys(roomState.players);
    if (playerIds.length < 2) return;
    
    resetPuck('p1');
    setScores({ p1: 0, p2: 0 });
    setWinner(null);
    
    await update(ref(db, `airHockey/rooms/${roomId}`), {
      status: 'playing',
      scores: { p1: 0, p2: 0 },
      winner: null,
      gameState: {
        puck: state.current.puck,
        p1: { x: state.current.p1.x, y: state.current.p1.y },
        p2: { x: state.current.p2.x, y: state.current.p2.y }
      }
    });
  };

  const resetPuck = (scorer: 'p1' | 'p2') => {
    state.current.puck = {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      vx: 0,
      // Serve towards the player who was scored on
      vy: scorer === 'p1' ? -5 : 5 
    };
    state.current.p1.x = WIDTH / 2;
    state.current.p1.y = HEIGHT - 100;
    state.current.p1.targetX = WIDTH / 2;
    state.current.p1.targetY = HEIGHT - 100;
    state.current.p2.x = WIDTH / 2;
    state.current.p2.y = 100;
    state.current.p2.targetX = WIDTH / 2;
    state.current.p2.targetY = 100;
  };

  const handleScore = (player: 'p1' | 'p2') => {
    if (mode === 'online' && roomState?.hostId !== currentUser.id) return; // Only host handles scoring in online mode

    setScores(prev => {
      const newScores = { ...prev, [player]: prev[player] + 1 };
      let newWinner = null;
      if (newScores[player] >= MAX_SCORE) {
        newWinner = player;
        setWinner(player);
      } else {
        resetPuck(player);
      }
      
      if (mode === 'online' && roomId) {
        update(ref(db, `airHockey/rooms/${roomId}`), {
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

    const { puck, p1, p2 } = state.current;
    const isHost = mode !== 'online' || roomState?.hostId === currentUser.id;

    // --- AI Logic for Single Player ---
    if (mode === 'single') {
      const aiSpeed = 6;
      let targetX = WIDTH / 2;
      let targetY = 150;

      // If puck is moving towards AI half, intercept
      if (puck.y < HEIGHT / 2 + 100) {
        targetX = puck.x;
        targetY = Math.max(STRIKER_R, Math.min(puck.y - 30, HEIGHT / 2 - STRIKER_R));
      }

      // Move AI towards target
      const dx = targetX - p2.x;
      const dy = targetY - p2.y;
      const dist = Math.hypot(dx, dy);
      if (dist > aiSpeed) {
        p2.targetX = p2.x + (dx / dist) * aiSpeed;
        p2.targetY = p2.y + (dy / dist) * aiSpeed;
      } else {
        p2.targetX = targetX;
        p2.targetY = targetY;
      }
    }

    // --- Update Strikers ---
    const updateStriker = (striker: any, isP1: boolean) => {
      const oldX = striker.x;
      const oldY = striker.y;
      
      // In online mode, guest only updates their own target locally, host updates everything
      if (mode === 'online') {
        if (!isHost && isP1) return; // Guest doesn't update P1 locally
      }

      // Smooth movement towards target (for touch/mouse)
      striker.x += (striker.targetX - striker.x) * 0.5;
      striker.y += (striker.targetY - striker.y) * 0.5;

      // Clamp to boundaries
      striker.x = Math.max(STRIKER_R, Math.min(WIDTH - STRIKER_R, striker.x));
      if (isP1) {
        striker.y = Math.max(HEIGHT / 2 + STRIKER_R, Math.min(HEIGHT - STRIKER_R, striker.y));
      } else {
        striker.y = Math.max(STRIKER_R, Math.min(HEIGHT / 2 - STRIKER_R, striker.y));
      }

      // Calculate velocity for collisions
      striker.vx = striker.x - oldX;
      striker.vy = striker.y - oldY;
    };

    updateStriker(p1, true);
    updateStriker(p2, false);

    // --- Update Puck ---
    puck.vx *= 0.99; // Friction
    puck.vy *= 0.99;
    
    // Speed limit
    const speed = Math.hypot(puck.vx, puck.vy);
    const maxSpeed = 25;
    if (speed > maxSpeed) {
      puck.vx = (puck.vx / speed) * maxSpeed;
      puck.vy = (puck.vy / speed) * maxSpeed;
    }

    puck.x += puck.vx;
    puck.y += puck.vy;

    // --- Wall Collisions ---
    if (puck.x <= PUCK_R) {
      puck.x = PUCK_R;
      puck.vx *= -0.8;
    } else if (puck.x >= WIDTH - PUCK_R) {
      puck.x = WIDTH - PUCK_R;
      puck.vx *= -0.8;
    }

    // Top/Bottom Walls and Goals
    if (puck.y <= PUCK_R) {
      if (puck.x > WIDTH / 2 - GOAL_W / 2 && puck.x < WIDTH / 2 + GOAL_W / 2) {
        if (isHost) handleScore('p1'); // Puck in top goal -> P1 scores
        return;
      } else {
        puck.y = PUCK_R;
        puck.vy *= -0.8;
      }
    } else if (puck.y >= HEIGHT - PUCK_R) {
      if (puck.x > WIDTH / 2 - GOAL_W / 2 && puck.x < WIDTH / 2 + GOAL_W / 2) {
        if (isHost) handleScore('p2'); // Puck in bottom goal -> P2 scores
        return;
      } else {
        puck.y = HEIGHT - PUCK_R;
        puck.vy *= -0.8;
      }
    }

    // --- Striker-Puck Collisions ---
    const checkCollision = (striker: any) => {
      const dx = puck.x - striker.x;
      const dy = puck.y - striker.y;
      const dist = Math.hypot(dx, dy);
      const minDist = PUCK_R + STRIKER_R;

      if (dist < minDist && dist > 0) {
        // Resolve overlap
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;
        puck.x += nx * overlap;
        puck.y += ny * overlap;

        // Calculate relative velocity
        const rvx = puck.vx - striker.vx;
        const rvy = puck.vy - striker.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        // Do not resolve if velocities are separating
        if (velAlongNormal < 0) {
          const restitution = 0.8; // Bounciness
          const impulse = -(1 + restitution) * velAlongNormal;
          puck.vx += impulse * nx;
          puck.vy += impulse * ny;
        }
      }
    };

    checkCollision(p1);
    checkCollision(p2);

    // Sync state to Firebase (Host)
    if (isHost && mode === 'online' && roomId) {
      const now = Date.now();
      if (now - lastSyncRef.current > 50) { // Sync at ~20fps
        update(ref(db, `airHockey/rooms/${roomId}/gameState`), {
          puck: state.current.puck,
          p1: { x: state.current.p1.x, y: state.current.p1.y },
          p2: { x: state.current.p2.x, y: state.current.p2.y }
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
    ctx.fillStyle = '#f8fafc'; // slate-50
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Draw Board Lines
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#000000';
    
    // Center line
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT / 2);
    ctx.lineTo(WIDTH, HEIGHT / 2);
    ctx.stroke();

    // Center circle
    ctx.beginPath();
    ctx.arc(WIDTH / 2, HEIGHT / 2, 60, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    // Goals
    ctx.fillStyle = '#fca5a5'; // Red goal (top)
    ctx.fillRect(WIDTH / 2 - GOAL_W / 2, 0, GOAL_W, 20);
    ctx.strokeRect(WIDTH / 2 - GOAL_W / 2, 0, GOAL_W, 20);

    ctx.fillStyle = '#93c5fd'; // Blue goal (bottom)
    ctx.fillRect(WIDTH / 2 - GOAL_W / 2, HEIGHT - 20, GOAL_W, 20);
    ctx.strokeRect(WIDTH / 2 - GOAL_W / 2, HEIGHT - 20, GOAL_W, 20);

    // Helper to draw circles with cartoon style
    const drawCircle = (x: number, y: number, r: number, fill: string, innerFill?: string) => {
      // Shadow
      ctx.beginPath();
      ctx.arc(x + 4, y + 4, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fill();

      // Main circle
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#000000';
      ctx.stroke();

      // Inner detail
      if (innerFill) {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = innerFill;
        ctx.fill();
        ctx.stroke();
      }

      // Shine
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
    };

    const { puck, p1, p2 } = state.current;

    const isGuest = mode === 'online' && roomState?.hostId !== currentUser.id;
    
    ctx.save();
    if (isGuest) {
      ctx.translate(WIDTH, HEIGHT);
      ctx.rotate(Math.PI);
    }

    // Draw Puck
    drawCircle(puck.x, puck.y, PUCK_R, '#334155');

    // Draw Strikers
    drawCircle(p2.x, p2.y, STRIKER_R, '#3b82f6', '#93c5fd'); // Top (Blue)
    drawCircle(p1.x, p1.y, STRIKER_R, '#ef4444', '#fca5a5'); // Bottom (Red)
    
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
      // Prevent all scrolling and pull-to-refresh on mobile during gameplay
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
      // Assign pointer to player based on half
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
        state.current[player].targetY = y;
        
        // Sync guest target to Firebase
        if (mode === 'online' && isGuest && roomId) {
          const now = Date.now();
          // Throttle guest target updates slightly
          if (now - lastSyncRef.current > 30) {
            update(ref(db, `airHockey/rooms/${roomId}`), {
              guestTarget: { x, y }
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
    resetPuck('p1');
  };

  if (mode === 'menu') {
    return (
      <div className="min-h-screen bg-[#aadef0] p-4 md:p-12 text-right flex flex-col items-center font-sans" dir="rtl">
        <header className="flex justify-between items-center mb-8 w-full max-w-2xl bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button onClick={onBack} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
            <i className="fa-solid fa-arrow-right"></i> {t('backToGames')}
          </button>
          <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">הוקי אוויר</h2>
          <div className="w-20"></div>
        </header>
        
        <div className="bg-white p-8 md:p-12 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] max-w-md w-full text-center relative">
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 text-6xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)] rotate-12">
            🏒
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
            🏒
          </div>
          <h1 className="text-4xl md:text-6xl font-black text-black tracking-tight mb-4 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">הוקי אוויר אונליין</h1>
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
