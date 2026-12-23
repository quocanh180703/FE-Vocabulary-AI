import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useUsage } from '../context/UsageContext';
import { paymentApi, type SubscriptionPackage } from '../api';
import { Icon } from './icons';
import { modalVariants, backdropVariants } from '../motion';

export const UpgradeModal: React.FC = () => {
  const { modalState, closeUpgradeModal, isVip, isAtLeastHalfFreeUsage } = useUsage();
  const [packages, setPackages] = useState<SubscriptionPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOpen = modalState.isOpen && (isVip || isAtLeastHalfFreeUsage || Boolean(modalState.force));

  useEffect(() => {
    if (!isOpen) return;
    setPackagesLoading(true);
    paymentApi
      .getPackages()
      .then(({ data }) => {
        const active = (Array.isArray(data) ? data : []).filter(
          (p) => !p.status || p.status.toUpperCase() === 'ACTIVE'
        );
        setPackages(active);
        setSelectedPlan((prev) =>
          prev && active.some((p) => p.id === prev) ? prev : active[0]?.id ?? null
        );
      })
      .catch(() => {
        setPackages([]);
        setSelectedPlan(null);
      })
      .finally(() => setPackagesLoading(false));
  }, [isOpen]);

  const getFeatureHeadline = () => {
    const f = (modalState.feature || '').toUpperCase();
    if (f.includes('CHAT')) return 'Bạn đã dùng hết 5 lượt Chat AI hôm nay';
    if (f.includes('SPEAK')) return 'Bạn đã dùng hết 5 lượt Luyện nói chấm điểm hôm nay';
    if (f.includes('LISTEN')) return 'Bạn đã dùng hết 5 lượt Luyện nghe hôm nay';
    if (f.includes('GRAMMAR')) return 'Bạn đã dùng hết 5 lượt Sửa ngữ pháp hôm nay';
    if (f.includes('EXPLAIN') || f.includes('WORD')) return 'Bạn đã dùng hết 10 lượt AI giải thích hôm nay';
    if (f.includes('ROADMAP') || f.includes('PLAN')) return 'Bạn đã dùng hết 2 lượt Tạo lộ trình hôm nay';
    if (f.includes('CEFR') || f.includes('B1') || f.includes('C1')) return 'Kho từ vựng B1–C1 dành riêng cho Premium';
    return modalState.message || 'Bạn đã đạt giới hạn gói Miễn phí hôm nay';
  };

  const handlePayOS = async () => {
    if (!selectedPlan) return;
    setLoading(true);
    setError(null);
    try {
      const res = await paymentApi.initiate(selectedPlan);
      const checkoutUrl = res?.checkoutUrl || res?.data?.checkoutUrl;
      if (checkoutUrl) {
        window.location.href = checkoutUrl;
      } else {
        setError('Không nhận được link thanh toán. Vui lòng thử lại!');
      }
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không thể tạo đơn thanh toán lúc này. Thử lại sau nhé!');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          variants={backdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(6px)',
            padding: '16px',
          }}
          onClick={closeUpgradeModal}
        >
          <motion.div
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            style={{
              maxWidth: '520px',
              width: '100%',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
              maxHeight: '92vh',
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with vibrant gold gradient banner */}
            <div
              style={{
                background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                padding: '24px 28px',
                color: '#ffffff',
                position: 'relative',
              }}
            >
              <button
                onClick={closeUpgradeModal}
                style={{
                  position: 'absolute',
                  top: '16px',
                  right: '16px',
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  fontSize: '18px',
                }}
              >
                ✕
              </button>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '4px 12px', background: 'rgba(245, 158, 11, 0.2)', borderRadius: '999px', border: '1px solid rgba(245, 158, 11, 0.4)', marginBottom: '12px' }}>
                <span style={{ color: '#fbbf24', fontSize: '14px', fontWeight: 700 }}>★ PREMIUM PASS</span>
              </div>

              <h3 style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 6px 0', color: '#f8fafc', lineHeight: 1.3 }}>
                {getFeatureHeadline()}
              </h3>
              <p style={{ fontSize: '14px', color: '#94a3b8', margin: 0, lineHeight: 1.5 }}>
                Nâng cấp gói Premium để mở khóa không giới hạn mọi tính năng AI và kho từ vựng. Lượt miễn phí mới sẽ mở lại lúc 00:00 đêm nay.
              </p>
            </div>

            {/* Plan selection - Dynamic Active Plans */}
            <div style={{ padding: '24px 28px' }}>
              {packagesLoading ? (
                <div style={{ padding: '18px', textAlign: 'center', color: '#64748b', fontSize: 14, marginBottom: 20 }}>
                  Đang tải các gói đang mở bán...
                </div>
              ) : packages.length === 0 ? (
                <div
                  style={{
                    padding: '18px 20px',
                    borderRadius: '14px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    color: '#64748b',
                    fontSize: 14,
                    textAlign: 'center',
                    marginBottom: 20,
                  }}
                >
                  Hiện chưa có gói nâng cấp nào đang mở bán.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
                  {packages.map((pkg, idx) => {
                    const isSelected = selectedPlan === pkg.id;
                    const durationLabel = pkg.durationDays === 30 ? 'tháng' : `${pkg.durationDays} ngày`;
                    return (
                      <div
                        key={pkg.id}
                        onClick={() => setSelectedPlan(pkg.id)}
                        style={{
                          padding: '16px 18px',
                          borderRadius: '16px',
                          border: isSelected ? '2px solid #3b82f6' : '1.5px solid #e2e8f0',
                          backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          cursor: 'pointer',
                          boxShadow: isSelected ? '0 4px 14px rgba(59, 130, 246, 0.12)' : 'none',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '13.5px', fontWeight: 800, color: isSelected ? '#1d4ed8' : '#0f172a', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                              {pkg.name}
                            </span>
                            {idx === 0 && (
                              <span
                                style={{
                                  backgroundColor: '#dbeafe',
                                  color: '#1e40af',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  border: '1px solid #bfdbfe',
                                }}
                              >
                                Gói chuẩn PRO
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '12.5px', color: '#475569' }}>
                            {pkg.description || 'Mở khóa không giới hạn · Kích hoạt tức thì'}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', lineHeight: 1.1 }}>
                            {Number(pkg.price || 0).toLocaleString('vi-VN')}đ
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>/ {durationLabel}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Premium Perks Checklist */}
              <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '14px 16px', marginBottom: '20px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                  Quyền lợi mở khóa ngay lập tức:
                </div>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {[
                    'Không giới hạn Chat AI Gia sư 24/7',
                    'Không giới hạn Luyện nói & Chấm phát âm chuyên sâu',
                    'Không giới hạn Sửa ngữ pháp & Gợi ý viết câu',
                    'Mở khóa toàn bộ 4.900+ từ vựng chuẩn Oxford CEFR A1–C1',
                    'Lộ trình học AI cá nhân hóa & dự đoán tiến độ tự động',
                  ].map((perk, i) => (
                    <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#475569' }}>
                      <span style={{ color: '#10b981', fontWeight: 700 }}>✓</span>
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {error && (
                <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px', marginBottom: '16px' }}>
                  {error}
                </div>
              )}

              {/* Actions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button
                  onClick={handlePayOS}
                  disabled={loading || !selectedPlan}
                  style={{
                    width: '100%',
                    padding: '14px 20px',
                    borderRadius: '12px',
                    backgroundColor: loading || !selectedPlan ? '#94a3b8' : '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '15px',
                    cursor: loading || !selectedPlan ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  {loading ? (
                    <span>Đang kết nối PayOS...</span>
                  ) : (
                    <>
                      <Icon n="spark" s={18} />
                      <span>Nâng cấp ngay qua PayOS</span>
                    </>
                  )}
                </button>

                <button
                  onClick={closeUpgradeModal}
                  disabled={loading}
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: '10px',
                    backgroundColor: 'transparent',
                    color: '#64748b',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  Để mai dùng tiếp
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
