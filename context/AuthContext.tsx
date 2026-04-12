import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, User } from 'firebase/auth';
import { auth } from '@/firebaseConfig';

interface AuthContextProps {
    user: User | null;
    isAuthenticated: boolean;
    loading: boolean;
    signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextProps>({
    user: null,
    isAuthenticated: false,
    loading: true,
    signOut: async () => { },
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [isEmailVerified, setIsEmailVerified] = useState(false);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            setUser(firebaseUser);
            setIsEmailVerified(firebaseUser ? firebaseUser.emailVerified : false);
            setLoading(false);
        });
        return unsubscribe;
    }, []);

    const signOut = async () => {
        try {
            await firebaseSignOut(auth);
        } catch (error) {
            console.error('\u00c7\u0131k\u0131\u015f yap\u0131l\u0131rken hata olu\u015ftu:', error);
        }
    };

    // Kullanici hem giris yapmis hem de e-postasini dogrulamis olmali
    const isAuthenticated = !!user && isEmailVerified;

    return (
        <AuthContext.Provider value={{ user, isAuthenticated, loading, signOut }}>
            {children}
        </AuthContext.Provider>
    );
};
