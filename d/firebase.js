import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, enableIndexedDbPersistence } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCIgXaAd20hX66ziIYb-MJxmpKBh6Rf8S4",
  authDomain: "boonah-fis.firebaseapp.com",
  projectId: "boonah-fis",
  storageBucket: "boonah-fis.firebasestorage.app",
  messagingSenderId: "504103562400",
  appId: "1:504103562400:web:0c9ad9b0646e6303abadc5",
  measurementId: "G-P9YXEMEEQ0"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

enableIndexedDbPersistence(db).catch((err) => {
  console.warn("Offline persistence note:", err.code);
});
