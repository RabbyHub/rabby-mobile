import { useDebounce } from 'ahooks';
import { useEffect, useRef, useState } from 'react';
import { openapi } from '@/core/request';
import { ITokenItem } from '@/store/tokens';
import { tokenItemToITokenItem } from '@/utils/token';
export const useSearch = () => {
  const [searchState, setSearchState] = useState<string>('');
  const debouncedSearchValue = useDebounce(searchState, {
    wait: 500,
  });
  return {
    debouncedSearchValue,
    searchState,
    setSearchState,
  };
};

export const useSearchTokens = (filterText?: string) => {
  const [resultTokens, setResultTokens] = useState<ITokenItem[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const searchedRef = useRef<string>('');

  const handleSearch = async (text?: string) => {
    if (!text) {
      return;
    }
    searchedRef.current = text;
    setResultTokens([]);
    setLoading(true);
    try {
      const res = await openapi.searchTokensV2({
        q: text,
      });
      setResultTokens(res.map(token => tokenItemToITokenItem(token, '')));
      setSearched(true);
    } catch (error) {
      console.log('get web chain error)', filterText, error);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (filterText !== searchedRef.current) {
      setSearched(false);
      setResultTokens([]);
    }
  }, [filterText]);

  return {
    resultTokens,
    searched,
    loading,
    handleSearch,
  };
};
