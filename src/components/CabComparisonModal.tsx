import React, { useState } from 'react';
import { Car, ExternalLink, Sparkles, Zap, X, CheckCircle2 } from 'lucide-react';
import { CabQuote, GeoPoint } from '../types/commute';

interface CabComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  origin: GeoPoint;
  destination: GeoPoint;
  distanceKm: number;
  quotes: CabQuote[];
  bestPlatform: CabQuote;
  effectivePitchRangeInr: string;
}

export const CabComparisonModal: React.FC<CabComparisonModalProps> = ({
  isOpen,
  onClose,
  origin,
  destination,
  distanceKm,
  quotes,
  bestPlatform,
  effectivePitchRangeInr
}) => {
  const [preferEvCab, setPreferEvCab] = useState(true);
  const [selectedQuote, setSelectedQuote] = useState<CabQuote>(bestPlatform);

  if (!isOpen) return null;

  const buildBookingUrl = (quote: CabQuote) => {
    const params = new URLSearchParams({
      pickupLat: String(origin.lat),
      pickupLng: String(origin.lng),
      dropLat: String(destination.lat),
      dropLng: String(destination.lng),
      ev: preferEvCab ? '1' : '0'
    });
    return `${quote.deepLinkBase}?${params.toString()}`;
  };

  return (
    <div className="gm-modal-backdrop" onClick={onClose}>
      <div className="gm-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="gm-modal-header">
          <div>
            <div className="gm-modal-kicker">
              <Car size={15} /> Student Cab Fare & EV Comparison (Uber • Ola • Rapido)
            </div>
            <h3>Compare Ride Fares & Book Official App</h3>
            <p className="gm-muted">
              {origin.name} → {destination.name} ({distanceKm.toFixed(1)} km)
            </p>
          </div>
          <button type="button" className="gm-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* Pitched Best & Effective Price Range Banner */}
        <div className="gm-pitch-banner">
          <div>
            <span className="gm-pitch-label">
              <Sparkles size={14} /> Best & Effective Pitched Fare Range
            </span>
            <div className="gm-pitch-price">{effectivePitchRangeInr}</div>
            <div className="gm-muted-sm">
              Lowest quote right now: <strong>{bestPlatform.name}</strong> (~₹{bestPlatform.estFareInr}) •{' '}
              {bestPlatform.note}
            </div>
          </div>
          <label className="gm-ev-toggle">
            <input
              type="checkbox"
              checked={preferEvCab}
              onChange={(e) => setPreferEvCab(e.target.checked)}
            />
            <Zap size={14} />
            <span>Prioritize EV Cab (-71% CO₂e)</span>
          </label>
        </div>

        {/* Platform Comparison List */}
        <div className="gm-cab-list">
          {quotes.map((q) => {
            const active = selectedQuote?.id === q.id;
            const displayedFare = preferEvCab ? Math.max(30, q.estFareInr - 4) : q.estFareInr;
            const co2Val = preferEvCab ? q.evEstCo2Kg : q.estCo2Kg;

            return (
              <div
                key={q.id}
                className={`gm-cab-row ${active ? 'selected' : ''}`}
                onClick={() => setSelectedQuote(q)}
              >
                <div className="gm-cab-left">
                  <div className="gm-cab-name">
                    {q.name}
                    {q.id === bestPlatform.id && (
                      <span className="gm-chip-green">Best Value</span>
                    )}
                    {preferEvCab && <span className="gm-chip-teal">EV Mode</span>}
                  </div>
                  <div className="gm-muted-sm">
                    {q.serviceName} • ETA {q.etaMins} mins • Surge {q.surgeMultiplier}x
                  </div>
                </div>

                <div className="gm-cab-right">
                  <div className="gm-cab-fare">₹{displayedFare}</div>
                  <div className="gm-muted-sm">
                    Range: {q.fareRangeText} • {co2Val} kg CO₂e
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Footer: Redirects ONLY when student clicks Book on Official Platform */}
        <div className="gm-modal-footer">
          <div className="gm-selected-summary">
            <CheckCircle2 size={15} className="text-green" />
            <span>
              Selected: <strong>{selectedQuote.name}</strong> ({selectedQuote.fareRangeText})
            </span>
          </div>
          <div className="gm-footer-btns">
            <button type="button" className="gm-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <a
              href={buildBookingUrl(selectedQuote)}
              target="_blank"
              rel="noopener noreferrer"
              className="gm-btn-primary"
            >
              <span>Continue to Official {selectedQuote.name}</span>
              <ExternalLink size={15} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
