import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authApi, placementApi, errMsg } from '../api';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../auth/AuthContext';
import { Mascot, Icon } from '../components/icons';
import { motion, AnimatePresence } from 'motion/react';
import { motionTokens } from '../motion';
import viHeroImg from '../assets/vi-hero.png';

type AuthMode = 'login' | 'register' | 'forgot';

const REGISTER_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

function isRegisterPasswordValid(password: string): boolean {
  return REGISTER_PASSWORD_REGEX.test(password);
}

function getRegisterPasswordError(password: string): string {
  if (!password) return 'Vui lòng nhập mật khẩu.';
  if (password.length < 8) return 'Mật khẩu phải có tối thiểu 8 ký tự.';
  if (!/[A-Z]/.test(password)) return 'Mật khẩu phải chứa ít nhất 1 chữ cái viết hoa (A-Z).';
  if (!/[a-z]/.test(password)) return 'Mật khẩu phải chứa ít nhất 1 chữ cái viết thường (a-z).';
  if (!/\d/.test(password)) return 'Mật khẩu phải chứa ít nhất 1 chữ số (0-9).';
  if (!/[@$!%*?&]/.test(password)) return 'Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt (@$!%*?&).';
  if (!/^[a-zA-Z\d@$!%*?&]+$/.test(password)) {
    return 'Mật khẩu không được chứa dấu cách hoặc ký tự đặc biệt ngoài @$!%*?&.';
  }
  return '';
}

export default function Login() {
  const { state } = useLocation() as { state?: { registered?: boolean } };
  const [mode, setMode] = useState<AuthMode>('login');

  // Login & Register state
  const [id, setId] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [pw, setPw] = useState('');

  useEffect(() => {
    if (state?.registered) {
      setPw('');
      setEmail('');
      setUsername('');
      setFullName('');
    }
  }, [state?.registered]);

  // Forgot Password state
  const [forgotStep, setForgotStep] = useState<1 | 2 | 3>(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotVerificationToken, setForgotVerificationToken] = useState('');
  const [forgotNewPw, setForgotNewPw] = useState('');
  const [forgotConfirmPw, setForgotConfirmPw] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');

  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const { login } = useAuth();
  const [isNavigating, setIsNavigating] = useState(false);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  const handleGoogleSuccess = async (credentialResponse: any) => {
    if (!credentialResponse?.credential) {
      setErr('Không nhận được thông tin xác thực từ Google');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const { data } = await authApi.googleLogin({ idToken: credentialResponse.credential });
      const access = data.accessToken || data.access_token || '';
      const refresh = data.refreshToken || data.refresh_token || '';
      login(data.user, access, refresh);

      if (data.user?.role === 'INSTRUCTOR') {
        nav('/admin/reports');
        return;
      }

      try {
        const { data: pStatus } = await placementApi.getStatus();
        if (!pStatus.completed && !sessionStorage.getItem('placement_dismissed')) {
          nav('/placement');
          return;
        }
      } catch { }

      nav('/dashboard');
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const handleGoHome = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (isNavigating) return;
    setIsNavigating(true);
    setTimeout(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      nav('/landing');
    }, 220);
  };

  const submit = async () => {
    setErr('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const { data } = await authApi.login({ emailOrUsername: id, password: pw });
        const access = data.accessToken || data.access_token || '';
        const refresh = data.refreshToken || data.refresh_token || '';
        login(data.user, access, refresh);

        if (data.user?.role === 'INSTRUCTOR') {
          nav('/admin/reports');
          return;
        }

        try {
          const { data: pStatus } = await placementApi.getStatus();
          if (!pStatus.completed && !sessionStorage.getItem('placement_dismissed')) {
            nav('/placement');
            return;
          }
        } catch { }

        nav('/dashboard');
      } else if (mode === 'register') {
        const cleanName = fullName.trim();
        const cleanEmail = email.trim();
        const cleanUsername = username.trim();

        if (cleanName.length < 2) {
          setErr('Họ tên phải có tối thiểu 2 ký tự.');
          setBusy(false);
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          setErr('Vui lòng nhập địa chỉ email hợp lệ.');
          setBusy(false);
          return;
        }
        if (!/^[a-zA-Z0-9_]{3,100}$/.test(cleanUsername)) {
          setErr('Tên đăng nhập phải từ 3–100 ký tự, chỉ gồm chữ cái, số và dấu gạch dưới (_).');
          setBusy(false);
          return;
        }
        const pwError = getRegisterPasswordError(pw);
        if (pwError) {
          setErr(pwError);
          setBusy(false);
          return;
        }

        await authApi.validate({ email: cleanEmail, username: cleanUsername, fullName: cleanName, password: pw });
        nav('/otp', { state: { email: cleanEmail, username: cleanUsername, fullName: cleanName, password: pw } });
      }
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  // Forgot password flow handlers
  const handleForgotSendOtp = async () => {
    if (!forgotEmail.trim()) {
      setErr('Vui lòng nhập địa chỉ email tài khoản của bạn');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const { data } = await authApi.forgotPasswordSendOtp({ email: forgotEmail.trim() });
      setForgotResetToken(data.resetToken || '');
      setForgotStep(2);
      setForgotMsg(`Mã OTP 6 chữ số đã được gửi đến email ${forgotEmail.trim()}`);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotVerifyOtp = async () => {
    const otpClean = forgotOtp.trim();
    if (!otpClean || otpClean.length !== 6) {
      setErr('Vui lòng nhập đúng 6 chữ số mã OTP');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const { data } = await authApi.forgotPasswordVerifyOtp({
        email: forgotEmail.trim(),
        otp: otpClean,
        resetToken: forgotResetToken,
      });
      setForgotVerificationToken(data.verificationToken || '');
      setForgotStep(3);
      setForgotMsg('Xác thực OTP thành công! Mời bạn đặt mật khẩu mới.');
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotResetPassword = async () => {
    if (!forgotNewPw) {
      setErr('Vui lòng nhập mật khẩu mới');
      return;
    }
    if (forgotNewPw.length < 8) {
      setErr('Mật khẩu mới phải có tối thiểu 8 ký tự');
      return;
    }
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/;
    if (!regex.test(forgotNewPw)) {
      setErr('Mật khẩu phải chứa ít nhất 1 chữ hoa, 1 chữ thường, 1 số và 1 ký tự đặc biệt (@$!%*?&)');
      return;
    }
    if (forgotNewPw !== forgotConfirmPw) {
      setErr('Mật khẩu xác nhận không khớp');
      return;
    }

    setErr('');
    setBusy(true);
    try {
      const { data } = await authApi.forgotPasswordReset({
        email: forgotEmail.trim(),
        verificationToken: forgotVerificationToken,
        newPassword: forgotNewPw,
      });
      const access = data.accessToken || data.access_token || '';
      const refresh = data.refreshToken || data.refresh_token || '';
      login(data.user, access, refresh);
      if (data.user?.role === 'INSTRUCTOR') {
        nav('/admin/reports');
        return;
      }
      nav('/dashboard');
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={'layout-route-bar' + (isNavigating ? ' active' : '')} />
      <motion.div
        className="auth"
        initial={{ opacity: 0, y: motionTokens.distance.pageOffsetY }}
        animate={isNavigating ? { opacity: 0, y: -motionTokens.distance.pageOffsetY } : { opacity: 1, y: 0 }}
        transition={{
          duration: isNavigating ? motionTokens.duration.fast : motionTokens.duration.moderate,
          ease: motionTokens.ease.gentleOut,
        }}
        style={{ position: 'relative' }}
      >
        <button
          type="button"
          className="topbar-home-btn"
          onClick={handleGoHome}
          title="Về trang giới thiệu (Landing Page)"
          style={{
            position: 'absolute',
            top: 22,
            left: 22,
            zIndex: 50,
            background: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <Icon n="home" s={16} />
          <span className="topbar-home-text">Trang chủ</span>
        </button>

        <div className="auth-sheet">
          <div className="auth-left">
            <div className="brand" onClick={handleGoHome} style={{ cursor: 'pointer' }}>
              <Mascot s={36} />
              VocabularyAI
            </div>
            <img className="hero" src={viHeroImg} alt="Vi — trợ lý học tiếng Anh" />
            <h1>Học vui mỗi ngày cùng Vi</h1>
            <p>Từ vựng, quiz và luyện nói cùng AI — dành cho mọi lứa tuổi, từ 5 đến 70!</p>
            <div className="auth-pills">
              <span className="pill">
                <Icon n="book" s={15} />
                4.900+ từ vựng
              </span>
              <span className="pill">
                <Icon n="spark" s={15} />
                AI 24/7
              </span>
              <span className="pill">
                <Icon n="mic" s={15} />
                Luyện nói
              </span>
            </div>
          </div>

          <div className="auth-right">
            <motion.div layout className="auth-card" transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
              <div style={{ minHeight: '68px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={mode}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <h1>
                      {mode === 'login'
                        ? 'Chào mừng trở lại!'
                        : mode === 'register'
                          ? 'Tạo tài khoản'
                          : 'Khôi phục mật khẩu'}
                    </h1>
                    <div className="sub">
                      {mode === 'login'
                        ? 'Đăng nhập để tiếp tục hành trình học tiếng Anh'
                        : mode === 'register'
                          ? 'Miễn phí — chỉ mất 1 phút để bắt đầu'
                          : forgotStep === 1
                            ? 'Nhập email để nhận mã OTP xác thực'
                            : forgotStep === 2
                              ? 'Nhập mã 6 chữ số vừa nhận qua email'
                              : 'Thiết lập mật khẩu mới cho tài khoản'}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Segmented control hoặc Nút quay lại */}
              {mode === 'forgot' ? (
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '-2px' }}>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setMode('login');
                      setPw('');
                      setErr('');
                      setForgotMsg('');
                      setForgotStep(1);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '14.5px' }}
                  >
                    ← Quay lại Đăng nhập
                  </button>
                </div>
              ) : (
                <div className="seg">
                  <button
                    type="button"
                    className={mode === 'login' ? 'on' : ''}
                    onClick={() => {
                      setMode('login');
                      setPw('');
                      setErr('');
                    }}
                  >
                    {mode === 'login' && (
                      <motion.div
                        layoutId="active-tab-pill"
                        className="seg-indicator"
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      />
                    )}
                    <span style={{ position: 'relative', zIndex: 1, color: mode === 'login' ? 'var(--ink)' : 'var(--muted)', transition: 'color 0.2s ease' }}>
                      Đăng nhập
                    </span>
                  </button>
                  <button
                    type="button"
                    className={mode === 'register' ? 'on' : ''}
                    onClick={() => {
                      setMode('register');
                      setPw('');
                      setErr('');
                    }}
                  >
                    {mode === 'register' && (
                      <motion.div
                        layoutId="active-tab-pill"
                        className="seg-indicator"
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      />
                    )}
                    <span style={{ position: 'relative', zIndex: 1, color: mode === 'register' ? 'var(--ink)' : 'var(--muted)', transition: 'color 0.2s ease' }}>
                      Đăng ký
                    </span>
                  </button>
                </div>
              )}

              {/* Form Content với chuyển động mượt mà */}
              <AnimatePresence mode="wait" initial={false}>
                {mode === 'login' && (
                  <motion.div
                    key="login"
                    initial={{ opacity: 0, x: -22, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, x: 22, filter: 'blur(4px)' }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}
                  >
                    <div className="field">
                      <label>Email hoặc tên đăng nhập</label>
                      <input
                        className="input"
                        value={id}
                        onChange={(e) => setId(e.target.value)}
                        placeholder="••••••••••"
                        disabled={busy}
                        autoComplete="username"
                      />
                    </div>
                    <div className="field">
                      <label>Mật khẩu</label>
                      <input
                        className="input"
                        type="password"
                        value={pw}
                        onChange={(e) => setPw(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && submit()}
                        placeholder="••••••••••"
                        disabled={busy}
                        autoComplete="current-password"
                      />
                    </div>

                    <button
                      type="button"
                      className="btn block"
                      style={{ minHeight: '54px', marginTop: '6px' }}
                      disabled={busy}
                      onClick={submit}
                    >
                      {busy ? 'Đang xử lý...' : 'Đăng nhập'}
                    </button>

                    {googleClientId && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{ flex: 1, height: '1px', background: 'var(--line, #E2E8F0)' }} />
                          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            hoặc
                          </span>
                          <div style={{ flex: 1, height: '1px', background: 'var(--line, #E2E8F0)' }} />
                        </div>

                        <div
                          style={{
                            width: '100%',
                            display: 'flex',
                            justifyContent: 'center',
                            borderRadius: '999px',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          <GoogleLogin
                            onSuccess={handleGoogleSuccess}
                            onError={() => setErr('Đăng nhập Google thất bại, vui lòng thử lại')}
                            size="large"
                            width="380"
                            text="signin_with"
                            shape="pill"
                            theme="outline"
                            logo_alignment="left"
                          />
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '7px',
                            padding: '8px 14px',
                            borderRadius: '12px',
                            background: 'var(--tint, #EAF3FC)',
                            color: 'var(--primary-dark, #0D47A1)',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            lineHeight: 1.45,
                            textAlign: 'center',
                            border: '1px solid rgba(21, 101, 192, 0.12)',
                          }}
                        >
                          <span style={{ fontSize: '13px' }}>✨</span>
                          <span>Tự động tạo tài khoản nếu bạn đăng nhập lần đầu</span>
                        </div>
                      </div>
                    )}

                    <div className="center">
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          setMode('forgot');
                          setForgotStep(1);
                          setErr('');
                          setForgotMsg('');
                          if (id.includes('@')) {
                            setForgotEmail(id);
                          }
                        }}
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                  </motion.div>
                )}

                {mode === 'register' && (
                  <motion.div
                    key="register"
                    initial={{ opacity: 0, x: 22, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, x: -22, filter: 'blur(4px)' }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}
                  >
                    <div className="field">
                      <label>Họ tên</label>
                      <input
                        className="input"
                        name="register-fullname"
                        autoComplete="off"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="••••••••••"
                        disabled={busy}
                      />
                    </div>
                    <div className="field">
                      <label>Email</label>
                      <input
                        className="input"
                        name="register-email"
                        type="email"
                        autoComplete="off"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="••••••••••@email.com"
                        disabled={busy}
                      />
                    </div>
                    <div className="field">
                      <label>Tên đăng nhập</label>
                      <input
                        className="input"
                        name="register-username"
                        autoComplete="off"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="••••••••••"
                        disabled={busy}
                      />
                    </div>
                    <div className="field">
                      <label>Mật khẩu</label>
                      <input
                        className="input"
                        name="register-password"
                        type="password"
                        autoComplete="new-password"
                        value={pw}
                        onChange={(e) => {
                          setPw(e.target.value);
                          if (err) setErr('');
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && submit()}
                        placeholder="Tối thiểu 8 ký tự (hoa, thường, số, @$!%*?&)"
                        disabled={busy}
                        style={
                          pw.length > 0 && !isRegisterPasswordValid(pw)
                            ? { borderColor: '#EF4444', background: '#FEF2F2' }
                            : pw.length > 0 && isRegisterPasswordValid(pw)
                            ? { borderColor: '#10B981', background: '#F0FDF4' }
                            : undefined
                        }
                      />

                      {pw.length > 0 && (
                        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {!isRegisterPasswordValid(pw) && (
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#DC2626' }}>
                              ⚠️ {getRegisterPasswordError(pw)}
                            </div>
                          )}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {[
                              { ok: pw.length >= 8, label: 'Tối thiểu 8 ký tự' },
                              { ok: /[A-Z]/.test(pw), label: '1 chữ hoa (A-Z)' },
                              { ok: /[a-z]/.test(pw), label: '1 chữ thường (a-z)' },
                              { ok: /\d/.test(pw), label: '1 chữ số (0-9)' },
                              { ok: /[@$!%*?&]/.test(pw), label: '1 ký tự đặc biệt (@$!%*?&)' },
                              { ok: /^[a-zA-Z\d@$!%*?&]+$/.test(pw), label: 'Không dấu cách / ký tự lạ' },
                            ].map((rule) => (
                              <span
                                key={rule.label}
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  padding: '3px 9px',
                                  borderRadius: 999,
                                  background: rule.ok ? '#ECFDF5' : '#FEF2F2',
                                  color: rule.ok ? '#047857' : '#DC2626',
                                  border: `1px solid ${rule.ok ? '#A7F3D0' : '#FECACA'}`,
                                }}
                              >
                                {rule.ok ? '✓' : '✕'} {rule.label}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn block"
                      style={{ minHeight: '54px', marginTop: '6px' }}
                      disabled={busy}
                      onClick={submit}
                    >
                      {busy ? 'Đang gửi mã...' : 'Gửi mã OTP'}
                    </button>

                    <div className="center sub" style={{ fontSize: '13px' }}>
                      Mã OTP sẽ được gửi về email để xác thực tài khoản.
                    </div>
                  </motion.div>
                )}

                {mode === 'forgot' && (
                  <motion.div
                    key={`forgot-step-${forgotStep}`}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}
                  >
                    {forgotStep === 1 && (
                      <>
                        <div className="field">
                          <label>Email đăng ký</label>
                          <input
                            className="input"
                            type="email"
                            value={forgotEmail}
                            onChange={(e) => setForgotEmail(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleForgotSendOtp()}
                            placeholder="minh@email.com"
                            disabled={busy}
                            autoFocus
                          />
                        </div>
                        <button
                          type="button"
                          className="btn block"
                          style={{ minHeight: '54px', marginTop: '6px' }}
                          disabled={busy}
                          onClick={handleForgotSendOtp}
                        >
                          {busy ? 'Đang gửi mã...' : 'Gửi mã OTP qua email'}
                        </button>
                      </>
                    )}

                    {forgotStep === 2 && (
                      <>
                        <div className="field">
                          <label>Mã OTP (6 chữ số)</label>
                          <input
                            className="input"
                            type="text"
                            maxLength={6}
                            value={forgotOtp}
                            onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                            onKeyDown={(e) => e.key === 'Enter' && handleForgotVerifyOtp()}
                            placeholder="123456"
                            disabled={busy}
                            style={{ textAlign: 'center', letterSpacing: '6px', fontSize: '20px', fontWeight: 900 }}
                            autoFocus
                          />
                        </div>
                        <button
                          type="button"
                          className="btn block"
                          style={{ minHeight: '54px', marginTop: '6px' }}
                          disabled={busy}
                          onClick={handleForgotVerifyOtp}
                        >
                          {busy ? 'Đang xác minh...' : 'Xác minh mã OTP'}
                        </button>
                        <div className="center">
                          <button
                            type="button"
                            className="link"
                            style={{ fontSize: '13.5px' }}
                            onClick={() => {
                              setForgotStep(1);
                              setErr('');
                              setForgotMsg('');
                            }}
                          >
                            Đổi email khác hoặc gửi lại mã
                          </button>
                        </div>
                      </>
                    )}

                    {forgotStep === 3 && (
                      <>
                        <div className="field">
                          <label>Mật khẩu mới</label>
                          <input
                            className="input"
                            type="password"
                            value={forgotNewPw}
                            onChange={(e) => setForgotNewPw(e.target.value)}
                            placeholder="••••••••••"
                            disabled={busy}
                            autoFocus
                          />
                        </div>
                        <div className="field">
                          <label>Xác nhận mật khẩu mới</label>
                          <input
                            className="input"
                            type="password"
                            value={forgotConfirmPw}
                            onChange={(e) => setForgotConfirmPw(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleForgotResetPassword()}
                            placeholder="••••••••••"
                            disabled={busy}
                          />
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: '1.45' }}>
                          💡 Mật khẩu tối thiểu 8 ký tự, bao gồm ít nhất 1 chữ hoa, 1 chữ thường, 1 số và 1 ký tự đặc biệt (@$!%*?&).
                        </div>
                        <button
                          type="button"
                          className="btn block"
                          style={{ minHeight: '54px', marginTop: '6px' }}
                          disabled={busy}
                          onClick={handleForgotResetPassword}
                        >
                          {busy ? 'Đang xử lý...' : 'Đổi mật khẩu & Đăng nhập ngay'}
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Thông báo tin nhắn / lỗi */}
              {forgotMsg && (
                <div
                  className="pill level"
                  style={{ padding: '10px 14px', borderRadius: '14px', fontSize: '13.5px', display: 'flex', width: '100%', justifyContent: 'center' }}
                >
                  {forgotMsg}
                </div>
              )}

              {state?.registered && !err && mode !== 'forgot' && (
                <div
                  className="pill level"
                  style={{ padding: '10px 14px', borderRadius: '14px', fontSize: '13.5px', display: 'flex', width: '100%', justifyContent: 'center' }}
                >
                  Tạo tài khoản xong rồi — đăng nhập để bắt đầu nhé! 🎉
                </div>
              )}

              {err && (
                <div
                  className="pill redsoft"
                  style={{ padding: '10px 14px', borderRadius: '14px', fontSize: '13.5px', display: 'flex', width: '100%', justifyContent: 'center' }}
                >
                  {err}
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </motion.div>
    </>
  );
}
