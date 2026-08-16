export const MOVIES = [
  { id: 'inception', title: 'Inception', genre: 'Sci‑Fi' },
  { id: 'matrix', title: 'The Matrix', genre: 'Sci‑Fi' },
  { id: 'interstellar', title: 'Interstellar', genre: 'Sci‑Fi' },
  { id: 'titanic', title: 'Titanic', genre: 'Drama' },
  { id: 'avatar', title: 'Avatar', genre: 'Action' },
];

export const BASELINE_PROFILES = [
  {
    id: 'maya',
    name: 'Maya',
    ratings: {
      inception: 5,
      matrix: 4,
      interstellar: 5,
      titanic: 2,
      avatar: 3,
    },
  },
  {
    id: 'leo',
    name: 'Leo',
    ratings: {
      inception: 4,
      matrix: 5,
      interstellar: 4,
      titanic: 1,
      avatar: 2,
    },
  },
  {
    id: 'nina',
    name: 'Nina',
    ratings: {
      inception: 2,
      matrix: 3,
      interstellar: 4,
      titanic: 5,
      avatar: 4,
    },
  },
];

export const DEFAULT_CUSTOM_RATINGS = { ...BASELINE_PROFILES[0].ratings };

export const toVector = (ratings) =>
  MOVIES.map((movie) => Number(ratings[movie.id] ?? 0));

export const clampRating = (value) =>
  Math.min(5, Math.max(0, Number(value) || 0));

export const cosineSimilarity = (vectorA, vectorB) => {
  if (!vectorA || !vectorB || vectorA.length !== vectorB.length) {
    return 0;
  }

  const dotProduct = vectorA.reduce(
    (sum, value, index) => sum + value * vectorB[index],
    0,
  );

  const magnitudeA = Math.sqrt(
    vectorA.reduce((sum, value) => sum + value * value, 0),
  );
  const magnitudeB = Math.sqrt(
    vectorB.reduce((sum, value) => sum + value * value, 0),
  );

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (magnitudeA * magnitudeB);
};
