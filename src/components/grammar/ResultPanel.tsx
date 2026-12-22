import { useState } from 'react';
import { motion } from 'motion/react';
import type { GrammarResp, GrammarErr } from '../../api';
import { MotionCard, AnimatedCounter, staggerContainer, staggerItem } from '../../motion';
import viAvatar from '../../assets/vi-3d.webp';

export interface OutlineReport {
  targetWordCount?: number;
  usedWordCount?: number;
  usedWords?: string[];
  unusedWords?: string[];
  usedStructures?: string[];
  unusedStructures?: string[];
  outlineFeedback?: string;
}

export interface TranslationVerdict {
  meaningMatch?: 'MATCH' | 'PARTIAL' | 'MISMATCH';
  overall?: 'PASS' | 'FAIL';
  isTargetWordUsed?: boolean;
  targetWord?: string;
  feedback?: string;
}

interface ResultPanelProps {
  res: GrammarResp;
  outlineReport?: OutlineReport;
  translationVerdict?: TranslationVerdict;
  extraActions?: React.ReactNode;
}

function expandToWordBoundaries(text: string, start: number, end: number): [number, number] {
  const isWordChar = (ch: string) => /[A-Za-z0-9']/.test(ch);
  let s = start;
  let e = end;
  if (s < text.length && isWordChar(text[s])) {
    while (s > 0 && isWordChar(text[s - 1])) s--;
  }
  if (e > 0 && e <= text.length && isWordChar(text[e - 1])) {
    while (e < text.length && isWordChar(text[e])) e++;
  }
  return [s, e];
}

interface WordToken {
  word: string;
  norm: string;
  start: number;
  end: number;
}

interface DiffSpan {
  start: number;
  end: number;
  origNorm: string;
  corrNorm: string;
  used?: boolean;
}

function tokenizeWords(text: string): WordToken[] {
  const tokens: WordToken[] = [];
  const regex = /[A-Za-z0-9']+/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    tokens.push({
      word: m[0],
      norm: m[0].toLowerCase(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

function computeDiffSpans(originalText: string, correctedText?: string): DiffSpan[] {
  if (!correctedText) return [];
  const orig = tokenizeWords(originalText);
  const corr = tokenizeWords(correctedText);
  if (orig.length === 0 || corr.length === 0) return [];

  const n = orig.length;
  const m = corr.length;
  // LCS DP table
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (orig[i].norm === corr[j].norm) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const spans: DiffSpan[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (orig[i].norm === corr[j].norm) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      // orig[i] was replaced or deleted; peek if corr[j] is its replacement
      const corrNorm = dp[i + 1][j] === dp[i][j + 1] ? corr[j].norm : '';
      spans.push({
        start: orig[i].start,
        end: orig[i].end,
        origNorm: orig[i].norm,
        corrNorm,
      });
      i++;
      if (corrNorm) j++;
    } else {
      j++;
    }
  }
  while (i < n) {
    spans.push({ start: orig[i].start, end: orig[i].end, origNorm: orig[i].norm, corrNorm: '' });
    i++;
  }
  return spans;
}

function renderHighlightedSentence(
  text: string,
  errors: GrammarErr[],
  activeIdx: number | null,
  correctedText?: string
) {
  if (!text) return null;
  if (!errors || errors.length === 0) return text;

  const diffSpans = computeDiffSpans(text, correctedText);

  // Resolve each error's [start, end] using diffSpans first (eliminates AI offset drift)
  const resolved = errors
    .map((e, originalIndex) => {
      const sugWords = tokenizeWords(e.suggestion || '').map((t) => t.norm);
      const hintOffset = typeof e.startOffset === 'number' ? e.startOffset : 0;

      // 1. Match by suggestion against unused diffSpans (closest to hintOffset if multiple)
      let matched: DiffSpan | undefined;
      if (sugWords.length > 0) {
        const candidates = diffSpans.filter(
          (d) => !d.used && d.corrNorm && sugWords.includes(d.corrNorm)
        );
        if (candidates.length > 0) {
          candidates.sort((a, b) => Math.abs(a.start - hintOffset) - Math.abs(b.start - hintOffset));
          matched = candidates[0];
        }
      }

      // 2. Fallback: match quoted word in explanation/message against unused diffSpans
      if (!matched && e.message) {
        const quoted = Array.from(e.message.matchAll(/['"`]([A-Za-z0-9']+)['"`]/g)).map((m) =>
          m[1].toLowerCase()
        );
        const candidates = diffSpans.filter(
          (d) => !d.used && (quoted.includes(d.origNorm) || quoted.includes(d.corrNorm))
        );
        if (candidates.length > 0) {
          candidates.sort((a, b) => Math.abs(a.start - hintOffset) - Math.abs(b.start - hintOffset));
          matched = candidates[0];
        }
      }

      if (matched) {
        matched.used = true;
        return { ...e, originalIndex, resolvedStart: matched.start, resolvedEnd: matched.end };
      }

      // 3. Last resort: use AI offsets expanded to word boundaries
      if (
        typeof e.startOffset === 'number' &&
        typeof e.endOffset === 'number' &&
        e.startOffset >= 0 &&
        e.endOffset <= text.length &&
        e.startOffset < e.endOffset
      ) {
        const [ws, we] = expandToWordBoundaries(text, e.startOffset, e.endOffset);
        return { ...e, originalIndex, resolvedStart: ws, resolvedEnd: we };
      }

      return null;
    })
    .filter((e): e is NonNullable<typeof e> => e !== null)
    .sort((a, b) => a.resolvedStart - b.resolvedStart);

  if (resolved.length === 0) return text;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  resolved.forEach((err, idx) => {
    const start = Math.max(cursor, err.resolvedStart);
    const end = Math.max(start, err.resolvedEnd);

    if (start > cursor) {
      nodes.push(text.substring(cursor, start));
    }

    if (end > start) {
      const isSelected = activeIdx === err.originalIndex;
      nodes.push(
        <mark
          key={`err-${idx}`}
          title={`${err.message || 'Lỗi ngữ pháp'}${err.suggestion ? ` 👉 Gợi ý: ${err.suggestion}` : ''}`}
          style={{
            background: isSelected ? '#FCA5A5' : '#FEE2E2',
            color: '#991B1B',
            fontWeight: 700,
            padding: '1px 3px',
            borderRadius: 4,
            borderBottom: isSelected ? '2.5px solid #DC2626' : '2px solid #EF4444',
            cursor: 'pointer',
            transition: 'background 0.2s',
          }}
        >
          {text.substring(start, end)}
        </mark>
      );
      cursor = end;
    }
  });

  if (cursor < text.length) {
    nodes.push(text.substring(cursor));
  }

  return nodes;
}

export default function ResultPanel({ res, outlineReport, translationVerdict, extraActions }: ResultPanelProps) {
  const [copied, setCopied] = useState(false);
  const [activeErrorIdx, setActiveErrorIdx] = useState<number | null>(null);
  const [expandAllErrors, setExpandAllErrors] = useState(false);

  const copyCorrected = () => {
    if (!res.correctedText) return;
    navigator.clipboard.writeText(res.correctedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const normalizeForCompare = (s?: string) => (s || '').trim().replace(/\s+/g, ' ');
  const isIdenticalText =
    Boolean(res.correctedText) &&
    normalizeForCompare(res.originalText) === normalizeForCompare(res.correctedText);
  const effectiveErrors = isIdenticalText ? [] : (res.errors || []);
  const hasErrors = effectiveErrors.length > 0;

  // Header Status Badge:
  let statusBadge = (
    <span className={hasErrors ? 'pill redsoft' : 'pill greensoft'} style={{ fontWeight: 700 }}>
      {hasErrors ? `${effectiveErrors.length} lỗi cần sửa` : 'Hoàn hảo'}
    </span>
  );

  if (translationVerdict) {
    const isFail = translationVerdict.overall === 'FAIL';
    const isMismatch = translationVerdict.meaningMatch === 'MISMATCH';
    const isWordMissing = translationVerdict.isTargetWordUsed === false;

    if (isFail) {
      if (isMismatch) {
        statusBadge = (
          <span className="pill redsoft" style={{ fontWeight: 800, background: '#FEE2E2', color: '#DC2626', border: '1px solid #FCA5A5' }}>
            ✕ Chưa đạt — Sai nghĩa
          </span>
        );
      } else if (isWordMissing) {
        statusBadge = (
          <span className="pill warn" style={{ fontWeight: 800 }}>
            ⚠ Chưa đạt — Thiếu từ mục tiêu
          </span>
        );
      } else {
        statusBadge = (
          <span className="pill redsoft" style={{ fontWeight: 800 }}>
            ✕ Chưa đạt
          </span>
        );
      }
    } else if (translationVerdict.meaningMatch === 'PARTIAL') {
      statusBadge = (
        <span className="pill warn" style={{ fontWeight: 800 }}>
          ⚠ Tạm đạt — Cần chỉnh nghĩa
        </span>
      );
    } else {
      if (hasErrors) {
        statusBadge = (
          <span className="pill warn" style={{ fontWeight: 800 }}>
            ✓ Đạt nghĩa · {effectiveErrors.length} lỗi nhỏ
          </span>
        );
      } else {
        statusBadge = (
          <span className="pill greensoft" style={{ fontWeight: 800 }}>
            ✓ Hoàn hảo — Đạt
          </span>
        );
      }
    }
  }

  // Coach Vi Feedback:
  let coachFeedback = hasErrors
    ? 'Hãy đọc to câu đã sửa 3 lần theo nhịp điệu tự nhiên — cơ miệng và não bộ sẽ ghi nhớ cấu trúc chuẩn nhanh gấp đôi so với chỉ đọc nhẩm!'
    : 'Tuyệt vời! Câu của bạn rất chuẩn ngữ pháp và tự nhiên. Tiếp tục phát huy nhé!';

  if (translationVerdict) {
    if (translationVerdict.feedback) {
      coachFeedback = translationVerdict.feedback;
    } else if (translationVerdict.overall === 'FAIL') {
      coachFeedback = 'Bản dịch chưa sát nghĩa câu tiếng Việt gốc hoặc chưa dùng từ mục tiêu. Hãy xem câu gợi ý chuẩn bên trên và thử lại nhé!';
    } else {
      coachFeedback = 'Xuất sắc! Bạn đã truyền tải chuẩn xác nghĩa tiếng Việt và vận dụng rất tốt từ mục tiêu.';
    }
  }

  return (
    <div className="colstack" style={{ gap: 16 }}>
      {/* 1. Score & Overview Card */}
      <MotionCard className="card">
        <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <h2>
            <span className="dot g" />
            Kết quả đánh giá
          </h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="pill level" style={{ fontWeight: 800 }}>
              Điểm: <AnimatedCounter value={typeof res.score === 'number' ? res.score : 0} />/100
            </span>
            {statusBadge}
          </div>
        </div>

        {/* Outline Report Section (nếu có - dùng cho tab Viết theo chủ đề) */}
        {outlineReport && (
          <div
            style={{
              marginTop: 14,
              padding: '12px 16px',
              borderRadius: 12,
              background: 'linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 100%)',
              border: '1.5px solid #A7F3D0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#065F46' }}>
                📋 Khớp dàn ý: {outlineReport.usedWordCount || 0}/{outlineReport.targetWordCount || 5} từ gợi ý
              </span>
              {outlineReport.usedWordCount === outlineReport.targetWordCount && (
                <span className="pill" style={{ background: '#10B981', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                  ✓ Đạt 100% từ gợi ý
                </span>
              )}
            </div>

            {/* Chips used / unused words */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {outlineReport.usedWords?.map((w, i) => (
                <span
                  key={i}
                  className="pill"
                  style={{
                    background: '#DCFCE7',
                    color: '#15803D',
                    fontWeight: 700,
                    fontSize: 12,
                    border: '1px solid #86EFAC',
                  }}
                >
                  ✓ {w}
                </span>
              ))}
              {outlineReport.unusedWords?.map((w, i) => (
                <span
                  key={i}
                  className="pill"
                  style={{
                    background: '#F1F5F9',
                    color: '#64748B',
                    fontWeight: 600,
                    fontSize: 12,
                    border: '1px solid #CBD5E1',
                    textDecoration: 'line-through',
                  }}
                  title="Chưa sử dụng trong bài viết"
                >
                  {w}
                </span>
              ))}
            </div>

            {/* Structures report */}
            {outlineReport.usedStructures && outlineReport.usedStructures.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 12.5, color: '#047857' }}>
                🎯 <b>Cấu trúc đã áp dụng:</b> {outlineReport.usedStructures.join(', ')}
              </div>
            )}

            {outlineReport.outlineFeedback && (
              <div style={{ marginTop: 6, fontSize: 13, color: '#065F46', fontStyle: 'italic' }}>
                {outlineReport.outlineFeedback}
              </div>
            )}
          </div>
        )}

        {/* Side-by-side: Original Sentence & Corrected Sentence */}
        <div
          style={{
            marginTop: 14,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
            gap: 12,
            alignItems: 'stretch',
          }}
        >
          {/* Original Sentence with Safe Error Highlighting */}
          <div
            style={{
              padding: '12px 14px',
              background: '#F8FAFC',
              borderRadius: 12,
              border: '1px solid var(--line)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className="sub" style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Câu gốc của bạn:
              </span>
              {hasErrors && (
                <span className="sub" style={{ fontSize: 11, color: '#94A3B8' }}>
                  (Tô sáng = vị trí lỗi)
                </span>
              )}
            </div>
            <div style={{ fontWeight: 600, color: 'var(--ink)', fontSize: 14, lineHeight: 1.6 }}>
              {renderHighlightedSentence(res.originalText, effectiveErrors, activeErrorIdx, res.correctedText)}
            </div>
          </div>

          {/* Corrected Sentence */}
          <div
            className="fix"
            style={{
              padding: '12px 14px',
              background: 'rgba(53, 158, 125, 0.08)',
              borderRadius: 12,
              border: '1.5px solid rgba(53, 158, 125, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#1B5E20', textTransform: 'uppercase' }}>
                  ✓ Câu đã sửa hoàn chỉnh:
                </span>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={copyCorrected}
                  style={{
                    padding: '4px 10px',
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: '#1B5E20',
                    borderColor: '#86EFAC',
                    background: '#fff',
                    flexShrink: 0,
                  }}
                >
                  {copied ? '✓ Đã chép' : '📋 Sao chép'}
                </button>
              </div>
              <div style={{ fontWeight: 800, color: '#1B5E20', fontSize: 14.5, marginTop: 6, lineHeight: 1.55 }}>
                {res.correctedText}
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Errors List (Bounded Scrollable Container) */}
        {hasErrors && (
          <div style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--ink)', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                🔍 Chi tiết lỗi cần sửa ({effectiveErrors.length})
              </span>
              {effectiveErrors.length > 2 && (
                <button
                  type="button"
                  onClick={() => setExpandAllErrors((prev) => !prev)}
                  style={{
                    border: '1px solid #E2E8F0',
                    background: '#F8FAFC',
                    color: 'var(--primary)',
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: 8,
                    cursor: 'pointer',
                  }}
                >
                  {expandAllErrors ? 'Thu gọn khung' : 'Mở rộng tất cả'}
                </button>
              )}
            </div>

            <motion.div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: expandAllErrors ? 'none' : 290,
                overflowY: expandAllErrors ? 'visible' : 'auto',
                paddingRight: expandAllErrors ? 0 : 4,
              }}
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
            >
              {effectiveErrors.map((e, idx) => (
                <motion.div
                  key={idx}
                  variants={staggerItem}
                  className="taskrow"
                  onClick={() => setActiveErrorIdx(idx === activeErrorIdx ? null : idx)}
                  style={{
                    cursor: 'pointer',
                    borderRadius: 10,
                    padding: '10px 12px',
                    transition: 'all 0.15s ease',
                    border: idx === activeErrorIdx ? '1.5px solid #EF4444' : '1px solid #F1F5F9',
                    background: idx === activeErrorIdx ? '#FEF2F2' : '#FAFCFF',
                  }}
                >
                  <span className="tk" style={{ color: 'var(--primary)', fontWeight: 800 }}>
                    <b>{idx + 1}</b>
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 13.5, color: 'var(--ink)' }}>{e.message}</b>
                      {e.errorType && (
                        <span className="pill" style={{ fontSize: 10, padding: '2px 7px', fontWeight: 800 }}>
                          {e.errorType}
                        </span>
                      )}
                    </div>
                    <div className="sub" style={{ color: 'var(--ink)', fontSize: 12.5, lineHeight: 1.5, marginTop: 4 }}>
                      💡 <b>Gợi ý:</b> {e.suggestion}
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </div>
        )}
      </MotionCard>

      {/* 2. Coach Vi's Advice */}
      <MotionCard className="card">
        <div className="coach">
          <img src={viAvatar} alt="Vi" style={{ width: 48, height: 48, objectFit: 'contain' }} />
          <div className="bubble" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
            <b>Gợi ý của Vi:</b> {coachFeedback}
          </div>
        </div>
      </MotionCard>

      {/* 3. Extra Actions if provided (e.g. Viết tiếp cùng chủ đề, đổi chủ đề) */}
      {extraActions}
    </div>
  );
}
