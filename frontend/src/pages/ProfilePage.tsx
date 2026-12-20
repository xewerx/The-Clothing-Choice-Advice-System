import { Coins, LogOut, Mail, Save, Trash2, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { LanguagePicker } from "../components/LanguagePicker";
import { CountryBadge, timeAgo } from "../components/widgets";
import { ApiError, api } from "../lib/api";
import { useSession } from "../lib/session";

/** FR02 languages, FR08 points balance, NFR11 account deletion. */
export function ProfilePage() {
  const { me, config, setMe, logout } = useSession();
  const [languages, setLanguages] = useState<string[]>(me?.languages ?? []);
  const [username, setUsername] = useState(me?.username ?? "");
  const [history, setHistory] = useState<{ amount: number; reason: string; createdAt: string }[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.points().then((p) => setHistory(p.history));
  }, [me?.priorityPoints]);

  if (!me || !config) return null;
  const dirty = username !== me.username || languages.join() !== me.languages.join();

  async function save() {
    setError(null);
    if (!languages.length) return setError("🗣️ ≥ 1");
    try {
      setMe(await api.updateMe({ username, languages }));
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      setError(err instanceof ApiError ? err.code : "error");
    }
  }

  async function deleteAccount() {
    const password = prompt("🗑️ Delete account and all photos permanently? Enter your password:");
    if (!password) return;
    try {
      await api.deleteAccount(password);
      setMe(null);
    } catch (err) {
      alert(err instanceof ApiError ? err.code : "error");
    }
  }

  return (
    <div className="stack narrow">
      <div className="card profile-head">
        <span className="avatar big">
          <UserRound size={32} />
        </span>
        <div>
          <div className="profile-name">{me.username}</div>
          <div className="muted">
            <Mail size={14} /> {me.email}
          </div>
          <CountryBadge country={me.country} />
        </div>
        <div className="points big" title="priority points">
          <Coins size={28} /> {me.priorityPoints}
        </div>
      </div>

      <div className="card stack-sm">
        <label className="field">
          <UserRound size={18} />
          <input value={username} minLength={2} maxLength={40} onChange={(e) => setUsername(e.target.value)} aria-label="name" />
        </label>
        <div className="field-block">
          <span className="field-caption">🗣️</span>
          <LanguagePicker options={config.languages} value={languages} onChange={setLanguages} />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={!dirty} onClick={save} aria-label="save">
          <Save size={20} /> {saved && "✔️"}
        </button>
      </div>

      {history.length > 0 && (
        <div className="card">
          <div className="section-title">
            <Coins size={18} />
          </div>
          <ul className="ledger">
            {history.map((h, i) => (
              <li key={i}>
                <span className="c-like">+{h.amount}</span>
                <span>⭐</span>
                <span className="muted">{timeAgo(h.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="row-between">
        <button className="btn" onClick={logout} aria-label="log out">
          <LogOut size={20} />
        </button>
        <button className="btn btn-danger" onClick={deleteAccount} aria-label="delete account">
          <Trash2 size={20} />
        </button>
      </div>
    </div>
  );
}
