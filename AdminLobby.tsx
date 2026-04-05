import React, { useState, useEffect } from 'react';
import { db, ref, onValue, remove } from './firebase';
import { User } from './types';

interface AdminLobbyProps {
  onBack: () => void;
  onJoinRoom: (gameId: string, roomId: string) => void;
  currentUser: User;
}

export default function AdminLobby({ onBack, onJoinRoom, currentUser }: AdminLobbyProps) {
  const [triviaRooms, setTriviaRooms] = useState<any[]>([]);
  const [memoryRooms, setMemoryRooms] = useState<any[]>([]);
  const [eretzIrRooms, setEretzIrRooms] = useState<any[]>([]);
  const [drawAndGuessRooms, setDrawAndGuessRooms] = useState<any[]>([]);
  const [tictactoeRooms, setTictactoeRooms] = useState<any[]>([]);
  const [reactionRooms, setReactionRooms] = useState<any[]>([]);
  const [airHockeyRooms, setAirHockeyRooms] = useState<any[]>([]);
  const [tugOfWarRooms, setTugOfWarRooms] = useState<any[]>([]);
  const [checkersRooms, setCheckersRooms] = useState<any[]>([]);
  const [pingPongRooms, setPingPongRooms] = useState<any[]>([]);

  useEffect(() => {
    const unsubTrivia = onValue(ref(db, 'trivia/rooms'), snap => {
      const data = snap.val();
      setTriviaRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubMemory = onValue(ref(db, 'memory/rooms'), snap => {
      const data = snap.val();
      setMemoryRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubEretzIr = onValue(ref(db, 'eretzIr/rooms'), snap => {
      const data = snap.val();
      setEretzIrRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubDrawAndGuess = onValue(ref(db, 'drawAndGuess/rooms'), snap => {
      const data = snap.val();
      setDrawAndGuessRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubTictactoe = onValue(ref(db, 'tictactoe/rooms'), snap => {
      const data = snap.val();
      setTictactoeRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubReaction = onValue(ref(db, 'reaction/rooms'), snap => {
      const data = snap.val();
      setReactionRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubAirHockey = onValue(ref(db, 'airHockey/rooms'), snap => {
      const data = snap.val();
      setAirHockeyRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubTugOfWar = onValue(ref(db, 'tugOfWar/rooms'), snap => {
      const data = snap.val();
      setTugOfWarRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubCheckers = onValue(ref(db, 'checkers/rooms'), snap => {
      const data = snap.val();
      setCheckersRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    const unsubPingPong = onValue(ref(db, 'pingPong/rooms'), snap => {
      const data = snap.val();
      setPingPongRooms(data ? Object.entries(data).map(([id, room]: [string, any]) => ({ ...room, id })) : []);
    });

    return () => {
      unsubTrivia();
      unsubMemory();
      unsubEretzIr();
      unsubDrawAndGuess();
      unsubTictactoe();
      unsubReaction();
      unsubAirHockey();
      unsubTugOfWar();
      unsubCheckers();
      unsubPingPong();
    };
  }, [currentUser]);

  const deleteRoom = async (gamePath: string, roomId: string) => {
    await remove(ref(db, `${gamePath}/rooms/${roomId}`));
  };

  const renderRoomList = (title: string, icon: string, rooms: any[], gamePath: string) => {
    if (rooms.length === 0) return null;

    return (
      <div className="mb-8 bg-white p-6 rounded-3xl border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)]">
        <h3 className="text-2xl font-black text-black mb-4 flex items-center gap-3">
          <span className="text-3xl drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">{icon}</span> {title} ({rooms.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rooms.map((room: any) => (
            <div key={room.id} className="bg-[#fde68a] p-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)] flex justify-between items-center">
              <div>
                <p className="font-black text-black text-lg">חדר: {room.id}</p>
                <p className="text-sm font-bold text-black/70">מארח: {room.hostName || room.hostId}</p>
                <p className="text-sm font-bold text-black/70">סטטוס: {room.status}</p>
                <p className="text-sm font-bold text-black/70">שחקנים: {room.players ? Object.keys(room.players).length : 0}</p>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => onJoinRoom(gamePath, room.id)}
                  className="bg-white text-black hover:bg-slate-100 px-4 py-2 rounded-xl flex items-center justify-center transition-transform hover:-translate-y-1 font-black border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]"
                  title="הצטרף לחדר"
                >
                  הצטרף
                </button>
                {currentUser.name === 'אבא' && (
                  <button 
                    onClick={() => deleteRoom(gamePath, room.id)}
                    className="bg-[#fca5a5] text-black hover:bg-rose-400 w-10 h-10 rounded-xl flex items-center justify-center transition-transform hover:-translate-y-1 border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]"
                    title="מחק חדר"
                  >
                    <i className="fa-solid fa-trash"></i>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const totalRooms = triviaRooms.length + memoryRooms.length + eretzIrRooms.length + drawAndGuessRooms.length + tictactoeRooms.length + reactionRooms.length + airHockeyRooms.length + tugOfWarRooms.length + checkersRooms.length + pingPongRooms.length;

  return (
    <div className="min-h-screen bg-[#aadef0] p-4 md:p-8 text-right flex flex-col" dir="rtl">
      <header className="flex justify-between items-center mb-8 max-w-6xl mx-auto w-full bg-white/60 backdrop-blur-sm p-4 rounded-3xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,0.8)]">
        <button onClick={onBack} className="text-black font-black hover:scale-105 transition-transform flex items-center gap-2 bg-white px-4 py-2 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.8)]">
          <i className="fa-solid fa-arrow-right"></i>
          <span className="hidden sm:inline">חזור</span>
        </button>
        <h2 className="text-2xl md:text-4xl font-black text-black drop-shadow-[2px_2px_0px_rgba(255,255,255,1)] flex items-center gap-3">
          <i className="fa-solid fa-gamepad"></i>
          לובי חדרים פעילים
        </h2>
        <div className="w-20"></div>
      </header>

      <main className="max-w-6xl mx-auto w-full">
        {totalRooms === 0 ? (
          <div className="text-center p-12 bg-white rounded-3xl border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,0.8)]">
            <div className="text-6xl mb-4 drop-shadow-[2px_2px_0px_rgba(0,0,0,0.3)]">✨</div>
            <h3 className="text-2xl font-black text-black/50">אין חדרים פעילים כרגע</h3>
          </div>
        ) : (
          <>
            {renderRoomList('טריוויה', '🧠', triviaRooms, 'trivia')}
            {renderRoomList('ארץ עיר', '🌍', eretzIrRooms, 'eretzIr')}
            {renderRoomList('צייר ונחש', '🎨', drawAndGuessRooms, 'drawAndGuess')}
            {renderRoomList('זיכרון', '🧩', memoryRooms, 'memory')}
            {renderRoomList('איקס עיגול', '❌', tictactoeRooms, 'tictactoe')}
            {renderRoomList('משחק תגובה', '⚡', reactionRooms, 'reaction')}
            {renderRoomList('הוקי אוויר', '🏒', airHockeyRooms, 'airHockey')}
            {renderRoomList('משיכת חבל', '🪢', tugOfWarRooms, 'tugOfWar')}
            {renderRoomList('דמקה', '🏁', checkersRooms, 'checkers')}
            {renderRoomList('פינג פונג', '🏓', pingPongRooms, 'pingPong')}
          </>
        )}
      </main>
    </div>
  );
}
