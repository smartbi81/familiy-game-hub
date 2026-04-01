
import React from 'react';
import { TRANSLATIONS } from './constants';

interface Props {
  t: (key: keyof typeof TRANSLATIONS['en-US']) => string;
  onBack: () => void;
}

export default function AliasGame({ t, onBack }: Props) {
  const ALIAS_URL = "https://family-alias-game.lovable.app/";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-right" dir="rtl">
      <div className="absolute top-6 right-6">
        <button 
          onClick={onBack}
          className="bg-white px-6 py-3 rounded-2xl shadow-sm border border-slate-200 font-bold text-slate-700 hover:bg-slate-100 transition-all flex items-center gap-2"
        >
          <i className="fa-solid fa-arrow-right"></i>
          {t('backToGames')}
        </button>
      </div>

      <div className="max-w-md w-full bg-white p-10 rounded-[3rem] shadow-2xl shadow-slate-200 border border-slate-100 text-center animate-in fade-in zoom-in duration-500">
        <div className="w-32 h-32 bg-indigo-50 rounded-3xl flex items-center justify-center text-6xl mx-auto mb-8 shadow-inner">
          🗣️
        </div>
        
        <h1 className="text-4xl font-black text-slate-900 mb-4 tracking-tight">משחק אליאס</h1>
        <p className="text-slate-500 text-lg leading-relaxed mb-10">
          מוכנים לאתגר המילים הגדול? 
          <br />
          הסבירו מילים לבני המשפחה בלי להגיד את המילה עצמה!
        </p>

        <a 
          href={ALIAS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full py-5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-2xl shadow-lg shadow-indigo-200 transition-all active:scale-95 uppercase tracking-widest text-lg"
        >
          לכניסה למשחק <i className="fa-solid fa-external-link mr-2 text-sm opacity-70"></i>
        </a>
        
        <p className="mt-6 text-xs text-slate-400 italic">
          המשחק ייפתח בחלונית חדשה
        </p>
      </div>
    </div>
  );
}
