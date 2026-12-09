'use strict';

const { NseClient } = require('../../server/nse-client');

const client = new NseClient();

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store'
};

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8'
    },
    body: JSON.stringify(payload)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  // Extract sub-path after /api or /.netlify/functions/api
  const rawPath = event.path || '/';
  const route = rawPath
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '') || '/';
  const params = event.queryStringParameters || {};

  try {
    if (route === '/health') {
      return jsonResponse(200, { ok: true, service: 'nse-india-kaios-netlify' });
    }
    if (route === '/status') {
      return jsonResponse(200, await client.getMarketStatus());
    }
    if (route === '/indices') {
      return jsonResponse(200, await client.getIndices());
    }
    if (route === '/nifty50') {
      return jsonResponse(200, await client.getNifty50Snapshot());
    }
    if (route === '/quote') {
      const symbol = params.symbol;
      const series = params.series || 'EQ';
      if (!symbol) {
        return jsonResponse(400, { error: 'Missing ?symbol= parameter' });
      }
      return jsonResponse(200, await client.getQuote(symbol, series));
    }
    if (route === '/search') {
      return jsonResponse(200, await client.searchSymbols(params.q || ''));
    }
    if (route === '/stream/indices') {
      return {
        statusCode: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8'
        },
        body: 'event: connected\ndata: {"ok":true}\n\n'
      };
    }

    return jsonResponse(404, { error: 'Not found' });
  } catch (err) {
    return jsonResponse(502, { error: err.message || 'NSE upstream error' });
  }
};
