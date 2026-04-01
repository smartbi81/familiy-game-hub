
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Point, EvaluationResult } from './types';
import { TRANSLATIONS } from './constants';

interface Props {
  t: (key: keyof typeof TRANSLATIONS['en-US']) => string;
  onBack: () => void;
  onScoreFinish: (score: number) => void;
  initialBestScore: number;
  familyBestScore: number;
}

// Audio synthesis utility
const playSound = (type: 'personal' | 'family') => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    const playNote = (freq: number, startTime: number, duration: number, volume: number = 0.2) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    if (type === 'personal') {
      // Rising chime arpeggio
      playNote(523.25, now, 0.5); // C5
      playNote(659.25, now + 0.1, 0.5); // E5
      playNote(783.99, now + 0.2, 0.6); // G5
    } else {
      // Family Record Fanfare
      const notes = [261.63, 392.00, 523.25, 659.25, 783.99, 1046.50]; // C4, G4, C5, E5, G5, C6
      notes.forEach((freq, i) => {
        playNote(freq, now + i * 0.12, 0.8, 0.15);
      });
    }
  } catch (e) {
    console.error("Audio failed", e);
  }
};

export default function DrawCircle({ t, onBack, onScoreFinish, initialBestScore, familyBestScore }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [result, setResult] = useState<(EvaluationResult & { isNewPersonalBest?: boolean, isNewFamilyBest?: boolean }) | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [bestScore, setBestScore] = useState(initialBestScore);
  const [sessionAttempts, setSessionAttempts] = useState(0);

  const evaluateCircle = (drawnPoints: Point[]): EvaluationResult => {
    if (drawnPoints.length < 15) {
      return { score: 0, message: t('drawCompleteCircle'), isClosed: false };
    }
    const center = drawnPoints.reduce((acc, point) => ({
      x: acc.x + point.x,
      y: acc.y + point.y
    }), { x: 0, y: 0 });
    center.x /= drawnPoints.length;
    center.y /= drawnPoints.length;

    let avgRadius = 0;
    for (const point of drawnPoints) {
      avgRadius += Math.sqrt(Math.pow(point.x - center.x, 2) + Math.pow(point.y - center.y, 2));
    }
    avgRadius /= drawnPoints.length;

    let radiusVariance = 0;
    for (const point of drawnPoints) {
      const distance = Math.sqrt(Math.pow(point.x - center.x, 2) + Math.pow(point.y - center.y, 2));
      radiusVariance += Math.pow(distance - avgRadius, 2);
    }
    radiusVariance = Math.sqrt(radiusVariance / drawnPoints.length);

    const startPoint = drawnPoints[0];
    const endPoint = drawnPoints[drawnPoints.length - 1];
    const closureDistance = Math.sqrt(Math.pow(endPoint.x - startPoint.x, 2) + Math.pow(endPoint.y - startPoint.y, 2));
    const isClosed = closureDistance < avgRadius * 0.4;

    const varianceScore = Math.max(0, 1 - (radiusVariance / (avgRadius * 0.4)));
    const closureScore = isClosed ? 1.0 : 0.4;
    let totalScore = Math.round((varianceScore * 0.7 + closureScore * 0.3) * 100);
    totalScore = Math.max(0, Math.min(100, totalScore));

    let message;
    if (totalScore >= 98) message = t('perfectCircle');
    else if (totalScore >= 90) message = t('excellent');
    else if (totalScore >= 75) message = t('greatJob');
    else if (totalScore >= 60) message = t('goodEffort');
    else if (totalScore >= 40) message = t('notBad');
    else if (totalScore >= 20) message = t('anotherShot');
    else message = t('abstractArt');

    return { score: totalScore, message, isClosed };
  };

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    ctx.clearRect(0, 0, width, height);
    
    // Smooth grid
    if (showGrid) {
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
      for (let y = 0; y < height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    }
    
    if (points.length > 1) {
      ctx.strokeStyle = result ? '#cbd5e1' : '#6366f1';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round'; 
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
  }, [points, showGrid, result]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleResize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.scale(dpr, dpr);
      drawCanvas();
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [drawCanvas]);

  useEffect(() => { drawCanvas(); }, [drawCanvas]);

  const handleStart = (e: React.MouseEvent | React.TouchEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    
    if (result) {
      setResult(null);
      setPoints([{ x: clientX - rect.left, y: clientY - rect.top }]);
    } else {
      setPoints([{ x: clientX - rect.left, y: clientY - rect.top }]);
    }
    
    setIsDrawing(true);
  };

  const handleMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || result) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    setPoints(prev => [...prev, { x: clientX - rect.left, y: clientY - rect.top }]);
  };

  const handleEnd = () => {
    if (!isDrawing || result) return;
    setIsDrawing(false);
    if (points.length < 10) {
      setPoints([]);
      return;
    }
    const evaluation = evaluateCircle(points);
    
    const isNewFamilyBest = evaluation.score > familyBestScore;
    const isNewPersonalBest = evaluation.score > bestScore;

    setResult({
      ...evaluation,
      isNewPersonalBest,
      isNewFamilyBest
    });

    if (isNewFamilyBest) {
      playSound('family');
    } else if (isNewPersonalBest) {
      playSound('personal');
    }

    setSessionAttempts(prev => prev + 1);
    if (evaluation.score > bestScore) setBestScore(evaluation.score);
    
    onScoreFinish(evaluation.score);
  };

  const clear = () => {
    setPoints([]);
    setResult(null);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-50 select-none" dir="rtl">
      {/* Background Canvas */}
      <canvas 
        ref={canvasRef} 
        className="block w-full h-full cursor-crosshair bg-white"
        onMouseDown={handleStart} 
        onMouseMove={handleMove} 
        onMouseUp={handleEnd} 
        onMouseLeave={handleEnd}
        onTouchStart={handleStart} 
        onTouchMove={handleMove} 
        onTouchEnd={handleEnd}
      />
      
      {/* Floating Header UI */}
      <div className="absolute top-0 inset-x-0 p-4 md:p-6 flex items-center justify-between pointer-events-none">
        <div className="flex gap-3 pointer-events-auto">
          <button 
            onClick={onBack} 
            className="w-12 h-12 md:w-auto md:px-5 md:py-3 bg-white/90 backdrop-blur border border-slate-200 rounded-2xl shadow-lg hover:bg-white transition-all text-slate-700 font-bold flex items-center justify-center gap-2"
          >
            <i className="fa-solid fa-arrow-right"></i>
            <span className="hidden md:inline">{t('backToGames')}</span>
          </button>
        </div>

        <div className="flex gap-3 pointer-events-auto">
          <button 
            onClick={clear} 
            className="w-12 h-12 md:w-auto md:px-5 md:py-3 bg-white/90 backdrop-blur border border-slate-200 rounded-2xl shadow-lg hover:bg-white transition-all text-slate-700 font-bold flex items-center justify-center gap-2"
          >
            <i className="fa-solid fa-eraser"></i>
            <span className="hidden md:inline">{t('clear')}</span>
          </button>
          <button 
            onClick={() => setShowGrid(!showGrid)} 
            className="w-12 h-12 md:w-auto md:px-5 md:py-3 bg-white/90 backdrop-blur border border-slate-200 rounded-2xl shadow-lg hover:bg-white transition-all text-slate-700 font-bold flex items-center justify-center gap-2"
          >
            <i className={`fa-solid ${showGrid ? 'fa-th' : 'fa-border-none'}`}></i>
          </button>
        </div>
      </div>

      {/* Persistent Stats (Desktop) */}
      <div className="absolute top-24 left-6 hidden lg:block pointer-events-none">
        <div className="bg-white/80 backdrop-blur-md p-6 rounded-3xl border border-white shadow-xl">
          <div className="mb-4">
            <div className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">{t('bestScore')}</div>
            <div className="text-4xl font-black text-indigo-600">{bestScore}%</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">{t('attempts')}</div>
            <div className="text-4xl font-black text-slate-800">{sessionAttempts}</div>
          </div>
        </div>
      </div>

      {/* Start Guide */}
      {!isDrawing && points.length === 0 && !result && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none animate-in fade-in duration-700">
          <div className="text-[120px] mb-8 opacity-10 scale-110">⭕</div>
          <h2 className="text-4xl md:text-6xl font-black text-slate-900 mb-4 text-center px-6">{t('drawPerfectCircle')}</h2>
          <p className="text-slate-400 text-lg font-bold tracking-wide">{t('clickAndDrag')}</p>
        </div>
      )}

      {/* Premium Result Overlay */}
      {result && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-6">
          <div className="bg-white/90 backdrop-blur-2xl p-8 md:p-14 rounded-[3.5rem] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.15)] border border-white text-center animate-in zoom-in fade-in duration-500 max-w-sm w-full">
            
            {/* Record Badges */}
            {result.isNewFamilyBest ? (
              <div className="mb-4 inline-flex items-center gap-2 px-4 py-2 bg-yellow-400 text-white rounded-2xl font-black text-sm shadow-lg animate-bounce">
                <i className="fa-solid fa-crown"></i>
                <span>{t('newFamilyRecord')}</span>
              </div>
            ) : result.isNewPersonalBest ? (
              <div className="mb-4 inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-2xl font-black text-sm shadow-lg animate-pulse">
                <i className="fa-solid fa-star"></i>
                <span>{t('newPersonalBest')}</span>
              </div>
            ) : (
              <div className="text-[12px] font-black text-indigo-400 uppercase tracking-[0.3em] mb-2">SCORE</div>
            )}

            <h1 className="text-[100px] md:text-[140px] leading-none font-black text-slate-900 mb-4 tracking-tighter drop-shadow-sm">
              {result.score}<span className="text-4xl md:text-6xl text-indigo-500 font-black">%</span>
            </h1>
            <div className="bg-indigo-50 text-indigo-600 px-6 py-2 rounded-full inline-block font-black text-lg mb-8">
              {result.message}
            </div>
            
            <div className="flex justify-center gap-10 border-t border-slate-100 pt-8">
              <div className="text-center">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">{t('bestScore')}</span>
                <span className="text-2xl font-black text-slate-700">{bestScore}%</span>
              </div>
              <div className="w-[1px] bg-slate-100"></div>
              <div className="text-center">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">{t('attempts')}</span>
                <span className="text-2xl font-black text-slate-700">{sessionAttempts}</span>
              </div>
            </div>

            <div className="mt-8 flex flex-col items-center gap-2">
              <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-ping"></div>
              <p className="text-slate-400 text-sm font-bold">לחצו על המסך כדי לנסות שוב</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
