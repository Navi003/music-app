import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from './theme';

export function Cover({ url, size, radius = 8 }: { url: string | undefined; size: number; radius?: number }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return (
    <View style={[styles.cover, { width: size, height: size, borderRadius: radius }]}>
      {url && url !== failedUrl ? (
        <Image source={{ uri: url }} style={{ width: size, height: size }} onError={() => setFailedUrl(url)} />
      ) : (
        <Ionicons name="musical-note" size={size * 0.4} color={colors.muted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { backgroundColor: colors.line, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
