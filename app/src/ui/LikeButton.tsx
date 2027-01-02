import { toggleLiked, useLiked } from '../library';
import { colors } from '../theme';
import { IconButton } from './IconButton';

export function LikeButton({ songId, size }: { songId: string; size?: number }) {
  const liked = useLiked(songId);
  return (
    <IconButton
      icon={liked ? 'heart' : 'heart-outline'}
      label={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
      color={liked ? colors.accent : colors.text}
      size={size}
      onPress={() => toggleLiked(songId)}
    />
  );
}
