import assert from 'node:assert/strict';
import test from 'node:test';
import {analyzeYoutubeChannel} from '../server/channelAnalyzer';

const ids = ['abcdefghijk', 'abcdefghijl', 'abcdefghijm', 'abcdefghijn'];
const channelId = 'UC1234567890123456789012';

function mockYoutube(available: boolean, shortViews = '1.3K views'): typeof fetch {
  return async (url, init) => {
    const {hostname, pathname, searchParams} = new URL(String(url));
    if (hostname === 'www.googleapis.com') {
      assert.equal(pathname, '/youtube/v3/videos');
      assert.deepEqual(searchParams.get('id')?.split(','), ids);
      if (!available) return new Response(null, {status: 403});
      return Response.json({items: ids.map((id, i) => ({
        id, status: {privacyStatus: 'public'},
        snippet: {channelId, title: id, publishedAt: '2026-12-10T13:00:00Z'},
        statistics: {viewCount: String([0, 100, 151, 401][i])},
        contentDetails: {duration: ['PT1M10S', 'PT1M', 'PT2M', 'PT30S'][i]},
      })).reverse()});
    }
    assert.equal(new Headers(init?.headers).has('Authorization'), false);
    if (pathname.endsWith('/videos') || pathname.endsWith('/shorts')) {
      const data = {
        metadata: {channelMetadataRenderer: {externalId: channelId, title: 'Test'}},
        items: pathname.endsWith('/videos')
          ? [{videoRenderer: {videoId: ids[0], title: {simpleText: 'Video'}, lengthText: {simpleText: '0:50'}, viewCountText: {simpleText: 'No views'}}}]
          : ids.slice(1).map(id => ({shortsLockupViewModel: {
              entityId: 'shorts-shelf-item-' + id, overlayMetadata: {primaryText: {content: id}, secondaryText: {content: shortViews}},
            }})),
      };
      return new Response('var ytInitialData = ' + JSON.stringify(data) + ';');
    }
    return new Response('');
  };
}

test('Use exact public video counts, actual durations and even median including zero', async t => {
  t.mock.method(globalThis, 'fetch', mockYoutube(true));
  const report = await analyzeYoutubeChannel('https://youtube.com/@test/shorts/?si=abc', process.cwd(), async () => 'mock');
  assert.equal(report.metrics.apiVideoCount, 4);
  assert.equal(report.metrics.shortsCount, 3);
  assert.equal(report.metrics.avgViews, 163);
  assert.equal(report.metrics.medianViews, 125.5);
  assert.equal(report.metrics.avgDurationSec, 70);
  assert.equal(report.videos[2].durationSec, 120);
  assert.equal(report.topOutliers[0].videoId, ids[3]);
});

test('Unavailable API keeps public estimates and never fabricates Shorts durations', async t => {
  t.mock.method(globalThis, 'fetch', mockYoutube(false));
  const report = await analyzeYoutubeChannel('@test', process.cwd(), async () => 'mock');
  assert.equal(report.metrics.apiVideoCount, 0);
  assert.equal(report.metrics.avgViews, 975);
  assert.equal(report.metrics.avgDurationSec, 50);
  assert.equal(report.videos[1].durationSec, null);
  assert.equal(report.metrics.durationSampleCount, 1);
});

test('Missing views are not zeros and zero median has no outlier ratio', async t => {
  t.mock.method(globalThis, 'fetch', mockYoutube(false, ''));
  const report = await analyzeYoutubeChannel('@test', process.cwd());
  assert.equal(report.metrics.viewSampleCount, 1);
  assert.equal(report.metrics.medianViews, 0);
  assert.equal(report.videos[0].views, 0);
  assert.equal(report.videos[1].views, null);
  assert.equal(report.topOutliers.length, 1);
  assert.equal(report.topOutliers[0].outlierScore, null);
});
