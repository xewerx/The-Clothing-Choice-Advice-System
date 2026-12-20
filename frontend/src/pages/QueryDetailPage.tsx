import { ArrowLeft, Flag, Hourglass, Trash2, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AiBadge, AnswerTypeIcon, Countdown, LangBadge, RatingView, StatsBar, timeAgo } from "../components/widgets";
import { api, type OwnerQuery } from "../lib/api";
import { useSocketEvent } from "../lib/session";

/** FR06 / FR07 - ratings of anonymous Advisors, live statistics, AI evaluations clearly marked. */
export function QueryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [q, setQ] = useState<OwnerQuery | null>(null);
  const [missing, setMissing] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (id) api.query(id).then(setQ).catch(() => setMissing(true));
  }, [id]);

  const onUpdate = useCallback((u: OwnerQuery) => u.id === id && setQ(u), [id]);
  useSocketEvent("query:updated", onUpdate);

  if (missing) return <div className="empty">404</div>;
  if (!q) return <div className="spinner" />;

  const waiting = q.status === "WAITING" && new Date(q.deadlineAt).getTime() > now;
  const aiPending = q.status === "WAITING" && !waiting;

  async function remove() {
    if (!q || !confirm("🗑️ ?")) return;
    await api.deleteQuery(q.id);
    navigate("/my");
  }

  async function report(recId: string) {
    if (!confirm("🚩 ?")) return;
    await api.report(recId);
  }

  return (
    <div className="detail">
      <div className="detail-head">
        <Link to="/my" className="icon-btn" aria-label="back">
          <ArrowLeft size={24} />
        </Link>
        <div className="detail-badges">
          <LangBadge lang={q.language} />
          <span className="badge">
            <AnswerTypeIcon type={q.answerType} size={14} />
          </span>
          {waiting && <Countdown until={q.deadlineAt} />}
        </div>
        <button className="icon-btn danger" onClick={remove} aria-label="delete">
          <Trash2 size={22} />
        </button>
      </div>

      <div className="detail-body">
        <div className="detail-photo card">
          <img src={q.photoUrl} alt="" />
          {q.description && <p className="detail-desc">{q.description}</p>}
        </div>

        <div className="stack">
          <div className="card">
            <StatsBar answerType={q.answerType} stats={q.stats} />
          </div>

          {aiPending && (
            <div className="card ai-pending">
              <Hourglass size={20} /> <AiBadge />
            </div>
          )}

          {q.aiEvaluations.length > 0 && (
            <div className="card ai-card">
              <div className="ai-head">
                <AiBadge />
                <span className="hint">not a human opinion</span>
              </div>
              {q.aiEvaluations.map((e) => (
                <div key={e.id} className="rec rec-ai">
                  <RatingView answerType={q.answerType} rating={e.rating} />
                  <p>{e.advice}</p>
                </div>
              ))}
            </div>
          )}

          {q.recommendations.map((r) => (
            <div key={r.id} className="card rec">
              <div className="rec-head">
                <span className="avatar" aria-label="anonymous">
                  <UserRound size={18} />
                </span>
                <RatingView answerType={q.answerType} rating={r.rating} />
                <span className="muted rec-time">{timeAgo(r.createdAt)}</span>
                {r.comment && (
                  <button className="icon-btn subtle" onClick={() => report(r.id)} aria-label="report" title="🚩">
                    <Flag size={16} />
                  </button>
                )}
              </div>
              {r.comment && <p className="rec-comment">{r.comment}</p>}
            </div>
          ))}

          {q.recommendations.length === 0 && waiting && (
            <div className="empty small">
              <Hourglass size={36} className="pulse" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
