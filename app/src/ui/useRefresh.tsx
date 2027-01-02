import { useState } from 'react';
import { RefreshControl } from 'react-native';
import { refresh } from '../library';
import { colors } from '../theme';

/** Pull down to refresh, for any list. */
export function useRefresh() {
  const [refreshing, setRefreshing] = useState(false);
  async function run() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }
  return <RefreshControl refreshing={refreshing} onRefresh={run} tintColor={colors.accent} />;
}
