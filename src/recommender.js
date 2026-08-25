export const cosineSimilarity = (vectorA, vectorB) => {
  if (!Array.isArray(vectorA) || !Array.isArray(vectorB) || vectorA.length !== vectorB.length) {
    return 0;
  }

  const coRatedPairs = vectorA.reduce((pairs, valueA, index) => {
    const valueB = vectorB[index];
    if (valueA !== 0 && valueB !== 0) {
      pairs.push([valueA, valueB]);
    }
    return pairs;
  }, []);

  if (coRatedPairs.length === 0) {
    return 0;
  }

  const dotProduct = coRatedPairs.reduce((sum, [valueA, valueB]) => sum + valueA * valueB, 0);
  const magnitudeA = Math.sqrt(
    coRatedPairs.reduce((sum, [valueA]) => sum + valueA * valueA, 0),
  );
  const magnitudeB = Math.sqrt(
    coRatedPairs.reduce((sum, [, valueB]) => sum + valueB * valueB, 0),
  );

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (magnitudeA * magnitudeB);
};

const buildVectorFromRatings = (ratings, movies) => {
  if (!ratings || !Array.isArray(movies)) {
    return [];
  }

  return movies.map((movie) => Number(ratings[movie.id] ?? 0));
};

export const getKNNRecommendations = (activeRatings, baselineProfiles, movies, k = 2) => {
  if (!activeRatings || !Array.isArray(baselineProfiles) || !Array.isArray(movies)) {
    return [];
  }

  const activeVector = buildVectorFromRatings(activeRatings, movies);

  const similarProfiles = baselineProfiles
    .map((profile) => ({
      ...profile,
      similarity: cosineSimilarity(
        activeVector,
        buildVectorFromRatings(profile.ratings, movies),
      ),
    }))
    .filter((profile) => Number.isFinite(profile.similarity) && profile.similarity > 0)
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, Math.max(1, Number(k) || 2));

  if (similarProfiles.length === 0) {
    return [];
  }

  return movies
    .filter((movie) => (activeRatings[movie.id] ?? 0) === 0)
    .map((movie) => {
      const weightedNumerator = similarProfiles.reduce((sum, profile) => {
        const neighborRating = profile.ratings?.[movie.id] ?? 0;
        if (neighborRating === 0) {
          return sum;
        }
        return sum + profile.similarity * neighborRating;
      }, 0);

      const weightedDenominator = similarProfiles.reduce((sum, profile) => {
        const neighborRating = profile.ratings?.[movie.id] ?? 0;
        if (neighborRating === 0) {
          return sum;
        }
        return sum + Math.abs(profile.similarity);
      }, 0);

      const predictedScore = weightedDenominator > 0 ? weightedNumerator / weightedDenominator : 0;

      return {
        ...movie,
        predictedScore,
        neighborCount: similarProfiles.length,
      };
    })
    .filter((movie) => movie.predictedScore > 0)
    .sort((left, right) => right.predictedScore - left.predictedScore);
};
