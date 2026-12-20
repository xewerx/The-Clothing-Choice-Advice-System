import { Check, Coins, Globe2, Power, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { LangBadge, LikeDislike, Stars, timeAgo } from "../components/widgets";
import { ApiError, type FeedItem, api } from "../lib/api";
import { useSession, useSocketEvent } from "../lib/session";

const RATE_ERRORS: Record<string, string> = {
  comment_rejected: "🚫 💬",
  too_many_ratings: "⏳",
  already_rated: "✔️",
  query_expired: "⌛",
  not_eligible: "🚫",
};

/** FR02 availability, FR05 live feed of queries + rating, FR08 points. */
export function AdvisePage() {
  const { me, setMe } = useSession();
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(() => {
    api.feed().then((f) => setItems(f.items));
  }, []);

  useEffect(load, [load, me?.available]);
  useSocketEvent("feed:changed", load); // new queries appear without refreshing

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  if (!me) return null;

  async function toggle() {
    setMe(await api.setAvailability(!me!.available));
  }

  function onRated(id: string, points: number, total?: number) {
    setItems((prev) => prev?.filter((i) => i.id !== id) ?? prev);
    if (total !== undefined) setMe({ ...me!, priorityPoints: total });
    setToast(points > 0 ? `+${points} 🪙` : "✔️");
  }

  return (
    <div className="stack">
      <div className="card advise-head">
        <button className={`toggle ${me.available ? "toggle-on" : ""}`} onClick={toggle} aria-pressed={me.available} aria-label="availability">
          <Power size={22} />
          <span className="toggle-track">
            <span className="toggle-thumb" />
          </span>
        </button>
        <div className="advise-langs">
          {me.languages.map((l) => (
            <LangBadge key={l} lang={l} />
          ))}
        </div>
        <span className="points" title="priority points">
          <Coins size={20} /> {me.priorityPoints}
        </span>
      </div>

      {!me.available ? (
        <div className="empty">
          <Power size={56} />
        </div>
      ) : !items ? (
        <div className="spinner" />
      ) : items.length === 0 ? (
        <div className="empty">
          <Check size={56} />
        </div>
      ) : (
        <div className="feed">
          {items.map((item) => (
            <FeedCard key={item.id} item={item} onRated={onRated} />
          ))}
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function FeedCard({ item, onRated }: { item: FeedItem; onRated: (id: string, points: number, total?: number) => void }) {
  const { config } = useSession();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maxLen = config?.commentMaxLength ?? 200;
  const canSend = rating !== null || (item.commentAllowed && comment.trim().length > 0);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.rate(item.id, { rating, comment: item.commentAllowed && comment.trim() ? comment.trim() : null });
      onRated(item.id, res.pointsAwarded, res.priorityPoints);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "error";
      if (code === "already_rated" || code === "query_expired") onRated(item.id, 0);
      setError(RATE_ERRORS[code] ?? code);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card feed-card">
      <div className="feed-img">
        <img src={item.photoUrl} alt="" loading="lazy" />
        <div className="feed-badges">
          <LangBadge lang={item.language} />
          {item.match === "fallback" && (
            <span className="badge" title="other language">
              <Globe2 size={14} />
            </span>
          )}
          <span className="badge">{timeAgo(item.createdAt)}</span>
        </div>
      </div>
      <div className="feed-body">
        {item.description && <p className="feed-desc">{item.description}</p>}
        <div className="feed-rate">
          {item.answerType === "STARS" ? <Stars value={rating} onChange={setRating} size={34} /> : <LikeDislike value={rating} onChange={setRating} />}
        </div>
        {item.commentAllowed && (
          <div className="comment-box">
            <input
              className="input"
              maxLength={maxLen}
              placeholder="💬"
              aria-label="comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <span className="counter">
              {comment.length}/{maxLen}
            </span>
          </div>
        )}
        {error && <p className="error center">{error}</p>}
        <button className="btn btn-primary" disabled={!canSend || busy} onClick={send} aria-label="send">
          <Send size={20} />
        </button>
      </div>
    </article>
  );
}
