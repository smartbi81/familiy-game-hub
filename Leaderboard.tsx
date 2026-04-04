import React, { useState } from 'react';
import { UserScore } from './types';
import { FAMILY_MEMBERS } from './constants';

interface LeaderboardProps {
  t: (key: string) => string;
  onBack: () => void;
  scores: Record<string, Record<string, UserScore>>;
}

export default function Leaderboard({ t, onBack, scores }: LeaderboardProps) {
  const [activeTab, setActiveTab] = useState<'draw-circle' | 'trivia' | 'clicker'>('draw-circle');

  const currentScores = scores[activeTab] || {};
  
  const sortedScores = Object.entries(currentScores)
    .map(([userId, score]) => {
      const member = FAMILY_MEMBERS.find(m => m.id === userId);
      return {
        userId,
        member,
        ...score
      };
    })
    .filter(s => s.member)
    .sort((a, b) => b.bestScore - a.bestScore);

  return (
    <div className="min-h-screen bg-[#aadef0] p-4 md:p-8 text-right flex flex-col" dir="rtl">
      <header className="flex justify-between items-center mb-8 max-w-4xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
        <button 
          onClick={onBack}
          className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]"
        >
          <i className="fa-solid fa-arrow-right"></i>
          <span className="hidden sm:inline">{t('back')}</span>
        </button>
        <h2 className="text-3xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-tight">{t('leaderboard')}</h2>
        <div className="w-20"></div>
      </header>

      <main className="max-w-4xl mx-auto w-full">
        <div className="flex justify-center gap-4 mb-8 flex-wrap">
          <button 
            onClick={() => setActiveTab('draw-circle')}
            className={`px-6 py-3 rounded-2xl font-black border-4 border-black transition-transform hover:-translate-y-1 ${activeTab === 'draw-circle' ? 'bg-[#fde68a] shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]' : 'bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] opacity-80 hover:opacity-100'}`}
          >
            ⭕ עיגול מושלם
          </button>
          <button 
            onClick={() => setActiveTab('trivia')}
            className={`px-6 py-3 rounded-2xl font-black border-4 border-black transition-transform hover:-translate-y-1 ${activeTab === 'trivia' ? 'bg-[#93c5fd] shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]' : 'bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] opacity-80 hover:opacity-100'}`}
          >
            🧠 טריוויה
          </button>
          <button 
            onClick={() => setActiveTab('clicker')}
            className={`px-6 py-3 rounded-2xl font-black border-4 border-black transition-transform hover:-translate-y-1 ${activeTab === 'clicker' ? 'bg-[#6ee7b7] shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]' : 'bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] opacity-80 hover:opacity-100'}`}
          >
            ⚡ מלך הקליקים
          </button>
        </div>

        <div className="bg-white rounded-3xl border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] overflow-hidden">
          {sortedScores.length === 0 ? (
            <div className="p-12 text-center text-black/50 font-black text-xl">
              אין עדיין תוצאות במשחק זה. שחקו כדי להופיע כאן!
            </div>
          ) : (
            <div className="divide-y-4 divide-black">
              {sortedScores.map((score, index) => (
                <div 
                  key={score.userId}
                  className={`flex items-center justify-between p-6 md:p-8 transition-colors ${index === 0 ? 'bg-[#fde68a]/30' : 'hover:bg-slate-50'}`}
                >
                  <div className="flex items-center gap-6">
                    <div className="flex flex-col items-center justify-center w-8">
                      {index === 0 ? (
                        <span className="text-4xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]" title="מקום ראשון">👑</span>
                      ) : index === 1 ? (
                        <span className="text-3xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]" title="מקום שני">🥈</span>
                      ) : index === 2 ? (
                        <span className="text-3xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]" title="מקום שלישי">🥉</span>
                      ) : (
                        <span className="text-2xl font-black text-black/30">{index + 1}</span>
                      )}
                    </div>
                    
                    <div className={`w-16 h-16 rounded-2xl ${score.member?.color} flex items-center justify-center text-3xl border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]`}>
                      {score.member?.avatar}
                    </div>
                    
                    <div>
                      <h3 className="text-xl font-black text-black">{score.member?.name}</h3>
                      <p className="text-sm text-black/60 font-bold">
                        {score.totalAttempts} {t('attempts')}
                      </p>
                    </div>
                  </div>

                  <div className="text-left">
                    <p className="text-sm font-black text-black/50 mb-1">{t('bestScore')}</p>
                    <p className={`text-3xl font-black ${index === 0 ? 'text-[#f59e0b]' : 'text-black'}`}>
                      {activeTab === 'draw-circle' ? score.bestScore.toFixed(1) + '%' : activeTab === 'clicker' ? score.bestScore + ' לחיצות' : score.bestScore + ' נק\''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
