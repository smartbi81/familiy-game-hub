
import React from 'react';
import { TRANSLATIONS } from './constants';

interface Props {
  t: (key: keyof typeof TRANSLATIONS['en-US']) => string;
  onBack: () => void;
}

export default function AliasGame({ t, onBack }: Props) {
  const ALIAS_URL = "https://family-alias-game.lovable.app/";

  return (
    <div className="min-h-screen bg-[#aadef0] flex flex-col items-center justify-center p-6 text-right" dir="rtl">
      <div className="absolute top-6 right-6">
        <button 
          onClick={onBack}
          className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]"
        >
          <i className="fa-solid fa-arrow-right"></i>
          {t('backToGames')}
        </button>
      </div>

      <div className="max-w-md w-full bg-white p-10 rounded-[3rem] border-[5px] border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,0.8)] text-center animate-in fade-in zoom-in duration-500 relative">
        <div className="absolute top-2 left-2 w-1/4 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
        <div className="w-32 h-32 bg-[#fde68a] rounded-3xl flex items-center justify-center text-6xl mx-auto mb-8 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] relative overflow-hidden">
          <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
          🗣️
        </div>
        
        <h1 className="text-4xl font-black text-black mb-4 tracking-tight drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">משחק אליאס</h1>
        <p className="text-black/80 font-bold text-lg leading-relaxed mb-10">
          מוכנים לאתגר המילים הגדול? 
          <br />
          הסבירו מילים לבני המשפחה בלי להגיד את המילה עצמה!
        </p>

        <a 
          href={ALIAS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full py-5 bg-[#93c5fd] text-black font-black rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:-translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all active:scale-95 uppercase tracking-widest text-lg relative overflow-hidden group"
        >
          <div className="absolute top-2 left-2 w-1/3 h-3 bg-white/40 rounded-full rotate-[-15deg]"></div>
          לכניסה למשחק <i className="fa-solid fa-external-link mr-2 text-sm opacity-70 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform"></i>
        </a>
        
        <p className="mt-6 text-sm font-bold text-black/60 italic">
          המשחק ייפתח בחלונית חדשה
        </p>
      </div>
    </div>
  );
}
