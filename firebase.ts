
import { initializeApp } from "firebase/app";
import { getDatabase, ref, onValue, set, update, get, remove, push } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyBqU8iK-ywrxeRgZmVfdH65S4etSvQYCSA",
  authDomain: "family-game-hub.firebaseapp.com",
  projectId: "family-game-hub",
  storageBucket: "family-game-hub.firebasestorage.app",
  messagingSenderId: "41592932662",
  appId: "1:41592932662:web:90a8e7db76480bedddcb97",
  measurementId: "G-SF63SK9B6C",
  databaseURL: "https://family-game-hub-default-rtdb.firebaseio.com"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export { ref, onValue, set, update, get, remove, push };
