
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User, Game, Locale, UserScore } from './types';
import { FAMILY_MEMBERS, GAMES, TRANSLATIONS } from './constants';
import DrawCircle from './DrawCircle';
import AliasGame from './AliasGame';
import TriviaGame from './TriviaGame';
import EretzIrGame from './EretzIrGame';
import DrawAndGuessGame from './DrawAndGuessGame';
import ClickerGame from './ClickerGame';
import MemoryGame from './MemoryGame';
import TicTacToeGame from './TicTacToeGame';
import Leaderboard from './Leaderboard';
import AdminLobby from './AdminLobby';
import { db, ref, onValue, set, update } from './firebase';

const findMatchingLocale = (userLocale: string): Locale => {
  const lang = userLocale.toLowerCase();
  if (lang.startsWith('he') || lang.includes('il')) return 'he-IL';
  return 'he-IL'; 
};

const browserLocale = navigator.languages?.[0] || navigator.language || 'he-IL';
const currentLocale = findMatchingLocale(browserLocale);
const t = (key: keyof typeof TRANSLATIONS['en-US']) => 
  TRANSLATIONS[currentLocale]?.[key] || TRANSLATIONS['en-US'][key] || key;

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showAdminLobby, setShowAdminLobby] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState<Record<string, Record<string, UserScore>>>({});

  // Handle browser back button
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (state?.game) {
        setActiveGameId(state.game);
        setShowLeaderboard(false);
        setShowAdminLobby(false);
      } else if (state?.leaderboard) {
        setShowLeaderboard(true);
        setActiveGameId(null);
        setShowAdminLobby(false);
      } else if (state?.adminLobby) {
        setShowAdminLobby(true);
        setActiveGameId(null);
        setShowLeaderboard(false);
      } else {
        setActiveGameId(null);
        setShowLeaderboard(false);
        setShowAdminLobby(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    
    // Initialize history state
    const hash = window.location.hash.replace('#', '');
    if (hash === 'leaderboard') {
      setShowLeaderboard(true);
      window.history.replaceState({ leaderboard: true }, '', '#leaderboard');
    } else if (hash === 'admin-lobby') {
      setShowAdminLobby(true);
      window.history.replaceState({ adminLobby: true }, '', '#admin-lobby');
    } else if (['draw-circle', 'alias', 'trivia', 'eretz-ir', 'draw-and-guess', 'clicker', 'memory', 'tictactoe'].includes(hash)) {
      setActiveGameId(hash);
      window.history.replaceState({ game: hash }, '', `#${hash}`);
    } else {
      window.history.replaceState({ home: true }, '', window.location.pathname);
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Sync with Firebase Realtime Database
  useEffect(() => {
    const leaderboardRef = ref(db, 'leaderboard');
    const unsubscribe = onValue(leaderboardRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setLeaderboardData(data);
      }
    });
    return () => unsubscribe();
  }, []);

  // Calculate the overall best score in the family for draw-circle
  const drawCircleScores = leaderboardData['draw-circle'] || {};
  const familyBestScore = useMemo(() => {
    const scores = Object.values(drawCircleScores).map(u => (u as UserScore).bestScore);
    return scores.length > 0 ? Math.max(...scores) : 0;
  }, [drawCircleScores]);

  const handleUserSelect = (user: User) => {
    setCurrentUser(user);
  };

  const handleGameSelect = (game: Game) => {
    window.history.pushState({ game: game.id }, '', `#${game.id}`);
    setActiveGameId(game.id);
  };

  const handleBackToGames = () => {
    if (window.history.state?.game || window.history.state?.leaderboard || window.history.state?.adminLobby) {
      window.history.back();
    } else {
      setActiveGameId(null);
      setShowLeaderboard(false);
      setShowAdminLobby(false);
      window.history.pushState({ home: true }, '', window.location.pathname);
    }
  };

  const handleLeaderboardSelect = () => {
    window.history.pushState({ leaderboard: true }, '', '#leaderboard');
    setShowLeaderboard(true);
  };

  const handleAdminLobbySelect = () => {
    window.history.pushState({ adminLobby: true }, '', '#admin-lobby');
    setShowAdminLobby(true);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveGameId(null);
    setShowLeaderboard(false);
    setShowAdminLobby(false);
  };

  const updateScore = (gameId: string, score: number) => {
    if (!currentUser) return;
    const currentStats = leaderboardData[gameId]?.[currentUser.id] || { bestScore: 0, totalAttempts: 0 };
    
    const newStats = {
      bestScore: Math.max(currentStats.bestScore, score),
      totalAttempts: currentStats.totalAttempts + 1
    };

    // Update Firebase
    update(ref(db, `leaderboard/${gameId}/${currentUser.id}`), newStats);
  };

  const renderContent = () => {
    if (!currentUser) {
      return (
        <motion.div
          key="user-selection"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
          className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 md:p-6 text-right" dir="rtl"
        >
          <h1 className="text-3xl md:text-5xl font-black text-slate-900 mb-6 md:mb-12 animate-in fade-in slide-in-from-top-4 duration-700">
            {t('whoAreYou')}
          </h1>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 w-full max-w-5xl">
            {FAMILY_MEMBERS.map((member) => (
              <button
                key={member.id}
                onClick={() => handleUserSelect(member)}
                className="group flex flex-col items-center gap-3 md:gap-4 transition-all hover:scale-105"
              >
                <div className={`w-24 h-24 md:w-40 md:h-40 rounded-2xl md:rounded-3xl ${member.color} flex items-center justify-center text-5xl md:text-6xl shadow-xl shadow-slate-200 group-hover:shadow-2xl group-hover:shadow-slate-300 transition-all`}>
                  {member.avatar}
                </div>
                <span className="text-xl md:text-2xl font-bold text-slate-800">{member.name}</span>
              </button>
            ))}
          </div>
        </motion.div>
      );
    }

    if (showLeaderboard) {
      return (
        <motion.div
          key="leaderboard"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3 }}
          className="w-full min-h-screen"
        >
          <Leaderboard 
            t={t} 
            onBack={handleBackToGames} 
            scores={leaderboardData} 
          />
        </motion.div>
      );
    }

    if (showAdminLobby) {
      return (
        <motion.div
          key="admin-lobby"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3 }}
          className="w-full min-h-screen"
        >
          <AdminLobby 
            onBack={handleBackToGames} 
            onJoinRoom={(gameId, roomId) => {
              setActiveGameId(gameId);
              setShowAdminLobby(false);
              window.history.pushState({ game: gameId, joinRoomId: roomId }, '', `#${gameId}`);
            }}
            currentUser={currentUser} 
          />
        </motion.div>
      );
    }

    if (activeGameId) {
      return (
        <motion.div
          key={`game-${activeGameId}`}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.05 }}
          transition={{ duration: 0.3 }}
          className="w-full min-h-screen"
        >
          {activeGameId === 'draw-circle' && (
            <DrawCircle 
              t={t} 
              onBack={handleBackToGames} 
              onScoreFinish={(score) => updateScore('draw-circle', score)}
              initialBestScore={leaderboardData['draw-circle']?.[currentUser.id]?.bestScore || 0}
              familyBestScore={familyBestScore}
            />
          )}
          {activeGameId === 'alias' && <AliasGame t={t} onBack={handleBackToGames} />}
          {activeGameId === 'trivia' && <TriviaGame t={t} onBack={handleBackToGames} onScoreFinish={(score) => updateScore('trivia', score)} currentUser={currentUser} />}
          {activeGameId === 'eretz-ir' && <EretzIrGame t={t} onBack={handleBackToGames} currentUser={currentUser} />}
          {activeGameId === 'draw-and-guess' && <DrawAndGuessGame t={t} onBack={handleBackToGames} currentUser={currentUser} />}
          {activeGameId === 'clicker' && <ClickerGame t={t} onBack={handleBackToGames} onScoreFinish={(score) => updateScore('clicker', score)} />}
          {activeGameId === 'memory' && <MemoryGame t={t} onBack={handleBackToGames} onScoreFinish={(score) => updateScore('memory', score)} currentUser={currentUser} />}
          {activeGameId === 'tictactoe' && <TicTacToeGame t={t} onBack={handleBackToGames} currentUser={currentUser} />}
        </motion.div>
      );
    }

    return (
      <motion.div
        key="game-selection"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.3 }}
        className="min-h-screen bg-slate-50 p-3 md:p-12 text-right overflow-y-auto" dir="rtl"
      >
        <header className="flex justify-between items-center mb-4 md:mb-12 max-w-6xl mx-auto">
          <button 
            onClick={handleLogout}
            className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2 group"
          >
            <i className="fa-solid fa-right-from-bracket group-hover:translate-x-1 transition-transform"></i>
            {t('logout')}
          </button>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-bold text-slate-400">ברוכים הבאים,</p>
              <p className="text-2xl font-black text-slate-900 leading-none">{currentUser.name}</p>
            </div>
            <div className={`w-14 h-14 rounded-2xl ${currentUser.color} flex items-center justify-center text-3xl shadow-md border-4 border-white`}>
              {currentUser.avatar}
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-end mb-4 md:mb-8 gap-3">
            <h2 className="text-2xl md:text-5xl font-black text-slate-900">{t('chooseGame')}</h2>
            
            <div className="flex gap-3">
              <button 
                onClick={handleAdminLobbySelect}
                className="flex items-center gap-2 bg-indigo-600 px-4 py-2 md:px-8 md:py-4 rounded-xl md:rounded-2xl shadow-lg shadow-indigo-200 hover:shadow-xl hover:-translate-y-1 transition-all text-white font-black text-sm md:text-base"
              >
                <i className="fa-solid fa-gamepad text-lg md:text-xl"></i>
                <span>לובי חדרים</span>
              </button>
              <button 
                onClick={handleLeaderboardSelect}
                className="flex items-center gap-2 bg-white px-4 py-2 md:px-8 md:py-4 rounded-xl md:rounded-2xl shadow-lg shadow-slate-200 border border-slate-100 hover:shadow-xl hover:-translate-y-1 transition-all text-indigo-600 font-black text-sm md:text-base"
              >
                <i className="fa-solid fa-trophy text-yellow-500 text-lg md:text-xl"></i>
                <span>{t('leaderboard')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-8">
            {GAMES.map((game) => (
              <button
                key={game.id}
                onClick={() => handleGameSelect(game)}
                className="bg-white p-4 md:p-10 rounded-2xl md:rounded-[2.5rem] shadow-sm border border-slate-100 hover:shadow-2xl hover:shadow-slate-200 hover:-translate-y-2 transition-all text-right group flex flex-col h-full"
              >
                <div className="flex items-center gap-3 md:block">
                  <div className="text-4xl md:text-6xl mb-0 md:mb-8 bg-slate-50 w-16 h-16 md:w-24 md:h-24 rounded-xl md:rounded-3xl flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-all duration-300">
                    {game.icon}
                  </div>
                  <h3 className="text-xl md:text-3xl font-black text-slate-900 md:mb-4">{game.name}</h3>
                </div>
                <p className="text-slate-500 text-sm md:text-lg leading-relaxed font-medium mt-3 md:mt-0 flex-grow">{game.description}</p>
              </button>
            ))}
          </div>
        </main>
      </motion.div>
    );
  };

  return (
    <AnimatePresence mode="wait">
      {renderContent()}
    </AnimatePresence>
  );
}
