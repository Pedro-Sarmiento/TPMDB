import type { MediaRepository } from './repository.js'

export function seedDemoData(repository: MediaRepository): void {
  if (repository.list().length > 0) return
  const offCampus = repository.create({
    mediaType: 'tv',
    title: 'Off Campus',
    releaseYear: 2026,
    overview: 'Una historia universitaria de ambición, amistad y romance sobre el hielo.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/fallback-off-campus.jpg',
    backdropUrl: null,
    status: 'in_progress',
    episodes: Array.from({ length: 8 }, (_, index) => ({
      seasonNumber: 1,
      episodeNumber: index + 1,
      name: index === 4 ? 'The Assist' : `Episodio ${index + 1}`,
      overview: '',
      airDate: null,
    })),
  })
  repository.updateProgress(offCampus.id, 1, 5)
  repository.create({ mediaType: 'tv', title: 'Maxton Hall', releaseYear: 2024, overview: 'Dos mundos opuestos chocan en un colegio privado.', status: 'watchlist' })
  repository.create({ mediaType: 'tv', title: 'XO, Kitty', releaseYear: 2023, overview: 'Kitty viaja a Seúl siguiendo su propia historia de amor.', status: 'watchlist' })
  const summer = repository.create({ mediaType: 'tv', title: 'The Summer I Turned Pretty', releaseYear: 2022, overview: 'Un verano, dos hermanos y una historia para recordar.', status: 'watched' })
  repository.update(summer.id, { rating: 5, ratingIsManual: true, completedAt: '2026-07-18', note: 'Mi serie perfecta para el verano.' })
  const isabelle = repository.create({ mediaType: 'movie', title: 'Voicemails for Isabelle', releaseYear: 2026, overview: 'Una conexión inesperada nacida de mensajes de voz.', status: 'watched' })
  repository.update(isabelle.id, { rating: 4, ratingIsManual: true, completedAt: '2026-07-12' })
  repository.create({ mediaType: 'movie', title: 'Love at First Sight', releaseYear: 2023, overview: 'Dos desconocidos se encuentran en un vuelo a Londres.', status: 'watchlist' })
}
