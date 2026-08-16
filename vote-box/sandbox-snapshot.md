# src/recommender.js

```js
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
```

# src/App.jsx

```jsx
import { useEffect, useMemo, useState } from 'react';
import {
  BASELINE_PROFILES,
  DEFAULT_CUSTOM_RATINGS,
  MOVIES,
  clampRating,
  toVector,
} from './data';
import { cosineSimilarity, getKNNRecommendations } from './recommender';
import { getTheme } from './theme';

function App() {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('vote-box-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [selectedProfileId, setSelectedProfileId] = useState(() => {
    try {
      return localStorage.getItem('vote-box-profile') ?? BASELINE_PROFILES[0].id;
    } catch {
      return BASELINE_PROFILES[0].id;
    }
  });
  const [customRatings, setCustomRatings] = useState(() => {
    try {
      const raw = localStorage.getItem('vote-box-custom-ratings');
      if (!raw) {
        return { ...DEFAULT_CUSTOM_RATINGS };
      }

      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_CUSTOM_RATINGS,
        ...parsed,
      };
    } catch {
      return { ...DEFAULT_CUSTOM_RATINGS };
    }
  });
  const [draftRatings, setDraftRatings] = useState(() => ({ ...DEFAULT_CUSTOM_RATINGS }));
  const [recommendationVersion, setRecommendationVersion] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem('vote-box-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore localStorage write issues
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('vote-box-profile', selectedProfileId);
    } catch {
      // ignore localStorage write issues
    }
  }, [selectedProfileId]);

  useEffect(() => {
    try {
      localStorage.setItem('vote-box-custom-ratings', JSON.stringify(customRatings));
    } catch {
      // ignore localStorage write issues
    }
  }, [customRatings]);

  const selectedBaselineProfile =
    BASELINE_PROFILES.find((profile) => profile.id === selectedProfileId) ??
    BASELINE_PROFILES[0];

  const activeRatings =
    selectedProfileId === 'custom'
      ? customRatings
      : selectedBaselineProfile.ratings;

  useEffect(() => {
    if (selectedProfileId === 'custom') {
      setDraftRatings(() => ({ ...customRatings }));
    }
  }, [customRatings, selectedProfileId]);

  const activeVector = useMemo(() => toVector(activeRatings), [activeRatings]);

  const comparisonRows = useMemo(() => {
    return BASELINE_PROFILES.map((profile) => ({
      ...profile,
      similarity: cosineSimilarity(activeVector, toVector(profile.ratings)),
    })).sort((left, right) => right.similarity - left.similarity);
  }, [activeVector]);

  const nearestNeighbor = comparisonRows[0] ?? { name: 'N/A', similarity: 0 };

  const recommendationInput =
    selectedProfileId === 'custom' ? draftRatings : activeRatings;

  const recommendations = useMemo(() => {
    return getKNNRecommendations(recommendationInput, BASELINE_PROFILES, MOVIES, 2);
  }, [recommendationInput, recommendationVersion]);

  const handleCustomRatingChange = (movieId, value) => {
    setSelectedProfileId('custom');
    setDraftRatings((previous) => ({
      ...previous,
      [movieId]: clampRating(value),
    }));
  };

  const handleGenerateRecommendations = () => {
    setCustomRatings({ ...draftRatings });
    setRecommendationVersion((current) => current + 1);
  };

  const handleSelectProfile = (profileId) => {
    setSelectedProfileId(profileId);

    if (profileId !== 'custom') {
      const chosen = BASELINE_PROFILES.find((profile) => profile.id === profileId);
      if (chosen) {
        const nextRatings = { ...chosen.ratings };
        setCustomRatings(nextRatings);
        setDraftRatings(nextRatings);
      }
    }
  };

  const matrixRows = [
    {
      label: 'Active User',
      isActive: true,
      ratings: activeRatings,
      similarity: null,
    },
    ...comparisonRows.map((profile) => ({
      label: profile.name,
      isActive: false,
      ratings: profile.ratings,
      similarity: profile.similarity,
      userId: profile.id,
    })),
  ];

  const theme = getTheme(darkMode);

  const handleResetData = () => {
    const confirmed = window.confirm('Reset all saved app data and restore the default movie ratings?');
    if (!confirmed) {
      return;
    }

    setDarkMode(false);
    setSelectedProfileId(BASELINE_PROFILES[0].id);
    setCustomRatings({ ...DEFAULT_CUSTOM_RATINGS });

    try {
      localStorage.removeItem('vote-box-theme');
      localStorage.removeItem('vote-box-profile');
      localStorage.removeItem('vote-box-custom-ratings');
    } catch {
      // ignore localStorage write issues
    }
  };

  return (
    <div
      className="min-h-screen"
      style={{
        background: darkMode
          ? 'linear-gradient(180deg, #020817 0%, #0f172a 100%)'
          : 'linear-gradient(180deg, #f8fafc 0%, #eef4ff 100%)',
        color: theme.text,
        fontFamily: 'Segoe UI, system-ui, sans-serif',
        padding: '32px 20px',
      }}
    >
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            marginBottom: '24px',
            padding: '20px 24px',
            background: theme.panel,
            border: `1px solid ${theme.border}`,
            borderRadius: '20px',
            boxShadow: theme.shadow,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <p
              style={{
                margin: 0,
                fontSize: '0.8rem',
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: theme.accent,
                fontWeight: 700,
              }}
            >
              Collaborative Filtering Demo
            </p>
            <h1 style={{ margin: '8px 0 0', fontSize: '2rem', color: darkMode ? theme.text : '#0f172a' }}>vote-box</h1>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '10px',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={() => setDarkMode((current) => !current)}
              style={{
                border: `1px solid ${theme.border}`,
                borderRadius: '999px',
                padding: '8px 14px',
                background: theme.softPanel,
                color: theme.text,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {darkMode ? '☀️ Light mode' : '🌙 Dark mode'}
            </button>
            <button
              type="button"
              onClick={handleResetData}
              style={{
                border: `1px solid ${theme.border}`,
                borderRadius: '999px',
                padding: '8px 14px',
                background: theme.softPanel,
                color: theme.text,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Reset data
            </button>
          </div>
        </header>

        <section
          style={{
            background: theme.panel,
            border: `1px solid ${theme.border}`,
            borderRadius: '20px',
            boxShadow: theme.shadow,
            padding: '24px',
            marginBottom: '24px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '18px',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1.3rem', color: darkMode ? theme.text : '#0f172a' }}>Active profile</h2>
            <div
              style={{
                display: 'flex',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              {[
                { id: 'custom', name: 'Custom Tech Lead' },
                ...BASELINE_PROFILES.map((profile) => ({
                  id: profile.id,
                  name: profile.name,
                })),
              ].map((profileOption) => (
                <button
                  key={profileOption.id}
                  type="button"
                  onClick={() => handleSelectProfile(profileOption.id)}
                  style={{
                    border: 'none',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background:
                      selectedProfileId === profileOption.id
                        ? theme.accent
                        : '#eef2ff',
                    color:
                      selectedProfileId === profileOption.id ? '#ffffff' : theme.text,
                    boxShadow:
                      selectedProfileId === profileOption.id
                        ? '0 10px 20px rgba(37, 99, 235, 0.25)'
                        : 'none',
                  }}
                >
                  {profileOption.name}
                </button>
              ))}
            </div>
          </div>

          {selectedProfileId === 'custom' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '16px',
                marginTop: '18px',
              }}
            >
              {MOVIES.map((movie) => (
                <div
                  key={movie.id}
                  style={{
                    background: theme.softPanel,
                    border: `1px solid ${theme.border}`,
                    borderRadius: '14px',
                    padding: '12px 14px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      marginBottom: '10px',
                    }}
                  >
                    <strong>{movie.title}</strong>
                    <span
                      style={{
                        minWidth: '36px',
                        textAlign: 'center',
                        padding: '4px 8px',
                        borderRadius: '999px',
                        background: theme.warningSoft,
                        color: '#92400e',
                        fontWeight: 700,
                      }}
                    >
                      {customRatings[movie.id] ?? 0}★
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="5"
                    step="1"
                    value={customRatings[movie.id] ?? 0}
                    onChange={(event) =>
                      handleCustomRatingChange(movie.id, event.target.value)
                    }
                    style={{ width: '100%' }}
                  />

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginTop: '10px',
                      gap: '8px',
                    }}
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => handleCustomRatingChange(movie.id, star)}
                        style={{
                          flex: 1,
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background:
                            (draftRatings[movie.id] ?? 0) >= star
                              ? theme.warning
                              : theme.softPanel,
                          color:
                            (draftRatings[movie.id] ?? 0) >= star ? '#fff' : theme.text,
                          fontWeight: 700,
                          cursor: 'pointer',
                          padding: '6px 0',
                        }}
                      >
                        {star}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedProfileId === 'custom' && (
            <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={handleGenerateRecommendations}
                style={{
                  border: 'none',
                  borderRadius: '12px',
                  padding: '10px 16px',
                  background: theme.accent,
                  color: '#ffffff',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Generate Recommendations
              </button>
            </div>
          )}
        </section>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.7fr 0.9fr',
            gap: '24px',
          }}
        >
          <section
            style={{
              background: theme.panel,
              border: `1px solid ${theme.border}`,
              borderRadius: '20px',
              boxShadow: theme.shadow,
              padding: '20px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '18px',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.4rem', color: darkMode ? theme.text : '#0f172a' }}>Explicit preference vector matrix</h2>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '999px',
                  background: theme.successSoft,
                  color: theme.success,
                  padding: '7px 12px',
                  fontWeight: 700,
                }}
              >
                {selectedProfileId === 'custom'
                  ? 'Custom vector active'
                  : `Comparing against ${selectedBaselineProfile.name}`}
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  minWidth: '720px',
                }}
              >
                <thead>
                  <tr>
                    <th
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderBottom: `1px solid ${theme.border}`,
                        color: theme.muted,
                        fontSize: '0.82rem',
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                      }}
                    >
                      User
                    </th>
                    {MOVIES.map((movie) => (
                      <th
                        key={movie.id}
                        style={{
                          padding: '10px 8px',
                          borderBottom: `1px solid ${theme.border}`,
                          fontSize: '0.78rem',
                          color: theme.muted,
                          textAlign: 'center',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {movie.title}
                      </th>
                    ))}
                    <th
                      style={{
                        padding: '10px 12px',
                        borderBottom: `1px solid ${theme.border}`,
                        fontSize: '0.78rem',
                        color: theme.muted,
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        textTransform: 'uppercase',
                      }}
                    >
                      Similarity
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {matrixRows.map((row) => {
                    const isActive = row.isActive;

                    return (
                      <tr key={row.label}>
                        <td
                          style={{
                            padding: '12px',
                            borderBottom: `1px solid ${theme.border}`,
                            fontWeight: isActive ? 800 : 600,
                            background: isActive ? theme.softPanel : theme.panel,
                          }}
                        >
                          {row.label}
                        </td>

                        {MOVIES.map((movie) => (
                          <td
                            key={`${row.label}-${movie.id}`}
                            style={{
                              padding: '8px 10px',
                              textAlign: 'center',
                              borderBottom: `1px solid ${theme.border}`,
                              background:
                                (row.ratings[movie.id] ?? 0) === 0
                                  ? theme.softPanel
                                  : theme.panel,
                              color:
                                (row.ratings[movie.id] ?? 0) > 0
                                  ? theme.text
                                  : theme.muted,
                              fontWeight:
                                (row.ratings[movie.id] ?? 0) > 0 ? 700 : 500,
                            }}
                          >
                            {row.ratings[movie.id] ?? 0}
                          </td>
                        ))}

                        <td
                          style={{
                            padding: '8px 12px',
                            textAlign: 'center',
                            borderBottom: `1px solid ${theme.border}`,
                            fontWeight: 700,
                            background: isActive
                              ? theme.accentSoft
                              : row.similarity !== null && row.similarity === nearestNeighbor.similarity
                                ? theme.successSoft
                                : theme.panel,
                            color:
                              row.similarity !== null && row.similarity > 0.5
                                ? theme.success
                                : theme.accent,
                          }}
                        >
                          {row.similarity !== null ? row.similarity.toFixed(3) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <aside
            style={{
              background: theme.panel,
              border: `1px solid ${theme.border}`,
              borderRadius: '20px',
              boxShadow: theme.shadow,
              padding: '20px',
            }}
          >
            <h2 style={{ marginTop: 0, marginBottom: '12px', color: darkMode ? theme.text : '#0f172a' }}>Recommended for You</h2>

            <div
              style={{
                padding: '14px',
                borderRadius: '14px',
                background: theme.panelAlt,
                border: `1px solid ${theme.border}`,
                marginBottom: '18px',
              }}
            >
              <div style={{ fontSize: '0.76rem', color: theme.muted, textTransform: 'uppercase', letterSpacing:'0.08em', marginBottom:'6px' }}>
                Closest neighbor
              </div>
              <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>{nearestNeighbor.name}</div>
              <div style={{ color: theme.accent, fontWeight: 700, marginTop: '6px' }}>
                Cosine similarity: {nearestNeighbor.similarity.toFixed(3)}
              </div>
            </div>

            {recommendations.length > 0 ? (
              <div style={{ display: 'grid', gap: '10px' }}>
                {recommendations.map((movie) => (
                  <div
                    key={movie.id}
                    style={{
                      border: `1px solid ${theme.border}`,
                      borderRadius: '12px',
                      padding: '12px 14px',
                      background: theme.panel,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                      <strong>{movie.title}</strong>
                      <span
                        style={{
                          background: theme.warningSoft,
                          color: '#92400e',
                          padding: '4px 8px',
                          borderRadius: '999px',
                          fontWeight: 700,
                          fontSize: '0.75rem',
                        }}
                      >
                        {movie.predictedScore.toFixed(2)}
                      </span>
                    </div>
                    <div style={{ color: theme.muted, fontSize: '0.88rem', marginTop: '6px' }}>
                      {movie.genre}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  padding: '20px 16px',
                  borderRadius: '12px',
                  border: `1px dashed ${theme.border}`,
                  background: theme.softPanel,
                  color: theme.muted,
                  textAlign: 'center',
                }}
              >
                No new recommendations available. Your active vector already covers all movies in the matrix.
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

export default App;
```

# .aiinstructions

```txt
# ==========================================
# SYSTEM ARCHITECTURE CONSTRAINTS: VOTE-BOX
# ==========================================
- Tech Stack: React (Vite), Tailwind CSS/Inline-Theme JSX, Pure JavaScript Math Primitives.
- Hardware Profile: Target optimization for 8GB RAM, client-side executions only. No un-optimized nested loops during state updates.
- File Architecture:
  * `src/data.js` -> Static data models and constants only.
  * `src/recommender.js` -> Pure math, similarity calculations, and K-NN recommendation algorithms. No UI markup or state hooks.
  * `src/App.jsx` -> Isolated UI view layer, reactive local state, and event mappings.
- Coding Policy:
  * Never use code truncation, placeholders (`// ... rest of your code`), or incomplete component exports.
  * Always implement robust edge-case checks (division-by-zero prevention, null-pointer handling for empty vectors).
  * Enforce strict React hook dependency arrays to prevent stale closures or endless re-render loops.
```
