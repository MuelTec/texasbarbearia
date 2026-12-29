// Contexto de autenticação: login Google + papel admin
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, firebaseReady } from './firebase';
import { assinarAdminEmail } from './admins';

type Role = 'admin' | 'cliente' | null;

interface AuthState {
  user: User | null;
  role: Role;
  loading: boolean;
  demo: boolean; // true = Firebase não configurado
  signInGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(firebaseReady);

  useEffect(() => {
    if (!firebaseReady || !auth) {
      setLoading(false);
      return;
    }

    // Resultado de redirect (iOS Safari bloqueia popup)
    getRedirectResult(auth).catch(() => {});

    let unsubAdmin: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (unsubAdmin) {
        unsubAdmin();
        unsubAdmin = null;
      }

      if (u) {
        // Checa custom claim primeiro (se existir, é admin instantâneo)
        const claims = (await u.getIdTokenResult()).claims;
        const claimRole = claims['role'] as string | undefined;

        if (claimRole === 'admin') {
          setRole('admin');
          setLoading(false);
        } else {
          // Assina em tempo real o doc admins/{email} do Firestore:
          // ao ser adicionado ou removido pelo painel, o papel atualiza na hora
          unsubAdmin = assinarAdminEmail(u.email, (isAdmin) => {
            setRole(isAdmin ? 'admin' : 'cliente');
            setLoading(false);
          });
        }
      } else {
        setRole(null);
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubAdmin) unsubAdmin();
    };
  }, []);

  const signInGoogle = async () => {
    if (!auth || !googleProvider) return;
    // Sempre pergunta qual conta usar — depois de "Sair", o cookie do Google
    // faz o login silencioso na conta errada e o fluxo trava.
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      // usuário fechou o popup → não é erro
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      // popup realmente bloqueado (iOS/Safari) → tenta por redirect
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
        } catch {}
        return;
      }
      console.error('[auth] login Google falhou:', code, e);
      alert('Não consegui abrir o login do Google. Tente de novo.');
    }
  };

  const logout = async () => {
    if (auth) await signOut(auth);
  };

  return (
    <AuthCtx.Provider
      value={{
        user,
        role,
        loading,
        demo: !firebaseReady,
        signInGoogle,
        logout,
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth fora do AuthProvider');
  return ctx;
}
