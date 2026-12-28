import { describe, it, expect } from 'vitest'
import { Platform } from '@socialshelf/domain'
import type { CampaignPhoto } from '@socialshelf/domain'
import {
  clusterByLocation,
  computeScheduledTimes,
  groupIntoCarousels,
  interleaveGroups,
  maxCarouselSizeForPlatforms,
  NO_LOCATION_CLUSTER_ID,
} from './locationClustering.js'

function makePhoto(overrides: Partial<CampaignPhoto> = {}): CampaignPhoto {
  return {
    id: 'photo-1',
    userId: 'user-1',
    brandId: 'brand-1',
    campaignId: 'campaign-1',
    storagePath: 'path.jpg',
    exifTakenAt: null,
    gpsLat: null,
    gpsLng: null,
    locationClusterId: null,
    createdAt: new Date('2026-07-01T10:00:00.000Z'),
    order: null,
    perceptualHash: null,
    duplicateOfPhotoId: null,
    aspectRatio: null,
    unsupportedAspectRatio: false,
    ...overrides,
  }
}

describe('maxCarouselSizeForPlatforms', () => {
  it('returns the smallest cap among selected platforms', () => {
    expect(maxCarouselSizeForPlatforms([Platform.INSTAGRAM, Platform.LINKEDIN])).toBe(10)
  })

  it('returns LinkedIn cap when only LinkedIn is selected', () => {
    expect(maxCarouselSizeForPlatforms([Platform.LINKEDIN])).toBe(20)
  })

  it('falls back to 10 when no platform has a known cap', () => {
    expect(maxCarouselSizeForPlatforms([])).toBe(10)
  })
})

describe('clusterByLocation', () => {
  it('groups photos within ~150m into the same cluster', () => {
    const photos = [
      makePhoto({ id: 'a', gpsLat: 48.8584, gpsLng: 2.2945 }),
      makePhoto({ id: 'b', gpsLat: 48.8585, gpsLng: 2.2946 }),
    ]

    const clusters = clusterByLocation(photos)

    expect(clusters.size).toBe(1)
    expect([...clusters.values()][0]!.map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('splits photos more than ~150m apart into different clusters', () => {
    const photos = [
      makePhoto({ id: 'eiffel', gpsLat: 48.8584, gpsLng: 2.2945 }),
      makePhoto({ id: 'louvre', gpsLat: 48.8606, gpsLng: 2.3376 }),
    ]

    const clusters = clusterByLocation(photos)

    expect(clusters.size).toBe(2)
  })

  it('puts photos without GPS into the NO_LOCATION_CLUSTER_ID bucket', () => {
    const photos = [makePhoto({ id: 'no-gps', gpsLat: null, gpsLng: null })]

    const clusters = clusterByLocation(photos)

    expect(clusters.has(NO_LOCATION_CLUSTER_ID)).toBe(true)
    expect(clusters.get(NO_LOCATION_CLUSTER_ID)!.map((p) => p.id)).toEqual(['no-gps'])
  })

  it('orders photos within a cluster by EXIF captured time', () => {
    const photos = [
      makePhoto({ id: 'later', gpsLat: 1, gpsLng: 1, exifTakenAt: new Date('2026-07-01T12:00:00.000Z') }),
      makePhoto({ id: 'earlier', gpsLat: 1, gpsLng: 1, exifTakenAt: new Date('2026-07-01T09:00:00.000Z') }),
    ]

    const clusters = clusterByLocation(photos)

    expect([...clusters.values()][0]!.map((p) => p.id)).toEqual(['earlier', 'later'])
  })

  it('prioritizes manual order over EXIF time when both photos have one set', () => {
    const photos = [
      makePhoto({ id: 'a', gpsLat: 1, gpsLng: 1, exifTakenAt: new Date('2026-07-01T09:00:00.000Z'), order: 1 }),
      makePhoto({ id: 'b', gpsLat: 1, gpsLng: 1, exifTakenAt: new Date('2026-07-01T12:00:00.000Z'), order: 0 }),
    ]

    const clusters = clusterByLocation(photos)

    expect([...clusters.values()][0]!.map((p) => p.id)).toEqual(['b', 'a'])
  })
})

describe('groupIntoCarousels', () => {
  it('splits photos into groups of the given size', () => {
    const photos = ['a', 'b', 'c', 'd', 'e'].map((id) => makePhoto({ id }))
    expect(groupIntoCarousels(photos, 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']])
  })

  it('treats size 1 as one photo per post', () => {
    const photos = ['a', 'b'].map((id) => makePhoto({ id }))
    expect(groupIntoCarousels(photos, 1)).toEqual([['a'], ['b']])
  })
})

describe('interleaveGroups', () => {
  it('round-robins groups across clusters so the same cluster never repeats back-to-back when alternatives exist', () => {
    const result = interleaveGroups([
      [['a1'], ['a2'], ['a3']],
      [['b1'], ['b2']],
    ])

    expect(result).toEqual([['a1'], ['b1'], ['a2'], ['b2'], ['a3']])
  })
})

describe('computeScheduledTimes', () => {
  it('schedules a single post per day at 12h Brasília (15h UTC), regardless of server timezone', () => {
    // 2026-07-10T00:00Z ainda é 09/07 21h em Brasília — o primeiro dia é o dia de Brasília.
    const times = computeScheduledTimes(2, 1, new Date('2026-07-10T00:00:00.000Z'))
    expect(times[0]!.toISOString()).toBe('2026-07-09T15:00:00.000Z')
    expect(times[1]!.toISOString()).toBe('2026-07-10T15:00:00.000Z')
  })

  it('uses the preferred windows (12h and 19h-21h Brasília) for multiple posts per day', () => {
    const times = computeScheduledTimes(3, 3, new Date('2026-07-10T12:00:00.000Z'))
    expect(times.map((t) => t.toISOString())).toEqual([
      '2026-07-10T15:00:00.000Z', // 12h Brasília
      '2026-07-10T22:00:00.000Z', // 19h Brasília
      '2026-07-10T23:00:00.000Z', // 20h Brasília
    ])
  })

  it('rolls over to the next day once postsPerDay is reached', () => {
    const times = computeScheduledTimes(4, 2, new Date('2026-07-10T00:00:00.000Z'))
    expect(times[0]!.toISOString().slice(0, 10)).toBe(times[1]!.toISOString().slice(0, 10))
    expect(times[2]!.toISOString()).toBe('2026-07-10T15:00:00.000Z') // dia seguinte em Brasília (10/07 12h)
  })
})
