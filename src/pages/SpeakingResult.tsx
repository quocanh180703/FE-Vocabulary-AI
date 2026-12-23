import axios from 'axios';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { speakApi, wordApi, errMsg } from '../api';
import type { SessionDetail, AttemptDetail, VoiceChatNewWord } from '../api';
import { Icon } from '../components/icons';
import { AnimatedProgressBar, AnimatedCounter, MotionCard } from '../motion';
import viAvatar from '../assets/vi-3d.webp';
import '../components/VoiceChatPanel.css';

function getVoiceScoreTier(score: number) {
  if (score >= 90) {
    return {
      label: 'Xuất sắc',
      color: '#059669',
      bg: '#ecfdf5',
      border: '#a7f3d0',
      strokeColor: '#10b981',
      icon: '🏆',
    };
  }
  if (score >= 80) {
    return {
      label: 'Rất tốt',
      color: '#1d4ed8',
      bg: '#eff6ff',
      border: '#bfdbfe',
      strokeColor: '#2563eb',
      icon: '🌟',
    };
  }
  if (score >= 65) {
    return {
      label: 'Khá tốt',
      color: '#d97706',
      bg: '#fffbeb',
      border: '#fde68a',
      strokeColor: '#f59e0b',
      icon: '👍',
    };
  }
  return {
    label: 'Cần cố gắng',
    color: '#7c3aed',
    bg: '#f5f3ff',
    border: '#ddd6fe',
    strokeColor: '#8b5cf6',
    icon: '💪',
  };
}

function parseVoiceNewWords(val: any): VoiceChatNewWord[] {
  if (!val) return [];
  try {
    const arr = typeof val === 'string' ? JSON.parse(val) : val;
    if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'object' && arr[0]?.word) {
      return arr;
    }
  } catch {}
  return [];
}

function parseList(val: any): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item : item.strength || item.weakness || item.suggestion || item.text || JSON.stringify(item)))
      .filter(Boolean);
  }
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => (typeof item === 'string' ? item : item.strength || item.weakness || item.suggestion || item.text || JSON.stringify(item)))
          .filter(Boolean);
      }
    } catch {
      return val.trim() ? [val.trim()] : [];
    }
  }
  return [];
}

interface CorrectionItem {
  original?: string;
  corrected?: string;
  errorType?: string;
  explanation?: string;
}

function parseCorrections(val: any): CorrectionItem[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
}

export default function SpeakingResult() {
  const { state } = useLocation() as { state?: { sessionId: number; latestResult?: any } };
  const nav = useNavigate();
  const [d, setD] = useState<SessionDetail | null>(null);
  const [err, setErr] = useState('');
  const [selectedAttemptIdx, setSelectedAttemptIdx] = useState<number>(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioErr, setAudioErr] = useState('');
  const [savedVoiceWords, setSavedVoiceWords] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioErr('');
    setAudioLoading(false);
  }, [selectedAttemptIdx]);

  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  const handlePlayAudio = async () => {
    if (!state?.sessionId) return;
    const attemptNum = currentAttempt?.attemptNumber || selectedAttemptIdx + 1;
    if (audioUrl) return;
    setAudioLoading(true);
    setAudioErr('');
    try {
      const blob = await speakApi.attemptAudioBlob(state.sessionId, attemptNum);
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
    } catch (e: any) {
      if (axios.isAxiosError(e)) {
        if (e.response?.status === 404) {
          setAudioErr('Bản ghi không còn tồn tại, có thể do server đã khởi động lại (file lưu ở thư mục tạm).');
        } else if (e.response?.status === 403) {
          setAudioErr('Bạn không có quyền nghe bản ghi này.');
        } else {
          setAudioErr('Không tải được bản ghi, thử lại sau.');
        }
      } else {
        setAudioErr('Không tải được bản ghi, thử lại sau.');
      }
    } finally {
      setAudioLoading(false);
    }
  };

  useEffect(() => {
    if (state?.sessionId) {
      speakApi
        .sessionDetail(state.sessionId)
        .then(({ data }) => {
          setD(data);
          if (Array.isArray(data.attempts) && data.attempts.length > 0) {
            setSelectedAttemptIdx(data.attempts.length - 1);
          }
        })
        .catch((e) => setErr(errMsg(e)));
    }
  }, [state]);

  if (!state?.sessionId) {
    return (
      <div className="content narrow center" style={{ paddingTop: 80 }}>
        <div className="sub">Chưa có phiên luyện nói nào.</div>
        <button type="button" className="btn mt16" onClick={() => nav('/speaking')}>
          Luyện nói ngay
        </button>
      </div>
    );
  }

  if (err) {
    return (
      <div className="content narrow">
        <div className="error">{err}</div>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="content center" style={{ padding: 60 }}>
        <img
          src={viAvatar}
          alt="Vi"
          style={{ width: 64, height: 64, animation: 'float 2s ease-in-out infinite' }}
        />
        <div className="mt16" style={{ fontWeight: 800, color: 'var(--primary)' }}>
          Vi đang tổng hợp kết quả chấm điểm từ AI...
        </div>
      </div>
    );
  }

  const attempts: AttemptDetail[] = Array.isArray(d.attempts) && d.attempts.length > 0 ? d.attempts : [];
  const currentAttempt: AttemptDetail | null = attempts[selectedAttemptIdx] || attempts[attempts.length - 1] || null;

  const fb = currentAttempt?.feedback || d.feedback || state?.latestResult?.feedback || {};
  const scoresObj = state?.latestResult?.scores || {};

  const grammarScore = Math.round(Number(fb.grammarScore ?? scoresObj.grammarScore ?? 72));
  const vocabularyScore = Math.round(Number(fb.vocabularyScore ?? scoresObj.vocabularyScore ?? 80));
  const fluencyScore = Math.round(Number(fb.fluencyScore ?? scoresObj.fluencyScore ?? 65));
  const contentScore = Math.round(Number(fb.contentScore ?? scoresObj.contentScore ?? 78));
  const pronunciationScore = Math.round(Number(fb.pronunciationScore ?? scoresObj.pronunciationScore ?? 70));

  const overallScore = Math.round(
    Number(
      currentAttempt?.overallScore ??
        fb.overallScore ??
        scoresObj.overallScore ??
        d.overallScore ??
        Math.round((grammarScore + vocabularyScore + fluencyScore + contentScore + pronunciationScore) / 5)
    )
  );

  const transcript = currentAttempt?.transcript || state?.latestResult?.attempt?.transcript || '';
  const generalFeedback =
    fb.feedback ||
    state?.latestResult?.feedback?.feedback ||
    'Nội dung bài nói rõ ràng, từ vựng dùng tốt. Lần tới hãy ngắt theo cụm ý để câu nói tự nhiên hơn nhé!';

  const strengths = parseList(fb.strengths || state?.latestResult?.feedback?.strengths);
  const weaknesses = parseList(fb.weaknesses || state?.latestResult?.feedback?.weaknesses);
  const suggestions = parseList(fb.suggestions || state?.latestResult?.feedback?.suggestions);
  const corrections = parseCorrections(fb.corrections || state?.latestResult?.feedback?.corrections);

  const isVoiceChatSession = Boolean((d as any).description?.toLowerCase().includes('voice chat'));

  if (isVoiceChatSession) {
    const tier = getVoiceScoreTier(overallScore);
    const extractCriterionComment = (prefix: string) => {
      const found = suggestions.find((s) => s.toLowerCase().startsWith(prefix.toLowerCase()));
      return found ? found.slice(prefix.length).trim() : '';
    };
    const voiceCriteria = [
      { key: 'grammar', name: 'Ngữ pháp (Grammar)', icon: '📘', score: grammarScore, comment: extractCriterionComment('Ngữ pháp:') },
      { key: 'vocabulary', name: 'Từ vựng (Vocabulary)', icon: '✨', score: vocabularyScore, comment: extractCriterionComment('Từ vựng:') },
      { key: 'fluency', name: 'Trôi chảy (Fluency)', icon: '⚡', score: fluencyScore, comment: extractCriterionComment('Trôi chảy:') },
      { key: 'content', name: 'Nội dung (Content)', icon: '🎯', score: contentScore, comment: extractCriterionComment('Nội dung:') },
      { key: 'pronunciation', name: 'Phát âm (Pronunciation)', icon: '🔊', score: pronunciationScore, comment: extractCriterionComment('Phát âm:'), estimated: true },
    ];
    const voiceNewWords = parseVoiceNewWords(fb.strengths);
    const turnCount = transcript
      ? String(transcript)
          .split(/\n|(?=- )/)
          .map((t: string) => t.trim())
          .filter(Boolean).length
      : 0;

    return (
      <div className="content" style={{ maxWidth: 920 }}>
        <div className="voice-result-card">
          <div className="voice-result-header">
            <div>
              <div className="voice-result-tag">
                <Icon n="spark" s={14} />
                <span>ĐÁNH GIÁ PHẢN XẠ NÓI CÙNG VI</span>
              </div>
              <h2 className="voice-result-title">Kết quả trò chuyện cùng Vi</h2>
              <div className="voice-result-sub">
                Chủ đề: <b>{d.topic}</b> · Trình độ: <b>{d.level}</b>
                {turnCount > 0 && <> · <b>{turnCount} lượt đối thoại</b></>}
              </div>
            </div>
            <div
              className="voice-result-tier-pill"
              style={{ background: tier.bg, color: tier.color, borderColor: tier.border }}
            >
              <span style={{ fontSize: '16px' }}>{tier.icon}</span>
              <span style={{ fontWeight: 800 }}>{tier.label}</span>
            </div>
          </div>

          <div className="voice-result-hero">
            <div className="voice-result-dial-wrap">
              <svg
                className="voice-result-dial-svg"
                width={120}
                height={120}
                viewBox="0 0 120 120"
                style={{ width: 120, height: 120, display: 'block' }}
              >
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="9"
                  className="voice-dial-track"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke={tier.strokeColor}
                  strokeWidth="9"
                  strokeLinecap="round"
                  className="voice-dial-progress"
                  strokeDasharray={301.6}
                  strokeDashoffset={301.6 - (301.6 * Math.min(overallScore, 100)) / 100}
                  transform="rotate(-90 60 60)"
                />
              </svg>
              <div className="voice-result-dial-text">
                <div className="voice-result-dial-num">{overallScore}</div>
                <div className="voice-result-dial-max">/ 100</div>
                <div className="voice-result-dial-lbl">Tổng điểm</div>
              </div>
            </div>

            <div className="voice-result-summary-box">
              <div className="voice-result-summary-head">
                <img
                  src={viAvatar}
                  alt="Vi"
                  className="voice-result-summary-avatar"
                  style={{ width: 34, height: 34, minWidth: 34, minHeight: 34, maxWidth: 34, maxHeight: 34, borderRadius: '50%', objectFit: 'cover' }}
                />
                <div>
                  <div style={{ fontWeight: 800, fontSize: '14.5px', color: '#1e293b' }}>Nhận xét từ trợ lý Vi</div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>Đánh giá phản xạ &amp; độ tự nhiên theo khung CEFR</div>
                </div>
              </div>
              <div className="voice-result-summary-content">{generalFeedback}</div>
            </div>
          </div>

          <div className="voice-result-section">
            <div className="voice-result-section-title">
              <Icon n="check" s={18} />
              <span>Chi tiết 5 tiêu chí đánh giá phản xạ</span>
            </div>

            <div className="voice-criteria-grid">
              {voiceCriteria.map((crit, idx) => {
                const isLast = idx === 4;
                const sc = Math.round(crit.score);
                const color = sc >= 85 ? '#10b981' : sc >= 70 ? '#2563eb' : '#f59e0b';
                return (
                  <div key={crit.key} className={`voice-crit-card ${isLast ? 'full-span' : ''}`}>
                    <div className="voice-crit-top">
                      <div className="voice-crit-label">
                        <span className="voice-crit-icon">{crit.icon}</span>
                        <span className="voice-crit-name">{crit.name}</span>
                        {crit.estimated && (
                          <span className="voice-crit-pill-warn" title="Được ước lượng dựa trên bản ghi chuyển hóa văn bản">
                            Ước lượng từ văn bản
                          </span>
                        )}
                      </div>
                      <div className="voice-crit-score" style={{ color }}>
                        {sc} <span style={{ fontSize: '12px', color: '#94a3b8' }}>/ 100</span>
                      </div>
                    </div>

                    <div className="voice-crit-bar-track">
                      <div
                        className="voice-crit-bar-fill"
                        style={{ width: `${Math.min(sc, 100)}%`, backgroundColor: color }}
                      />
                    </div>

                    <div className="voice-crit-comment">
                      {crit.comment || 'Chưa có nhận xét chi tiết cho tiêu chí này.'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {voiceNewWords.length > 0 && (
            <div className="voice-result-section">
              <div className="voice-result-section-title">
                <Icon n="spark" s={18} />
                <span>Từ vựng gợi ý thêm từ hội thoại ({voiceNewWords.length} từ)</span>
              </div>
              <div className="voice-vocab-grid">
                {voiceNewWords.map((w, idx) => {
                  const isSaved = w.wordId ? savedVoiceWords.has(w.wordId) : false;
                  return (
                    <div key={idx} className="voice-vocab-card">
                      <div className="voice-vocab-info">
                        <div className="voice-vocab-main">
                          <span className="voice-vocab-word">{w.word}</span>
                          <span className="voice-vocab-dot">·</span>
                          <span className="voice-vocab-meaning">{w.meaning}</span>
                        </div>
                        {w.example && (
                          <div className="voice-vocab-example" title={w.example}>
                            &ldquo;{w.example}&rdquo;
                          </div>
                        )}
                      </div>
                      <div className="voice-vocab-action">
                        {w.inDictionary && w.wordId ? (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!w.wordId || isSaved) return;
                              try {
                                await wordApi.favorite(w.wordId);
                                setSavedVoiceWords((prev) => new Set(prev).add(w.wordId!));
                              } catch {}
                            }}
                            disabled={isSaved}
                            className={`voice-save-btn ${isSaved ? 'saved' : ''}`}
                          >
                            {isSaved ? '✓ Đã lưu' : '+ Lưu từ'}
                          </button>
                        ) : (
                          <span className="voice-vocab-empty-tag" title="Từ này chưa có trong kho từ điển hệ thống">
                            Chưa có trong kho
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {transcript && (
            <div className="voice-result-section">
              <div className="voice-result-section-title">
                <Icon n="mic" s={18} />
                <span>Nội dung bạn đã nói</span>
              </div>
              <div style={{ padding: '12px 16px', background: '#F8FAFC', borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 14.5, lineHeight: 1.65, color: '#334155' }}>
                {transcript}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22, flexWrap: 'wrap' }}>
            <button type="button" className="btn ghost" onClick={() => nav('/speaking')}>
              ← Quay lại Luyện nói
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SVG circular score ring: radius=74 -> circumference = 2*pi*74 ≈ 465
  const circumference = 465;
  const strokeDashoffset = circumference - (circumference * overallScore) / 100;

  return (
    <div className="content" style={{ maxWidth: 920 }}>
      {/* Page Header */}
      <div className="pagehead">
        <h1>Kết quả luyện nói</h1>
        <div className="sub">
          Chủ đề &ldquo;{d.topic}&rdquo; · Cấp độ {d.level} · Lần thử #{currentAttempt?.attemptNumber || selectedAttemptIdx + 1}
        </div>
      </div>

      {/* Attempts selector if multiple */}
      {attempts.length > 1 && (
        <div className="chiprow">
          <span style={{ fontWeight: 800, fontSize: 13, color: 'var(--muted)', alignSelf: 'center' }}>
            Lần thử:
          </span>
          {attempts.map((a, idx) => {
            const isSelected = idx === selectedAttemptIdx;
            const sc = a.overallScore ?? a.feedback?.overallScore;
            return (
              <button
                key={a.id || idx}
                type="button"
                className={`fchip ${isSelected ? 'on' : ''}`}
                onClick={() => setSelectedAttemptIdx(idx)}
              >
                Lần #{a.attemptNumber || idx + 1}
                {sc != null && ` (${Math.round(Number(sc))}đ)`}
              </button>
            );
          })}
        </div>
      )}

      {/* Overall Score & 5 Criteria Card */}
      <MotionCard style={{ display: 'flex', gap: 30, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="scorering">
          <svg width="168" height="168" viewBox="0 0 168 168">
            <circle cx="84" cy="84" r="74" fill="none" stroke="#E7EEF5" strokeWidth="13" />
            <circle
              cx="84"
              cy="84"
              r="74"
              fill="none"
              stroke="var(--primary)"
              strokeWidth="13"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 84 84)"
              style={{ transition: 'stroke-dashoffset 1s ease' }}
            />
          </svg>
          <div className="sc">
            <b><AnimatedCounter value={overallScore} /></b>
            <span>/ 100 ĐIỂM</span>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 280 }}>
          <div className="bar-row">
            <span className="lbl">Ngữ pháp</span>
            <div style={{ flex: 1, margin: '0 10px' }}>
              <AnimatedProgressBar value={grammarScore} />
            </div>
            <b><AnimatedCounter value={grammarScore} /></b>
          </div>

          <div className="bar-row">
            <span className="lbl">Từ vựng</span>
            <div style={{ flex: 1, margin: '0 10px' }}>
              <AnimatedProgressBar value={vocabularyScore} />
            </div>
            <b><AnimatedCounter value={vocabularyScore} /></b>
          </div>

          <div className="bar-row">
            <span className="lbl">Trôi chảy</span>
            <div style={{ flex: 1, margin: '0 10px' }}>
              <AnimatedProgressBar
                value={fluencyScore}
                color={fluencyScore < 70 ? 'var(--yellow)' : 'var(--primary)'}
              />
            </div>
            <b><AnimatedCounter value={fluencyScore} /></b>
          </div>

          <div className="bar-row">
            <span className="lbl">Nội dung</span>
            <div style={{ flex: 1, margin: '0 10px' }}>
              <AnimatedProgressBar value={contentScore} />
            </div>
            <b><AnimatedCounter value={contentScore} /></b>
          </div>

          <div className="bar-row">
            <span className="lbl">Phát âm</span>
            <div style={{ flex: 1, margin: '0 10px' }}>
              <AnimatedProgressBar value={pronunciationScore} />
            </div>
            <b><AnimatedCounter value={pronunciationScore} /></b>
          </div>
        </div>
      </MotionCard>

      {/* Transcript Card */}
      <MotionCard className="mt16">
        <div className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h2>
            <span className="dot" />
            Bài nói của bạn
          </h2>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span className="pill greensoft">Whisper nghe được</span>
            <button
              type="button"
              className="btn small ghost"
              onClick={handlePlayAudio}
              disabled={audioLoading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 700,
                padding: '6px 14px',
                borderRadius: 999,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <Icon n="head" s={16} />
              {audioLoading ? 'Đang tải audio...' : audioUrl ? 'Đang mở phát' : 'Nghe lại bản ghi'}
            </button>
          </div>
        </div>

        <p
          className="mt8"
          style={{
            fontSize: 16.5,
            lineHeight: 1.65,
            fontWeight: 700,
            color: transcript ? '#33475C' : 'var(--muted)',
            fontStyle: transcript ? 'normal' : 'italic',
          }}
        >
          {transcript ? `“${transcript}”` : 'Không nhận diện được nội dung hoặc âm lượng quá nhỏ.'}
        </p>

        {/* Audio Player */}
        {audioUrl && (
          <div style={{ marginTop: 16, padding: '12px 16px', background: '#F1F5F9', borderRadius: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Icon n="vol" s={15} />
                Bản ghi âm lần thử #{currentAttempt?.attemptNumber || selectedAttemptIdx + 1}
              </span>
              <button
                type="button"
                style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                onClick={() => {
                  if (audioUrl) URL.revokeObjectURL(audioUrl);
                  setAudioUrl(null);
                }}
              >
                Đóng trình phát ✕
              </button>
            </div>
            <audio controls autoPlay src={audioUrl} style={{ width: '100%', height: 42, outline: 'none' }} />
          </div>
        )}

        {/* Audio Error */}
        {audioErr && (
          <div className="error mt12" style={{ fontSize: 13.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 10 }}>
            <span>{audioErr}</span>
            <button
              type="button"
              className="btn small ghost"
              style={{ padding: '4px 10px', fontSize: 12, marginLeft: 8 }}
              onClick={handlePlayAudio}
            >
              Thử lại
            </button>
          </div>
        )}
      </MotionCard>

      {/* Vi Coach Feedback Card */}
      <MotionCard className="mt16">
        <div className="coach">
          <img src={viAvatar} alt="Vi" />
          <div className="bubble">
            <b>Nhận xét của Vi:</b> {generalFeedback}
          </div>
        </div>

        {/* Strengths / Weaknesses / Corrections */}
        {(strengths.length > 0 || weaknesses.length > 0 || corrections.length > 0) && (
          <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {strengths.length > 0 && (
              <div style={{ padding: '12px 16px', background: 'var(--green-bg)', borderRadius: 14 }}>
                <b style={{ color: 'var(--green-dark)', display: 'block', marginBottom: 6 }}>
                  ✓ Điểm bạn đã làm tốt:
                </b>
                <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--ink)', fontSize: 14, lineHeight: 1.6 }}>
                  {strengths.map((str, i) => (
                    <li key={i}>{str}</li>
                  ))}
                </ul>
              </div>
            )}

            {weaknesses.length > 0 && (
              <div style={{ padding: '12px 16px', background: 'var(--yellow-bg)', borderRadius: 14 }}>
                <b style={{ color: 'var(--yellow-dark)', display: 'block', marginBottom: 6 }}>
                  ⚡ Cần cải thiện:
                </b>
                <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--ink)', fontSize: 14, lineHeight: 1.6 }}>
                  {weaknesses.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {corrections.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <b style={{ color: 'var(--red-dark)', fontSize: 14.5 }}>
                  Chi tiết lỗi cần sửa ({corrections.length} lỗi):
                </b>
                {corrections.map((cor, i) => (
                  <div key={i} className="taskrow" style={{ alignItems: 'flex-start' }}>
                    <span className="tk" style={{ color: 'var(--red)' }}>
                      <Icon n="x" s={16} />
                    </span>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ textDecoration: 'line-through', color: 'var(--red)', fontWeight: 800 }}>
                          {cor.original}
                        </span>
                        <span>→</span>
                        <span style={{ color: 'var(--green-dark)', fontWeight: 800 }}>
                          {cor.corrected}
                        </span>
                        {cor.errorType && <span className="pill warn">{cor.errorType}</span>}
                      </div>
                      {cor.explanation && (
                        <div className="sub mt8" style={{ fontSize: 13, color: 'var(--ink)' }}>
                          {cor.explanation}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {suggestions.length > 0 && (
              <div style={{ padding: '12px 16px', background: 'var(--tint)', borderRadius: 14 }}>
                <b style={{ color: 'var(--primary-dark)', display: 'block', marginBottom: 6 }}>
                  💡 Gợi ý cho lần tới:
                </b>
                <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--ink)', fontSize: 14, lineHeight: 1.6 }}>
                  {suggestions.map((sug, i) => (
                    <li key={i}>{sug}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="btn-row mt16">
          <button type="button" className="btn ghost" onClick={() => nav('/speaking')}>
            Chọn chủ đề khác
          </button>
          <button type="button" className="btn" onClick={() => nav('/speaking')}>
            Nói lại lần nữa
          </button>
        </div>
      </MotionCard>
    </div>
  );
}
