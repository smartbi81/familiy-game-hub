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
    <div className="min-h-screen bg-slate-50 p-3 md:p-12 text-right" dir="rtl">
      <header className="flex justify-between items-center mb-6 max-w-4xl mx-auto">
        <button 
          onClick={onBack}
          className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2"
        >
          <i className="fa-solid fa-arrow-right"></i>
          {t('back')}
        </button>
        <h2 className="text-4xl font-black text-slate-900">{t('leaderboard')}</h2>
        <div className="w-20"></div>
      </header>

      <main className="max-w-4xl mx-auto">
        <div className="flex justify-center gap-4 mb-8 flex-wrap">
          <button 
            onClick={() => setActiveTab('draw-circle')}
            className={`px-6 py-3 rounded-xl font-bold transition-all ${activeTab === 'draw-circle' ? 'bg-indigo-600 text-white shadow-md' : 'bg-white text-slate-600 hover:bg-slate-100'}`}
          >
            ⭕ עיגול מושלם
          </button>
          <button 
            onClick={() => setActiveTab('trivia')}
            className={`px-6 py-3 rounded-xl font-bold transition-all ${activeTab === 'trivia' ? 'bg-indigo-600 text-white shadow-md' : 'bg-white text-slate-600 hover:bg-slate-100'}`}
          >
            🧠 טריוויה
          </button>
          <button 
            onClick={() => setActiveTab('clicker')}
            className={`px-6 py-3 rounded-xl font-bold transition-all ${activeTab === 'clicker' ? 'bg-indigo-600 text-white shadow-md' : 'bg-white text-slate-600 hover:bg-slate-100'}`}
          >
            ⚡ מלך הקליקים
          </button>
        </div>

        <div className="bg-white rounded-[2.5rem] shadow-xl border border-slate-100 overflow-hidden">
          {sortedScores.length === 0 ? (
            <div className="p-12 text-center text-slate-400 font-bold text-xl">
              אין עדיין תוצאות במשחק זה. שחקו כדי להופיע כאן!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedScores.map((score, index) => (
                <div 
                  key={score.userId}
                  className={`flex items-center justify-between p-6 md:p-8 transition-colors hover:bg-slate-50 ${index === 0 ? 'bg-amber-50/50' : ''}`}
                >
                  <div className="flex items-center gap-6">
                    <div className="flex flex-col items-center justify-center w-8">
                      {index === 0 ? (
                        <span className="text-3xl" title="מקום ראשון">👑</span>
                      ) : index === 1 ? (
                        <span className="text-2xl" title="מקום שני">🥈</span>
                      ) : index === 2 ? (
                        <span className="text-2xl" title="מקום שלישי">🥉</span>
                      ) : (
                        <span className="text-xl font-black text-slate-300">{index + 1}</span>
                      )}
                    </div>
                    
                    <div className={`w-16 h-16 rounded-2xl ${score.member?.color} flex items-center justify-center text-3xl shadow-sm`}>
                      {score.member?.avatar}
                    </div>
                    
                    <div>
                      <h3 className="text-xl font-bold text-slate-800">{score.member?.name}</h3>
                      <p className="text-sm text-slate-400 font-medium">
                        {score.totalAttempts} {t('attempts')}
                      </p>
                    </div>
                  </div>

                  <div className="text-left">
                    <p className="text-sm font-bold text-slate-400 mb-1">{t('bestScore')}</p>
                    <p className={`text-3xl font-black ${index === 0 ? 'text-amber-500' : 'text-indigo-600'}`}>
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
