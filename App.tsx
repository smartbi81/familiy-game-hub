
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
import ReactionGame from './ReactionGame';
import AirHockeyGame from './AirHockeyGame';
import TugOfWarGame from './TugOfWarGame';
import CheckersGame from './CheckersGame';
import PingPongGame from './PingPongGame';
import Leaderboard from './Leaderboard';
import AdminLobby from './AdminLobby';
import { db, ref, onValue, set, update, auth } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';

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
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showAdminLobby, setShowAdminLobby] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState<Record<string, Record<string, UserScore>>>({});
  const [customUsers, setCustomUsers] = useState<User[]>([]);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserGender, setNewUserGender] = useState<'boy' | 'girl' | null>(null);

  // Listen for Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setIsAuthReady(true);
      }
    });
    return () => unsubscribe();
  }, []);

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
    } else if (['draw-circle', 'alias', 'trivia', 'eretz-ir', 'draw-and-guess', 'clicker', 'memory', 'tictactoe', 'reaction', 'air-hockey', 'tug-of-war'].includes(hash)) {
      setActiveGameId(hash);
      window.history.replaceState({ game: hash }, '', `#${hash}`);
    } else {
      window.history.replaceState({ home: true }, '', window.location.pathname);
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Sync with Firebase Realtime Database
  useEffect(() => {
    if (!isAuthReady) return;
    const leaderboardRef = ref(db, 'leaderboard');
    const unsubscribeLeaderboard = onValue(leaderboardRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setLeaderboardData(data);
      }
    });

    const usersRef = ref(db, 'customUsers');
    const unsubscribeUsers = onValue(usersRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setCustomUsers(Object.values(data));
      } else {
        setCustomUsers([]);
      }
    });

    return () => {
      unsubscribeLeaderboard();
      unsubscribeUsers();
    };
  }, [isAuthReady]);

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
    setActiveGameId(null);
    setShowLeaderboard(false);
    setShowAdminLobby(false);
    window.history.pushState({ home: true }, '', window.location.pathname);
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

  const handleRegisterUser = async () => {
    if (!newUserName.trim() || !newUserGender) return;
    
    const id = `user_${Date.now()}`;
    const avatar = newUserGender === 'boy' ? '👦' : '👧';
    const colors = ['bg-purple-500', 'bg-orange-500', 'bg-teal-500', 'bg-cyan-500', 'bg-indigo-500', 'bg-rose-500'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    
    const newUser: User = {
      id,
      name: newUserName.trim(),
      avatar,
      color
    };
    
    try {
      await set(ref(db, `customUsers/${id}`), newUser);
      setShowRegisterModal(false);
      setNewUserName('');
      setNewUserGender(null);
    } catch (error) {
      console.error("Error registering user:", error);
      alert("שגיאת הרשאות: לא ניתן לשמור את המשתמש. אנא ודא שחוקי ה-Firebase (Database Rules) מאפשרים כתיבה.");
    }
  };

  const allUsers = [...FAMILY_MEMBERS, ...customUsers];

  const renderContent = () => {
    if (!isAuthReady) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        </div>
      );
    }

    if (!currentUser) {
      return (
        <motion.div
          key="user-selection"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
          className="min-h-screen bg-[#aadef0] flex flex-col items-center justify-center p-4 md:p-6 text-right relative" dir="rtl"
        >
          <h1 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-tight mb-8 md:mb-16 animate-in fade-in slide-in-from-top-4 duration-700">
            {t('whoAreYou')}
          </h1>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8 w-full max-w-5xl mb-12">
            {allUsers.map((member) => (
              <button
                key={member.id}
                onClick={() => handleUserSelect(member)}
                className="group flex flex-col items-center gap-4 hover:-translate-y-2 transition-transform"
              >
                <div className={`w-32 h-32 md:w-48 md:h-48 rounded-3xl md:rounded-[2.5rem] ${member.color} flex items-center justify-center text-6xl md:text-8xl border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] group-hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all relative overflow-hidden`}>
                  <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/30 rounded-full rotate-[-15deg]"></div>
                  <div className="group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">
                    {member.avatar}
                  </div>
                </div>
                <span className="text-xl md:text-3xl font-black text-black bg-white/80 px-6 py-2 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">{member.name}</span>
              </button>
            ))}
          </div>

          <button 
            onClick={() => setShowRegisterModal(true)}
            className="mt-8 bg-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-black font-black px-8 py-4 rounded-2xl hover:-translate-y-1 hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-3 text-xl"
          >
            <i className="fa-solid fa-user-plus"></i> מעוניין להירשם
          </button>

          {showRegisterModal && (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-white p-8 rounded-3xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] max-w-md w-full"
              >
                <h2 className="text-3xl font-black text-black mb-6 text-center drop-shadow-[2px_2px_0px_rgba(255,255,255,1)]">הרשמה למשחק</h2>
                
                <div className="mb-6">
                  <label className="block text-black font-black mb-2 text-lg">שם פרטי:</label>
                  <input 
                    type="text" 
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="הכנס שם..."
                    className="w-full bg-gray-100 border-4 border-black rounded-xl p-4 text-xl font-bold focus:outline-none focus:ring-4 focus:ring-yellow-400 transition-all"
                  />
                </div>

                <div className="mb-8">
                  <label className="block text-black font-black mb-2 text-lg">בן או בת?</label>
                  <div className="flex gap-4">
                    <button 
                      onClick={() => setNewUserGender('boy')}
                      className={`flex-1 py-4 rounded-xl border-4 border-black font-black text-2xl transition-all flex flex-col items-center gap-2 ${newUserGender === 'boy' ? 'bg-blue-400 shadow-[inset_0px_0px_0px_4px_rgba(255,255,255,0.5)] scale-105' : 'bg-gray-100 hover:bg-blue-200'}`}
                    >
                      <span>👦</span>
                      <span className="text-lg">בן</span>
                    </button>
                    <button 
                      onClick={() => setNewUserGender('girl')}
                      className={`flex-1 py-4 rounded-xl border-4 border-black font-black text-2xl transition-all flex flex-col items-center gap-2 ${newUserGender === 'girl' ? 'bg-pink-400 shadow-[inset_0px_0px_0px_4px_rgba(255,255,255,0.5)] scale-105' : 'bg-gray-100 hover:bg-pink-200'}`}
                    >
                      <span>👧</span>
                      <span className="text-lg">בת</span>
                    </button>
                  </div>
                </div>

                <div className="flex gap-4">
                  <button 
                    onClick={() => setShowRegisterModal(false)}
                    className="flex-1 bg-gray-300 border-4 border-black text-black font-black py-3 rounded-xl hover:-translate-y-1 hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all"
                  >
                    ביטול
                  </button>
                  <button 
                    onClick={handleRegisterUser}
                    disabled={!newUserName.trim() || !newUserGender}
                    className="flex-1 bg-green-400 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed border-4 border-black text-black font-black py-3 rounded-xl hover:-translate-y-1 hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-[0px_0px_0px_0px_rgba(0,0,0,1)] transition-all disabled:hover:translate-y-0 disabled:hover:shadow-none"
                  >
                    הוסף אותי!
                  </button>
                </div>
              </motion.div>
            </div>
          )}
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
          {activeGameId === 'reaction' && <ReactionGame t={t} onBack={handleBackToGames} currentUser={currentUser} />}
          {activeGameId === 'air-hockey' && <AirHockeyGame t={t} onBack={handleBackToGames} currentUser={currentUser} />}
          {activeGameId === 'tug-of-war' && <TugOfWarGame t={t} onBack={handleBackToGames} currentUser={currentUser} />}
          {activeGameId === 'checkers' && <CheckersGame currentUser={currentUser} onBack={handleBackToGames} />}
          {activeGameId === 'ping-pong' && <PingPongGame t={t} onBack={handleBackToGames} currentUser={currentUser} />}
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
        className="min-h-screen bg-[#aadef0] p-4 md:p-8 flex flex-col" dir="rtl"
      >
        <header className="flex justify-between items-center mb-8 max-w-5xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
          <button 
            onClick={handleLogout}
            className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]"
          >
            <i className="fa-solid fa-right-from-bracket"></i>
            <span className="hidden sm:inline">{t('logout')}</span>
          </button>
          
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-black text-black/60 uppercase tracking-wider">ברוכים הבאים</p>
              <p className="text-2xl font-black text-black leading-none">{currentUser.name}</p>
            </div>
            <div className={`w-14 h-14 rounded-2xl ${currentUser.color} flex items-center justify-center text-3xl border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]`}>
              {currentUser.avatar}
            </div>
          </div>
        </header>

        <main className="max-w-5xl mx-auto w-full flex-1 flex flex-col">
          <div className="flex flex-col sm:flex-row justify-between items-center mb-8 gap-4">
            <h2 className="text-4xl md:text-6xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] tracking-tight text-center sm:text-right">
              {t('chooseGame')}
            </h2>
            
            <div className="flex gap-3">
              <button 
                onClick={handleAdminLobbySelect}
                className="flex items-center gap-2 bg-[#fde68a] px-4 py-3 md:px-6 md:py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all text-black font-black text-sm md:text-base"
              >
                <i className="fa-solid fa-gamepad text-xl"></i>
                <span className="hidden sm:inline">לובי חדרים</span>
              </button>
              <button 
                onClick={handleLeaderboardSelect}
                className="flex items-center gap-2 bg-[#fca5a5] px-4 py-3 md:px-6 md:py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-1 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all text-black font-black text-sm md:text-base"
              >
                <i className="fa-solid fa-trophy text-xl"></i>
                <span className="hidden sm:inline">{t('leaderboard')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 md:gap-6 pb-12">
            {GAMES.map((game, index) => {
              const colors = ['bg-[#fde68a]', 'bg-[#93c5fd]', 'bg-[#6ee7b7]', 'bg-[#fca5a5]', 'bg-[#c4b5fd]', 'bg-[#fdba74]', 'bg-[#f9a8d4]', 'bg-[#7dd3fc]'];
              const bgColor = colors[index % colors.length];
              
              return (
                <button
                  key={game.id}
                  onClick={() => handleGameSelect(game)}
                  className={`${bgColor} aspect-square rounded-3xl border-[5px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)] hover:translate-y-2 hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] transition-all group flex flex-col items-center justify-center p-4 relative overflow-hidden`}
                >
                  {/* Decorative shine */}
                  <div className="absolute top-2 left-2 w-1/3 h-4 bg-white/40 rounded-full rotate-[-15deg]"></div>
                  
                  <div className="text-6xl md:text-8xl mb-2 group-hover:scale-110 group-hover:rotate-6 transition-transform duration-300 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.2)]">
                    {game.icon}
                  </div>
                  <h3 className="text-lg md:text-2xl font-black text-black text-center leading-tight bg-white/70 px-3 py-1 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)] mt-auto">
                    {game.name}
                  </h3>
                </button>
              );
            })}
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
