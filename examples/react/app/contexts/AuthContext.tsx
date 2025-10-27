import { createVault, type VaultClient } from "@ncryptvault/sdk";
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

interface AuthContextType {
  vaultClient: VaultClient | null;
  isAuthenticated: boolean;
  user: any;
  sessionToken: string | null;
  password: string | null;
  loading: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
  serverUrl?: string;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({
  children,
  serverUrl = "http://localhost:3000/api",
}) => {
  const [vaultClient] = useState<VaultClient>(() =>
    createVault({ mode: "client", serverUrl })
  );
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Restore session from localStorage on mount
  useEffect(() => {
    const storedSessionToken = localStorage.getItem("sessionToken");
    const storedPassword = localStorage.getItem("password");
    const storedUser = localStorage.getItem("user");

    if (storedSessionToken && storedPassword && storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setSessionToken(storedSessionToken);
        setPassword(storedPassword);
        setUser(parsedUser);
        (vaultClient as any).setSessionToken?.(storedSessionToken);
        setIsAuthenticated(true);
      } catch (err) {
        // If parsing fails, clear localStorage
        localStorage.removeItem("sessionToken");
        localStorage.removeItem("password");
        localStorage.removeItem("user");
        setError("Failed to restore session");
      }
    }
    setLoading(false);
  }, [vaultClient]);

  const login = async (username: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await vaultClient.login({ username, password });
      setSessionToken(response.sessionToken);
      setPassword(password);
      (vaultClient as any).setSessionToken?.(response.sessionToken);
      setUser(response.user);
      setIsAuthenticated(true);

      // Save to localStorage
      localStorage.setItem("sessionToken", response.sessionToken);
      localStorage.setItem("password", password);
      localStorage.setItem("user", JSON.stringify(response.user));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const register = async (username: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      await vaultClient.register({ username, password });
      // After successful registration, automatically log in
      // await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setIsAuthenticated(false);
    setUser(null);
    setSessionToken(null);
    setPassword(null);
    setError(null);

    // Clear localStorage
    localStorage.removeItem("sessionToken");
    localStorage.removeItem("password");
    localStorage.removeItem("user");
  };

  return (
    <AuthContext.Provider
      value={{
        vaultClient,
        isAuthenticated,
        user,
        sessionToken,
        password,
        loading,
        error,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
