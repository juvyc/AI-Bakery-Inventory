import { useState } from 'react';
import { ArrowRight, CalendarClock, PackageCheck, ShieldAlert } from 'lucide-react';

interface SignInViewProps {
  onSignIn: () => Promise<void>;
  authError: string | null;
}

export function SignInView({ onSignIn, authError }: SignInViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const handleClick = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Levain Ledger
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Lot Tracking
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Expiration Watch
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Par Alerts
            </a>
          </nav>
          <button
            type="button"
            onClick={handleClick}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-800 hover:bg-amber-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-amber-800 tracking-wide">
                  Bakery Pantry &amp; Lot Control
                </p>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
                  Keep every flour sack, dairy lot, and par level accounted for.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Track bakery ingredients by batch, catch expiring butter and yeast before service, and generate reorder lists automatically when supplies dip below par.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={handleClick}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-amber-800 hover:bg-amber-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{signingIn ? 'Connecting to Workspace...' : 'Sign in with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-slate-500">
                  Private cloud-synced pantry workspace
                </span>
              </div>

              {authError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                  {authError}
                </div>
              )}

              <div
                id="workflow"
                className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                    <PackageCheck className="w-4 h-4 text-amber-800 shrink-0" />
                    <span>Batch &amp; Lot FEFO</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Auto-deduct earliest-expiring lots first when logging daily bake usage.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                    <CalendarClock className="w-4 h-4 text-amber-800 shrink-0" />
                    <span>Expiry Watch</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Spot expired or soon-to-spoil dairy, eggs, and yeast days in advance.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                    <ShieldAlert className="w-4 h-4 text-amber-800 shrink-0" />
                    <span>Par Level Alerts</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Flag low-stock supplies immediately and export supplier reorder sheets.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[320px] lg:min-h-[460px] flex items-center justify-center">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/bakery_pantry_hero_1797521267212.jpg"
                    alt="Organized artisan bakery pantry shelves with labeled flour jars and cultured butter blocks"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full lg:h-full object-cover"
                  />
                ) : (
                  <div className="p-10 text-center space-y-2 bg-gradient-to-br from-slate-100 to-slate-200 w-full h-full flex flex-col items-center justify-center">
                    <PackageCheck className="w-10 h-10 text-amber-800" />
                    <p className="text-sm font-semibold text-slate-900">Levain Ledger Pantry</p>
                    <p className="text-xs text-slate-600">Real-time bakery stock &amp; expiration monitoring</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
