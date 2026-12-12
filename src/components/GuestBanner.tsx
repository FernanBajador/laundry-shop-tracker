import { useNavigate } from 'react-router-dom';
import { ArrowRight, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function GuestBanner() {
  const { isGuest } = useAuth();
  const navigate = useNavigate();

  if (!isGuest) return null;

  const handleSignUp = () => {
    navigate('/register', { state: { exitGuest: true } });
  };

  return (
    <div
      role="status"
      aria-label="Guest Mode Preview Notice"
      className="glass-panel glass-panel-dense mb-6 flex flex-col gap-3 rounded-2xl border-[#007AFF]/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 print:hidden"
    >
      <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/12 text-[#007AFF] sm:mt-0">
          <Eye className="h-3.5 w-3.5" />
        </span>
        <p className="min-w-0 text-xs leading-relaxed font-medium text-[#1D1D1F] sm:text-[13px]">
          <strong className="font-bold text-[#007AFF]">
            Previewing in Guest Mode
          </strong>{' '}
          &mdash; Explore the full laundry process below. Create an account when
          you&apos;re ready to place an order.
        </p>
      </div>

      <button
        type="button"
        onClick={handleSignUp}
        className="group btn-apple-blue inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl px-3.5 py-2 text-xs font-semibold active:scale-[0.97] sm:self-auto"
      >
        <span>Sign Up to Order</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
      </button>
    </div>
  );
}
