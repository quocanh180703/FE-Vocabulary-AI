import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { wordApi, aiApi, learnApi, errMsg, formatPartOfSpeech, analyzeWordRelations, ttsApi, TOPIC_MAP, contentReportApi, CONTENT_REPORT_TYPE_LABELS } from '../api';
import type { ContentReportType } from '../api';
import type { Word, Explain } from '../api';
import { Icon } from '../components/icons';
import { AiExplanationBox } from '../components/AiExplanationBox';
import { useUsage } from '../context/UsageContext';
import { QuotaBadge } from '../components/QuotaBadge';
import { MotionCard, staggerContainer, staggerItem } from '../motion';
import viAvatar from '../assets/vi-3d.webp';
import './WordDetail.css';

export default function WordDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { decrementQuota } = useUsage();
  const [word, setWord] = useState<Word | null>(null);
  const [ex, setEx] = useState<Explain | null>(null);
  const [loadingEx, setLoadingEx] = useState(false);
  const [isFav, setIsFav] = useState(false);
  const [err, setErr] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportType, setReportType] = useState<ContentReportType>('WRONG_MEANING');
  const [reportDesc, setReportDesc] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportErr, setReportErr] = useState('');
  const [reportSuccess, setReportSuccess] = useState('');

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word) return;
    if (!reportDesc.trim()) {
      setReportErr('Vui lòng nhập mô tả chi tiết lỗi.');
      return;
    }
    setSubmittingReport(true);
    setReportErr('');
    setReportSuccess('');
    try {
      await contentReportApi.create({
        cefrWordId: String(word.id),
        type: reportType,
        description: reportDesc.trim(),
      });
      setReportSuccess('Báo cáo lỗi đã được gửi thành công. Cảm ơn bạn!');
      setReportDesc('');
      setTimeout(() => {
        setShowReportModal(false);
        setReportSuccess('');
      }, 1800);
    } catch (e: any) {
      setReportErr(errMsg(e, 'Không thể gửi báo cáo lỗi lúc này.'));
    } finally {
      setSubmittingReport(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    let isCurrent = true;
    setErr('');
    setActionErr('');
    setIsFav(wordApi.isFavorite(id));
    wordApi.favorites(0, 100)
      .then(({ data }) => {
        if (!isCurrent) return;
        const ids = new Set<string>([
          ...data.content.map((w) => String(w.id)),
          ...(data.localIds || []).map(String),
        ]);
        setIsFav(ids.has(String(id)));
      })
      .catch(() => {});
    wordApi.get(id)
      .then(({ data }) => {
        if (!isCurrent) return;
        setWord(data);
        setErr('');
      })
      .catch((e) => {
        if (!isCurrent) return;
        setErr(errMsg(e, 'Không tìm thấy từ này.'));
      });
    return () => {
      isCurrent = false;
    };
  }, [id]);

  const toggleFav = async () => {
    if (!word) return;
    setActionErr('');
    try {
      if (isFav) {
        await wordApi.unfavorite(word.id);
        setIsFav(false);
      } else {
        await wordApi.favorite(word.id, word);
        setIsFav(true);
      }
    } catch (e) {
      setActionErr(errMsg(e));
    }
  };

  const playAudio = () => {
    if (!word) return;
    if (word.audioUrl) {
      new Audio(word.audioUrl).play().catch(() => {});
    } else {
      const audio = new Audio(ttsApi.getStreamUrl(word.word));
      audio.play().catch(() => {
        if (window.speechSynthesis) {
          const u = new SpeechSynthesisUtterance(word.word);
          u.lang = 'en-US';
          window.speechSynthesis.speak(u);
        }
      });
    }
  };

  const explain = async () => {
    if (!word) return;
    setLoadingEx(true);
    setActionErr('');
    try {
      const { data } = await aiApi.explain(word.id, word.word, {
        partOfSpeech: word.partOfSpeech,
        level: word.level,
        vietnameseMeaning: word.vietnameseMeaning || word.meaning,
      });
      setEx(data);
      decrementQuota('explain');
    } catch (e) {
      setActionErr(errMsg(e, 'AI đang bận, thử lại sau nhé.'));
    } finally {
      setLoadingEx(false);
    }
  };

  const startLearn = async () => {
    if (!word) return;
    setActionErr('');
    try {
      await learnApi.start(word.id);
      nav('/review');
    } catch (e) {
      setActionErr(errMsg(e));
    }
  };

  if (!word && !err) {
    return (
      <div className="content">
        <div className="loading">Đang tải chi tiết từ vựng...</div>
      </div>
    );
  }

  const topicLabel =
    word?.topic && TOPIC_MAP[word.topic]
      ? TOPIC_MAP[word.topic]
      : word?.category
      ? word.category.name
      : null;

  const wordLevel = word?.level || word?.cefrLevel || 'A1';
  const grammarRel = word ? analyzeWordRelations(word.word, word.partOfSpeech) : null;

  return (
    <div className="content wd-container">
      {/* Top Toolbar */}
      <div className="wd-toolbar">
        <button onClick={() => nav(-1)} className="wd-back-btn" title="Quay lại trang trước">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          Quay lại danh sách từ
        </button>

        {word && (
          <div className="wd-toolbar-right">
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="wd-report-btn"
              title="Báo cáo lỗi nội dung (sai nghĩa, sai chính tả, lỗi phát âm...)"
            >
              <span>⚠️</span>
              <span>Báo lỗi từ</span>
            </button>
            <button
              onClick={toggleFav}
              className={`wd-fav-btn ${isFav ? 'active' : ''}`}
              title={isFav ? 'Bỏ lưu yêu thích' : 'Lưu vào từ yêu thích'}
            >
              <svg viewBox="0 0 24 24">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {err && !word && <div className="error">{err}</div>}
      {actionErr && <div className="error">{actionErr}</div>}

      {word && (
        <>
          {/* Main Hero Card */}
          <MotionCard className="wd-hero-card">
            <div className="wd-hero-top">
              <div className="wd-word-group">
                <div className="wd-word-title-row">
                  <h1 className="wd-word-title">{word.word}</h1>
                  <button className="wd-audio-btn" onClick={playAudio} title="Nghe phát âm chuẩn (US/UK)">
                    <svg viewBox="0 0 24 24">
                      <path d="M11 5L6 9H2v6h4l5 4V5z" />
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>

                <div className="wd-phonetic-row">
                  {word.pronunciation && <span>{word.pronunciation}</span>}
                  {word.partOfSpeech && (
                    <span className="wd-pos-pill">
                      {formatPartOfSpeech(word.partOfSpeech)}
                    </span>
                  )}
                </div>
              </div>

              {/* Badges top-right */}
              <div className="wd-badges-group">
                <span className="wd-badge level">
                  <span>CEFR</span> {wordLevel}
                </span>
                {topicLabel && (
                  <span className="wd-badge topic">
                    <span>📌</span> {topicLabel}
                  </span>
                )}
                <span className="wd-badge oxford">
                  <span>⭐</span> Oxford 3000
                </span>
              </div>
            </div>

            {/* Meaning & Definition */}
            <div className="wd-meaning-block">
              <div className="wd-meaning-main">
                {word.meaning || word.vietnameseMeaning}
              </div>
              {word.definition && word.definition !== word.meaning && word.definition !== word.vietnameseMeaning && (
                <div className="wd-meaning-def">
                  {word.definition}
                </div>
              )}
            </div>

            {/* Example */}
            {word.example && (
              <div className="wd-example-box">
                “{word.example}”
              </div>
            )}

            {/* Grammar Alert (if any) */}
            {grammarRel?.warningNote && (
              <div className="wd-grammar-alert">
                <span>💡</span>
                <div>
                  <strong>Ghi chú phân biệt ngữ pháp:</strong> {grammarRel.warningNote}
                </div>
              </div>
            )}

            {/* Action Buttons Row */}
            <div className="wd-hero-actions">
              <button className="wd-btn-primary" onClick={startLearn}>
                <Icon n="bulb" s={18} />
                Bắt đầu học từ này
              </button>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button className="wd-btn-ai" onClick={explain} disabled={loadingEx}>
                  <Icon n="spark" s={18} />
                  {loadingEx ? 'Vi đang phân tích...' : 'AI giải thích chuyên sâu'}
                </button>
                <QuotaBadge featureKey="explain" labelSuffix="lượt hôm nay" showOnlyWhenLow={true} />
              </div>
            </div>
          </MotionCard>

          {/* 2-Column Grid */}
          <motion.div
            className="wd-grid"
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
          >
            {/* Main Left Column (AI Explanation & Insight) */}
            <motion.div className="wd-main-col" variants={staggerItem}>
              {loadingEx ? (
                <div className="wd-ai-loading-card">
                  <img src={viAvatar} alt="Vi" className="wd-pulse-avatar" />
                  <div>
                    <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--ink, #0A2540)', margin: '0 0 6px' }}>
                      Vi đang phân tích từ vựng cùng AI...
                    </h3>
                    <p style={{ fontSize: 14, color: 'var(--muted, #64748B)', margin: 0 }}>
                      Đang trích xuất collocations, ngữ cảnh bài thi và mẹo nhớ cho "{word.word}"
                    </p>
                  </div>
                </div>
              ) : ex ? (
                <AiExplanationBox explanation={ex.meaning} />
              ) : (
                <div className="wd-ai-invite-card">
                  <div className="wd-ai-invite-header">
                    <img src={viAvatar} alt="Mascot Vi" className="wd-ai-avatar" />
                    <div className="wd-ai-speech">
                      <b>Vi giải thích:</b> Từ “<b>{word.word}</b>” thuộc cấp độ <b>{wordLevel}</b>.
                      Bạn có thể nhấn <b>AI giải thích chuyên sâu</b> để Vi phân tích ngữ cảnh bài thi IELTS/TOEIC, collocations phổ biến và mẹo nhớ lâu!
                    </div>
                  </div>

                  <div className="wd-ai-features-grid">
                    <div className="wd-ai-feature-pill">
                      <span>💡</span>
                      <span>Ví dụ theo ngữ cảnh thực tế</span>
                    </div>
                    <div className="wd-ai-feature-pill">
                      <span>🔗</span>
                      <span>Từ đồng nghĩa &amp; trái nghĩa</span>
                    </div>
                    <div className="wd-ai-feature-pill">
                      <span>🎯</span>
                      <span>Collocations &amp; Đề thi</span>
                    </div>
                    <div className="wd-ai-feature-pill">
                      <span>⚠️</span>
                      <span>Lỗi sai thường gặp</span>
                    </div>
                    <div className="wd-ai-feature-pill">
                      <span>🧠</span>
                      <span>Mẹo ghi nhớ siêu tốc</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                    <button className="wd-btn-ai" onClick={explain} disabled={loadingEx}>
                      <Icon n="spark" s={18} />
                      Khám phá phân tích AI cùng Vi ✨
                    </button>
                  </div>
                </div>
              )}
            </motion.div>

            {/* Sidebar Right Column */}
            <motion.div className="wd-side-col" variants={staggerItem}>
              {/* Card 1: SRS Learning Progress */}
              <div className="wd-side-card">
                <div className="wd-side-card-head">
                  <span style={{ fontSize: 16 }}>🔁</span>
                  <span>Tiến trình ghi nhớ (SRS)</span>
                </div>
                <div className="wd-side-list">
                  <div className="wd-side-item">
                    <span className="wd-side-label">Trạng thái ôn</span>
                    <span className="wd-status-pill success">Đang học theo SRS</span>
                  </div>
                  <div className="wd-side-item">
                    <span className="wd-side-label">Lần ôn tiếp theo</span>
                    <span className="wd-side-val" style={{ color: '#059669' }}>Hôm nay</span>
                  </div>
                  <div className="wd-side-item" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                    <span className="wd-side-label">Chu kỳ ngắt quãng</span>
                    <div className="wd-srs-track" title="Khoảng cách lặp lại: 1, 3, 7, 14, 30 ngày">
                      <span className="wd-srs-dot active">1</span>
                      <span style={{ color: '#94A3B8', fontSize: 11 }}>→</span>
                      <span className="wd-srs-dot">3</span>
                      <span style={{ color: '#94A3B8', fontSize: 11 }}>→</span>
                      <span className="wd-srs-dot">7</span>
                      <span style={{ color: '#94A3B8', fontSize: 11 }}>→</span>
                      <span className="wd-srs-dot">14</span>
                      <span style={{ color: '#94A3B8', fontSize: 11 }}>→</span>
                      <span className="wd-srs-dot">30d</span>
                    </div>
                  </div>
                  <div className="wd-side-item">
                    <span className="wd-side-label">Yêu thích</span>
                    <button
                      onClick={toggleFav}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      <span className={`wd-status-pill ${isFav ? 'success' : 'neutral'}`}>
                        {isFav ? 'Đã lưu ♥' : '+ Lưu vào kho'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Card 2: Word Classification & Details */}
              <div className="wd-side-card">
                <div className="wd-side-card-head">
                  <span style={{ fontSize: 16 }}>🏷️</span>
                  <span>Phân loại &amp; Ngữ cảnh</span>
                </div>
                <div className="wd-side-list">
                  <div className="wd-side-item">
                    <span className="wd-side-label">Cấp độ CEFR</span>
                    <span className="wd-status-pill primary">CEFR {wordLevel}</span>
                  </div>
                  <div className="wd-side-item">
                    <span className="wd-side-label">Chủ đề</span>
                    <span className="wd-side-val">{topicLabel || 'Tổng quát'}</span>
                  </div>
                  <div className="wd-side-item">
                    <span className="wd-side-label">Loại từ</span>
                    <span className="wd-side-val">{formatPartOfSpeech(word.partOfSpeech || 'noun')}</span>
                  </div>
                  <div className="wd-side-item">
                    <span className="wd-side-label">Bộ từ vựng</span>
                    <span className="wd-side-val" style={{ color: '#7E22CE', fontWeight: 800 }}>Oxford 3000™</span>
                  </div>
                  <div className="wd-side-item">
                    <span className="wd-side-label">Phát âm</span>
                    <span className="wd-side-val" style={{ color: '#0284C7' }}>Audio chuẩn US/UK</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </>
      )}

      {/* Modal Báo lỗi từ */}
      {showReportModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => !submittingReport && setShowReportModal(false)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              maxWidth: 480,
              width: '100%',
              padding: '24px 26px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>⚠️</span>
                <span>Báo lỗi từ vựng: {word?.word}</span>
              </h2>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => setShowReportModal(false)}
                disabled={submittingReport}
                style={{ padding: '4px 8px' }}
              >
                ✕
              </button>
            </div>

            {reportErr && (
              <div
                style={{
                  background: '#FEE2E2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  borderRadius: 8,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {reportErr}
              </div>
            )}

            {reportSuccess && (
              <div
                style={{
                  background: '#DCFCE7',
                  border: '1px solid #BBF7D0',
                  color: '#15803D',
                  borderRadius: 8,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  marginBottom: 14,
                }}
              >
                {reportSuccess}
              </div>
            )}

            <form onSubmit={handleSubmitReport}>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                  Loại lỗi phát hiện
                </label>
                <select
                  className="input"
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as ContentReportType)}
                  disabled={submittingReport}
                  style={{ width: '100%' }}
                >
                  {(Object.keys(CONTENT_REPORT_TYPE_LABELS) as ContentReportType[]).map((t) => (
                    <option key={t} value={t}>
                      {CONTENT_REPORT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                  Mô tả chi tiết <span style={{ color: 'var(--red)' }}>*</span>
                </label>
                <textarea
                  className="input"
                  rows={4}
                  placeholder="Hãy giải thích rõ lỗi (ví dụ: nghĩa đúng phải là..., ví dụ chưa chuẩn ngữ pháp...)"
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  disabled={submittingReport}
                  maxLength={500}
                  required
                  style={{ width: '100%', resize: 'vertical' }}
                />
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4, textAlign: 'right' }}>
                  {reportDesc.length} / 500 ký tự
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowReportModal(false)}
                  disabled={submittingReport}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn"
                  disabled={submittingReport}
                >
                  {submittingReport ? 'Đang gửi...' : 'Gửi báo cáo lỗi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

