import { useState } from 'react';
import { X } from 'lucide-react';
import FormField from './FormField.jsx';
import { checkDiscount } from '../services/discount-service.js';
import { getApiErrorMessage } from '../services/api-client.js';
import { formatDiscount } from '../utils/format.js';

const euros = (amount) => formatDiscount('fixed', amount);

export default function DiscountDialog({ resource, code, onClose, onRedeemed }) {
  const [subtotal, setSubtotal] = useState('100');
  const [quote, setQuote] = useState(null);
  const [redeemed, setRedeemed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function calculate(redeem) {
    setBusy(true);
    setError('');
    try {
      const result = await checkDiscount(resource, code, Number(subtotal), redeem);
      setQuote(result);
      if (redeem) {
        setRedeemed(true);
        onRedeemed();
      }
    } catch (err) {
      setQuote(null);
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dialog-backdrop" onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}>
      <section className="form-dialog" role="dialog" aria-modal="true" aria-labelledby="quote-title">
        <div className="form-dialog-header">
          <div><span className="eyebrow">{code}</span><h3 id="quote-title">{redeemed ? 'Coupon redeemed' : 'Discount preview'}</h3></div>
          <button type="button" className="icon-button" aria-label="Close" disabled={busy} onClick={onClose}><X size={19} /></button>
        </div>
        <form onSubmit={(event) => { event.preventDefault(); if (!busy && !redeemed) calculate(false); }}>
          <FormField label="Subtotal (€)" name="subtotal" error={error}>
            <input autoFocus required id="subtotal" type="number" min="0.01" max="1000000000" step="0.01"
              value={subtotal} disabled={busy || redeemed}
              onChange={(event) => { setSubtotal(event.target.value); setQuote(null); setError(''); }} />
          </FormField>
          {quote && <div className="toggle-row" role="status">
            <span><strong>Total {euros(quote.total)}</strong><small>Saving {euros(quote.discountAmount)}</small></span>
            {resource === 'coupons' && <span>{quote.remainingUses ?? 'Unlimited'} uses left</span>}
          </div>}
          <div className="form-actions">
            <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Close</button>
            {!quote && <button className="button button-primary" disabled={busy}>Preview</button>}
            {quote && !redeemed && resource === 'coupons' &&
              <button type="button" className="button button-primary" disabled={busy} onClick={() => calculate(true)}>Redeem one use</button>}
          </div>
        </form>
      </section>
    </div>
  );
}
