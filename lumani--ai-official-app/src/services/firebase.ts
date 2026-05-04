import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { 
  initializeFirestore, 
  doc, 
  getDocFromServer, 
  enableIndexedDbPersistence 
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);

// Use initializeFirestore with settings to bypass restrictive network environments
export const db = initializeFirestore(app, {
  experimentalForceLongPolling: true,
  ignoreUndefinedProperties: true,
}, firebaseConfig.firestoreDatabaseId);

// Enable persistence for offline resilience in APK/Mobile
try {
  enableIndexedDbPersistence(db).catch((err) => {
    if (err.code === 'failed-precondition') {
      console.warn("Firestore persistence failed: Multiple tabs open.");
    } else if (err.code === 'unimplemented') {
      console.warn("Firestore persistence failed: Browser does not support it.");
    }
  });
} catch (e) {
  console.warn("Persistence initialization error:", e);
}

export const auth = getAuth(app);

// Connectivity check with retry logic for mobile environments
async function testConnection(retries = 3) {
  try {
    // Small delay to allow WebView network stack to stabilize
    if (retries === 3) await new Promise(resolve => setTimeout(resolve, 2000));
    
    await getDocFromServer(doc(db, "test", "connection"));
    console.log("Firestore connected successfully.");
  } catch (error: any) {
    console.warn(`Firestore connection attempt failed (${retries} left):`, error.message);
    if (retries > 0) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      return testConnection(retries - 1);
    }
    
    if (error instanceof Error && (error.message.includes("the client is offline") || error.message.includes("unavailable"))) {
      console.error("Firestore is unavailable. The app will work in offline mode, but some features may be limited.");
    }
  }
}
testConnection();

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo, null, 2));
  throw new Error(JSON.stringify(errInfo));
}
