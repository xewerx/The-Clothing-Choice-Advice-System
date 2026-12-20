import { Bot, Camera, Hourglass, Star, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LangBadge, timeAgo } from "../components/widgets";
import { api, type OwnerQuery } from "../lib/api";
import { useSocketEvent } from "../lib/session";

/** Customer's own queries with live statistics (FR06). */
export function MyQueriesPage() {
  const [queries, setQueries] = useState<OwnerQuery[] | null>(null);

  useEffect(() => {
    api.myQueries().then(setQueries);
  }, []);

  const onUpdate = useCallback((q: OwnerQuery) => {
    setQueries((prev) => prev?.map((x) => (x.id === q.id ? q : x)) ?? prev);
  }, []);
  useSocketEvent("query:updated", onUpdate);

  if (!queries) return <div className="spinner" />;
  if (!queries.length)
    return (
      <div className="empty">
        <Camera size={56} />
        <Link to="/" className="btn btn-primary">
          <Camera size={20} />
        </Link>
      </div>
    );

  return (
    <div className="grid">
      {queries.map((q) => (
        <Link key={q.id} to={`/my/${q.id}`} className="card tile">
          <div className="tile-img">
            <img src={q.photoUrl} alt="" loading="lazy" />
            {q.status === "WAITING" && (
              <span className="tile-status" title="waiting">
                <Hourglass size={16} />
              </span>
            )}
            {q.aiEvaluations.length > 0 && (
              <span className="tile-status tile-ai" title="AI">
                <Bot size={16} />
              </span>
            )}
          </div>
          <div className="tile-body">
            <div className="tile-stats">
              {q.answerType === "STARS" ? (
                <span>
                  <Star size={16} fill="currentColor" className="c-star" /> {q.stats.average?.toFixed(1) ?? "–"}
                </span>
              ) : (
                <>
                  <span className="c-like">
                    <ThumbsUp size={16} /> {q.stats.likes}
                  </span>
                  <span className="c-dislike">
                    <ThumbsDown size={16} /> {q.stats.dislikes}
                  </span>
                </>
              )}
              <span className="muted">
                <Users size={14} /> {q.stats.count}
              </span>
            </div>
            <div className="tile-meta">
              <LangBadge lang={q.language} />
              <span className="muted">{timeAgo(q.createdAt)}</span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
