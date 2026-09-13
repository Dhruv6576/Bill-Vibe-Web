import React from 'react';
import { useRouteError, isRouteErrorResponse, useNavigate } from 'react-router-dom';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { Button } from '../common/Button';

export const RouteErrorBoundary: React.FC = () => {
  const error = useRouteError();
  const navigate = useNavigate();

  let errorMessage = 'An unexpected error occurred while loading this page.';
  let errorTitle = 'Something went wrong';
  let errorStatus: number | undefined;

  if (isRouteErrorResponse(error)) {
    errorStatus = error.status;
    if (error.status === 404) {
      errorTitle = 'Page Not Found';
      errorMessage = "The page you are looking for doesn't exist or has been moved.";
    } else {
      errorMessage = error.data?.message || error.statusText || errorMessage;
    }
  } else if (error instanceof Error) {
    errorMessage = error.message;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6 text-slate-800 dark:text-slate-100">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div>
          {errorStatus && (
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 mb-2 font-mono">
              Status {errorStatus}
            </span>
          )}
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {errorTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {errorMessage}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button
            variant="outline"
            className="flex items-center justify-center gap-2"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="w-4 h-4" />
            Reload Page
          </Button>
          <Button
            variant="primary"
            className="flex items-center justify-center gap-2"
            onClick={() => navigate('/dashboard')}
          >
            <Home className="w-4 h-4" />
            Go to Dashboard
          </Button>
        </div>

        {error instanceof Error && error.stack && (
          <details className="mt-4 text-left">
            <summary className="text-xs text-slate-400 cursor-pointer hover:text-slate-600 dark:hover:text-slate-200">
              Show technical details
            </summary>
            <pre className="mt-2 p-3 bg-slate-100 dark:bg-slate-950 rounded-lg text-[11px] font-mono text-rose-600 dark:text-rose-400 overflow-x-auto max-h-48">
              {error.stack}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
};
