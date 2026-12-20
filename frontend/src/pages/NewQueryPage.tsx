import { Camera, ImagePlus, Send, Timer, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnswerTypeIcon } from "../components/widgets";
import { ApiError, type AnswerType, api } from "../lib/api";
import { resizeImage } from "../lib/image";
import { languageFlag, languageName } from "../lib/locale";
import { useSession } from "../lib/session";

/** FR03 - photo (camera or gallery), optional description, language, answer type, waiting time. */
export function NewQueryPage() {
  const { me, config } = useSession();
  const navigate = useNavigate();
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState(me?.languages[0] ?? "any");
  const [answerType, setAnswerType] = useState<AnswerType>("STARS");
  const [waiting, setWaiting] = useState(config?.defaultWaitingMinutes ?? 10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  if (!me || !config) return null;
  const maxLen = config.descriptionMaxLength;

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = await resizeImage(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
    } catch {
      setError("Unsupported image");
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!photo) return setError("📷 ?");
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("photo", photo, "outfit.jpg");
    if (description.trim()) form.append("description", description.trim());
    form.append("language", language);
    form.append("answerType", answerType);
    form.append("waitingMinutes", String(waiting));
    try {
      const q = await api.createQuery(form);
      navigate(`/my/${q.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.code : "Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      {/* photo */}
      <div className={`photo-drop ${preview ? "has-photo" : ""}`}>
        {preview ? (
          <>
            <img src={preview} alt="" />
            <button
              type="button"
              className="icon-btn photo-clear"
              aria-label="remove photo"
              onClick={() => {
                setPhoto(null);
                setPreview(null);
              }}
            >
              <X size={22} />
            </button>
          </>
        ) : (
          <div className="photo-actions">
            <button type="button" className="big-action" onClick={() => cameraInput.current?.click()} aria-label="camera">
              <Camera size={48} />
            </button>
            <button type="button" className="big-action" onClick={() => galleryInput.current?.click()} aria-label="gallery">
              <ImagePlus size={48} />
            </button>
          </div>
        )}
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <input ref={galleryInput} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      {/* description */}
      <div className="card">
        <textarea
          className="textarea"
          rows={2}
          maxLength={maxLen}
          placeholder="🎓 💼 💍 🎉 …"
          aria-label="occasion / description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="counter">
          {description.length}/{maxLen}
        </div>
      </div>

      {/* language */}
      <div className="card option-row">
        <span className="option-icon" title="language">
          🗣️
        </span>
        <div className="chips">
          {[...me.languages, "any"].map((l) => (
            <button
              key={l}
              type="button"
              className={`chip ${language === l ? "chip-on" : ""}`}
              aria-pressed={language === l}
              title={languageName(l)}
              onClick={() => setLanguage(l)}
            >
              {languageFlag(l)} {l === "any" ? "" : l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {language === "any" && <p className="hint center">🌐 → ⭐ / 👍 only, no 💬</p>}

      {/* answer type */}
      <div className="card option-row">
        <span className="option-icon" title="answer type">
          ⚖️
        </span>
        <div className="segmented">
          {(["STARS", "LIKE"] as const).map((t) => (
            <button key={t} type="button" className={answerType === t ? "on" : ""} aria-pressed={answerType === t} onClick={() => setAnswerType(t)}>
              <AnswerTypeIcon type={t} size={20} />
            </button>
          ))}
        </div>
      </div>

      {/* waiting time */}
      <div className="card option-row">
        <span className="option-icon" title="waiting time">
          <Timer size={22} />
        </span>
        <div className="segmented">
          {config.waitingTimesMinutes.map((m) => (
            <button key={m} type="button" className={waiting === m ? "on" : ""} aria-pressed={waiting === m} onClick={() => setWaiting(m)}>
              {m}′
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error center">{error}</p>}
      <button className="btn btn-primary btn-lg" disabled={busy || !photo} aria-label="send">
        <Send size={22} />
      </button>
    </form>
  );
}
