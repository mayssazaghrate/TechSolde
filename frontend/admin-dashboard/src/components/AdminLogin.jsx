import { useState } from 'react';
import { getApiErrorMessage, promotionApi } from '../services/api-client.js';
import FormField from './FormField.jsx';

export default function AdminLogin() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await promotionApi.post('/auth/login', Object.fromEntries(new FormData(event.currentTarget)));
      sessionStorage.setItem('adminToken', data.data.token);
      window.location.reload();
    } catch (err) {
      setError(getApiErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <main className="dialog-backdrop">
      <form className="form-dialog" onSubmit={submit}>
        <div className="form-dialog-header"><h3>TechSolde administrator sign in</h3></div>
        <div className="form-grid">
          <FormField label="Email" name="email"><input id="email" name="email" type="email" autoComplete="username" required /></FormField>
          <FormField label="Password" name="password" error={error}><input id="password" name="password" type="password" autoComplete="current-password" required /></FormField>
        </div>
        <div className="form-actions"><button className="button button-primary" disabled={busy}>Sign in</button></div>
      </form>
    </main>
  );
}
