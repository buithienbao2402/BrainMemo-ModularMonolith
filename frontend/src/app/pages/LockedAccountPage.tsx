import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/shared/hooks';
import { useToast } from '@/shared/ui';
import logoDark from '@/assets/brand/logo-dark.png';
import logoLight from '@/assets/brand/logo-light.png';
import { TemporaryLockedView } from './locked/TemporaryLockedView';
import { PermanentLockedView } from './locked/PermanentLockedView';
import { SiteFooter } from '@/app/layouts/SiteFooter';
import { LOCKED_RETURN_TO_STORAGE_KEY, clearLockedReturnTo } from '@/app/RouterRootShell';

export function LockedAccountPage() {
  const { lockedAccount, clearLockedAccount, refreshAuthSession, logout, user, profile } = useAuth();
  const { pushToast } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [checkingUnlock, setCheckingUnlock] = React.useState(false);

  const queryType = searchParams.get('type');

  // Is permanent if explicitly set or if lockedAccount exists without lockedUntil
  const isPermanent =
    queryType === 'perm'
      ? true
      : queryType === 'temp'
        ? false
        : !lockedAccount?.lockedUntil;

  const getReturnTarget = () => {
    try {
      const saved = window.sessionStorage.getItem(LOCKED_RETURN_TO_STORAGE_KEY);
      if (saved && saved.startsWith('/') && !saved.startsWith('//') && !saved.startsWith('/locked')) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return '/';
  };

  const handleLogout = async () => {
    const returnTo = getReturnTarget();
    clearLockedAccount();
    clearLockedReturnTo();
    try {
      await logout();
    } catch {
      // Ignore network errors on logout to ensure clean redirect
    }
    navigate(returnTo && returnTo !== '/' ? `/login?next=${encodeURIComponent(returnTo)}` : '/login', {
      replace: true,
    });
  };

  const handleRetryUnlock = async () => {
    setCheckingUnlock(true);
    try {
      const ok = await refreshAuthSession();
      const returnTo = getReturnTarget();
      if (ok) {
        clearLockedAccount();
        clearLockedReturnTo();
        navigate(returnTo, { replace: true });
        return;
      }
      // Session was revoked when locked -> send user back to login with preserved return target
      clearLockedAccount();
      clearLockedReturnTo();
      pushToast({
        title: 'Vui lòng đăng nhập lại',
        description: 'Nếu tài khoản đã được quản trị viên mở khóa, hãy đăng nhập lại để quay về trang trước.',
        tone: 'default',
      });
      navigate(returnTo && returnTo !== '/' ? `/login?next=${encodeURIComponent(returnTo)}` : '/login', {
        replace: true,
      });
    } finally {
      setCheckingUnlock(false);
    }
  };

  const accountCode =
    lockedAccount?.accountCode ||
    (user as any)?.accountCode ||
    (user?.id ? `BM-${user.id.slice(-6).toUpperCase()}` : undefined);
  const userName =
    lockedAccount?.userName ||
    profile?.displayName ||
    (user as any)?.name ||
    user?.email;

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background text-foreground selection:bg-primary/20">
      {/* Top Header & Logo Area (No site navigation header) */}
      <header className="flex w-full flex-col items-center px-4 pt-10 text-center sm:pt-14">
        {/* BrainMemo Brand Logo (Non-clickable, matching Figma) */}
        <div
          className="mb-6 flex cursor-default select-none items-center justify-center"
          aria-label="BrainMemo"
        >
          <img
            src={logoLight}
            alt="BrainMemo"
            className="block h-10 w-auto select-none object-contain dark:hidden sm:h-11"
          />
          <img
            src={logoDark}
            alt="BrainMemo"
            className="hidden h-10 w-auto select-none object-contain dark:block sm:h-11"
          />
        </div>

        {/* Page Title */}
        <h1 className="font-serif text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Trung tâm thông báo hạn chế truy cập
        </h1>
      </header>

      {/* Main Content Area: Centered Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-[480px]">
          {isPermanent ? (
            <PermanentLockedView
              data={lockedAccount}
              accountCode={accountCode}
              userName={userName}
              onRetryUnlock={handleRetryUnlock}
              checkingUnlock={checkingUnlock}
              onLogout={handleLogout}
            />
          ) : (
            <TemporaryLockedView
              data={lockedAccount}
              accountCode={accountCode}
              userName={userName}
              onRetryUnlock={handleRetryUnlock}
              checkingUnlock={checkingUnlock}
              onLogout={handleLogout}
            />
          )}
        </div>
      </main>

      {/* Shared Site Footer */}
      <SiteFooter />
    </div>
  );
}
