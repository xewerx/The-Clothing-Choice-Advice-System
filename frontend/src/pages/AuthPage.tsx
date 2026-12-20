import { KeyRound, LogIn, Mail, Shirt, UserPlus, UserRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { LanguagePicker } from "../components/LanguagePicker";
import { ApiError, api } from "../lib/api";
import { countryName, flag } from "../lib/locale";
import { useSession } from "../lib/session";

const ERRORS: Record<string, string> = {
  invalid_credentials: "Wrong email or password",
  email_taken: "This email is already registered",
  validation_error: "Please check the form",
};

/** FR01 - register (email, password, country, languages) and log in. */
export function AuthPage() {
  const { config, setMe } = useSession();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [country, setCountry] = useState("PL");
  const [languages, setLanguages] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "register" && languages.length === 0) return setError("Choose at least one language");
    setBusy(true);
    try {
      const { user } =
        mode === "login"
          ? await api.login(email, password)
          : await api.register({ email, password, username, country, languages });
      setMe(user);
    } catch (err) {
      setError(err instanceof ApiError ? (ERRORS[err.code] ?? err.code) : "Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <form className="card auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <Shirt size={44} />
          <h1>Outfit Advice</h1>
        </div>

        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>
            <LogIn size={18} /> Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={mode === "register" ? "on" : ""}
            onClick={() => setMode("register")}
          >
            <UserPlus size={18} /> Register
          </button>
        </div>

        <label className="field">
          <Mail size={18} />
          <input type="email" required autoComplete="email" placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <KeyRound size={18} />
          <input
            type="password"
            required
            minLength={mode === "register" ? 8 : undefined}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {mode === "register" && config && (
          <>
            <label className="field">
              <UserRound size={18} />
              <input required minLength={2} maxLength={40} placeholder="name" value={username} onChange={(e) => setUsername(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-flag">{flag(country)}</span>
              <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="country">
                {config.countries.map((c) => (
                  <option key={c} value={c}>
                    {flag(c)} {countryName(c)}
                  </option>
                ))}
              </select>
            </label>
            <div className="field-block">
              <span className="field-caption">🗣️</span>
              <LanguagePicker options={config.languages} value={languages} onChange={setLanguages} />
            </div>
          </>
        )}

        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary btn-lg" disabled={busy}>
          {mode === "login" ? <LogIn size={20} /> : <UserPlus size={20} />}
          {mode === "login" ? "Log in" : "Create account"}
        </button>
        {mode === "login" && <p className="hint">Demo: anna@demo.local / password123</p>}
      </form>
    </div>
  );
}
