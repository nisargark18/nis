import { useState } from 'react';
import { Play, Loader2 } from 'lucide-react';

interface EndpointSpec {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  description: string;
  expectedNote: string;
}

const ENDPOINTS: EndpointSpec[] = [
  {
    id: 'health',
    method: 'GET',
    path: '/api/health',
    description: 'Verifies that the REST API server is reachable and reports demonstration data mode.',
    expectedNote: 'HTTP 200 with status "ok" and total hospital count.',
  },
  {
    id: 'cities',
    method: 'GET',
    path: '/api/cities',
    description: 'Lists every city available in the dataset along with aggregated bed totals.',
    expectedNote: 'HTTP 200 with 5 cities (Bengaluru, Tumakuru, Mysuru, Mangaluru, Hubballi).',
  },
  {
    id: 'search-bengaluru',
    method: 'GET',
    path: '/api/hospitals?city=Bengaluru&category=all',
    description: 'Filters records strictly to Bengaluru hospitals only.',
    expectedNote: 'HTTP 200 returning 5 Bengaluru hospital records.',
  },
  {
    id: 'search-tumakuru',
    method: 'GET',
    path: '/api/hospitals?city=Tumakuru&category=icu',
    description: 'Filters records to Tumakuru hospitals that have open ICU beds.',
    expectedNote: 'HTTP 200 returning matching Tumakuru ICU-available hospitals.',
  },
  {
    id: 'search-invalid',
    method: 'GET',
    path: '/api/hospitals?city=A',
    description: 'Demonstrates server-side input validation for queries shorter than 2 characters.',
    expectedNote: 'HTTP 400 with VALIDATION_ERROR message.',
  },
  {
    id: 'refresh',
    method: 'POST',
    path: '/api/hospitals/refresh',
    description: 'Simulates refreshed bed availability counts and updates timestamps.',
    expectedNote: 'HTTP 200 confirming all records were updated.',
  },
];

interface ApiExplorerProps {
  onAfterRefresh?: () => void;
}

export function ApiExplorer({ onAfterRefresh }: ApiExplorerProps) {
  const [selectedId, setSelectedId] = useState<string>(ENDPOINTS[2].id);
  const [loading, setLoading] = useState(false);
  const [statusCode, setStatusCode] = useState<number | null>(null);
  const [responseBody, setResponseBody] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const active = ENDPOINTS.find((e) => e.id === selectedId) ?? ENDPOINTS[0];

  const handleRun = async (endpoint: EndpointSpec) => {
    setSelectedId(endpoint.id);
    setLoading(true);
    setErrorMsg(null);
    setStatusCode(null);

    try {
      const res = await fetch(endpoint.path, { method: endpoint.method });
      setStatusCode(res.status);
      const data = await res.json();
      setResponseBody(JSON.stringify(data, null, 2));
      if (endpoint.id === 'refresh' && res.ok && onAfterRefresh) {
        onAfterRefresh();
      }
    } catch {
      setErrorMsg('Unable to reach the API server. Make sure the backend is running.');
      setResponseBody('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="api-reference" className="py-12 border-t border-slate-200">
      <div className="max-w-3xl">
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          REST API Reference & Live Tester
        </h2>
        <p className="mt-2 text-slate-600">
          Both this live web app and the downloadable Java <code className="font-mono text-sm text-slate-800">HttpServer</code> backend expose the exact same four endpoints. Click any endpoint below and run a real request to inspect the JSON output.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {ENDPOINTS.map((ep) => {
            const isSelected = ep.id === active.id;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => handleRun(ep)}
                className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-600 ${
                  isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`font-mono text-xs font-semibold ${
                      ep.method === 'POST' ? 'text-amber-700' : 'text-blue-700'
                    }`}
                  >
                    {ep.method}
                  </span>
                  <span className="font-mono text-xs text-slate-500 truncate flex-1">
                    {ep.path}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{ep.description}</p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`font-mono text-xs font-semibold ${
                  active.method === 'POST' ? 'text-amber-700' : 'text-blue-700'
                }`}
              >
                {active.method}
              </span>
              <code className="font-mono text-xs sm:text-sm text-slate-800 truncate">
                {active.path}
              </code>
            </div>
            <button
              type="button"
              onClick={() => handleRun(active)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Send Request
            </button>
          </div>

          <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>Expected: {active.expectedNote}</span>
            {statusCode !== null && (
              <span
                className={`font-mono font-semibold tabular-nums ${
                  statusCode >= 400 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                HTTP {statusCode}
              </span>
            )}
          </div>

          <div className="bg-slate-950 text-slate-100 p-4 overflow-x-auto min-h-[260px] max-h-[420px]">
            {errorMsg ? (
              <p className="font-mono text-xs text-red-400">{errorMsg}</p>
            ) : loading ? (
              <p className="font-mono text-xs text-slate-400">Sending request to {active.path}...</p>
            ) : responseBody ? (
              <pre className="font-mono text-xs leading-relaxed whitespace-pre">{responseBody}</pre>
            ) : (
              <p className="font-mono text-xs text-slate-400">
                Click an endpoint on the left or press "Send Request" to view live JSON output from the BedFinder backend.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
