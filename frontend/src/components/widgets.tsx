import { Bot, Clock, MessageSquare, Star, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import type { AnswerType, Stats } from "../lib/api";
import { countryName, flag, languageFlag, languageName } from "../lib/locale";

export function Stars({
  value,
  onChange,
  size = 28,
}: {
  value: number | null;
  onChange?: (v: number) => void;
  size?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="stars" role={onChange ? "radiogroup" : "img"} aria-label={`${value ?? 0}/5`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, shown - (n - 1)));
        const star = (
          <span className="star-wrap" style={{ width: size, height: size }}>
            <Star size={size} className="star-empty" />
            <span className="star-fill" style={{ width: `${fill * 100}%` }}>
              <Star size={size} fill="currentColor" />
            </span>
          </span>
        );
        return onChange ? (
          <button
            key={n}
            type="button"
            className="icon-btn star-btn"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n}/5`}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onChange(n)}
          >
            {star}
          </button>
        ) : (
          <span key={n}>{star}</span>
        );
      })}
    </div>
  );
}

export function LikeDislike({ value, onChange }: { value: number | null; onChange?: (v: number) => void }) {
  return (
    <div className="likes">
      <button
        type="button"
        className={`like-btn like ${value === 1 ? "active" : ""}`}
        aria-label="👍"
        aria-pressed={value === 1}
        disabled={!onChange}
        onClick={() => onChange?.(1)}
      >
        <ThumbsUp size={26} />
      </button>
      <button
        type="button"
        className={`like-btn dislike ${value === 0 ? "active" : ""}`}
        aria-label="👎"
        aria-pressed={value === 0}
        disabled={!onChange}
        onClick={() => onChange?.(0)}
      >
        <ThumbsDown size={26} />
      </button>
    </div>
  );
}

/** Read-only display of a single rating. */
export function RatingView({ answerType, rating }: { answerType: AnswerType; rating: number | null }) {
  if (rating === null) return null;
  if (answerType === "STARS") return <Stars value={rating} size={18} />;
  return rating === 1 ? <ThumbsUp size={20} className="c-like" aria-label="👍" /> : <ThumbsDown size={20} className="c-dislike" aria-label="👎" />;
}

/** FR06 - live statistics: average stars (main indicator) or likes/dislikes, and number of ratings. */
export function StatsBar({ answerType, stats }: { answerType: AnswerType; stats: Stats }) {
  return (
    <div className="stats">
      {answerType === "STARS" ? (
        <div className="stat-main">
          <span className="stat-big">{stats.average?.toFixed(1) ?? "–"}</span>
          <Stars value={stats.average} size={22} />
        </div>
      ) : (
        <div className="stat-main">
          <span className="stat-pill c-like">
            <ThumbsUp size={20} /> {stats.likes}
          </span>
          <span className="stat-pill c-dislike">
            <ThumbsDown size={20} /> {stats.dislikes}
          </span>
          {stats.count > 0 && (
            <div className="like-bar" aria-hidden>
              <div style={{ width: `${(stats.likes / stats.count) * 100}%` }} />
            </div>
          )}
        </div>
      )}
      <div className="stat-sub">
        <span title="#">
          <Users size={16} /> {stats.count}
        </span>
        <span title="💬">
          <MessageSquare size={16} /> {stats.comments}
        </span>
      </div>
    </div>
  );
}

export function LangBadge({ lang }: { lang: string }) {
  return (
    <span className="badge" title={languageName(lang)} aria-label={languageName(lang)}>
      {languageFlag(lang)} {lang === "any" ? "" : lang.toUpperCase()}
    </span>
  );
}

export function CountryBadge({ country }: { country: string }) {
  return (
    <span className="badge" title={countryName(country)}>
      {flag(country)} {country}
    </span>
  );
}

export function AnswerTypeIcon({ type, size = 18 }: { type: AnswerType; size?: number }) {
  return type === "STARS" ? (
    <Star size={size} aria-label="1-5" />
  ) : (
    <span className="inline-icons" aria-label="👍/👎">
      <ThumbsUp size={size} />
      <ThumbsDown size={size} />
    </span>
  );
}

export function AiBadge() {
  return (
    <span className="badge badge-ai" title="AI">
      <Bot size={16} /> AI
    </span>
  );
}

export function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, new Date(until).getTime() - now);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return (
    <span className="badge badge-time" title="⏱">
      <Clock size={14} /> {m}:{String(s).padStart(2, "0")}
    </span>
  );
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.floor(s)}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return new Date(iso).toLocaleDateString();
}
