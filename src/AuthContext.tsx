import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from "react";
import { getCurrentUser, type CurrentUser } from "./services/authApi";

type AuthContextValue = {
    user: CurrentUser | null;
    authenticate: (user: CurrentUser) => void;
    clearSession: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<CurrentUser | null>(null);

    const clearSession = useCallback(() => setUser(null), []);
    const authenticate = useCallback((nextUser: CurrentUser) => {
        setUser(nextUser);
    }, []);

    useEffect(() => {
        const handleExpiredSession = () => clearSession();
        window.addEventListener("app:session-expired", handleExpiredSession);
        return () =>
            window.removeEventListener("app:session-expired", handleExpiredSession);
    }, [clearSession]);

    useEffect(() => {
        if (!user) return;

        let isCurrent = true;
        let checkInProgress = false;
        const checkSession = async () => {
            if (checkInProgress) return;
            checkInProgress = true;
            try {
                const currentUser = await getCurrentUser();
                if (isCurrent) {
                    setUser((previousUser) => {
                        if (
                            previousUser?.userId === currentUser.userId &&
                            previousUser.username === currentUser.username &&
                            previousUser.fullName === currentUser.fullName &&
                            previousUser.role === currentUser.role &&
                            previousUser.mustChangePassword ===
                                currentUser.mustChangePassword
                        ) {
                            return previousUser;
                        }
                        return currentUser;
                    });
                }
            } catch {
                if (isCurrent) clearSession();
            } finally {
                checkInProgress = false;
            }
        };

        const intervalId = window.setInterval(checkSession, 15000);
        window.addEventListener("focus", checkSession);
        return () => {
            isCurrent = false;
            window.clearInterval(intervalId);
            window.removeEventListener("focus", checkSession);
        };
    }, [user, clearSession]);

    return (
        <AuthContext.Provider value={{ user, authenticate, clearSession }}>
            {children}
        </AuthContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider.");
    }
    return context;
}
