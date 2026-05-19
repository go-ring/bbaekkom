import { useMutation } from '@tanstack/react-query';
import { logout } from '../../api/mypage/logout';
import { clearAuthSession } from '../../services/authSession';

export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      try {
        return await logout();
      } finally {
        await clearAuthSession({ clearSocialSession: true });
      }
    },
  });
}
