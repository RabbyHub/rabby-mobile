import { zCreate } from '@/core/utils/reexports';

// Settlement is inferred from a balance delta. Two concurrent orders could
// otherwise both treat the same deposit as their own.
export const useWalletOrderActivity = zCreate(() => ({ busy: false }));
