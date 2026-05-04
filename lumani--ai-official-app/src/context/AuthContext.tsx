import React, { createContext, useContext, useState, useEffect } from "react";
import { 
  onAuthStateChanged, 
  User as FirebaseUser, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut 
} from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../services/firebase";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  level: string;
  progress: number;
  isSubscribed: boolean;
  subscriptionExpiry: string | null;
  lastSessionDate: string | null;
  dailyMinutesUsed: number;
  isAdmin: boolean;
}

const ADMIN_EMAILS = ["caiovms12@gmail.com"];

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const enrichUserProfile = (data: UserProfile): UserProfile => {
    if (ADMIN_EMAILS.includes(data.email)) {
      return { ...data, isAdmin: true };
    }
    return data;
  };

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Use onSnapshot for real-time updates to the user profile
        unsubscribeProfile = onSnapshot(doc(db, "users", firebaseUser.uid), (snapshot) => {
          if (snapshot.exists()) {
            setUser(enrichUserProfile(snapshot.data() as UserProfile));
          } else {
            console.warn("User profile missing in Firestore");
            setUser(null);
          }
          setLoading(false);
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
          setLoading(false);
        });
      } else {
        if (unsubscribeProfile) unsubscribeProfile();
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      // Wait for onAuthStateChanged to handle the state to avoid race conditions
      const userDoc = await getDoc(doc(db, "users", userCredential.user.uid));
      if (!userDoc.exists()) {
        throw new Error("Perfil não encontrado. Por favor, contate o suporte.");
      }
      setUser(enrichUserProfile(userDoc.data() as UserProfile));
    } catch (error: any) {
      console.error("Login Error:", error);
      let message = "Dados de acesso incorretos.";
      if (error.code === "auth/user-not-found") message = "Usuário não encontrado.";
      if (error.code === "auth/wrong-password") message = "Senha incorreta.";
      if (error.code === "auth/invalid-credential") message = "Credenciais inválidas. Verifique seu email e senha.";
      if (error.code === "auth/too-many-requests") message = "Muitas tentativas. Tente novamente mais tarde.";
      throw new Error(message);
    }
  };

  const register = async (name: string, email: string, password: string) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const userId = userCredential.user.uid;
      
      const newProfile: UserProfile = {
        id: userId,
        name,
        email,
        level: "Beginner",
        progress: 0,
        isSubscribed: false,
        subscriptionExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        lastSessionDate: new Date().toISOString().split("T")[0],
        dailyMinutesUsed: 0,
        isAdmin: ADMIN_EMAILS.includes(email)
      };

      await setDoc(doc(db, "users", userId), { 
        ...newProfile,
        createdAt: serverTimestamp()
      });
      
      // Force sign out so user has to log in manually as requested
      await signOut(auth);
      setUser(null);
      
      return true;
    } catch (error: any) {
      console.error("Registration Error:", error);
      let message = "Erro ao criar conta.";
      if (error.code === "auth/email-already-in-use") message = "Este email já está em uso.";
      if (error.code === "auth/weak-password") message = "A senha é muito fraca.";
      if (error.code === "auth/invalid-email") message = "Email inválido.";
      throw new Error(message);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
  };

  const updateProfile = async (data: Partial<UserProfile>) => {
    if (!user) return;
    const updated = { ...user, ...data };
    await setDoc(doc(db, "users", user.id), updated, { merge: true });
    setUser(updated);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
