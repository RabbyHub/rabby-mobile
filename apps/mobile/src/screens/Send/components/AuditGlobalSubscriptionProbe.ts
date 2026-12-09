import useTokenList from '@/store/tokens';

// REVIEW FIXTURE: module-scope global store subscription, never disposed.
useTokenList.subscribe(() => {});
