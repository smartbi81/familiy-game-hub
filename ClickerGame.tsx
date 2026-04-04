import React, { useState, useEffect } from 'react';

interface ClickerGameProps {
  t: any;
  onBack: () => void;
  onScoreFinish: (score: number) => void;
}

export default function ClickerGame({ t, onBack, onScoreFinish }: ClickerGameProps) {
  const [gameState, setGameState] = useState<'start' | 'countdown' | 'playing' | 'result'>('start');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(10);
  const [countdown, setCountdown] = useState(3);

  // Handle timers separately from score to prevent resetting the timer on every click
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (gameState === 'countdown' && countdown > 0) {
      timer = setTimeout(() => setCountdown(c => c - 1), 1000);
    } else if (gameState === 'playing' && timeLeft > 0) {
      timer = setTimeout(() => setTimeLeft(t => t - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [gameState, countdown, timeLeft]);

  // Handle state transitions
  useEffect(() => {
    if (gameState === 'countdown' && countdown === 0) {
      setGameState('playing');
      setTimeLeft(10);
      setScore(0);
    } else if (gameState === 'playing' && timeLeft === 0) {
      setGameState('result');
      onScoreFinish(score);
    }
  }, [gameState, countdown, timeLeft, score, onScoreFinish]);

  const startGame = () => {
    setScore(0);
    setCountdown(3);
    setGameState('countdown');
  };

  const handleClick = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (gameState === 'playing') {
      setScore(s => s + 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#aadef0] p-6 md:p-12 text-center flex flex-col items-center justify-center select-none" dir="rtl">
      <button onClick={onBack} className="absolute top-6 right-6 text-black font-black hover:scale-105 transition-transform flex items-center gap-2 z-10 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
        <i className="fa-solid fa-arrow-right"></i> חזור
      </button>

      {gameState === 'start' && (
        <div className="max-w-md w-full bg-white p-8 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] animate-in zoom-in duration-500 relative">
          <div className="absolute top-2 left-2 w-1/4 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
          <div className="text-7xl mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.3)] animate-bounce">⚡</div>
          <h2 className="text-4xl font-black text-black mb-4 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">מלך הקליקים</h2>
          <p className="text-lg text-black/80 mb-8 font-bold">יש לכם בדיוק 10 שניות ללחוץ על הכפתור כמה שיותר פעמים. מוכנים?</p>
          <button 
            onClick={startGame}
            className="w-full bg-[#fde68a] text-black py-5 rounded-2xl font-black text-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden group"
          >
            <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
            התחל משחק!
          </button>
        </div>
      )}

      {gameState === 'countdown' && (
        <div className="text-9xl font-black text-black drop-shadow-[4px_4px_0px_rgba(255,255,255,1)] animate-pulse">
          {countdown > 0 ? countdown : 'צא!'}
        </div>
      )}

      {gameState === 'playing' && (
        <div className="w-full max-w-md flex flex-col items-center animate-in zoom-in duration-300">
          <div className="flex justify-between w-full mb-8 px-4 gap-4">
            <div className="bg-white px-6 py-3 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] w-1/2 relative overflow-hidden">
              <div className="absolute top-1 left-1 w-1/3 h-2 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <span className="text-black/70 font-black block text-sm">זמן</span>
              <span className={`text-4xl font-black drop-shadow-[1px_1px_0px_rgba(255,255,255,1)] ${timeLeft <= 3 ? 'text-[#fca5a5] animate-pulse' : 'text-black'}`}>
                {timeLeft}
              </span>
            </div>
            <div className="bg-white px-6 py-3 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] w-1/2 relative overflow-hidden">
              <div className="absolute top-1 left-1 w-1/3 h-2 bg-white/40 rounded-full rotate-[-15deg]"></div>
              <span className="text-black/70 font-black block text-sm">לחיצות</span>
              <span className="text-4xl font-black text-[#93c5fd] drop-shadow-[1px_1px_0px_rgba(0,0,0,1)]">{score}</span>
            </div>
          </div>

          <button
            onPointerDown={handleClick}
            className="w-64 h-64 bg-[#6ee7b7] rounded-full border-[8px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] text-black text-7xl flex items-center justify-center active:scale-95 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] active:translate-y-2 transition-all touch-manipulation relative overflow-hidden"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <div className="absolute top-6 left-6 w-1/3 h-6 bg-white/40 rounded-full rotate-[-25deg]"></div>
            <i className="fa-solid fa-hand-pointer drop-shadow-[2px_2px_0px_rgba(255,255,255,0.5)]"></i>
          </button>
        </div>
      )}

      {gameState === 'result' && (
        <div className="max-w-md w-full bg-white p-8 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] animate-in zoom-in duration-500 relative">
          <div className="absolute top-2 left-2 w-1/4 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
          <div className="text-7xl mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,0.3)] animate-bounce">🏆</div>
          <h2 className="text-4xl font-black text-black mb-2 drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">נגמר הזמן!</h2>
          <p className="text-lg text-black/70 mb-6 font-bold">הצלחתם ללחוץ</p>
          <div className="text-8xl font-black text-[#93c5fd] mb-6 drop-shadow-[4px_4px_0px_rgba(0,0,0,1)]">{score}</div>
          <p className="text-lg text-black/70 mb-8 font-bold">פעמים ב-10 שניות!<br/>({(score / 10).toFixed(1)} לחיצות בשנייה)</p>
          
          <div className="flex flex-col gap-4">
            <button 
              onClick={startGame}
              className="w-full bg-[#6ee7b7] text-black py-4 rounded-2xl font-black text-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden group"
            >
              <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
              שחקו שוב
            </button>
            <button 
              onClick={onBack}
              className="w-full bg-white text-black py-4 rounded-2xl font-black text-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all"
            >
              חזור למשחקים
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
