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

    return () => {
      unsubTrivia();
      unsubMemory();
      unsubEretzIr();
      unsubDrawAndGuess();
      unsubTictactoe();
    };
  }, [currentUser]);

  const deleteRoom = async (gamePath: string, roomId: string) => {
    await remove(ref(db, `${gamePath}/rooms/${roomId}`));
  };

  const renderRoomList = (title: string, icon: string, rooms: any[], gamePath: string) => {
    if (rooms.length === 0) return null;

    return (
      <div className="mb-8 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <h3 className="text-2xl font-black text-slate-800 mb-4 flex items-center gap-3">
          <span className="text-3xl">{icon}</span> {title} ({rooms.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rooms.map((room: any) => (
            <div key={room.id} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex justify-between items-center">
              <div>
                <p className="font-bold text-slate-700">חדר: {room.id}</p>
                <p className="text-sm text-slate-500">מארח: {room.hostName || room.hostId}</p>
                <p className="text-sm text-slate-500">סטטוס: {room.status}</p>
                <p className="text-sm text-slate-500">שחקנים: {room.players ? Object.keys(room.players).length : 0}</p>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => onJoinRoom(gamePath, room.id)}
                  className="bg-indigo-100 text-indigo-600 hover:bg-indigo-200 px-4 py-2 rounded-xl flex items-center justify-center transition-colors font-bold"
                  title="הצטרף לחדר"
                >
                  הצטרף
                </button>
                {currentUser.name === 'אבא' && (
                  <button 
                    onClick={() => deleteRoom(gamePath, room.id)}
                    className="bg-rose-100 text-rose-600 hover:bg-rose-200 w-10 h-10 rounded-xl flex items-center justify-center transition-colors"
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

  const totalRooms = triviaRooms.length + memoryRooms.length + eretzIrRooms.length + drawAndGuessRooms.length + tictactoeRooms.length;

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-12 text-right" dir="rtl">
      <header className="flex justify-between items-center mb-12 max-w-6xl mx-auto">
        <button onClick={onBack} className="text-slate-500 font-bold hover:text-slate-800 transition-colors flex items-center gap-2">
          <i className="fa-solid fa-arrow-right"></i> חזור
        </button>
        <h2 className="text-3xl md:text-5xl font-black text-slate-900 flex items-center gap-4">
          <i className="fa-solid fa-gamepad text-indigo-600"></i>
          לובי חדרים פעילים
        </h2>
      </header>

      <main className="max-w-6xl mx-auto">
        {totalRooms === 0 ? (
          <div className="text-center p-12 bg-white rounded-3xl shadow-sm border border-slate-100">
            <div className="text-6xl mb-4">✨</div>
            <h3 className="text-2xl font-bold text-slate-600">אין חדרים פעילים כרגע</h3>
          </div>
        ) : (
          <>
            {renderRoomList('טריוויה', '🧠', triviaRooms, 'trivia')}
            {renderRoomList('ארץ עיר', '🌍', eretzIrRooms, 'eretzIr')}
            {renderRoomList('צייר ונחש', '🎨', drawAndGuessRooms, 'drawAndGuess')}
            {renderRoomList('זיכרון', '🧩', memoryRooms, 'memory')}
            {renderRoomList('איקס עיגול', '❌', tictactoeRooms, 'tictactoe')}
          </>
        )}
      </main>
    </div>
  );
}
