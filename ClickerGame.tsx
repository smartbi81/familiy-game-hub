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
    <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-center flex flex-col items-center justify-center select-none" dir="rtl">
      <button onClick={onBack} className="absolute top-6 right-6 text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2 z-10">
        <i className="fa-solid fa-arrow-right"></i> חזור
      </button>

      {gameState === 'start' && (
        <div className="max-w-md w-full bg-white p-8 rounded-[3rem] shadow-xl border border-slate-100 animate-in zoom-in duration-500">
          <div className="text-7xl mb-6">⚡</div>
          <h2 className="text-4xl font-black text-slate-900 mb-4">מלך הקליקים</h2>
          <p className="text-lg text-slate-600 mb-8 font-medium">יש לכם בדיוק 10 שניות ללחוץ על הכפתור כמה שיותר פעמים. מוכנים?</p>
          <button 
            onClick={startGame}
            className="w-full bg-indigo-600 text-white py-5 rounded-2xl font-black text-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 hover:-translate-y-1"
          >
            התחל משחק!
          </button>
        </div>
      )}

      {gameState === 'countdown' && (
        <div className="text-9xl font-black text-indigo-600 animate-pulse">
          {countdown > 0 ? countdown : 'צא!'}
        </div>
      )}

      {gameState === 'playing' && (
        <div className="w-full max-w-md flex flex-col items-center animate-in zoom-in duration-300">
          <div className="flex justify-between w-full mb-8 px-4">
            <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-slate-100 w-32">
              <span className="text-slate-500 font-bold block text-sm">זמן</span>
              <span className={`text-3xl font-black ${timeLeft <= 3 ? 'text-rose-500 animate-pulse' : 'text-slate-800'}`}>
                {timeLeft}
              </span>
            </div>
            <div className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-slate-100 w-32">
              <span className="text-slate-500 font-bold block text-sm">לחיצות</span>
              <span className="text-3xl font-black text-indigo-600">{score}</span>
            </div>
          </div>

          <button
            onPointerDown={handleClick}
            className="w-64 h-64 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full shadow-2xl shadow-indigo-300 border-8 border-white text-white text-6xl flex items-center justify-center active:scale-95 active:shadow-inner transition-transform touch-manipulation"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <i className="fa-solid fa-hand-pointer"></i>
          </button>
        </div>
      )}

      {gameState === 'result' && (
        <div className="max-w-md w-full bg-white p-8 rounded-[3rem] shadow-xl border border-slate-100 animate-in zoom-in duration-500">
          <div className="text-7xl mb-6">🏆</div>
          <h2 className="text-4xl font-black text-slate-900 mb-2">נגמר הזמן!</h2>
          <p className="text-lg text-slate-500 mb-6 font-medium">הצלחתם ללחוץ</p>
          <div className="text-8xl font-black text-indigo-600 mb-6">{score}</div>
          <p className="text-lg text-slate-500 mb-8 font-medium">פעמים ב-10 שניות!<br/>({(score / 10).toFixed(1)} לחיצות בשנייה)</p>
          
          <div className="flex flex-col gap-3">
            <button 
              onClick={startGame}
              className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-black text-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
            >
              שחקו שוב
            </button>
            <button 
              onClick={onBack}
              className="w-full bg-slate-100 text-slate-700 py-4 rounded-2xl font-black text-xl hover:bg-slate-200 transition-all"
            >
              חזור למשחקים
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
