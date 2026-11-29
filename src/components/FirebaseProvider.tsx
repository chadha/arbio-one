import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
 auth,
 signInWithGooglePopup,
 signOutUser,
 testFirestoreConnection,
} from '../firebase';

interface FirebaseContextValue {
 user: User | null;
 authReady: boolean;
 firestoreConnected: boolean;
 signIn: () => Promise<void>;
 signOut: () => Promise<void>;
 authError: string | null;
}

const FirebaseContext = createContext<FirebaseContextValue>({
 user: null,
 authReady: false,
 firestoreConnected: false,
 signIn: async () => {},
 signOut: async () => {},
 authError: null,
});

export function useFirebase() {
 return useContext(FirebaseContext);
}

interface ErrorBoundaryState {
 hasError: boolean;
 message: string;
}

export class AppErrorBoundary extends React.Component<
 { children: React.ReactNode },
 ErrorBoundaryState
> {
 constructor(props: { children: React.ReactNode }) {
 super(props);
 this.state = { hasError: false, message: '' };
 }

 static getDerivedStateFromError(error: Error): ErrorBoundaryState {
 return {
 hasError: true,
 message: error?.message || 'Unexpected application error.',
 };
 }

 render() {
 if (this.state.hasError) {
 return (
 <div className="min-h-screen flex items-center justify-center bg-ivory p-6">
 <div className="max-w-md w-full bg-linen border border-ink/8 rounded-lg p-6 space-y-3">
 <h1 className="font-display text-base font-semibold text-ink">
 Arbio Intelligence Recovery
 </h1>
 <p className="text-xs text-terracotta break-words">{this.state.message}</p>
 <button
 type="button"
 onClick={() => this.setState({ hasError: false, message: '' })}
 className="px-4 py-2 rounded-md bg-ink text-ivory text-xs font-medium cursor-pointer"
 >
 Reload View
 </button>
 </div>
 </div>
 );
 }
 return this.props.children;
 }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
 const [user, setUser] = useState<User | null>(null);
 const [authReady, setAuthReady] = useState(false);
 const [firestoreConnected, setFirestoreConnected] = useState(false);
 const [authError, setAuthError] = useState<string | null>(null);

 useEffect(() => {
 void testFirestoreConnection().then(setFirestoreConnected);
 const unsub = onAuthStateChanged(auth, (nextUser) => {
 setUser(nextUser);
 setAuthReady(true);
 });
 return () => unsub();
 }, []);

 const signIn = async () => {
 setAuthError(null);
 try {
 await signInWithGooglePopup();
 } catch (err) {
 setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
 }
 };

 const signOut = async () => {
 setAuthError(null);
 try {
 await signOutUser();
 } catch (err) {
 setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
 }
 };

 return (
 <AppErrorBoundary>
 <FirebaseContext.Provider
 value={{
 user,
 authReady,
 firestoreConnected,
 signIn,
 signOut,
 authError,
 }}
 >
 {children}
 </FirebaseContext.Provider>
 </AppErrorBoundary>
 );
}
