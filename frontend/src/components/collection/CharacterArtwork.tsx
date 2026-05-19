import { useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

import CupCharacter from '../../assets/images/collection/CupCharacter';

function CharacterArtwork({
  imageUrl,
  fallbackSize,
  sizeClassName,
  style,
}: {
  fallbackSize?: number;
  imageUrl: string | null;
  sizeClassName: string;
  style?: StyleProp<ImageStyle>;
}) {
  const [hasImageError, setHasImageError] = useState(false);

  if (imageUrl && !hasImageError) {
    return (
      <Image
        className={sizeClassName}
        resizeMode="contain"
        source={{ uri: imageUrl }}
        style={style}
        onError={() => setHasImageError(true)}
      />
    );
  }

  return <CupCharacter size={fallbackSize} />;
}

export default CharacterArtwork;
