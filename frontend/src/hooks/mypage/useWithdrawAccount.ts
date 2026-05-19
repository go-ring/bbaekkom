import { useMutation } from '@tanstack/react-query';
import { withdrawMyPageAccount } from '../../api/mypage/withdrawAccount';
import { clearAuthSession } from '../../services/authSession';

export function useWithdrawAccount() {
  return useMutation({
    mutationFn: withdrawMyPageAccount,
    onSuccess: async () => {
      await clearAuthSession({ clearSocialSession: true });
    },
  });
}
