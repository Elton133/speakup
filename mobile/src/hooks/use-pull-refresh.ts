import { useCallback, useState } from "react";

/**
 * Pull-to-refresh that only spins when the person pulled. React Query's
 * `isRefetching` is also true for quiet background refreshes (polling, coming
 * back to a screen), which made the spinner pop up out of nowhere.
 */
export function usePullRefresh(refetch: () => Promise<unknown> | unknown) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);
  return { refreshing, onRefresh };
}
