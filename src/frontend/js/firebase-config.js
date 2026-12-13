// Room4U - Firebase Web App configuration
// Replace these placeholder values with the Firebase Web App config
// provided by the owner of the Room4U Firebase TEST project.
// Do not commit private credentials, passwords, ID tokens, or .env files.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyATqf37Y65tRTiWU2pOna6RZ5VzTBR9fOo",
  authDomain: "room4u-72f4b.firebaseapp.com",
  projectId: "room4u-72f4b",
  storageBucket: "room4u-72f4b.firebasestorage.app",
  messagingSenderId: "71712527014",
  appId: "1:71712527014:web:3d82a47be5edf866005a67",
  measurementId: "G-G859P6JYJF"
};

const requiredConfigKeys = ["apiKey", "authDomain", "projectId", "appId"];

export function isFirebaseConfigured() {
  return requiredConfigKeys.every((key) => {
    const value = firebaseConfig[key];
    return typeof value === "string" && value.trim() !== "" && !value.startsWith("YOUR_") && !value.includes("CỦA_BẠN");
  });
}

// Firebase initialization is safe with placeholders. Authentication actions
// are blocked by auth.js until the real Web App config has been supplied.
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

export { firebaseApp, auth };
