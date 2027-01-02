import { useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { getScanHistory } from '../services/alert-service.js';
import { getApiErrorMessage } from '../services/api-client.js';
import { formatDateTime } from '../utils/alert-format.js';
import DataTable from './DataTable.jsx';
import StatusBadge from './StatusBadge.jsx';

const columns = [
  { key: 'startedAt', label: 'Started', render: (run) => formatDateTime(run.startedAt) },
  { key: 'trigger', label: 'Trigger', render: (run) => run.trigger },
  { key: 'durationMs', label: 'Duration', render: (run) => run.durationMs + ' ms' },
  { key: 'status', label: 'Status', render: (run) =>
    <StatusBadge tone={run.status === 'success' ? 'success' : 'danger'}>{run.status}</StatusBadge> },
  { key: 'result', label: 'Result', render: (run) => run.status === 'failed' ? run.error :
    `${run.conditionsFound} found · ${run.created} new · ${run.updated} updated · ${run.autoResolved} resolved` }
];

export default function ScanHistory({ lastScanId }) {
  const [status, setStatus] = useState('');
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getScanHistory(status)
      .then((data) => { if (active) setRuns(data); })
      .catch((err) => { if (active) setError(getApiErrorMessage(err, 'Alert Service')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [lastScanId, status, refresh]);

  return (
    <section className="content-card management-card">
      <div className="management-toolbar">
        <div className="toolbar-intro"><History size={18} /><div><h3>Scan history</h3><p>Last 10 matching scans</p></div></div>
        <div className="toolbar-controls">
          <select className="filter-select" aria-label="Filter scan history" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All scans</option><option value="success">Successful</option><option value="failed">Failed</option>
          </select>
          <button className="icon-button refresh-button" aria-label="Refresh history" onClick={() => setRefresh((n) => n + 1)}><RefreshCw size={16} /></button>
        </div>
      </div>
      {error ? <div className="inline-error" role="alert">{error}</div> :
        <DataTable columns={columns} rows={runs} rowKey={(run) => run._id} loading={loading} emptyTitle="No matching scans" />}
    </section>
  );
}
