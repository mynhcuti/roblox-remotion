import assert from 'node:assert/strict';
import test from 'node:test';
import {overviewForRange} from '../server/analytics';

const now = new Date('2027-01-03T12:00:00Z');
const day = (ago: number) => new Date(+now - ago * 86400000).toISOString().slice(0, 10);

function google(failure?: 'videos' | 'reports' | 'channels'): typeof fetch {
  return async url => {
    const {pathname} = new URL(String(url));
    if (failure && pathname.endsWith('/' + failure)) return new Response(null, {status: 403});
    if (pathname.endsWith('/channels')) return Response.json({items: [{
      id: 'my-channel', snippet: {title: 'Channel'}, statistics: {viewCount: '90000'},
      contentDetails: {relatedPlaylists: {uploads: 'playlist'}},
    }]});
    if (pathname.endsWith('/playlistItems')) return Response.json({items: [{contentDetails: {videoId: 'abc'}}]});
    if (pathname.endsWith('/videos')) return Response.json({items: [{
      id: 'abc', snippet: {title: 'ABC', publishedAt: day(0)}, statistics: {viewCount: '10000', commentCount: '90'},
    }]});
    return Response.json({rows: [
      [day(1), 60, 2, 3, 1, 1, 0], [day(6), 60, 2, 1, 1, 1, 3], [day(27), 360, 2, 0, 0, 0, 0],
      [day(89), 420, 2, 0, 0, 0, 0], [day(90), 500, 2, 0, 0, 0, 0], [day(-1), 10000, 0, 0, 0, 0, 0],
    ]});
  };
}

test('Period totals exclude lifetime counts and dates outside the exact ISO interval', async () => {
  for (const [days, expected] of [[7, 120], [28, 480], [90, 900]]) {
    const result = await overviewForRange('mock', days + 'd', now, google());
    assert.equal(result.videos[0].views, 10000);
    assert.equal(result.videos[0].likes, null);
    assert.equal(result.kpis?.views, expected);
    assert.equal(result.kpis?.comments, 2);
    assert.equal(result.kpis?.subscribersNet, -1);
    assert.equal(result.channel.viewCount, 90000);
    assert.equal(result.kpis?.watchHours, 0.1);
    assert.equal(result.period?.startDate, day(days - 1));
    assert.equal(result.period?.lastDate, '2027-01-02');
    assert.equal(result.period?.missingDays, days - result.daily.length);
    assert.deepEqual(result.daily.slice(-2).map(row => row.date), ['2026-12-28', '2027-01-02']);
  }
});

test('Calendar boundaries use Pacific time, including daylight saving and year rollover', async () => {
  for (const [timestamp, end] of [
    ['2027-01-01T07:59:59Z', '2026-12-31'], ['2027-01-01T08:00:00Z', '2027-01-01'],
    ['2026-07-02T06:59:59Z', '2026-07-01'], ['2026-07-02T07:00:00Z', '2026-07-02'],
  ]) {
    const result = await overviewForRange('mock', '7d', new Date(timestamp), google());
    assert.equal(result.period?.endDate, end);
  }
});

test('Use the aggregate through the last available day, with a daily fallback on failure', async () => {
  for (const fail of [false, true]) {
    const queries: URLSearchParams[] = [];
    const result = await overviewForRange('mock', '7d', now, async url => {
      const {pathname, searchParams} = new URL(String(url));
      if (!pathname.endsWith('/reports')) return google()(url);
      queries.push(searchParams);
      if (searchParams.has('dimensions')) return Response.json({rows: [
        [day(6), 0, 0, 0, 0, 0, 0], [day(5), 100, 62, 5, 3, 2, 1],
      ]});
      return fail ? new Response(null, {status: 403}) : Response.json({rows: [[100, 63, 5, 3, 2, 1]]});
    });
    assert.equal(queries.length, 2);
    assert.equal(queries[0].get('endDate'), day(0));
    assert.equal(queries[1].get('startDate'), day(6));
    assert.equal(queries[1].get('endDate'), day(5));
    assert.equal(queries[1].get('sort'), null);
    assert.equal(result.period?.missingDays, 5);
    assert.equal(result.daily[0].views, 0);
    assert.equal(result.kpis?.watchHours, fail ? 1 : 1.1);
    assert.equal(result.kpis?.subscribersNet, 2);
    assert.equal(Boolean(result.warning), fail);
  }
});

test('Unavailable API data is never replaced with lifetime counts or sample data', async () => {
  const noReport = await overviewForRange('mock', '7d', now, google('reports'));
  assert.equal(noReport.mode, 'live');
  assert.equal(noReport.kpis, null);
  assert.equal(noReport.period?.lastDate, null);
  assert.ok(noReport.warning);
  assert.deepEqual(noReport.daily, []);
  assert.equal(noReport.videos.length, 1);
  const noVideos = await overviewForRange('mock', '7d', now, google('videos'));
  assert.ok(noVideos.videoWarning);
  assert.equal(noVideos.kpis?.views, 120);
  await assert.rejects(overviewForRange('mock', '7d', now, google('channels')));
  assert.equal((await overviewForRange(null, '28d', now, google())).mode, 'demo');
});
