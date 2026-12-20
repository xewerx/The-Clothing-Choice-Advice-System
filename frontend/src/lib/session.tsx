import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { api, type Me, type PublicConfig } from "./api";

interface Session {
  me: Me | null;
  config: PublicConfig | null;
  loading: boolean;
  socket: Socket | null;
  setMe: (me: Me | null) => void;
  refreshMe: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    Promise.all([api.config().then(setConfig), api.me().then(setMe).catch(() => setMe(null))]).finally(() =>
      setLoading(false),
    );
  }, []);

  // one realtime connection per logged-in session (presence = "logged in", FR02)
  useEffect(() => {
    if (!me?.id) return;
    const s = io({ path: "/socket.io", withCredentials: true });
    setSocket(s);
    return () => {
      s.disconnect();
      setSocket(null);
    };
  }, [me?.id]);

  const refreshMe = useCallback(async () => setMe(await api.me()), []);
  const logout = useCallback(async () => {
    await api.logout();
    setMe(null);
  }, []);

  return <Ctx.Provider value={{ me, config, loading, socket, setMe, refreshMe, logout }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside provider");
  return s;
}

/** Subscribe to a realtime event for the lifetime of a component. */
export function useSocketEvent<T>(event: string, handler: (payload: T) => void) {
  const { socket } = useSession();
  useEffect(() => {
    if (!socket) return;
    socket.on(event, handler);
    return () => {
      socket.off(event, handler);
    };
  }, [socket, event, handler]);
}
