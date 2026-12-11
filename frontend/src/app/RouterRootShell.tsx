import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/shared/hooks';
import { useToast } from '@/shared/ui';

const PUBLIC_AUTH_PATHS = new Set(['/login', '/register', '/locked']);
export const LOCKED_RETURN_TO_STORAGE_KEY = 'bm_locked_return_to';

function getSafeReturnTo(): string {
  if (typeof window === 'undefined') return '/';
  try {
    const stored = window.sessionStorage.getItem(LOCKED_RETURN_TO_STORAGE_KEY);
    if (stored && stored.startsWith('/') && !stored.startsWith('//') && !stored.startsWith('/locked')) {
      return stored;
    }
  } catch {
    // Ignore storage errors
  }
  return '/';
}

export function clearLockedReturnTo() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(LOCKED_RETURN_TO_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function RouterRootShell() {
  const { t } = useTranslation();
  const { status, lockedAccount, sessionExpiredVersion } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const handledExpiredVersionRef = React.useRef(0);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && !location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [location.pathname, location.hash]);

  React.useEffect(() => {
    if (lockedAccount && location.pathname !== '/locked') {
      if (!PUBLIC_AUTH_PATHS.has(location.pathname) && typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(
            LOCKED_RETURN_TO_STORAGE_KEY,
            `${location.pathname}${location.search}`
          );
        } catch {
          // Ignore storage errors
        }
      }
      navigate('/locked', { replace: true });
      return;
    }

    if (location.pathname === '/locked' && !lockedAccount && status !== 'booting') {
      const params = new URLSearchParams(location.search);
      const previewType = params.get('type');
      if (status === 'authenticated') {
        const returnTo = getSafeReturnTo();
        clearLockedReturnTo();
        navigate(returnTo, { replace: true });
      } else if (!previewType) {
        const returnTo = getSafeReturnTo();
        clearLockedReturnTo();
        const loginTarget =
          returnTo && returnTo !== '/'
            ? `/login?next=${encodeURIComponent(returnTo)}`
            : '/login';
        navigate(loginTarget, { replace: true });
      }
    }
  }, [lockedAccount, location.pathname, location.search, navigate, status]);

  React.useEffect(() => {
    if (sessionExpiredVersion > handledExpiredVersionRef.current) {
      handledExpiredVersionRef.current = sessionExpiredVersion;
      if (!PUBLIC_AUTH_PATHS.has(location.pathname)) {
        const nextTarget = `${location.pathname}${location.search}`;
        pushToast({
          id: 'session-expired',
          title: t('errors.unauthenticated'),
          tone: 'warning',
        });
        navigate(`/login?next=${encodeURIComponent(nextTarget)}`, { replace: true });
      }
    }
  }, [location.pathname, location.search, navigate, pushToast, sessionExpiredVersion, t]);

  return <Outlet />;
}
